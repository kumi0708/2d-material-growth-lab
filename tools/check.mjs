// 公開前後の動作確認。独立した 3 本を同時に走らせる。使い方: node tools/check.mjs [公開URL]
import { open } from './browser.mjs';
const url = process.argv[2], ok = (n, v) => { console.log(v ? 'OK ' : 'NG ', n); if (!v) process.exitCode = 1; };
const run = async (name, hash, f) => {
  const b = await open({ width: 1280, height: 800, base: url }), { page } = b;
  try { await page.goto(b.base + hash); await f(page, () => page.waitForFunction(() => window.kime?.ready(), null, { timeout: 40000 })); } catch (e) { ok(`${name}: ${e.message.split('\n')[0]}`, false); }
  ok(`${name}: 画面のエラーなし ${b.errors}`, b.errors.length === 0); await b.close();
};
await Promise.all([
  run('はじまり', '', async (page) => {
    await page.waitForFunction(() => window.kime?.S.t > 0.05, null, { timeout: 30000 }); ok('開くと勝手に育ち始める', true);
    await page.waitForFunction(() => [...document.querySelectorAll('#shelf canvas')].every((c) => c.width === 132 && c.getContext('2d').getImageData(66, 66, 1, 1).data[3] === 255), null, { timeout: 40000 }); ok('見本が 10 枚そろう', true);
  }),
  run('土', '#m=soil&t=0&quiet=1&lang=ja', async (page, ready) => {
    await ready(); const v = await page.locator('#view').boundingBox();
    await page.mouse.move(v.x + 200, v.y + 150); await page.mouse.down(); await page.mouse.move(v.x + 500, v.y + 260, { steps: 8 }); await page.mouse.up(); await page.mouse.click(v.x + 600, v.y + 120); await ready();
    ok('なぞると跡、クリックで足跡', await page.evaluate(() => kime.S.events.some((e) => e.type === 'tyre') && kime.S.events.some((e) => e.type === 'boot')));
    const [d] = await Promise.all([page.waitForEvent('download'), page.click('#shot')]); ok('絵を保存できる', /^kime_soil_/.test(d.suggestedFilename()));
  }),
  run('クローバー', '#m=clover&t=1&quiet=1&lang=ja', async (page, ready) => {
    await ready(); const v = await page.locator('#view').boundingBox();
    const p = await page.evaluate(() => { const c = document.querySelector('#view'), k = Math.max(c.clientWidth, c.clientHeight) * 0.86, w = (d) => d - Math.round(d); return kime.cur.extra.four.map((f) => [c.clientWidth / 2 + w(f.x - 0.5) * k, c.clientHeight / 2 + w(f.y - 0.5) * k]).find((q) => q[1] > 5 && q[1] < c.clientHeight - 5); });
    await page.mouse.click(v.x + p[0], v.y + p[1]); ok('四つ葉を見つけられる', await page.evaluate(() => kime.S.found.size === 1));
    await page.click('#lang'); ok('英語に切り替わる', (await page.textContent('#mname')) === 'Mud and clover');
    await page.click('#rain'); await page.waitForFunction(() => kime.S.water > 0.1, null, { timeout: 20000 }); ok('雨で水がたまる', true);
  }),
]);
