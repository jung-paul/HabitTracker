// Strichliste — Service Worker.
//
// Einzige Aufgabe: die App startet auch ohne Netz. Die Einträge selbst liegen
// nicht hier, sondern im localStorage der Seite; dieser Zwischenspeicher hält
// nur die Dateien der App.
//
// Vorgehen »erst zeigen, dann nachsehen«: jede Datei kommt sofort aus dem
// Zwischenspeicher, und im Hintergrund wird die aktuelle Fassung geholt. Die
// App öffnet dadurch ohne Wartezeit, auch bei schlechtem Empfang. Der Preis:
// eine neue Version erscheint erst beim *zweiten* Öffnen nach dem Hochladen.
//
// Nachgesehen wird *alles auf einmal oder gar nicht*. Die Dateien gehören
// zusammen: ein neues app.js, das aus einem alten logik.js etwas einführt,
// das es dort noch nicht gibt, lädt gar nicht — die App bliebe weiß. Genau
// das konnte passieren, als noch jede Datei einzeln aufgefrischt wurde und
// mittendrin das Netz wegbrach.

// Hochzählen, wenn sich diese Datei ändert: der neue Worker füllt dann einen
// eigenen Speicher und fasst den nicht an, aus dem der alte gerade ausliefert.
const SPEICHER = 'strichliste-2';

const DATEIEN = [
  './',
  './stil.css',
  './app.js',
  './logik.js',
  './beispiel.js',
  './manifest.webmanifest',
  './icon.svg',
  './icon-180.png',
  './icon-192.png',
  './icon-512.png',
];

// So lange nach dem Öffnen wartet das Auffrischen. Bis dahin hat die Seite
// alle ihre Dateien aus dem bisherigen Stand geholt — sonst könnte mitten im
// Laden die Hälfte schon aus dem neuen kommen. Drei Sekunden sind reichlich:
// aus dem Zwischenspeicher lädt die App in einem Bruchteil davon.
const ABWARTEN_MS = 3000;

// Holt jede Datei frisch vom Server. no-cache heißt »beim Server nachfragen«:
// GitHub Pages erlaubt dem Browser sonst zehn Minuten lang, eine alte Fassung
// zu behalten. Wirft, wenn auch nur eine Datei fehlt.
//
// Jede Antwort wird sofort ganz gelesen (blob) und erst dann weitergereicht.
// Aus zwei Gründen: Erst damit ist die Datei wirklich vollständig da, bevor
// irgendetwas geschrieben wird. Und der Browser gibt eine Verbindung erst
// frei, wenn ihre Antwort gelesen ist — über HTTP/1.1 hält er höchstens sechs
// je Server offen. Zehn ungelesene Antworten blockierten sich deshalb selbst:
// die ersten sechs warteten auf die letzten vier und umgekehrt.
async function holeAlle() {
  return Promise.all(DATEIEN.map(async (datei) => {
    const antwort = await fetch(datei, { cache: 'no-cache' });
    if (!antwort.ok) throw new Error(`${datei}: ${antwort.status}`);
    return new Response(await antwort.blob(), { headers: antwort.headers });
  }));
}

// Erst wenn alle Antworten da sind, wird geschrieben.
async function fuelle() {
  const antworten = await holeAlle();
  const speicher = await caches.open(SPEICHER);
  await Promise.all(antworten.map((antwort, i) => speicher.put(DATEIEN[i], antwort)));
}

self.addEventListener('install', (e) => {
  e.waitUntil(
    fuelle()
      // Nicht auf das Schließen aller Fenster warten: auf dem iPhone bleibt
      // eine App vom Home-Bildschirm oft tagelang im Hintergrund offen.
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((namen) => Promise.all(namen.filter((n) => n !== SPEICHER).map((n) => caches.delete(n))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const anfrage = e.request;
  if (anfrage.method !== 'GET' || new URL(anfrage.url).origin !== self.location.origin) return;

  // Ohne Anhängsel: ./?beispiel ist dieselbe Datei wie ./
  const adresse = anfrage.url.split(/[?#]/)[0];

  e.respondWith((async () => {
    const speicher = await caches.open(SPEICHER);
    // Über die Adresse, nicht über die Anfrage selbst: eine Seitenanfrage
    // (mode: navigate) lässt sich nicht mit eigenen Angaben neu stellen.
    return (await speicher.match(adresse)) ?? fetch(adresse);
  })());

  // Einmal je Öffnen der App nachsehen, nicht bei jeder einzelnen Datei.
  if (anfrage.mode === 'navigate') {
    e.waitUntil(
      new Promise((weiter) => { setTimeout(weiter, ABWARTEN_MS); })
        .then(fuelle)
        // Kein Netz oder eine Datei fehlt: der bisherige Stand bleibt ganz.
        .catch(() => {}),
    );
  }
});
