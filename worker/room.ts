import { DurableObject } from 'cloudflare:workers'
import { REACTIONS, type ChatMsg, type ClientMsg, type Person, type ServerMsg, type TableConfig } from '../shared/protocol.ts'
import { act, checkFlag, cleanAvatar, cleanName, createTable, describeResult, flagAt, gameOf, guess, publicTable, say, seatOf, sitDown, type PlayerAction, type TableState } from '../shared/table.ts'
import type { Env } from './env.ts'

const KEEP = 30 * 24 * 3600_000
const MAX_SOCKETS = 200
const PLAYER_ACTIONS = ['move', 'draw', 'takeback', 'resign', 'abort', 'addtime', 'claim', 'rematch']

/** What each socket remembers across hibernation. `budget` refills over time and stops spam. */
interface Tag {
  person: Person | null
  budget: number
  at: number
}

/** Seat keys never leave the browser and this function: everyone else only sees the hash. */
export async function publicId(token: string): Promise<string> {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))
  return [...new Uint8Array(hash).slice(0, 8)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

export class Room extends DurableObject<Env> {
  private s: TableState | undefined

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env)
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'))
    ctx.blockConcurrencyWhile(async () => {
      this.s = await ctx.storage.get<TableState>('table')
    })
  }

  async create(id: string, config: TableConfig, token: string, name: string, avatar: string) {
    if (this.s) throw new Error('Table already exists')
    const host = { id: await publicId(token), name: cleanName(name), avatar: cleanAvatar(avatar), leftAt: null }
    this.s = createTable(id, config, host, Date.now())
    await this.save()
  }

  /** For the link preview card. */
  async peek() {
    return this.s ? { host: this.s.seats.host.name, guest: this.s.seats.guest?.name ?? null, base: this.s.config.base, inc: this.s.config.inc } : null
  }

  async fetch(): Promise<Response> {
    if (!this.s) return new Response('No such table', { status: 404 })
    if (this.ctx.getWebSockets().length >= MAX_SOCKETS) return new Response('Table is full', { status: 503 })
    const { 0: client, 1: server } = new WebSocketPair()
    this.ctx.acceptWebSocket(server)
    server.serializeAttachment({ person: null, budget: 12, at: Date.now() } satisfies Tag)
    return new Response(null, { status: 101, webSocket: client })
  }

  async webSocketMessage(ws: WebSocket, data: string | ArrayBuffer) {
    const s = this.s
    if (!s || typeof data !== 'string' || data.length > 2000) return ws.close(1008, 'Bad message')
    let msg: ClientMsg
    try {
      msg = JSON.parse(data)
    } catch {
      return ws.close(1008, 'Bad message')
    }
    const now = Date.now()
    const tag = ws.deserializeAttachment() as Tag
    tag.budget = Math.min(12, tag.budget + (now - tag.at) / 700) - 1
    tag.at = now
    if (tag.budget < 0) {
      ws.serializeAttachment(tag)
      return this.send(ws, { t: 'error', text: 'Slow down a little.' })
    }

    if (msg.t === 'hello') {
      if (typeof msg.token !== 'string' || msg.token.length < 16) return ws.close(1008, 'Bad seat key')
      const seat = { id: await publicId(msg.token), name: cleanName(msg.name), avatar: cleanAvatar(msg.avatar), leftAt: null }
      const isNew = !seatOf(s, seat.id)
      const sat = msg.watch && isNew ? null : sitDown(s, seat)
      tag.person = { id: seat.id, name: seat.name, avatar: seat.avatar, role: sat ? 'player' : 'spectator', ...(sat && { seat: sat }) }
      ws.serializeAttachment(tag)
      if (sat && isNew) this.announce(`${seat.name} sat down. Game on.`)
      checkFlag(s, now)
      this.send(ws, { t: 'welcome', you: tag.person, table: publicTable(s, now), people: this.people(), chat: s.chat })
      this.sendAll({ t: 'people', people: this.people() })
      if (sat) this.sendAll({ t: 'table', table: publicTable(s, now) })
      return this.save()
    }

    ws.serializeAttachment(tag)
    const me = tag.person
    if (!me) return ws.close(1008, 'Say hello first')
    let problem: string | null = null

    if (PLAYER_ACTIONS.includes(msg.t)) {
      if (!me.seat) problem = "You're watching this one."
      else {
        const before = { over: !!s.result, game: s.gameNo, draw: s.drawBy, takeback: s.takebackBy, rematch: s.rematchBy, moves: s.moves.length }
        problem = act(s, me.seat, msg as PlayerAction, now)
        if (s.result && !before.over) this.announce(`${describeResult(s)}.`)
        else if (s.gameNo !== before.game) this.announce(`Rematch! Game ${s.gameNo}, colours swapped.`)
        else if (s.drawBy && !before.draw) this.announce(`${me.name} offers a draw.`)
        else if (s.takebackBy && !before.takeback) this.announce(`${me.name} asks for a takeback.`)
        else if (s.rematchBy && !before.rematch) this.announce(`${me.name} wants a rematch.`)
        else if (s.moves.length < before.moves && s.gameNo === before.game) this.announce('Move taken back.')
        else if (msg.t === 'addtime' && !problem) this.announce(`${me.name} gave 15 seconds.`)
      }
    } else if (msg.t === 'guess') {
      problem = guess(s, me.id, me.name, String(msg.uci).slice(0, 5), msg.ply)
    } else if (msg.t === 'chat') {
      const said = say(s, { id: me.id, name: me.name, role: me.role }, msg.text, now)
      if (typeof said === 'string') problem = said
      else {
        this.sendAll({ t: 'chat', msg: said })
        return this.save()
      }
    } else if (msg.t === 'react') {
      if (REACTIONS.includes(msg.emoji)) this.sendAll({ t: 'react', id: me.id, emoji: msg.emoji })
      return
    } else if (msg.t === 'typing') {
      return this.sendAll({ t: 'typing', id: me.id, name: me.name }, ws)
    } else if (msg.t === 'lock' && me.seat) {
      s.chatLocked = msg.on === true
      this.announce(s.chatLocked ? 'Spectator chat is paused.' : 'Spectator chat is open.')
    } else if (msg.t === 'public' && me.seat === 'host') {
      s.config.public = msg.on === true
    } else return

    if (problem) this.send(ws, { t: 'error', text: problem })
    this.sendAll({ t: 'table', table: publicTable(s, now) })
    await this.save()
  }

  async webSocketClose(ws: WebSocket) {
    ws.close()
    await this.left(ws)
  }

  async webSocketError(ws: WebSocket) {
    await this.left(ws)
  }

  private async left(ws: WebSocket) {
    const s = this.s
    const me = (ws.deserializeAttachment() as Tag | null)?.person
    if (!s || !me) return
    const people = this.people(ws)
    this.sendAll({ t: 'people', people }, ws)
    if (me.seat && !people.some((p) => p.id === me.id)) {
      s.seats[me.seat]!.leftAt = Date.now()
      this.sendAll({ t: 'table', table: publicTable(s, Date.now()) }, ws)
    }
    await this.save()
  }

  async alarm() {
    const s = this.s
    if (!s) return
    const now = Date.now()
    if (now - s.lastActive >= KEEP) {
      await this.env.FLOOR.getByName('floor').remove(s.id)
      this.s = undefined
      return this.ctx.storage.deleteAll()
    }
    if (checkFlag(s, now)) {
      this.announce(`${describeResult(s)}.`)
      this.sendAll({ t: 'table', table: publicTable(s, now) })
      return this.save()
    }
    await this.setAlarm()
  }

  private async save() {
    const s = this.s!
    s.lastActive = Date.now()
    await this.ctx.storage.put('table', s)
    await this.setAlarm()
    const floor = this.env.FLOOR.getByName('floor')
    const anyone = this.people().some((p) => p.seat)
    if (s.config.public && !s.result && anyone) {
      await floor.put({
        id: s.id, host: s.seats.host.name, guest: s.seats.guest?.name ?? null,
        fen: gameOf(s).chess.fen(), lastMove: s.moves.at(-1) ?? null,
        base: s.config.base, inc: s.config.inc, rules: s.config.rules,
        watching: this.people().filter((p) => !p.seat).length, at: s.lastActive,
      })
      this.listed = true
    } else if (this.listed !== false) {
      await floor.remove(s.id)
      this.listed = false
    }
  }
  /** undefined after waking up, when we don't know yet. */
  private listed: boolean | undefined

  private setAlarm() {
    const s = this.s!
    return this.ctx.storage.setAlarm(Math.min(flagAt(s) ?? Infinity, s.lastActive + KEEP))
  }

  private announce(text: string) {
    const msg = say(this.s!, null, text, Date.now()) as ChatMsg
    this.sendAll({ t: 'chat', msg })
  }

  private people(except?: WebSocket): Person[] {
    const seen = new Map<string, Person>()
    for (const ws of this.ctx.getWebSockets()) {
      const p = ws === except || ws.readyState !== WebSocket.OPEN ? null : (ws.deserializeAttachment() as Tag).person
      if (p) seen.set(p.id, p)
    }
    return [...seen.values()]
  }

  private send(ws: WebSocket, msg: ServerMsg) {
    if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg))
  }

  private sendAll(msg: ServerMsg, except?: WebSocket) {
    for (const ws of this.ctx.getWebSockets()) {
      if (ws !== except && (ws.deserializeAttachment() as Tag).person) this.send(ws, msg)
    }
  }
}
