import { Chess } from './vendor/chess.js';
import { analyse } from './engine.js';

// Lichess formulas: win chance in [-1, 1] from White's view, accuracy per move.
const raw = cp => 2 / (1 + Math.exp(-0.00368208 * cp)) - 1;
export function winChance(ev) {
  if (ev.mate != null) return raw((21 - Math.min(10, Math.abs(ev.mate))) * 100 * (ev.mate > 0 ? 1 : -1));
  return raw(Math.max(-1000, Math.min(1000, ev.cp ?? 0)));
}

export function moveAccuracy(winBefore, winAfter) {
  // inputs are the mover's win% (0–100) before and after the move
  if (winAfter >= winBefore) return 100;
  const a = 103.1668100711649 * Math.exp(-0.04354415386753951 * (winBefore - winAfter)) - 3.166924740191411 + 1;
  return Math.max(0, Math.min(100, a));
}

export const LABELS = {
  best: { sym: '★', text: 'Best move', cls: 'best' },
  good: { sym: '', text: 'Good move', cls: 'good' },
  inaccuracy: { sym: '?!', text: 'Inaccuracy', cls: 'inacc' },
  mistake: { sym: '?', text: 'Mistake', cls: 'mistake' },
  blunder: { sym: '??', text: 'Blunder', cls: 'blunder' },
};

/** Judge one move. before/after are evals ({cp, mate, best}) of the positions around it. */
export function classify(before, after, color, uci) {
  const pov = color === 'w' ? 1 : -1;
  const drop = pov * (winChance(before) - winChance(after));
  const accuracy = moveAccuracy(50 + 50 * pov * winChance(before), 50 + 50 * pov * winChance(after));
  const kind = uci === before.best ? 'best'
    : drop >= 0.3 ? 'blunder' : drop >= 0.2 ? 'mistake' : drop >= 0.1 ? 'inaccuracy' : 'good';
  return { kind, accuracy, drop };
}

/** Evaluate a position, handling finished games without asking the engine. */
export async function evalPosition(fen, opts = { depth: 12, movetime: 500 }) {
  const c = new Chess(fen);
  if (c.isCheckmate()) return c.turn() === 'w' ? { cp: -1000, mate: null, best: null, result: '0-1' } : { cp: 1000, mate: null, best: null, result: '1-0' };
  if (c.isDraw()) return { cp: 0, mate: null, best: null };
  const r = await analyse(fen, opts);
  return r && { cp: r.cp, mate: r.mate, best: r.best };
}

export function gamePositions(pgn) {
  const c = new Chess();
  c.loadPgn(pgn);
  const moves = c.history({ verbose: true });
  return { moves, fens: [moves.length ? moves[0].before : c.fen(), ...moves.map(m => m.after)], headers: c.getHeaders() };
}

/** Engine-evaluate every position of a game. Returns null if cancelled. */
export async function analyseGame(pgn, onProgress) {
  const { fens } = gamePositions(pgn);
  const evals = [];
  for (const fen of fens) {
    const ev = await evalPosition(fen);
    if (!ev) return null;
    evals.push(ev);
    onProgress?.(evals.length, fens.length);
  }
  return evals;
}

/** Per-move judgements + per-side summary from stored evals. */
export function report(pgn, evals) {
  const { moves } = gamePositions(pgn);
  const judged = moves.map((m, i) => ({ ...classify(evals[i], evals[i + 1], m.color, m.lan), move: m, best: evals[i].best }));
  const side = color => {
    const mine = judged.filter(j => j.move.color === color);
    const count = k => mine.filter(j => j.kind === k).length;
    return {
      accuracy: mine.length ? mine.reduce((s, j) => s + j.accuracy, 0) / mine.length : 100,
      inaccuracy: count('inaccuracy'), mistake: count('mistake'), blunder: count('blunder'), best: count('best'),
    };
  };
  return { judged, white: side('w'), black: side('b') };
}

export const evalText = ev => ev.result ?? (ev.mate != null ? `#${ev.mate}` : `${ev.cp > 0 ? '+' : ''}${((ev.cp ?? 0) / 100).toFixed(1)}`);
