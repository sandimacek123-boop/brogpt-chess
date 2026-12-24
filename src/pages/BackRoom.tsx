import { Chess, type Color } from 'chess.js'
import { useEffect, useMemo, useState } from 'react'
import { START } from '../../shared/game.ts'
import { Board } from '../board/Board.tsx'
import { engine } from '../engine.ts'
import { ENDGAMES, LESSONS, SPECIALS, fewest, reach } from '../lessons.ts'
import { pick, replay } from '../lib.ts'
import { continuations, nameOpening, useOpenings, type Opening } from '../openings.ts'
import { moveSound, play } from '../sound.ts'
import { award, getData, markDay, update, useData } from '../store.ts'
import { Piece } from '../board/pieces.tsx'
import { Icon } from '../ui/art.tsx'
import { A, Announcer, Choice, MoveInput, MoveList, useBrowse, useUrl } from '../ui/common.tsx'

const learned = (id: string) => {
  update((d) => void (d.lessons.includes(id) || d.lessons.push(id)))
  markDay()
}

export default function BackRoom() {
  const { searchParams: q } = useUrl()
  const id = q.get('id') ?? ''
  switch (q.get('do')) {
    case 'piece': return <PieceLesson key={id} id={id} />
    case 'special': return <Special key={id} id={id} />
    case 'endgame': return <Endgame key={id} id={id} />
    case 'explore': return <Explorer />
    case 'train': return <Trainer />
    case 'squares': return <Squares />
    case 'knight': return <KnightRun />
    default: return <Menu />
  }
}

const Tick = ({ on }: { on: boolean }) => (on ? <em>Done</em> : null)

function Menu() {
  const { lessons, trainers, prefs } = useData()
  return (
    <div className="stack" style={{ gap: 30 }}>
      <div><h1>The back room</h1><p className="lead">Quiet, warm, and nobody minds if you mess up.</p></div>
      <section><h2 className="title">How the pieces move</h2><div className="modes">
        {LESSONS.map((l) => <A key={l.id} to={`/back-room?do=piece&id=${l.id}`} className="mode"><span style={{ width: 56 }}><Piece type={l.piece} color="w" set={prefs.pieces} /></span><strong>{l.name}</strong><span>{l.tip}</span><Tick on={lessons.includes(l.id)} /></A>)}
        {SPECIALS.map((s) => <A key={s.id} to={`/back-room?do=special&id=${s.id}`} className="mode"><strong>{s.name}</strong><span>{s.tip.split('. ')[0].replace(/\.$/, '')}.</span><Tick on={lessons.includes(s.id)} /></A>)}
      </div></section>
      <section><h2 className="title">Endgames</h2><div className="modes">
        {ENDGAMES.map((e) => <A key={e.id} to={`/back-room?do=endgame&id=${e.id}`} className="mode"><strong>{e.name}</strong><span>{e.goal === 'win' ? 'Win it' : 'Hold the draw'} against the engine.</span><Tick on={lessons.includes(`end-${e.id}`)} /></A>)}
      </div></section>
      <section><h2 className="title">Openings and drills</h2><div className="modes">
        <A to="/back-room?do=explore" className="mode"><strong>Opening explorer</strong><span>Walk through 3,865 named lines, one move at a time.</span></A>
        <A to="/back-room?do=train" className="mode"><strong>Opening trainer</strong><span>Watch a line once, then play it from memory.</span></A>
        <A to="/back-room?do=squares" className="mode"><strong>Name that square</strong><span>Thirty seconds to find as many squares as you can.</span><em>Best {trainers.coords}</em></A>
        <A to="/back-room?do=knight" className="mode"><strong>The knight’s errand</strong><span>Pick up every bean in as few jumps as possible.</span><em>Best run {trainers.knight}</em></A>
      </div></section>
    </div>
  )
}

const Desk = ({ board, children }: { board: React.ReactNode; children: React.ReactNode }) => (
  <div className="game"><div className="lamp" /><div className="stage"><div className="tabletop slim">{board}</div></div>
    <aside className="side"><A to="/back-room" className="btn" style={{ justifySelf: 'start' }}><Icon name="prev" />Back room</A>{children}</aside></div>
)

/** A position with a single piece on it. */
const lone = (type: string, sq: string) => {
  const row = 8 - Number(sq[1]), f = 'abcdefgh'.indexOf(sq[0])
  const line = (f ? String(f) : '') + type.toUpperCase() + (f < 7 ? String(7 - f) : '')
  return `${Array.from({ length: 8 }, (_, r) => (r === row ? line : '8')).join('/')} w - - 0 1`
}

/** Shared bean-collecting board for the lessons and the knight game. */
function Beans({ type, start, beans, walls = [], onDone }: { type: 'p' | 'n' | 'b' | 'r' | 'q' | 'k'; start: string; beans: string[]; walls?: string[]; onDone: (moves: number) => void }) {
  const [sq, setSq] = useState(start)
  const [left, setLeft] = useState(beans)
  const [n, setN] = useState(0)
  const [last, setLast] = useState<string | null>(null)
  const can = reach(type, sq, left, walls)
  const stuck = left.length > 0 && fewest(type, sq, left, walls) === null
  const reset = () => (setSq(start), setLeft(beans), setN(0), setLast(null))
  const marks: Record<string, string> = Object.fromEntries([...can.map((s) => [s, 'dest']), ...walls.map((s) => [s, 'wallsq']), ...left.map((s) => [s, can.includes(s) ? 'bean dest' : 'bean'])])
  return (
    <>
      <Board fen={lone(type, sq)} last={last} marks={left.length ? marks : {}} label={`Tap a square to move. Beans on ${left.join(', ')}`} onSquare={(to) => {
        if (!left.length || !can.includes(to)) return
        const rest = left.filter((b) => b !== to)
        play(rest.length < left.length ? 'good' : 'move')
        setLast(sq + to)
        setSq(to)
        setLeft(rest)
        setN(n + 1)
        if (!rest.length) onDone(n + 1)
      }} />
      <p className="note" style={{ marginTop: 10 }} aria-live="polite">{stuck ? <>No way to reach the rest from here. <button className="link" onClick={reset}>Start over</button></> : <>{n} {n === 1 ? 'move' : 'moves'} so far {n > 0 && left.length > 0 && <button className="link" onClick={reset}>Start over</button>}</>}</p>
    </>
  )
}

function PieceLesson({ id }: { id: string }) {
  const lesson = LESSONS.find((l) => l.id === id) ?? LESSONS[0]
  const [level, setLevel] = useState(0)
  const [took, setTook] = useState<number | null>(null)
  const [tries, setTries] = useState(0)
  const v = lesson.levels[level], par = fewest(lesson.piece, v.start, v.beans, v.walls)!
  const last = level === lesson.levels.length - 1
  const nextLesson = LESSONS[LESSONS.indexOf(lesson) + 1]
  const done = (n: number) => {
    setTook(n)
    if (!last) return
    learned(lesson.id)
    play('win')
    if (LESSONS.every((l) => getData().lessons.includes(l.id))) award('school')
  }
  return (
    <Desk board={<Beans key={`${level}-${tries}`} type={lesson.piece} {...v} onDone={done} />}>
      <section className="panel">
        <h1 style={{ fontSize: '2rem' }}>{lesson.name}</h1>
        <p>{lesson.tip}</p>
        <p>Level {level + 1} of {lesson.levels.length}. Pick up every coffee bean. It can be done in {par}.</p>
        {took !== null && <><p className="verdict good">{took === par ? 'Perfect.' : `Done in ${took}.`}</p>
          <div className="row wrap">{!last ? <button className="btn main" autoFocus onClick={() => (setTook(null), setLevel(level + 1))}>Next level</button> : nextLesson ? <A to={`/back-room?do=piece&id=${nextLesson.id}`} className="btn main">{nextLesson.name}</A> : <A to="/back-room?do=special&id=castle" className="btn main">Special moves</A>}
            {took > par && <button className="btn" onClick={() => (setTook(null), setTries(tries + 1))}>Try for {par}</button>}</div></>}
      </section>
    </Desk>
  )
}

function Special({ id }: { id: string }) {
  const s = SPECIALS.find((x) => x.id === id) ?? SPECIALS[0]
  const next = SPECIALS[SPECIALS.indexOf(s) + 1]
  const [moved, setMoved] = useState<string | null>(null)
  const [wrong, setWrong] = useState(false)
  const steps = useMemo(() => replay(s.fen, moved ? [moved] : []), [s, moved])
  const step = steps.at(-1)!
  const attempt = (uci: string) => {
    if (!s.answers.includes(uci)) return play('bad'), setWrong(true)
    setWrong(false)
    setMoved(uci)
    play('good')
    learned(s.id)
  }
  return (
    <Desk board={<Board fen={step.fen} last={step.uci} check={step.check} side={moved ? undefined : 'w'} onMove={attempt} label={s.name} />}>
      <section className="panel">
        <h1 style={{ fontSize: '2rem' }}>{s.name}</h1>
        <p>{s.tip}</p>
        {moved ? <><p className="verdict good">That’s the one.</p>{next ? <A to={`/back-room?do=special&id=${next.id}`} className="btn main">{next.name}</A> : <A to="/regulars" className="btn main">You’re ready. Play a regular</A>}</> : <>{wrong && <p className="verdict bad">Not that move. Have another look.</p>}<MoveInput fen={step.fen} onMove={attempt} /></>}
      </section>
    </Desk>
  )
}

function Endgame({ id }: { id: string }) {
  const e = ENDGAMES.find((x) => x.id === id) ?? ENDGAMES[0]
  const me = e.fen.split(' ')[1] as Color
  const [moves, setMoves] = useState<string[]>([])
  const [error, setError] = useState('')
  const steps = useMemo(() => replay(e.fen, moves), [moves])
  const { at, goTo, live } = useBrowse(steps.length - 1)
  const end = steps.at(-1)!, step = steps[at]
  const mine = Math.ceil(moves.length / 2)
  // Holding for 25 moves counts: by then the technique has worked.
  const over = useMemo(() => {
    const c = new Chess(e.fen)
    for (const m of moves) c.move({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4] })
    if (c.isCheckmate()) return c.turn() === me ? 'lost' : 'won'
    if (c.isDraw() || c.isStalemate()) return 'drawn'
    return e.goal === 'draw' && mine >= 25 ? 'drawn' : null
  }, [moves])
  const good = over && (over === 'won' || (over === 'drawn' && e.goal === 'draw'))
  useEffect(() => {
    goTo(Infinity)
    if (moves.length) moveSound(end)
    if (over) {
      play(good ? 'win' : 'lose')
      if (good) learned(`end-${e.id}`)
      return
    }
    if (end.fen.split(' ')[1] === me) return
    let off = false
    engine.go(end.fen, { movetime: 400 }).done.then(({ best }) => off || !best || setTimeout(() => off || setMoves((m) => [...m, best]), 250), (x) => off || setError(x.message))
    return () => void (off = true)
  }, [moves])
  return (
    <Desk board={<Board fen={step.fen} last={step.uci} check={step.check} flip={me === 'b'} side={over || !live ? undefined : me} onMove={(m) => setMoves([...moves, m])} premove label={e.name} />}>
      <section className="panel">
        <h1 style={{ fontSize: '2rem' }}>{e.name}</h1>
        <p><b>{e.goal === 'win' ? 'Checkmate the engine.' : 'Don’t lose. A draw is a win here.'}</b> {e.tip}</p>
        {over && <p className={`verdict ${good ? 'good' : 'bad'}`}>{good ? (e.goal === 'win' ? `Mate in ${mine}.` : 'Held it.') : over === 'drawn' ? 'It slipped into a draw.' : 'The pawn got through.'}</p>}
        {error && <p className="error" role="alert">{error}</p>}
        <MoveList steps={steps} at={at} onGo={goTo} />
        <Announcer step={end} text={over ?? ''} />
        <div className="actions"><button className="btn" disabled={moves.length < 2 || end.fen.split(' ')[1] !== me} onClick={() => setMoves(moves.slice(0, -2))}><Icon name="back" />Takeback</button><button className="btn" onClick={() => setMoves([])}>Start over</button></div>
      </section>
    </Desk>
  )
}

function Explorer() {
  const list = useOpenings()
  const [moves, setMoves] = useState<string[]>([])
  const [flip, setFlip] = useState(false)
  const steps = useMemo(() => replay(START, moves), [moves])
  const { at, goTo } = useBrowse(steps.length - 1)
  useEffect(() => goTo(Infinity), [moves])
  const sans = steps.slice(1, at + 1).map((s) => s.san!)
  const next = list ? continuations(list, sans) : []
  const here = nameOpening(list, steps.slice(0, at + 1).map((s) => s.fen))
  const add = (uci: string) => setMoves([...moves.slice(0, at), uci])
  return (
    <Desk board={<Board fen={steps[at].fen} last={steps[at].uci} check={steps[at].check} flip={flip} side="both" onMove={add} label="Opening explorer" />}>
      <section className="panel">
        <h1 style={{ fontSize: '1.7rem' }}>{here ? here.name : 'Opening explorer'}</h1>
        <p className="note" style={{ textAlign: 'left' }}>{here ? `${here.eco}${here.ply < at ? ', left the book since' : ''}` : 'Make a move or pick one below.'}</p>
        <div className="lines" style={{ maxHeight: 300, overflowY: 'auto' }}>
          {!list && <p className="note">Fetching the book…</p>}
          {list && !next.length && <p className="note">No named lines go further.</p>}
          {next.map((n) => <button key={n.san} onClick={() => add(new Chess(steps[at].fen).move(n.san).lan)}><b>{n.san}</b><span>{n.name ?? `${n.count} named ${n.count === 1 ? 'line' : 'lines'}`}</span></button>)}
        </div>
        <MoveList steps={steps} at={at} onGo={goTo} />
        <div className="actions small"><button className="btn" onClick={() => setMoves([])}>Start over</button><button className="btn" onClick={() => setFlip(!flip)}><Icon name="flip" />Flip</button><A className="btn" to={`/analysis?moves=${moves.slice(0, at).join('_')}`}><Icon name="analysis" />Analyse</A></div>
      </section>
    </Desk>
  )
}

function Trainer() {
  const list = useOpenings()
  const [find, setFind] = useState('')
  const [line, setLine] = useState<Opening | null>(null)
  const [side, setSide] = useState<Color>('w')
  const [ply, setPly] = useState(0)
  const [phase, setPhase] = useState<'watch' | 'recall'>('watch')
  const [slips, setSlips] = useState(0)
  const [wrong, setWrong] = useState<string | null>(null)
  const steps = useMemo(() => {
    const c = new Chess()
    return replay(START, line ? line[2].split(' ').map((s) => c.move(s).lan) : [])
  }, [line])
  const pool = useMemo(() => (list ?? []).filter((o) => { const n = o[2].split(' ').length; return n >= 5 && n <= 16 }), [list])
  const hits = find.trim().length > 1 ? pool.filter((o) => o[1].toLowerCase().includes(find.trim().toLowerCase())).slice(0, 8) : []
  const done = !!line && ply === steps.length - 1
  const turn: Color = ply % 2 === 0 ? 'w' : 'b'
  const next = steps[ply + 1]?.uci

  const begin = (o: Opening) => (setLine(o), setPly(0), setPhase('watch'), setSlips(0), setFind(''))
  useEffect(() => {
    if (!line || done || turn === side) return
    const t = setTimeout(() => (moveSound(steps[ply + 1]), setPly(ply + 1)), 600)
    return () => clearTimeout(t)
  }, [line, ply, side, phase])
  useEffect(() => {
    if (done && phase === 'recall') play('good'), markDay()
  }, [done])
  const attempt = (uci: string) => {
    if (uci === next) return moveSound(steps[ply + 1]), setPly(ply + 1)
    play('bad')
    setSlips(slips + 1)
    setWrong(uci.slice(2, 4))
    setTimeout(() => setWrong(null), 600)
  }
  const showArrow = line && !done && turn === side && (phase === 'watch' || slips >= 2)
  return (
    <Desk board={<Board fen={steps[ply].fen} last={steps[ply].uci} check={steps[ply].check} flip={side === 'b'} side={line && !done && turn === side && !wrong ? side : undefined} onMove={attempt}
      marks={wrong ? { [wrong]: 'wrong' } : {}} arrows={showArrow && next ? [{ from: next.slice(0, 2), to: next.slice(2, 4), tone: 'hint' }] : []} label="Opening trainer" />}>
      <section className="panel">
        <h1 style={{ fontSize: '1.7rem' }}>{line ? line[1] : 'Opening trainer'}</h1>
        {line ? <>
          <p>{done ? (phase === 'watch' ? 'That’s the whole line. Now play it without the arrows.' : slips ? `Finished with ${slips} ${slips === 1 ? 'slip' : 'slips'}.` : 'Word perfect.') : phase === 'watch' ? 'Follow the arrows.' : 'From memory this time. Two slips and I’ll show you.'}</p>
          <p className="note" style={{ textAlign: 'left' }}>{steps.slice(1, ply + 1).map((s, i) => (i % 2 === 0 ? `${i / 2 + 1}. ` : '') + s.san).join(' ')}</p>
          {done && <button className="btn main" onClick={() => (setPhase('recall'), setPly(0), setSlips(0))}>{phase === 'watch' ? 'Play it from memory' : 'Once more'}</button>}
        </> : <p>Pick an opening, watch it once, then play it back.</p>}
        <Choice label="Your side" value={side} options={[['w', 'As White'], ['b', 'As Black']]} onChange={(c) => (setSide(c), setPly(0), setPhase('watch'), setSlips(0))} />
        <input value={find} onChange={(e) => setFind(e.target.value)} placeholder="Search, like Italian or Sicilian" aria-label="Search openings" />
        <div className="lines" style={{ minHeight: 0 }}>{hits.map((o) => <button key={o[1] + o[2]} onClick={() => begin(o)}><b>{o[0]}</b><span>{o[1]}</span></button>)}{find.trim().length > 1 && list && !hits.length && <p className="note">Nothing by that name.</p>}</div>
        <button className="btn" disabled={!pool.length} onClick={() => begin(pick(pool))}>Surprise me</button>
      </section>
    </Desk>
  )
}

const randomSquare = () => pick([...'abcdefgh']) + pick([...'12345678'])

function Squares() {
  const best = useData().trainers.coords
  const [target, setTarget] = useState(randomSquare)
  const [score, setScore] = useState(0)
  const [ends, setEnds] = useState<number | null>(null)
  const [finished, setFinished] = useState(false)
  const [flash, setFlash] = useState<Record<string, string>>({})
  const [side, setSide] = useState<Color>('w')
  const [, tick] = useState(0)
  useEffect(() => {
    if (!ends) return
    const t = setInterval(() => {
      if (Date.now() < ends) return tick((n) => n + 1)
      setEnds(null)
      setFinished(true)
      play('draw')
      update((d) => void (d.trainers.coords = Math.max(d.trainers.coords, score)))
    }, 200)
    return () => clearInterval(t)
  }, [ends, score])
  const tap = (sq: string) => {
    if (!ends) return
    const right = sq === target
    play(right ? 'good' : 'bad')
    setFlash({ [sq]: right ? 'good' : 'wrong' })
    setTimeout(() => setFlash({}), 220)
    if (!right) return
    setScore(score + 1)
    let n = randomSquare()
    while (n === target) n = randomSquare()
    setTarget(n)
  }
  return (
    <Desk board={<Board fen={START} flip={side === 'b'} hideCoords onSquare={tap} marks={flash} label="Tap the named square" />}>
      <section className="panel" style={{ textAlign: 'center' }}>
        <h1 style={{ fontSize: '2rem' }}>Name that square</h1>
        {ends ? <><p style={{ font: '400 5rem/1 var(--display)', color: 'var(--glow)' }} aria-live="assertive">{target}</p><p>{Math.ceil((ends - Date.now()) / 1000)}s left, {score} found</p></>
          : <><p>{finished ? <span className="verdict good">{score} found{score >= best && score > 0 ? ', your best yet' : `. Best is ${best}`}</span> : 'A square name pops up, you tap it. Thirty seconds.'}</p>
            <div style={{ justifySelf: 'center' }}><Choice label="View from" value={side} options={[['w', 'From White’s side'], ['b', 'From Black’s']]} onChange={setSide} /></div>
            <button className="btn main big" onClick={() => (setScore(0), setFinished(false), setTarget(randomSquare()), setEnds(Date.now() + 30_000))}>{finished ? 'Again' : 'Start'}</button></>}
      </section>
    </Desk>
  )
}

/** A random errand that takes between 3 and 9 jumps, longer as your run grows. */
function errand(run: number) {
  for (;;) {
    const squares = new Set<string>()
    const beans = Math.min(4, 1 + Math.floor(run / 2)), walls = Math.min(12, 3 + run)
    while (squares.size < 1 + beans + walls) squares.add(randomSquare())
    const [start, ...rest] = squares
    const level = { start, beans: rest.slice(0, beans), walls: rest.slice(beans) }
    const par = fewest('n', level.start, level.beans, level.walls)
    if (par && par >= Math.min(5, 2 + beans) && par <= 10) return { ...level, par }
  }
}

function KnightRun() {
  const best = useData().trainers.knight
  const [run, setRun] = useState(0)
  const [tries, setTries] = useState(0)
  const [level, setLevel] = useState(() => errand(0))
  const [took, setTook] = useState<number | null>(null)
  const won = took === level.par
  return (
    <Desk board={<Beans key={level.start + level.beans.join() + tries} type="n" {...level} onDone={(n) => {
      setTook(n)
      if (n > level.par) return
      const r = run + 1
      setRun(r)
      update((d) => void (d.trainers.knight = Math.max(d.trainers.knight, r)))
      markDay()
    }} />}>
      <section className="panel">
        <h1 style={{ fontSize: '2rem' }}>The knight’s errand</h1>
        <p>Pick up {level.beans.length === 1 ? 'the bean' : `all ${level.beans.length} beans`} in <b>{level.par}</b> jumps. Dark blocks are off limits.</p>
        <div className="bigstat"><div><b>{run}</b><span>This run</span></div><div><b>{best}</b><span>Best run</span></div></div>
        {took !== null && <><p className={`verdict ${won ? 'good' : 'bad'}`}>{won ? 'Fresh and on time.' : `${took} jumps. It went cold.`}</p>
          {won ? <button className="btn main" autoFocus onClick={() => (setTook(null), setLevel(errand(run)))}>Next errand</button>
            : <div className="row wrap"><button className="btn main" onClick={() => (setTook(null), setTries(tries + 1), setRun(0))}>Try it again</button><button className="btn" onClick={() => (setTook(null), setRun(0), setLevel(errand(0)))}>New run</button></div>}</>}
      </section>
    </Desk>
  )
}
