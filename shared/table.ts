import { Game, fenProblem, other, startFen, timeoutResult, type Color, type OddsPiece, type Result, type Rule } from './game.ts'
import { CHAT_MAX, CLAIM_AFTER, type ChatMsg, type CrowdCall, type PublicTable, type Role, type SeatName, type TableConfig } from './protocol.ts'

export interface Seat {
  id: string
  name: string
  avatar: string
  leftAt: number | null
}

/** Everything a table needs to survive a restart. The Durable Object stores this as one value. */
export interface TableState {
  id: string
  config: TableConfig
  seats: { host: Seat; guest: Seat | null }
  white: SeatName
  startFen: string
  moves: string[]
  times: number[]
  clock: { w: number; b: number } | null
  tickFrom: number | null
  result: Result | null
  drawBy: Color | null
  takebackBy: Color | null
  rematchBy: SeatName | null
  score: { host: number; guest: number }
  gameNo: number
  chat: ChatMsg[]
  chatSeq: number
  chatLocked: boolean
  crowd: Record<string, { name: string; points: number }>
  guesses: Record<string, string>
  lastCall: CrowdCall | null
  lastActive: number
}

const RULE_NAMES: Rule[] = ['hill', 'three', 'noqueens', 'pawnstorm', 'blindfold', 'odds']
const CHAT_KEEP = 200

export const cleanName = (raw: unknown): string => cleanText(raw, 18) || 'Guest'
export const cleanAvatar = (raw: unknown): string => (/^\d-\d-\d$/.test(String(raw)) ? String(raw) : '0-0-0')

// shortcut: a short word list that is easy to dodge, swap for a moderation service if strangers start using the site a lot
const BAD = /\b(fuck\w*|shit\w*|bitch\w*|cunt\w*|nigg\w*|fag\w*|retard\w*|whore\w*|slut\w*|rape\w*|kys|jeb\w*|kurb\w*|kurc\w*|pizd\w*|picka\w*|peder\w*)\b/gi

export function cleanText(raw: unknown, max: number): string {
  return String(raw ?? '')
    .replace(/[\p{Cc}\p{Cf}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max)
    .replace(BAD, (w) => '•'.repeat(w.length))
}

const int = (v: unknown, min: number, max: number, fallback: number) => {
  const n = Math.round(Number(v))
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback
}

/** Turns untrusted input into a usable config, or throws with a message for the player. */
export function parseConfig(raw: any): TableConfig {
  const rules = RULE_NAMES.filter((r) => Array.isArray(raw?.rules) && raw.rules.includes(r))
  const cfg: TableConfig = {
    base: raw?.base == null ? null : int(raw.base, 15, 10_800, 300),
    inc: int(raw?.inc, 0, 60, 0),
    hostColor: raw?.hostColor === 'w' || raw?.hostColor === 'b' ? raw.hostColor : 'random',
    rules,
    public: raw?.public === true,
  }
  if (rules.includes('odds')) {
    cfg.oddsPiece = (['q', 'r', 'b', 'n'] as OddsPiece[]).find((p) => p === raw.oddsPiece) ?? 'n'
    cfg.oddsSeat = raw.oddsSeat === 'guest' ? 'guest' : 'host'
  }
  if (raw?.fen) cfg.fen = String(raw.fen).slice(0, 100)
  // House rules can turn a fine position into a dead one, so check the final board for both odds colours.
  for (const oddsColor of ['w', 'b'] as Color[]) {
    const problem = cfg.fen && fenProblem(cfg.fen)
    if (problem) throw new Error(problem)
    const fen = startFen(rules, { ...cfg, oddsColor })
    const ruled = fenProblem(fen) ?? (new Game(fen, rules).result() && 'Those rules end that position right away.')
    if (ruled) throw new Error(ruled)
  }
  return cfg
}

export const seatOf = (s: TableState, id: string): SeatName | null => (s.seats.host.id === id ? 'host' : s.seats.guest?.id === id ? 'guest' : null)
export const colorOf = (s: TableState, seat: SeatName): Color => (s.white === seat ? 'w' : 'b')
export const seatWith = (s: TableState, c: Color): SeatName => (colorOf(s, 'host') === c ? 'host' : 'guest')
export const gameOf = (s: TableState): Game => new Game(s.startFen, s.config.rules, s.moves)

export function createTable(id: string, config: TableConfig, host: Seat, now: number, coin = Math.random()): TableState {
  const s: TableState = {
    id, config, seats: { host, guest: null },
    white: config.hostColor === 'random' ? (coin < 0.5 ? 'host' : 'guest') : config.hostColor === 'w' ? 'host' : 'guest',
    startFen: '', moves: [], times: [], clock: null, tickFrom: null, result: null,
    drawBy: null, takebackBy: null, rematchBy: null, score: { host: 0, guest: 0 }, gameNo: 0,
    chat: [], chatSeq: 0, chatLocked: false, crowd: {}, guesses: {}, lastCall: null, lastActive: now,
  }
  deal(s)
  return s
}

/** Sets up the pieces for the next game at this table. */
function deal(s: TableState) {
  const { config } = s
  s.startFen = startFen(config.rules, { fen: config.fen, oddsPiece: config.oddsPiece, oddsColor: config.oddsSeat && colorOf(s, config.oddsSeat) })
  s.moves = []
  s.times = []
  s.clock = config.base === null ? null : { w: config.base * 1000, b: config.base * 1000 }
  s.tickFrom = null
  s.result = s.drawBy = s.takebackBy = s.rematchBy = s.lastCall = null
  s.guesses = {}
  s.gameNo++
}

export function sitDown(s: TableState, seat: Seat): SeatName | null {
  const mine = seatOf(s, seat.id)
  if (mine) {
    Object.assign(s.seats[mine]!, seat)
    return mine
  }
  if (s.seats.guest) return null
  s.seats.guest = seat
  return 'guest'
}

/** Milliseconds left for a colour right now. */
export function timeLeft(s: Pick<TableState, 'clock' | 'tickFrom'>, c: Color, turn: Color, now: number): number {
  if (!s.clock) return Infinity
  return s.clock[c] - (s.tickFrom !== null && turn === c ? now - s.tickFrom : 0)
}

function finish(s: TableState, result: Result) {
  s.result = result
  s.tickFrom = null
  s.drawBy = s.takebackBy = null
  s.guesses = {}
  if (result.reason === 'aborted') return
  if (result.winner) s.score[seatWith(s, result.winner)]++
  else {
    s.score.host += 0.5
    s.score.guest += 0.5
  }
}

/** Ends the game if the running clock has hit zero. Returns true when it did. */
export function checkFlag(s: TableState, now: number): boolean {
  if (s.result || s.tickFrom === null || !s.clock) return false
  const g = gameOf(s)
  if (timeLeft(s, g.turn, g.turn, now) > 0) return false
  s.clock[g.turn] = 0
  finish(s, timeoutResult(g.chess, g.turn))
  return true
}

/** When the running clock will hit zero, for the server alarm. */
export function flagAt(s: TableState): number | null {
  if (s.result || s.tickFrom === null || !s.clock) return null
  return s.tickFrom + s.clock[gameOf(s).turn]
}

export type PlayerAction =
  | { t: 'move'; uci: string; ply: number }
  | { t: 'draw' | 'takeback'; on: boolean }
  | { t: 'resign' | 'abort' | 'addtime' | 'claim' | 'rematch' }

/** Applies something a seated player did. Returns an error for them, or null when it went through. */
export function act(s: TableState, seat: SeatName, a: PlayerAction, now: number): string | null {
  if (!s.seats.guest) return 'Wait for someone to sit down first.'
  if (checkFlag(s, now)) return null
  const me = colorOf(s, seat)

  if (a.t === 'rematch') {
    if (!s.result) return "This game isn't over yet."
    if (s.rematchBy && s.rematchBy !== seat) {
      s.white = s.white === 'host' ? 'guest' : 'host'
      deal(s)
    } else s.rematchBy = seat
    return null
  }
  if (s.result) return 'The game is over.'

  switch (a.t) {
    case 'move': {
      const g = gameOf(s)
      if (a.ply !== s.moves.length) return 'The board moved on. Try again.'
      if (g.turn !== me) return "It's not your turn."
      const m = g.move(a.uci)
      if (!m) return "That move isn't legal."
      if (s.clock) {
        // The first move of the game is free, so nobody loses time while a friend is still loading the page.
        if (s.tickFrom !== null) s.clock[me] = timeLeft(s, me, me, now) + s.config.inc * 1000
        s.tickFrom = now
        s.times.push(s.clock[me])
      }
      revealGuesses(s, m.lan, m.san)
      s.moves.push(m.lan)
      if (s.drawBy === other(me)) s.drawBy = null
      s.takebackBy = null
      const r = g.result()
      if (r) finish(s, r)
      return null
    }
    case 'draw':
      if (!a.on) s.drawBy = null
      else if (s.drawBy === other(me)) finish(s, { winner: null, reason: 'agreed' })
      else s.drawBy = me
      return null
    case 'takeback': {
      if (!a.on) s.takebackBy = null
      else if (s.takebackBy === other(me)) undo(s, other(me), now)
      else {
        const mine = gameOf(s).chess.history({ verbose: true }).some((m) => m.color === me)
        if (!mine) return "You haven't moved yet."
        s.takebackBy = me
      }
      return null
    }
    case 'resign':
      finish(s, { winner: other(me), reason: 'resignation' })
      return null
    case 'abort':
      if (s.moves.length >= 2) return 'Too late to abort. You can still resign.'
      finish(s, { winner: null, reason: 'aborted' })
      return null
    case 'addtime':
      if (!s.clock) return 'This table has no clock.'
      s.clock[other(me)] += 15_000
      return null
    case 'claim': {
      const left = s.seats[seat === 'host' ? 'guest' : 'host']!.leftAt
      if (s.moves.length < 2 || left === null || now - left < CLAIM_AFTER) return "You can't claim the win yet."
      finish(s, { winner: me, reason: 'opponent left' })
      return null
    }
  }
}

/** Takes back moves until it is `who`'s turn again. */
function undo(s: TableState, who: Color, now: number) {
  const count = gameOf(s).turn === who ? 2 : 1
  s.moves.splice(-count)
  s.times.splice(-count)
  s.takebackBy = s.drawBy = null
  s.guesses = {}
  s.lastCall = null
  if (s.clock) s.tickFrom = s.moves.length ? now : null
}

export function guess(s: TableState, id: string, name: string, uci: string, ply: number): string | null {
  if (seatOf(s, id)) return 'Only the crowd can call moves.'
  if (s.result || !s.seats.guest) return 'Nothing to call right now.'
  if (ply !== s.moves.length) return 'Too slow, that move was already played.'
  if (!gameOf(s).move(uci)) return "That move isn't legal."
  s.guesses[id] = uci
  s.crowd[id] = { name, points: s.crowd[id]?.points ?? 0 }
  return null
}

function revealGuesses(s: TableState, uci: string, san: string) {
  const all = Object.entries(s.guesses)
  const right = all.filter(([, g]) => g === uci).map(([id]) => id)
  for (const id of right) s.crowd[id].points++
  s.lastCall = all.length ? { ply: s.moves.length, san, right: right.map((id) => s.crowd[id].name), total: all.length } : null
  s.guesses = {}
}

export function say(s: TableState, from: { id: string; name: string; role: Role } | null, raw: string, now: number): ChatMsg | string {
  const text = cleanText(raw, CHAT_MAX)
  if (!text) return 'Empty message.'
  if (s.chatLocked && from?.role === 'spectator') return 'The players have paused spectator chat.'
  const msg: ChatMsg = { id: ++s.chatSeq, from, text, at: now }
  s.chat.push(msg)
  if (s.chat.length > CHAT_KEEP) s.chat.splice(0, s.chat.length - CHAT_KEEP)
  return msg
}

/** What everyone in the room may see. Guesses stay secret until the move is played. */
export function publicTable(s: TableState, now: number): PublicTable {
  const { chat: _chat, chatSeq: _seq, lastActive: _active, crowd, guesses, ...rest } = s
  return {
    ...rest,
    now,
    guessCount: Object.keys(guesses).length,
    crowd: Object.entries(crowd).map(([id, c]) => ({ id, ...c })).sort((a, b) => b.points - a.points).slice(0, 20),
  }
}

export function describeResult(s: Pick<TableState, 'result' | 'seats' | 'white'>): string {
  if (!s.result) return ''
  const { winner, reason } = s.result
  if (reason === 'aborted') return 'Game called off'
  if (!winner) return `Draw: ${reason}`
  const seat = s.white === (winner === 'w' ? 'host' : 'guest') ? 'host' : 'guest'
  return `${s.seats[seat]?.name} wins: ${reason}`
}
