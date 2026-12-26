// 葉・草・小枝を「重ね順つきの判子」として高さの場へ押す部品。
import { TAU, around, clamp, hex, mix, mix3, mod, smooth, wrapD } from '../core.js';

const K = 160; // 葉の型の解像度

/** 輪郭の内側なら正。u: 葉先方向 -1〜1、v: 横 -1〜1 */
const outline = {
  beech(u, v) { return 0.46 * Math.pow(Math.max(0, 1 - u * u), 0.72) * (1 - 0.28 * u) + 0.012 * Math.sin(u * 46) - Math.abs(v); },
  oak(u, v) { const w = Math.pow(Math.max(0, 1 - u * u), 0.55) * (0.44 + 0.12 * u); return w * (0.78 + 0.3 * Math.cos(u * 11.5 + 0.6)) - Math.abs(v); },
  maple(u, v) {
    const r = Math.hypot(u + 0.25, v), a = Math.abs(Math.atan2(v, u + 0.25));
    let e = 0.16;
    for (const [c, L, w] of [[0, 1.2, 0.36], [0.82, 1.06, 0.34], [1.62, 0.78, 0.33], [2.35, 0.42, 0.3]]) {
      const d = Math.abs(a - c) / w;
      if (d < 1) e = Math.max(e, L * (0.25 + 0.75 * Math.pow(1 - d, 0.85)) * (1 + 0.045 * Math.sin(r * 48)));
    }
    return (e - r) * 0.6;
  },
  ginkgo(u, v) {
    const x = u + 0.62, r = Math.hypot(x, v), a = Math.atan2(v, x), s = Math.abs(a) / 1.05;
    const notch = 0.4 * Math.exp(-Math.abs(a) * 13);
    const fan = Math.min(1.3 - notch + 0.03 * Math.sin(a * 17 + 1) - 0.2 * s * s - r, (1 - s) * r * 0.9 + 0.012);
    return Math.max(fan, x < 0.1 ? Math.min(0.03 - Math.abs(v), u + 1.0) : -1); // 葉柄
  },
  clover(u, v) {
    // ハート形の小葉。u=-1 が付け根
    const a = Math.abs(v), lobe = 0.5 - Math.hypot(u - 0.42, a - 0.4);
    return u < 0.42 ? Math.max(lobe, 0.9 * Math.pow(clamp((u + 1) / 1.42), 0.78) - a) : lobe;
  },
};
const veins = {
  beech: (u, v) => side(u, v, 9, 0.55), oak: (u, v) => side(u, v, 6, 0.6),
  maple(u, v) { const r = Math.hypot(u + 0.25, v), a = Math.abs(Math.atan2(v, u + 0.25)); let d = 1; for (const c of [0, 0.82, 1.62, 2.35]) d = Math.min(d, Math.abs(a - c) * r); return smooth(0.045, 0.0, d); },
  ginkgo(u, v) { const a = Math.atan2(v, u + 0.62); return 0.4 * Math.pow(0.5 + 0.5 * Math.cos(a * 62), 3); },
  clover(u, v) { return Math.max(smooth(0.03, 0, Math.abs(v)), 0.35 * Math.pow(0.5 + 0.5 * Math.cos((u - Math.abs(v) * 0.9) * 24), 6)); },
};
function side(u, v, n, slope) {
  const a = Math.abs(v), p = (u - a * slope) * n * 0.5, f = Math.abs(p - Math.round(p)) / (n * 0.5);
  return Math.max(smooth(0.035, 0.008, a), 0.7 * smooth(0.028, 0.004, f));
}

const cache = {};
export function leafSprite(kind) {
  if (cache[kind]) return cache[kind];
  const a = new Float32Array(K * K), v = new Float32Array(K * K);
  for (let j = 0; j < K; j++) for (let i = 0; i < K; i++) {
    const u = ((i + 0.5) / K) * 2.1 - 1.05, w = ((j + 0.5) / K) * 2.1 - 1.05;
    a[j * K + i] = outline[kind](u, w); v[j * K + i] = veins[kind](u, w);
  }
  return (cache[kind] = { a, v });
}

/**
 * 葉を 1 枚押す。o: {x,y,r,rot,kind,cup,seed}。
 * shade(q, u, v, vein, edge) が {c, z, keep} を返す。z は下地からの高さ。
 */
export function stampLeaf(m, N, o, shade) {
  const sp = leafSprite(o.kind), co = Math.cos(o.rot), si = Math.sin(o.rot), px = 1.1 / (o.r * N);
  // 葉は下の凹凸に少しだけなじむ。中心と 4 点の高さから置き場所を決める
  let base = -9;
  for (const [a, b] of [[0, 0], [0.5, 0], [-0.5, 0], [0, 0.4], [0, -0.4]]) {
    const q = mod(Math.floor((o.y + b * o.r) * N), N) * N + mod(Math.floor((o.x + a * o.r) * N), N);
    base = Math.max(base, m.ht[q]);
  }
  around(N, N, o.x, o.y, o.r * 1.06, (q, dx, dy) => {
    const u = (dx * co + dy * si) / o.r, v = (-dx * si + dy * co) / o.r;
    const i = ((u + 1.05) / 2.1) * K - 0.5, j = ((v + 1.05) / 2.1) * K - 0.5;
    if (i < 0 || j < 0 || i >= K - 1 || j >= K - 1) return;
    const i0 = i | 0, j0 = j | 0, fi = i - i0, fj = j - j0, k = j0 * K + i0;
    const bi = (s) => (s[k] * (1 - fi) + s[k + 1] * fi) * (1 - fj) + (s[k + K] * (1 - fi) + s[k + K + 1] * fi) * fj;
    const edge = bi(sp.a);
    if (edge < -px) return;
    const vein = bi(sp.v), s = shade(q, u, v, vein, edge);
    if (!s) return;
    const z = mix(base, m.ht[q], 0.35) + s.z;
    if (z < m.ht[q]) return;
    const cov = smooth(-px, px, edge) * (s.a ?? 1);
    m.blend(q, s.c, cov); m.ht[q] = mix(m.ht[q], z, cov > 0.5 ? 1 : cov);
    m.rough[q] = mix(m.rough[q], s.rough ?? 0.7, cov);
  });
}

/** 先細りの曲がった草の葉。根元から先へ高くなり、先が垂れる */
export function stampBlade(m, N, b, len, ground) {
  const seg = 7, c0 = b.c0, c1 = b.c1;
  let x = b.x, y = b.y, a = b.rot;
  for (let i = 0; i < seg; i++) {
    const s0 = i / seg, L = len / seg, nx = x + Math.cos(a) * L, ny = y + Math.sin(a) * L;
    const w = Math.max(b.w * (1 - s0 * s0) , 0.4 / N), ca = Math.cos(a), sa = Math.sin(a);
    around(N, N, (x + nx) / 2, (y + ny) / 2, L * 0.62 + w, (q, dx, dy) => {
      const al = dx * ca + dy * sa, ac = -dx * sa + dy * ca;
      if (Math.abs(al) > L * 0.58) return;
      const e = Math.abs(ac) / w;
      if (e > 1) return;
      const s = clamp(s0 + (al / L + 0.5) / seg), z = ground + b.z * len * Math.sin(s * 2.2) * 0.75 - e * w * 0.35;
      if (z < m.ht[q]) return;
      const t = clamp(s * 1.1), k = 1 - 0.22 * (1 - e) * (ac > 0 ? 1 : 0.2);
      m.set(q, mix3(c0, c1, t), k); m.ht[q] = z; m.rough[q] = 0.55;
    });
    x = nx; y = ny; a += b.bend / seg;
  }
}

/** 放射状の小花。上から見た姿 */
export function stampFlower(m, N, x, y, r, petals, cp, cc, z, seed = 0) {
  around(N, N, x, y, r, (q, dx, dy) => {
    const a = Math.atan2(dy, dx) + seed, e = Math.hypot(dx, dy) / r, w = Math.abs(Math.cos(a * petals * 0.5));
    const rim = 0.55 + 0.45 * Math.pow(w, 0.6);
    if (e > rim) return;
    const core = e < 0.3;
    m.set(q, core ? cc : cp, core ? 0.85 + 0.3 * speck(q) : 0.8 + 0.2 * w + 0.08 * e);
    m.ht[q] = Math.max(m.ht[q], z + r * (core ? 0.24 : 0.1 * w)); m.rough[q] = 0.6;
  });
}
// 画素番号だけで決まる軽い乱数（同じ種なら同じ絵にするため Math.random は使わない）
export const speck = (q) => ((Math.imul(q, 2654435761) >>> 8) & 255) / 255;
