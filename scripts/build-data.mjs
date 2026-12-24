// One-off: rebuilds public/data from Lichess's CC0 datasets. Run by hand: node scripts/build-data.mjs
import { writeFileSync } from 'node:fs'
import { zstdDecompressSync } from 'node:zlib'
import { Chess } from 'chess.js'

const THEMES = ['mateIn1', 'mateIn2', 'mateIn3', 'fork', 'pin', 'skewer', 'sacrifice', 'discoveredAttack', 'deflection', 'hangingPiece', 'backRankMate', 'promotion', 'trappedPiece', 'quietMove', 'endgame', 'middlegame', 'opening']
const PER_BUCKET = 200 // ten 200-point rating buckets from 500 to 2500

const range = async (from, to) => {
  const res = await fetch('https://database.lichess.org/lichess_db_puzzle.csv.zst', { headers: { Range: `bytes=${from}-${to}` } })
  return Buffer.from(await res.arrayBuffer())
}

// The file is a chain of zstd frames, each behind a 12-byte skippable frame that holds its size.
async function* puzzleLines() {
  let pos = 0, carry = ''
  for (;;) {
    const size = (await range(pos, pos + 11)).readUInt32LE(8)
    const text = carry + zstdDecompressSync(await range(pos + 12, pos + 11 + size)).toString()
    const lines = text.split('\n')
    carry = lines.pop()
    yield* lines
    pos += 12 + size
  }
}

async function puzzles() {
  const buckets = Array.from({ length: 10 }, () => [])
  let first = true
  for await (const line of puzzleLines()) {
    if (first) { first = false; continue }
    const [id, fen, moves, rating, dev, popularity, plays, themes] = line.split(',')
    const b = Math.floor((+rating - 500) / 200)
    if (b < 0 || b > 9 || buckets[b].length >= PER_BUCKET || +dev > 90 || +popularity < 90 || +plays < 1000) continue
    const tags = themes.split(' ').filter((t) => THEMES.includes(t))
    if (tags.length) buckets[b].push([id, fen, moves, +rating, tags.join(' ')])
    if (buckets.every((x) => x.length >= PER_BUCKET)) break
  }
  const all = buckets.flat()
  writeFileSync('public/data/puzzles.json', JSON.stringify(all))
  console.log('puzzles', all.length, buckets.map((b) => b.length).join(' '))
}

async function openings() {
  const rows = []
  for (const f of 'abcde') {
    const tsv = await (await fetch(`https://raw.githubusercontent.com/lichess-org/chess-openings/master/${f}.tsv`)).text()
    for (const line of tsv.trim().split('\n').slice(1)) {
      const [eco, name, pgn] = line.split('\t')
      const c = new Chess()
      c.loadPgn(pgn)
      rows.push([eco, name, c.history().join(' '), c.fen().split(' ').slice(0, 3).join(' ')])
    }
  }
  writeFileSync('public/data/openings.json', JSON.stringify(rows))
  console.log('openings', rows.length)
}

await Promise.all([puzzles(), openings()])
