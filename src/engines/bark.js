// 樹皮 — 幹が太るのに、死んだ外側の皮は伸びない。だから幅の広い板から順に縦へ裂ける。
import { Maps, Rng, blur, clamp, fbm, hashf, heat, hex, mix, mix3, mod, smooth, worley, wrapD } from '../core.js';

const ROWS = 256, YEARS = 80, R0 = 0.12;
const radius = (year) => R0 + (1 - R0) * (year / YEARS);

/** 裂け目の成長。行ごとに「今ある裂け目の位置」を持ち、広すぎる板を探して割る */
function growSplits(seed, crit) {
  const rng = new Rng(seed);
  const rows = Array.from({ length: ROWS }, () => []);
  const splits = [];
  const lean = fbm(ROWS, ROWS, seed + 5, 3, 3, 3);
  const weak = fbm(ROWS, ROWS, seed + 6, 6, 4, 3);
  const gapAt = (row, x) => {
    let l = 1, r = 1;
    for (const e of row) { const d = mod(e.x - x, 1); if (d < r) r = d; if (1 - d < l) l = 1 - d; }
    return [l, r];
  };
  for (let year = 1; year <= YEARS; year++) {
    const s = radius(year);
    for (let probe = 0; probe < 90; probe++) {
      const y = rng.int(ROWS), row = rows[y];
      let x = rng.f(), gap = 1;
      if (row.length) {
        gap = 0;
        const xs = row.map((e) => e.x).sort((a, b) => a - b);
        for (let i = 0; i < xs.length; i++) {
          const g = xs.length === 1 ? 1 : mod(xs[(i + 1) % xs.length] - xs[i], 1);
          if (g > gap) { gap = g; x = mod(xs[i] + g * rng.range(0.36, 0.64), 1); }
        }
      }
      const tough = 1 + 0.35 * weak[y * ROWS + Math.floor(x * ROWS)];
      if (gap * s < crit * tough) continue;
      // 幹に沿って両方向へ走る。先に裂けた所の近くは力が抜けているので、そこで止まるか合流する
      const id = splits.length, path = [[y, x]], joined = [false, false];
      const reach = Math.min(ROWS * 0.49, 30 - Math.log(rng.f() + 1e-3) * 75);
      for (const side of [0, 1]) {
        const dir = side ? 1 : -1;
        let px = x, drift = 0;
        for (let k = 1; k < reach; k++) {
          const ry = mod(y + dir * k, ROWS);
          drift = drift * 0.92 + rng.normal() * 0.00055;
          px = mod(px + drift + lean[ry * ROWS + Math.floor(px * ROWS)] * 0.0016 * dir, 1);
          const [l, r] = gapAt(rows[ry], px);
          if (l < 0.012 || r < 0.012) { joined[side] = true; break; }
          if (rows[ry].length && (l + r) * s < crit * 0.5) break;
          if (side) path.push([ry, px]); else path.unshift([ry, px]);
        }
      }
      const m = path.length;
      if (m < 8) continue;
      splits.push({ birth: year, len: m });
      path.forEach(([ry, xx], k) => {
        const a = smooth(0, joined[0] ? 5 : m * 0.3, k + 1), b = smooth(0, joined[1] ? 5 : m * 0.3, m - k);
        rows[ry].push({ x: xx, id, taper: Math.min(a, b), from: Math.abs(k - m / 2) / (m / 2) });
      });
    }
  }
  for (const r of rows) r.sort((a, b) => a.x - b.x);
  return { rows, splits };
}

export default {
  id: 'bark', cm: 60, tile: true, aspect: [1, 1],
  name: { ja: '樹皮', en: 'Bark' },
  time: { ja: (t) => `樹齢 ${Math.round(t * YEARS)} 年`, en: (t) => `${Math.round(t * YEARS)} years old`, seconds: 9 },
  params: [
    { id: 'tough', ja: '皮の強さ', en: 'Toughness', def: 0.45, prep: true },
    { id: 'flake', ja: 'はがれ', en: 'Flaking', def: 0.55 },
    { id: 'moss', ja: 'コケ', en: 'Moss', def: 0.4 },
  ],
  stages: [
    { ja: ['引っぱりの力', '幹が太ると皮に周方向の力がかかる。赤い所ほど板が広く、次に裂けやすい。'], en: ['Hoop strain', 'Girth growth stretches the bark. Red plates are the widest and will split next.'] },
    { ja: ['裂けて開く', '裂け目は幹に沿って走り、古いものほど広く深く開く。'], en: ['Splits open', 'Splits run along the trunk; older ones open wider and deeper.'] },
    { ja: ['繊維とはがれ', '外皮が木目に沿ったうろこ状にめくれ、上の列が下の列に重なる。'], en: ['Fibres and flakes', 'The outer bark peels along the grain into overlapping scales.'] },
    { ja: ['色とコケ', '裂け目の底は新しい赤茶、表は雨と日で灰色に。湿った側からコケと地衣が広がる。'], en: ['Colour and moss', 'Fresh inner bark is red-brown, old faces weather to grey, moss and lichen spread from the damp side.'] },
  ],
  prepare(N, seed, p) {
    const s = growSplits(seed, mix(0.075, 0.2, p.tough));
    return {
      ...s,
      warp: fbm(N, N, seed + 1, 24, 7, 5, 0.6),
      big: fbm(N, N, seed + 2, 4, 3, 4),
      fibre: fbm(N, N, seed + 3, 90, 8, 4, 0.65),
      grit: fbm(N, N, seed + 4, 70, 60, 3, 0.7),
      patch: fbm(N, N, seed + 8, 3, 5, 5, 0.6),
      scale: worley(N, N, seed + 9, 21, 8, 0.95, fbm(N, N, seed + 10, 14, 6, 3), 0.42),
      lent: worley(N, N, seed + 11, 9, 46, 0.9),
      tuft: worley(N, N, seed + 12, 150, 150, 1),
    };
  },
  render(N, g, t, p, stage) {
    const m = new Maps(N, N), year = t * YEARS, s = radius(year), n = N * N;
    const furrow = new Float32Array(n), young = new Float32Array(n);
    const plate = new Float32Array(n), strain = new Float32Array(n);
    for (let y = 0, q = 0; y < N; y++) {
      const fy = ((y + 0.5) / N) * ROWS - 0.5, r0 = mod(Math.floor(fy), ROWS), r1 = (r0 + 1) % ROWS, fr = fy - Math.floor(fy);
      // 二つの行の間をなめらかにつなぐ
      const list = [];
      for (const e of g.rows[r0]) {
        const sp = g.splits[e.id];
        if (sp.birth > year) continue;
        const o = g.rows[r1].find((k) => k.id === e.id);
        const x = o ? e.x + wrapD(o.x - e.x) * fr : e.x;
        const age = (s - radius(sp.birth)) / (1 - R0), ta = o ? mix(e.taper, o.taper, fr) : e.taper * (1 - fr);
        // 生まれた直後は中央から上下へ走る
        const run = smooth(0, 1, clamp((year - sp.birth) / 5 + 0.15) * 1.6 - e.from);
        list.push([mod(x, 1), Math.max(0.0012, 0.021 * Math.pow(age, 0.75)) * Math.sqrt(ta) * run, age]);
      }
      list.sort((a, b) => a[0] - b[0]);
      const L = list.length;
      let k = 0;
      for (let x = 0; x < N; x++, q++) {
        const u = (x + 0.5) / N + g.warp[q] * 0.0065;
        if (!L) { strain[q] = 1 * s; plate[q] = 0.3; continue; }
        while (k < L && list[k][0] < u) k++;
        while (k > 0 && list[k - 1][0] >= u) k--;
        const a = list[(k + L - 1) % L], b = list[k % L];
        const dl = mod(u - a[0], 1), dr = L === 1 ? 1 - dl : mod(b[0] - u, 1);
        const fa = a[1] > 0 ? 1 - dl / a[1] : 0, fb = b[1] > 0 ? 1 - dr / b[1] : 0;
        const f = Math.max(fa, fb);
        furrow[q] = clamp(f); young[q] = fa > fb ? 1 - a[2] : 1 - b[2];
        const gap = dl + dr;
        strain[q] = gap * s; plate[q] = clamp((4 * dl * dr) / (gap * gap)) * clamp(gap * 7);
      }
    }
    // 裂け目の端で板の幅が急に変わる段を、縦横にならす
    const plateS = blur(plate, N, N, N * 0.011), strainS = stage === 1 ? blur(strain, N, N, N * 0.008) : strain;
    const face = hex('#7d7062'), pale = hex('#a39a8b'), dark = hex('#2a1d15'), inner = hex('#8a4a2b'), youngBark = hex('#7a6a50');
    const mossC = hex('#5d7328'), mossD = hex('#28361a'), lichC = hex('#a9b49a');
    const old = smooth(0.1, 0.55, t), peel = p.flake * old;
    const mossAmt = stage >= 4 ? p.moss * smooth(0.35, 1, t) : 0;
    for (let q = 0; q < n; q++) {
      const f = furrow[q], open = smooth(0, 0.55, f);
      let h = 0.006 * plateS[q] * old - 0.034 * open * (0.55 + 0.45 * s) + 0.004 * g.big[q];
      let c, rough = 0.86;
      if (stage === 1) {
        m.set(q, heat(strainS[q] * 2.6 + 0.04 * g.grit[q]), 0.95); m.ht[q] = h * 0.35; m.rough[q] = 0.9; continue;
      }
      h += g.warp[q] * 0.0009;
      c = mix3(youngBark, face, old);
      if (stage >= 3) {
        // うろこ：下の端が浮き、上の端は隣の下へもぐる
        const id = g.scale.id[q], r = hashf(id, 1, 3), on = smooth(r * 0.9, r * 0.9 + 0.12, peel);
        const lift = clamp(0.5 + g.scale.dy[q] * 0.75 + g.scale.dx[q] * (r - 0.5)), gap = smooth(0, 0.14, g.scale.f2[q] - g.scale.f1[q]);
        h += on * (1 - open) * (0.0075 * lift * gap - 0.0035 * (1 - gap) + (r - 0.5) * 0.004);
        h += g.fibre[q] * 0.0011 * (0.4 + old) + g.grit[q] * 0.0005;
        const lent = smooth(0.34, 0.16, g.lent.f1[q]) * (1 - old) * (hashf(g.lent.id[q], 2, 2) > 0.45 ? 1 : 0);
        h += lent * 0.0022;
        c = mix3(c, pale, clamp(on * lift * 0.55 + g.fibre[q] * 0.22 + lent * 0.6 + (r - 0.5) * 0.3 * on));
        c = mix3(c, dark, on * (1 - gap) * 0.75);
      }
      if (stage >= 4) {
        const cavity = clamp(open * 1.15);
        c = mix3(c, mix3(dark, inner, clamp(young[q] * 1.1 - 0.1) * (1 - smooth(0.55, 1, f) * 0.5)), cavity);
        const k = 1 + g.big[q] * 0.16 + g.grit[q] * 0.14;
        c = [c[0] * k, c[1] * k, c[2] * k];
        // 地衣は乾いた表に、コケは湿った溝のふちに
        const li = smooth(0.42, 0.62, g.patch[q] * 0.7 + 0.38 * mossAmt * 1.6 + g.grit[q] * 0.18 - f) * smooth(0, 0.3, mossAmt);
        c = mix3(c, lichC, li * 0.72); h += li * 0.0012;
        const damp = mossAmt * 1.5 - 0.62 + g.patch[(q + (n >> 1)) % n] * 0.55 + 0.42 * smooth(0, 0.5, f) - 0.5 * smooth(0.6, 1, f) + g.grit[q] * 0.12;
        const mo = smooth(0.0, 0.24, damp);
        if (mo > 0) {
          const tip = clamp(1 - g.tuft.f1[q] * 1.25);
          c = mix3(c, mix3(mossD, mossC, clamp(tip * 0.95 + g.grit[q] * 0.2)), mo * 0.95);
          h += mo * (0.006 + 0.0045 * tip); rough = mix(rough, 1, mo);
        }
      } else if (stage === 2) c = mix3(c, dark, open * 0.75);
      m.set(q, c); m.ht[q] = h; m.rough[q] = rough;
    }
    return m;
  },
};
