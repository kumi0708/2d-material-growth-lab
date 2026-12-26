// 木の板 — 表面の絵ではなく「丸太の中の点の色」を返す関数。削っても中まで木のまま。
import { Maps, Rng, clamp, fbm, hashf, heat, hex, mix, mix3, mod, smooth, worley, wrapD } from '../core.js';

const PLANKS = 5;

export default {
  id: 'wood', cm: 70, tile: true, aspect: [1, 1],
  name: { ja: '木の板', en: 'Timber' },
  time: { ja: (t) => `かんなで ${(t * 40).toFixed(1)} mm 削った`, en: (t) => `${(t * 40).toFixed(1)} mm planed away`, seconds: 14, still: 0.35 },
  params: [
    { id: 'burn', ja: '焦げ', en: 'Char', def: 0 },
    { id: 'knots', ja: '節', en: 'Knots', def: 0.5 },
    { id: 'tone', ja: '木の色', en: 'Tone', def: 0.35 },
  ],
  stages: [
    { ja: ['芯からの距離', '板ごとに丸太の芯の位置を決め、各点が芯から何 mm 離れているかを出す。'], en: ['Distance from the pith', 'Each plank knows where the heart of its log was; every point gets its distance from it.'] },
    { ja: ['年輪', '距離を 1 年分の厚みで割る。春の材は淡く広く、夏の材は濃く細く終わる。'], en: ['Growth rings', 'Divide by one year of growth. Spring wood is wide and pale, summer wood ends in a thin dark line.'] },
    { ja: ['節と導管', '枝は芯から外へ伸びる円すい。年輪はそれをよけて流れる。'], en: ['Knots and pores', 'A branch is a cone running out from the pith; the rings stream around it.'] },
    { ja: ['仕上げと焦げ', '油で仕上げた面。焦げを上げると、縮んだ炭がワニ皮状に割れる。'], en: ['Finish and char', 'An oiled face. Raise the char and the shrinking charcoal cracks like alligator skin.'] },
  ],
  prepare(N, seed) {
    const rng = new Rng(seed + 80), planks = [];
    for (let i = 0; i < PLANKS; i++) planks.push({ cy: rng.range(-0.05, 0.05), z: rng.range(0.028, 0.075), flip: rng.f() < 0.5 ? -1 : 1, ring: rng.range(0.0062, 0.0095), k: rng.range(0.86, 1.1), hue: rng.f(), off: rng.f(), ox: rng.int(N), oy: rng.int(N) });
    const knots = Array.from({ length: 9 }, (_, i) => ({ p: i % PLANKS, x: rng.f(), y: rng.range(-0.055, 0.055), r: rng.range(0.006, 0.015), dx: rng.range(-0.5, 0.5), dy: rng.range(-0.25, 0.25), rank: rng.f(), end: rng.range(0.015, 0.07) }));
    return {
      planks, knots,
      wa: fbm(N, N, seed + 1, 2, 4, 3, 0.5), wb: fbm(N, N, seed + 2, 2, 4, 3, 0.5), fine: fbm(N, N, seed + 3, 5, 60, 3, 0.6),
      pore: fbm(N, N, seed + 4, 22, 340, 2, 0.8), fibre: fbm(N, N, seed + 5, 12, 170, 3, 0.7), tone: fbm(N, N, seed + 6, 2, 6, 3),
      char: fbm(N, N, seed + 7, 3, 3, 5, 0.55), gator: worley(N, N, seed + 8, 26, 34, 0.9, fbm(N, N, seed + 10, 12, 12, 3), 0.25), gator2: worley(N, N, seed + 9, 74, 90, 1),
    };
  },
  render(N, g, t, p, stage) {
    const m = new Maps(N, N), n = N * N, depth = t * 0.04 / 0.7; // 40 mm / 70 cm
    const early = mix3(hex('#e3bf86'), hex('#8a5f40'), p.tone), late = mix3(hex('#a8692f'), hex('#3f2517'), p.tone), knotC = mix3(hex('#7c4320'), hex('#2a170f'), p.tone);
    const ca = Math.cos(t * 1.5), sa = Math.sin(t * 1.5), black = hex('#15130f'), ash = hex('#8d8a84');
    for (let y = 0, q = 0; y < N; y++) {
      const vy = ((y + 0.5) / N) * PLANKS, i = Math.floor(vy), P = g.planks[i], ly = (vy - i - 0.5) / PLANKS;
      const ks = g.knots.filter((k) => k.p === i && k.rank < p.knots * 1.2);
      const jointY = smooth(0.4 / PLANKS + 0.0165, 0.5 / PLANKS - 0.001, Math.abs(ly)), seam = smooth(0.5 / PLANKS - 0.0022, 0.5 / PLANKS - 0.0008, Math.abs(ly));
      for (let x = 0; x < N; x++, q++) {
        const s = mod(y + P.oy, N) * N + mod(x + P.ox, N); // 板ごとに別の場所を読む
        const warp = g.wa[s] * ca + g.wb[s] * sa; // 深さで少しずつ入れ替わる 2 枚のゆらぎ
        const z = P.z * P.flip + depth + warp * 0.028;
        let r = Math.hypot(ly - P.cy + warp * 0.005, z) + g.fine[s] * 0.0005;
        let kn = 0, kr = 0, halo = 0;
        for (const k of ks) {
          const live = smooth(k.end, k.end - 0.012, depth), R = k.r * (0.45 + 0.55 * live + 0.3 * depth / 0.057) * (live > 0 ? 1 : 0);
          if (!R) continue;
          const dx = wrapD((x + 0.5) / N - k.x - k.dx * depth), dy = ly - k.y - k.dy * depth, d = Math.hypot(dx * 0.8, dy) + g.fine[s] * 0.0006;
          r += (ly > k.y ? 1 : -1) * 0 + 0.021 * (k.r / 0.012) * live * Math.exp(-((dx * dx) / (R * R * 14) + (dy * dy) / (R * R * 5)));
          const inn = smooth(R + 0.0008, R - 0.0008, d);
          if (inn > kn) { kn = inn; kr = d; } halo = Math.max(halo, Math.exp(-Math.max(0, d - R) / 0.004));
        }
        const yr = r / P.ring + P.off * 9, wob = yr + 0.35 * Math.sin(yr * 0.7 + P.off * 20), f = wob - Math.floor(wob);
        const lateW = smooth(0.35, 0.93, f) * smooth(1, 0.965, f) * (0.65 + 0.35 * hashf(Math.floor(wob), i, 3));
        if (stage === 1) { m.set(q, heat(1 - r * 7), 1 - 0.7 * seam); m.ht[q] = -0.006 * seam; continue; }
        let c = mix3(early, late, lateW * 0.72), h = 0, rough = 0.42;
        const k0 = P.k * (1 + (P.hue - 0.5) * 0.1 + g.tone[s] * 0.06 + (stage >= 3 ? g.fibre[s] * 0.06 : 0));
        c = [c[0] * k0, c[1] * k0 * (1 + (P.hue - 0.5) * 0.05), c[2] * k0];
        h += lateW * 0.00035;
        if (stage >= 3) {
          const po = smooth(0.55, 1.1, g.pore[s]) * (1 - lateW * 0.5);
          c = mix3(c, late, po * 0.4); h -= po * 0.0007;
          if (halo > 0.01) c = mix3(c, late, halo * 0.55);
          if (kn > 0) { const kf = (kr / 0.0021) % 1; c = mix3(c, mix3(knotC, late, smooth(0.2, 0.9, kf) * 0.55), kn * 0.92); h += kn * 0.0008; }
        }
        h -= jointY * jointY * 0.0012 + seam * 0.008; c = mix3(c, black, seam * 0.9);
        if (stage >= 4 && p.burn > 0) {
          const b = p.burn * 1.9 - 0.9 + g.char[q] * 0.55 + jointY * 0.2, scorch = smooth(-0.45, 0.15, b), ch = smooth(0.08, 0.34, b);
          c = mix3(c, hex('#4b2a14'), scorch * 0.75);
          if (ch > 0) {
            const gap = g.gator.f2[q] - g.gator.f1[q], g2 = g.gator2.f2[q] - g.gator2.f1[q], cr = smooth(0.13, 0.015, gap), pill = smooth(0, 0.6, gap);
            const cb = mix3(mix3(black, hex('#34322f'), pill * 0.6 + 0.2 * smooth(0.0, 0.2, g2)), ash, smooth(0.65, 1.1, b) * (0.35 + 0.65 * (1 - pill)) * 0.75);
            c = mix3(c, cb, ch); h += ch * (0.007 * pill - 0.008 * cr - 0.0012 * smooth(0.12, 0, g2)); rough = mix(rough, 0.46, ch);
          } else rough = mix(rough, 0.7, scorch);
        } else if (stage < 4) rough = 0.75;
        m.set(q, c); m.ht[q] = h; m.rough[q] = rough;
      }
    }
    return m;
  },
};
