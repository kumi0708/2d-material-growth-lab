// 撮影と動作確認で共用する。ブラウザは CHROME_PATH で指定できる。playwright は PLAYWRIGHT_DIR（node_modules のある場所）から借りる
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('..', import.meta.url));
const { chromium } = createRequire(join(process.env.PLAYWRIGHT_DIR || root, 'package.json'))('playwright');
const type = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.jpg': 'image/jpeg', '.gif': 'image/gif' };
export async function open({ width = 1440, height = 900, scale = 1, base, ...ctx } = {}) {
  const srv = createServer(async (q, r) => { try { const p = normalize(decodeURIComponent(new URL(q.url, 'http://x').pathname)); const b = await readFile(join(root, p === '/' ? 'index.html' : p)); r.writeHead(200, { 'content-type': type[extname(p) || '.html'] || 'application/octet-stream' }); r.end(b); } catch { r.writeHead(404); r.end(); } });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r)); base ||= `http://127.0.0.1:${srv.address().port}/`;
  const br = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--headless=new', '--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'] });
  const page = await (await br.newContext({ viewport: { width, height }, deviceScaleFactor: scale, locale: 'ja-JP', ...ctx })).newPage(), errors = [];
  page.on('pageerror', (e) => errors.push(String(e))); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  const go = async (hash) => { await page.goto('about:blank'); await page.goto(base + '#' + hash); await page.waitForFunction(() => window.kime?.ready(), null, { timeout: 40000 }); await page.waitForTimeout(150); };
  return { page, go, errors, base, close: async () => { await br.close(); srv.close(); } };
}
