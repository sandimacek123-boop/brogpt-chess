import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { Chess, type Color } from 'chess.js'
import type { Rule } from '../../shared/game.ts'
import { RULES } from '../../shared/game.ts'
import { Piece } from '../board/pieces.tsx'
import { evalText, winChance, type Line } from '../engine.ts'
import { clockText, type Step, type Taken } from '../lib.ts'
import { RATINGS, type MoveReview, type Review } from '../review.ts'
import { play } from '../sound.ts'
import { onToast, useData } from '../store.ts'
import { Icon } from './art.tsx'

const subscribe = (l: () => void) => (addEventListener('popstate', l), () => removeEventListener('popstate', l))
export const useUrl = () => new URL(useSyncExternalStore(subscribe, () => location.href))
export function go(to: string, replace = false) {
  history[replace ? 'replaceState' : 'pushState'](null, '', to)
  dispatchEvent(new PopStateEvent('popstate'))
  if (!replace) scrollTo(0, 0)
}
export function A({ to, children, ...rest }: { to: string; children: ReactNode } & React.AnchorHTMLAttributes<HTMLAnchorElement>) {
  return (
    <a href={to} {...rest} onClick={(e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return
      e.preventDefault()
      rest.onClick?.(e)
      go(to)
    }}>{children}</a>
  )
}

export function Toasts() {
  const [list, set] = useState<{ id: number; text: string }[]>([])
  useEffect(() => onToast((text) => {
    const id = Math.random()
    set((l) => [...l.slice(-2), { id, text }])
    setTimeout(() => set((l) => l.filter((t) => t.id !== id)), 4200)
  }), [])
  return <div className="toasts" role="status">{list.map((t) => <div key={t.id} className="toast">{t.text}</div>)}</div>
}

/** A native dialog, so focus trapping and Escape come for free. */
export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => ref.current?.showModal(), [])
  return (
    <dialog ref={ref} className={`modal${wide ? ' wide' : ''}`} aria-label={title} onClose={onClose} onClick={(e) => e.target === ref.current && ref.current.close()}>
      <header><h2>{title}</h2><button className="iconbtn" aria-label="Close" onClick={() => ref.current?.close()}><Icon name="close" /></button></header>
      <div className="modal-body">{children}</div>
    </dialog>
  )
}

export const Choice = <T extends string | number | boolean>({ label, value, options, onChange }: { label: string; value: T; options: [T, ReactNode][]; onChange: (v: T) => void }) => (
  <div className="choice" role="radiogroup" aria-label={label}>
    {options.map(([v, text]) => (
      <button key={String(v)} role="radio" aria-checked={v === value} className={v === value ? 'on' : ''} onClick={() => onChange(v)}>{text}</button>
    ))}
  </div>
)
export const Switch = ({ label, hint, on, onChange }: { label: string; hint?: string; on: boolean; onChange: (on: boolean) => void }) => (
  <label className="switch"><span>{label}{hint && <small>{hint}</small>}</span><input type="checkbox" role="switch" checked={on} onChange={(e) => onChange(e.target.checked)} /></label>
)

export const RuleTags = ({ rules }: { rules: Rule[] }) => <>{rules.map((r) => <span key={r} className="tag" title={RULES[r].blurb}>{RULES[r].name}</span>)}</>

/** Milliseconds left, ticking on screen. `left` works out the time from a timestamp. */
export function Clock({ left, running, mine }: { left: () => number; running: boolean; mine?: boolean }) {
  const [, tick] = useState(0)
  const warned = useRef(Infinity)
  const ms = left()
  const seconds = Math.ceil(ms / 1000)
  useEffect(() => {
    if (!running) return
    const t = setInterval(() => tick((n) => n + 1), 100)
    return () => clearInterval(t)
  }, [running])
  useEffect(() => {
    if (running && mine && seconds <= 10 && seconds > 0 && seconds < warned.current) play('tick')
    warned.current = seconds
  }, [seconds, running, mine])
  return <time className={`clock${running ? ' running' : ''}${ms < 20_000 ? ' low' : ''}`} role="timer">{clockText(ms)}</time>
}

/** The light over the board: warmer and tighter as the time left runs down. */
export function Lamp({ left, base }: { left: () => number; base: number | null }) {
  const [, tick] = useState(0)
  useEffect(() => {
    if (!base) return
    const t = setInterval(() => tick((n) => n + 1), 500)
    return () => clearInterval(t)
  }, [base])
  const heat = base ? 1 - Math.min(1, left() / Math.min(60_000, base * 400)) : 0
  return <div className="lamp" style={{ '--heat': heat.toFixed(2) } as React.CSSProperties} />
}

export function Plate({ face, name, sub, color, active, lost, lead, clock, badge, away }: {
  face: ReactNode; name: string; sub?: ReactNode; color: Color; active?: boolean; lost: Taken[]; lead: number; clock?: ReactNode; badge?: ReactNode; away?: boolean
}) {
  const { prefs } = useData()
  return (
    <div className={`plate${active ? ' active' : ''}`}>
      <span className={`face${away ? ' away' : ''}`}>{face}</span>
      <div className="who">
        <strong>{name}{badge}</strong>
        <div className="taken" aria-label={lost.length ? `Has taken ${lost.length} pieces` : undefined}>
          {lost.map((t, i) => <Piece key={i} type={t} color={color === 'w' ? 'b' : 'w'} set={prefs.pieces} />)}
          {lead > 0 && <b>+{lead}</b>}
          {!lost.length && lead <= 0 && sub}
        </div>
      </div>
      {clock}
    </div>
  )
}

export function MoveList({ steps, at, onGo, review }: { steps: Step[]; at: number; onGo: (ply: number) => void; review?: Review | null }) {
  const box = useRef<HTMLOListElement>(null)
  useEffect(() => {
    const el = box.current?.querySelector<HTMLElement>('.on')
    if (el && box.current) box.current.scrollTop = el.offsetTop - box.current.clientHeight / 2
  }, [at, steps.length])
  const [, turn, , , , full] = steps[0].fen.split(' ')
  const offset = turn === 'b' ? 1 : 0
  const cell = (ply: number) => {
    const s = steps[ply]
    if (!s) return <span />
    const r = review?.moves[ply - 1]
    return (
      <button className={`mv${at === ply ? ' on' : ''}`} aria-current={at === ply || undefined} onClick={() => onGo(ply)}>
        {s.san}{r && r.rating !== 'clean' && <em className={`rt ${r.rating}`} title={RATINGS[r.rating].name}>{RATINGS[r.rating].icon}</em>}
      </button>
    )
  }
  const rows = Math.ceil((steps.length - 1 + offset) / 2)
  return (
    <div className="moves">
      <ol ref={box}>
        {rows === 0 && <li className="none">No moves yet.</li>}
        {Array.from({ length: rows }, (_, i) => (
          <li key={i}>
            <span className="num">{Number(full) + i}</span>
            {i === 0 && offset ? <span className="mv">…</span> : cell(i * 2 + 1 - offset)}
            {cell(i * 2 + 2 - offset)}
          </li>
        ))}
      </ol>
      <div className="stepper">
        {([['first', 'First move', 0], ['prev', 'Back one move', Math.max(0, at - 1)], ['next', 'Forward one move', Math.min(steps.length - 1, at + 1)], ['last', 'Latest move', steps.length - 1]] as const).map(([icon, label, ply]) => (
          <button key={icon} className="iconbtn" aria-label={label} title={label} disabled={ply === at} onClick={() => onGo(ply)}><Icon name={icon} /></button>
        ))}
      </div>
    </div>
  )
}

/** Browse a game with the arrow keys. `ply` null follows the live position. */
export function useBrowse(last: number) {
  const [ply, setPly] = useState<number | null>(null)
  const at = Math.min(ply ?? last, last)
  const goTo = (p: number) => setPly(p >= last ? null : Math.max(0, p))
  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement
      if (el.closest('input, textarea, select, dialog, [role=grid], [role=radiogroup]')) return
      const to = { ArrowLeft: at - 1, ArrowRight: at + 1, ArrowUp: 0, ArrowDown: last }[e.key]
      if (to === undefined) return
      e.preventDefault()
      goTo(to)
    }
    addEventListener('keydown', keys)
    return () => removeEventListener('keydown', keys)
  })
  return { at, goTo, live: at === last }
}

/** Type moves like "Nf3" or "g1f3". */
export function MoveInput({ fen, onMove }: { fen: string; onMove: (uci: string) => void }) {
  const [text, setText] = useState('')
  const [bad, setBad] = useState(false)
  return (
    <form className="typed" onSubmit={(e) => {
      e.preventDefault()
      const raw = text.trim()
      if (!raw) return
      const c = new Chess(fen)
      try {
        const m = /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(raw) ? c.move({ from: raw.slice(0, 2), to: raw.slice(2, 4), promotion: raw[4] ?? 'q' }) : c.move(raw)
        setText('')
        onMove(m.lan)
      } catch {
        setBad(true)
      }
    }}>
      <input value={text} onChange={(e) => (setText(e.target.value), setBad(false))} aria-label="Type a move" aria-invalid={bad} placeholder="Type a move, like Nf3" autoComplete="off" spellCheck={false} />
      {bad && <span role="alert">Not a legal move here.</span>}
    </form>
  )
}

/** Reads each move out for screen readers. */
export const Announcer = ({ step, text }: { step: Step; text?: string }) => (
  <div className="sr" aria-live="polite">
    {step.san && `${step.fen.split(' ')[1] === 'b' ? 'White' : 'Black'} played ${step.san.replace('x', ' takes ').replace(/[+#]/, '').replace('O-O-O', 'castles long').replace('O-O', 'castles short')}${step.check ? ', check' : ''}. `}{text}
  </div>
)

export function EvalBar({ line, flip }: { line: Line | undefined; flip: boolean }) {
  const white = winChance(line)
  return (
    <div className={`evalbar${flip ? ' flip' : ''}`} role="img" aria-label={`Evaluation ${evalText(line)}`}>
      <i style={{ height: `${white}%` }} />
      <span className={white >= 50 ? 'lo' : 'hi'}>{evalText(line)}</span>
    </div>
  )
}

export function EvalGraph({ review, at, onGo }: { review: Review; at: number; onGo: (ply: number) => void }) {
  const W = 600, H = 120, n = Math.max(1, review.lines.length - 1)
  const x = (i: number) => (i / n) * W
  const y = (i: number) => H - (winChance(review.lines[i][0]) / 100) * H
  const [hover, setHover] = useState<number | null>(null)
  const plyAt = (e: React.PointerEvent) => {
    const r = e.currentTarget.getBoundingClientRect()
    return Math.min(n, Math.max(0, Math.round(((e.clientX - r.left) / r.width) * n)))
  }
  const path = useMemo(() => review.lines.map((_, i) => `${x(i).toFixed(1)},${y(i).toFixed(1)}`).join('L'), [review])
  const mark = (m: MoveReview, i: number) => (m.rating === 'tray' || m.rating === 'spill' || m.rating === 'kiss') && <circle key={i} className={`dot ${m.rating}`} cx={x(i + 1)} cy={y(i + 1)} r="5" />
  const show = hover ?? at
  return (
    <figure className="graph">
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label="White's winning chances through the game. Click to jump to a move."
        onPointerMove={(e) => setHover(plyAt(e))} onPointerLeave={() => setHover(null)} onClick={(e) => onGo(plyAt(e as any))}>
        <path className="area" d={`M0,${H}L${path}L${W},${H}Z`} />
        <line className="mid" x1="0" x2={W} y1={H / 2} y2={H / 2} />
        <path className="curve" d={`M${path}`} />
        {review.moves.map(mark)}
        <line className="now" x1={x(show)} x2={x(show)} y1="0" y2={H} />
      </svg>
      <figcaption>{show === 0 ? 'Start' : `Move ${Math.ceil(show / 2)}`} · {evalText(review.lines[show]?.[0])}{show > 0 && ` · ${RATINGS[review.moves[show - 1].rating].name}`}</figcaption>
    </figure>
  )
}

export async function copy(text: string, note: string, toast: (t: string) => void) {
  try {
    await navigator.clipboard.writeText(text)
    toast(note)
  } catch {
    prompt('Copy this:', text)
  }
}
