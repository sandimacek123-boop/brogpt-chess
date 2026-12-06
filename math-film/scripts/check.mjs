// Checks the exported film: H.264 1920×1080 at 60 fps, exactly 1800 frames (30 s), with the AAC soundtrack.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';

const file = process.argv[2] ?? 'out/Mathematics_30s.mp4';
const {streams} = JSON.parse(
  execFileSync('ffprobe', ['-v', 'error', '-count_frames', '-show_entries', 'stream=codec_type,codec_name,width,height,r_frame_rate,nb_read_frames,duration', '-of', 'json', file]).toString(),
);
const v = streams.find((s) => s.codec_type === 'video');
const a = streams.find((s) => s.codec_type === 'audio');
assert.equal(v.codec_name, 'h264');
assert.equal(`${v.width}x${v.height}`, '1920x1080');
assert.equal(v.r_frame_rate, '60/1');
assert.equal(Number(v.nb_read_frames), 1800, 'expected exactly 1800 frames');
assert.ok(a?.codec_name === 'aac', 'soundtrack missing');
assert.ok(Math.abs(Number(a.duration) - 30) < 0.05, `audio is ${a.duration} s`);
console.log(`✓ ${file}: h264 1920x1080 @ 60 fps, 1800 frames (30 s), aac soundtrack ${Number(a.duration).toFixed(2)} s`);
