import { Chess, DEFAULT_POSITION, type Color, type Move, type Square } from 'chess.js'

export type { Color, Move, Square }
export type Rule = 'hill' | 'three' | 'noqueens' | 'pawnstorm' | 'blindfold' | 'odds'
export type OddsPiece = 'q' | 'r' | 'b' | 'n'

export const RULES: Record<Rule, { name: string; blurb: string }> = {
  hill: { name: 'King of the Hill', blurb: 'Walk your king to one of the four middle squares and you win.' },
  three: { name: 'Three-check', blurb: 'Third check wins, mate or no mate.' },
  noqueens: { name: 'No Queens', blurb: 'Both queens stay home. You can still promote to one.' },
  pawnstorm: { name: 'Pawn Storm', blurb: 'All sixteen pawns start nose to nose in the middle.' },
  blindfold: { name: 'Blindfold', blurb: 'Every piece looks the same. Remember what is what.' },
  odds: { name: 'Odds', blurb: 'One of you starts a piece down.' },
}

export interface Result {
  winner: Color | null
  reason: string
}

export const other = (c: Color): Color => (c === 'w' ? 'b' : 'w')
export const START = DEFAULT_POSITION
const HILL = ['d4', 'e4', 'd5', 'e5']

/** Returns an error message, or null when the position can be played. */
export function fenProblem(fen: string): string | null {
  try {
    const c = new Chess(fen)
    if (c.moves().length === 0) return 'That position is already over.'
    const waiting = c.findPiece({ type: 'k', color: other(c.turn()) })[0]
    if (c.isAttacked(waiting, c.turn())) return 'The side that just moved is still in check.'
    if (fen.split(' ')[0].replace(/[^a-z]/gi, '').length > 32) return 'Too many pieces on the board.'
    return null
  } catch {
    return "That isn't a valid position."
  }
}

/** Builds the starting position for a stack of house rules. `oddsColor` is the side that starts a piece down. */
export function startFen(rules: Rule[], opts: { fen?: string; oddsPiece?: OddsPiece; oddsColor?: Color } = {}): string {
  let fen = opts.fen || START
  if (rules.includes('pawnstorm') && !opts.fen) fen = 'rnbqkbnr/8/8/pppppppp/PPPPPPPP/8/8/RNBQKBNR w KQkq - 0 1'
  const c = new Chess(fen)
  const remove: { type: OddsPiece; color: Color; all: boolean }[] = []
  if (rules.includes('noqueens')) remove.push({ type: 'q', color: 'w', all: true }, { type: 'q', color: 'b', all: true })
  if (rules.includes('odds') && opts.oddsColor) remove.push({ type: opts.oddsPiece ?? 'n', color: opts.oddsColor, all: false })
  for (const r of remove) {
    const squares = c.findPiece({ type: r.type, color: r.color })
    for (const s of r.all ? squares : squares.slice(0, 1)) c.remove(s)
  }
  return remove.length ? c.fen() : fen
}

/** A chess game plus the house rules that chess.js doesn't know about. */
export class Game {
  readonly chess: Chess
  readonly rules: Rule[]
  readonly checks = { w: 0, b: 0 }
  readonly uci: string[] = []
  readonly san: string[] = []

  constructor(fen: string = START, rules: Rule[] = [], moves: string[] = []) {
    this.chess = new Chess(fen)
    this.rules = rules
    for (const m of moves) if (!this.move(m)) throw new Error(`Illegal move ${m}`)
  }

  get turn(): Color {
    return this.chess.turn()
  }

  move(uci: string): Move | null {
    if (this.result()) return null
    let m: Move
    try {
      m = this.chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })
    } catch {
      return null
    }
    if (this.chess.inCheck()) this.checks[m.color]++
    this.uci.push(m.lan)
    this.san.push(m.san)
    return m
  }

  result(): Result | null {
    const c = this.chess
    const last = other(c.turn())
    if (c.isCheckmate()) return { winner: last, reason: 'checkmate' }
    if (this.rules.includes('hill') && c.findPiece({ type: 'k', color: last }).some((s) => HILL.includes(s))) return { winner: last, reason: 'took the hill' }
    if (this.rules.includes('three') && this.checks[last] >= 3) return { winner: last, reason: 'three checks' }
    if (c.isStalemate()) return { winner: null, reason: 'stalemate' }
    if (!this.rules.includes('hill') && !this.rules.includes('three') && c.isInsufficientMaterial()) return { winner: null, reason: 'not enough pieces' }
    if (c.isThreefoldRepetition()) return { winner: null, reason: 'same position three times' }
    if (c.isDrawByFiftyMoves()) return { winner: null, reason: 'fifty quiet moves' }
    return null
  }
}

/** On time, a side with a bare king can't win. */
export function timeoutResult(chess: Chess, flagged: Color): Result {
  const rival = other(flagged)
  const bare = chess.board().flat().every((p) => !p || p.color !== rival || p.type === 'k')
  return bare ? { winner: null, reason: 'time ran out, but no pieces left to win with' } : { winner: rival, reason: 'time' }
}
