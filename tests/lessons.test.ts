import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Chess } from 'chess.js'
import { ENDGAMES, LESSONS, SPECIALS, fewest } from '../src/lessons.ts'
import { START } from '../shared/game.ts'
import { replay } from '../src/lib.ts'

test('every lesson level can be finished', () => {
  for (const l of LESSONS) for (const [i, v] of l.levels.entries()) assert.ok(fewest(l.piece, v.start, v.beans, v.walls), `${l.name} ${i + 1}`)
})
test('every special move is legal', () => {
  for (const s of SPECIALS) for (const a of s.answers) assert.ok(new Chess(s.fen).moves({ verbose: true }).some((m) => m.lan === a), `${s.name} ${a}`)
  for (const id of ['mate', 'stalemate']) {
    const s = SPECIALS.find((x) => x.id === id)!, c = new Chess(s.fen)
    c.move({ from: s.answers[0].slice(0, 2), to: s.answers[0].slice(2) })
    assert.ok(c.isCheckmate())
  }
})
test('endgames start in playable positions', () => {
  for (const e of ENDGAMES) assert.ok(new Chess(e.fen).moves().length > 0, e.name)
})
test('a house-rule win is marked on the winning move', () => {
  const steps = replay(START, ['e2e4', 'a7a6', 'e1e2', 'a6a5', 'e2e3', 'a5a4', 'e3d4'], ['hill'])
  assert.equal(steps.at(-1)!.winner, 'w')
  assert.equal(steps.at(-2)!.winner, undefined)
})
