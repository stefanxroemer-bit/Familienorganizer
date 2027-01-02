// Offline-Start: erst Netz (immer neueste Version), sonst der letzte Stand vom Gerät.
// Nur Dateien dieser App. Supabase, Wetter und Römers Küche laufen unverändert am Service Worker vorbei.
const CACHE = "familie-v3-6-1";
const DATEIEN = ["./", "index.html", "lib/supabase.js", "lib/ical.js", "lib/qr.js", "supabase/abgleich.sql", "lib/nunito.woff2", "manifest.webmanifest", "favicon.svg", "icons/apple-touch-icon.png", "icons/icon-192.png",
  ...["papier", "himmel", "huegel-tag", "huegel-abend", "huegel-schnee", "huegel-nacht", "haus-tag", "haus-licht", "sonne", "mond"].map((b) => `bilder/${b}.webp`),
  ...Array.from({ length: 21 }, (_, i) => `bilder/symbole-${String(i + 1).padStart(2, "0")}.webp`)];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(DATEIEN.map((f) => new Request(f, { cache: "no-cache" })))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith("familie-") && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || !u.href.startsWith(self.registration.scope)) return;
  const seite = e.request.mode === "navigate";
  const key = seite ? new URL("index.html", self.registration.scope).href : e.request;
  e.respondWith((async () => {
    const c = await caches.open(CACHE), alt = await c.match(key);
    const netz = fetch(seite ? u.origin + u.pathname : e.request, { cache: "no-cache" }).then(async (r) => { if (r.ok && r.type === "basic") await c.put(key, r.clone()); return r; });
    if (!alt) return netz;
    netz.catch(() => {});
    // schlechtes Netz (Laden, Keller): nach 3 Sekunden den gespeicherten Stand nehmen
    return Promise.race([netz.then((r) => (r.ok ? r : alt)), new Promise((ok) => setTimeout(() => ok(alt), 3000))]).catch(() => alt);
  })());
});
