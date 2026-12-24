import { Game, type Color, type Rule } from '../shared/game.ts'

export interface Step {
  fen: string
  uci: string | null
  san: string | null
  /** Square of a king in check, if any. */
  check: string | null
  capture: boolean
  /** Set on the last step when that move won, house rules included. */
  winner?: Color
}

/** Every position of a game, index 0 being the start. */
export function replay(startFen: string, moves: string[], rules: Rule[] = []): Step[] {
  const g = new Game(startFen, rules)
  const kingInCheck = () => (g.chess.inCheck() ? g.chess.findPiece({ type: 'k', color: g.turn })[0] : null)
  const steps: Step[] = [{ fen: startFen, uci: null, san: null, check: kingInCheck(), capture: false }]
  for (const uci of moves) {
    const m = g.move(uci)
    if (!m) break
    steps.push({ fen: m.after, uci, san: m.san, check: kingInCheck(), capture: !!m.captured })
  }
  const won = g.result()?.winner
  if (won) steps.at(-1)!.winner = won
  return steps
}

const START_COUNT = { p: 8, n: 2, b: 2, r: 2, q: 1 } as const
const VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9 } as const
export type Taken = keyof typeof VALUE

/** Pieces each side has lost compared with the start of this game, and the material lead for white. */
export function material(startFen: string, fen: string) {
  const count = (f: string) => {
    const n: Record<string, number> = {}
    for (const ch of f.split(' ')[0]) if (/[a-z]/i.test(ch)) n[ch] = (n[ch] ?? 0) + 1
    return n
  }
  const before = count(startFen), now = count(fen)
  const lost: Record<Color, Taken[]> = { w: [], b: [] }
  let lead = 0
  for (const t of Object.keys(START_COUNT) as Taken[]) {
    const W = t.toUpperCase()
    lead += VALUE[t] * ((now[W] ?? 0) - (now[t] ?? 0))
    for (let i = now[W] ?? 0; i < (before[W] ?? 0); i++) lost.w.push(t)
    for (let i = now[t] ?? 0; i < (before[t] ?? 0); i++) lost.b.push(t)
  }
  return { lost, lead }
}

export function clockText(ms: number): string {
  if (ms === Infinity) return '∞'
  const t = Math.max(0, ms)
  const s = Math.ceil(t / 1000)
  if (t < 10_000) return `0:0${(Math.floor(t / 100) / 10).toFixed(1)}`
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60)
  return (h ? `${h}:${String(m).padStart(2, '0')}` : m) + `:${String(s % 60).padStart(2, '0')}`
}

export const tcText = (base: number | null, inc: number) => (base === null ? 'No clock' : `${base < 60 ? `${base}s` : base / 60}+${inc}`)

export function pgnOf(g: { white: string; black: string; date: number; startFen: string; sans: string[]; score: string }): string {
  const d = new Date(g.date)
  const tag = (k: string, v: string) => `[${k} "${v.replace(/["\\]/g, '')}"]`
  const standard = replay(g.startFen, [])[0].fen.startsWith('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq')
  const [, turn, , , , full] = g.startFen.split(' ')
  let n = Number(full) || 1
  const body = g.sans.map((san, i) => {
    const white = (turn === 'w') === (i % 2 === 0)
    const num = white ? `${n}. ` : i === 0 ? `${n}... ` : ''
    if (!white) n++
    return num + san
  })
  return [
    tag('Event', 'BroGPT Chess'), tag('Site', location.origin), tag('Date', d.toISOString().slice(0, 10).replaceAll('-', '.')),
    tag('White', g.white), tag('Black', g.black), tag('Result', g.score),
    ...(standard ? [] : [tag('SetUp', '1'), tag('FEN', g.startFen)]),
    '', [...body, g.score].join(' '), '',
  ].join('\n')
}

export const scoreText = (winner: Color | null) => (winner === 'w' ? '1-0' : winner === 'b' ? '0-1' : '1/2-1/2')

export function download(name: string, data: Blob | string) {
  const url = URL.createObjectURL(typeof data === 'string' ? new Blob([data], { type: 'text/plain' }) : data)
  Object.assign(document.createElement('a'), { href: url, download: name }).click()
  setTimeout(() => URL.revokeObjectURL(url), 5000)
}

export const pick = <T,>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)]
export const today = () => new Date().toLocaleDateString('en-CA')
