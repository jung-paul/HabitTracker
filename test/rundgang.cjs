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
const { pathToFileURL } = require('node:url');

const WURZEL = path.join(__dirname, '..');
const BILDER = path.join(__dirname, 'bilder');
const PORT = 3099;
const ADRESSE = `http://localhost:${PORT}/`;
const JETZT = new Date('2026-11-29T10:00:00+01:00');
const HEUTE = '#tag-2026-11-29';

// Schlüssel sortiert: zwei Objekte mit gleichem Inhalt sollen gleich sein,
// egal in welcher Reihenfolge ihre Felder angelegt wurden.
const kanon = (x) => JSON.stringify(x, (_, w) => (
  w && typeof w === 'object' && !Array.isArray(w)
    ? Object.fromEntries(Object.keys(w).sort().map((k) => [k, w[k]]))
    : w
));

let fehler = 0;
function soll(name, ist, erwartet) {
  if (kanon(ist) === kanon(erwartet)) return;
  fehler += 1;
  console.error(`✗ ${name}\n    ist:  ${kanon(ist)}\n    soll: ${kanon(erwartet)}`);
}

// Liest so lange nach, bis der Wert stimmt — für alles, was erst nach einem
// Dateizugriff, einem Ereignis oder sanftem Rollen auf der Seite steht.
async function warte(name, lies, erwartet) {
  let ist;
  for (let i = 0; i < 30; i += 1) {
    ist = await lies();
    if (kanon(ist) === kanon(erwartet)) break;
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
  // null, wenn sie gerade nicht gezeichnet ist — die Tabelle hält nur die
  // Zeilen um den sichtbaren Ausschnitt.
  const lage = (seite, sel) => seite.evaluate((s) => {
    const zeile = document.querySelector(s);
    if (!zeile) return null;
    const r = zeile.getBoundingClientRect();
    return Math.round(((r.top + r.height / 2) / window.innerHeight) * 10) / 10;
  }, sel);
  // Rollt an eine Stelle ('ende' = ganz nach unten) und wartet zwei Bilder
  // ab: erst dann hat die Tabelle ihr Fenster nachgeführt.
  const rolle = (seite, y) => seite.evaluate((ziel) => new Promise((fertig) => {
    window.scrollTo(0, ziel === 'ende' ? document.documentElement.scrollHeight : ziel);
    requestAnimationFrame(() => requestAnimationFrame(() => fertig(window.scrollY)));
  }), y);
  // Der oberste Tag unter dem festen Kopf, der unterste im Bild, und wie
  // viele Tageszeilen überhaupt gezeichnet sind.
  const sichtbar = (seite) => seite.evaluate(() => {
    const unterKopf = document.querySelector('.titel th').getBoundingClientRect().bottom;
    const alle = [...document.querySelectorAll('tr[data-tag]')];
    const drin = alle.filter((z) => { const r = z.getBoundingClientRect(); return r.bottom > unterKopf + 1 && r.top < window.innerHeight - 1; });
    return [drin[0]?.dataset.tag ?? null, drin[drin.length - 1]?.dataset.tag ?? null, alle.length];
  });
  // Wo eine Zeile auf der ganzen Seite steht, auf halbe Punkte genau.
  const stelle = (seite, tag) => seite.evaluate((t) => {
    const zeile = document.getElementById(`tag-${t}`);
    return zeile ? Math.round((zeile.getBoundingClientRect().top + window.scrollY) * 2) / 2 : null;
  }, tag);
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
  soll('Gezeichnet ist nur ein Fenster um heute: oben das Frühere, unten das Spätere',
    await seite.evaluate(() => { const t = [...document.querySelectorAll('tr[data-tag]')].map((z) => z.dataset.tag); return [t.length < 130, t.includes('2026-11-29'), t.join() === [...t].sort().join()]; }),
    [true, true, true]);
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

  // Mehrere Dinge an einem Tag
  const gewaehlt = () => seite.locator('.chip.gewaehlt').allInnerTexts();
  await zelle(seite, '2026-12-03', 2).click();
  soll('Auswahl öffnet auf »Eines«', await knopf(seite, 'Eines').getAttribute('aria-pressed'), 'true');
  soll('Vorschläge sind einzelne Dinge, nie eine Verbindung', (await seite.locator('.chip').allInnerTexts()).some((t) => t.includes('+')), false);
  await knopf(seite, 'Mehrere').click();
  await knopf(seite, 'Laufen').click();
  await knopf(seite, 'Gym').click();
  soll('Mehrere: antippen wählt an, das Fenster bleibt offen', [await gewaehlt(), await seite.locator('dialog[open]').count()], [['Laufen', 'Gym'], 1]);
  await seite.fill('#neu-feld', 'schwimmen');
  await knopf(seite, 'Dazu').click();
  soll('Mehrere: Getipptes kommt dazu und ist gleich gewählt', await gewaehlt(), ['Laufen', 'Gym', 'schwimmen']);
  await knopf(seite, 'Gym').click();
  soll('Mehrere: nochmal antippen wählt ab', await gewaehlt(), ['Laufen', 'schwimmen']);
  await bild(seite, '22-mehrere-waehlen');
  await knopf(seite, 'Fertig').click();
  soll('Mehrere: mit Plus verbunden in der Zelle, grün', [await steht(seite, '2026-12-03', 2), await farbe(seite, '2026-12-03', 2)], ['Laufen + schwimmen', 'gruen']);
  await zelle(seite, '2026-12-03', 2).click();
  soll('Zelle mit mehreren öffnet gleich auf »Mehrere«, beides gewählt',
    [await knopf(seite, 'Mehrere').getAttribute('aria-pressed'), await gewaehlt()], ['true', ['Laufen', 'schwimmen']]);
  await knopf(seite, 'Eines').click();
  soll('Zurück zu »Eines«: das erste bleibt', await gewaehlt(), ['Laufen']);
  await knopf(seite, 'Gym').click();
  soll('»Eines«: ein Tipp ersetzt und schließt', [await steht(seite, '2026-12-03', 2), await seite.locator('dialog[open]').count()], ['Gym', 0]);
  await zelle(seite, '2026-12-04', 2).click();
  await seite.fill('#neu-feld', 'laufen+GYM');
  await knopf(seite, 'Eintragen').click();
  soll('Auch getippt geht es: mit Plus, in bekannter Schreibweise', await steht(seite, '2026-12-04', 2), 'Laufen + Gym');
  await zelle(seite, '2026-12-04', 2).click();
  await knopf(seite, 'Laufen').click();
  await knopf(seite, 'Gym').click();
  await knopf(seite, 'nein').click();
  await knopf(seite, 'Fertig').click();
  soll('Nur das rote Wort allein ist rot', [await steht(seite, '2026-12-04', 2), await farbe(seite, '2026-12-04', 2)], ['nein', 'rot']);
  await zelle(seite, '2026-12-04', 2).click();
  await knopf(seite, 'Leeren').click();
  await bild(seite, '04-ausgefuellt');

  // Durchrollen: ohne Knopf von vier Wochen vor dem ersten Eintrag bis in die Zukunft
  soll('Kein Knopf zum Nachladen', [await knopf(seite, 'Frühere Tage zeigen').count(), await knopf(seite, 'Weitere Tage zeigen').count()], [0, 0]);
  // Dieselbe Zeile, aus drei verschiedenen Fenstern heraus gemessen, muss an
  // derselben Stelle der Seite stehen — sonst spränge der Inhalt beim Rollen.
  const fest = await stelle(seite, '2026-11-10');
  await rolle(seite, fest - 120);
  const vonOben = await stelle(seite, '2026-11-10');
  await rolle(seite, fest - 700);
  soll('Eine Zeile steht an derselben Stelle, egal welches Fenster gezeichnet ist', [vonOben, await stelle(seite, '2026-11-10')], [fest, fest]);

  await rolle(seite, 0);
  soll('Ganz oben: vier Wochen vor dem ersten Eintrag', (await sichtbar(seite))[0], '2026-08-23');
  soll('Kopfleiste folgt beim Rollen', await seite.locator('#monat-jetzt').innerText(), 'August 2026');
  soll('Kopf bleibt beim Rollen oben', await seite.evaluate(() => Math.round(document.querySelector('.titel th').getBoundingClientRect().top)), 52);

  // In Schritten durch die ganze Vergangenheit: an jeder Stelle stehen Zeilen
  // im Bild, das Datum steigt, und gezeichnet sind nie mehr als ein paar Monate.
  const gang = await seite.evaluate(async () => {
    const bild = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const unterKopf = () => document.querySelector('.titel th').getBoundingClientRect().bottom;
    const oberste = [];
    let luft = 0;
    let meiste = 0;
    let y = 0;
    for (;;) {
      window.scrollTo(0, y);
      await bild();
      const zeilen = [...document.querySelectorAll('tr[data-tag]')];
      meiste = Math.max(meiste, zeilen.length);
      const mitte = document.elementFromPoint(window.innerWidth / 2, (unterKopf() + window.innerHeight) / 2)?.closest('tr');
      if (!mitte || mitte.classList.contains('luft')) luft += 1;
      const oben = zeilen.find((z) => z.getBoundingClientRect().bottom > unterKopf() + 1)?.dataset.tag;
      oberste.push(oben);
      if (!oben || oben > '2026-11-29') break;
      y += 500;
    }
    return { luft, meiste: meiste < 130, steigt: oberste.every((t, i) => i === 0 || t >= oberste[i - 1]), schritte: oberste.length > 5 };
  });
  soll('Beim Durchrollen: nie Luft im Bild, das Datum steigt, wenige Zeilen gezeichnet', gang, { luft: 0, meiste: true, steigt: true, schritte: true });

  // Die Zukunft wächst beim Rollen von selbst
  const endeVorher = (await sichtbar(seite))[1];
  await rolle(seite, 'ende');
  await rolle(seite, 'ende');
  await rolle(seite, 'ende');
  const endeNachher = (await sichtbar(seite))[1];
  soll('Unten angekommen wächst die Tabelle weiter', [endeNachher > '2027-02-01', endeNachher > endeVorher], [true, true]);

  await knopf(seite, 'Heute').click();
  await warte('»Heute« führt zurück in die Mitte', () => lage(seite, HEUTE), 0.5);

  // Nachtragen ganz oben: die Tabelle bekommt darüber neue leere Wochen, und
  // die Zeile, in die man getippt hat, bleibt, wo sie war.
  await rolle(seite, 0);
  const obenVorher = await zelle(seite, '2026-08-23', 4).evaluate((el) => Math.round(el.getBoundingClientRect().top));
  await zelle(seite, '2026-08-23', 4).click();
  soll('Nachtragen in der ersten Zeile', await steht(seite, '2026-08-23', 4), '1');
  soll('… die Zeile bleibt an ihrer Stelle', await zelle(seite, '2026-08-23', 4).evaluate((el) => Math.round(el.getBoundingClientRect().top)), obenVorher);
  await rolle(seite, 0);
  soll('… und darüber stehen neue vier Wochen', (await sichtbar(seite))[0], '2026-07-26');
  await knopf(seite, 'Tabelle').click();
  soll('Der Reiter Tabelle führt zu heute', await lage(seite, HEUTE), 0.5);

  // Spalten: verschieben, umbenennen, löschen, anlegen bis zur Grenze
  await knopf(seite, 'Einstellungen').click();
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
  await knopf(seite, 'Tabelle').click();
  soll('Nein ist gut: das Ja von vorhin ist jetzt rot', await farbe(seite, '2026-11-29', 3), 'rot');
  soll('Ein weiteres rotes Wort färbt vorhandene Einträge um', await farbe(seite, '2026-11-30', 2), 'rot');
  soll('Zähler in Rot', await zelle(seite, '2026-11-29', 5).locator('.zahl').getAttribute('class'), 'zahl z-rot');
  soll('Umbenennen lässt die Einträge stehen', await steht(seite, '2026-11-29', 5), '3');
  soll('Zurück: heute wieder in der Mitte', await lage(seite, HEUTE), 0.5);
  await bild(seite, '07-farben-geaendert');

  // Farbe wieder abschalten, eine Spalte löschen
  await knopf(seite, 'Einstellungen').click();
  await seite.locator('.oeffnen', { hasText: 'Sport' }).click();
  await knopf(seite, 'Ohne').click();
  soll('Ohne Farbe kein Feld für rote Wörter', await seite.locator('#f-rot').count(), 0);
  await knopf(seite, 'Speichern').click();
  await seite.locator('.oeffnen', { hasText: 'Lesen' }).click();
  await knopf(seite, 'Spalte löschen').click();
  soll('Löschen fragt nach', await seite.locator('.gefahr p').innerText(), '»Lesen« mit allen Einträgen dieser Spalte löschen? Das lässt sich nicht zurückholen.');
  await knopf(seite, 'Endgültig löschen').click();
  soll('Spalte löschen', await spaltenliste(seite), ['Ort', 'Sport', 'Obst', 'Tee']);
  await knopf(seite, 'Tabelle').click();
  soll('Die Tabelle folgt den Spalten', await titel(seite), ['Tag', 'Ort', 'Sport', 'Obst', 'Tee']);
  soll('Farbe abgeschaltet: die Einträge stehen ohne da', [await steht(seite, '2026-11-30', 2), await farbe(seite, '2026-11-30', 2)], ['Yoga', null]);
  await knopf(seite, 'Einstellungen').click();
  for (const name of ['Fünfte', 'Sechste']) {
    await knopf(seite, 'Neue Spalte').click();
    await seite.fill('#f-titel', name);
    await knopf(seite, 'Ja / Nein').click();
    await knopf(seite, 'Speichern').click();
  }
  soll('Bei sechs Spalten ist Schluss', [await knopf(seite, 'Neue Spalte').isDisabled(), (await spaltenliste(seite)).length], [true, 6]);
  await knopf(seite, 'Tabelle').click();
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
  await knopf(seite, 'Tabelle').click();
  await seite.waitForSelector(HEUTE);
  soll('Tabelle mit den eigenen Spalten', await titel(seite), ['Tag', 'Ort', 'Sport', 'Abends', 'Tee']);
  await rolle(seite, 0);
  soll('Ohne Einträge: vier Wochen zurück zum Nachtragen', (await sichtbar(seite))[0], '2026-11-01');
  await knopf(seite, 'Tabelle').click();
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
  // »Nein ist gut«: die gute Antwort kommt zuerst, also nein, ja, leer.
  await zelle(seite, '2026-11-29', 3).click();
  soll('Nein ist gut: der erste Tipp trägt nein ein, grün', [await steht(seite, '2026-11-29', 3), await farbe(seite, '2026-11-29', 3)], ['nein', 'gruen']);
  await zelle(seite, '2026-11-29', 3).click();
  soll('Nein ist gut: der zweite Tipp ja, rot', [await steht(seite, '2026-11-29', 3), await farbe(seite, '2026-11-29', 3)], ['ja', 'rot']);
  await zelle(seite, '2026-11-29', 3).click();
  soll('Nein ist gut: der dritte Tipp leert', await steht(seite, '2026-11-29', 3), '');
  await zelle(seite, '2026-11-29', 3).click();
  await zelle(seite, '2026-11-29', 4).click();
  await seite.reload();
  await seite.waitForSelector(HEUTE);
  soll('Spalten, Einträge und Farben überstehen das Neuladen',
    [await titel(seite), await steht(seite, '2026-11-29', 1), await steht(seite, '2026-11-29', 4), await farbe(seite, '2026-11-29', 2), await farbe(seite, '2026-11-29', 3)],
    [['Tag', 'Ort', 'Sport', 'Abends', 'Tee'], 'Mainz', '1', 'rot', 'gruen']);
  // Der Browser rollt nach einem Neuladen gern an die alte Stelle zurück;
  // die App soll trotzdem bei heute aufgehen.
  await new Promise((r) => setTimeout(r, 300));
  soll('Nach dem Neuladen steht heute wieder in der Mitte', await lage(seite, HEUTE), 0.5);

  await knopf(seite, 'Einstellungen').click();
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
  await knopf(seite, 'Tabelle').click();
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

  // ---- Statistik: die Ansicht zeigt, was logik.js rechnet
  // Erwartet wird nicht eine abgeschriebene Zahl, sondern das Ergebnis der
  // geprüften Rechenregeln über dieselben Beispieldaten. So fällt auf, wenn
  // die Ansicht etwas anderes zeigt, als gerechnet wurde.
  const logik = await import(pathToFileURL(path.join(WURZEL, 'logik.js')).href);
  const { beispielDaten } = await import(pathToFileURL(path.join(WURZEL, 'beispiel.js')).href);
  const muster = beispielDaten('2026-11-29');
  const gerechnet = (art, jahr) => {
    const { von, bis } = logik.zeitraum(muster, '2026-11-29', art, jahr);
    const je = {};
    for (const sp of muster.spalten) je[sp.titel] = { ...logik.auswertung(muster, sp, von, bis), lauf: logik.verlauf(muster, sp, von, bis) };
    return je;
  };
  ({ kontext, seite } = await oeffne());
  await seite.goto(`${ADRESSE}?beispiel`);
  await seite.waitForSelector(HEUTE);
  await knopf(seite, 'Statistik').click();
  // Der Name genau, nicht als Teil: »Ort« steckt auch in »Sport«.
  const block = (name) => seite.locator('.abschnitt', { has: seite.locator('h2', { hasText: new RegExp(`^${name}$`) }) });
  // Name und Zahl sind zwei Kästchen nebeneinander; gelesen wird mit einem
  // Leerzeichen dazwischen, wie man es sieht.
  const legende = async (name) => (await block(name).locator('.legende li').allInnerTexts()).map((t) => t.replace(/\s+/g, ' '));
  const ablesung = (name) => block(name).locator('.ablesung').innerText();

  let e = gerechnet('wochen');
  soll('Statistik: ein Abschnitt je Spalte, in ihrer Reihenfolge', await seite.locator('.abschnitt h2').allInnerTexts(), ['Ort', 'Sport', 'Lesen', 'Kaffee', 'Obst']);
  soll('Statistik nennt ihren Zeitraum', await seite.locator('.seite > .leise').innerText(), '2.11.2026 bis heute · 28 Tage. Vorgemerktes zählt nicht mit.');
  soll('Wertende Auswahl: gut, das rote Wort, offen – mit Zahlen',
    await legende('Sport'), [`gut ${e.Sport.gruen}`, `nein ${e.Sport.rot}`, `offen ${e.Sport.tage - e.Sport.mit}`]);
  soll('Die Teile des Balkens ergeben zusammen den Zeitraum', e.Sport.gruen + e.Sport.rot + (e.Sport.tage - e.Sport.mit), 28);
  soll('Der Balken zeigt nur Teile, die es gibt',
    await block('Sport').locator('.teile i').count(), [e.Sport.gruen, e.Sport.rot, e.Sport.tage - e.Sport.mit].filter((n) => n > 0).length);
  soll('Rangliste: was wie oft dastand, häufigstes zuerst',
    await block('Sport').locator('.rang li').evaluateAll((zeilen) => zeilen.map((li) => [li.querySelector('.rang-name').textContent, Number(li.querySelector('.rang-zahl').textContent)])),
    e.Sport.werte.map((w) => [w.wert, w.anzahl]));
  // Auf einen Prozentpunkt genau: gemessen werden ganze Bildpunkte, da darf
  // die Rundung um eins danebenliegen.
  const breiten = await block('Sport').locator('.rang-balken i').evaluateAll((balken) => balken.map((b) => (b.getBoundingClientRect().width / b.parentElement.getBoundingClientRect().width) * 100));
  soll('Rangliste: der längste Balken füllt die Breite, die anderen im Verhältnis',
    breiten.map((b, i) => Math.abs(b - (e.Sport.werte[i].anzahl / e.Sport.werte[0].anzahl) * 100) <= 1), e.Sport.werte.map(() => true));
  soll('Ein Tag mit »Laufen + Gym« zählt für beide, aber nur als ein Tag',
    [muster.tage['2026-11-20'].sport, e.Sport.werte.reduce((n, w) => n + w.anzahl, 0) - e.Sport.mit], ['Laufen + Gym', 1]);
  soll('Auswahl ohne Farben: nur die Rangliste', [await block('Ort').locator('.teile').count(), await block('Ort').locator('.rang li').count()], [0, e.Ort.werte.length]);
  soll('Ja/Nein mit »ja ist gut«: ja, nein, offen', await legende('Lesen'), [`ja ${e.Lesen.gruen}`, `nein ${e.Lesen.rot}`, `offen ${e.Lesen.tage - e.Lesen.mit}`]);
  soll('Serien stehen bei wertenden Spalten', await block('Lesen').locator('.kacheln dt').allInnerTexts(), ['Serie jetzt', 'Längste Serie', 'Anteil grün']);
  const serie = logik.serien(muster, muster.spalten.find((x) => x.titel === 'Lesen'), '2026-11-29');
  soll('Serien wie gerechnet', (await block('Lesen').locator('.kacheln dd').allInnerTexts()).slice(0, 2),
    [`${serie.aktuell} ${serie.aktuell === 1 ? 'Tag' : 'Tage'}`, `${serie.laengste} ${serie.laengste === 1 ? 'Tag' : 'Tage'}`]);
  soll('Kennzahlen bleiben einzeilig', await seite.locator('.kacheln dd').evaluateAll((z) => z.every((x) => x.getBoundingClientRect().height < 30)), true);
  soll('Zähler: Summe, Tage, Schnitt',
    await block('Kaffee').locator('.kacheln dd').allInnerTexts(),
    [String(e.Kaffee.summe), `${e.Kaffee.mit} von 28`, new Intl.NumberFormat('de-DE', { maximumFractionDigits: 1 }).format(e.Kaffee.summe / 4)]);
  soll('Zähler über vier Wochen: eine Säule je Tag', await block('Kaffee').locator('.saeule').count(), 28);
  soll('Säulen: anfangs ist die letzte gewählt, ihre Zahl steht da', await ablesung('Kaffee'), `${e.Kaffee.lauf.stuecke[27].summe} am So, 29.11.`);
  soll('Säulen: die höchste reicht bis zur oberen Linie, die anderen im Verhältnis',
    await block('Kaffee').locator('.saeule').evaluateAll((slots) => slots.map((sl) => (sl.firstElementChild ? Math.round((sl.firstElementChild.getBoundingClientRect().height / sl.getBoundingClientRect().height) * 100) : 0))),
    e.Kaffee.lauf.stuecke.map((x) => Math.round((x.summe / Math.max(...e.Kaffee.lauf.stuecke.map((y) => y.summe))) * 100)));
  soll('Säulen sind höchstens 24 Punkte breit', await block('Kaffee').locator('.saeule i').evaluateAll((b) => b.every((x) => x.getBoundingClientRect().width <= 24)), true);
  const flaeche = block('Kaffee').locator('.flaeche');
  await flaeche.scrollIntoViewIfNeeded();
  const rand = await flaeche.boundingBox();
  await seite.mouse.click(rand.x + 3, rand.y + rand.height / 2);
  soll('Antippen wählt die Säule unter dem Finger', await ablesung('Kaffee'), `${e.Kaffee.lauf.stuecke[0].summe} am Mo, 2.11.`);
  await flaeche.press('ArrowRight');
  soll('Pfeiltaste geht zur nächsten', await ablesung('Kaffee'), `${e.Kaffee.lauf.stuecke[1].summe} am Di, 3.11.`);
  soll('Dieselben Zahlen stehen als Tabelle zum Vorlesen da',
    await block('Kaffee').locator('.nur-vorlesen td').evaluateAll((z) => z.map((x) => Number(x.textContent))), e.Kaffee.lauf.stuecke.map((x) => x.summe));
  soll('Statistik passt in die Breite', await passtInDieBreite(seite), true);
  await seite.evaluate(() => window.scrollTo(0, 0));
  await bild(seite, '15-statistik');
  await block('Kaffee').locator('h2').scrollIntoViewIfNeeded();
  await bild(seite, '16-statistik-zaehler');

  await knopf(seite, '12 Monate').click();
  e = gerechnet('monate');
  soll('Zwölf Monate: der Zeitraum', await seite.locator('.seite > .leise').innerText(), `1.12.2025 bis heute · ${e.Kaffee.tage} Tage. Vorgemerktes zählt nicht mit.`);
  soll('Zwölf Monate: zwölf Säulen, jede mit ihrem Monat darunter',
    [await block('Kaffee').locator('.saeule').count(), await block('Kaffee').locator('.achse span').allInnerTexts()],
    [12, ['Dez', 'Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov']]);
  soll('Zwölf Monate: Kennzahlen bleiben einzeilig, auch »42 von 364«',
    await seite.locator('.kacheln dd').evaluateAll((z) => z.every((x) => x.getBoundingClientRect().height < 30)), true);
  soll('Zwölf Monate: die Summe folgt dem Zeitraum', await block('Kaffee').locator('.kacheln dd').first().innerText(), String(e.Kaffee.summe));
  soll('Zwölf Monate: die letzte Säule ist der laufende Monat', await ablesung('Kaffee'), `${e.Kaffee.lauf.stuecke[11].summe} im November 2026`);
  soll('Monatsnamen unter den Säulen sind nicht abgeschnitten',
    await block('Kaffee').locator('.achse span').evaluateAll((namen) => namen.every((n) => n.scrollWidth <= n.clientWidth)), true);
  await block('Kaffee').locator('h2').scrollIntoViewIfNeeded();
  await bild(seite, '17-statistik-jahr');

  // Kalenderjahr
  await knopf(seite, 'Jahr').click();
  e = gerechnet('jahr', 2026);
  soll('Jahr: das laufende ist vorgewählt, zur Auswahl steht jedes Jahr mit Einträgen',
    [await seite.locator('.chips.klein .chip').allInnerTexts(), await seite.locator('.chips.klein .chip.gewaehlt').innerText()], [['2026'], '2026']);
  soll('Jahr: vom 1. Januar bis heute', await seite.locator('.seite > .leise').innerText(), `1.1.2026 bis heute · ${e.Kaffee.tage} Tage. Vorgemerktes zählt nicht mit.`);
  soll('Jahr: ein Monat je Säule, Januar bis zum laufenden', await block('Kaffee').locator('.achse span').allInnerTexts(),
    ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov']);
  soll('Jahr: die Summe des Jahres', await block('Kaffee').locator('.kacheln dd').first().innerText(), String(e.Kaffee.summe));
  soll('Die vier Zeiträume stehen ganz da', await seite.locator('.wahl.vier button').evaluateAll((k) => k.every((x) => x.scrollWidth <= x.clientWidth)), true);
  await seite.evaluate(() => window.scrollTo(0, 0));
  await bild(seite, '23-statistik-kalenderjahr');

  await knopf(seite, 'Alles').click();
  e = gerechnet('alles');
  soll('Alles: ab dem ersten Eintrag', await seite.locator('.seite > .leise').innerText(), `20.9.2026 bis heute · ${e.Kaffee.tage} Tage. Vorgemerktes zählt nicht mit.`);
  soll('Alles: Monate von September bis November', await block('Kaffee').locator('.achse span').allInnerTexts(), ['Sep', 'Okt', 'Nov']);
  soll('Vorgemerktes zählt nicht: Hamburg am nächsten Wochenende fehlt in der Zählung',
    await block('Ort').locator('.rang li').evaluateAll((zeilen) => Object.fromEntries(zeilen.map((li) => [li.querySelector('.rang-name').textContent, Number(li.querySelector('.rang-zahl').textContent)])).Hamburg), 4);

  // Die Statistik richtet sich nach den Farben der Spalte.
  await knopf(seite, 'Einstellungen').click();
  await seite.locator('.oeffnen', { hasText: 'Lesen' }).click();
  await knopf(seite, 'Nein ist gut').click();
  await knopf(seite, 'Speichern').click();
  await knopf(seite, 'Statistik').click();
  soll('Farbe umgestellt: jetzt ist nein grün und steht vorn', await legende('Lesen'), [`nein ${e.Lesen.rot}`, `ja ${e.Lesen.gruen}`, `offen ${e.Lesen.tage - e.Lesen.mit}`]);
  soll('Die Statistik merkt sich den Zeitraum beim Wechsel der Reiter', await knopf(seite, 'Alles').getAttribute('aria-pressed'), 'true');
  await kontext.close();

  // Ein vergangenes Jahr auswerten: Einträge vom 1.11.2025 bis heute
  ({ kontext, seite } = await oeffne());
  await seite.goto(ADRESSE);
  await seite.evaluate(() => {
    const tage = {};
    const d = new Date(2026, 10, 29, 12);
    while (d >= new Date(2025, 10, 1)) {
      const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      // Abends: im Dezember 2025 durchgehend nein (gut), sonst jeden dritten Tag ja
      tage[k] = { s1: d.getDate() % 3 === 0 && !(d.getFullYear() === 2025 && d.getMonth() === 11), ...(d.getDate() === 15 ? { s2: 2 } : {}) };
      d.setDate(d.getDate() - 1);
    }
    localStorage.setItem('strichliste.v1', JSON.stringify({
      version: 1, tage, spalten: [{ id: 's1', titel: 'Abends', art: 'janein', gut: 'nein' }, { id: 's2', titel: 'Tee', art: 'zaehler' }],
    }));
  });
  await seite.reload();
  await seite.waitForSelector(HEUTE);
  await knopf(seite, 'Statistik').click();
  await knopf(seite, 'Jahr').click();
  soll('Zwei Jahre zur Auswahl, das neueste zuerst', await seite.locator('.chips.klein .chip').allInnerTexts(), ['2026', '2025']);
  soll('Laufendes Jahr: mit »Serie jetzt«', await block('Abends').locator('.kacheln dt').allInnerTexts(), ['Serie jetzt', 'Längste Serie', 'Anteil grün']);
  await knopf(seite, '2025').click();
  soll('Vergangenes Jahr: ganz, vom 1.1. bis 31.12.', await seite.locator('.seite > .leise').innerText(), '1.1.2025 bis 31.12.2025 · 365 Tage.');
  soll('Vergangenes Jahr: keine »Serie jetzt«', await block('Abends').locator('.kacheln dt').allInnerTexts(), ['Längste Serie', 'Anteil grün']);
  // Im Dezember 2025 31 gute Tage am Stück, davor ab dem 28.11. vier (30.11. ist ein Dreier-Tag: ja) —
  // die Serie läuft ins neue Jahr weiter, zählt für 2025 aber nur bis Silvester.
  soll('Vergangenes Jahr: die längste Serie endet an Silvester', (await block('Abends').locator('.kacheln dd').first().innerText()).replace(/\s+/g, ' '), '31 Tage');
  soll('Vergangenes Jahr: offen sind die Tage vor dem ersten Eintrag', (await legende('Abends'))[2], 'offen 304');
  soll('Vergangenes Jahr: zwölf Monate als Säulen, nur November und Dezember haben etwas',
    [await block('Tee').locator('.saeule').count(), await block('Tee').locator('.saeule i').count(), await block('Tee').locator('.kacheln dd').first().innerText()], [12, 2, '4']);
  await bild(seite, '24-statistik-vorjahr');
  await knopf(seite, '4 Wochen').click();
  await knopf(seite, 'Jahr').click();
  soll('Das gewählte Jahr bleibt beim Wechsel des Zeitraums gemerkt', await seite.locator('.chips.klein .chip.gewaehlt').innerText(), '2025');
  await kontext.close();

  // Ohne Spalten gibt es nichts auszuwerten.
  ({ kontext, seite } = await oeffne());
  await seite.goto(ADRESSE);
  await seite.waitForSelector('.einstieg');
  await knopf(seite, 'Statistik').click();
  soll('Statistik ohne Spalten: ein Hinweis statt leerer Abschnitte',
    [await seite.locator('.abschnitt').count(), await seite.locator('.einstieg').innerText()],
    [0, 'Hier steht die Auswertung, sobald es Spalten gibt. Lege sie in den Einstellungen an.']);
  await kontext.close();

  // ---- Jahre an Einträgen: die Tabelle bleibt klein und lässt sich durchrollen
  ({ kontext, seite } = await oeffne());
  await seite.goto(ADRESSE);
  await seite.evaluate(() => {
    const tage = {};
    const d = new Date(2026, 10, 29, 12);
    for (let i = 0; i < 5 * 365; i += 1) {
      const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      tage[k] = { s1: 'Mainz', ...(i % 7 === 0 ? { s2: 1 } : {}) };
      d.setDate(d.getDate() - 1);
    }
    localStorage.setItem('strichliste.v1', JSON.stringify({
      version: 1, tage, spalten: [{ id: 's1', titel: 'Ort', art: 'auswahl', vorschlaege: [] }, { id: 's2', titel: 'Kaffee', art: 'zaehler' }],
    }));
  });
  await seite.reload();
  await seite.waitForSelector(HEUTE);
  soll('Fünf Jahre: heute in der Mitte, gezeichnet nur wenige Zeilen', [await lage(seite, HEUTE), (await sichtbar(seite))[2] < 130], [0.5, true]);
  await rolle(seite, 0);
  // Der erste Eintrag ist der 1.12.2021 (1825 Tage vor dem 29.11.2026), davor vier Wochen Vorlauf.
  soll('Fünf Jahre: ganz oben steht der Anfang', [(await sichtbar(seite))[0], await seite.locator('#monat-jetzt').innerText()], ['2021-11-03', 'November 2021']);
  // Mitten hinein springen, weit weg von allem Gezeichneten
  const halb = await seite.evaluate(() => Math.round(document.documentElement.scrollHeight / 2));
  await rolle(seite, halb);
  const mitten = await sichtbar(seite);
  soll('Fünf Jahre: ein Sprung in die Mitte zeigt sofort Zeilen von dort', [mitten[0] > '2024-01-01' && mitten[0] < '2024-12-31', mitten[2] < 130, await steht(seite, mitten[0], 1)], [true, true, 'Mainz']);
  await knopf(seite, 'Heute').click();
  await warte('Fünf Jahre: »Heute« findet zurück', () => lage(seite, HEUTE), 0.5);
  await kontext.close();

  // ---- Eine vorhandene Liste einlesen
  // Die Form einer kopierten Tabelle: Kopfzeile mit namenloser Spalte für den
  // Wochentag, Tabulatoren, die letzte Zelle fehlt, wo sie leer ist.
  const kopiert = [
    'Wann?\t\tWo?\tSport?\tLesen?\tKaffee',
    '01.01.26\tDonnerstag\tMainz\tNein\tNein\t',
    '02.01.26\tFreitag\tMainz\tLaufen + Gym\tNein\t',
    '03.01.26\tSamstag\tKöln\tNein\tJa\tX',
    '04.01.26\tSonntag\tKöln\tlaufen\tNein',
    '05.01.26\tMontag\tMainz\tGym\tvielleicht\tXX',
  ].join('\n');
  const eigeneSpalten = [
    { id: 's1', titel: 'Ort', art: 'auswahl', vorschlaege: [] },
    { id: 's2', titel: 'Sport', art: 'auswahl', vorschlaege: ['Laufen', 'Gym'], farbig: true, rot: ['nein'] },
    { id: 's3', titel: 'Lesen', art: 'janein', gut: 'ja' },
    { id: 's4', titel: 'Kaffee', art: 'zaehler' },
    { id: 's5', titel: 'Obst', art: 'zaehler' },
  ];
  ({ kontext, seite } = await oeffne());
  await seite.goto(ADRESSE);
  // Die Spalten gleich in den Speicher legen; angelegt wurden sie oben schon von Hand.
  await seite.evaluate((spalten) => localStorage.setItem('strichliste.v1', JSON.stringify({
    version: 1, spalten, tage: { '2026-01-01': { s1: 'Mainz', s3: true }, '2026-11-28': { s1: 'Bonn' } },
  })), eigeneSpalten);
  await seite.reload();
  await seite.waitForSelector(HEUTE);
  const gespeichert = () => seite.evaluate(() => JSON.parse(localStorage.getItem('strichliste.v1')).tage);
  const ziele = () => seite.locator('.zuordnung select').evaluateAll((s) => s.map((x) => x.value));
  const uebersicht = async () => (await seite.locator('.abschnitt .legende li').allInnerTexts()).map((t) => t.replace(/\s+/g, ' '));

  await knopf(seite, 'Einstellungen').click();
  await knopf(seite, 'Liste einlesen').click();
  soll('Einlesen: ohne Reiterleiste, nur weiter oder zurück', await seite.locator('.reiter').count(), 0);
  await seite.fill('#l-text', 'Das ist\tkeine Tabelle\nmit Datum');
  await knopf(seite, 'Weiter').click();
  soll('Text ohne Datum wird abgewiesen', await seite.locator('.fehler').innerText(),
    'Ich finde keine Spalte mit einem Datum. Erkannt werden 01.01.26, 01.01.2026 und 2026-01-01.');
  await seite.fill('#l-text', kopiert);
  await bild(seite, '19-liste-einfuegen');
  await knopf(seite, 'Weiter').click();
  soll('Zuordnung: gelesene Zeilen genannt', await seite.locator('.einstieg').innerText(),
    '5 Zeilen gelesen. Prüfe, welche Spalte der Liste in welche Spalte der App gehört.');
  soll('Zuordnung vorgeschlagen: Datum, Wochentag bleibt draußen, der Rest findet seine Spalte',
    await ziele(seite), ['datum', '', 's1', 's2', 's3', 's4']);
  soll('Zuordnung zeigt Proben aus jeder Spalte',
    await seite.locator('.zuordnung .unterzeile').allInnerTexts(),
    ['01.01.26 · 02.01.26 · 03.01.26', 'Donnerstag · Freitag · Samstag', 'Mainz · Köln', 'Nein · Laufen + Gym · laufen', 'Nein · Ja · vielleicht', 'X · XX']);
  soll('Vorschau: Tage und Zeitraum', await seite.locator('.abschnitt p').first().innerText(), '5 Tage vom 1.1.2026 bis 5.1.2026.');
  soll('Vorschau: Einträge je Spalte', await uebersicht(), ['Ort 5', 'Sport 5', 'Lesen 4', 'Kaffee 2']);
  soll('Vorschau nennt, was nicht verstanden wurde',
    [await seite.locator('.unklar p').first().innerText(), await seite.locator('.unklar li').allInnerTexts()],
    ['1 Wert nicht verstanden – er bleibt leer:', ['Zeile 6, Lesen?: »vielleicht«']]);
  soll('Vorschau: was schon genauso dasteht, was anders',
    [await seite.getByText('schon genauso').innerText(), await seite.locator('.abschnitt .feld > span').innerText()],
    ['1 Eintrag steht schon genauso in der App.', '1 Eintrag steht in der App schon anders']);
  soll('Vorgabe: was in der App steht, bleibt', await knopf(seite, '14 Einträge übernehmen').count(), 1);
  await bild(seite, '20-liste-zuordnen');
  await seite.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await bild(seite, '21-liste-vorschau');
  soll('Zuordnen passt in die Breite', await passtInDieBreite(seite), true);

  // Zuordnung ändern: die Vorschau rechnet mit
  await seite.selectOption('#l-ziel-3', '');
  soll('Spalte abgewählt: sie fällt aus der Vorschau', await uebersicht(), ['Ort 5', 'Lesen 4', 'Kaffee 2']);
  await seite.selectOption('#l-ziel-2', 's2');
  soll('Eine Spalte der App wird nur einmal vergeben', await ziele(seite), ['datum', '', 's2', '', 's3', 's4']);
  await seite.selectOption('#l-ziel-2', 's1');
  await seite.selectOption('#l-ziel-3', 's2');
  await seite.selectOption('#l-ziel-0', '');
  soll('Ohne Datum geht es nicht weiter',
    [await seite.locator('.abschnitt .fehler').innerText(), await knopf(seite, 'Nichts zu übernehmen').isDisabled()],
    ['Wähle die Spalte, in der das Datum steht.', true]);
  await seite.selectOption('#l-ziel-0', 'datum');
  await knopf(seite, 'Liste nehmen').click();
  await knopf(seite, '15 Einträge übernehmen').click();
  soll('Eingelesen: Meldung, zurück in den Einstellungen',
    [await seite.locator('.hinweis').innerText(), await seite.locator('h1').innerText()], ['15 Einträge eingelesen.', 'Einstellungen']);
  soll('Im Speicher: gedeutet, angeglichen, die Liste hat Vorrang bekommen', await gespeichert(), {
    '2026-01-01': { s1: 'Mainz', s3: false, s2: 'nein' },
    '2026-01-02': { s1: 'Mainz', s2: 'Laufen + Gym', s3: false },
    '2026-01-03': { s1: 'Köln', s2: 'nein', s3: true, s4: 1 },
    '2026-01-04': { s1: 'Köln', s2: 'Laufen', s3: false },
    '2026-01-05': { s1: 'Mainz', s2: 'Gym', s4: 2 },
    '2026-11-28': { s1: 'Bonn' },
  });
  await knopf(seite, 'Statistik').click();
  await knopf(seite, 'Alles').click();
  soll('Die Statistik reicht jetzt bis zum ersten eingelesenen Tag',
    (await seite.locator('.seite > .leise').innerText()).startsWith('1.1.2026 bis heute'), true);
  soll('Eingelesener Zähler in der Statistik: X und XX sind zusammen 3', await block('Kaffee').locator('.kacheln dd').first().innerText(), '3');
  await knopf(seite, 'Einstellungen').click();
  await knopf(seite, 'Letztes Einlesen zurücknehmen').click();
  soll('Zurückgenommen: der Stand von vorher',
    [await gespeichert(), await seite.locator('.hinweis').innerText(), await knopf(seite, 'Letztes Einlesen zurücknehmen').count()],
    [{ '2026-01-01': { s1: 'Mainz', s3: true }, '2026-11-28': { s1: 'Bonn' } }, 'Das Einlesen ist zurückgenommen.', 0]);

  // Aus einer Datei, wie Excel sie als »CSV« speichert: Semikolon und die
  // alte Windows-Kodierung — der Umlaut darf nicht kaputtgehen.
  const csvDatei = path.join(BILDER, 'liste.csv');
  fs.writeFileSync(csvDatei, Buffer.from('Wann;Wo;Kaffee\r\n01.02.2026;Köln;2\r\n02.02.2026;München;\r\n', 'latin1'));
  await knopf(seite, 'Liste einlesen').click();
  await seite.setInputFiles('#l-datei', csvDatei);
  await seite.waitForSelector('.zuordnung');
  // »Wo« bleibt offen: zwei Auswahl-Spalten sind frei (Ort und Sport), da
  // wird nicht geraten — die Zuordnung trifft, wer die Liste kennt.
  soll('Datei: gleich zur Zuordnung, Umlaute heil, Mehrdeutiges bleibt offen',
    [await ziele(seite), await seite.locator('.zuordnung .unterzeile').nth(1).innerText()], [['datum', '', 's4'], 'Köln · München']);
  await seite.selectOption('#l-ziel-1', 's1');
  await knopf(seite, '3 Einträge übernehmen').click();
  soll('Datei eingelesen', (await gespeichert())['2026-02-02'], { s1: 'München' });
  fs.rmSync(csvDatei);
  await kontext.close();

  // Ohne Spalten gibt es nichts, wohin eingelesen werden könnte.
  ({ kontext, seite } = await oeffne());
  await seite.goto(ADRESSE);
  await seite.waitForSelector('.einstieg');
  await knopf(seite, 'Einstellungen').click();
  soll('Ohne Spalten kein Einlesen', await knopf(seite, 'Liste einlesen').isDisabled(), true);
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
  await knopf(seite, 'Statistik').click();
  await bild(seite, '18-statistik-dunkel');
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
