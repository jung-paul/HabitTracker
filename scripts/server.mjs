// Kleiner Dateiserver für die Entwicklung — `npm start`.
//
// Die App besteht aus Modulen (import …), und die lädt ein Browser nicht von
// file://. Dafür genügen dreißig Zeilen node:http; ein Paket dafür
// nachzuziehen lohnt nicht.
//
// Er lauscht nur auf diesem Rechner (127.0.0.1). Aufs iPhone kommt die App
// über GitHub Pages, siehe README.

import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const WURZEL = fileURLToPath(new URL('..', import.meta.url));
const PORT = Number(process.env.PORT) || 3002;

const ARTEN = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
};

createServer(async (anfrage, antwort) => {
  const pfad = decodeURIComponent(new URL(anfrage.url, 'http://x').pathname);
  const datei = normalize(join(WURZEL, pfad.endsWith('/') ? `${pfad}index.html` : pfad));
  // Nichts oberhalb des Projektordners ausliefern.
  if (!datei.startsWith(WURZEL.endsWith(sep) ? WURZEL : WURZEL + sep)) {
    antwort.writeHead(403).end();
    return;
  }
  try {
    const inhalt = await readFile(datei);
    antwort.writeHead(200, {
      'content-type': ARTEN[extname(datei)] ?? 'application/octet-stream',
      // Beim Entwickeln immer die frische Datei.
      'cache-control': 'no-store',
    }).end(inhalt);
  } catch {
    antwort.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }).end('Nicht gefunden');
  }
}).listen(PORT, '127.0.0.1', () => {
  console.log(`Strichliste läuft auf http://localhost:${PORT}  (mit Beispieldaten: /?beispiel)`);
});
