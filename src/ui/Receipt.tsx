import { useEffect, useRef, useState } from 'react'
import { download, replay, scoreText, type Step } from '../lib.ts'
import { loadOpenings } from '../openings.ts'
import { reviewGame, worstMove, type Rating, type Review } from '../review.ts'
import type { SavedGame } from '../store.ts'
import { Icon } from './art.tsx'
import { A, Modal } from './common.tsx'

const PRICE: Record<Rating, number> = { kiss: -2.5, clean: 0, house: 0, lukewarm: 0.4, spill: 1.9, tray: 4.5 }
const BILL: [Rating, string][] = [['kiss', "Chef's kiss"], ['house', 'House move'], ['clean', 'Clean move'], ['lukewarm', 'Lukewarm move'], ['spill', 'Spill'], ['tray', 'Dropped tray']]
const money = (n: number) => (n < 0 ? '-' : '') + '€' + Math.abs(n).toFixed(2)

/** The bill for one player: mistakes cost, brilliance is discounted. Free coffee if you won. */
export function bill(counts: Record<Rating, number>, won: boolean) {
  const rows = BILL.filter(([r]) => counts[r]).map(([r, name]) => ({ name, qty: counts[r], sum: counts[r] * PRICE[r] }))
  rows.push({ name: won ? 'Coffee (winner drinks free)' : 'Coffee', qty: 1, sum: won ? 0 : 1.6 })
  return { rows, total: Math.max(0, rows.reduce((n, r) => n + r.sum, 0)) }
}

/** Paints twice: the first pass finds out how long the paper has to be. */
const draw = (canvas: HTMLCanvasElement, g: SavedGame, steps: Step[], r: Review) => void paint(canvas, g, steps, r, paint(canvas, g, steps, r, 1000))

function paint(canvas: HTMLCanvasElement, g: SavedGame, steps: Step[], r: Review, H: number): number {
  const W = 420, L = 28, R = W - 28, mono = '"Courier New", ui-monospace, monospace'
  const { rows, total } = bill(r.counts[g.mine], g.result.winner === g.mine)
  const first = g.startFen.split(' ')[1]
  const label = (i: number) => {
    const n = Math.floor((i + (first === 'b' ? 1 : 0)) / 2) + 1
    return `${n}${(first === 'w') === (i % 2 === 0) ? '.' : '…'} ${steps[i + 1].san}`
  }
  const own = r.moves.flatMap((m, i) => ((first === g.mine) === (i % 2 === 0) ? [{ m, i }] : []))
  const top = own.find((o) => o.m.rating === 'kiss') ?? own.filter((o) => o.m.rating === 'clean' && steps[o.i + 1].capture).at(-1) ?? own.find((o) => o.m.rating === 'clean')
  const low = worstMove(r, first as 'w' | 'b', g.mine)

  const dpr = 2
  canvas.width = W * dpr
  canvas.height = H * dpr
  const c = canvas.getContext('2d')!
  c.scale(dpr, dpr)
  // Paper with a torn zigzag at both ends.
  c.beginPath()
  c.moveTo(0, 8)
  for (let x = 0; x < W; x += 14) c.lineTo(x + 7, 0), c.lineTo(x + 14, 8)
  c.lineTo(W, H - 8)
  for (let x = W; x > 0; x -= 14) c.lineTo(x - 7, H), c.lineTo(x - 14, H - 8)
  c.closePath()
  c.fillStyle = '#fbf6ea'
  c.fill()
  c.fillStyle = '#2a1a12'

  let y = 52
  const text = (s: string, x: number, align: CanvasTextAlign, font: string) => {
    c.font = font
    c.textAlign = align
    c.fillText(s, x, y, W - 56)
  }
  const row = (a: string, b: string, bold = false) => {
    const f = `${bold ? 'bold ' : ''}15px ${mono}`
    c.font = f
    let left = a
    while (c.measureText(left).width > R - L - c.measureText(b).width - 14) left = left.slice(0, -2) + '…'
    text(left, L, 'left', f)
    text(b, R, 'right', f)
    y += 22
  }
  const rule = () => {
    c.setLineDash([4, 4])
    c.strokeStyle = '#2a1a1288'
    c.beginPath()
    c.moveTo(L, y - 6)
    c.lineTo(R, y - 6)
    c.stroke()
    c.setLineDash([])
    y += 16
  }
  text('BroGPT Chess', W / 2, 'center', '30px Caprasimo, serif')
  y += 22
  text('open all night · no tipping the board', W / 2, 'center', `13px ${mono}`)
  y += 26
  text(new Date(g.date).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }), W / 2, 'center', `13px ${mono}`)
  y += 26
  rule()
  row(`White  ${g.white}`, `${r.accuracy.w}%`)
  row(`Black  ${g.black}`, `${r.accuracy.b}%`)
  row(scoreText(g.result.winner), g.result.reason, true)
  if (r.opening) row('Opening', r.opening.length > 24 ? r.opening.slice(0, 23) + '…' : r.opening)
  y += 6
  rule()
  for (const b of rows) row(`${b.qty} x ${b.name}`, money(b.sum))
  y += 6
  rule()
  row('TOTAL', money(total), true)
  y += 6
  rule()
  row('Best move', top ? label(top.i) : '-')
  row('Worst spill', low === null ? 'none, wow' : label(low))
  y += 18
  // A barcode made from the game itself: one bar per move, thicker for longer moves.
  let x = L
  const step = (R - L) / Math.max(24, g.moves.length)
  for (let i = 0; i < Math.max(24, g.moves.length); i++) {
    const m = g.moves[i % Math.max(1, g.moves.length)] ?? 'e2e4'
    c.fillRect(x, y, step * (0.25 + (((m.charCodeAt(0) + m.charCodeAt(3)) % 5) / 5) * 0.6), 46)
    x += step
  }
  y += 70
  text(location.host, W / 2, 'center', `13px ${mono}`)
  return y + 36
}

export function Receipt({ game, onClose }: { game: SavedGame; onClose: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [progress, setProgress] = useState(0)
  const [review, setReview] = useState<Review | null>(null)
  const [error, setError] = useState('')
  const steps = replay(game.startFen, game.moves, game.rules)
  useEffect(() => {
    const stop = new AbortController()
    loadOpenings().catch(() => null)
      .then((book) => reviewGame(steps, book, setProgress, stop.signal, 11))
      .then(async (r) => {
        await document.fonts.load('30px Caprasimo')
        setReview(r)
        draw(canvas.current!, game, steps, r)
      })
      .catch((e) => stop.signal.aborted || setError(e.message))
    return () => stop.abort()
  }, [game.id])

  const first = game.startFen.split(' ')[1] as 'w' | 'b'
  const low = review && worstMove(review, first, game.mine)
  const save = () => canvas.current!.toBlob((b) => b && download('brogpt-chess-receipt.png', b))
  const share = () => canvas.current!.toBlob(async (b) => {
    if (!b) return
    const files = [new File([b], 'receipt.png', { type: 'image/png' })]
    if (navigator.canShare?.({ files })) await navigator.share({ files }).catch(() => {})
    else save()
  })
  return (
    <Modal title="Your receipt" onClose={onClose}>
      {error && <p className="error" role="alert">The printer jammed: {error}</p>}
      {!review && !error && <div className="printing"><progress value={progress} /><p>Printing… {Math.round(progress * 100)}%</p></div>}
      <canvas ref={canvas} className={`receipt${review ? ' out' : ''}`} role="img" aria-label={review ? `Receipt. Accuracy white ${review.accuracy.w} percent, black ${review.accuracy.b} percent.` : undefined} />
      {review && (
        <div className="row wrap">
          <button className="btn main" onClick={share}><Icon name="share" />Share</button>
          <button className="btn" onClick={save}><Icon name="save" />Save image</button>
          <A to={`/analysis?game=${game.id}`} className="btn"><Icon name="analysis" />Full review</A>
          {low !== null && <A to={`/regulars?rewind=${game.id}&ply=${low}`} className="btn"><Icon name="back" />Rewind to the spill</A>}
        </div>
      )}
    </Modal>
  )
}
