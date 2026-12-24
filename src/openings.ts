import { useEffect, useState } from 'react'

/** [eco, name, moves in SAN, position key] */
export type Opening = [string, string, string, string]

let loading: Promise<Opening[]> | null = null
export const loadOpenings = () => (loading ??= fetch('/data/openings.json').then((r) => r.json()).catch((e) => ((loading = null), Promise.reject(e))))

export function useOpenings(): Opening[] | null {
  const [list, set] = useState<Opening[] | null>(null)
  useEffect(() => void loadOpenings().then(set, () => {}), [])
  return list
}

export const positionKey = (fen: string) => fen.split(' ').slice(0, 3).join(' ')

/** The deepest named opening that the game passed through. */
export function nameOpening(list: Opening[] | null, fens: string[]): { eco: string; name: string; ply: number } | null {
  if (!list) return null
  const byKey = (index ??= new Map(list.map((o) => [o[3], o])))
  for (let i = Math.min(fens.length - 1, 40); i > 0; i--) {
    const hit = byKey.get(positionKey(fens[i]))
    if (hit) return { eco: hit[0], name: hit[1], ply: i }
  }
  return null
}
let index: Map<string, Opening> | null = null

/** Named lines that continue from these moves, grouped by the next move. */
export function continuations(list: Opening[], sans: string[]) {
  const prefix = sans.join(' ')
  const next = new Map<string, { san: string; count: number; name: string | null }>()
  for (const [, name, line] of list) {
    if (prefix && !line.startsWith(prefix + ' ')) continue
    const rest = prefix ? line.slice(prefix.length + 1) : line
    const san = rest.split(' ', 1)[0]
    const e = next.get(san) ?? { san, count: 0, name: null }
    e.count++
    if (rest === san) e.name = name
    next.set(san, e)
  }
  return [...next.values()].sort((a, b) => b.count - a.count)
}
