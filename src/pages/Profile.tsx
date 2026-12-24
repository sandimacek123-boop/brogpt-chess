import { useMemo, useRef, useState } from 'react'
import { download, pgnOf, replay, scoreText, today } from '../lib.ts'
import { BADGES, exportData, importData, resetData, toast, update, useData, type SavedGame } from '../store.ts'
import { Icon, MUG_COLORS, Mug } from '../ui/art.tsx'
import { A, Choice } from '../ui/common.tsx'

const outcome = (g: SavedGame) => (!g.result.winner ? 'draw' : g.result.winner === g.mine ? 'win' : 'loss')
const toPgn = (g: SavedGame) => pgnOf({ ...g, sans: replay(g.startFen, g.moves, g.rules).slice(1).map((s) => s.san!), score: scoreText(g.result.winner) })

function Record({ label, games }: { label: string; games: SavedGame[] }) {
  const n = { win: 0, draw: 0, loss: 0 }
  for (const g of games) n[outcome(g)]++
  return (
    <div>
      <div className="row" style={{ justifyContent: 'space-between' }}><b>{label}</b><span>{n.win} won, {n.draw} drawn, {n.loss} lost</span></div>
      <div className="wdl" role="img" aria-label={`${label}: ${n.win} wins, ${n.draw} draws, ${n.loss} losses`}>{games.length ? <>{n.win > 0 && <i className="w" style={{ flex: n.win }} />}{n.draw > 0 && <i style={{ flex: n.draw }} />}{n.loss > 0 && <i className="l" style={{ flex: n.loss }} />}</> : <i style={{ flex: 1, opacity: 0.3 }} />}</div>
    </div>
  )
}

export default function Profile() {
  const d = useData()
  const [c, f, t] = d.avatar.split('-').map(Number)
  const [mode, setMode] = useState<'all' | 'table' | 'bot'>('all')
  const [res, setRes] = useState<'all' | 'win' | 'draw' | 'loss'>('all')
  const [show, setShow] = useState(20)
  const [sure, setSure] = useState(false)
  const file = useRef<HTMLInputElement>(null)
  const list = useMemo(() => d.games.filter((g) => (mode === 'all' || g.mode === mode) && (res === 'all' || outcome(g) === res)), [d.games, mode, res])
  const mug = (part: number, v: number) => update((x) => void (x.avatar = [c, f, t].map((o, i) => (i === part ? v : o)).join('-')))
  const row = (label: string, part: number, count: number, code: (i: number) => React.ReactNode, now: number) => (
    <div className="swatches" role="radiogroup" aria-label={label}>{Array.from({ length: count }, (_, i) => <button key={i} role="radio" aria-checked={now === i} aria-label={`${label} ${i + 1}`} className={now === i ? 'on' : ''} onClick={() => mug(part, i)}>{code(i)}</button>)}</div>
  )
  return (
    <div className="sheet">
      <section className="panel mugmaker">
        <Mug code={d.avatar} size={148} />
        <div className="stack">
          <label><h3>Your name</h3><input value={d.name} maxLength={18} placeholder="Guest" onChange={(e) => update((x) => void (x.name = e.target.value))} /></label>
          {row('Mug colour', 0, 8, (i) => <i style={{ width: 28, height: 28, borderRadius: 8, background: MUG_COLORS[i] }} />, c)}
          {row('Face', 1, 6, (i) => <Mug code={`${c}-${i}-${t}`} size={34} />, f)}
          {row('Topping', 2, 6, (i) => <Mug code={`${c}-${f}-${i}`} size={34} />, t)}
        </div>
      </section>

      <section className="panel">
        <h2 className="title" style={{ margin: 0 }}>Your numbers</h2>
        <div className="bigstat">
          <div><b>{d.botRating}</b><span>Rating with the regulars</span></div><div><b>{d.puzzle.rating}</b><span>Puzzle rating</span></div>
          <div><b>{d.days.last === today() || d.days.run ? d.days.run : 0}</b><span>Days in a row, best {d.days.best}</span></div><div><b>{d.games.length}</b><span>Games kept</span></div>
        </div>
        <Record label="Everything" games={d.games} />
        <Record label="With friends" games={d.games.filter((g) => g.mode === 'table')} />
        <Record label="As White" games={d.games.filter((g) => g.mine === 'w')} />
        <Record label="As Black" games={d.games.filter((g) => g.mine === 'b')} />
      </section>

      <section className="panel">
        <h2 className="title" style={{ margin: 0 }}>Past games</h2>
        <div className="row wrap">
          <Choice label="Who against" value={mode} options={[['all', 'All'], ['table', 'Friends'], ['bot', 'Regulars']]} onChange={setMode} />
          <Choice label="Result" value={res} options={[['all', 'Any result'], ['win', 'Won'], ['draw', 'Drawn'], ['loss', 'Lost']]} onChange={setRes} />
        </div>
        {list.length ? (
          <div className="scroll"><table className="history">
            <thead><tr><th scope="col">Players</th><th scope="col">Result</th><th scope="col">Moves</th><th scope="col">Clock</th><th scope="col">Date</th><th /></tr></thead>
            <tbody>{list.slice(0, show).map((g) => (
              <tr key={g.id}>
                <td><A to={`/analysis?game=${g.id}`}>{g.white} vs {g.black}</A></td>
                <td className={outcome(g)}>{{ win: 'Won', draw: 'Drew', loss: 'Lost' }[outcome(g)]}, {g.result.reason}</td>
                <td>{Math.ceil(g.moves.length / 2)}</td><td>{g.tc}</td><td>{new Date(g.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</td>
                <td><button className="iconbtn" aria-label={`Download PGN of ${g.white} vs ${g.black}`} onClick={() => download('brogpt-chess.pgn', toPgn(g))}><Icon name="save" /></button></td>
              </tr>
            ))}</tbody>
          </table></div>
        ) : <p className="note">{d.games.length ? 'Nothing matches those filters.' : 'No games yet. The first one shows up here when you finish it.'}</p>}
        <div className="row wrap">
          {list.length > show && <button className="btn" onClick={() => setShow(show + 30)}>Show more</button>}
          {list.length > 0 && <button className="btn" onClick={() => download('brogpt-chess-games.pgn', list.map(toPgn).join('\n'))}><Icon name="save" />Download these as PGN</button>}
        </div>
      </section>

      <section className="panel">
        <h2 className="title" style={{ margin: 0 }}>Badges <small style={{ fontSize: '1rem', color: 'var(--soft)' }}>{Object.keys(d.badges).length} of {Object.keys(BADGES).length}</small></h2>
        <div className="badges">{Object.entries(BADGES).map(([id, b]) => <div key={id} className={`badge${d.badges[id] ? ' got' : ''}`}><i><Icon name={d.badges[id] ? 'check' : 'lock'} /></i><div><b>{b.name}</b><span>{b.how}</span></div></div>)}</div>
      </section>

      <section className="panel">
        <h2 className="title" style={{ margin: 0 }}>Backup</h2>
        <p>Your games and stats live in this browser only. Save a copy before you switch devices or clear your history.</p>
        <div className="row wrap">
          <button className="btn main" onClick={() => download(`brogpt-chess-${today()}.json`, exportData())}><Icon name="save" />Save a backup</button>
          <button className="btn" onClick={() => file.current?.click()}>Restore a backup</button>
          <input ref={file} type="file" accept="application/json,.json" hidden onChange={async (e) => {
            const picked = e.target.files?.[0]
            e.target.value = ''
            try {
              if (picked) importData(await picked.text()), toast('Backup restored')
            } catch {
              toast('That file isn’t a BroGPT Chess backup')
            }
          }} />
          {sure ? <><button className="btn danger" onClick={() => (resetData(), setSure(false), toast('Clean slate'))}>Yes, erase everything</button><button className="btn" onClick={() => setSure(false)}>Keep it</button></> : <button className="btn" onClick={() => setSure(true)}>Erase my data</button>}
        </div>
      </section>
    </div>
  )
}
