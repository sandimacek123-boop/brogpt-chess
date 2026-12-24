import { BOARDS } from '../App.tsx'
import { Board } from '../board/Board.tsx'
import { PIECE_SETS, Piece, type PieceSet } from '../board/pieces.tsx'
import { play } from '../sound.ts'
import { update, useData, type Prefs } from '../store.ts'
import { Choice, Switch } from '../ui/common.tsx'

export default function Settings() {
  const { prefs: p } = useData()
  const set = (v: Partial<Prefs>) => update((d) => void Object.assign(d.prefs, v))
  return (
    <div className="split">
      <div className="stack">
        <h1>Settings</h1>
        <section className="panel">
          <h2>Board</h2>
          <div className="themes" role="radiogroup" aria-label="Board colours">
            {Object.entries(BOARDS).map(([id, [name, a, b]]) => <button key={id} role="radio" aria-checked={p.board === id} className={p.board === id ? 'on' : ''} onClick={() => set({ board: id })}><i className="check" style={{ '--a': a, '--b': b } as React.CSSProperties} />{name}</button>)}
            <button role="radio" aria-checked={p.board === 'custom'} className={p.board === 'custom' ? 'on' : ''} onClick={() => set({ board: 'custom' })}><i className="check" style={{ '--a': p.custom[0], '--b': p.custom[1] } as React.CSSProperties} />Your own</button>
          </div>
          {p.board === 'custom' && <div className="row wrap">{(['Light squares', 'Dark squares'] as const).map((label, i) => <label key={label} className="row"><input type="color" value={p.custom[i]} onChange={(e) => set({ custom: (i ? [p.custom[0], e.target.value] : [e.target.value, p.custom[1]]) as [string, string] })} />{label}</label>)}</div>}
          <h2>Pieces</h2>
          <div className="themes" role="radiogroup" aria-label="Pieces">{(Object.keys(PIECE_SETS) as PieceSet[]).map((s) => <button key={s} role="radio" aria-checked={p.pieces === s} className={p.pieces === s ? 'on' : ''} onClick={() => set({ pieces: s })}><Piece type="n" color="w" set={s} />{PIECE_SETS[s]}</button>)}</div>
        </section>
        <section className="panel">
          <h2>Lights and sound</h2>
          <Choice label="Theme" value={p.theme} options={[['dark', 'Late night'], ['light', 'Morning'], ['system', 'Match my device']]} onChange={(theme) => set({ theme })} />
          <Switch label="Sound" on={!p.muted} onChange={(on) => set({ muted: !on })} />
          <label className="sliders"><span>Volume <b>{Math.round(p.volume * 100)}%</b></span><input type="range" min="0" max="1" step="0.05" value={p.volume} disabled={p.muted} onChange={(e) => set({ volume: Number(e.target.value) })} onPointerUp={() => play('capture')} onKeyUp={() => play('capture')} /></label>
          <h3>Piece movement</h3>
          <Choice label="Animation speed" value={p.anim} options={[[0, 'Instant'], [100, 'Quick'], [180, 'Normal'], [380, 'Slow']]} onChange={(anim) => set({ anim })} />
        </section>
        <section className="panel" style={{ gap: 2 }}>
          <h2>Playing</h2>
          <Switch label="Show where a piece can go" on={p.dots} onChange={(dots) => set({ dots })} />
          <Switch label="Show coordinates" on={p.coords} onChange={(coords) => set({ coords })} />
          <Switch label="Premoves" hint="Move during your opponent’s turn and it plays right after theirs." on={p.premove} onChange={(premove) => set({ premove })} />
          <Switch label="Always promote to a queen" on={p.autoQueen} onChange={(autoQueen) => set({ autoQueen })} />
          <Switch label="Confirm every move" hint="Asks before a move is sent. Good for slow games and small screens." on={p.confirm} onChange={(confirm) => set({ confirm })} />
          <Switch label="Hide spectator chat" on={p.hideCrowdChat} onChange={(hideCrowdChat) => set({ hideCrowdChat })} />
        </section>
      </div>
      <div className="stack" style={{ position: 'sticky', top: 84 }}><div className="tabletop slim"><Board fen="r1bq1rk1/pp2bppp/2n1pn2/2pp4/3P4/2N1PN2/PPQ1BPPP/R1B2RK1 w - - 0 9" last="d8c7" label="Preview" /></div></div>
    </div>
  )
}
