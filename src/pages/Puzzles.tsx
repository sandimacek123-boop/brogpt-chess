import { Chess, type Color } from 'chess.js'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Board } from '../board/Board.tsx'
import { eloAfter } from '../bots.ts'
import { clockText, pick, replay, today } from '../lib.ts'
import { moveSound, play } from '../sound.ts'
import { award, getData, markDay, update, useData } from '../store.ts'
import { Icon } from '../ui/art.tsx'
import { A, Announcer, MoveInput, useUrl } from '../ui/common.tsx'

/** [id, fen, moves, rating, themes]. The first move is the opponent's. */
type Puzzle = [string, string, string, number, string]
let loading: Promise<Puzzle[]> | null = null
const load = () => (loading ??= fetch('/data/puzzles.json').then((r) => r.json()).catch((e) => ((loading = null), Promise.reject(e))))

const THEMES: Record<string, string> = {
  mateIn1: 'Mate in 1', mateIn2: 'Mate in 2', mateIn3: 'Mate in 3', fork: 'Fork', pin: 'Pin', skewer: 'Skewer', sacrifice: 'Sacrifice', discoveredAttack: 'Discovered attack',
  deflection: 'Deflection', hangingPiece: 'Hanging piece', backRankMate: 'Back rank', promotion: 'Promotion', trappedPiece: 'Trapped piece', quietMove: 'Quiet move', endgame: 'Endgame', middlegame: 'Middlegame', opening: 'Opening',
}
const RUSH_MS = 180_000

export default function Puzzles() {
  const mode = useUrl().searchParams.get('mode')
  const [all, setAll] = useState<Puzzle[] | null>(null)
  const [error, setError] = useState(false)
  useEffect(() => void load().then(setAll, () => setError(true)), [])
  if (error) return <div className="empty"><p>The puzzle box won’t open. Check your connection and try again.</p></div>
  if (!all) return <div className="empty"><div className="steam" /></div>
  if (mode === 'daily') return <Daily all={all} />
  if (mode === 'solve') return <Endless all={all} />
  if (mode === 'missed') return <Endless all={all} missed />
  if (mode === 'rush' || mode === 'spills') return <Run key={mode} all={all} kind={mode} />
  return <Menu />
}

function Menu() {
  const { puzzle: p } = useData()
  return (
    <div className="stack" style={{ gap: 24 }}>
      <h1>Puzzles</h1>
      <div className="bigstat"><div><b>{p.rating}</b><span>Puzzle rating</span></div><div><b>{p.solved}</b><span>Solved</span></div><div><b>{p.streak}</b><span>In a row</span></div><div><b>{p.best}</b><span>Best run</span></div></div>
      <div className="modes">
        <A to="/puzzles?mode=daily" className="mode"><strong>Daily Special</strong><span>The same puzzle for everyone, fresh every day.</span><em>{p.daily === today() ? 'Solved today' : 'Waiting for you'}</em></A>
        <A to="/puzzles?mode=solve" className="mode"><strong>Solve at your level</strong><span>Rated puzzles that get harder as you do. Pick a theme if you like.</span><em>Rating {p.rating}</em></A>
        <A to="/puzzles?mode=rush" className="mode"><strong>Rush Hour</strong><span>Three minutes, as many as you can. A miss costs ten seconds.</span><em>Best {p.rush}</em></A>
        <A to="/puzzles?mode=spills" className="mode"><strong>Three Spills</strong><span>No clock. Three mistakes and they send you home.</span><em>Best {p.spills}</em></A>
        <A to="/puzzles?mode=missed" className="mode"><strong>Second helping</strong><span>Retry the ones that got you.</span><em>{p.missed.length} waiting</em></A>
      </div>
    </div>
  )
}

/** One puzzle on a board. Reports the first mistake once, and the finish once. */
function Solver({ puzzle, strict, onMiss, onSolved, onHint, children }: { puzzle: Puzzle; strict?: boolean; onMiss: () => void; onSolved: () => void; onHint?: () => void; children: (s: { solved: boolean; wrong: boolean; controls: React.ReactNode }) => React.ReactNode }) {
  const [, fen, line] = puzzle
  const moves = useMemo(() => line.split(' '), [line])
  const [done, setDone] = useState(0)
  const [wrong, setWrong] = useState<string | null>(null)
  const [hint, setHint] = useState(0)
  const missed = useRef(false)
  const steps = useMemo(() => replay(fen, moves), [fen, moves])
  const me: Color = fen.split(' ')[1] === 'w' ? 'b' : 'w'
  const solved = done === moves.length
  const step = steps[done]

  // The opponent's moves play themselves.
  useEffect(() => {
    if (solved || done % 2 === 1) return
    const t = setTimeout(() => (moveSound(steps[done + 1]), setDone(done + 1)), done ? 350 : strict ? 250 : 700)
    return () => clearTimeout(t)
  }, [done])

  const attempt = (uci: string) => {
    const c = new Chess(step.fen)
    c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })
    if (uci === moves[done] || c.isCheckmate()) {
      setWrong(null)
      setHint(0)
      const next = c.isCheckmate() ? moves.length : done + 1
      setDone(next)
      if (next === moves.length) (play('good'), onSolved())
      else moveSound(steps[next])
      return
    }
    play('bad')
    setWrong(uci)
    if (!missed.current) (missed.current = true), onMiss()
    setTimeout(() => setWrong(null), 700)
  }
  const reveal = () => {
    if (!missed.current) (missed.current = true), onMiss()
    let i = done
    const next = () => {
      if (++i > moves.length) return
      moveSound(steps[i])
      setDone(i)
      setTimeout(next, 800)
    }
    next()
  }
  const target = moves[done]
  const controls = !solved && !strict && (
    <div className="actions">
      <button className="btn" disabled={done % 2 === 0 || hint === 2} onClick={() => (setHint(hint + 1), onHint?.())}><Icon name="hint" />{hint ? 'Show the arrow' : 'Hint'}</button>
      <button className="btn" onClick={reveal}>Show solution</button>
    </div>
  )
  return (
    <div className="game">
      <div className="lamp" />
      <div className="stage">
        <div className="tabletop slim">
          <Board fen={step.fen} last={step.uci} check={step.check} flip={me === 'b'} side={solved || wrong ? undefined : me} onMove={attempt}
            marks={{ ...(wrong && { [wrong.slice(2, 4)]: 'wrong' }), ...(hint && done % 2 === 1 && { [target.slice(0, 2)]: 'target' }) }}
            arrows={hint === 2 && done % 2 === 1 ? [{ from: target.slice(0, 2), to: target.slice(2, 4), tone: 'hint' }] : []} label={`Puzzle, you play ${me === 'w' ? 'white' : 'black'}`} />
        </div>
        <Announcer step={step} text={solved ? 'Solved' : wrong ? 'Not that one' : ''} />
        {!solved && done % 2 === 1 && <MoveInput fen={step.fen} onMove={attempt} />}
      </div>
      <aside className="side">{children({ solved, wrong: !!wrong || missed.current, controls })}</aside>
    </div>
  )
}

const sideText = (p: Puzzle) => `${p[1].split(' ')[1] === 'w' ? 'Black' : 'White'} to move`

function finish(clean: boolean) {
  update((d) => {
    d.puzzle.solved++
    d.puzzle.streak = clean ? d.puzzle.streak + 1 : 0
    d.puzzle.best = Math.max(d.puzzle.best, d.puzzle.streak)
  })
  markDay()
  const { solved, streak } = getData().puzzle
  if (solved >= 10) award('puzzle10')
  if (solved >= 100) award('puzzle100')
  if (streak >= 10) award('streak10')
}

function Daily({ all }: { all: Puzzle[] }) {
  const data = useData()
  // Same puzzle for everyone: the date picks it, from the middle of the difficulty range.
  const pool = useMemo(() => all.filter((p) => p[3] > 1100 && p[3] < 1900), [all])
  const day = Math.floor(Date.parse(today()) / 86_400_000)
  const p = pool[(day * 137) % pool.length]
  const clean = useRef(true)
  return (
    <Solver puzzle={p} onMiss={() => void (clean.current = false)} onHint={() => void (clean.current = false)} onSolved={() => {
      if (getData().puzzle.daily === today()) return
      finish(clean.current)
      update((d) => void (d.puzzle.daily = today()))
      award('daily')
    }}>
      {({ solved, wrong, controls }) => (
        <section className="panel">
          <h1 style={{ fontSize: '2rem' }}>Daily Special</h1>
          <p>{new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}. {sideText(p)}.</p>
          {solved ? <><p className="verdict good">Solved.</p><p>That one is rated {p[3]}. {data.days.run > 1 && `You’re on a ${data.days.run}-day run.`} A new one lands tomorrow.</p><A to="/puzzles?mode=solve" className="btn main">Keep solving</A></> : wrong ? <p className="verdict bad">Not that one. Try again.</p> : <p>Find the best move.</p>}
          {controls}
        </section>
      )}
    </Solver>
  )
}

function Endless({ all, missed }: { all: Puzzle[]; missed?: boolean }) {
  const data = useData()
  const [theme, setTheme] = useState('')
  const [helped, setHelped] = useState(false)
  const [change, setChange] = useState<number | null>(null)
  const [round, setRound] = useState(0)
  const p = useMemo(() => {
    const d = getData().puzzle
    if (missed) return all.find((x) => d.missed.includes(x[0])) ?? null
    const themed = all.filter((x) => !theme || x[4].split(' ').includes(theme))
    const fresh = themed.filter((x) => !d.seen.includes(x[0]))
    const pool = [...(fresh.length ? fresh : themed)].sort((a, b) => Math.abs(a[3] - d.rating) - Math.abs(b[3] - d.rating))
    return pick(pool.slice(0, 12))
  }, [round, theme, missed])
  const settled = useRef(false)

  if (!p) return <div className="empty"><h1>Clean plate</h1><p>Nothing left to retry. Puzzles you miss will wait for you here.</p><A to="/puzzles?mode=solve" className="btn main">Solve some new ones</A></div>
  const settle = (points: 0 | 1) => {
    if (settled.current) return
    settled.current = true
    const before = data.puzzle.rating
    update((d) => {
      d.puzzle.seen = [...d.puzzle.seen.slice(-1500), p[0]]
      if (!missed && !(points && helped)) d.puzzle.rating = eloAfter(before, p[3], points, 24)
      if (!points) {
        d.puzzle.streak = 0
        if (!d.puzzle.missed.includes(p[0])) d.puzzle.missed.push(p[0])
      }
    })
    setChange(getData().puzzle.rating - before)
  }
  const next = () => {
    settled.current = false
    setHelped(false)
    setChange(null)
    setRound(round + 1)
  }
  return (
    <Solver key={p[0] + round} puzzle={p} onHint={() => setHelped(true)} onMiss={() => settle(0)} onSolved={() => {
      const clean = !settled.current
      settle(1)
      finish(clean && !helped)
      if (missed && clean) update((d) => void (d.puzzle.missed = d.puzzle.missed.filter((id) => id !== p[0])))
    }}>
      {({ solved, wrong, controls }) => (
        <>
          <section className="panel">
            <div className="bigstat"><div><b>{data.puzzle.rating}{change !== null && change !== 0 && <small style={{ fontSize: '1rem' }}> {change > 0 ? '+' : ''}{change}</small>}</b><span>Puzzle rating</span></div><div><b>{data.puzzle.streak}</b><span>In a row</span></div></div>
            <p>{sideText(p)}.</p>
            {solved ? <><p className="verdict good">{wrong ? 'Got there.' : 'Chef’s kiss.'}</p><p>Rated {p[3]}. {p[4].split(' ').map((t) => THEMES[t]).filter(Boolean).join(', ')}.</p><button className="btn main big" autoFocus onClick={next}>Next puzzle</button></>
              : wrong ? <p className="verdict bad">Not that one. Try again.</p> : <p>Find the best move.</p>}
            {controls}
            {!solved && wrong && <button className="link" onClick={next}>Skip it</button>}
            {solved && <A to={`/analysis?fen=${encodeURIComponent(p[1])}&moves=${p[2].replaceAll(' ', '_')}`} className="link">Look at it in analysis</A>}
          </section>
          {!missed && (
            <section className="panel"><label>Theme<select value={theme} onChange={(e) => (setTheme(e.target.value), next())}><option value="">Everything</option>{Object.entries(THEMES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label></section>
          )}
        </>
      )}
    </Solver>
  )
}

function Run({ all, kind }: { all: Puzzle[]; kind: 'rush' | 'spills' }) {
  const data = useData()
  const best = data.puzzle[kind]
  const [state, setState] = useState<'ready' | 'on' | 'over'>('ready')
  const [score, setScore] = useState(0)
  const [spills, setSpills] = useState(0)
  const [n, setN] = useState(0)
  const [ends, setEnds] = useState(0)
  const [, tick] = useState(0)
  // Climbs through the ratings: easy ones first, ten points harder each time.
  const list = useMemo(() => {
    const sorted = [...all].sort((a, b) => a[3] - b[3])
    return Array.from({ length: 120 }, (_, i) => sorted[Math.min(sorted.length - 1, i * 16 + Math.floor(Math.random() * 16))])
  }, [state === 'ready'])
  const left = ends - Date.now()

  const over = (final: number) => {
    setState('over')
    play(final > best ? 'win' : 'draw')
    update((d) => void (d.puzzle[kind] = Math.max(d.puzzle[kind], final)))
    if (kind === 'rush' && final >= 15) award('rush15')
    markDay()
  }
  useEffect(() => {
    if (state !== 'on' || kind !== 'rush') return
    const t = setInterval(() => (Date.now() >= ends ? over(score) : tick((x) => x + 1)), 100)
    return () => clearInterval(t)
  }, [state, ends, score])

  const start = () => {
    setScore(0)
    setSpills(0)
    setN(0)
    setEnds(Date.now() + RUSH_MS)
    setState('on')
  }
  const name = kind === 'rush' ? 'Rush Hour' : 'Three Spills'
  if (state !== 'on') return (
    <div className="empty">
      <h1>{state === 'over' ? `${score} solved` : name}</h1>
      <p>{state === 'over' ? (score >= best && score > 0 ? 'That’s your best yet.' : `Your best is ${best}.`) : kind === 'rush' ? 'Three minutes on the clock. They start easy and get mean. A miss costs ten seconds.' : 'No clock, but the third mistake ends it.'}</p>
      <div className="row"><button className="btn main big" onClick={start}>{state === 'over' ? 'Go again' : 'Start'}</button><A to="/puzzles" className="btn big">All puzzles</A></div>
    </div>
  )
  return (
    <Solver key={n} strict puzzle={list[n % list.length]} onSolved={() => (setScore(score + 1), update((d) => void d.puzzle.solved++), setTimeout(() => setN((x) => x + 1), 250))} onMiss={() => {
      if (kind === 'rush') setEnds((e) => e - 10_000)
      else if (spills === 2) return setSpills(3), over(score)
      setSpills(spills + 1)
      setTimeout(() => setN((x) => x + 1), 500)
    }}>
      {() => (
        <section className="panel">
          <h2 className="title" style={{ margin: 0 }}>{name}</h2>
          <div className="bigstat"><div><b>{score}</b><span>Solved</span></div><div><b>{best}</b><span>Best</span></div>{kind === 'rush' && <time className={`clock running${left < 20_000 ? ' low' : ''}`}>{clockText(left)}</time>}</div>
          {kind === 'spills' && <div className="strikes" role="img" aria-label={`${spills} of 3 spills`}>{[0, 1, 2].map((i) => <i key={i} className={i < spills ? 'hit' : ''} />)}</div>}
          <p>{sideText(list[n % list.length])}.</p>
          <button className="btn" onClick={() => over(score)}>Stop here</button>
        </section>
      )}
    </Solver>
  )
}
