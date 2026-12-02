// UI smoke test at phone size: node tests/e2e.mjs [screenshotDir]
// Serves assets/www like the Android shell does (same MIME types) and drives Chromium via Playwright.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';

const { chromium } = createRequire(import.meta.url)('playwright');
const WWW = new URL('../app/src/main/assets/www/', import.meta.url);
const SHOTS = process.argv[2];
const MIME = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', wasm: 'application/wasm' };

const server = createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/^\/+/, '') || 'index.html';
  try {
    const body = await readFile(new URL(path, WWW));
    res.writeHead(200, { 'content-type': MIME[path.split('.').pop()] || 'application/octet-stream' }).end(body);
  } catch { res.writeHead(404).end(); }
}).listen(0);
const base = `http://localhost:${server.address().port}/index.html`;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: SHOTS ? 2 : 1 });
const errors = [];
page.on('pageerror', e => errors.push(e.message));
page.on('console', m => m.type() === 'error' && errors.push(m.text()));
await page.addInitScript(() => { Math.random = () => 0; }); // deterministic puzzle pick + bot
const shot = name => SHOTS && page.screenshot({ path: `${SHOTS}/${name}.png` });

async function square(sq, orientation = 'white') {
  const b = await page.locator('#board cg-board').boundingBox();
  const f = sq.charCodeAt(0) - 97, r = +sq[1] - 1;
  const [col, row] = orientation === 'white' ? [f, 7 - r] : [7 - f, r];
  await page.mouse.click(b.x + (col + 0.5) * b.width / 8, b.y + (row + 0.5) * b.height / 8);
}
const move = async (uci, o) => { await square(uci.slice(0, 2), o); await square(uci.slice(2, 4), o); };

try {
  // register
  await page.goto(base);
  await page.waitForURL(/#\/login/);
  await shot('1-login');
  await page.click('text=Create an account');
  await page.waitForSelector('input[name=p2]');
  await page.fill('input[name=u]', 'bromaniac');
  await page.fill('input[name=p]', 'hunter22');
  await page.fill('input[name=p2]', 'hunter22');
  await page.click('button.primary');
  await page.waitForSelector('.hero');
  assert.match(await page.textContent('.hero h1'), /bromaniac/);

  // lesson: rook takes d5, then Rxh4
  await page.goto(`${base}#/lesson/rook`);
  await page.waitForSelector('#board cg-board');
  await move('d1d5');
  await page.waitForSelector('text=Nice! +10 XP');
  await page.click('#next');
  await move('a4h4');
  await page.waitForSelector('text=Lesson complete');
  await page.click('[data-act=path]');
  await page.waitForSelector('.lesson.done');
  await shot('2-learn');

  // promotion picker
  await page.goto(`${base}#/lesson/promotion`);
  await page.waitForSelector('#board cg-board');
  await move('e7e8');
  await page.click('.promo button[data-r=q]');
  await page.waitForSelector('text=Lesson complete');

  // puzzle: Math.random=0 → first unsolved puzzle within ±100 of 1000
  const { pickPuzzle, puzzleTask } = await import(new URL('train.js', WWW));
  Math.random = () => 0;
  const p = pickPuzzle(JSON.parse(readFileSync(new URL('data/puzzles.json', WWW))), 1000, [], null);
  const t = puzzleTask(p);
  await page.goto(`${base}#/puzzles`);
  await page.waitForSelector('#board cg-board');
  await page.waitForTimeout(800); // setup move animation
  const orient = (await page.textContent('#text')).includes('White') ? 'white' : 'black';
  await shot('3-puzzle');
  for (let i = 0; i < t.solution.length; i += 2) {
    await move(t.solution[i], orient);
    await page.waitForTimeout(700); // opponent reply
  }
  await page.waitForSelector('text=Solved!');
  assert.notEqual(await page.textContent('#rating'), '1000');

  // play vs bot: 1. e4, bot replies, then resign → analysis
  await page.goto(`${base}#/play`);
  await page.click('#start');
  await page.waitForSelector('#board cg-board');
  await move('e2e4');
  await page.waitForFunction(() => document.querySelectorAll('#moves span:not(.no)').length >= 2, null, { timeout: 30000 });
  await move('d2d4');
  await page.waitForFunction(() => document.querySelectorAll('#moves span:not(.no)').length >= 4, null, { timeout: 30000 });
  await shot('4-play');
  await page.click('#resign');
  await page.click('[data-act=yes]');
  await page.click('[data-act=analyze]');
  await page.waitForSelector('.summary', { timeout: 60000 });

  // import a PGN with a blunder and check the analyzer catches it
  await page.goto(`${base}#/games`);
  await page.click('summary');
  await page.fill('#pgn', '[White "Me"]\n[Black "Friend"]\n\n1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7# 1-0');
  await page.click('#imp');
  await page.waitForSelector('.summary', { timeout: 60000 });
  assert.match(await page.textContent('.summary .side:nth-child(2) .blunder'), /\?\? [1-9]/);
  await page.click('.mv[data-p="6"]');
  assert.match(await page.textContent('#comment'), /Blunder/);
  await shot('5-analysis');

  // profile + logout, then log back in
  await page.goto(`${base}#/home`);
  await shot('6-home');
  await page.goto(`${base}#/profile`);
  await page.click('#logout');
  await page.waitForURL(/#\/login/);
  await page.fill('input[name=u]', 'bromaniac');
  await page.fill('input[name=p]', 'nope');
  await page.click('button.primary');
  await page.waitForSelector('text=Wrong username or password');
  await page.fill('input[name=p]', 'hunter22');
  await page.click('button.primary');
  await page.waitForSelector('.hero');

  assert.deepEqual(errors, []);
  console.log('e2e OK');
} catch (e) {
  console.log('page errors:', errors);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/fail.png` });
  throw e;
} finally {
  await browser.close();
  server.close();
}
