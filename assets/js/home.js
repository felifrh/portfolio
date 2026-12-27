// home.js: legt die Projektliste der Startseite auf einen großen, stark angeschnittenen Kreis.
//
// Im HTML steht eine ganz normale Liste mit Links. Dieses Skript ordnet dieselben Listenpunkte
// als Bilder auf einem Kreisbogen an: am Desktop nebeneinander, auf dem Handy untereinander.
// Der Bogen ist endlos: Nach dem letzten Projekt kommt wieder das erste. Er treibt langsam in die
// Richtung weiter, in die zuletzt gescrollt wurde. Die Seite selbst scrollt dabei nicht; Mausrad,
// Wischen und Pfeiltasten bewegen nur den Bogen. Die Links bleiben mit der Tab-Taste erreichbar.
//
// Projekte in Arbeit (content/progress.json) laufen als weiche Blasen auf einer eigenen, weiteren Umlaufbahn mit.
// Fertige Projekte haben harte Kanten, unfertige einen Umriss, der noch in Bewegung ist. Ein Klick öffnet den
// Einblick (glimpse.js).
//
// Bei reduzierter Bewegung tut dieses Skript nichts: Dann bleibt die Startseite die schlichte Liste.

import { tilt } from "./pointer.js";   // Mausposition, -1 bis 1
import { contour, toPath, openGlimpse, glimpse, mouse } from "./glimpse.js";

const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const stage = document.querySelector(".home__stage");

// Manche Projekte zeigen ihr großes Bild oben auf der Projektseite in einem anderen Ausschnitt (cover.hero, build.py
// schreibt ihn als data-hero). Damit beim Seitenwechsel nichts springt, wandert das Bild schon beim Wachsen dorthin.
// Die Rechnung ist dieselbe wie in covers.css: erst der Ausschnitt im Rahmen (ew × eh), dann der auf der Projektseite (fw × fh).
function heroTransform(big, fw, fh, ew, eh) {
  if (!big.dataset.hero) return "none";
  const [shape, zoom, wideX, wideY, at, wide, tallX, tallY] = big.dataset.hero.split(" ").map(Number);
  const tall = fw <= fh, x = tall ? tallX : wideX, y = tall ? tallY : wideY;
  const clamp = (low, value, high) => Math.max(low, Math.min(high, value));
  const w = Math.max(fw * wide, fh * shape * zoom), h = w / shape;
  const left = clamp(fw - w, fw / 2 - x * w, 0), top = clamp(fh - h, at * fh - y * h, 0);
  const image = big.querySelector("img"), w0 = image.offsetWidth, h0 = image.offsetHeight;
  const left0 = (fw - ew) / 2 + image.offsetLeft, top0 = (fh - eh) / 2 + image.offsetTop;
  const s = w / w0;
  return `matrix(${s}, 0, 0, ${s}, ${left + w / 2 - left0 - w0 / 2}, ${top + h / 2 - top0 - h0 / 2})`;
}

if (stage && !calm) {
  const tiles = [...stage.querySelectorAll(".row")];
  const covers = tiles.map((tile) => tile.querySelector(".cover"));
  const links = tiles.map((tile) => tile.querySelector("a"));
  const label = stage.querySelector(".home__label");   // Handy: Titel des vorderen Bildes, bleibt immer sichtbar
  const count = tiles.length;
  const bubbles = [...stage.querySelectorAll(".sat")];  // Projekte in Arbeit
  const progress = JSON.parse(document.getElementById("progress").textContent);

  // ---------- Stellschrauben ----------
  const SPACING = 0.86;    // Abstand zweier Bilder auf dem Bogen, als Anteil der Bildgröße (unter 1 = überlappt)
  const RADIUS = 1.6;      // Kreisradius, als Vielfaches der Fensterbreite (Handy: Fensterhöhe mal 0.9)
  const TURN = 0.5;        // wie stark sich die Bilder mit dem Kreis mitdrehen (0 = gar nicht, 1 = ganz)
  const SMALL = 0.86;      // Größe der Bilder, die nicht vorn sind
  const FADED = 0.4;       // Deckkraft der Bilder, die nicht vorn sind
  const LEAN = 5;          // wie weit sich das vordere Bild der Maus oder dem Handy zuneigt, in Grad
  const SHIFT = 2.5;       // wie weit sich das Bild in seinem Rahmen verschiebt, in Prozent
  const SOFTNESS = 0.11;   // Weichheit des Scrollens: kleiner = weicher und träger
  const DRIFT = 0.045;     // Tempo des Treibens, in Projekten pro Sekunde
  const WHEEL = 1 / 450;   // Mausrad: Projekte pro Pixel Scrollweg
  const STICKY = 0.45;     // Magnet: so stark wird das Scrollen mitten auf einem Projekt gebremst (1 = gar nicht)
  const REACH = 0.3;       // Magnet: wie weit (in Projekten) die Bremse um die Mitte herum wirkt
  const SNAP = 0.09;       // Magnet: wie schnell das Bild einrastet, wenn nicht mehr gescrollt wird (größer = schneller)
  const BIAS = 0.42;       // Magnet: Er rastet in Scrollrichtung ein: Ab ca. 0.08 Projekten Weg geht es zum nächsten, kleines Wackeln nicht
  const SETTLE = 160;      // Magnet: so lange (ms) ohne Eingabe, bis es einrastet
  const REST = 1200;       // Magnet: so lange (ms) bleibt ein eingerastetes Projekt stehen, bevor das Treiben weitergeht

  let vertical, radius, tileSize;
  let target = 0;          // wohin der Bogen will (wächst endlos, 3.0 = viertes Projekt vorn)
  let position = 0;        // wo er gerade ist, läuft weich hinterher
  let direction = 1;       // letzte Scrollrichtung, in die das Treiben weiterläuft
  let speed = 0;           // Schwung nach dem Wischen, klingt zum Treiben hin ab
  let paused = false;      // Maus auf einem Bild oder Finger auf der Bühne
  let leaving = false;     // ein Projekt wurde angeklickt
  let lastInput = 0;       // wann zuletzt gescrollt, gewischt oder eine Taste gedrückt wurde
  let snapping = false;    // nach einer Eingabe: das nächste Projekt rastet ein
  let holdUntil = 0;       // bis dahin steht ein eingerastetes Projekt still
  let last = performance.now();
  let flow = 0;            // wie schnell sich das Rad gerade dreht (0 bis 1): je schneller, desto flüssiger die Blasen
  let previous = null;     // Stellung des Rads im vorigen Bild
  const placed = tiles.map(() => ({ scale: 1, turn: 0 }));   // aktuelle Größe und Drehung jedes Bildes
  const hover = tiles.map(() => ({ on: false, amount: 0 }));  // Maus über dem Bild: es wächst leicht
  let leanX = 0, leanY = 0;                                   // geglättete Neigung

  document.documentElement.classList.add("js-home");

  function measure() {
    vertical = window.innerWidth < 900;
    tileSize = vertical ? tiles[0].offsetHeight : tiles[0].offsetWidth;   // Größe kommt aus dem CSS (--tile)
    radius = vertical ? window.innerHeight * 0.9 : window.innerWidth * RADIUS;
  }

  // Abstand eines Bildes zum vorderen Platz, über das Ende der Liste hinweg gerechnet (endlos)
  const distanceOf = (i, at) => ((((i - at) % count) + count * 1.5) % count) - count / 2;

  function frame(now) {
    const seconds = Math.min(0.05, (now - last) / 1000);
    last = now;
    // Magnet: Hört die Eingabe auf, klingt der Schwung ab und das nächste Projekt rastet weich in der Mitte ein.
    // Danach steht es kurz still (REST), dann treibt der Bogen langsam weiter.
    if (snapping && now - lastInput > SETTLE && !leaving) {
      speed *= 0.9;
      if (Math.abs(speed) < 0.3) {
        const goal = Math.round(target + direction * BIAS);      // in Scrollrichtung einrasten
        target += (goal - target) * SNAP;
        if (Math.abs(goal - target) < 0.002) {
          target = goal; snapping = false; speed = 0; holdUntil = now + REST;
        }
      }
    }
    if (!paused && !leaving && !glimpse.open && now >= holdUntil) {
      speed += (direction * DRIFT - speed) * 0.04;          // Schwung klingt ab, das Treiben bleibt
      target += speed * seconds;
    } else if (snapping) {
      target += speed * seconds;                            // auch mit der Maus auf dem Bild klingt der Schwung ab
    }
    position += (target - position) * SOFTNESS;
    leanX += (tilt.x - leanX) * 0.08;
    leanY += (tilt.y - leanY) * 0.08;

    const angleStep = (tileSize * SPACING) / radius;        // Winkel zwischen zwei Bildern
    let front = 0, nearest = Infinity;

    tiles.forEach((tile, i) => {
      const distance = distanceOf(i, position);
      const far = Math.abs(distance);
      if (far < nearest) { nearest = far; front = i; }

      // "focus": 1 = ganz vorn, 0 = ein Platz oder weiter weg, dazwischen ein weicher Bogen
      const focus = (1 + Math.cos(Math.min(1, far) * Math.PI)) / 2;
      const angle = distance * angleStep;
      const along = Math.sin(angle) * radius;               // Weg entlang des Bogens
      const away = (1 - Math.cos(angle)) * radius;          // Weg vom Scheitel des Kreises weg
      const x = vertical ? -away : along;
      const y = vertical ? along : away;
      hover[i].amount += ((hover[i].on ? 1 : 0) - hover[i].amount) * 0.12;
      const scale = (SMALL + (1 - SMALL) * focus - Math.max(0, far - 1) * 0.03) * (1 + 0.03 * hover[i].amount);
      const turn = (vertical ? -angle : angle) * TURN;
      placed[i] = { scale, turn };

      // Räumliche Wirkung: Das vordere Bild neigt sich leicht zur Maus (oder mit dem Handy),
      // und das Foto verschiebt sich in seinem Rahmen ein wenig dagegen.
      const lean = `rotateY(${leanX * LEAN * focus}deg) rotateX(${-leanY * LEAN * focus}deg)`;
      tile.style.transform = `translate(${x}px, ${y}px) perspective(1400px) rotate(${turn}rad) ${lean} scale(${scale})`;
      tile.style.setProperty("--shift-x", `${-leanX * SHIFT * focus}%`);
      tile.style.setProperty("--shift-y", `${-leanY * SHIFT * focus}%`);

      // Deckkraft: vorn voll, daneben zurückgenommen, zum Rand hin ganz ausgeblendet
      tile.style.opacity = (FADED + (1 - FADED) * focus) * Math.min(1, Math.max(0, 2.6 - far));
      // Feste Reihenfolge wie bei aufgefächerten Karten: Jedes Bild liegt über seinem Vorgänger.
      // Die Reihenfolge zweier sichtbarer Bilder wechselt nie, deshalb springt nichts nach vorn.
      tile.style.zIndex = 500 + Math.round(distance * 10);
      tile.style.pointerEvents = far < 3 ? "" : "none";
      tile.style.setProperty("--label", far < 1.6 ? 1 : 0);          // Titel nur bei den mittleren Bildern
    });

    // ---------- Projekte in Arbeit ----------
    // Eine eigene, weitere Umlaufbahn um denselben Mittelpunkt. Sie hängt an derselben Stellung wie das Rad,
    // läuft aber langsamer: gleiche Bewegung, andere Tiefe.
    flow += (Math.min(1, Math.abs(position - (previous ?? position)) * 30) - flow) * 0.08; previous = position;
    const t = now / 1000, gap = vertical ? window.innerHeight * 0.62 : window.innerWidth * 0.56;
    bubbles.forEach((sat, j) => {
      const n = bubbles.length, size = sat.offsetWidth;
      const slot = ((((j + 0.35 - position * 0.42) % n) + n * 1.5) % n) - n / 2;
      const lift = vertical ? window.innerWidth * [0.33, 0.27, 0.35][j % 3] : tileSize * [0.375, 0.33, 0.4][j % 3] + 24;
      const orbit = radius + lift, a = (slot * gap) / orbit;
      const along = Math.sin(a) * orbit, away = radius - Math.cos(a) * orbit;
      const bob = Math.sin(t * 0.8 + j * 2) * 7;
      const x = (vertical ? -away : along) + leanX * -14, y = (vertical ? along : away + 10) + bob + leanY * -10;
      // nie über die Navigation: am Desktop bleibt die Blase darunter, auf dem Handy blendet sie vorher aus
      const top = window.innerHeight / 2 + y - size * 0.44, low = vertical ? y : y + Math.max(0, 62 - top);
      sat.style.opacity = vertical ? Math.max(0, Math.min(1, (top - 34) / 44)) : 1;
      sat.style.pointerEvents = Number(sat.style.opacity) < 0.4 ? "none" : "";
      sat.style.transform = `translate(${x - size / 2}px, ${low - size / 2}px)`;
      const r = sat.getBoundingClientRect();
      const near = Math.hypot(mouse.x - r.left - size / 2, mouse.y - r.top - size / 2);
      const stretch = 1 + flow * 0.22;                                     // beim Drehen zieht er sich in Laufrichtung
      sat.grow = (sat.grow ?? 1) + ((sat.matches(":hover, :focus-visible") ? 1.22 : 1) - (sat.grow ?? 1)) * 0.12;
      const s = size * 0.8 * sat.grow;
      sat.points = contour(vertical ? s : s * stretch, vertical ? s * stretch : s / Math.sqrt(stretch), { n: 2.15, amp: 0.055 + flow * 0.05, t: t * 1.1, seed: j * 1.7,
        dent: { x: mouse.x - r.left - size / 2, y: mouse.y - r.top - size / 2, force: near < size ? 14 : 0, reach: 46 } });
      const d = toPath(sat.points, size / 2, size / 2);
      sat.firstElementChild.style.clipPath = `path("${d}")`;
      sat.querySelectorAll("path").forEach((p) => p.setAttribute("d", d));
    });

    tiles.forEach((tile, i) => tile.classList.toggle("is-front", i === front));
    if (label.dataset.shown !== String(front)) {
      label.dataset.shown = front;
      label.textContent = tiles[front].querySelector(".row__title").textContent;
    }
    requestAnimationFrame(frame);
  }

  function nudge(amount) {             // den Bogen um 'amount' Projekte bewegen
    target += amount;
    if (amount) direction = Math.sign(amount);
  }

  // ---------- Eingaben ----------
  // Mausrad: Mitten auf einem Projekt bremst der Magnet, weiter weg läuft es frei.
  window.addEventListener("wheel", (event) => {
    if (glimpse.open) return;
    const away = Math.abs(target - Math.round(target));                     // 0 = genau in der Mitte, 0.5 = dazwischen
    const grip = STICKY + (1 - STICKY) * Math.min(1, away / REACH);
    nudge((event.deltaY + event.deltaX) * WHEEL * grip);
    lastInput = event.timeStamp; snapping = true; speed = 0;
  }, { passive: true });

  window.addEventListener("keydown", (event) => {
    const steps = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (steps && !glimpse.open) { target = Math.round(target); nudge(steps); speed = 0; lastInput = event.timeStamp; snapping = true; }
  });

  let touch = null;
  stage.addEventListener("touchstart", (event) => {
    paused = true; speed = 0;
    touch = { at: vertical ? event.touches[0].clientY : event.touches[0].clientX, time: event.timeStamp };
  }, { passive: true });
  stage.addEventListener("touchmove", (event) => {
    const at = vertical ? event.touches[0].clientY : event.touches[0].clientX;
    const moved = (touch.at - at) / (tileSize * SPACING);
    const seconds = Math.max(0.001, (event.timeStamp - touch.time) / 1000);
    nudge(moved);
    speed = moved / seconds;                                 // Schwung für das Loslassen
    touch = { at, time: event.timeStamp };
  }, { passive: true });
  stage.addEventListener("touchend", (event) => {
    paused = false; speed = Math.max(-4, Math.min(4, speed));
    lastInput = event.timeStamp; snapping = true;            // der Schwung klingt ab, dann rastet es ein
  });

  tiles.forEach((tile, i) => {
    // Treiben pausiert, solange die Maus über einem Bild ist
    tile.addEventListener("mouseenter", () => { paused = true; hover[i].on = true; });
    tile.addEventListener("mouseleave", () => { paused = false; hover[i].on = false; });
    // Tastatur: Wer mit Tab zu einem Projekt springt, bekommt es nach vorn geholt
    links[i].addEventListener("focus", () => { target += distanceOf(i, target); speed = 0; });
    // Klick: Das Bild wächst zur Projektseite
    links[i].addEventListener("click", (event) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;   // neuer Tab usw.
      event.preventDefault();
      if (!leaving) open(i);
    });
  });

  // ---------- Übergang zur Projektseite ----------
  // Das angeklickte Bild wächst an den Platz, an dem die Projektseite beginnt: oben, volle Breite.
  // Erst danach wird die Seite gewechselt. Dort steht dasselbe Bild an derselben Stelle und gleitet
  // dann an seinen Platz unter dem Titel (assets/js/enter.js).
  //
  // Damit das flüssig läuft, wird nichts neu angeordnet: Eine Kopie des Bildes liegt von Anfang an
  // in ihrer Endgröße da und wird nur verkleinert gezeigt und beschnitten ('transform', 'clip-path').
  function open(i) {
    leaving = true;
    const wait = (ms) => new Promise((done) => setTimeout(done, ms));
    const ratio = Number(covers[i].dataset.ratio);           // Seitenverhältnis des Bildausschnitts (Fokus)
    const fw = window.innerWidth, fh = stage.offsetHeight * 0.92;      // Ziel: oben, volle Breite, 92 % Höhe
    const ew = Math.max(fw, fh * ratio), eh = ew / ratio;    // Rahmen im Seitenverhältnis des Ausschnitts, der das Ziel überdeckt

    const big = covers[i].cloneNode(true);
    big.className = `${covers[i].className} home__grow`;
    Object.assign(big.style, { left: `${(fw - ew) / 2}px`, top: `${(fh - eh) / 2}px`, width: `${ew}px`, height: `${eh}px` });

    // Start: genau dort und so groß wie das Bild auf dem Bogen
    const box = covers[i].getBoundingClientRect();
    const tw = covers[i].offsetWidth * placed[i].scale, th = covers[i].offsetHeight * placed[i].scale;
    const k = Math.max(tw / ew, th / eh);
    const start = {
      transform: `translate(${box.left + box.width / 2 - fw / 2}px, ${box.top + box.height / 2 - fh / 2}px) rotate(${placed[i].turn}rad) scale(${k})`,
      clipPath: `inset(${(eh - th / k) / 2}px ${(ew - tw / k) / 2}px)`,
    };
    const end = { transform: "none", clipPath: `inset(${(eh - fh) / 2}px ${(ew - fw) / 2}px)` };

    document.body.append(big);
    stage.classList.add("is-leaving");
    const timing = { duration: 1000, easing: "cubic-bezier(0.65, 0, 0.2, 1)", fill: "forwards" };
    const grow = big.animate([start, end], timing);
    // Das Foto war im Rahmen leicht vergrößert und verschoben (siehe oben); das läuft dabei aus.
    big.querySelector("img").animate([{ transform: getComputedStyle(covers[i].querySelector("img")).transform }, { transform: heroTransform(big, fw, fh, ew, eh) }], timing);

    // Währenddessen das große Bild laden, das auch die Projektseite zeigt. Erst wenn es da ist
    // (höchstens 1,5 Sekunden warten), wird gewechselt: So bleibt beim Wechsel nichts leer.
    const image = big.querySelector("img");
    const large = new Image();
    large.srcset = image.srcset; large.sizes = "150vw";
    const loaded = large.decode().then(() => (image.sizes = "150vw")).catch(() => {});

    // Wo wir waren, merkt sich der Browser-Verlauf (history.state) für "Zurück". Das ist kein Gerätespeicher.
    try { history.replaceState({ homeFront: i }, ""); } catch (error) { /* egal */ }

    // "?enter" in der Adresse sagt der Projektseite: mit Übergang beginnen (sie entfernt es sofort wieder).
    Promise.all([grow.finished, Promise.race([loaded, wait(1500)])]).then(() => (location.href = links[i].href + "?enter"));
  }

  // "Zurück" im Browser: Startseite wieder in den Ausgangszustand bringen
  window.addEventListener("pageshow", (event) => {
    if (!event.persisted) return;
    document.querySelector(".home__grow")?.remove();
    stage.classList.remove("is-leaving");
    leaving = false;
  });
  // Startposition: Kommt man von einer Projektseite über den Namen oben, steht "?at=<projekt>" in der Adresse
  // (build.py). Dann steht dieses Projekt vorn. Sonst gilt, was der Verlauf beim Zurückgehen gemerkt hat.
  // Beides kommt ohne Gerätespeicher aus. Die Adresse wird danach wieder bereinigt.
  const wanted = new URLSearchParams(location.search).get("at");
  let remembered = Number(history.state && history.state.homeFront) || 0;
  if (wanted) {
    const found = links.findIndex((link) => link.pathname === "/work/" + wanted + "/");
    if (found >= 0) remembered = found;
    history.replaceState(history.state, "", location.pathname + location.hash);
  }
  target = position = remembered;

  bubbles.forEach((sat) => {
    sat.addEventListener("mouseenter", () => (paused = true));
    sat.addEventListener("mouseleave", () => (paused = false));
    sat.addEventListener("click", () => {
      const r = sat.getBoundingClientRect();
      openGlimpse(progress[sat.dataset.item], sat.points, r.left + r.width / 2, r.top + r.height / 2, sat);
    });
  });
  window.addEventListener("resize", measure);
  measure();
  requestAnimationFrame(frame);

  // Links von Projektseiten: "?show=<titel>" öffnet den Einblick eines Projekts in Arbeit, sobald seine Blase gezeichnet ist.
  // Ohne Bewegung (Liste statt Bogen) führt der Zusatz "#progress-title" im selben Link zum Abschnitt "In progress".
  const show = new URLSearchParams(location.search).get("show");
  const shown = show && [...bubbles].find((sat) => progress[sat.dataset.item].title.toLowerCase().replaceAll(" ", "-") === show);
  if (show) history.replaceState(history.state, "", location.pathname);
  const arrived = performance.now();
  const reveal = () => (shown.points && performance.now() - arrived > 700 ? shown.click() : requestAnimationFrame(reveal));
  if (shown) requestAnimationFrame(reveal);
}
