/* Test PWA — deux choses que l'on ne peut pas vérifier à l'œil :
   1. si le serveur disparaît, l'application affiche une page de secours
      complète (styles intégrés) et JAMAIS une page brute sans CSS ;
   2. l'écran de salle et la feuille « rejoindre » annoncent honnêtement
      l'état de l'adresse publique (joignable / tunnel coupé / locale).

   Méthode : on démarre un serveur dédié, on installe le service worker,
   puis on ARRÊTE le serveur — l'émulation « hors ligne » de Chrome ne
   coupe pas le réseau du service worker, elle ne prouverait rien. */
const puppeteer = require("puppeteer-core");
const { spawn } = require("child_process");
const path = require("path");
const fs = require("fs");
const os = require("os");
const http = require("http");

const CHROME = process.env.CHROME_PATH;
const PORT = Number(process.env.PORT_TEST_PWA || 3061);
const BASE = "http://127.0.0.1:" + PORT;
const lines = [];
const etape = m => { if (process.env.PWA_VERBOSE) console.error("  · " + m); };
let ko = 0;
const check = (label, cond, extra) => {
  lines.push((cond ? "  ✓ " : "  ✗ ") + label + (extra !== undefined && extra !== "" ? "  → " + extra : ""));
  if (!cond) ko++;
};

function attendreServeur(ms = 15000) {
  const fin = Date.now() + ms;
  return new Promise(resolve => {
    const essai = () => {
      http.get(BASE + "/api/health", r => { r.resume(); resolve(true); })
        .on("error", () => (Date.now() > fin ? resolve(false) : setTimeout(essai, 250)));
    };
    essai();
  });
}

(async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "sl-pwa-"));
  const serveur = spawn(process.execPath, ["server.js"], {
    cwd: path.join(__dirname, ".."),
    env: { ...process.env, PORT: String(PORT), DATA_DIR: dataDir, QUIET: "1" },
    stdio: "ignore"
  });
  let browser;
  try {
    check("serveur de test démarré", await attendreServeur());
    browser = await puppeteer.launch({
      executablePath: CHROME, headless: "shell",
      args: ["--no-sandbox", "--disable-dev-shm-usage"]
    });
    const page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 900 });
    etape("ouverture /emetteur");
    await page.goto(BASE + "/emetteur", { waitUntil: "networkidle2" });

    etape("attente service worker");
    const swPret = await page.evaluate(async () => {
      if (!("serviceWorker" in navigator)) return "pas de service worker";
      await navigator.serviceWorker.ready;
      for (let i = 0; i < 40; i++) {
        for (const k of await caches.keys()) {
          const c = await caches.open(k);
          if (await c.match("/css/app.css")) return "ok";
        }
        await new Promise(r => setTimeout(r, 250));
      }
      return "css non préchargé";
    });
    check("le service worker précharge le CSS", swPret === "ok", swPret);

    const styleNormal = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    check("en ligne : la page est habillée", styleNormal !== "rgba(0, 0, 0, 0)", styleNormal);

    /* ---- état de l'adresse : API, bandeau de salle, feuille émetteur ---- */
    etape("état de l'adresse");
    const etat = await page.evaluate(() => fetch("/api/etat-adresse").then(r => r.json()).catch(e => ({ kind: "erreur " + e })));
    check("l'API annonce un état d'adresse", ["ok", "tunnel", "reseau", "locale"].includes(etat.kind), etat.kind);

    const pageSalle = await browser.newPage();
    await pageSalle.setViewport({ width: 1280, height: 800 });
    etape("ouverture /salle");
    await pageSalle.goto(BASE + "/salle", { waitUntil: "networkidle2" });
    const badge = await pageSalle.evaluate(async () => {
      for (let i = 0; i < 30; i++) {
        const el = document.querySelector(".sl-join-badge");
        if (el && el.textContent.trim() && !/Vérification de l'adresse…/.test(el.textContent)) {
          return { txt: el.textContent.trim(), cls: el.className };
        }
        await new Promise(r => setTimeout(r, 250));
      }
      const el = document.querySelector(".sl-join-badge");
      return { txt: el ? el.textContent.trim() : "(absent)", cls: el ? el.className : "" };
    });
    check("l'écran de salle affiche l'état de l'adresse", /sl-join-badge/.test(badge.cls), badge.txt);
    check("le badge est renseigné", !/Vérification de l'adresse…/.test(badge.txt), badge.txt);
    check("le QR code est dessiné sur l'écran de salle",
      (await pageSalle.evaluate(() => !!document.querySelector(".sl-join-qr svg"))) === true);

    const pageEm = await browser.newPage();
    etape("ouverture émetteur (feuille)");
    await pageEm.goto(BASE + "/emetteur", { waitUntil: "networkidle2" });
    const feuille = await pageEm.evaluate(async () => {
      const cible = Array.from(document.querySelectorAll("button")).find(b => /rejoindre|QR/i.test(b.textContent));
      if (cible) cible.click();
      await new Promise(r => setTimeout(r, 500));
      const badge = document.querySelector("#slQrEtat");
      return { ouvert: !!badge, txt: badge ? badge.textContent.trim() : "" };
    });
    check("la feuille « rejoindre » affiche l'état de l'adresse", feuille.ouvert === true, feuille.txt);

    /* ---- le navigateur tranche quand le serveur n'a pas pu conclure ----
       (navigateur séparé : l'interception de requêtes se marie mal avec un
       service worker déjà installé, qui court-circuite le réseau) ---- */
    etape("second navigateur");
    const b2 = await puppeteer.launch({
      executablePath: CHROME, headless: "shell",
      args: ["--no-sandbox", "--disable-dev-shm-usage"]
    });
    try {
      const pageNav = await b2.newPage();
      await pageNav.setRequestInterception(true);
      pageNav.on("request", req => {
        if (req.url().includes("/api/etat-adresse")) {
          req.respond({ status: 200, contentType: "application/json",
            body: JSON.stringify({ publicUrl: BASE, kind: "tunnel", status: 530,
              message: "stub : le serveur croit le tunnel coupé" }) });
        } else req.continue().catch(() => {});
      });
      await pageNav.goto(BASE + "/salle", { waitUntil: "domcontentloaded" });
      const verdictNavigateur = await pageNav.evaluate(async () => {
        for (let i = 0; i < 40; i++) {
          const el = document.querySelector(".sl-join-badge");
          if (el && /vérifiée/i.test(el.textContent)) return el.textContent.trim();
          await new Promise(r => setTimeout(r, 250));
        }
        const el = document.querySelector(".sl-join-badge");
        return el ? el.textContent.trim() : "(absent)";
      });
      check("le navigateur corrige un verdict pessimiste du serveur",
        /vérifiée/i.test(verdictNavigateur), verdictNavigateur);
    } finally {
      await b2.close();
    }

    /* ---- serveur coupé : page de secours, pas d'app déshabillée ---- */
    etape("arrêt du serveur");
    await new Promise(r => { serveur.once("exit", r); serveur.kill("SIGKILL"); });
    await new Promise(r => setTimeout(r, 400));

    const pageOff = await browser.newPage();
    let statut = null;
    try {
      const rep = await pageOff.goto(BASE + "/emetteur?essai=serveur-coupe", { waitUntil: "domcontentloaded", timeout: 15000 });
      statut = rep && rep.status();
    } catch (e) { statut = "échec navigation"; }
    const horsLigne = await pageOff.evaluate(() => {
      const s = getComputedStyle(document.body);
      return {
        texte: (document.body.innerText || "").slice(0, 90).replace(/\s+/g, " "),
        fond: s.backgroundColor,
        bouton: !!document.querySelector("button")
      };
    });
    check("serveur coupé : page de secours « Serveur injoignable »",
      /injoignable/i.test(horsLigne.texte), statut + " · " + horsLigne.texte.slice(0, 55));
    check("serveur coupé : styles intégrés appliqués (aucune page brute)",
      horsLigne.fond === "rgb(18, 38, 58)", horsLigne.fond);
    check("serveur coupé : bouton Réessayer présent", horsLigne.bouton === true);
  } catch (err) {
    check("déroulement du test", false, err.message);
  } finally {
    if (browser) await browser.close();
    try { serveur.kill("SIGKILL"); } catch (e) {}
    try { fs.rmSync(dataDir, { recursive: true, force: true }); } catch (e) {}
  }
  console.log(lines.join("\n"));
  console.log("\nRÉSULTAT : " + (lines.length - ko) + "/" + lines.length + (ko ? " — " + ko + " échec(s)" : " — Tout est vert.") + "\n");
  process.exit(ko ? 1 : 0);
})();
