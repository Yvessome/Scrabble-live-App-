#!/usr/bin/env node
/* ============================================================
   SCRABBLE LIVE — test de fumée du serveur (sans dépendance)

   Démarre un serveur jetable (port libre, dossier de données
   temporaire), vérifie les pages, le manifeste, les fichiers
   statiques, l'API d'état, le flux temps réel (SSE), les archives
   et la protection par code émetteur, puis arrête tout.

   Usage :  node tools/test-smoke.js
            SMOKE_VERBOSE=1 node tools/test-smoke.js
   ============================================================ */
"use strict";

const { spawn } = require("child_process");
const http = require("http");
const fs = require("fs");
const os = require("os");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const VERBOSE = !!process.env.SMOKE_VERBOSE;
const PORT = Number(process.env.SMOKE_PORT || 3400 + Math.floor(Math.random() * 400));
const PORT_TOKEN = PORT + 1;
const TOKEN = "code-de-test-2026";
/* Requête GET avec un en-tête Host imposé (fetch interdit de le modifier). */
function getWithHost(port, pathName, host, proto) {
  return new Promise(resolve => {
    const req = http.request({ host: "127.0.0.1", port, path: pathName, method: "GET",
      headers: { Host: host, "X-Forwarded-Proto": proto || "http" } }, res => {
      let body = "";
      res.on("data", c => { body += c; });
      res.on("end", () => { try { resolve(JSON.parse(body)); } catch (e) { resolve(null); } });
    });
    req.on("error", () => resolve(null));
    req.end();
  });
}

const BASE = `http://127.0.0.1:${PORT}`;
const BASE_TOKEN = `http://127.0.0.1:${PORT_TOKEN}`;

let checks = 0;
let fails = 0;
const lines = [];
function check(label, cond, extra) {
  checks++;
  if (!cond) fails++;
  const tail = extra === undefined ? "" : "  → " + (typeof extra === "string" ? extra : JSON.stringify(extra));
  lines.push((cond ? "  ✓ " : "  ✗ ") + label + tail);
  if (VERBOSE || !cond) console.log(lines[lines.length - 1]);
}
const wait = ms => new Promise(r => setTimeout(r, ms));

/* ---------- petits utilitaires HTTP ---------- */
async function get(url, opts) {
  const res = await fetch(url, Object.assign({ redirect: "manual" }, opts));
  const text = await res.text();
  return { status: res.status, headers: res.headers, text, location: res.headers.get("location") };
}
async function post(url, body, headers) {
  return get(url, {
    method: "POST",
    headers: Object.assign({ "Content-Type": "application/json" }, headers || {}),
    body: typeof body === "string" ? body : JSON.stringify(body)
  });
}

/* Ouvre le flux SSE et renvoie les événements « data: » reçus. */
function openStream(url, onEvent) {
  return new Promise(resolve => {
    const req = http.get(url, res => {
      let buf = "";
      res.setEncoding("utf8");
      res.on("data", chunk => {
        buf += chunk;
        let i;
        while ((i = buf.indexOf("\n\n")) >= 0) {
          const block = buf.slice(0, i);
          buf = buf.slice(i + 2);
          const data = block
            .split("\n")
            .filter(l => l.startsWith("data:"))
            .map(l => l.slice(5).trim())
            .join("");
          if (!data) continue;
          try { onEvent(JSON.parse(data)); } catch (e) { /* bloc ignoré */ }
        }
      });
    });
    req.on("error", () => {});
    resolve(req);
  });
}

/* ---------- démarrage / arrêt des serveurs ---------- */
function startServer(port, env) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "sl-smoke-"));
  const child = spawn(process.execPath, ["server.js"], {
    cwd: ROOT,
    env: Object.assign({}, process.env, { PORT: String(port), DATA_DIR: dataDir, QUIET: "1" }, env || {}),
    stdio: ["ignore", "pipe", "pipe"]
  });
  const logs = [];
  child.stdout.on("data", d => logs.push(String(d)));
  child.stderr.on("data", d => logs.push(String(d)));
  return { child, dataDir, logs };
}
async function waitForHealth(base, tries = 60) {
  for (let i = 0; i < tries; i++) {
    try {
      const r = await get(base + "/api/health");
      if (r.status === 200) return JSON.parse(r.text);
    } catch (e) { /* serveur pas encore prêt */ }
    await wait(150);
  }
  return null;
}
function stopServer(srv) {
  try { srv.child.kill("SIGTERM"); } catch (e) {}
  try { fs.rmSync(srv.dataDir, { recursive: true, force: true }); } catch (e) {}
}

/* ---------- un instantané minimal mais valide (plateau 15×15) ---------- */
function emptyBoard() {
  return Array.from({ length: 15 }, () => Array.from({ length: 15 }, () => ""));
}
function snapshot(seq) {
  return {
    board: emptyBoard(),
    scores: { A: 0, B: 0 },
    racks: { A: "???????", B: "???????" },
    names: { A: "Joueur A", B: "Joueur B" },
    sanctionTotals: { A: 0, B: 0 },
    matchEnded: false,
    turn: "A",
    events: [],
    seq: seq || 0,
    lastCells: [],
    lastMove: null,
    matchName: "Test de fumée",
    started: true,
    startFirst: "A",
    clockPresetMin: 20,
    clockTotalSec: 1200,
    clock: { A: 1200, B: 1200 },
    clockPaused: false,
    clockExpired: null,
    showClocks: true,
    clockAutoRun: true,
    archivedId: null,
    smokeSeq: seq
  };
}

(async () => {
  console.log("\n=== SCRABBLE LIVE — test de fumée ===");
  console.log(`Serveur principal : ${BASE}\n`);

  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));
  const main = startServer(PORT);
  const tokenSrv = startServer(PORT_TOKEN, { EMITTER_TOKEN: TOKEN });

  try {
    /* ---------------- 1. Démarrage ---------------- */
    const health = await waitForHealth(BASE);
    check("le serveur répond sur /api/health", !!health, health ? "v" + health.version : "aucune réponse");
    if (!health) throw new Error("le serveur n'a pas démarré");
    check("version identique à package.json", health.version === pkg.version, { health: health.version, pkg: pkg.version });
    check("aucun code émetteur exigé par défaut", health.tokenRequired === false);

    /* Adresse publique : le serveur retient le domaine d'un visiteur venu par un
       tunnel (jamais une IP locale), pour que les QR soient valables partout. */
    const cfg0 = await (await fetch(BASE + "/api/config")).json();
    check("adresse publique vide par défaut", cfg0 && cfg0.publicUrl === null, cfg0 && cfg0.publicUrl);
    await getWithHost(PORT, "/api/config", "192.168.1.42:3000");
    const cfgIp = await (await fetch(BASE + "/api/config")).json();
    check("une IP locale n'est pas retenue comme adresse publique", cfgIp && cfgIp.publicUrl === null, cfgIp && cfgIp.publicUrl);
    await getWithHost(PORT, "/api/config", "petit-nuage.trycloudflare.com", "https");
    const cfgPub = await (await fetch(BASE + "/api/config")).json();
    check("le domaine d'un tunnel devient l'adresse publique", cfgPub && cfgPub.publicUrl === "https://petit-nuage.trycloudflare.com", cfgPub && cfgPub.publicUrl);

    /* ---------------- 2. Pages ---------------- */
    const root = await get(BASE + "/");
    check("la racine redirige vers /spectateur", root.status === 302 && /\/spectateur$/.test(root.location || ""), root.location);

    const pages = [
      ["/spectateur", 'id="board"'],
      ["/emetteur", 'id="rackInput"'],
      ["/salle", 'id="specScoreA"'],
      ["/ecran", 'id="board"'],
      ["/demo", 'id="board"']
    ];
    for (const [route, marker] of pages) {
      const r = await get(BASE + route);
      check(`page ${route} servie (200 + balise attendue)`, r.status === 200 && r.text.includes(marker), r.status);
    }

    /* ---------------- 3. Manifeste PWA ---------------- */
    for (const [role, start] of [["spectateur", "/spectateur"], ["emetteur", "/emetteur"], ["salle", "/salle"]]) {
      const r = await get(`${BASE}/manifest.webmanifest?role=${role}`);
      let man = {};
      try { man = JSON.parse(r.text); } catch (e) {}
      check(
        `manifeste « ${role} » : démarrage sur ${start}`,
        r.status === 200 && String(man.start_url || "").startsWith(start) && man.display === "standalone",
        man.start_url
      );
    }

    /* ---------------- 4. Fichiers statiques ---------------- */
    const assets = [
      ["/css/app.css", /text\/css/],
      ["/js/app.js", /javascript/],
      ["/sw.js", /javascript/],
      ["/icons/icon-192.png", /image\/png/],
      ["/icons/icon-512.png", /image\/png/]
    ];
    for (const [route, type] of assets) {
      const r = await get(BASE + route);
      check(`fichier ${route} servi`, r.status === 200 && type.test(r.headers.get("content-type") || ""), r.headers.get("content-type"));
    }
    const etag = (await get(BASE + "/css/app.css")).headers.get("etag");
    const cached = await get(BASE + "/css/app.css", { headers: { "If-None-Match": etag || "" } });
    check("cache conditionnel (ETag → 304)", cached.status === 304, cached.status);

    /* ---------------- 5. Sécurité des chemins ---------------- */
    const trav = await get(BASE + "/../server.js");
    check("remontée de dossier refusée", trav.status === 404 || trav.status === 403, trav.status);
    const trav2 = await get(BASE + "/%2e%2e/server.js");
    check("remontée encodée refusée", trav2.status === 404 || trav2.status === 403, trav2.status);
    const nope = await get(BASE + "/route-inconnue");
    check("route inconnue → 404", nope.status === 404, nope.status);
    const nopeApi = await get(BASE + "/api/inconnue");
    check("route API inconnue → 404 JSON", nopeApi.status === 404 && /error/.test(nopeApi.text), nopeApi.status);

    /* ---------------- 6. API d'état ---------------- */
    const bad = await post(BASE + "/api/state", { reason: "event" });
    check("état refusé si l'instantané est absent", bad.status === 400, bad.status);
    const bad2 = await post(BASE + "/api/state", { snapshot: { board: [] } });
    check("état refusé si le plateau n'est pas 15×15", bad2.status === 400, bad2.status);

    /* ---------------- 7. Temps réel (SSE) ---------------- */
    const received = [];
    let streamReq = await openStream(BASE + "/api/stream", ev => received.push(ev));
    await wait(250); // laisse le temps à la connexion de s'établir
    const push1 = await post(BASE + "/api/state", { snapshot: snapshot(1), reason: "start" });
    const okPush1 = push1.status === 200;
    check("l'émetteur peut publier la partie", okPush1, push1.status);
    for (let i = 0; i < 40 && !received.some(ev => ev.type === "state" && ev.version === 1); i++) await wait(100);
    check("le spectateur reçoit l'état par SSE", received.some(ev => ev.type === "state" && ev.version === 1), received.length + " événement(s)");

    const state = JSON.parse((await get(BASE + "/api/state")).text);
    check("état relu avec la bonne version", state.version === 1 && state.snapshot.smokeSeq === 1, state.version);
    check("horodatage serveur fourni (recadrage des chronos)", typeof state.serverTime === "number");

    const push2 = await post(BASE + "/api/state", { snapshot: snapshot(2), reason: "event" });
    const v2 = JSON.parse(push2.text).version;
    check("deuxième publication numérotée", push2.status === 200 && v2 === 2, v2);
    for (let i = 0; i < 40 && !received.some(ev => ev.type === "state" && ev.version === 2); i++) await wait(100);
    check("le deuxième envoi arrive aussi au spectateur", received.some(ev => ev.type === "state" && ev.version === 2));

    const hist = JSON.parse((await get(BASE + "/api/history")).text);
    check("historique : une entrée par envoi de partie", Array.isArray(hist.history) && hist.history.length === 2, hist.history && hist.history.length);

    /* ---------------- 8. Archives ---------------- */
    const emptyArch = JSON.parse((await get(BASE + "/api/archives")).text);
    check("archives vides au départ", Array.isArray(emptyArch.archives) && emptyArch.archives.length === 0);
    const app = await post(BASE + "/api/archives/append", { archive: { id: "arch-1", name: "Finale" } });
    check("ajout d'une archive", app.status === 200, app.status);
    const dup = await post(BASE + "/api/archives/append", { archive: { id: "arch-1", name: "Finale" } });
    check("archive en double ignorée", dup.status === 200 && JSON.parse(dup.text).duplicate === true);
    const listed = JSON.parse((await get(BASE + "/api/archives")).text);
    check("archive relue depuis le disque", listed.archives.length === 1 && listed.archives[0].id === "arch-1", listed.archives.length);

    if (streamReq) streamReq.destroy();

    /* ---------------- 9. Code émetteur ---------------- */
    const tHealth = await waitForHealth(BASE_TOKEN);
    check("serveur protégé démarré", !!tHealth);
    if (tHealth) {
      check("le serveur annonce l'exigence du code", tHealth.tokenRequired === true);
      const noToken = await post(BASE_TOKEN + "/api/state", { snapshot: snapshot(1), reason: "start" });
      check("sans code : envoi refusé (401)", noToken.status === 401, noToken.status);
      const wrong = await post(BASE_TOKEN + "/api/state", { snapshot: snapshot(1), reason: "start" }, { "X-Emitter-Token": "mauvais-code" });
      check("mauvais code (en-tête) : envoi refusé (401)", wrong.status === 401, wrong.status);
      const good = await post(BASE_TOKEN + "/api/state", { snapshot: snapshot(1), reason: "start" }, { "X-Emitter-Token": TOKEN });
      check("bon code (en-tête X-Emitter-Token) : envoi accepté", good.status === 200, good.status);
      const goodBody = await post(BASE_TOKEN + "/api/state", { snapshot: snapshot(2), reason: "event", token: TOKEN });
      check("code accepté aussi dans le corps de la requête", goodBody.status === 200, goodBody.status);
      const spect = await get(BASE_TOKEN + "/spectateur");
      check("les spectateurs n'ont pas besoin du code", spect.status === 200, spect.status);
    }
    /* ---------------- 9 bis. État de l'adresse publique ---------------- */
    const repEtat = await get(BASE + "/api/etat-adresse");
    let etatAdr = null;
    try { etatAdr = JSON.parse(repEtat.text); } catch (e) {}
    check("route /api/etat-adresse disponible", repEtat.status === 200 && !!etatAdr, repEtat.status);
    check("elle annonce un état clair de l'adresse",
      !!etatAdr && ["ok", "tunnel", "reseau", "locale"].includes(etatAdr.kind), etatAdr && etatAdr.kind);
    check("elle explique son verdict", !!(etatAdr && etatAdr.message), etatAdr && etatAdr.message);

    /* L'adresse déposée par le script doit être prise en compte sans redémarrage. */
    const fAdr = path.join(main.dataDir, "journaux", "sl-adresse-publique.txt");
    let ecrit = false;
    try {
      fs.mkdirSync(path.dirname(fAdr), { recursive: true });
      fs.writeFileSync(fAdr, "https://adresse-de-test.trycloudflare.com\n");
      ecrit = true;
    } catch (e) {}
    if (ecrit) {
      await wait(1200);
      const repCfg = await get(BASE + "/api/config");
      let cfg = null;
      try { cfg = JSON.parse(repCfg.text); } catch (e) {}
      check("l'adresse du fichier est reprise à chaud (sans redémarrage)",
        !!cfg && cfg.publicUrl === "https://adresse-de-test.trycloudflare.com", cfg && cfg.publicUrl);
      try { fs.unlinkSync(fAdr); } catch (e) {}
    }
    /* ---------------- 10. Script de lancement (Termux / Android) ---------------- */
    const scriptPath = path.join(__dirname, "demarrer-telephone.sh");
    const script = fs.readFileSync(scriptPath, "utf8");
    const pkgVersion = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "package.json"), "utf8")).version;
    check("le script de lancement existe", script.length > 2000, script.length);
    // Android n'a pas de /tmp : aucune écriture ne doit viser /tmp en dur.
    const hardTmp = script.split("\n").filter(l => /(^|[^\w$}"])\/tmp\//.test(l) && !l.trim().startsWith("#"));
    check("aucune écriture en dur dans /tmp (Android)", hardTmp.length === 0, hardTmp.join(" | "));
    check("les journaux vont dans data/journaux", /LOGD="\$DIR\/data\/journaux"/.test(script));
    check("option --version présente", /--version\)/.test(script));
    const { execFileSync } = require("child_process");
    let verOut = "";
    try { verOut = execFileSync("bash", [scriptPath, "--version"], { encoding: "utf8" }); } catch (_) {}
    check("l'adresse publique est publiée sans redémarrage du serveur",
      /publier_adresse/.test(script) && !/PUBLIC_URL="\$URL" node server\.js/.test(script));
    check("le serveur local est surveillé et relancé", /demarrer_serveur/.test(script) && /LE SERVEUR LOCAL NE RÉPOND PLUS/.test(script));
    check("le script teste ses propres outils (HTTPS depuis Termux)", /outils_ok/.test(script) && /CONTROLE_URL/.test(script));
    check("l'adresse non vérifiée n'est pas condamnée à tort", /ADRESSE NON VÉRIFIÉE \(vérification impossible depuis Termux\)/.test(script));
    check("vérification de secours par curl", /command -v curl/.test(script));
    const appJs = fs.readFileSync(path.join(__dirname, "..", "public", "js", "app.js"), "utf8");
    check("l'application vérifie l'adresse depuis le navigateur", /sonderAdresseDepuisNavigateur/.test(appJs));
    check("l'erreur 502 est reconnue comme « origine muette »", /origine/.test(script) && /502/.test(script));
    check("option --diagnostic présente", /--diagnostic/.test(script) && /DIAGNOSTIC/.test(script));
    check("chaîne de secours : 4 transports essayés",
      /tenter_transport/.test(script) && /ssh_start/.test(script) &&
      /ORDRE="quic http2 http2v4 ssh"/.test(script));
    check("le script ne présente une adresse qu'après vérification", /AUCUN TRANSPORT N'A PU ÊTRE VÉRIFIÉ/.test(script));
    check("option --protocole (tunnel TCP) présente", /--protocole\)/.test(script));
    check("le script vérifie l'adresse depuis Internet", /attendre_publique/.test(script) && /etat_publique/.test(script));
    check("bascule automatique en http2", /tenter_transport .*http2/.test(script));
    check("essai en IPv4 forcé", /--edge-ip-version/.test(script));
    check("tunnel SSH de secours intégré", /localhost\.run/.test(script));
    check("surveillance du tunnel (relance auto)", /RELANCES/.test(script));
    const verScript = (verOut.match(/demarrer-telephone\.sh\s*:\s*([0-9.]+)/) || [])[1];
    const verServeur = (verOut.match(/server\.js\s*:\s*([0-9.]+)/) || [])[1];
    check("--version annonce le même numéro que le serveur",
      verScript === pkgVersion && verServeur === pkgVersion,
      "script " + verScript + " / serveur " + verServeur + " / attendu " + pkgVersion);
  } catch (err) {
    check("déroulement complet du test", false, err.message);
  } finally {
    stopServer(main);
    stopServer(tokenSrv);
  }

  const resume = fails === 0 ? "Tout est vert." : `${fails} vérification(s) en échec.`;
  console.log(lines.join("\n"));
  console.log(`\nRÉSULTAT : ${checks - fails}/${checks} — ${resume}\n`);
  process.exit(fails === 0 ? 0 : 1);
})();
