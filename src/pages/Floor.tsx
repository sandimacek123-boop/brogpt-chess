import { useEffect, useMemo, useState } from 'react'
import { START } from '../../shared/game.ts'
import type { FloorTable } from '../../shared/protocol.ts'
import { Board } from '../board/Board.tsx'
import { BOTS } from '../bots.ts'
import { pick, replay, tcText, today } from '../lib.ts'
import { useFloor } from '../net.ts'
import { useData } from '../store.ts'
import { Icon, Mug, Portrait } from '../ui/art.tsx'
import { A, RuleTags } from '../ui/common.tsx'
import { Setup } from '../ui/Setup.tsx'

/** Old games that hang on the café wall and replay themselves. */
const WALL = [
  { title: 'The Opera Game', who: 'Morphy vs the Duke and the Count, Paris 1858', moves: 'e2e4 e7e5 g1f3 d7d6 d2d4 c8g4 d4e5 g4f3 d1f3 d6e5 f1c4 g8f6 f3b3 d8e7 b1c3 c7c6 c1g5 b7b5 c3b5 c6b5 c4b5 b8d7 e1c1 a8d8 d1d7 d8d7 h1d1 e7e6 b5d7 f6d7 b3b8 d7b8 d1d8' },
  { title: 'The Immortal Game', who: 'Anderssen vs Kieseritzky, London 1851', moves: 'e2e4 e7e5 f2f4 e5f4 f1c4 d8h4 e1f1 b7b5 c4b5 g8f6 g1f3 h4h6 d2d3 f6h5 f3h4 h6g5 h4f5 c7c6 g2g4 h5f6 h1g1 c6b5 h2h4 g5g6 h4h5 g6g5 d1f3 f6g8 c1f4 g5f6 b1c3 f8c5 c3d5 f6b2 f4d6 c5g1 e4e5 b2a1 f1e2 b8a6 f5g7 e8d8 f3f6 g8f6 d6e7' },
]

function Wall() {
  const game = useMemo(() => pick(WALL), [])
  const steps = useMemo(() => replay(START, game.moves.split(' ')), [game])
  const [i, setI] = useState(0)
  useEffect(() => {
    const t = setTimeout(() => setI((n) => (n + 1) % steps.length), i === steps.length - 1 ? 6000 : 1100)
    return () => clearTimeout(t)
  }, [i, steps])
  const s = steps[i]
  return (
    <figure className="wall">
      <Board fen={s.fen} last={s.uci} check={s.check} hideCoords label={`${game.title}, replaying`} />
      <figcaption><b>{game.title}</b>{game.who}</figcaption>
    </figure>
  )
}

function LiveTable({ t }: { t: FloorTable }) {
  return (
    <A to={t.guest ? `/watch/${t.id}` : `/table/${t.id}`} className={`spot${t.guest ? '' : ' free'}`}>
      <Board fen={t.fen} last={t.lastMove} hideCoords blind={t.rules.includes('blindfold')} label={`${t.host} vs ${t.guest ?? 'open seat'}`} />
      <strong>{t.host} <span>vs</span> {t.guest ?? 'you?'}</strong>
      <small>{tcText(t.base, t.inc)}{t.watching > 0 && ` · ${t.watching} watching`}</small>
      <span className="tags"><RuleTags rules={t.rules} /></span>
      <span className="cta">{t.guest ? 'Watch' : 'Sit down'}</span>
    </A>
  )
}

export function Floor() {
  const data = useData()
  const tables = useFloor()
  const [setup, setSetup] = useState(false)
  const open = tables?.filter((t) => !t.guest) ?? [], live = tables?.filter((t) => t.guest) ?? []
  const solvedToday = data.puzzle.daily === today()
  return (
    <div className="floor">
      <section className="front">
        <div className="pitch">
          <h1>The board’s set.<br />Who’s sitting down?</h1>
          <p>Grab a table, send your friend the link, and they’re playing you the second they open it. No signup for anyone.</p>
          <div className="row wrap">
            <button className="btn main big" onClick={() => setSetup(true)}>Grab a table</button>
            <A to="/regulars" className="btn big">Play a regular</A>
          </div>
          <div className="notes">
            <A to="/puzzles?mode=daily" className="noteCard"><Icon name="puzzle" /><span><b>Daily Special</b>{solvedToday ? 'Solved. See you tomorrow.' : 'One puzzle, fresh today'}</span></A>
            <A to="/profile" className="noteCard"><Mug code={data.avatar} size={34} /><span><b>{data.name || 'Pick a name'}</b>{data.days.run > 1 ? `${data.days.run} days in a row` : 'Your mug and your stats'}</span></A>
            {data.bot && <A to="/regulars?resume=1" className="noteCard"><Portrait bot={data.bot.bot} size={34} /><span><b>Unfinished game</b>Pick up where you left off</span></A>}
          </div>
        </div>
        <Wall />
      </section>

      {open.length > 0 && <section><h2>Open seats</h2><div className="spots">{open.map((t) => <LiveTable key={t.id} t={t} />)}</div></section>}
      {live.length > 0 && <section><h2>Playing right now</h2><div className="spots">{live.map((t) => <LiveTable key={t.id} t={t} />)}</div></section>}

      <section>
        <h2>The regulars</h2>
        <p className="lead">{tables && !tables.length ? 'No public tables at the moment, but these eight never go home.' : 'These eight never go home.'}</p>
        <div className="regulars">
          {BOTS.map((b) => (
            <A key={b.id} to={`/regulars?bot=${b.id}`} className="regular"><Portrait bot={b.id} size={84} /><b>{b.name}</b><small>{b.rating} · {b.style}</small></A>
          ))}
        </div>
      </section>
      {setup && <Setup onClose={() => setSetup(false)} />}
    </div>
  )
}
