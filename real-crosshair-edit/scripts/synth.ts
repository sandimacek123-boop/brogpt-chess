// DSP shared by the two scores (film-audio.ts, chaos-audio.ts)
import fs from 'node:fs';
import path from 'node:path';

export const SR = 48000;
export const TAU = Math.PI * 2;
export type Bus = [Float32Array, Float32Array];
export const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
export const midi = (n: number) => 440 * 2 ** ((n - 69) / 12);

/** state-variable filter, cutoff may move */
export const filter = (kind: 'lp' | 'bp' | 'hp', q = 0.8) => {
  let ic1 = 0;
  let ic2 = 0;
  return (x: number, fc: number) => {
    const g = Math.tan((Math.PI * clamp(fc, 10, SR * 0.45)) / SR);
    const a1 = 1 / (1 + g * (g + 1 / q));
    const v3 = x - ic2;
    const v1 = a1 * ic1 + g * a1 * v3;
    const v2 = ic2 + g * a1 * ic1 + g * g * a1 * v3;
    ic1 = 2 * v1 - ic1;
    ic2 = 2 * v2 - ic2;
    return kind === 'lp' ? v2 : kind === 'bp' ? v1 / q : x - v1 / q - v2;
  };
};

/** band-limited saw (polyBLEP) */
export const saw = (f: number, phase: number) => {
  let p = phase;
  const d = f / SR;
  return () => {
    p += d;
    if (p >= 1) p -= 1;
    let v = 2 * p - 1;
    if (p < d) v -= -((1 - p / d) ** 2);
    else if (p > 1 - d) v -= (1 - (1 - p) / d) ** 2;
    return v;
  };
};

export const fft = (re: Float64Array, im: Float64Array, inv = false) => {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const a = ((inv ? TAU : -TAU) / len);
    const half = len >> 1;
    const cs = new Float64Array(half);
    const sn = new Float64Array(half);
    for (let k = 0; k < half; k++) {
      cs[k] = Math.cos(a * k);
      sn[k] = Math.sin(a * k);
    }
    for (let i = 0; i < n; i += len) {
      for (let k = 0; k < half; k++) {
        const p = i + k;
        const q = p + half;
        const xr = re[q] * cs[k] - im[q] * sn[k];
        const xi = re[q] * sn[k] + im[q] * cs[k];
        re[q] = re[p] - xr;
        im[q] = im[p] - xi;
        re[p] += xr;
        im[p] += xi;
      }
    }
  }
  if (inv) for (let i = 0; i < n; i++) re[i] /= n;
};

/** 16-bit stereo WAV with triangular dither */
export const writeWav = (file: string, out: Bus, gain: number, rand: () => number) => {
  const N = out[0].length;
  const wav = Buffer.alloc(44 + N * 4);
  wav.write('RIFF', 0);
  wav.writeUInt32LE(36 + N * 4, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(2, 22);
  wav.writeUInt32LE(SR, 24);
  wav.writeUInt32LE(SR * 4, 28);
  wav.writeUInt16LE(4, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(N * 4, 40);
  for (let i = 0; i < N; i++) for (const ch of [0, 1]) wav.writeInt16LE(Math.round(out[ch][i] * gain * 32767 + (rand() - rand()) * 0.5), 44 + i * 4 + ch * 2);
  fs.mkdirSync(path.dirname(file), {recursive: true});
  fs.writeFileSync(file, wav);
};
