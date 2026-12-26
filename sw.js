/* ============================================================
   Service worker de Scrabble Live
   Objectif : mise à jour immédiate, et en cas de coupure réseau
   un message clair plutôt qu'une application à moitié affichée.

   Correction importante (3.0.12) : l'application ne sert plus
   jamais une page HTML depuis le cache sans son CSS. Si le
   serveur est injoignable, on affiche une page « Hors ligne »
   complète (styles intégrés) avec un bouton Réessayer, au lieu
   d'une page brute sans mise en forme.

   Stratégies :
   • navigations (HTML) : réseau d'abord ; en cas d'échec, page
     autonome « serveur injoignable » (aucune ressource externe) ;
   • /api/*  : jamais mis en cache (données temps réel) ;
   • css/js  : réseau d'abord, cache en secours ;
   • icônes  : cache d'abord (elles ne changent pas).
   ============================================================ */
const VERSION = "3.0.12";
const SHELL_CACHE = "sl-shell-" + VERSION;
const ASSET_CACHE = "sl-assets-" + VERSION;

const ASSETS = [
  "/css/app.css",
  "/js/qr.js",
  "/js/app.js",
  "/js/ui-spectateur.js",
  "/js/ui-emetteur.js",
  "/js/net.js",
  "/js/pwa.js",
  "/icons/favicon.svg",
  "/icons/icon-192.png",
  "/icons/icon-512.png"
];

/* Page de secours : tout en ligne (styles, script), donc lisible même
   si aucune ressource externe n'est disponible. */
function pageHorsLigne() {
  return `<!doctype html>
<html lang="fr"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Scrabble Live — serveur injoignable</title>
<style>
  :root { color-scheme: dark; }
  body { margin:0; min-height:100vh; display:flex; align-items:center; justify-content:center;
         background:#12263a; color:#fff; font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;
         padding:24px; box-sizing:border-box; }
  .card { max-width:520px; width:100%; background:#1b3550; border:1px solid rgba(255,255,255,.16);
          border-radius:18px; padding:26px 24px; box-shadow:0 20px 50px rgba(0,0,0,.4); }
  h1 { margin:0 0 6px; font-size:22px; letter-spacing:.2px; }
  p { margin:10px 0; line-height:1.5; color:#d6e3ef; font-size:15px; }
  ul { margin:10px 0 0 18px; padding:0; color:#d6e3ef; font-size:14.5px; line-height:1.6; }
  code { background:rgba(255,255,255,.12); padding:1px 6px; border-radius:6px; font-size:13.5px; }
  button { margin-top:20px; width:100%; padding:14px 16px; border:0; border-radius:12px;
           background:#ffd873; color:#12263a; font-weight:800; font-size:16px; cursor:pointer; }
  .note { font-size:13px; color:#9fb6ca; margin-top:14px; }
</style></head>
<body><div class="card">
  <h1>Serveur injoignable</h1>
  <p>L'application n'arrive pas à joindre le serveur de retransmission. Ce n'est pas un problème de votre téléphone.</p>
  <ul>
    <li>Si vous êtes <b>spectateur</b> : attendez quelques secondes et appuyez sur Réessayer.</li>
    <li>Si vous êtes <b>l'émetteur</b> : vérifiez que le tunnel est bien ouvert (Termux affiche
        « ✓ adresse vérifiée »), puis relancez si besoin.</li>
    <li>Sur le téléphone émetteur, l'adresse locale fonctionne toujours :
        <code>http://localhost:3000/emetteur</code></li>
  </ul>
  <button onclick="location.reload()">Réessayer</button>
  <p class="note">Scrabble Live ${VERSION} — page affichée hors connexion.</p>
</div></body></html>`;
}

self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(ASSET_CACHE);
    await Promise.all(ASSETS.map(async url => {
      try { await cache.add(new Request(url, { cache: "reload" })); } catch (e) { /* ressource optionnelle */ }
    }));
    try {
      const shell = await caches.open(SHELL_CACHE);
      await shell.put("/hors-ligne", new Response(pageHorsLigne(), {
        headers: { "Content-Type": "text/html; charset=utf-8" }
      }));
    } catch (e) {}
    self.skipWaiting();
  })());
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys
      .filter(k => k.startsWith("sl-") && k !== SHELL_CACHE && k !== ASSET_CACHE)
      .map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener("message", event => {
  const data = event.data || {};
  if (data.type === "skip-waiting") self.skipWaiting();
  if (data.type === "version") {
    event.source && event.source.postMessage({ type: "version", version: VERSION });
  }
});

function isAsset(url) {
  return /\.(css|js|png|svg|webp|jpg|jpeg|woff2?)$/.test(url.pathname) && !url.pathname.startsWith("/api/");
}

self.addEventListener("fetch", event => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return; // temps réel : on ne touche à rien

  /* Pages : le réseau décide. Hors ligne, on affiche une page autonome. */
  if (req.mode === "navigate") {
    event.respondWith((async () => {
      try {
        return await fetch(req);
      } catch (e) {
        const shell = await caches.open(SHELL_CACHE);
        const secours = await shell.match("/hors-ligne");
        if (secours) return secours;
        return new Response(pageHorsLigne(), {
          headers: { "Content-Type": "text/html; charset=utf-8" }
        });
      }
    })());
    return;
  }

  /* Ressources statiques.
     • css / js : réseau d'abord — une mise à jour est visible au premier
       rechargement ; le cache ne sert qu'en secours (recherché dans les
       deux caches, pour ne jamais rendre une page sans son style) ;
     • icônes et polices : cache d'abord, elles ne changent pas. */
  if (isAsset(url)) {
    const live = /\.(css|js)$/.test(url.pathname);
    event.respondWith((async () => {
      const cachesOuverts = [await caches.open(ASSET_CACHE), await caches.open(SHELL_CACHE)];
      const chercher = async () => {
        for (const c of cachesOuverts) {
          const hit = await c.match(req);
          if (hit) return hit;
        }
        return null;
      };
      if (live) {
        try {
          const fresh = await fetch(req);
          if (fresh && fresh.ok) cachesOuverts[0].put(req, fresh.clone()).catch(() => {});
          return fresh;
        } catch (e) {
          return (await chercher()) || new Response("", { status: 504 });
        }
      }
      const cached = await chercher();
      if (cached) {
        fetch(req).then(res => {
          if (res && res.ok) cachesOuverts[0].put(req, res.clone()).catch(() => {});
        }).catch(() => {});
        return cached;
      }
      try {
        const res = await fetch(req);
        if (res && res.ok) cachesOuverts[0].put(req, res.clone()).catch(() => {});
        return res;
      } catch (e) {
        return new Response("", { status: 504 });
      }
    })());
  }
});
