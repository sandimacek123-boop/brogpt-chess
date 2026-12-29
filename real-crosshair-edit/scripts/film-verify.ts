// QC for the brand film: npm run verify:film [-- path.mp4]
import assert from 'node:assert/strict';
import {execFileSync, spawnSync} from 'node:child_process';
import path from 'node:path';
import {ROOT} from './render-core';
import {FPS} from '../src/config';
import {CUT, FILM_FRAMES, FILM_HEIGHT, FILM_WIDTH, FIRST_LINE, TYPED} from '../src/film/cues';

const file = path.resolve(process.argv[2] ?? path.join(ROOT, 'out', 'REAL_Brand_Film_30s.mp4'));

// cue sheet: every cut on an eighth-note of the 120 BPM grid, typing done before Enter
for (const [name, t] of Object.entries(CUT)) if (name !== 'gather') assert.equal((t * 4) % 1, 0, `${name} is off the grid`);
assert.equal(TYPED.length, FIRST_LINE.length);
assert.ok(TYPED.every((t, i) => i === 0 || t > TYPED[i - 1]) && TYPED[TYPED.length - 1] < 3.4, 'typing must finish before Enter at 3.5 s');

const probe = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-count_packets', '-show_streams', '-show_format', '-of', 'json', file]).toString());
const v = probe.streams.find((s: {codec_type: string}) => s.codec_type === 'video');
const a = probe.streams.find((s: {codec_type: string}) => s.codec_type === 'audio');
assert.deepEqual([v.codec_name, v.width, v.height, v.r_frame_rate, v.pix_fmt], ['h264', FILM_WIDTH, FILM_HEIGHT, `${FPS}/1`, 'yuv420p']);
assert.equal(Number(v.nb_read_packets), FILM_FRAMES, 'frame count');
assert.ok(a && a.codec_name === 'aac' && a.channels === 2, 'stereo AAC score');
assert.ok(Math.abs(Number(probe.format.duration) - FILM_FRAMES / FPS) < 0.06, `duration ${probe.format.duration}`);

// one decode pass: errors, loudness, unintended black
const run = spawnSync(
  'ffmpeg',
  ['-hide_banner', '-nostats', '-i', file, '-vf', 'scale=320:-2,blackdetect=d=0.05:pix_th=0.04:pic_th=0.999', '-af', 'ebur128=peak=true:framelog=quiet', '-f', 'null', '-'],
  {encoding: 'utf8', maxBuffer: 1 << 26},
);
assert.equal(run.status, 0, 'full decode');
const log = run.stderr;
const lufs = Number(/I:\s+(-?[\d.]+) LUFS/.exec(log.slice(log.lastIndexOf('Integrated loudness')))?.[1]);
const peak = Number(/Peak:\s+(-?[\d.]+) dBFS/.exec(log)?.[1]);
assert.ok(lufs > -15.5 && lufs < -12.5, `loudness ${lufs} LUFS`);
assert.ok(peak <= -0.3, `true peak ${peak} dBFS`);
// black is allowed only at the head, the breath before the drop, the breath before the single light, and the tail
const ok = [[0, 0.4], [3.8, 4.1], [7.6, 8.02], [19.98, 20.4], [29.8, 30.1]];
for (const m of log.matchAll(/black_start:([\d.]+) black_end:([\d.]+)/g)) {
  const [s, e] = [Number(m[1]), Number(m[2])];
  assert.ok(ok.some(([x, y]) => s >= x && e <= y), `unexpected black ${s}–${e} s`);
}
console.log(`✓ ${path.basename(file)}: ${FILM_WIDTH}×${FILM_HEIGHT} @ ${FPS}, ${FILM_FRAMES} frames, ${lufs} LUFS, ${peak} dBTP, cuts on the grid`);
