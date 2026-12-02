// node --test tests/   (pure logic: lesson/puzzle data, move judging, accounts)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const WWW = new URL('../app/src/main/assets/www/', import.meta.url);
globalThis.localStorage = {
  data: {}, getItem(k) { return this.data[k] ?? null; }, setItem(k, v) { this.data[k] = String(v); }, removeItem(k) { delete this.data[k]; },
};

const { Chess, validateFen } = await import(new URL('vendor/chess.js', WWW));
const { LESSONS } = await import(new URL('lessons.js', WWW));
const { isCorrect, puzzleTask, pickPuzzle, eloUpdate } = await import(new URL('train.js', WWW));
const { classify, winChance, report, gamePositions } = await import(new URL('analysis.js', WWW));
const auth = await import(new URL('auth.js', WWW));
const puzzles = JSON.parse(readFileSync(new URL('data/puzzles.json', WWW)));
const uci = u => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });

test('every lesson step is a legal, solvable position', () => {
  for (const l of LESSONS) {
    if (l.theme) {
      assert.ok(puzzles.filter(p => p.themes.split(' ').includes(l.theme)).length >= 3, `${l.id}: not enough ${l.theme} puzzles`);
      continue;
    }
    for (const s of l.steps) {
      assert.ok(validateFen(s.fen).ok, `${l.id}: bad FEN ${s.fen}`);
      const c = new Chess(s.fen);
      if (s.goal === 'mate') {
        assert.ok(c.moves({ verbose: true }).some(m => isCorrect(s, c, 0, m.lan)), `${l.id}: no mate in ${s.fen}`);
      } else {
        for (const u of s.accept) {
          assert.doesNotThrow(() => new Chess(s.fen).move(uci(u)), `${l.id}: illegal ${u}`);
          assert.ok(isCorrect(s, c, 0, u));
        }
        const wrong = c.moves({ verbose: true }).find(m => !s.accept.includes(m.lan));
        if (wrong) assert.ok(!isCorrect(s, c, 0, wrong.lan), `${l.id}: wrong move accepted`);
      }
    }
  }
});

test('every puzzle line is legal and ends the way lichess says', () => {
  assert.ok(puzzles.length >= 500);
  for (const p of puzzles) {
    const t = puzzleTask(p);
    const c = new Chess(p.fen);
    c.move(uci(t.setup));
    for (const [i, u] of t.solution.entries()) {
      if (i % 2 === 0) assert.ok(isCorrect(t, c, i, u), `${p.id} move ${u}`);
      c.move(uci(u));
    }
    if (p.themes.includes('mate')) assert.ok(c.isCheckmate(), `${p.id} should end in mate`);
  }
});

test('puzzle picking and rating', () => {
  const p = pickPuzzle(puzzles, 1200, [], null);
  assert.ok(Math.abs(p.rating - 1200) <= 100);
  assert.notEqual(pickPuzzle(puzzles, 1200, [], p.id).id, undefined);
  assert.ok(eloUpdate(1000, 1000, true) === 1016 && eloUpdate(1000, 1000, false) === 984);
});

test('move judging', () => {
  assert.ok(winChance({ cp: 0 }) === 0 && winChance({ cp: 300 }) > 0.4 && winChance({ mate: -2 }) < -0.9);
  assert.equal(classify({ cp: 30, best: 'e2e4' }, { cp: 25 }, 'w', 'e2e4').kind, 'best');
  assert.equal(classify({ cp: 30, best: 'e2e4' }, { cp: -400 }, 'w', 'a2a3').kind, 'blunder');
  assert.equal(classify({ cp: -30, best: 'e7e5' }, { cp: 400 }, 'b', 'a7a6').kind, 'blunder');
  assert.equal(classify({ cp: 0, best: 'e2e4' }, { cp: -10 }, 'w', 'd2d4').kind, 'good');
  const pgn = '1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7#';
  assert.equal(gamePositions(pgn).fens.length, 8);
  const evals = [{ cp: 20 }, { cp: 30 }, { cp: 30 }, { cp: 0 }, { cp: 0 }, { cp: 0 }, { mate: 1 }, { cp: 1000 }];
  const r = report(pgn, evals);
  assert.equal(r.black.blunder, 1); // 3...Nf6 allows Qxf7#
  assert.equal(r.white.blunder, 0);
  assert.ok(r.white.accuracy > r.black.accuracy);
});

test('accounts: register, login, wrong password, duplicates', async () => {
  await assert.rejects(auth.register('ab', 'secret1'), /Username/);
  await assert.rejects(auth.register('bromaniac', '123'), /Password/);
  const u = await auth.register('Bromaniac', 'hunter22');
  assert.notEqual(u.hash, 'hunter22');
  assert.equal(auth.currentUser().name, 'Bromaniac');
  await assert.rejects(auth.register('bromaniac', 'other123'), /taken/);
  auth.logout();
  assert.equal(auth.currentUser(), null);
  await assert.rejects(auth.login('Bromaniac', 'wrongpass'), /Wrong/);
  assert.equal((await auth.login('bromaniac', 'hunter22')).name, 'Bromaniac');
});

test('xp levels and streaks', () => {
  assert.deepEqual(auth.levelInfo(0), { level: 1, into: 0, need: 50 });
  assert.equal(auth.levelInfo(200).level, 3);
  const u = { name: 'x', xp: 0, streak: { day: null, count: 0 }, games: [] };
  auth.addXp(u, 10, new Date(2026, 0, 1, 12));
  auth.addXp(u, 10, new Date(2026, 0, 2, 12));
  assert.equal(u.streak.count, 2);
  auth.addXp(u, 10, new Date(2026, 0, 5, 12));
  assert.equal(u.streak.count, 1);
  assert.equal(auth.currentStreak(u, new Date(2026, 0, 8, 12)), 0);
});
