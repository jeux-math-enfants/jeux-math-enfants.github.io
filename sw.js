// Permet de jouer hors ligne une fois l'application installée.
// Avec Internet, on prend toujours la dernière version ; sans Internet, la copie gardée ici.
// Si vous ajoutez un fichier à l'application, ajoutez-le aussi à cette liste.
const CACHE = 'jeux-math';
const FICHIERS = [
  './', 'index.html', 'style.css', 'textes.js', 'parole.js', 'voix-ar.js', 'questions.js', 'dessins.js', 'app.js',
  'manifest.webmanifest', 'icones/icone-192.png', 'icones/icone-512.png',
  'icones/icone-masque-512.png', 'icones/icone-iphone-180.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE)
    .then((cache) => cache.addAll(FICHIERS.map((f) => new Request(f, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  const { request } = e;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const reponse = await fetch(request.url, { cache: 'no-cache' });
      if (reponse.ok) await cache.put(request.url, reponse.clone());
      return reponse;
    } catch (erreur) {
      const copie = await cache.match(request, { ignoreSearch: true })
        || (request.mode === 'navigate' && await cache.match('index.html'));
      if (copie) return copie;
      throw erreur;
    }
  })());
});
