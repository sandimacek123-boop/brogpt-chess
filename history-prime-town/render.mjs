// Render scene.js frame by frame in headless Chromium and pipe JPEGs into ffmpeg.
// usage: node render.mjs                      -> out/video_silent.mp4
//        node render.mjs --stills 1.0,8.5,...  -> out/stills/*.jpg (seconds)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright'); // playwright is preinstalled globally

const ROOT = path.dirname(new URL(import.meta.url).pathname);
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.woff2': 'font/woff2' };
const server = http.createServer((req, res) => {
  const p = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]));
  if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' });
  fs.createReadStream(p).pipe(res);
}).listen(0);
const port = server.address().port;

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 540, height: 960 } });
page.on('console', (m) => m.type() === 'error' && console.error('[page]', m.text()));
page.on('pageerror', (e) => console.error('[pageerror]', e.message));
await page.goto(`http://127.0.0.1:${port}/index.html`);
await page.waitForFunction('window.ready === true', null, { timeout: 60000 });
const TL = await page.evaluate('window.TL');

const frame = async (i) => Buffer.from((await page.evaluate((n) => window.renderFrame(n), i)).split(',')[1], 'base64');
const stillsArg = process.argv.indexOf('--stills');

if (stillsArg > 0) {
  fs.mkdirSync(path.join(ROOT, 'out/stills'), { recursive: true });
  for (const s of process.argv[stillsArg + 1].split(',')) {
    const i = Math.round(parseFloat(s) * TL.fps);
    fs.writeFileSync(path.join(ROOT, `out/stills/t${s}.jpg`), await frame(i));
    console.log('still', s);
  }
} else {
  fs.mkdirSync(path.join(ROOT, 'out'), { recursive: true });
  const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(TL.fps), '-f', 'image2pipe', '-c:v', 'mjpeg', '-i', '-',
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-pix_fmt', 'yuv420p', path.join(ROOT, 'out/video_silent.mp4')], { stdio: ['pipe', 'inherit', 'inherit'] });
  const t0 = Date.now();
  for (let i = 0; i < TL.frames; i++) {
    const buf = await frame(i);
    if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once('drain', r));
    if (i % 60 === 0) console.log(`frame ${i}/${TL.frames}  ${((Date.now() - t0) / 1000).toFixed(0)}s`);
  }
  ff.stdin.end();
  await new Promise((r) => ff.on('close', r));
  console.log('done in', ((Date.now() - t0) / 1000).toFixed(0), 's');
}
await browser.close();
server.close();
