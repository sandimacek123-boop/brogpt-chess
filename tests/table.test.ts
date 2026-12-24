import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Game, fenProblem, startFen, type Rule } from '../shared/game.ts'
import { act, checkFlag, createTable, flagAt, guess, parseConfig, publicTable, say, sitDown, type TableState } from '../shared/table.ts'

const seat = (id: string) => ({ id, name: id, avatar: '0-0-0', leftAt: null })
const T0 = 1_000_000

function table(config: any = {}): TableState {
  const s = createTable('t', parseConfig({ base: 60, inc: 2, hostColor: 'w', ...config }), seat('ann'), T0)
  sitDown(s, seat('bob'))
  return s
}
/** Plays moves for whoever is to move, one second apart. */
function play(s: TableState, moves: string, now = T0): number {
  for (const uci of moves.split(' ')) {
    const white = s.moves.length % 2 === 0
    const who = white === (s.white === 'host') ? 'host' : 'guest'
    assert.equal(act(s, who, { t: 'move', uci, ply: s.moves.length }, now), null, uci)
    now += 1000
  }
  return now
}

test('first visitor gets the seat, the rest watch, and seats survive a rejoin', () => {
  const s = createTable('t', parseConfig({ hostColor: 'b' }), seat('ann'), T0)
  assert.equal(act(s, 'host', { t: 'move', uci: 'e2e4', ply: 0 }, T0), 'Wait for someone to sit down first.')
  assert.equal(sitDown(s, seat('ann')), 'host')
  assert.equal(sitDown(s, seat('bob')), 'guest')
  assert.equal(sitDown(s, seat('cat')), null)
  assert.equal(sitDown(s, seat('bob')), 'guest')
  assert.equal(s.white, 'guest')
})

test('rejects illegal, out-of-turn and stale moves', () => {
  const s = table()
  assert.match(act(s, 'guest', { t: 'move', uci: 'e7e5', ply: 0 }, T0)!, /not your turn/)
  assert.match(act(s, 'host', { t: 'move', uci: 'e2e5', ply: 0 }, T0)!, /isn't legal/)
  assert.match(act(s, 'host', { t: 'move', uci: 'garbage', ply: 0 }, T0)!, /isn't legal/)
  play(s, 'e2e4')
  assert.match(act(s, 'guest', { t: 'move', uci: 'e7e5', ply: 0 }, T0)!, /moved on/)
  assert.deepEqual(s.moves, ['e2e4'])
})

test('clock: first move is free, then time runs and the increment is added', () => {
  const s = table()
  play(s, 'e2e4', T0 + 50_000)
  assert.deepEqual(s.clock, { w: 60_000, b: 60_000 })
  act(s, 'guest', { t: 'move', uci: 'e7e5', ply: 1 }, T0 + 55_000)
  assert.equal(s.clock!.b, 57_000)
  assert.equal(flagAt(s), T0 + 55_000 + 60_000)
  assert.equal(checkFlag(s, T0 + 114_999), false)
  assert.equal(checkFlag(s, T0 + 115_000), true)
  assert.deepEqual(s.result, { winner: 'b', reason: 'time' })
  assert.deepEqual(s.score, { host: 0, guest: 1 })
})

test('running out of time against a bare king is a draw', () => {
  const s = table({ fen: '4k3/8/8/8/8/8/4P3/4K3 w - - 0 1' })
  play(s, 'e2e3 e8e7')
  assert.equal(checkFlag(s, T0 + 999_999), true)
  assert.equal(s.result!.winner, null)
})

test('a move sent after the flag fell does not count', () => {
  const s = table()
  play(s, 'e2e4')
  assert.equal(act(s, 'guest', { t: 'move', uci: 'e7e5', ply: 1 }, T0 + 60_001), null)
  assert.deepEqual(s.moves, ['e2e4'])
  assert.equal(s.result!.reason, 'time')
})

test('checkmate, score, rematch swaps colours and needs both players', () => {
  const s = table()
  play(s, 'f2f3 e7e5 g2g4 d8h4')
  assert.deepEqual(s.result, { winner: 'b', reason: 'checkmate' })
  assert.match(act(s, 'host', { t: 'resign' }, T0)!, /over/)
  act(s, 'host', { t: 'rematch' }, T0)
  act(s, 'host', { t: 'rematch' }, T0)
  assert.equal(s.gameNo, 1)
  act(s, 'guest', { t: 'rematch' }, T0)
  assert.equal(s.gameNo, 2)
  assert.equal(s.white, 'guest')
  assert.equal(s.result, null)
  assert.deepEqual(s.score, { host: 0, guest: 1 })
})

test('draw offers: agree, decline, and moving on declines the other side', () => {
  const s = table()
  play(s, 'e2e4')
  act(s, 'host', { t: 'draw', on: true }, T0)
  play(s, 'e7e5')
  assert.equal(s.drawBy, null)
  act(s, 'host', { t: 'draw', on: true }, T0)
  act(s, 'guest', { t: 'draw', on: false }, T0)
  assert.equal(s.drawBy, null)
  act(s, 'guest', { t: 'draw', on: true }, T0)
  act(s, 'host', { t: 'draw', on: true }, T0)
  assert.deepEqual(s.result, { winner: null, reason: 'agreed' })
  assert.deepEqual(s.score, { host: 0.5, guest: 0.5 })
})

test('takeback rolls back to the asker, whoever is to move', () => {
  const s = table()
  assert.match(act(s, 'host', { t: 'takeback', on: true }, T0)!, /haven't moved/)
  play(s, 'e2e4 e7e5 g1f3')
  act(s, 'host', { t: 'takeback', on: true }, T0)
  act(s, 'guest', { t: 'takeback', on: true }, T0)
  assert.deepEqual(s.moves, ['e2e4', 'e7e5'])
  assert.equal(s.times.length, 2)
  act(s, 'host', { t: 'takeback', on: true }, T0)
  act(s, 'guest', { t: 'takeback', on: true }, T0)
  assert.deepEqual(s.moves, [])
  assert.equal(s.tickFrom, null)
})

test('abort only before both sides moved, claim only after a minute away', () => {
  const s = table()
  const now = play(s, 'e2e4 e7e5')
  assert.match(act(s, 'host', { t: 'abort' }, now)!, /Too late/)
  assert.match(act(s, 'host', { t: 'claim' }, now)!, /can't claim/)
  const u = table({ base: null })
  play(u, 'e2e4 e7e5')
  u.seats.guest!.leftAt = T0
  assert.match(act(u, 'host', { t: 'claim' }, T0 + 59_000)!, /can't claim/)
  assert.equal(act(u, 'host', { t: 'claim' }, T0 + 60_000), null)
  assert.equal(u.result!.winner, 'w')
  const v = table()
  act(v, 'guest', { t: 'abort' }, T0)
  assert.equal(v.result!.reason, 'aborted')
  assert.deepEqual(v.score, { host: 0, guest: 0 })
})

test('crowd calls stay secret until the move, and only the crowd may call', () => {
  const s = table()
  assert.match(guess(s, 'ann', 'ann', 'e2e4', 0)!, /Only the crowd/)
  assert.match(guess(s, 'cat', 'cat', 'e2e5', 0)!, /isn't legal/)
  assert.equal(guess(s, 'cat', 'cat', 'e2e4', 0), null)
  assert.equal(guess(s, 'dan', 'dan', 'd2d4', 0), null)
  const seen = publicTable(s, T0)
  assert.equal(seen.guessCount, 2)
  assert.ok(!JSON.stringify(seen).includes('e2e4'))
  play(s, 'e2e4')
  assert.deepEqual(s.lastCall, { ply: 0, san: 'e4', right: ['cat'], total: 2 })
  assert.equal(s.crowd.cat.points, 1)
  assert.match(guess(s, 'cat', 'cat', 'e7e5', 0)!, /Too slow/)
})

test('chat: length cap, filter, control characters, lock', () => {
  const s = table()
  const from = (role: 'player' | 'spectator') => ({ id: 'x', name: 'x', role })
  assert.equal((say(s, from('player'), 'a'.repeat(999), T0) as any).text.length, 240)
  assert.equal((say(s, from('player'), 'hi\u202e there\n', T0) as any).text, 'hi there')
  assert.ok(!(say(s, from('player'), 'oh shit', T0) as any).text.includes('shit'))
  assert.equal(say(s, from('player'), '   ', T0), 'Empty message.')
  s.chatLocked = true
  assert.match(say(s, from('spectator'), 'psst', T0) as string, /paused/)
  assert.equal(typeof say(s, from('player'), 'ok', T0), 'object')
  for (let i = 0; i < 300; i++) say(s, null, `n${i}`, T0)
  assert.equal(s.chat.length, 200)
})

test('three-check and king of the hill end the game', () => {
  const three = new Game(undefined, ['three'], 'e2e4 e7e5 f1c4 a7a6 c4f7 e8f7 d1h5 g7g6 h5g6'.split(' '))
  assert.deepEqual(three.result(), { winner: 'w', reason: 'three checks' })
  assert.equal(three.move('h7g6'), null)
  const hill = new Game('4k3/8/8/8/8/4K3/8/8 w - - 0 1', ['hill'])
  assert.equal(hill.result(), null)
  hill.move('e3e4')
  assert.deepEqual(hill.result(), { winner: 'w', reason: 'took the hill' })
})

test('every stack of start-position rules gives a playable board', () => {
  const cards: Rule[] = ['hill', 'three', 'noqueens', 'pawnstorm', 'blindfold', 'odds']
  for (let mask = 0; mask < 64; mask++) {
    const rules = cards.filter((_, i) => mask & (1 << i))
    for (const oddsPiece of ['q', 'r', 'b', 'n'] as const) {
      const cfg = parseConfig({ rules, oddsPiece, oddsSeat: 'guest' })
      const s = createTable('t', cfg, seat('ann'), T0)
      assert.equal(fenProblem(s.startFen), null, rules.join())
      if (rules.includes('noqueens')) assert.ok(!/q/i.test(s.startFen.split(' ')[0]))
    }
  }
  assert.equal(startFen(['odds'], { oddsPiece: 'r', oddsColor: 'w' }).split(' ')[2].length, 3)
})

test('odds follow the player, not the colour, in a rematch', () => {
  const s = table({ rules: ['odds'], oddsPiece: 'q', oddsSeat: 'host' })
  assert.ok(!s.startFen.split(' ')[0].includes('Q'))
  act(s, 'host', { t: 'resign' }, T0)
  act(s, 'host', { t: 'rematch' }, T0)
  act(s, 'guest', { t: 'rematch' }, T0)
  assert.ok(s.startFen.split(' ')[0].includes('Q'))
  assert.ok(!s.startFen.split(' ')[0].includes('q'))
})

test('config is clamped and bad positions are refused', () => {
  const c = parseConfig({ base: 1e9, inc: -5, rules: ['nope', 'hill'], hostColor: 'x', public: 'yes' })
  assert.deepEqual([c.base, c.inc, c.rules, c.hostColor, c.public], [10_800, 0, ['hill'], 'random', false])
  assert.throws(() => parseConfig({ fen: 'hello' }), /valid position/)
  assert.throws(() => parseConfig({ fen: '4k3/8/8/8/8/8/4R3/4K3 w - - 0 1' }), /in check/)
  assert.throws(() => parseConfig({ fen: '4k3/8/8/8/4K3/8/8/8 b - - 0 1', rules: ['hill'] }), /right away/)
})
