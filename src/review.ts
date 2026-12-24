import { Chess, type Color } from 'chess.js'
import { engine, winChance, type Line } from './engine.ts'
import type { Step } from './lib.ts'
import { nameOpening, type Opening } from './openings.ts'

export type Rating = 'kiss' | 'clean' | 'house' | 'lukewarm' | 'spill' | 'tray'
export const RATINGS: Record<Rating, { name: string; icon: string; blurb: string }> = {
  kiss: { name: 'Chef’s kiss', icon: '★', blurb: 'The one move that worked, or a sacrifice that did.' },
  clean: { name: 'Clean', icon: '●', blurb: 'As good as it gets.' },
  house: { name: 'House move', icon: '▤', blurb: 'Straight from the opening book.' },
  lukewarm: { name: 'Lukewarm', icon: '~', blurb: 'Fine, but there was better.' },
  spill: { name: 'Spill', icon: '?', blurb: 'That cost you something.' },
  tray: { name: 'Dropped tray', icon: '✖', blurb: 'The whole café looked up.' },
}

export interface MoveReview {
  rating: Rating
  /** Winning chances thrown away, 0 to 100. */
  loss: number
  best: string
}
export interface Review {
  lines: Line[][]
  moves: MoveReview[]
  accuracy: Record<Color, number>
  counts: Record<Color, Record<Rating, number>>
  opening: string | null
}

const VALUE: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 }

/** Gives up material on purpose: the piece lands where a cheaper one can take it. */
function isSacrifice(step: Step, before: Step): boolean {
  const from = step.uci!.slice(0, 2), to = step.uci!.slice(2, 4)
  const was = new Chess(before.fen), now = new Chess(step.fen)
  const piece = was.get(from as any)!, taken = was.get(to as any)
  const cheapest = Math.min(...now.moves({ verbose: true }).filter((m) => m.to === to).map((m) => (m.piece === 'k' ? 99 : VALUE[m.piece])), 99)
  return cheapest < VALUE[piece.type] && VALUE[piece.type] - (taken ? VALUE[taken.type] : 0) >= 2
}

export function rate(before: Line[], after: Line | undefined, white: boolean, played: string, isBook: boolean, sacrifice: () => boolean): MoveReview {
  const mine = (l: Line | undefined) => (white ? winChance(l) : 100 - winChance(l))
  const best = before[0]?.pv[0] ?? played
  const loss = best === played ? 0 : Math.max(0, mine(before[0]) - mine(after))
  let rating: Rating = loss >= 20 ? 'tray' : loss >= 10 ? 'spill' : loss >= 4 ? 'lukewarm' : 'clean'
  if (isBook && loss < 10) rating = 'house'
  else if (rating === 'clean' && before.length > 1) {
    const onlyMove = best === played && mine(before[0]) - mine(before[1]) >= 18 && mine(before[0]) < 97
    if (onlyMove || (loss < 1.5 && mine(after) > 45 && mine(before[1]) < 97 && sacrifice())) rating = 'kiss'
  }
  return { rating, loss, best }
}

/** Looks at every position of a finished game. `onProgress` gets 0 to 1. */
export async function reviewGame(steps: Step[], book: Opening[] | null, onProgress: (p: number) => void, signal: AbortSignal, depth = 12): Promise<Review> {
  const lines: Line[][] = []
  for (const [i, s] of steps.entries()) {
    const chess = new Chess(s.fen)
    // shortcut: only the winning move knows about King of the Hill and Three-check, the rest are graded as normal chess. Fix with a variant engine.
    if (s.winner) lines.push([{ cp: null, mate: s.winner === 'w' ? 1 : -1, pv: [], depth: 0 }])
    else if (chess.moves().length === 0) lines.push([{ cp: 0, mate: null, pv: [], depth: 0 }])
    else {
      const run = engine.go(s.fen, { depth, movetime: 1500, lines: 2 })
      const stop = () => run.stop()
      signal.addEventListener('abort', stop, { once: true })
      lines.push((await run.done).lines.filter(Boolean))
      signal.removeEventListener('abort', stop)
    }
    signal.throwIfAborted()
    onProgress((i + 1) / steps.length)
  }
  const opening = nameOpening(book, steps.map((s) => s.fen))
  const empty = () => ({ kiss: 0, clean: 0, house: 0, lukewarm: 0, spill: 0, tray: 0 })
  const counts = { w: empty(), b: empty() }
  const kept: Record<Color, number[]> = { w: [], b: [] }
  const moves = steps.slice(1).map((s, i) => {
    const color = steps[i].fen.split(' ')[1] as Color
    const m = rate(lines[i], lines[i + 1][0], color === 'w', s.uci!, !!opening && i < opening.ply, () => isSacrifice(s, steps[i]))
    counts[color][m.rating]++
    kept[color].push(Math.max(0, 100 - m.loss * 2.6))
    return m
  })
  const avg = (n: number[]) => (n.length ? Math.round((n.reduce((a, b) => a + b, 0) / n.length) * 10) / 10 : 100)
  return { lines, moves, accuracy: { w: avg(kept.w), b: avg(kept.b) }, counts, opening: opening?.name ?? null }
}

/** The mover's priciest mistake, as an index into `moves`. */
export function worstMove(r: Review, startTurn: Color, color?: Color): number | null {
  let worst: number | null = null
  r.moves.forEach((m, i) => {
    const mover = (startTurn === 'w') === (i % 2 === 0) ? 'w' : 'b'
    if (color && mover !== color) return
    if (m.loss >= 10 && (worst === null || m.loss > r.moves[worst].loss)) worst = i
  })
  return worst
}
