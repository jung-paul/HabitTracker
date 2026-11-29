// Strichliste — Rechnen.
//
// Die App ist eine laufende Tabelle: eine Zeile je Tag. Welche Spalten sie
// hat, legt man in der App selbst an — im Code steht keine einzige. Was
// jemand festhält, geht nur ihn etwas an; der Code liegt dagegen dort, wo
// die App ausgeliefert wird, und ist für jeden lesbar.
//
// Alles, was dabei *entschieden* wird — was in eine Zelle darf, was als
// Vorschlag erscheint, was eine gültige Spalte oder Sicherung ist —, steht
// hier und nirgends sonst. Reine Funktionen: kein DOM, kein localStorage,
// keine Uhr — »heute« wird immer hereingereicht. Deshalb läuft die Datei
// unverändert im Browser und im Prüflauf (test/logik.mjs).
//
// Datenform (eine einzige JSON-Struktur, damit Sicherung = Kopie ist):
//   { version,
//     spalten: [{ id, titel, art, vorschlaege?, …Farben }],
//     tage: { 'JJJJ-MM-TT': { [spaltenId]: wert } } }
// Die Einträge hängen an der Kennung der Spalte, nicht an ihrem Namen: eine
// Spalte umzubenennen lässt alles stehen. Was leer ist, wird nicht
// gespeichert — ein Tag ohne Einträge steht gar nicht in der Struktur.

export const VERSION = 1;

// Die drei Arten von Spalten.
//   auswahl — freier Text mit lernenden Vorschlägen
//   janein  — ja, nein oder leer
//   zaehler — ganze Zahl ab 1
export const ARTEN = ['auswahl', 'janein', 'zaehler'];

// Mehr passt auf einem iPhone nicht nebeneinander, ohne dass die Tabelle
// seitwärts rollen müsste.
export const HOECHSTENS_SPALTEN = 6;

const TITEL_LAENGE = 20;
// So lang darf ein Text in einer Auswahl sein. Mehr passt in keine Zelle.
const LAENGE = 30;
// Obergrenze für Zähler: fängt Tippfehler aus einer fremden Datei ab.
const HOECHSTENS = 99;
// Feste Vorschläge je Spalte. Zwölf zeigt auch die Auswahl höchstens an.
const VORSCHLAEGE = 12;
// Was in den letzten 90 Tagen benutzt wurde, steht bei den Vorschlägen vorn.
const FRISCH = 90;

// ---------------------------------------------------------------- Tage

// Der Tagesschlüssel kommt aus der *Ortszeit*. toISOString() rechnete in UTC
// und würde einen Eintrag um 00:30 Uhr dem Vortag zuschreiben.
export function tagKey(datum) {
  const m = String(datum.getMonth() + 1).padStart(2, '0');
  const t = String(datum.getDate()).padStart(2, '0');
  return `${datum.getFullYear()}-${m}-${t}`;
}

// Mittag statt Mitternacht: so kann keine Zeitumstellung den Tag verschieben.
export function tagDatum(tag) {
  const [j, m, t] = tag.split('-').map(Number);
  return new Date(j, m - 1, t, 12);
}

export function tagPlus(tag, n) {
  const d = tagDatum(tag);
  d.setDate(d.getDate() + n);
  return tagKey(d);
}

// Ganze Tage von a bis b (b später → positiv).
export function tageZwischen(a, b) {
  return Math.round((tagDatum(b) - tagDatum(a)) / 86400000);
}

// Alle Tage von … bis, beide eingeschlossen. ISO-Schlüssel vergleichen sich
// als Text schon chronologisch.
export function tageReihe(von, bis) {
  const liste = [];
  for (let tag = von; tag <= bis; tag = tagPlus(tag, 1)) liste.push(tag);
  return liste;
}

const TAG_FORM = /^\d{4}-\d{2}-\d{2}$/;

// Die Form allein genügt nicht: »2026-02-31« sähe richtig aus, wäre aber
// kein Tag. Hin und zurück gerechnet muss derselbe Schlüssel herauskommen.
export function istTag(tag) {
  return typeof tag === 'string' && TAG_FORM.test(tag) && tagKey(tagDatum(tag)) === tag;
}

// ---------------------------------------------------------------- Zellen

const klein = (text) => text.toLocaleLowerCase('de');
const glatt = (text, laenge) => String(text ?? '').replace(/\s+/g, ' ').trim().slice(0, laenge);

// Bringt einen Wert in die Form seiner Spaltenart. undefined heißt »leer«.
export function saeubere(art, wert) {
  if (art === 'auswahl') return glatt(wert, LAENGE) || undefined;
  if (art === 'janein') return wert === true || wert === false ? wert : undefined;
  // Nur Zahlen und Ziffernfolgen: Number(true) wäre 1, und ein »ja« aus
  // einer falsch zugeordneten Spalte soll kein Zählerstand werden.
  if (typeof wert !== 'number' && typeof wert !== 'string') return undefined;
  const zahl = Math.floor(Number(wert));
  return Number.isFinite(zahl) && zahl >= 1 ? Math.min(zahl, HOECHSTENS) : undefined;
}

export const spalte = (daten, id) => daten.spalten.find((s) => s.id === id);

export function feld(daten, tag, id) {
  return daten.tage[tag]?.[id];
}

// Gibt eine neue Struktur zurück und lässt die alte stehen.
export function setzeFeld(daten, tag, id, wert) {
  const s = spalte(daten, id);
  if (!s || !istTag(tag)) return daten;
  const amTag = { ...daten.tage[tag] };
  const sauber = saeubere(s.art, wert);
  if (sauber === undefined) delete amTag[id];
  else amTag[id] = sauber;
  const tage = { ...daten.tage };
  if (Object.keys(amTag).length) tage[tag] = amTag;
  else delete tage[tag];
  return { ...daten, tage };
}

// Ein Tipp auf eine Ja/Nein-Zelle: leer → ja → nein → leer. »Ja« zuerst,
// weil es der Eintrag ist, den man festhalten will; wer auch das »nein«
// ausdrücklich notieren möchte, tippt ein zweites Mal.
export function naechstesJaNein(wert) {
  if (wert === undefined) return true;
  return wert === true ? false : undefined;
}

// ---------------------------------------------------------------- Vorschläge

// Aus »Laufen, Gym,  gym« wird ['Laufen', 'Gym']: am Komma getrennt,
// gestutzt, ohne Doppelte.
export function leseVorschlaege(text) {
  const liste = [];
  for (const teil of String(text ?? '').split(',')) {
    const wort = saeubere('auswahl', teil);
    if (wort && !liste.some((v) => klein(v) === klein(wort))) liste.push(wort);
  }
  return liste.slice(0, VORSCHLAEGE);
}

// Was eine Auswahl anbietet: alles, was in dieser Spalte je eingetragen
// wurde — das ist das »Lernen« —, dahinter die festen Vorschläge der Spalte,
// soweit noch unbenutzt.
//
// Reihenfolge: wie oft in den letzten 90 Tagen, bei Gleichstand das zuletzt
// Benutzte. Nicht die Häufigkeit über alle Zeit: nach einem Umzug stünde der
// alte Wohnort sonst noch jahrelang an erster Stelle.
//
// Eine eigene Liste der gelernten Wörter gibt es nicht. Ein Tippfehler
// verschwindet deshalb von selbst, sobald der Eintrag berichtigt ist.
export function vorschlaege(daten, id, heute) {
  const grenze = tagPlus(heute, -FRISCH);
  const gelernt = new Map();
  for (const tag of Object.keys(daten.tage).sort()) {
    const wert = daten.tage[tag][id];
    if (typeof wert !== 'string') continue;
    const k = klein(wert);
    const e = gelernt.get(k) ?? { wert, frisch: 0, zuletzt: tag };
    e.wert = wert; // die jüngste Schreibweise gilt
    e.zuletzt = tag;
    if (tag > grenze) e.frisch += 1;
    gelernt.set(k, e);
  }
  const sortiert = [...gelernt.values()].sort((a, b) => (
    b.frisch - a.frisch || (a.zuletzt < b.zuletzt ? 1 : -1)
  ));
  // Fest angeboten wird auch, was die Spalte rot färbt: ein »nein«, das eine
  // eigene Farbe hat, soll man antippen können, ohne es je getippt zu haben.
  const s = spalte(daten, id);
  const fest = [];
  for (const v of [...(s?.vorschlaege ?? []), ...(s?.rot ?? [])]) {
    if (!gelernt.has(klein(v)) && !fest.some((f) => klein(f) === klein(v))) fest.push(v);
  }
  return [...sortiert.map((e) => e.wert), ...fest];
}

// »gym« getippt, »Gym« schon bekannt: dann gilt die bekannte Schreibweise.
// Sonst stünden beide als getrennte Vorschläge nebeneinander.
export function angleichen(text, liste) {
  return liste.find((v) => klein(v) === klein(text.trim())) ?? text;
}

// ---------------------------------------------------------------- Farben

// Welche Farbe eine Zelle bekommt: 'gruen', 'rot' oder null (keine).
// Grün und Rot heißen »gut« und »nicht gut« — was davon was ist, stellt man
// je Spalte ein, denn dasselbe »nein« ist in einer Spalte die gute Nachricht
// und in der anderen die schlechte:
//   Ja / Nein — gut: 'ja' oder 'nein'. Die gute Antwort grün, die andere rot.
//               Ohne Angabe keine Farbe.
//   Auswahl   — farbig: alles grün, außer den Wörtern in rot.
//               Ohne farbig keine Farbe.
//   Zähler    — farbe: 'rot' oder 'ohne'. Ohne Angabe grün: so war es, bevor
//               es die Einstellung gab, und gespeicherte Spalten von damals
//               sollen aussehen wie zuvor.
// Eine leere Zelle hat nie eine Farbe.
export function farbeVon(s, wert) {
  if (wert === undefined) return null;
  if (s.art === 'zaehler') return s.farbe === 'ohne' ? null : (s.farbe ?? 'gruen');
  if (s.art === 'janein') {
    if (!s.gut) return null;
    return (wert === true) === (s.gut === 'ja') ? 'gruen' : 'rot';
  }
  if (!s.farbig) return null;
  return (s.rot ?? []).some((w) => klein(w) === klein(String(wert))) ? 'rot' : 'gruen';
}

// ---------------------------------------------------------------- Spalten

// Kennungen werden als Objektschlüssel benutzt. Die enge Form hält Namen wie
// »__proto__« draußen, die aus einer fremden Datei kommen könnten.
const ID_FORM = /^[a-z0-9-]{1,20}$/i;

// Wortlisten dürfen als Liste kommen (aus dem Speicher) oder als Text mit
// Kommas (aus dem Formular).
const wortliste = (x) => leseVorschlaege(Array.isArray(x) ? x.join(',') : x);

// Bringt eine Spalte in Form, oder gibt null zurück, wenn sie keine ist.
// Jede Art behält nur die Einstellungen, die zu ihr gehören; was fehlt,
// bleibt weg und gilt als Vorgabe (siehe farbeVon).
export function saeubereSpalte(roh) {
  if (!roh || typeof roh !== 'object') return null;
  const id = String(roh.id ?? '');
  const titel = glatt(roh.titel, TITEL_LAENGE);
  if (!ID_FORM.test(id) || !titel || !ARTEN.includes(roh.art)) return null;
  const s = { id, titel, art: roh.art };
  if (s.art === 'auswahl') {
    s.vorschlaege = wortliste(roh.vorschlaege);
    if (roh.farbig) {
      s.farbig = true;
      s.rot = wortliste(roh.rot);
    }
  } else if (s.art === 'janein') {
    if (roh.gut === 'ja' || roh.gut === 'nein') s.gut = roh.gut;
  } else if (roh.farbe === 'rot' || roh.farbe === 'ohne') {
    s.farbe = roh.farbe;
  }
  return s;
}

// Die kleinste freie Kennung: s1, s2, … Eine gelöschte Kennung darf wieder
// vergeben werden — entferneSpalte() nimmt deren Einträge mit, es bleibt
// also nichts zurück, was die neue Spalte erben könnte.
export function neueSpaltenId(daten) {
  let n = 1;
  while (spalte(daten, `s${n}`)) n += 1;
  return `s${n}`;
}

// Legt eine Spalte an oder ändert eine vorhandene (gleiche Kennung).
export function speichereSpalte(daten, roh) {
  const alt = spalte(daten, String(roh?.id ?? ''));
  // Die Art bleibt, wie sie angelegt wurde: aus den Texten einer Auswahl
  // lässt sich kein Zählerstand machen, die Einträge wären verloren.
  const neu = saeubereSpalte(alt ? { ...roh, art: alt.art } : roh);
  if (!neu) return daten;
  if (alt) return { ...daten, spalten: daten.spalten.map((s) => (s.id === neu.id ? neu : s)) };
  if (daten.spalten.length >= HOECHSTENS_SPALTEN) return daten;
  return { ...daten, spalten: [...daten.spalten, neu] };
}

// Löscht die Spalte *mit* ihren Einträgen. Verwaiste Einträge blieben sonst
// für immer in jeder Sicherung — und fielen der nächsten Spalte zu, die
// dieselbe Kennung bekommt.
export function entferneSpalte(daten, id) {
  const tage = {};
  for (const [tag, amTag] of Object.entries(daten.tage)) {
    const rest = { ...amTag };
    delete rest[id];
    if (Object.keys(rest).length) tage[tag] = rest;
  }
  return { ...daten, spalten: daten.spalten.filter((s) => s.id !== id), tage };
}

// richtung: -1 nach vorn (links), +1 nach hinten.
export function verschiebeSpalte(daten, id, richtung) {
  const liste = [...daten.spalten];
  const von = liste.findIndex((s) => s.id === id);
  const nach = von + richtung;
  if (von < 0 || nach < 0 || nach >= liste.length) return daten;
  [liste[von], liste[nach]] = [liste[nach], liste[von]];
  return { ...daten, spalten: liste };
}

// ---------------------------------------------------------------- Ganzes

export function leereDaten() {
  return { version: VERSION, spalten: [], tage: {} };
}

// Der früheste Tag mit einem Eintrag, oder null.
export function ersterTag(daten) {
  const tage = Object.keys(daten.tage).sort();
  return tage[0] ?? null;
}

export function zaehleTage(daten) {
  return Object.keys(daten.tage).length;
}

// Prüft, was aus dem Speicher oder aus einer Sicherungsdatei kommt, und gibt
// eine saubere Kopie zurück. Wirft, wenn es gar keine Strichliste ist; lässt
// stillschweigend weg, was in keine Spalte passt.
//
// Geschrieben wird nur in frische Objekte unter geprüften Schlüsseln (Tage,
// Spaltenkennungen) — ein »__proto__« aus einer fremden Datei kommt so
// nirgends an.
export function pruefeDaten(roh) {
  if (!roh || typeof roh !== 'object' || !Array.isArray(roh.spalten)
    || !roh.tage || typeof roh.tage !== 'object' || Array.isArray(roh.tage)) {
    throw new Error('Das ist keine Strichliste-Sicherung.');
  }
  if (Number(roh.version) > VERSION) {
    throw new Error('Die Sicherung stammt aus einer neueren Version der App.');
  }
  const spalten = [];
  for (const r of roh.spalten) {
    const s = saeubereSpalte(r);
    if (s && !spalten.some((x) => x.id === s.id) && spalten.length < HOECHSTENS_SPALTEN) spalten.push(s);
  }
  const tage = {};
  for (const [tag, werte] of Object.entries(roh.tage)) {
    if (!istTag(tag) || !werte || typeof werte !== 'object') continue;
    const rein = {};
    for (const s of spalten) {
      const sauber = saeubere(s.art, werte[s.id]);
      if (sauber !== undefined) rein[s.id] = sauber;
    }
    if (Object.keys(rein).length) tage[tag] = rein;
  }
  return { version: VERSION, spalten, tage };
}
