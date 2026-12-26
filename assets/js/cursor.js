// cursor.js: der eigene Mauszeiger, Felis Tag in Flieder (assets/cursor.svg).
//
// Nur bei Mausbedienung. Gezeigt wird mit der linken Ohrspitze, wie bei einem Pfeil. In Ruhe ist der Tag klein,
// über Links etwas größer, über Projektbildern groß; auf der Startseite steht dann der Einzeiler des Projekts daneben.
// Er sitzt ohne Verzögerung genau an der Maus. Bei schnellen Bewegungen legt sich das Skateboard in die Kurve.
// Ohne dieses Skript oder ohne das Bild bleibt der normale Mauszeiger des Systems.

if (window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
  const cursor = document.createElement("div");
  cursor.className = "cursor";
  cursor.setAttribute("aria-hidden", "true");
  const label = document.createElement("span");
  label.className = "cursor__label";
  const tag = new Image();
  tag.className = "cursor__tag";
  tag.alt = "";
  tag.src = new URL("../cursor.svg", import.meta.url);
  cursor.append(tag, label);
  document.body.append(cursor);

  // Mausposition merken. Auch wenn die Maus still steht, bewegen sich auf der Startseite die Bilder
  // darunter (Scrollen, Treiben); deshalb wird in jedem Bild neu geprüft, was unter der Maus liegt.
  let at = null;
  function look(element) {
    const project = element && element.closest("[data-cursor]");  // Projektbild (Startseite, Index)
    const link = element && element.closest("a, button, video");
    cursor.classList.toggle("is-project", Boolean(project));
    cursor.classList.toggle("is-link", Boolean(link) && !project);
    const text = project ? project.dataset.cursor : "";
    if (label.textContent !== text) label.textContent = text;
    // Reicht rechts der Platz nicht, steht der Text links vom Tag
    cursor.classList.toggle("is-flipped", text !== "" && at.x + label.offsetWidth + 60 > window.innerWidth);
  }

  window.addEventListener("mousemove", (event) => {
    at = { x: event.clientX, y: event.clientY };
    cursor.style.transform = `translate(${at.x}px, ${at.y}px)`;
    if (tag.naturalWidth) document.documentElement.classList.add("js-cursor");   // erst jetzt den Systemzeiger ausblenden
    look(event.target);
  });

  // Fahrtwind: Je schneller die Maus zur Seite fährt, desto weiter kippt der Tag (nicht bei reduzierter Bewegung)
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let before = null, lean = 0;
  function ride() {
    const speed = before === null ? 0 : at.x - before;
    before = at.x;
    lean += (Math.max(-20, Math.min(20, speed * 0.9)) - lean) * 0.16;
    tag.style.transform = `rotate(${lean.toFixed(2)}deg)`;
  }

  const watch = () => {
    if (at && !cursor.classList.contains("is-away")) look(document.elementFromPoint(at.x, at.y));
    if (at && !calm) ride();
    requestAnimationFrame(watch);
  };
  requestAnimationFrame(watch);

  // Verlässt die Maus das Fenster, verschwindet der Tag
  document.documentElement.addEventListener("mouseleave", () => cursor.classList.add("is-away"));
  document.documentElement.addEventListener("mouseenter", () => cursor.classList.remove("is-away"));
  window.addEventListener("mousedown", () => cursor.classList.add("is-pressed"));
  window.addEventListener("mouseup", () => cursor.classList.remove("is-pressed"));
}
