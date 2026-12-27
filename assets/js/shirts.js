// shirts.js: Übersicht aller Shirts auf der Projektseite Active Wear.
//
// Ein Shirt nach dem anderen, von selbst und endlos: erst die analogen, dann die digitalen, nach dem letzten wieder
// das erste. Analogue und Digital springen zum ersten Shirt der jeweiligen Art. Die Shirts sind so ausgerichtet, dass
// die Klammern immer an derselben Stelle sitzen; beim Wechsel schwingt das neue kurz nach.
// Titel, Thema, Funktion und Bildmotiv stehen im HTML als Liste (aus content/projects/active-wear.json). Ohne JavaScript bleibt
// diese Liste stehen. Bei reduzierter Bewegung läuft nichts von selbst.

const PAUSE = 6000;                                        // so lange bleibt ein Shirt stehen
const box = document.querySelector(".shirts"), list = document.querySelector(".shirts-list");
const $ = (selector) => box.querySelector(selector);
const text = (item, selector) => item.querySelector(selector)?.textContent ?? "";
const shirts = [...list.children].map((item) => ({
  src: item.dataset.src, kind: item.dataset.kind, title: text(item, "b"), topic: text(item, "span"), work: text(item, "i"), image: text(item, "small"),
}));
const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const frame = $(".shirts__frame"), front = $(".shirts__front"), back = $(".shirts__back");
let at = 0, playing = !calm, visible = false, timer = 0, turn = 0;

// Bild erst fertig laden, dann zeigen: So blitzt beim Wechsel nichts auf
async function load(shirt) {
  const img = new Image();
  img.sizes = "(max-width: 600px) 100vw, 62vh";
  img.srcset = `${shirt.src}-640.webp 640w, ${shirt.src}-1200.webp 1200w`;
  img.src = `${shirt.src}-640.webp`;
  await img.decode().catch(() => {});
  return img.currentSrc || img.src;
}

async function show(step = 0) {
  const shirt = shirts[at], mine = ++turn;
  clearTimeout(timer);
  const src = await load(shirt);
  if (mine !== turn) return;                               // inzwischen wurde weitergeklickt
  if (step && !calm) {
    back.src = front.src;
    back.hidden = false;
    back.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 260, easing: "ease-in", fill: "forwards" });
    front.animate([
      { opacity: 0, transform: `rotate(${step * 2.2}deg)` },
      { opacity: 1, offset: 0.35 },
      { transform: `rotate(${step * -0.7}deg)`, offset: 0.7 },
      { opacity: 1, transform: "none" },
    ], { duration: 760, easing: "cubic-bezier(.3, .6, .3, 1)" });
  }
  front.src = src;
  front.alt = `White shirt "${shirt.title}", front, with a black screen print`;
  box.classList.toggle("is-digital", shirt.kind === "digital");
  for (const button of box.querySelectorAll("[data-kind]")) button.setAttribute("aria-pressed", String(button.dataset.kind === shirt.kind));
  $(".shirts__count p").textContent = `${at + 1} / ${shirts.length}`;
  $("h3").textContent = shirt.title;
  $(".shirts__topic").textContent = shirt.topic;
  $(".shirts__work").textContent = shirt.work;
  $(".shirts__image").textContent = shirt.image && `Print: ${shirt.image}`;
  if (visible) load(shirts[(at + 1) % shirts.length]);     // das nächste schon holen
  wait();
}

function wait() {
  clearTimeout(timer);
  if (playing && visible) timer = setTimeout(() => move(1), PAUSE);
}

function move(step) {
  at = (at + step + shirts.length) % shirts.length;
  show(step);
}

function toggle(on) {
  playing = on;
  $(".shirts__stop").textContent = on ? "Pause" : "Play";
  $(".shirts__about").setAttribute("aria-live", on ? "off" : "polite");   // läuft es von selbst, liest der Screenreader nicht dauernd vor
  wait();
}

for (const button of box.querySelectorAll("[data-step]")) button.addEventListener("click", () => move(Number(button.dataset.step)));
for (const button of box.querySelectorAll("[data-kind]")) button.addEventListener("click", () => {
  if (shirts[at].kind === button.dataset.kind) return;
  at = shirts.findIndex((shirt) => shirt.kind === button.dataset.kind);
  show(1);
});
$(".shirts__stop").addEventListener("click", () => toggle(!playing));
box.addEventListener("keydown", (event) => {
  const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
  if (step) { event.preventDefault(); move(step); }
});

// Shirt: ein Klick zeigt das nächste, Wischen nach rechts das vorige
let from = null, swiped = false;
frame.addEventListener("pointerdown", (event) => { from = event.clientX; swiped = false; });
frame.addEventListener("pointerup", (event) => {
  const way = from === null ? 0 : event.clientX - from;
  from = null;
  if (Math.abs(way) > 30) { swiped = true; move(way > 0 ? -1 : 1); }
});
frame.addEventListener("click", () => { if (!swiped) move(1); swiped = false; });
frame.addEventListener("pointercancel", () => (from = null));
frame.addEventListener("dragstart", (event) => event.preventDefault());

list.hidden = true;
box.hidden = false;
new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; if (visible) load(shirts[(at + 1) % shirts.length]); wait(); }, { threshold: 0.3 }).observe(frame);
toggle(playing);
show();
