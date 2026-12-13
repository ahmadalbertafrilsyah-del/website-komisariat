/**
 * Pure-JS QR Code generator (ISO/IEC 18004, Byte mode, Error Correction Level M, Versions 1-10).
 * Zero external dependencies and zero network requests — works offline, in PDF print, and on Canvas.
 */

// GF(256) exp/log tables with primitive polynomial 0x11d
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) {
    GF_EXP[i] = GF_EXP[i - 255];
  }
})();

function gfMul(a, b) {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGeneratorPoly(ecCount) {
  let poly = [1];
  for (let i = 0; i < ecCount; i++) {
    const next = new Array(poly.length + 1).fill(0);
    const factor = GF_EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], factor);
    }
    poly = next;
  }
  return poly;
}

function rsEncode(data, ecCount) {
  const gen = rsGeneratorPoly(ecCount);
  const res = new Uint8Array(data.length + ecCount);
  res.set(data);
  for (let i = 0; i < data.length; i++) {
    const coef = res[i];
    if (coef !== 0) {
      for (let j = 0; j < gen.length; j++) {
        res[i + j] ^= gfMul(gen[j], coef);
      }
    }
  }
  return res.slice(data.length);
}

// Version 1..10 specs for Error Correction Level M:
// [totalDataCodewords, ecCodewordsPerBlock, group1Blocks, group1Data, group2Blocks, group2Data]
const VERSION_SPECS_M = [
  null,
  [16, 10, 1, 16, 0, 0],   // V1 (21x21)
  [28, 16, 1, 28, 0, 0],   // V2 (25x25)
  [44, 26, 1, 44, 0, 0],   // V3 (29x29)
  [64, 18, 2, 32, 0, 0],   // V4 (33x33)
  [86, 24, 2, 43, 0, 0],   // V5 (37x37)
  [108, 16, 4, 27, 0, 0],  // V6 (41x41)
  [124, 18, 4, 31, 0, 0],  // V7 (45x45)
  [154, 22, 2, 38, 2, 39], // V8 (49x49)
  [182, 22, 3, 36, 2, 37], // V9 (53x53)
  [216, 26, 4, 43, 1, 44], // V10 (57x57)
];

const ALIGNMENT_POSITIONS = [
  null,
  [],
  [6, 18],
  [6, 22],
  [6, 26],
  [6, 30],
  [6, 34],
  [6, 22, 38],
  [6, 24, 42],
  [6, 26, 46],
  [6, 28, 50],
];

const REMAINDER_BITS = [0, 0, 7, 7, 7, 7, 7, 0, 0, 0, 0];

function encodeUtf8Bytes(str) {
  if (typeof TextEncoder !== "undefined") {
    return Array.from(new TextEncoder().encode(str));
  }
  const bytes = [];
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i);
    if (code < 0x80) bytes.push(code);
    else if (code < 0x800) {
      bytes.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
    } else {
      bytes.push(
        0xe0 | (code >> 12),
        0x80 | ((code >> 6) & 0x3f),
        0x80 | (code & 0x3f)
      );
    }
  }
  return bytes;
}

function selectVersion(byteLen) {
  for (let v = 1; v <= 10; v++) {
    const countBits = v <= 9 ? 8 : 16;
    const capacityBits = VERSION_SPECS_M[v][0] * 8;
    if (4 + countBits + byteLen * 8 <= capacityBits) {
      return v;
    }
  }
  return 10;
}

function buildCodewords(bytes, version) {
  const [totalData, ecPerBlock, g1Blocks, g1Data, g2Blocks, g2Data] =
    VERSION_SPECS_M[version];
  const countBits = version <= 9 ? 8 : 16;
  const maxBytes = Math.floor((totalData * 8 - 4 - countBits) / 8);
  const payload = bytes.slice(0, maxBytes);

  const bits = [];
  const pushBits = (val, len) => {
    for (let i = len - 1; i >= 0; i--) {
      bits.push((val >> i) & 1);
    }
  };

  pushBits(0b0100, 4); // Byte mode
  pushBits(payload.length, countBits);
  for (const b of payload) pushBits(b, 8);

  const totalDataBits = totalData * 8;
  const termLen = Math.min(4, totalDataBits - bits.length);
  pushBits(0, termLen);
  while (bits.length % 8 !== 0) bits.push(0);

  const dataBytes = [];
  for (let i = 0; i < bits.length; i += 8) {
    let byte = 0;
    for (let j = 0; j < 8; j++) byte = (byte << 1) | bits[i + j];
    dataBytes.push(byte);
  }

  let padIdx = 0;
  while (dataBytes.length < totalData) {
    dataBytes.push(padIdx % 2 === 0 ? 0xec : 0x11);
    padIdx++;
  }

  const dataBlocks = [];
  const ecBlocks = [];
  let offset = 0;

  for (let i = 0; i < g1Blocks; i++) {
    const slice = dataBytes.slice(offset, offset + g1Data);
    offset += g1Data;
    dataBlocks.push(slice);
    ecBlocks.push(Array.from(rsEncode(slice, ecPerBlock)));
  }
  for (let i = 0; i < g2Blocks; i++) {
    const slice = dataBytes.slice(offset, offset + g2Data);
    offset += g2Data;
    dataBlocks.push(slice);
    ecBlocks.push(Array.from(rsEncode(slice, ecPerBlock)));
  }

  const interleaved = [];
  const maxDataLen = Math.max(g1Data, g2Data);
  for (let i = 0; i < maxDataLen; i++) {
    for (const blk of dataBlocks) {
      if (i < blk.length) interleaved.push(blk[i]);
    }
  }
  for (let i = 0; i < ecPerBlock; i++) {
    for (const ec of ecBlocks) {
      interleaved.push(ec[i]);
    }
  }

  const allBits = [];
  for (const b of interleaved) {
    for (let i = 7; i >= 0; i--) allBits.push((b >> i) & 1);
  }
  for (let i = 0; i < REMAINDER_BITS[version]; i++) allBits.push(0);
  return allBits;
}

function createEmptyMatrix(size) {
  return Array.from({ length: size }, () => new Int8Array(size).fill(-1));
}

function placeFinder(modules, isFunc, row, col) {
  const size = modules.length;
  for (let r = -1; r <= 7; r++) {
    for (let c = -1; c <= 7; c++) {
      const rr = row + r;
      const cc = col + c;
      if (rr < 0 || rr >= size || cc < 0 || cc >= size) continue;
      const onBorder = r === -1 || r === 7 || c === -1 || c === 7;
      const dark =
        !onBorder &&
        (r === 0 ||
          r === 6 ||
          c === 0 ||
          c === 6 ||
          (r >= 2 && r <= 4 && c >= 2 && c <= 4));
      modules[rr][cc] = dark ? 1 : 0;
      isFunc[rr][cc] = 1;
    }
  }
}

function placeAlignment(modules, isFunc, row, col) {
  for (let r = -2; r <= 2; r++) {
    for (let c = -2; c <= 2; c++) {
      const dark =
        Math.abs(r) === 2 || Math.abs(c) === 2 || (r === 0 && c === 0);
      modules[row + r][col + c] = dark ? 1 : 0;
      isFunc[row + r][col + c] = 1;
    }
  }
}

function placeFormatBits(modules, mask) {
  const size = modules.length;
  // EC Level M = 00
  const data = (0b00 << 3) | mask;
  let rem = data << 10;
  const poly = 0x537;
  for (let i = 14; i >= 10; i--) {
    if ((rem >> i) & 1) rem ^= poly << (i - 10);
  }
  const bits = ((data << 10) | rem) ^ 0x5412;

  for (let i = 0; i <= 5; i++) modules[8][i] = (bits >> (14 - i)) & 1;
  modules[8][7] = (bits >> 8) & 1;
  modules[8][8] = (bits >> 7) & 1;
  modules[7][8] = (bits >> 6) & 1;
  for (let i = 9; i <= 14; i++) modules[14 - i][8] = (bits >> (14 - i)) & 1;

  for (let i = 0; i <= 7; i++) modules[size - 1 - i][8] = (bits >> (14 - i)) & 1;
  for (let i = 8; i <= 14; i++) modules[8][size - 15 + i] = (bits >> (14 - i)) & 1;
}

function placeVersionBits(modules, version) {
  if (version < 7) return;
  const size = modules.length;
  let rem = version << 12;
  const poly = 0x1f25;
  for (let i = 17; i >= 12; i--) {
    if ((rem >> i) & 1) rem ^= poly << (i - 12);
  }
  const bits = (version << 12) | rem;
  for (let i = 0; i < 18; i++) {
    const bit = (bits >> i) & 1;
    const r = Math.floor(i / 3);
    const c = size - 11 + (i % 3);
    modules[r][c] = bit;
    modules[c][r] = bit;
  }
}

function maskCondition(mask, r, c) {
  switch (mask) {
    case 0: return (r + c) % 2 === 0;
    case 1: return r % 2 === 0;
    case 2: return c % 3 === 0;
    case 3: return (r + c) % 3 === 0;
    case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
    case 5: return ((r * c) % 2) + ((r * c) % 3) === 0;
    case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
    case 7: return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
    default: return false;
  }
}

function evaluatePenalty(modules) {
  const size = modules.length;
  let penalty = 0;

  for (let r = 0; r < size; r++) {
    let runColor = modules[r][0];
    let runLen = 1;
    for (let c = 1; c < size; c++) {
      if (modules[r][c] === runColor) {
        runLen++;
      } else {
        if (runLen >= 5) penalty += 3 + (runLen - 5);
        runColor = modules[r][c];
        runLen = 1;
      }
    }
    if (runLen >= 5) penalty += 3 + (runLen - 5);
  }

  for (let c = 0; c < size; c++) {
    let runColor = modules[0][c];
    let runLen = 1;
    for (let r = 1; r < size; r++) {
      if (modules[r][c] === runColor) {
        runLen++;
      } else {
        if (runLen >= 5) penalty += 3 + (runLen - 5);
        runColor = modules[r][c];
        runLen = 1;
      }
    }
    if (runLen >= 5) penalty += 3 + (runLen - 5);
  }

  for (let r = 0; r < size - 1; r++) {
    for (let c = 0; c < size - 1; c++) {
      const v = modules[r][c];
      if (
        v === modules[r][c + 1] &&
        v === modules[r + 1][c] &&
        v === modules[r + 1][c + 1]
      ) {
        penalty += 3;
      }
    }
  }

  return penalty;
}

/**
 * Menghasilkan matriks boolean QR Code untuk teks/URL apa pun.
 * @param {string} text
 * @returns {boolean[][]}
 */
export function generateQrMatrix(text) {
  const bytes = encodeUtf8Bytes(String(text || ""));
  const version = selectVersion(bytes.length);
  const size = 17 + 4 * version;
  const codewords = buildCodewords(bytes, version);

  const baseModules = createEmptyMatrix(size);
  const isFunc = Array.from({ length: size }, () => new Uint8Array(size));

  placeFinder(baseModules, isFunc, 0, 0);
  placeFinder(baseModules, isFunc, 0, size - 7);
  placeFinder(baseModules, isFunc, size - 7, 0);

  for (let i = 8; i < size - 8; i++) {
    if (!isFunc[6][i]) {
      baseModules[6][i] = i % 2 === 0 ? 1 : 0;
      isFunc[6][i] = 1;
    }
    if (!isFunc[i][6]) {
      baseModules[i][6] = i % 2 === 0 ? 1 : 0;
      isFunc[i][6] = 1;
    }
  }

  const align = ALIGNMENT_POSITIONS[version];
  for (let i = 0; i < align.length; i++) {
    for (let j = 0; j < align.length; j++) {
      const r = align[i];
      const c = align[j];
      if (isFunc[r][c]) continue;
      placeAlignment(baseModules, isFunc, r, c);
    }
  }

  // Dark module & reserve format/version areas
  baseModules[4 * version + 9][8] = 1;
  isFunc[4 * version + 9][8] = 1;

  for (let i = 0; i <= 8; i++) {
    isFunc[8][i] = 1;
    isFunc[i][8] = 1;
    if (i < 8) {
      isFunc[8][size - 1 - i] = 1;
      isFunc[size - 1 - i][8] = 1;
    }
  }

  if (version >= 7) {
    for (let i = 0; i < 6; i++) {
      for (let j = 0; j < 3; j++) {
        isFunc[i][size - 11 + j] = 1;
        isFunc[size - 11 + j][i] = 1;
      }
    }
  }

  // Place data bits in zig-zag
  let bitIdx = 0;
  let upward = true;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < size; vert++) {
      const r = upward ? size - 1 - vert : vert;
      for (let lr = 0; lr < 2; lr++) {
        const c = right - lr;
        if (!isFunc[r][c]) {
          baseModules[r][c] = bitIdx < codewords.length ? codewords[bitIdx++] : 0;
        }
      }
    }
    upward = !upward;
  }

  let bestMask = 0;
  let bestPenalty = Infinity;
  let bestMatrix = null;

  for (let mask = 0; mask < 8; mask++) {
    const candidate = baseModules.map((row) => Int8Array.from(row));
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (!isFunc[r][c] && maskCondition(mask, r, c)) {
          candidate[r][c] ^= 1;
        }
      }
    }
    placeFormatBits(candidate, mask);
    placeVersionBits(candidate, version);
    const p = evaluatePenalty(candidate);
    if (p < bestPenalty) {
      bestPenalty = p;
      bestMask = mask;
      bestMatrix = candidate;
    }
  }

  return bestMatrix.map((row) => Array.from(row, (v) => v === 1));
}

/**
 * Menggambar QR Code langsung ke Canvas 2D (untuk ekspor PNG).
 */
export function drawQrToCanvas(ctx, text, x, y, size, fg = "#0f172a", bg = "#ffffff") {
  const matrix = generateQrMatrix(text);
  const count = matrix.length;
  const quiet = 2;
  const total = count + quiet * 2;
  const cell = size / total;

  ctx.fillStyle = bg;
  ctx.fillRect(x, y, size, size);

  ctx.fillStyle = fg;
  for (let r = 0; r < count; r++) {
    for (let c = 0; c < count; c++) {
      if (matrix[r][c]) {
        const rx = x + (c + quiet) * cell;
        const ry = y + (r + quiet) * cell;
        ctx.fillRect(rx, ry, Math.ceil(cell), Math.ceil(cell));
      }
    }
  }
}

/**
 * Menghasilkan data URI SVG untuk QR Code (instan, tajam, dan selalu muncul saat cetak PDF).
 */
export function generateQrSvgDataUrl(text, fg = "#0f172a", bg = "#ffffff") {
  const matrix = generateQrMatrix(text);
  const count = matrix.length;
  const quiet = 2;
  const total = count + quiet * 2;
  let paths = "";
  for (let r = 0; r < count; r++) {
    for (let c = 0; c < count; c++) {
      if (matrix[r][c]) {
        paths += `M${c + quiet},${r + quiet}h1v1h-1z`;
      }
    }
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" shape-rendering="crispEdges"><rect width="${total}" height="${total}" fill="${bg}"/><path d="${paths}" fill="${fg}"/></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}
