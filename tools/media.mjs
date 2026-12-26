// README の画像を撮る。素材ごとに分けて並行で走らせられる。
//   node tools/media.mjs steps bark        … 工程 4 枚の帯
//   node tools/media.mjs gif carpet        … 育つ様子
//   node tools/media.mjs strip 作業場所 bark … 表紙用の切れ端
//   node tools/media.mjs hero 作業場所      … 切れ端を合わせて表紙に
//   node tools/media.mjs look              … 光・雨・分解・画面
import { createRequire } from 'node:module';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { open } from './browser.mjs';
import { ENGINES } from '../src/engines/index.js';
const [job, ...rest] = process.argv.slice(2), out = fileURLToPath(new URL('../docs/images/', import.meta.url));
const SUN = { bark: [-0.75, -0.5], rock: [-0.7, -0.55], forest: [-0.6, -0.55], clover: [-0.55, -0.5], setts: [-0.65, -0.6], wood: [0.35, -0.5], soil: [-0.75, -0.5], carpet: [-0.5, -0.5], mural: [0.3, -0.55], glass: [0.18, -0.25] };
const url = (m, o = {}) => new URLSearchParams({ m, t: ENGINES.find((e) => e.id === m).time.still ?? 1, sx: SUN[m][0], sy: SUN[m][1], quiet: 1, bare: 1, lang: 'ja', ...o }).toString();
const jpg = (page, name, o = {}) => page.screenshot({ path: name.includes('/') ? name : out + name, type: 'jpeg', quality: 86, ...o });
/** 画像を 1 枚のキャンバスへ並べる */
async function compose(page, list, w, h, name, body) {
  const data = await page.evaluate(async ([list, w, h, body]) => { const im = await Promise.all(list.map((s) => new Promise((r) => { const i = new Image(); i.onload = () => r(i); i.src = 'data:image/jpeg;base64,' + s; }))); const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.fillStyle = '#c4c5c2'; g.fillRect(0, 0, w, h); new Function('g', 'im', 'w', 'h', body)(g, im, w, h); return c.toDataURL('image/jpeg', 0.86).split(',')[1]; }, [list.map((b) => b.toString('base64')), w, h, body]);
  await writeFile(out + name, Buffer.from(data, 'base64'));
}
const ROW = 'const n=im.length,s=(w-(n-1)*8)/n;im.forEach((i,k)=>{const x=k*(s+8);g.drawImage(i,x,0,s,h);if(n===4&&h<420){g.fillStyle="#f1c232";g.fillRect(x+10,10,30,30);g.fillStyle="#191a19";g.font="700 18px sans-serif";g.textAlign="center";g.textBaseline="middle";g.fillText(k+1,x+25,26);}});';

if (job === 'steps') for (const m of rest) {
  const e = ENGINES.find((x) => x.id === m), wide = e.aspect[0] > e.aspect[1], b = await open({ width: wide ? 480 : 400, height: wide ? 320 : 400, scale: 1.5 }), im = [];
  for (const step of [1, 2, 3, 4]) { await b.go(url(m, { step, zoom: e.tile ? 1.35 : 1.06, ...(m === 'carpet' ? { zoom: 3.2, cx: 0.36, cy: 0.27, age: 0.75 } : m === 'glass' ? { zoom: 2.1, cx: 0.62, cy: 0.33 } : m === 'mural' ? { zoom: 2, cx: 0.62, cy: 0.33, age: 0.5 } : m === 'wood' ? { burn: 0.42 } : {}) })); im.push(await b.page.screenshot({ type: 'jpeg', quality: 92 })); }
  await compose(b.page, im, 1600, wide ? 263 : 394, `steps-${m}.jpg`, ROW); await b.close(); console.log('steps', m, b.errors);
}
if (job === 'gif') {
  const { GIFEncoder, quantize, applyPalette } = createRequire(join(process.env.PLAYWRIGHT_DIR || '.', 'package.json'))('gifenc');
  for (const m of rest) {
    const e = ENGINES.find((x) => x.id === m), wide = e.aspect[0] > e.aspect[1], W = wide ? 390 : 300, H = wide ? 260 : 300, F = 18, b = await open({ width: W, height: H }), gif = GIFEncoder();
    await b.go(url(m, { t: 0, zoom: e.tile ? 1.3 : 1.04 }));
    for (let i = 0; i < F; i++) {
      const t = i / (F - 1);
      await b.page.evaluate((t) => { kime.S.t = t; kime.ask(true); }, t); await b.page.waitForFunction((t) => kime.cur.req.t === t, t, { timeout: 20000 }); await b.page.waitForTimeout(60);
      const px = await b.page.evaluate(() => { const v = document.querySelector('#view'), c = document.createElement('canvas'); c.width = v.width; c.height = v.height; const g = c.getContext('2d'); g.drawImage(v, 0, 0); let s = ''; const d = g.getImageData(0, 0, c.width, c.height).data; for (let i = 0; i < d.length; i += 8192) s += String.fromCharCode(...d.subarray(i, i + 8192)); return btoa(s); });
      const d = new Uint8Array(Buffer.from(px, 'base64')), pal = quantize(d, 96); gif.writeFrame(applyPalette(d, pal), W, H, { palette: pal, delay: i === F - 1 ? 1600 : 130 });
    }
    gif.finish(); await writeFile(`${out}grow-${m}.gif`, gif.bytes()); await b.close(); console.log('gif', m, gif.bytes().length >> 10, 'KB', b.errors);
  }
}
if (job === 'strip') { const [dir, ...ids] = rest; for (const m of ids) { const e = ENGINES.find((x) => x.id === m), b = await open({ width: 360, height: 760, scale: 1 }); await b.go(url(m, { zoom: e.tile ? 1 : { carpet: 3.6, mural: 3.3, glass: 2.5 }[m], ...(m === 'carpet' ? { cx: 0.5, cy: 0.333 } : m === 'mural' ? { cx: 0.62, cy: 0.33 } : m === 'glass' ? { cx: 0.5, cy: 0.5 } : m === 'wood' ? { burn: 0.42 } : {}) })); await jpg(b.page, `${dir}/${m}.jpg`, { quality: 95 }); await b.close(); console.log('strip', m); } }
if (job === 'hero') { const b = await open({ width: 400, height: 300 }), im = await Promise.all(['bark', 'forest', 'setts', 'mural', 'rock', 'carpet', 'clover', 'wood', 'glass', 'soil'].map((m) => readFile(`${rest[0]}/${m}.jpg`))); await b.go(url('bark', { t: 0 })); await compose(b.page, im, 1600, 760, 'hero.jpg', 'const n=im.length,k=130,s=(w+k)/n;im.forEach((i,j)=>{const x=j*s;g.save();g.beginPath();g.moveTo(x+3,0);g.lineTo(x+s-3,0);g.lineTo(x+s-k-3,h);g.lineTo(x-k+3,h);g.closePath();g.clip();g.drawImage(i,x-k-20+(s+k+40-i.width)/2,0);g.restore();});'); await b.close(); console.log('hero'); }
if (job === 'look') for (const k of rest) {
  if (k === 'split') { const b = await open({ width: 1200, height: 560 }); await b.go(url('forest', { view: 6 })); await b.page.addStyleTag({ content: '.bare #bands{display:grid;bottom:16px}' }); await jpg(b.page, 'split.jpg'); await b.close(); }
  if (k === 'light') { const b = await open({ width: 400, height: 400 }), im = []; for (const o of [{ sx: 0, sy: 0 }, { sx: -1.1, sy: -0.6 }, { sx: 1.1, sy: 0.7 }, { lamp: 1, sx: 0.1, sy: -0.1 }]) { await b.go(url('setts', { zoom: 2.2, t: 0.75, ...o })); im.push(await b.page.screenshot({ type: 'jpeg', quality: 92 })); } await compose(b.page, im, 1600, 394, 'light.jpg', ROW); await b.close(); }
  if (k === 'rain') { const b = await open({ width: 600, height: 400 }), im = []; for (const o of [{}, { wet: 0.5, rain: 0 }, { wet: 1, rain: 1 }]) { await b.go(url('soil', { t: 0.03, zoom: 1.5, ...o })); im.push(await b.page.screenshot({ type: 'jpeg', quality: 92 })); } await compose(b.page, im, 1600, 353, 'rain.jpg', ROW); await b.close(); }
  if (k === 'char') { const b = await open({ width: 600, height: 400 }), im = []; for (const o of [{ t: 0 }, { t: 0.5 }, { t: 0.5, burn: 0.6 }]) { await b.go(url('wood', { zoom: 1.3, ...o })); im.push(await b.page.screenshot({ type: 'jpeg', quality: 92 })); } await compose(b.page, im, 1600, 353, 'wood.jpg', ROW); await b.close(); }
  if (k === 'app') { const b = await open({ width: 1440, height: 900 }); await b.page.goto(b.base + '#' + url('forest', { quiet: '', bare: '' }).replace('&quiet=', '').replace('&bare=', '')); await b.page.waitForFunction(() => window.kime?.ready() && [...document.querySelectorAll('#shelf canvas')].every((c) => c.width === 132), null, { timeout: 50000 }); await b.page.waitForTimeout(5600); await jpg(b.page, 'app.jpg'); await b.close(); }
  console.log('look', k);
}
