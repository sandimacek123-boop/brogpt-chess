import { useEffect, useRef, useState } from 'react'
import { CHAT_MAX, REACTIONS, type ChatMsg, type ClientMsg } from '../../shared/protocol.ts'
import type { Live } from '../net.ts'
import { update, useData } from '../store.ts'
import { Icon, Mug } from './art.tsx'

const QUICK = ['good luck!', 'nice move', 'oops', 'you got me', 'good game', 'one more?']

export function Chat({ live, send, onClose }: { live: Live; send: (m: ClientMsg) => boolean; onClose?: () => void }) {
  const { prefs } = useData()
  const { you, table, people, chat } = live
  const [text, setText] = useState('')
  const [muted, setMuted] = useState<string[]>([])
  const box = useRef<HTMLDivElement>(null)
  const pinned = useRef(true)
  const lastTyping = useRef(0)
  const blocked = you?.role === 'spectator' && table?.chatLocked
  const seen = chat.filter((m) => !m.from || (!muted.includes(m.from.id) && !(prefs.hideCrowdChat && m.from.role === 'spectator' && m.from.id !== you?.id)))
  const typing = Object.entries(live.typing).filter(([id]) => id !== you?.id && !muted.includes(id)).map(([, t]) => t.name)

  useEffect(() => {
    if (pinned.current && box.current) box.current.scrollTop = box.current.scrollHeight
  }, [seen.length, typing.length])

  const say = (t: string) => {
    if (!t.trim()) return
    pinned.current = true
    if (send({ t: 'chat', text: t })) setText('')
  }
  const avatar = (id: string) => people.find((p) => p.id === id)?.avatar ?? '7-1-0'
  const who = (m: ChatMsg) => {
    if (!m.from) return null
    const isMuted = muted.includes(m.from.id)
    return m.from.id === you?.id ? null : (
      <button className="mute" aria-label={`${isMuted ? 'Unmute' : 'Mute'} ${m.from.name}`} title={`Mute ${m.from.name}`} onClick={() => setMuted((l) => [...l, m.from!.id])}><Icon name="mute" size={15} /></button>
    )
  }
  return (
    <section className="chat" aria-label="Table chat">
      <header>
        <h2>Table chat</h2>
        <button className={`iconbtn${prefs.hideCrowdChat ? ' on' : ''}`} aria-pressed={prefs.hideCrowdChat} title={prefs.hideCrowdChat ? 'Show spectator messages' : 'Hide spectator messages'} aria-label="Hide spectator messages" onClick={() => update((d) => void (d.prefs.hideCrowdChat = !d.prefs.hideCrowdChat))}><Icon name="crowd" /></button>
        {you?.seat && <button className={`iconbtn${table?.chatLocked ? ' on' : ''}`} aria-pressed={table?.chatLocked} title={table?.chatLocked ? 'Let spectators chat' : 'Pause spectator chat'} aria-label="Pause spectator chat" onClick={() => send({ t: 'lock', on: !table?.chatLocked })}><Icon name="lock" /></button>}
        {onClose && <button className="iconbtn" aria-label="Close chat" onClick={onClose}><Icon name="close" /></button>}
      </header>
      <div className="msgs" ref={box} role="log" onScroll={(e) => (pinned.current = e.currentTarget.scrollHeight - e.currentTarget.scrollTop - e.currentTarget.clientHeight < 40)}>
        {seen.map((m) => m.from ? (
          <div key={m.id} className={`msg${m.from.id === you?.id ? ' own' : ''}`}>
            <Mug code={avatar(m.from.id)} size={30} />
            <div>
              <b>{m.from.name}</b><span className={`role ${m.from.role}`}>{m.from.role === 'player' ? 'Player' : 'Spectator'}</span>{who(m)}
              <p>{m.text}</p>
            </div>
          </div>
        ) : <p key={m.id} className="note">{m.text}</p>)}
        {!seen.length && <p className="note">Players and spectators all talk here. Say hi.</p>}
      </div>
      <div className="typing">{typing.length > 0 && `${typing.slice(0, 2).join(' and ')} ${typing.length > 1 ? 'are' : 'is'} typing…`}</div>
      {muted.length > 0 && <button className="link" onClick={() => setMuted([])}>Unmute {muted.length === 1 ? '1 person' : `${muted.length} people`}</button>}
      <div className="reacts">{REACTIONS.map((e) => <button key={e} aria-label={`React ${e}`} onClick={() => send({ t: 'react', emoji: e })}>{e}</button>)}</div>
      {blocked ? <p className="note">The players have paused spectator chat.</p> : (
        <>
          <div className="quick">{QUICK.map((q) => <button key={q} onClick={() => say(q)}>{q}</button>)}</div>
          <form onSubmit={(e) => (e.preventDefault(), say(text))}>
            <input value={text} maxLength={CHAT_MAX} placeholder="Say something" aria-label="Message" enterKeyHint="send" onChange={(e) => {
              setText(e.target.value)
              if (Date.now() - lastTyping.current > 3000 && e.target.value) (lastTyping.current = Date.now(), live.status === 'on' && send({ t: 'typing' }))
            }} />
            <button className="btn main" disabled={!text.trim()}>Send</button>
          </form>
        </>
      )}
    </section>
  )
}
