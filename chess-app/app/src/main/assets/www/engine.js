// One Stockfish worker for the whole app. Requests run one at a time, in order.
let worker = null;
let queue = Promise.resolve();
let generation = 0; // bumped by cancelAll(): queued jobs from older generations resolve to null

function engine() {
  if (!worker) {
    worker = new Worker('vendor/stockfish-19-lite-single.js');
    worker.postMessage('uci');
  }
  return worker;
}

/**
 * Search a position. Scores come back from WHITE's point of view.
 * @returns {Promise<{best: string|null, cp: number|null, mate: number|null, pv: string[]}|null>}
 */
export function analyse(fen, { depth = 12, movetime = 0, skill = 20 } = {}) {
  const gen = generation;
  const job = queue.then(() => new Promise(resolve => {
    if (gen !== generation) return resolve(null);
    const w = engine();
    const sign = fen.split(' ')[1] === 'b' ? -1 : 1;
    const out = { best: null, cp: null, mate: null, pv: [] };
    w.onmessage = e => {
      const line = String(e.data);
      if (line.startsWith('info') && line.includes(' score ')) {
        const m = line.match(/score (cp|mate) (-?\d+)/);
        if (m) {
          out.cp = m[1] === 'cp' ? sign * +m[2] : null;
          out.mate = m[1] === 'mate' ? sign * +m[2] : null;
        }
        const pv = line.match(/ pv (.+)$/);
        if (pv) out.pv = pv[1].split(' ');
      } else if (line.startsWith('bestmove')) {
        const best = line.split(' ')[1];
        out.best = best && best !== '(none)' ? best : null;
        resolve(gen === generation ? out : null);
      }
    };
    w.postMessage(`setoption name Skill Level value ${skill}`);
    w.postMessage(`position fen ${fen}`);
    w.postMessage(`go depth ${depth}${movetime ? ` movetime ${movetime}` : ''}`);
  }));
  queue = job.catch(() => null);
  return job;
}

/** Drop everything queued and stop the current search (e.g. when leaving a screen). */
export function cancelAll() {
  generation++;
  worker?.postMessage('stop');
}
