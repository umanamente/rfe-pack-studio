// Turns a TTF, OTF or WOFF font into the font file of a retexture pack. The browser draws the characters,
// so every font that it can show works. See PackFont.cs for the format.
const HEIGHT = 64, SPREAD = 7, FINE = 4;

/** Latin, Greek, Cyrillic, punctuation and simple signs: whatever of them the font has. */
const RANGES = [[0x20, 0x7e], [0xa0, 0x17f], [0x218, 0x21b], [0x384, 0x3ce], [0x400, 0x45f], [0x490, 0x493], [0x1e9e, 0x1e9e], [0x2010, 0x2026], [0x2030, 0x203a],
  [0x20ac, 0x20bf], [0x2190, 0x2193], [0x2212, 0x2212], [0x2248, 0x2265], [0x25a0, 0x25cf]];

// Squared distance to the nearest marked cell along one line (Felzenszwalb and Huttenlocher).
function line(f, n, d, v, z) {
  let k = 0; v[0] = 0; z[0] = -Infinity; z[1] = Infinity;
  for (let q = 1; q < n; q++) {
    let s;
    do { const r = v[k]; s = (f[q] - f[r] + q * q - r * r) / (q - r) / 2; } while (s <= z[k] && --k > -1);
    v[++k] = q; z[k] = s; z[k + 1] = Infinity;
  }
  for (let q = 0, k = 0; q < n; q++) { while (z[k + 1] < q) k++; const r = v[k]; d[q] = f[r] + (q - r) ** 2; }
}
function distances(marked, w, h) {
  const far = 1e10, grid = Float64Array.from(marked, m => m ? 0 : far), n = Math.max(w, h), f = new Float64Array(n), d = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1);
  for (let x = 0; x < w; x++) { for (let y = 0; y < h; y++) f[y] = grid[y * w + x]; line(f, h, d, v, z); for (let y = 0; y < h; y++) grid[y * w + x] = d[y]; }
  for (let y = 0; y < h; y++) { for (let x = 0; x < w; x++) f[x] = grid[y * w + x]; line(f, w, d, v, z); for (let x = 0; x < w; x++) grid[y * w + x] = Math.sqrt(d[x]); }
  return grid;
}

/** Returns the bytes of the font file. `weight` picks a weight of a variable font. */
export async function bake(data, weight = 500) {
  const family = 'pack' + Math.random().toString(36).slice(2), face = new FontFace(family, data, { weight: '100 900' });
  document.fonts.add(await face.load());
  try {
    const context = new OffscreenCanvas(1, 1).getContext('2d', { willReadFrequently: true }), canvas = context.canvas;
    // A character that the font lacks comes from the next family, so its width differs between two of them.
    const has = c => { const [a, b] = ['monospace', 'serif'].map(other => { context.font = `${weight} 100px ${family}, ${other}`; const m = context.measureText(c); return [m.width, m.actualBoundingBoxAscent, m.actualBoundingBoxRight].join(); }); return a === b; };
    context.font = `${weight} 1000px ${family}`;
    const whole = context.measureText('x'), rise = whole.fontBoundingBoxAscent, line = rise + whole.fontBoundingBoxDescent;
    const size = (HEIGHT - 4) * FINE * 1000 / line, base = 2 * FINE + rise * size / 1000, font = `${weight} ${size}px ${family}`;
    const heads = [], parts = [];
    for (const [first, last] of RANGES) for (let code = first; code <= last; code++) {
      const c = String.fromCharCode(code);
      if (!has(c)) continue;
      context.font = font;
      const m = context.measureText(c), empty = !(m.actualBoundingBoxRight + m.actualBoundingBoxLeft > 0) || /\s/.test(c);
      const left = empty ? 0 : Math.floor(-m.actualBoundingBoxLeft / FINE) - SPREAD, width = empty ? 0 : Math.ceil(m.actualBoundingBoxRight / FINE) + SPREAD - left;
      heads.push(`${code} ${width} ${left} ${+(m.width / FINE).toFixed(2)}\n`);
      if (empty) continue;
      const w = width * FINE, h = HEIGHT * FINE;
      canvas.width = w; canvas.height = h;
      context.font = font;
      context.fillText(c, -left * FINE, base);
      const pixels = context.getImageData(0, 0, w, h).data, inside = new Uint8Array(w * h);
      for (let i = 0; i < inside.length; i++) inside[i] = pixels[i * 4 + 3] > 127;
      const out = distances(inside, w, h), into = distances(inside.map(m => 1 - m), w, h), glyph = new Uint8Array(width * HEIGHT);
      for (let y = 0; y < HEIGHT; y++) for (let x = 0; x < width; x++) {
        let sum = 0;
        for (let j = 0; j < FINE; j++) for (let i = 0; i < FINE; i++) { const at = (y * FINE + j) * w + x * FINE + i; sum += into[at] - out[at]; }
        glyph[y * width + x] = Math.max(0, Math.min(255, Math.round(127.5 + sum / FINE ** 3 / SPREAD * 127.5)));
      }
      parts.push(glyph);
    }
    const file = new Blob([`RFE font 1\n${HEIGHT}\n${heads.length}\n${heads.join('')}`, ...parts]).stream().pipeThrough(new CompressionStream('gzip'));
    return new Uint8Array(await new Response(file).arrayBuffer());
  } finally { document.fonts.delete(face); }
}
