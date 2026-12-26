/* Génère les icônes de l'application (PNG + favicon SVG) à partir d'un dessin SVG.
   Usage (une seule fois, côté développement) :
     npm i --no-save sharp && node tools/gen-icons.js
   Les fichiers produits sont versionnés dans public/icons/. */
const fs = require("fs");
const path = require("path");

const OUT = path.join(__dirname, "..", "public", "icons");

function svg({ size = 512, maskable = false }) {
  // zone de sécurité pour les icônes « maskable » (contenu dans les 80 % centraux)
  const pad = maskable ? size * 0.16 : size * 0.08;
  const tile = size - pad * 2;
  const r = tile * 0.16;
  const cx = size / 2, cy = size / 2;
  const fontSize = tile * 0.62;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#1b3a56"/><stop offset="1" stop-color="#0d1b28"/>
    </linearGradient>
    <linearGradient id="face" x1="0" y1="0" x2="0.6" y2="1">
      <stop offset="0" stop-color="#fffdf4"/><stop offset="1" stop-color="#edd9a4"/>
    </linearGradient>
  </defs>
  <rect width="${size}" height="${size}" rx="${maskable ? 0 : size * 0.18}" fill="url(#bg)"/>
  <g transform="rotate(-6 ${cx} ${cy})">
    <rect x="${pad}" y="${pad + tile * 0.03}" width="${tile}" height="${tile}" rx="${r}" fill="#a8895a"/>
    <rect x="${pad}" y="${pad}" width="${tile}" height="${tile}" rx="${r}" fill="url(#face)" stroke="#c8ad77" stroke-width="${tile * 0.012}"/>
    <text x="${cx}" y="${cy + fontSize * 0.35}" text-anchor="middle"
      font-family="Georgia, 'Times New Roman', serif" font-weight="700"
      font-size="${fontSize}" fill="#26221b">S</text>
    <circle cx="${pad + tile * 0.845}" cy="${pad + tile * 0.845}" r="${tile * 0.052}" fill="#c62f3b"/>
  </g>
</svg>`;
}

async function main() {
  let sharp;
  try { sharp = require("sharp"); }
  catch (e) {
    console.error("sharp est nécessaire pour régénérer les icônes : npm i --no-save sharp");
    process.exit(1);
  }
  fs.mkdirSync(OUT, { recursive: true });
  const jobs = [
    ["icon-192.png", 192, false],
    ["icon-512.png", 512, false],
    ["icon-maskable-512.png", 512, true],
    ["apple-touch-icon-180.png", 180, true],
    ["icon-1024.png", 1024, false]
  ];
  for (const [name, size, maskable] of jobs) {
    await sharp(Buffer.from(svg({ size, maskable }))).png().toFile(path.join(OUT, name));
    console.log("  ✓ " + name);
  }
  fs.writeFileSync(path.join(OUT, "favicon.svg"), svg({ size: 64, maskable: false }));
  console.log("  ✓ favicon.svg");
}
main();
