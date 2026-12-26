/* ============================================================
   QR — générateur de code QR autonome (aucune dépendance)
   Utilisé pour faire rejoindre les spectateurs en scannant un
   code affiché sur l'écran de l'émetteur ou sur le projecteur.
   - mode octet (UTF-8), versions 1 à 15, niveaux L/M/Q/H
   - choix automatique de la version la plus petite
   API : SLQR.matrix(text, ecl)  -> { size, modules:[][] booléens }
         SLQR.svg(text, opts)   -> chaîne SVG
         SLQR.canvas(canvas, text, opts)
   ============================================================ */
(function (global) {
  "use strict";

  const TOTAL_ECC_CODEWORDS = [
  [7, 10, 13, 17],
  [10, 16, 22, 28],
  [15, 26, 36, 44],
  [20, 36, 52, 64],
  [26, 48, 72, 88],
  [36, 64, 96, 112],
  [40, 72, 108, 130],
  [48, 88, 132, 156],
  [60, 110, 160, 192],
  [72, 130, 192, 224],
  [80, 150, 224, 264],
  [96, 176, 260, 308],
  [104, 198, 288, 352],
  [120, 216, 320, 384],
  [132, 240, 360, 432],
];
const NUM_ERROR_CORRECTION_BLOCKS = [
  [1, 1, 1, 1],
  [1, 1, 1, 1],
  [1, 1, 2, 2],
  [1, 2, 2, 4],
  [1, 2, 4, 4],
  [2, 4, 4, 4],
  [2, 4, 6, 5],
  [2, 4, 6, 6],
  [2, 5, 8, 8],
  [4, 5, 8, 8],
  [4, 5, 8, 11],
  [4, 8, 10, 11],
  [4, 9, 12, 16],
  [4, 9, 16, 16],
  [6, 10, 12, 18],
];

  const ECL_INDEX = { L: 0, M: 1, Q: 2, H: 3 };
  const ECL_BITS = { L: 1, M: 0, Q: 3, H: 2 }; // indicateur 2 bits du format

  /* ---------- Galois GF(256), polynôme primitif 0x11D ---------- */
  function gfMul(x, y) {
    let z = 0;
    for (let i = 7; i >= 0; i--) {
      z = (z << 1) ^ ((z >>> 7) * 0x11d);
      z ^= ((y >>> i) & 1) * x;
    }
    return z & 0xff;
  }
  function rsDivisor(degree) {
    const result = new Array(degree).fill(0);
    result[degree - 1] = 1;
    let root = 1;
    for (let i = 0; i < degree; i++) {
      for (let j = 0; j < degree; j++) {
        result[j] = gfMul(result[j], root);
        if (j + 1 < degree) result[j] ^= result[j + 1];
      }
      root = gfMul(root, 0x02);
    }
    return result;
  }
  function rsRemainder(data, divisor) {
    const result = new Array(divisor.length).fill(0);
    for (const b of data) {
      const factor = b ^ result.shift();
      result.push(0);
      divisor.forEach((coef, i) => { result[i] ^= gfMul(coef, factor); });
    }
    return result;
  }

  /* ---------- Utilitaires ---------- */
  function utf8Bytes(str) {
    if (typeof TextEncoder !== "undefined") return Array.from(new TextEncoder().encode(str));
    const out = [];
    for (const ch of unescape(encodeURIComponent(str))) out.push(ch.charCodeAt(0));
    return out;
  }
  function numRawDataModules(ver) {
    let result = (16 * ver + 128) * ver + 64;
    if (ver >= 2) {
      const numAlign = Math.floor(ver / 7) + 2;
      result -= (25 * numAlign - 10) * numAlign - 55;
      if (ver >= 7) result -= 36;
    }
    return result;
  }
  function alignmentPositions(ver, size) {
    if (ver === 1) return [];
    const numAlign = Math.floor(ver / 7) + 2;
    const step = ver === 32 ? 26 : Math.ceil((ver * 4 + 4) / (numAlign * 2 - 2)) * 2;
    const result = [6];
    for (let pos = size - 7; result.length < numAlign; pos -= step) result.splice(1, 0, pos);
    return result;
  }

  /* ---------- Construction de la matrice ---------- */
  function matrix(text, eclName) {
    const ecl = ECL_INDEX[eclName] === undefined ? 1 : ECL_INDEX[eclName];
    const data = utf8Bytes(String(text));

    /* 1. plus petite version qui accueille les données (mode octet) */
    let ver, capacityBits = 0, ccBits = 8;
    for (ver = 1; ver <= 15; ver++) {
      const rawBits = Math.floor(numRawDataModules(ver) / 8) * 8; // mots de code complets
      const eccBits = TOTAL_ECC_CODEWORDS[ver - 1][ecl] * 8;
      ccBits = ver <= 9 ? 8 : 16;
      const avail = rawBits - eccBits - 4 - ccBits;
      if (data.length * 8 <= avail) { capacityBits = rawBits - eccBits; break; }
    }
    if (ver > 15) throw new Error("Texte trop long pour un QR (15 versions)");

    /* 2. flux de bits : mode octet, longueur, données, terminateur, remplissage */
    const bits = [];
    const push = (val, len) => { for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1); };
    push(0x4, 4);
    push(data.length, ccBits);
    data.forEach(b => push(b, 8));
    push(0, Math.min(4, capacityBits - bits.length));
    push(0, (8 - (bits.length % 8)) % 8);
    for (let pad = 0xec; bits.length < capacityBits; pad ^= 0xec ^ 0x11) push(pad, 8);

    /* 3. mots de code (octets) + correction d'erreur + entrelacement */
    const dataCodewords = [];
    for (let i = 0; i < bits.length; i += 8) {
      let byte = 0;
      for (let j = 0; j < 8; j++) byte = (byte << 1) | bits[i + j];
      dataCodewords.push(byte);
    }
    const numBlocks = NUM_ERROR_CORRECTION_BLOCKS[ver - 1][ecl];
    const eccLen = TOTAL_ECC_CODEWORDS[ver - 1][ecl] / numBlocks; // correction par bloc
    const rawCodewords = Math.floor(numRawDataModules(ver) / 8);
    const numShortBlocks = numBlocks - (rawCodewords % numBlocks);
    const shortBlockLen = Math.floor(rawCodewords / numBlocks);
    const divisor = rsDivisor(eccLen);
    const blocks = [];
    for (let i = 0, k = 0; i < numBlocks; i++) {
      const len = shortBlockLen - eccLen + (i < numShortBlocks ? 0 : 1);
      const dat = dataCodewords.slice(k, k + len);
      k += len;
      const ecc = rsRemainder(dat, divisor);
      if (i < numShortBlocks) dat.push(0); // bloc court : place réservée, non émise
      blocks.push(dat.concat(ecc));
    }
    const finalCodewords = [];
    for (let i = 0; i < blocks[0].length; i++) {
      blocks.forEach((block, j) => {
        if (i !== shortBlockLen - eccLen || j >= numShortBlocks) finalCodewords.push(block[i]);
      });
    }

    /* 4. dessin des modules */
    const size = ver * 4 + 17;
    const modules = Array.from({ length: size }, () => new Array(size).fill(false));
    const isFunction = Array.from({ length: size }, () => new Array(size).fill(false));
    const setFn = (x, y, dark) => {
      if (x < 0 || x >= size || y < 0 || y >= size) return;
      modules[y][x] = !!dark; isFunction[y][x] = true;
    };

    /* motifs de synchronisation */
    for (let i = 0; i < size; i++) { setFn(6, i, i % 2 === 0); setFn(i, 6, i % 2 === 0); }
    /* motifs de repérage (finder) + séparateurs */
    const drawFinder = (cx, cy) => {
      for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
        const dist = Math.max(Math.abs(dx), Math.abs(dy));
        setFn(cx + dx, cy + dy, dist !== 2 && dist !== 4);
      }
    };
    drawFinder(3, 3); drawFinder(size - 4, 3); drawFinder(3, size - 4);
    /* motifs d'alignement */
    const align = alignmentPositions(ver, size);
    align.forEach((ax, i) => align.forEach((ay, j) => {
      if ((i === 0 && j === 0) || (i === 0 && j === align.length - 1) || (i === align.length - 1 && j === 0)) return;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
        setFn(ax + dx, ay + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
      }
    }));
    /* réserve les zones d'information de format / version */
    const drawFormat = (mask) => {
      const data5 = (ECL_BITS[eclName] !== undefined ? ECL_BITS[eclName] : 0) << 3 | mask;
      let rem = data5;
      for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
      const bitsf = (data5 << 10 | rem) ^ 0x5412;
      const bit = i => ((bitsf >>> i) & 1) !== 0;
      for (let i = 0; i <= 5; i++) setFn(8, i, bit(i));
      setFn(8, 7, bit(6)); setFn(8, 8, bit(7)); setFn(7, 8, bit(8));
      for (let i = 9; i < 15; i++) setFn(14 - i, 8, bit(i));
      for (let i = 0; i < 8; i++) setFn(size - 1 - i, 8, bit(i));
      for (let i = 8; i < 15; i++) setFn(8, size - 15 + i, bit(i));
      setFn(8, size - 8, true); // module toujours sombre
    };
    drawFormat(0);
    if (ver >= 7) {
      let rem = ver;
      for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
      const bitsv = ver << 12 | rem;
      for (let i = 0; i < 18; i++) {
        const bit = ((bitsv >>> i) & 1) !== 0;
        const a = size - 11 + (i % 3), b = Math.floor(i / 3);
        setFn(a, b, bit); setFn(b, a, bit);
      }
    }

    /* 5. placement des données en zigzag */
    let bitIndex = 0;
    for (let right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (let vert = 0; vert < size; vert++) {
        for (let j = 0; j < 2; j++) {
          const x = right - j;
          const upward = ((right + 1) & 2) === 0;
          const y = upward ? size - 1 - vert : vert;
          if (!isFunction[y][x] && bitIndex < finalCodewords.length * 8) {
            modules[y][x] = ((finalCodewords[bitIndex >> 3] >>> (7 - (bitIndex & 7))) & 1) !== 0;
            bitIndex++;
          }
        }
      }
    }

    /* 6. masque : on retient celui qui « aplatit » le mieux la pénalité */
    const applyMask = (mask) => {
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        if (isFunction[y][x]) continue;
        let inv;
        switch (mask) {
          case 0: inv = (x + y) % 2 === 0; break;
          case 1: inv = y % 2 === 0; break;
          case 2: inv = x % 3 === 0; break;
          case 3: inv = (x + y) % 3 === 0; break;
          case 4: inv = (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0; break;
          case 5: inv = ((x * y) % 2) + ((x * y) % 3) === 0; break;
          case 6: inv = (((x * y) % 2) + ((x * y) % 3)) % 2 === 0; break;
          default: inv = (((x + y) % 2) + ((x * y) % 3)) % 2 === 0; break;
        }
        if (inv) modules[y][x] = !modules[y][x];
      }
    };
    const penalty = () => {
      let score = 0;
      const line = arr => {
        for (let i = 0; i < arr.length; i++) {
          let run = 1;
          while (i + run < arr.length && arr[i + run] === arr[i]) run++;
          if (run >= 5) score += 3 + (run - 5);
        }
        for (let i = 0; i + 10 < arr.length; i++) {
          const w = arr.slice(i, i + 11).map(v => (v ? 1 : 0)).join("");
          if (w === "10111010000" || w === "00001011101") score += 40;
        }
      };
      for (let y = 0; y < size; y++) line(modules[y]);
      for (let x = 0; x < size; x++) line(modules.map(row => row[x]));
      for (let y = 0; y < size - 1; y++) for (let x = 0; x < size - 1; x++) {
        const v = modules[y][x];
        if (v === modules[y][x + 1] && v === modules[y + 1][x] && v === modules[y + 1][x + 1]) score += 3;
      }
      let dark = 0;
      modules.forEach(row => row.forEach(v => { if (v) dark++; }));
      const total = size * size;
      score += Math.floor(Math.abs(dark * 20 - total * 10) / total) * 10;
      return score;
    };
    let bestMask = 0, bestScore = Infinity, snapshot = null;
    for (let mask = 0; mask < 8; mask++) {
      applyMask(mask);
      drawFormat(mask);
      const s = penalty();
      if (s < bestScore) { bestScore = s; bestMask = mask; snapshot = modules.map(r => r.slice()); }
      applyMask(mask); // annule le masque (XOR involutif)
    }
    for (let y = 0; y < size; y++) modules[y] = snapshot[y];
    drawFormat(bestMask);
    return { size, modules, version: ver, mask: bestMask };
  }

  /* ---------- Sorties ---------- */
  function svg(text, opts) {
    opts = opts || {};
    const margin = opts.margin === undefined ? 4 : opts.margin;
    const dark = opts.dark || "#12263a";
    const light = opts.light || "#ffffff";
    const m = matrix(text, opts.ecl || "M");
    const dim = m.size + margin * 2;
    let path = "";
    for (let y = 0; y < m.size; y++) {
      for (let x = 0; x < m.size; x++) {
        if (m.modules[y][x]) path += "M" + (x + margin) + "," + (y + margin) + "h1v1h-1z";
      }
    }
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + dim + " " + dim +
      '" shape-rendering="crispEdges" role="img" aria-label="Code QR">' +
      '<rect width="' + dim + '" height="' + dim + '" fill="' + light + '"/>' +
      '<path d="' + path + '" fill="' + dark + '"/></svg>';
  }
  function canvas(cv, text, opts) {
    opts = opts || {};
    const m = matrix(text, opts.ecl || "M");
    const margin = opts.margin === undefined ? 4 : opts.margin;
    const scale = Math.max(1, Math.floor((opts.size || 320) / (m.size + margin * 2)));
    const dim = (m.size + margin * 2) * scale;
    cv.width = dim; cv.height = dim;
    const ctx = cv.getContext("2d");
    ctx.fillStyle = opts.light || "#ffffff";
    ctx.fillRect(0, 0, dim, dim);
    ctx.fillStyle = opts.dark || "#12263a";
    for (let y = 0; y < m.size; y++) for (let x = 0; x < m.size; x++) {
      if (m.modules[y][x]) ctx.fillRect((x + margin) * scale, (y + margin) * scale, scale, scale);
    }
    cv.style.width = "100%"; cv.style.height = "auto";
    return cv;
  }

  global.SLQR = { matrix, svg, canvas };
})(typeof window !== "undefined" ? window : globalThis);
