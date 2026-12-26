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
  media.replaceChildren(...(item.photos ?? []).map(picture)); media.scrollLeft = 0;
  from = points.map(([x, y]) => [x + cx, y + cy]);
  source = trigger; goal = 1;
  panel.hidden = false; document.documentElement.classList.add("has-glimpse"); count();
  for (const other of behind) other.inert = true;      // Tastatur und Vorlesehilfen bleiben im Einblick
  if (!glimpse.open) { glimpse.open = true; before = performance.now(); requestAnimationFrame(frame); }
  panel.querySelector("button").focus({ preventScroll: true });
}
// Ein Bild oder ein kurzes Video ohne Ton. Videos laufen von selbst, ein Klick oder die Eingabetaste hält sie an.
function picture(p) {
  if (!p.video) return Object.assign(new Image(p.w, p.h), { src: p.src, alt: p.alt, draggable: false });
  const v = Object.assign(document.createElement("video"), { width: p.w, height: p.h, muted: true, loop: true, playsInline: true, poster: p.src, src: p.video, tabIndex: 0 });
  v.classList.toggle("is-wide", p.w > p.h);
  v.setAttribute("role", "button"); v.setAttribute("aria-label", `Video, play or pause: ${p.alt}`);
  const flip = () => (v.paused ? v.play().catch(() => {}) : v.pause());
  v.addEventListener("click", flip); v.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { flip(); e.preventDefault(); } });
  if (!calm) v.play().catch(() => {});
  return v;
}
function close() {
  goal = 0; for (const other of behind) other.inert = false;
  panel.querySelectorAll(".glimpse__media video").forEach((v) => v.pause()); document.documentElement.classList.remove("has-glimpse");
}
panel.querySelector("button").addEventListener("click", close);
addEventListener("keydown", (e) => { if (e.key === "Escape" && glimpse.open) close(); });
document.addEventListener("click", (e) => { if (glimpse.open && goal === 1 && grow > 0.6 && !e.target.closest(".glimpse__inner")) close(); }, true);
function frame(now) {                                  // läuft nur, solange der Einblick offen ist
  const dt = Math.max(0, Math.min(0.05, (now - before) / 1000)); before = now; clock += calm ? 0 : dt;
  grow = calm ? goal : Math.max(0, Math.min(1, grow + (goal ? dt / 0.95 : -dt / 0.6)));
  const e = grow < 0.5 ? 4 * grow ** 3 : 1 - (-2 * grow + 2) ** 3 / 2;
  const W = innerWidth, H = innerHeight, wide = W >= 900;
  const end = contour(wide ? Math.min(W * 0.84, 1280) : W * 1.02, wide ? H * 0.8 : H * 0.86, { n: 5.5, amp: 0.012, t: clock * 1.2, seed: 2,
    dent: { x: mouse.x - W / 2, y: mouse.y - H / 2, force: 16, reach: 150 } });
  const wobble = Math.sin(e * Math.PI) * 0.06;          // unterwegs schwappt der Körper nach
  const now2 = end.map((p, i) => { const a = (i / N) * Math.PI * 2, k = 1 + wobble * Math.sin(3 * a + clock * 6);
    return [from[i][0] + ((p[0] + W / 2) - from[i][0]) * e, from[i][1] + ((p[1] + H / 2) - from[i][1]) * e].map((v, j) => { const c = j ? H / 2 : W / 2; return c + (v - c) * (1 + (k - 1) * e); }); });
  panel.style.clipPath = `path("${toPath(now2)}")`;
  panel.querySelector(".glimpse__inner").style.opacity = Math.max(0, Math.min(1, (e - 0.4) / 0.45));
  if (goal === 0 && grow === 0) { glimpse.open = false; panel.hidden = true; source?.focus({ preventScroll: true }); return; }
  requestAnimationFrame(frame);
}

// Die Bilderreihe: ziehen, scrollen oder Pfeiltasten. Die Fotos bleiben immer unbeschnitten.
const strip = panel.querySelector(".glimpse__media"), counter = panel.querySelector(".glimpse__count");
function count() {
  const all = [...strip.querySelectorAll("img, video")]; counter.hidden = all.length < 2; if (all.length < 2) return;
  const left = strip.scrollLeft, end = left >= strip.scrollWidth - strip.clientWidth - 4 && left > 0;
  const at = end ? all.length : 1 + all.reduce((best, img, i) => Math.abs(img.offsetLeft - all[0].offsetLeft - left) < Math.abs(all[best].offsetLeft - all[0].offsetLeft - left) ? i : best, 0);
  counter.textContent = `${at} / ${all.length}`;
}
strip.addEventListener("scroll", count, { passive: true });
addEventListener("wheel", (e) => { if (!glimpse.open || strip.hidden) return; if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { strip.scrollLeft += e.deltaY; e.preventDefault(); } }, { passive: false });
strip.addEventListener("keydown", (e) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) { strip.scrollBy({ left: d * strip.clientHeight * 0.7, behavior: calm ? "auto" : "smooth" }); e.preventDefault(); } });
let grab = null;
strip.addEventListener("pointerdown", (e) => { if (e.pointerType === "mouse" && e.button === 0) { grab = { x: e.clientX, left: strip.scrollLeft }; } });
strip.addEventListener("pointermove", (e) => { if (!grab) return; if (!grab.on && Math.abs(e.clientX - grab.x) > 4) { grab.on = true; strip.setPointerCapture(e.pointerId); } if (grab.on) strip.scrollLeft = grab.left - (e.clientX - grab.x); });
for (const end of ["pointerup", "pointercancel", "pointerleave"]) strip.addEventListener(end, () => { grab = null; });
