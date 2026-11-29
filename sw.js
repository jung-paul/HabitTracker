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

// Hochzählen, wenn sich die Dateiliste ändert — der alte Speicher wird dann
// beim Aktivieren gelöscht.
const SPEICHER = 'strichliste-1';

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

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(SPEICHER)
      .then((speicher) => speicher.addAll(DATEIEN))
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
    const alt = await speicher.match(adresse);
    // Über die Adresse, nicht über die Anfrage selbst: eine Seitenanfrage
    // (mode: navigate) lässt sich nicht mit eigenen Angaben neu stellen.
    // no-cache heißt »beim Server nachfragen«: GitHub Pages erlaubt dem
    // Browser sonst zehn Minuten lang, die alte Fassung zu behalten.
    const neu = fetch(adresse, { cache: 'no-cache' }).then(async (antwort) => {
      if (antwort.ok) await speicher.put(adresse, antwort.clone());
      return antwort;
    });
    if (!alt) return neu;
    e.waitUntil(neu.catch(() => {}));
    return alt;
  })());
});
