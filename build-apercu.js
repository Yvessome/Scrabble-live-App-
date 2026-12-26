#!/usr/bin/env node
/* ============================================================
   build-apercu.js - regenere l'apercu hors ligne (fichier unique)

   L'apercu est `apercu/scrabble-live-apercu.html` : une seule page autonome
   (aucun reseau, aucune installation) qui contient la vraie application.
   Ce script reinjecte les sources a jour de public/ dans la maquette :

     - le bloc <style> recoit public/css/app.css ;
     - chaque bloc <script> marque par un commentaire « ==== js/nom.js ==== »
       recoit le fichier correspondant de public/js/.

   Le reste de la maquette (bandeau « apercu hors ligne », shims localStorage /
   fetch / EventSource, partie d'exemple) est conserve tel quel.

   Usage : node tools/build-apercu.js [chemin/vers/apercu.html]
   ============================================================ */
"use strict";

const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const PUBLIC = path.join(ROOT, "public");
const TARGET = path.resolve(process.argv[2] || path.join(ROOT, "..", "apercu", "scrabble-live-apercu.html"));
const JS_FILES = ["qr.js", "app.js", "ui-spectateur.js", "ui-emetteur.js", "net.js", "pwa.js"];

function read(p) { return fs.readFileSync(p, "utf8"); }
function die(msg) { console.error("ERREUR : " + msg); process.exit(1); }

if (!fs.existsSync(TARGET)) die("aperçu introuvable : " + TARGET);
let html = read(TARGET);
const before = html.length;
const report = [];

/* ---- 1. CSS ---- */
const css = read(path.join(PUBLIC, "css", "app.css"));
const styleRe = /<style>([\s\S]*?)<\/style>/;
if (!styleRe.test(html)) die("bloc <style> absent de la maquette");
html = html.replace(styleRe, () => "<style>\n" + css.replace(/\s+$/, "") + "\n</style>");
report.push("css/app.css        " + css.length + " o");

/* ---- 2. JavaScript, fichier par fichier, dans l'ordre ---- */
for (let i = 0; i < JS_FILES.length; i++) {
  const name = JS_FILES[i];
  const src = read(path.join(PUBLIC, "js", name));
  if (/<\/script/i.test(src)) die(name + " contient « </script » : à échapper avant l'inline");

  const marker = "/* ==== js/" + name + " ==== */";
  const start = html.indexOf(marker);
  if (start < 0) die("marqueur absent : " + marker);
  const end = html.indexOf("</script>", start);
  if (end < 0) die("fin de bloc introuvable après " + marker);

  html = html.slice(0, start + marker.length) + "\n" + src.replace(/\s+$/, "") + "\n" + html.slice(end);
  report.push(("js/" + name).padEnd(18) + " " + src.length + " o");
}

/* ---- 3. Bloc de prise en main (HTML) : on garde les deux versions alignées ---- */
const stepFrom = '<div class="first-run-steps"';
const stepTo = '<div class="start-grid"';
const srcHtml = read(path.join(PUBLIC, "index.html"));
const a1 = srcHtml.indexOf(stepFrom), a2 = srcHtml.indexOf(stepTo);
if (a1 >= 0 && a2 > a1) {
  const block = srcHtml.slice(a1, a2);
  const b1 = html.indexOf(stepFrom), b2 = html.indexOf(stepTo);
  if (b1 >= 0 && b2 > b1) {
    html = html.slice(0, b1) + block + html.slice(b2);
    report.push("prise en main     synchronisée depuis index.html");
  } else {
    console.warn("  (bloc « first-run-steps » absent de la maquette : non synchronisé)");
  }
}

/* ---- 4. Contrôles élémentaires ---- */
const must = ["apercuBanner", "slDraw", "sendTirage", "sl-tirage-box", "draw-state", "first-run-new", "cta-tirage"];
for (const token of must) if (!html.includes(token)) die("élément attendu absent de l'aperçu : " + token);
const openScripts = (html.match(/<script/g) || []).length;
const closeScripts = (html.match(/<\/script>/g) || []).length;
if (openScripts !== closeScripts) die("balises <script> déséquilibrées (" + openScripts + "/" + closeScripts + ")");

fs.writeFileSync(TARGET, html);

console.log("Aperçu hors ligne régénéré : " + TARGET);
report.forEach(l => console.log("  " + l));
console.log("  total              " + html.length + " o (" + (before > 0 ? ((html.length - before >= 0 ? "+" : "") + (html.length - before)) : "?") + ")");
