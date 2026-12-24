import type { Color, OddsPiece, Result, Rule } from './game.ts'

export type SeatName = 'host' | 'guest'
export type Role = 'player' | 'spectator'

export interface TableConfig {
  /** Seconds per side, or null for no clock. */
  base: number | null
  inc: number
  hostColor: Color | 'random'
  rules: Rule[]
  oddsPiece?: OddsPiece
  /** Who starts the piece down. */
  oddsSeat?: SeatName
  fen?: string
  public: boolean
}

export interface Person {
  id: string
  name: string
  avatar: string
  role: Role
  seat?: SeatName
}

export interface ChatMsg {
  id: number
  /** null marks a message from the table itself. */
  from: { id: string; name: string; role: Role } | null
  text: string
  at: number
}

export interface CrowdCall {
  ply: number
  san: string
  right: string[]
  total: number
}

export interface PublicSeat {
  id: string
  name: string
  avatar: string
  leftAt: number | null
}

export interface PublicTable {
  id: string
  config: TableConfig
  seats: { host: PublicSeat; guest: PublicSeat | null }
  white: SeatName
  startFen: string
  moves: string[]
  /** Milliseconds left after each move, for the side that made it. */
  times: number[]
  clock: { w: number; b: number } | null
  /** When the running clock was last settled, or null while it is stopped. */
  tickFrom: number | null
  now: number
  result: Result | null
  drawBy: Color | null
  takebackBy: Color | null
  rematchBy: SeatName | null
  score: { host: number; guest: number }
  gameNo: number
  chatLocked: boolean
  crowd: { id: string; name: string; points: number }[]
  guessCount: number
  lastCall: CrowdCall | null
}

export type ClientMsg =
  | { t: 'hello'; token: string; name: string; avatar: string; watch: boolean }
  | { t: 'move'; uci: string; ply: number }
  | { t: 'draw'; on: boolean }
  | { t: 'takeback'; on: boolean }
  | { t: 'resign' }
  | { t: 'abort' }
  | { t: 'addtime' }
  | { t: 'claim' }
  | { t: 'rematch' }
  | { t: 'guess'; uci: string; ply: number }
  | { t: 'chat'; text: string }
  | { t: 'react'; emoji: string }
  | { t: 'typing' }
  | { t: 'lock'; on: boolean }
  | { t: 'public'; on: boolean }

export type ServerMsg =
  | { t: 'welcome'; you: Person; table: PublicTable; people: Person[]; chat: ChatMsg[] }
  | { t: 'table'; table: PublicTable }
  | { t: 'people'; people: Person[] }
  | { t: 'chat'; msg: ChatMsg }
  | { t: 'react'; id: string; emoji: string }
  | { t: 'typing'; id: string; name: string }
  | { t: 'error'; text: string }

export interface FloorTable {
  id: string
  host: string
  guest: string | null
  fen: string
  lastMove: string | null
  base: number | null
  inc: number
  rules: Rule[]
  watching: number
  at: number
}

export const REACTIONS = ['☕', '🔥', '💀', '😭', '👏', '🤯', '🫡', '🥀']
export const CHAT_MAX = 240
export const CLAIM_AFTER = 60_000
