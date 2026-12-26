// 泥とクローバー — 1 株がつるを伸ばし、少し先に子株を下ろす。それをくり返して泥を覆う。
import { Maps, Rng, TAU, around, clamp, fbm, hashf, heat, hex, mix, mix3, smooth, worley, wrapD } from '../core.js';
import { speck, stampLeaf } from './plants.js';

function colonise(seed) {
  const rng = new Rng(seed + 30), nodes = [], G = 40, cell = new Map();
  const near = (x, y, d) => {
    const cx = Math.floor(x * G), cy = Math.floor(y * G);
    for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) for (const n of cell.get(((cy + j + G) % G) * G + ((cx + i + G) % G)) || [])
      if (Math.hypot(wrapD(n.x - x), wrapD(n.y - y)) < d) return true;
    return false;
  };
  const add = (x, y, birth, parent, dir) => {
    x = ((x % 1) + 1) % 1; y = ((y % 1) + 1) % 1;
    const n = { x, y, birth, parent, dir, r: rng.range(0.025, 0.041), rot: rng.f() * TAU, tone: rng.range(0.78, 1.15), h: rng.f(), seed: rng.int(99999), rank: rng.f() };
    nodes.push(n); const k = Math.floor(y * G) * G + Math.floor(x * G); cell.set(k, [...(cell.get(k) || []), n]);
  };
  for (let i = 0; i < 6; i++) add(rng.f(), rng.f(), rng.f() * 0.05, -1, rng.f() * TAU);
  for (let k = 0; k < nodes.length && nodes.length < 700; k++) {
    const n = nodes[k];
    if (n.birth > 1) continue;
    const kids = 1 + rng.int(3);
    for (let i = 0; i < kids; i++) {
      const a = n.dir + rng.normal() * 0.9, d = rng.range(0.032, 0.058), x = n.x + Math.cos(a) * d, y = n.y + Math.sin(a) * d;
      if (!near(((x % 1) + 1) % 1, ((y % 1) + 1) % 1, 0.0235)) add(x, y, n.birth + rng.range(0.025, 0.07), k, a);
    }
    nodes.sort((a, b) => a.birth - b.birth);
  }
  // 四つ葉は 3 本だけ。上の方に出て隠れないものを選ぶ
  const tops = nodes.filter((n) => n.birth < 0.55).sort((a, b) => b.h - a.h);
  tops.slice(0, 3).forEach((n) => { n.four = true; n.h = 1.25; n.rank = 0; });
  return nodes;
}

export default {
  id: 'clover', cm: 70, tile: true, aspect: [1, 1],
  name: { ja: '泥とクローバー', en: 'Mud and clover' },
  time: { ja: (t) => `${Math.round(t * 16)} 週目`, en: (t) => `Week ${Math.round(t * 16)}`, seconds: 9 },
  params: [
    { id: 'spread', ja: '広がり', en: 'Spread', def: 0.6 },
    { id: 'dry', ja: '泥の乾き', en: 'Dry mud', def: 0.45 },
    { id: 'flower', ja: '花', en: 'Flowers', def: 0.4 },
  ],
  hint: { ja: '四つ葉が 3 本だけ混じっています。見つけたらクリック。', en: 'Three four-leaf clovers are hiding here. Click them when you spot one.' },
  stages: [
    { ja: ['泥', '乾いて縮んだ泥が多角形に割れる。'], en: ['Mud', 'Drying mud shrinks and cracks into polygons.'] },
    { ja: ['つるの家系図', '親から子へ伸びたつる。青が古い株、赤が新しい株。'], en: ['Runner family tree', 'Runners from parent to child plants. Blue is old, red is new.'] },
    { ja: ['葉を広げる', '小葉 3 枚を高さ順に重ねる。古い株ほど背が高く、下の葉は影になる。'], en: ['Leaves open', 'Three leaflets each, stacked by height. Older plants stand taller and shade the rest.'] },
    { ja: ['模様と花', '葉の白い帯と、上から見た白い花の玉。'], en: ['Bands and flowers', 'The pale band on each leaflet, and white flower heads from above.'] },
  ],
  prepare(N, seed) {
    return {
      nodes: colonise(seed),
      bed: fbm(N, N, seed + 1, 4, 4, 6, 0.55), fine: fbm(N, N, seed + 2, 60, 60, 4, 0.7),
      mud: worley(N, N, seed + 3, 11, 11, 0.95, fbm(N, N, seed + 5, 12, 12, 4, 0.6), 0.22), peb: worley(N, N, seed + 4, 90, 90, 1),
    };
  },
  render(N, g, t, p, stage) {
    const m = new Maps(N, N), n = N * N;
    const mud = hex('#6b5138'), mudL = hex('#96795a'), mudD = hex('#2e2115');
    for (let q = 0; q < n; q++) {
      const gap = g.mud.f2[q] - g.mud.f1[q], cr = smooth(0.09 * p.dry + 0.012, 0.0, gap) * smooth(0, 0.3, p.dry), curl = smooth(0.4, 0, gap) * p.dry;
      const peb = hashf(g.peb.id[q], 4, 9) < 0.07 ? clamp(1 - g.peb.f1[q] * 1.5) : 0;
      m.ht[q] = g.bed[q] * 0.008 + g.fine[q] * 0.0011 + curl * 0.004 - cr * 0.02 + peb * 0.005;
      let c = mix3(mix3(mud, mudL, clamp(p.dry * 0.8 + g.bed[q] * 0.3)), mudD, clamp(cr * 0.9 - g.fine[q] * 0.12));
      if (peb) c = mix3(c, hex('#a39c8e'), smooth(0.1, 0.3, peb));
      m.set(q, c); m.rough[q] = mix(0.55, 0.95, p.dry);
    }
    m.extra = { four: [] };
    if (stage === 1) return m;
    const T = t * 1.02, runner = hex('#8d6b52'), on = (k) => k.birth < T && k.rank < p.spread * 1.35 + 0.15;
    for (const k of g.nodes) {
      if (!on(k) || k.parent < 0) continue;
      const L = 0.045, ca = Math.cos(k.dir), sa = Math.sin(k.dir), w = stage === 2 ? 0.0028 : 0.0014;
      around(N, N, k.x - ca * L / 2, k.y - sa * L / 2, L * 0.6, (q, dx, dy) => {
        const al = dx * ca + dy * sa, ac = Math.abs(-dx * sa + dy * ca) / w;
        if (Math.abs(al) > L / 2 || ac > 1) return;
        m.set(q, stage === 2 ? heat(k.birth) : runner); m.ht[q] = Math.max(m.ht[q], 0.01 + w * Math.sqrt(1 - ac * ac));
      });
      if (stage === 2) around(N, N, k.x, k.y, 0.008, (q, dx, dy) => { const e = Math.hypot(dx, dy) / 0.008; if (e < 1) { m.set(q, heat(k.birth), 1.05); m.ht[q] = 0.016 + 0.006 * Math.sqrt(1 - e * e); } });
    }
    if (stage === 2) return m;
    const deep = hex('#1f3a18'), green = hex('#477a2f'), lime = hex('#86a94c'), band = hex('#cfe0b4');
    const list = g.nodes.filter(on).map((k) => ({ ...k, z: 0.012 + 0.034 * (0.35 * clamp((T - k.birth) * 2) + 0.65 * k.h) })).sort((a, b) => a.z - b.z);
    for (const k of list) {
      const age = clamp((T - k.birth) / 0.16), r = k.r * smooth(0, 1, age) * (k.four ? 1.12 : 1);
      if (r < 0.004) continue;
      const leaves = k.four ? 4 : 3, lit = clamp((k.z - 0.014) / 0.032);
      const body = mix3(mix3(deep, green, 0.35 + lit * 0.65), lime, (1 - age) * 0.6 + k.tone * 0.22 * lit);
      for (let i = 0; i < leaves; i++) {
        const a = k.rot + (i / leaves) * TAU, rr = r * (leaves === 4 ? 0.52 : 0.58);
        const o = { kind: 'clover', x: k.x + Math.cos(a) * rr, y: k.y + Math.sin(a) * rr, r: rr * 1.04, rot: a };
        stampLeafAt(m, N, o, k.z, (q, u, v, vein, edge) => {
          let c = body;
          if (stage >= 4) { const b = Math.abs(u - 0.02 - 0.75 * (0.3 - Math.abs(v))); c = mix3(c, band, smooth(0.2, 0.06, b) * smooth(0.02, 0.12, edge) * 0.55); }
          c = mix3(c, lime, vein * 0.28);
          const s = k.tone * (0.92 + 0.12 * (v > 0 ? 1 : 0) + 0.1 * u + g.fine[q] * 0.04);
          return { c: [c[0] * s, c[1] * s, c[2] * s], z: 0.004 * Math.abs(v) * 1.4 + 0.002 * (1 - u * u) - 0.0006 * vein, rough: 0.5 };
        });
      }
      if (k.four && age > 0.8) m.extra.four.push({ x: k.x, y: k.y, r });
    }
    if (stage >= 4) for (const k of list) {
      if (k.four || k.seed % 100 > p.flower * 22 || T - k.birth < 0.3) continue;
      const r = 0.021 * smooth(0.3, 0.5, T - k.birth);
      around(N, N, k.x, k.y, r * 1.1, (q, dx, dy) => {
        const e = Math.hypot(dx, dy) / r, a = Math.atan2(dy, dx), ring = Math.floor(e * 4.2), pn = 5 + ring * 5, w = Math.abs(Math.sin(a * pn * 0.5 + ring * 1.3));
        if (e > 0.92 + 0.12 * w) return;
        const fr = e * 4.2 - ring, tip = w * (0.4 + 0.6 * fr);
        m.set(q, mix3(hex('#a9b67c'), mix3(hex('#fbf7ee'), hex('#efc9cd'), smooth(0.5, 1, e) * 0.55), clamp(0.25 + tip)), 0.97);
        m.ht[q] = Math.max(m.ht[q], 0.05 + r * 0.6 * Math.sqrt(Math.max(0, 1 - e * e * 0.9)) + tip * 0.0025); m.rough[q] = 0.75;
      });
    }
    return m;
  },
};
/** 高さを株の背丈で固定して押す（下の凹凸になじませない） */
function stampLeafAt(m, N, o, z0, shade) {
  const keep = m.ht;
  stampLeaf(m, N, o, (q, u, v, vein, edge) => {
    const s = shade(q, u, v, vein, edge), z = z0 + s.z;
    if (z < keep[q]) return null;
    // 影のふちどり：重なりの境目を少し沈める
    const k = smooth(0, 0.09, edge) * 0.3 + 0.7;
    m.set(q, s.c, k); keep[q] = z; m.rough[q] = s.rough;
    return null;
  });
}
