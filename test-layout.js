#!/usr/bin/env node
/* ============================================================
   SCRABBLE LIVE — contrôle de la mise en page du projecteur

   Ouvre /salle en 1280×720, 1920×1080 et 1024×768 et vérifie que
   tout tient dans l'écran (aucun défilement : le public ne doit
   jamais voir de barre de défilement sur le vidéoprojecteur).
   Écrit aussi une capture par résolution dans captures/.

   Usage :
     BASE=http://127.0.0.1:3000 CHROME_PATH=/chemin/chrome node tools/test-layout.js

   (Facultatif : nécessite puppeteer-core, hors du serveur.)
   ============================================================ */
"use strict";
let puppeteer;
try { puppeteer = require("puppeteer-core"); }
catch (e) {
  console.log("\n⚠  puppeteer-core absent. Installez-le une fois : npm i -D puppeteer-core");
  console.log("   (ou, s'il est déjà présent ailleurs : NODE_PATH=/chemin/node_modules)");
  console.log("   puis : CHROME_PATH=/chemin/chrome node tools/test-layout.js\n");
  process.exit(0);
}
const fs = require("fs");
const path = require("path");
const EXEC = process.env.CHROME_PATH || "";
if (!EXEC) { console.log("\n⚠  Renseignez CHROME_PATH (chemin de Chrome/Chromium).\n"); process.exit(0); }
const BASE = process.env.BASE || "http://127.0.0.1:3000";
const OUT = path.join(__dirname, "..", "captures") + path.sep;
try { fs.mkdirSync(OUT, { recursive: true }); } catch (e) {}

const RESOLUTIONS = [[1280, 720, "720p"], [1920, 1080, "1080p"], [1024, 768, "xga"]];

(async () => {
  const browser = await puppeteer.launch({ executablePath: EXEC, headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] });
  let fails = 0;
  for (const [w, h, name] of RESOLUTIONS) {
    const page = await browser.newPage();
    await page.setViewport({ width: w, height: h });
    await page.goto(BASE + "/salle", { waitUntil: "domcontentloaded" });
    await new Promise(r => setTimeout(r, 1200));
    const m = await page.evaluate(() => ({
      fits: document.body.scrollHeight <= window.innerHeight + 2,
      over: document.body.scrollHeight - window.innerHeight,
      board: Math.round(document.querySelector(".board-frame").getBoundingClientRect().width),
      qr: Math.round(document.querySelector("#slJoin").getBoundingClientRect().width),
      lastBottom: Math.round(document.querySelector(".last-move-card").getBoundingClientRect().bottom),
      joinTop: Math.round(document.querySelector("#slJoin").getBoundingClientRect().top),
      vh: window.innerHeight
    }));
    const ok = m.fits && m.board > Math.min(w, h) * 0.35 && m.qr > 100 && m.joinTop >= m.lastBottom - 2;
    if (!ok) fails++;
    console.log(`  ${ok ? "✓" : "✗"} ${name.padEnd(6)} ${JSON.stringify(m)}`);
    await page.screenshot({ path: OUT + "salle-" + name + ".png" });
    await page.close();
  }
  await browser.close();
  console.log(fails ? `\n${fails} résolution(s) en échec.\n` : "\nProjecteur : tout tient dans l'écran aux trois résolutions.\n");
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error("ECHEC:", e.message); process.exit(1); });
