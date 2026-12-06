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

// ---------------------------------------------------------------- Tabellenmaße
//
// Die Tabelle soll sich über Jahre durchrollen lassen. Alle Zeilen auf
// einmal aufzubauen dauerte dafür zu lange (gemessen: bei fünf Jahren zwei
// Sekunden auf einem langsamen Gerät). Deshalb stehen immer nur die Zeilen
// um den sichtbaren Ausschnitt wirklich da; darüber und darunter ist leerer
// Raum in genau der Höhe, die die fehlenden Zeilen hätten.
//
// Dafür muss sich ausrechnen lassen, wo eine Zeile stünde, ohne dass sie
// dasteht. Das geht, weil es nur zwei Zeilenhöhen gibt: die eines Tages (hT)
// und die einer Monatszeile (hM). Eine Monatszeile steht vor dem ersten Tag
// der Tabelle und vor jedem Monatsersten.

// Wie viele Monatszeilen bis einschließlich Tag nr stehen (nr 0 = erster Tag).
export function monatszeilenBis(von, nr) {
  const a = tagDatum(von);
  const b = tagDatum(tagPlus(von, nr));
  return (b.getFullYear() - a.getFullYear()) * 12 + b.getMonth() - a.getMonth() + 1;
}

// Oberkante der Zeile von Tag nr, gemessen vom Anfang der Tabelle.
export function zeilenlage(von, nr, hT, hM) {
  return nr * hT + monatszeilenBis(von, nr) * hM;
}

// Welcher Tag steht auf der Höhe y? Der letzte, dessen Zeile dort oder
// darüber beginnt — auf einer Monatszeile also der Tag davor. Bleibt immer
// in der Tabelle (0 … tage − 1).
export function tagAufHoehe(von, tage, y, hT, hM) {
  let unten = 0;
  let oben = tage - 1;
  while (unten < oben) {
    const mitte = Math.ceil((unten + oben) / 2);
    if (zeilenlage(von, mitte, hT, hM) <= y) unten = mitte;
    else oben = mitte - 1;
  }
  return unten;
}

// Welche Tage gezeichnet werden, wenn die Tage oben … unten zu sehen sind:
// der Ausschnitt, ein Puffer davor und dahinter, und dann auf ganze Monate
// gedehnt. Ganze Monate, damit das Gezeichnete immer mit einer Monatszeile
// beginnt — so ist die Höhe des leeren Raums davor einfach die Lage dieser
// Monatszeile.
export function fensterUm(von, tage, oben, unten, puffer) {
  const a0 = Math.max(0, oben - puffer);
  const b0 = Math.min(tage - 1, unten + puffer);
  const erster = tagDatum(tagPlus(von, a0));
  const letzter = tagDatum(tagPlus(von, b0));
  const monatsende = new Date(letzter.getFullYear(), letzter.getMonth() + 1, 0).getDate();
  return {
    a: Math.max(0, a0 - (erster.getDate() - 1)),
    b: Math.min(tage - 1, b0 + (monatsende - letzter.getDate())),
  };
}

// ---------------------------------------------------------------- Zellen

const klein = (text) => text.toLocaleLowerCase('de');
const glatt = (text, laenge) => String(text ?? '').replace(/\s+/g, ' ').trim().slice(0, laenge);

// Mehrere Dinge an einem Tag stehen in einer Auswahl mit »+« verbunden:
// »Laufen + Gym«. Gespeichert bleibt das eine Zeichenkette, wie man sie auch
// in eine Tabelle schriebe — so ändert sich an Sicherungen nichts, und eine
// eingelesene Liste, die es schon so hält, passt ohne Umbau. Wo es auf die
// einzelnen Dinge ankommt (Vorschläge, Farben, Statistik), wird hier geteilt.
//
// teile() gibt die Dinge einzeln zurück: gestutzt, ohne Leeres, ohne
// Doppelte (Groß und klein ist dasselbe). Höchstens fünf — mehr ist kein
// Tageseintrag mehr, sondern ein Versehen.
const TEILE_HOECHSTENS = 5;

export function teile(wert) {
  if (typeof wert !== 'string') return [];
  const liste = [];
  for (const roh of wert.split('+')) {
    const teil = glatt(roh, LAENGE);
    if (teil && !liste.some((t) => klein(t) === klein(teil))) liste.push(teil);
  }
  return liste.slice(0, TEILE_HOECHSTENS);
}

export const verbinde = (liste) => liste.join(' + ');

// Bringt einen Wert in die Form seiner Spaltenart. undefined heißt »leer«.
export function saeubere(art, wert) {
  // Immer dieselbe Schreibweise: aus »Laufen+Gym« wird »Laufen + Gym«.
  if (art === 'auswahl') return verbinde(teile(String(wert ?? ''))) || undefined;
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

// Ein Tipp auf eine Ja/Nein-Zelle geht reihum: leer, die erste Antwort, die
// zweite, wieder leer. Zuerst kommt die gute — der Eintrag, den man an den
// meisten Tagen machen will, soll einen Tipp kosten, nicht zwei. Ist »nein«
// die gute Antwort (gut: 'nein'), heißt das leer → nein → ja → leer.
// Sonst, auch ohne Farbeinstellung, leer → ja → nein → leer.
export function naechstesJaNein(wert, gut) {
  const erste = gut !== 'nein';
  if (wert === undefined) return erste;
  return wert === erste ? !erste : undefined;
}

// ---------------------------------------------------------------- Vorschläge

// Aus »Laufen, Gym,  gym« wird ['Laufen', 'Gym']: am Komma getrennt,
// gestutzt, ohne Doppelte. Auch am »+« wird getrennt: ein Vorschlag ist
// immer ein einzelnes Ding, nie eine Verbindung.
export function leseVorschlaege(text) {
  const liste = [];
  for (const roh of String(text ?? '').split(/[,+]/)) {
    const wort = glatt(roh, LAENGE);
    if (wort && !liste.some((v) => klein(v) === klein(wort))) liste.push(wort);
  }
  return liste.slice(0, VORSCHLAEGE);
}

// Was eine Auswahl anbietet: alles, was in dieser Spalte je eingetragen
// wurde — das ist das »Lernen« —, dahinter die festen Vorschläge der Spalte,
// soweit noch unbenutzt. Angeboten werden die einzelnen Dinge: aus einem Tag
// mit »Laufen + Gym« lernt die Auswahl »Laufen« und »Gym«, nicht die
// Verbindung.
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
    for (const wert of teile(daten.tage[tag][id])) {
      const k = klein(wert);
      const e = gelernt.get(k) ?? { wert, frisch: 0, zuletzt: tag };
      e.wert = wert; // die jüngste Schreibweise gilt
      e.zuletzt = tag;
      if (tag > grenze) e.frisch += 1;
      gelernt.set(k, e);
    }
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
// Sonst stünden beide als getrennte Vorschläge nebeneinander. Bei mehreren
// Dingen (»laufen + GYM«) gilt das für jedes einzeln.
export function angleichen(text, liste) {
  return verbinde(teile(String(text ?? '')).map((t) => liste.find((v) => klein(v) === klein(t)) ?? t));
}

// ---------------------------------------------------------------- Farben

// Welche Farbe eine Zelle bekommt: 'gruen', 'rot' oder null (keine).
// Grün und Rot heißen »gut« und »nicht gut« — was davon was ist, stellt man
// je Spalte ein, denn dasselbe »nein« ist in einer Spalte die gute Nachricht
// und in der anderen die schlechte:
//   Ja / Nein — gut: 'ja' oder 'nein'. Die gute Antwort grün, die andere rot.
//               Ohne Angabe keine Farbe.
//   Auswahl   — farbig: alles grün, außer den Wörtern in rot.
//               Ohne farbig keine Farbe. Stehen mehrere Dinge da, ist der
//               Tag nur rot, wenn alle rot sind: »nein« ist rot, aber wer
//               irgendetwas gemacht hat, hat etwas gemacht.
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
  const dinge = teile(String(wert));
  if (!dinge.length) return null;
  const istRot = (ding) => (s.rot ?? []).some((w) => klein(w) === klein(ding));
  return dinge.every(istRot) ? 'rot' : 'gruen';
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

// ---------------------------------------------------------------- Statistik

// Die vier Zeiträume der Auswertung. Keiner reicht über heute hinaus: was
// für die Zukunft vorgemerkt ist, ist noch nicht geschehen und zählt nicht.
//   wochen — die letzten 28 Tage (vier volle Wochen, jeder Wochentag gleich oft)
//   monate — zwölf Kalendermonate, der laufende eingeschlossen
//   jahr   — ein Kalenderjahr, vom 1.1. bis zum 31.12.; das laufende bis heute
//   alles  — ab dem ersten Eintrag
// »monate« und »jahr« sind nicht dasselbe: im März sind die letzten zwölf
// Monate fast alles vom Vorjahr, das laufende Jahr erst ein Viertel.
export const ZEITRAEUME = ['wochen', 'monate', 'jahr', 'alles'];

export function zeitraum(daten, heute, art, jahr) {
  if (art === 'wochen') return { von: tagPlus(heute, -27), bis: heute };
  const d = tagDatum(heute);
  if (art === 'monate') {
    return { von: tagKey(new Date(d.getFullYear(), d.getMonth() - 11, 1, 12)), bis: heute };
  }
  if (art === 'jahr') {
    // Ohne Angabe, oder mit einem Jahr, das noch nicht begonnen hat: das laufende.
    const j = Number.isInteger(jahr) && jahr <= d.getFullYear() ? jahr : d.getFullYear();
    const silvester = `${j}-12-31`;
    return { von: `${j}-01-01`, bis: silvester < heute ? silvester : heute };
  }
  const erster = ersterTag(daten);
  return { von: erster && erster < heute ? erster : heute, bis: heute };
}

// Die Jahre, die sich auswerten lassen: vom Jahr des ersten Eintrags bis zum
// laufenden, das neueste zuerst. Auch Jahre ohne Einträge dazwischen — ein
// leeres Jahr ist auch eine Auskunft.
export function jahre(daten, heute) {
  const dieses = Number(heute.slice(0, 4));
  const erster = ersterTag(daten);
  const erstes = erster && erster < heute ? Number(erster.slice(0, 4)) : dieses;
  const liste = [];
  for (let j = dieses; j >= erstes; j -= 1) liste.push(j);
  return liste;
}

// Ob Grün und Rot in dieser Spalte »gut« und »nicht gut« bedeuten. Nur dann
// hat es Sinn, gute Tage zu zählen und Serien zu bilden. Beim Zähler ist die
// Farbe bloß die Farbe der Zahl: eine Zahl ist nicht gut oder schlecht,
// sie ist eine Menge.
export function wertet(s) {
  if (s.art === 'janein') return !!s.gut;
  return s.art === 'auswahl' && !!s.farbig;
}

// Was eine Spalte in einem Zeitraum hergibt. Für jede Art:
//   tage — Tage im Zeitraum, mit — davon mit Eintrag,
//   gruen, rot — Tage in dieser Farbe (beide 0, wenn die Spalte nicht wertet)
// dazu je nach Art: werte (Auswahl: an wie vielen Tagen was dastand,
// häufigstes zuerst — bei mehreren Dingen an einem Tag jedes für sich),
// ja und nein (Ja/Nein), summe (Zähler).
export function auswertung(daten, s, von, bis) {
  const a = { tage: 0, mit: 0, gruen: 0, rot: 0 };
  if (s.art === 'janein') Object.assign(a, { ja: 0, nein: 0 });
  if (s.art === 'zaehler') a.summe = 0;
  const zaehlung = new Map();
  const bewertet = wertet(s);
  for (const tag of tageReihe(von, bis)) {
    a.tage += 1;
    const wert = feld(daten, tag, s.id);
    if (wert === undefined) continue;
    a.mit += 1;
    if (bewertet) a[farbeVon(s, wert)] += 1;
    if (s.art === 'janein') a[wert ? 'ja' : 'nein'] += 1;
    else if (s.art === 'zaehler') a.summe += wert;
    else {
      // Jedes Ding zählt für sich: ein Tag mit »Laufen + Gym« ist ein Tag
      // Laufen und ein Tag Gym. Die Zahlen der Rangliste ergeben deshalb
      // zusammen mehr als die Tage mit Eintrag. Groß und klein ist derselbe
      // Eintrag, wie bei den Vorschlägen.
      for (const ding of teile(wert)) {
        const e = zaehlung.get(klein(ding)) ?? { wert: ding, anzahl: 0 };
        e.wert = ding;
        e.anzahl += 1;
        zaehlung.set(klein(ding), e);
      }
    }
  }
  if (s.art === 'auswahl') {
    a.werte = [...zaehlung.values()].sort((x, y) => y.anzahl - x.anzahl || x.wert.localeCompare(y.wert, 'de'));
  }
  return a;
}

// Serien guter Tage, für Spalten, die werten: wie viele Tage in Folge grün.
//   aktuell  — die Serie, die bis heute reicht. Ein heute noch leerer Tag
//              bricht sie nicht (wer abends einträgt, soll morgens nicht 0
//              lesen) — ein roter Eintrag heute schon.
//   laengste — die längste im Zeitraum von … bis; ohne Angabe überhaupt,
//              bis heute. Eine Serie, die über den Rand des Zeitraums
//              hinausläuft, zählt nur mit den Tagen darin: die längste Serie
//              *des Jahres* kann nicht länger sein als das Jahr.
// Ein Tag ohne Eintrag unterbricht: was nicht dasteht, ist nicht belegt.
export function serien(daten, s, heute, von = null, bis = heute) {
  const gut = (tag) => farbeVon(s, feld(daten, tag, s.id)) === 'gruen';
  let tag = feld(daten, heute, s.id) === undefined ? tagPlus(heute, -1) : heute;
  let aktuell = 0;
  while (gut(tag)) {
    aktuell += 1;
    tag = tagPlus(tag, -1);
  }
  let laengste = 0;
  let lauf = 0;
  let vorher = null;
  const ende = bis < heute ? bis : heute;
  for (const t of Object.keys(daten.tage).sort()) {
    if (t > ende) break;
    if ((von && t < von) || !gut(t)) continue;
    lauf = vorher && tagPlus(vorher, 1) === t ? lauf + 1 : 1;
    if (lauf > laengste) laengste = lauf;
    vorher = t;
  }
  return { aktuell, laengste };
}

// Der Verlauf eines Zählers: der Zeitraum in Stücke geteilt, je Stück die
// Summe. Die Stückgröße richtet sich nach der Länge — so viele Stücke, dass
// sie als Säulen nebeneinander auf ein iPhone passen:
//   bis 31 Tage einzelne Tage, bis gut zwei Jahre (750 Tage) Kalendermonate,
//   darüber Kalenderjahre.
export function verlauf(daten, s, von, bis) {
  const laenge = tageZwischen(von, bis) + 1;
  const schritt = laenge <= 31 ? 'tag' : laenge <= 750 ? 'monat' : 'jahr';
  const kuerze = { tag: 10, monat: 7, jahr: 4 }[schritt]; // JJJJ-MM-TT, JJJJ-MM, JJJJ
  const stuecke = [];
  for (const tag of tageReihe(von, bis)) {
    let stueck = stuecke[stuecke.length - 1];
    if (!stueck || stueck.von.slice(0, kuerze) !== tag.slice(0, kuerze)) {
      stueck = { von: tag, bis: tag, summe: 0 };
      stuecke.push(stueck);
    }
    stueck.bis = tag;
    const wert = feld(daten, tag, s.id);
    if (typeof wert === 'number') stueck.summe += wert;
  }
  return { schritt, stuecke };
}

// ---------------------------------------------------------------- Liste einlesen
//
// Wer schon eine Tabelle führt (Excel, Numbers, Google Sheets), kopiert sie
// dort und fügt sie in der App als Text ein. Hier wird der Text zerlegt, den
// Spalten der App zugeordnet und Zelle für Zelle gedeutet. Alles in drei
// getrennten Schritten — lesen, planen, ausführen —, damit die App vor dem
// Übernehmen zeigen kann, was sie verstanden hat und was nicht.

// TT.MM.JJ, TT.MM.JJJJ oder JJJJ-MM-TT. Zweistellige Jahre gelten als 20xx:
// eine Liste über Gewohnheiten reicht nicht ins vorige Jahrhundert zurück.
export function liesDatum(text) {
  const t = String(text ?? '').trim();
  const zwei = (x) => String(x).padStart(2, '0');
  let m = /^(\d{1,2})\.(\d{1,2})\.(\d{2}|\d{4})$/.exec(t);
  let tag = null;
  if (m) tag = `${m[3].length === 2 ? `20${m[3]}` : m[3]}-${zwei(m[2])}-${zwei(m[1])}`;
  m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(t);
  if (m) tag = `${m[1]}-${zwei(m[2])}-${zwei(m[3])}`;
  return tag && istTag(tag) ? tag : null;
}

// Zerlegt eingefügten Text in Zeilen und Zellen und findet, was sich ohne
// Rückfrage finden lässt: das Trennzeichen, die Spalte mit dem Datum, die
// Kopfzeile.
//   spalten — je Spalte ihr Name (aus der Kopfzeile, sonst »Spalte 3«) und
//             bis zu drei verschiedene Werte als Probe
//   zeilen  — die Zeilen ohne Kopfzeile, alle gleich lang
//   datum   — Nummer der Spalte mit den meisten lesbaren Daten, sonst -1
//   kopf    — ob die erste Zeile eine Kopfzeile war
export function leseTabelle(text) {
  const roh = String(text ?? '').replace(/\r\n?/g, '\n');
  // Aus einer Tabellenkalkulation kopiert kommt Text mit Tabulatoren. Fehlen
  // sie, ist es eine CSV-Datei: in Deutschland mit Semikolon, sonst mit Komma.
  const trenner = roh.includes('\t') ? '\t' : roh.split(';').length > roh.split(',').length ? ';' : ',';

  const alle = [];
  let zeile = [];
  let zelle = '';
  let inAnfuehrung = false;
  for (let i = 0; i < roh.length; i += 1) {
    const c = roh[i];
    if (inAnfuehrung) {
      // In Anführungszeichen darf alles stehen, auch das Trennzeichen und
      // ein Zeilenumbruch; ein doppeltes Anführungszeichen meint eines.
      if (c !== '"') zelle += c;
      else if (roh[i + 1] === '"') { zelle += '"'; i += 1; } else inAnfuehrung = false;
    } else if (c === '"' && zelle === '') inAnfuehrung = true;
    else if (c === trenner) { zeile.push(zelle); zelle = ''; }
    else if (c === '\n') { zeile.push(zelle); alle.push(zeile); zeile = []; zelle = ''; }
    else zelle += c;
  }
  zeile.push(zelle);
  alle.push(zeile);

  const gefuellt = alle
    .map((z) => z.map((x) => x.replace(/\s+/g, ' ').trim()))
    .filter((z) => z.some((x) => x !== ''));
  const breite = Math.max(0, ...gefuellt.map((z) => z.length));
  // Fehlende Zellen am Zeilenende auffüllen: beim Kopieren fallen leere
  // Zellen hinten weg.
  for (const z of gefuellt) while (z.length < breite) z.push('');

  let datum = -1;
  let meiste = 0;
  for (let s = 0; s < breite; s += 1) {
    const n = gefuellt.filter((z) => liesDatum(z[s])).length;
    if (n > meiste) { meiste = n; datum = s; }
  }
  // Kopfzeile ist die erste Zeile, wenn dort, wo sonst das Datum steht,
  // keines steht (»Wann?« statt »01.01.26«).
  const kopf = gefuellt.length > 0 && datum >= 0 && !liesDatum(gefuellt[0][datum]);
  const zeilen = kopf ? gefuellt.slice(1) : gefuellt;
  const spalten = [];
  for (let s = 0; s < breite; s += 1) {
    const proben = [];
    for (const z of zeilen) {
      if (z[s] !== '' && !proben.includes(z[s])) proben.push(z[s]);
      if (proben.length === 3) break;
    }
    spalten.push({ name: (kopf && gefuellt[0][s]) || `Spalte ${s + 1}`, proben });
  }
  return { spalten, zeilen, datum, kopf };
}

const JA = ['ja', 'j', 'x', '✓', '✔', '1', 'true', 'yes', 'y', 'wahr'];
const NEIN = ['nein', 'n', '0', 'false', 'no', '-', '–', 'falsch'];
const WOCHENTAGE = ['montag', 'dienstag', 'mittwoch', 'donnerstag', 'freitag', 'samstag', 'sonnabend', 'sonntag',
  'mo', 'di', 'mi', 'do', 'fr', 'sa', 'so'];

// Deutet den Text einer Zelle für eine Spaltenart. Drei Ausgänge:
//   ein Wert — verstanden; undefined — die Zelle ist leer;
//   null — da steht etwas, das sich nicht deuten lässt.
// Der Unterschied zwischen den letzten beiden ist der Sinn der Sache: was
// nicht verstanden wurde, soll die App melden statt verschlucken.
export function deuteWert(art, text) {
  const t = String(text ?? '').trim();
  if (t === '') return undefined;
  const k = klein(t);
  if (art === 'auswahl') return saeubere('auswahl', t);
  if (art === 'janein') {
    if (JA.includes(k)) return true;
    return NEIN.includes(k) ? false : null;
  }
  // Zähler. Ein Kreuz ist ein Strich auf der Strichliste: X zählt 1, XX 2.
  if (/^x+$/.test(k)) return Math.min(k.length, HOECHSTENS);
  if (k === '✓' || k === '✔' || k === 'ja' || k === 'j') return 1;
  // »Nein«, »0« oder ein Strich: nichts gezählt, also leer.
  if (NEIN.includes(k)) return undefined;
  const zahl = Number(k.replace(',', '.'));
  return Number.isInteger(zahl) && zahl >= 1 ? Math.min(zahl, HOECHSTENS) : null;
}

// Für den Vergleich von Spaltennamen: »Sport?« und »sport«, »Kaffee?« und
// »Kaff.« sollen zusammenfinden.
const kern = (name) => klein(name).replace(/[^a-zäöüß0-9]/g, '');

// Welcher Art die Werte einer eingefügten Spalte sind, soweit erkennbar.
function artDerWerte(werte) {
  if (!werte.length) return null;
  if (werte.every((w) => WOCHENTAGE.includes(klein(w).replace(/\.$/, '')))) return 'wochentag';
  if (werte.every((w) => deuteWert('janein', w) !== null)) return 'janein';
  if (werte.every((w) => deuteWert('zaehler', w) !== null)) return 'zaehler';
  return 'auswahl';
}

// Schlägt vor, welche eingefügte Spalte in welche Spalte der App gehört.
// Je eingefügter Spalte: 'datum', die Kennung einer Spalte der App oder
// null (nicht übernehmen). Nur ein Vorschlag — die App zeigt ihn zum
// Bestätigen und Ändern.
//
// Erst nach dem Namen (gleich, oder der eine beginnt mit dem anderen, ab
// drei Buchstaben). Was dann übrig ist, nach der Art der Werte — aber nur,
// wenn es eindeutig ist: genau eine Textspalte übrig und genau eine Auswahl
// frei. Eine Spalte voller Wochentage gehört nirgends hin; der Wochentag
// ergibt sich aus dem Datum.
export function rateZuordnung(daten, tabelle) {
  const zuordnung = tabelle.spalten.map((_, s) => (s === tabelle.datum ? 'datum' : null));
  const frei = () => daten.spalten.filter((sp) => !zuordnung.includes(sp.id));
  tabelle.spalten.forEach((quelle, s) => {
    if (zuordnung[s]) return;
    const q = kern(quelle.name);
    const treffer = frei().find((sp) => {
      const z = kern(sp.titel);
      return q === z || (Math.min(q.length, z.length) >= 3 && (q.startsWith(z) || z.startsWith(q)));
    });
    if (treffer) zuordnung[s] = treffer.id;
  });
  const arten = tabelle.spalten.map((_, s) => (zuordnung[s] ? null
    : artDerWerte(tabelle.zeilen.map((z) => z[s]).filter((w) => w !== ''))));
  for (const art of ARTEN) {
    const quellen = arten.map((a, s) => (a === art ? s : -1)).filter((s) => s >= 0);
    const ziele = frei().filter((sp) => sp.art === art);
    if (quellen.length === 1 && ziele.length === 1) zuordnung[quellen[0]] = ziele[0].id;
  }
  return zuordnung;
}

// Rechnet aus, was das Einlesen täte, ohne etwas zu ändern.
//   tage     — die gedeuteten Einträge: { tag: { spaltenId: wert } }
//   zeilen   — Zeilen mit lesbarem Datum; ohneDatum — Zeilen ohne
//   doppelt  — Tage, die mehrfach vorkommen (die spätere Zeile gilt)
//   je       — Einträge je Spalte der App
//   unklar   — was sich nicht deuten ließ: [{ zeile, spalte, text }]
//   neu, gleich, anders — wie die Einträge zu dem stehen, was schon in der
//              App steht: kommt dazu, steht schon genauso da, steht anders da
//   von, bis — erster und letzter Tag
export function planeEinlesen(daten, tabelle, zuordnung, heute) {
  const plan = {
    tage: {}, zeilen: 0, ohneDatum: 0, doppelt: 0, je: {}, unklar: [],
    neu: 0, gleich: 0, anders: 0, von: null, bis: null,
  };
  const datum = zuordnung.indexOf('datum');
  const ziele = [];
  zuordnung.forEach((id, s) => {
    const sp = id && id !== 'datum' ? spalte(daten, id) : null;
    if (!sp) return;
    // Schreibweisen angleichen: an das, was die App schon kennt, und an das,
    // was weiter oben in der Liste stand. »Nein« und »nein« wären sonst zwei
    // verschiedene Einträge.
    ziele.push({ s, sp, bekannt: sp.art === 'auswahl' ? vorschlaege(daten, sp.id, heute) : [] });
    plan.je[sp.id] = 0;
  });
  if (datum < 0) return plan;

  tabelle.zeilen.forEach((zeile, nr) => {
    const tag = liesDatum(zeile[datum]);
    if (!tag) { plan.ohneDatum += 1; return; }
    plan.zeilen += 1;
    if (plan.tage[tag]) plan.doppelt += 1;
    const amTag = plan.tage[tag] ?? {};
    for (const { s, sp, bekannt } of ziele) {
      let wert = deuteWert(sp.art, zeile[s]);
      if (wert === null) {
        // Zeilennummer wie in der Tabellenkalkulation: ab 1, Kopfzeile mitgezählt.
        plan.unklar.push({ zeile: nr + 1 + (tabelle.kopf ? 1 : 0), spalte: tabelle.spalten[s].name, text: zeile[s] });
        continue;
      }
      if (wert === undefined) continue;
      if (sp.art === 'auswahl') {
        wert = angleichen(wert, bekannt);
        for (const ding of teile(wert)) {
          if (!bekannt.some((b) => klein(b) === klein(ding))) bekannt.push(ding);
        }
      }
      amTag[sp.id] = wert;
    }
    if (Object.keys(amTag).length) plan.tage[tag] = amTag;
    if (!plan.von || tag < plan.von) plan.von = tag;
    if (!plan.bis || tag > plan.bis) plan.bis = tag;
  });

  for (const [tag, amTag] of Object.entries(plan.tage)) {
    for (const [id, wert] of Object.entries(amTag)) {
      plan.je[id] += 1;
      const da = feld(daten, tag, id);
      if (da === undefined) plan.neu += 1;
      else if (da === wert) plan.gleich += 1;
      else plan.anders += 1;
    }
  }
  return plan;
}

// Führt einen Plan aus. Wo in der App schon etwas anderes steht, bleibt es
// stehen — außer mit ueberschreiben. Gibt eine neue Struktur zurück.
export function fuehreEinlesenAus(daten, plan, ueberschreiben = false) {
  const tage = { ...daten.tage };
  for (const [tag, neu] of Object.entries(plan.tage)) {
    const amTag = { ...tage[tag] };
    for (const [id, wert] of Object.entries(neu)) {
      if (amTag[id] === undefined || ueberschreiben) amTag[id] = wert;
    }
    tage[tag] = amTag;
  }
  return { ...daten, tage };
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
