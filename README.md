# Strichliste

Eine laufende Tabelle fürs iPhone: eine Zeile je Tag, oben die Vergangenheit,
nach unten geht es in die Zukunft. Läuft als Web-App vom Home-Bildschirm,
ohne Netz und ohne Konto.

**Die Spalten legt man in der App an** – bis zu sechs, in drei Arten:

| Art | Wofür | Bedienung |
|---|---|---|
| Auswahl | Text, etwa ein Ort oder eine Sportart | Tippen, auswählen oder Neues eintippen. Was einmal eingetragen wurde, wird beim nächsten Mal vorgeschlagen |
| Ja / Nein | Etwas zum Abhaken | Jeder Tipp wechselt: ja, nein, leer |
| Zähler | Wie oft | Erster Tipp zählt 1; ein Tipp auf die Zahl ändert oder leert sie |

Beim Öffnen steht heute in der Mitte. Jede Zeile lässt sich ausfüllen, auch
nachträglich oder im Voraus.

**Farben stellt man je Spalte ein** (drei Punkte → auf die Spalte tippen).
Grün heißt gut, rot nicht gut – was davon was ist, hängt an der Spalte:

| Art | Einstellung | Wirkung |
|---|---|---|
| Auswahl | Ohne / Einfärben, dazu „Rot bei" | Jeder Eintrag leicht grün, außer den genannten Wörtern: die leicht rot |
| Ja / Nein | Ohne / Ja ist gut / Nein ist gut | Die gute Antwort leicht grün, die andere leicht rot |
| Zähler | Grün / Rot / Ohne | Die Farbe des Feldes um die Zahl |

Dasselbe „nein" ist so in einer Spalte die gute Nachricht und in der anderen
die schlechte. Leere Zellen haben nie eine Farbe.

Keine Abhängigkeiten, kein Build-Schritt: was im Repository liegt, ist die App.

## Warum die Spalten nicht im Code stehen

Der Code liegt dort, wo die App ausgeliefert wird, und ist für jeden lesbar,
der die Adresse kennt. Was jemand Tag für Tag festhält, geht nur ihn etwas an
– schon die *Namen* der Spalten. Deshalb steht im Code keine einzige: Spalten
und Einträge liegen zusammen auf dem Gerät und nur dort.

Die fünf Spalten in `beispiel.js` sind ein Muster für die drei Arten, mehr
nicht.

## Aufs iPhone bringen

Die App braucht eine https-Adresse – nur dort erlaubt Safari den Service
Worker, der sie ohne Netz startbar macht. Am einfachsten über GitHub Pages
(im kostenlosen Tarif nur aus einem öffentlichen Repository):

1. Im Repository unter **Settings → Pages** als Quelle „Deploy from a branch",
   Branch `main`, Ordner `/ (root)` wählen.
2. Nach etwa einer Minute steht die Adresse dort
   (`https://<name>.github.io/<repository>/`).
3. Die Adresse auf dem iPhone **in Safari** öffnen, dann
   **Teilen → Zum Home-Bildschirm**.

Ab da startet die Strichliste über ihr Symbol, ohne Browserrahmen.

**Erst installieren, dann eintragen.** Safari und die App auf dem
Home-Bildschirm haben getrennte Speicher. Was vor dem Installieren in Safari
angelegt wurde, sieht die App nicht (über eine Sicherung lässt es sich
hinübertragen).

## Wo die Daten liegen

Nur im Speicher der App auf dem Gerät (`localStorage`, Schlüssel
`strichliste.v1`). Es gibt keinen Server und keinen Abgleich zwischen Geräten.

Das heißt auch: Wird die App vom Home-Bildschirm gelöscht, sind Spalten und
Einträge weg. Dagegen gibt es hinter dem Knopf mit den drei Punkten eine
**Sicherung**: eine Datei zum Ablegen in „Dateien" und zum Wiedereinlesen –
auch auf einem neuen iPhone. Ab und zu eine Sicherung zu speichern ist der
einzige Schutz, den es gibt. Die Datei enthält alles im Klartext; sie gehört
nicht ins Repository (`.gitignore` hält sie draußen).

## Entwickeln

```
npm start          # http://localhost:3002
npm run check      # prüft die Regeln der Tabelle
npm run rundgang   # tippt die App im Browser durch, legt Bilder ab
```

`http://localhost:3002/?beispiel` zeigt die App mit fünf Musterspalten und
zehn erfundenen Wochen und fasst den echten Speicher nicht an – zum Arbeiten
am Aussehen.

`npm run check` muss vor jedem Commit grün sein. Der Rundgang braucht
Playwright auf dem Rechner und ist deshalb nicht Teil davon; nach Änderungen am
Aussehen laufen lassen und die Bilder in `test/bilder/` wirklich ansehen.

**Eine neue Version erscheint beim zweiten Öffnen.** Die App zeigt sofort,
was sie gespeichert hat, und holt die neue Fassung im Hintergrund – alle
Dateien zusammen oder gar keine, damit nie ein neues `app.js` auf ein altes
`logik.js` trifft (Begründung in `sw.js`). Nach einem Push also: App öffnen,
ein paar Sekunden offen lassen, schließen, wieder öffnen.

Ändert sich `sw.js` selbst, dort `SPEICHER` hochzählen.

## Aufbau

| Datei | Wofür |
|---|---|
| `logik.js` | **Rechnen.** Was in eine Zelle darf, Vorschläge, Spalten anlegen und ändern, Sicherung prüfen. Reine Funktionen, geprüft in `test/logik.mjs` |
| `app.js` | **Zeigen.** Die Tabelle, die Auswahl-Dialoge, die Seite mit Spalten, Sicherung und Bedienung |
| `stil.css` | Aussehen. Alle Farben und Maße als Tokens oben, hell und dunkel |
| `index.html` | Der Rahmen und was Safari für „Zum Home-Bildschirm" braucht |
| `sw.js` | Service Worker: hält die Dateien der App für den Start ohne Netz |
| `manifest.webmanifest`, `icon*` | Name und Symbol auf dem Home-Bildschirm |
| `beispiel.js` | Musterspalten und Beispieldaten für `?beispiel` |
| `scripts/server.mjs` | Dateiserver für die Entwicklung |

Die Trennlinie: was etwas *entscheidet*, steht in `logik.js` und wird geprüft.
`app.js` zeigt nur an.

Die Einträge hängen an der Kennung einer Spalte (`s1`, `s2`, …), nicht an
ihrem Namen: umbenennen lässt alles stehen. Die Vorschläge einer Auswahl sind
nirgends eigens gespeichert, sie werden aus den Einträgen gelesen – ein
Tippfehler verschwindet deshalb von selbst, sobald der Eintrag berichtigt ist.

Schmale Spalten (Ja / Nein, Zähler) sind so breit wie ihr Name; was übrig
bleibt, teilen sich die Auswahl-Spalten. Kurze Namen lassen ihnen mehr Platz.

Die PNG-Symbole sind aus `icon.svg` erzeugt (180, 192, 512 Pixel). Ändert sich
das Symbol, müssen sie neu erzeugt werden – iOS nimmt für den Home-Bildschirm
kein SVG.

## Was es bewusst nicht gibt

- **Erinnerungen.** Eine Web-App kann auf dem iPhone keine Mitteilung zu einer
  festen Uhrzeit auslösen, ohne dass ein Server sie schickt.
- **Auswertungen** (Serien, Summen je Monat). Die Tabelle selbst ist der
  Verlauf.
- **Abgleich zwischen Geräten.** Bräuchte einen Server und ein Konto.
