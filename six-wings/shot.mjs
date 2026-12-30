// node shot.mjs <outdir> <width> <height> <time|from:to:step> ...   draws single pictures of the film
import { createRequire } from 'node:module'; import { mkdirSync, writeFileSync } from 'node:fs'; import { execSync } from 'node:child_process';
const require = createRequire(execSync('npm root -g').toString().trim() + '/'), { chromium } = require('playwright');
const [out, w, h, ...ts] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const times = ts.flatMap(s => { const [a, b, d] = s.split(':').map(Number); if (b === undefined) return [a]; const r = []; for (let i = 0; a + i * d <= b + 1e-6; i++) r.push(a + i * d); return r; });
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 640, height: 360 } }); let bad = 0;
p.on('console', m => { if (m.type() !== 'log' && !/GPU stall|swiftshader|GL Driver/i.test(m.text())) { if (bad++ < 6) console.log(m.text().slice(0, 1800)); } }); p.on('pageerror', e => { bad++; console.log('ERR', e.stack || e.message); });
await p.goto('file://' + process.cwd() + '/six-wings.html#capture'); await p.waitForFunction(() => window.film, null, { timeout: 120000 });
for (const t of times) {
  const s = Date.now(); const d = await p.evaluate(([t, w, h]) => { film.renderer.info.reset(); film.render(t, w, h); return [document.getElementById('film').toDataURL('image/png'), film.renderer.info.render.triangles]; }, [t, +w, +h]);
  writeFileSync(`${out}/${t.toFixed(3).padStart(6, '0')}.png`, Buffer.from(d[0].split(',')[1], 'base64')); console.log(t.toFixed(3), Date.now() - s, 'ms', d[1], 'tris');
}
await b.close(); if (bad) { console.log(bad, 'messages'); process.exit(1); }
