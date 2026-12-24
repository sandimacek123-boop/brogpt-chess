import type { ReactNode } from 'react'

export const MUG_COLORS = ['#e8735a', '#ffb26b', '#f2d06b', '#8fc1a0', '#6fb3c4', '#8c94d6', '#d58ab8', '#efe3ca']
const INK = '#2a1a12'
const line = { fill: 'none', stroke: INK, strokeWidth: 4, strokeLinecap: 'round', strokeLinejoin: 'round' } as const

const FACES: ReactNode[] = [
  <><circle cx="38" cy="56" r="3.6" /><circle cx="58" cy="56" r="3.6" /><path {...line} d="M42 66q6 6 12 0" /></>,
  <><path {...line} d="M34 57q4-5 8 0M54 57q4-5 8 0" /><path {...line} d="M43 67h10" /></>,
  <><circle cx="38" cy="56" r="3.6" /><path {...line} d="M54 56h8" /><path d="M41 64h14c0 10-14 10-14 0z" /></>,
  <><path {...line} d="M33 50l9 4M63 50l-9 4" /><circle cx="39" cy="58" r="3.4" /><circle cx="57" cy="58" r="3.4" /><path {...line} d="M42 70q6-5 12 0" /></>,
  <><circle cx="38" cy="56" r="7.5" fill="#fff" stroke={INK} strokeWidth="3" /><circle cx="58" cy="56" r="7.5" fill="#fff" stroke={INK} strokeWidth="3" /><circle cx="40" cy="57" r="3" /><circle cx="60" cy="57" r="3" /><circle cx="48" cy="69" r="3.5" /></>,
  <><path d="M30 51h15v6c0 6-15 6-15 0zM51 51h15v6c0 6-15 6-15 0z" /><path {...line} d="M30 52h36M42 68q7 3 12-1" /></>,
]
const TOPS: ReactNode[] = [
  <path {...line} stroke="#c9d6d0" d="M38 28c-5-6 5-8 0-15M56 28c-5-6 5-8 0-15" />,
  <path d="M26 38c-4-9 6-13 11-10 1-9 13-11 17-3 6-4 16 2 14 13z" fill="#fff6e6" stroke={INK} strokeWidth="3.6" strokeLinejoin="round" />,
  <><path d="M60 40L72 12h12" fill="none" stroke={INK} strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" /><path d="M60 40L72 12h12" fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" /></>,
  <path d="M48 38c-2-14 6-24 20-25 1 14-6 24-20 25zM48 38c0-10-6-17-17-18-1 10 6 18 17 18z" fill="#7fb069" stroke={INK} strokeWidth="3.6" strokeLinejoin="round" />,
  <path d="M34 38V16c0-6 14-6 14 0v22z" fill="#d79a55" stroke={INK} strokeWidth="3.6" />,
  <path d="M30 38l6-22 6 12 6-16 6 16 6-12 6 22z" fill="#ffcf5c" stroke={INK} strokeWidth="3.6" strokeLinejoin="round" />,
]

/** A player's avatar: "colour-face-topping", so 288 mugs from three digits. */
export function Mug({ code, size = 40 }: { code: string; size?: number }) {
  const [c, f, t] = code.split('-').map(Number)
  return (
    <svg className="mug" width={size} height={size} viewBox="0 0 100 100" aria-hidden="true">
      {TOPS[t % 6]}
      <path d="M72 50c20-4 20 26-2 25" fill="none" stroke={INK} strokeWidth="11" strokeLinecap="round" />
      <path d="M72 50c20-4 20 26-2 25" fill="none" stroke={MUG_COLORS[c % 8]} strokeWidth="4.5" strokeLinecap="round" />
      <path d="M22 37h52v38c0 9-6 15-15 15H37c-9 0-15-6-15-15z" fill={MUG_COLORS[c % 8]} stroke={INK} strokeWidth="4" strokeLinejoin="round" />
      <g fill={INK}>{FACES[f % 6]}</g>
    </svg>
  )
}

const P = { stroke: INK, strokeWidth: 2.6, strokeLinejoin: 'round', strokeLinecap: 'round' } as const
const Eyes = ({ y = 48, gap = 11, r = 2.8 }) => <><circle cx={50 - gap} cy={y} r={r} fill={INK} /><circle cx={50 + gap} cy={y} r={r} fill={INK} /></>

const PORTRAITS: Record<string, [string, ReactNode]> = {
  zrno: ['#7f4f2f', <>
    <ellipse cx="50" cy="55" rx="27" ry="33" fill="#c98a54" {...P} transform="rotate(10 50 55)" />
    <path d="M60 24c-14 14 6 26-8 34-10 7 2 18-6 29" fill="none" {...P} strokeOpacity=".5" />
    <circle cx="39" cy="50" r="6" fill="#fff" {...P} /><circle cx="61" cy="52" r="6" fill="#fff" {...P} />
    <circle cx="40" cy="51" r="2.6" fill={INK} /><circle cx="60" cy="53" r="2.6" fill={INK} />
    <path d="M43 65q7 7 13 1" fill="none" {...P} /><path d="M50 22c2-9 10-10 14-7-2 7-8 9-14 7z" fill="#7fb069" {...P} />
  </>],
  burek: ['#d9a441', <>
    <circle cx="50" cy="56" r="32" fill="#f0bd62" {...P} />
    <path d="M50 28a28 28 0 1 1-26 20M50 38a18 18 0 1 1-17 13" fill="none" {...P} stroke="#b77a2c" strokeWidth="4" />
    <circle cx="50" cy="57" r="17" fill="#f7d58d" {...P} />
    <Eyes y={54} gap={7} /><path d="M43 62h14c0 8-14 8-14 0z" fill="#8c2f22" {...P} />
    <path d="M26 82l8 6M74 84l-7 5M84 60l5 1" fill="none" {...P} stroke="#fff1cf" />
  </>],
  marta: ['#b8485a', <>
    <path d="M14 100c2-20 16-28 36-28s34 8 36 28z" fill="#2f6f73" {...P} />
    <path d="M22 60C16 28 34 12 50 12s34 16 28 48c-4 14-16 22-28 22S26 74 22 60z" fill="#e8735a" {...P} />
    <ellipse cx="50" cy="51" rx="20" ry="23" fill="#f4c9a3" {...P} />
    <path d="M31 40c6-9 32-9 38 0" fill="#8a4b2c" {...P} /><Eyes y={50} gap={9} />
    <path d="M36 44l8-1M64 44l-8-1" fill="none" {...P} /><path d="M44 63q6 4 12-1" fill="none" {...P} />
    <circle cx="37" cy="58" r="3.4" fill="#ee9c86" /><circle cx="63" cy="58" r="3.4" fill="#ee9c86" />
    <path d="M42 80l8 6 8-6-3 14H45z" fill="#e8735a" {...P} />
    <g fill="#ffe2b0"><circle cx="30" cy="34" r="2.5" /><circle cx="42" cy="21" r="2.5" /><circle cx="58" cy="21" r="2.5" /><circle cx="70" cy="34" r="2.5" /></g>
  </>],
  dren: ['#3c7a5b', <>
    <path d="M10 100c2-22 18-30 40-30s38 8 40 30z" fill="#c8413a" {...P} />
    <path d="M26 66c-8-30 6-48 24-48s32 18 24 48c-10 14-38 14-48 0z" fill="#a8332e" {...P} />
    <ellipse cx="50" cy="52" rx="18" ry="22" fill="#d79a6b" {...P} />
    <path d="M32 46c0-16 10-20 20-19 10 0 16 7 16 18-8-8-14-3-19-8-4 7-11 5-17 9z" fill="#2a1a12" {...P} />
    <Eyes y={54} gap={8} /><path d="M37 49l8 2M63 49l-8 2" fill="none" {...P} /><path d="M44 66q8 2 12-4" fill="none" {...P} />
    <path d="M42 76v12M58 76v12" fill="none" {...P} stroke="#fff" />
  </>],
  nona: ['#7b6aa8', <>
    <path d="M14 100c2-20 16-26 36-26s34 6 36 26z" fill="#d58ab8" {...P} />
    <circle cx="50" cy="16" r="12" fill="#ece6e1" {...P} />
    <path d="M24 52c-2-22 10-32 26-32s28 10 26 32c-1 10-51 10-52 0z" fill="#ece6e1" {...P} />
    <ellipse cx="50" cy="54" rx="21" ry="23" fill="#f2cdb0" {...P} />
    <path d="M30 44c8-2 14-8 20-15 6 7 12 13 20 15" fill="#ece6e1" {...P} />
    <circle cx="40" cy="54" r="8" fill="#fff8" {...P} /><circle cx="60" cy="54" r="8" fill="#fff8" {...P} /><path d="M48 54h4" {...P} />
    <Eyes y={55} gap={10} r={2.6} /><path d="M43 67q7 5 14 0" fill="none" {...P} />
    <path d="M38 78q12 8 24 0" fill="none" {...P} stroke="#fff" strokeDasharray="1 6" strokeWidth="5" />
  </>],
  kvas: ['#39597f', <>
    <path d="M12 100c2-20 16-26 38-26s36 6 38 26z" fill="#6a4a32" {...P} />
    <path d="M40 74l10 12 10-12v26H40z" fill="#f6efe0" {...P} />
    <ellipse cx="50" cy="48" rx="22" ry="27" fill="#eebf98" {...P} />
    <path d="M28 46c-8-6-6-18 0-20M72 46c8-6 6-18 0-20" fill="none" {...P} stroke="#c9c4bb" strokeWidth="8" />
    <rect x="32" y="40" width="15" height="12" rx="3" fill="#fff9" {...P} /><rect x="53" y="40" width="15" height="12" rx="3" fill="#fff9" {...P} /><path d="M47 45h6" {...P} />
    <Eyes y={46} gap={10} r={2.5} /><path d="M50 58c-5-5-17-3-19 5 8 3 15 2 19-2 4 4 11 5 19 2-2-8-14-10-19-5z" fill="#c9c4bb" {...P} />
    <path d="M50 84l-10-6v12zM50 84l10-6v12z" fill="#e0a83c" {...P} />
  </>],
  night: ['#4b3a63', <>
    <path d="M12 100c0-20 16-28 38-28s38 8 38 28z" fill="#efe3ca" {...P} />
    <path d="M34 76h32v24H34z" fill="#3f8f7b" {...P} /><path d="M34 78L28 66M66 78l6-12" fill="none" {...P} stroke="#3f8f7b" strokeWidth="5" />
    <circle cx="25" cy="25" r="11" fill="#a79c93" {...P} /><circle cx="75" cy="25" r="11" fill="#a79c93" {...P} />
    <circle cx="25" cy="26" r="5" fill="#e7b9a4" /><circle cx="75" cy="26" r="5" fill="#e7b9a4" />
    <path d="M18 48c0-20 14-30 32-30s32 10 32 30c0 8-6 13-13 17-5 6-11 9-19 9s-14-3-19-9c-7-4-13-9-13-17z" fill="#b9aea4" {...P} />
    <path d="M46 19h8l-2 20h-4z" fill="#6b5e58" />
    <ellipse cx="34" cy="48" rx="13" ry="9" fill="#5b4e4a" transform="rotate(-18 34 48)" /><ellipse cx="66" cy="48" rx="13" ry="9" fill="#5b4e4a" transform="rotate(18 66 48)" />
    <path d="M30 47q6 5 11 0M59 47q6 5 11 0" fill="none" {...P} stroke="#fff6e6" strokeWidth="3.4" />
    <ellipse cx="50" cy="61" rx="12" ry="9" fill="#efe6dc" {...P} /><ellipse cx="50" cy="56" rx="5" ry="3.500" fill={INK} /><path d="M46 64q4 3 8 0" fill="none" {...P} />
    <path d="M43 84h12v7c0 6-12 6-12 0zM55 86c5-1 5 6 0 5" fill="#ffb26b" {...P} />
  </>],
  landlord: ['#7a3b2a', <>
    <path d="M4 100c0-24 18-32 46-32s46 8 46 32z" fill="#33505a" {...P} />
    <path d="M27 40c0-18 10-27 23-27s23 9 23 27v14c0 12-10 20-23 20s-23-8-23-20z" fill="#c98f6a" {...P} />
    <path d="M26 46c4 4 6 6 8 10 8-5 24-5 32 0 2-4 4-6 8-10 4 26-8 44-24 44S22 72 26 46z" fill="#4a2417" {...P} />
    <path d="M42 63q8-4 16 0-8 6-16 0z" fill="#c98f6a" {...P} />
    <path d="M32 36l12 5M68 36l-12 5" fill="none" {...P} strokeWidth="5" stroke="#4a2417" /><Eyes y={46} gap={10} />
    <path d="M47 46l-2 8h8" fill="none" {...P} strokeOpacity=".6" />
    <circle cx="74" cy="80" r="9" fill="none" {...P} stroke="#f0bd62" strokeWidth="3.600" />
    <path d="M70 88l-5 9M75 89v10M80 87l6 8" {...P} stroke="#f0bd62" strokeWidth="4" />
  </>],
}

export function Portrait({ bot, size = 64 }: { bot: string; size?: number }) {
  const [bg, art] = PORTRAITS[bot] ?? PORTRAITS.zrno
  return (
    <svg className="portrait" width={size} height={size} viewBox="0 0 100 100" aria-hidden="true">
      <rect width="100" height="100" fill={bg} />
      {art}
    </svg>
  )
}

const ICONS: Record<string, ReactNode> = {
  floor: <path d="M4 10h16M6 10v10M18 10v10M9 10V6h6v4M4 20h4M16 20h4" />,
  bots: <><circle cx="12" cy="8" r="4" /><path d="M4 21c0-5 4-7 8-7s8 2 8 7" /></>,
  puzzle: <path d="M4 8h4.5a2.5 2.5 0 1 1 5 0H18v4.5a2.5 2.5 0 1 1 0 5V21H4z" />,
  learn: <path d="M12 6c-2-2-5-2-8-2v14c3 0 6 0 8 2 2-2 5-2 8-2V4c-3 0-6 0-8 2zM12 6v14" />,
  analysis: <path d="M4 20V4M4 20h16M8 15l4-5 3 3 5-7" />,
  settings: <path d="M4 7h9M17 7h3M4 17h3M11 17h9M15 4.5v5M9 14.5v5" />,
  sound: <path d="M4 9v6h4l5 4V5L8 9zM16.5 9a4 4 0 0 1 0 6M19 6.5a8 8 0 0 1 0 11" />,
  mute: <path d="M4 9v6h4l5 4V5L8 9zM17 9l5 6M22 9l-5 6" />,
  flip: <path d="M7 4v14M3 8l4-4 4 4M17 20V6M13 16l4 4 4-4" />,
  copy: <path d="M9 9h11v11H9zM5 15H4V4h11v1" />,
  share: <path d="M12 15V3M7 8l5-5 5 5M5 13v7h14v-7" />,
  flag: <path d="M5 21V4c5-3 9 3 14 0v10c-5 3-9-3-14 0" />,
  back: <path d="M9 7L4 12l5 5M4 12h10a6 6 0 0 1 6 6" />,
  hint: <path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.3 1 2.1h5c0-.8.4-1.600 1-2.100A6 6 0 0 0 12 3z" />,
  chat: <path d="M4 5h16v11H11l-5 4v-4H4z" />,
  crowd: <><circle cx="9" cy="9" r="3" /><path d="M3 20c0-4 3-6 6-6s6 2 6 6M15 6.500a3 3 0 0 1 0 5M17 14.500c2.500.6 4 2.500 4 5.500" /></>,
  full: <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />,
  first: <path d="M18 6l-7 6 7 6M7 6v12" />,
  prev: <path d="M15 6l-7 6 7 6" />,
  next: <path d="M9 6l7 6-7 6" />,
  last: <path d="M6 6l7 6-7 6M17 6v12" />,
  close: <path d="M6 6l12 12M18 6L6 18" />,
  lock: <path d="M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 0 1 7 0v3" />,
  half: <path d="M12 4v16M6 8h12M6 16h12" />,
  clock: <><circle cx="12" cy="13" r="8" /><path d="M12 9v4l3 2M9 2h6" /></>,
  save: <path d="M12 4v11M7 11l5 5 5-5M5 20h14" />,
  check: <path d="M5 12l5 5L19 7" />,
  user: <><circle cx="12" cy="8" r="4" /><path d="M4 21c0-5 4-7 8-7s8 2 8 7" /></>,
}
export const Icon = ({ name, size = 20 }: { name: string; size?: number }) => (
  <svg className="icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {ICONS[name]}
  </svg>
)

/** A cup seen from above, with a chequered coffee. */
export const Logo = ({ size = 34 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden="true">
    <path d="M80 42h12c5 0 5 16 0 16H80z" fill="#fdf4e1" />
    <circle cx="46" cy="50" r="43" fill="#fdf4e1" />
    <circle cx="46" cy="50" r="33" fill="#5b3420" />
    <clipPath id="cup"><circle cx="46" cy="50" r="33" /></clipPath>
    <g clipPath="url(#cup)" fill="#ffb26b"><path d="M13 17h16.500v16.500H13zM46 17h16.500v16.500H46zM29.500 33.500H46V50H29.500zM62.500 33.500H79V50H62.500zM13 50h16.500v16.500H13zM46 50h16.500v16.500H46zM29.500 66.500H46V83H29.500zM62.500 66.500H79V83H62.500z" /></g>
  </svg>
)
