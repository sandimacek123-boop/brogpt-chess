// QC for the chaos edit: npm run verify:chaos [-- path.mp4]
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import path from 'node:path';
import {ROOT} from './render-core';
import {FPS} from '../src/config';
import {CHAOS_FRAMES, CHAOS_SIZE, CUT, HITS, beat} from '../src/chaos/cues';

const file = path.resolve(process.argv[2] ?? path.join(ROOT, 'out', 'Chaos_Edit_19s.mp4'));
const run = (cmd: string, args: string[]) => {
  const r = spawnSync(cmd, args, {encoding: 'utf8', maxBuffer: 1 << 27});
  assert.equal(r.status, 0, `${cmd}: ${r.stderr.slice(-400)}`);
  return r;
};

// the plan: every cut is on a beat and every cut is also a hit
for (const [name, n] of Object.entries(CUT)) {
  assert.ok(Number.isInteger(n), `${name} is off the beat`);
  assert.ok(n === 24 || HITS.some(([h]) => h === n), `nothing hits on the cut to ${name}`); // 24 is the drop into silence
}

const probe = JSON.parse(run('ffprobe', ['-v', 'error', '-count_packets', '-show_streams', '-show_format', '-of', 'json', file]).stdout);
const v = probe.streams.find((s: {codec_type: string}) => s.codec_type === 'video');
const a = probe.streams.find((s: {codec_type: string}) => s.codec_type === 'audio');
assert.deepEqual([v.codec_name, v.width, v.height, v.r_frame_rate, v.pix_fmt], ['h264', CHAOS_SIZE, CHAOS_SIZE, `${FPS}/1`, 'yuv420p']);
assert.equal(Number(v.nb_read_packets), CHAOS_FRAMES, 'frame count');
assert.ok(a && a.codec_name === 'aac' && a.channels === 2, 'stereo AAC score');
assert.ok(Math.abs(Number(probe.format.duration) - CHAOS_FRAMES / FPS) < 0.06, `duration ${probe.format.duration}`);

// one decode pass: errors, loudness, brightness of every frame
const {stderr, stdout} = run('ffmpeg', ['-hide_banner', '-nostats', '-i', file, '-vf', 'scale=270:-2,signalstats,scdet=t=100,metadata=print:file=-', '-af', 'ebur128=peak=true:framelog=quiet', '-f', 'null', '-']);
const lufs = Number(/I:\s+(-?[\d.]+) LUFS/.exec(stderr.slice(stderr.lastIndexOf('Integrated loudness')))?.[1]);
const peak = Number(/Peak:\s+(-?[\d.]+) dBFS/.exec(stderr)?.[1]);
assert.ok(lufs > -10.5 && lufs < -7, `loudness ${lufs} LUFS`);
assert.ok(peak <= 0, `true peak ${peak} dBFS`);

// the file: the picture really changes on those frames (catches a drifting join)
const change = [...stdout.matchAll(/scd\.mafd=([\d.]+)/g)].map((m) => Number(m[1]));
assert.equal(change.length, CHAOS_FRAMES);
// the other cuts have a camera dive or photocopy frames right beside them, so they are not a single clean peak
for (const name of ['logo', 'fall', 'ruins', 'portrait', 'finale'] as const) {
  const f = Math.ceil(beat(CUT[name]) * FPS - 1e-4);
  const near = change.slice(f - 5, f + 6);
  assert.equal(near.indexOf(Math.max(...near)), 5, `the cut to ${name} is not on frame ${f}: ${near.map((x) => x.toFixed(0)).join(' ')}`);
}

const luma = [...stdout.matchAll(/YAVG=([\d.]+)/g)].map((m) => Math.max(0, (Number(m[1]) - 16) / 219) ** 2.2);
assert.equal(luma.length, CHAOS_FRAMES);
const dark = luma.findIndex((y, i) => i > 6 && i < CHAOS_FRAMES - 30 && y < 0.0004);
assert.equal(dark, -1, `unexpected black at ${(dark / FPS).toFixed(2)} s`);
// WCAG 2.3.1: no more than three flashes in any second. A flash is a swing of ≥ 10 % brightness and back, from a dark state.
// shortcut: measured on the whole frame's average, use a PEAT/Harding test before broadcast
const turns: number[] = [];
let ref = luma[0];
let dir = 0;
luma.forEach((y, i) => {
  if (dir >= 0 ? y > ref : y < ref) ref = y;
  else if (Math.abs(y - ref) >= 0.1 && Math.min(y, ref) < 0.8) (turns.push(i), (dir = y > ref ? 1 : -1), (ref = y));
});
const flashes = Math.max(...luma.map((_, i) => turns.filter((f) => f >= i && f < i + FPS).length)) / 2;
assert.ok(flashes <= 3, `${flashes} flashes in one second`);
console.log(`✓ ${path.basename(file)}: ${CHAOS_SIZE}×${CHAOS_SIZE} @ ${FPS}, ${CHAOS_FRAMES} frames, ${lufs} LUFS, ${peak} dBTP, cuts on the beat, worst second has ${flashes} flashes`);
