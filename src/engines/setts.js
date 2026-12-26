// 石畳 — 砂を敷き、石を 1 列ずつ据え、人が歩いて丸くなり、目地に緑が入る。
import { Maps, Rng, TAU, clamp, fbm, hashf, heat, hex, mix, mix3, mod, smooth, worley } from '../core.js';
import { stampBlade } from './plants.js';

export default {
  id: 'setts', cm: 120, tile: true, aspect: [1, 1],
  name: { ja: '石畳', en: 'Stone setts' },
  time: { ja: (t) => (t < 0.3 ? `${Math.floor((t / 0.3) * 10)} 列目を据えている` : `据えてから ${Math.round(((t - 0.3) / 0.7) * 150)} 年`), en: (t) => (t < 0.3 ? `Laying row ${Math.floor((t / 0.3) * 10)}` : `${Math.round(((t - 0.3) / 0.7) * 150)} years on`), seconds: 10 },
  params: [
    { id: 'even', ja: '石のそろい', en: 'Regularity', def: 0.45, prep: true },
    { id: 'wear', ja: 'すり減り', en: 'Wear', def: 0.5 },
    { id: 'moss', ja: '目地の緑', en: 'Joint green', def: 0.5 },
  ],
  stages: [
    { ja: ['据える順番', '列ごとに幅の違う石を割り付け、上の列と目地をずらす。色は据えた順。'], en: ['Laying order', 'Each course gets stones of random width, joints staggered. Colour is laying order.'] },
    { ja: ['石の形', '角丸の四角にノイズでゆがみをつけ、1 個ずつ傾きと沈みを変える。'], en: ['Stone shapes', 'Rounded boxes bent by noise; each stone gets its own tilt and sink.'] },
    { ja: ['花崗岩の粒', '長石・石英・黒雲母の粒を、ボロノイ分割の 1 マス 1 結晶で並べる。'], en: ['Granite grain', 'Feldspar, quartz and mica: one Voronoi cell per crystal.'] },
    { ja: ['年月', '踏まれる面は磨かれ、低い目地にコケと草が入る。'], en: ['Years', 'Trodden faces polish; moss and grass settle in the low joints.'] },
  ],
  prepare(N, seed, p) {
    const rng = new Rng(seed + 60), R = 10, rows = [];
    for (let r = 0; r < R; r++) {
      const k = 7 + rng.int(2), w = Array.from({ length: k }, () => 1 + rng.normal() * 0.3 * (1.15 - p.even)).map((x) => clamp(x, 0.5, 1.9));
      const sum = w.reduce((a, b) => a + b), off = (r % 2) * (0.5 / k) + rng.range(-0.02, 0.02); let x = off;
      rows.push(w.map((v, i) => { const s = { x0: x, w: v / sum, order: (r + (i + 0.5) / k) / R, id: r * 20 + i }; x += v / sum; return s; }));
    }
    const pal = ['#8e8a84', '#a39a90', '#7c8087', '#b09a8c', '#9aa09a', '#a78478', '#6f7680', '#b7ac98'].map(hex), st = [];
    for (let i = 0; i < R * 20; i++) st.push({ c: mix3(rng.pick(pal), rng.pick(pal), rng.f() * 0.6), tx: rng.normal(), ty: rng.normal(), sink: rng.f(), k: rng.range(0.82, 1.14), pink: rng.f(), r: rng.range(0.7, 1.3) });
    const blades = Array.from({ length: 1500 }, () => ({ x: rng.f(), y: rng.f(), rank: rng.f(), len: rng.range(0.014, 0.04), rot: rng.f() * TAU, bend: rng.normal(), w: rng.range(0.0008, 0.0015), z: 0.5, c0: hex('#33461a'), c1: hex('#8fa544') }));
    return {
      rows, st, blades, R,
      wa: fbm(N, N, seed + 1, 14, 14, 4, 0.55), wb: fbm(N, N, seed + 2, 14, 14, 4, 0.55), face: fbm(N, N, seed + 3, 34, 34, 5, 0.6), wide: fbm(N, N, seed + 4, 3, 3, 4),
      cr: worley(N, N, seed + 5, 250, 250, 1), sand: worley(N, N, seed + 6, 210, 210, 1), peb: worley(N, N, seed + 8, 70, 70, 1), tuft: worley(N, N, seed + 7, 140, 140, 1),
    };
  },
  render(N, g, t, p, stage) {
    const m = new Maps(N, N), lay = t / 0.3, yrs = clamp((t - 0.3) / 0.7), wear = yrs * p.wear, R = g.R;
    const sand = hex('#9c8765'), sandD = hex('#55452f'), sandL = hex('#cbb68e'), mossC = hex('#6d8a2c'), mossD = hex('#29371a');
    const joint = new Float32Array(N * N);
    for (let y = 0, q = 0; y < N; y++) for (let x = 0; x < N; x++, q++) {
      const ux = (x + 0.5) / N + g.wa[q] * 0.0035, vy = mod((y + 0.5) / N + g.wb[q] * 0.0035, 1) * R, r = Math.min(R - 1, Math.floor(vy)), row = g.rows[r];
      const xx = mod(ux - row[0].x0, 1) + row[0].x0;
      let s = row[0]; for (const k of row) if (xx >= k.x0) s = k;
      const S = g.st[s.id], hx = s.w / 2, hy = 0.5 / R, lx = xx - s.x0 - hx, ly = (vy - r - 0.5) / R;
      const placed = smooth(s.order, s.order + 0.025, lay);
      const gapw = 0.0056 + 0.003 * wear + 0.0025 * (S.sink - 0.5), rad = (0.012 + 0.012 * wear) * S.r;
      const ax = Math.abs(lx) - hx + gapw + rad, ay = Math.abs(ly) - hy + gapw + rad;
      const d = Math.hypot(Math.max(ax, 0), Math.max(ay, 0)) + Math.min(Math.max(ax, ay), 0) - rad + g.wa[q] * 0.0022 + g.face[q] * 0.0009;
      const grain = clamp(1 - g.sand.f1[q] * 1.2), pb = hashf(g.peb.id[q], 4, 9) < 0.18 ? smooth(0.1, 0.5, 1 - g.peb.f1[q] * 1.7) : 0;
      let h = -0.017 + g.wide[q] * 0.002 + grain * 0.0011 + pb * 0.003 + g.face[q] * 0.0008;
      let c = mix3(sandD, mix3(sand, sandL, hashf(g.sand.id[q], 1, 1)), clamp(0.35 + grain * 0.75)), rough = 0.95;
      if (pb) c = mix3(c, hex('#8d857a'), pb);
      const inside = smooth(0.0009, -0.0009, d) * placed;
      joint[q] = 1 - inside;
      if (inside > 0) {
        const e = clamp(-d / 0.02), dome = 1 - Math.pow(1 - e, 2.4), tilt = (lx * S.tx + ly * S.ty) * 0.045;
        const hs = -0.012 + 0.015 * dome + tilt - S.sink * 0.004 * (0.4 + yrs) + g.face[q] * 0.0017 * (1 - wear * 0.75) + (1 - placed) * 0.02;
        let cs = S.c; const cid = g.cr.id[q], hr = hashf(cid, 7, 1);
        if (stage === 1) cs = heat(s.order);
        else if (stage === 2) cs = hex('#a8a49b');
        else {
          const mineral = hr < 0.16 ? hex('#2c2c2f') : hr < 0.42 ? mix3(hex('#e4ddd0'), hex('#d9a692'), S.pink) : hr < 0.62 ? hex('#6f7478') : S.c;
          cs = mix3(S.c, mineral, (hr < 0.16 ? 0.5 : 0.46) * smooth(0.02, 0.2, g.cr.f2[q] - g.cr.f1[q]));
          const k = S.k * (1 + g.face[q] * 0.09 + g.wide[q] * 0.06); cs = [cs[0] * k, cs[1] * k, cs[2] * k];
          cs = mix3(cs, sandD, 0.55 * smooth(0.35, 0, e) * (0.35 + 0.65 * yrs));
        }
        const sharp = 1; h = mix(h, hs, inside * sharp); c = mix3(c, cs, inside);
        rough = mix(0.8, 0.8 - 0.42 * wear * e, inside);
      }
      if (stage >= 4) {
        const dm = p.moss * 1.7 * smooth(0.05, 1, yrs) - 0.75 + g.wide[(q + N * (N >> 1)) % (N * N)] * 0.55 + joint[q] * 0.5 - smooth(0.0, 0.014, -d) * inside * 0.9 + g.face[q] * 0.14;
        const mo = smooth(0, 0.22, dm);
        if (mo > 0) { const tip = clamp(1 - g.tuft.f1[q] * 1.2); c = mix3(c, mix3(mossD, mossC, tip), mo * 0.96); h += mo * (0.005 + 0.004 * tip); rough = mix(rough, 1, mo); }
      }
      m.set(q, c); m.ht[q] = h; m.rough[q] = rough;
    }
    if (stage >= 4) for (const b of g.blades) {
      const q = Math.floor(b.y * N) * N + Math.floor(b.x * N);
      if (joint[q] > 0.6 && b.rank < p.moss * yrs * 0.9 + g.wide[q] * 0.3) stampBlade(m, N, b, b.len, -0.012);
    }
    return m;
  },
};
