/* ============================================================
   SCRABBLE LIVE — test de bout en bout (navigateur réel)
   Émetteur → serveur → spectateur, coupure réseau, projecteur.

   Prérequis (facultatifs, hors du serveur) :
     npm i -D puppeteer-core
     CHROME_PATH=/chemin/vers/chrome node tools/test-e2e.js
   Le serveur doit tourner à part : BASE=http://127.0.0.1:3000

   Sans navigateur, le script s'arrête proprement en le signalant :
   le test de fumée `npm test` ne demande aucune dépendance.
   ============================================================ */
"use strict";
let puppeteer;
try { puppeteer = require('puppeteer-core'); }
catch (e) {
  console.log("\n⚠  puppeteer-core absent. Installez-le une fois : npm i -D puppeteer-core");
  console.log("   (ou, s'il est déjà présent ailleurs : NODE_PATH=/chemin/node_modules)");
  console.log("   puis : CHROME_PATH=/chemin/chrome node tools/test-e2e.js\n");
  process.exit(0);
}
const EXEC = process.env.CHROME_PATH || '';
if (!EXEC) { console.log("\n⚠  Renseignez CHROME_PATH (chemin du navigateur Chrome/Chromium).\n"); process.exit(0); }
const BASE = process.env.BASE || 'http://127.0.0.1:3000';
const errors = [];
const log = (...a) => console.log(...a);
const wait = ms => new Promise(r => setTimeout(r, ms));
const fs = require('fs'), path = require('path');
const OUT = path.join(__dirname, '..', 'captures' + path.sep);
try { fs.mkdirSync(OUT, { recursive: true }); } catch (e) {}
let checks = 0, fails = 0;
function check(label, cond, extra) {
  checks++; if (!cond) fails++;
  log((cond ? '  ✓ ' : '  ✗ ') + label + (extra !== undefined ? '  → ' + JSON.stringify(extra) : ''));
}

(async () => {
  const browser = await puppeteer.launch({ executablePath: EXEC, headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const ctx = await browser.createBrowserContext();

  log('\n=== 1. ÉMETTEUR (téléphone 412×869) ===');
  const emitter = await ctx.newPage();
  await emitter.setViewport({ width: 412, height: 869, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  emitter.on('pageerror', e => errors.push('EMETTEUR pageerror: ' + e.message));
  const IGNORE = /net::ERR_|ERR_INTERNET_DISCONNECTED|Failed to load resource|the server responded with a status of 5/i;
  emitter.on('console', m => { if (m.type() === 'error' && !IGNORE.test(m.text())) errors.push('EMETTEUR console: ' + m.text()); });
  await emitter.goto(BASE + '/emetteur', { waitUntil: 'domcontentloaded' });
  await wait(800);

  const info = await emitter.evaluate(() => ({
    cls: document.body.className, nav: !!document.querySelector('.sl-nav'),
    net: document.body.dataset.net, conn: document.getElementById('connText').textContent,
    audience: (document.getElementById('audienceCount') || {}).textContent,
    manifest: document.querySelector('link[rel=manifest]').getAttribute('href'),
    rack: document.getElementById('rackInput').value,
    helpBtn: !!document.getElementById('helpBtn'),
    shareBtn: !!document.getElementById('shareBtn')
  }));
  check('page émetteur reconnue', info.cls.includes('mode-emetteur'), info.cls.trim());
  check('navigation par onglets présente', info.nav);
  check('liaison serveur établie', info.net === 'on' && info.conn === 'En direct', info.conn);
  check('manifeste émetteur', info.manifest.includes('role=emetteur'), info.manifest);
  check('formulaire vide au départ (pas de coup d\'exemple)', info.rack === '');
  check('boutons Aide et Rejoindre', info.helpBtn && info.shareBtn);

  // réglage + démarrage
  await emitter.evaluate(() => {
    const set = (id, v) => { const el = document.getElementById(id); el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); };
    set('matchNameInput', 'Finale de test');
    set('startNameAInput', 'Alice');
    set('startNameBInput', 'Bruno');
    set('clockCustomInput', '20');
    document.getElementById('startMatchBtn').click();
  });
  await wait(900);
  const st = await emitter.evaluate(() => ({ started: state.started, names: state.names, etab: document.body.dataset.etab, clock: Math.round(state.clock.A) }));
  check('partie démarrée avec les bons noms', st.started && st.names.A === 'Alice' && st.names.B === 'Bruno', st.names);
  check('bascule automatique sur l\'onglet Saisie', st.etab === 'saisie');
  check('chronomètre lancé (20 min)', st.clock >= 1195 && st.clock <= 1200, st.clock);

  async function play(rack, word, pos, dir) {
    await emitter.evaluate((rack, word, pos, dir) => {
      const set = (id, v) => { const el = document.getElementById(id); el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); };
      set('rackInput', rack);
      document.querySelectorAll('#typePills .type-pill').forEach(b => { if (b.dataset.type === 'coup') b.click(); });
      set('wordInput', word);
      document.querySelectorAll('.sens-btn').forEach(b => { if (b.dataset.dir === dir) b.click(); });
      set('posInput', pos);
      document.getElementById('sendBtn').click();
    }, rack, word, pos, dir);
    await wait(950);
  }
  await play('TABLESA', 'TABLES', 'H8', 'H');
  let e1 = await emitter.evaluate(() => ({ events: state.events.length, scores: state.scores, total: state.scores.A + state.scores.B, rack: state.racks.A, turn: state.turn, saved: !!localStorage.getItem('scrabbleLive.state.v3') }));
  check('coup 1 enregistré (TABLES en H8)', e1.events === 1 && e1.total > 0, e1.scores);
  check('score calculé automatiquement (primes comprises)', e1.total === 18, e1.total);
  check('sauvegarde locale de la partie', e1.saved);
  check('main passée à Bruno', e1.turn === 'B');

  log('\n=== 2. SPECTATEUR (téléphone) ===');
  const spectator = await ctx.newPage();
  await spectator.setViewport({ width: 412, height: 869, isMobile: true, hasTouch: true });
  spectator.on('pageerror', e => errors.push('SPECTATEUR pageerror: ' + e.message));
  spectator.on('console', m => { if (m.type() === 'error' && !IGNORE.test(m.text())) errors.push('SPECTATEUR console: ' + m.text()); });
  await spectator.goto(BASE + '/spectateur', { waitUntil: 'domcontentloaded' });
  await wait(1000);
  const sp = await spectator.evaluate(() => ({
    cls: document.body.className, live: document.getElementById('specLiveText').textContent,
    A: document.getElementById('specScoreA').textContent, B: document.getElementById('specScoreB').textContent,
    tiles: document.querySelectorAll('#board .tile').length,
    feed: document.querySelectorAll('#feed .event').length,
    tabs: !!document.querySelector('.sl-tabs'),
    qr: !!document.querySelector('#slJoin svg'),
    joinUrl: (document.querySelector('.sl-join-url') || {}).textContent,
    names: document.getElementById('specNameA').textContent
  }));
  check('page spectateur reconnue', sp.cls.includes('mode-spectateur'), sp.cls.trim());
  check('badge EN DIRECT', sp.live === 'EN DIRECT', sp.live);
  check('noms transmis', sp.names === 'Alice', sp.names);
  check('grille reçue (6 tuiles)', sp.tiles === 6, sp.tiles);
  check('fil reçu', sp.feed === 1, sp.feed);
  check('onglets mobiles', sp.tabs);
  check('code QR pour rejoindre présent', sp.qr, sp.joinUrl);

  log('\n=== 3. TEMPS RÉEL (SSE) ===');
  const t0 = Date.now();
  await play('ABRIEON', 'ABRI', 'J7', 'V');
  const ok2 = await spectator.waitForFunction(() => document.querySelectorAll('#feed .event').length === 2, { timeout: 5000 }).then(() => true).catch(() => false);
  const lat = Date.now() - t0;
  check('coup 2 visible chez le spectateur sans rafraîchir', ok2, lat + ' ms');
  const e2 = await emitter.evaluate(() => state.scores);
  const s2 = await spectator.evaluate(() => ({ A: +document.getElementById('specScoreA').textContent, B: +document.getElementById('specScoreB').textContent }));
  check('scores identiques émetteur / spectateur', e2.A === s2.A && e2.B === s2.B, { emetteur: e2, spectateur: s2 });

  log('\n=== 3 bis. TIRAGE PUBLIÉ SANS LE COUP ===');
  await wait(500);
  const drawPub = await emitter.evaluate(() => {
    const set = (id, v) => { const el = document.getElementById(id); el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); };
    set('rackInput', 'CRIERES');
    const btn = document.getElementById('slTirageBtn');
    const label = btn ? btn.textContent : '';
    const ok = (typeof sendTirage === 'function') ? sendTirage() : false;
    return { ok, label };
  });
  check('bouton « Publier le tirage (sans le coup) » présent', /tirage .sans le coup./i.test(drawPub.label), drawPub.label);
  check('le tirage part sans le coup', drawPub.ok === true);
  const drawSeen = await spectator.waitForFunction(() => !!document.querySelector('#slDraw .sl-draw'), { timeout: 6000 }).then(() => true).catch(() => false);
  check('le spectateur voit les lettres dévoilées', drawSeen);
  const drawInfo = await spectator.evaluate(() => ({
    letters: [...document.querySelectorAll('#slDraw .sl-t')].map(t => t.textContent).join(''),
    tiles: document.querySelectorAll('#board .tile').length,
    feedFirst: (document.querySelector('#feed .event .event-title') || {}).textContent || '',
    state: (document.querySelector('#feed .event .draw-state') || {}).textContent || ''
  }));
  check('les sept lettres sont affichées', drawInfo.letters === 'CRIERES', drawInfo.letters);
  check("aucun coup n'est dévoilé (grille inchangée)", drawInfo.tiles === 9, drawInfo.tiles);
  check('le fil annonce que la salle cherche', /chercher/i.test(drawInfo.feedFirst) && /cherche/i.test(drawInfo.state), drawInfo.state);
  const btnAfter = await emitter.evaluate(() => document.getElementById('slTirageBtn').textContent);
  check('côté émetteur, le bouton confirme la publication', /publié/i.test(btnAfter), btnAfter);

  log('\n=== 4. COUPURE RÉSEAU (file d\'attente) ===');
  await wait(500);                 // laisse passer la garde anti-double envoi (700 ms)
  await emitter.setOfflineMode(true);
  await play('CRIERES', 'CRIER', 'H10', 'H');
  const off = await emitter.evaluate(() => ({ txt: document.getElementById('connText').textContent, net: document.body.dataset.net, events: state.events.length }));
  check('état « hors ligne » affiché', off.net === 'off' && /Hors ligne/.test(off.txt), off.txt);
  check('l\'action n\'est pas perdue côté téléphone', off.events === 4, off.events);   // tirage + 3 coups
  await emitter.setOfflineMode(false);
  const flushed = await emitter.waitForFunction(() => document.body.dataset.net === 'on' && document.getElementById('connText').textContent === 'En direct', { timeout: 12000 }).then(() => true).catch(() => false);
  check('reprise automatique de la diffusion', flushed);
  const caught = await spectator.waitForFunction(() => document.querySelectorAll('#feed .event').length >= 4, { timeout: 12000 }).then(() => true).catch(() => false);
  const caughtCount = await spectator.evaluate(() => document.querySelectorAll('#feed .event').length);
  check('le spectateur rattrape l\'action mise en attente', caught, caughtCount + ' événements');
  const drawClosed = await spectator.waitForFunction(() => !document.querySelector('#slDraw .sl-draw'), { timeout: 6000 }).then(() => true).catch(() => false);
  check('le panneau « à vous de chercher » disparaît avec le coup', drawClosed);
  const coupInfo = await spectator.evaluate(() => {
    const first = document.querySelector('#feed .event');
    return { detail: (first.querySelector('.event-detail') || {}).innerText || '' };
  });
  check('le coup indique le temps de recherche de la salle', /tirage publié \d+ s avant le coup/i.test(coupInfo.detail), coupInfo.detail.slice(0, 90));

  log('\n=== 5. ROBUSTESSE : rechargement de l\'émetteur ===');
  const before = await emitter.evaluate(() => ({ score: state.scores.A, events: state.events.length, name: state.names.A }));
  await emitter.reload({ waitUntil: 'domcontentloaded' });
  await wait(1400);
  const after = await emitter.evaluate(() => ({ score: state.scores.A, events: state.events.length, name: state.names.A, started: state.started, turn: state.turn }));
  check('partie restaurée après rechargement', before.score === after.score && before.events === after.events, { before, after });
  check('noms et tour conservés', after.name === 'Alice' && after.started);

  log('\n=== 6. ÉCRAN DE SALLE / PROJECTEUR (1280×720) ===');
  const salle = await ctx.newPage();
  await salle.setViewport({ width: 1280, height: 720 });
  salle.on('pageerror', e => errors.push('SALLE pageerror: ' + e.message));
  await salle.goto(BASE + '/salle', { waitUntil: 'domcontentloaded' });
  await wait(1200);
  const sa = await salle.evaluate(() => ({
    cls: document.body.className,
    qr: !!document.querySelector('#slJoin svg'),
    boardW: Math.round(document.querySelector('.board-frame').getBoundingClientRect().width),
    fits: document.body.scrollHeight <= window.innerHeight + 2,
    scoreFont: getComputedStyle(document.querySelector('.sb-score')).fontSize,
    tiles: document.querySelectorAll('#board .tile').length,
    feed: document.querySelectorAll('#feed .event').length,
    scores: document.getElementById('specScoreA').textContent + '/' + document.getElementById('specScoreB').textContent
  }));
  check('mode salle actif', sa.cls.includes('salle') && sa.cls.includes('mode-spectateur'), sa.cls.trim());
  check('grille projetée en grand', sa.boardW > 600, sa.boardW + 'px');
  check('tout tient sans défilement', sa.fits);
  check('code QR affiché pour le public', sa.qr);
  const spTiles = await spectator.evaluate(() => document.querySelectorAll('#board .tile').length);
  check('même partie visible sur le projecteur (tuiles)', sa.tiles === spTiles && sa.tiles >= 10, { salle: sa.tiles, spectateur: spTiles });
  check('fil de la partie projeté', sa.feed === 4, sa.feed);   // 3 coups + tirage dévoilé
  check('scores projetés', sa.scores === '25/8', sa.scores);

  /* Le panneau « tirage dévoilé » doit tenir sur le projecteur lui aussi */
  await wait(500);
  await emitter.evaluate(() => {
    const set = (id, v) => { const el = document.getElementById(id); el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); };
    set('rackInput', 'MURMUES');
    if (typeof sendTirage === 'function') sendTirage();
  });
  await wait(1400);
  const saDraw = await salle.evaluate(() => ({
    draw: !!document.querySelector('#slDraw .sl-draw'),
    letters: [...document.querySelectorAll('#slDraw .sl-t')].map(t => t.textContent).join(''),
    fits: document.body.scrollHeight <= window.innerHeight + 2,
    over: document.body.scrollHeight - window.innerHeight
  }));
  check('projecteur : tirage dévoilé affiché', saDraw.draw && saDraw.letters === 'MURMUES', saDraw.letters);
  check('projecteur : tout tient encore sans défilement', saDraw.fits, saDraw.over);
  await emitter.evaluate(() => { if (typeof undoLast === "function") undoLast(); });
  await wait(900);
  const saClean = await salle.evaluate(() => !document.querySelector('#slDraw .sl-draw'));
  check('projecteur : panneau retiré après annulation', saClean);

  log('\n=== 7. CAPTURES ===');
  await emitter.evaluate(() => window.scrollTo(0, 0));
  await emitter.screenshot({ path: OUT + 'shot-emetteur.png' });
  await spectator.screenshot({ path: OUT + 'shot-spectateur.png' });
  await salle.screenshot({ path: OUT + 'shot-salle.png' });
  const desktop = await ctx.newPage();
  await desktop.setViewport({ width: 1440, height: 900 });
  await desktop.goto(BASE + '/spectateur', { waitUntil: 'domcontentloaded' });
  await wait(1200);
  await desktop.screenshot({ path: OUT + 'shot-ordinateur.png' });

  log('\nERREURS JS :', errors.length ? errors : 'aucune');
  log(`\nRÉSULTAT : ${checks - fails}/${checks} vérifications réussies`);
  await browser.close();
  process.exit(fails || errors.length ? 1 : 0);
})().catch(e => { console.error('ECHEC TEST:', e.message); process.exit(1); });
