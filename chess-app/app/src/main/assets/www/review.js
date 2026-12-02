import { Chess } from './vendor/chess.js';
import { makeBoard, uciMove } from './board.js';
import { analyseGame, report, gamePositions, winChance, LABELS, evalText } from './analysis.js';
import { save } from './auth.js';
import { $, esc } from './ui.js';

const BAD = ['inaccuracy', 'mistake', 'blunder'];
const sanOf = (fen, uci) => { try { return new Chess(fen).move(uciMove(uci)).san; } catch { return uci; } };

export async function reviewScreen(root, user, id) {
  const game = user.games.find(g => String(g.id) === id);
  if (!game) return (root.innerHTML = '<p>Game not found.</p><a href="#/games">Back to games</a>');
  const head = `<div class="topline"><a href="#/games" class="back" aria-label="Back to games">‹</a><h1>Analysis</h1></div>
    <p class="muted">${esc(game.white)} vs ${esc(game.black)} · ${esc(game.result)}</p>`;

  if (!game.evals) {
    root.innerHTML = `${head}<div class="card center"><p>🔍 Stockfish is checking every move…</p>
      <div class="progress"><div id="bar"></div></div><p id="pct" class="muted" aria-live="polite">starting…</p></div>`;
    const evals = await analyseGame(game.pgn, (n, total) => {
      $('#bar', root).style.width = `${(n / total) * 100}%`;
      $('#pct', root).textContent = `${n}/${total} positions`;
    });
    if (!evals) return; // left the screen
    game.evals = evals;
    save(user);
  }

  const { fens, moves } = gamePositions(game.pgn);
  const ev = game.evals;
  const rep = report(game.pgn, ev);
  const N = moves.length;
  const x = i => (i / Math.max(N, 1)) * 100, y = i => 30 - 28 * winChance(ev[i]);
  const pts = ev.map((_, i) => `${x(i).toFixed(2)},${y(i).toFixed(2)}`).join(' ');

  root.innerHTML = `${head}
    <div class="summary">${['white', 'black'].map(side => `<div class="side">
      <b>${side === 'white' ? '♔' : '♚'} ${esc(game[side])}</b><div class="acc">${Math.round(rep[side].accuracy)}%</div><small>accuracy</small>
      <div class="counts"><span class="best">★ ${rep[side].best}</span><span class="inacc">?! ${rep[side].inaccuracy}</span>
      <span class="mistake">? ${rep[side].mistake}</span><span class="blunder">?? ${rep[side].blunder}</span></div></div>`).join('')}</div>
    <svg class="graph" id="graph" viewBox="0 0 100 60" preserveAspectRatio="none" role="img" aria-label="Evaluation graph">
      <rect width="100" height="60" class="g-black"/>
      <polygon class="g-white" points="0,60 ${pts} 100,60"/>
      <line x1="0" y1="30" x2="100" y2="30" class="g-mid" vector-effect="non-scaling-stroke"/>
      ${rep.judged.map((j, i) => BAD.includes(j.kind) && j.kind !== 'inaccuracy'
        ? `<line x1="${x(i + 1)}" x2="${x(i + 1)}" y1="0" y2="60" class="g-${j.kind}" vector-effect="non-scaling-stroke"/>` : '').join('')}
      <line id="cursor" y1="0" y2="60" class="g-cursor" vector-effect="non-scaling-stroke"/>
    </svg>
    <div class="evalline"><b id="evtext"></b><div class="evalbar"><div id="evbar"></div></div></div>
    <div class="board-wrap"><div class="board" id="board"></div></div>
    <p class="comment" id="comment" aria-live="polite"></p>
    <div class="controls nav">
      <button data-go="first" aria-label="First move">⏮</button><button data-go="prev" aria-label="Previous move">◀</button>
      <button data-go="next" aria-label="Next move">▶</button><button data-go="last" aria-label="Last move">⏭</button>
    </div>
    <div class="movelist" id="moves">${rep.judged.map((j, i) => `${i % 2 ? '' : `<span class="no">${i / 2 + 1}.</span>`}<button class="mv ${LABELS[j.kind].cls}" data-p="${i + 1}">${esc(j.move.san)}<sup>${BAD.includes(j.kind) ? LABELS[j.kind].sym : ''}</sup></button>`).join('')}</div>`;

  const view = new Chess();
  const board = makeBoard($('#board', root), view);
  let p = 0;

  function show(n) {
    p = Math.max(0, Math.min(N, n));
    view.load(fens[p]);
    const j = rep.judged[p - 1];
    let shapes = [], text;
    if (!j) {
      text = 'Starting position. Tap ▶ or a move to step through the game.';
      shapes = board.arrow(ev[0].best, 'paleBlue');
    } else {
      const L = LABELS[j.kind];
      const label = `${Math.ceil(p / 2)}${j.move.color === 'w' ? '.' : '…'} ${j.move.san}${BAD.includes(j.kind) ? L.sym : ''}`;
      if (BAD.includes(j.kind) && j.best) {
        text = `<b class="${L.cls}">${L.text}.</b> ${esc(label)}, the best move was <b>${esc(sanOf(fens[p - 1], j.best))}</b> (green arrow).`;
        shapes = board.arrow(j.best, 'green');
      } else {
        text = `<b class="${L.cls}">${L.text}${j.kind === 'best' ? ' ★' : ''}</b> ${esc(label)}`;
        if (ev[p].best) {
          text += ` · Engine next: ${esc(sanOf(fens[p], ev[p].best))}`;
          shapes = board.arrow(ev[p].best, 'paleBlue');
        }
      }
    }
    board.show({ lastMove: j && j.move, shapes });
    $('#comment', root).innerHTML = text;
    $('#evtext', root).textContent = evalText(ev[p]);
    $('#evbar', root).style.width = `${50 + 50 * winChance(ev[p])}%`;
    const c = $('#cursor', root);
    c.setAttribute('x1', x(p));
    c.setAttribute('x2', x(p));
    root.querySelectorAll('.mv.on').forEach(b => b.classList.remove('on'));
    const cur = root.querySelector(`.mv[data-p="${p}"]`);
    if (cur) { cur.classList.add('on'); cur.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
  }

  root.querySelector('.nav').onclick = e => {
    const go = e.target.closest('[data-go]')?.dataset.go;
    if (go) show({ first: 0, prev: p - 1, next: p + 1, last: N }[go]);
  };
  $('#moves', root).onclick = e => { const b = e.target.closest('[data-p]'); if (b) show(+b.dataset.p); };
  $('#graph', root).onclick = e => {
    const r = e.currentTarget.getBoundingClientRect();
    show(Math.round(((e.clientX - r.left) / r.width) * N));
  };
  show(0);
}
