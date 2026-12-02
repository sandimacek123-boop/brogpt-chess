import { currentUser, register, login, logout, levelInfo, currentStreak, save } from './auth.js';
import { cancelAll } from './engine.js';
import { destroyBoards } from './board.js';
import { learnScreen, lessonScreen, puzzleScreen } from './train.js';
import { playScreen } from './play.js';
import { reviewScreen } from './review.js';
import { gamePositions } from './analysis.js';
import { LESSONS } from './lessons.js';
import { $, esc, toast } from './ui.js';

let user = currentUser();

const routes = {
  login: root => authScreen(root, false),
  register: root => authScreen(root, true),
  home, learn: learnScreen, lesson: lessonScreen, play: playScreen,
  puzzles: puzzleScreen, games, analysis: reviewScreen, profile,
};

function route() {
  cancelAll();
  destroyBoards();
  document.querySelectorAll('.modal-bg').forEach(m => m.remove());
  const [name, arg] = location.hash.replace(/^#\/?/, '').split('/');
  const isAuth = name === 'login' || name === 'register';
  if (!user && !isAuth) return location.replace('#/login');
  if (user && (isAuth || !routes[name])) return location.replace('#/home');

  // A fresh root per visit: async work from the previous screen writes into a detached node.
  const root = document.createElement('div');
  root.className = 'screen';
  $('#app').replaceChildren(root);
  document.body.classList.toggle('authed', !!user);
  document.querySelectorAll('#tabs a').forEach(a => a.classList.toggle('on', a.hash.slice(2) === name || (a.hash === '#/learn' && name === 'lesson') || (a.hash === '#/games' && name === 'analysis')));
  window.scrollTo(0, 0);
  Promise.resolve(routes[name](root, user, arg && decodeURIComponent(arg))).catch(err => {
    console.error(err);
    root.innerHTML = `<p class="error">Something broke: ${esc(err.message)}</p><a href="#/home">Go home</a>`;
  });
}

function authScreen(root, reg) {
  root.innerHTML = `<div class="auth">
    <div class="logo" aria-hidden="true">♞</div>
    <h1>BroGPT Chess</h1>
    <p class="muted">${reg ? 'Create your account' : 'Learn chess. Level up. Destroy your friends.'}</p>
    <form id="f" class="card" novalidate>
      <label>Username<input name="u" autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="20" required></label>
      <label>Password<input name="p" type="password" autocomplete="${reg ? 'new-password' : 'current-password'}" required></label>
      ${reg ? '<label>Confirm password<input name="p2" type="password" autocomplete="new-password" required></label>' : ''}
      <p class="error" id="err" role="alert"></p>
      <button class="primary big">${reg ? 'Create account' : 'Log in'}</button>
    </form>
    <p>${reg ? 'Already have an account? <a href="#/login">Log in</a>' : 'New here? <a href="#/register">Create an account</a>'}</p>
  </div>`;
  $('#f', root).onsubmit = async e => {
    e.preventDefault();
    const f = e.target, btn = f.querySelector('button');
    try {
      if (reg && f.p.value !== f.p2.value) throw new Error("Passwords don't match");
      btn.disabled = true;
      user = reg ? await register(f.u.value.trim(), f.p.value) : await login(f.u.value, f.p.value);
      if (reg) toast(`Welcome, ${user.name}! 🎉`);
      location.hash = '#/home';
    } catch (err) {
      $('#err', root).textContent = err.message;
      btn.disabled = false;
    }
  };
}

function home(root) {
  const L = levelInfo(user.xp);
  const next = LESSONS.find(l => !user.lessons[l.id]);
  const done = LESSONS.filter(l => user.lessons[l.id]).length;
  root.innerHTML = `
    <header class="hero">
      <div><small class="muted">Welcome back,</small><h1>${esc(user.name)}</h1></div>
      <a href="#/profile" class="avatar" aria-label="Profile">${esc(user.name[0].toUpperCase())}</a>
    </header>
    <div class="card stats">
      <div class="lvl"><b>Level ${L.level}</b>
        <div class="xpbar" role="progressbar" aria-valuenow="${L.into}" aria-valuemax="${L.need}" aria-label="XP"><div style="width:${(L.into / L.need) * 100}%"></div></div>
        <small class="muted">${L.into}/${L.need} XP to level ${L.level + 1}</small></div>
      <div class="streak"><span aria-hidden="true">🔥</span><b>${currentStreak(user)}</b><small>day streak</small></div>
    </div>
    <a class="tile t-learn" href="${next ? `#/lesson/${next.id}` : '#/learn'}"><span aria-hidden="true">📚</span>
      <div><b>${next ? `Continue: ${next.title}` : 'All lessons done! 🎓'}</b><small>${done}/${LESSONS.length} lessons</small></div></a>
    <a class="tile t-play" href="#/play"><span aria-hidden="true">♟️</span>
      <div><b>${user.current ? 'Resume your game' : 'Play vs bots'}</b><small>6 bots from 400 to 3000+, or pass & play</small></div></a>
    <a class="tile t-puzzles" href="#/puzzles"><span aria-hidden="true">🧩</span>
      <div><b>Puzzles</b><small>Rating ${user.puzzle.rating} · ${user.puzzle.solved.length} solved</small></div></a>
    <a class="tile t-games" href="#/games"><span aria-hidden="true">🔍</span>
      <div><b>Game analysis</b><small>${user.games.length} saved games · free Stockfish review</small></div></a>`;
}

function games(root) {
  root.innerHTML = `<h1>My games</h1>
    <details class="card"><summary>📋 Import a game (PGN from chess.com / lichess)</summary>
      <textarea id="pgn" rows="6" placeholder='[Event "..."]&#10;1. e4 e5 2. Nf3 ...' aria-label="PGN"></textarea>
      <button class="primary" id="imp">Import & analyze</button></details>
    ${user.games.length ? '' : '<p class="muted center">No games yet. Go play one! ♟️</p>'}
    <ul class="games">${[...user.games].reverse().map(g => `<li><a href="#/analysis/${g.id}">
      <b>${esc(g.white)} vs ${esc(g.black)}</b><span class="res">${esc(g.result)}</span>
      <small>${new Date(g.id).toLocaleDateString()} · ${g.evals ? 'analyzed ✓' : 'tap to analyze'}</small></a></li>`).join('')}</ul>`;
  $('#imp', root).onclick = () => {
    const pgn = $('#pgn', root).value.trim();
    try {
      const { moves, headers } = gamePositions(pgn);
      if (!moves.length) throw new Error('no moves');
      const game = { id: Date.now(), pgn, white: headers.White || 'White', black: headers.Black || 'Black', result: headers.Result || '*', evals: null };
      user.games.push(game);
      save(user);
      location.hash = `#/analysis/${game.id}`;
    } catch {
      toast("Couldn't read that PGN 🤔");
    }
  };
}

function profile(root) {
  const L = levelInfo(user.xp), P = user.puzzle;
  const mine = g => g.white === user.name ? 'w' : g.black === user.name ? 'b' : null;
  const wins = user.games.filter(g => (mine(g) === 'w' && g.result === '1-0') || (mine(g) === 'b' && g.result === '0-1')).length;
  const stat = (v, k) => `<div class="stat"><b>${v}</b><small>${k}</small></div>`;
  root.innerHTML = `<div class="topline"><h1>${esc(user.name)}</h1></div>
    <p class="muted">Member since ${new Date(user.created).toLocaleDateString()}</p>
    <div class="grid">
      ${stat(L.level, 'level')}${stat(user.xp, 'total XP')}${stat(`🔥 ${currentStreak(user)}`, 'day streak')}
      ${stat(P.rating, 'puzzle rating')}${stat(P.solved.length, 'puzzles solved')}${stat(`${P.played ? Math.round((P.wins / P.played) * 100) : 0}%`, 'puzzle success')}
      ${stat(`${LESSONS.filter(l => user.lessons[l.id]).length}/${LESSONS.length}`, 'lessons')}${stat(user.games.length, 'games')}${stat(wins, 'wins')}
    </div>
    <button id="logout" class="ghost danger big">Log out</button>`;
  $('#logout', root).onclick = () => {
    logout();
    user = null;
    location.hash = '#/login';
  };
}

window.addEventListener('hashchange', route);
route();
