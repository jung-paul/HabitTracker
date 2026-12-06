// Strichliste — Zeigen.
//
// Die ganze Oberfläche in einer Datei, ohne Framework. Die App ist eine
// laufende Tabelle: oben die Vergangenheit, nach unten geht es in die
// Zukunft, eine Zeile je Tag. Beim Öffnen steht heute in der Mitte.
//
// Unten drei Reiter: die Tabelle, die Statistik dazu und die Einstellungen
// (Spalten, Sicherung, Bedienung).
//
// Welche Spalten die Tabelle hat, legt man in den Einstellungen an. Eingetragen wird in der Zelle selbst, mit so wenig Tipps wie
// möglich — je nach Art der Spalte:
//   Auswahl   — Tipp öffnet die Auswahl mit dem, was schon einmal dastand;
//               mehrere Dinge an einem Tag stehen mit + verbunden da
//   Ja / Nein — Tipp wechselt ja, nein, leer
//   Zähler    — Tipp zählt 1; ein Tipp auf die Zahl ändert sie
// Ob und wie eine Spalte ihre Zellen grün oder rot färbt, stellt man bei der
// Spalte ein.
//
// Was hier steht, *zeigt* nur. Was in eine Zelle darf, was vorgeschlagen
// wird und was eine gültige Spalte ist, entscheidet logik.js — und wird dort
// geprüft.

import {
  HOECHSTENS_SPALTEN, tagKey, tagDatum, tagPlus, tageZwischen, tageReihe, feld,
  monatszeilenBis, zeilenlage, tagAufHoehe, fensterUm,
  setzeFeld, naechstesJaNein, vorschlaege, angleichen, teile, verbinde, farbeVon, neueSpaltenId,
  speichereSpalte, entferneSpalte, verschiebeSpalte, ersterTag, leereDaten,
  pruefeDaten, zaehleTage, zeitraum, jahre, wertet, auswertung, serien, verlauf,
  leseTabelle, rateZuordnung, planeEinlesen, fuehreEinlesenAus,
} from './logik.js';
import { beispielDaten } from './beispiel.js';

const SCHLUESSEL = 'strichliste.v1';
const wurzel = document.getElementById('app');

// Beispielmodus: zeigt erfundene Daten und speichert nichts. Über die Adresse
// (?beispiel) beim Entwickeln, über das Attribut dort, wo die Seite
// eingebettet läuft und keine Adresse mitbekommt.
const BEISPIEL = wurzel.hasAttribute('data-beispiel')
  || new URLSearchParams(location.search).has('beispiel');

const heuteKey = () => tagKey(new Date());

// ---------------------------------------------------------------- Speicher

function laden() {
  if (BEISPIEL) return beispielDaten(heuteKey());
  let roh = null;
  try {
    roh = localStorage.getItem(SCHLUESSEL);
    return roh ? pruefeDaten(JSON.parse(roh)) : leereDaten();
  } catch {
    // Unlesbares nicht überschreiben, sondern beiseitelegen: beim nächsten
    // Speichern wäre es sonst endgültig weg, obwohl es sich vielleicht noch
    // von Hand retten ließe.
    try { if (roh) localStorage.setItem(`${SCHLUESSEL}.defekt`, roh); } catch { /* voll oder gesperrt */ }
    return leereDaten();
  }
}

function speichern() {
  if (BEISPIEL) return;
  let gelungen = true;
  try {
    localStorage.setItem(SCHLUESSEL, JSON.stringify(z.daten));
  } catch {
    gelungen = false;
  }
  // Die Warnung hängt am Dokument, nicht an einer Ansicht: eine Zelle zu
  // ändern zeichnet nur ihre Zeile neu, und die Warnung muss trotzdem kommen.
  document.getElementById('warnung')?.remove();
  if (!gelungen) {
    document.body.append(h('p', { id: 'warnung', class: 'warnung', role: 'alert' },
      'Die letzte Änderung konnte nicht gespeichert werden. Ist der Speicher des Geräts voll?'));
  }
}

// ---------------------------------------------------------------- Zustand

const z = {
  daten: laden(),
  ansicht: 'tabelle',  // tabelle | statistik | mehr (die Einstellungen)
  zeitraum: 'wochen',  // worüber die Statistik rechnet: wochen | monate | jahr | alles
  jahr: null,          // bei »jahr«: welches Kalenderjahr; null = das laufende
  gewaehlt: {},        // je Zähler-Spalte: welche Säule im Verlauf angetippt ist
  voraus: 14,          // so viele Tage nach heute endet die Tabelle; wächst beim Rollen
  gezeichnetAm: null,  // an welchem Tag zuletzt gezeichnet wurde
  formular: null,      // die Spalte, die gerade angelegt oder geändert wird
  einlesen: null,      // geprüfte Sicherung, die auf Bestätigung wartet
  liste: null,         // eine fremde Liste, die gerade eingelesen wird
  davor: null,         // der Stand vor dem letzten Einlesen, zum Zurücknehmen
  meldung: null,
};

// Die Tabelle reicht von selbst bis zum ersten Eintrag zurück, damit man
// ohne Knopf durch alles rollen kann — und noch vier Wochen darüber hinaus:
// Platz zum Nachtragen. Wer dort etwas einträgt, schiebt den Anfang weiter
// zurück (siehe aendereFeld).
const VORLAUF = 28;
// So weit lässt sich in die Zukunft rollen. Zwei Jahre voraus merkt niemand
// etwas vor; ohne Grenze wüchse die Tabelle bei jedem Wischen ans Ende weiter.
const ZUKUNFT_HOECHSTENS = 730;

function tabellenanfang(heute) {
  const erster = ersterTag(z.daten);
  return tagPlus(erster && erster < heute ? erster : heute, -VORLAUF);
}

function aendere(daten) {
  z.daten = daten;
  speichern();
  zeichne();
}

// ---------------------------------------------------------------- Bausteine

// Baut ein Element. Texte gehen immer als Kinder hinein (textContent), nie
// über html — das ist nur für die festen Bildzeichen unten da.
function h(name, eigenschaften = {}, ...kinder) {
  const el = document.createElement(name);
  for (const [k, v] of Object.entries(eigenschaften)) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'html') el.innerHTML = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kind of kinder.flat(Infinity)) {
    if (kind != null && kind !== false) el.append(kind);
  }
  return el;
}

const strich = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const BILD = {
  hoch: strich('M6 14.5l6-6 6 6'),
  runter: strich('M6 9.5l6 6 6-6'),
  tabelle: strich('M4.5 5.5h15v13h-15zM4.5 10h15M4.5 14.3h15M9.5 5.5v13'),
  statistik: strich('M6 18.5v-6M12 18.5v-13M18 18.5v-9'),
  einstellungen: strich('M4.5 8h9.5M18 8h1.5M4.5 16h1.5M10 16h9.5M16 5.8v4.4M8 13.8v4.4'),
};

const knopf = (bild, name, eigenschaften = {}) => h('button', {
  type: 'button', class: 'rund', 'aria-label': name, html: BILD[bild], ...eigenschaften,
});

// ---------------------------------------------------------------- Schrift

const WOCHENTAG = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
const tagLang = new Intl.DateTimeFormat('de-DE', { weekday: 'long', day: 'numeric', month: 'long' });
const monatLang = new Intl.DateTimeFormat('de-DE', { month: 'long', year: 'numeric' });
const mehrzahl = (n, eins, viele) => `${n} ${n === 1 ? eins : viele}`;

// Die drei Arten in Worten — für das Formular und die Bedienungshilfe.
const ART = {
  auswahl: { name: 'Auswahl', sagt: 'Text zum Auswählen, etwa ein Ort oder eine Sportart. Was du einträgst, wird beim nächsten Mal vorgeschlagen. Für mehrere Dinge an einem Tag im Auswahlfenster „Mehrere" wählen: sie stehen mit + verbunden da und zählen in der Statistik einzeln.' },
  janein: { name: 'Ja / Nein', sagt: 'Jeder Tipp wechselt weiter: ja, nein, leer. Die gute Antwort kommt zuerst – ist „nein" gut, dann nein, ja, leer.' },
  zaehler: { name: 'Zähler', sagt: 'Zählt, wie oft. Der erste Tipp zählt 1; ein Tipp auf die Zahl ändert oder leert sie.' },
};

// Die Farbeinstellung einer Spalte in einem Halbsatz, für die Liste im Menü.
function beschreibe(s) {
  const art = ART[s.art].name;
  if (s.art === 'auswahl') {
    if (!s.farbig) return art;
    return s.rot.length ? `${art} · rot bei ${s.rot.join(', ')}, sonst grün` : `${art} · grün`;
  }
  if (s.art === 'janein') return s.gut ? `${art} · ${s.gut} ist gut` : art;
  return `${art} · ${s.farbe === 'rot' ? 'rot' : s.farbe === 'ohne' ? 'ohne Farbe' : 'grün'}`;
}

// ---------------------------------------------------------------- Zellen

// Eine Zelle ändern zeichnet nur ihre Zeile neu. Die ganze Tabelle neu zu
// bauen wäre bei jedem Tipp spürbar, und die Seite könnte dabei springen.
function aendereFeld(tag, id, wert) {
  z.daten = setzeFeld(z.daten, tag, id, wert);
  speichern();
  const alt = document.getElementById(`tag-${tag}`);
  if (!alt) return;
  // Ein Eintrag in den leeren Wochen ganz oben ist jetzt der früheste: die
  // Tabelle bekommt darüber neue leere Wochen. Was man gerade sieht, rückt
  // dadurch nach unten — um genau die Höhe des Dazugekommenen wird deshalb
  // weitergerollt, und der Blick bleibt, wo er war.
  const neuVon = tabellenanfang(heuteKey());
  if (neuVon < tafel.von) {
    const mehr = tageZwischen(neuVon, tafel.von);
    const dazu = mehr * tafel.hT + (monatszeilenBis(neuVon, mehr) - 1) * tafel.hM;
    const ziel = window.scrollY + dazu;
    tafel.von = neuVon;
    tafel.tage += mehr;
    const sicht = ausschnitt(ziel);
    zeichneFenster(sicht.oben, sicht.unten);
    window.scrollTo(0, ziel);
    merkeMonat(sicht.oben);
    document.querySelector(`#tag-${tag} [data-spalte="${id}"]`)?.focus({ preventScroll: true });
    return;
  }
  const neu = reihe(tag, heuteKey());
  alt.replaceWith(neu);
  // Der Fokus säße sonst auf einem Knopf, den es nicht mehr gibt — wer mit
  // Tastatur bedient, finge wieder ganz oben an.
  neu.querySelector(`[data-spalte="${id}"]`)?.focus({ preventScroll: true });
}

function zelle(s, tag, istHeute) {
  const wert = feld(z.daten, tag, s.id);
  const wo = `${s.titel}, ${tagLang.format(tagDatum(tag))}`;
  // Leere Zellen bleiben leer — außer heute: dort steht blass, was fehlt.
  // Die Zeile von heute ist die, die ausgefüllt werden will.
  const offen = istHeute && h('span', { class: 'offen', 'aria-hidden': 'true' });
  // Grün, rot oder nichts — entscheidet die Einstellung der Spalte.
  const farbe = farbeVon(s, wert);
  const getoent = farbe ? ` f-${farbe}` : '';

  if (s.art === 'auswahl') {
    return h('button', {
      type: 'button', class: `zelle${getoent}`, 'data-spalte': s.id, 'aria-label': `${wo}: ${wert ?? 'leer'}`,
      onclick: () => waehleText(s, tag),
    }, wert !== undefined
      ? h('span', { class: 'wort' }, wert)
      : istHeute && h('span', { class: 'platz', 'aria-hidden': 'true' }, s.titel));
  }

  if (s.art === 'janein') {
    const sagt = wert === true ? 'ja' : wert === false ? 'nein' : 'leer';
    // Mit Farbe trägt die Zelle die Aussage; das Wort steht dann schlicht
    // darin. Ohne Farbe bleibt es bei »ja« hervorgehoben und »nein« blass.
    const wort = farbe ? 'wert' : wert ? 'ja' : 'nein';
    return h('button', {
      type: 'button', class: `zelle mittig${getoent}`, 'data-spalte': s.id, 'aria-label': `${wo}: ${sagt}`,
      onclick: () => aendereFeld(tag, s.id, naechstesJaNein(wert, s.gut)),
    }, wert === undefined ? offen : h('span', { class: wort }, sagt));
  }

  // Die Zahl sitzt in einem kräftigen Feld (grün oder rot) — oder, ohne
  // Farbe, in einem umrandeten.
  const zahl = farbe === 'gruen' ? 'zahl' : `zahl ${farbe === 'rot' ? 'z-rot' : 'z-ohne'}`;
  return h('button', {
    type: 'button', class: 'zelle mittig', 'data-spalte': s.id, 'aria-label': `${wo}: ${wert ?? 'leer'}`,
    // Der erste Tipp zählt 1 — das ist der häufigste Eintrag und soll einen
    // Tipp kosten. Steht schon eine Zahl da, öffnet der Tipp die Auswahl:
    // so ändert ein versehentlicher Tipp nie still einen vorhandenen Wert.
    onclick: () => (wert ? waehleZahl(s, tag) : aendereFeld(tag, s.id, 1)),
  }, wert ? h('span', { class: zahl }, String(wert)) : offen);
}

function reihe(tag, heute) {
  const d = tagDatum(tag);
  const wt = d.getDay(); // 0 = Sonntag
  const klasse = ['tag',
    tag === heute && 'heute',
    tag > heute && 'zukunft',
    (wt === 0 || wt === 6) && 'wochenende',
    // Nach dem Sonntag eine kräftigere Linie: die Woche als Block lesbar.
    wt === 0 && 'wochenschluss',
  ].filter(Boolean).join(' ');
  return h('tr', { class: klasse, id: `tag-${tag}`, 'data-tag': tag },
    h('th', { scope: 'row' },
      h('span', { class: 'wt' }, WOCHENTAG[wt]),
      h('span', { class: 'dt' }, `${d.getDate()}.${d.getMonth() + 1}.`)),
    z.daten.spalten.map((s) => h('td', {}, zelle(s, tag, tag === heute))));
}

// ---------------------------------------------------------------- Auswahl

// Auswahl und Eingabe als Dialog oben am Bildschirm: unten läge ein
// Textfeld auf dem iPhone unter der Tastatur.
function oeffne(titel, unter, baue) {
  const dialog = h('dialog', { class: 'dialog' });
  const schliesse = () => dialog.close();
  dialog.append(h('div', { class: 'dialog-innen' },
    h('h2', {}, titel),
    h('p', { class: 'leise' }, unter),
    baue(schliesse)));
  // Ein Tipp daneben schließt. Das Ziel ist nur dann der Dialog selbst, wenn
  // der Tipp auf dem Schleier landet — der Inhalt füllt den Dialog ganz aus.
  dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
  dialog.addEventListener('close', () => dialog.remove());
  document.body.append(dialog);
  dialog.showModal();
  return dialog;
}

const fuss = (jetzt, nimm, schliesse) => h('div', { class: 'knoepfe' },
  jetzt !== undefined && h('button', { type: 'button', class: 'flach', onclick: () => nimm(undefined) }, 'Leeren'),
  h('button', { type: 'button', class: 'flach', onclick: schliesse }, 'Abbrechen'));

// Das »lernende Dropdown«: oben, was in dieser Spalte schon einmal stand,
// darunter ein Feld für Neues. Was neu eingetragen wird, steht beim nächsten
// Mal oben mit dabei.
//
// Zwei Gangarten. »Eines« ist der häufige Fall und kostet einen Tipp: ein
// Vorschlag, und das Fenster ist zu. »Mehrere« ist für Tage mit mehreren
// Dingen: Vorschläge an- und abwählen, dann »Fertig«. Steht in der Zelle
// schon mehr als eines, öffnet das Fenster gleich so.
function waehleText(s, tag) {
  const jetzt = feld(z.daten, tag, s.id);
  const liste = vorschlaege(z.daten, s.id, heuteKey());
  const gleich = (a, b) => a.toLocaleLowerCase('de') === b.toLocaleLowerCase('de');
  // Was gewählt ist, in der Reihenfolge, in der es dasteht.
  let gewaehlt = teile(jetzt);
  let mehrere = gewaehlt.length > 1;
  let schliesse;
  const nimm = (wert) => { schliesse(); aendereFeld(tag, s.id, wert); };
  const kasten = h('div', { class: 'auswahl' });

  const male = (insFeld) => {
    // Zwölf Vorschläge genügen; mehr wäre eine Liste zum Suchen, kein Griff.
    // Dazu, was gewählt ist und nicht darunter steht — sonst ließe es sich
    // nicht wieder abwählen.
    const angebot = liste.slice(0, 12);
    for (const g of gewaehlt) if (!angebot.some((v) => gleich(v, g))) angebot.push(g);
    const an = (v) => gewaehlt.some((g) => gleich(g, v));
    const eingabe = h('input', {
      id: 'neu-feld', type: 'text', maxlength: 30, autocomplete: 'off',
      placeholder: angebot.length ? 'Etwas anderes' : `${s.titel} eintippen`,
      'aria-label': `${s.titel} eintippen`,
    });

    kasten.replaceChildren(...[
      angebot.length > 0 && h('div', { class: 'chips' },
        angebot.map((v) => h('button', {
          type: 'button', class: an(v) ? 'chip gewaehlt' : 'chip', 'aria-pressed': String(an(v)),
          onclick: () => {
            if (!mehrere) { nimm(v); return; }
            gewaehlt = an(v) ? gewaehlt.filter((g) => !gleich(g, v)) : [...gewaehlt, v];
            male();
          },
        }, v))),
      h('form', {
        class: 'neu',
        onsubmit: (e) => {
          e.preventDefault();
          const text = angleichen(eingabe.value, liste);
          if (!text) { eingabe.focus(); return; }
          if (!mehrere) { nimm(text); return; }
          for (const ding of teile(text)) if (!an(ding)) gewaehlt.push(ding);
          // Das Feld bleibt am Zug: wer eines tippt, tippt oft noch eines.
          male(true);
        },
      }, eingabe, h('button', { type: 'submit', class: mehrere ? 'flach' : 'haupt' }, mehrere ? 'Dazu' : 'Eintragen')),
      h('div', { class: 'wahl zwei', role: 'group', 'aria-label': 'Wie viele an diesem Tag' },
        [[false, 'Eines'], [true, 'Mehrere']].map(([wert, text]) => h('button', {
          type: 'button', class: mehrere === wert ? 'gewaehlt' : '', 'aria-pressed': String(mehrere === wert),
          onclick: () => {
            mehrere = wert;
            // Zurück zu »Eines« kann nur eines bleiben: das erste.
            if (!mehrere) gewaehlt = gewaehlt.slice(0, 1);
            male();
          },
        }, text))),
      mehrere && h('p', { class: 'leise' }, 'Tippe an, was alles dazugehört. In der Tabelle steht es mit + verbunden, in der Statistik zählt jedes für sich.'),
      h('div', { class: 'knoepfe' },
        jetzt !== undefined && h('button', { type: 'button', class: 'flach', onclick: () => nimm(undefined) }, 'Leeren'),
        h('button', { type: 'button', class: 'flach', onclick: () => schliesse() }, 'Abbrechen'),
        mehrere && h('button', {
          type: 'button', class: 'haupt', onclick: () => nimm(gewaehlt.length ? verbinde(gewaehlt) : undefined),
        }, 'Fertig')),
    ].filter(Boolean));
    if (insFeld) eingabe.focus();
  };

  oeffne(s.titel, tagLang.format(tagDatum(tag)), (zu) => { schliesse = zu; male(); return kasten; });
  // Die Tastatur nur dann gleich öffnen, wenn es nichts auszuwählen gibt.
  // Sonst verdeckte sie beim häufigsten Fall — antippen, fertig — den halben
  // Bildschirm.
  if (liste.length) document.activeElement?.blur?.();
  else kasten.querySelector('#neu-feld').focus();
}

function waehleZahl(s, tag) {
  const jetzt = feld(z.daten, tag, s.id);
  oeffne(s.titel, tagLang.format(tagDatum(tag)), (schliesse) => {
    const nimm = (wert) => { schliesse(); aendereFeld(tag, s.id, wert); };
    const chips = [];
    // 1 bis 9 als Tastenfeld, drei in einer Reihe.
    for (let n = 1; n <= 9; n += 1) {
      chips.push(h('button', {
        type: 'button', class: n === jetzt ? 'chip gewaehlt' : 'chip',
        'aria-pressed': String(n === jetzt), onclick: () => nimm(n),
      }, String(n)));
    }
    return [h('div', { class: 'chips zahlen' }, chips), fuss(jetzt, nimm, schliesse)];
  });
  document.activeElement?.blur?.();
}

// ---------------------------------------------------------------- Tabelle

// Wechselt den Reiter. Die Tabelle öffnet immer bei heute, alles andere oben.
function geheZu(ansicht) {
  z.ansicht = ansicht;
  z.formular = null;
  z.liste = null;
  z.meldung = null;
  z.einlesen = null;
  zeichne();
  if (ansicht === 'tabelle') zeigeHeute(false);
  else window.scrollTo(0, 0);
}

// Der erste Start: ohne Spalten gibt es keine Tabelle zu zeigen.
function ansichtAnfang() {
  return h('main', { class: 'rahmen seite' },
    h('h1', {}, 'Strichliste'),
    h('p', { class: 'einstieg' }, 'Eine Zeile je Tag. Lege zuerst die Spalten an – was du jeden Tag festhalten willst: einen Ort, eine Sportart, etwas zum Abhaken oder zum Zählen.'),
    h('div', { class: 'stapel' },
      h('button', { type: 'button', class: 'haupt', onclick: () => oeffneFormular(null) }, 'Erste Spalte anlegen'),
      // Der Weg für ein neues iPhone: nichts anlegen, die Sicherung einlesen.
      !BEISPIEL && h('button', { type: 'button', class: 'flach', onclick: () => geheZu('mehr') }, 'Sicherung einlesen')));
}

// Die Zeilen für eine Spanne von Tagen, mit einer Monatszeile vor dem ersten
// Tag der Spanne und vor jedem Monatsersten.
function zeilenFuer(von, bis, heute) {
  const breite = z.daten.spalten.length + 1;
  const zeilen = [];
  let monat = null;
  for (const tag of tageReihe(von, bis)) {
    if (tag.slice(0, 7) !== monat) {
      monat = tag.slice(0, 7);
      zeilen.push(h('tr', { class: 'monat' },
        h('th', { colspan: breite, scope: 'colgroup' }, monatLang.format(tagDatum(tag)))));
    }
    zeilen.push(reihe(tag, heute));
  }
  return zeilen;
}

// Die Tabelle lässt sich über Jahre durchrollen, gezeichnet ist aber immer
// nur ein Fenster um den sichtbaren Ausschnitt (Begründung und Rechnung in
// logik.js, »Tabellenmaße«). Hier steht, was die Tabelle dafür über sich
// selbst weiß.
const tafel = {
  von: null,   // erster Tag der Tabelle
  tage: 0,     // wie viele Tage sie umfasst; 0 = es steht gerade keine da
  // Zeilenhöhen eines Tages und einer Monatszeile. Nur Startwerte: nach dem
  // ersten Zeichnen wird nachgemessen, denn die Schrift bestimmt sie mit.
  hT: 44,
  hM: 50,
  oben: 0,     // Abstand des Tabellenrumpfs vom Seitenanfang
  kopf: 80,    // Höhe des festen Kopfs, der die obersten Zeilen verdeckt
  a: 0,        // gezeichnet sind die Tage a … b (0 = erster Tag)
  b: -1,
};

// So viele Tage über den Ausschnitt hinaus werden gezeichnet. Drei Wochen
// sind rund 900 Punkte: mehr, als ein Wisch zwischen zwei Bildern zurücklegt.
const PUFFER = 21;
// Rückt der Ausschnitt so nah an den Rand des Gezeichneten, wird das Fenster
// neu gesetzt — früh genug, dass der Rand nie ins Bild kommt.
const RAND = 7;

// Welche Tage zu sehen sind, wenn die Seite auf rollY steht: vom ersten
// unter dem festen Kopf bis zum letzten am unteren Bildrand.
function ausschnitt(rollY = window.scrollY) {
  const tag = (y) => tagAufHoehe(tafel.von, tafel.tage, y - tafel.oben, tafel.hT, tafel.hM);
  return { oben: tag(rollY + tafel.kopf), unten: tag(rollY + window.innerHeight) };
}

// Zeichnet die Zeilen um die Tage oben … unten und füllt davor und danach
// mit Luft in der Höhe der Zeilen, die dort fehlen. Die Seite ist danach so
// hoch wie mit allen Zeilen, und nichts verschiebt sich.
function zeichneFenster(oben, unten) {
  const rumpf = document.getElementById('rumpf');
  if (!rumpf) return;
  const { a, b } = fensterUm(tafel.von, tafel.tage, oben, unten, PUFFER);
  tafel.a = a;
  tafel.b = b;
  const lage = (nr) => zeilenlage(tafel.von, nr, tafel.hT, tafel.hM);
  const luft = (hoehe) => h('tr', { class: 'luft', 'aria-hidden': 'true' },
    h('td', { colspan: z.daten.spalten.length + 1, style: `height:${Math.max(0, hoehe)}px` }));
  rumpf.replaceChildren(
    // Das Fenster beginnt mit einer Monatszeile; die Luft reicht bis zu ihr.
    luft(lage(a) - tafel.hM),
    ...zeilenFuer(tagPlus(tafel.von, a), tagPlus(tafel.von, b), heuteKey()),
    luft(lage(tafel.tage - 1) - lage(b)),
  );
}

// Nach jedem Neuaufbau der Tabelle: Umfang festlegen, Zeilenhöhen messen,
// das Fenster für die Stelle setzen, an der die Seite gerade steht.
function richteTafelEin(heute) {
  const rumpf = document.getElementById('rumpf');
  if (!rumpf) { tafel.tage = 0; return; }
  tafel.von = tabellenanfang(heute);
  const nrHeute = tageZwischen(tafel.von, heute);
  tafel.tage = nrHeute + z.voraus + 1;
  // Erst irgendein Fenster, damit es etwas zu messen gibt — dann, mit den
  // gemessenen Höhen, das richtige. Beides in einem Zug, zu sehen ist nur
  // das Ergebnis.
  zeichneFenster(nrHeute, nrHeute);
  tafel.hT = rumpf.querySelector('tr.tag').getBoundingClientRect().height;
  tafel.hM = rumpf.querySelector('tr.monat').getBoundingClientRect().height;
  tafel.oben = rumpf.getBoundingClientRect().top + window.scrollY;
  tafel.kopf = rumpf.parentElement.querySelector('thead').getBoundingClientRect().height;
  const sicht = ausschnitt();
  zeichneFenster(sicht.oben, sicht.unten);
}

// Bei jedem Rollen: das Fenster nachführen, die Zukunft wachsen lassen, den
// Monat in der Kopfleiste nachziehen.
function beimRollen() {
  if (z.ansicht !== 'tabelle' || !tafel.tage || !document.getElementById('rumpf')) return;
  const { oben, unten } = ausschnitt();
  if (unten >= tafel.tage - 1 - PUFFER && z.voraus < ZUKUNFT_HOECHSTENS) {
    // Das Ende naht: vier Wochen anhängen. Unten anzuhängen verschiebt
    // nichts, was man sieht.
    z.voraus += 28;
    tafel.tage += 28;
    zeichneFenster(oben, unten);
  } else if ((tafel.a > 0 && oben < tafel.a + RAND) || (tafel.b < tafel.tage - 1 && unten > tafel.b - RAND)) {
    zeichneFenster(oben, unten);
  }
  merkeMonat(oben);
}

function ansichtTabelle() {
  const spalten = z.daten.spalten;
  if (!spalten.length) return ansichtAnfang();
  const breite = spalten.length + 1;

  const kopf = h('thead', {},
    h('tr', { class: 'leiste' },
      h('th', { colspan: breite },
        h('div', { class: 'leiste-innen' },
          // Zeigt den Monat der obersten sichtbaren Zeile, siehe merkeMonat().
          h('span', { id: 'monat-jetzt', class: 'monat-jetzt' }),
          // Kurz gehalten: daneben muss »September 2026« ganz Platz haben.
          BEISPIEL && h('span', { class: 'probe' }, 'Beispiel'),
          h('button', { type: 'button', class: 'flach klein', onclick: () => zeigeHeute(true) }, 'Heute')))),
    h('tr', { class: 'titel' },
      h('th', { scope: 'col' }, 'Tag'),
      spalten.map((s) => h('th', {
        scope: 'col', class: s.art === 'auswahl' ? '' : 'mittig', title: s.titel,
      }, s.titel))));

  return h('main', { class: 'rahmen' },
    h('table', { class: 'tabelle', 'aria-label': 'Tage' },
      h('colgroup', {},
        h('col', { class: 'c-tag' }),
        // Schmale Spalten sind so breit wie ihr Name (--zeichen, in stil.css
        // zu einer Breite verrechnet); die Auswahl-Spalten teilen sich, was
        // übrig bleibt.
        spalten.map((s) => (s.art === 'auswahl'
          ? h('col', {})
          : h('col', { class: 'c-klein', style: `--zeichen:${s.titel.length}` })))),
      kopf,
      // Die Zeilen setzt richteTafelEin(), sobald die Tabelle in der Seite
      // hängt — vorher lässt sich nichts messen.
      h('tbody', { id: 'rumpf' })));
}

// Rollt heute in die Mitte: darüber die letzten Tage, darunter die nächsten.
// Die Stelle wird gerechnet, nicht gesucht — die Zeile von heute muss dafür
// nicht dastehen.
function zeigeHeute(sanft) {
  if (!tafel.tage || !document.getElementById('rumpf')) return;
  const nr = tageZwischen(tafel.von, heuteKey());
  const ziel = Math.max(0, tafel.oben + zeilenlage(tafel.von, nr, tafel.hT, tafel.hM) - (window.innerHeight - tafel.hT) / 2);
  const ruhig = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (sanft && !ruhig) {
    // Unterwegs führt beimRollen() das Fenster nach.
    window.scrollTo({ top: ziel, behavior: 'smooth' });
    return;
  }
  // Erst die Zeilen um heute zeichnen, dann hinrollen: sonst stünde für
  // einen Augenblick nur Luft im Bild.
  const sicht = ausschnitt(ziel);
  zeichneFenster(sicht.oben, sicht.unten);
  window.scrollTo(0, ziel);
  merkeMonat(sicht.oben);
}

// Schreibt in die Kopfleiste, in welchem Monat man gerade ist: der Monat des
// obersten Tages unter dem festen Kopf.
function merkeMonat(nr) {
  const schild = document.getElementById('monat-jetzt');
  if (!schild || !tafel.tage) return;
  const text = monatLang.format(tagDatum(tagPlus(tafel.von, nr ?? ausschnitt().oben)));
  if (schild.textContent !== text) schild.textContent = text;
}

// ---------------------------------------------------------------- Spalten

function oeffneFormular(s) {
  // Die Farbfelder aller drei Arten stehen immer im Formular, auch wenn nur
  // eines gilt: beim Anlegen lässt sich die Art noch umschalten.
  z.formular = s
    ? {
      id: s.id, titel: s.titel, art: s.art, vorschlaege: (s.vorschlaege ?? []).join(', '),
      gut: s.gut ?? '', farbig: !!s.farbig, rot: (s.rot ?? []).join(', '), farbe: s.farbe ?? 'gruen', neu: false,
    }
    : {
      id: neueSpaltenId(z.daten), titel: '', art: 'auswahl', vorschlaege: '',
      gut: '', farbig: false, rot: '', farbe: 'gruen', neu: true, fokus: true,
    };
  z.ansicht = 'mehr';
  z.meldung = null;
  zeichne();
  window.scrollTo(0, 0);
}

function sichereFormular() {
  const f = z.formular;
  if (!f.titel.trim()) {
    f.fehler = 'Gib der Spalte einen Namen.';
    zeichne();
    return;
  }
  z.formular = null;
  aendere(speichereSpalte(z.daten, {
    id: f.id, titel: f.titel, art: f.art, vorschlaege: f.vorschlaege,
    gut: f.gut, farbig: f.farbig, rot: f.rot, farbe: f.farbe,
  }));
}

function ansichtFormular() {
  const f = z.formular;
  const feldFuer = (id, titel, schluessel, extra = {}) => h('label', { class: 'feld', for: id },
    h('span', {}, titel),
    h('input', {
      id, type: 'text', autocomplete: 'off', value: f[schluessel],
      // Nur mitschreiben, nicht neu zeichnen: sonst verlöre das Feld bei
      // jedem Buchstaben den Fokus. Eine alte Fehlermeldung geht dabei von
      // Hand weg — sie gilt nicht mehr, sobald jemand nachbessert.
      oninput: (e) => {
        f[schluessel] = e.target.value;
        if (f.fehler) { f.fehler = null; wurzel.querySelector('.fehler')?.remove(); }
      },
      ...extra,
    }));

  const art = (wert) => h('button', {
    type: 'button', class: f.art === wert ? 'gewaehlt' : '', 'aria-pressed': String(f.art === wert),
    onclick: () => { f.art = wert; zeichne(); },
  }, ART[wert].name);

  // Eine Auswahl-Leiste für eine Farbeinstellung: [Wert, Beschriftung]-Paare.
  const wahl = (schluessel, paare) => h('div', { class: paare.length === 2 ? 'wahl zwei' : 'wahl' },
    paare.map(([wert, text]) => h('button', {
      type: 'button', class: f[schluessel] === wert ? 'gewaehlt' : '', 'aria-pressed': String(f[schluessel] === wert),
      onclick: () => { f[schluessel] = wert; zeichne(); },
    }, text)));

  let farben;
  if (f.art === 'janein') {
    farben = [
      wahl('gut', [['', 'Ohne'], ['ja', 'Ja ist gut'], ['nein', 'Nein ist gut']]),
      h('p', { class: 'leise' }, f.gut === 'ja' ? 'Ja wird leicht grün, nein leicht rot. Der erste Tipp trägt „ja" ein.'
        : f.gut === 'nein' ? 'Nein wird leicht grün, ja leicht rot. Der erste Tipp trägt „nein" ein.'
          : 'Ja und nein bleiben ohne Farbe.'),
    ];
  } else if (f.art === 'zaehler') {
    farben = [
      wahl('farbe', [['gruen', 'Grün'], ['rot', 'Rot'], ['ohne', 'Ohne']]),
      h('p', { class: 'leise' }, 'Die Farbe der Zahl, sobald eine dasteht.'),
    ];
  } else {
    farben = [
      wahl('farbig', [[false, 'Ohne'], [true, 'Einfärben']]),
      h('p', { class: 'leise' }, f.farbig
        ? 'Jeder Eintrag wird leicht grün – außer denen, die du hier als rot nennst.'
        : 'Die Einträge bleiben ohne Farbe.'),
    ];
  }

  return h('form', {
    class: 'rahmen seite', novalidate: true,
    onsubmit: (e) => { e.preventDefault(); sichereFormular(); },
  },
  h('h1', {}, f.neu ? 'Neue Spalte' : 'Spalte ändern'),
  feldFuer('f-titel', 'Name', 'titel', { maxlength: 20, placeholder: 'zum Beispiel Ort', 'data-fokus': f.fokus }),
  // Schmale Spalten: ein kurzer Name lässt den breiten mehr Platz.
  f.art !== 'auswahl' && h('p', { class: 'leise' }, 'Die Spalte wird so breit wie ihr Name. Ein kurzer Name oder eine Abkürzung lässt den anderen mehr Platz.'),
  h('div', { class: 'feld' },
    h('span', {}, 'Art'),
    // Nur beim Anlegen wählbar: aus den Texten einer Auswahl ließe sich
    // nachträglich kein Zählerstand machen.
    f.neu
      ? h('div', { class: 'wahl' }, art('auswahl'), art('janein'), art('zaehler'))
      : h('p', { class: 'festeart' }, ART[f.art].name),
    h('p', { class: 'leise' }, f.neu ? ART[f.art].sagt : 'Die Art lässt sich nachträglich nicht ändern.')),
  f.art === 'auswahl' && feldFuer('f-vorschlaege', 'Vorschläge für den Anfang', 'vorschlaege', {
    placeholder: 'zum Beispiel Laufen, Gym', autocapitalize: 'words',
  }),
  f.art === 'auswahl' && h('p', { class: 'leise' }, 'Mit Komma getrennt, kann leer bleiben. Alles, was du später einträgst, kommt von selbst dazu.'),
  h('div', { class: 'feld' }, h('span', {}, 'Farben'), farben),
  f.art === 'auswahl' && f.farbig && feldFuer('f-rot', 'Rot bei', 'rot', { placeholder: 'zum Beispiel nein', autocapitalize: 'off' }),
  f.art === 'auswahl' && f.farbig && h('p', { class: 'leise' }, 'Mit Komma getrennt. Diese Einträge stehen immer mit in der Auswahl.'),
  f.fehler && h('p', { class: 'fehler', role: 'alert' }, f.fehler),
  h('div', { class: 'knoepfe' },
    h('button', { type: 'button', class: 'flach', onclick: () => { z.formular = null; zeichne(); } }, 'Abbrechen'),
    h('button', { type: 'submit', class: 'haupt' }, 'Speichern')),
  !f.neu && h('div', { class: 'gefahr' },
    f.loeschen
      ? [h('p', {}, `»${f.titel}« mit allen Einträgen dieser Spalte löschen? Das lässt sich nicht zurückholen.`),
        h('div', { class: 'knoepfe' },
          h('button', { type: 'button', class: 'flach', onclick: () => { f.loeschen = false; zeichne(); } }, 'Behalten'),
          h('button', {
            type: 'button', class: 'haupt', onclick: () => { z.formular = null; aendere(entferneSpalte(z.daten, f.id)); },
          }, 'Endgültig löschen'))]
      : h('button', { type: 'button', class: 'flach', onclick: () => { f.loeschen = true; zeichne(); } }, 'Spalte löschen')));
}

function abschnittSpalten() {
  const spalten = z.daten.spalten;
  const voll = spalten.length >= HOECHSTENS_SPALTEN;
  return h('section', { class: 'abschnitt' },
    h('h2', {}, 'Spalten'),
    spalten.length > 0 && h('ul', { class: 'liste' },
      spalten.map((s, i) => h('li', { class: 'eintrag' },
        h('button', { type: 'button', class: 'oeffnen', onclick: () => oeffneFormular(s) },
          h('span', { class: 'name' }, s.titel),
          h('span', { class: 'unterzeile' }, beschreibe(s))),
        h('span', { class: 'ordnen' },
          knopf('hoch', `${s.titel} nach vorn`, { disabled: i === 0, onclick: () => aendere(verschiebeSpalte(z.daten, s.id, -1)) }),
          knopf('runter', `${s.titel} nach hinten`, { disabled: i === spalten.length - 1, onclick: () => aendere(verschiebeSpalte(z.daten, s.id, 1)) }))))),
    spalten.length > 0 && h('p', { class: 'leise' }, 'Von oben nach unten ist in der Tabelle von links nach rechts. Tippe auf eine Spalte, um Namen, Vorschläge und Farben zu ändern.'),
    h('button', { type: 'button', class: 'haupt', disabled: voll, onclick: () => oeffneFormular(null) }, 'Neue Spalte'),
    voll && h('p', { class: 'leise' }, `Mehr als ${HOECHSTENS_SPALTEN} Spalten passen auf dem iPhone nicht nebeneinander.`));
}

// ---------------------------------------------------------------- Sicherung

async function sichern() {
  const name = `strichliste-${heuteKey()}.json`;
  const datei = new File([JSON.stringify(z.daten, null, 1)], name, { type: 'application/json' });
  // Auf dem iPhone über »Teilen«: aus einer App auf dem Home-Bildschirm
  // heraus ist das der Weg, eine Datei in »Dateien« abzulegen. Ein
  // Download-Link tut dort nichts Verlässliches.
  try {
    if (navigator.canShare?.({ files: [datei] })) {
      await navigator.share({ files: [datei] });
      return;
    }
  } catch (e) {
    if (e.name === 'AbortError') return; // selbst abgebrochen
  }
  const adresse = URL.createObjectURL(datei);
  const link = h('a', { href: adresse, download: name });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(adresse), 10000);
}

async function liesSicherung(e) {
  const datei = e.target.files?.[0];
  if (!datei) return;
  try {
    z.einlesen = pruefeDaten(JSON.parse(await datei.text()));
    z.meldung = null;
  } catch (fehler) {
    z.einlesen = null;
    z.meldung = fehler instanceof SyntaxError
      ? 'Die Datei lässt sich nicht lesen. Ist es eine Sicherung aus der Strichliste?'
      : fehler.message;
  }
  zeichne();
}

function abschnittSicherung() {
  if (BEISPIEL) {
    return h('section', { class: 'abschnitt' },
      h('h2', {}, 'Sicherung'),
      h('p', {}, 'Das hier ist die Vorschau mit Beispieldaten: was du änderst, wird nicht gespeichert. In der echten App lassen sich an dieser Stelle Spalten und Einträge als Datei sichern und wieder einlesen.'));
  }
  if (z.einlesen) {
    const neu = z.einlesen;
    return h('section', { class: 'abschnitt' },
      h('h2', {}, 'Sicherung einlesen'),
      h('p', {}, `Die Datei enthält ${mehrzahl(neu.spalten.length, 'Spalte', 'Spalten')} und ${mehrzahl(zaehleTage(neu), 'Tag', 'Tage')} mit Einträgen. Was jetzt auf diesem Gerät steht, wird damit ersetzt.`),
      h('div', { class: 'knoepfe' },
        h('button', { type: 'button', class: 'flach', onclick: () => { z.einlesen = null; zeichne(); } }, 'Abbrechen'),
        h('button', {
          type: 'button', class: 'haupt',
          onclick: () => {
            z.daten = neu;
            z.einlesen = null;
            z.meldung = 'Sicherung eingelesen.';
            speichern();
            zeichne();
          },
        }, 'Ersetzen')));
  }
  const tage = zaehleTage(z.daten);
  return h('section', { class: 'abschnitt' },
    h('h2', {}, 'Sicherung'),
    h('p', {}, `${tage ? `${mehrzahl(tage, 'Tag', 'Tage')} mit Einträgen. ` : ''}Spalten und Einträge liegen nur auf diesem Gerät. Eine Sicherung ist eine Datei, die du in »Dateien« ablegen und später wieder einlesen kannst – auch auf einem neuen iPhone.`),
    h('div', { class: 'knoepfe' },
      h('label', { class: 'flach knopfartig', for: 'sicherung-datei' }, 'Einlesen',
        h('input', { id: 'sicherung-datei', type: 'file', accept: '.json,application/json', class: 'unsichtbar', onchange: liesSicherung })),
      h('button', { type: 'button', class: 'haupt', disabled: !z.daten.spalten.length, onclick: sichern }, 'Sicherung speichern')));
}

// ---------------------------------------------------------------- Liste einlesen
//
// Für alle, die schon eine Tabelle führen: in Excel, Numbers oder Google
// Sheets kopieren und hier einfügen — oder, bei Jahren an Zeilen, als
// CSV-Datei wählen. Zwei Schritte: erst der Text, dann die Zuordnung der
// Spalten mit einer Vorschau dessen, was verstanden wurde. Übernommen wird
// erst auf Knopfdruck, und es lässt sich zurücknehmen.

function abschnittListe() {
  const hatSpalten = z.daten.spalten.length > 0;
  return h('section', { class: 'abschnitt' },
    h('h2', {}, 'Vorhandene Liste'),
    h('p', {}, 'Du führst schon eine Tabelle in Excel, Numbers oder Google Sheets? Lies sie hier ein – ihre Einträge kommen zu denen dazu, die schon in der App stehen.'),
    z.davor && h('button', {
      type: 'button', class: 'flach linksbuendig',
      onclick: () => {
        z.daten = z.davor;
        z.davor = null;
        z.meldung = 'Das Einlesen ist zurückgenommen.';
        speichern();
        zeichne();
      },
    }, 'Letztes Einlesen zurücknehmen'),
    h('button', {
      type: 'button', class: 'haupt', disabled: !hatSpalten,
      onclick: () => { z.liste = { text: '', tabelle: null, zuordnung: [], ueberschreiben: false }; z.meldung = null; zeichne(); window.scrollTo(0, 0); },
    }, 'Liste einlesen'),
    !hatSpalten && h('p', { class: 'leise' }, 'Lege zuerst die Spalten an, in die eingelesen werden soll.'));
}

// Liest eine gewählte Datei als Text. Excel speichert »CSV« ohne den Zusatz
// »UTF-8« in der alten Windows-Kodierung; als UTF-8 gelesen würden daraus
// kaputte Umlaute. Deshalb erst streng als UTF-8 versuchen und, wenn das
// nicht aufgeht, als Windows-1252 lesen.
async function liesTextdatei(datei) {
  const bytes = await datei.arrayBuffer();
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}

function zerlegeListe() {
  const l = z.liste;
  const tabelle = leseTabelle(l.text);
  if (!tabelle.zeilen.length) {
    l.fehler = 'Darin finde ich keine Zeilen. Kopiere die Tabelle mit ihrer Kopfzeile und füge sie hier ein.';
  } else if (tabelle.datum < 0) {
    l.fehler = 'Ich finde keine Spalte mit einem Datum. Erkannt werden 01.01.26, 01.01.2026 und 2026-01-01.';
  } else {
    l.fehler = null;
    l.tabelle = tabelle;
    l.zuordnung = rateZuordnung(z.daten, tabelle);
  }
  zeichne();
  window.scrollTo(0, 0);
}

function ansichtListeText() {
  const l = z.liste;
  return h('form', {
    class: 'rahmen seite', novalidate: true,
    onsubmit: (e) => { e.preventDefault(); zerlegeListe(); },
  },
  h('h1', {}, 'Liste einlesen'),
  h('p', { class: 'einstieg' }, 'Kopiere die Tabelle mitsamt ihrer Kopfzeile und füge sie unten ein. Es braucht eine Spalte mit dem Datum; die übrigen ordnest du im nächsten Schritt zu.'),
  h('label', { class: 'feld', for: 'l-text' },
    h('span', {}, 'Tabelle'),
    h('textarea', {
      id: 'l-text', class: 'einfuegefeld', rows: 8, spellcheck: 'false', autocapitalize: 'off', autocomplete: 'off',
      placeholder: 'Hier einfügen',
      // Nur mitschreiben, nicht neu zeichnen — wie in den anderen Formularen.
      oninput: (e) => {
        l.text = e.target.value;
        if (l.fehler) { l.fehler = null; wurzel.querySelector('.fehler')?.remove(); }
      },
    }, l.text)),
  h('div', { class: 'feld' },
    h('span', {}, 'Oder aus einer Datei'),
    // Für Jahre an Zeilen: niemand markiert auf dem iPhone zweitausend Zeilen.
    h('label', { class: 'flach knopfartig linksbuendig', for: 'l-datei' }, 'CSV-Datei wählen',
      h('input', {
        id: 'l-datei', type: 'file', accept: '.csv,.tsv,.txt,text/csv,text/plain', class: 'unsichtbar',
        onchange: async (e) => {
          const datei = e.target.files?.[0];
          if (!datei) return;
          l.text = await liesTextdatei(datei);
          zerlegeListe();
        },
      })),
    h('p', { class: 'leise' }, 'In Excel: Speichern unter → CSV. In Numbers: Exportieren → CSV. Eine Excel-Datei selbst (.xlsx) lässt sich nicht lesen.')),
  l.fehler && h('p', { class: 'fehler', role: 'alert' }, l.fehler),
  h('div', { class: 'knoepfe' },
    h('button', { type: 'button', class: 'flach', onclick: () => { z.liste = null; zeichne(); } }, 'Abbrechen'),
    h('button', { type: 'submit', class: 'haupt' }, 'Weiter')));
}

function ansichtListeZuordnung() {
  const l = z.liste;
  const { tabelle, zuordnung } = l;
  const plan = planeEinlesen(z.daten, tabelle, zuordnung, heuteKey());
  const eintraege = plan.neu + plan.gleich + plan.anders;
  // Was wirklich geschrieben wird: Neues immer, Abweichendes nur mit Überschreiben.
  const wirksam = plan.neu + (l.ueberschreiben ? plan.anders : 0);

  const waehle = (s, ziel) => {
    // Jede Spalte der App und das Datum nur einmal: wer sie neu vergibt,
    // nimmt sie der bisherigen weg.
    if (ziel) zuordnung.forEach((alt, i) => { if (alt === ziel) zuordnung[i] = null; });
    zuordnung[s] = ziel || null;
    zeichne();
  };

  const zeilen = tabelle.spalten.map((quelle, s) => h('li', { class: 'zuordnung' },
    h('label', { for: `l-ziel-${s}` },
      h('span', { class: 'name' }, quelle.name),
      h('span', { class: 'unterzeile' }, quelle.proben.length ? quelle.proben.join(' · ') : 'leer')),
    h('select', { id: `l-ziel-${s}`, onchange: (e) => waehle(s, e.target.value) },
      h('option', { value: '', selected: !zuordnung[s] }, 'auslassen'),
      h('option', { value: 'datum', selected: zuordnung[s] === 'datum' }, 'Datum'),
      z.daten.spalten.map((sp) => h('option', { value: sp.id, selected: zuordnung[s] === sp.id }, `→ ${sp.titel}`)))));

  const zeilenText = [];
  if (!zuordnung.includes('datum')) {
    zeilenText.push(h('p', { class: 'fehler', role: 'alert' }, 'Wähle die Spalte, in der das Datum steht.'));
  } else if (!eintraege) {
    zeilenText.push(h('p', { class: 'fehler', role: 'alert' }, 'So würde nichts übernommen. Ordne mindestens eine Spalte zu.'));
  } else {
    zeilenText.push(h('p', {}, `${mehrzahl(plan.zeilen, 'Tag', 'Tage')} vom ${tagGanz(plan.von)} bis ${tagGanz(plan.bis)}.`));
    zeilenText.push(h('ul', { class: 'legende' },
      z.daten.spalten.filter((sp) => plan.je[sp.id] !== undefined)
        .map((sp) => h('li', {}, `${sp.titel} `, h('b', {}, String(plan.je[sp.id]))))));
    if (plan.gleich) zeilenText.push(h('p', { class: 'leise' }, `${mehrzahl(plan.gleich, 'Eintrag steht', 'Einträge stehen')} schon genauso in der App.`));
    if (plan.doppelt) zeilenText.push(h('p', { class: 'leise' }, `${mehrzahl(plan.doppelt, 'Tag kommt', 'Tage kommen')} in der Liste mehrfach vor; es gilt die spätere Zeile.`));
    if (plan.ohneDatum) zeilenText.push(h('p', { class: 'leise' }, `${mehrzahl(plan.ohneDatum, 'Zeile', 'Zeilen')} ohne lesbares Datum ${plan.ohneDatum === 1 ? 'wird' : 'werden'} übergangen.`));
  }

  return h('form', {
    class: 'rahmen seite', novalidate: true,
    onsubmit: (e) => {
      e.preventDefault();
      if (!wirksam) return;
      z.davor = z.daten;
      z.daten = fuehreEinlesenAus(z.daten, plan, l.ueberschreiben);
      z.liste = null;
      z.meldung = `${mehrzahl(wirksam, 'Eintrag', 'Einträge')} eingelesen.`;
      speichern();
      zeichne();
      window.scrollTo(0, 0);
    },
  },
  h('h1', {}, 'Spalten zuordnen'),
  h('p', { class: 'einstieg' }, `${mehrzahl(tabelle.zeilen.length, 'Zeile', 'Zeilen')} gelesen. Prüfe, welche Spalte der Liste in welche Spalte der App gehört.`),
  h('ul', { class: 'liste' }, zeilen),
  h('section', { class: 'abschnitt' },
    h('h2', {}, 'Das wird übernommen'),
    zeilenText,
    plan.unklar.length > 0 && h('div', { class: 'unklar' },
      h('p', {}, `${mehrzahl(plan.unklar.length, 'Wert', 'Werte')} nicht verstanden – ${plan.unklar.length === 1 ? 'er bleibt' : 'sie bleiben'} leer:`),
      h('ul', {}, plan.unklar.slice(0, 5).map((u) => h('li', {}, `Zeile ${u.zeile}, ${u.spalte}: »${u.text}«`))),
      plan.unklar.length > 5 && h('p', { class: 'leise' }, `und ${plan.unklar.length - 5} weitere.`)),
    plan.anders > 0 && h('div', { class: 'feld' },
      h('span', {}, `${mehrzahl(plan.anders, 'Eintrag steht', 'Einträge stehen')} in der App schon anders`),
      h('div', { class: 'wahl zwei' },
        [[false, 'App behalten'], [true, 'Liste nehmen']].map(([wert, text]) => h('button', {
          type: 'button', class: l.ueberschreiben === wert ? 'gewaehlt' : '', 'aria-pressed': String(l.ueberschreiben === wert),
          onclick: () => { l.ueberschreiben = wert; zeichne(); },
        }, text))))),
  h('div', { class: 'knoepfe' },
    h('button', { type: 'button', class: 'flach', onclick: () => { l.tabelle = null; zeichne(); } }, 'Zurück'),
    h('button', { type: 'submit', class: 'haupt', disabled: !wirksam },
      wirksam ? `${mehrzahl(wirksam, 'Eintrag', 'Einträge')} übernehmen` : 'Nichts zu übernehmen')));
}

function ansichtMehr() {
  return h('main', { class: 'rahmen seite' },
    h('h1', {}, 'Einstellungen'),
    z.meldung && h('p', { class: 'hinweis', role: 'status' }, z.meldung),
    abschnittSpalten(),
    abschnittListe(),
    abschnittSicherung(),
    h('section', { class: 'abschnitt' },
      h('h2', {}, 'Bedienung'),
      h('dl', { class: 'hilfe' },
        ['auswahl', 'janein', 'zaehler'].map((a) => [h('dt', {}, ART[a].name), h('dd', {}, ART[a].sagt)]),
        h('dt', {}, 'Farben'),
        h('dd', {}, 'Stellst du je Spalte ein: oben auf die Spalte tippen. Grün heißt gut, rot nicht gut – was davon was ist, bestimmst du. Danach richtet sich auch die Statistik.'),
        h('dt', {}, 'Andere Tage'),
        h('dd', {}, 'Nach oben geht es in die Vergangenheit, nach unten in die Zukunft. Jede Zeile lässt sich ausfüllen, auch im Voraus.'))));
}

// ---------------------------------------------------------------- Statistik
//
// Je Spalte ein Abschnitt, in der Form, die zu ihrer Art passt:
//   wertende Spalte (Farben eingestellt) — ein dünner geteilter Balken gut /
//     nicht gut / offen mit den Zahlen daneben, dazu die Serien guter Tage
//   Auswahl — was wie oft dastand, als Rangliste mit Balken auf einer Linie
//   Zähler  — Summe und Schnitt als Zahlen, der Verlauf als Säulen
// Eine Torte kommt nicht vor: nahe beieinander liegende Anteile liest man an
// Längen genauer ab als an Winkeln.

const ZEITRAUM = { wochen: '4 Wochen', monate: '12 Monate', jahr: 'Jahr', alles: 'Alles' };
// Eigene Kürzel statt der amtlichen (»Sept.«, »März«, »Juni«): unter eine
// Säule passen drei Buchstaben, nicht fünf.
const MONAT = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];
const tagKurz = (tag) => { const d = tagDatum(tag); return `${d.getDate()}.${d.getMonth() + 1}.`; };
const tagGanz = (tag) => { const d = tagDatum(tag); return `${d.getDate()}.${d.getMonth() + 1}.${d.getFullYear()}`; };
const kommazahl = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 1 });

// Kennzahlen: Bezeichnung, Zahl und — klein dahinter — ihre Einheit. Die
// Einheit klein, damit »42 von 364« nicht breiter wird als seine Kachel.
const kacheln = (paare) => h('dl', { class: 'kacheln' },
  paare.filter(Boolean).map(([name, wert, einheit]) => h('div', {},
    h('dt', {}, name),
    h('dd', {}, wert, einheit && h('small', {}, ` ${einheit}`)))));
const tageKachel = (name, n) => [name, String(n), n === 1 ? 'Tag' : 'Tage'];

// Ein Ganzes in Teile geteilt: der dünne Balken zeigt das Verhältnis, die
// Liste darunter nennt jeden Teil mit Namen und Zahl. Die Farbe steht nie
// allein — Grün und Rot hält nicht jeder auseinander.
function geteilt(stuecke) {
  return [
    h('div', { class: 'teile', role: 'img', 'aria-label': stuecke.map((t) => `${t.name} ${t.anzahl}`).join(', ') },
      stuecke.filter((t) => t.anzahl > 0).map((t) => h('i', { class: t.klasse, style: `flex-grow:${t.anzahl}` }))),
    h('ul', { class: 'legende' },
      stuecke.map((t) => h('li', {}, h('i', { class: t.klasse }), `${t.name} `, h('b', {}, String(t.anzahl))))),
  ];
}

// Was in einer Auswahl wie oft dastand. Alle Balken in einer Farbe und am
// längsten gemessen: so vergleicht man Längen, nicht Farbtöne.
function rangliste(werte) {
  const laengster = werte[0].anzahl;
  const rest = werte.slice(6);
  return h('ul', { class: 'rang' },
    werte.slice(0, 6).map((w) => h('li', {},
      h('span', { class: 'rang-name' }, w.wert),
      h('span', { class: 'rang-balken', 'aria-hidden': 'true' }, h('i', { style: `width:${(w.anzahl / laengster) * 100}%` })),
      h('span', { class: 'rang-zahl' }, String(w.anzahl)))),
    rest.length > 0 && h('li', { class: 'rang-rest' },
      `und ${mehrzahl(rest.length, 'weiterer Eintrag', 'weitere Einträge')} an zusammen ${mehrzahl(rest.reduce((n, w) => n + w.anzahl, 0), 'Tag', 'Tagen')}`));
}

// Der Verlauf eines Zählers als Säulen. Eine Säule ist angetippt (anfangs
// die letzte); ihre Zahl steht darüber. So ist jeder Wert ablesbar, ohne
// dass über jeder Säule eine Zahl stehen müsste.
function saeulen(s, lauf) {
  const { schritt, stuecke } = lauf;
  const hoechst = Math.max(1, ...stuecke.map((x) => x.summe));
  const wann = (st) => {
    if (schritt === 'tag') return `am ${WOCHENTAG[tagDatum(st.von).getDay()]}, ${tagKurz(st.von)}`;
    if (schritt === 'monat') return `im ${monatLang.format(tagDatum(st.von))}`;
    return `im Jahr ${st.von.slice(0, 4)}`;
  };
  const kurz = (st) => {
    if (schritt === 'tag') return tagKurz(st.von);
    if (schritt === 'jahr') return st.von.slice(0, 4);
    const monat = MONAT[Number(st.von.slice(5, 7)) - 1];
    // Über mehr als ein Jahr hinweg gehört das Jahr dazu.
    return stuecke.length > 12 ? `${monat} ${st.von.slice(2, 4)}` : monat;
  };

  const ablesung = h('p', { class: 'ablesung' });
  const marken = stuecke.map((st) => h('span', { class: 'saeule' },
    st.summe > 0 && h('i', { style: `height:${(st.summe / hoechst) * 100}%` })));
  let an = Math.min(z.gewaehlt[s.id] ?? stuecke.length - 1, stuecke.length - 1);
  const zeige = (i) => {
    an = Math.max(0, Math.min(stuecke.length - 1, i));
    z.gewaehlt[s.id] = an;
    marken.forEach((m, k) => m.classList.toggle('an', k === an));
    ablesung.replaceChildren(h('b', {}, String(stuecke[an].summe)), ` ${wann(stuecke[an])}`);
  };

  // Farbe wie in der Tabelle: die Zahl dort und die Säule hier sind dasselbe.
  const ton = s.farbe === 'rot' ? ' s-rot' : s.farbe === 'ohne' ? '' : ' s-gruen';
  const flaeche = h('div', {
    class: `flaeche${ton}`, tabindex: 0, role: 'group', style: `--anzahl:${stuecke.length}`,
    'aria-label': `Verlauf ${s.titel}. Pfeiltasten wählen eine Säule.`,
  }, h('span', { class: 'hoechst', 'aria-hidden': 'true' }, String(hoechst)), marken);
  // Die ganze Fläche hört zu, nicht die einzelne Säule: eine Tagessäule ist
  // keine zehn Punkte breit, die trifft kein Daumen.
  const vomZeiger = (e) => {
    const r = flaeche.getBoundingClientRect();
    zeige(Math.floor(((e.clientX - r.left) / r.width) * stuecke.length));
  };
  flaeche.addEventListener('pointerdown', vomZeiger);
  flaeche.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' || e.buttons) vomZeiger(e); });
  flaeche.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    zeige(an + (e.key === 'ArrowLeft' ? -1 : 1));
  });
  zeige(an);

  // Unter jeder Säule ihr Name, solange es höchstens zwölf sind; sonst nur
  // Anfang, Mitte und Ende.
  const alle = stuecke.length <= 12;
  const achse = h('div', { class: alle ? 'achse je' : 'achse', style: `--anzahl:${stuecke.length}`, 'aria-hidden': 'true' },
    (alle ? stuecke : [stuecke[0], stuecke[Math.floor(stuecke.length / 2)], stuecke[stuecke.length - 1]])
      .map((st) => h('span', {}, kurz(st))));

  // Dieselben Zahlen als Tabelle für alle, die die Säulen nicht sehen.
  const tabelle = h('table', { class: 'nur-vorlesen' },
    h('caption', {}, `Verlauf ${s.titel}`),
    h('tbody', {}, stuecke.map((st) => h('tr', {}, h('th', { scope: 'row' }, wann(st)), h('td', {}, String(st.summe))))));

  return h('figure', { class: 'saeulen' }, ablesung, flaeche, achse, tabelle);
}

function abschnittStatistik(s, von, bis, heute) {
  const a = auswertung(z.daten, s, von, bis);
  const offen = a.tage - a.mit;
  const inhalt = [];

  if (s.art === 'zaehler') {
    inhalt.push(kacheln([
      ['Summe', String(a.summe)],
      ['An Tagen', String(a.mit), `von ${a.tage}`],
      // Auf sieben Tage gerechnet, damit sich Zeiträume vergleichen lassen.
      ['Je Woche', kommazahl.format(a.summe / (a.tage / 7))],
    ]));
    if (a.mit) inhalt.push(saeulen(s, verlauf(z.daten, s, von, bis)));
  } else if (wertet(s)) {
    // Die Teile heißen, wie sie in der Tabelle stehen: bei Ja/Nein »ja« und
    // »nein«, bei einer Auswahl mit einem einzigen roten Wort dieses Wort.
    const gut = s.art === 'janein' ? s.gut : 'gut';
    const nicht = s.art === 'janein' ? (s.gut === 'ja' ? 'nein' : 'ja') : (s.rot.length === 1 ? s.rot[0] : 'nicht gut');
    // Die längste Serie gilt für den gewählten Zeitraum — »die längste des
    // Jahres 2025« —, die laufende nur, wenn der Zeitraum bis heute reicht.
    const lauf = serien(z.daten, s, heute, von, bis);
    inhalt.push(geteilt([
      { klasse: 't-gruen', name: gut, anzahl: a.gruen },
      { klasse: 't-rot', name: nicht, anzahl: a.rot },
      { klasse: 't-offen', name: 'offen', anzahl: offen },
    ]));
    inhalt.push(kacheln([
      bis === heute && tageKachel('Serie jetzt', lauf.aktuell),
      tageKachel('Längste Serie', lauf.laengste),
      a.mit ? ['Anteil grün', String(Math.round((a.gruen / a.mit) * 100)), '%'] : ['Anteil grün', '–'],
    ]));
  } else if (s.art === 'janein') {
    inhalt.push(geteilt([
      { klasse: 't-eins', name: 'ja', anzahl: a.ja },
      { klasse: 't-zwei', name: 'nein', anzahl: a.nein },
      { klasse: 't-offen', name: 'offen', anzahl: offen },
    ]));
  }
  if (s.art === 'auswahl' && a.werte.length) inhalt.push(rangliste(a.werte));

  return h('section', { class: 'abschnitt' },
    h('div', { class: 'block-kopf' },
      h('h2', {}, s.titel),
      s.art !== 'zaehler' && h('span', { class: 'leise' }, `${a.mit} von ${mehrzahl(a.tage, 'Tag', 'Tagen')} eingetragen`)),
    a.mit === 0 ? h('p', { class: 'leise' }, 'Keine Einträge in diesem Zeitraum.') : inhalt);
}

function ansichtStatistik(heute) {
  const spalten = z.daten.spalten;
  const { von, bis } = zeitraum(z.daten, heute, z.zeitraum, z.jahr);
  const tage = tageZwischen(von, bis) + 1;
  const dasJahr = Number(von.slice(0, 4));
  return h('main', { class: 'rahmen seite' },
    h('div', { class: 'block-kopf' },
      h('h1', {}, 'Statistik'),
      BEISPIEL && h('span', { class: 'probe' }, 'Beispiel')),
    // Ein Filter über allem, was er betrifft: jeder Abschnitt rechnet über
    // denselben Zeitraum, so passen die Zahlen zueinander.
    h('div', { class: 'wahl vier', role: 'group', 'aria-label': 'Zeitraum' },
      Object.entries(ZEITRAUM).map(([art, name]) => h('button', {
        type: 'button', class: z.zeitraum === art ? 'gewaehlt' : '', 'aria-pressed': String(z.zeitraum === art),
        onclick: () => { z.zeitraum = art; z.gewaehlt = {}; zeichne(); },
      }, name))),
    // Bei »Jahr«: welches. Jedes Jahr seit dem ersten Eintrag, das neueste
    // zuerst — das laufende ist das, was man meistens will.
    z.zeitraum === 'jahr' && h('div', { class: 'chips klein', role: 'group', 'aria-label': 'Jahr' },
      jahre(z.daten, heute).map((j) => h('button', {
        type: 'button', class: j === dasJahr ? 'chip gewaehlt' : 'chip', 'aria-pressed': String(j === dasJahr),
        onclick: () => { z.jahr = j; z.gewaehlt = {}; zeichne(); },
      }, String(j)))),
    h('p', { class: 'leise' }, bis === heute
      ? `${tagGanz(von)} bis heute · ${mehrzahl(tage, 'Tag', 'Tage')}. Vorgemerktes zählt nicht mit.`
      : `${tagGanz(von)} bis ${tagGanz(bis)} · ${mehrzahl(tage, 'Tag', 'Tage')}.`),
    spalten.length
      ? spalten.map((s) => abschnittStatistik(s, von, bis, heute))
      : h('p', { class: 'einstieg' }, 'Hier steht die Auswertung, sobald es Spalten gibt. Lege sie in den Einstellungen an.'));
}

// ---------------------------------------------------------------- Rahmen

// Die Reiterleiste unten. Sie fehlt nur, solange ein Formular oder das
// Einlesen offen ist: dort gibt es genau zwei Wege hinaus, weiter und zurück.
function reiter() {
  const eintrag = (ansicht, name) => h('button', {
    type: 'button', class: z.ansicht === ansicht ? 'aktiv' : '', 'aria-current': z.ansicht === ansicht ? 'page' : null,
    onclick: () => geheZu(ansicht),
  }, h('span', { html: BILD[ansicht === 'mehr' ? 'einstellungen' : ansicht], 'aria-hidden': 'true' }), name);
  return h('nav', { class: 'reiter', 'aria-label': 'Ansichten' },
    h('div', {}, eintrag('tabelle', 'Tabelle'), eintrag('statistik', 'Statistik'), eintrag('mehr', 'Einstellungen')));
}

function zeichne() {
  const heute = heuteKey();
  z.gezeichnetAm = heute;
  let inhalt;
  if (z.formular) inhalt = ansichtFormular();
  else if (z.liste) inhalt = z.liste.tabelle ? ansichtListeZuordnung() : ansichtListeText();
  else if (z.ansicht === 'mehr') inhalt = ansichtMehr();
  else if (z.ansicht === 'statistik') inhalt = ansichtStatistik(heute);
  else inhalt = ansichtTabelle();
  // Gefiltert: replaceChildren schriebe ein nacktes false als Text auf die Seite.
  wurzel.replaceChildren(...[inhalt, !z.formular && !z.liste && reiter()].filter(Boolean));
  // Die Zeilen der Tabelle kommen erst jetzt, wo sie in der Seite hängt.
  richteTafelEin(heute);
  merkeMonat();
  // Den Namen nur beim Öffnen des Formulars anspringen. Bei jedem
  // Neuzeichnen spränge sonst mitten im Ausfüllen die Tastatur wieder auf.
  wurzel.querySelector('[data-fokus]')?.focus();
  if (z.formular) z.formular.fokus = false;
}

// Höchstens einmal je Bild: das Rollen feuert weit öfter, als gezeichnet wird.
let wartet = false;
window.addEventListener('scroll', () => {
  if (wartet || z.ansicht !== 'tabelle') return;
  wartet = true;
  requestAnimationFrame(() => { wartet = false; beimRollen(); });
}, { passive: true });

// Wer die App abends offen lässt und morgens wieder aufnimmt, soll den neuen
// Tag in der Mitte sehen. Nur bei Tageswechsel — sonst spränge die Tabelle
// jedes Mal zurück, wenn man kurz in eine andere App schaut.
document.addEventListener('visibilitychange', () => {
  if (document.hidden || z.ansicht !== 'tabelle' || z.gezeichnetAm === heuteKey()) return;
  if (document.querySelector('dialog[open]')) return;
  zeichne();
  zeigeHeute(false);
});

// Die App stellt sich beim Öffnen selbst auf heute. Der Browser soll nicht
// hinterher an die Stelle zurückrollen, an der die Seite vor einem Neuladen
// stand — sonst stünde dort, wo eben noch heute war, nur leerer Raum.
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';

// Bittet den Browser, den Speicher nicht von sich aus zu räumen. Mehr als
// eine Bitte ist es nicht; die Sicherung bleibt der eigentliche Schutz.
if (!BEISPIEL) navigator.storage?.persist?.().catch(() => {});

zeichne();
zeigeHeute(false);
