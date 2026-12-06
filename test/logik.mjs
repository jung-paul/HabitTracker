// Prüflauf für logik.js — `npm run check`.
//
// Kein Framework: eine kleine pruefe()-Funktion genügt für reine Funktionen
// und hält das Projekt frei von Abhängigkeiten.

import {
  ARTEN, HOECHSTENS_SPALTEN, tagKey, tagPlus, tageZwischen, tageReihe, istTag,
  monatszeilenBis, zeilenlage, tagAufHoehe, fensterUm,
  saeubere, teile, verbinde, spalte, feld, setzeFeld, naechstesJaNein, leseVorschlaege,
  vorschlaege, angleichen, farbeVon, saeubereSpalte, neueSpaltenId, speichereSpalte,
  entferneSpalte, verschiebeSpalte, leereDaten, ersterTag, zaehleTage,
  pruefeDaten, ZEITRAEUME, zeitraum, jahre, wertet, auswertung, serien, verlauf,
  liesDatum, leseTabelle, deuteWert, rateZuordnung, planeEinlesen, fuehreEinlesenAus,
} from '../logik.js';
import { beispielDaten } from '../beispiel.js';

// Schlüssel sortiert: zwei Objekte mit gleichem Inhalt sollen gleich sein,
// egal in welcher Reihenfolge ihre Felder angelegt wurden.
const kanon = (x) => JSON.stringify(x, (_, w) => (
  w && typeof w === 'object' && !Array.isArray(w)
    ? Object.fromEntries(Object.keys(w).sort().map((k) => [k, w[k]]))
    : w
)) ?? 'undefined';
// Lange Strukturen gekürzt, sonst verschwindet die Meldung in der Ausgabe.
const kurz = (text) => (text.length > 300 ? `${text.slice(0, 300)} …` : text);

let fehler = 0;
let anzahl = 0;
function pruefe(name, ist, soll) {
  anzahl += 1;
  const a = kanon(ist);
  const b = kanon(soll);
  if (a === b) return;
  fehler += 1;
  console.error(`✗ ${name}\n    ist:  ${kurz(a)}\n    soll: ${kurz(b)}`);
}

const heute = '2026-11-29';

// Eine Tabelle mit je einer Spalte jeder Art, zum Prüfen.
const ORT = { id: 'ort', titel: 'Ort', art: 'auswahl', vorschlaege: [] };
const SPORT = { id: 'sport', titel: 'Sport', art: 'auswahl', vorschlaege: ['Laufen', 'Gym'] };
const LESEN = { id: 'lesen', titel: 'Lesen', art: 'janein' };
const KAFFEE = { id: 'kaffee', titel: 'Kaffee', art: 'zaehler' };
const leer = () => ({ version: 1, spalten: [ORT, SPORT, LESEN, KAFFEE], tage: {} });
const mit = (eintraege, id = 'ort') => ({
  ...leer(), tage: Object.fromEntries(eintraege.map(([tag, wert]) => [tag, { [id]: wert }])),
});

// ---- Tage
pruefe('tagKey nimmt die Ortszeit', tagKey(new Date(2026, 10, 29, 0, 30)), '2026-11-29');
pruefe('tagKey füllt mit Nullen auf', tagKey(new Date(2026, 0, 5, 12)), '2026-01-05');
pruefe('tagPlus über das Monatsende', tagPlus('2026-11-30', 1), '2026-12-01');
pruefe('tagPlus über den Jahreswechsel zurück', tagPlus('2027-01-01', -1), '2026-12-31');
pruefe('tagPlus über den Schalttag', tagPlus('2028-02-28', 1), '2028-02-29');
pruefe('tagPlus über die Zeitumstellung im März', tagPlus('2026-03-28', 2), '2026-03-30');
pruefe('tagPlus über die Zeitumstellung im Oktober', tagPlus('2026-10-24', 2), '2026-10-26');
pruefe('tageZwischen über die Zeitumstellung', tageZwischen('2026-03-01', '2026-04-01'), 31);
pruefe('tageReihe schließt beide Enden ein', tageReihe('2026-11-29', '2026-12-02'), ['2026-11-29', '2026-11-30', '2026-12-01', '2026-12-02']);
pruefe('tageReihe: ein Tag', tageReihe(heute, heute), [heute]);
pruefe('tageReihe: rückwärts ist leer', tageReihe('2026-12-02', '2026-11-29'), []);
pruefe('istTag: echter Tag', istTag('2028-02-29'), true);
pruefe('istTag: den 31. Februar gibt es nicht', istTag('2026-02-31'), false);
pruefe('istTag: falsche Form', [istTag('29.11.2026'), istTag('2026-1-5'), istTag(null)], [false, false, false]);

// ---- Tabellenmaße
// Eine Tabelle ab dem 23.8.2026; Tageszeilen 44 hoch, Monatszeilen 50.
// Tag 0 ist der 23.8., Tag 9 der 1.9., Tag 39 der 1.10., Tag 70 der 1.11.,
// Tag 100 der 1.12., Tag 131 der 1.1.2027.
const AB = '2026-08-23';
pruefe('Monatszeilen: über dem ersten Tag steht eine', monatszeilenBis(AB, 0), 1);
pruefe('Monatszeilen: bis zum Monatsletzten bleibt es bei der einen', monatszeilenBis(AB, 8), 1);
pruefe('Monatszeilen: am Monatsersten kommt eine dazu', monatszeilenBis(AB, 9), 2);
pruefe('Monatszeilen über den Jahreswechsel', [monatszeilenBis(AB, 130), monatszeilenBis(AB, 131)], [5, 6]);
pruefe('Zeilenlage: der erste Tag steht unter seiner Monatszeile', zeilenlage(AB, 0, 44, 50), 50);
pruefe('Zeilenlage: jeder Tag eine Zeile tiefer', zeilenlage(AB, 8, 44, 50), 8 * 44 + 50);
pruefe('Zeilenlage: nach dem Monatswechsel eine Monatszeile mehr', zeilenlage(AB, 9, 44, 50), 9 * 44 + 2 * 50);
pruefe('Zeilenlage rechnet auch mit krummen Höhen', zeilenlage(AB, 9, 44.5, 49.25), 9 * 44.5 + 2 * 49.25);

const auf = (y) => tagAufHoehe(AB, 400, y, 44, 50);
pruefe('Tag auf Höhe: am Anfang und darüber der erste', [auf(0), auf(-500), auf(49)], [0, 0, 0]);
pruefe('Tag auf Höhe: weit unter dem Ende der letzte', auf(1e9), 399);
pruefe('Tag auf Höhe: Oberkante und Unterkante einer Zeile sind derselbe Tag',
  [auf(zeilenlage(AB, 57, 44, 50)), auf(zeilenlage(AB, 57, 44, 50) + 43.9)], [57, 57]);
pruefe('Tag auf Höhe: auf einer Monatszeile gilt der Tag davor', auf(zeilenlage(AB, 9, 44, 50) - 1), 8);
pruefe('Tag auf Höhe ist die Umkehrung der Zeilenlage, für jeden Tag',
  tageReihe('2026-01-01', '2027-02-04').every((_, nr) => auf(zeilenlage(AB, nr, 44, 50)) === nr), true);

pruefe('Fenster: Ausschnitt plus Puffer, auf ganze Monate gedehnt', fensterUm(AB, 400, 100, 115, 21), { a: 70, b: 161 });
pruefe('Fenster am Anfang der Tabelle beginnt beim ersten Tag', fensterUm(AB, 400, 3, 10, 21), { a: 0, b: 38 });
pruefe('Fenster am Ende der Tabelle endet beim letzten Tag', fensterUm(AB, 120, 110, 119, 21), { a: 70, b: 119 });
pruefe('Fenster beginnt immer an einem Monatsersten oder am ersten Tag',
  [0, 20, 150, 399].map((nr) => { const { a } = fensterUm(AB, 400, nr, nr, 21); return a === 0 || tagPlus(AB, a).endsWith('-01'); }), [true, true, true, true]);
pruefe('Fenster bleibt klein, egal wie lang die Tabelle ist', (({ a, b }) => b - a < 130)(fensterUm('2016-01-01', 4000, 2000, 2016, 21)), true);

// ---- Zellen
pruefe('Drei Arten von Spalten', ARTEN, ['auswahl', 'janein', 'zaehler']);
pruefe('Text wird gestutzt', saeubere('auswahl', '  Mainz  '), 'Mainz');
pruefe('Text: mehrere Leerzeichen werden eins', saeubere('auswahl', 'Bad   Vilbel'), 'Bad Vilbel');
pruefe('Text: nur Leerzeichen ist leer', saeubere('auswahl', '   '), undefined);
pruefe('Text: höchstens 30 Zeichen', saeubere('auswahl', 'x'.repeat(50)).length, 30);
pruefe('Ja/Nein kennt nur true und false',
  [saeubere('janein', true), saeubere('janein', false), saeubere('janein', 'ja'), saeubere('janein', 1)], [true, false, undefined, undefined]);
pruefe('Zähler: ganze Zahl ab 1', [saeubere('zaehler', 2), saeubere('zaehler', '3'), saeubere('zaehler', 2.9)], [2, 3, 2]);
pruefe('Zähler: 0, Negatives und Unsinn sind leer',
  [saeubere('zaehler', 0), saeubere('zaehler', -1), saeubere('zaehler', 'viel'), saeubere('zaehler', ''), saeubere('zaehler', null)],
  [undefined, undefined, undefined, undefined, undefined]);
pruefe('Zähler: true ist keine 1', saeubere('zaehler', true), undefined);
pruefe('Zähler: gedeckelt bei 99', saeubere('zaehler', 5000), 99);

let d = leer();
d = setzeFeld(d, heute, 'ort', ' Mainz ');
d = setzeFeld(d, heute, 'kaffee', 1);
d = setzeFeld(d, heute, 'lesen', false);
pruefe('setzeFeld schreibt gesäubert', d.tage[heute], { ort: 'Mainz', kaffee: 1, lesen: false });
pruefe('feld liest', [feld(d, heute, 'ort'), feld(d, heute, 'sport'), feld(d, '2020-01-01', 'ort')], ['Mainz', undefined, undefined]);
const vorher = d;
d = setzeFeld(d, heute, 'kaffee', undefined);
pruefe('setzeFeld leer entfernt das Feld', d.tage[heute], { ort: 'Mainz', lesen: false });
pruefe('setzeFeld lässt die alte Struktur stehen', vorher.tage[heute].kaffee, 1);
pruefe('»nein« ist ein Eintrag, kein leeres Feld', feld(d, heute, 'lesen'), false);
d = setzeFeld(setzeFeld(d, heute, 'ort', ''), heute, 'lesen', undefined);
pruefe('setzeFeld räumt leere Tage ab', d.tage, {});
pruefe('setzeFeld: unbekannte Spalte ändert nichts', setzeFeld(d, heute, 'gibtsnicht', 1), d);
pruefe('setzeFeld: ungültiger Tag ändert nichts', setzeFeld(d, '2026-02-31', 'ort', 'Mainz'), d);
pruefe('setzeFeld richtet sich nach der Art der Spalte', setzeFeld(d, heute, 'kaffee', 'viel'), d);

pruefe('Ja/Nein: leer → ja → nein → leer',
  [naechstesJaNein(undefined), naechstesJaNein(true), naechstesJaNein(false)], [true, false, undefined]);
pruefe('Ja/Nein mit »ja ist gut«: dieselbe Reihenfolge, die gute Antwort zuerst',
  [naechstesJaNein(undefined, 'ja'), naechstesJaNein(true, 'ja'), naechstesJaNein(false, 'ja')], [true, false, undefined]);
pruefe('Ja/Nein mit »nein ist gut«: leer → nein → ja → leer',
  [naechstesJaNein(undefined, 'nein'), naechstesJaNein(false, 'nein'), naechstesJaNein(true, 'nein')], [false, true, undefined]);
// Wer die Einstellung umstellt, während schon etwas dasteht, darf nirgends
// hängen bleiben: von jedem Stand aus führen höchstens drei Tipps einmal herum.
for (const gut of [undefined, 'ja', 'nein']) {
  for (const anfang of [undefined, true, false]) {
    const gesehen = [];
    let wert = anfang;
    for (let i = 0; i < 3; i += 1) { wert = naechstesJaNein(wert, gut); gesehen.push(wert); }
    pruefe(`Ja/Nein reihum (gut: ${gut}, Anfang: ${anfang}): alle drei Stände, am Ende wieder am Anfang`,
      [new Set(gesehen.map(String)).size, wert], [3, anfang]);
  }
}

// ---- Vorschläge
pruefe('leseVorschlaege trennt am Komma und stutzt', leseVorschlaege(' Laufen, Gym ,, Rad '), ['Laufen', 'Gym', 'Rad']);
pruefe('leseVorschlaege wirft Doppelte weg', leseVorschlaege('Gym, gym, GYM'), ['Gym']);
pruefe('leseVorschlaege: leer', [leseVorschlaege(''), leseVorschlaege(undefined)], [[], []]);
pruefe('leseVorschlaege: höchstens zwölf', leseVorschlaege('a,b,c,d,e,f,g,h,i,j,k,l,m,n').length, 12);

pruefe('Ohne Einträge und feste Vorschläge: nichts', vorschlaege(leer(), 'ort', heute), []);
pruefe('Ohne Einträge: die festen Vorschläge', vorschlaege(leer(), 'sport', heute), ['Laufen', 'Gym']);
pruefe('Gelerntes steht vor den festen Vorschlägen',
  vorschlaege(mit([['2026-11-20', 'Rad']], 'sport'), 'sport', heute), ['Rad', 'Laufen', 'Gym']);
pruefe('Fester Vorschlag, einmal benutzt, steht nicht doppelt',
  vorschlaege(mit([['2026-11-20', 'Gym']], 'sport'), 'sport', heute), ['Gym', 'Laufen']);
pruefe('Häufiges zuerst',
  vorschlaege(mit([['2026-11-01', 'Köln'], ['2026-11-02', 'Mainz'], ['2026-11-03', 'Mainz']]), 'ort', heute), ['Mainz', 'Köln']);
pruefe('Bei Gleichstand das zuletzt Benutzte',
  vorschlaege(mit([['2026-11-01', 'Köln'], ['2026-11-05', 'Mainz']]), 'ort', heute), ['Mainz', 'Köln']);
pruefe('Nach dem Umzug: der neue Ort überholt den alten',
  vorschlaege(mit([
    ...tageReihe('2025-01-01', '2025-12-31').map((t) => [t, 'Köln']),
    ['2026-11-27', 'Mainz'], ['2026-11-28', 'Mainz'],
  ]), 'ort', heute), ['Mainz', 'Köln']);
pruefe('Groß und klein ist derselbe Vorschlag, jüngste Schreibweise gilt',
  vorschlaege(mit([['2026-11-01', 'mainz'], ['2026-11-02', 'Mainz']]), 'ort', heute), ['Mainz']);
pruefe('Vorgemerktes in der Zukunft zählt mit',
  vorschlaege(mit([['2026-12-05', 'Hamburg']]), 'ort', heute), ['Hamburg']);
pruefe('Berichtigter Tippfehler verschwindet',
  vorschlaege(setzeFeld(mit([['2026-11-01', 'Maniz']]), '2026-11-01', 'ort', 'Mainz'), 'ort', heute), ['Mainz']);
pruefe('Vorschläge schauen nur in die eigene Spalte',
  vorschlaege({ ...leer(), tage: { [heute]: { ort: 'Mainz', sport: 'Rad' } } }, 'ort', heute), ['Mainz']);

pruefe('angleichen nimmt die bekannte Schreibweise', angleichen(' gym ', ['Laufen', 'Gym']), 'Gym');
pruefe('angleichen lässt Neues stehen', angleichen('Yoga', ['Laufen', 'Gym']), 'Yoga');

// ---- Mehrere Dinge an einem Tag
pruefe('teile: am Plus getrennt, gestutzt', teile(' Laufen +Gym  +  Rad '), ['Laufen', 'Gym', 'Rad']);
pruefe('teile: ein einzelnes Ding ist eine Liste mit einem', teile('Laufen'), ['Laufen']);
pruefe('teile: Leeres und Doppeltes fällt weg', teile('Laufen + + laufen + Gym +'), ['Laufen', 'Gym']);
pruefe('teile: höchstens fünf', teile('a+b+c+d+e+f+g').length, 5);
pruefe('teile: kein Text, keine Dinge', [teile(undefined), teile(''), teile(3), teile(true)], [[], [], [], []]);
pruefe('verbinde', verbinde(['Laufen', 'Gym']), 'Laufen + Gym');
pruefe('Auswahl bekommt immer dieselbe Schreibweise', ['Laufen+Gym', 'Laufen  +  Gym', ' Laufen + Gym + '].map((t) => saeubere('auswahl', t)), ['Laufen + Gym', 'Laufen + Gym', 'Laufen + Gym']);
pruefe('Auswahl: nur Pluszeichen ist leer', saeubere('auswahl', ' + + '), undefined);
pruefe('setzeFeld speichert mehrere Dinge als eine Zeichenkette', feld(setzeFeld(leer(), heute, 'sport', 'Laufen+Gym'), heute, 'sport'), 'Laufen + Gym');

const beides = { ...leer(), spalten: [ORT, { ...SPORT, farbig: true, rot: ['nein'] }, LESEN, KAFFEE],
  tage: { '2026-11-20': { sport: 'Laufen + Gym' }, '2026-11-21': { sport: 'Gym' }, '2026-11-22': { sport: 'Rad + Gym' }, '2026-11-23': { sport: 'nein' } } };
const sportSpalte = spalte(beides, 'sport');
// Gym dreimal; die anderen je einmal, also nach dem letzten Mal: nein (23.), Rad (22.), Laufen (20.)
pruefe('Vorschläge lernen die einzelnen Dinge, nicht die Verbindung', vorschlaege(beides, 'sport', heute), ['Gym', 'nein', 'Rad', 'Laufen']);
pruefe('angleichen gleicht jedes Ding für sich an', angleichen('laufen+GYM + Yoga', ['Laufen', 'Gym']), 'Laufen + Gym + Yoga');
pruefe('Vorschläge aus dem Formular: auch am Plus getrennt', leseVorschlaege('Laufen + Gym, Rad'), ['Laufen', 'Gym', 'Rad']);
pruefe('Farbe bei mehreren Dingen: grün, sobald eines nicht rot ist',
  ['Laufen + Gym', 'nein', 'nein + Laufen', 'Nein + nein'].map((w) => farbeVon(sportSpalte, saeubere('auswahl', w))), ['gruen', 'rot', 'gruen', 'rot']);
const jeDing = auswertung(beides, sportSpalte, '2026-11-20', '2026-11-23');
pruefe('Auswertung zählt jedes Ding für sich', jeDing.werte, [{ wert: 'Gym', anzahl: 3 }, { wert: 'Laufen', anzahl: 1 }, { wert: 'nein', anzahl: 1 }, { wert: 'Rad', anzahl: 1 }]);
pruefe('… die Tage aber nur einmal: vier Tage, drei grün, einer rot', [jeDing.tage, jeDing.mit, jeDing.gruen, jeDing.rot], [4, 4, 3, 1]);
pruefe('Serie über Tage mit mehreren Dingen', serien(beides, sportSpalte, '2026-11-22'), { aktuell: 3, laengste: 3 });
pruefe('Gespeichertes in alter Schreibweise wird beim Laden vereinheitlicht',
  pruefeDaten({ ...beides, tage: { '2026-11-20': { sport: 'Laufen+Gym' } } }).tage, { '2026-11-20': { sport: 'Laufen + Gym' } });

// ---- Spalten
pruefe('Spalte: Name gestutzt, Vorschläge aus Text',
  saeubereSpalte({ id: 's1', titel: '  Sport  ', art: 'auswahl', vorschlaege: 'Laufen, Gym' }),
  { id: 's1', titel: 'Sport', art: 'auswahl', vorschlaege: ['Laufen', 'Gym'] });
pruefe('Spalte: Vorschläge auch als Liste',
  saeubereSpalte({ id: 's1', titel: 'Sport', art: 'auswahl', vorschlaege: ['Laufen', ' Gym '] }).vorschlaege, ['Laufen', 'Gym']);
pruefe('Spalte: Auswahl ohne Vorschläge bekommt eine leere Liste',
  saeubereSpalte({ id: 's1', titel: 'Ort', art: 'auswahl' }), { id: 's1', titel: 'Ort', art: 'auswahl', vorschlaege: [] });
pruefe('Spalte: Zähler trägt keine Vorschläge',
  saeubereSpalte({ id: 's1', titel: 'Kaffee', art: 'zaehler', vorschlaege: 'a, b' }), { id: 's1', titel: 'Kaffee', art: 'zaehler' });
pruefe('Spalte: Name höchstens 20 Zeichen', saeubereSpalte({ id: 's1', titel: 'x'.repeat(40), art: 'janein' }).titel.length, 20);
pruefe('Spalte ohne Namen, mit fremder Art oder böser Kennung ist keine',
  [
    saeubereSpalte({ id: 's1', titel: '  ', art: 'janein' }),
    saeubereSpalte({ id: 's1', titel: 'A', art: 'bild' }),
    saeubereSpalte({ id: '__proto__', titel: 'A', art: 'janein' }),
    saeubereSpalte({ titel: 'A', art: 'janein' }),
    saeubereSpalte(null),
  ], [null, null, null, null, null]);

let t = leereDaten();
pruefe('Am Anfang gibt es keine Spalte', t, { version: 1, spalten: [], tage: {} });
pruefe('Erste Kennung', neueSpaltenId(t), 's1');
t = speichereSpalte(t, { id: 's1', titel: 'Ort', art: 'auswahl' });
t = speichereSpalte(t, { id: neueSpaltenId(t), titel: 'Kaffee', art: 'zaehler' });
t = speichereSpalte(t, { id: neueSpaltenId(t), titel: 'Lesen', art: 'janein' });
pruefe('speichereSpalte hängt an, Kennungen zählen hoch', t.spalten.map((s) => [s.id, s.titel]), [['s1', 'Ort'], ['s2', 'Kaffee'], ['s3', 'Lesen']]);
pruefe('spalte findet nach Kennung', [spalte(t, 's2').titel, spalte(t, 'nix')], ['Kaffee', undefined]);

t = setzeFeld(setzeFeld(setzeFeld(t, heute, 's1', 'Mainz'), heute, 's2', 2), '2026-11-28', 's2', 1);
const umbenannt = speichereSpalte(t, { id: 's2', titel: 'Espresso', art: 'janein' });
pruefe('Umbenennen lässt die Einträge stehen', [spalte(umbenannt, 's2').titel, feld(umbenannt, heute, 's2')], ['Espresso', 2]);
pruefe('Die Art lässt sich nachträglich nicht ändern', spalte(umbenannt, 's2').art, 'zaehler');
pruefe('Vorschläge einer vorhandenen Spalte lassen sich ändern',
  spalte(speichereSpalte(t, { id: 's1', titel: 'Ort', vorschlaege: 'Mainz, Köln' }), 's1').vorschlaege, ['Mainz', 'Köln']);
pruefe('speichereSpalte: Unsinn ändert nichts', [speichereSpalte(t, { id: 's9', titel: '', art: 'janein' }), speichereSpalte(t, null)], [t, t]);

pruefe('verschiebeSpalte nach hinten', verschiebeSpalte(t, 's1', 1).spalten.map((s) => s.id), ['s2', 's1', 's3']);
pruefe('verschiebeSpalte nach vorn', verschiebeSpalte(t, 's3', -1).spalten.map((s) => s.id), ['s1', 's3', 's2']);
pruefe('verschiebeSpalte am Rand ändert nichts', verschiebeSpalte(t, 's1', -1), t);

const ohne = entferneSpalte(t, 's2');
pruefe('entferneSpalte nimmt die Spalte', ohne.spalten.map((s) => s.id), ['s1', 's3']);
pruefe('… und ihre Einträge, leere Tage gleich mit', ohne.tage, { [heute]: { s1: 'Mainz' } });
pruefe('Die frei gewordene Kennung wird wieder vergeben, ohne Altlast',
  [neueSpaltenId(ohne), feld(speichereSpalte(ohne, { id: 's2', titel: 'Neu', art: 'zaehler' }), heute, 's2')], ['s2', undefined]);

let voll = leereDaten();
for (let i = 0; i < HOECHSTENS_SPALTEN + 2; i += 1) {
  voll = speichereSpalte(voll, { id: neueSpaltenId(voll), titel: `Spalte ${i + 1}`, art: 'janein' });
}
pruefe('Mehr als sechs Spalten gibt es nicht', voll.spalten.length, 6);
pruefe('… ändern geht bei voller Tabelle weiter', spalte(speichereSpalte(voll, { id: 's6', titel: 'Letzte' }), 's6').titel, 'Letzte');

// ---- Farben
const zaehler = (farbe) => ({ id: 'z', titel: 'Z', art: 'zaehler', ...(farbe ? { farbe } : {}) });
const janein = (gut) => ({ id: 'j', titel: 'J', art: 'janein', ...(gut ? { gut } : {}) });
const auswahl = (farbig, rot = []) => ({ id: 'a', titel: 'A', art: 'auswahl', vorschlaege: [], ...(farbig ? { farbig: true, rot } : {}) });

pruefe('Leere Zelle hat nie eine Farbe',
  [farbeVon(zaehler(), undefined), farbeVon(janein('ja'), undefined), farbeVon(auswahl(true), undefined)], [null, null, null]);
pruefe('Zähler ohne Einstellung ist grün – wie vor der Einstellung', farbeVon(zaehler(), 2), 'gruen');
pruefe('Zähler: rot und ohne', [farbeVon(zaehler('rot'), 1), farbeVon(zaehler('ohne'), 1)], ['rot', null]);
pruefe('Ja/Nein ohne Einstellung hat keine Farbe', [farbeVon(janein(), true), farbeVon(janein(), false)], [null, null]);
pruefe('Ja ist gut: ja grün, nein rot', [farbeVon(janein('ja'), true), farbeVon(janein('ja'), false)], ['gruen', 'rot']);
pruefe('Nein ist gut: nein grün, ja rot', [farbeVon(janein('nein'), false), farbeVon(janein('nein'), true)], ['gruen', 'rot']);
pruefe('Auswahl ohne Einstellung hat keine Farbe', farbeVon(auswahl(false), 'Laufen'), null);
pruefe('Auswahl farbig: alles grün außer den roten Wörtern',
  [farbeVon(auswahl(true, ['nein']), 'Laufen'), farbeVon(auswahl(true, ['nein']), 'nein'), farbeVon(auswahl(true, ['nein']), 'Gym')],
  ['gruen', 'rot', 'gruen']);
pruefe('Auswahl farbig: Groß und klein ist dasselbe Wort', farbeVon(auswahl(true, ['nein']), 'Nein'), 'rot');
pruefe('Auswahl farbig ohne rote Wörter: alles grün', farbeVon(auswahl(true), 'egal'), 'gruen');
pruefe('Auswahl farbig: mehrere rote Wörter',
  ['nein', 'krank', 'Laufen'].map((w) => farbeVon(auswahl(true, ['nein', 'krank']), w)), ['rot', 'rot', 'gruen']);

pruefe('Spalte: Auswahl behält ihre Farbeinstellung, rote Wörter aus Text',
  saeubereSpalte({ id: 's1', titel: 'Sport', art: 'auswahl', vorschlaege: 'Laufen', farbig: true, rot: ' nein , Nein, krank ' }),
  { id: 's1', titel: 'Sport', art: 'auswahl', vorschlaege: ['Laufen'], farbig: true, rot: ['nein', 'krank'] });
pruefe('Spalte: ohne farbig bleiben auch die roten Wörter weg',
  saeubereSpalte({ id: 's1', titel: 'Sport', art: 'auswahl', rot: 'nein' }), { id: 's1', titel: 'Sport', art: 'auswahl', vorschlaege: [] });
pruefe('Spalte: Ja/Nein behält gut',
  [saeubereSpalte({ id: 's1', titel: 'A', art: 'janein', gut: 'nein' }).gut, saeubereSpalte({ id: 's1', titel: 'A', art: 'janein', gut: 'vielleicht' }).gut], ['nein', undefined]);
pruefe('Spalte: Zähler behält rot und ohne, grün ist die Vorgabe und bleibt weg',
  ['rot', 'ohne', 'gruen', 'lila'].map((f) => saeubereSpalte({ id: 's1', titel: 'A', art: 'zaehler', farbe: f }).farbe), ['rot', 'ohne', undefined, undefined]);
pruefe('Spalte: jede Art behält nur ihre eigenen Einstellungen',
  [saeubereSpalte({ id: 's1', titel: 'A', art: 'janein', farbig: true, rot: 'x', farbe: 'rot' }),
    saeubereSpalte({ id: 's1', titel: 'A', art: 'zaehler', gut: 'ja', farbig: true })],
  [{ id: 's1', titel: 'A', art: 'janein' }, { id: 's1', titel: 'A', art: 'zaehler' }]);

// Eine Tabelle, wie sie vor den Farben gespeichert wurde, muss unverändert
// durch die Prüfung kommen und aussehen wie zuvor.
const vonFrueher = {
  version: 1,
  spalten: [
    { id: 's1', titel: 'Sport', art: 'auswahl', vorschlaege: ['Laufen', 'Gym'] },
    { id: 's2', titel: 'Abends', art: 'janein' },
    { id: 's3', titel: 'Tee', art: 'zaehler' },
  ],
  tage: { [heute]: { s1: 'Laufen', s2: true, s3: 2 } },
};
pruefe('Gespeichertes von vor den Farben bleibt, wie es ist', pruefeDaten(vonFrueher), vonFrueher);
pruefe('… und sieht aus wie zuvor: nur der Zähler grün',
  vonFrueher.spalten.map((x) => farbeVon(x, vonFrueher.tage[heute][x.id])), [null, null, 'gruen']);

const mitRot = { ...leer(), spalten: [ORT, { ...SPORT, farbig: true, rot: ['nein'] }, LESEN, KAFFEE] };
pruefe('Rote Wörter stehen immer mit in der Auswahl', vorschlaege(mitRot, 'sport', heute), ['Laufen', 'Gym', 'nein']);
pruefe('… aber nicht doppelt, wenn sie schon eingetragen wurden',
  vorschlaege({ ...mitRot, tage: { '2026-11-20': { sport: 'Nein' } } }, 'sport', heute), ['Nein', 'Laufen', 'Gym']);
pruefe('… und nicht doppelt, wenn sie auch fester Vorschlag sind',
  vorschlaege({ ...leer(), spalten: [{ ...SPORT, vorschlaege: ['Laufen', 'nein'], farbig: true, rot: ['Nein'] }] }, 'sport', heute), ['Laufen', 'nein']);
pruefe('Farbeinstellung ändern lässt die Einträge stehen',
  feld(speichereSpalte(setzeFeld(mitRot, heute, 'sport', 'nein'), { id: 'sport', titel: 'Sport', farbig: false }), heute, 'sport'), 'nein');

// ---- Statistik
pruefe('Vier Zeiträume', ZEITRAEUME, ['wochen', 'monate', 'jahr', 'alles']);
pruefe('Vier Wochen: 28 Tage bis heute', zeitraum(leer(), heute, 'wochen'), { von: '2026-11-02', bis: heute });
pruefe('Vier Wochen sind genau 28 Tage', tageZwischen('2026-11-02', heute) + 1, 28);
pruefe('Zwölf Monate: vom Ersten des Monats vor elf Monaten', zeitraum(leer(), heute, 'monate'), { von: '2025-12-01', bis: heute });
pruefe('Zwölf Monate über den Jahreswechsel', zeitraum(leer(), '2027-01-15', 'monate'), { von: '2026-02-01', bis: '2027-01-15' });
pruefe('Kalenderjahr: das laufende reicht vom 1.1. bis heute', zeitraum(leer(), heute, 'jahr', 2026), { von: '2026-01-01', bis: heute });
pruefe('Kalenderjahr: ein vergangenes ist ganz', zeitraum(leer(), heute, 'jahr', 2025), { von: '2025-01-01', bis: '2025-12-31' });
pruefe('Kalenderjahr im Schaltjahr hat 366 Tage', tageZwischen('2024-01-01', zeitraum(leer(), heute, 'jahr', 2024).bis) + 1, 366);
pruefe('Kalenderjahr ohne Angabe oder aus der Zukunft: das laufende',
  [zeitraum(leer(), heute, 'jahr'), zeitraum(leer(), heute, 'jahr', 2030), zeitraum(leer(), heute, 'jahr', 'x')].map((r) => r.von), ['2026-01-01', '2026-01-01', '2026-01-01']);
pruefe('Kalenderjahr am Neujahrstag: ein Tag', zeitraum(leer(), '2027-01-01', 'jahr', 2027), { von: '2027-01-01', bis: '2027-01-01' });
pruefe('Zwölf Monate und Kalenderjahr sind nicht dasselbe',
  [zeitraum(leer(), '2027-03-10', 'monate').von, zeitraum(leer(), '2027-03-10', 'jahr', 2027).von], ['2026-04-01', '2027-01-01']);

pruefe('Jahre ohne Einträge: nur das laufende', jahre(leer(), heute), [2026]);
pruefe('Jahre: vom ersten Eintrag bis heute, das neueste zuerst', jahre(mit([['2023-06-01', 'a'], ['2026-02-01', 'b']]), heute), [2026, 2025, 2024, 2023]);
pruefe('Jahre: Vorgemerktes im nächsten Jahr zählt nicht', jahre(mit([['2027-01-05', 'a']]), heute), [2026]);
pruefe('Alles: ab dem ersten Eintrag', zeitraum(mit([['2026-03-04', 'a'], ['2026-11-01', 'b']]), heute, 'alles'), { von: '2026-03-04', bis: heute });
pruefe('Alles ohne Einträge: nur heute', zeitraum(leer(), heute, 'alles'), { von: heute, bis: heute });
pruefe('Alles, wenn nur Vorgemerktes dasteht: nur heute', zeitraum(mit([['2026-12-05', 'a']]), heute, 'alles'), { von: heute, bis: heute });

pruefe('Was wertet: Ja/Nein mit gut, Auswahl mit farbig – der Zähler nie',
  [wertet(janein('ja')), wertet(janein()), wertet(auswahl(true)), wertet(auswahl(false)), wertet(zaehler()), wertet(zaehler('rot'))],
  [true, false, true, false, false, false]);

// Eine Woche zum Nachzählen: Mo 23.11. bis So 29.11.
const SPORT_F = { id: 'sport', titel: 'Sport', art: 'auswahl', vorschlaege: [], farbig: true, rot: ['nein'] };
const ABENDS = { id: 'abends', titel: 'Abends', art: 'janein', gut: 'nein' };
const TEE = { id: 'tee', titel: 'Tee', art: 'zaehler' };
const woche = {
  version: 1,
  spalten: [SPORT_F, ABENDS, TEE],
  tage: {
    '2026-11-23': { sport: 'Laufen', abends: false, tee: 2 },
    '2026-11-24': { sport: 'nein', abends: false },
    '2026-11-25': { sport: 'Gym', abends: true, tee: 1 },
    '2026-11-26': { sport: 'laufen', abends: false },
    '2026-11-27': { abends: false, tee: 3 },
    '2026-11-28': { sport: 'Laufen', abends: false },
    // der 29. (heute) ist noch leer; der 30. ist vorgemerkt
    '2026-11-30': { sport: 'Gym', tee: 9 },
  },
};
pruefe('Auswertung Auswahl: Tage, Farben, Rangfolge',
  auswertung(woche, SPORT_F, '2026-11-23', heute),
  { tage: 7, mit: 5, gruen: 4, rot: 1, werte: [{ wert: 'Laufen', anzahl: 3 }, { wert: 'Gym', anzahl: 1 }, { wert: 'nein', anzahl: 1 }] });
pruefe('Auswertung Auswahl ohne Farben zählt keine Farben',
  auswertung(woche, { ...SPORT_F, farbig: false }, '2026-11-23', heute).gruen, 0);
pruefe('Auswertung Ja/Nein: nein ist gut',
  auswertung(woche, ABENDS, '2026-11-23', heute), { tage: 7, mit: 6, gruen: 5, rot: 1, ja: 1, nein: 5 });
pruefe('Auswertung Ja/Nein ohne gut: zählt ja und nein, keine Farben',
  auswertung(woche, { ...ABENDS, gut: undefined }, '2026-11-23', heute), { tage: 7, mit: 6, gruen: 0, rot: 0, ja: 1, nein: 5 });
pruefe('Auswertung Zähler: Summe und Tage mit Eintrag, keine Wertung',
  auswertung(woche, TEE, '2026-11-23', heute), { tage: 7, mit: 3, gruen: 0, rot: 0, summe: 6 });
pruefe('Auswertung zählt nur den Zeitraum', auswertung(woche, TEE, '2026-11-25', '2026-11-27').summe, 4);
pruefe('Auswertung über einen leeren Zeitraum',
  auswertung(woche, TEE, '2026-10-01', '2026-10-07'), { tage: 7, mit: 0, gruen: 0, rot: 0, summe: 0 });

pruefe('Serie: heute leer bricht nicht – gestern grün zählt', serien(woche, SPORT_F, heute), { aktuell: 1, laengste: 2 });
pruefe('Serie Ja/Nein: nach dem roten Tag neu gezählt', serien(woche, ABENDS, heute), { aktuell: 3, laengste: 3 });
pruefe('Serie: ein roter Eintrag heute setzt sie auf 0',
  serien(setzeFeld(woche, heute, 'abends', true), ABENDS, heute), { aktuell: 0, laengste: 3 });
pruefe('Serie: ein grüner Eintrag heute zählt mit',
  serien(setzeFeld(woche, heute, 'abends', false), ABENDS, heute), { aktuell: 4, laengste: 4 });
pruefe('Serie: ein Tag ohne Eintrag unterbricht (27.11. bei Sport)', serien(woche, SPORT_F, '2026-11-26'), { aktuell: 2, laengste: 2 });
pruefe('Serie zählt Vorgemerktes nicht', serien(woche, SPORT_F, heute).laengste, 2);
pruefe('Serie ohne Einträge', serien(leer(), SPORT_F, heute), { aktuell: 0, laengste: 0 });
// Zwei Serien über den Jahreswechsel: 28.12.–3.1. (sieben Tage) und 10.–12.1.
const wechsel = { version: 1, spalten: [ABENDS], tage: Object.fromEntries(
  [...tageReihe('2025-12-28', '2026-01-03'), ...tageReihe('2026-01-10', '2026-01-12')].map((t) => [t, { abends: false }])) };
pruefe('Längste Serie überhaupt', serien(wechsel, ABENDS, heute).laengste, 7);
pruefe('Längste Serie im Jahr: nur die Tage, die im Jahr liegen', serien(wechsel, ABENDS, heute, '2025-01-01', '2025-12-31').laengste, 4);
pruefe('Längste Serie im Jahr danach: der Rest der ersten und die zweite, beide drei', serien(wechsel, ABENDS, heute, '2026-01-01', heute).laengste, 3);
pruefe('Längste Serie in einem Zeitraum ohne Einträge', serien(wechsel, ABENDS, heute, '2024-01-01', '2024-12-31').laengste, 0);
pruefe('Die laufende Serie hängt nicht am Zeitraum', serien(woche, ABENDS, heute, '2025-01-01', '2025-12-31').aktuell, 3);

const tageweise = verlauf(woche, TEE, '2026-11-23', heute);
pruefe('Verlauf bis 31 Tage: ein Stück je Tag', [tageweise.schritt, tageweise.stuecke.map((x) => x.summe)], ['tag', [2, 0, 1, 0, 3, 0, 0]]);
const monatsweise = verlauf(woche, TEE, '2026-09-15', heute);
pruefe('Verlauf länger: Kalendermonate, der erste und letzte angeschnitten',
  [monatsweise.schritt, monatsweise.stuecke],
  ['monat', [
    { von: '2026-09-15', bis: '2026-09-30', summe: 0 },
    { von: '2026-10-01', bis: '2026-10-31', summe: 0 },
    { von: '2026-11-01', bis: '2026-11-29', summe: 6 },
  ]]);
pruefe('Verlauf über zwölf Monate hat zwölf Stücke', verlauf(woche, TEE, '2025-12-01', heute).stuecke.length, 12);
const jahresweise = verlauf(woche, TEE, '2023-06-01', heute);
pruefe('Verlauf über Jahre: Kalenderjahre', [jahresweise.schritt, jahresweise.stuecke.map((x) => [x.von.slice(0, 4), x.summe])],
  ['jahr', [['2023', 0], ['2024', 0], ['2025', 0], ['2026', 6]]]);
pruefe('Verlauf: die Stücke ergeben zusammen die Summe der Auswertung',
  monatsweise.stuecke.reduce((n, x) => n + x.summe, 0), auswertung(woche, TEE, '2026-09-15', heute).summe);

// ---- Liste einlesen
pruefe('Datum TT.MM.JJ', liesDatum('01.01.26'), '2026-01-01');
pruefe('Datum TT.MM.JJJJ', liesDatum('24.12.2019'), '2019-12-24');
pruefe('Datum ohne führende Nullen', liesDatum('3.4.25'), '2025-04-03');
pruefe('Datum JJJJ-MM-TT', liesDatum('2024-02-29'), '2024-02-29');
pruefe('Datum mit Leerraum drumherum', liesDatum('  05.01.26 '), '2026-01-05');
pruefe('Kein Datum: Wochentag, Unsinn, unmöglicher Tag, ohne Jahr',
  ['Donnerstag', 'Wann?', '31.02.26', '29.11.', '', null].map(liesDatum), [null, null, null, null, null, null]);

// Die Form einer kopierten Tabelle: Kopfzeile mit einer namenlosen Spalte
// für den Wochentag, Tabulatoren, die letzte Zelle fehlt, wenn sie leer ist.
const kopiert = [
  'Wann?\t\tWo?\tSport?\tLesen?\tKaffee',
  '01.01.26\tDonnerstag\tMainz\tNein\tNein\t',
  '02.01.26\tFreitag\tMainz\tLaufen + Gym\tNein\t',
  '03.01.26\tSamstag\tKöln\tNein\tJa\tX',
  '04.01.26\tSonntag\tKöln\tlaufen\tNein',
  '',
  '05.01.26\tMontag\tMainz\tGym\tvielleicht\tXX',
].join('\r\n');
const tab = leseTabelle(kopiert);
pruefe('Tabelle: Spaltennamen aus der Kopfzeile, namenlose bekommen eine Nummer',
  tab.spalten.map((x) => x.name), ['Wann?', 'Spalte 2', 'Wo?', 'Sport?', 'Lesen?', 'Kaffee']);
pruefe('Tabelle: Kopfzeile erkannt, Datum in der ersten Spalte', [tab.kopf, tab.datum], [true, 0]);
pruefe('Tabelle: fünf Zeilen, Leerzeile übergangen, alle gleich lang', tab.zeilen.map((z) => z.length), [6, 6, 6, 6, 6]);
pruefe('Tabelle: fehlende Zelle am Ende ist leer', tab.zeilen[3][5], '');
pruefe('Tabelle: Proben sind die ersten drei verschiedenen Werte', tab.spalten[3].proben, ['Nein', 'Laufen + Gym', 'laufen']);
const ohneKopf = leseTabelle('01.01.26\tMainz\n02.01.26\tKöln');
pruefe('Tabelle ohne Kopfzeile', [ohneKopf.kopf, ohneKopf.spalten[1].name, ohneKopf.zeilen.length], [false, 'Spalte 2', 2]);
const csv = leseTabelle('Datum;Ort;Notiz\n01.01.26;Mainz;"erst Büro; dann ""frei"""\n02.01.26;Köln;');
pruefe('CSV mit Semikolon, Anführungszeichen schützen das Trennzeichen',
  csv.zeilen, [['01.01.26', 'Mainz', 'erst Büro; dann "frei"'], ['02.01.26', 'Köln', '']]);
pruefe('CSV mit Komma', leseTabelle('Datum,Ort\n2026-01-01,Mainz').zeilen, [['2026-01-01', 'Mainz']]);
pruefe('Leerer Text', leseTabelle('  \n '), { spalten: [], zeilen: [], datum: -1, kopf: false });
pruefe('Text ohne ein Datum: keine Datumsspalte', leseTabelle('a\tb\nc\td').datum, -1);

pruefe('Ja/Nein deuten: ja, Nein, X, 0', ['ja', 'Nein', 'X', '0', ' JA '].map((t) => deuteWert('janein', t)), [true, false, true, false, true]);
pruefe('Ja/Nein: leer ist leer, Unverständliches ist null', [deuteWert('janein', ''), deuteWert('janein', 'vielleicht')], [undefined, null]);
pruefe('Zähler deuten: X ist 1, XX ist 2, Zahl ist Zahl', ['X', 'xx', '3', 'ja'].map((t) => deuteWert('zaehler', t)), [1, 2, 3, 1]);
pruefe('Zähler: nein, 0 und Strich sind leer', ['Nein', '0', '-', ''].map((t) => deuteWert('zaehler', t)), [undefined, undefined, undefined, undefined]);
pruefe('Zähler: Unverständliches ist null', ['oft', '1,5', '?'].map((t) => deuteWert('zaehler', t)), [null, null, null]);
pruefe('Auswahl deuten: der Text, gestutzt', [deuteWert('auswahl', ' Laufen + Gym '), deuteWert('auswahl', '')], ['Laufen + Gym', undefined]);

const OBST = { id: 'obst', titel: 'Obst', art: 'zaehler' };
const ziel = { version: 1, spalten: [ORT, { ...SPORT, farbig: true, rot: ['nein'] }, LESEN, KAFFEE, OBST], tage: {} };
const zu = rateZuordnung(ziel, tab);
pruefe('Zuordnung: Datum erkannt, Wochentag bleibt draußen, Namen finden zusammen, »Wo?« über die Art',
  zu, ['datum', null, 'ort', 'sport', 'lesen', 'kaffee']);
pruefe('Zuordnung: der kürzere Name darf der Anfang des längeren sein',
  rateZuordnung({ ...ziel, spalten: [{ ...LESEN, titel: 'Les.' }] }, tab)[4], 'lesen');
pruefe('Zuordnung: zwei freie Auswahl-Spalten – dann wird nicht geraten',
  rateZuordnung({ ...ziel, spalten: [ORT, { ...ORT, id: 'ort2', titel: 'Stadt' }] }, tab)[2], null);
pruefe('Zuordnung: jede Spalte der App höchstens einmal',
  new Set(zu.filter((x) => x && x !== 'datum')).size, 4);

const plan = planeEinlesen(ziel, tab, zu, heute);
pruefe('Plan: gedeutete Einträge, Schreibweisen angeglichen', plan.tage, {
  '2026-01-01': { ort: 'Mainz', sport: 'nein', lesen: false },
  '2026-01-02': { ort: 'Mainz', sport: 'Laufen + Gym', lesen: false },
  '2026-01-03': { ort: 'Köln', sport: 'nein', lesen: true, kaffee: 1 },
  // »laufen« klein geschrieben: gleicht sich an den festen Vorschlag »Laufen« an
  '2026-01-04': { ort: 'Köln', sport: 'Laufen', lesen: false },
  '2026-01-05': { ort: 'Mainz', sport: 'Gym', kaffee: 2 },
});
pruefe('Plan: Zeilen, Zeitraum, Einträge je Spalte',
  [plan.zeilen, plan.von, plan.bis, plan.je], [5, '2026-01-01', '2026-01-05', { ort: 5, sport: 5, lesen: 4, kaffee: 2 }]);
pruefe('Plan meldet, was er nicht versteht – mit der Zeile wie in der Tabelle', plan.unklar, [{ zeile: 6, spalte: 'Lesen?', text: 'vielleicht' }]);
pruefe('Plan: alles neu, nichts steht schon da', [plan.neu, plan.gleich, plan.anders], [16, 0, 0]);
pruefe('Plan ohne Datumsspalte ist leer', planeEinlesen(ziel, tab, zu.map((x) => (x === 'datum' ? null : x)), heute).zeilen, 0);
const lueckig = planeEinlesen(ziel, leseTabelle('Wann\tOrt\n01.01.26\tMainz\nirgendwann\tKöln\n01.01.26\tBonn'), ['datum', 'ort'], heute);
pruefe('Plan zählt Zeilen ohne Datum und doppelte Tage', [lueckig.ohneDatum, lueckig.doppelt, lueckig.zeilen], [1, 1, 2]);
pruefe('Plan: bei doppeltem Tag gilt die spätere Zeile', lueckig.tage, { '2026-01-01': { ort: 'Bonn' } });

const schonDa = { ...ziel, tage: { '2026-01-01': { ort: 'Mainz', lesen: true }, '2026-01-09': { ort: 'Bonn' } } };
const plan2 = planeEinlesen(schonDa, tab, zu, heute);
pruefe('Plan gegen Vorhandenes: neu, gleich, anders', [plan2.neu, plan2.gleich, plan2.anders], [14, 1, 1]);
const behalten = fuehreEinlesenAus(schonDa, plan2);
pruefe('Einlesen behält, was schon anders dasteht', behalten.tage['2026-01-01'], { ort: 'Mainz', lesen: true, sport: 'nein' });
pruefe('Einlesen lässt andere Tage in Ruhe', behalten.tage['2026-01-09'], { ort: 'Bonn' });
pruefe('Einlesen mit Überschreiben nimmt die Liste', fuehreEinlesenAus(schonDa, plan2, true).tage['2026-01-01'], { ort: 'Mainz', lesen: false, sport: 'nein' });
pruefe('Einlesen lässt die alte Struktur stehen', schonDa.tage['2026-01-01'], { ort: 'Mainz', lesen: true });
pruefe('Eingelesenes übersteht die eigene Prüfung', pruefeDaten(behalten), behalten);
pruefe('Eingelesenes färbt sich nach der Spalte: das angeglichene »nein« ist rot',
  farbeVon(spalte(behalten, 'sport'), feld(behalten, '2026-01-01', 'sport')), 'rot');

// Jahre auf einmal: 2000 Zeilen dürfen nicht spürbar dauern.
const viele = ['Wann\tOrt\tKaffee', ...tageReihe('2021-01-01', '2026-06-23').map((t) => `${t.slice(8)}.${t.slice(5, 7)}.${t.slice(2, 4)}\tMainz\tX`)].join('\n');
const start = Date.now();
const gross = planeEinlesen(ziel, leseTabelle(viele), ['datum', 'ort', 'kaffee'], heute);
const fertig = fuehreEinlesenAus(ziel, gross);
pruefe('Fünfeinhalb Jahre: jede Zeile ein Tag', [gross.zeilen, zaehleTage(fertig), gross.von, gross.bis], [2000, 2000, '2021-01-01', '2026-06-23']);
pruefe('… in unter einer Sekunde', Date.now() - start < 1000, true);
pruefe('… und die Statistik rechnet darüber in Jahren', verlauf(fertig, KAFFEE, '2021-01-01', heute).schritt, 'jahr');

// ---- Ganzes
pruefe('ersterTag ohne Einträge', ersterTag(leer()), null);
pruefe('ersterTag', ersterTag(mit([['2026-11-05', 'a'], ['2026-10-30', 'b'], ['2026-11-01', 'c']])), '2026-10-30');
pruefe('zaehleTage', zaehleTage(mit([['2026-11-05', 'a'], ['2026-10-30', 'b']])), 2);

// ---- Einlesen
const wirft = (roh) => {
  try { pruefeDaten(roh); return null; } catch (e) { return e.message; }
};
pruefe('pruefeDaten weist Fremdes ab', wirft({ irgendwas: 1 }), 'Das ist keine Strichliste-Sicherung.');
pruefe('pruefeDaten weist null ab', wirft(null), 'Das ist keine Strichliste-Sicherung.');
pruefe('pruefeDaten verlangt Spalten', wirft({ tage: {} }), 'Das ist keine Strichliste-Sicherung.');
pruefe('pruefeDaten weist eine Liste als Tage ab', wirft({ spalten: [], tage: [] }), 'Das ist keine Strichliste-Sicherung.');
pruefe('pruefeDaten weist neuere Versionen ab', wirft({ version: 99, spalten: [], tage: {} }), 'Die Sicherung stammt aus einer neueren Version der App.');

const geflickt = pruefeDaten({
  spalten: [
    { id: 'ort', titel: ' Ort ', art: 'auswahl', vorschlaege: 'Mainz, mainz' },
    { id: 'kaffee', titel: 'Kaffee', art: 'zaehler' },
    { id: 'lesen', titel: 'Lesen', art: 'janein' },
    { id: 'ort', titel: 'Doppelt', art: 'janein' },
    { id: '__proto__', titel: 'Böse', art: 'janein' },
    { id: 'x', titel: 'Fremde Art', art: 'bild' },
    'keine Spalte',
  ],
  tage: {
    '2026-11-28': { ort: '  Mainz ', kaffee: '2', lesen: 'ja', fremd: 'weg', x: true },
    '2026-11-29': { lesen: false, kaffee: -3 },
    '2026-02-31': { ort: 'Nirgends' },
    'kein-datum': { ort: 'Nirgends' },
    '2026-11-27': { fremd: 1 },
    '2026-11-26': null,
  },
});
pruefe('pruefeDaten behält nur gültige Spalten', geflickt.spalten, [
  { id: 'ort', titel: 'Ort', art: 'auswahl', vorschlaege: ['Mainz'] },
  { id: 'kaffee', titel: 'Kaffee', art: 'zaehler' },
  { id: 'lesen', titel: 'Lesen', art: 'janein' },
]);
pruefe('pruefeDaten behält nur, was in die Spalten passt',
  geflickt.tage, { '2026-11-28': { ort: 'Mainz', kaffee: 2 }, '2026-11-29': { lesen: false } });
const boese = pruefeDaten(JSON.parse('{"spalten":[{"id":"s1","titel":"A","art":"zaehler"}],"tage":{"__proto__":{"s1":1},"2026-11-29":{"__proto__":{"s1":5},"s1":1}}}'));
pruefe('pruefeDaten lässt __proto__ nirgends ankommen', [boese.tage, {}.s1], [{ '2026-11-29': { s1: 1 } }, undefined]);
pruefe('Was pruefeDaten ausgibt, übersteht die eigene Prüfung', pruefeDaten(geflickt), geflickt);
pruefe('pruefeDaten kappt bei sechs Spalten',
  pruefeDaten({ spalten: Array.from({ length: 9 }, (_, i) => ({ id: `s${i + 1}`, titel: 'A', art: 'janein' })), tage: {} }).spalten.length, 6);

// ---- Beispieldaten
const bsp = beispielDaten(heute);
pruefe('Beispieldaten bestehen die eigene Prüfung', pruefeDaten(bsp), bsp);
pruefe('Beispieldaten sind bei jedem Aufruf gleich', beispielDaten(heute), bsp);
pruefe('Beispieldaten zeigen alle drei Arten', [...new Set(bsp.spalten.map((s) => s.art))].sort(), ['auswahl', 'janein', 'zaehler']);
pruefe('Beispieldaten reichen zehn Wochen zurück', ersterTag(bsp), '2026-09-20');
pruefe('Beispieldaten: heute ist angefangen', bsp.tage[heute], { ort: 'Mainz', sport: 'Laufen' });
pruefe('Beispieldaten: das nächste Wochenende ist vorgemerkt', [feld(bsp, '2026-12-05', 'ort'), feld(bsp, '2026-12-06', 'ort')], ['Hamburg', 'Hamburg']);
// Hamburg vor Lissabon: vier Tage an zwei Wochenenden plus zwei vorgemerkte
// sind mehr als die fünf Tage der einen Reise.
pruefe('Beispieldaten lehren die Vorschläge', vorschlaege(bsp, 'ort', heute), ['Mainz', 'Hamburg', 'Lissabon']);

if (fehler) {
  console.error(`\n${fehler} von ${anzahl} Prüfungen fehlgeschlagen.`);
  process.exit(1);
}
console.log(`✓ ${anzahl} Prüfungen bestanden.`);
