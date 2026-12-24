import { getData } from './store.ts'

let ctx: AudioContext | null = null
export type Sound = 'move' | 'capture' | 'check' | 'win' | 'lose' | 'draw' | 'tick' | 'chat' | 'good' | 'bad' | 'sit'

/** Browsers only allow sound after a tap, so the context wakes up on the first one. */
addEventListener('pointerdown', () => void (ctx ??= new AudioContext()).resume(), { passive: true })

function knock(at: number, freq: number, vol: number) {
  const o = ctx!.createOscillator(), g = ctx!.createGain()
  o.frequency.setValueAtTime(freq, at)
  o.frequency.exponentialRampToValueAtTime(freq * 0.45, at + 0.07)
  g.gain.setValueAtTime(vol, at)
  g.gain.exponentialRampToValueAtTime(0.001, at + 0.1)
  o.connect(g).connect(ctx!.destination)
  o.start(at)
  o.stop(at + 0.11)

  const len = Math.floor(ctx!.sampleRate * 0.03)
  const buf = ctx!.createBuffer(1, len, ctx!.sampleRate)
  const d = buf.getChannelData(0)
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3
  const n = ctx!.createBufferSource(), f = ctx!.createBiquadFilter(), ng = ctx!.createGain()
  n.buffer = buf
  f.type = 'bandpass'
  f.frequency.value = freq * 6
  ng.gain.value = vol * 1.4
  n.connect(f).connect(ng).connect(ctx!.destination)
  n.start(at)
}

/** A spoon against a cup: a few clashing high partials that ring out. */
function clink(at: number, freq: number, vol: number, len = 0.5) {
  for (const [mult, v] of [[1, 1], [2.76, 0.5], [5.4, 0.25]]) {
    const o = ctx!.createOscillator(), g = ctx!.createGain()
    o.frequency.value = freq * mult
    g.gain.setValueAtTime(vol * v, at)
    g.gain.exponentialRampToValueAtTime(0.0008, at + len / Math.sqrt(mult))
    o.connect(g).connect(ctx!.destination)
    o.start(at)
    o.stop(at + len)
  }
}

export function play(sound: Sound) {
  const { muted, volume } = getData().prefs
  if (!ctx || muted || !volume || document.hidden && sound === 'tick') return
  const t = ctx.currentTime, v = volume * 0.5
  const run: Record<Sound, () => void> = {
    move: () => knock(t, 190, v),
    capture: () => (knock(t, 240, v), knock(t + 0.05, 150, v * 1.1)),
    check: () => (knock(t, 190, v), clink(t + 0.03, 1250, v * 0.35)),
    win: () => [784, 988, 1175, 1568].forEach((f, i) => clink(t + i * 0.11, f, v * 0.4, 0.9)),
    lose: () => [392, 330, 262].forEach((f, i) => clink(t + i * 0.16, f, v * 0.45, 0.8)),
    draw: () => [523, 523].forEach((f, i) => clink(t + i * 0.18, f, v * 0.4, 0.7)),
    tick: () => knock(t, 900, v * 0.4),
    chat: () => clink(t, 1900, v * 0.12, 0.18),
    good: () => (clink(t, 1047, v * 0.3), clink(t + 0.08, 1568, v * 0.3)),
    bad: () => knock(t, 95, v * 1.3),
    sit: () => (knock(t, 130, v), clink(t + 0.12, 880, v * 0.3)),
  }
  run[sound]()
}

export const moveSound = (s: { check: string | null; capture: boolean }) => play(s.check ? 'check' : s.capture ? 'capture' : 'move')
