// Copies the small single-thread Stockfish build (and its GPL licence) into public/engine.
import { cpSync, mkdirSync } from 'node:fs'
const from = 'node_modules/stockfish/', to = 'public/engine/'
mkdirSync(to, { recursive: true })
cpSync(from + 'bin/stockfish-19-lite-single.js', to + 'stockfish.js')
cpSync(from + 'bin/stockfish-19-lite-single.wasm', to + 'stockfish.wasm')
cpSync(from + 'Copying.txt', to + 'LICENSE.txt')
