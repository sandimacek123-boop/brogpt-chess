import { useEffect, useMemo, useRef, useState } from 'react'
import { START, startFen, timeoutResult, Game, type Color, type OddsPiece, type Result, type Rule } from '../../shared/game.ts'
import type { SeatName } from '../../shared/protocol.ts'
import { Board } from '../board/Board.tsx'
import { BOTS, botById, botMove, eloAfter, type Bot } from '../bots.ts'
import { engine } from '../engine.ts'
import { copy } from '../ui/common.tsx'
import { material, pgnOf, pick, replay, scoreText, tcText } from '../lib.ts'
import { nameOpening, useOpenings } from '../openings.ts'
import { moveSound, play } from '../sound.ts'
import { award, getData, saveGame, toast, update, useData, type BotGame, type SavedGame } from '../store.ts'
import { Icon, Mug, Portrait } from '../ui/art.tsx'
import { A, Announcer, Choice, Clock, Lamp, MoveInput, MoveList, Plate, RuleTags, go, useBrowse, useUrl } from '../ui/common.tsx'
import { Receipt } from '../ui/Receipt.tsx'
import { OddsPicker, RuleCards, TimePicker } from '../ui/Setup.tsx'

const RULES_HERE: Rule[] = ['noqueens', 'pawnstorm', 'blindfold', 'odds'] // the engine doesn't know the other two

export default function Regulars() {
  const { searchParams: q } = useUrl()
  const data = useData()
  const [game, setGame] = useState<BotGame | null>(() => (q.get('resume') ? data.bot : null))
  // Rewind: start a fresh game from the position right before the costly move.
  const old = q.get('rewind') ? data.games.find((g) => g.id === q.get('rewind')) : null
  const rewindFen = old ? replay(old.startFen, old.moves, old.rules)[Number(q.get('ply')) || 0]?.fen : null
  const fen = rewindFen ?? q.get('fen') ?? null
  const [round, setRound] = useState(0)
  if (game) return <Match key={round} first={game} onAgain={(g) => (setGame(g), setRound(round + 1))} onLeave={() => (setGame(null), go('/regulars', true))} />
  return <Lineup fen={fen} rewound={!!rewindFen} bot={q.get('bot') ?? old?.bot ?? 'marta'} mine={old?.mine ?? (fen ? (fen.split(' ')[1] as Color) : null)} onStart={setGame} />
}

function Lineup({ fen, rewound, bot: first, mine, onStart }: { fen: string | null; rewound: boolean; bot: string; mine: Color | null; onStart: (g: BotGame) => void }) {
  const data = useData()
  const [id, setId] = useState(botById(first).id)
  const [color, setColor] = useState<Color | 'random'>(mine ?? 'random')
  const [time, setTime] = useState<[number | null, number]>([null, 0])
  const [rules, setRules] = useState<Rule[]>([])
  const [odds, setOdds] = useState<[OddsPiece, SeatName]>(['n', 'guest'])
  const bot = botById(id)
  const start = () => {
    const side = color === 'random' ? pick(['w', 'b'] as const) : color
    const oddsColor: Color = (odds[1] === 'host') === (side === 'w') ? 'w' : 'b'
    onStart({
      bot: id, mine: side, rules, moves: [], helped: false, base: time[0], inc: time[1],
      startFen: fen ?? startFen(rules, { oddsPiece: odds[0], oddsColor }),
      clock: time[0] === null ? null : { w: time[0] * 1000, b: time[0] * 1000 },
    })
  }
  return (
    <div className="split">
      <div className="stack">
        <h1>{rewound ? 'Back to the spill' : 'Pull up a chair'}</h1>
        <p className="lead" style={{ margin: 0 }}>{rewound ? 'This is the board right before it went wrong. Pick who plays the other side and find something better.' : fen ? 'Pick who plays this position with you.' : 'Your rating here only moves when you play without hints or takebacks.'}</p>
        <div className="regulars">
          {BOTS.map((b) => (
            <button key={b.id} className={`regular${b.id === id ? ' on' : ''}`} aria-pressed={b.id === id} onClick={() => setId(b.id)}><Portrait bot={b.id} size={76} /><b>{b.name}</b><small>{b.rating}</small></button>
          ))}
        </div>
      </div>
      <section className="panel">
        <div className="row"><Portrait bot={id} size={92} /><div><h2 className="title" style={{ margin: 0 }}>{bot.name}</h2><p>{bot.blurb}</p><p className="facts"><span className="tag">{bot.style}</span>{bot.rating} · you’re {data.botRating}</p></div></div>
        {fen && <div style={{ maxWidth: 260 }}><Board fen={fen} flip={color === 'b'} hideCoords label="Starting position" /></div>}
        <h3>Your colour</h3>
        <Choice label="Your colour" value={color} options={[['w', 'White'], ['random', 'Surprise me'], ['b', 'Black']]} onChange={setColor} />
        <h3>Clock</h3>
        <TimePicker base={time[0]} inc={time[1]} onChange={(b, i) => setTime([b, i])} />
        {!fen && <>
          <h3>House rules</h3>
          <RuleCards rules={rules} only={RULES_HERE} onChange={setRules} />
          {rules.includes('odds') && <OddsPicker piece={odds[0]} seat={odds[1]} them={bot.name} onChange={(p, s) => setOdds([p, s])} />}
        </>}
        <button className="btn main big" onClick={start}>Play {bot.name}</button>
        {data.bot && !fen && <button className="btn" onClick={() => onStart(data.bot!)}>Resume your game with {botById(data.bot.bot).name}</button>}
      </section>
    </div>
  )
}

function Match({ first, onAgain, onLeave }: { first: BotGame; onAgain: (g: BotGame) => void; onLeave: () => void }) {
  const data = useData()
  const bot: Bot = botById(first.bot)
  const { mine, startFen: from, rules, base, inc } = first
  const them: Color = mine === 'w' ? 'b' : 'w'
  const [moves, setMoves] = useState(first.moves)
  const [ended, setEnded] = useState<Result | null>(null)
  const [helped, setHelped] = useState(first.helped)
  const [flip, setFlip] = useState(false)
  const [talk, setTalk] = useState(() => pick(bot.lines.hello))
  const [hint, setHint] = useState<string | null>(null)
  const [asked, setAsked] = useState(false)
  const [printing, setPrinting] = useState(false)
  const [change, setChange] = useState<number | null>(null)
  const [error, setError] = useState('')
  const clock = useRef(first.clock)
  const since = useRef<number | null>(null)
  const id = useRef(crypto.randomUUID())
  const openings = useOpenings()

  const steps = useMemo(() => replay(from, moves, rules), [moves])
  const { at, goTo, live } = useBrowse(steps.length - 1)
  const step = steps[at], end = steps.at(-1)!
  const turn = end.fen.split(' ')[1] as Color
  const natural = useMemo(() => new Game(from, rules, moves).result(), [moves])
  const result = ended ?? natural
  const { lost, lead } = material(from, step.fen)
  const left = (c: Color) => (clock.current ? clock.current[c] - (since.current !== null && turn === c && !result ? Date.now() - since.current : 0) : Infinity)

  const say = (mood: keyof Bot['lines'], chance = 1) => Math.random() < chance && setTalk(pick(bot.lines[mood]))
  const push = (uci: string) => {
    if (clock.current) {
      if (since.current !== null) clock.current = { ...clock.current, [turn]: left(turn) + inc * 1000 }
      since.current = Date.now()
    }
    setHint(null)
    setMoves((m) => [...m, uci])
  }

  useEffect(() => {
    goTo(Infinity)
    if (moves.length > first.moves.length || moves.length < first.moves.length) {
      moveSound(end)
      const botMoved = turn === mine
      if (end.check) botMoved && say('check', 0.7)
      else if (end.capture) say(botMoved ? 'take' : 'ouch', 0.5)
      else if (moves.length % 14 === 13) say('idle', 0.8)
    }
    if (!result) update((d) => void (d.bot = { ...first, moves, helped, clock: clock.current }))
  }, [moves])

  // The bot thinks whenever it's their turn.
  useEffect(() => {
    if (result || turn !== them) return
    let off = false
    const started = Date.now()
    botMove(bot, end.fen, steps.slice(1).map((s) => s.san!), from === START).then((uci) => {
      const pause = Math.max(0, 450 + Math.random() * 700 - (Date.now() - started))
      setTimeout(() => off || push(uci), clock.current && left(them) < 15_000 ? 0 : pause)
    }, (e) => off || setError(`${bot.name} can’t think right now: ${e.message}`))
    return () => void (off = true)
  }, [moves, !!result])

  // Watch the clocks.
  useEffect(() => {
    if (!clock.current || result) return
    const t = setInterval(() => {
      if (since.current === null || left(turn) > 0) return
      clock.current = { ...clock.current!, [turn]: 0 }
      since.current = null
      setEnded(timeoutResult(new Game(from, rules, moves).chess, turn))
    }, 100)
    return () => clearInterval(t)
  }, [moves, !!result])

  const names = { [mine]: data.name || 'You', [them]: bot.name } as Record<Color, string>
  const saved: SavedGame | null = result && { id: id.current, date: Date.now(), mode: 'bot', bot: bot.id, mine, startFen: from, moves, rules, result, tc: tcText(base, inc), white: names.w, black: names.b }
  useEffect(() => {
    if (!saved || !result) return
    since.current = null
    update((d) => void (d.bot = null))
    if (!moves.length) return
    const won = result.winner === mine
    play(!result.winner ? 'draw' : won ? 'win' : 'lose')
    setTalk(pick(bot.lines[!result.winner ? 'draw' : won ? 'lose' : 'win']))
    saveGame(saved, steps.slice(1).map((s) => s.san!))
    // Only a full game from the normal start, without help, says anything about strength.
    if (!helped && from === START && moves.length >= 4) {
      const before = getData().botRating, after = eloAfter(before, bot.rating, !result.winner ? 0.5 : won ? 1 : 0)
      update((d) => void (d.botRating = after))
      setChange(after - before)
      if (won && bot.id === 'landlord') award('landlord')
    }
  }, [!!result])

  const undo = () => {
    const back = turn === mine ? 2 : 1
    if (moves.length < back) return
    setHelped(true)
    setHint(null)
    say('takeback')
    setMoves(moves.slice(0, -back))
  }
  const askHint = async () => {
    setHelped(true)
    const { best } = await engine.go(end.fen, { depth: 13, movetime: 1200 }).done
    setHint(best)
  }
  const plate = (c: Color) => (
    <Plate face={c === mine ? <Mug code={data.avatar} size={44} /> : <Portrait bot={bot.id} size={48} />} name={names[c]} color={c} active={!result && turn === c}
      badge={c === them && <span className="tag">{bot.rating}</span>} sub={c === 'w' ? 'White' : 'Black'} lost={lost[c === 'w' ? 'b' : 'w']} lead={c === 'w' ? lead : -lead}
      clock={clock.current && <Clock left={() => left(c)} running={!result && turn === c && since.current !== null} mine={c === mine} />} />
  )
  const bottom = flip ? them : mine
  const opening = rules.includes('pawnstorm') ? null : nameOpening(openings, steps.slice(0, at + 1).map((s) => s.fen))
  // With odds on, swapping sides would hand the missing piece to the wrong player.
  const swap = !rules.includes('odds')
  const again = () => onAgain({ ...first, mine: swap ? them : mine, moves: [], helped: false, clock: base === null ? null : { w: base * 1000, b: base * 1000 } })
  return (
    <div className="game">
      <Lamp base={base} left={() => (result || since.current === null ? Infinity : left(turn))} />
      <div className="stage">
        {plate(bottom === 'w' ? 'b' : 'w')}
        <div className="tabletop slim">
          <Board fen={step.fen} last={step.uci} check={step.check} flip={bottom === 'b'} side={!result && live ? mine : undefined} onMove={push} premove={data.prefs.premove} confirm={data.prefs.confirm}
            blind={rules.includes('blindfold') && !result} arrows={hint && live ? [{ from: hint.slice(0, 2), to: hint.slice(2, 4), tone: 'hint' }] : []} label={`Chess board, you play ${mine === 'w' ? 'white' : 'black'}`} />
        </div>
        {plate(bottom)}
        <Announcer step={end} text={result ? result.reason : ''} />
      </div>
      <aside className="side">
        <div className="row" style={{ alignItems: 'end' }}><Portrait bot={bot.id} size={56} /><p className="bubble" key={talk} aria-live="polite">{talk}</p></div>
        {error && <p className="error" role="alert">{error}</p>}
        {result && (
          <section className="panel over">
            <h2>{!result.winner ? 'Draw' : result.winner === mine ? 'You win' : `${bot.name} wins`}: {result.reason}</h2>
            {change !== null && <p>Your rating: {data.botRating} ({change >= 0 ? '+' : ''}{change})</p>}
            <button className="btn main big" onClick={again}>{swap ? 'Swap sides and go again' : 'Go again'}</button>
            <div className="row wrap">
              {moves.length > 0 && <button className="btn" onClick={() => setPrinting(true)}>Print the receipt</button>}
              {moves.length > 0 && <A to={`/analysis?game=${id.current}`} className="btn"><Icon name="analysis" />Review</A>}
              <button className="btn" onClick={onLeave}>Someone else</button>
            </div>
          </section>
        )}
        <section className="panel">
          <div className="facts"><span>{tcText(base, inc)}</span><RuleTags rules={rules} />{opening && <span className="op" title={opening.name}>{opening.name}</span>}</div>
          <MoveList steps={steps} at={at} onGo={goTo} />
          {!result && turn === mine && live && <MoveInput fen={end.fen} onMove={push} />}
          {!result && (
            <div className="actions">
              <button className="btn" disabled={turn !== mine} onClick={askHint}><Icon name="hint" />Hint</button>
              <button className="btn" disabled={turn !== mine || moves.length < 2} onClick={undo}><Icon name="back" />Takeback</button>
              {asked ? <><button className="btn danger" autoFocus onClick={() => setEnded({ winner: them, reason: 'resignation' })}>Yes, resign</button><button className="btn" onClick={() => setAsked(false)}>Keep playing</button></>
                : <button className="btn" onClick={() => setAsked(true)}><Icon name="flag" />Resign</button>}
            </div>
          )}
          <div className="actions small">
            <button className="btn" onClick={() => setFlip(!flip)}><Icon name="flip" />Flip</button>
            <button className="btn" onClick={() => copy(step.fen, 'FEN copied', toast)}><Icon name="copy" />FEN</button>
            <button className="btn" onClick={() => copy(pgnOf({ white: names.w, black: names.b, date: Date.now(), startFen: from, sans: steps.slice(1).map((s) => s.san!), score: result ? scoreText(result.winner) : '*' }), 'PGN copied', toast)}><Icon name="copy" />PGN</button>
          </div>
          {helped && !result && <p className="note">Hints or takebacks used, so this one won’t change your rating.</p>}
        </section>
      </aside>
      {printing && saved && <Receipt game={saved} onClose={() => setPrinting(false)} />}
    </div>
  )
}
