import { useEffect, useRef, useState } from 'react'
import type { ChatMsg, ClientMsg, FloorTable, Person, PublicTable, ServerMsg, TableConfig } from '../shared/protocol.ts'
import { play } from './sound.ts'
import { getData, toast } from './store.ts'

const wsUrl = (path: string) => `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}${path}`

/** Keeps a socket open, retrying with a growing delay. Returns a cleanup function. */
function stayConnected(path: string, on: { open?: (ws: WebSocket) => void; message: (data: any) => void; status: (s: 'on' | 'off' | 'gone') => void }) {
  let ws: WebSocket, tries = 0, timer = 0, beat = 0, done = false, everOpen = false
  const connect = () => {
    let alive = true
    ws = new WebSocket(wsUrl(path))
    ws.onopen = () => {
      tries = 0
      everOpen = true
      on.status('on')
      on.open?.(ws)
      // The server answers "ping" without waking up, so silence means the line is dead.
      beat = window.setInterval(() => {
        if (!alive) return ws.close()
        alive = false
        ws.send('ping')
      }, 15_000)
    }
    ws.onmessage = (e) => {
      alive = true
      if (e.data !== 'pong') on.message(JSON.parse(e.data))
    }
    ws.onclose = () => {
      clearInterval(beat)
      if (done) return
      tries++
      on.status(!everOpen && tries > 3 ? 'gone' : 'off')
      timer = window.setTimeout(connect, Math.min(8000, 400 * 2 ** tries))
    }
  }
  connect()
  const wake = () => {
    if (document.visibilityState === 'visible' && ws.readyState > 1) (clearTimeout(timer), connect())
  }
  document.addEventListener('visibilitychange', wake)
  return () => {
    done = true
    clearTimeout(timer)
    clearInterval(beat)
    document.removeEventListener('visibilitychange', wake)
    ws.close()
  }
}

export interface Live {
  status: 'joining' | 'on' | 'off' | 'gone'
  you: Person | null
  table: PublicTable | null
  /** Server clock minus local clock. */
  skew: number
  people: Person[]
  chat: ChatMsg[]
  typing: Record<string, { name: string; until: number }>
  floats: { key: number; id: string; emoji: string }[]
}

export function useTable(id: string, watch: boolean) {
  const [live, setLive] = useState<Live>({ status: 'joining', you: null, table: null, skew: 0, people: [], chat: [], typing: {}, floats: [] })
  const socket = useRef<WebSocket | null>(null)
  useEffect(() => {
    let myId = ''
    const patch = (p: Partial<Live> | ((l: Live) => Partial<Live>)) => setLive((l) => ({ ...l, ...(typeof p === 'function' ? p(l) : p) }))
    return stayConnected(`/api/tables/${id}`, {
      status: (status) => patch((l) => ({ status: status === 'on' && !l.table ? 'joining' : status })),
      open(ws) {
        socket.current = ws
        const { token, name, avatar } = getData()
        ws.send(JSON.stringify({ t: 'hello', token, name, avatar, watch } satisfies ClientMsg))
      },
      message(m: ServerMsg) {
        switch (m.t) {
          case 'welcome':
            myId = m.you.id
            return patch({ status: 'on', you: m.you, table: m.table, skew: m.table.now - Date.now(), people: m.people, chat: m.chat })
          case 'table':
            return patch({ table: m.table, skew: m.table.now - Date.now() })
          case 'people':
            return patch({ people: m.people })
          case 'chat':
            if (m.msg.from && m.msg.from.id !== myId) play('chat')
            return patch((l) => {
              const { [m.msg.from?.id ?? '']: _, ...typing } = l.typing
              return { chat: [...l.chat.filter((c) => c.id !== m.msg.id), m.msg].slice(-200), typing }
            })
          case 'react': {
            const key = Math.random()
            setTimeout(() => patch((l) => ({ floats: l.floats.filter((f) => f.key !== key) })), 2200)
            return patch((l) => ({ floats: [...l.floats.slice(-20), { key, id: m.id, emoji: m.emoji }] }))
          }
          case 'typing':
            setTimeout(() => patch((l) => ({ typing: Object.fromEntries(Object.entries(l.typing).filter(([, t]) => t.until > Date.now())) })), 4100)
            return patch((l) => ({ typing: { ...l.typing, [m.id]: { name: m.name, until: Date.now() + 4000 } } }))
          case 'error':
            return toast(m.text)
        }
      },
    })
  }, [id, watch])
  const send = (m: ClientMsg) => {
    if (socket.current?.readyState === WebSocket.OPEN) return socket.current.send(JSON.stringify(m)), true
    toast("You're offline. Reconnecting…")
    return false
  }
  return { live, send }
}

export function useFloor() {
  const [tables, set] = useState<FloorTable[] | null>(null)
  useEffect(() => stayConnected('/api/floor', { message: set, status: (s) => s === 'gone' && set([]) }), [])
  return tables
}

export async function openTable(config: TableConfig): Promise<string> {
  const { token, name, avatar } = getData()
  const res = await fetch('/api/tables', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ config, token, name, avatar }) })
  const body = (await res.json().catch(() => ({}))) as { id?: string; error?: string }
  if (!res.ok || !body.id) throw new Error(body.error ?? 'The café is not answering. Try again in a moment.')
  return body.id
}
