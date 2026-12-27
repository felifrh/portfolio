#!/usr/bin/env python3
"""
build.py: erzeugt alle HTML-Seiten aus den Datendateien.

Aufruf:   python3 build.py
Eingabe:  content/site.json, content/projects/*.json, assets/media/manifest.json
          (das Manifest schreiben images.py und videos.py: Maße aller Bilder und Videos)
Ausgabe:  index.html (Home), index/index.html (Index), work/<slug>/index.html (Projekte), about/index.html,
          assets/css/covers.css (Bildausschnitte der Cover)

Warum so: Navigation, Fußzeile und Seitenkopf stehen nur hier, einmal. Ein neues Projekt
ist eine neue Datei in content/projects/. Das Skript braucht nur Python, keine Pakete.
Die erzeugten Dateien werden mit committet, GitHub Pages liefert sie ohne Bauschritt aus.
"""
import hashlib
import json
import re
from html import escape as e
from pathlib import Path

ROOT = Path(__file__).parent
SITE = json.loads((ROOT / "content/site.json").read_text(encoding="utf-8"))
MEDIA = json.loads((ROOT / "assets/media/manifest.json").read_text(encoding="utf-8"))
ABOUT = json.loads((ROOT / "content/about.json").read_text(encoding="utf-8"))
PROGRESS = json.loads((ROOT / "content/progress.json").read_text(encoding="utf-8"))
# Eigener Stempel für das Web-Icon: Er ändert sich nur mit dem Icon, sonst laden Browser es nach jeder Änderung neu
ICON = hashlib.sha256((ROOT / "favicon.svg").read_bytes()).hexdigest()[:8]
TAGS = {tag["id"]: tag["label"] for tag in SITE["tags"]}


# ---------- Daten laden ----------

def load_projects():
    """Alle Projekte, sortiert wie im Index: jüngstes Jahr zuerst, bei Gleichstand 'order' (E4)."""
    projects = [json.loads(p.read_text(encoding="utf-8"))
                for p in (ROOT / "content/projects").glob("*.json")]
    for project in projects:
        unknown = [t for t in project["tags"] if t not in TAGS]
        assert not unknown, f"{project['slug']}: unbekannter Tag {unknown} (siehe content/site.json)"
        assert len(project["tags"]) <= 2, f"{project['slug']}: höchstens zwei Tags"
    return sorted(projects, key=lambda p: (-p["sortKey"], p.get("order", 0)))


# ---------- Bausteine ----------

def rich(text):
    """Text für HTML. **So** geschriebene Wörter werden fett, zum Beispiel die Namen der Exponate.
    [Text](Adresse) wird ein Link."""
    text = re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", e(text))
    return re.sub(r"\[([^\]]+)\]\(([^)]+)\)", r'<a href="\2">\1</a>', text)


def listed(item):
    """Ein Eintrag unter "Exhibitions & presentations": nur Text, oder mit Link:
    "text" ist verlinkt, "more" steht als einfacher Text dahinter."""
    if isinstance(item, str):
        return f"<li>{e(item)}</li>"
    return f'<li><a href="{e(item["url"])}" rel="noopener">{e(item["text"])}</a>{e(item.get("more", ""))}</li>'


def vimeo(slug, item):
    """Film, der bei Vimeo liegt: zuerst nur ein eigenes Standbild mit Link. Erst beim Klick lädt vimeo.js den
    Player, vorher geht nichts an Vimeo. Ohne JavaScript öffnet der Link den Film auf vimeo.com."""
    return (f'<a class="vimeo" href="https://vimeo.com/{item["vimeo"]}" rel="noopener" data-vimeo="{item["vimeo"]}" data-title="{e(item["title"])}">'
            f'{picture(slug, item, "(min-width: 900px) 55vw, 100vw")}<span class="vimeo__play"><svg viewBox="0 0 12 14" aria-hidden="true"><path d="M0 0v14l12-7z"/></svg>Play film'
            f'{f" <small>{e(item["length"])}</small>" if "length" in item else ""}</span><span class="vimeo__note">Loads from Vimeo</span></a>')

def picture(slug, item, sizes, lazy=True):
    """<img> mit mehreren Breiten. Breite und Höhe stehen dabei, damit beim Laden nichts springt."""
    info = MEDIA[f"{slug}/{item['file']}"]
    base = f"{{root}}assets/media/{slug}/{info['name']}"
    srcset = ", ".join(f"{base}-{w}.webp {w}w" for w in info["widths"])
    loading = ' loading="lazy" decoding="async"' if lazy else ' fetchpriority="high" decoding="sync"'
    return (f'<img src="{base}-{info["widths"][-1]}.webp" srcset="{srcset}" sizes="{sizes}" '
            f'width="{info["w"]}" height="{info["h"]}" alt="{e(item["alt"])}"{loading}>')


def video(slug, item):
    """<video>, das direkt auf der Seite läuft. Im HTML stehen immer die Bedienelemente des Browsers,
    damit es auch ohne JavaScript bedienbar ist. video.js macht aus "loop" eine stumme Schleife, "auto" startet stumm von selbst und behält die Bedienelemente (für den Ton)."""
    info = MEDIA[f"{slug}/{item['file']}"]
    base = f"{{root}}assets/media/{slug}/{info['name']}"
    loop = " muted loop" if item["mode"] in ("loop", "auto") else ""
    return (f'<video data-mode="{item["mode"]}" controls playsinline preload="none"{loop} '
            f'poster="{base}-poster.webp" width="{info["w"]}" height="{info["h"]}" style="--ratio:{info["w"] / info["h"]:.4f}" '
            f'aria-label="{e(item["alt"])}"><source src="{base}.mp4" type="video/mp4"></video>')


def ratio(slug, item):
    """Seitenverhältnis eines Bilds oder Videos: Breite durch Höhe. Unter 1 ist es ein Hochformat."""
    info = MEDIA[f"{slug}/{item['file']}"]
    return info["w"] / info["h"]


def is_small(slug, item):
    """Kleine Bilder (unter 1000 px) stehen am Handy zu zweit nebeneinander."""
    return item.get("type") != "video" and ("small" in item or MEDIA[f"{slug}/{item['file']}"]["w"] < 1000)


def figure(slug, item, share=0.55, solo=False, small=False):
    """Ein Bild oder Video eines Abschnitts. 'share' ist sein Anteil an der Fensterbreite am Desktop,
    damit der Browser die passende Bildgröße lädt."""
    is_video = item.get("type") == "video"
    names = []
    if small:
        names.append("small")
    if solo:
        names.append("solo")
    css = f' class="{" ".join(names)}"' if names else ""
    if "vimeo" in item:
        content = vimeo(slug, item)
    elif is_video:
        content = video(slug, item)
    else:
        content = picture(slug, item, f"(min-width: 900px) {round(share * 100)}vw, 100vw")
    return f'<figure{css} style="--ratio:{ratio(slug, item):.4f}">{content}</figure>'


def media_rows(slug, items):
    """Ordnet die Bilder eines Abschnitts so, dass sie rechts immer bündig abschließen (Entscheidung Feli, 26.12.).
    In einer Reihe sind alle gleich hoch und füllen zusammen die Breite, nichts wird beschnitten:
    - ein Querformat, oder zwei Querformate untereinander: so breit wie die Spalte neben dem Text
    - ein einzelnes Hochformat: rechts am Rand
    - zwei Hochformate: eine Reihe neben dem Text
    - gemischte Formate oder viele Bilder: Reihen über die volle Breite unter dem Text
    Gibt das HTML zurück und ob der Abschnitt die volle Breite braucht."""
    shapes = [ratio(slug, m) for m in items]
    if len(items) == 1:
        return figure(slug, items[0], solo=shapes[0] < 1), False
    if len(items) == 2 and min(shapes) >= 1.2:
        return "".join(figure(slug, m) for m in items), False
    wide = sum(shapes) > 1.7
    rows = [items]
    if len(items) > 3 and sum(shapes) > 4:                 # zu viel für eine Reihe: auf zwei verteilen
        half = len(items) // 2
        rows = [items[:half], items[half:]]
    pairs = [m["file"] for m in items if is_small(slug, m)]
    pairs = pairs[:len(pairs) // 2 * 2]                    # ohne Partner bleibt kein Bild in halber Breite allein
    html = []
    for row in rows:
        total = sum(ratio(slug, m) for m in row)
        space = 0.95 if wide else 0.55
        figures = "".join(figure(slug, m, space * ratio(slug, m) / total, small=m["file"] in pairs) for m in row)
        many = " media-row--many" if len(row) > 2 else ""
        html.append(f'<div class="media-row{many}" style="--sum:{total:.4f}">{figures}</div>')
    return "".join(html), wide


def hero_crop(project):
    """Eigener Ausschnitt für das große Bild oben auf der Projektseite ("cover.hero"), sonst None.
    point: Punkt im Bild (Pixel), at: Höhe im Rahmen, auf der er liegt (0 oben, 1 unten),
    zoom: Vergrößerung in hohen Rahmen (Handy), damit dort Spielraum zum Verschieben bleibt.
    wide: dasselbe für breite Rahmen (Desktop), 1 heißt volle Bildbreite. tall: anderer Punkt für hohe Rahmen.
    Je kleiner 'at', desto länger bleibt das Motiv beim Scrollen sichtbar, bevor die nächste Ebene es verdeckt."""
    spec = project["cover"].get("hero")
    if not spec:
        return None
    info = MEDIA[f"{project['slug']}/{project['cover']['file']}"]
    x, y = spec["point"]
    tall_x, tall_y = spec.get("tall", spec["point"])
    return (info["w"] / info["h"], spec["zoom"], x / info["w"], y / info["h"], spec["at"],
            spec.get("wide", 1), tall_x / info["w"], tall_y / info["h"])


def cover(project, sizes, lazy=True, extra=""):
    """Cover als Ausschnitt: das volle Bild liegt in einem Rahmen, covers.css schiebt es zurecht.
    'data-ratio' ist das Seitenverhältnis des Fokusbereichs (home.js braucht es für den Klick-Übergang)."""
    x0, y0, x1, y1 = project["cover"]["focus"]
    big = hero_crop(project)
    data = f' data-hero="{" ".join(f"{v:.4f}" for v in big)}"' if big else ""
    return (f'<span class="cover cover--{project["slug"]} {extra}" data-ratio="{(x1 - x0) / (y1 - y0):.4f}"{data}>'
            f'{picture(project["slug"], project["cover"], sizes, lazy)}</span>')


def preload_cover(project):
    """Das große Bild oben auf der Projektseite schon im <head> anfordern, damit es beim Übergang von Home da ist."""
    info = MEDIA[f"{project['slug']}/{project['cover']['file']}"]
    base = f"{{root}}assets/media/{project['slug']}/{info['name']}"
    srcset = ", ".join(f"{base}-{w}.webp {w}w" for w in info["widths"])
    return f'  <link rel="preload" as="image" imagesrcset="{srcset}" imagesizes="150vw" fetchpriority="high">\n'


def try_it(slug, number, item):
    """Abschnitt zum Ausprobieren (nur bei "tryIt" in der Projektdatei). Anleitung und Knöpfe sind verborgen,
    bis clay.js läuft: Ohne JavaScript oder WebGL steht nur das Standbild da."""
    buttons = "".join(f'<button type="button" data-gesture="{key}" aria-pressed="{str(i == 0).lower()}">{e(label)}</button>'
                      for i, (key, label) in enumerate(item["gestures"].items()))
    return f"""    <section class="layer layer--try" aria-labelledby="s{number}">
      <h2 class="layer__label" id="s{number}">{number:02d} / {e(item["label"])}</h2>
      <div class="layer__grid">
        <div class="layer__text">
          <p class="try__hint" hidden>{e(item["text"])}</p>
        </div>
        <div class="layer__media">
          <figure class="try">
            <div class="clay"><img src="{{root}}assets/media/{slug}/{item["still"]}" width="840" height="1050" alt="{e(item["alt"])}" loading="lazy" decoding="async"></div>
            <div class="try__set" role="group" aria-label="Choose a gesture" hidden>{buttons}</div>
          </figure>
        </div>
      </div>
    </section>"""


def shirts(slug, items):
    """Übersicht der Shirts bei Active Wear ("shirts" in einem Abschnitt): ein Shirt nach dem anderen, gesteuert von
    shirts.js. Ohne "work" gilt ein Shirt als analog; die analogen stehen zuerst. Ohne JavaScript steht die Liste da."""
    base = f"{{root}}assets/media/{slug}/shirts/"
    rows = "\n".join(
        f'          <li data-src="{base}{s["file"]}" data-kind="{"digital" if s.get("work") else "analogue"}"><b>{e(s["title"])}</b> '
        f'<span>{e(s["topic"])}</span>{f" <i>{e(s['work'])}</i>" if s.get("work") else ""}{f" <small>{e(s['image'])}</small>" if s.get("image") else ""}</li>' for s in items)
    first = items[0]
    return f"""      <div class="shirts" hidden>
        <div class="shirts__kinds" role="group" aria-label="Kind of shirt"><button type="button" data-kind="analogue">Analogue</button><button type="button" data-kind="digital">Digital</button></div>
        <button type="button" class="shirts__frame" aria-label="Next shirt"><img class="shirts__back" alt="" width="1200" height="1190" hidden><img class="shirts__front" src="{base}{first["file"]}-640.webp" alt="" width="1200" height="1190" loading="lazy" decoding="async"></button>
        <div class="shirts__count"><button type="button" data-step="-1">Previous</button><p></p><button type="button" data-step="1">Next</button></div>
        <div class="shirts__about"><h3></h3><p class="shirts__topic"></p><p class="shirts__work"></p><p class="shirts__image"></p></div>
        <button type="button" class="shirts__stop">Pause</button>
      </div>
      <ol class="shirts-list">
{rows}
      </ol>"""


def turn(previous, following):
    """Das Seitenende: die Nachbarprojekte, gekippt wie auf Home. Das Bild ist hier nur Schmuck, der Titel steht darunter."""
    def card(project, label, side):
        silent = {**project, "cover": {**project["cover"], "alt": ""}}
        return (f'<a class="turn__card turn__card--{side}" href="{{root}}work/{project["slug"]}/">{cover(silent, "45vw")}'
                f'<span class="turn__label">{label}</span><span class="turn__title">{e(project["title"])}</span></a>')
    return (f'<nav class="turn" aria-label="Projects">{card(previous, "Previous", "prev")}{card(following, "Next", "next")}'
            f'<a class="turn__all" href="{{root}}index/">All projects</a></nav>')


def tag_labels(project):
    return " · ".join(TAGS[t] for t in project["tags"])


def asset_version():
    """Kurzer Stempel aus dem Inhalt aller CSS- und JS-Dateien. Er hängt als '?v=...' an den Links, damit der
    Browser nach jeder Änderung die neuen Dateien holt und nichts Altes aus dem Zwischenspeicher nimmt
    (GitHub Pages erlaubt bis zu 10 Minuten Zwischenspeicher). Die Dateien, die andere Skripte laden
    (z. B. pointer.js), ändern sich selten und haben keinen eigenen Stempel."""
    digest = hashlib.sha1()
    for path in sorted((ROOT / "assets").glob("css/*.css")) + sorted((ROOT / "assets").glob("js/*.js")):
        digest.update(path.read_bytes())
    return digest.hexdigest()[:8]


def person():
    """Wer hinter der Seite steht, für Suchmaschinen (schema.org). Nur Angaben, die auch sichtbar auf der Seite stehen."""
    return {"@type": "Person", "@id": SITE["url"] + "/#feli", "name": SITE["name"], "alternateName": "Feli Ferch", "url": SITE["url"] + "/",
            "image": SITE["url"] + "/assets/media/about/portrait-wide.webp", "jobTitle": "Interaction Designer", "description": SITE["description"],
            "affiliation": {"@type": "CollegeOrUniversity", "name": "Pforzheim University", "alternateName": "Hochschule Pforzheim"},
            "sameAs": [link["url"] for link in ABOUT["contact"]["links"] if link["url"].startswith("https://")]}


def website():
    return {"@type": "WebSite", "@id": SITE["url"] + "/#site", "name": SITE["name"], "alternateName": ["Feli Ferch", "feliferch.com"],
            "url": SITE["url"] + "/", "inLanguage": "en", "publisher": {"@id": SITE["url"] + "/#feli"}}


def work(project):
    """Ein Projekt für Suchmaschinen. Steht im Team „with …“, wird die Person mitgenannt."""
    url, team = f"{SITE['url']}/work/{project['slug']}/", project["facts"].get("Team", "")
    makers = [{"@type": "Person", "@id": SITE["url"] + "/#feli", "name": SITE["name"], "url": SITE["url"] + "/"}]
    if team.startswith("with "):
        makers.append({"@type": "Person", "name": team.removeprefix("with ")})
    return [{"@type": "CreativeWork", "@id": url + "#work", "name": project["title"], "description": project["oneLiner"], "url": url,
             "image": f"{SITE['url']}/assets/og/{project['slug']}.jpg", "creator": makers, "keywords": [TAGS[t] for t in project["tags"]]},
            {"@type": "BreadcrumbList", "itemListElement": [
                {"@type": "ListItem", "position": 1, "name": "Projects", "item": SITE["url"] + "/index/"},
                {"@type": "ListItem", "position": 2, "name": project["title"], "item": url}]}]


def page(root, title, description, body, body_class="", scripts=(), early_script="", head_extra="", path=None, og_image="assets/og/default.jpg", home_href="", frames="'none'", data=None, index=True):
    """Das Gerüst jeder Seite. 'root' ist der Weg zurück zur obersten Ebene, z. B. '../../'."""
    v = asset_version()
    script_tags = "\n".join(f'  <script type="module" src="{root}assets/js/{s}?v={v}"></script>'
                            for s in ("nav.js", "cursor.js", *scripts))
    # Ein "frühes" Skript läuft, bevor die Seite gezeichnet wird (nur enter.js auf den Projektseiten).
    early = f'  <script src="{root}assets/js/{early_script}?v={v}"></script>\n' if early_script else ""
    # Teilen: Open Graph und Twitter Card. Adressen müssen absolut sein, deshalb SITE["url"].
    share = ""
    if path is not None:
        url, image = SITE["url"] + path, SITE["url"] + "/" + og_image
        share = (f'  <link rel="canonical" href="{url}">\n'
                 f'  <meta property="og:type" content="website">\n  <meta property="og:site_name" content="{e(SITE["name"])}">\n'
                 f'  <meta property="og:title" content="{e(title)}">\n  <meta property="og:description" content="{e(description)}">\n'
                 f'  <meta property="og:url" content="{url}">\n  <meta property="og:image" content="{image}">\n'
                 f'  <meta property="og:image:width" content="1200">\n  <meta property="og:image:height" content="630">\n'
                 f'  <meta name="twitter:card" content="summary_large_image">\n')
    if not index:
        share += '  <meta name="robots" content="noindex">\n'
    if data:                                               # für Suchmaschinen, auf der Seite nicht zu sehen
        share += f'  <script type="application/ld+json">{json.dumps({"@context": "https://schema.org", "@graph": data}, ensure_ascii=False).replace("</", "<\\/")}</script>\n'
    html = f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>{e(title)}</title>
  <meta name="description" content="{e(description)}">
  <meta http-equiv="Content-Security-Policy" content="default-src 'self'; img-src 'self' data:; media-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self'; font-src 'self'; base-uri 'self'; form-action 'none'; frame-src {frames}">
  <meta name="referrer" content="strict-origin-when-cross-origin">
{share}  <link rel="icon" href="{root}favicon.ico?v={ICON}" sizes="16x16 32x32 48x48">
  <link rel="icon" href="{root}favicon.svg?v={ICON}" type="image/svg+xml" sizes="any">
  <link rel="icon" href="{root}favicon-32.png?v={ICON}" sizes="32x32" type="image/png">
  <link rel="apple-touch-icon" href="{root}apple-touch-icon.png?v={ICON}">
  <link rel="preload" href="{root}assets/fonts/InstrumentSans-Variable.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="stylesheet" href="{root}assets/css/site.css?v={v}">
  <link rel="stylesheet" href="{root}assets/css/covers.css?v={v}">
{head_extra}{early}{script_tags}
</head>
<body class="{body_class}">
  <a class="skip" href="#main">Skip to content</a>
  <header class="nav">
    <a class="nav__name" href="{root}{home_href}">{e(SITE["name"])}</a>
    <nav aria-label="Main">
      <a href="{root}index/">Index</a>
      <a href="{root}about/">About</a>
      <a href="{root}about/#contact">Contact</a>
    </nav>
  </header>
{body}
</body>
</html>
"""
    return html.replace("{root}", root)


FOOTER = """<footer class="footer">
      <span>© Felicitas Ferch</span>
      <a href="{root}legal/">Legal</a>
    </footer>"""


def write(path, html):
    target = ROOT / path
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(html, encoding="utf-8")
    print("geschrieben:", path)


# ---------- Seiten ----------

def project_page(project, previous, following):
    slug = project["slug"]
    film = any("vimeo" in m for s in project["sections"] for m in s.get("media", []))
    facts = "\n".join(f"        <div><dt>{e(k)}</dt><dd>{e(v)}</dd></div>" for k, v in project["facts"].items())

    layers = []
    for number, section in enumerate(project["sections"], start=1):
        text = "\n".join(f"          <p>{rich(p)}</p>" for p in section["text"])
        media, wide = media_rows(slug, section["media"]) if section.get("media") else ("", False)
        kind = " layer--wide" if wide else ""
        extra = ""
        if "shirts" in section:                            # nur Active Wear: zuerst die Übersicht, darunter Text und Zeichnung zum Aufbau
            media = f'<div class="anatomy">{(ROOT / "content/shirt-structure.html").read_text(encoding="utf-8")}</div>'
            extra = shirts(slug, section["shirts"]) + "\n"
            kind = " layer--shirts"
        layers.append(f"""    <section class="layer{kind}" aria-labelledby="s{number}">
      <h2 class="layer__label" id="s{number}">{number:02d} / {e(section["label"])}</h2>
{extra}      <div class="layer__grid">
        <div class="layer__text">
{text}
        </div>
        <div class="layer__media">
          {media}
        </div>
      </div>
    </section>""")

    if "tryIt" in project:
        layers.append(try_it(slug, len(layers) + 1, project["tryIt"]))

    last = len(layers) + 1
    exhibitions = "".join(listed(x) for x in project.get("exhibitions", []))
    links = "".join(f'<li><a href="{e(l["url"])}" rel="noopener">{e(l["label"])}</a></li>' for l in project.get("links", []))

    body = f"""  <main id="main" class="layers">
    <header class="layer layer--intro">
      <div class="intro">
        <p class="intro__tags">{e(tag_labels(project))}</p>
        <h1 class="intro__title">{e(project["title"])}</h1>
        <p class="intro__line">{e(project["oneLiner"])}</p>
        <dl class="facts">
{facts}
        </dl>
      </div>
      {cover(project, "150vw", lazy=False, extra="hero")}
    </header>
{chr(10).join(layers)}
    <section class="layer layer--end" aria-labelledby="s{last}">
      <h2 class="layer__label" id="s{last}">{last:02d} / Exhibitions &amp; links</h2>
      <div class="end">
        {f'<div><h3>Exhibitions &amp; presentations</h3><ul>{exhibitions}</ul></div>' if exhibitions else ''}
        {f'<div><h3>Links</h3><ul>{links}</ul></div>' if links else ''}
      </div>
      {turn(previous, following)}
    {FOOTER}
    </section>
  </main>"""
    title = f'{project["searchTitle"]} – {SITE["name"]}'       # steht im Browser-Tab und bei Google, nicht auf der Seite
    return page("../../", title, project["oneLiner"], body, "page-project", scripts=["layers.js", "video.js", *(["clay.js"] if "tryIt" in project else []), *(["vimeo.js"] if film else []), *(["shirts.js"] if any("shirts" in s for s in project["sections"]) else [])],
                path=f"/work/{slug}/", og_image=f"assets/og/{slug}.jpg", head_extra=preload_cover(project), frames="https://player.vimeo.com" if film else "'none'",
                early_script="enter.js", home_href=f"?at={slug}", data=work(project))


def project_rows(projects, sizes="(min-width: 900px) 22rem, 5rem", cursor_label=False):
    """Die Projektliste. Sie steht als normale Liste im HTML und ist ohne JavaScript benutzbar.
    'sizes' sagt dem Browser, wie breit das Cover gezeigt wird (Index klein, Home groß).
    'data-cursor' macht den Mauszeiger über der Zeile groß; mit 'cursor_label' steht der Einzeiler (oneLiner) daneben."""
    rows = []
    for number, p in enumerate(projects, start=1):
        rows.append(f"""      <li class="row" data-tags="{' '.join(p['tags'])}">
        <a href="{{root}}work/{p['slug']}/" data-cursor="{e(p['oneLiner']) if cursor_label else ''}">
          <span class="row__num">{number:02d}</span>
          {cover(p, sizes)}
          <span class="row__title">{e(p['title'])}</span>
          <span class="row__meta">{e(p['year'])}<br>{e(tag_labels(p))}</span>
        </a>
      </li>""")
    return "\n".join(rows)


def index_page(projects):
    buttons = '<button type="button" data-tag="" aria-pressed="true">All</button>' + "".join(
        f'<button type="button" data-tag="{tag["id"]}" aria-pressed="false">{e(tag["label"])}</button>'
        for tag in SITE["tags"])
    body = f"""  <main id="main" class="index">
    <h1 class="visually-hidden">Index of projects</h1>
    <div class="filter" role="group" aria-label="Filter projects by tag">{buttons}</div>
    <ol class="rows">
{project_rows(projects)}
    </ol>
    {FOOTER}
  </main>"""
    return page("../", f'Projects – {SITE["name"]}, Interaction Designer', "All projects by Felicitas Ferch.", body, "page-index",
                scripts=["filter.js", "preview.js"], path="/index/")


def json_block(name, items):
    """Inhalte für ein Skript, als Datenblock in der Seite. Bildpfade bekommen dabei den Weg zu assets/media/
    und werden geprüft, damit kein Bild fehlt."""
    def place(value):
        if isinstance(value, dict):
            return {k: place(v) for k, v in value.items()}
        if isinstance(value, list):
            return [place(v) for v in value]
        if isinstance(value, str) and value.startswith(("personal/", "progress/")):
            assert (ROOT / "assets/media" / value).exists(), f"{name}: {value} fehlt in assets/media"
            return "{root}assets/media/" + value
        return value
    data = json.dumps(place(items), ensure_ascii=False).replace("</", "<\\/")
    return f'<script type="application/json" id="{name}">{data}</script>'


def glimpse_panel(tag=False):
    """Leeres Gerüst für den Einblick, glimpse.js füllt es. Mit 'tag' gehört Felis Tag dazu (nur About)."""
    cat = ('<div class="glimpse__tag" hidden><button type="button" class="tag" aria-label="My tag: a cat in a cup on a skateboard. '
           'Press to let it roll."><img src="{root}assets/tag/tag.svg" width="870" height="748" alt=""></button></div>') if tag else ""
    return f"""  <div class="glimpse" role="dialog" aria-modal="true" aria-labelledby="glimpse-title" hidden>
    <div class="glimpse__inner">
      <div><p class="glimpse__state"></p><h2 id="glimpse-title"></h2><p class="glimpse__text"></p><p class="glimpse__count" hidden></p><button type="button">Close</button></div>
      <div class="glimpse__media" role="group" aria-label="Pictures" tabindex="0" hidden></div>{cat}
    </div>
  </div>"""


def home_page(projects):
    """Home ist dieselbe Liste wie der Index, sortiert nach 'homeOrder'. home.js legt die Listenpunkte
    auf einen Kreisbogen; ohne JavaScript und bei reduzierter Bewegung bleibt es die Liste.
    Projekte in Arbeit (content/progress.json) sind dort Blasen, in der Liste ein eigener Abschnitt mit Text."""
    ordered = sorted(projects, key=lambda p: p.get("homeOrder", 99))
    bubbles = "".join(f'<button type="button" class="sat" data-item="{i}"><span class="sat__body"><img src="{{root}}assets/media/{item["thumb"]}" alt=""></span>'
                      f'<svg aria-hidden="true"><path/></svg><span class="sat__label">{e(item["title"])}</span></button>' for i, item in enumerate(PROGRESS))
    plain = "\n".join(f'          <li><h3>{e(item["title"])}</h3><p class="progress__state">{e(item["state"])}</p><p>{e(item["text"])}</p></li>' for item in PROGRESS)
    body = f"""  <main id="main" class="index home">
    <h1 class="visually-hidden">{e(SITE["name"])}</h1>
    <div class="home__stage">
      <ol class="rows">
{project_rows(ordered, "(min-width: 900px) 50vw, 80vw", cursor_label=True)}
      </ol>
      <section class="progress" aria-labelledby="progress-title">
        <h2 id="progress-title">In progress</h2>
        <ul>
{plain}
        </ul>
      </section>
      <div class="sats">{bubbles}</div>
      <p class="home__label" aria-hidden="true"></p>
    </div>
    {FOOTER}
  </main>
{glimpse_panel()}
{json_block("progress", PROGRESS)}"""
    return page("./", SITE["searchTitle"], SITE["searchDescription"], body, "page-home", scripts=["home.js"], path="/", data=[website(), person()])


def about_page():
    """About und Contact auf einer Seite. Der Inhalt steht in content/about.json. Oben das Porträt aus sechs Teilen
    (portrait.js, Inhalt unter "pieces"), darunter der Lebenslauf zum Aufklappen, dann Contact."""
    contact = ABOUT["contact"]
    data = f'data-user="{e(contact["emailUser"])}" data-domain="{e(contact["emailDomain"])}"'
    paragraphs = "\n".join(f"        <p>{e(p)}</p>" for p in ABOUT["text"])
    blocks = []
    for section in ABOUT["sections"]:
        items = []
        for item in section["items"]:
            meta = item["meta"] or item["lead"]                    # ohne Zeitangabe steht das Thema links
            lead = f'<span class="cv__lead">{e(item["lead"])}</span> ' if item["meta"] else ""
            text = f'<span class="cv__text">{e(item["text"])}</span>' if item["text"] else ""
            items.append(f'          <li><span class="cv__meta">{e(meta)}</span><span>{lead}{text}</span></li>')
        items = "\n".join(items)
        blocks.append(f"""      <details>
        <summary><h2>{e(section["title"])}</h2><span aria-hidden="true">{len(section["items"]):02d}</span></summary>
        <ul>
{items}
        </ul>
      </details>""")
    links = "".join(f'<li><a href="{e(l["url"])}" rel="noopener">{e(l["label"])}</a></li>' for l in contact["links"])
    body = f"""  <main id="main" class="about">
    <h1 class="visually-hidden">About {e(SITE["name"])}</h1>
    <div class="hello">
      <p class="hello__line">{e(ABOUT["headline"])}</p>
      <figure class="portrait">
        <div class="portrait__pieces"><img src="{{root}}assets/media/about/portrait-wide.webp" width="1442" height="1680" alt="{e(ABOUT["photoAlt"])}" fetchpriority="high"></div>
        <figcaption>Pick a piece</figcaption>
      </figure>
      <div class="hello__text">
{paragraphs}
      </div>
    </div>
    <div class="cv">
{chr(10).join(blocks)}
      <p><a class="cv-request" href="#contact" {data}>{e(ABOUT["cv"]["label"])}</a></p>
    </div>
    <section class="contact" id="contact" aria-labelledby="contact-title">
      <span class="contact__ground" aria-hidden="true"></span>
      <h2 class="contact__label" id="contact-title">Contact</h2>
      <p class="contact__text">{e(contact["text"])}</p>
      <a class="mail" href="#contact" {data}>{e(contact["emailUser"])} [at] {e(contact["emailDomain"])}</a>
      <ul class="contact__links">{links}</ul>
      <div class="lane"><button type="button" class="skater" aria-pressed="false" aria-label="My tag, a cat in a cup, skates past. Press to stop or start it."><img src="{{root}}assets/tag/tag.svg" width="870" height="748" alt=""></button></div>
    {FOOTER}
    </section>
  </main>
{glimpse_panel(tag=True)}
{json_block("pieces", ABOUT["pieces"])}"""
    return page("../", f'About {SITE["name"]} – Designer and Researcher', SITE["description"], body, "page-about", scripts=["about.js", "portrait.js", "tag.js"], path="/about/",
                data=[{"@type": "ProfilePage", "url": SITE["url"] + "/about/", "mainEntity": person()}])


def mail_entities():
    """Adresse als HTML-Zeichencodes: im Browser normaler, markierbarer Text, im Quelltext nicht als Klartext."""
    address = ABOUT["contact"]["emailUser"] + "@" + ABOUT["contact"]["emailDomain"]
    return "".join(f"&#{ord(c)};" for c in address)


LEGAL_TEXT = """
    <h2 id="imprint">Imprint</h2>
    <h3>Provider (§ 5 DDG)</h3>
    <p>Felicitas Ferch<br>Freelance designer<br>Hohenstaufenstr. 34<br>75177 Pforzheim<br>Germany</p>
    <h3>Contact</h3>
    <p>Email: <a href="mailto:{mail}">{mail}</a></p>
    <h3>Responsible for content (§ 18 (2) MStV)</h3>
    <p>Felicitas Ferch, address as above.</p>
    <h3>Content and links</h3>
    <p>I create the content of this website with care but cannot guarantee that it is complete, correct or up to date at all times. The website links to external websites (for example Instagram, LinkedIn and Vimeo). I have no influence on their content and am not responsible for it. At the time of linking I saw no illegal content.</p>
    <h3>Copyright</h3>
    <p>Texts, images and videos on this website are, unless stated otherwise, by Felicitas Ferch or by the people named in the project credits. Please ask before reusing them.</p>

    <h2 id="privacy">Privacy</h2>
    <h3>In short</h3>
    <p>This website does not use cookies, analytics, tracking, contact forms, external fonts, external scripts or embedded third-party content that loads by itself. Fonts, images and videos are hosted on the same server as the pages. The only exceptions are four films on Vimeo, and they load only if you press Play (see below).</p>
    <h3>Controller</h3>
    <p>Felicitas Ferch, Hohenstaufenstr. 34, 75177 Pforzheim, Germany. Email: <a href="mailto:{mail}">{mail}</a>. I have not appointed a data protection officer.</p>
    <h3>Hosting</h3>
    <p>The website is hosted on GitHub Pages, a service of GitHub, Inc. (USA, part of Microsoft). When you open a page, GitHub's servers receive technical data that your browser sends anyway, such as your IP address, the time of the request, the page requested and the browser type, and store it in server log files. I have no access to these logs. The legal basis is my legitimate interest in providing the website securely (Art. 6(1)(f) GDPR). GitHub states that it transfers personal data from the EEA to the USA on the basis of the EU–U.S. Data Privacy Framework and standard contractual clauses. Without this processing the website cannot be delivered. GitHub's own privacy statement explains how long it keeps its logs.</p>
    <h3>Domain</h3>
    <p>The domain feliferch.com is registered with Checkdomain. Checkdomain handles the domain name system; visitors' browsers may query it to find this website.</p>
    <h3>Data in your browser</h3>
    <p>The website itself stores nothing on your device and does not access its sensors.</p>
    <h3>Films on Vimeo</h3>
    <p>The films on the project pages Active Wear, Auratic Digitalism, inter and inside a server are hosted by Vimeo (Vimeo.com, Inc., USA). Until you press Play, you only see a still image from this website and no data is sent to Vimeo. If you press Play, your browser connects to Vimeo and transmits data such as your IP address, browser type and the page you are on, and Vimeo may store data in your browser. The player is requested with Vimeo's "do not track" setting. The legal basis is your consent, given by pressing Play (Art. 6(1)(a) GDPR, § 25 (1) TDDDG). Vimeo's own privacy policy applies to this processing.</p>
    <h3>External links</h3>
    <p>Links to other websites (for example Instagram, LinkedIn and Vimeo) are plain links. Data is only sent to those providers if you click one, and their own privacy statements then apply.</p>
    <h3>Email</h3>
    <p>If you write to me, I process your address and message to answer you. I delete them when the conversation is finished, unless I am required to keep them. The legal basis is Art. 6(1)(b) or (f) GDPR. You are not obliged to write to me.</p>
    <h3>Your rights</h3>
    <p>You have the right to access, correction, deletion, restriction of processing, data portability and objection. You can also complain to a data protection authority, for example the State Commissioner for Data Protection and Freedom of Information of Baden-Württemberg (LfDI Baden-Württemberg). I do not use automated decision-making or profiling.</p>
    <p class="legal-doc__date">Last updated: December 2026</p>
"""


def legal_page():
    body = f"""  <main id="main" class="legal-doc">
    <h1>Legal</h1>
    <p class="legal-doc__toc"><a href="#imprint">Imprint</a> · <a href="#privacy">Privacy</a></p>
{LEGAL_TEXT.replace("{mail}", mail_entities())}
    {FOOTER}
  </main>"""
    return page("../", f'Legal – {SITE["name"]}', "Imprint (Impressum) and privacy information for feliferch.com. The website sets no cookies and does not track visitors.", body, path="/legal/", index=False)   # die Privatadresse soll nicht in Suchergebnissen stehen


def redirect_page(target, title):
    """Die alten Adressen /imprint/ und /privacy/ leiten auf die gemeinsame Seite weiter."""
    url = SITE["url"] + target
    return f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>{e(title)}</title>
  <meta name="robots" content="noindex">
  <link rel="canonical" href="{url}">
  <meta http-equiv="refresh" content="0; url={target}">
</head>
<body>
  <p><a href="{target}">{e(title)}</a></p>
</body>
</html>
"""


def not_found_page():
    """404. Liegt im Hauptordner; GitHub Pages zeigt sie unter jeder unbekannten Adresse. Adressen beginnen
    deshalb mit '/', nicht mit '../' (gilt auf der eigenen Domain, nicht in der Vorschau unter einem Unterordner)."""
    body = f"""  <main id="main" class="stub legal">
    <p class="mono">404</p>
    <h1>This page does not exist.</h1>
    <p>The address may have changed, or it was never there. <a href="/">Back to the start</a> or <a href="/index/">see all projects</a>.</p>
    {FOOTER}
  </main>"""
    return page("/", f'Page not found – {SITE["name"]}', "This page does not exist.", body)


def sitemap(projects):
    """Alle Seiten für Suchmaschinen, bei den Projekten mit ihren Bildern (für die Bildersuche). Legal fehlt absichtlich."""
    rows = [f"  <url><loc>{SITE['url']}{path}</loc></url>" for path in ("/", "/index/", "/about/")]
    for p in projects:
        html = (ROOT / f"work/{p['slug']}/index.html").read_text(encoding="utf-8").split('class="turn"')[0]
        files = dict.fromkeys(re.findall(rf'<img[^>]*? src="[./]*(assets/media/{p["slug"]}/[^"?]+)"', html))
        images = "".join(f"<image:image><image:loc>{SITE['url']}/{f}</image:loc></image:image>" for f in files)
        rows.append(f"  <url><loc>{SITE['url']}/work/{p['slug']}/</loc>{images}</url>")
    return ('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" '
            'xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n' + "\n".join(rows) + "\n</urlset>\n")


def covers_css(projects):
    """Bildausschnitt der Cover. Der Fokusbereich (x0, y0, x1, y1 in Pixeln des Originals) füllt
    den Rahmen immer ganz aus, egal welches Format der Rahmen hat (Index, Projektseite, später Home).
    cqw und cqh sind Prozent der Rahmenbreite und Rahmenhöhe."""
    rules = ["/* Erzeugt von build.py aus cover.focus. Nicht von Hand ändern. */"]
    for p in projects:
        info = MEDIA[f"{p['slug']}/{p['cover']['file']}"]
        W, H = info["w"], info["h"]
        x0, y0, x1, y1 = p["cover"]["focus"]
        fw, fh = (x1 - x0) / W, (y1 - y0) / H          # Anteil des Fokusbereichs am Bild
        cx, cy = (x0 + x1) / 2 / W, (y0 + y1) / 2 / H    # Mitte des Fokusbereichs
        rules.append(f""".cover--{p['slug']} img {{
  --w: max(100cqw / {fw:.4f}, 100cqh / {fh:.4f} * {W / H:.4f});   /* Bildbreite: Fokus füllt den Rahmen */
  --h: calc(var(--w) / {W / H:.4f});
  width: var(--w);
  left: clamp(100cqw - var(--w), 50cqw - {cx:.4f} * var(--w), 0px);   /* Fokus mittig, Bild nie über den Rand */
  top: clamp(100cqh - var(--h), 50cqh - {cy:.4f} * var(--h), 0px);
}}""")
        if hero_crop(p):
            shape, zoom, x, y, at, wide, tall_x, tall_y = hero_crop(p)
            rules.append(f""".cover--{p['slug']}.hero img {{   /* cover.hero: das Motiv liegt höher */
  --w: max({wide * 100:.1f}cqw, 100cqh * {shape * zoom:.4f});
  left: clamp(100cqw - var(--w), 50cqw - {x:.4f} * var(--w), 0px);
  top: clamp(100cqh - var(--h), {at * 100:.1f}cqh - {y:.4f} * var(--h), 0px);
}}""")
            if (tall_x, tall_y) != (x, y):
                rules.append(f"""@container (max-aspect-ratio: 1/1) {{
  .cover--{p['slug']}.hero img {{
    left: clamp(100cqw - var(--w), 50cqw - {tall_x:.4f} * var(--w), 0px);
    top: clamp(100cqh - var(--h), {at * 100:.1f}cqh - {tall_y:.4f} * var(--h), 0px);
  }}
}}""")
    return "\n".join(rules) + "\n"


# ---------- Ablauf ----------

def main():
    projects = load_projects()
    write("assets/css/covers.css", covers_css(projects))
    # Previous und Next folgen der Reihenfolge von Home und laufen endlos im Kreis wie dort (Entscheidung 26.12.).
    # Der Index bleibt chronologisch.
    circle = sorted(projects, key=lambda p: p.get("homeOrder", 99))
    for i, project in enumerate(circle):
        write(f"work/{project['slug']}/index.html", project_page(project, circle[i - 1], circle[(i + 1) % len(circle)]))
    write("index/index.html", index_page(projects))
    write("index.html", home_page(projects))
    write("about/index.html", about_page())
    write("legal/index.html", legal_page())
    write("imprint/index.html", redirect_page("/legal/#imprint", "Imprint"))
    write("privacy/index.html", redirect_page("/legal/#privacy", "Privacy"))
    write("404.html", not_found_page())
    write("sitemap.xml", sitemap(projects))
    write("robots.txt", f"User-agent: *\nAllow: /\n\nSitemap: {SITE['url']}/sitemap.xml\n")


if __name__ == "__main__":
    main()
