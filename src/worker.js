// 育てる計算はすべてここ（別スレッド）で行い、画面を止めない。
import { bake } from './core.js';
import { byId } from './engines/index.js';

const kept = new Map(); // 素材・種・大きさごとの下ごしらえ
function prepared(e, N, seed, p) {
  const key = [e.id, N, seed, ...e.params.filter((q) => q.prep).map((q) => p[q.id])].join('/');
  let g = kept.get(key);
  if (!g) {
    g = e.prepare(N, seed, p);
    kept.set(key, g);
    let big = 0; // 大きなものは 2 つ、全体で 8 つまで残す
    for (const k of [...kept.keys()].reverse()) { const n = +k.split('/')[1]; if ((n >= 1024 && ++big > 2) || kept.size > 8) if (k !== key) kept.delete(k); }
  }
  return g;
}
const u8 = (x) => (x <= 0 ? 0 : x >= 1 ? 255 : (x * 255 + 0.5) | 0);

export function grow({ id, N, seed, t, p, stage, events }) {
  const e = byId[id], m = e.render(N, prepared(e, N, seed, p), t, p, stage, events), { normal, wide } = bake(m, e.tile), n = m.w * m.h;
  const color = new Uint8Array(n * 4), height = new Float32Array(n * 2), trans = new Uint8Array(n);
  let mean = 0; for (let i = 0; i < n; i++) mean += m.ht[i]; mean /= n;
  const bins = new Uint32Array(1024), low = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const j = i * 4, k = i * 3;
    color[j] = u8(m.rgb[k]); color[j + 1] = u8(m.rgb[k + 1]); color[j + 2] = u8(m.rgb[k + 2]); color[j + 3] = u8(m.rough[i]);
    height[i * 2] = m.ht[i] - mean; low[i] = height[i * 2 + 1] = m.ht[i] * 0.6 + wide[i] * 0.4 - mean; trans[i] = u8(m.trans[i]);
    bins[Math.max(0, Math.min(1023, ((low[i] + 0.06) / 0.12) * 1024)) | 0]++;
  }
  // 水がたまる高さ：低い方から何割が沈むかで表にする
  const levels = new Float32Array(11); let c = 0, l = 0;
  for (let i = 0; i < 1024 && l < 11; i++) { c += bins[i]; while (l < 11 && c >= (l / 10) * n * 0.999) levels[l++] = ((i + 0.5) / 1024) * 0.12 - 0.06; }
  while (l < 11) levels[l++] = 0.06;
  let lo = 1, hi = -1; for (let i = 0; i < n; i += 7) { const h = height[i * 2]; if (h < lo) lo = h; if (h > hi) hi = h; }
  return { w: m.w, h: m.h, color, normal, height, trans, levels, range: [lo, hi], extra: m.extra };
}

if (typeof self !== 'undefined' && typeof document === 'undefined' && self.postMessage) {
  self.onmessage = ({ data }) => {
    try {
      const s = performance.now(), r = grow(data);
      self.postMessage({ ...r, req: data, ms: performance.now() - s }, [r.color.buffer, r.normal.buffer, r.height.buffer, r.trans.buffer]);
    } catch (err) { self.postMessage({ req: data, error: String(err?.stack || err) }); }
  };
}
