// 踏める土 — 踏まれた事実を記録し、沈み込み・盛り上がり・草の回復をその後の日数で計算する。
import { Maps, Rng, TAU, around, blur, clamp, fbm, hashf, heat, hex, mix, mix3, mod, smooth, worley, wrapD } from '../core.js';
import { stampBlade, stampFlower } from './plants.js';

/** 初めから付いている跡。道を横切る車と、歩いた人 */
function starter() {
  const ev = [];
  for (const off of [0, 0.2]) ev.push({ type: 'tyre', pts: Array.from({ length: 41 }, (_, i) => [i / 40, 0.36 + off + 0.055 * Math.sin((i / 40) * TAU)]) });
  for (let i = 0; i < 7; i++) { const s = i / 7; ev.push({ type: 'boot', x: 0.16 + s * 0.78 + (i % 2 ? 0.022 : -0.022), y: 0.96 - s * 0.95 + (i % 2 ? 0.018 : -0.018), a: -0.88, flip: i % 2 }); }
  return ev;
}

/** 1 つの跡を高さ(disp)と踏み固め(comp)へ書き込む。押しのけた土の一部がふちの盛り上がりになる */
function press(F, N, e, wet) {
  const D = mix(0.007, 0.0155, wet);
  if (e.type === 'boot') {
    const ca = Math.cos(e.a), sa = Math.sin(e.a);
    around(N, N, mod(e.x, 1), mod(e.y, 1), 0.075, (q, dx, dy) => {
      const u = (dx * ca + dy * sa) / 0.05, v = ((-dx * sa + dy * ca) / 0.05) * (e.flip ? -1 : 1);
      const toe = Math.hypot((u - 0.42) / 0.62, (v - 0.04) / 0.39) - 1, heel = Math.hypot((u + 0.62) / 0.36, v / 0.3) - 1;
      const waist = Math.max(Math.abs(u + 0.15) - 0.4, Math.abs(v + 0.05) - 0.21) * 2.2, d = Math.min(toe, heel, waist);
      const inn = smooth(0.06, -0.06, d), rim = Math.exp(-Math.pow((d - 0.2) / 0.16, 2)) * (d > 0 ? 1 : 0.3);
      const bars = smooth(0.35, 0.6, Math.abs(((u * 5.5 + 50) % 1) - 0.5) * 2) * smooth(-0.06, -0.2, d);
      F.disp[q] += rim * D * 0.42 * (1 - F.comp[q]) - inn * D * (0.85 - 0.45 * bars) * (1 - 0.6 * F.comp[q]);
      F.comp[q] = Math.max(F.comp[q], inn);
    });
    return;
  }
  if (e.type === 'dig') {
    around(N, N, mod(e.x, 1), mod(e.y, 1), 0.1, (q, dx, dy) => {
      const r = Math.hypot(dx, dy) / 0.05 + F.rag[q] * 0.18, hole = smooth(1, 0.25, r), rim = Math.exp(-Math.pow((r - 1.35) / 0.3, 2));
      F.disp[q] += rim * 0.012 - hole * 0.032; F.comp[q] = Math.max(F.comp[q], hole, rim * 0.75); F.dug[q] = Math.max(F.dug[q], hole, rim * 0.8);
    });
    return;
  }
  // タイヤ：折れ線からの距離 d と、進んだ長さ s で溝の模様を決める
  const best = new Map(), W = 0.036; let len = e.s0 || 0;
  for (let i = 1; i < e.pts.length; i++) {
    const [ax, ay] = e.pts[i - 1], [bx, by] = e.pts[i], L = Math.hypot(bx - ax, by - ay);
    if (L < 1e-5) continue;
    const ca = (bx - ax) / L, sa = (by - ay) / L;
    around(N, N, (ax + bx) / 2, (ay + by) / 2, L / 2 + W * 2.1, (q, dx, dy) => {
      const raw = dx * ca + dy * sa; if (e.cont && raw < -L / 2) return; // 続きの線は後ろへ丸めない
      const al = clamp(raw, -L / 2, L / 2), ex = dx - ca * al, ey = dy - sa * al, d = Math.hypot(ex, ey);
      const o = best.get(q); if (!o || d < o[0]) best.set(q, [d, len + al + L / 2, (-ex * sa + ey * ca) >= 0 ? d : -d]);
    });
    len += L;
  }
  for (const [q, [d, s, sd]] of best) {
    const e0 = d / W, inn = smooth(1.06, 0.88, e0), rim = Math.exp(-Math.pow((e0 - 1.32) / 0.24, 2));
    const chev = Math.abs(mod(s / 0.0175 + Math.abs(sd) * 34, 1) - 0.5) * 2, lug = smooth(0.35, 0.65, chev) * smooth(0.06, 0.14, e0) * smooth(0.95, 0.8, e0);
    F.disp[q] = mix(F.disp[q], -D * (1.15 - 0.42 * lug), inn * 0.95) + rim * D * 0.62 * (1 - inn);
    F.comp[q] = Math.max(F.comp[q], inn, rim * 0.6);
  }
}

export default {
  id: 'soil', cm: 300, tile: true, aspect: [1, 1], touch: true,
  name: { ja: '踏める土', en: 'Living ground' },
  time: { ja: (t) => `踏まれてから ${Math.round(t * 60)} 日`, en: (t) => `${Math.round(t * 60)} days after`, seconds: 8, still: 0.02 },
  params: [
    { id: 'cover', ja: '草の量', en: 'Cover', def: 0.55 },
    { id: 'wet', ja: 'ぬかるみ', en: 'Softness', def: 0.6 },
  ],
  hint: { ja: 'なぞるとタイヤ跡、クリックで足跡が付きます。日数を進めると草が戻ります。', en: 'Drag for a tyre track, click for a boot print. Move the days on and the grass returns.' },
  stages: [
    { ja: ['踏まれた記録', '踏み固められた強さ。赤いほど強く押された。'], en: ['Record of pressure', 'How hard each spot was pressed. Red is hardest.'] },
    { ja: ['沈みと盛り上がり', 'わだちに押しのけられた土がふちへ逃げる。'], en: ['Sinkage and berms', 'Soil pushed out of the rut rises along its edges.'] },
    { ja: ['土の色', '締まった土は暗くなめらか、掘り返した土は湿って粗い。'], en: ['Soil colour', 'Packed soil is dark and smooth, dug soil moist and coarse.'] },
    { ja: ['草の回復', '踏まれなかった所の草が残り、日がたつとふちから戻る。'], en: ['Grass recovery', 'Untrodden grass stays and creeps back from the edges over the days.'] },
  ],
  prepare(N, seed) {
    const rng = new Rng(seed + 90), cover = fbm(128, 128, seed + 91, 5, 5, 4, 0.6), blades = [], flowers = [];
    for (let i = 0; i < 9000; i++) {
      const x = rng.f(), y = rng.f(), d = cover[Math.floor(y * 128) * 128 + Math.floor(x * 128)];
      blades.push({ x, y, rank: 0.5 - d * 0.6 + rng.f() * 0.35, len: rng.range(0.012, 0.03), rot: rng.f() * TAU, bend: rng.normal() * 0.9, w: rng.range(0.0007, 0.0014), z: 0.4, back: rng.f(), c0: hex('#3a4d1c'), c1: mix3(hex('#7c9a35'), hex('#b9b45a'), rng.f() * 0.8) });
    }
    for (let i = 0; i < 70; i++) flowers.push({ x: rng.f(), y: rng.f(), r: rng.range(0.0045, 0.0075), k: rng.f() < 0.5, s: rng.f() * 6, rank: rng.f() });
    const g = { blades, flowers, seed, bed: fbm(N, N, seed + 1, 4, 4, 7, 0.55), fine: fbm(N, N, seed + 2, 70, 70, 4, 0.75), clod: worley(N, N, seed + 3, 75, 75, 1), clod2: worley(N, N, seed + 4, 180, 180, 1), wide: fbm(N, N, seed + 5, 3, 3, 4) };
    return g;
  },
  render(N, g, t, p, stage, events = []) {
    const n = N * N, key = p.wet;
    // 跡は増えた分だけ書き足す
    if (!g.F || g.F.key !== key || g.F.count > events.length) {
      g.F = { key, count: 0, disp: new Float32Array(n), comp: new Float32Array(n), dug: new Float32Array(n), rag: g.fine };
      for (const e of starter()) press(g.F, N, e, p.wet);
    }
    for (; g.F.count < events.length; g.F.count++) press(g.F, N, events[g.F.count], p.wet);
    const F = g.F, m = new Maps(N, N), days = t * 60;
    const soft = days > 2 ? blur(F.disp, N, N, (0.0015 + 0.006 * t) * N) : F.disp, keep = 1 - 0.55 * smooth(0, 1, t);
    const soil = hex('#8b6b48'), pale = hex('#b39770'), dark = hex('#4f3822'), green = hex('#6f7f35');
    const seedling = (c, back) => clamp(c - smooth(back * 0.6, back * 0.6 + 0.35, t) * 1.1);
    for (let q = 0; q < n; q++) {
      const comp = F.comp[q], dug = F.dug[q], disp = mix(F.disp[q], soft[q], clamp(t * 1.6)) * keep;
      if (stage === 1) { m.set(q, heat(comp * 0.95)); m.ht[q] = g.bed[q] * 0.003; m.rough[q] = 0.95; continue; }
      const cl = clamp(1 - g.clod.f1[q] * 1.25) * (hashf(g.clod.id[q], 1, 1) > 0.6 ? 1 : 0.35), c2 = clamp(1 - g.clod2.f1[q] * 1.2), loose = (1 - comp * 0.9) + dug;
      m.ht[q] = g.bed[q] * 0.0045 + disp + loose * (cl * 0.0024 + c2 * 0.0009) + g.fine[q] * 0.0005;
      if (stage === 2) { m.set(q, disp > 0 ? mix3(hex('#b8b2a6'), hex('#d98a4a'), clamp(disp * 160)) : mix3(hex('#b8b2a6'), hex('#33618f'), clamp(-disp * 85))); m.rough[q] = 0.95; continue; }
      let c = mix3(soil, pale, clamp(0.35 + g.bed[q] * 0.35 + c2 * 0.25 + g.fine[q] * 0.18));
      c = mix3(c, dark, clamp((1 - c2) * 0.22 * loose + comp * 0.34 * (1 - t * 0.7) + dug * 0.45 * (1 - t * 0.8)));
      if (stage >= 4) { const gr = clamp(p.cover * 1.5 - 0.55 + g.bed[q] * 0.5) * (1 - seedling(comp, 0.5)); c = mix3(c, green, gr * 0.6); }
      m.set(q, c); m.rough[q] = mix(0.95, 0.72, comp * (1 - t));
    }
    if (stage >= 4) {
      for (const b of g.blades) {
        if (b.rank > p.cover * 1.15) continue;
        const q = Math.floor(b.y * N) * N + Math.floor(b.x * N), c = seedling(Math.max(F.comp[q], F.dug[q]), b.back), k = 1 - smooth(0.15, 0.5, c);
        if (k > 0.1) stampBlade(m, N, b, b.len * k, m.ht[q]);
      }
      for (const f of g.flowers) {
        const q = Math.floor(f.y * N) * N + Math.floor(f.x * N);
        if (f.rank < p.cover * 1.1 && F.comp[q] < 0.2) stampFlower(m, N, f.x, f.y, f.r, f.k ? 13 : 5, f.k ? hex('#f6f3ea') : hex('#f0c93a'), f.k ? hex('#e8b52f') : hex('#c78a1c'), m.ht[q] + 0.007, f.s);
      }
    }
    return m;
  },
};
