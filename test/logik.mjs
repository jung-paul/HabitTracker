// Prüflauf für logik.js — `npm run check`.
//
// Kein Framework: eine kleine pruefe()-Funktion genügt für reine Funktionen
// und hält das Projekt frei von Abhängigkeiten.

import {
  ARTEN, HOECHSTENS_SPALTEN, tagKey, tagPlus, tageZwischen, tageReihe, istTag,
  saeubere, spalte, feld, setzeFeld, naechstesJaNein, leseVorschlaege,
  vorschlaege, angleichen, farbeVon, saeubereSpalte, neueSpaltenId, speichereSpalte,
  entferneSpalte, verschiebeSpalte, leereDaten, ersterTag, zaehleTage,
  pruefeDaten,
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
