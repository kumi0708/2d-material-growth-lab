// 素材エンジンの約束ごと：同じ種なら同じ絵、値が壊れない、端がつながる。
import test from 'node:test';
import assert from 'node:assert/strict';
import { ENGINES, defaults } from '../src/engines/index.js';
import { grow } from '../src/worker.js';

const N = 128, crc = (a) => { let h = 2166136261; for (let i = 0; i < a.length; i++) h = Math.imul(h ^ a[i], 16777619); return h >>> 0; };
const make = (e, o = {}) => { const p = { ...defaults(e), ...o.p }, n = o.N || N; return e.render(n, e.prepare(n, o.seed ?? 7, p), o.t ?? 1, p, o.stage ?? 4, o.events); };

for (const e of ENGINES) {
  test(`${e.id}: どの段階・時刻でも有限の値を返す`, () => {
    const p = defaults(e), g = e.prepare(N, 3, p);
    for (const stage of [1, 2, 3, 4]) for (const t of [0, 0.5, 1]) {
      const m = e.render(N, g, t, p, stage);
      assert.equal(m.w / m.h, e.aspect[0] / e.aspect[1]);
      for (const k of ['rgb', 'ht', 'rough', 'metal', 'trans']) assert.ok(m[k].every(Number.isFinite), `${k} が壊れた (段階${stage} t=${t})`);
      assert.ok(m.ht.every((h) => Math.abs(h) < 0.25), '高さが大きすぎる');
    }
  });
  test(`${e.id}: 種が同じなら同じ、違えば違う`, () => {
    const a = (seed) => crc(grow({ id: e.id, N, seed, t: e.time.still ?? 1, p: defaults(e), stage: 4 }).color);
    const x = a(7); assert.equal(a(7), x); assert.notEqual(a(8), x);
  });
  test(`${e.id}: つまみの端でも壊れない`, () => { for (const v of [0, 1]) assert.ok(make(e, { p: Object.fromEntries(e.params.map((p) => [p.id, v])) }).rgb.every(Number.isFinite)); });
  test(`${e.id}: 説明が日英そろっている`, () => { assert.equal(e.stages.length, 4); for (const s of e.stages) for (const l of ['ja', 'en']) assert.ok(s[l][0] && s[l][1]); for (const l of ['ja', 'en']) for (const t of [0, 0.5, 1]) assert.ok(e.time[l](t)); });
  if (e.tile) test(`${e.id}: 左右・上下の端がつながる`, () => {
    // 端をまたぐ段差が、内側でふつうに起きる段差と同じくらいであること
    const n = 256, m = make(e, { N: n, t: e.time.still ?? 1 }), at = (x, y) => m.rgb[(y * n + x) * 3 + 1];
    let seamX = 0, inX = 0, seamY = 0, inY = 0;
    for (let i = 0; i < n; i++) { seamX += Math.abs(at(n - 1, i) - at(0, i)); seamY += Math.abs(at(i, n - 1) - at(i, 0)); for (let x = 20; x < n - 1; x += 23) { inX += Math.abs(at(x, i) - at(x + 1, i)); inY += Math.abs(at(i, x) - at(i, x + 1)); } }
    const k = Math.ceil((n - 21) / 23); inX /= k; inY /= k;
    assert.ok(seamX < inX * 2 + 2, `左右 ${seamX} / ${inX}`);
    if (e.id !== 'wood') assert.ok(seamY < inY * 2 + 2, `上下 ${seamY} / ${inY}`); // 板は上下の端がちょうど板の継ぎ目
  });
}
test('clover: 四つ葉はちょうど 3 本', () => { const e = ENGINES.find((x) => x.id === 'clover'); for (const s of [1, 7, 42]) assert.equal(make(e, { seed: s }).extra.four.length, 3); });
test('soil: 踏むと沈み、60 日で浅くなる', () => {
  const e = ENGINES.find((x) => x.id === 'soil'), n = 256, at = 40 * n + 200, boot = [{ type: 'dig', x: 200.5 / n, y: 40.5 / n }];
  const h = (t, ev) => make(e, { N: n, t, stage: 3, events: ev }).ht[at];
  const before = h(0, []), now = h(0, boot), later = h(1, boot); assert.ok(now < before - 0.01); assert.ok(later > now);
});
test('time: 途中の解像度を変えても平均色はほぼ同じ', () => { for (const e of ENGINES) { const mean = (n) => { const m = make(e, { N: n, t: e.time.still ?? 1 }); return m.rgb.reduce((a, b) => a + b, 0) / m.rgb.length; }; assert.ok(Math.abs(mean(128) - mean(256)) < 0.05, e.id); } });
