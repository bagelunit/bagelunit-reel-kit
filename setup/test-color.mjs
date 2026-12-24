#!/usr/bin/env node
// A colour drawn in a scene must come out of the render the same on an HD player (BT.709), and the file must say so.
import { spawnSync, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kit-color-'));
const colors = ['D97757', '1F8A4C', 'E23B2E'];
const html = path.join(dir, 'swatch.html'), out = path.join(dir, 'swatch.mp4');
fs.writeFileSync(html, `<!doctype html><body data-width="1080" data-height="1920" style="margin:0">${colors.map((c) => `<div style="height:640px;background:#${c}"></div>`).join('')}<script>window.__scene={ready:Promise.resolve(),seek(){}}</script>`);
let failed = 0;
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) failed++; };
// the check needs ffmpeg, ffprobe and the render browser: say so and skip where one is missing
const skip = (why) => { console.log(`SKIPPED  ${why}, so the colour render was not checked`); fs.rmSync(dir, { recursive: true, force: true }); process.exit(0); };
if (['ffmpeg', 'ffprobe'].some((p) => spawnSync(p, ['-version']).status !== 0)) skip('no ffmpeg here');
try {
  const r = spawnSync(process.execPath, [path.join(ROOT, 'studio/styles/_core/render-scene.mjs'), '--html', html, '--out', out, '--duration', '0.2'], { encoding: 'utf8' });
  if (r.status !== 0 && /Playwright not found|Executable doesn't exist|playwright install/.test(r.stderr)) skip('no browser here');
  check(r.status === 0, `render ${r.status === 0 ? '' : r.stderr}`);
  const tags = execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=pix_fmt,color_range,color_space,color_transfer,color_primaries', '-of', 'csv=p=0', out], { encoding: 'utf8' }).trim().replace(/,+$/, '');
  check(tags === 'yuv420p,tv,bt709,bt709,bt709', `tags: ${tags}`);
  const raw = execFileSync('ffmpeg', ['-v', 'error', '-i', out, '-frames:v', '1', '-vf', 'scale=in_color_matrix=bt709:in_range=tv:out_range=pc:flags=accurate_rnd+full_chroma_int,format=rgb24', '-f', 'rawvideo', '-'], { maxBuffer: 1 << 25 });
  colors.forEach((c, i) => {
    const at = ((i * 640 + 320) * 1080 + 540) * 3;
    const got = [...raw.subarray(at, at + 3)];
    const off = Math.max(...got.map((v, k) => Math.abs(v - parseInt(c.slice(k * 2, k * 2 + 2), 16))));
    check(off <= 4, `#${c} off by ${off}`);
  });
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}
process.exit(failed ? 1 : 0);
