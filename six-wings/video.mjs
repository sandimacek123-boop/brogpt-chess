// node video.mjs <out.mp4> <width> <height> <fps> [from] [to]   draws every frame of the film and joins them with ffmpeg
import { spawn, execFileSync } from 'node:child_process'; import { mkdtempSync, renameSync, rmSync } from 'node:fs'; import { cpus } from 'node:os';
const [out, w, h, fps, from = 0, to = 18.5] = process.argv.slice(2), n = Math.round((to - from) * fps), jobs = cpus().length, dir = mkdtempSync('frames-');
const name = i => `${dir}/${(+from + i / fps).toFixed(3).padStart(6, '0')}.png`;
// every process draws every jobs-th frame, so that the heavy middle is shared
await Promise.all(Array.from({ length: jobs }, (_, j) => new Promise((ok, no) => spawn('node', ['shot.mjs', dir, w, h, ...Array.from({ length: Math.ceil((n - j) / jobs) }, (_, i) => +from + (j + i * jobs) / fps)], { stdio: ['ignore', 'ignore', 'inherit'] }).on('exit', c => c ? no(new Error('drawing failed')) : ok()))));
for (let i = 0; i < n; i++) renameSync(name(i), `${dir}/f${String(i).padStart(5, '0')}.png`);
execFileSync('ffmpeg', ['-v', 'error', '-y', '-framerate', fps, '-i', `${dir}/f%05d.png`, '-c:v', 'libx264', '-crf', '17', '-preset', 'slow', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out]);
rmSync(dir, { recursive: true });
