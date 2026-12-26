// ブラウザなしで素材を育て、簡単な斜めの光を当てた PNG を並べる。開発中の見た目確認用。
// 使い方: node tools/sheet.mjs 出力先.png [素材,素材…] [t=1] [size=512] [stages]
import { writeFileSync } from 'node:fs';
import { deflateSync, crc32 } from 'node:zlib';
import { bake } from '../src/core.js';
import { ENGINES, byId, defaults } from '../src/engines/index.js';

const [out, ids = '', T = '1', size = '512', mode = '', extra = '{}'] = process.argv.slice(2);
const list = ids ? ids.split(',').map((i) => byId[i]) : ENGINES, N = +size, tiles = [];
export function png(w, h, rgb) {
  const raw = Buffer.alloc(h * (w * 3 + 1)); for (let y = 0; y < h; y++) Buffer.from(rgb.buffer, y * w * 3, w * 3).copy(raw, y * (w * 3 + 1) + 1);
  const chunk = (t, d) => { const b = Buffer.concat([Buffer.from(t), d]), l = Buffer.alloc(4), c = Buffer.alloc(4); l.writeUInt32BE(d.length); c.writeUInt32BE(crc32(b)); return Buffer.concat([l, b, c]); };
  const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', deflateSync(raw, { level: 6 })), chunk('IEND', Buffer.alloc(0))]);
}
for (const e of list) {
  const p = { ...defaults(e), ...JSON.parse(extra) }; let s = performance.now(); const g = e.prepare(N, 7, p), a = performance.now() - s;
  for (const st of mode === 'stages' ? [1, 2, 3, 4] : [4]) {
    s = performance.now(); const m = e.render(N, g, e.time.still && T === '1' ? e.time.still : +T, p, st), b = performance.now() - s; s = performance.now(); const k = bake(m, e.tile);
    console.log(e.id, st, `準備 ${a.toFixed(0)}ms 描画 ${b.toFixed(0)}ms 焼き ${(performance.now() - s).toFixed(0)}ms`);
    const o = new Uint8Array(m.w * m.h * 3), lin = (x) => Math.pow(Math.max(0, x), 2.2);
    for (let q = 0; q < m.w * m.h; q++) {
      const nx = k.normal[q * 4] / 127.5 - 1, ny = k.normal[q * 4 + 1] / 127.5 - 1, nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny)), ao = k.normal[q * 4 + 2] / 255;
      const L = Math.max(0, -0.55 * nx + 0.5 * ny + 0.67 * nz) * 2.1 * (0.4 + 0.6 * ao) + 0.42 * ao, sp = m.metal[q] * Math.pow(Math.max(0, -0.3 * nx + 0.28 * ny + 0.91 * nz), 14) * 0.9;
      for (let i = 0; i < 3; i++) o[q * 3 + i] = Math.min(255, 255 * Math.pow(Math.max(0, lin(m.rgb[q * 3 + i]) * mixT(L, m.trans[q]) + sp * lin(m.rgb[q * 3 + i])), 1 / 2.2));
    }
    tiles.push({ w: m.w, h: m.h, o });
  }
}
function mixT(l, t) { return l * (1 - t) + 1.5 * t; }
const cols = mode === 'stages' ? 4 : Math.min(tiles.length, 3), G = 8, rows = Math.ceil(tiles.length / cols), cw = Math.max(...tiles.map((t) => t.w)), W = cols * (cw + G) - G, H = rows * (N + G) - G, img = new Uint8Array(W * H * 3).fill(20);
tiles.forEach((t, i) => { const x0 = (i % cols) * (cw + G), y0 = Math.floor(i / cols) * (N + G); for (let y = 0; y < t.h; y++) img.set(t.o.subarray(y * t.w * 3, (y + 1) * t.w * 3), ((y0 + y) * W + x0) * 3); });
writeFileSync(out, png(W, H, img));
