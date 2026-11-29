// Rundgang durch die App im Browser — `npm run rundgang`.
//
// Nicht Teil von `npm run check`, weil er Playwright braucht und das Projekt
// keine Abhängigkeiten hat. Wer ihn laufen lassen will, braucht Playwright
// auf dem Rechner (`npm install -g playwright`, dann `npx playwright install
// chromium`); deshalb auch .cjs: nur require() findet ein global
// installiertes Paket.
//
// Er startet den Entwicklungsserver selbst, tippt in iPhone-Größe alles
// einmal durch und legt Bilder nach test/bilder/. Die Bilder sind der
// eigentliche Zweck: ob die Regeln stimmen, prüft test/logik.mjs — ob es
// *aussieht*, prüft nur ein Blick. (Schon einmal waren alle Prüfungen der
// Logik grün und Teile der Seite trotzdem zwölfmal zu breit, weil zwei
// CSS-Klassen denselben Namen trugen.)
//
// Die Uhr steht fest auf dem 29.11.2026, damit Bilder und erwartete Texte
// an jedem Tag dieselben sind.

const { chromium, devices } = require('playwright');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const WURZEL = path.join(__dirname, '..');
const BILDER = path.join(__dirname, 'bilder');
const PORT = 3099;
const ADRESSE = `http://localhost:${PORT}/`;
const JETZT = new Date('2026-11-29T10:00:00+01:00');
const HEUTE = '#tag-2026-11-29';

let fehler = 0;
function soll(name, ist, erwartet) {
  if (JSON.stringify(ist) === JSON.stringify(erwartet)) return;
  fehler += 1;
  console.error(`✗ ${name}\n    ist:  ${JSON.stringify(ist)}\n    soll: ${JSON.stringify(erwartet)}`);
}

// Liest so lange nach, bis der Wert stimmt — für alles, was erst nach einem
// Dateizugriff, einem Ereignis oder sanftem Rollen auf der Seite steht.
async function warte(name, lies, erwartet) {
  let ist;
  for (let i = 0; i < 30; i += 1) {
    ist = await lies();
    if (JSON.stringify(ist) === JSON.stringify(erwartet)) break;
    await new Promise((r) => setTimeout(r, 100));
  }
  soll(name, ist, erwartet);
}

// Der Server liefert den Ordner aus, in dem er selbst liegt — für den Lauf
// mit einer veränderten Kopie der App wird deshalb auch er mitkopiert.
async function starteServer(wurzel = WURZEL, port = PORT) {
  const server = spawn(process.execPath, [path.join(wurzel, 'scripts', 'server.mjs')], {
    env: { ...process.env, PORT: String(port) }, stdio: ['ignore', 'pipe', 'inherit'],
  });
  await new Promise((fertig, kaputt) => {
    server.stdout.once('data', fertig);
    server.once('exit', () => kaputt(new Error(`Server ist nicht gestartet (Port ${port} belegt?)`)));
  });
  return server;
}

async function rundgang(browser) {
  const meldungen = [];
  const oeffne = async (extra = {}) => {
    const kontext = await browser.newContext({
      ...devices['iPhone 14'], locale: 'de-DE', timezoneId: 'Europe/Berlin', acceptDownloads: true, ...extra,
    });
    await kontext.clock.setFixedTime(JETZT);
    const seite = await kontext.newPage();
    seite.on('console', (m) => { if (m.type() === 'error') meldungen.push(m.text()); });
    seite.on('pageerror', (e) => meldungen.push(`Fehler auf der Seite: ${e.message}`));
    return { kontext, seite };
  };
  const bild = (seite, name) => seite.screenshot({ path: path.join(BILDER, `${name}.png`) });
  const knopf = (seite, name) => seite.getByRole('button', { name, exact: true });
  // Eine Zelle: Zeile über den Tag, Spalte über ihre Stelle (1 = erste Spalte
  // nach dem Tag). Über die Stelle, weil die Kennungen der Spalten beim
  // Anlegen vergeben werden und sich die Reihenfolge ändern lässt.
  const zelle = (seite, tag, stelle) => seite.locator(`#tag-${tag} td:nth-of-type(${stelle}) button`);
  const steht = (seite, tag, stelle) => zelle(seite, tag, stelle).innerText();
  // Welche Farbe eine Zelle trägt: 'gruen', 'rot' oder null.
  const farbe = (seite, tag, stelle) => zelle(seite, tag, stelle).evaluate((el) => (
    el.classList.contains('f-gruen') ? 'gruen' : el.classList.contains('f-rot') ? 'rot' : null));
  // Ob die Tönung hinter der Zelle wirklich den Ton des Tokens hat.
  const toenung = (seite, tag, stelle, token) => zelle(seite, tag, stelle).evaluate((el, t) => {
    const probe = document.createElement('i');
    probe.style.background = `var(${t})`;
    document.body.append(probe);
    const gleich = getComputedStyle(el, '::before').backgroundColor === getComputedStyle(probe).backgroundColor;
    probe.remove();
    return gleich;
  }, token);
  const unterzeilen = (seite) => seite.locator('.eintrag .unterzeile').allInnerTexts();
  const titel = (seite) => seite.locator('.titel th').allInnerTexts();
  const spaltenliste = (seite) => seite.locator('.eintrag .name').allInnerTexts();
  const passtInDieBreite = (seite) => seite.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
  // Wo die Zeile im Fenster steht, als Anteil der Fensterhöhe (0 oben, 1 unten).
  const lage = (seite, sel) => seite.evaluate((s) => {
    const r = document.querySelector(s).getBoundingClientRect();
    return Math.round(((r.top + r.height / 2) / window.innerHeight) * 10) / 10;
  }, sel);
  // Nichts darf abgeschnitten sein: weder ein Datum noch ein Spaltentitel.
  const nichtsAbgeschnitten = (seite) => seite.evaluate(() => {
    const datum = [...document.querySelectorAll('tr[data-tag] th')].every((th) => th.querySelector('.dt').getBoundingClientRect().right <= th.getBoundingClientRect().right);
    const titel = [...document.querySelectorAll('.titel th')].every((th) => th.scrollWidth <= th.clientWidth);
    return [datum, titel];
  });

  // ---- Beispieldaten: die Tabelle und alle Handgriffe
  let { kontext, seite } = await oeffne();
  await seite.goto(`${ADRESSE}?beispiel`);
  await seite.waitForSelector(HEUTE);
  soll('Heute steht beim Öffnen in der Mitte', await lage(seite, HEUTE), 0.5);
  soll('Kopfleiste zeigt den Monat', await seite.locator('#monat-jetzt').innerText(), 'November 2026');
  soll('Spaltentitel', await titel(seite), ['Tag', 'Ort', 'Sport', 'Lesen', 'Kaffee', 'Obst']);
  soll('Zeile von heute', await seite.locator(`${HEUTE} th`).innerText(), 'So29.11.');
  soll('Datum und Spaltentitel stehen ganz da', await nichtsAbgeschnitten(seite), [true, true]);
  soll('Monat ist nicht abgeschnitten', await seite.evaluate(() => { const m = document.getElementById('monat-jetzt'); m.textContent = 'September 2026'; const ganz = m.scrollWidth <= m.clientWidth; m.textContent = 'November 2026'; return ganz; }), true);
  soll('Oben die Vergangenheit, unten die Zukunft',
    await seite.evaluate(() => { const t = [...document.querySelectorAll('tr[data-tag]')].map((z) => z.dataset.tag); return [t[0], t[t.length - 1], t.join() === [...t].sort().join()]; }),
    ['2026-09-20', '2026-12-13', true]);
  soll('Die Zukunft ist vorgemerkt', await steht(seite, '2026-12-05', 1), 'Hamburg');
  await bild(seite, '01-tabelle');

  // Ja / Nein: ja, nein, leer
  await zelle(seite, '2026-11-29', 3).click();
  soll('Ja/Nein: erster Tipp ja', await steht(seite, '2026-11-29', 3), 'ja');
  await zelle(seite, '2026-11-29', 3).click();
  soll('Ja/Nein: zweiter Tipp nein', await steht(seite, '2026-11-29', 3), 'nein');
  await zelle(seite, '2026-11-29', 3).click();
  soll('Ja/Nein: dritter Tipp leer', await steht(seite, '2026-11-29', 3), '');
  await zelle(seite, '2026-11-29', 3).click();

  // Zähler: erster Tipp 1 und grün, danach die Auswahl
  await zelle(seite, '2026-11-29', 4).click();
  soll('Zähler: erster Tipp zählt 1', await steht(seite, '2026-11-29', 4), '1');
  soll('Zähler: die Zahl ist grün', await seite.evaluate(() => {
    const zahl = document.querySelector('#tag-2026-11-29 .zahl');
    const probe = document.createElement('i');
    probe.style.background = 'var(--gruen)';
    document.body.append(probe);
    const gleich = getComputedStyle(zahl).backgroundColor === getComputedStyle(probe).backgroundColor;
    probe.remove();
    return gleich;
  }), true);
  await zelle(seite, '2026-11-29', 4).click();
  await seite.waitForSelector('dialog[open]');
  soll('Zähler: zweiter Tipp öffnet die Auswahl, 1 ist markiert', await seite.locator('.chip.gewaehlt').innerText(), '1');
  await bild(seite, '02-zahl-waehlen');
  await knopf(seite, '3').click();
  soll('Zähler: Zahl ändern', await steht(seite, '2026-11-29', 4), '3');
  await warte('Dialog ist wieder weg', () => seite.locator('dialog').count(), 0);
  await zelle(seite, '2026-11-29', 5).click();
  await zelle(seite, '2026-11-29', 5).click();
  await knopf(seite, 'Leeren').click();
  soll('Zähler: leeren', await steht(seite, '2026-11-29', 5), '');

  // Auswahl: feste Vorschläge, Neues wird gelernt
  await zelle(seite, '2026-11-30', 2).click();
  await seite.waitForSelector('dialog[open]');
  soll('Auswahl schlägt vor, was schon dastand', await seite.locator('.chip').allInnerTexts(), ['Laufen', 'Gym', 'nein', 'Rad']);
  soll('Auswahl öffnet ohne Tastatur', await seite.evaluate(() => document.activeElement?.tagName), 'BODY');
  await bild(seite, '03-auswahl');
  await seite.fill('#neu-feld', 'Yoga');
  await knopf(seite, 'Eintragen').click();
  soll('Auswahl: Neues eintragen', await steht(seite, '2026-11-30', 2), 'Yoga');
  await zelle(seite, '2026-12-01', 2).click();
  soll('Auswahl hat das Neue gelernt', await seite.locator('.chip').allInnerTexts(), ['Laufen', 'Gym', 'nein', 'Rad', 'Yoga']);
  await seite.fill('#neu-feld', ' gym ');
  await seite.keyboard.press('Enter');
  soll('Auswahl: bekannte Schreibweise gilt', await steht(seite, '2026-12-01', 2), 'Gym');
  await zelle(seite, '2026-11-30', 1).click();
  soll('Jede Spalte lernt für sich', await seite.locator('.chip').allInnerTexts(), ['Mainz', 'Hamburg', 'Lissabon']);
  await knopf(seite, 'Hamburg').click();
  soll('Auswahl: Vorschlag antippen', await steht(seite, '2026-11-30', 1), 'Hamburg');
  await zelle(seite, '2026-11-30', 1).click();
  await seite.mouse.click(10, 10);
  await warte('Ein Tipp daneben schließt die Auswahl', () => seite.locator('dialog').count(), 0);
  soll('… und ändert nichts', await steht(seite, '2026-11-30', 1), 'Hamburg');

  // Farben, wie die Spalten sie vorgeben: Sport grün außer »nein«, Lesen »ja ist gut«
  soll('Auswahl farbig: ein Eintrag ist grün', await farbe(seite, '2026-11-30', 2), 'gruen');
  await zelle(seite, '2026-12-02', 2).click();
  await knopf(seite, 'nein').click();
  soll('Auswahl farbig: das rote Wort ist rot', await farbe(seite, '2026-12-02', 2), 'rot');
  soll('Die Tönung hat den Ton der Tokens',
    [await toenung(seite, '2026-11-30', 2, '--gruen-blass'), await toenung(seite, '2026-12-02', 2, '--rot-blass')], [true, true]);
  soll('Leere Zelle hat keine Farbe', await farbe(seite, '2026-12-03', 2), null);
  soll('Spalte ohne Einstellung hat keine Farbe', await farbe(seite, '2026-11-30', 1), null);
  soll('Ja ist gut: ja ist grün', await farbe(seite, '2026-11-29', 3), 'gruen');
  await zelle(seite, '2026-11-29', 3).click();
  soll('Ja ist gut: nein ist rot', [await steht(seite, '2026-11-29', 3), await farbe(seite, '2026-11-29', 3)], ['nein', 'rot']);
  await zelle(seite, '2026-11-29', 3).click();
  await zelle(seite, '2026-11-29', 3).click();
  await bild(seite, '04-ausgefuellt');

  // Rollen: Monat läuft mit, »Heute« führt zurück, die Tabelle wächst
  await seite.evaluate(() => window.scrollTo(0, 0));
  await warte('Kopfleiste folgt beim Rollen', () => seite.locator('#monat-jetzt').innerText(), 'September 2026');
  soll('Kopf bleibt beim Rollen oben', await seite.evaluate(() => Math.round(document.querySelector('.titel th').getBoundingClientRect().top)), 52);
  await knopf(seite, 'Frühere Tage zeigen').click();
  soll('Frühere Tage: acht Wochen mehr', await seite.locator('tr[data-tag]').first().getAttribute('data-tag'), '2026-07-26');
  soll('… und die Seite springt dabei nicht', await seite.locator('#monat-jetzt').innerText(), 'September 2026');
  await knopf(seite, 'Heute').click();
  await warte('»Heute« führt zurück in die Mitte', () => lage(seite, HEUTE), 0.5);
  await knopf(seite, 'Weitere Tage zeigen').click();
  soll('Weitere Tage: vier Wochen mehr', await seite.locator('tr[data-tag]').last().getAttribute('data-tag'), '2027-01-10');

  // Spalten: verschieben, umbenennen, löschen, anlegen bis zur Grenze
  await knopf(seite, 'Spalten und Sicherung').click();
  soll('Liste der Spalten', await spaltenliste(seite), ['Ort', 'Sport', 'Lesen', 'Kaffee', 'Obst']);
  await bild(seite, '05-spalten');
  soll('Beispielmodus bietet keine Sicherung an', await seite.getByText('Sicherung speichern').count(), 0);
  soll('Die Liste nennt die Farben jeder Spalte', await unterzeilen(seite),
    ['Auswahl', 'Auswahl · rot bei nein, sonst grün', 'Ja / Nein · ja ist gut', 'Zähler · grün', 'Zähler · grün']);
  await knopf(seite, 'Obst nach vorn').click();
  soll('Spalte verschieben', await spaltenliste(seite), ['Ort', 'Sport', 'Lesen', 'Obst', 'Kaffee']);

  // Umbenennen und Farben ändern
  await seite.locator('.oeffnen', { hasText: 'Kaffee' }).click();
  soll('Ändern: die Art steht fest', [await seite.locator('.festeart').innerText(), await knopf(seite, 'Auswahl').count()], ['Zähler', 0]);
  await seite.fill('#f-titel', 'Tee');
  await knopf(seite, 'Rot').click();
  soll('Name übersteht das Umschalten der Farbe', await seite.inputValue('#f-titel'), 'Tee');
  await knopf(seite, 'Speichern').click();
  await seite.locator('.oeffnen', { hasText: 'Lesen' }).click();
  await knopf(seite, 'Nein ist gut').click();
  await knopf(seite, 'Speichern').click();
  await seite.locator('.oeffnen', { hasText: 'Sport' }).click();
  soll('Formular zeigt die roten Wörter', await seite.inputValue('#f-rot'), 'nein');
  await bild(seite, '06-spalte-farben');
  await seite.fill('#f-rot', 'nein, Yoga');
  await knopf(seite, 'Speichern').click();
  soll('Die Liste nennt die neuen Farben', await unterzeilen(seite),
    ['Auswahl', 'Auswahl · rot bei nein, Yoga, sonst grün', 'Ja / Nein · nein ist gut', 'Zähler · grün', 'Zähler · rot']);
  await knopf(seite, 'Zurück zur Tabelle').click();
  soll('Nein ist gut: das Ja von vorhin ist jetzt rot', await farbe(seite, '2026-11-29', 3), 'rot');
  soll('Ein weiteres rotes Wort färbt vorhandene Einträge um', await farbe(seite, '2026-11-30', 2), 'rot');
  soll('Zähler in Rot', await zelle(seite, '2026-11-29', 5).locator('.zahl').getAttribute('class'), 'zahl z-rot');
  soll('Umbenennen lässt die Einträge stehen', await steht(seite, '2026-11-29', 5), '3');
  soll('Zurück: heute wieder in der Mitte', await lage(seite, HEUTE), 0.5);
  await bild(seite, '07-farben-geaendert');

  // Farbe wieder abschalten, eine Spalte löschen
  await knopf(seite, 'Spalten und Sicherung').click();
  await seite.locator('.oeffnen', { hasText: 'Sport' }).click();
  await knopf(seite, 'Ohne').click();
  soll('Ohne Farbe kein Feld für rote Wörter', await seite.locator('#f-rot').count(), 0);
  await knopf(seite, 'Speichern').click();
  await seite.locator('.oeffnen', { hasText: 'Lesen' }).click();
  await knopf(seite, 'Spalte löschen').click();
  soll('Löschen fragt nach', await seite.locator('.gefahr p').innerText(), '»Lesen« mit allen Einträgen dieser Spalte löschen? Das lässt sich nicht zurückholen.');
  await knopf(seite, 'Endgültig löschen').click();
  soll('Spalte löschen', await spaltenliste(seite), ['Ort', 'Sport', 'Obst', 'Tee']);
  await knopf(seite, 'Zurück zur Tabelle').click();
  soll('Die Tabelle folgt den Spalten', await titel(seite), ['Tag', 'Ort', 'Sport', 'Obst', 'Tee']);
  soll('Farbe abgeschaltet: die Einträge stehen ohne da', [await steht(seite, '2026-11-30', 2), await farbe(seite, '2026-11-30', 2)], ['Yoga', null]);
  await knopf(seite, 'Spalten und Sicherung').click();
  for (const name of ['Fünfte', 'Sechste']) {
    await knopf(seite, 'Neue Spalte').click();
    await seite.fill('#f-titel', name);
    await knopf(seite, 'Ja / Nein').click();
    await knopf(seite, 'Speichern').click();
  }
  soll('Bei sechs Spalten ist Schluss', [await knopf(seite, 'Neue Spalte').isDisabled(), (await spaltenliste(seite)).length], [true, 6]);
  await knopf(seite, 'Zurück zur Tabelle').click();
  soll('Sechs Spalten passen in die Breite', await passtInDieBreite(seite), true);
  await bild(seite, '08-sechs-spalten');
  soll('Beispielmodus schreibt nichts in den Speicher', await seite.evaluate(() => localStorage.length), 0);
  await kontext.close();

  // ---- Echter Betrieb: Spalten anlegen, behalten, sichern, einlesen, ohne Netz
  ({ kontext, seite } = await oeffne());
  await seite.goto(ADRESSE);
  await seite.waitForSelector('.einstieg');
  soll('Erster Start: keine Tabelle, sondern die Einladung', [await seite.locator('table').count(), await seite.locator('h1').innerText()], [0, 'Strichliste']);
  await bild(seite, '09-erster-start');
  await knopf(seite, 'Erste Spalte anlegen').click();
  soll('Formular springt in den Namen', await seite.evaluate(() => document.activeElement?.id), 'f-titel');
  await knopf(seite, 'Speichern').click();
  soll('Ohne Namen keine Spalte', await seite.locator('.fehler').innerText(), 'Gib der Spalte einen Namen.');
  await seite.fill('#f-titel', 'Ort');
  soll('Meldung geht beim Nachbessern weg', await seite.locator('.fehler').count(), 0);
  await knopf(seite, 'Speichern').click();
  await knopf(seite, 'Neue Spalte').click();
  await seite.fill('#f-titel', 'Sport');
  await seite.fill('#f-vorschlaege', 'Laufen, Gym');
  await knopf(seite, 'Einfärben').click();
  soll('Vorschläge überstehen das Umschalten der Farbe', await seite.inputValue('#f-vorschlaege'), 'Laufen, Gym');
  await seite.fill('#f-rot', 'nein');
  await bild(seite, '10-neue-spalte');
  await knopf(seite, 'Speichern').click();
  await knopf(seite, 'Neue Spalte').click();
  await seite.fill('#f-titel', 'Abends');
  await knopf(seite, 'Ja / Nein').click();
  soll('Name übersteht das Umschalten der Art', await seite.inputValue('#f-titel'), 'Abends');
  soll('Ja/Nein hat keine Vorschläge', await seite.locator('#f-vorschlaege').count(), 0);
  await knopf(seite, 'Nein ist gut').click();
  await knopf(seite, 'Speichern').click();
  await knopf(seite, 'Neue Spalte').click();
  await seite.fill('#f-titel', 'Tee');
  await knopf(seite, 'Zähler').click();
  await knopf(seite, 'Speichern').click();
  soll('Vier Spalten angelegt', await spaltenliste(seite), ['Ort', 'Sport', 'Abends', 'Tee']);
  await knopf(seite, 'Zurück zur Tabelle').click();
  await seite.waitForSelector(HEUTE);
  soll('Tabelle mit den eigenen Spalten', await titel(seite), ['Tag', 'Ort', 'Sport', 'Abends', 'Tee']);
  soll('Leer: drei Wochen zurück, zwei voraus',
    [await seite.locator('tr[data-tag]').first().getAttribute('data-tag'), await seite.locator('tr[data-tag]').last().getAttribute('data-tag')],
    ['2026-11-08', '2026-12-13']);
  soll('Heute zeigt, was fehlt', await seite.locator(`${HEUTE} .platz`).allInnerTexts(), ['Ort', 'Sport']);
  soll('Heute steht in der Mitte', await lage(seite, HEUTE), 0.5);
  await bild(seite, '11-eigene-spalten');
  await zelle(seite, '2026-11-29', 1).click();
  await seite.waitForSelector('dialog[open]');
  soll('Erster Eintrag: nichts vorzuschlagen, gleich tippen', await seite.evaluate(() => document.activeElement?.id), 'neu-feld');
  await seite.fill('#neu-feld', 'Mainz');
  await seite.keyboard.press('Enter');
  await zelle(seite, '2026-11-29', 2).click();
  soll('Vorschläge aus dem Formular, das rote Wort dabei', await seite.locator('.chip').allInnerTexts(), ['Laufen', 'Gym', 'nein']);
  await knopf(seite, 'nein').click();
  soll('Eigene Spalte: nein ist rot', await farbe(seite, '2026-11-29', 2), 'rot');
  await zelle(seite, '2026-11-29', 3).click();
  await zelle(seite, '2026-11-29', 3).click();
  soll('Eigene Spalte: nein ist gut, also grün', [await steht(seite, '2026-11-29', 3), await farbe(seite, '2026-11-29', 3)], ['nein', 'gruen']);
  await zelle(seite, '2026-11-29', 4).click();
  await seite.reload();
  await seite.waitForSelector(HEUTE);
  soll('Spalten, Einträge und Farben überstehen das Neuladen',
    [await titel(seite), await steht(seite, '2026-11-29', 1), await steht(seite, '2026-11-29', 4), await farbe(seite, '2026-11-29', 2), await farbe(seite, '2026-11-29', 3)],
    [['Tag', 'Ort', 'Sport', 'Abends', 'Tee'], 'Mainz', '1', 'rot', 'gruen']);

  await knopf(seite, 'Spalten und Sicherung').click();
  const [geladen] = await Promise.all([seite.waitForEvent('download'), knopf(seite, 'Sicherung speichern').click()]);
  const sicherung = path.join(BILDER, 'sicherung.json');
  await geladen.saveAs(sicherung);
  soll('Sicherung trägt das Datum im Namen', geladen.suggestedFilename(), 'strichliste-2026-11-29.json');
  soll('Sicherung enthält Spalten und Einträge', JSON.parse(fs.readFileSync(sicherung, 'utf8')), {
    version: 1,
    spalten: [
      { id: 's1', titel: 'Ort', art: 'auswahl', vorschlaege: [] },
      { id: 's2', titel: 'Sport', art: 'auswahl', vorschlaege: ['Laufen', 'Gym'], farbig: true, rot: ['nein'] },
      { id: 's3', titel: 'Abends', art: 'janein', gut: 'nein' },
      { id: 's4', titel: 'Tee', art: 'zaehler' },
    ],
    tage: { '2026-11-29': { s1: 'Mainz', s2: 'nein', s3: false, s4: 1 } },
  });

  // Etwas ändern, dann die Sicherung zurückspielen
  await seite.locator('.oeffnen', { hasText: 'Tee' }).click();
  await knopf(seite, 'Spalte löschen').click();
  await knopf(seite, 'Endgültig löschen').click();
  await seite.setInputFiles('#sicherung-datei', sicherung);
  // Die Datei wird erst gelesen; die Rückfrage steht einen Moment später da.
  await seite.getByText('Die Datei enthält').waitFor({ timeout: 5000 }).catch(() => {});
  soll('Einlesen fragt erst nach und sagt, was in der Datei ist', await seite.getByText('Die Datei enthält').innerText().catch(() => null),
    'Die Datei enthält 4 Spalten und 1 Tag mit Einträgen. Was jetzt auf diesem Gerät steht, wird damit ersetzt.');
  await knopf(seite, 'Ersetzen').click();
  soll('Einlesen meldet sich', await seite.locator('.hinweis').innerText(), 'Sicherung eingelesen.');
  soll('Einlesen bringt die Spalten zurück', await spaltenliste(seite), ['Ort', 'Sport', 'Abends', 'Tee']);
  const fremd = path.join(BILDER, 'fremd.json');
  fs.writeFileSync(fremd, '{"irgendwas":1}');
  await seite.setInputFiles('#sicherung-datei', fremd);
  await warte('Fremde Datei wird abgewiesen', () => seite.locator('.hinweis').innerText(), 'Das ist keine Strichliste-Sicherung.');
  fs.writeFileSync(fremd, 'kein json');
  await seite.setInputFiles('#sicherung-datei', fremd);
  await warte('Unlesbare Datei wird abgewiesen', () => seite.locator('.hinweis').innerText(),
    'Die Datei lässt sich nicht lesen. Ist es eine Sicherung aus der Strichliste?');
  await knopf(seite, 'Zurück zur Tabelle').click();
  soll('Abgewiesenes ändert nichts', [await titel(seite), await steht(seite, '2026-11-29', 4)], [['Tag', 'Ort', 'Sport', 'Abends', 'Tee'], '1']);
  fs.rmSync(sicherung);
  fs.rmSync(fremd);

  await seite.waitForFunction(() => navigator.serviceWorker.controller !== null, null, { timeout: 10000 }).catch(() => {});
  soll('Service Worker hat die Seite übernommen', await seite.evaluate(() => !!navigator.serviceWorker.controller), true);
  await kontext.setOffline(true);
  await seite.reload();
  await seite.waitForSelector(HEUTE, { timeout: 5000 }).catch(() => {});
  soll('Startet ohne Netz, mit den eigenen Daten', await steht(seite, '2026-11-29', 1).catch(() => null), 'Mainz');
  await kontext.close();

  // ---- Aktualisieren: eine neue Fassung kommt beim zweiten Öffnen — und nur ganz
  // Dafür läuft eine Kopie der App auf einem zweiten Server, an der sich
  // während des Laufs Dateien ändern lassen wie bei einem Hochladen.
  const kopie = path.join(BILDER, 'kopie');
  fs.rmSync(kopie, { recursive: true, force: true });
  for (const datei of ['index.html', 'stil.css', 'app.js', 'logik.js', 'beispiel.js', 'sw.js', 'manifest.webmanifest',
    'icon.svg', 'icon-180.png', 'icon-192.png', 'icon-512.png', 'scripts/server.mjs']) {
    fs.mkdirSync(path.dirname(path.join(kopie, datei)), { recursive: true });
    fs.copyFileSync(path.join(WURZEL, datei), path.join(kopie, datei));
  }
  const zweiter = await starteServer(kopie, PORT + 1);
  try {
    ({ kontext, seite } = await oeffne());
    await seite.goto(`http://localhost:${PORT + 1}/`);
    await seite.waitForFunction(() => navigator.serviceWorker.controller !== null, null, { timeout: 10000 });
    // Was die App gerade ausgeliefert bekommt: enthält die Datei die Marke?
    const hat = (datei, marke) => seite.evaluate(([d, m]) => fetch(d).then((r) => r.text()).then((t) => t.includes(m)), [datei, marke]);
    const haenge = (datei, text) => fs.appendFileSync(path.join(kopie, datei), text);
    const oeffneNeu = async () => { await seite.reload(); await seite.waitForSelector('.einstieg'); };
    // Länger als die drei Sekunden, die der Service Worker nach dem Öffnen abwartet.
    const abwarten = () => new Promise((r) => setTimeout(r, 4500));

    haenge('stil.css', '\n/* fassung-zwei */\n');
    haenge('logik.js', '\n// fassung-zwei\n');
    await oeffneNeu();
    soll('Nach dem Hochladen: das erste Öffnen zeigt noch den alten Stand',
      [await hat('stil.css', 'fassung-zwei'), await hat('logik.js', 'fassung-zwei')], [false, false]);
    await abwarten();
    await oeffneNeu();
    soll('Das zweite Öffnen zeigt den neuen Stand, alle Dateien zusammen',
      [await hat('stil.css', 'fassung-zwei'), await hat('logik.js', 'fassung-zwei')], [true, true]);

    // Eine halbe Fassung: eine Datei ist neu, eine andere fehlt auf dem Server.
    haenge('stil.css', '\n/* fassung-drei */\n');
    fs.renameSync(path.join(kopie, 'icon.svg'), path.join(kopie, 'icon.weg'));
    await abwarten();
    await oeffneNeu();
    soll('Fehlt eine Datei, bleibt alles beim bisherigen Stand', await hat('stil.css', 'fassung-drei'), false);
    fs.renameSync(path.join(kopie, 'icon.weg'), path.join(kopie, 'icon.svg'));
    await abwarten();
    await oeffneNeu();
    soll('Ist die Fassung wieder vollständig, kommt sie nach', await hat('stil.css', 'fassung-drei'), true);
    await kontext.close();
  } finally {
    zweiter.kill();
    fs.rmSync(kopie, { recursive: true, force: true });
  }

  // ---- Dunkel
  ({ kontext, seite } = await oeffne({ colorScheme: 'dark' }));
  await seite.goto(`${ADRESSE}?beispiel`);
  await seite.waitForSelector(HEUTE);
  await zelle(seite, '2026-11-29', 4).click();
  await bild(seite, '12-tabelle-dunkel');
  await kontext.close();

  // ---- Schmalstes iPhone (SE, 320) und ein Tablett: nichts darf seitwärts rollen
  for (const [name, breite] of [['13-schmal', 320], ['14-breit', 820]]) {
    ({ kontext, seite } = await oeffne({ viewport: { width: breite, height: 700 } }));
    await seite.goto(`${ADRESSE}?beispiel`);
    await seite.waitForSelector(HEUTE);
    soll(`${name}: passt in die Breite`, await passtInDieBreite(seite), true);
    // Auf 320 Punkten dürfen Spaltentitel gekürzt sein (dafür gibt es die
    // drei Punkte) — das Datum nie, sonst wäre die Zeile nicht mehr lesbar.
    const [datumGanz, titelGanz] = await nichtsAbgeschnitten(seite);
    soll(`${name}: Datum steht ganz da`, datumGanz, true);
    if (breite >= 390) soll(`${name}: Spaltentitel stehen ganz da`, titelGanz, true);
    await bild(seite, name);
    await kontext.close();
  }

  soll('Keine Fehler in der Konsole', meldungen, []);
}

(async () => {
  fs.mkdirSync(BILDER, { recursive: true });
  const server = await starteServer();
  const browser = await chromium.launch();
  try {
    await rundgang(browser);
  } finally {
    await browser.close();
    server.kill();
  }
  if (fehler) {
    console.error(`\n${fehler} Abweichungen. Bilder in test/bilder/.`);
    process.exit(1);
  }
  console.log('✓ Rundgang ohne Abweichung. Jetzt die Bilder in test/bilder/ ansehen.');
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
