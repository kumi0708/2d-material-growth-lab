// 森の床 — 毎年秋に葉が降り、上に積もり、下から朽ちて土になる。
import { Maps, Rng, TAU, around, clamp, fbm, hashf, heat, hex, mix, mix3, smooth, worley, white } from '../core.js';
import { stampBlade, stampLeaf } from './plants.js';

const T0 = 0.55, SPAN = 2.29; // 最初の秋の直前から、3 回目の落葉の直後まで
const fresh = {
  maple: ['#c8321f', '#e0662a', '#a3202a', '#e59a35'], ginkgo: ['#f0c331', '#e6b024', '#f4d55c'],
  oak: ['#b9682c', '#9a5226', '#c98a3e'], beech: ['#d79a36', '#c17c2c', '#9fa03c'],
};
for (const k in fresh) fresh[k] = fresh[k].map(hex);

export default {
  id: 'forest', cm: 80, tile: true, aspect: [1, 1],
  name: { ja: '森の床', en: 'Forest floor' },
  time: {
    ja: (t) => { const y = T0 + t * SPAN, f = y % 1; return `${Math.floor(y) + 1} 年目の${f < 0.25 ? '春' : f < 0.5 ? '夏' : f < 0.85 ? '秋' : '冬'}`; },
    en: (t) => { const y = T0 + t * SPAN, f = y % 1; return `Year ${Math.floor(y) + 1}, ${f < 0.25 ? 'spring' : f < 0.5 ? 'summer' : f < 0.85 ? 'autumn' : 'winter'}`; }, seconds: 12,
  },
  params: [
    { id: 'leaves', ja: '落ち葉', en: 'Leaf fall', def: 0.55 },
    { id: 'rot', ja: '朽ちる速さ', en: 'Rot', def: 0.45 },
    { id: 'grass', ja: '草とコケ', en: 'Grass and moss', def: 0.45 },
  ],
  stages: [
    { ja: ['土の床', '土の粒と小石。これが葉を受け止める下地になる。'], en: ['Soil bed', 'Crumbs and pebbles that catch whatever falls.'] },
    { ja: ['降り積もる順番', '1 枚ずつ高さを比べて重ねる。青は古い葉、赤は新しい葉。'], en: ['Order of falling', 'Each leaf is laid on top by comparing heights. Blue is old, red is new.'] },
    { ja: ['朽ちる', '葉は茶色くなり、柔らかい所から穴があき、最後に葉脈だけが残る。'], en: ['Rot', 'Leaves brown, open holes in the soft parts and end as bare veins.'] },
    { ja: ['生えるもの', '草とコケが群れて広がり、秋にはキノコが傘を開く。'], en: ['What grows', 'Grass and moss spread in clumps; mushrooms open in autumn.'] },
  ],
  prepare(N, seed) {
    const rng = new Rng(seed + 20), drops = [], clump = fbm(64, 64, seed + 21, 3, 3, 3);
    const kinds = ['maple', 'maple', 'ginkgo', 'ginkgo', 'oak', 'beech', 'beech'];
    for (let y = 0; y < 3; y++) for (let i = 0; i < 620; i++) {
      const kind = rng.pick(kinds), size = { maple: 0.05, ginkgo: 0.036, oak: 0.05, beech: 0.036 }[kind];
      drops.push({ kind, x: rng.f(), y: rng.f(), r: size * rng.range(0.65, 1.2), rot: rng.f() * TAU, birth: y + 0.6 + 0.26 * Math.pow(rng.f(), 0.8), col: rng.pick(fresh[kind]), rank: rng.f(), cup: rng.range(-0.5, 1), seed: rng.int(1 << 20), tone: rng.range(0.82, 1.12) });
    }
    drops.sort((a, b) => a.birth - b.birth);
    const twigs = Array.from({ length: 34 }, () => ({ x: rng.f(), y: rng.f(), len: rng.range(0.05, 0.2), rot: rng.f() * TAU, bend: rng.normal() * 0.5, w: rng.range(0.0016, 0.0042), birth: rng.f() * 2.8 }));
    const blades = [];
    for (let i = 0; i < 5200 && blades.length < 1500; i++) {
      const x = rng.f(), y = rng.f(), d = clump[Math.floor(y * 64) * 64 + Math.floor(x * 64)];
      if (d < 0.15) continue;
      const g = rng.f();
      blades.push({ x, y, rank: 1 - d + rng.f() * 0.5, len: rng.range(0.03, 0.085), rot: rng.f() * TAU, bend: rng.normal() * 0.9, w: rng.range(0.0011, 0.0022), z: 0.42, c0: hex('#2c3d16'), c1: mix3(hex('#6f8f30'), hex('#a9ad4a'), g) });
    }
    const shrooms = [];
    for (let k = 0; k < 4; k++) { const x = rng.f(), y = rng.f(), n = 2 + rng.int(4); for (let i = 0; i < n * 4; i++) { const s = { x: x + rng.normal() * 0.04, y: y + rng.normal() * 0.04, r: rng.range(0.012, 0.026), b: rng.f() * 0.12, k, s: rng.f() * 9 }; if (shrooms.filter((o) => o.k === k).length < n && shrooms.every((o) => Math.hypot(o.x - s.x, o.y - s.y) > (o.r + s.r) * 0.92)) shrooms.push(s); } }
    return {
      drops, twigs, blades, shrooms,
      bed: fbm(N, N, seed + 1, 5, 5, 6, 0.55), fine: fbm(N, N, seed + 2, 50, 50, 4, 0.7), rotN: fbm(N, N, seed + 3, 60, 60, 3, 0.7),
      crumb: worley(N, N, seed + 4, 60, 60, 1), crumb2: worley(N, N, seed + 5, 140, 140, 1), tuft: worley(N, N, seed + 6, 130, 130, 1), patch: fbm(N, N, seed + 7, 4, 4, 5, 0.6),
    };
  },
  render(N, g, t, p, stage) {
    const m = new Maps(N, N), n = N * N, T = T0 + t * SPAN;
    const soil = hex('#4a3626'), soilD = hex('#1f150d'), soilL = hex('#7a5f42'), mossC = hex('#6c8a2a'), mossD = hex('#27381a');
    for (let q = 0; q < n; q++) {
      const a = clamp(1 - g.crumb.f1[q] * 1.25), b = clamp(1 - g.crumb2.f1[q] * 1.2), r = hashf(g.crumb.id[q], 3, 1), big = r > 0.72 ? a : a * 0.35;
      let h = g.bed[q] * 0.008 + big * 0.006 + b * 0.0022 + g.fine[q] * 0.0008;
      let c = mix3(soilD, soil, clamp(0.35 + big * 0.5 + b * 0.35 + g.fine[q] * 0.25));
      if (r > 0.93) c = mix3(c, hex('#8b8478'), a); else c = mix3(c, soilL, b * r * 0.45);
      m.set(q, c); m.ht[q] = h; m.rough[q] = 0.95;
      if (stage >= 4) {
        const mo = smooth(0.05, 0.4, g.patch[q] + p.grass * 1.1 - 0.75 + (T - 1) * 0.12 + g.fine[q] * 0.1);
        if (mo > 0) { const tip = clamp(1 - g.tuft.f1[q] * 1.2); m.blend(q, mix3(mossD, mossC, tip), mo); m.ht[q] += mo * (0.006 + 0.005 * tip); }
      }
    }
    if (stage === 1) return m;
    const twigC = hex('#5b4733'), twigL = hex('#8d7860');
    let ti = 0;
    const twigUntil = (b) => {
      for (; ti < g.twigs.length; ti++) {
        const w = g.twigs[ti]; if (w.birth > b) return;
        let x = w.x, y = w.y, a = w.rot; const seg = 9;
        for (let i = 0; i < seg; i++) {
          const L = w.len / seg, r = w.w * (1 - 0.6 * i / seg), ca = Math.cos(a), sa = Math.sin(a);
          x += ca * L; y += sa * L;
          around(N, N, x, y, L * 0.7 + r, (q, dx, dy) => {
            const al = dx * ca + dy * sa, ac = (-dx * sa + dy * ca) / r;
            if (Math.abs(al) > L * 0.62 || Math.abs(ac) > 1) return;
            const z = 0.012 + r * 1.6 * Math.sqrt(1 - ac * ac);
            if (z < m.ht[q]) return;
            m.set(q, stage === 2 ? heat(w.birth / 3) : mix3(twigC, twigL, clamp(0.5 + g.fine[q] * 0.6 - ac * 0.2))); m.ht[q] = z; m.rough[q] = 0.85;
          });
          a += (w.bend + (hashf(i, ti, 5) - 0.5) * 2.4) / seg;
        }
      }
    };
    g.twigs.sort((a, b) => a.birth - b.birth);
    const brown = hex('#6d4526'), dark = hex('#33210f'), vc = hex('#d8b487');
    for (const d of g.drops) {
      if (d.birth > T) break;
      twigUntil(Math.min(d.birth, T));
      if (d.rank > p.leaves * 1.25 + 0.12) continue;
      const age = (T - d.birth) * (0.45 + p.rot * 1.3), rot = smooth(0.12, 1.05, age), gone = smooth(0.75, 1.75, age);
      if (gone >= 1) continue;
      const body = mix3(mix3(d.col, brown, smooth(0.06, 0.6, age)), dark, rot * 0.75), thin = 1 - 0.8 * rot;
      const settle = 1 - 0.55 * smooth(0, 1, age);
      stampLeaf(m, N, d, (q, u, v, vein, edge) => {
        const e2 = u * u + v * v;
        const z = 0.0022 + (0.0105 * d.cup * e2 + 0.0042 * Math.sin(u * 3 + d.seed) * v + 0.0014 * vein + 0.0008 * smooth(0.12, 0, edge)) * thin * settle;
        if (stage === 2) return { c: mix3(heat((d.birth - 0.6) / 2.3), [0, 0, 0], 0.25 * vein + (edge < 0.05 ? 0.3 : 0)), z, rough: 0.9 };
        const hole = g.rotN[q] * 0.5 + 0.5 + vein * 0.55;
        if (hole < gone * 1.35 - 0.08) return null;
        const spot = smooth(0.35, 0.8, g.rotN[q] + age * 0.35);
        let c = mix3(body, vc, vein * (0.34 - 0.2 * rot));
        c = mix3(c, dark, spot * 0.5 + 0.35 * smooth(0.08, 0, edge) * smooth(0, 0.4, age));
        const k = d.tone * (1 + 0.1 * g.fine[q] + 0.08 * (v > 0 ? 1 : -1));
        return { c: [c[0] * k, c[1] * k, c[2] * k], z, rough: mix(0.52, 0.9, rot) };
      });
    }
    twigUntil(T);
    if (stage >= 4) {
      const f = T % 1, grow = clamp(0.35 + 0.65 * smooth(0, 0.5, f)) * (0.6 + 0.4 * smooth(0.6, 2.6, T));
      for (const b of g.blades) if (b.rank < p.grass * 1.35) stampBlade(m, N, b, b.len * grow, 0.008);
      const caps = [[hex('#b3261e'), hex('#f3ead8')], [hex('#c98d4b'), hex('#e7c792')], [hex('#e9dcc4'), hex('#c3ab87')], [hex('#8a5a3c'), hex('#c69a6c')]];
      const open = smooth(0.5, 0.72, f) * (1 - smooth(0.93, 1, f));
      if (open > 0.02) for (const s of g.shrooms) {
        const r = s.r * smooth(s.b, s.b + 0.6, open); if (r < 0.003) continue;
        around(N, N, s.x, s.y, r, (q, dx, dy) => {
          const e = Math.hypot(dx, dy) / r, a = Math.atan2(dy, dx); if (e > 1 + 0.03 * Math.sin(a * 5 + s.s)) return;
          const dome = Math.sqrt(Math.max(0, 1 - e * e)), z = 0.03 + r * 0.55 * dome;
          let c = mix3(caps[s.k][0], caps[s.k][1], s.k === 0 ? 0 : clamp(1.15 - e * 1.2 + 0.1 * Math.sin(a * 30)));
          if (s.k === 0) { const u = Math.sin(dx / r * 7.5 + s.s) * Math.sin(dy / r * 7.5 + s.s * 2); c = mix3(c, caps[0][1], smooth(0.5, 0.68, u)); }
          m.set(q, c, 0.88 + 0.16 * dome); m.ht[q] = Math.max(m.ht[q], z); m.rough[q] = 0.38;
        });
      }
    }
    return m;
  },
};
