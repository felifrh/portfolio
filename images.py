#!/usr/bin/env python3
"""
images.py: bringt die Bilder aus dem Vault in Webgröße ins Repository.

Aufruf:   python3 images.py "/Pfad/zum/Vault/00_Allgemein/Attachements"
Eingabe:  die Bildnamen, die in content/projects/*.json stehen (cover.file, media[].file).
          Videos übernimmt videos.py.
Ausgabe:  assets/media/<slug>/<name>-<breite>.webp  und  assets/media/manifest.json

Warum so: Nur Bilder, die in einer Datendatei genannt sind, landen im öffentlichen
Repository. Die Originale (bis 15 MB) bleiben im Vault. Beim Neuspeichern fallen alle
Metadaten weg (EXIF, GPS, Kameradaten). Braucht Pillow und numpy:  pip3 install pillow numpy
"""
import json, re, sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageOps

ROOT = Path(__file__).parent
OUT = ROOT / "assets" / "media"
WIDTHS = [640, 1200, 2000]      # Breiten für srcset
MAX_EDGE = 2400                 # längste Kante, PRD Abschnitt 9
Image.MAX_IMAGE_PIXELS = None   # die Originale sind groß, das ist gewollt


def clean_name(filename):
    """'ddw26_36_FFerch.jpg' -> 'ddw26-36-fferch' (sprechende, sichere Dateinamen)."""
    return re.sub(r"[^a-z0-9]+", "-", Path(filename).stem.lower()).strip("-")


def apply_edit(image, change):
    """Zuschnitt und Tonwerte aus content/image-edits.json. Die Originale im Vault bleiben unverändert.
    crop: [x0, y0, x1, y1] · gain: Faktor für Rot, Grün, Blau · black, white: Tonwertgrenzen (0 bis 255)
    gamma: über 1 hellt die Mitten auf · sat: Farbsättigung · widths: zusätzliche Breiten, wenn das Bild vergrößert gezeigt wird"""
    if "crop" in change:
        image = image.crop(change["crop"])
    if {"gain", "black", "white", "gamma", "sat"} & change.keys():
        x = np.asarray(image, dtype=np.float32) * np.array(change.get("gain", [1, 1, 1]), dtype=np.float32)
        black, white = change.get("black", 0), change.get("white", 255)
        x = np.clip((x - black) / (white - black), 0, 1) ** (1 / change.get("gamma", 1))
        grey = (x * np.array([0.299, 0.587, 0.114], dtype=np.float32)).sum(axis=2, keepdims=True)
        x = np.clip(grey + (x - grey) * change.get("sat", 1), 0, 1)
        image = Image.fromarray((x * 255 + 0.5).astype(np.uint8))
    return image


def wanted_images(project):
    """Alle Bilder, die ein Projekt nennt (Cover und Abschnitte), ohne Videos."""
    items = [project["cover"]]
    for section in project["sections"]:
        items += [m for m in section.get("media", []) if m.get("type") != "video"]      # auch Standbilder von Vimeo-Filmen
    return items


def main(source_dir):
    source_dir = Path(source_dir)
    edits = json.loads((ROOT / "content" / "image-edits.json").read_text(encoding="utf-8"))
    manifest_file = OUT / "manifest.json"
    # Vorhandene Einträge bleiben stehen (videos.py schreibt in dieselbe Datei)
    manifest = json.loads(manifest_file.read_text(encoding="utf-8")) if manifest_file.exists() else {}
    for path in sorted((ROOT / "content" / "projects").glob("*.json")):
        project = json.loads(path.read_text(encoding="utf-8"))
        slug = project["slug"]
        (OUT / slug).mkdir(parents=True, exist_ok=True)
        items = wanted_images(project)
        for filename in dict.fromkeys(m["file"] for m in items):   # jede Datei nur einmal
            found = list(source_dir.rglob(filename))
            if not found:
                print(f"FEHLT  {slug}: {filename}")
                continue
            image = ImageOps.exif_transpose(Image.open(found[0]))
            image = image.convert("RGBA" if "A" in image.getbands() else "RGB")   # freigestellte Bilder bleiben durchsichtig
            change = edits.get(f"{slug}/{filename}", {})
            image = apply_edit(image, change)
            w, h = image.size
            # Breiten so begrenzen, dass keine Kante über MAX_EDGE geht und nichts vergrößert wird
            # Ausnahme Cover: Es füllt das ganze Fenster und wird dabei vergrößert,
            # deshalb zählt bei ihm nur die Breite, auch im Hochformat.
            is_cover = filename == project["cover"]["file"]
            limit = w if is_cover else min(w, int(MAX_EDGE * min(1, w / h)))
            widths = sorted({min(x, limit) for x in WIDTHS + change.get("widths", [])})
            # "version" hängt am Dateinamen, damit Browser nach einer Änderung nicht das alte Bild zeigen
            name = clean_name(filename) + (f"-{change['version']}" if "version" in change else "")
            for width in widths:
                target = OUT / slug / f"{name}-{width}.webp"
                if not target.exists():
                    resized = image.resize((width, round(h * width / w)), Image.LANCZOS)
                    resized.save(target, "WEBP", quality=80, method=6)  # ohne exif= : keine Metadaten
            manifest[f"{slug}/{filename}"] = {"name": name, "w": w, "h": h, "widths": widths}
            print(f"ok     {slug}: {filename} -> {widths}")
    manifest_file.write_text(json.dumps(manifest, indent=2, ensure_ascii=False), encoding="utf-8")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(sys.argv[1])
