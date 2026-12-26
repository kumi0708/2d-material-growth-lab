// 絨毯 — 図案を結び目の格子に落とし、1 目 1 色で端から結んでいく。
import { Maps, Rng, clamp, fbm, hashf, hex, mix, mix3, mod, smooth, white } from '../core.js';
import { TAU, capsule, disc, petal } from './draw.js';

const KW = 372, KH = 248; // 結び目の数
// 0 地 1 縁の地 2 生成り 3 差し色(赤/紺) 4 金茶 5 空色 6 緑 7 輪郭の濃色
const WAYS = [
  ['#9c2b27', '#1f2c52', '#eadfc2', '#1f2c52', '#c8964a', '#5b8aa6', '#4c6b45', '#171525'],
  ['#1e3a5c', '#8f2f2a', '#e8dcc0', '#a33a2e', '#cf9f55', '#7fa9b5', '#5d7c4e', '#101a2c'],
  ['#e2d4b3', '#4a6350', '#f3ead2', '#8d3a30', '#b98740', '#5d8590', '#466447', '#33261d'],
].map((w) => w.map(hex));

function design(seed) {
  const g = new Uint8Array(KW * KH), rng = new Rng(seed + 100), cx = KW / 2 - 0.5, cy = KH / 2 - 0.5;
  const put = (x, y, c) => { // 4 分の 1 を描けば残りは鏡写し
    if (x < 0 || y < 0 || x >= KW || y >= KH) return;
    for (const a of [x, KW - 1 - x]) for (const b of [y, KH - 1 - y]) g[b * KW + a] = c;
  };
  const line = (pts, r0, r1, c) => { for (let i = 1; i < pts.length; i++) capsule(...pts[i - 1], mix(r0, r1, (i - 1) / pts.length), ...pts[i], mix(r0, r1, i / pts.length), (x, y) => put(x, y, c)); };
  const rose = (x, y, r, n, cols, a0 = 0) => { disc(x, y, r + 1, (i, j) => put(i, j, 7)); disc(x, y, r, (i, j, e, a) => { const k = petal(a + a0, n, 0.28); if (e < k) put(i, j, e < 0.26 ? cols[2] : e < 0.55 * k ? cols[1] : cols[0]); }); };
  const palmette = (x, y, r, a0, cols) => {
    disc(x, y, r + 1.2, (i, j, e, a) => { const d = Math.abs(Math.atan2(Math.sin(a - a0), Math.cos(a - a0))); if (e < (1 - 0.5 * Math.pow(d / Math.PI, 1.3)) * petal(d, 11, 0.16, 0.5) + 0.06) put(i, j, 7); });
    disc(x, y, r, (i, j, e, a) => { const d = Math.abs(Math.atan2(Math.sin(a - a0), Math.cos(a - a0))), k = (1 - 0.5 * Math.pow(d / Math.PI, 1.3)) * petal(d, 11, 0.16, 0.5); if (e < k * 0.94) put(i, j, e < 0.24 ? cols[2] : e < 0.5 ? cols[1] : e < 0.6 ? 2 : cols[0]); });
  };
  const leaf = (x, y, a, L, c) => { const p = Array.from({ length: 7 }, (_, i) => { const s = i / 6; return [x + Math.cos(a + s * 0.9) * L * s, y + Math.sin(a + s * 0.9) * L * s]; }); for (let i = 1; i < 7; i++) { const w = (s) => 0.4 + L * 0.17 * Math.sin(Math.PI * Math.pow(s, 0.7)); capsule(...p[i - 1], w((i - 1) / 6), ...p[i], w(i / 6), (u, v) => put(u, v, c)); } };
  const B = [3, 13, 47, 57]; // 外縁・細縁・主縁・細縁
  for (let y = 0; y < KH / 2; y++) for (let x = 0; x < KW / 2; x++) {
    const d = Math.min(x, y); let c = 0;
    if (d < B[0]) c = 7; else if (d < B[1]) c = d === B[0] || d === B[1] - 1 ? 7 : 2; else if (d < B[2]) c = d === B[1] || d === B[2] - 1 ? 4 : 1; else if (d < B[3]) c = d === B[2] || d === B[3] - 1 ? 7 : 2;
    put(x, y, c);
  }
  // 細縁：小花と葉
  for (const d of [(B[0] + B[1]) / 2 - 0.5, (B[2] + B[3]) / 2 - 0.5]) {
    const run = (n, len, at) => { for (let i = 0; i <= n; i++) { const [x, y] = at(d + ((len - d) * i) / n); if (i % 2 === 0) { disc(x, y, 3, (a, b, e, t) => { if (e < petal(t, 5, 0.3)) put(a, b, e < 0.4 ? 4 : i % 4 ? 5 : 3); }); } else { disc(x, y, 1.6, (a, b) => put(a, b, 6)); } } };
    run(24, KW / 2, (s) => [s, d]); run(16, KH / 2, (s) => [d, s]);
  }
  // 主縁：波うつつると、内外を向くパルメット
  const mid = (B[1] + B[2]) / 2 - 0.5, border = (n, len, at) => {
    const pts = Array.from({ length: n * 14 + 1 }, (_, i) => { const s = i / 14; return at(mid + ((len - mid) * s) / n, Math.sin(s * Math.PI) * 8.5); });
    line(pts, 1.1, 1.1, 6);
    for (let i = 0; i < n; i++) {
      const s = i + 0.5, side = i % 2 ? -1 : 1, [x, y] = at(mid + ((len - mid) * s) / n, side * -3.5), [ax, ay] = at(mid + ((len - mid) * s) / n, side * 6), a = Math.atan2(y - ay, x - ax);
      for (const k of [-1, 1]) { const [lx, ly] = at(mid + ((len - mid) * (s + 0.42 * k)) / n, side * 7 * (1 - Math.abs(k) * 0.2)); leaf(lx, ly, a + k * 1.3, 11, i % 3 ? 5 : 6); }
      if (i % 2) rose(x, y, 8, 8, [2, 3 === 1 ? 5 : 0, 4]); else palmette(x, y, 11.5, a, [0, 5, 4]);
    }
  };
  border(5, KW / 2, (s, o) => [s, mid + o]); border(3, KH / 2, (s, o) => [mid + o, s]);
  rose(mid, mid, 12, 8, [2, 0, 4], 0.4); rose(mid, mid, 6, 8, [4, 5, 7], 0.2);
  // 地のつる唐草：渦を置き、花を芯にする
  const fx = B[3], spirals = [];
  const inside = (x, y, r) => x - r > fx + 1 && y - r > fx + 1 && Math.hypot((x - cx) / 84, (y - cy) / 50) > 1 + r / 62 && Math.hypot((x - fx) / 52, (y - fx) / 40) > 1 + r / 50 && Math.hypot(x - cx + 97, y - cy) > r + 15 && Math.hypot(x - cx, y - cy + 58) > r + 9;
  for (let R = 14; R >= 4.5; R -= 0.5) for (let k = 0; k < 500; k++) { const x = rng.range(fx, cx), y = rng.range(fx, cy); if (inside(x, y, R) && spirals.every((s) => Math.hypot(s.x - x, s.y - y) > s.r + R)) spirals.push({ x, y, r: R, d: spirals.length % 2 ? 1 : -1, a: rng.f() * TAU }); }
  for (const s of spirals) {
    const pts = Array.from({ length: 40 }, (_, i) => { const u = i / 39, a = s.a + s.d * u * 8.2, r = s.r * (1 - 0.72 * u); return [s.x + Math.cos(a) * r, s.y + Math.sin(a) * r]; });
    line(pts, 0.9, 0.7, 4);
    for (let i = 2; i < 26; i += 5) { const u = i / 39, a = s.a + s.d * u * 8.2; leaf(...pts[i], a + (i % 2 ? 0.6 : -0.4) + s.d * 0.9, s.r * 0.45 + 1.5, i % 2 ? 6 : 5); }
    if (s.r > 10) palmette(s.x, s.y, s.r * 0.5, s.a, [2, 3, 4]); else rose(s.x, s.y, Math.max(2.6, s.r * 0.42), 6, [s.d > 0 ? 2 : 5, s.d > 0 ? 3 : 2, 4], s.a);
  }
  // 中央のメダリオンと四隅
  const lobes = (x, y, ox, oy, rx, ry, layers) => {
    const a = Math.atan2((y - oy) / ry, (x - ox) / rx), e = Math.hypot((x - ox) / rx, (y - oy) / ry), k = 0.84 + 0.16 * Math.pow(Math.abs(Math.cos(a * 8)), 0.55);
    for (const [s, c] of layers) if (e < k * s) return c; return -1;
  };
  for (let y = fx; y < KH / 2; y++) for (let x = fx; x < KW / 2; x++) {
    let c = lobes(x, y, cx, cy, 84, 50, [[0.42, 7], [0.45, 4], [0.7, 0], [0.73, 7], [0.76, 4], [0.955, 1], [0.985, 2], [1.02, 7]].map(([a, b]) => [a, b]));
    if (c >= 0) put(x, y, c);
    c = lobes(x, y, fx, fx, 52, 40, [[0.93, 1], [0.97, 4], [1.02, 7]]); if (c >= 0) put(x, y, c);
  }
  for (let i = 0; i <= 8; i++) { const a = Math.PI + (i / 8) * (Math.PI / 2), r = 0.82; const x = cx + Math.cos(a) * 84 * r, y = cy + Math.sin(a) * 50 * r; if (i % 2) rose(x, y, 4.2, 6, [2, 3 === 0 ? 1 : 0, 4]); else leaf(x, y, a + 1.2, 9, 5); }
  for (let i = 0; i <= 6; i++) { const a = Math.PI + (i / 6) * (Math.PI / 2), x = cx + Math.cos(a) * 84 * 0.565, y = cy + Math.sin(a) * 50 * 0.565; disc(x, y, 3.3, (u, v, e, t) => { if (e < petal(t, 5, 0.3)) put(u, v, e < 0.4 ? 4 : 2); }); }
  for (let y = 0; y < KH / 2; y++) for (let x = 0; x < KW / 2; x++) { const dx = (x - cx) / 1.35, dy = y - cy, r = Math.hypot(dx, dy) / 20, a = Math.atan2(dy, dx); if (r > 1) continue; const k = petal(a, 12, 0.2, 0.6); if (r < k) put(x, y, r < 0.2 ? 4 : r < 0.27 ? 7 : r < k * 0.6 ? 3 === 3 ? 0 : 1 : r < k * 0.68 ? 4 : 2); }
  palmette(cx - 97, cy, 13, Math.PI, [2, 3, 4]); palmette(cx, cy - 58, 9, -Math.PI / 2, [2, 3, 4]);
  rose(fx + 15, fx + 13, 8, 8, [2, 0, 4]); leaf(fx + 26, fx + 8, 0.1, 14, 5); leaf(fx + 8, fx + 24, 1.4, 12, 5); rose(fx + 36, fx + 8, 3.6, 5, [4, 0, 7]); rose(fx + 8, fx + 29, 3.6, 5, [4, 0, 7]);
  return g;
}

export default {
  id: 'carpet', cm: 240, tile: false, aspect: [3, 2],
  name: { ja: '絨毯', en: 'Knotted carpet' },
  time: { ja: (t) => `${Math.round(t * KW)} 段目（${Math.round(t * KW) * KH} 目）`, en: (t) => `Row ${Math.round(t * KW)} (${(Math.round(t * KW) * KH).toLocaleString('en')} knots)`, seconds: 14 },
  params: [
    { id: 'way', ja: '配色', en: 'Colourway', def: 0, step: 0.5 },
    { id: 'age', ja: '使い込み', en: 'Age', def: 0.35 },
    { id: 'pile', ja: '毛足', en: 'Pile', def: 0.5 },
  ],
  stages: [
    { ja: ['図案', '4 分の 1 だけ描いて鏡写しにする。1 マスが 1 つの結び目。'], en: ['The cartoon', 'One quarter is drawn and mirrored. One square is one knot.'] },
    { ja: ['結び目', '1 目ずつ毛束のふくらみを付け、色は混ぜない。'], en: ['Knots', 'Every knot is a small tuft of wool in a single dye.'] },
    { ja: ['染めむら', '糸は少しずつ染めるので、段ごとに色が揺れる（アブラッシュ）。'], en: ['Abrash', 'Yarn is dyed in small lots, so the colour drifts from row to row.'] },
    { ja: ['年月', 'すれた所は毛足が減り、色があせる。'], en: ['Age', 'Worn places lose pile and fade.'] },
  ],
  prepare(N, seed) {
    const w = (N * 3) / 2;
    return { w, d: design(seed), wool: fbm(w, N, seed + 1, 150, 200, 3, 0.8), wear: fbm(w, N, seed + 2, 4, 3, 5, 0.6), lie: fbm(w, N, seed + 3, 9, 6, 3), noise: white(w, N, seed + 4) };
  },
  render(N, g, t, p, stage) {
    const W = g.w, H = N, m = new Maps(W, H), pal = WAYS[Math.round(p.way * 2)];
    const mx = W * 0.045, my = H * 0.035, kw = (W - 2 * mx) / KW, kh = (H - 2 * my) / KH, done = t * KW;
    const warp = hex('#d9cbaa'), gap = hex('#221c16');
    for (let y = 0, q = 0; y < H; y++) for (let x = 0; x < W; x++, q++) {
      const u = (x + 0.5 - mx) / kw, v = (y + 0.5 - my) / kh, i = Math.floor(u), j = Math.floor(v);
      // 下地：張られた経糸（房になる部分も同じ糸）
      const th = v * 0.5 + 0.12 * Math.sin(u * 0.07 + hashf(j >> 1, 3, 3) * 6) * smooth(0, 5, Math.max(-u, u - KW)), tf = Math.abs(mod(th, 1) - 0.5) * 2, band = v > 0 && v < KH;
      let c = mix3(warp, gap, band ? smooth(0.45, 0.85, tf) : 1), h = band ? 0.0006 * Math.sqrt(Math.max(0, 1 - tf * tf)) : -0.001;
      c = mix3(c, gap, band ? 0.12 * (0.5 + 0.5 * Math.sin(u * 5 + th * 3)) : 0); let rough = 0.95;
      if (i >= 0 && i < KW && band && i < done) {
        const col = pal[g.d[j * KW + i]], fu = u - i - 0.5, fv = v - j - 0.5, r1 = hashf(i, j, 7);
        if (stage === 1) { const line = Math.max(Math.abs(fu), Math.abs(fv)) > 0.44 ? 0.86 : 1; c = mix3(col, [0, 0, 0], 1 - line); h = 0.001; } else {
          const e = Math.hypot(fu + (r1 - 0.5) * 0.25, fv) * 2, fresh = smooth(3, 0, done - i);
          const worn = stage >= 4 ? smooth(0.15, 1.1, g.wear[q] + p.age * 1.7 - 0.9) : 0;
          let k = 0.9 + 0.16 * (1 - e * e) + 0.13 * g.wool[q] + 0.05 * g.noise[q];
          c = [...col];
          if (stage >= 3) { const lot = hashf(i >> 2, 1, 5) * 0.6 + hashf(i >> 4, 2, 5) * 0.9 + hashf(i, 3, 5) * 0.3 - 0.9; k *= 1 + lot * 0.13 + (r1 - 0.5) * 0.12; c[0] *= 1 + lot * 0.05; c[2] *= 1 - lot * 0.06; k *= 1 + 0.1 * g.lie[q]; }
          if (stage >= 4) { const lum = (c[0] + c[1] + c[2]) / 3; c = mix3(c, mix3([lum, lum, lum], warp, 0.45), p.age * 0.28 + worn * 0.35); }
          c = [c[0] * k, c[1] * k, c[2] * k];
          h = 0.0012 + (0.0006 + 0.0016 * p.pile) * (1 - worn * 0.8) + 0.00055 * (1 - e * e) + 0.0004 * g.wool[q] * p.pile + 0.0006 * g.lie[q] * p.pile + fresh * 0.0006;
        }
      }
      m.set(q, c); m.ht[q] = h; m.rough[q] = rough;
    }
    return m;
  },
};
