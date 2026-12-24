import { DurableObject } from 'cloudflare:workers'
import type { FloorTable } from '../shared/protocol.ts'
import type { Env } from './env.ts'

const STALE = 30 * 60_000
const MAX_TABLES = 60

/** The café floor: a live list of public tables, pushed to everyone on the home page. */
export class Floor extends DurableObject<Env> {
  // shortcut: one object for the whole site, split it by region if the floor ever gets thousands of viewers
  private tables = new Map<string, FloorTable>()

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env)
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'))
    ctx.blockConcurrencyWhile(async () => {
      this.tables = await ctx.storage.list<FloorTable>()
    })
  }

  async fetch(): Promise<Response> {
    const { 0: client, 1: server } = new WebSocketPair()
    this.ctx.acceptWebSocket(server)
    server.send(this.snapshot())
    return new Response(null, { status: 101, webSocket: client })
  }

  async put(table: FloorTable) {
    if (!this.tables.has(table.id) && this.tables.size >= MAX_TABLES) this.prune()
    if (!this.tables.has(table.id) && this.tables.size >= MAX_TABLES) return
    this.tables.set(table.id, table)
    await this.ctx.storage.put(table.id, table)
    this.broadcast()
  }

  async remove(id: string) {
    if (!this.tables.delete(id)) return
    await this.ctx.storage.delete(id)
    this.broadcast()
  }

  private prune() {
    for (const [id, t] of this.tables) {
      if (Date.now() - t.at < STALE) continue
      this.tables.delete(id)
      this.ctx.storage.delete(id)
    }
  }

  private snapshot() {
    this.prune()
    return JSON.stringify([...this.tables.values()].sort((a, b) => b.at - a.at))
  }

  private broadcast() {
    const data = this.snapshot()
    for (const ws of this.ctx.getWebSockets()) ws.send(data)
  }

  webSocketMessage() {}
  webSocketClose(ws: WebSocket) {
    ws.close()
  }
}
