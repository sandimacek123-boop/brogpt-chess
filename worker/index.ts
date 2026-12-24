import { parseConfig } from '../shared/table.ts'
import type { Env } from './env.ts'

export { Floor } from './lobby.ts'
export { Room } from './room.ts'

const ID = /^[a-z2-9]{10}$/
const LETTERS = 'abcdefghijkmnpqrstuvwxyz23456789' // 32 easy-to-read characters, so a byte maps on evenly

const newId = () => [...crypto.getRandomValues(new Uint8Array(10))].map((b) => LETTERS[b % 32]).join('')
const problem = (text: string, status: number) => Response.json({ error: text }, { status })

async function openTable(req: Request, env: Env): Promise<Response> {
  if (Number(req.headers.get('content-length') ?? 0) > 4000) return problem('Too much data.', 413)
  let body: any
  try {
    body = await req.json()
  } catch {
    return problem('Bad request.', 400)
  }
  if (typeof body?.token !== 'string' || body.token.length < 16 || body.token.length > 100) return problem('Bad seat key.', 400)
  let config
  try {
    config = parseConfig(body.config)
  } catch (e) {
    return problem((e as Error).message, 400)
  }
  const id = newId()
  await env.ROOM.getByName(id).create(id, config, body.token, body.name, body.avatar)
  return Response.json({ id })
}

/** Serves the app with a preview card that names the host, for chat apps that unfurl links. */
async function tablePage(req: Request, env: Env, id: string): Promise<Response> {
  const page = await env.ASSETS.fetch(new URL('/', req.url))
  const info = ID.test(id) ? await env.ROOM.getByName(id).peek() : null
  if (!info) return page
  const clock = info.base === null ? 'no clock' : `${info.base / 60}+${info.inc}`
  const title = info.guest ? `${info.host} vs ${info.guest}` : `${info.host} saved you a seat`
  const text = info.guest ? `Watch the game live at BroGPT Chess (${clock}).` : `Tap to sit down and play (${clock}). No signup.`
  const set = (value: string) => ({ element: (e: Element) => void e.setAttribute('content', value) })
  return new HTMLRewriter()
    .on('meta[property="og:title"]', set(title))
    .on('meta[property="og:description"]', set(text))
    .on('meta[property="og:image"]', set(new URL('/og.png', req.url).href))
    .transform(page)
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url)
    const [, area, a, b] = url.pathname.split('/')
    if (area === 'table' || area === 'watch') return tablePage(req, env, a ?? '')
    if (area !== 'api') return env.ASSETS.fetch(req)

    // Browsers send Origin on every POST and WebSocket, so this keeps other sites from using the API.
    const origin = req.headers.get('origin')
    if (origin && origin !== url.origin) return problem('Wrong site.', 403)
    if (a === 'tables' && !b && req.method === 'POST') return openTable(req, env)
    if (req.headers.get('upgrade') !== 'websocket') return problem('Not found.', 404)
    if (a === 'floor') return env.FLOOR.getByName('floor').fetch(req)
    if (a === 'tables' && ID.test(b ?? '')) return env.ROOM.getByName(b).fetch(req)
    return problem('Not found.', 404)
  },
} satisfies ExportedHandler<Env>
