import qrcode from 'qrcode-generator'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { Color } from '../../shared/game.ts'
import { CLAIM_AFTER, type SeatName } from '../../shared/protocol.ts'
import { describeResult, timeLeft } from '../../shared/table.ts'
import { Board } from '../board/Board.tsx'
import { material, pgnOf, replay, scoreText, tcText, download } from '../lib.ts'
import { useTable } from '../net.ts'
import { nameOpening, useOpenings } from '../openings.ts'
import { moveSound, play } from '../sound.ts'
import { award, saveGame, toast, useData, type SavedGame } from '../store.ts'
import { Icon, Mug } from '../ui/art.tsx'
import { Chat } from '../ui/Chat.tsx'
import { A, Announcer, Clock, Lamp, MoveInput, MoveList, Plate, RuleTags, copy, useBrowse } from '../ui/common.tsx'
import { Receipt } from '../ui/Receipt.tsx'

function Qr({ text }: { text: string }) {
  const { n, d } = useMemo(() => {
    const q = qrcode(0, 'M')
    q.addData(text)
    q.make()
    const n = q.getModuleCount()
    let d = ''
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x + 2} ${y + 2}h1v1h-1z`
    return { n: n + 4, d }
  }, [text])
  return <svg className="qr" viewBox={`0 0 ${n} ${n}`} role="img" aria-label="QR code for the invite link" shapeRendering="crispEdges"><path fill="#fff" d={`M0 0h${n}v${n}H0z`} /><path fill="#12201f" d={d} /></svg>
}

function LinkRow({ label, url }: { label: string; url: string }) {
  return (
    <div className="linkrow">
      <label>{label}<input readOnly value={url} onFocus={(e) => e.target.select()} /></label>
      <button className="btn main" onClick={() => copy(url, 'Link copied', toast)}><Icon name="copy" />Copy</button>
      {'share' in navigator && <button className="btn" aria-label={`Share: ${label}`} onClick={() => navigator.share({ title: 'BroGPT Chess', text: 'Sit down and play me', url }).catch(() => {})}><Icon name="share" /></button>}
    </div>
  )
}

/** Places `n` people evenly along the left, top and right edges of the table. */
export function rim(i: number, n: number): React.CSSProperties {
  const t = ((i + 0.5) / n) * 3
  if (t < 1) return { left: 0, top: `${100 - t * 100}%` }
  if (t < 2) return { top: 0, left: `${(t - 1) * 100}%` }
  return { left: '100%', top: `${(t - 2) * 100}%` }
}

export function Table({ id, watch }: { id: string; watch: boolean }) {
  const data = useData()
  const { live, send } = useTable(id, watch)
  const { table: t, you, people } = live
  const [flipped, setFlipped] = useState(false)
  const [sheet, setSheet] = useState(false)
  const [readTo, setReadTo] = useState(0)
  const [asked, setAsked] = useState(false)
  const [printing, setPrinting] = useState(false)
  const [guessed, setGuessed] = useState<{ ply: number; uci: string } | null>(null)
  const [optimistic, setOptimistic] = useState<{ ply: number; uci: string } | null>(null)
  const [, beat] = useState(0)
  const openings = useOpenings()
  const page = useRef<HTMLDivElement>(null)

  const moves = useMemo(() => (t ? (optimistic?.ply === t.moves.length ? [...t.moves, optimistic.uci] : t.moves) : []), [t, optimistic])
  const steps = useMemo(() => replay(t?.startFen ?? 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', moves, t?.config.rules), [t?.startFen, moves, t?.config.rules])
  const { at, goTo, live: atEnd } = useBrowse(steps.length - 1)
  const step = steps[at], turn = steps.at(-1)!.fen.split(' ')[1] as Color
  const colorOf = (seat: SeatName): Color => (t?.white === seat ? 'w' : 'b')
  const mine = you?.seat ? colorOf(you.seat) : null
  const bottom: Color = (mine ?? 'w') === 'w' ? (flipped ? 'b' : 'w') : flipped ? 'w' : 'b'
  const playing = !!t?.seats.guest && !t.result
  const crowd = people.filter((p) => p.role === 'spectator')
  const king = t?.crowd[0]?.points ? t.crowd[0].id : null
  const now = () => Date.now() + live.skew

  // Sounds and bookkeeping when the position or the result changes.
  const heard = useRef({ game: 0, len: -1, over: false, guest: false })
  useEffect(() => {
    if (!t) return
    const h = heard.current, len = steps.length - 1
    if (h.game === t.gameNo && len > h.len && h.len >= 0) moveSound(steps[len])
    if (h.len >= 0 && !h.guest && t.seats.guest) play('sit')
    if (t.result && !h.over && h.len >= 0) play(!t.result.winner ? 'draw' : mine && t.result.winner !== mine ? 'lose' : 'win')
    heard.current = { game: t.gameNo, len, over: !!t.result, guest: !!t.seats.guest }
  }, [t, steps.length])
  useEffect(() => {
    goTo(Infinity)
  }, [t?.gameNo, t?.moves.length])
  useEffect(() => setAsked(false), [t?.gameNo])
  useEffect(() => {
    if (!optimistic) return
    const timer = setTimeout(() => setOptimistic(null), 1500) // the server said no, or the line dropped
    return () => clearTimeout(timer)
  }, [optimistic])

  const saved: SavedGame | null = t?.result && t.seats.guest && t.result.reason !== 'aborted' ? {
    id: `${t.id}-${t.gameNo}`, date: Date.now(), mode: 'table', mine: mine ?? 'w', startFen: t.startFen, moves: t.moves, rules: t.config.rules, result: t.result, tc: tcText(t.config.base, t.config.inc),
    white: t.white === 'host' ? t.seats.host.name : t.seats.guest.name, black: t.white === 'host' ? t.seats.guest.name : t.seats.host.name,
  } : null
  useEffect(() => {
    if (saved && mine) saveGame(saved, steps.slice(1).map((s) => s.san!))
  }, [!!t?.result, t?.gameNo])
  useEffect(() => {
    if (t?.lastCall && guessed?.ply === t.lastCall.ply && t.moves[t.lastCall.ply] === guessed.uci) {
      play('good')
      toast('You called it!')
      award('crowd')
    }
  }, [t?.lastCall])

  const rival = you?.seat && t ? t.seats[you.seat === 'host' ? 'guest' : 'host'] : null
  const waiting = playing && !!rival?.leftAt && now() - rival.leftAt
  useEffect(() => {
    if (waiting === false || typeof waiting !== 'number') return
    const timer = setInterval(() => beat((n) => n + 1), 1000)
    return () => clearInterval(timer)
  }, [typeof waiting])
  useEffect(() => {
    const base = 'BroGPT Chess'
    document.title = playing && mine === turn ? `● Your move | ${base}` : t?.seats.guest ? `${t.seats.host.name} vs ${t.seats.guest.name} | ${base}` : base
    return () => void (document.title = base)
  }, [playing, mine === turn, t?.seats.guest?.name])

  const lastChat = live.chat.at(-1)?.id ?? 0
  useEffect(() => {
    if (sheet || matchMedia('(min-width: 1000px)').matches) setReadTo(lastChat)
  }, [sheet, lastChat])
  const unread = live.chat.filter((m) => m.from && m.id > readTo && m.from.id !== you?.id).length

  if (live.status === 'gone') return <div className="empty"><h1>No table here</h1><p>That link is wrong, or the table was cleared away after 30 quiet days.</p><A to="/" className="btn main">Back to the floor</A></div>
  if (!t || !you) return <div className="empty"><div className="steam" /><p>Pulling up a chair…</p></div>

  const { lost, lead } = material(t.startFen, step.fen)
  const left = (c: Color) => timeLeft(t, c, turn, now())
  const opening = !t.config.rules.some((r) => r === 'pawnstorm') ? nameOpening(openings, steps.slice(0, at + 1).map((s) => s.fen)) : null
  const doMove = (uci: string) => {
    if (send({ t: 'move', uci, ply: t.moves.length })) setOptimistic({ ply: t.moves.length, uci })
  }
  const myGuess = guessed?.ply === t.moves.length ? guessed.uci : null
  const plate = (c: Color) => {
    const seat: SeatName = colorOf('host') === c ? 'host' : 'guest'
    const p = t.seats[seat]
    if (!p) return <div className="plate open"><span className="face">?</span><div className="who"><strong>Open seat</strong><div className="taken">Waiting for someone to sit down</div></div></div>
    return (
      <Plate key={c} face={<Mug code={p.avatar} size={44} />} name={p.name} color={c} active={playing && turn === c} away={!!p.leftAt}
        badge={<>{seat === you.seat && <span className="tag">You</span>}{(t.score.host > 0 || t.score.guest > 0) && <span className="tag score">{t.score[seat]}</span>}</>}
        sub={p.leftAt ? 'Stepped away' : c === 'w' ? 'White' : 'Black'} lost={lost[c === 'w' ? 'b' : 'w']} lead={c === 'w' ? lead : -lead}
        clock={t.clock && <Clock left={() => left(c)} running={playing && turn === c && t.tickFrom !== null} mine={c === mine} />} />
    )
  }
  const invite = `${location.origin}/table/${id}`, watchUrl = `${location.origin}/watch/${id}`
  const canClaim = typeof waiting === 'number' && waiting >= CLAIM_AFTER && t.moves.length >= 2
  const offer = playing && mine && (t.drawBy && t.drawBy !== mine ? 'draw' : t.takebackBy && t.takebackBy !== mine ? 'takeback' : null)

  return (
    <div className="game live" ref={page}>
      <Lamp base={t.config.base} left={() => (playing && t.tickFrom ? Math.min(left('w'), left('b')) : Infinity)} />
      {live.status === 'off' && <div className="banner" role="alert">Connection lost. Reconnecting…</div>}
      <div className="stage">
        {plate(bottom === 'w' ? 'b' : 'w')}
        <div className="tabletop">
          <Board
            fen={step.fen} last={step.uci} check={step.check} flip={bottom === 'b'} blind={t.config.rules.includes('blindfold') && !t.result}
            side={atEnd && playing ? (mine ?? turn) : undefined} premove={!!mine && data.prefs.premove} confirm={!!mine && data.prefs.confirm}
            onMove={mine ? doMove : (uci) => send({ t: 'guess', uci, ply: t.moves.length }) && setGuessed({ ply: t.moves.length, uci })}
            arrows={myGuess && atEnd ? [{ from: myGuess.slice(0, 2), to: myGuess.slice(2, 4), tone: 'guess' }] : []}
            label={mine ? `Chess board, you play ${mine === 'w' ? 'white' : 'black'}` : 'Chess board. You are watching; pick a move to call it.'}
          />
          <div className="rim" aria-hidden="true">
            {crowd.slice(0, 24).map((p, i) => (
              <span key={p.id} className="fan" style={rim(i, Math.min(24, crowd.length))} title={p.name}>
                <Mug code={p.avatar} size={34} />{p.id === king && <i className="crown">♛</i>}
                {live.floats.filter((f) => f.id === p.id).map((f) => <b key={f.key} className="float">{f.emoji}</b>)}
              </span>
            ))}
          </div>
          {live.floats.filter((f) => !crowd.some((p) => p.id === f.id)).map((f) => <b key={f.key} className={`float seat ${f.id === t.seats[t.white]?.id === (bottom === 'w') ? 'low' : 'high'}`} aria-hidden="true">{f.emoji}</b>)}
        </div>
        {plate(bottom)}
        <Announcer step={steps.at(-1)!} text={describeResult(t)} />
      </div>

      <aside className="side">
        {!t.seats.guest && (
          <section className="panel invite">
            <h2>Save a seat for a friend</h2>
            <p>Send this link. Whoever opens it first sits down across from you.</p>
            <LinkRow label="Play link" url={invite} />
            <LinkRow label="Watch link" url={watchUrl} />
            <Qr text={invite} />
          </section>
        )}
        {t.result && (
          <section className="panel over">
            <h2>{describeResult(t)}</h2>
            {mine && <button className="btn main big" disabled={t.rematchBy === you.seat} onClick={() => send({ t: 'rematch' })}>{t.rematchBy === you.seat ? 'Waiting for them…' : t.rematchBy ? 'Accept rematch' : 'Rematch'}</button>}
            {saved && t.moves.length > 0 && (
              <div className="row wrap">
                <button className="btn" onClick={() => setPrinting(true)}>Print the receipt</button>
                <button className="btn" onClick={() => copy(pgnOf({ ...saved, sans: steps.slice(1).map((s) => s.san!), score: scoreText(saved.result.winner) }), 'PGN copied', toast)}><Icon name="copy" />PGN</button>
                <button className="btn" aria-label="Download PGN" onClick={() => download('brogpt-chess.pgn', pgnOf({ ...saved, sans: steps.slice(1).map((s) => s.san!), score: scoreText(saved.result.winner) }))}><Icon name="save" /></button>
                {mine && <A to={`/analysis?game=${saved.id}`} className="btn"><Icon name="analysis" />Review</A>}
              </div>
            )}
          </section>
        )}
        {offer && (
          <section className="panel offer" role="alert">
            <p><b>{rival?.name}</b> {offer === 'draw' ? 'offers a draw.' : 'wants to take back a move.'}</p>
            <div className="row"><button className="btn main" onClick={() => send({ t: offer, on: true })}>Accept</button><button className="btn" onClick={() => send({ t: offer, on: false })}>Decline</button></div>
          </section>
        )}
        {typeof waiting === 'number' && (
          <section className="panel offer">
            <p><b>{rival?.name}</b> stepped away{canClaim ? '.' : `. You can claim the win in ${Math.ceil((CLAIM_AFTER - waiting) / 1000)}s.`}</p>
            {canClaim && <button className="btn main" onClick={() => send({ t: 'claim' })}>Claim the win</button>}
          </section>
        )}
        <section className="panel sheetless">
          <div className="facts"><span>{tcText(t.config.base, t.config.inc)}</span><RuleTags rules={t.config.rules} />{t.config.rules.includes('three') && <span>Checks {(['w', 'b'] as const).map((c) => steps.slice(1, at + 1).filter((s) => s.check && s.fen.split(' ')[1] !== c).length).join(' : ')}</span>}{opening && <span className="op" title={opening.name}>{opening.name}</span>}</div>
          <MoveList steps={steps} at={at} onGo={goTo} />
          {mine && playing && turn === mine && atEnd && <MoveInput fen={step.fen} onMove={doMove} />}
          {mine && playing && (
            <div className="actions">
              {t.moves.length < 2
                ? <button className="btn" onClick={() => send({ t: 'abort' })}><Icon name="close" />Call it off</button>
                : asked
                  ? <><button className="btn danger" autoFocus onClick={() => send({ t: 'resign' })}>Yes, resign</button><button className="btn" onClick={() => setAsked(false)}>Keep playing</button></>
                  : <button className="btn" onClick={() => setAsked(true)}><Icon name="flag" />Resign</button>}
              <button className="btn" disabled={t.drawBy === mine} onClick={() => send({ t: 'draw', on: true })}><Icon name="half" />{t.drawBy === mine ? 'Offered' : 'Draw'}</button>
              <button className="btn" disabled={t.takebackBy === mine || !t.moves.length} onClick={() => send({ t: 'takeback', on: true })}><Icon name="back" />{t.takebackBy === mine ? 'Asked' : 'Takeback'}</button>
              {t.clock && <button className="btn" title="Give your opponent 15 seconds" onClick={() => send({ t: 'addtime' })}><Icon name="clock" />+15s</button>}
            </div>
          )}
          <div className="actions small">
            <button className="btn" onClick={() => setFlipped(!flipped)}><Icon name="flip" />Flip</button>
            <button className="btn" onClick={() => (document.fullscreenElement ? document.exitFullscreen() : page.current?.requestFullscreen().catch(() => {}))}><Icon name="full" />Focus</button>
            <button className="btn" onClick={() => copy(step.fen, 'FEN copied', toast)}><Icon name="copy" />FEN</button>
            {t.seats.guest && <button className="btn" onClick={() => copy(watchUrl, 'Watch link copied', toast)}><Icon name="share" />Watch link</button>}
            {you.seat === 'host' && <button className="btn" aria-pressed={t.config.public} onClick={() => send({ t: 'public', on: !t.config.public })}><Icon name={t.config.public ? 'floor' : 'lock'} />{t.config.public ? 'On the floor' : 'Private'}</button>}
          </div>
        </section>
        <section className="panel crowd">
          <h2><Icon name="crowd" /> {crowd.length === 0 ? 'Nobody watching yet' : `${crowd.length} watching`}</h2>
          {crowd.length > 0 && <ul className="names">{crowd.map((p) => <li key={p.id}><Mug code={p.avatar} size={22} />{p.name}{p.id === king && ' ♛'}{(t.crowd.find((c) => c.id === p.id)?.points ?? 0) > 0 && <b>{t.crowd.find((c) => c.id === p.id)!.points}</b>}</li>)}</ul>}
          {you.role === 'spectator' && playing && <p>{myGuess ? 'Your call is in. Nobody sees it until the move is played.' : 'Crowd call: move a piece to guess what they will play next.'}</p>}
          {playing && t.guessCount > 0 && <p>{t.guessCount} secret {t.guessCount === 1 ? 'call' : 'calls'} on the next move.</p>}
          {t.lastCall && <p><b>{t.lastCall.san}</b>: {t.lastCall.right.length ? `${t.lastCall.right.join(', ')} called it` : 'nobody saw that coming'} ({t.lastCall.right.length}/{t.lastCall.total})</p>}
        </section>
        <div className={`chatwrap${sheet ? ' open' : ''}`}><Chat live={live} send={send} onClose={sheet ? () => setSheet(false) : undefined} /></div>
      </aside>
      <button className="chatfab" onClick={() => setSheet(true)} aria-label={`Open chat${unread ? `, ${unread} unread` : ''}`}><Icon name="chat" size={24} />{unread > 0 && <b>{unread}</b>}</button>
      {printing && saved && <Receipt game={saved} onClose={() => setPrinting(false)} />}
    </div>
  )
}
