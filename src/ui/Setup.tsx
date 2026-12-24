import { useState } from 'react'
import { RULES, fenProblem, type Color, type OddsPiece, type Rule } from '../../shared/game.ts'
import type { SeatName, TableConfig } from '../../shared/protocol.ts'
import { Piece } from '../board/pieces.tsx'
import { openTable } from '../net.ts'
import { useData } from '../store.ts'
import { Choice, Modal, Switch, go } from './common.tsx'

export const TIMES: [string, number | null, number][] = [['1+0', 60, 0], ['3+2', 180, 2], ['5+0', 300, 0], ['10+0', 600, 0], ['15+10', 900, 10], ['No clock', null, 0]]

export function TimePicker({ base, inc, onChange }: { base: number | null; inc: number; onChange: (base: number | null, inc: number) => void }) {
  const known = TIMES.some(([, b, i]) => b === base && i === inc)
  const [custom, setCustom] = useState(!known)
  return (
    <>
      <div className="choice" role="radiogroup" aria-label="Time">
        {TIMES.map(([label, b, i]) => {
          const on = !custom && b === base && i === inc
          return <button key={label} role="radio" aria-checked={on} className={on ? 'on' : ''} onClick={() => (setCustom(false), onChange(b, i))}>{label}</button>
        })}
        <button role="radio" aria-checked={custom} className={custom ? 'on' : ''} onClick={() => (setCustom(true), onChange(base ?? 420, inc))}>Custom</button>
      </div>
      {custom && (
        <div className="sliders">
          <label>Minutes each <b>{(base ?? 60) / 60}</b><input type="range" min="0.5" max="90" step="0.5" value={(base ?? 60) / 60} onChange={(e) => onChange(Number(e.target.value) * 60, inc)} /></label>
          <label>Extra seconds per move <b>{inc}</b><input type="range" min="0" max="60" value={inc} onChange={(e) => onChange(base ?? 60, Number(e.target.value))} /></label>
        </div>
      )}
    </>
  )
}

export function RuleCards({ rules, only, onChange }: { rules: Rule[]; only?: Rule[]; onChange: (r: Rule[]) => void }) {
  return (
    <div className="cards">
      {(only ?? (Object.keys(RULES) as Rule[])).map((r) => {
        const on = rules.includes(r)
        return (
          <button key={r} className={`card${on ? ' on' : ''}`} aria-pressed={on} onClick={() => onChange(on ? rules.filter((x) => x !== r) : [...rules, r])}>
            <strong>{RULES[r].name}</strong><span>{RULES[r].blurb}</span>
          </button>
        )
      })}
    </div>
  )
}

export function OddsPicker({ piece, seat, them, onChange }: { piece: OddsPiece; seat: SeatName; them: string; onChange: (piece: OddsPiece, seat: SeatName) => void }) {
  const { prefs } = useData()
  return (
    <div className="row wrap">
      <Choice label="Who starts a piece down" value={seat} options={[['host', 'I play without'], ['guest', `${them} plays without`]]} onChange={(s) => onChange(piece, s)} />
      <Choice label="Missing piece" value={piece} options={(['n', 'b', 'r', 'q'] as OddsPiece[]).map((p) => [p, <span className="pc"><Piece type={p} color="w" set={prefs.pieces} /></span>])} onChange={(p) => onChange(p, seat)} />
    </div>
  )
}

export function Setup({ onClose, fen: givenFen = '' }: { onClose: () => void; fen?: string }) {
  const [cfg, setCfg] = useState<TableConfig>({ base: 600, inc: 0, hostColor: 'random', rules: [], oddsPiece: 'n', oddsSeat: 'host', fen: givenFen, public: false })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const set = (p: Partial<TableConfig>) => (setError(''), setCfg((c) => ({ ...c, ...p })))
  const fen = cfg.fen?.trim() ?? ''
  const problem = fen ? fenProblem(fen) : null
  const create = async () => {
    setBusy(true)
    try {
      go(`/table/${await openTable({ ...cfg, fen: fen || undefined })}`)
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }
  return (
    <Modal title="Grab a table" onClose={onClose} wide>
      <h3>Clock</h3>
      <TimePicker base={cfg.base} inc={cfg.inc} onChange={(base, inc) => set({ base, inc })} />
      <h3>Your colour</h3>
      <Choice label="Your colour" value={cfg.hostColor} options={[['w', 'White'], ['random', 'Surprise me'], ['b', 'Black']] as [Color | 'random', string][]} onChange={(hostColor) => set({ hostColor })} />
      <h3>House rules <small>Stack as many as you like</small></h3>
      <RuleCards rules={cfg.rules} onChange={(rules) => set({ rules })} />
      {cfg.rules.includes('odds') && <OddsPicker piece={cfg.oddsPiece!} seat={cfg.oddsSeat!} them="My friend" onChange={(oddsPiece, oddsSeat) => set({ oddsPiece, oddsSeat })} />}
      <details open={!!givenFen}>
        <summary>Start from a custom position</summary>
        <input className="wide" value={cfg.fen} onChange={(e) => set({ fen: e.target.value })} placeholder="Paste a FEN" aria-label="FEN" aria-invalid={!!problem} spellCheck={false} />
        {problem && <p className="error" role="alert">{problem}</p>}
      </details>
      <Switch label="Put it on the café floor" hint="Anyone on the home page can sit down or watch. Off means link only." on={cfg.public} onChange={(on) => set({ public: on })} />
      {error && <p className="error" role="alert">{error}</p>}
      <button className="btn main big" disabled={busy || !!problem} onClick={create}>{busy ? 'Setting the table…' : 'Create link'}</button>
    </Modal>
  )
}
