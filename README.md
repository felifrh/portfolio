# feliferch.com

Portfolio-Website von Felicitas Ferch. Reines HTML, CSS und JavaScript, kein Framework.
Die Seiten werden von einem kleinen Python-Skript aus Datendateien erzeugt und von GitHub Pages
so ausgeliefert, wie sie hier liegen.

## Was liegt wo

| Datei oder Ordner | Zweck |
|---|---|
| `content/site.json` | Name der Seite und die zentrale Tag-Liste. Ein neuer Tag wird nur hier ergänzt. |
| `content/projects/<slug>.json` | Ein Projekt: Titel, Jahr, Tags, Eckdaten, Cover mit Fokusbereich, Abschnitte, Ausstellungen. |
| `build.py` | Erzeugt aus den Datendateien alle HTML-Seiten und `assets/css/covers.css`. |
| `images.py` | Holt die genannten Bilder aus dem Vault, verkleinert sie, entfernt Metadaten. |
| `content/image-edits.json` | Zuschnitt und Helligkeit einzelner Bilder. Nach einer Änderung `version` hochzählen (b, c, ...). |
| `videos.py` | Dasselbe für Videos und animierte GIFs: H.264 in MP4, dazu ein Standbild. Braucht ffmpeg. |
| `assets/css/site.css` | Die ganze Gestaltung. Farben, Schriften, Abstände stehen oben als Variablen. |
| `assets/css/covers.css` | Erzeugt. Bildausschnitte der Cover. Nicht von Hand ändern. |
| `assets/js/nav.js` | Navigation verschwindet beim Herunterscrollen, kommt beim Hochscrollen zurück. |
| `assets/js/home.js` | Home: Projekte auf dem endlosen Kreisbogen, Treiben, Klick-Übergang, dazu die Projekte in Arbeit als Blasen. Stellschrauben stehen oben im Skript. |
| `assets/js/glimpse.js` | Weiche Umrisse und der Einblick (Text und endlose Bilderreihe), der sich aus einer Blase auf Home oder einem Teil des Porträts öffnet. |
| `assets/js/portrait.js` | About: das Porträt aus Teilen, jedes steht für eine Sache neben dem Design. |
| `assets/js/tag.js` | About: Felis Tag zeichnet sich im Einblick „The cat“ selbst. |
| `assets/js/enter.js` | Projektseite: zweiter Teil des Übergangs von Home (Bild gleitet an seinen Platz). |
| `assets/js/cursor.js` | Eigener Mauszeiger: Felis Tag in Flieder (`assets/cursor.svg`), über Projektbildern groß mit dem Einzeiler des Projekts. |
| `assets/js/pointer.js` | Gemeinsame Neigung aus der Mausposition für die räumlichen Effekte. Kein Handysensor. |
| `assets/js/layers.js` | Projektseite: Ebenen schieben sich übereinander. |
| `assets/js/shirts.js` | Projektseite Active Wear: Übersicht aller Shirts, läuft von selbst durch. Titel, Thema (`topic`) und Funktion (`work`, nur digitale) stehen unter `shirts` in der Projektdatei, die freigestellten Fotos in `assets/media/active-wear/shirts/`, die Zeichnung in `content/shirt-structure.html`. |
| `assets/js/clay.js` | Projektseite From Gesture to Object: Tasse aus Ton zum Verformen (WebGL). Text und Gesten stehen unter `tryIt` in der Projektdatei. |
| `assets/js/video.js` | Projektseite: Videos starten erst im Bild, Schleifen lassen sich anhalten. |
| `assets/js/filter.js` | Index: Tag-Filter, Zustand in der Adresse. |
| `assets/js/preview.js` | Index: Cover folgt der Maus. |
| `assets/media/` | Erzeugt. Bilder in Webgröße und `manifest.json` (Maße der Bilder). |
| `index.html`, `index/`, `work/`, `about/`, `imprint/`, `privacy/` | Erzeugt. Die fertigen Seiten. |

## Ein Projekt hinzufügen oder ändern

1. `content/projects/<slug>.json` anlegen (am einfachsten eine vorhandene Datei kopieren).
2. Bilder holen: `python3 images.py "/Pfad/zum/Vault/00_Allgemein/Attachements"`
   (einmalig vorher: `pip3 install pillow`)
   Videos holen, falls das Projekt welche hat: `python3 videos.py "/Pfad/zum/Vault/00_Allgemein/Attachements"`
   (einmalig vorher: `brew install ffmpeg`)
3. Seiten erzeugen: `python3 build.py`
4. Ansehen: `python3 -m http.server` und im Browser `http://localhost:8000` öffnen.
5. Alt-Texte lesen, dann alles committen (Datendatei, Bilder, erzeugte Seiten).

Texte ändern: nur Schritt 3 bis 5.

## Felder einer Projektdatei

- `sortKey` (jüngstes Jahr) und `order` bestimmen die Reihenfolge im Index, `homeOrder` die auf Home.
- `searchTitle`: Titel im Browser-Tab und bei Google, nicht auf der Seite zu sehen. Für Home stehen `searchTitle` und `searchDescription` in `content/site.json`.
- `tags`: höchstens zwei, mit den `id`s aus `content/site.json`.
- `cover.focus`: Bildausschnitt als `[x0, y0, x1, y1]` in Pixeln des Bildes (nach einem Zuschnitt aus `image-edits.json`).
- `cover.hero` (nur wenn nötig): eigener Ausschnitt für das große Bild oben auf der Projektseite. `point` ist der wichtige Punkt im Bild, `at` seine Höhe im Rahmen (0 oben, 1 unten), `zoom` die Vergrößerung am Handy, `wide` die am Desktop, `tall` ein anderer Punkt für das Handy. `cover.og`: eigener Ausschnitt für das Vorschaubild beim Teilen.
- `exhibitions`: Text, oder `text` (verlinkt), `url` und `more` (Text dahinter).
- In Texten wird `**so**` geschriebenes fett, `[Text](Adresse)` ein Link. `../../?show=gestured-matter#progress-title` öffnet auf Home die Blase mit diesem Titel.
- Film bei Vimeo: Standbild als `file`, dazu `vimeo` (Nummer), `title` und `length` (Dauer). Der Film steht immer an erster Stelle der ersten Section. Der Player lädt erst nach dem Klick (`vimeo.js`).
- `sections`: 2 bis 5 Abschnitte, je `label`, `text` (Liste von Absätzen) und `media` (Bilder mit `alt`). Die Anordnung ergibt sich von selbst aus Anzahl und Format (`media_rows` in `build.py`): In einer Reihe sind alle Bilder gleich hoch und schließen rechts bündig ab.
  Ein Video ist ein Medium mit `"type": "video"` und `"mode"`: `"loop"` (stumme Schleife, Ton wird entfernt)
  oder `"controls"` (mit Ton und Bedienelementen, startet nie von selbst) oder `"auto"` (startet stumm von selbst, Bedienelemente für den Ton bleiben).
  `"clip": [Start, Dauer]` nimmt nur einen Ausschnitt in Sekunden. `"small": true` stellt zwei Bilder am Handy nebeneinander.
- `links`: Liste aus `label` und `url`. Hier stehen auch die Vimeo-Links, solange ein Video nicht als Datei vorliegt.

## Nicht ins Repository

Originalbilder, Notizen aus dem Vault, alles Private. Das Repository ist öffentlich.

## Schriften

Instrument Sans (SIL Open Font License, siehe `assets/fonts/InstrumentSans-OFL.txt`).
DM Mono (SIL Open Font License) als Platzhalter, bis die Webfont-Lizenz von Aether Mono geklärt ist.

## About, Contact, CV (Phase 5)
- `content/progress.json`: Projekte in Arbeit (Blasen auf Home). Ein Eintrag mehr oder weniger genügt, Bilder liegen in `assets/media/progress/`.
- `content/about.json`: Aussage, Text, Teile des Porträts (`pieces`, Reihenfolge fest: links groß, oben, rechts, rechts unten, unten, links unten), CV-Abschnitte, Kontakt. Bilder der Teile liegen in `assets/media/personal/`. Einzige Quelle für die About-Seite. Den CV gibt es nur auf Anfrage per Mail (Link „PDF CV upon request“), kein PDF-Download.
- `assets/js/about.js`: E-Mail-Adresse und CV-Anfrage-Link aus Datenattributen (Spam-Schutz) mit ausweichenden Buchstaben, skatende Katze (Klick hält sie an), Navigationsfarbe über dem schwarzen Contact-Bereich.
- `assets/media/about/`: Porträtfoto (`portrait-wide`, Hintergrund links und rechts verlängert), ohne Metadaten.
