// 画面と操作。育てる計算は worker.js、光の計算は gl.js に任せる。
import { ENGINES, byId, defaults } from './engines/index.js';
import { Stage } from './gl.js';

const T = {
  ja: { sub: '写真を使わず、できる過程から質感を育てる', steps: 'できるまで', look: '見かた', light: '光と天気', recipe: '育てかた', src: '仕組みの解説（GitHub）', lang: 'English', play: '育てる', stop: '止める', sun: '太陽', lamp: 'ランプ', rain: '雨を降らせる', rainOff: '雨を止める', reseed: '別の種で育てる', fine: '高精細', shot: '今の絵を保存', maps: '画像 4 枚を保存', modes: ['完成', '色', '高さ', '法線', '粗さ', '遮蔽', '分解'], all: '完成', light0: 'カーソルが太陽です。中心から離すほど日が傾きます。', found: (n) => (n < 3 ? `四つ葉を見つけました。あと ${3 - n} 本。` : '四つ葉を 3 本とも見つけました。'), miss: 'これは三つ葉です。', size: (w, h, ms) => `${w}×${h} を ${ms} ms で`, fail: 'この画面には WebGL2 が必要です。別のブラウザで開いてください。', err: '計算に失敗しました。別の種で試してください。' },
  en: { sub: 'Textures grown from how they form, not from photos', steps: 'How it forms', look: 'View', light: 'Light and weather', recipe: 'Recipe', src: 'How it works (GitHub)', lang: '日本語', play: 'Grow', stop: 'Pause', sun: 'Sun', lamp: 'Lamp', rain: 'Start rain', rainOff: 'Stop rain', reseed: 'New seed', fine: 'High detail', shot: 'Save this view', maps: 'Save 4 maps', modes: ['Finished', 'Colour', 'Height', 'Normal', 'Rough', 'Occlusion', 'Split'], all: 'Finished', light0: 'Your cursor is the sun. Move it outward and the sun sinks.', found: (n) => (n < 3 ? `Four-leaf clover found. ${3 - n} to go.` : 'You found all three four-leaf clovers.'), miss: 'That one has three leaves.', size: (w, h, ms) => `${w}×${h} in ${ms} ms`, fail: 'This page needs WebGL2. Please try another browser.', err: 'The calculation failed. Try another seed.' },
};
const $ = (s) => document.querySelector(s), view = $('#view');
const q = new URLSearchParams(location.hash.slice(1)), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const num = (k, d) => (q.has(k) && Number.isFinite(+q.get(k)) ? +q.get(k) : d);
let lang = q.get('lang') || (/^ja/.test(navigator.language) ? 'ja' : 'en'); if (!T[lang]) lang = 'ja';

const S = {
  id: byId[q.get('m')] ? q.get('m') : 'bark', t: num('t', 0), seed: num('seed', 7) | 0, stage: Math.min(4, Math.max(1, num('step', 4) | 0)), mode: num('view', 0) | 0, lamp: num('lamp', 0) | 0,
  params: Object.fromEntries(ENGINES.map((e) => [e.id, defaults(e)])), events: [], playing: false, rain: num('rain', 0) > 0, wet: num('wet', 0), water: num('wet', 0),
  fine: false, center: [0.5, 0.5], zoom: num('zoom', 1), sun: [num('sx', -0.62), num('sy', -0.66)], auto: !q.has('sx'), found: new Set(), time: 0,
};
for (const p of byId[S.id].params) if (q.has(p.id)) S.params[S.id][p.id] = num(p.id, p.def);
const eng = () => byId[S.id], L = () => T[lang];
document.body.classList.toggle('bare', q.has('bare')); // 画面の部品を隠して絵だけにする
let stage, tex = null, cur = null, dirty = true, seen = new Set();

// ---- 計算の受け渡し：常に最新の 1 件だけを頼む ----
const worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
let busy = false, want = null, idle = 0;
const fullN = () => { if (S.fine) return 2048; const px = tileWidth() * dpr(); return Math.round(Math.min(innerWidth < 820 ? 896 : 1344, Math.max(768, px)) / 64) * 64 / (eng().aspect[0] > eng().aspect[1] ? 1.3125 : 1) | 0; };
const evenN = (n) => Math.round(n / 64) * 64;
function ask(quick) {
  const N = quick ? 512 : evenN(fullN());
  want = { id: S.id, N, seed: S.seed, t: S.t, p: { ...S.params[S.id] }, stage: S.stage, events: S.id === 'soil' ? S.events.slice() : undefined, quick };
  pump();
  clearTimeout(idle); if (quick && !S.playing) idle = setTimeout(() => ask(false), 260);
}
function pump() { if (!busy && want) { busy = true; worker.postMessage(want); want = null; } }
worker.onmessage = ({ data: r }) => {
  busy = false;
  if (r.error) { console.error(r.error); say(L().err); } else if (r.req.id === S.id) {
    tex = stage.upload(r, eng().tile, tex); cur = { ms: r.ms, size: [r.w, r.h], range: r.range, levels: r.levels, extra: r.extra, id: r.req.id, req: r.req, maps: r.req.quick ? null : r }; dirty = true;
    $('#stat').textContent = L().size(r.w, r.h, Math.round(r.ms)); $('#fail').hidden = true;
  }
  if (S.playing && !want) ask(true); else pump();
};
worker.onerror = (e) => { console.error(e.message); say(L().err); };

// ---- 表示の座標 ----
const dpr = () => Math.min(devicePixelRatio || 1, innerWidth < 820 ? 1.75 : 2);
function tileWidth() { // 倍率 1 のときの、タイル 1 枚の幅（CSS px）
  const w = view.clientWidth, h = view.clientHeight, [a, b] = eng().aspect;
  return eng().tile ? Math.max(w, h) * 0.86 : Math.min(w * 0.94, (h * 0.94 * a) / b);
}
const reset = () => { S.zoom = 1; S.center = [0.5, (0.5 * eng().aspect[1]) / eng().aspect[0]]; };
const toTile = (x, y) => { const k = tileWidth() * S.zoom; return [(x - view.clientWidth / 2) / k + S.center[0], (y - view.clientHeight / 2) / k + S.center[1]]; };
function sceneOf(o = {}) {
  const k = cur.levels, w = Math.min(0.999, Math.max(0, S.water * 0.3)) * 10, i = Math.floor(w);
  return { center: S.center, aspect: eng().aspect, size: cur.size, sun: S.sun, range: cur.range, uZoom: tileWidth() * S.zoom * dpr(), uDpr: dpr(), uTime: S.time, uWet: S.wet, uLevel: S.water > 0.02 ? k[i] + (k[i + 1] - k[i]) * (w - i) : -9, uRain: S.rain ? 1 : 0, uRelief: 1, uMode: S.mode, uLamp: S.lamp, uTile: eng().tile ? 1 : 0, uGlow: eng().glow ? 1 : 0, uSteps: innerWidth < 820 ? 18 : 30, ...o };
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  if (S.playing) {
    S.t = Math.min(1, S.t + dt / eng().time.seconds); showTime();
    if (S.t >= 1) { setPlay(false); ask(false); }
  }
  // 雨が続くと水がたまり、やむと先に水たまりが、次に湿りが引く
  const can = !eng().glow, wetTo = S.rain && can ? 1 : S.hold ? S.wet : 0, waterTo = S.rain && can ? 1 : S.hold ? S.water : 0;
  if (Math.abs(S.wet - wetTo) > 0.001 || Math.abs(S.water - waterTo) > 0.001) { S.wet += (wetTo - S.wet) * Math.min(1, dt * (S.rain ? 1.3 : 0.28)); S.water += (waterTo - S.water) * Math.min(1, dt * (S.rain ? 0.35 : 0.5)); dirty = true; }
  if (S.auto && !calm) { const a = now / 4200 - 2.3; S.sun = [Math.cos(a) * 0.95, Math.sin(a) * 0.8]; dirty = true; }
  if (S.rain || S.water > 0.03) { if (!calm) S.time += dt; dirty = true; }
  const w = Math.round(view.clientWidth * dpr()), h = Math.round(view.clientHeight * dpr());
  if (view.width !== w || view.height !== h) { view.width = w; view.height = h; dirty = true; }
  if (dirty && cur && w && h) { dirty = false; stage.draw(tex, sceneOf()); scaleBar(); }
  requestAnimationFrame(frame);
}
function scaleBar() {
  const pxcm = (tileWidth() * S.zoom) / eng().cm; let cm = 1; for (const c of [0.5, 1, 2, 5, 10, 20, 50, 100]) if (c * pxcm < Math.min(190, view.clientWidth * 0.3)) cm = c;
  $('#scale i').style.width = `${cm * pxcm}px`; $('#scale span').textContent = cm >= 100 ? `${cm / 100} m` : `${cm} cm`;
}

// ---- 棚の見本 ----
function shelf() {
  const w2 = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
  w2.onmessage = ({ data: r }) => {
    if (!r.error) {
      const e = byId[r.req.id], c = document.querySelector(`#shelf [data-id=${e.id}] canvas`), n = 132, t = stage.upload(r, e.tile), W = Math.min(n, view.width), H = Math.min(n, view.height);
      if (W >= n && H >= n) {
        const keep = view.height;
        stage.draw(t, { center: [0.5, (0.5 * e.aspect[1]) / e.aspect[0]], aspect: e.aspect, size: [r.w, r.h], sun: [-0.7, -0.75], range: r.range, uZoom: n * (e.tile ? 1.7 : e.aspect[0] / e.aspect[1]) * 1.02, uDpr: 1, uTime: 0, uWet: 0, uLevel: -9, uRain: 0, uRelief: 1, uMode: 0, uLamp: 0, uTile: e.tile ? 1 : 0, uGlow: e.glow ? 1 : 0, uSteps: 24 }, n, n);
        c.width = c.height = n; c.getContext('2d').drawImage(view, 0, keep - n, n, n, 0, 0, n, n);
      }
      t.forEach((x) => stage.gl.deleteTexture(x)); dirty = true; if (cur) { dirty = false; stage.draw(tex, sceneOf()); }
    }
    next();
  };
  const list = [...ENGINES]; const next = () => { const e = list.shift(); if (e) w2.postMessage({ id: e.id, N: 256, seed: 7, t: e.time.still ?? 1, p: defaults(e), stage: 4 }); else w2.terminate(); };
  setTimeout(next, 500);
}

// ---- 画面の部品 ----
let hintT = 0;
function say(s, ms = 5200) { const h = $('#hint'); clearTimeout(hintT); h.textContent = s; h.classList.toggle('off', !s); if (s) hintT = setTimeout(() => h.classList.add('off'), ms); }
const press = (b, on) => b.setAttribute('aria-pressed', on);
function showTime() { $('#time').value = S.t; const s = eng().time[lang](S.t); $('#when').textContent = s; $('#time').setAttribute('aria-valuetext', s); }
const ICON = { play: 'M4 1.5 16 9 4 16.5z', stop: 'M3 2h4v14H3zM11 2h4v14h-4z' };
function playIcon() { const k = S.playing ? 'stop' : 'play', b = $('#play'); b.innerHTML = `<svg viewBox="0 0 18 18"><path d="${ICON[k]}"/></svg>`; b.setAttribute('aria-label', L()[k]); b.title = L()[k]; }
function setPlay(on) { S.playing = on; playIcon(); if (on) ask(true); }
function build() {
  const e = eng(); document.documentElement.lang = lang;
  document.querySelectorAll('[data-t]').forEach((x) => { x.textContent = L()[x.dataset.t]; });
  $('#lang').textContent = L().lang; $('#mname').textContent = e.name[lang];
  if (!$('#shelf').children.length) for (const x of ENGINES) { const b = document.createElement('button'); b.type = 'button'; b.dataset.id = x.id; b.append(document.createElement('canvas')); b.onclick = () => choose(x.id); $('#shelf').append(b); }
  for (const b of $('#shelf').children) { const n = byId[b.dataset.id].name[lang]; b.title = n; b.setAttribute('aria-label', n); b.setAttribute('aria-current', b.dataset.id === S.id); }
  $('#steps').replaceChildren(...e.stages.map((s, i) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = `${i + 1}. ${s[lang][0]}`; press(b, S.stage === i + 1); b.onclick = () => { S.stage = i + 1; setPlay(false); build(); ask(true); }; return b; }));
  $('#stepnote').textContent = e.stages[S.stage - 1][lang][1];
  $('#modes').replaceChildren(...[0, 6, 1, 2, 3, 4, 5].map((k) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = L().modes[k]; press(b, S.mode === k); b.onclick = () => { S.mode = k; dirty = true; build(); }; return b; }));
  $('#bands').hidden = S.mode !== 6; $('#bands').replaceChildren(...[1, 2, 3, 4, 5, 0].map((k) => { const li = document.createElement('li'); li.textContent = L().modes[k]; return li; }));
  $('#lamps').replaceChildren(...[0, 1].map((k) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = k ? L().lamp : L().sun; press(b, S.lamp === k); b.onclick = () => { S.lamp = k; dirty = true; build(); }; return b; }));
  const r = $('#rain'); r.textContent = S.rain ? L().rainOff : L().rain; press(r, S.rain); r.disabled = !!e.glow; r.style.opacity = e.glow ? 0.4 : 1;
  $('#params').replaceChildren(...e.params.map((p) => { const l = document.createElement('label'), i = document.createElement('input'); l.append(p[lang], i); Object.assign(i, { type: 'range', min: 0, max: 1, step: p.step || 0.01, id: `p-${p.id}` }); i.value = S.params[e.id][p.id]; i.oninput = () => { S.params[e.id][p.id] = +i.value; ask(true); }; return l; }));
  for (const k of ['reseed', 'fine', 'shot', 'maps']) $(`#${k}`).textContent = L()[k]; press($('#fine'), S.fine);
  $('#fail').textContent = L().fail; view.setAttribute('aria-label', e.name[lang]); playIcon(); showTime();
  if (cur?.req) $('#stat').textContent = L().size(...cur.size, Math.round(cur.ms || 0) || '—');
}
function choose(id) {
  S.id = id; S.stage = 4; tex = null; cur = null; S.found.clear(); reset();
  const e = eng(); S.t = e.time.still ?? (seen.has(id) || calm ? 1 : 0); build();
  say(e.hint ? e.hint[lang] : L().light0); setPlay(e.time.still === undefined && !seen.has(id) && !calm); if (!S.playing) ask(true); seen.add(id);
}

// ---- 操作 ----
const fingers = new Map(); let drag = null, pinch = null;
const at = (e) => { const r = view.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
function light(x, y) { const m = Math.min(view.clientWidth, view.clientHeight) / 2; S.sun = [(x - view.clientWidth / 2) / m, (y - view.clientHeight / 2) / m]; S.auto = false; dirty = true; }
function zoomAt(x, y, k) { const a = toTile(x, y); S.zoom = Math.min(8, Math.max(0.5, S.zoom * k)); const b = toTile(x, y); S.center = [S.center[0] + a[0] - b[0], S.center[1] + a[1] - b[1]]; dirty = true; }
view.addEventListener('pointerdown', (e) => {
  view.setPointerCapture(e.pointerId); const p = at(e); fingers.set(e.pointerId, p);
  if (fingers.size === 2) { drag = null; const [a, b] = [...fingers.values()]; pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), c: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] }; return; }
  drag = { p0: p, last: p, moved: false, press: eng().touch && e.button === 0 && !e.shiftKey, touch: e.pointerType === 'touch', s: 0, prev: null };
});
view.addEventListener('pointermove', (e) => {
  const p = at(e);
  if (fingers.has(e.pointerId)) fingers.set(e.pointerId, p);
  if (pinch && fingers.size === 2) { const [a, b] = [...fingers.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), c = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], k = tileWidth() * S.zoom; S.center = [S.center[0] - (c[0] - pinch.c[0]) / k, S.center[1] - (c[1] - pinch.c[1]) / k]; zoomAt(...c, d / Math.max(20, pinch.d)); pinch = { d, c }; return; }
  if (!drag) { light(...p); return; }
  if (Math.hypot(p[0] - drag.p0[0], p[1] - drag.p0[1]) > 7) drag.moved = true;
  if (!drag.moved) return;
  if (drag.press) {
    const a = toTile(...(drag.prev || drag.p0)), b = toTile(...p), d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (d > 0.012) { S.events.push({ type: 'tyre', pts: [a, b], s0: drag.s, cont: !!drag.prev }); drag.s += d; drag.prev = p; if (S.t > 0.03) S.t = 0.02; S.stage = 4; showTime(); ask(true); }
  } else if (drag.touch) light(...p); else { const k = tileWidth() * S.zoom; S.center = [S.center[0] - (p[0] - drag.last[0]) / k, S.center[1] - (p[1] - drag.last[1]) / k]; dirty = true; }
  drag.last = p;
});
const up = (e) => {
  fingers.delete(e.pointerId); if (pinch) { if (!fingers.size) pinch = null; drag = null; return; }
  if (drag && !drag.moved && e.type === 'pointerup') tap(...drag.p0); drag = null;
};
view.addEventListener('pointerup', up); view.addEventListener('pointercancel', up);
view.addEventListener('wheel', (e) => { e.preventDefault(); zoomAt(...at(e), Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0016))); }, { passive: false });
view.addEventListener('dblclick', () => { if (!eng().touch) { reset(); dirty = true; } });
let step = 0;
function tap(x, y) {
  const [u, v] = toTile(x, y);
  if (S.id === 'soil') { S.events.push({ type: 'boot', x: u, y: v, a: -Math.PI / 2 + (step % 2 ? 0.12 : -0.12), flip: step++ % 2 }); if (S.t > 0.03) S.t = 0.02; showTime(); ask(true); } else if (S.id === 'clover' && cur?.extra && S.mode === 0 && S.stage >= 3) {
    const wrap = (d) => d - Math.round(d), i = cur.extra.four.findIndex((f) => Math.hypot(wrap(f.x - u), wrap(f.y - v)) < f.r * 1.4);
    if (i >= 0) S.found.add(i); say(i >= 0 ? L().found(S.found.size) : L().miss, 2600);
  }
}
$('#lang').onclick = () => { lang = lang === 'ja' ? 'en' : 'ja'; build(); say(eng().hint ? eng().hint[lang] : L().light0); };
$('#play').onclick = () => { if (!S.playing && S.t >= 0.999) S.t = 0; setPlay(!S.playing); if (!S.playing) ask(false); };
$('#time').oninput = (e) => { S.playing = false; S.t = +e.target.value; playIcon(); showTime(); ask(true); };
$('#rain').onclick = () => { S.rain = !S.rain; S.hold = false; build(); };
$('#fine').onclick = () => { S.fine = !S.fine; build(); ask(false); };
$('#reseed').onclick = () => { S.seed = 1 + Math.floor(Math.random() * 99999); S.found.clear(); S.events = []; ask(true); };
const save = (blob, name) => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); };
$('#shot').onclick = () => { if (!cur) return; stage.draw(tex, sceneOf()); view.toBlob((b) => save(b, `kime_${S.id}_${S.seed}.png`)); };
$('#maps').onclick = async () => { // Matsynth と同じ並び：色・法線・粗さ・高さ
  const m = cur?.maps; if (!m) return; const n = m.w * m.h, c = document.createElement('canvas'); c.width = m.w; c.height = m.h; const g = c.getContext('2d'), im = g.createImageData(m.w, m.h), d = im.data, [lo, hi] = m.range;
  const nz = (i) => { const x = m.normal[i * 4] / 127.5 - 1, y = m.normal[i * 4 + 1] / 127.5 - 1; return 127.5 + 127.5 * Math.sqrt(Math.max(0, 1 - x * x - y * y)); };
  for (const [k, f] of [['diff', (i) => [m.color[i * 4], m.color[i * 4 + 1], m.color[i * 4 + 2]]], ['nor_gl', (i) => [m.normal[i * 4], m.normal[i * 4 + 1], nz(i)]], ['rough', (i) => Array(3).fill(m.color[i * 4 + 3])], ['disp', (i) => Array(3).fill(((m.height[i * 2] - lo) / (hi - lo)) * 255)]]) {
    for (let i = 0; i < n; i++) { const v = f(i); d[i * 4] = v[0]; d[i * 4 + 1] = v[1]; d[i * 4 + 2] = v[2]; d[i * 4 + 3] = 255; }
    g.putImageData(im, 0, 0); save(await new Promise((r) => c.toBlob(r)), `kime_${S.id}_${S.seed}_${k}.png`); await new Promise((r) => setTimeout(r, 250));
  }
};
addEventListener('keydown', (e) => {
  if (/INPUT|BUTTON/.test(document.activeElement?.tagName) && e.key === ' ') return; if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.key === ' ') { e.preventDefault(); $('#play').click(); } else if (e.key === 'r') $('#rain').click(); else if (e.key === 'l') { S.lamp ^= 1; dirty = true; build(); } else if (e.key === 'v') { S.mode = S.mode === 6 ? 0 : 6; dirty = true; build(); } else if (/^[0-9]$/.test(e.key)) choose(ENGINES[(+e.key + 9) % 10].id);
});
addEventListener('resize', () => { dirty = true; });
view.addEventListener('webglcontextlost', (e) => { e.preventDefault(); location.reload(); });

// ---- はじまり ----
try {
  view.width = Math.max(1, view.clientWidth * dpr()); view.height = Math.max(1, view.clientHeight * dpr()); stage = new Stage(view);
  const fixed = q.has('t'); reset(); if (q.has('zoom')) S.zoom = num('zoom', 1); if (q.has('cx')) S.center = [num('cx', 0.5), num('cy', 0.5)]; S.hold = q.has('wet');
  if (!fixed) S.t = eng().time.still ?? (calm ? 1 : 0); build(); seen.add(S.id);
  if (!q.has('quiet')) say(eng().hint ? eng().hint[lang] : L().light0);
  if (fixed || calm || eng().time.still !== undefined) ask(false); else setPlay(true);
  if (!q.has('quiet')) shelf(); requestAnimationFrame(frame);
} catch (err) { console.error(err); $('#fail').textContent = L().fail; $('#fail').hidden = false; }
window.kime = { S, ask, choose, ready: () => !!cur && !busy && !want && !S.playing && !cur.req.quick, redraw: () => { dirty = true; }, get cur() { return cur; } };
