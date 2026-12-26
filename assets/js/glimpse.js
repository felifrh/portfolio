// glimpse.js: weiche Umrisse und der Einblick, der sich aus ihnen öffnet. Gemeinsam für die Blasen auf Home (home.js)
// und die Teile des Porträts auf About (portrait.js).
//
// contour() rechnet einen Umriss, der in Bewegung ist wie nasser Ton, toPath() macht daraus einen SVG-Pfad.
// openGlimpse() dehnt so einen Umriss zu einer großen Fläche mit Text und Bilderreihe aus. Den Inhalt liefern
// content/progress.json und content/about.json, das leere Gerüst steht in build.py (glimpse_panel).
const N = 80;
export const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
export const mouse = { x: -9999, y: -9999 };
addEventListener("mousemove", (e) => { mouse.x = e.clientX; mouse.y = e.clientY; });

// Umriss um den Nullpunkt: n = 2 ist eine Ellipse, großes n fast ein Rechteck. amp = wie flüssig er ist.
export function contour(w, h, { n = 2.6, amp = 0.04, t = 0, seed = 0, dent = null } = {}) {
  const fit = 1 / (1 + amp * 1.95) * 0.985, points = [];
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
    const r = 1 / Math.pow(Math.pow(Math.abs(c) / (w / 2), n) + Math.pow(Math.abs(s) / (h / 2), n), 1 / n);
    const wave = Math.sin(2 * a + t * 0.7 + seed) + 0.6 * Math.sin(3 * a - t * 0.9 + seed * 2) + 0.3 * Math.sin(5 * a + t * 1.1 + seed * 3);
    let x = r * c * fit * (1 + amp * wave), y = r * s * fit * (1 + amp * wave);
    if (dent) {                                           // die Maus drückt den Rand ein
      const dx = x - dent.x, dy = y - dent.y, d = Math.hypot(dx, dy) || 1;
      const push = dent.force * Math.exp(-((d / dent.reach) ** 2));
      x += -c * push; y += -s * push;
    }
    points.push([x, y]);
  }
  return points;
}
export function toPath(points, ox = 0, oy = 0) {
  const mid = (a, b) => `${((a[0] + b[0]) / 2 + ox).toFixed(1)} ${((a[1] + b[1]) / 2 + oy).toFixed(1)}`;
  let d = `M${mid(points[N - 1], points[0])}`;
  for (let i = 0; i < N; i++) d += `Q${(points[i][0] + ox).toFixed(1)} ${(points[i][1] + oy).toFixed(1)} ${mid(points[i], points[(i + 1) % N])}`;
  return d + "Z";
}

// ---------- Der Einblick: Der weiche Körper dehnt sich aus und zeigt, was gerade passiert ----------
const panel = document.querySelector(".glimpse");
export const glimpse = { open: false };
const behind = [...document.querySelectorAll("body > .skip, body > .nav, body > main")];
let before = 0, from = null, grow = 0, goal = 0, source = null, clock = 0;
export function openGlimpse(item, points, cx, cy, trigger) {
  panel.querySelector(".glimpse__state").textContent = item.state;
  panel.querySelector("h2").textContent = item.title;
  panel.querySelector(".glimpse__text").textContent = (item.textTouch && matchMedia("(hover: none)").matches ? item.textTouch : item.text);
  const media = strip, tag = panel.querySelector(".glimpse__tag");
  media.hidden = !item.photos; if (tag) tag.hidden = !item.tag;
  panel.classList.toggle("has-photos", Boolean(item.photos)); panel.classList.toggle("has-one", item.photos?.length === 1);
  from = points.map(([x, y]) => [x + cx, y + cy]);
  source = trigger; goal = 1;
  panel.hidden = false; document.documentElement.classList.add("has-glimpse"); fill(item.photos ?? []);
  for (const other of behind) other.inert = true;      // Tastatur und Vorlesehilfen bleiben im Einblick
  if (!glimpse.open) { glimpse.open = true; before = performance.now(); requestAnimationFrame(frame); }
  panel.querySelector("button").focus({ preventScroll: true });
}
function close() {
  goal = 0; for (const other of behind) other.inert = false;
  strip.querySelectorAll("video").forEach((v) => v.pause()); document.documentElement.classList.remove("has-glimpse");
}
panel.querySelector("button").addEventListener("click", close);
addEventListener("keydown", (e) => { if (e.key === "Escape" && glimpse.open) close(); });
document.addEventListener("click", (e) => { if (glimpse.open && goal === 1 && grow > 0.6 && !e.target.closest(".glimpse__inner")) close(); }, true);
function frame(now) {                                  // läuft nur, solange der Einblick offen ist
  const dt = Math.max(0, Math.min(0.05, (now - before) / 1000)); before = now; clock += calm ? 0 : dt;
  grow = calm ? goal : Math.max(0, Math.min(1, grow + (goal ? dt / 0.95 : -dt / 0.6)));
  const e = grow < 0.5 ? 4 * grow ** 3 : 1 - (-2 * grow + 2) ** 3 / 2;
  const W = innerWidth, H = innerHeight, wide = W >= 900;      // am Handy füllt die Fläche fast den ganzen Bildschirm
  const end = contour(wide ? Math.min(W * 0.84, 1280) : W * 1.05, wide ? H * 0.8 : H * 0.985, { n: wide ? 5.5 : 9, amp: 0.012, t: clock * 1.2, seed: 2,
    dent: { x: mouse.x - W / 2, y: mouse.y - H / 2, force: 16, reach: 150 } });
  const wobble = Math.sin(e * Math.PI) * 0.06;          // unterwegs schwappt der Körper nach
  const now2 = end.map((p, i) => { const a = (i / N) * Math.PI * 2, k = 1 + wobble * Math.sin(3 * a + clock * 6);
    return [from[i][0] + ((p[0] + W / 2) - from[i][0]) * e, from[i][1] + ((p[1] + H / 2) - from[i][1]) * e].map((v, j) => { const c = j ? H / 2 : W / 2; return c + (v - c) * (1 + (k - 1) * e); }); });
  panel.style.clipPath = `path("${toPath(now2)}")`;
  panel.querySelector(".glimpse__inner").style.opacity = Math.max(0, Math.min(1, (e - 0.4) / 0.45));
  if (goal) turn(dt);
  if (goal === 0 && grow === 0) { glimpse.open = false; panel.hidden = true; source?.focus({ preventScroll: true }); return; }
  requestAnimationFrame(frame);
}

// ---------- Die Bilderreihe: endlos wie das Rad auf Home ----------
// Die Bilder liegen normal nebeneinander und werden nur verschoben (transform). Was links ganz hinausläuft, kommt
// rechts wieder herein. Sind es zu wenige, um die Breite zu füllen, wird die Reihe wiederholt.
// Bewegen: ziehen oder wischen (mit Schwung), Mausrad, Pfeiltasten. Die Fotos bleiben immer unbeschnitten.
const strip = panel.querySelector(".glimpse__media"), counter = panel.querySelector(".glimpse__count");
const GAP = 12, STEP = 0.7;                            // Abstand der Bilder in px; Weg pro Pfeiltaste als Anteil der Höhe
let photos = [], tiles = [], total = 0;                // Inhalt, Bilder samt Wiederholungen, Länge der ganzen Reihe
let want = 0, at = 0, speed = 0, grab = null;          // wohin die Reihe will, wo sie ist, Schwung nach dem Wischen

function fill(list) {                                  // neue Bilder, immer von vorn
  photos = list; want = at = speed = 0; grab = null; strip.scrollLeft = 0;
  strip.replaceChildren(...photos.map((p) => picture(p)));
  counter.hidden = photos.length < 2;
  measure();
}
function measure() {
  if (!photos.length || panel.hidden) return;
  tiles = [...strip.children].map((el) => ({ el, x: el.offsetLeft - strip.firstChild.offsetLeft, w: el.offsetWidth }));
  const last = tiles.at(-1); total = last.x + last.w + GAP;
  const widest = Math.max(...tiles.map((t) => t.w));
  if (photos.length > 1 && total - widest < strip.clientWidth && tiles.length < 40) {      // zu kurz: Reihe wiederholen
    strip.append(...photos.map((p) => picture(p, true))); measure(); return;
  }
  turn(0);
}
function turn(dt) {
  if (!tiles.length) return;
  if (!grab) { want += speed * dt; speed *= Math.exp(-dt * 3.4); }                           // der Schwung klingt ab
  at += (want - at) * (calm || grab ? 1 : 1 - Math.exp(-dt * 13));
  if (photos.length < 2) at = want = 0;
  let front = 0, nearest = Infinity;
  tiles.forEach((t, i) => {
    const place = photos.length < 2 ? 0 : (((t.x - at + t.w) % total) + total) % total - t.w;  // Lage im Fenster, im Kreis gerechnet
    t.el.style.transform = `translateX(${(place - t.x).toFixed(1)}px)`;
    if (Math.abs(place) < nearest) { nearest = Math.abs(place); front = i % photos.length; }
    const seen = place < strip.clientWidth && place + t.w > 0;
    if (t.el.play && seen !== t.seen) { t.seen = seen; if (seen && !calm && !t.el.dataset.held) t.el.play().catch(() => {}); else t.el.pause(); }   // Videos laufen nur, wenn man sie sieht
  });
  counter.textContent = `${front + 1} / ${photos.length}`;
}
// Ein Bild oder ein kurzes Video ohne Ton. Ein Klick oder die Eingabetaste hält ein Video an.
function picture(p, again = false) {
  const el = p.video
    ? Object.assign(document.createElement("video"), { width: p.w, height: p.h, muted: true, loop: true, playsInline: true, poster: p.src, src: p.video })
    : Object.assign(new Image(p.w, p.h), { src: p.src, alt: again ? "" : p.alt, draggable: false });
  el.style.setProperty("--ratio", p.h / p.w);          // Seitenverhältnis, damit am Handy jedes Bild ganz zu sehen ist (CSS)
  if (again) el.setAttribute("aria-hidden", "true");   // Wiederholungen werden nicht noch einmal vorgelesen
  if (!p.video) return el;
  el.classList.toggle("is-wide", p.w > p.h);
  const flip = () => { if (el.paused) { delete el.dataset.held; el.play().catch(() => {}); } else { el.dataset.held = "yes"; el.pause(); } };
  el.addEventListener("click", () => { if (!dragged) flip(); });
  if (again) return el;
  el.tabIndex = 0; el.setAttribute("role", "button"); el.setAttribute("aria-label", `Video, play or pause: ${p.alt}`);
  el.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { flip(); e.preventDefault(); } });
  return el;
}
new ResizeObserver(measure).observe(strip);

const push = (way) => { want += way; speed = 0; };
addEventListener("wheel", (e) => {
  if (!glimpse.open || strip.hidden || e.ctrlKey) return;                                    // Strg + Mausrad ist Zoomen
  push((Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : e.deltaX) * (e.deltaMode ? 30 : 1)); e.preventDefault();
}, { passive: false });
strip.addEventListener("keydown", (e) => { const way = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (way) { push(way * strip.clientHeight * STEP); e.preventDefault(); } });
strip.addEventListener("focusin", (e) => {             // mit Tab zu einem Video: nach vorn holen
  strip.scrollLeft = 0; const t = tiles.find((tile) => tile.el === e.target);
  if (t && e.target.matches(":focus-visible")) { const way = (((t.x - want) % total) + total) % total; push(way > total / 2 ? way - total : way); }
});
let dragged = false;                                   // nach dem Ziehen zählt das Loslassen nicht als Klick
strip.addEventListener("pointerdown", (e) => {
  dragged = false; if (e.button !== 0 || photos.length < 2) return;
  grab = { x: e.clientX, from: at, time: e.timeStamp }; want = at; speed = 0;
});
strip.addEventListener("pointermove", (e) => {
  if (!grab) return;
  if (!dragged) { if (Math.abs(e.clientX - grab.x) < 5) return; dragged = true; grab.last = e.clientX; strip.setPointerCapture(e.pointerId); }
  const time = Math.max(1, e.timeStamp - grab.time) / 1000;
  speed += ((grab.last - e.clientX) / time - speed) * 0.35; grab.last = e.clientX; grab.time = e.timeStamp;
  want = grab.from - (e.clientX - grab.x);
});
for (const end of ["pointerup", "pointercancel"]) addEventListener(end, (e) => {
  if (!grab) return;
  speed = dragged && !calm && e.timeStamp - grab.time < 90 ? Math.max(-3200, Math.min(3200, speed)) : 0; grab = null;
});
