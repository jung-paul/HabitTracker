// Strichliste — Beispieldaten.
//
// Für die Entwicklung und zum Herzeigen: index.html?beispiel öffnet die App
// mit fünf erfundenen Spalten und zehn erfundenen Wochen, ohne den echten
// Speicher anzufassen. So lässt sich am Aussehen arbeiten, ohne die eigenen
// Einträge zu riskieren oder erst wochenlang welche zu sammeln.
//
// Die Spalten hier sind ein Muster für alle drei Arten — was jemand wirklich
// festhält, steht nicht im Code, sondern nur auf seinem Gerät.

import { VERSION, tagPlus, tagDatum } from './logik.js';

// Fester Startwert statt Math.random(): dieselben Daten bei jedem Aufruf,
// damit zwei Bildschirmfotos vergleichbar bleiben.
function zufall(saat) {
  let s = saat;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296; // Numerical Recipes, LCG
    return s / 4294967296;
  };
}

export function beispielDaten(heute) {
  const wuerfel = zufall(11);
  const spalten = [
    { id: 'ort', titel: 'Ort', art: 'auswahl', vorschlaege: [] },
    // Zwei Spalten mit Farben, damit das Beispiel sie zeigt: bei Sport ist
    // jeder Eintrag grün außer »nein«, beim Lesen ist »ja« die gute Antwort.
    { id: 'sport', titel: 'Sport', art: 'auswahl', vorschlaege: ['Laufen', 'Gym'], farbig: true, rot: ['nein'] },
    { id: 'lesen', titel: 'Lesen', art: 'janein', gut: 'ja' },
    { id: 'kaffee', titel: 'Kaffee', art: 'zaehler' },
    { id: 'obst', titel: 'Obst', art: 'zaehler' },
  ];
  const tage = {};
  const setze = (tag, id, wert) => {
    if (wert !== undefined) (tage[tag] ??= {})[id] = wert;
  };

  for (let i = -70; i <= -1; i += 1) {
    const tag = tagPlus(heute, i);
    const wt = tagDatum(tag).getDay(); // 0 = Sonntag
    const wochenende = wt === 0 || wt === 6;
    const woche = Math.floor((i + 70) / 7);
    // Eine Reise und zwei Wochenenden auswärts, sonst zu Hause.
    const aufReise = i >= -37 && i <= -33;
    const ort = aufReise ? 'Lissabon' : wochenende && (woche === 2 || woche === 7) ? 'Hamburg' : 'Mainz';
    setze(tag, 'ort', ort);

    let sport;
    if ((wt === 2 || wt === 4) && wuerfel() < 0.8) sport = 'Laufen';
    else if ((wt === 1 || wt === 5) && wuerfel() < 0.65 && !aufReise) sport = 'Gym';
    else if (wt === 0 && wuerfel() < 0.35) sport = 'Rad';
    // An manchen Ruhetagen steht ausdrücklich »nein« da, an anderen nichts.
    else if (!aufReise && wuerfel() < 0.4) sport = 'nein';
    setze(tag, 'sport', sport);

    // Nicht jeder Tag ist ausgefüllt — so sieht eine echte Tabelle aus.
    if (wuerfel() < 0.9) setze(tag, 'lesen', wuerfel() < (wochenende ? 0.7 : 0.25));
    if (wuerfel() < 0.6) setze(tag, 'kaffee', wuerfel() < 0.6 ? 2 : 1);
    if (wuerfel() < 0.3) setze(tag, 'obst', wuerfel() < 0.85 ? 1 : 2);
  }

  // Ein Tag mit zwei Dingen, damit das Beispiel zeigt, wie das aussieht und
  // wie die Statistik es zählt.
  setze(tagPlus(heute, -9), 'sport', 'Laufen + Gym');

  // Heute: ein angefangener Tag.
  setze(heute, 'ort', 'Mainz');
  setze(heute, 'sport', 'Laufen');

  // Die Zukunft ist zum Vormerken da: das nächste Wochenende auswärts.
  for (let i = 1; i <= 8; i += 1) {
    const tag = tagPlus(heute, i);
    if (tagDatum(tag).getDay() === 6) {
      setze(tag, 'ort', 'Hamburg');
      setze(tagPlus(tag, 1), 'ort', 'Hamburg');
      break;
    }
  }

  return { version: VERSION, spalten, tage };
}
