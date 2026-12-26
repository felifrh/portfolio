// tag.js: Felis Tag im Einblick "The cat" auf About zeichnet sich selbst.
// tag-time.png enthält pro Bildpunkt, wann ihn die Tinte erreicht (Rot) und wie deckend er ist (Grün).
// Beim ersten Öffnen fließt die Tinte die Linien entlang. Ein Klick lässt die Katze auf ihrem Skateboard losrollen.
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
for (const tag of document.querySelectorAll(".tag")) {
  const still = tag.querySelector("img");
  if (calm) continue;
  const map = new Image();
  const ink = () => map.decode().then(() => {
    const canvas = document.createElement("canvas"), pen = canvas.getContext("2d", { willReadFrequently: true });
    canvas.width = map.width; canvas.height = map.height; pen.drawImage(map, 0, 0);
    const data = pen.getImageData(0, 0, map.width, map.height).data, out = pen.createImageData(map.width, map.height);
    for (let i = 0; i < data.length; i += 4) { out.data[i] = 14; out.data[i + 1] = 14; out.data[i + 2] = 16; }
    pen.clearRect(0, 0, map.width, map.height); canvas.setAttribute("aria-hidden", "true");
    still.after(canvas); still.style.opacity = 0;
    let begin = 0;
    function draw(now) {
      begin ||= now;
      const t = Math.min(1, (now - begin) / 2600), at = (t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2) * 262;
      for (let i = 0; i < data.length; i += 4) out.data[i + 3] = data[i + 1] * Math.max(0, Math.min(1, (at - data[i]) / 6));
      pen.putImageData(out, 0, 0);
      if (t < 1) requestAnimationFrame(draw); else tag.classList.add("is-signed");
    }
    requestAnimationFrame(draw);
  }).catch(() => { still.style.opacity = 1; });
  // Die Karte wird erst geladen, wenn der Tag zum ersten Mal zu sehen ist
  const seen = new IntersectionObserver(([e]) => {
    if (!e.isIntersecting) return;
    seen.disconnect(); still.style.opacity = 0; map.src = new URL("../tag/tag-time.png", import.meta.url); ink();
  }, { threshold: 0.6 });
  seen.observe(tag);
  tag.addEventListener("click", () => {
    if (!tag.classList.contains("is-signed") || tag.getAnimations().length) return;
    const box = tag.getBoundingClientRect(), out = innerWidth - box.left + 60, back = -box.right - 60;
    tag.animate([
      { transform: "none", easing: "ease-out" },
      { transform: "translateX(-26px) rotate(-7deg)", offset: 0.12, easing: "cubic-bezier(0.5, 0, 0.9, 0.6)" },
      { transform: `translateX(${out}px) rotate(3deg)`, offset: 0.52, easing: "steps(1, end)" },
      { transform: `translateX(${back}px) rotate(3deg)`, offset: 0.53, easing: "cubic-bezier(0.1, 0.6, 0.3, 1)" },
      { transform: "translateX(18px) rotate(-3deg)", offset: 0.93, easing: "ease-in-out" },
      { transform: "none" }], { duration: 3400 });
  });
}

