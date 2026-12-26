// portrait.js: das Porträt auf About setzt sich aus Teilen zusammen. Jedes Teil ist eine Sache neben dem Design.
//
// Das Gesicht ist immer ein einziges, großes Teil: Es wird nie zerschnitten und nie verformt.
// Die Teile sind weich wie die Blasen auf Home, und bewegen sich alle gleich. Nur ihr Inhalt ist eigen:
// "film" blättert durch Fotos, "pair" zeigt jedes Mal ein anderes, "fill" läuft voll wie eine Tasse Kaffee.
// Der Inhalt steht unter "pieces" in content/about.json.
// Darüberfahren: Das Teil wächst wie eine Blase auf Home und nennt sein Thema. Klick: Es öffnet sich wie eine Blase (glimpse.js).
// Tippen auf das Gesicht zeigt alle Themen auf einmal. Ohne dieses Skript steht das ganze Foto da.
import { openGlimpse, glimpse, toPath, mouse, calm } from "./glimpse.js";
import { tilt } from "./pointer.js";
const N = 80, box = document.querySelector(".portrait__pieces");
const items = JSON.parse(document.getElementById("pieces").textContent);

// Alle Maße als Anteil der Bildbreite.
const RATIO = 2400 / 2060, GAP = 0.0135;              // Höhe durch Breite, Fuge zwischen den Teilen (überall gleich breit)
// Das Porträt ist wie aus Kieseln gelegt: Je zwei Nachbarn teilen sich eine Trennlinie (gewichtetes Voronoi), deshalb gibt
// es keine Löcher und nichts überlappt. Pro Teil: Lage x, y, Gewicht w und die Mitte cx, cy. Das erste ist das Gesicht.
const CELLS = [
  [0.5754, 0.5033, 0.0717, 0.5402, 0.5012], [0.1104, 0.3605, 0.0563, 0.1858, 0.4147], [0.3708, 0.0796, 0.002, 0.4421, 0.1158], [0.9116, 0.4541, 0.0512, 0.8618, 0.4411],
  [0.7408, 0.6555, 0.0129, 0.7965, 0.8306], [0.432, 1.0454, 0.0124, 0.493, 0.9859], [0.0992, 0.9558, 0.0133, 0.1822, 0.849],
].map(([x, y, w, cx, cy]) => ({ x, y, w, cx, cy }));
const ROUND = 0.078, BEND = 0.014;                    // Radius der Ecken; wie stark sich die Kanten biegen
const GROW = 0.05, YIELD = 0.03;                      // unter der Maus: so weit wächst ein Teil nach außen, so weit weichen die Nachbarn
const ANGLES = Array.from({ length: N }, (_, k) => (k / N) * Math.PI * 2), COS = ANGLES.map(Math.cos), SIN = ANGLES.map(Math.sin);
// Trennlinien: Richtung zum Nachbarn und Abstand vom eigenen Punkt
const EDGES = CELLS.map((a, i) => CELLS.map((b, k) => {
  if (k === i) return null;
  const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy); return { nx: dx / d, ny: dy / d, at: d / 2 + (a.w - b.w) / (2 * d) - GAP / 2 };
}));
// Dieselben Wellen wie bei den Blasen auf Home (home.js)
const waves = (a, t, seed) => Math.sin(2 * a + t * 0.77 + seed) + 0.6 * Math.sin(3 * a - t * 0.99 + seed * 2) + 0.3 * Math.sin(5 * a + t * 1.21 + seed * 3);
// Der gemeinsame Umriss außen, als Tabelle über den Winkel
const M = 256, MX = 0.5, MY = 0.585, rim = new Float64Array(M + 1);
function setRim(t, flow) {
  for (let k = 0; k <= M; k++) {
    const a = ((k % M) / M) * Math.PI * 2, n = 2.35, base = 1 / ((Math.abs(Math.cos(a)) / 0.452) ** n + (Math.abs(Math.sin(a)) / 0.536) ** n) ** (1 / n);
    rim[k] = base * (1 + 0.018 * Math.sin(2 * a + 0.6) + 0.02 * Math.sin(3 * a + 1.1) + (calm ? 0 : (0.014 + flow * 0.02) * waves(a, t, 0.8)));
  }
}
// Verbiegt den ganzen Raum: Alle Kanten schwingen gemeinsam, die Fugen bleiben gleich breit.
function bend(x, y, t, flow) {
  const k = BEND * (1 + flow * 1.2);
  return [x + k * (Math.sin(5.2 * y + 1.1 * x + t * 0.77 + 0.4) + 0.6 * Math.sin(7.5 * x - 3.1 * y - t * 0.99 + 1.7)), y + k * (Math.sin(5.6 * x - 1.3 * y + t * 0.71 + 2.2) + 0.6 * Math.sin(6.8 * y + 2.9 * x - t * 1.05 + 0.3))];
}
// Umriss eines Teils: jeden Strahl aus der Mitte so weit gehen, bis eine Trennlinie oder der Rand kommt; Ecken werden rund
function cell(i, lift) {
  const me = CELLS[i], edges = EDGES[i], own = lift[i];
  const out = (x, y) => {
    let sum = 0;
    for (let k = 0; k < edges.length; k++) {
      const e = edges[k]; if (!e) continue;
      const give = i && k ? YIELD * (own - lift[k]) : 0.006 * (own - lift[k]);           // das Gesicht gibt kaum nach
      const v = (x - me.x) * e.nx + (y - me.y) * e.ny - e.at - give + ROUND; if (v > 0) sum += v * v;
    }
    const dx = x - MX, dy = y - MY, at = ((Math.atan2(dy, dx) / (Math.PI * 2) + 1) % 1) * M, k = Math.floor(at), f = at - k;
    const v = Math.hypot(dx, dy) - (rim[k] * (1 - f) + rim[k + 1] * f) - GROW * own + ROUND; if (v > 0) sum += v * v;
    return sum > ROUND * ROUND;
  };
  return ANGLES.map((_, k) => { let low = 0, high = 0.7; for (let n = 0; n < 10; n++) { const m = (low + high) / 2; if (out(me.cx + COS[k] * m, me.cy + SIN[k] * m)) high = m; else low = m; } return low; });
}
// Alle Umrisse für diesen Moment, als Punkte. flow: wie schnell gerade gescrollt wird (0 bis 1)
function shape(t, flow) {
  setRim(t, flow); const lift = CELLS.map((_, i) => pieces?.[i].lift ?? 0);
  return CELLS.map((c, i) => cell(i, lift).map((d, k) => bend(c.cx + COS[k] * d, c.cy + SIN[k] * d, t, flow)));
}
// Wo das Wort steht: auf Höhe des Schwerpunkts, mittig zwischen den Rändern. Dazu Breite und Platz nach oben und unten.
function middle(pts) {
  let area = 0, x = 0, y = 0, top = 9, low = -9;
  for (let k = 0; k < N; k++) { const a = pts[k], b = pts[(k + 1) % N], c = a[0] * b[1] - b[0] * a[1]; area += c; x += (a[0] + b[0]) * c; y += (a[1] + b[1]) * c; top = Math.min(top, a[1]); low = Math.max(low, a[1]); }
  x /= 3 * area; y /= 3 * area; let left = -9, right = 9;
  for (let k = 0; k < N; k++) { const a = pts[k], b = pts[(k + 1) % N]; if ((a[1] > y) === (b[1] > y)) continue; const at = a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]); if (at < x) left = Math.max(left, at); else right = Math.min(right, at); }
  return { x: (left + right) / 2, y, wide: right - left, up: y - top, down: low - y };
}
let pieces = null;

const still = box.querySelector("img"), src = still.src;
const first = shape(0, 0);
pieces = CELLS.map((c, i) => {
  const mid = [c.cx, c.cy], item = items[i - 1];
  const el = document.createElement("div"); el.className = "piece" + (i ? "" : " piece--face");
  const hit = document.createElement("button"); hit.type = "button"; hit.className = "piece__top";
  hit.setAttribute("aria-label", i ? item.title : "Show what the pieces are about");
  hit.style.backgroundImage = `url("${src}")`;
  if (i) { const label = document.createElement("span"); label.className = "piece__label"; label.textContent = item.title; label.setAttribute("aria-hidden", "true"); hit.append(label); }
  const wash = document.createElement("span"); wash.className = "piece__wash"; hit.prepend(wash);
  if (item?.quirk) el.classList.add(`piece--${item.quirk}`);
  let film = null;
  if (item?.film || item?.video) { film = document.createElement("span"); film.className = "piece__film"; wash.after(film); }
  if (item?.film && item.quirk === "pair") el.classList.add("piece--low");      // Wort unten, weiß auf dunklem Verlauf
  if (item?.video) {                                   // kurzes Video ohne Ton, läuft nur, solange das Teil offen ist
    const clip = Object.assign(document.createElement("video"), { muted: true, loop: true, playsInline: true, preload: "none", poster: item.video.poster, src: item.video.src });
    clip.setAttribute("aria-hidden", "true"); clip.tabIndex = -1; film.append(clip); el.classList.add("piece--video", `piece--${item.video.tone}`);
  }
  el.append(hit); box.append(el);
  const spot = middle(first[i]), word = [spot.x, spot.y];
  const away = Math.atan2(mid[1] - CELLS[0].cy, mid[0] - CELLS[0].cx);
  return { el, hit, wash, film, label: hit.querySelector(".piece__label"), word, spot, mid, pts: first[i], item, i, away, lift: 0, goal: 0, x: 0, y: 0, in: 0 };
});
still.style.opacity = 0;
// Die kleinen Fotos erst laden, wenn die Maus in die Nähe kommt
box.addEventListener("pointerenter", () => { items.flatMap((i) => i.film ?? []).forEach((f) => { new Image().src = f; }); if (!calm) box.querySelectorAll("video").forEach((v) => { v.preload = "auto"; }); }, { once: true });
box.classList.add("is-ready");

const EXTRA = 0.2;                                     // die Fläche jedes Teils ragt über das Foto hinaus, damit es wachsen kann (.piece in site.css)
let W = 0, O = 0;
function size() {
  W = box.clientWidth; O = W * EXTRA;
  for (const p of pieces) {
    p.el.style.transformOrigin = `${p.mid[0] * W + O}px ${p.mid[1] * W + O}px`;
    p.hit.style.backgroundSize = `${W}px ${W * RATIO}px`; p.hit.style.backgroundPosition = `${O}px ${O}px`;
    if (p.label) p.label.style.maxWidth = `${(middle(first[p.i]).wide * W * 0.86).toFixed(0)}px`;
    if (p.film) {                                      // die Fotos füllen dieses Teil, auch wenn es gewachsen ist
      const xs = first[p.i].map((q) => q[0]), ys = first[p.i].map((q) => q[1]), x = Math.min(...xs) - 0.12, y = Math.min(...ys) - 0.12, w = Math.max(...xs) + 0.12 - x, h = Math.max(...ys) + 0.12 - y;
      p.filmAt = [x * W + O, y * W + O];
      Object.assign(p.film.style, { left: `${p.filmAt[0]}px`, top: `${p.filmAt[1]}px`, width: `${w * W}px`, height: `${h * W}px` });
    }
  }
}
new ResizeObserver(() => { size(); draw(0); }).observe(box);

let clock = 0, showAll = false, flow = 0, scrolled = scrollY;
// Umriss in Pixeln um die Mitte. Wo die Maus auf den Rand drückt, gibt er nach (Kraft und Reichweite wie auf Home).
function outline(p) {
  const force = calm || !p.near ? 0 : p.i ? 14 : 7;
  return p.pts.map(([x, y]) => {
    let dx = (x - p.mid[0]) * W, dy = (y - p.mid[1]) * W;
    if (force) { const d = Math.hypot(dx, dy), k = 1 - force * Math.exp(-((Math.hypot(dx - p.near[0], dy - p.near[1]) / 46) ** 2)) / d; dx *= k; dy *= k; }
    return [dx, dy];
  });
}
function draw(dt) {
  if (!W) return;
  clock += calm ? 0 : dt;
  if (dt) { const pace = Math.abs(scrollY - scrolled) / dt / innerHeight; scrolled = scrollY; flow += (Math.min(1, pace * 0.7) - flow) * (1 - Math.exp(-dt * 5)); }
  for (const p of pieces) {
    p.lift += (p.goal - p.lift) * (calm ? 1 : 1 - Math.exp(-dt * 7.6));             // so schnell wächst auch eine Blase auf Home
  }
  const now = shape(clock, calm ? 0 : flow), place = box.getBoundingClientRect();
  for (const p of pieces) {
    p.pts = now[p.i]; p.spot = middle(p.pts);
    p.near = mouse.x > -999 ? [mouse.x - place.left - p.x - p.mid[0] * W, mouse.y - place.top - p.y - p.mid[1] * W] : null;
    // Beim ersten Sehen fliegen die Teile von außen zusammen, das Gesicht zuerst
    p.in += (calm || clock > 0.15 + p.i * 0.09 ? 1 - p.in : 0) * (calm ? 1 : 1 - Math.exp(-dt * 4.2));
    const layer = p.i ? 0.4 + (p.i * 37 % 10) / 14 : 0.15, tx = calm ? 0 : -tilt.x * 5 * layer, ty = calm ? 0 : -tilt.y * 5 * layer;
    p.x += (tx - p.x) * (1 - Math.exp(-dt * 6)); p.y += (ty - p.y) * (1 - Math.exp(-dt * 6));
    const far = 1 - p.in, fx = (p.i ? Math.cos(p.away) : 0) * far * W * 0.34, fy = (p.i ? Math.sin(p.away) : 0.12) * far * W * 0.34;
    const turn = far * (p.i % 2 ? 16 : -14) * (p.i ? 1 : 0);
    p.el.style.transform = `translate(${(p.x + fx).toFixed(2)}px, ${(p.y + fy).toFixed(2)}px) rotate(${turn.toFixed(2)}deg)`;
    if (p.item?.film && p.goal) {
      const low = p.item.quirk === "pair", shade = low ? "transparent 38%, rgb(0 0 0 / 0.74) 72%" : "rgb(0 0 0 / 0.34), rgb(0 0 0 / 0.34)";
      p.turn = (p.turn ?? 0.8) + dt;                   // Analogfotos und Musik: eins nach dem anderen, wie beim Durchblättern. Skaten: jedes Mal ein anderes.
      if (low ? !p.shown : p.turn >= 0.8 && !(calm && p.shot >= 0)) { p.turn = 0; p.shot = ((p.shot ?? -1) + 1) % p.item.film.length; p.film.style.backgroundImage = `linear-gradient(${shade}), url("${p.item.film[p.shot]}")`; }
    }
    p.shown = Boolean(p.goal);
    if (p.item?.quirk === "fill") {                    // Kaffee läuft ein, mit einer kleinen Welle obenauf
      const want = p.goal || showAll ? 1 : 0; p.level = calm ? want : (p.level ?? 0) + (want - (p.level ?? 0)) * (1 - Math.exp(-dt * (want ? 3.4 : 6)));
      const me = p.spot, low = (me.y + me.down) * W + O + 12, high = (me.y - me.up) * W + O - 16, y = low - (low - high) * p.level, left = (me.x - 0.32) * W + O, wide = 0.64 * W;
      const pour = (ox, oy) => {
        let d = `M${(left - ox).toFixed(1)} ${(low + 40 - oy).toFixed(1)}`;
        for (let k = 0; k <= 14; k++) d += `L${(left + wide * k / 14 - ox).toFixed(1)} ${(y + Math.sin(k * 0.9 + clock * 4) * 5 * (1 - p.level * 0.4) - oy).toFixed(1)}`;
        return `path("${d}L${(left + wide - ox).toFixed(1)} ${(low + 40 - oy).toFixed(1)}Z")`;
      };
      p.wash.style.clipPath = pour(0, 0);
      if (p.film) {                                    // unter der Maus läuft das Video ein, sonst Flieder
        const on = Boolean(p.goal || (p.pouring && p.level > 0.02 && !showAll)); p.film.style.clipPath = pour(...p.filmAt);
        if (on !== Boolean(p.pouring)) { p.pouring = on; p.el.classList.toggle("is-pouring", on); const v = p.film.firstElementChild; if (on && !calm) v.play().catch(() => {}); else v.pause(); }
      }
    }
    else if (p.item?.video && Boolean(p.goal) !== Boolean(p.pouring)) {        // Zeichnen: der Stift zieht seine Linie
      p.pouring = Boolean(p.goal); p.el.classList.toggle("is-pouring", p.pouring); const v = p.film.firstElementChild; if (p.pouring && !calm) v.play().catch(() => {}); else v.pause();
    }
    p.el.style.opacity = Math.min(1, p.in * 1.6);
    p.el.style.zIndex = p.lift > 0.02 && p.i ? 3 : p.i ? 1 : 2;
    if (p.label) {                                     // Das Wort schwimmt in der Mitte und weicht dem Mauszeiger nach oben aus
      const at = [p.spot.x, p.spot.y], ease = dt ? 1 - Math.exp(-dt * 9) : 1; p.word = p.word.map((v, k) => v + (at[k] - v) * ease);
      const dx = mouse.x - place.left - p.word[0] * W, dy = mouse.y - place.top - p.word[1] * W;
      const need = p.goal && p.item?.film && p.item.quirk === "pair" ? -(p.spot.down * W - 24) * 0.68 : p.item?.video && p.goal ? (p.item.video.tone === "light" ? -(p.spot.down * W - 24) * 0.6 : (p.spot.up * W - 24) * 0.72) : p.over && dx > -70 && dx < 60 ? Math.max(0, Math.min((p.spot.up * W - 24) * 0.75, 24 - dy)) * (dy > -46 ? 1 : 0) : 0;
      p.dodge = (p.dodge ?? 0) + (need - (p.dodge ?? 0)) * (1 - Math.exp(-dt * 10));
      p.label.style.transform = `translate(${(p.word[0] * W + O).toFixed(1)}px, ${(p.word[1] * W + O - p.dodge).toFixed(1)}px) translate(-50%, -50%)`;
    }
    p.hit.style.clipPath = `path("${toPath(outline(p), p.mid[0] * W + O, p.mid[1] * W + O)}")`;
  }
}
size();
const mark = () => pieces.forEach((p) => { p.goal = p.i && (p.over || p.focus) ? 1 : 0; p.el.classList.toggle("is-direct", Boolean(p.goal)); p.el.classList.toggle("is-over", Boolean(p.over)); p.el.classList.toggle("is-open", Boolean(p.i && (p.over || p.focus || showAll))); });
for (const p of pieces) {
  p.hit.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") { p.over = true; if (!p.i) showAll = true; mark(); } });
  p.hit.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") { p.over = false; if (!p.i) showAll = false; mark(); } });
  p.hit.addEventListener("focus", () => { p.focus = p.hit.matches(":focus-visible"); mark(); });
  p.hit.addEventListener("blur", () => { p.focus = false; mark(); });
  p.hit.addEventListener("click", (e) => {
    if (!p.i) { if (e.pointerType !== "mouse") { showAll = !showAll; mark(); } return; }
    const r = box.getBoundingClientRect(); showAll = false;
    openGlimpse(p.item, outline(p), r.left + p.mid[0] * W + p.x, r.top + p.mid[1] * W + p.y, p.hit); mark();
  });
}
let before = 0, seen = false;
new IntersectionObserver(([e]) => { const was = seen; seen = e.isIntersecting; if (seen && !was) { before = performance.now(); scrolled = scrollY; requestAnimationFrame(frame); } }, { threshold: 0.15 }).observe(box);
function frame(now) { if (!seen) return; draw(Math.min(0.04, Math.max(0, now - before) / 1000)); before = now; requestAnimationFrame(frame); }
draw(calm ? 1 : 0);
