import { useSyncExternalStore } from 'react'
import type { Color, Result, Rule } from '../shared/game.ts'
import type { PieceSet } from './board/pieces.tsx'
import { today } from './lib.ts'

export interface SavedGame {
  id: string
  date: number
  mode: 'table' | 'bot'
  white: string
  black: string
  mine: Color
  startFen: string
  moves: string[]
  rules: Rule[]
  result: Result
  tc: string
  bot?: string
}

/** A bot game that can be picked up again after closing the page. */
export interface BotGame {
  bot: string
  mine: Color
  startFen: string
  rules: Rule[]
  moves: string[]
  base: number | null
  inc: number
  clock: { w: number; b: number } | null
  helped: boolean
}

const fresh = () => ({
  token: crypto.randomUUID() + crypto.randomUUID(),
  name: '',
  avatar: `${Math.floor(Math.random() * 8)}-${Math.floor(Math.random() * 6)}-${Math.floor(Math.random() * 6)}`,
  prefs: {
    theme: 'dark' as 'dark' | 'light' | 'system',
    board: 'seaglass',
    custom: ['#efe3ca', '#6fa198'] as [string, string],
    pieces: 'cafe' as PieceSet,
    volume: 0.7,
    muted: false,
    anim: 180,
    coords: true,
    dots: true,
    autoQueen: false,
    confirm: false,
    premove: true,
    hideCrowdChat: false,
  },
  games: [] as SavedGame[],
  bot: null as BotGame | null,
  botRating: 800,
  puzzle: { rating: 900, solved: 0, streak: 0, best: 0, seen: [] as string[], missed: [] as string[], rush: 0, spills: 0, daily: '' },
  trainers: { coords: 0, knight: 0 },
  lessons: [] as string[],
  days: { last: '', run: 0, best: 0 },
  badges: {} as Record<string, number>,
})
export type Data = ReturnType<typeof fresh>
export type Prefs = Data['prefs']

const KEY = 'brogpt-chess'

/** Fills gaps with defaults and drops anything whose type doesn't match, so old or edited backups can't break the app. */
function merge<T>(base: T, raw: unknown): T {
  if (Array.isArray(base)) return (Array.isArray(raw) ? raw : base) as T
  if (base === null) return (raw && typeof raw === 'object' ? raw : null) as T
  if (typeof base !== 'object') return (typeof raw === typeof base ? raw : base) as T
  if (!raw || typeof raw !== 'object') return base
  const out: any = Object.keys(base as object).length ? {} : { ...raw }
  for (const k in base) out[k] = merge(base[k], (raw as any)[k])
  return out
}

function load(): Data {
  try {
    return merge(fresh(), JSON.parse(localStorage.getItem(KEY) ?? 'null'))
  } catch {
    return fresh()
  }
}

let data = load()
const listeners = new Set<() => void>()

function commit(next: Data) {
  data = next
  try {
    localStorage.setItem(KEY, JSON.stringify(data))
  } catch {
    // Storage is full or blocked: the site still works for this visit.
  }
  listeners.forEach((l) => l())
}

export const getData = () => data
export function update(change: (d: Data) => void) {
  const next = structuredClone(data)
  change(next)
  commit(next)
}
export function useData(): Data {
  return useSyncExternalStore((l) => (listeners.add(l), () => listeners.delete(l)), getData)
}
// Another tab saved something newer.
addEventListener('storage', (e) => {
  if (e.key !== KEY) return
  data = load()
  listeners.forEach((l) => l())
})
if (!localStorage.getItem(KEY)) commit(data)

/** Backups leave out the seat key, so sharing the file can't hand over your seat. */
export const exportData = () => JSON.stringify({ ...data, token: undefined }, null, 2)
export function importData(text: string) {
  const raw = JSON.parse(text)
  if (!raw || typeof raw !== 'object' || !raw.prefs || !Array.isArray(raw.games)) throw new Error('That file is not a BroGPT Chess backup.')
  raw.games = raw.games.filter((g: any) => g && typeof g.id === 'string' && Array.isArray(g.moves) && typeof g.startFen === 'string' && g.result && typeof g.result.reason === 'string')
  commit({ ...merge(fresh(), raw), token: data.token })
}
export const resetData = () => commit({ ...fresh(), token: data.token })

export const BADGES: Record<string, { name: string; how: string }> = {
  first: { name: 'First cup', how: 'Finish your first game' },
  win: { name: 'Tip jar', how: 'Win a game' },
  friend: { name: 'Table for two', how: 'Finish a game with a friend' },
  ten: { name: 'Regular', how: 'Finish 10 games' },
  fifty: { name: 'Own mug on the shelf', how: 'Finish 50 games' },
  mate10: { name: 'Espresso shot', how: 'Checkmate in 10 moves or fewer' },
  long: { name: 'Bottomless refill', how: 'Play a game of 60 moves or more' },
  underpromo: { name: 'No sugar, thanks', how: 'Promote to something other than a queen' },
  rules: { name: 'House special', how: 'Finish a game with a house rule' },
  landlord: { name: 'Rent is paid', how: 'Beat The Landlord without help' },
  puzzle10: { name: 'Crossword corner', how: 'Solve 10 puzzles' },
  puzzle100: { name: 'Ink-stained', how: 'Solve 100 puzzles' },
  daily: { name: 'Daily Special', how: 'Solve a Daily Special' },
  streak10: { name: 'On a roll', how: 'Solve 10 puzzles in a row' },
  rush15: { name: 'Lunch crowd', how: 'Solve 15 in one Rush Hour' },
  week: { name: 'Seven mornings', how: 'Come back 7 days in a row' },
  school: { name: 'Back Room graduate', how: 'Finish every piece lesson' },
  crowd: { name: 'Loud table', how: 'Call a move right from the crowd' },
}

const toastListeners = new Set<(text: string) => void>()
export const onToast = (l: (text: string) => void) => (toastListeners.add(l), () => void toastListeners.delete(l))
export const toast = (text: string) => toastListeners.forEach((l) => l(text))

export function award(id: string) {
  if (data.badges[id]) return
  update((d) => void (d.badges[id] = Date.now()))
  toast(`Badge earned: ${BADGES[id].name}`)
}

/** Counts a day of playing or solving towards the daily run. */
export function markDay() {
  const t = today()
  if (data.days.last === t) return
  const yesterday = new Date(Date.now() - 86_400_000).toLocaleDateString('en-CA')
  update((d) => {
    d.days.run = d.days.last === yesterday ? d.days.run + 1 : 1
    d.days.best = Math.max(d.days.best, d.days.run)
    d.days.last = t
  })
  if (data.days.run >= 7) award('week')
}

export function saveGame(g: SavedGame, sans: string[]) {
  if (g.result.reason === 'aborted' || data.games.some((x) => x.id === g.id)) return
  // shortcut: keeps the last 300 games so browser storage never fills up, move to a server if people want more
  update((d) => void (d.games = [g, ...d.games].slice(0, 300)))
  markDay()
  award('first')
  const won = g.result.winner === g.mine
  if (won) award('win')
  if (g.mode === 'table') award('friend')
  if (data.games.length >= 10) award('ten')
  if (data.games.length >= 50) award('fifty')
  if (g.rules.length) award('rules')
  if (g.moves.length >= 120) award('long')
  if (won && g.result.reason === 'checkmate' && g.moves.length <= 20) award('mate10')
  const first = g.startFen.split(' ')[1]
  if (sans.some((s, i) => /=[RBN]/.test(s) && (i % 2 === 0 ? first === g.mine : first !== g.mine))) award('underpromo')
}
