#!/usr/bin/env node
/* ============================================================
   test-reprise.js — « l'hébergeur redémarre, la salle ne voit rien »

   Scénario (celui des offres gratuites : l'instance s'endort ou redémarre) :
     1. un serveur jetable est lancé sur un port libre, dossier de données temporaire ;
     2. l'émetteur démarre une partie et envoie un coup ;
     3. le serveur est tué brutalement (SIGKILL) et ses données effacées ;
     4. il est relancé, donc **vide** ;
     5. un spectateur ouvre la page : il doit retrouver la partie complète.

   L'émetteur détecte le serveur vide et republie son état (js/net.js).
   Aucune dépendance au serveur de production : rien n'est touché sur le port 3000.

   Usage :
     NODE_PATH=/chemin/node_modules CHROME_PATH=/chemin/chrome node tools/test-reprise.js
   ============================================================ */
"use strict";

const { spawn } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");

let puppeteer;
try { puppeteer = require("puppeteer-core"); }
catch (e) { console.error("puppeteer-core est requis (npm i -D puppeteer-core)."); process.exit(2); }

const CHROME = process.env.CHROME_PATH || process.env.CHROME_BIN;
if (!CHROME) { console.error("Définissez CHROME_PATH (Chrome ou Chromium)."); process.exit(2); }

const PORT = Number(process.env.PORT_TEST || 3211);
const DATA = fs.mkdtempSync(path.join(os.tmpdir(), "sl-reprise-"));
const ROOT = path.resolve(__dirname, "..");
const wait = ms => new Promise(r => setTimeout(r, ms));
let ok = 0, ko = 0;
const check = (label, cond, extra) => {
  if (cond) { ok++; console.log("  ✓ " + label + (extra !== undefined ? "  → " + JSON.stringify(extra) : "")); }
  else { ko++; console.log("  ✗ " + label + (extra !== undefined ? "  → " + JSON.stringify(extra) : "")); }
};

function startServer() {
  return spawn(process.execPath, ["server.js"], {
    cwd: ROOT, stdio: "ignore",
    env: { ...process.env, PORT: String(PORT), DATA_DIR: DATA }
  });
}
async function stateOf() {
  try { return await fetch(`http://127.0.0.1:${PORT}/api/state`).then(r => r.json()); }
  catch (e) { return {}; }
}

(async () => {
  console.log("=== REPRISE APRÈS REDÉMARRAGE DU SERVEUR (port " + PORT + ") ===");
  let srv = startServer();
  await wait(1800);

  const browser = await puppeteer.launch({
    executablePath: CHROME, headless: true,
    args: ["--no-sandbox", "--disable-dev-shm-usage"]
  });
  const ctx = await browser.createBrowserContext();
  const errors = [];

  const emitter = await ctx.newPage();
  await emitter.setViewport({ width: 412, height: 869, isMobile: true, hasTouch: true });
  emitter.on("pageerror", e => errors.push("émetteur: " + e.message));
  await emitter.goto(`http://127.0.0.1:${PORT}/emetteur`, { waitUntil: "domcontentloaded" });
  await emitter.evaluate(() => localStorage.clear());
  await emitter.reload({ waitUntil: "domcontentloaded" });
  await wait(1200);
  await emitter.evaluate(() => {
    const set = (id, v) => { const el = document.getElementById(id); if (el) { el.value = v; el.dispatchEvent(new Event("input", { bubbles: true })); } };
    set("matchNameInput", "Reprise après redémarrage");
    set("startNameAInput", "Alice"); set("startNameBInput", "Bruno");
    document.getElementById("startMatchBtn").click();
  });
  await wait(900);
  await emitter.evaluate(() => {
    const set = (id, v) => { const el = document.getElementById(id); el.value = v; el.dispatchEvent(new Event("input", { bubbles: true })); };
    set("wordInput", "ABRIER"); set("posInput", "H8"); set("rackInput", "ABRIERZ");
    document.getElementById("sendBtn").click();
  });
  await wait(1500);
  const local = await emitter.evaluate(() => ({ nom: state.matchName, events: state.events.length, tuiles: document.querySelectorAll("#board .tile").length }));
  check("la partie est chez l'émetteur", local.events === 1 && local.tuiles > 0, local);

  console.log("  … redémarrage brutal du serveur (données effacées)");
  srv.kill("SIGKILL");
  await wait(800);
  fs.rmSync(DATA, { recursive: true, force: true });
  srv = startServer();
  await wait(2500);

  const spectator = await ctx.newPage();
  await spectator.setViewport({ width: 1200, height: 800 });
  spectator.on("pageerror", e => errors.push("spectateur: " + e.message));
  await spectator.goto(`http://127.0.0.1:${PORT}/spectateur`, { waitUntil: "domcontentloaded" });

  let seen = null;
  for (let i = 0; i < 30; i++) {
    await wait(1000);
    seen = await spectator.evaluate(() => ({
      tuiles: document.querySelectorAll("#board .tile").length,
      fil: document.querySelectorAll("#feed .event").length
    }));
    if (seen.tuiles > 0) break;
  }
  check("le spectateur retrouve la partie malgré le redémarrage", seen && seen.tuiles > 0, seen);
  check("le fil est reconstitué", seen && seen.fil >= 1, seen);

  const after = (await stateOf()).snapshot || {};
  check("l'état est de nouveau stocké côté serveur", after.started === true && (after.events || []).length >= 1, { started: after.started, events: (after.events || []).length });
  check("aucune erreur JavaScript", errors.length === 0, errors.slice(0, 3));

  srv.kill("SIGKILL");
  await browser.close();
  fs.rmSync(DATA, { recursive: true, force: true });
  console.log("\nRÉSULTAT : " + ok + "/" + (ok + ko) + " vérifications réussies\n");
  process.exit(ko ? 1 : 0);
})().catch(e => { console.error("ERREUR :", e.message); process.exit(1); });
