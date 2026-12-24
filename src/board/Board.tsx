import { Chess, type Color, type PieceSymbol } from 'chess.js'
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { useData } from '../store.ts'
import { Piece, PIECE_NAMES } from './pieces.tsx'

const FILES = 'abcdefgh'
const SQUARES = Array.from({ length: 64 }, (_, i) => FILES[i % 8] + (8 - Math.floor(i / 8)))
const isDark = (sq: string) => (FILES.indexOf(sq[0]) + Number(sq[1])) % 2 === 1

interface Man {
  id: number
  type: PieceSymbol
  color: Color
  sq: string
}
let nextId = 1

export function readFen(fen: string): Omit<Man, 'id'>[] {
  return fen.split(' ')[0].split('/').flatMap((row, r) => {
    let f = 0
    return [...row].flatMap((ch) => {
      if (/\d/.test(ch)) return (f += Number(ch)), []
      return [{ type: ch.toLowerCase() as PieceSymbol, color: (ch === ch.toLowerCase() ? 'b' : 'w') as Color, sq: FILES[f++] + (8 - r) }]
    })
  })
}

/** Keeps piece identities across positions, so a moved piece slides instead of blinking. */
function reconcile(old: Man[], next: Omit<Man, 'id'>[]): Man[] {
  const free = [...old]
  const take = (test: (m: Man) => boolean) => {
    const i = free.findIndex(test)
    return i < 0 ? null : free.splice(i, 1)[0]
  }
  const out: (Man | null)[] = next.map((n) => take((m) => m.sq === n.sq && m.type === n.type && m.color === n.color))
  return next.map((n, i) => {
    const kept = out[i] ?? take((m) => m.type === n.type && m.color === n.color) ?? take((m) => n.type !== 'p' && m.type === 'p' && m.color === n.color)
    return { ...n, id: kept?.id ?? nextId++ }
  }).sort((a, b) => a.id - b.id)
}

export interface BoardProps {
  fen: string
  flip?: boolean
  last?: string | null
  check?: string | null
  /** The colour this visitor may move. 'both' for analysis, omitted for a view-only board. */
  side?: Color | 'both'
  onMove?: (uci: string) => void
  premove?: boolean
  confirm?: boolean
  arrows?: { from: string; to: string; tone?: string }[]
  marks?: Record<string, string>
  blind?: boolean
  /** Takes over all taps, for the editor and the trainers. */
  onSquare?: (sq: string) => void
  hideCoords?: boolean
  label?: string
}

export function Board({ fen, flip = false, last, check, side, onMove, premove, confirm, arrows = [], marks = {}, blind, onSquare, hideCoords, label = 'Chess board' }: BoardProps) {
  const { prefs } = useData()
  const root = useRef<HTMLDivElement>(null)
  const men = useRef<Man[]>([])
  const pieces = useMemo(() => (men.current = reconcile(men.current, readFen(fen))), [fen])
  const at = useMemo(() => new Map(pieces.map((p) => [p.sq, p])), [pieces])
  const turn = fen.split(' ')[1] as Color
  const myTurn = side === 'both' || side === turn

  const legal = useMemo(() => {
    if (!side || !myTurn) return []
    try {
      return new Chess(fen).moves({ verbose: true })
    } catch {
      return []
    }
  }, [fen, side, myTurn])

  const [picked, setPicked] = useState<string | null>(null)
  const [drag, setDrag] = useState<{ sq: string; x: number; y: number; moved: boolean; wasPicked: boolean } | null>(null)
  const [promo, setPromo] = useState<{ from: string; to: string } | null>(null)
  const [pending, setPending] = useState<string | null>(null)
  const [queued, setQueued] = useState<string | null>(null)
  const [cursor, setCursor] = useState<string | null>(null)
  const [drawn, setDrawn] = useState<string[]>([]) // 'e4' marks a square, 'e2e4' an arrow
  const drawFrom = useRef<string | null>(null)

  const owns = (sq: string) => {
    const p = at.get(sq)
    return !!p && !!side && (side === 'both' ? p.color === turn : p.color === side)
  }

  useEffect(() => {
    setPromo(null)
    setPending(null)
    setDrawn([])
    setPicked((s) => (s && owns(s) ? s : null))
    if (queued && myTurn) {
      setQueued(null)
      const hits = legal.filter((m) => m.from + m.to === queued.slice(0, 4))
      if (hits.length) onMove?.(hits[0].promotion ? `${queued.slice(0, 4)}q` : hits[0].lan)
    }
  }, [fen])
  useEffect(() => {
    if (!side) setQueued(null)
  }, [side])

  const send = (uci: string) => {
    setPicked(null)
    if (confirm) setPending(uci)
    else onMove?.(uci)
  }

  const tryMove = (from: string, to: string): boolean => {
    if (!myTurn) {
      if (!premove || !side || from === to || owns(to) && at.get(from)?.type !== 'k') return false
      setQueued(from + to)
      setPicked(null)
      return true
    }
    const hits = legal.filter((m) => m.from === from && m.to === to)
    if (!hits.length) return false
    if (hits.length > 1 && !prefs.autoQueen) setPromo({ from, to })
    else send(hits.find((m) => m.promotion === 'q')?.lan ?? hits[0].lan)
    return true
  }

  const place = (sq: string) => {
    const x = FILES.indexOf(sq[0]), y = 8 - Number(sq[1])
    return flip ? { x: 7 - x, y: 7 - y } : { x, y }
  }
  const locate = (e: PointerEvent) => {
    const r = root.current!.getBoundingClientRect()
    const x = ((e.clientX - r.left) / r.width) * 8, y = ((e.clientY - r.top) / r.height) * 8
    const inside = x >= 0 && x < 8 && y >= 0 && y < 8
    const f = Math.floor(flip ? 8 - x : x), k = Math.floor(flip ? 8 - y : y)
    return { x, y, sq: inside ? FILES[Math.min(7, f)] + (8 - Math.min(7, k)) : null }
  }

  const down = (e: PointerEvent) => {
    const { sq, x, y } = locate(e)
    if (!sq) return
    if (e.button === 2) return void (drawFrom.current = sq)
    if (e.button !== 0 || promo || pending) return
    e.preventDefault()
    setDrawn([])
    setCursor(null)
    if (onSquare) return onSquare(sq)
    if (!side) return
    if (queued) setQueued(null)
    if (picked && picked !== sq && tryMove(picked, sq)) return
    if (!owns(sq)) return setPicked(null)
    root.current!.setPointerCapture(e.pointerId)
    setDrag({ sq, x, y, moved: false, wasPicked: picked === sq })
    setPicked(sq)
  }
  const move = (e: PointerEvent) => {
    if (!drag) return
    const { x, y } = locate(e)
    setDrag({ ...drag, x, y, moved: drag.moved || Math.hypot(x - drag.x, y - drag.y) > 0.12 })
  }
  const up = (e: PointerEvent) => {
    const { sq } = locate(e)
    if (e.button === 2 && drawFrom.current) {
      const shape = sq === drawFrom.current ? sq : sq && drawFrom.current + sq
      drawFrom.current = null
      if (shape) setDrawn((d) => (d.includes(shape) ? d.filter((s) => s !== shape) : [...d, shape]))
      return
    }
    if (!drag) return
    setDrag(null)
    if (drag.moved && sq && sq !== drag.sq) {
      if (tryMove(drag.sq, sq)) setPicked(null)
    } else if (!drag.moved && drag.wasPicked) setPicked(null)
  }

  const keys = (e: KeyboardEvent) => {
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]
    if (step) {
      const p = place(cursor ?? 'e2')
      const x = Math.min(7, Math.max(0, p.x + (cursor ? step[0] : 0))), y = Math.min(7, Math.max(0, p.y + (cursor ? step[1] : 0)))
      setCursor(flip ? FILES[7 - x] + (y + 1) : FILES[x] + (8 - y))
    } else if ((e.key === 'Enter' || e.key === ' ') && cursor) {
      if (onSquare) onSquare(cursor)
      else if (!(picked && picked !== cursor && tryMove(picked, cursor))) setPicked(owns(cursor) && picked !== cursor ? cursor : null)
    } else if (e.key === 'Escape') {
      setPicked(null)
      setQueued(null)
      setPromo(null)
      setPending(null)
    } else return
    e.preventDefault()
    e.stopPropagation()
  }

  const dests = new Map(picked && myTurn && prefs.dots && !blind ? legal.filter((m) => m.from === picked).map((m) => [m.to as string, !!m.captured]) : [])
  const shown = pending ?? last
  const allArrows = [
    ...arrows,
    ...drawn.filter((d) => d.length === 4).map((d) => ({ from: d.slice(0, 2), to: d.slice(2), tone: 'user' })),
    ...(queued ? [{ from: queued.slice(0, 2), to: queued.slice(2, 4), tone: 'pre' }] : []),
  ]
  const name = (sq: string) => {
    const p = at.get(sq)
    return p ? `${sq}, ${p.color === 'w' ? 'white' : 'black'} ${blind ? 'piece' : PIECE_NAMES[p.type]}` : sq
  }

  return (
    <div
      ref={root}
      className={`board${side || onSquare ? ' live' : ''}`}
      style={{ '--anim': `${prefs.anim}ms` } as React.CSSProperties}
      role="grid"
      aria-label={label}
      aria-activedescendant={cursor ? `sq-${cursor}` : undefined}
      tabIndex={side || onSquare ? 0 : -1}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={() => setDrag(null)}
      onKeyDown={keys}
      onBlur={() => setCursor(null)}
      onContextMenu={(e) => e.preventDefault()}
    >
      {Array.from({ length: 8 }, (_, r) => (
        <div role="row" className="rank" key={r}>
          {SQUARES.slice((flip ? 7 - r : r) * 8, (flip ? 7 - r : r) * 8 + 8)[flip ? 'reverse' : 'slice']().map((sq, f) => {
            const cls = [
              'sq', isDark(sq) ? 'dark' : 'light',
              shown && (shown.slice(0, 2) === sq || shown.slice(2, 4) === sq) && 'last',
              picked === sq && 'picked', check === sq && 'check', cursor === sq && 'cursor',
              queued && (queued.slice(0, 2) === sq || queued.slice(2, 4) === sq) && 'queued',
              dests.has(sq) && (dests.get(sq) ? 'take' : 'dest'),
              drawn.includes(sq) && 'drawn', marks[sq],
            ]
            return (
              <div role="gridcell" id={cursor === sq ? `sq-${sq}` : undefined} key={sq} className={cls.filter(Boolean).join(' ')} data-sq={sq} aria-label={name(sq)} aria-selected={picked === sq}>
                {prefs.coords && !hideCoords && f === 0 && <i className="rk">{sq[1]}</i>}
                {prefs.coords && !hideCoords && r === 7 && <i className="fl">{sq[0]}</i>}
              </div>
            )
          })}
        </div>
      ))}
      {pieces.map((p) => {
        const held = drag?.moved && drag.sq === p.sq
        const pos = held ? { x: drag.x - 0.5, y: drag.y - 0.5 } : place(pending?.slice(0, 2) === p.sq ? pending.slice(2, 4) : p.sq)
        if (pending && p.sq === pending.slice(2, 4)) return null
        return (
          <div key={p.id} className={`man${held ? ' held' : ''}`} style={{ transform: `translate(${pos.x * 100}%, ${pos.y * 100}%)` }}>
            <Piece type={p.type} color={p.color} set={prefs.pieces} blind={blind} />
          </div>
        )
      })}
      {allArrows.length > 0 && (
        <svg className="arrows" viewBox="0 0 8 8" aria-hidden="true">
          {allArrows.map((a) => {
            const p = place(a.from), q = place(a.to)
            const dx = q.x - p.x, dy = q.y - p.y, len = Math.hypot(dx, dy) || 1
            const ux = dx / len, uy = dy / len, tx = q.x + 0.5 - ux * 0.12, ty = q.y + 0.5 - uy * 0.12
            const bx = tx - ux * 0.42, by = ty - uy * 0.42
            return (
              <g key={a.from + a.to + a.tone} className={`arrow ${a.tone ?? ''}`}>
                <line x1={p.x + 0.5 + ux * 0.3} y1={p.y + 0.5 + uy * 0.3} x2={bx} y2={by} />
                <path d={`M${tx} ${ty}L${bx - uy * 0.24} ${by + ux * 0.24}L${bx + uy * 0.24} ${by - ux * 0.24}Z`} />
              </g>
            )
          })}
        </svg>
      )}
      {promo && (
        <div className="promo" style={{ left: `${place(promo.to).x * 12.5}%`, [place(promo.to).y === 0 ? 'top' : 'bottom']: 0 }} onPointerDown={(e) => e.stopPropagation()}>
          {(['q', 'n', 'r', 'b'] as const).map((t) => (
            <button key={t} aria-label={`Promote to ${PIECE_NAMES[t]}`} autoFocus={t === 'q'} onClick={() => (setPromo(null), send(promo.from + promo.to + t))}>
              <Piece type={t} color={turn} set={prefs.pieces} />
            </button>
          ))}
          <button className="promo-x" aria-label="Cancel" onClick={() => setPromo(null)}>✕</button>
        </div>
      )}
      {pending && (
        <div className="confirm" onPointerDown={(e) => e.stopPropagation()}>
          <button className="btn main" autoFocus onClick={() => (setPending(null), onMove?.(pending))}>Play it</button>
          <button className="btn" onClick={() => setPending(null)}>Take back</button>
        </div>
      )}
    </div>
  )
}
