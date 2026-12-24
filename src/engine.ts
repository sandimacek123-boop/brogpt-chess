export interface Line {
  /** Centipawns from white's side, or null when mate is on the board. */
  cp: number | null
  /** Moves to mate, positive when white mates. */
  mate: number | null
  pv: string[]
  depth: number
}
export interface Limits {
  depth?: number
  movetime?: number
  lines?: number
  /** Playing strength for bots, 1320 to 3190. */
  elo?: number
}

interface Job {
  fen: string
  limits: Limits
  onInfo?: (lines: Line[]) => void
  resolve: (r: { best: string; lines: Line[] }) => void
  reject: (e: Error) => void
  lines: Line[]
  cancelled: boolean
}

/** One Stockfish worker with a queue. The engine only ever thinks about one position. */
class Engine {
  private worker: Worker | null = null
  private ready: Promise<void> | null = null
  private queue: Job[] = []
  private job: Job | null = null

  private boot(): Promise<void> {
    return (this.ready ??= new Promise((ok, fail) => {
      const w = (this.worker = new Worker('/engine/stockfish.js'))
      w.onerror = (e) => {
        const err = new Error(e.message || 'The engine crashed.')
        fail(err)
        for (const j of [this.job, ...this.queue]) j?.reject(err)
        this.job = null
        this.queue = []
        this.ready = null
        w.terminate()
      }
      w.onmessage = (e) => {
        const line = String(e.data)
        if (line === 'uciok') w.postMessage('isready')
        else if (line === 'readyok') ok()
        else this.read(line)
      }
      w.postMessage('uci')
    }))
  }

  go(fen: string, limits: Limits, onInfo?: (lines: Line[]) => void): { done: Promise<{ best: string; lines: Line[] }>; stop: () => void } {
    let job!: Job
    const done = new Promise<{ best: string; lines: Line[] }>((resolve, reject) => {
      job = { fen, limits, onInfo, resolve, reject, lines: [], cancelled: false }
    })
    this.queue.push(job)
    this.boot().then(() => this.next(), () => {})
    return {
      done,
      stop: () => {
        job.cancelled = true
        if (this.job === job) this.worker?.postMessage('stop')
      },
    }
  }

  private next(): void {
    if (this.job) return
    const job = this.queue.shift()
    if (!job) return
    if (job.cancelled) {
      job.resolve({ best: '', lines: [] })
      return this.next()
    }
    this.job = job
    const { depth, movetime, lines = 1, elo } = job.limits
    const say = (s: string) => this.worker!.postMessage(s)
    say(`setoption name MultiPV value ${lines}`)
    say(`setoption name UCI_LimitStrength value ${elo ? 'true' : 'false'}`)
    if (elo) say(`setoption name UCI_Elo value ${elo}`)
    say(`position fen ${job.fen}`)
    say(`go${depth ? ` depth ${depth}` : ''}${movetime ? ` movetime ${movetime}` : ''}`)
  }

  private read(line: string) {
    const job = this.job
    if (!job) return
    if (line.startsWith('bestmove')) {
      this.job = null
      const best = line.split(' ')[1]
      job.resolve({ best: best === '(none)' ? '' : best, lines: job.lines })
      return this.next()
    }
    const m = line.match(/^info depth (\d+) .*?multipv (\d+) .*?score (cp|mate) (-?\d+)(?! (?:lower|upper)bound).*? pv (.+)$/)
    if (!m || / (lower|upper)bound /.test(line)) return
    const sign = job.fen.split(' ')[1] === 'w' ? 1 : -1
    const value = Number(m[4]) * sign
    job.lines[Number(m[2]) - 1] = { cp: m[3] === 'cp' ? value : null, mate: m[3] === 'mate' ? value : null, pv: m[5].split(' '), depth: Number(m[1]) }
    if (!job.cancelled) job.onInfo?.(job.lines.filter(Boolean))
  }
}

export const engine = new Engine()

/** White's winning chances, 0 to 100. */
export function winChance(l: Pick<Line, 'cp' | 'mate'> | undefined): number {
  if (!l) return 50
  if (l.mate !== null) return l.mate > 0 ? 100 : 0
  return 100 / (1 + Math.exp(-(l.cp ?? 0) / 270))
}

export const evalText = (l: Pick<Line, 'cp' | 'mate'> | undefined) =>
  !l ? '–' : l.mate !== null ? `${l.mate < 0 ? '-' : ''}M${Math.abs(l.mate)}` : `${(l.cp ?? 0) > 0 ? '+' : ''}${((l.cp ?? 0) / 100).toFixed(1)}`
