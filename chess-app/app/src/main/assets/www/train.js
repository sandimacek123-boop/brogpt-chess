import { Chess } from './vendor/chess.js';
import { makeBoard, uciMove, destroyBoards } from './board.js';
import { LESSONS } from './lessons.js';
import { save, addXp } from './auth.js';
import { $, esc, toast, modal } from './ui.js';

let puzzleData;
export const loadPuzzles = () => (puzzleData ??= fetch('data/puzzles.json').then(r => r.json()));

// Lichess puzzle: the first move is the opponent's setup move, then the solution alternates.
export const puzzleTask = p => {
  const [setup, ...solution] = p.moves.split(' ');
  return { fen: p.fen, setup, solution };
};

const mateMoves = chess => chess.moves({ verbose: true }).filter(m => {
  chess.move(m);
  const mate = chess.isCheckmate();
  chess.undo();
  return mate;
}).map(m => m.lan);

/** Is `uci` a correct answer at solution index i? (chess is the position BEFORE the move) */
export function isCorrect(task, chess, i, uci) {
  if (task.goal === 'mate') return mateMoves(chess).includes(uci);
  if (task.accept) return task.accept.includes(uci);
  // like lichess: any checkmate on the last move counts, even if it isn't the stored one
  return uci === task.solution[i] || (i === task.solution.length - 1 && mateMoves(chess).includes(uci));
}

/** Interactive board for one task. Callbacks: onSolved(), onWrong(). */
function trainer(boardEl, task, { onSolved, onWrong, onStatus }) {
  const chess = new Chess(task.fen);
  if (task.setup) chess.move(uciMove(task.setup));
  const me = chess.turn();
  let i = 0, last = null, done = false;
  if (task.setup) chess.undo(); // animate the setup move after the board appears

  const board = makeBoard(boardEl, chess, { orientation: me === 'w' ? 'white' : 'black', onMove });
  const show = (canMove, shapes) => board.show({ canMove: canMove && !done, lastMove: last, shapes });
  const play = uci => { last = chess.move(uciMove(uci)); };

  show(!task.setup);
  if (task.setup) setTimeout(() => { play(task.setup); show(true); }, 500);

  function onMove(m) {
    const before = new Chess(chess.fen());
    const mv = chess.move(m);
    if (!isCorrect(task, before, i, mv.lan)) {
      last = mv;
      show(false);
      onWrong();
      setTimeout(() => { chess.undo(); last = null; show(true); }, 600);
      return;
    }
    last = mv;
    i++;
    if (task.solution && i < task.solution.length) {
      show(false);
      onStatus?.('✓ Good! Keep going…');
      setTimeout(() => { play(task.solution[i++]); show(true); }, 450);
    } else {
      done = true;
      show(false);
      onSolved();
    }
  }

  const expected = () => task.goal === 'mate' ? mateMoves(chess)[0] : task.accept ? task.accept[0] : task.solution[i];
  return {
    me,
    hint() {
      const u = expected();
      show(true, [{ orig: u.slice(0, 2), brush: 'green' }]);
    },
    async solve() {
      done = true;
      const rest = task.solution ? task.solution.slice(i) : [expected()];
      for (const u of rest) {
        play(u);
        show(false);
        await new Promise(r => setTimeout(r, 600));
      }
    },
  };
}

// ---------------- Learn path ----------------
export function learnScreen(root, user) {
  const done = id => user.lessons[id];
  root.innerHTML = `<h1>Learn</h1><p class="muted">${Object.keys(user.lessons).length}/${LESSONS.length} lessons done</p>
    <ol class="path">${LESSONS.map((l, k) => {
      const locked = k > 0 && !done(LESSONS[k - 1].id) && !done(l.id);
      return `<li><a class="lesson ${done(l.id) ? 'done' : ''} ${locked ? 'locked' : ''}" ${locked ? 'aria-disabled="true"' : `href="#/lesson/${l.id}"`}>
        <span class="licon" aria-hidden="true">${l.icon}</span><span><b>${l.title}</b><small>${done(l.id) ? 'Completed ✓' : locked ? '🔒 Finish the previous lesson' : 'Start'}</small></span></a></li>`;
    }).join('')}</ol>`;
}

export async function lessonScreen(root, user, id) {
  const lesson = LESSONS.find(l => l.id === id);
  if (!lesson) return (location.hash = '#/learn');
  const steps = lesson.steps ?? (await loadPuzzles())
    .filter(p => p.themes.split(' ').includes(lesson.theme))
    .sort((a, b) => a.rating - b.rating).slice(0, 3)
    .map(p => ({ ...puzzleTask(p), text: 'Find the best move!' }));
  let k = 0;

  root.innerHTML = `<div class="topline"><a href="#/learn" class="back" aria-label="Back to lessons">‹</a><h1>${lesson.icon} ${lesson.title}</h1></div>
    <p class="intro">${esc(lesson.intro)}</p>
    <div class="progress" aria-hidden="true"><div id="bar"></div></div>
    <p class="task" id="text" aria-live="polite"></p>
    <div class="board-wrap"><div class="board" id="board"></div></div>
    <div class="controls"><button id="hint" class="ghost">💡 Hint</button><button id="next" class="primary" hidden>Next →</button></div>`;

  function step() {
    const s = steps[k];
    $('#bar', root).style.width = `${(k / steps.length) * 100}%`;
    $('#text', root).textContent = `${k + 1}/${steps.length} · ${s.text}`;
    $('#next', root).hidden = true;
    destroyBoards();
    const boardEl = document.createElement('div');
    boardEl.className = 'board';
    $('#board', root).replaceWith(boardEl);
    boardEl.id = 'board';
    const t = trainer(boardEl, s, {
      onWrong: () => toast('Not quite, try again!'),
      onStatus: msg => ($('#text', root).textContent = msg),
      onSolved: () => {
        addXp(user, 10);
        $('#text', root).textContent = '✅ Nice! +10 XP';
        if (++k < steps.length) return ($('#next', root).hidden = false);
        $('#bar', root).style.width = '100%';
        const first = !user.lessons[id];
        user.lessons[id] = true;
        addXp(user, first ? 50 : 0);
        const nextLesson = LESSONS[LESSONS.indexOf(lesson) + 1];
        modal(`<h2>Lesson complete! 🎉</h2><p>${first ? '+50 XP bonus' : 'Nice review.'}</p>
          <div class="row">${nextLesson ? '<button class="primary" data-act="next">Next lesson</button>' : ''}<button data-act="path">Back to path</button></div>`, {
          next: () => (location.hash = `#/lesson/${nextLesson.id}`),
          path: () => (location.hash = '#/learn'),
        });
      },
    });
    $('#hint', root).onclick = () => t.hint();
  }
  $('#next', root).onclick = step;
  step();
}

// ---------------- Puzzles ----------------
export function pickPuzzle(all, rating, solvedIds, skipId) {
  const solved = new Set(solvedIds);
  for (let w = 100; w <= 2000; w += 100) {
    const pool = all.filter(p => !solved.has(p.id) && p.id !== skipId && Math.abs(p.rating - rating) <= w);
    if (pool.length) return pool[Math.floor(Math.random() * pool.length)];
  }
  return all[Math.floor(Math.random() * all.length)];
}

export const eloUpdate = (rating, puzzleRating, win) =>
  Math.round(rating + 32 * ((win ? 1 : 0) - 1 / (1 + 10 ** ((puzzleRating - rating) / 400))));

export async function puzzleScreen(root, user, lastId) {
  const all = await loadPuzzles();
  const p = pickPuzzle(all, user.puzzle.rating, user.puzzle.solved, lastId);
  const P = user.puzzle;
  let clean = true, finished = false;

  root.innerHTML = `<div class="topline"><h1>Puzzles</h1><span class="pill" title="Your puzzle rating">⭐ <b id="rating">${P.rating}</b></span></div>
    <p class="task" id="text" aria-live="polite"></p>
    <div class="board-wrap"><div class="board" id="board"></div></div>
    <div class="controls">
      <button id="hint" class="ghost">💡 Hint</button>
      <button id="sol" class="ghost">👀 Solution</button>
      <button id="next" class="primary">Skip →</button>
    </div>
    <p class="muted small" id="meta"></p>`;

  const t = trainer($('#board', root), puzzleTask(p), {
    onWrong: () => { clean = false; toast('Nope! Try again 😤'); },
    onStatus: msg => ($('#text', root).textContent = msg),
    onSolved: () => finish(clean),
  });
  $('#text', root).textContent = `Your turn: find the best move for ${t.me === 'w' ? 'White' : 'Black'}.`;

  function finish(win) {
    if (finished) return;
    finished = true;
    const old = P.rating;
    P.rating = eloUpdate(P.rating, p.rating, win);
    P.played++;
    if (win) { P.wins++; P.solved.push(p.id); }
    addXp(user, win ? 15 : 3); // also saves
    $('#rating', root).textContent = P.rating;
    const diff = P.rating - old;
    $('#text', root).textContent = win ? `✅ Solved! ${diff >= 0 ? '+' : ''}${diff} rating` : `Puzzle failed (${diff}). Study the solution 👀`;
    $('#meta', root).textContent = `Puzzle ${p.id} · rated ${p.rating} · ${p.themes.split(' ').join(', ')}`;
    $('#next', root).textContent = 'Next puzzle →';
  }

  $('#hint', root).onclick = () => { clean = false; t.hint(); };
  $('#sol', root).onclick = () => { finish(false); t.solve(); };
  $('#next', root).onclick = () => {
    if (!finished) { P.played++; save(user); } // skipping counts as played, no rating change
    destroyBoards();
    puzzleScreen(root, user, p.id);
  };
}
