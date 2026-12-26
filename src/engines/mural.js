// 唐草の天井画 — 円を詰め、親と接する円ごとに逆向きの渦を巻かせ、金箔をのせる。
import { Maps, Rng, TAU, clamp, fbm, hashf, hex, mix, mix3, smooth, worley } from '../core.js';
import { capsule, disc, petal } from './draw.js';

const AW = 1.5; // 横 / 縦
/** 接する渦の木を育てる。大きい円から順に、親に触れて他に重ならない場所を探す */
function scrolls(seed) {
  const rng = new Rng(seed + 120), M = 0.085, list = [];
  const ok = (x, y, r) => x - r > M && x + r < AW - M && y - r > M && y + r < 1 - M && list.every((c) => Math.hypot(c.x - x, c.y - y) > c.r + r - 1e-4);
  const r0 = 0.15; list.push({ x: AW / 2, y: 1 - M - r0, r: r0, d: 1, a: Math.PI / 2, gen: 0, parent: -1, birth: 0 });
  for (let R = 0.15; R > 0.022; R *= 0.965) for (let k = 0, K = R > 0.06 ? 500 : 1500; k < K; k++) {
    const pi = rng.int(list.length), P = list[pi]; if (P.gen > 9 || R > P.r * 1.25) continue;
    const a = rng.f() * TAU, r = R * rng.range(0.96, 1), x = P.x + Math.cos(a) * (P.r + r + 0.0005), y = P.y + Math.sin(a) * (P.r + r + 0.0005);
    if (ok(x, y, r)) list.push({ x, y, r, d: -P.d, a: a + Math.PI, gen: P.gen + 1, parent: pi, birth: 0, pa: a });
  }
  let max = 0; for (const c of list) { if (c.parent >= 0) { const P = list[c.parent]; c.birth = P.birth + 0.35 * P.r + 0.5 * c.r + 0.02; } max = Math.max(max, c.birth + c.r); }
  for (const c of list) { c.birth /= max * 1.02; c.kind = c.r > 0.075 ? rng.int(3) : c.r > 0.045 ? 1 + rng.int(2) : 2; c.s = rng.f(); }
  return list;
}

export default {
  id: 'mural', cm: 360, tile: false, aspect: [3, 2],
  name: { ja: '唐草の天井画', en: 'Gilded scrolls' },
  time: { ja: (t) => `つるの伸び ${Math.round(t * 100)} %`, en: (t) => `Vine grown ${Math.round(t * 100)}%`, seconds: 11 },
  params: [
    { id: 'gold', ja: '金箔', en: 'Gold leaf', def: 0.9 },
    { id: 'ground', ja: '地の色', en: 'Ground', def: 0, step: 0.5 },
    { id: 'age', ja: '古び', en: 'Age', def: 0.35 },
  ],
  stages: [
    { ja: ['下図', '大きい円から順に、親と接して他と重ならない場所へ詰める。渦は親と逆に巻く。'], en: ['Underdrawing', 'Circles are packed largest first, each touching its parent. Every scroll turns the other way.'] },
    { ja: ['石膏の盛り上げ', 'つると葉を石膏で少し高く盛る。この段差がのちに光を拾う。'], en: ['Raised gesso', 'Vines and leaves are built up in plaster. This relief is what catches the light.'] },
    { ja: ['彩色と金箔', '青い地に、金属として反射する金をのせる。'], en: ['Colour and gold', 'A blue ground, and gold that reflects as real metal.'] },
    { ja: ['古び', '細かなひびが入り、弱い所から絵の具がはがれて漆喰が見える。'], en: ['Age', 'Fine cracks run through; weak spots flake to bare plaster.'] },
  ],
  prepare(N, seed) {
    const w = N * AW;
    return { w, list: scrolls(seed), brush: fbm(w, N, seed + 1, 9, 60, 4, 0.7), cloud: fbm(w, N, seed + 2, 5, 4, 5, 0.6), grit: fbm(w, N, seed + 3, 120, 90, 3, 0.8), leafN: fbm(w, N, seed + 4, 40, 30, 4, 0.7), crack: worley(w, N, seed + 5, 33, 22, 1, fbm(w, N, seed + 6, 20, 14, 4, 0.6), 0.35), flake: fbm(w, N, seed + 7, 11, 8, 6, 0.62) };
  },
  render(N, g, t, p, stage) {
    const W = g.w, m = new Maps(W, N), n = W * N, S = N;
    const id = new Uint8Array(n), hh = new Float32Array(n), sh = new Float32Array(n).fill(1); // 1 金 2 赤 3 白 4 緑 5 青 6 濃線
    const put = (x, y, c, z, k = 1) => { if (x < 0 || y < 0 || x >= W || y >= N) return; const q = y * W + x; if (z < hh[q] && id[q]) return; id[q] = c; hh[q] = z; sh[q] = k; };
    const draw = stage === 1;
    // 太さが変わる線。fr は描けた割合
    const line = (pts, wid, c, z, fr = 1) => { const L = pts.length - 1; for (let i = 1; i <= L * fr; i++) capsule(pts[i - 1][0] * S, pts[i - 1][1] * S, wid((i - 1) / L) * S, pts[i][0] * S, pts[i][1] * S, wid(i / L) * S, (x, y, e) => put(x, y, c, z * (0.45 + 0.55 * Math.sqrt(Math.max(0, 1 - e * e))), 0.92 + 0.12 * (1 - e))); };
    const leaf = (x, y, a, L, turn, c = 1, z = 0.003) => {
      // アカンサス：芯の曲線と、そこから出る指
      const at = (s) => [x + Math.cos(a + turn * s) * L * s, y + Math.sin(a + turn * s) * L * s];
      line(Array.from({ length: 9 }, (_, i) => at(i / 8)), (s) => L * 0.15 * Math.sin(Math.PI * Math.pow(clamp(s * 0.96 + 0.04), 0.6)) + 0.0006, c, z);
      if (L > 0.02) for (const s of [0.28, 0.5, 0.7]) for (const k of [-1, 1]) { const [u, v] = at(s), b = a + turn * s + k * 0.85, l = L * 0.36 * (1 - s * 0.5); line(Array.from({ length: 5 }, (_, i) => { const q = i / 4; return [u + Math.cos(b - k * q * 0.7) * l * q, v + Math.sin(b - k * q * 0.7) * l * q]; }), (q) => L * 0.085 * Math.sin(Math.PI * Math.pow(q * 0.94 + 0.06, 0.6)) + 0.0004, c, z * 0.9); }
    };
    const rosette = (x, y, r, s) => {
      if (r < 0.003) return; const cols = s < 0.45 ? [2, 3] : s < 0.75 ? [3, 2] : [5, 3];
      disc(x * S, y * S, r * S, (i, j, e, a) => { const k = petal(a + s * 6, 5, 0.3, 0.55); if (e < k) put(i, j, e > k * 0.88 ? 1 : cols[0], 0.0042 - 0.0012 * e, 0.8 + 0.3 * Math.abs(Math.cos((a + s * 6) * 2.5)) - 0.1 * e); });
      disc(x * S, y * S, r * 0.52 * S, (i, j, e, a) => { const k = petal(a + s * 6 + 0.63, 5, 0.3, 0.55); if (e < k) put(i, j, cols[1], 0.0052 - 0.001 * e, 0.85 + 0.2 * e); });
      disc(x * S, y * S, r * 0.2 * S, (i, j, e) => put(i, j, 1, 0.0066 - 0.002 * e * e));
    };
    const bird = (x, y, r, f, s) => {
      const E = (cx, cy, rx, ry, a, c, z, stripe = 0) => { const ca = Math.cos(a), sa = Math.sin(a), R = Math.max(rx, ry); disc((x + cx * r * f) * S, (y + cy * r) * S, R * r * S, (i, j) => { const dx = (i / S - x) * f / r - cx, dy = (j / S - y) / r - cy, u = (dx * ca + dy * sa) / rx, v = (-dx * sa + dy * ca) / ry, e = u * u + v * v; if (e < 1) put(i, j, c, z * (0.6 + 0.4 * Math.sqrt(1 - e)), 0.82 + 0.25 * (1 - e) - (stripe ? 0.22 * smooth(0.2, 0.8, Math.sin(u * stripe)) : 0)); }); };
      const b = s < 0.5 ? 5 : 2;
      E(-0.62, 0.2, 0.42, 0.075, 0.55, b, 0.003, 9); E(-0.6, 0.08, 0.42, 0.06, 0.32, 1, 0.0032); E(-0.02, -0.02, 0.4, 0.23, -0.35, 3, 0.0042); E(0.33, -0.3, 0.17, 0.16, 0, 3, 0.0048); E(0.52, -0.29, 0.1, 0.035, 0.12, 1, 0.0046);
      E(-0.12, -0.05, 0.36, 0.15, 0.12, b, 0.0056, 15); E(0.37, -0.33, 0.03, 0.03, 0, 6, 0.007); E(0.08, 0.27, 0.02, 0.11, 0.1, 1, 0.003);
    };
    for (const c of g.list) {
      const fr = clamp((t - c.birth * 0.9) / (0.06 + c.r * 1.1)); if (fr <= 0) continue;
      const turns = 1.42 * TAU, pts = Array.from({ length: 54 }, (_, i) => { const s = i / 53, r = c.r * (0.94 - 0.62 * Math.pow(s, 1.1)), a = c.a + c.d * s * turns; return [c.x + Math.cos(a) * r, c.y + Math.sin(a) * r]; });
      if (draw) {
        const thin = () => 0.0011; line(Array.from({ length: 49 }, (_, i) => [c.x + Math.cos((i / 48) * TAU) * c.r, c.y + Math.sin((i / 48) * TAU) * c.r]), thin, 5, 0.0002, clamp(fr * 2)); line(pts, thin, 2, 0.0003, fr);
        if (c.parent >= 0) { const P = g.list[c.parent]; line([[P.x, P.y], [c.x, c.y]], thin, 4, 0.0004, fr); } continue;
      }
      const w0 = 0.0032 + c.r * 0.036;
      if (c.parent >= 0) { // 親のつるから枝分かれする短い茎
        const P = g.list[c.parent], tx = P.x + Math.cos(c.pa) * P.r * 0.94, ty = P.y + Math.sin(c.pa) * P.r * 0.94, nx = -Math.sin(c.pa) * P.d, ny = Math.cos(c.pa) * P.d, L = c.r * 0.55, [ex, ey] = pts[2];
        line(Array.from({ length: 9 }, (_, i) => { const s = i / 8, a = (1 - s) * (1 - s), b = 2 * s * (1 - s), e = s * s; return [a * (tx - nx * L) + b * tx + e * ex, a * (ty - ny * L) + b * ty + e * ey]; }), () => w0 * 0.9, 1, 0.004, clamp(fr * 6));
      } line(pts, (s) => w0 * (1 - 0.6 * s), 1, 0.0042, fr);
      const step = c.r > 0.05 ? 5 : 8;
      for (let i = 3; i < 44; i += step) { const s = i / 53; if (s > fr) break; const [x, y] = pts[i], a = c.a + c.d * s * turns, k = smooth(s, s + 0.2, fr), out = (i / step) % 2 < 1; leaf(x, y, a + c.d * (out ? 0.75 : 2.35), c.r * (out ? 0.44 : 0.6) * (1 - s * 0.45) * k, c.d * (out ? 1.0 : -0.9)); }
      const bl = smooth(0.7, 1, fr);
      if (c.kind === 0) bird(c.x, c.y, c.r * 0.5 * bl, c.d, c.s); else rosette(c.x, c.y, c.r * (c.r > 0.045 ? 0.3 : 0.36) * bl, c.s);
    }
    if (!draw) for (let i = 0; i < 900; i++) { const x = hashf(i, 1, 8) * AW, y = hashf(i, 2, 8), q = Math.floor(y * N) * W + Math.floor(x * W); if (x < 0.09 || y < 0.09 || x > AW - 0.09 || y > 0.91) continue; let free = true; for (let a = 0; a < 8; a++) { const u = Math.floor((x + Math.cos(a * 0.785) * 0.008) * N), v = Math.floor((y + Math.sin(a * 0.785) * 0.008) * N); if (id[v * W + u]) free = false; } if (free && !id[q] && hashf(i, 3, 8) < t) disc(x * S, y * S, 0.0032 * S, (u, v, e) => put(u, v, 1, 0.0028 * (1 - e * e * 0.5))); }
    const grounds = [hex('#1f3f86'), hex('#8c2a24'), hex('#1f5a4a')], G = grounds[Math.round(p.ground * 2)], G2 = mix3(G, [0.02, 0.03, 0.08], 0.55);
    const cols = [null, hex('#e8b64c'), hex('#b8342a'), hex('#f0e4cc'), hex('#4d7a4a'), hex('#5c93c4'), hex('#1a1420')], plaster = hex('#d8ccb4'), gesso = hex('#e9e2d3');
    for (let y = 0, q = 0; y < N; y++) for (let x = 0; x < W; x++, q++) {
      const u = (x + 0.5) / N, v = (y + 0.5) / N, d = Math.min(u, v, AW - u, 1 - v), i = id[q]; let c, h = g.cloud[q] * 0.0012 + g.brush[q] * 0.00025, rough = 0.85, metal = 0;
      if (draw) { c = mix3(plaster, hex('#c2b394'), clamp(0.3 + g.cloud[q] * 0.4)); if (i) c = mix3(c, i === 2 ? hex('#9a3b22') : i === 5 ? hex('#6d86a0') : hex('#8a7a5a'), 0.85); if (Math.abs(d - 0.075) < 0.0009) c = hex('#9a3b22'); m.set(q, c); m.ht[q] = h; m.rough[q] = 0.95; continue; }
      if (i) h += hh[q];
      // 縁：金の線・矢羽・真珠の列
      let bc = 0, bk = 1; if (d < 0.078) {
        const along = d === u || d === AW - u ? v : u, L = along * 26;
        if (d < 0.01) { bc = 1; h += 0.003 * Math.sin((d / 0.01) * Math.PI); } else if (d < 0.047) { const f = (d - 0.0285) / 0.0185, k = Math.floor(L * 0.9 + Math.abs(f) * 0.8); bc = k % 2 ? 2 : 3; const e = Math.abs(((L * 0.9 + Math.abs(f) * 0.8) % 1) - 0.5); if (e > 0.43) { bc = 1; h += 0.0015; } bk = 0.95; }
        else if (d < 0.052) { bc = 1; h += 0.002; } else if (d < 0.07) { const e = Math.hypot((L * 1.7) % 1 - 0.5, (d - 0.061) * 44) * 2; bc = e < 0.72 ? 3 : 6; if (e < 0.72) h += 0.003 * Math.sqrt(1 - e * e); } else { bc = 1; h += 0.0025 * Math.sin(((d - 0.07) / 0.008) * Math.PI); }
      }
      const k = i || bc, gold = k === 1;
      if (stage === 2) { c = k && !bc ? gesso : plaster; m.set(q, c, 1 + g.brush[q] * 0.03); m.ht[q] = h; m.rough[q] = 0.9; continue; }
      if (!k) { c = mix3(G, G2, clamp(0.35 + g.cloud[q] * 0.45 + g.brush[q] * 0.12)); rough = 0.8; } else {
        const b = (i ? sh[q] : bk) * (1 + g.brush[q] * 0.05); c = cols[k]; c = [c[0] * b, c[1] * b, c[2] * b];
        if (gold) { const on = smooth(-0.1, 0.15, p.gold * 1.5 - 0.5 - g.leafN[q] * 0.5); metal = on; rough = mix(0.8, 0.3 + 0.08 * g.leafN[q], on); c = mix3(hex('#9a5a2c'), c, on); }
      }
      if (stage >= 4 && p.age > 0) {
        const gap = g.crack.f2[q] - g.crack.f1[q], cr = smooth(0.035, 0.004, gap) * smooth(0, 0.4, p.age), fl = smooth(1.02, 1.12, g.flake[q] * 0.7 + p.age * 0.85 + cr * 0.12);
        const dirt = p.age * (0.1 + 0.2 * clamp(g.cloud[q] + 0.4)); c = mix3(c, hex('#5a4a34'), dirt * (gold ? 0.35 : 0.8));
        c = mix3(c, hex('#1c1712'), cr * 0.6); h -= cr * 0.0012;
        if (fl > 0) { c = mix3(c, mix3(plaster, hex('#a89876'), clamp(0.4 + g.grit[q] * 0.4)), fl); h -= fl * 0.0022; metal *= 1 - fl; rough = mix(rough, 0.95, fl); }
      }
      m.set(q, c); m.ht[q] = h; m.rough[q] = rough; m.metal[q] = metal;
    }
    return m;
  },
};
