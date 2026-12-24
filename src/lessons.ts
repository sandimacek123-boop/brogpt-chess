import type { PieceSymbol } from 'chess.js'

const FILES = 'abcdefgh'
const at = (x: number, y: number) => (x < 0 || y < 0 || x > 7 || y > 7 ? null : FILES[x] + (y + 1))
const DIAG = [[1, 1], [1, -1], [-1, 1], [-1, -1]], LINE = [[1, 0], [-1, 0], [0, 1], [0, -1]]
const JUMP = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]]

/** Where a lone white piece can go. Walls block; beans can be picked up and, for sliding pieces, stop the ride. */
export function reach(type: PieceSymbol, from: string, beans: string[], walls: string[] = []): string[] {
  const x = FILES.indexOf(from[0]), y = Number(from[1]) - 1
  const free = (s: string | null): s is string => !!s && !walls.includes(s)
  if (type === 'n') return JUMP.map(([a, b]) => at(x + a, y + b)).filter(free)
  if (type === 'k') return [...DIAG, ...LINE].map(([a, b]) => at(x + a, y + b)).filter(free)
  if (type === 'p') {
    const one = at(x, y + 1), two = y === 1 ? at(x, 3) : null
    const ahead = free(one) && !beans.includes(one) ? [one, ...(free(two) && !beans.includes(two) ? [two] : [])] : []
    return [...ahead, ...[at(x - 1, y + 1), at(x + 1, y + 1)].filter((s) => free(s) && beans.includes(s)) as string[]]
  }
  const out: string[] = []
  for (const [a, b] of type === 'b' ? DIAG : type === 'r' ? LINE : [...DIAG, ...LINE]) {
    for (let i = 1; i < 8; i++) {
      const s = at(x + a * i, y + b * i)
      if (!free(s)) break
      out.push(s)
      if (beans.includes(s)) break
    }
  }
  return out
}

/** Fewest moves to pick up every bean, or null when it can't be done. */
export function fewest(type: PieceSymbol, start: string, beans: string[], walls: string[] = []): number | null {
  const full = (1 << beans.length) - 1
  const seen = new Set([`${start}0`])
  let edge = [{ sq: start, got: 0 }]
  for (let n = 1; edge.length; n++) {
    const next: typeof edge = []
    for (const { sq, got } of edge) {
      for (const to of reach(type, sq, beans.filter((_, i) => !(got & (1 << i))), walls)) {
        const i = beans.indexOf(to), g = i < 0 ? got : got | (1 << i)
        if (g === full) return n
        if (seen.has(to + g)) continue
        seen.add(to + g)
        next.push({ sq: to, got: g })
      }
    }
    edge = next
  }
  return null
}

export interface Level { start: string; beans: string[]; walls?: string[] }
export const LESSONS: { id: string; piece: PieceSymbol; name: string; tip: string; levels: Level[] }[] = [
  { id: 'r', piece: 'r', name: 'The rook', tip: 'Straight lines, as far as it likes. It can’t jump over things.', levels: [{ start: 'a1', beans: ['a6', 'f6'] }, { start: 'd1', beans: ['d5', 'h5', 'h2'] }, { start: 'b2', beans: ['g7', 'b7', 'e4'], walls: ['b4', 'e2', 'g5'] }] },
  { id: 'b', piece: 'b', name: 'The bishop', tip: 'Diagonals only, so it never leaves its colour.', levels: [{ start: 'c1', beans: ['g5', 'e7'] }, { start: 'f1', beans: ['b5', 'e8', 'h5'] }, { start: 'a1', beans: ['e5', 'h8', 'b8'], walls: ['c3', 'f6'] }] },
  { id: 'q', piece: 'q', name: 'The queen', tip: 'Rook and bishop in one. The strongest piece on the board.', levels: [{ start: 'd1', beans: ['d6', 'h2'] }, { start: 'a4', beans: ['e8', 'e2', 'h5'] }, { start: 'd4', beans: ['a7', 'h8', 'g1', 'a1'], walls: ['c3', 'e5'] }] },
  { id: 'k', piece: 'k', name: 'The king', tip: 'One step in any direction. Slow, but he’s the whole game.', levels: [{ start: 'e1', beans: ['e3', 'g4'] }, { start: 'd4', beans: ['c5', 'd6', 'e5'] }, { start: 'b2', beans: ['b5', 'd4'], walls: ['a4', 'b4', 'c4', 'c3'] }] },
  { id: 'n', piece: 'n', name: 'The knight', tip: 'Two steps and a turn. The only piece that jumps.', levels: [{ start: 'g1', beans: ['f3', 'e5'] }, { start: 'b1', beans: ['d2', 'f3', 'g5'] }, { start: 'e4', beans: ['g5', 'e6', 'c5', 'd3'] }] },
  { id: 'p', piece: 'p', name: 'The pawn', tip: 'Walks straight, takes diagonally. From home it may take two steps.', levels: [{ start: 'e2', beans: ['f3', 'e4'] }, { start: 'b2', beans: ['c5', 'd6'] }, { start: 'g2', beans: ['f3', 'g4', 'f6', 'e7'] }] },
]

/** Moves that have their own rules. Each asks for one exact move in a real position. */
export const SPECIALS: { id: string; name: string; tip: string; fen: string; answers: string[] }[] = [
  { id: 'castle', name: 'Castling', tip: 'King and rook haven’t moved, nothing between them, no checks on the way. Move the king two squares towards the rook.', fen: 'r3k2r/ppp2ppp/8/8/8/8/PPP2PPP/R3K2R w KQkq - 0 1', answers: ['e1g1', 'e1c1'] },
  { id: 'passant', name: 'En passant', tip: 'Black just played d7 to d5, right past your pawn. For one move only, you may take it as if it had gone one step.', fen: 'rnbqkbnr/ppp1pppp/8/3pP3/8/8/PPPP1PPP/RNBQKBNR w KQkq d6 0 3', answers: ['e5d6'] },
  { id: 'promote', name: 'Promotion', tip: 'A pawn that reaches the far side turns into any piece you want. Nearly always a queen.', fen: '8/4P1k1/8/8/8/8/6K1/8 w - - 0 1', answers: ['e7e8q', 'e7e8r', 'e7e8b', 'e7e8n'] },
  { id: 'check', name: 'Getting out of check', tip: 'Your king is attacked. Move him, block the line, or take the attacker. Here, take it.', fen: '4k3/8/8/8/4r3/2N5/8/4K3 w - - 0 1', answers: ['c3e4'] },
  { id: 'mate', name: 'Checkmate', tip: 'Check with no way out. The back rank is wide open.', fen: '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1', answers: ['d1d8'] },
  { id: 'stalemate', name: 'Dodging stalemate', tip: 'If your rival has no legal move but isn’t in check, it’s a draw. Win the game instead: give mate right now.', fen: '7k/8/5K2/6Q1/8/8/8/8 w - - 0 1', answers: ['g5g7'] },
]

export const ENDGAMES: { id: string; name: string; fen: string; goal: 'win' | 'draw'; tip: string }[] = [
  { id: 'q', name: 'Queen and king', goal: 'win', fen: '8/8/8/3k4/8/8/8/3QK3 w - - 0 1', tip: 'Shrink the box with the queen a knight’s move away, then bring your king. Watch for stalemate.' },
  { id: 'r', name: 'Rook and king', goal: 'win', fen: '8/8/8/4k3/8/8/8/R3K3 w - - 0 1', tip: 'Cut the king off with the rook and walk your king opposite his. Then check.' },
  { id: 'bb', name: 'Two bishops', goal: 'win', fen: '8/8/8/4k3/8/8/8/2B1KB2 w - - 0 1', tip: 'Side by side, the bishops build a wall. Push him into a corner.' },
  { id: 'p', name: 'King ahead of the pawn', goal: 'win', fen: '4k3/8/4K3/4P3/8/8/8/8 w - - 0 1', tip: 'Your king is on the sixth with the pawn behind him. Step aside at the right moment.' },
  { id: 'hold', name: 'Hold the pawn', goal: 'draw', fen: '8/8/8/4k3/4P3/4K3/8/8 b - - 0 1', tip: 'Stay in front. When you must step back, step straight back.' },
  { id: 'bridge', name: 'Building the bridge', goal: 'win', fen: '1K6/1P1k4/8/8/8/8/r7/2R5 w - - 0 1', tip: 'Check his king away, then lift your rook to the fourth rank to shield your king.' },
  { id: 'third', name: 'The sixth-rank wall', goal: 'draw', fen: '4k3/7R/r7/3KP3/8/8/8/8 b - - 0 1', tip: 'Keep your rook on the sixth. Once the pawn steps there, swing round and check from behind.' },
]
