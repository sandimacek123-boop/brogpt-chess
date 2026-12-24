import type { Color, PieceSymbol } from 'chess.js'
import { memo, type ReactNode } from 'react'

export type PieceSet = 'cafe' | 'blocky' | 'outline'
export const PIECE_SETS: Record<PieceSet, string> = { cafe: 'Café', blocky: 'Blocky', outline: 'Outline' }
export const PIECE_NAMES: Record<PieceSymbol, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' }

// All three sets are drawn for this site on a 100x100 grid. --pf fill, --po outline, --ps shade come from CSS.

const SAUCER = <path className="pf" d="M17 86c0-4 4-6 10-6h46c6 0 10 2 10 6 0 5-14 8-33 8s-33-3-33-8z" />

const CAFE: Record<PieceSymbol, ReactNode> = {
  p: (
    <>
      {SAUCER}
      <path className="pf" d="M41 47c0 14-6 22-10 33h38c-4-11-10-19-10-33z" />
      <path className="ps" d="M55 49c1 13 6 21 9 29h-9c1-9 1-20 0-29z" />
      <rect className="pf" x="35" y="43" width="30" height="7" rx="3.5" />
      <circle className="pf" cx="50" cy="30" r="14" />
      <path className="pl" d="M46 20c7 5 1 14 8 20" />
    </>
  ),
  r: (
    <>
      {SAUCER}
      <path className="pn" d="M68 42c17-3 19 22-1 23" />
      <path className="pf" d="M30 35h40l-3 45H33z" />
      <path className="ps" d="M59 37h8l-3 41h-6z" />
      <path className="pf" d="M25 14h13v8h6v-8h12v8h6v-8h13v17c0 4-3 6-6 6H31c-3 0-6-2-6-6z" />
      <path className="pl" d="M43 52h12M42 61h12" />
    </>
  ),
  n: (
    <>
      {SAUCER}
      <path className="pf" d="M33 80c0-14 10-19 15-31-6 2-9 7-16 8-7 1-13-4-12-11 2-6 10-10 14-18 3-6 8-9 13-10l1-9 9 8c15 4 23 19 22 38-1 11-4 18-5 25z" />
      <path className="ps" d="M61 21c11 6 16 18 15 34-1 10-4 17-5 23h-7c4-18 8-38-3-57z" />
      <path className="pl" d="M57 25c8 8 9 19 7 30M27 47l2 1" />
      <circle className="pd" cx="43" cy="32" r="3" />
    </>
  ),
  b: (
    <>
      {SAUCER}
      <path className="pf" d="M42 62c-1 8-6 12-9 18h34c-3-6-8-10-9-18z" />
      <path className="pf" d="M50 17c13 9 20 20 17 32-2 7-9 11-17 11s-15-4-17-11c-3-12 4-23 17-32z" />
      <path className="ps" d="M55 23c9 9 12 17 9 25-1 5-5 7-9 9 4-10 4-23 0-34z" />
      <rect className="pf" x="34" y="57" width="32" height="7" rx="3.5" />
      <circle className="pf" cx="50" cy="13" r="5.5" />
      <path className="pl" d="M42 44l11-13" />
    </>
  ),
  q: (
    <>
      {SAUCER}
      <path className="pf" d="M37 60c0 9-3 14-6 20h38c-3-6-6-11-6-20z" />
      <path className="pf" d="M18 29l13 31h38l13-31-17 14-2-22-13 19-13-19-2 22z" />
      <path className="ps" d="M79 35L68 58h-9c4-5 7-9 8-14z" />
      <rect className="pf" x="29" y="56" width="42" height="8" rx="4" />
      <circle className="pf" cx="17" cy="26" r="5" />
      <circle className="pf" cx="37" cy="17" r="5" />
      <circle className="pf" cx="63" cy="17" r="5" />
      <circle className="pf" cx="83" cy="26" r="5" />
    </>
  ),
  k: (
    <>
      {SAUCER}
      <path className="pf" d="M37 60c0 9-3 14-6 20h38c-3-6-6-11-6-20z" />
      <path className="pf" d="M46 5h8v7h7v8h-7v9h-8v-9h-7v-8h7z" />
      <path className="pf" d="M23 36c6-8 16-11 27-11s21 3 27 11l-9 24H32z" />
      <path className="ps" d="M66 31c4 1 6 3 8 6l-8 21h-9c6-8 9-17 9-27z" />
      <path className="pl" d="M50 30v24M35 36l4 18" />
      <rect className="pf" x="29" y="56" width="42" height="8" rx="4" />
    </>
  ),
}

// 12x12 pixel art: # outline, o fill, s shade.
const PIXELS: Record<PieceSymbol, string> = {
  p: '............|............|....####....|...#ooos#...|...#ooos#...|....####....|....#os#....|....#os#....|...#ooos#...|..#ooooss#..|..########..|............',
  r: '............|.##.####.##.|.#o##oo##s#.|.#ooooooss#.|..#ooooss#..|..#ooooss#..|..#ooooss#..|..#ooooss#..|.#ooooooss#.|.##########.|............|............',
  n: '............|.....##.....|....#oo##...|...#ooooo#..|..#o#oooos#.|.#ooooooos#.|.#oo##ooos#.|..##.#ooos#.|....#oooss#.|...#ooooss#.|..#########.|............',
  b: '.....##.....|....#oo#....|....#oo#....|...#o##s#...|..#oo#oos#..|..#ooooos#..|...#ooos#...|....####....|...#ooos#...|..#ooooss#..|..########..|............',
  q: '............|.#...##...#.|#o#.#oo#.#s#|#oo##oo##ss#|.#ooooooss#.|.#ooooooss#.|..#ooooss#..|...######...|...#ooos#...|..#ooooss#..|..########..|............',
  k: '.....##.....|....####....|.....##.....|.###.##.###.|#ooo####oss#|#oooo##ooss#|.#ooooooss#.|..########..|...#ooos#...|..#ooooss#..|..########..|............',
}

const blocky = (type: PieceSymbol) =>
  PIXELS[type].split('|').flatMap((row, y) =>
    [...row].map((ch, x) => ch !== '.' && <rect key={`${x},${y}`} className={ch === '#' ? 'pxo' : ch === 's' ? 'pxs' : 'pxf'} x={2 + x * 8} y={4 + y * 8} width="8.3" height="8.3" />),
  )

const OUTLINE: Record<PieceSymbol, ReactNode> = {
  p: <circle className="po" cx="50" cy="56" r="17" />,
  r: <path className="po" d="M25 24h14v13h22V24h14v54H25z" />,
  n: <path className="po" d="M34 82h38c2-30-4-52-28-60l-3 10C31 38 25 48 23 58l11 7 16-9c1 11-13 13-16 26z" />,
  b: <path className="po" d="M50 17l25 34-25 32-25-32zM50 40v20" />,
  q: <path className="po" d="M20 26l17 16 13-22 13 22 17-16-7 52H27z" />,
  k: <path className="po" d="M39 18h22v19h19v22H61v21H39V59H20V37h19z" />,
}

const BLIND = <circle className="pf" cx="50" cy="50" r="27" />

export const Piece = memo(function Piece({ type, color, set, blind }: { type: PieceSymbol; color: Color; set: PieceSet; blind?: boolean }) {
  return (
    <svg viewBox="0 0 100 100" className={`piece p-${color} set-${set}`} aria-hidden="true">
      {blind ? BLIND : set === 'cafe' ? CAFE[type] : set === 'blocky' ? blocky(type) : OUTLINE[type]}
    </svg>
  )
})
