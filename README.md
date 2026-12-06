# Strichliste

Eine laufende Tabelle fürs iPhone: eine Zeile je Tag, oben die Vergangenheit,
nach unten geht es in die Zukunft. Läuft als Web-App vom Home-Bildschirm,
ohne Netz und ohne Konto.

Unten drei Reiter: die **Tabelle**, die **Statistik** dazu und die
**Einstellungen** (Spalten, Sicherung, Bedienung).

**Die Spalten legt man in der App an** – bis zu sechs, in drei Arten:

| Art | Wofür | Bedienung |
|---|---|---|
| Auswahl | Text, etwa ein Ort oder eine Sportart | Tippen, auswählen oder Neues eintippen. Was einmal eingetragen wurde, wird beim nächsten Mal vorgeschlagen |
| Ja / Nein | Etwas zum Abhaken | Jeder Tipp wechselt: ja, nein, leer. Die gute Antwort kommt zuerst – ist „nein" gut, dann nein, ja, leer |
| Zähler | Wie oft | Erster Tipp zählt 1; ein Tipp auf die Zahl ändert oder leert sie |

Beim Öffnen steht heute in der Mitte. Jede Zeile lässt sich ausfüllen, auch
nachträglich oder im Voraus.

Die Tabelle lässt sich durchrollen, ohne etwas nachzuladen: nach oben bis
vier Wochen vor den ersten Eintrag, nach unten wächst sie beim Rollen in die
Zukunft. Die vier Wochen über dem ersten Eintrag sind Platz zum Nachtragen –
wer dort etwas einträgt, bekommt darüber neue vier Wochen.

**Mehrere Dinge an einem Tag** stehen in einer Auswahl mit `+` verbunden:
`Laufen + Gym`. Im Auswahlfenster dafür „Mehrere" wählen – oder es einfach so
eintippen. Vorgeschlagen werden immer die einzelnen Dinge, und in der
Statistik zählt jedes für sich: ein Tag mit `Laufen + Gym` ist ein Tag Laufen
und ein Tag Gym, aber nur *ein* Tag mit Eintrag. Rot ist so ein Tag nur, wenn
alles daran rot ist.

**Farben stellt man je Spalte ein** (Einstellungen → auf die Spalte tippen).
Grün heißt gut, rot nicht gut – was davon was ist, hängt an der Spalte:

| Art | Einstellung | Wirkung |
|---|---|---|
| Auswahl | Ohne / Einfärben, dazu „Rot bei" | Jeder Eintrag leicht grün, außer den genannten Wörtern: die leicht rot |
| Ja / Nein | Ohne / Ja ist gut / Nein ist gut | Die gute Antwort leicht grün, die andere leicht rot |
| Zähler | Grün / Rot / Ohne | Die Farbe des Feldes um die Zahl |

Dasselbe „nein" ist so in einer Spalte die gute Nachricht und in der anderen
die schlechte. Leere Zellen haben nie eine Farbe.

Grün und Rot sind bei Rot-Grün-Schwäche schwer auseinanderzuhalten. Die Farbe
steht deshalb nirgends allein: in der Tabelle steht der Eintrag in der Zelle,
in der Statistik der Name mit Zahl neben jedem Balkenstück.

**Die Statistik** rechnet über vier Wochen, zwölf Monate, ein Kalenderjahr
oder alles. Was für die Zukunft vorgemerkt ist, zählt nie mit. „Zwölf Monate"
und „Jahr" sind nicht dasselbe: im März sind die letzten zwölf Monate fast
alles vom Vorjahr, das laufende Jahr erst ein Viertel. Bei „Jahr" steht jedes
Jahr seit dem ersten Eintrag zur Wahl; ein vergangenes zählt ganz, vom 1.1.
bis zum 31.12., das laufende bis heute. Je Spalte ein Abschnitt, in der Form,
die zu ihrer Art passt:

| Spalte | Was dasteht |
|---|---|
| mit Farben (Auswahl oder Ja / Nein) | Wie viele Tage gut, nicht gut und offen waren, als geteilter Balken mit Zahlen. Dazu die Serie guter Tage: die laufende und die längste |
| Auswahl | An wie vielen Tagen was dastand, als Rangliste. Bei mehreren Dingen an einem Tag zählt jedes |
| Ja / Nein ohne Farben | Wie oft ja, nein, offen |
| Zähler | Summe, an wie vielen Tagen, Schnitt je Woche. Der Verlauf als Säulen: je Tag, je Monat oder je Jahr, je nach Länge des Zeitraums. Antippen zeigt die Zahl |

Eine Serie reißt an einem Tag ohne Eintrag – was nicht dasteht, ist nicht
belegt. Der heutige Tag unterbricht sie nicht, solange er noch leer ist. Die
längste Serie gilt für den gewählten Zeitraum: läuft eine über Silvester,
zählt sie für jedes Jahr nur mit den Tagen darin.

**Eine vorhandene Liste einlesen** (Einstellungen → Vorhandene Liste): für
alle, die schon eine Tabelle in Excel, Numbers oder Google Sheets führen.
Entweder die Tabelle dort kopieren und einfügen oder, bei Jahren an Zeilen,
als CSV-Datei wählen. Dann ordnet man die Spalten der Liste denen der App zu;
die App schlägt die Zuordnung vor und zeigt vor dem Übernehmen, was sie
verstanden hat.

| In der Liste | Wird zu |
|---|---|
| `01.01.26`, `01.01.2026`, `2026-01-01` | dem Tag |
| `Ja`, `Nein`, `x`, `1`, `0` in einer Ja/Nein-Spalte | ja oder nein |
| `X` in einem Zähler | 1 – `XX` ist 2, eine Zahl ist sie selbst; `Nein` oder `0` bleibt leer |
| Text in einer Auswahl | dem Eintrag, in der Schreibweise, die die App schon kennt. `Laufen + Gym` bleibt so stehen und gilt als zwei Dinge |
| eine Spalte mit Wochentagen | nichts – der Wochentag ergibt sich aus dem Datum |

Was sich nicht deuten lässt, wird mit Zeile und Wert genannt und bleibt leer.
Was in der App schon anders steht, bleibt stehen, außer man wählt „Liste
nehmen". Das letzte Einlesen lässt sich zurücknehmen, solange die App offen
ist. Eine `.xlsx`-Datei selbst lässt sich nicht lesen.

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
Einträge weg. Dagegen gibt es in den Einstellungen eine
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
| `logik.js` | **Rechnen.** Was in eine Zelle darf, Vorschläge, Farben, Spalten anlegen und ändern, die Zahlen der Statistik, eine fremde Liste lesen und deuten, Sicherung prüfen – und wo in der Tabelle welche Zeile steht. Reine Funktionen, geprüft in `test/logik.mjs` |
| `app.js` | **Zeigen.** Die Tabelle, die Auswahl-Dialoge, die Statistik, die Einstellungen samt Einlesen |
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
- **Abgleich zwischen Geräten.** Bräuchte einen Server und ein Konto.
