import { lazy, Suspense, useEffect } from 'react'
import { Floor } from './pages/Floor.tsx'
import { Table } from './pages/Table.tsx'
import { update, useData } from './store.ts'
import { Icon, Logo, Mug } from './ui/art.tsx'
import { A, Toasts, useUrl } from './ui/common.tsx'

const Regulars = lazy(() => import('./pages/Regulars.tsx'))
const Puzzles = lazy(() => import('./pages/Puzzles.tsx'))
const BackRoom = lazy(() => import('./pages/BackRoom.tsx'))
const Analysis = lazy(() => import('./pages/Analysis.tsx'))
const Profile = lazy(() => import('./pages/Profile.tsx'))
const Settings = lazy(() => import('./pages/Settings.tsx'))
const Credits = lazy(() => import('./pages/Credits.tsx'))

const NAV = [['/', 'floor', 'Floor'], ['/regulars', 'bots', 'Regulars'], ['/puzzles', 'puzzle', 'Puzzles'], ['/back-room', 'learn', 'Back room'], ['/analysis', 'analysis', 'Analysis']] as const

export const BOARDS: Record<string, [string, string, string]> = {
  seaglass: ['Sea glass', '#efe3ca', '#6fa198'],
  espresso: ['Espresso', '#ecd9bd', '#a06f4c'],
  blueberry: ['Blueberry', '#e4e6ee', '#6d7fb0'],
  cherry: ['Cherry pie', '#f5dfd3', '#bf6a66'],
  pistachio: ['Pistachio', '#f3f0d9', '#a3b27a'],
  lavender: ['Lavender', '#ebe3ef', '#9882b0'],
  slate: ['Rainy window', '#d3dbdf', '#6b8290'],
  caramel: ['Caramel', '#fbe7bd', '#d39a4e'],
}

function Page() {
  const url = useUrl()
  const [, area, id] = url.pathname.split('/')
  switch (area) {
    case '': return <Floor />
    case 'table': return <Table key={id} id={id} watch={false} />
    case 'watch': return <Table key={`w${id}`} id={id} watch />
    case 'regulars': return <Regulars key={url.search} />
    case 'puzzles': return <Puzzles key={url.search} />
    case 'back-room': return <BackRoom key={url.search} />
    case 'analysis': return <Analysis key={url.search} />
    case 'profile': return <Profile />
    case 'settings': return <Settings />
    case 'credits': return <Credits />
    default: return <div className="empty"><h1>This door goes nowhere</h1><p>There’s no page here.</p><A to="/" className="btn main">Back to the floor</A></div>
  }
}

export function App() {
  const { prefs, avatar } = useData()
  const { pathname } = useUrl()
  const [, light, dark] = BOARDS[prefs.board] ?? ['', ...prefs.custom]
  useEffect(() => {
    const root = document.documentElement, system = matchMedia('(prefers-color-scheme: light)')
    const apply = () => {
      root.dataset.theme = prefs.theme === 'system' ? (system.matches ? 'light' : 'dark') : prefs.theme
      document.querySelector('meta[name=theme-color]')?.setAttribute('content', root.dataset.theme === 'light' ? '#e3ece8' : '#0b1a1e')
    }
    apply()
    root.style.setProperty('--light', light)
    root.style.setProperty('--dark', dark)
    system.addEventListener('change', apply)
    return () => system.removeEventListener('change', apply)
  }, [prefs.theme, light, dark])
  const here = (to: string) => (to === '/' ? pathname === '/' : pathname.startsWith(to))
  const inGame = /^\/(table|watch)\//.test(pathname)
  return (
    <>
      <a className="skip" href="#main">Skip to content</a>
      <header className="top">
        <A to="/" className="brand"><Logo /><span>BroGPT Chess</span></A>
        <nav className={`nav${inGame ? ' ingame' : ''}`} aria-label="Main">
          {NAV.map(([to, icon, label]) => <A key={to} to={to} className={here(to) ? 'on' : ''} aria-current={here(to) ? 'page' : undefined}><Icon name={icon} /><span>{label}</span></A>)}
        </nav>
        <div className="tools">
          <button className="iconbtn" aria-pressed={prefs.muted} aria-label={prefs.muted ? 'Turn sound on' : 'Mute'} onClick={() => update((d) => void (d.prefs.muted = !d.prefs.muted))}><Icon name={prefs.muted ? 'mute' : 'sound'} /></button>
          <A to="/settings" className={`iconbtn${here('/settings') ? ' on' : ''}`} aria-label="Settings"><Icon name="settings" /></A>
          <A to="/profile" className="me" aria-label="Your profile"><Mug code={avatar} size={36} /></A>
        </div>
      </header>
      <main id="main"><Suspense fallback={<div className="empty"><div className="steam" /></div>}><Page /></Suspense></main>
      <footer className="foot"><A to="/credits">Credits and licences</A></footer>
      <Toasts />
    </>
  )
}
