// vimeo.js: spielt einen Film, der bei Vimeo liegt, direkt auf der Projektseite.
//
// Zuerst steht dort nur ein eigenes Standbild. Erst der Klick lädt den Player von Vimeo (mit "dnt=1",
// also ohne Nachverfolgung), vorher geht nichts an Vimeo. Mit gedrückter Strg-, Cmd- oder Umschalttaste
// verhält sich der Link normal und öffnet vimeo.com.

for (const link of document.querySelectorAll(".vimeo")) {
  link.addEventListener("click", (event) => {
    if (event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    const { width, height } = link.querySelector("img").attributes;
    const player = document.createElement("iframe");
    player.className = "vimeo-player";
    player.src = `https://player.vimeo.com/video/${link.dataset.vimeo}?autoplay=1&dnt=1`;
    player.title = link.dataset.title;
    player.allow = "autoplay; fullscreen; picture-in-picture";
    player.style.aspectRatio = `${width.value} / ${height.value}`;
    link.replaceWith(player);
    player.focus({ preventScroll: true });
  });
}
