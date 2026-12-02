import { Chessground } from './vendor/chessground/chessground.js';

export const sideColor = chess => (chess.turn() === 'w' ? 'white' : 'black');
export const uciMove = uci => ({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });

function legalDests(chess) {
  const dests = new Map();
  for (const m of chess.moves({ verbose: true })) dests.set(m.from, [...(dests.get(m.from) || []), m.to]);
  return dests;
}

function askPromotion(boardEl, color) {
  return new Promise(resolve => {
    const box = document.createElement('div');
    box.className = 'promo cg-wrap'; // cg-wrap so the piece-set CSS styles the <piece> icons
    box.innerHTML = ['queen', 'rook', 'bishop', 'knight']
      .map(r => `<button data-r="${r[0] === 'k' ? 'n' : r[0]}" aria-label="Promote to ${r}"><piece class="${r} ${color}"></piece></button>`)
      .join('');
    box.onclick = e => {
      const b = e.target.closest('button');
      if (b) { box.remove(); resolve(b.dataset.r); }
    };
    boardEl.parentElement.append(box);
  });
}

let live = [];
/** Unbind every board's document listeners; call before a screen replaces its board. */
export function destroyBoards() {
  live.forEach(cg => cg.destroy());
  live = [];
}

/**
 * Chessground board bound to a chess.js game. `onMove({from,to,promotion})` fires after a
 * legal user move; the caller applies it to `chess` and calls show() again.
 */
export function makeBoard(el, chess, { orientation = 'white', onMove = () => {} } = {}) {
  const cg = Chessground(el, {
    orientation,
    coordinates: true,
    animation: { duration: 220 },
    highlight: { lastMove: true, check: true },
    premovable: { enabled: false },
    movable: {
      free: false,
      showDests: true,
      events: {
        after: async (from, to) => {
          const piece = chess.get(from);
          const promotion = piece && piece.type === 'p' && /[18]$/.test(to) ? await askPromotion(el, sideColor(chess)) : undefined;
          onMove({ from, to, promotion });
        },
      },
    },
  });
  live.push(cg);

  return {
    cg,
    /** Redraw from `chess`. lastMove: [from, to] or a chess.js Move. */
    show({ canMove = false, lastMove, shapes = [] } = {}) {
      const lm = lastMove && (Array.isArray(lastMove) ? lastMove : [lastMove.from, lastMove.to]);
      cg.set({
        fen: chess.fen(),
        turnColor: sideColor(chess),
        check: chess.inCheck() ? sideColor(chess) : false,
        lastMove: lm,
        movable: { color: canMove ? sideColor(chess) : undefined, dests: canMove ? legalDests(chess) : new Map() },
      });
      cg.setAutoShapes(shapes);
    },
    arrow: (uci, brush = 'green') => uci ? [{ orig: uci.slice(0, 2), dest: uci.slice(2, 4), brush }] : [],
  };
}
