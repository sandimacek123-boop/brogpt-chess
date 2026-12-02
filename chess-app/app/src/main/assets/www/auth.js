// On-device accounts. Each user is one localStorage record holding a PBKDF2 hash + all progress.
const SESSION = 'bgc.session';
const key = name => 'bgc.user.' + name.toLowerCase();
const hex = bytes => [...new Uint8Array(bytes)].map(b => b.toString(16).padStart(2, '0')).join('');
const unhex = s => new Uint8Array(s.match(/../g).map(h => parseInt(h, 16)));

async function hashPassword(password, saltHex) {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: unhex(saltHex), iterations: 100000 }, k, 256);
  return hex(bits);
}

export function validate(name, password) {
  if (!/^[A-Za-z0-9_]{3,20}$/.test(name)) return 'Username: 3–20 letters, numbers or _';
  if (password.length < 6) return 'Password needs at least 6 characters';
  return null;
}

export async function register(name, password) {
  const err = validate(name, password);
  if (err) throw new Error(err);
  if (localStorage.getItem(key(name))) throw new Error('That username is taken');
  const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
  const user = {
    name, salt, hash: await hashPassword(password, salt), created: Date.now(),
    xp: 0, streak: { day: null, count: 0 }, lessons: {},
    puzzle: { rating: 1000, solved: [], played: 0, wins: 0 },
    games: [], current: null,
  };
  save(user);
  localStorage.setItem(SESSION, name);
  return user;
}

export async function login(name, password) {
  const raw = localStorage.getItem(key(name.trim()));
  const user = raw && JSON.parse(raw);
  if (!user || await hashPassword(password, user.salt) !== user.hash) throw new Error('Wrong username or password');
  localStorage.setItem(SESSION, user.name);
  return user;
}

export function currentUser() {
  const name = localStorage.getItem(SESSION);
  const raw = name && localStorage.getItem(key(name));
  return raw ? JSON.parse(raw) : null;
}

export function logout() {
  localStorage.removeItem(SESSION);
}

export function save(user) {
  // shortcut: keeps the newest 200 games so localStorage (~5 MB) can't fill up; move to IndexedDB if users want more
  if (user.games.length > 200) user.games = user.games.slice(-200);
  localStorage.setItem(key(user.name), JSON.stringify(user));
}

// ---- progress: XP, levels, daily streak ----
export const levelInfo = xp => {
  const level = Math.floor(Math.sqrt(xp / 50)) + 1; // level L starts at 50·(L-1)² XP
  const from = 50 * (level - 1) ** 2, to = 50 * level ** 2;
  return { level, into: xp - from, need: to - from };
};

const dayKey = d => d.toLocaleDateString('en-CA'); // local YYYY-MM-DD

/** Streak as of today (a streak whose last day is older than yesterday is over). */
export const currentStreak = (user, now = new Date()) =>
  [dayKey(now), dayKey(new Date(now - 864e5))].includes(user.streak.day) ? user.streak.count : 0;

export function addXp(user, amount, now = new Date()) {
  user.xp += amount;
  const today = dayKey(now), yesterday = dayKey(new Date(now - 864e5));
  if (user.streak.day !== today) {
    user.streak.count = user.streak.day === yesterday ? user.streak.count + 1 : 1;
    user.streak.day = today;
  }
  save(user);
}
