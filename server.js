/* ============================================================
   SCRABBLE LIVE — serveur de retransmission (v3)
   Node.js pur, aucune dépendance. Deux rôles :
     • héberger l'application (fichiers statiques, PWA installable) ;
     • relayer l'état de la partie depuis l'émetteur vers tous les
       spectateurs en temps réel (SSE = Server-Sent Events).
   Lancement :  node server.js          (port 3000 par défaut)
                PORT=8080 node server.js
                EMITTER_TOKEN=moncode node server.js
   ============================================================ */
"use strict";

const http = require("http");
const fs = require("fs");
const path = require("path");
const os = require("os");
const zlib = require("zlib");
const crypto = require("crypto");

/* ------------------------------------------------------------
   Configuration
   ------------------------------------------------------------ */
const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || "0.0.0.0";
/* Code émetteur optionnel : protège les écritures (POST/PUT).
   Sans code, le serveur est ouvert (mode local de confiance). */
const EMITTER_TOKEN = process.env.EMITTER_TOKEN || "";
const APP_VERSION = "3.0.12";
const PUBLIC_DIR = path.join(__dirname, "public");
const DATA_DIR = path.join(process.env.DATA_DIR || path.join(__dirname, "data"));
/* Adresse publique de l'application (tunnel, hébergeur…). Sert à fabriquer les
   codes QR « rejoindre » valables depuis n'importe où. On peut la donner
   explicitement (PUBLIC_URL) ou laisser le serveur l'apprendre du premier
   visiteur qui arrive par un vrai nom de domaine (cas d'un tunnel). */
/* Adresse publique fournie par la plateforme d'hébergement elle-même :
   Render expose RENDER_EXTERNAL_URL, Fly expose FLY_APP_NAME, etc. Ainsi les QR
   codes sont justes dès la première seconde, sans attendre un visiteur. */
function adressePlateforme() {
  const env = process.env;
  if (env.PUBLIC_URL) return String(env.PUBLIC_URL).replace(/\/+$/, "");
  if (env.RENDER_EXTERNAL_URL) return String(env.RENDER_EXTERNAL_URL).replace(/\/+$/, "");
  if (env.RENDER_EXTERNAL_HOSTNAME) return "https://" + String(env.RENDER_EXTERNAL_HOSTNAME).replace(/\/+$/, "");
  if (env.FLY_APP_NAME) return "https://" + env.FLY_APP_NAME + ".fly.dev";
  if (env.COOLIFY_URL || env.VERCEL_URL) return "https://" + String(env.VERCEL_URL || env.COOLIFY_URL).replace(/^https?:\/\//, "").replace(/\/+$/, "");
  return "";
}
const PUBLIC_URL_ENV = adressePlateforme();
let PUBLIC_URL = PUBLIC_URL_ENV;
const STATE_FILE = path.join(DATA_DIR, "state.json");
const ARCHIVES_FILE = path.join(DATA_DIR, "archives.json");
/* L'adresse publique peut aussi être déposée dans un fichier par le script de
   lancement, APRÈS vérification du tunnel. Le serveur la relit à chaud : plus
   besoin de l'arrêter et de le relancer quand l'adresse change — c'est ce
   redémarrage qui provoquait les erreurs 502 et coupait les spectateurs. */
const ADRESSE_FICHIERS = [
  path.join(DATA_DIR, "journaux", "sl-adresse-publique.txt"),
  path.join(DATA_DIR, "sl-adresse-publique.txt")
];
let adresseFichierCache = { t: 0, valeur: "" };
function adressePubliqueFichier() {
  if (Date.now() - adresseFichierCache.t < 1000) return adresseFichierCache.valeur;
  let valeur = "";
  for (const f of ADRESSE_FICHIERS) {
    try {
      const t = fs.readFileSync(f, "utf8").trim();
      if (/^https?:\/\/[^\s]+$/i.test(t)) { valeur = t.replace(/\/+$/, ""); break; }
    } catch (e) { /* absent : normal */ }
  }
  adresseFichierCache = { t: Date.now(), valeur };
  return valeur;
}
/* Priorité : variable d'environnement (hébergeur, --sh), puis le fichier déposé
   par le script APRÈS vérification, puis l'adresse apprise d'un visiteur. */
function adressePublique() { return PUBLIC_URL_ENV || adressePubliqueFichier() || PUBLIC_URL; }

const MAX_BODY = 2_000_000; // 2 Mo : largement suffisant pour un snapshot
const MAX_HISTORY = 500;    // arrêts de replay conservés
const QUIET = process.env.QUIET === "1";

/* ------------------------------------------------------------
   Utilitaires fichiers / JSON
   ------------------------------------------------------------ */
function ensureData() { try { fs.mkdirSync(DATA_DIR, { recursive: true }); } catch (e) {} }
function readJSON(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, "utf8")); }
  catch (e) { return fallback; }
}
function writeJSON(file, obj) {
  ensureData();
  const tmp = file + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(obj));
  fs.renameSync(tmp, file);
}
function log(...args) { if (!QUIET) console.log(...args); }

/* ------------------------------------------------------------
   État en mémoire
   ------------------------------------------------------------ */
let stored = readJSON(STATE_FILE, { snapshot: null, version: 0, updatedAt: null });
if (!Array.isArray(stored.history)) stored.history = [];
let archives = readJSON(ARCHIVES_FILE, []);
if (!Array.isArray(archives)) archives = [];
const clients = new Set();     // réponses SSE ouvertes
const startedAt = Date.now();

/* Diffuse un objet JSON à tous les spectateurs connectés. */
function broadcast(obj) {
  const data = "data: " + JSON.stringify(obj) + "\n\n";
  for (const res of clients) {
    try { res.write(data); } catch (e) { clients.delete(res); }
  }
}
function saveState() {
  stored.updatedAt = new Date().toISOString();
  try { writeJSON(STATE_FILE, stored); } catch (e) { console.error("  ! écriture state.json :", e.message); }
}
function saveArchives() {
  try { writeJSON(ARCHIVES_FILE, archives); } catch (e) { console.error("  ! écriture archives.json :", e.message); }
}

function slug(text) {
  return (text || "partie").toLowerCase().normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "").slice(0, 40) || "partie";
}

/* L'historique de replay ne conserve que ce qui sert à rejouer :
   le plateau, les scores, les chevalets, l'horloge — et le dernier
   événement (pour l'étiquette de l'arrêt). Sans cela, chaque arrêt
   embarquerait tout le fil de la partie (mémoire quadratique). */
function compactSnapshot(snap) {
  if (!snap) return null;
  const events = Array.isArray(snap.events) ? snap.events : [];
  return Object.assign({}, snap, { events: events.slice(0, 1), eventsCount: events.length });
}

/* Archivage serveur automatique quand une partie se termine. */
function autoArchiveFromSnapshot(snap, hist) {
  if (!snap || !snap.matchEnded) return false;
  const id = snap.archivedId || ("match-" + (snap.seq || "end") + "-" + slug(snap.matchName));
  if (archives.some(a => a.id === id)) return false;
  archives.unshift({
    id, savedAt: new Date().toISOString(), auto: true,
    matchName: snap.matchName, started: snap.started, startFirst: snap.startFirst,
    clockPresetMin: snap.clockPresetMin, clockTotalSec: snap.clockTotalSec,
    names: snap.names, scores: snap.scores, sanctionTotals: snap.sanctionTotals,
    matchEnded: snap.matchEnded, board: snap.board, racks: snap.racks,
    clock: snap.clock, lastCells: snap.lastCells, events: snap.events,
    history: hist || []
  });
  saveArchives();
  log("  [archive] partie terminée archivée : " + id);
  return true;
}

/* ------------------------------------------------------------
   Authentification émetteur (optionnelle)
   ------------------------------------------------------------ */
function tokenOK(req, data) {
  if (!EMITTER_TOKEN) return true;
  const supplied = String(
    (req && req.headers && req.headers["x-emitter-token"]) ||
    (data && data.token) || ""
  );
  const a = Buffer.from(supplied);
  const b = Buffer.from(EMITTER_TOKEN);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/* ------------------------------------------------------------
   Réponses HTTP
   ------------------------------------------------------------ */
function sendJSON(res, code, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(code, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff"
  });
  res.end(body);
}
function readBody(req, cb) {
  let size = 0;
  const chunks = [];
  let done = false;
  const finish = data => { if (!done) { done = true; cb(data); } };
  req.on("data", c => {
    size += c.length;
    if (size > MAX_BODY) { finish(null); req.destroy(); return; }
    chunks.push(c);
  });
  req.on("end", () => {
    const raw = Buffer.concat(chunks).toString("utf8");
    if (!raw.trim()) return finish({});
    try { finish(JSON.parse(raw)); } catch (e) { finish(null); }
  });
  req.on("error", () => finish(null));
}

/* ------------------------------------------------------------
   Fichiers statiques (avec gzip et cache)
   ------------------------------------------------------------ */
const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8",
  ".md": "text/plain; charset=utf-8",
  ".woff2": "font/woff2"
};
const GZIP_TYPES = new Set([".html", ".css", ".js", ".json", ".webmanifest", ".svg", ".txt", ".md"]);
const gzipCache = new Map(); // chemin -> { mtimeMs, size, gz }

function serveFile(req, res, relPath) {
  const safe = path.normalize(relPath).replace(/^([.][.][/\\])+/, "");
  const filePath = path.join(PUBLIC_DIR, safe);
  if (!filePath.startsWith(PUBLIC_DIR)) { res.writeHead(403); return res.end("Interdit"); }
  fs.stat(filePath, (err, st) => {
    if (err || !st.isFile()) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      return res.end("Ressource introuvable : " + relPath);
    }
    const ext = path.extname(filePath).toLowerCase();
    const etag = '"' + st.size.toString(16) + "-" + Math.floor(st.mtimeMs).toString(16) + '"';
    if (req.headers["if-none-match"] === etag) { res.writeHead(304); return res.end(); }
    const headers = {
      "Content-Type": MIME[ext] || "application/octet-stream",
      "ETag": etag,
      "Last-Modified": st.mtime.toUTCString(),
      "X-Content-Type-Options": "nosniff"
    };
    /* HTML, service worker et manifeste : toujours revalidés (mise à jour immédiate).
       Assets versionnés (css/js/icônes) : cache court, suffisant pour un usage local. */
    const base = path.basename(filePath);
    /* Les pages ne doivent JAMAIS être resservies par le cache du navigateur :
       une interface périmée (ou sans son CSS) en pleine finale est pire que
       l'attente d'un chargement. Le service worker fournit la page de secours. */
    headers["Cache-Control"] = (base === "sw.js")
      ? "no-cache"
      : ((base.endsWith(".html") || base.endsWith(".webmanifest"))
        ? "no-store" : "public, max-age=300, must-revalidate");

    const acceptGzip = /\bgzip\b/.test(String(req.headers["accept-encoding"] || ""));
    if (acceptGzip && GZIP_TYPES.has(ext) && st.size > 1024) {
      let cached = gzipCache.get(filePath);
      if (!cached || cached.mtimeMs !== st.mtimeMs || cached.size !== st.size) {
        try {
          cached = { mtimeMs: st.mtimeMs, size: st.size, gz: zlib.gzipSync(fs.readFileSync(filePath), { level: 6 }) };
          gzipCache.set(filePath, cached);
        } catch (e) { cached = null; }
      }
      if (cached) {
        headers["Content-Encoding"] = "gzip";
        headers["Vary"] = "Accept-Encoding";
        headers["Content-Length"] = cached.gz.length;
        res.writeHead(200, headers);
        return res.end(req.method === "HEAD" ? undefined : cached.gz);
      }
    }
    headers["Content-Length"] = st.size;
    res.writeHead(200, headers);
    if (req.method === "HEAD") return res.end();
    const stream = fs.createReadStream(filePath);
    stream.on("error", () => res.end());
    stream.pipe(res);
  });
}

/* ------------------------------------------------------------
   Routes des pages
   ------------------------------------------------------------ */
/* « / » mène à la page spectateur : c'est l'adresse que les
   spectateurs tapent ou scannent. L'émetteur, c'est /emetteur. */
const PAGE_ROUTES = {
  "/emetteur": "index.html",
  "/spectateur": "index.html",
  "/salle": "index.html",
  "/ecran": "index.html",
  "/demo": "index.html",
  "/index.html": "index.html"
};

const server = http.createServer((req, res) => {
  let url;
  try { url = new URL(req.url, "http://" + (req.headers.host || "localhost")); }
  catch (e) { res.writeHead(400); return res.end("Requête invalide"); }
  const pathname = decodeURIComponent(url.pathname);
  const isWrite = req.method === "POST" || req.method === "PUT";

  /* Apprentissage de l'adresse publique : un visiteur arrive par le tunnel
     (nom de domaine, éventuellement derrière un proxy HTTPS) → on retient
     cette origine pour les QR. Les IP locales et localhost sont ignorées. */
  if (!PUBLIC_URL && !adressePubliqueFichier()) {
    const host = String(req.headers["x-forwarded-host"] || req.headers.host || "").split(",")[0].trim();
    const proto = String(req.headers["x-forwarded-proto"] || "").split(",")[0].trim() || (req.socket.encrypted ? "https" : "http");
    const isIp = /^\d{1,3}(\.\d{1,3}){3}(:\d+)?$/.test(host) || /^\[/.test(host);
    const isLocal = /^(localhost|127\.0\.0\.1|0\.0\.0\.0)(:\d+)?$/i.test(host);
    if (host && !isIp && !isLocal && host.includes(".")) {
      PUBLIC_URL = proto + "://" + host;
      if (!QUIET) log("  Adresse publique retenue pour les QR : " + PUBLIC_URL);
    }
  }

  if (!QUIET && !pathname.startsWith("/api/")) log("  " + req.method + " " + pathname);

  /* ---------- API ---------- */
  if (req.method === "GET" && pathname === "/api/health") {
    return sendJSON(res, 200, {
      ok: true, app: "scrabble-live", version: APP_VERSION,
      clients: clients.size, stateVersion: stored.version,
      archives: archives.length, history: stored.history.length,
      tokenRequired: !!EMITTER_TOKEN, startedAt: new Date(startedAt).toISOString(),
      uptimeSec: Math.round((Date.now() - startedAt) / 1000)
    });
  }
/* ------------------------------------------------------------
   Manifeste PWA (généré : l'URL de démarrage dépend du rôle)
   ------------------------------------------------------------ */
function manifestFor(role) {
  const start = role === "spectateur" ? "/spectateur" : role === "salle" ? "/salle" : "/emetteur";
  const name = role === "spectateur" ? "Scrabble Live — spectateur"
             : role === "salle" ? "Scrabble Live — écran de salle"
             : "Scrabble Live — émetteur";
  return {
    name, short_name: "Scrabble Live",
    description: "Retransmission en direct d'une finale de Scrabble classique : grille, scores, chevalets, chronomètres et fil de la partie, en temps réel.",
    lang: "fr", dir: "ltr",
    start_url: start + "?source=pwa",
    scope: "/",
    display: "standalone",
    display_override: ["standalone", "minimal-ui", "browser"],
    orientation: "any",
    background_color: "#f7f6f2",
    theme_color: "#12263a",
    categories: ["sports", "productivity", "entertainment"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      { src: "/icons/icon-1024.png", sizes: "1024x1024", type: "image/png", purpose: "any" }
    ],
    shortcuts: [
      { name: "Émettre une partie", short_name: "Émettre", url: "/emetteur?source=pwa", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Suivre en direct", short_name: "Suivre", url: "/spectateur?source=pwa", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Écran de salle / projecteur", short_name: "Salle", url: "/salle?source=pwa", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] }
    ]
  };
}

  if (req.method === "GET" && (pathname === "/manifest.webmanifest" || pathname === "/manifest.json")) {
    const role = String(url.searchParams.get("role") || "emetteur");
    const body = JSON.stringify(manifestFor(role));
    res.writeHead(200, {
      "Content-Type": "application/manifest+json; charset=utf-8",
      "Cache-Control": "no-store",
      "Content-Length": Buffer.byteLength(body)
    });
    return res.end(body);
  }
  if (req.method === "GET" && pathname === "/api/config") {
    /* `lan` + `port` permettent à l'émetteur de fabriquer une adresse de
       rejoindre valable pour les téléphones, même s'il est ouvert en
       localhost sur l'ordinateur de la salle (le cas le plus fréquent). */
    return sendJSON(res, 200, {
      app: "scrabble-live", version: APP_VERSION, tokenRequired: !!EMITTER_TOKEN,
      port: PORT, lan: lanAddresses(), publicUrl: adressePublique() || null
    });
  }
  if (req.method === "GET" && pathname === "/api/etat-adresse") {
    return etatAdresse().then(r => sendJSON(res, 200, r));
  }
  if (req.method === "GET" && pathname === "/api/state") {
    return sendJSON(res, 200, {
      snapshot: stored.snapshot, version: stored.version,
      reason: stored.reason || null, updatedAt: stored.updatedAt,
      serverTime: Date.now(), tokenRequired: !!EMITTER_TOKEN
    });
  }
  if (req.method === "POST" && pathname === "/api/auth/check") {
    return readBody(req, data => sendJSON(res, 200, { ok: tokenOK(req, data), required: !!EMITTER_TOKEN }));
  }
  if (req.method === "GET" && pathname === "/api/history") {
    return sendJSON(res, 200, { history: stored.history || [], version: stored.version });
  }
  if (req.method === "POST" && pathname === "/api/state") {
    return readBody(req, data => {
      if (!data) return sendJSON(res, 400, { error: "corps de requête illisible" });
      if (!tokenOK(req, data)) return sendJSON(res, 401, { error: "code émetteur invalide ou manquant" });
      const snap = data.snapshot;
      if (!snap || !Array.isArray(snap.board) || snap.board.length !== 15) {
        return sendJSON(res, 400, { error: "snapshot manquant ou invalide (plateau 15×15 attendu)" });
      }
      stored.snapshot = snap;
      stored.version = (stored.version || 0) + 1;
      stored.reason = data.reason || "update";
      stored.updatedAt = new Date().toISOString();
      if (stored.reason === "start" || stored.reason === "reset") stored.history = [];
      if (["start", "reset", "event", "undo"].includes(stored.reason)) {
        stored.history.push({
          version: stored.version,
          at: stored.updatedAt,
          reason: stored.reason,
          snapshot: compactSnapshot(snap)
        });
        if (stored.history.length > MAX_HISTORY) stored.history.splice(0, stored.history.length - MAX_HISTORY);
      }
      saveState();
      const archived = autoArchiveFromSnapshot(snap, stored.history);
      broadcast({
        type: "state", snapshot: snap, reason: stored.reason,
        version: stored.version, serverTime: Date.now()
      });
      sendJSON(res, 200, { ok: true, version: stored.version, archived, clients: clients.size });
    });
  }
  if (req.method === "GET" && pathname === "/api/archives") {
    return sendJSON(res, 200, { archives, tokenRequired: !!EMITTER_TOKEN });
  }
  if (req.method === "POST" && pathname === "/api/archives/append") {
    return readBody(req, data => {
      if (!tokenOK(req, data)) return sendJSON(res, 401, { error: "code émetteur invalide" });
      if (!data || !data.archive || !data.archive.id) return sendJSON(res, 400, { error: "archive manquante" });
      if (archives.some(a => a.id === data.archive.id)) return sendJSON(res, 200, { ok: true, duplicate: true });
      archives.unshift(data.archive);
      saveArchives();
      broadcast({ type: "archives" });
      sendJSON(res, 200, { ok: true, count: archives.length });
    });
  }
  if (req.method === "PUT" && pathname === "/api/archives") {
    return readBody(req, data => {
      if (!tokenOK(req, data)) return sendJSON(res, 401, { error: "code émetteur invalide" });
      if (!data || !Array.isArray(data.archives)) return sendJSON(res, 400, { error: "archives[] manquant" });
      archives = data.archives;
      saveArchives();
      broadcast({ type: "archives" });
      sendJSON(res, 200, { ok: true, count: archives.length });
    });
  }
  /* Flux temps réel des spectateurs. */
  if (req.method === "GET" && pathname === "/api/stream") {
    res.writeHead(200, {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      "Connection": "keep-alive",
      "X-Accel-Buffering": "no"
    });
    res.write("retry: 3000\n\n");
    res.write(": connecté\n\n");
    if (stored.snapshot) {
      res.write("data: " + JSON.stringify({
        type: "state", snapshot: stored.snapshot, version: stored.version,
        reason: stored.reason || null, serverTime: Date.now()
      }) + "\n\n");
    }
    clients.add(res);
    /* Battement nommé (et non simple commentaire) : le navigateur le reçoit comme
       un vrai événement, ce qui permet au client de mesurer la vivacité du flux.
       Si un tunnel ou un proxy retient les paquets, l'application bascule alors
       d'elle-même en rafraîchissement périodique (voir public/js/net.js). */
    const heartbeat = setInterval(() => {
      try { res.write("event: ping\ndata: {\"t\":" + Date.now() + "}\n\n"); } catch (e) {}
    }, 15000);
    if (heartbeat.unref) heartbeat.unref();
    const cleanup = () => { clearInterval(heartbeat); clients.delete(res); };
    req.on("close", cleanup);
    req.on("error", cleanup);
    return;
  }

  /* ---------- Pages ---------- */
  if (req.method === "GET" && pathname === "/") {
    res.writeHead(302, { Location: "/spectateur" });
    return res.end();
  }
  if (req.method === "GET" && PAGE_ROUTES[pathname]) {
    return serveFile(req, res, PAGE_ROUTES[pathname]);
  }
  if (req.method === "GET" || req.method === "HEAD") {
    if (pathname === "/favicon.ico") return serveFile(req, res, "icons/favicon.svg");
    if (pathname.startsWith("/api/")) return sendJSON(res, 404, { error: "route inconnue" });
    return serveFile(req, res, pathname.replace(/^\/+/, ""));
  }
  res.writeHead(405, { "Content-Type": "text/plain; charset=utf-8" });
  res.end("Méthode non autorisée");
});

/* ------------------------------------------------------------
   Arrêt propre
   ------------------------------------------------------------ */
let closing = false;
function shutdown(signal) {
  if (closing) return;
  closing = true;
  log("\n  Arrêt (" + signal + ") — sauvegarde de l'état…");
  try { saveState(); saveArchives(); } catch (e) {}
  for (const res of clients) { try { res.end(); } catch (e) {} }
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 1500).unref();
}
process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("uncaughtException", err => console.error("  ! erreur inattendue :", err.message));

/* ------------------------------------------------------------
   Démarrage
   ------------------------------------------------------------ */
/* ============================================================
   Vérification de l'adresse publique (« les spectateurs peuvent-ils
   nous joindre ? »). Le serveur s'interroge lui-même via son adresse
   publique : c'est la seule mesure honnête, et elle évite qu'on
   affiche un QR mort sur le projecteur.

   kind : "ok"      adresse joignable, l'appli répond ;
          "tunnel"  Cloudflare répond mais le tunnel est décroché (1033) ;
          "reseau"  adresse injoignable depuis ce réseau ;
          "locale"  aucune adresse publique (LAN seulement).
   ============================================================ */
let etatAdresseCache = null;

function etatAdresse() {
  const ADRESSE = adressePublique();
  if (!ADRESSE) {
    return Promise.resolve({
      publicUrl: null, kind: "locale", status: null, verifie: new Date().toISOString(),
      message: "Seule une adresse de réseau local est disponible (Wi-Fi de la salle)."
    });
  }
  const maintenant = Date.now();
  if (etatAdresseCache && etatAdresseCache.u === ADRESSE && maintenant - etatAdresseCache.t < 8000) {
    return Promise.resolve(etatAdresseCache.v);
  }
  const url = ADRESSE.replace(/\/+$/, "") + "/api/health";
  const debut = Date.now();
  const fini = v => {
    etatAdresseCache = { t: Date.now(), u: ADRESSE, v };
    return v;
  };
  return fetch(url, { signal: AbortSignal.timeout(7000), headers: { "X-SL-Self-Check": "1" } })
    .then(async r => {
      const txt = await r.text().catch(() => "");
      const latence = Date.now() - debut;
      if (r.ok && txt.indexOf('"ok":true') >= 0) {
        return fini({ publicUrl: ADRESSE, kind: "ok", status: r.status, latenceMs: latence,
          verifie: new Date().toISOString(),
          message: "Adresse joignable depuis Internet." });
      }
      if (r.status === 502 || r.status === 504) {
        return fini({ publicUrl: ADRESSE, kind: "origine", status: r.status, latenceMs: latence,
          verifie: new Date().toISOString(),
          message: "Le tunnel fonctionne, mais l'application ne répond pas sur le téléphone (502)." });
      }
      if (r.status >= 500 || /Cloudflare Tunnel error|\b1033\b/.test(txt)) {
        return fini({ publicUrl: ADRESSE, kind: "tunnel", status: r.status, latenceMs: latence,
          verifie: new Date().toISOString(),
          message: "Cloudflare répond mais le tunnel n'est pas raccroché (erreur 1033) : les spectateurs ne peuvent pas rejoindre." });
      }
      return fini({ publicUrl: ADRESSE, kind: "reseau", status: r.status, latenceMs: latence,
        verifie: new Date().toISOString(),
        message: "L'adresse publique répond de travers (code " + r.status + ")." });
    })
    .catch(() => fini({ publicUrl: ADRESSE, kind: "reseau", status: null, latenceMs: Date.now() - debut,
      verifie: new Date().toISOString(),
      message: "Adresse publique injoignable depuis ce réseau (tunnel coupé ? DNS ?)." }));
}

function lanAddresses() {
  const out = [];
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family !== "IPv4" || net.internal) continue;
      out.push(net.address);
    }
  }
  /* Les adresses de réseau privé (192.168.x, 10.x, 172.16-31.x) d'abord ;
     les adresses de lien local (169.254.x) en dernier recours. */
  const rank = a => /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a) ? 0
                 : /^169\.254\./.test(a) ? 2 : 1;
  return out.sort((a, b) => rank(a) - rank(b));
}

server.listen(PORT, HOST, () => {
  const ips = lanAddresses();
  console.log("");
  console.log("  ♟  SCRABBLE LIVE " + APP_VERSION + " — serveur prêt");
  console.log("  ─────────────────────────────────────────────────────────");
  console.log("  Sur cet appareil :");
  console.log("    Spectateurs  http://localhost:" + PORT + "/spectateur");
  console.log("    Émetteur     http://localhost:" + PORT + "/emetteur");
  console.log("    Projecteur   http://localhost:" + PORT + "/salle");
  if (ips.length) {
    console.log("");
    console.log("  Depuis les téléphones du réseau local (Wi-Fi de la salle) :");
    for (const ip of ips) {
      console.log("    Spectateurs  http://" + ip + ":" + PORT + "/spectateur   ← à scanner / partager");
      console.log("    Émetteur     http://" + ip + ":" + PORT + "/emetteur");
      console.log("    Projecteur   http://" + ip + ":" + PORT + "/salle");
    }
  }
  console.log("");
  if (PUBLIC_URL) console.log("  Adresse publique : " + PUBLIC_URL);
  console.log("  Données : " + DATA_DIR);
  console.log(EMITTER_TOKEN
    ? "  Code émetteur : ACTIVÉ (les écritures exigent le code)"
    : "  Code émetteur : désactivé (mode local de confiance — définir EMITTER_TOKEN pour protéger)");
  console.log("  Ctrl+C pour arrêter proprement.");
  console.log("");
});
