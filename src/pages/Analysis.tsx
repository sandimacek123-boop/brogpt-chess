import { Chess, type Color, type PieceSymbol } from 'chess.js'
import { useEffect, useMemo, useRef, useState } from 'react'
import { START, fenProblem, type Rule } from '../../shared/game.ts'
import { Board, readFen } from '../board/Board.tsx'
import { Piece } from '../board/pieces.tsx'
import { engine, evalText, type Line } from '../engine.ts'
import { replay } from '../lib.ts'
import { nameOpening, useOpenings } from '../openings.ts'
import { RATINGS, reviewGame, type Rating, type Review } from '../review.ts'
import { moveSound } from '../sound.ts'
import { toast, useData } from '../store.ts'
import { Icon } from '../ui/art.tsx'
import { A, Announcer, Choice, EvalBar, EvalGraph, Modal, MoveInput, MoveList, Switch, copy, useBrowse, useUrl } from '../ui/common.tsx'
import { Setup } from '../ui/Setup.tsx'

interface Loaded {
  start: string
  moves: string[]
  rules?: Rule[]
  white?: string
  black?: string
}

/** Reads a PGN or a FEN. Throws with a message for the visitor. */
function parse(text: string): Loaded {
  const raw = text.trim()
  if (/^[1-8pnbrqkPNBRQK]+(\/[1-8pnbrqkPNBRQK]+){7}/.test(raw)) {
    new Chess(raw)
    return { start: raw, moves: [] }
  }
  const c = new Chess()
  c.loadPgn(raw)
  const moves = c.history({ verbose: true }), h = c.getHeaders()
  if (!moves.length) throw new Error('No moves found in there.')
  const known = (n?: string) => (n && n !== '?' ? n : undefined)
  return { start: moves[0].before, moves: moves.map((m) => m.lan), white: known(h.White), black: known(h.Black) }
}

export default function Analysis() {
  const { searchParams: q } = useUrl()
  const data = useData()
  const [doc, setDoc] = useState<Loaded>(() => {
    const g = data.games.find((x) => x.id === q.get('game'))
    if (g) return { start: g.startFen, moves: g.moves, rules: g.rules, white: g.white, black: g.black }
    const fen = q.get('fen')
    try {
      if (fen) new Chess(fen)
      return { start: fen || START, moves: replay(fen || START, (q.get('moves') ?? '').split('_').filter(Boolean)).slice(1).map((s) => s.uci!) }
    } catch {
      return { start: START, moves: [] }
    }
  })
  const [side, setSide] = useState<{ from: number; moves: string[] } | null>(null)
  const [flip, setFlip] = useState(() => data.games.find((x) => x.id === q.get('game'))?.mine === 'b')
  const [on, setOn] = useState(true)
  const [depth, setDepth] = useState(16)
  const [arrow, setArrow] = useState(true)
  const [lines, setLines] = useState<Line[]>([])
  const [review, setReview] = useState<Review | null>(null)
  const [progress, setProgress] = useState<number | null>(null)
  const [error, setError] = useState('')
  const [text, setText] = useState('')
  const [editing, setEditing] = useState(false)
  const [setup, setSetup] = useState(false)
  const stop = useRef<AbortController | null>(null)
  const openings = useOpenings()

  const main = useMemo(() => replay(doc.start, doc.moves, doc.rules), [doc])
  const steps = useMemo(() => (side ? replay(doc.start, [...doc.moves.slice(0, side.from), ...side.moves]) : main), [main, side])
  const { at, goTo } = useBrowse(steps.length - 1)
  const step = steps[at]
  const over = useMemo(() => new Chess(step.fen).isGameOver(), [step.fen])
  const inMain = !side || at <= side.from

  useEffect(() => goTo(q.get('game') ? 0 : Infinity), [doc])
  useEffect(() => () => stop.current?.abort(), [])
  useEffect(() => {
    setLines([])
    if (!on || over || progress !== null) return
    const run = engine.go(step.fen, { depth, lines: 3 }, setLines)
    run.done.catch((e) => setError(e.message))
    return run.stop
  }, [step.fen, on, depth, over, progress === null])

  const load = (d: Loaded) => {
    stop.current?.abort()
    setProgress(null)
    setReview(null)
    setSide(null)
    setError('')
    setDoc(d)
  }
  const onMove = (uci: string) => {
    moveSound(replay(step.fen, [uci])[1])
    if (steps[at + 1]?.uci === uci) return goTo(at + 1)
    const typed = [...steps.slice(1, at + 1).map((s) => s.uci!), uci]
    // With a finished game loaded, new moves become a side line. On a bare board they just extend it.
    if (review || doc.white || doc.moves.length > at) {
      const from = side && at > side.from ? side.from : at
      setSide({ from, moves: typed.slice(from) })
    } else setDoc({ ...doc, moves: typed })
    setTimeout(() => goTo(Infinity))
  }
  const runReview = async () => {
    setSide(null)
    setProgress(0)
    setError('')
    const ctl = (stop.current = new AbortController())
    try {
      setReview(await reviewGame(main, openings, setProgress, ctl.signal, 13))
    } catch (e) {
      if (!ctl.signal.aborted) setError((e as Error).message)
    }
    if (!ctl.signal.aborted) setProgress(null)
  }

  const shown = lines[0] ?? (inMain ? review?.lines[at]?.[0] : undefined)
  const best = arrow ? (lines[0] ?? (inMain ? review?.lines[at]?.[0] : undefined))?.pv[0] : undefined
  const verdict = inMain && at > 0 ? review?.moves[at - 1] : undefined
  const san = (l: Line) => {
    const c = new Chess(step.fen)
    try {
      return l.pv.slice(0, 8).map((u) => c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }).san).join(' ')
    } catch {
      return l.pv.slice(0, 8).join(' ')
    }
  }
  const link = () => {
    const u = new URL('/analysis', location.origin)
    if (doc.start !== START) u.searchParams.set('fen', doc.start)
    const m = steps.slice(1, at + 1).map((s) => s.uci).join('_')
    if (m) u.searchParams.set('moves', m)
    return u.href
  }
  const opening = nameOpening(openings, steps.slice(0, at + 1).map((s) => s.fen))
  const moments = review?.moves.map((m, i) => ({ ...m, i })).filter((m) => m.rating === 'kiss' || m.rating === 'spill' || m.rating === 'tray') ?? []
  const names = { w: doc.white ?? 'White', b: doc.black ?? 'Black' }

  return (
    <div className="game">
      <div className="stage">
        <div className="withbar">
          <EvalBar line={over && step.check ? { cp: null, mate: step.fen.split(' ')[1] === 'w' ? -1 : 1, pv: [], depth: 0 } : over ? { cp: 0, mate: null, pv: [], depth: 0 } : shown} flip={flip} />
          <Board fen={step.fen} last={step.uci} check={step.check} flip={flip} side={over ? undefined : 'both'} onMove={onMove}
            arrows={best ? [{ from: best.slice(0, 2), to: best.slice(2, 4), tone: 'best' }] : []} label="Analysis board" />
        </div>
        <Announcer step={step} />
        {verdict && <p className="bubble"><em className={`rt ${verdict.rating}`} style={{ margin: 0 }}>{RATINGS[verdict.rating].icon}</em> <b>{step.san}</b>: {RATINGS[verdict.rating].name}. {RATINGS[verdict.rating].blurb}</p>}
        <div className="actions small">
          <button className="btn" onClick={() => setFlip(!flip)}><Icon name="flip" />Flip</button>
          <button className="btn" onClick={() => setEditing(true)}><Icon name="settings" />Edit the board</button>
          <button className="btn" onClick={() => copy(link(), 'Link to this position copied', toast)}><Icon name="share" />Share position</button>
          <button className="btn" onClick={() => copy(step.fen, 'FEN copied', toast)}><Icon name="copy" />FEN</button>
          {!over && <A className="btn" to={`/regulars?fen=${encodeURIComponent(step.fen)}`}><Icon name="bots" />Play it out</A>}
          {!over && <button className="btn" onClick={() => setSetup(true)}><Icon name="floor" />Play it with a friend</button>}
        </div>
      </div>
      <aside className="side">
        <section className="panel">
          <Switch label="Engine" hint={lines[0] ? `Depth ${lines[0].depth}` : over ? 'This position is over' : on ? 'Warming up…' : 'Off'} on={on} onChange={setOn} />
          {on && <>
            <div className="lines">{lines.map((l, i) => <button key={i} onClick={() => l.pv[0] && onMove(l.pv[0])} title="Play this move"><b>{evalText(l)}</b><span>{san(l)}</span></button>)}</div>
            <label className="sliders"><span>Depth <b>{depth}</b></span><input type="range" min="8" max="24" value={depth} onChange={(e) => setDepth(Number(e.target.value))} /></label>
            <Switch label="Show the best move" on={arrow} onChange={setArrow} />
          </>}
          {error && <p className="error" role="alert">{error}</p>}
        </section>
        <section className="panel">
          {(doc.white || opening) && <div className="facts">{doc.white && <span>{names.w} vs {names.b}</span>}{opening && <span className="op" title={opening.name}>{opening.eco} {opening.name}</span>}</div>}
          <MoveList steps={steps} at={at} onGo={goTo} review={side ? null : review} />
          {side && <button className="btn" onClick={() => (setSide(null), setTimeout(() => goTo(side.from)))}><Icon name="back" />Back to the game</button>}
          {!over && <MoveInput fen={step.fen} onMove={onMove} />}
          {doc.moves.length > 0 && progress === null && <button className="btn main" onClick={runReview}>{review ? 'Review again' : 'Review this game'}</button>}
          {progress !== null && <div className="stack" style={{ gap: 6 }}><progress value={progress} /><span className="note">Tasting every move… {Math.round(progress * 100)}%</span></div>}
        </section>
        {review && (
          <section className="panel">
            <h2>Review</h2>
            <EvalGraph review={review} at={inMain ? at : side!.from} onGo={(p) => (setSide(null), setTimeout(() => goTo(p)))} />
            <table className="acc">
              <thead><tr><th scope="col"><span className="sr">Rating</span></th><th scope="col">{names.w}</th><th scope="col">{names.b}</th></tr></thead>
              <tbody>
                <tr className="big"><th scope="row">Accuracy</th><td>{review.accuracy.w}%</td><td>{review.accuracy.b}%</td></tr>
                {(Object.keys(RATINGS) as Rating[]).map((r) => <tr key={r}><th scope="row" title={RATINGS[r].blurb}><em className={`rt ${r}`} style={{ margin: '0 8px 0 0' }}>{RATINGS[r].icon}</em>{RATINGS[r].name}</th><td>{review.counts.w[r]}</td><td>{review.counts.b[r]}</td></tr>)}
              </tbody>
            </table>
            {moments.length > 0 && <><h3>Key moments</h3><div className="row wrap" style={{ gap: 6 }}>{moments.map((m) => <button key={m.i} className="btn" style={{ minHeight: 34, padding: '3px 11px' }} onClick={() => (setSide(null), setTimeout(() => goTo(m.i + 1)))}>{main[m.i + 1].san}<em className={`rt ${m.rating}`} style={{ margin: 0 }}>{RATINGS[m.rating].icon}</em></button>)}</div></>}
          </section>
        )}
        <section className="panel">
          <h2>Load a game or position</h2>
          <textarea rows={3} value={text} onChange={(e) => setText(e.target.value)} placeholder="Paste a PGN or a FEN" aria-label="PGN or FEN" spellCheck={false} />
          <div className="row wrap">
            <button className="btn main" disabled={!text.trim()} onClick={() => {
              try {
                load(parse(text))
                setText('')
              } catch (e) {
                setError(`Couldn’t read that: ${(e as Error).message}`)
              }
            }}>Load</button>
            <button className="btn" onClick={() => load({ start: START, moves: [] })}>Fresh board</button>
          </div>
        </section>
      </aside>
      {editing && <Editor fen={step.fen} flip={flip} onClose={() => setEditing(false)} onUse={(start) => (setEditing(false), load({ start, moves: [] }))} />}
      {setup && <Setup fen={step.fen} onClose={() => setSetup(false)} />}
    </div>
  )
}

function Editor({ fen, flip, onClose, onUse }: { fen: string; flip: boolean; onClose: () => void; onUse: (fen: string) => void }) {
  const { prefs } = useData()
  const [men, setMen] = useState<Record<string, { type: PieceSymbol; color: Color }>>(() => Object.fromEntries(readFen(fen).map((m) => [m.sq, { type: m.type, color: m.color }])))
  const [turn, setTurn] = useState<Color>(fen.split(' ')[1] as Color)
  const [castle, setCastle] = useState(fen.split(' ')[2].replace('-', ''))
  const [brush, setBrush] = useState<string>('wq')
  const rows = Array.from({ length: 8 }, (_, r) => [...'abcdefgh'].map((f) => {
    const m = men[f + (8 - r)]
    return m ? (m.color === 'w' ? m.type.toUpperCase() : m.type) : '1'
  }).join('').replace(/1+/g, (n) => String(n.length)))
  // A castling right only makes sense while the king and that rook are still at home.
  const home = (sq: string, p: string) => men[sq] && men[sq].color + men[sq].type === p
  const allowed = { K: home('e1', 'wk') && home('h1', 'wr'), Q: home('e1', 'wk') && home('a1', 'wr'), k: home('e8', 'bk') && home('h8', 'br'), q: home('e8', 'bk') && home('a8', 'br') }
  const rights = [...'KQkq'].filter((c) => castle.includes(c) && allowed[c as 'K']).join('')
  const out = `${rows.join('/')} ${turn} ${rights || '-'} - 0 1`
  const problem = fenProblem(out)
  return (
    <Modal title="Edit the board" onClose={onClose} wide>
      <div className="palette" role="radiogroup" aria-label="Piece to place">
        {(['w', 'b'] as Color[]).flatMap((c) => (['k', 'q', 'r', 'b', 'n', 'p'] as PieceSymbol[]).map((t) => (
          <button key={c + t} role="radio" aria-checked={brush === c + t} aria-label={`${c === 'w' ? 'White' : 'Black'} ${t}`} className={brush === c + t ? 'on' : ''} onClick={() => setBrush(c + t)}><Piece type={t} color={c} set={prefs.pieces} /></button>
        )))}
        <button role="radio" aria-checked={brush === 'x'} aria-label="Eraser" className={brush === 'x' ? 'on' : ''} onClick={() => setBrush('x')}><Icon name="close" size={30} /></button>
      </div>
      <div style={{ width: 'min(100%, 52dvh)', justifySelf: 'center' }}>
        <Board fen={out} flip={flip} label="Board editor" onSquare={(sq) => setMen((m) => {
          const { [sq]: had, ...rest } = m
          const same = had && had.color + had.type === brush
          return brush === 'x' || same ? rest : { ...rest, [sq]: { color: brush[0] as Color, type: brush[1] as PieceSymbol } }
        })} />
      </div>
      <div className="row wrap">
        <Choice label="Side to move" value={turn} options={[['w', 'White to move'], ['b', 'Black to move']]} onChange={setTurn} />
        <button className="btn" onClick={() => setMen({})}>Clear</button>
        <button className="btn" onClick={() => (setMen(Object.fromEntries(readFen(START).map((m) => [m.sq, m]))), setCastle('KQkq'), setTurn('w'))}>Starting position</button>
      </div>
      <div className="row wrap">{([['K', 'White short'], ['Q', 'White long'], ['k', 'Black short'], ['q', 'Black long']] as const).map(([c, label]) => (
        <label key={c} className="row" style={{ gap: 6 }}><input type="checkbox" disabled={!allowed[c]} checked={rights.includes(c)} onChange={(e) => setCastle((s) => (e.target.checked ? s + c : s.replace(c, '')))} />{label}</label>
      ))}</div>
      {problem && <p className="error" role="alert">{problem}</p>}
      <button className="btn main big" disabled={!!problem} onClick={() => onUse(out)}>Use this position</button>
    </Modal>
  )
}
