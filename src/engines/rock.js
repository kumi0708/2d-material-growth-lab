// 岩肌 — 大地の力で平行な割れ目（節理）が入り、次の世代は先の割れ目で止まる。残りは風化。
import { Maps, Rng, TAU, around, blur, clamp, fbm, hashf, heat, hex, mix, mix3, mod, smooth, spread, worley, wrapD } from '../core.js';

const S = 512; // 割れ目を走らせる格子

function crack(seed, density) {
  const rng = new Rng(seed), grid = new Int32Array(S * S), birth = [0], fam = [0];
  const bend = fbm(S, S, seed + 1, 4, 4, 4);
  const base = rng.range(-0.5, 0.35);
  const sets = [
    { a: base, n: 3 + density * 5, stop: 0.12, len: 1.3 },
    { a: base + rng.range(1.0, 1.5), n: 7 + density * 14, stop: 1, len: 1 },
    { a: base + rng.range(0.4, 0.8), n: 4 + density * 14, stop: 1, len: 0.45 },
  ];
  sets.forEach((set, f) => {
    const n = Math.round(set.n);
    for (let i = 0; i < n; i++) {
      const id = birth.length, x0 = rng.f() * S, y0 = rng.f() * S, a0 = set.a + rng.normal() * 0.13;
      const cells = [];
      let hit = false;
      if (grid[Math.floor(y0) * S + Math.floor(x0)]) continue;
      for (const dir of [1, -1]) {
        let x = x0, y = y0, a = a0;
        const L = S * set.len * rng.range(0.35, 0.75);
        for (let k = 0; k < L; k++) {
          const q = Math.floor(mod(y, S)) * S + Math.floor(mod(x, S));
          if (k > 2 && grid[q] && grid[q] !== id && rng.f() < set.stop) { hit = true; break; } // T 字で止まる
          cells.push(q); if (!grid[q]) grid[q] = id;
          a = a0 + bend[q] * 0.3;
          x += Math.cos(a) * dir; y += Math.sin(a) * dir;
          const q2 = Math.floor(mod(y, S)) * S + Math.floor(mod(x, S));
          if (!grid[q2] && rng.f() < 0.5) grid[q2] = id;
        }
      }
      birth.push((f + (i + 0.5) / n) / 3); fam.push(f + 1);
      if (!hit && cells.length < 20) cells.forEach((q) => { grid[q] = 0; });
    }
  });
  return { grid, birth, fam };
}

/** 割れ目で囲まれた塊に番号をふる */
function blocks(dist) {
  const lab = new Int32Array(S * S), st = new Int32Array(S * S);
  let c = 0;
  for (let i = 0; i < S * S; i++) {
    if (lab[i] || dist[i] < 1.5) continue;
    c++; let top = 0; st[top++] = i; lab[i] = c;
    while (top) {
      const q = st[--top], x = q % S, y = (q / S) | 0;
      for (const r of [y * S + mod(x + 1, S), y * S + mod(x - 1, S), mod(y + 1, S) * S + x, mod(y - 1, S) * S + x])
        if (!lab[r] && dist[r] >= 1.5) { lab[r] = c; st[top++] = r; }
    }
  }
  return spread(lab, S, S).id;
}

/** 傾いた平面を継ぎはぎした割れ肌。ゆがめたボロノイの 1 マスが 1 枚の平面 */
function facets(N, seed, cx, cy, tilt, warp) {
  const w = worley(N, N, seed, cx, cy, 1, warp, 0.3), out = new Float32Array(N * N);
  for (let q = 0; q < out.length; q++) {
    const i = w.id[q], gx = (hashf(i, 3, seed) - 0.5) * 2 * tilt, gy = (hashf(i, 4, seed) - 0.5) * 2 * tilt;
    out[q] = 0.25 + (hashf(i, 5, seed) - 0.5) * 0.35 + w.dx[q] * gx + w.dy[q] * gy;
  }
  return blur(out, N, N, N / 512); // 角をほんの少しだけ落とす
}

export default {
  id: 'rock', cm: 200, tile: true, aspect: [1, 1],
  name: { ja: '岩肌', en: 'Rock face' },
  time: { ja: (t) => (t < 0.4 ? `割れ目の世代 ${1 + Math.min(2, Math.floor(t / 0.1334))}` : `風化 ${Math.round(((t - 0.4) / 0.6) * 300)} 年`), en: (t) => (t < 0.4 ? `Joint family ${1 + Math.min(2, Math.floor(t / 0.1334))}` : `${Math.round(((t - 0.4) / 0.6) * 300)} years of weather`), seconds: 9 },
  params: [
    { id: 'joints', ja: '割れ目の数', en: 'Joints', def: 0.4, prep: true },
    { id: 'round', ja: '角の丸み', en: 'Rounding', def: 0.4 },
    { id: 'lichen', ja: '地衣', en: 'Lichen', def: 0.5 },
  ],
  stages: [
    { ja: ['節理の世代', '同じ力で割れるので向きがそろう。青が最初、次に緑、最後が橙。後から入る割れ目は先客に当たって T 字に止まる。'], en: ['Joint families', 'Cracks of one stress run parallel. Blue came first, then green, then orange; late ones stop at older ones in a T.'] },
    { ja: ['塊と割れ肌', '囲まれた塊ごとに段差がつき、面は傾いた平面の継ぎはぎ＋ハースト指数 0.8 の荒さになる。'], en: ['Blocks and facets', 'Each enclosed block sits at its own level; faces are tilted planes with Hurst 0.8 roughness.'] },
    { ja: ['風化', '角が丸まり、割れ目が広がって砂利がたまる。'], en: ['Weathering', 'Edges round off, joints widen and fill with grit.'] },
    { ja: ['しみと地衣', '割れ目から鉄さびがにじみ、地衣が年を追って丸く広がる。'], en: ['Stains and lichen', 'Iron seeps from the joints; lichen spreads outward in discs over the years.'] },
  ],
  prepare(N, seed, p) {
    const c = crack(seed, p.joints), sp = spread(c.grid, S, S), block = blocks(sp.d);
    const rng = new Rng(seed + 40), lichens = [];
    for (let i = 0; i < 95; i++) lichens.push({ x: rng.f(), y: rng.f(), r: Math.pow(rng.f(), 2.6) * 0.05 + 0.007, b: rng.f(), k: rng.int(3), s: rng.int(9999) });
    const fw = fbm(N, N, seed + 12, 11, 11, 5, 0.6);
    return {
      ...c, d: sp.d, near: sp.id, block, lichens,
      warp: fbm(N, N, seed + 2, 13, 13, 6, 0.68), warp2: fbm(N, N, seed + 3, 13, 13, 6, 0.68),
      f1: facets(N, seed + 4, 6, 5, 0.6, fw), f2: facets(N, seed + 5, 19, 23, 0.8, fw),
      frac: fbm(N, N, seed + 6, 6, 6, 8, 0.574),
      stain: fbm(N, N, seed + 7, 5, 3, 5, 0.6), grain: fbm(N, N, seed + 8, 160, 160, 2, 0.8),
      grit: worley(N, N, seed + 9, 95, 95, 1),
      lob: fbm(N, N, seed + 10, 40, 40, 3, 0.6),
    };
  },
  render(N, g, t, p, stage) {
    const m = new Maps(N, N), n = N * N, w = stage === 2 ? 0 : smooth(0.35, 1, t), form = clamp(t / 0.4);
    const famC = [hex('#3c6fb5'), hex('#4fa36a'), hex('#e08a3a')];
    const base = hex('#7f766a'), cold = hex('#5f6466'), warm = hex('#958169'), rust = hex('#8c5630'), dark = hex('#2d2823'), gritC = hex('#a89a80');
    const open = 1.2 + 2.6 * w, round = mix(4, 26, p.round) * (0.25 + 0.75 * w);
    for (let y = 0, q = 0; y < N; y++) for (let x = 0; x < N; x++, q++) {
      const u = mod(((x + 0.5) / N) * S + g.warp[q] * 5, S), v = mod(((y + 0.5) / N) * S + g.warp2[q] * 5, S);
      // 粗い格子の距離を双一次で読む
      const uu = u - 0.5, vv = v - 0.5, iu = Math.floor(uu), iv = Math.floor(vv), fu = uu - iu, fv = vv - iv;
      const a = mod(iv, S) * S, b = mod(iv + 1, S) * S, i0 = mod(iu, S), i1 = mod(iu + 1, S);
      const q0 = (fv < 0.5 ? a : b) + (fu < 0.5 ? i0 : i1);
      const id = g.near[q0], born = smooth(g.birth[id], g.birth[id] + 0.05, form);
      let d = (g.d[a + i0] * (1 - fu) + g.d[a + i1] * fu) * (1 - fv) + (g.d[b + i0] * (1 - fu) + g.d[b + i1] * fu) * fv;
      d = mix(60, d, born);
      const f = g.fam[id], width = open * (1.45 - 0.3 * f) * clamp(0.75 + g.stain[q] * 0.7, 0.25, 1.6);
      const cut = smooth(width + 1.6, width * 0.35, d);
      if (stage === 1) {
        const c = mix3(hex('#b9b4aa'), famC[Math.max(0, f - 1)], smooth(5, 1, d) * born);
        m.set(q, c, 1 + g.grain[q] * 0.04); m.ht[q] = -0.004 * cut; m.rough[q] = 0.95; continue;
      }
      const bl = g.block[q0], br = hashf(bl, 1, 1), lv = (br - 0.5) * form;
      const tx = (hashf(bl, 2, 1) - 0.5) * 0.05, ty = (hashf(bl, 3, 1) - 0.5) * 0.05;
      let h = lv * 0.05 + g.f1[q] * 0.05 + g.f2[q] * 0.011 + g.frac[q] * 0.0075 + tx * g.warp[q] * 0.3 + ty * g.warp2[q] * 0.3;
      if (stage >= 3) h -= 0.02 * Math.exp(-d / round) * (0.35 + w);
      h -= cut * (0.028 + 0.012 * w);
      let c = mix3(mix3(base, cold, br), warm, clamp(g.stain[q] * 0.5 + 0.25));
      let k = 1 + g.frac[q] * 0.1 + g.grain[q] * 0.13 + (br - 0.5) * 0.16 + (g.f2[q] - 0.25) * 0.22;
      let rough = 0.82;
      if (stage >= 3) {
        const fill = smooth(0.7, 1, cut) * w * smooth(-0.2, 0.5, g.stain[q] + g.lob[q] * 0.3);
        if (fill > 0) { const peb = clamp(1 - g.grit.f1[q] * 1.3); h += fill * (0.012 + 0.005 * peb); c = mix3(c, mix3(dark, gritC, peb * (0.3 + 0.6 * hashf(g.grit.id[q], 4, 4))), fill); }
        c = mix3(c, dark, (cut - fill * 0.9 > 0 ? cut - fill * 0.9 : 0) * 0.8);
      } else c = mix3(c, dark, cut * 0.8);
      if (stage >= 4) {
        const seep = Math.exp(-d / 20) * w * clamp(0.5 + g.stain[q]);
        c = mix3(c, rust, clamp(seep * 0.5)); c = mix3(c, dark, w * smooth(0.25, 0.9, g.stain[(q + (n >> 1)) % n]) * 0.42);
      }
      m.set(q, c, k); m.ht[q] = h; m.rough[q] = rough;
    }
    if (stage >= 4) {
      const cols = [[hex('#b9bfa9'), hex('#8f9a80')], [hex('#d1953a'), hex('#b06a22')], [hex('#d9d8cc'), hex('#a5a69c')]];
      for (const l of g.lichens) {
        const age = w - l.b * 0.6, r = l.r * age * p.lichen * 2.2;
        if (r < 0.003) continue;
        around(N, N, l.x, l.y, r * 1.4, (q, dx, dy) => {
          const a = Math.atan2(dy, dx), e = Math.hypot(dx, dy) / r + g.lob[q] * 0.16 + Math.sin(a * 7 + l.s) * 0.05;
          if (e > 1) return;
          const rim = smooth(0.6, 0.97, e), hole = smooth(0.42, 0.1, e) * smooth(0.02, 0.05, r);
          const on = smooth(1, 0.93, e) * (1 - hole * 0.75) * smooth(-0.9, -0.2, g.lob[q] + 0.6);
          m.blend(q, mix3(cols[l.k][1], cols[l.k][0], clamp(rim + g.lob[q] * 0.3)), on * 0.88);
          m.ht[q] += on * (0.0008 + 0.0013 * rim); m.rough[q] = mix(m.rough[q], 0.95, on);
        });
      }
    }
    return m;
  },
};
