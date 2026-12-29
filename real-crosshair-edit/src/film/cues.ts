// One cue sheet for the 30 s brand film. The picture (shots.ts) and the score
// (scripts/film-audio.ts) both read it, so every cut lands on its hit.
// 120 BPM: 1 beat = 0.5 s = 30 frames, 1 bar = 2 s, 15 bars.

export const FILM_ID = 'RealBrandFilm';
export const FILM_FRAMES = 1800;
export const FILM_WIDTH = 1920;
export const FILM_HEIGHT = 1080;
export const FILM_SCORE = 'audio/real-film-score.wav'; // written by scripts/film-audio.ts

export const FIRST_LINE = '-- it starts with one line';

/** seconds at which each character of FIRST_LINE lands: human rhythm, not a metronome */
export const TYPED: number[] = (() => {
  let t = 0.95;
  return [...FIRST_LINE].map((c, i) => {
    const at = t;
    t += 0.062 + 0.026 * Math.sin(i * 2.4) + (c === ' ' ? 0.045 : 0);
    return at;
  });
})();

/** shot start times (s) */
export const CUT = {
  line: 0,
  tease: 4, // four 1 s macros of the mark
  drop: 8,
  editor: 9.5,
  inject: 12,
  five: 13.5,
  hub: 15,
  free: 18,
  one: 20, // everything stops: a single light
  many: 21.5, // …and then the other 354,999
  gather: 23.6,
  logo: 26,
  end: 30,
} as const;

/** "Trusted users 355k+", comparison table on projectreal.gg, checked 2026-12-29 */
export const USERS = 355_000;
