import { Chess } from './vendor/chess.js';
import { makeBoard, uciMove, destroyBoards } from './board.js';
import { analyse, cancelAll } from './engine.js';
import { evalPosition, classify, LABELS } from './analysis.js';
import { save, addXp } from './auth.js';
import { $, esc, modal, sleep } from './ui.js';

// `random` = chance of a random legal move, so the lowest bots actually blunder like beginners.
export const BOTS = [
  { name: 'Pawn Pete', icon: '🐣', elo: '~400', skill: 0, depth: 1, random: 0.4 },
  { name: 'Knightmare Nina', icon: '🐴', elo: '~800', skill: 2, depth: 2, random: 0.15 },
  { name: 'Bishop Bro', icon: '😎', elo: '~1200', skill: 6, depth: 5 },
  { name: 'Rook Rizz', icon: '🏰', elo: '~1600', skill: 11, depth: 8 },
  { name: 'Queen Quinn', icon: '👑', elo: '~2000', skill: 16, depth: 12 },
  { name: 'Stockfish MAX', icon: '🤖', elo: '3000+', skill: 20, depth: 18, movetime: 1500 },
];
const COACH = { depth: 10, movetime: 800 };

export function playScreen(root, user) {
  if (user.current) return gameScreen(root, user, user.current);
  root.innerHTML = `<h1>Play</h1>
    <h2 class="label">Opponent</h2>
    <div class="bots" role="radiogroup">
      ${BOTS.map((b, i) => `<label class="bot"><input type="radio" name="opp" value="${i}" ${i === 0 ? 'checked' : ''}>
        <span class="bbox"><span class="bicon" aria-hidden="true">${b.icon}</span><span><b>${b.name}</b><small>${b.elo}</small></span></span></label>`).join('')}
      <label class="bot"><input type="radio" name="opp" value="-1"><span class="bbox"><span class="bicon" aria-hidden="true">👥</span><span><b>Friend</b><small>pass & play</small></span></span></label>
    </div>
    <h2 class="label">Your color</h2>
    <div class="seg" role="radiogroup">
      <label><input type="radio" name="color" value="w" checked><span>♔ White</span></label>
      <label><input type="radio" name="color" value="r"><span>🎲 Random</span></label>
      <label><input type="radio" name="color" value="b"><span>♚ Black</span></label>
    </div>
    <label class="switch"><input type="checkbox" id="coach" checked><span>🧠 Coach: warn me after mistakes</span></label>
    <button class="primary big" id="start">Start game</button>`;
  $('#start', root).onclick = () => {
    const pick = n => root.querySelector(`input[name=${n}]:checked`).value;
    let color = pick('color');
    if (color === 'r') color = Math.random() < 0.5 ? 'w' : 'b';
    user.current = { pgn: '', opp: +pick('opp'), color, coach: $('#coach', root).checked };
    save(user);
    gameScreen(root, user, user.current);
  };
}

function gameScreen(root, user, g) {
  const chess = new Chess();
  if (g.pgn) chess.loadPgn(g.pgn);
  const bot = BOTS[g.opp] || null;
  const human = bot ? g.color : null; // null = both sides are human
  let token = 0; // bumped on takeback/finish so stale engine replies are ignored
  let lastEval = null; // coach eval of some position: {fen, cp, mate, best}
  let over = false;

  const me = `<span class="pname">${esc(user.name)}</span>`;
  const them = bot ? `<span class="pname">${bot.icon} ${bot.name} <small>${bot.elo}</small></span>` : '<span class="pname">👥 Friend</span>';
  root.innerHTML = `
    <div class="player">${g.color === 'b' ? me : them}<span id="think" class="think" hidden>thinking…</span></div>
    <div class="board-wrap"><div class="board" id="board"></div></div>
    <div class="player">${g.color === 'b' ? them : me}</div>
    <div class="coach" id="coach" aria-live="polite" hidden></div>
    <div class="movelist inline" id="moves"></div>
    <div class="controls">
      <button id="hint" class="ghost">💡 Hint</button>
      <button id="undo" class="ghost">↩ Takeback</button>
      <button id="flip" class="ghost" aria-label="Flip board">🔄</button>
      <button id="resign" class="ghost danger">🏳 Resign</button>
    </div>`;

  const board = makeBoard($('#board', root), chess, { orientation: g.color === 'b' ? 'black' : 'white', onMove });
  const humanTurn = () => !human || chess.turn() === human;
  const lastMove = () => { const h = chess.history({ verbose: true }); return h[h.length - 1]; };
  const coachEval = async fen => { const e = await evalPosition(fen, COACH); return e && { ...e, fen }; };

  function refresh(shapes) {
    board.show({ canMove: humanTurn() && !chess.isGameOver(), lastMove: lastMove(), shapes });
    const sans = chess.history();
    $('#moves', root).innerHTML = sans.map((s, i) => (i % 2 ? '' : `<span class="no">${i / 2 + 1}.</span>`) + `<span>${esc(s)}</span>`).join('');
    $('#moves', root).scrollLeft = 1e6;
    g.pgn = chess.pgn();
    save(user);
  }

  function coachSay(html) {
    const el = $('#coach', root);
    el.hidden = !html;
    el.innerHTML = html || '';
  }

  async function onMove(m) {
    const fenBefore = chess.fen();
    const known = lastEval && lastEval.fen === fenBefore ? lastEval : null;
    const mv = chess.move(m);
    coachSay('');
    refresh();
    if (chess.isGameOver()) return finish();
    const t = token;
    if (g.coach) {
      const before = known || await coachEval(fenBefore);
      const after = await coachEval(chess.fen());
      if (t !== token || !before || !after) return;
      lastEval = after;
      const j = classify(before, after, mv.color, mv.lan);
      if (['inaccuracy', 'mistake', 'blunder'].includes(j.kind)) {
        const best = new Chess(fenBefore).move(uciMove(before.best)).san;
        const L = LABELS[j.kind];
        coachSay(`<b class="${L.cls}">${L.sym} ${L.text}</b> ${esc(mv.san)} wasn't great. Better was <b>${esc(best)}</b>.
          <button class="link" id="coachUndo">↩ Take it back</button>`);
        $('#coachUndo', root).onclick = takeback;
      } else if (j.kind === 'best') coachSay('<b class="best">★ Best move!</b> Nice.');
    }
    if (bot) botMove();
  }

  async function botMove() {
    const t = token;
    $('#think', root).hidden = false;
    const [r] = await Promise.all([analyse(chess.fen(), bot), sleep(500)]);
    if (t !== token || !r) return;
    $('#think', root).hidden = true;
    let uci = r.best;
    if (bot.random && Math.random() < bot.random) {
      const all = chess.moves({ verbose: true });
      uci = all[Math.floor(Math.random() * all.length)].lan;
    }
    chess.move(uciMove(uci));
    refresh();
    if (chess.isGameOver()) return finish();
    if (g.coach) {
      const e = await coachEval(chess.fen());
      if (t === token && e) lastEval = e; // ready for judging the next human move
    }
  }

  function takeback() {
    if (over || !chess.history().length) return;
    token++;
    cancelAll();
    $('#think', root).hidden = true;
    do chess.undo(); while (human && chess.turn() !== human && chess.history().length);
    lastEval = null;
    coachSay('');
    refresh();
    if (bot && !humanTurn()) botMove(); // you were Black and took back to move 0
  }

  async function hint() {
    if (over || !humanTurn()) return;
    const fen = chess.fen(), t = token;
    const e = lastEval && lastEval.fen === fen ? lastEval : await coachEval(fen);
    if (t !== token || !e || chess.fen() !== fen) return;
    lastEval = e;
    refresh(board.arrow(e.best));
  }

  function finish(resigned) {
    token++;
    $('#think', root).hidden = true;
    let result, why;
    if (resigned) {
      const loser = human || chess.turn();
      result = loser === 'w' ? '0-1' : '1-0';
      why = `${loser === 'w' ? 'White' : 'Black'} resigned`;
    } else if (chess.isCheckmate()) {
      result = chess.turn() === 'w' ? '0-1' : '1-0';
      why = 'Checkmate!';
    } else {
      result = '1/2-1/2';
      why = chess.isStalemate() ? 'Stalemate' : chess.isThreefoldRepetition() ? 'Draw by repetition'
        : chess.isInsufficientMaterial() ? 'Draw: not enough material' : 'Draw (50-move rule)';
    }
    over = true;
    const oppName = bot ? bot.name : 'Friend';
    const white = human === 'b' ? oppName : user.name;
    const black = human === 'b' ? user.name : oppName;
    chess.setHeader('Event', 'BroGPT Chess');
    chess.setHeader('Date', new Date().toISOString().slice(0, 10).replace(/-/g, '.'));
    chess.setHeader('White', white);
    chess.setHeader('Black', black);
    chess.setHeader('Result', result);
    const game = { id: Date.now(), pgn: chess.pgn(), white, black, result, evals: null };
    user.games.push(game);
    user.current = null;

    const won = human && result === (human === 'w' ? '1-0' : '0-1');
    const draw = result === '1/2-1/2';
    const xp = bot ? (won ? 20 * (g.opp + 1) : draw ? 10 : 5) : 5;
    addXp(user, xp); // also saves the game
    board.show({ lastMove: lastMove() });
    const title = !human ? `${result === '1-0' ? 'White wins' : result === '0-1' ? 'Black wins' : 'Draw'}` : won ? 'You won! 🏆' : draw ? 'Draw 🤝' : 'You lost 💀';
    modal(`<h2>${title}</h2><p>${why} · +${xp} XP</p>
      <div class="row"><button class="primary" data-act="analyze">🔍 Analyze game</button><button data-act="again">New game</button></div>`, {
      analyze: () => (location.hash = `#/analysis/${game.id}`),
      again: () => { destroyBoards(); playScreen(root, user); },
    });
  }

  $('#hint', root).onclick = hint;
  $('#undo', root).onclick = takeback;
  $('#flip', root).onclick = () => board.cg.toggleOrientation();
  $('#resign', root).onclick = () => !over && modal('<h2>Resign this game?</h2><div class="row"><button class="primary danger" data-act="yes">Resign</button><button data-act="no">Keep playing</button></div>', { yes: () => finish(true) });

  refresh();
  if (bot && !humanTurn() && !chess.isGameOver()) botMove();
}
