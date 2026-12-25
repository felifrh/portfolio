// about.js: die Bewegung der About-Seite und der Mail-Link zum Lebenslauf.
//
// 1. E-Mail-Adresse: Die Buchstaben weichen der Bewegung der Maus ein wenig aus und kommen zur Ruhe,
//    sobald die Maus stillsteht. Auf dem Handy reagieren sie auf die Neigung.
//
// Außerdem setzt dieses Skript die Adresse (auch im Link "PDF CV upon request") erst im Browser zusammen (Schutz vor Spam-Sammlern)
// und macht sie zum Link, der das Mail-Programm öffnet. Bei reduzierter Bewegung steht alles still.

import { tilt } from "./pointer.js";

const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// ---------- E-Mail-Adresse zusammensetzen ----------
const mail = document.querySelector(".mail");
const address = `${mail.dataset.user}@${mail.dataset.domain}`;
mail.href = `mailto:${address}`;
mail.setAttribute("aria-label", `Write an email to ${address}`);
// Jeder Buchstabe bekommt ein eigenes Element, damit er sich einzeln bewegen kann.
// Der Text bleibt echter Text: markierbar und kopierbar.
mail.replaceChildren(...[...address].map((letter) => {
  const span = document.createElement("span");
  span.textContent = letter;
  span.setAttribute("aria-hidden", "true");
  return span;
}));
// Link "PDF CV upon request": öffnet eine Mail an dieselbe Adresse, mit Betreff
const cvRequest = document.querySelector(".cv-request");
if (cvRequest) {
  cvRequest.href = `mailto:${cvRequest.dataset.user}@${cvRequest.dataset.domain}?subject=${encodeURIComponent("PDF CV request")}`;
}
const letters = [...mail.children].map((element) => ({ element, x: 0, y: 0 }));

if (!calm) {
  let mouse = { x: -9999, y: -9999 }, before = { x: 0, y: 0, tiltX: 0, tiltY: 0 };
  let pushX = 0, pushY = 0;                          // aktuelle Bewegung der Maus (oder des Handys)

  window.addEventListener("mousemove", (event) => (mouse = { x: event.clientX, y: event.clientY }));

  function frame() {
    // Buchstaben: Wie schnell bewegt sich die Maus gerade? Steht sie still, wird das zu null.
    const moved = mouse.x > -9999
      ? { x: mouse.x - before.x, y: mouse.y - before.y }
      : { x: (tilt.x - before.tiltX) * 600, y: (tilt.y - before.tiltY) * 600 };   // Handy: Änderung der Neigung
    before = { x: mouse.x, y: mouse.y, tiltX: tilt.x, tiltY: tilt.y };
    pushX += (moved.x - pushX) * 0.2;
    pushY += (moved.y - pushY) * 0.2;

    for (const letter of letters) {
      const box = letter.element.getBoundingClientRect();
      const distance = mouse.x > -9999
        ? Math.hypot(box.left + box.width / 2 - letter.x - mouse.x, box.top + box.height / 2 - letter.y - mouse.y)
        : 0;
      const near = Math.exp(-distance / 260);          // nur Buchstaben in der Nähe der Maus reagieren
      const wantX = Math.max(-16, Math.min(16, pushX * near * 0.9));
      const wantY = Math.max(-16, Math.min(16, pushY * near * 0.9));
      letter.x += (wantX - letter.x) * 0.12;
      letter.y += (wantY - letter.y) * 0.12;
      letter.element.style.transform = `translate(${letter.x.toFixed(2)}px, ${letter.y.toFixed(2)}px)`;
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

// ---------- Farbe der Navigation ----------
// Hell, solange eine dunkle Fläche unter ihr liegt: der schwarze Contact-Block oder das Foto.
// (Am Desktop steht das Foto unterhalb der Navigation, dort bleibt sie dunkel.)
const nav = document.querySelector(".nav");
const dark = new Set();
const underNav = new IntersectionObserver((entries) => {
  for (const { target, isIntersecting } of entries) isIntersecting ? dark.add(target) : dark.delete(target);
  nav.classList.toggle("nav--on-dark", dark.size > 0);
}, { rootMargin: "-3% 0px -96% 0px" });   // es zählt nur ein schmaler Streifen auf Höhe der Navigation
document.querySelectorAll(".portrait, .contact").forEach((area) => underNav.observe(area));
