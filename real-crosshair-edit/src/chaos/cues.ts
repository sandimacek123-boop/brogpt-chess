// Cue sheet for the chaos edit. Everything hangs off the beat grid measured in
// the supplied track (101.19 BPM, first downbeat at 0.115 s); picture and score both read it.
export const CHAOS_ID = 'ChaosEdit';
export const CHAOS_SIZE = 1080;
export const CHAOS_FRAMES = 1140; // 19 s at 60 fps, the length of the supplied track
export const CHAOS_SCORE = 'audio/chaos-score.wav';
export const BEAT = 0.59296;
export const beat = (n: number) => 0.115 + n * BEAT;

/** shot starts, in beats */
export const CUT = {desk: 0, eye: 2, space: 4, hold: 6, logo: 8, dial: 10, fall: 12, giant: 16, ruins: 20, portrait: 24, finale: 28, end: 31};

/** things that break, in beats → how hard (0..1). Drives camera shake, print damage and the impacts in the score. */
export const HITS: Array<[number, number]> = [
  [0, 0.5], [1, 0.8], [2, 0.45], [3, 0.6], [3.5, 0.5], [4, 1], [5, 0.55], [6, 0.6], [7, 1], [8, 0.5], [9, 0.6], [9.5, 0.6], [10, 1], [11, 1],
  [12, 0.6], [13, 0.9], [14, 0.9], [15, 0.9], [16, 0.7], [18, 1], [19, 0.5], [20, 0.7], [21, 0.8], [22, 0.8], [23, 0.9], [25, 0.35], [26, 0.5], [27, 1], [28, 0.4], [29, 1], [30, 1], [31, 1],
];
