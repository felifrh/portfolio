#!/usr/bin/env python3
"""
og.py: erzeugt die Vorschaubilder zum Teilen (1200 x 630) und das Favicon.

Aufruf:   python3 og.py
Eingabe:  content/projects/*.json (Cover und Fokusbereich), assets/media/ (die größten WebP-Dateien)
Ausgabe:  assets/og/<slug>.jpg, assets/og/default.jpg, favicon.svg, favicon.ico, favicon-32.png, apple-touch-icon.png
Braucht Pillow und cairosvg. Läuft nur, wenn sich ein Cover ändert. Das Web-Icon entsteht mit in favicon().
"""
import json
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).parent
MEDIA = json.loads((ROOT / "assets/media/manifest.json").read_text(encoding="utf-8"))
OUT = ROOT / "assets/og"
OUT.mkdir(parents=True, exist_ok=True)
RATIO = 1200 / 630


def og_image(project):
    cover = project["cover"]
    info = MEDIA[f"{project['slug']}/{cover['file']}"]
    width = max(info["widths"])
    path = ROOT / f"assets/media/{project['slug']}/{info['name']}-{width}.webp"
    img = Image.open(path).convert("RGB")
    s = img.width / info["w"]                       # Fokus liegt in Pixeln des Originals
    x0, y0, x1, y1 = (v * s for v in cover.get("og", cover["focus"]))
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    w, h = x1 - x0, y1 - y0
    if w / h < RATIO: w = h * RATIO                 # auf 1200:630 erweitern, nie verkleinern
    else:             h = w / RATIO
    if w > img.width:  w, h = img.width, img.width / RATIO
    if h > img.height: w, h = img.height * RATIO, img.height
    left = min(max(cx - w / 2, 0), img.width - w)
    top = min(max(cy - h / 2, 0), img.height - h)
    crop = img.crop((round(left), round(top), round(left + w), round(top + h))).resize((1200, 630), Image.LANCZOS)
    crop.save(OUT / f"{project['slug']}.jpg", quality=82, optimize=True)


def favicon():
    """Felis Katze, gefüllt wie der Mauszeiger (assets/cursor.svg), quadratisch gerahmt. Die PNGs brauchen cairosvg."""
    import cairosvg, io
    drawing = (ROOT / "assets/cursor.svg").read_text(encoding="utf-8")
    paths = drawing[drawing.index("<path"):drawing.index("</svg>")]
    svg = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="-6 -67 882 882">{paths}</svg>'
    (ROOT / "favicon.svg").write_text(svg, encoding="utf-8")
    cairosvg.svg2png(svg.encode(), write_to=str(ROOT / "favicon-32.png"), output_width=32, output_height=32)
    # favicon.ico im Hauptordner: Danach fragen Browser auch ohne Verweis, vor allem Safari und ältere
    small = [Image.open(io.BytesIO(cairosvg.svg2png(svg.encode(), output_width=n, output_height=n))).convert("RGBA") for n in (48, 32, 16)]
    small[0].save(ROOT / "favicon.ico", sizes=[(48, 48), (32, 32), (16, 16)], append_images=small[1:])
    # iPhone und iPad runden das Symbol selbst ab und zeigen keine Durchsicht: weißer Grund mit etwas Rand
    cat = Image.open(io.BytesIO(cairosvg.svg2png(svg.encode(), output_width=144, output_height=144))).convert("RGBA")
    tile = Image.new("RGB", (180, 180), "#ffffff"); tile.paste(cat, (18, 18), cat); tile.save(ROOT / "apple-touch-icon.png")


if __name__ == "__main__":
    projects = [json.loads(p.read_text(encoding="utf-8")) for p in (ROOT / "content/projects").glob("*.json")]
    for p in projects:
        og_image(p)
    (OUT / "default.jpg").write_bytes((OUT / "equal-matter.jpg").read_bytes())
    favicon()
    print(len(projects), "Vorschaubilder, Favicon geschrieben")
