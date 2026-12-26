// ステンドグラス — 円を 12 に折りたたんで石の窓割りを決め、ガラス片を鉛でつなぐ。
import { Maps, Rng, TAU, clamp, fbm, hash, hashf, hex, mix, mix3, smooth, worley } from '../core.js';

const F = 12;
const circ = (x, y, cx, cy, r) => Math.hypot(x - cx, y - cy) - r;
/** n 枚の花形。丸を n 個合わせた窓 */
const foil = (x, y, cx, cy, R, n, a0) => { let d = 9; for (let i = 0; i < n; i++) { const a = a0 + (i / n) * TAU; d = Math.min(d, circ(x, y, cx + Math.cos(a) * R * 0.52, cy + Math.sin(a) * R * 0.52, R * 0.47)); } return Math.min(d, circ(x, y, cx, cy, R * 0.5)); };
/** 上が尖った縦長の窓。x が外向き */
const lancet = (x, y, x0, x1, w) => { const k = clamp((x - x0) / (x1 - x0)), ww = w * (0.62 + 0.38 * k), tip = smooth(0.72, 1, k); return Math.max(Math.abs(y) - ww * Math.sqrt(1 - tip * tip * 0.96), x0 - x, x - x1); };

/** 点ごとに { d: 石のふちまで(負なら中), id: 片の番号, lead: 鉛線まで, kind } */
function rose(x, y) {
  const r = Math.hypot(x, y); let a = Math.atan2(y, x); const sect = TAU / F, k = Math.round(a / sect), la = a - k * sect, u = Math.cos(la) * r, v = Math.sin(la) * r;
  const k2 = Math.floor(a / sect), lb = a - (k2 + 0.5) * sect, u2 = Math.cos(lb) * r, v2 = Math.sin(lb) * r;
  let best = { d: 9, id: 0, lead: 9, kind: 0 };
  const hit = (d, id, lead, kind) => { if (d < best.d) best = { d, id, lead, kind }; };
  { // 中心の花
    const d = r - 0.078, pa = (Math.abs(((a / TAU) * 6 + 60) % 1 - 0.5) / 6) * TAU * r, p = 0.066 * (0.72 + 0.28 * Math.abs(Math.cos(a * 3))), seg = Math.floor((a / TAU) * 6 + 6.5);
    if (r < 0.026) hit(d, 1, 0.026 - r, 1); else if (r < p) hit(d, 10 + (seg % 6), Math.min(r - 0.026, (p - r) * 1.0, r * Math.abs(Math.sin(a * 3)) * 0.0 + (0.5 / 6 * TAU * r - pa)), 2); else hit(d, 3, r - p, 3);
  }
  { // 12 枚の花弁
    const d = lancet(u, v, 0.093, 0.21, 0.012 + u * 0.128), band = u < 0.128 ? 0 : u < 0.168 ? 1 : 2, m = circ(u, v, 0.15, 0, 0.0165);
    if (m < 0) hit(d, 40 + (k & 15), -m, 4); else hit(d, 60 + (k & 15) * 8 + band * 2 + (v > 0 ? 1 : 0), Math.min(Math.abs(u - 0.128), Math.abs(u - 0.168), Math.abs(v), m), 5 + band);
  }
  { // 12 個の六つ葉
    const cx = 0.267, R = 0.0575, d = foil(u2, v2, cx, 0, R, 6, 0), c = circ(u2, v2, cx, 0, 0.022), ca = Math.atan2(v2, u2 - cx), cr = Math.hypot(u2 - cx, v2), seg = Math.round((ca / TAU) * 6 + 6) % 6;
    if (c < 0) hit(d, 200 + (k2 & 15), -c, 8); else hit(d, 220 + (k2 & 15) * 8 + seg, Math.min(c, (Math.abs(Math.abs(((ca / TAU) * 6 + 60) % 1 - 0.5)) / 6) * TAU * cr), 9 + (seg & 1));
  }
  { // 六つ葉のあいだの小窓
    hit(circ(u, v, 0.2315, 0, 0.0115), 400 + (k & 15), 9, 11); hit(circ(u, v, 0.313, 0, 0.0125), 420 + (k & 15), 9, 11);
  }
  { // 外周 24 の尖頭窓
    const s = TAU / 24, k3 = Math.floor(a / s), lc = a - (k3 + 0.5) * s, U = Math.cos(lc) * r, V = Math.sin(lc) * r, d = lancet(U, V, 0.337, 0.44, U * 0.1185), id = k3 & 31;
    const m = circ(U, V, 0.396, 0, 0.0235), z = Math.floor((U - 0.323) / 0.0225), dia = Math.abs(((U + Math.abs(V) * 0.9 - 0.32) / 0.0225) % 1 - 0.5) * 0.0225;
    if (m < 0) { const q = Math.floor((Math.atan2(V, U - 0.396) / TAU) * 4 + 4) % 4; hit(d, 500 + id * 4 + q, Math.min(-m, Math.abs(Math.abs(V) - 0) + 0.002, Math.abs(U - 0.396) + 0.002), 12); } else hit(d, 700 + id * 24 + (Math.floor((U + Math.abs(V) * 0.9 - 0.32) / 0.0225)) * 2 + (V > 0 ? 1 : 0), Math.min(0.01125 - dia, Math.abs(V), m), 13 + (z & 1) + 0);
  }
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) { // 四隅
    const X = x * sx - 0.415, Y = y * sy - 0.415, d = foil(X, Y, 0, 0, 0.07, 4, 0), c = Math.hypot(X, Y) - 0.024, q = (Math.floor((Math.atan2(Y, X) / TAU) * 4 + 4.5)) % 4, base = 2000 + (sx + 1) * 20 + (sy + 1) * 40;
    if (c < 0) hit(d, base + 9, -c, 8); else hit(d, base + q, Math.min(c, Math.abs(Math.abs(X) - Math.abs(Y)) * 0.7), 15);
    for (const [ex, ey] of [[0.06, -0.082], [-0.082, 0.06]]) hit(circ(X, Y, ex, ey, 0.0125), base + 12 + (ex > 0 ? 1 : 0), 9, 11);
  }
  return best;
}

const PAL = { blue: ['#1c3fa8', '#2456c4', '#17318a', '#3c78d8'], ruby: ['#c01526', '#d8262f', '#9c0f24'], gold: ['#f2b21c', '#e8941a', '#ffd257'], green: ['#1f8a4c', '#3aa655', '#11693f'], violet: ['#7a3aa8', '#5a2c94', '#a05cc0'], white: ['#dfe9e6', '#f3efdc', '#c9dfe4'] };
for (const k in PAL) PAL[k] = PAL[k].map(hex);
const BY = [null, 'gold', 'ruby', 'blue', 'gold', 'blue', 'ruby', 'blue', 'ruby', 'blue', 'violet', 'gold', 'gold', 'blue', 'ruby', 'blue'];

export default {
  id: 'glass', cm: 420, tile: false, aspect: [1, 1], glow: true,
  name: { ja: 'ステンドグラス', en: 'Rose window' },
  time: { ja: (t) => `はめたガラス ${Math.round(t * 100)} %`, en: (t) => `${Math.round(t * 100)}% glazed`, seconds: 10 },
  params: [
    { id: 'pal', ja: '色の配合', en: 'Palette', def: 0, step: 0.3334 },
    { id: 'streak', ja: 'ガラスのむら', en: 'Streaks', def: 0.5 },
    { id: 'paint', ja: '絵付け', en: 'Painting', def: 0.6 },
  ],
  hint: { ja: 'カーソルは窓の向こう側の太陽です。', en: 'Your cursor is the sun behind the window.' },
  stages: [
    { ja: ['窓割り', '円を 12 に折りたたみ、1 切れ分だけ形を決める。色は片の番号。'], en: ['Tracery plan', 'The circle is folded into twelve; one slice is designed. Colour is piece number.'] },
    { ja: ['石の骨組み', '石灰岩の枠を面取りし、窓の部分を抜く。'], en: ['Stone frame', 'Limestone bars with chamfered edges, and holes where glass will go.'] },
    { ja: ['ガラスと鉛', '片の境目に鉛の桟が通る。色は光が通るときに決まる。'], en: ['Glass and lead', 'Lead runs wherever two pieces meet. Colour appears when light passes through.'] },
    { ja: ['むらと絵付け', '厚みのむら、泡、焼き付けた黒い線で光を割る。'], en: ['Streaks and paint', 'Uneven thickness, bubbles and fired black lines break up the light.'] },
  ],
  prepare(N, seed) {
    const n = N * N, d = new Float32Array(n), id = new Int32Array(n), lead = new Float32Array(n), kind = new Uint8Array(n);
    for (let y = 0, q = 0; y < N; y++) for (let x = 0; x < N; x++, q++) { const b = rose((x + 0.5) / N - 0.5, (y + 0.5) / N - 0.5); d[q] = b.d; id[q] = b.id; lead[q] = b.lead; kind[q] = b.kind; }
    return { d, id, lead, kind, seed, streak: fbm(N, N, seed + 1, 9, 26, 5, 0.6), streak2: fbm(N, N, seed + 2, 26, 9, 5, 0.6), stone: fbm(N, N, seed + 3, 7, 7, 7, 0.6), fine: fbm(N, N, seed + 4, 110, 110, 3, 0.8), bub: worley(N, N, seed + 5, 90, 90, 1), wave: fbm(N, N, seed + 6, 40, 40, 3, 0.5) };
  },
  render(N, g, t, p, stage) {
    const m = new Maps(N, N), n = N * N, stone = hex('#8f8676'), stoneD = hex('#4d463b'), leadC = hex('#34363a'), rot = Math.round(p.pal * 3), names = ['blue', 'ruby', 'gold', 'green', 'violet'];
    for (let q = 0; q < n; q++) {
      const x = ((q % N) + 0.5) / N - 0.5, y = (Math.floor(q / N) + 0.5) / N - 0.5, r = Math.hypot(x, y), d = g.d[q], id = g.id[q], h1 = hashf(id, 1, g.seed);
      if (stage === 1) { m.set(q, d < 0 ? mix3(hex('#e6e1d6'), [hashf(id, 2, 5), hashf(id, 3, 5), hashf(id, 4, 5)], 0.6) : hex('#f2eee4'), d > 0 && d < 0.0018 ? 0.2 : d < 0 && g.lead[q] < 0.0011 ? 0.35 : 1); m.rough[q] = 0.95; continue; }
      if (d > 0) {
        const e = clamp(d / 0.011), ring = Math.max(smooth(0.0045, 0.001, Math.abs(r - 0.4555)), smooth(0.003, 0.001, Math.abs(r - 0.3315)), smooth(0.0025, 0.001, Math.abs(r - 0.0875)));
        m.set(q, mix3(stone, stoneD, clamp(0.25 - g.stone[q] * 0.4 + ring * 0.4)), 1 + g.fine[q] * 0.12 + (hashf(Math.floor(r * 24), Math.floor((Math.atan2(y, x) / TAU) * 24), 3) - 0.5) * 0.12);
        m.ht[q] = 0.022 * Math.sqrt(e * (2 - e)) + g.stone[q] * 0.0014 + g.fine[q] * 0.0004 - ring * 0.006; m.rough[q] = 0.92; continue;
      }
      const order = clamp(r * 1.75 + (h1 - 0.5) * 0.14), on = stage >= 3 && t >= order * 0.93 + 0.03;
      const edge = Math.min(-d, g.lead[q]);
      if (!on) { m.set(q, hex('#a9bccb'), 0.8); m.trans[q] = 0.55; m.ht[q] = -0.012; m.rough[q] = 0.2; continue; }
      if (edge < 0.0016) { const e = edge / 0.0016; m.set(q, leadC, 1 + g.fine[q] * 0.2); m.metal[q] = 0.55; m.rough[q] = 0.5; m.ht[q] = -0.004 + 0.003 * Math.sqrt(1 - e * e); continue; }
      let nm = BY[g.kind[q]] || 'white'; if (nm !== 'white' && rot) nm = names[(names.indexOf(nm) + rot) % 5]; if (h1 > 0.93) nm = 'white';
      let c = PAL[nm][Math.floor(hashf(id, 5, g.seed) * PAL[nm].length)], k = 0.9 + (hashf(id, 6, 2) - 0.5) * 0.35, tr = 0.95, ht = -0.0075;
      if (stage >= 4) {
        const s = (hash(id, 9, 1) & 1 ? g.streak : g.streak2)[q]; k *= 1 + s * 0.42 * p.streak * 1.4; c = mix3(c, PAL[nm][(hash(id, 3, 3) >>> 3) % PAL[nm].length], clamp(0.5 + s) * 0.6);
        const b = hashf(g.bub.id[q], 4, 9) < 0.14 ? smooth(0.2, 0.08, g.bub.f1[q]) : 0; k *= 1 + b * 0.35 * p.streak; ht += g.wave[q] * 0.0009 + b * 0.0008;
        // 絵付け：ふちを暗くし、片ごとに葉脈状の線を焼く
        const a = hashf(id, 7, 7) * TAU, u = (x * Math.cos(a) + y * Math.sin(a)) * 210, v = (-x * Math.sin(a) + y * Math.cos(a)) * 210, ln = Math.abs(Math.sin(u + Math.sin(v * 0.9) * 1.6)), vein = smooth(0.2, 0.05, ln) * (h1 < 0.55 ? 1 : 0), dots = smooth(0.62, 0.8, Math.sin(u * 0.9) * Math.sin(v * 0.9)) * (h1 >= 0.55 && h1 < 0.8 ? 1 : 0);
        tr *= 1 - p.paint * (0.62 * vein + 0.55 * dots + 0.45 * smooth(0.0075, 0.0018, edge) + 0.12 * clamp(g.stone[q] + 0.3));
      }
      m.set(q, c, k); m.trans[q] = clamp(tr); m.rough[q] = 0.1; m.ht[q] = ht;
    }
    return m;
  },
};
