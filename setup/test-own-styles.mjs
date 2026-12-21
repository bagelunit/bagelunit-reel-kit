#!/usr/bin/env node
// A brand's own styles (studio/tools/stylebook.py, kit style, /style-maker), with no key and no network, in a temp brand folder:
//  1. a new style starts as the kit's worked example and check names everything it still needs
//  2. with its look written, its own code and frames, it is ready to show; approve records the owner's yes; list and kit styles show it
//  3. kit start --style <id> starts a reel in it (the look file, no example shots, reel.json pointing at the style) and
//     kit plan init fills the plan's look from the style, leaving the place, the silence and the peak to the reel
//  4. a reel's look is saved as a style (--from-reel), and a style whose palette is almost another's is noticed
//  5. with a browser: kit style frames renders the sheet and measures the render; a Blender render is a layer of the custom stage
//   node setup/test-own-styles.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const STUDIO = path.join(REPO, 'studio');
const PY = process.platform === 'win32' ? 'python' : 'python3';
const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'own-styles-')));
const brand = path.join(tmp, 'acme-reels');
let failures = 0;
const ok = (m) => console.log('ok   ' + m);
const fail = (m) => { failures++; console.error('FAIL: ' + m); };
const check = (cond, m) => (cond ? ok(m) : fail(m));
const out = (r) => (r.stdout || '') + (r.stderr || '');
const kit = (...a) => spawnSync('node', [path.join(STUDIO, 'tools', 'kit.mjs'), ...a], { encoding: 'utf8', cwd: brand });
const py = (tool, ...a) => spawnSync(PY, [path.join(STUDIO, 'tools', tool), ...a], { encoding: 'utf8', cwd: brand });
const readJSON = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const writeJSON = (f, d) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(d, null, 2) + '\n'); };
const findings = (r) => { try { return JSON.parse(r.stdout); } catch { return { findings: [], parse: out(r) }; } };
const rules = (j, level = 'ERROR') => new Set(j.findings.filter((f) => f.level === level).map((f) => f.rule));

writeJSON(path.join(brand, 'brand', 'brand.json'), { name: 'Acme', slug: 'acme' });
fs.writeFileSync(path.join(brand, '.kit-version'), '1.0.0\n');
const LOOK = { palette: { dark: '#101a14', light: '#f3efe0', accent: '#ff7a1a' },
  light: { key: 'a row of paper lanterns over the stalls, top of the frame', falloff: 'wet black street, the far stalls only as glow' },
  lens: 'knee height in the lane, the puddles filling the bottom third', texture: 'wet asphalt, oiled paper, steam; a still grain',
  type: 'hand-painted sign caps on hanging boards, the key word in lantern orange', motion: 'slow and heavy in the rain; the lens walks, it never cuts fast',
  sound: { world: 'rain on awnings and a far generator', contact: 'a ladle on a steel pot, short and bright' } };

// -- 1. a new style ------------------------------------------------------------------------------------------------------
{
  const none = kit('style', 'list');
  check(none.status === 0 && /no styles of its own yet/.test(out(none)) && /not a limit/.test(out(none)), 'a brand with no styles is told the kit\'s are a starting set, not a limit');
  const r = kit('style', 'new', 'night-market', '--name', 'Night Market', '--made-by', 'ai', '--from', 'a reel about street food');
  const dir = path.join(brand, 'brand', 'styles', 'night-market');
  const st = fs.existsSync(path.join(dir, 'style.json')) ? readJSON(path.join(dir, 'style.json')) : {};
  check(r.status === 0 && st.id === 'night-market' && st.base === 'custom' && st.status === 'draft' && st.made_by === 'ai'
    && ['look.js', 'index.html', 'script.txt', 'STYLE.md', 'shots/01-counter.js'].every((f) => fs.existsSync(path.join(dir, f)))
    && fs.existsSync(path.join(brand, 'brand', 'styles', 'README.md')), `kit style new makes brand/styles/<id>/ as a small reel with style.json and STYLE.md${r.status ? ': ' + out(r) : ''}`);
  const j = findings(kit('style', 'check', 'night-market', '--json'));
  check(j.ok === false && ['direction', 'palette', 'sound-direction', 'for', 'own-work', 'frames'].every((x) => rules(j).has(x)),
    `check names everything a new style still needs: ${[...rules(j)].join(', ')}`);
  check(j.findings.some((f) => f.rule === 'own-work' && /still the kit's example look/.test(f.message)) && j.findings.some((f) => f.rule === 'own-work' && /test shot/.test(f.message)),
    'a look and test shots that are still the kit\'s example are refused');
  check(kit('style', 'approve', 'night-market').status === 1, 'approve is refused while check has an error');
  check(kit('style', 'new', 'print').status !== 0 && kit('style', 'new', 'Bad Name').status !== 0 && kit('style', 'new', 'night-market').status !== 0,
    'a kit style\'s id, a name that is not an id and an id that exists are refused');
  check(kit('style', 'new', 'old-engine', '--base', 'print').status !== 0, 'a style is built on custom or depth, nothing else');
}

// -- 2. finished, shown, approved ----------------------------------------------------------------------------------------
const dir = path.join(brand, 'brand', 'styles', 'night-market');
{
  const st = readJSON(path.join(dir, 'style.json'));
  st.direction = LOOK;
  st.for = 'food, places and small trades: anything that happens at a counter after dark';
  writeJSON(path.join(dir, 'style.json'), st);
  fs.appendFileSync(path.join(dir, 'look.js'), '\n// the night market\'s own parts\nexport function lantern(S, x, y) { S.ctx.fillStyle = S.P.accent; S.ctx.fillRect(x - 30, y - 40, 60, 80); }\n');
  for (const f of fs.readdirSync(path.join(dir, 'shots'))) fs.appendFileSync(path.join(dir, 'shots', f), '\n// written for the night market\n');
  let j = findings(kit('style', 'check', 'night-market', '--json'));
  check([...rules(j)].join() === 'frames', `with the look written and its own code, only the frames are missing: ${[...rules(j)].join(', ')}`);
  const fr = kit('style', 'frames', 'night-market');
  if (fs.existsSync(path.join(dir, 'frames', 'sheet.jpg'))) {
    check(/frames\/sheet\.jpg written/.test(out(fr)) && !/problem while drawing/.test(out(fr)), `kit style frames renders the sheet with no drawing problem${fr.status ? ': ' + out(fr).slice(-300) : ''}`);
    const m = fs.existsSync(path.join(dir, 'frames', 'measures.json')) ? readJSON(path.join(dir, 'frames', 'measures.json')) : null;
    if (m) check(m.light_max > 90 && m.moving_share > 50 && /information only/.test(out(fr)) && !/score|PASS|FAIL/.test(out(fr)), `and says what the test render shows, as information: light ${m.light_min} to ${m.light_max}, moving ${m.moving_share} %`);
    else console.log('SKIPPED the measures of the test render (numpy or ffmpeg missing)');
  } else {
    console.log('SKIPPED kit style frames (no headless browser here); a stand-in sheet is used for the rest');
    fs.mkdirSync(path.join(dir, 'frames'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'frames', 'sheet.jpg'), 'stand-in');
  }
  const later = new Date(Date.now() + 5000);
  fs.utimesSync(path.join(dir, 'frames', 'sheet.jpg'), later, later);
  const txt = kit('style', 'check', 'night-market');
  check(txt.status === 0 && /Ready to show/.test(out(txt)) && /kit style approve night-market/.test(out(txt)), 'check then says it is ready to show the owner');
  // a file changed after the frames: they are stale again
  const far = new Date(Date.now() + 60000);
  fs.utimesSync(path.join(dir, 'look.js'), far, far);
  j = findings(kit('style', 'check', 'night-market', '--json'));
  check(j.findings.some((f) => f.rule === 'frames' && /older than look\.js/.test(f.message)), 'frames older than a file of the style are stale: what is approved is what is there');
  const farther = new Date(Date.now() + 120000);
  fs.utimesSync(path.join(dir, 'frames', 'sheet.jpg'), farther, farther);
  const ap = kit('style', 'approve', 'night-market', '--note', 'yes to the sheet');
  const st2 = readJSON(path.join(dir, 'style.json'));
  check(ap.status === 0 && st2.status === 'approved' && st2.approved.note === 'yes to the sheet' && /approved/.test(fs.readFileSync(path.join(dir, 'STYLE.md'), 'utf8')), 'approve records the owner\'s yes in style.json and STYLE.md');
  const ls = kit('style', 'list'), all = kit('styles');
  check(/night-market\s+approved\s+on custom/.test(out(ls)) && /your styles \(1\), made for this brand:\n\s+night-market/.test(out(all)) && /bagelunit styles \(24\)/.test(out(all)) && /not a limit/.test(out(all)),
    'kit style list shows it, and kit styles lists the brand\'s styles above the kit\'s');
}

// -- 3. a reel in the style ----------------------------------------------------------------------------------------------
const reel = path.join(brand, 'reels', 'first');
{
  const r = kit('start', 'reels/first', '--style', 'night-market', '--anywhere');
  const cfg = fs.existsSync(path.join(reel, 'reel.json')) ? readJSON(path.join(reel, 'reel.json')) : {};
  check(r.status === 0 && cfg.style === 'custom' && cfg.look?.style === 'night-market' && fs.existsSync(path.join(reel, 'look.js')) && fs.existsSync(path.join(reel, 'index.html'))
    && /lantern/.test(fs.readFileSync(path.join(reel, 'look.js'), 'utf8')) && !fs.readdirSync(path.join(reel, 'shots')).length,
  `kit start --style <own id> starts a reel with the style's look file and none of the example shots${r.status ? ': ' + out(r) : ''}`);
  check(readJSON(path.join(dir, 'style.json')).used_by.join() === 'first', 'the style remembers the reels made in it');
  const TEXT = 'The stall opens at nine. One pot, one ladle, one queue. Nobody leaves hungry.';
  fs.writeFileSync(path.join(reel, 'script.txt'), TEXT + '\n');
  writeJSON(path.join(reel, 'build', 'words.json'), TEXT.split(' ').map((w, i) => ({ w, s: +(0.2 + i * 0.4).toFixed(3), e: +(0.5 + i * 0.4).toFixed(3) })));
  const init = py('plan.py', reel, 'init');
  const plan = fs.existsSync(path.join(reel, 'visual-plan.json')) ? readJSON(path.join(reel, 'visual-plan.json')) : { direction: {} };
  const d = plan.direction;
  check(init.status === 0 && /the look comes from your style "Night Market"/.test(out(init)) && d.palette?.accent === '#ff7a1a' && d.light?.key === LOOK.light.key && d.lens === LOOK.lens
    && d.sound?.world === LOOK.sound.world && d.place === '' && d.sound?.silence === '' && d.peak === '',
  'kit plan init fills the plan\'s look from the style and leaves the place, the silence and the peak to the reel');
  const bad = kit('start', 'reels/second', '--style', 'no-such-style', '--anywhere');
  check(bad.status !== 0 && /one of this brand's own \(kit style list/.test(out(bad)), 'an unknown style names both lists: the kit\'s and the brand\'s own');
}

// -- 4. a reel's look saved as a style ------------------------------------------------------------------------------------
{
  fs.mkdirSync(path.join(reel, 'shots'), { recursive: true });
  for (const id of ['01-stall', '02-pot', '03-queue']) fs.writeFileSync(path.join(reel, 'shots', `${id}.js`), 'export default { draw(S) { S.ctx.fillStyle = S.P.accent; S.ctx.fillRect(200, 600, 600, 600); } };\n');
  const r = kit('style', 'new', 'market-saved', '--from-reel', 'reels/first', '--for', 'the same market, kept as it was in the first reel');
  const sdir = path.join(brand, 'brand', 'styles', 'market-saved');
  const st = fs.existsSync(path.join(sdir, 'style.json')) ? readJSON(path.join(sdir, 'style.json')) : { direction: {} };
  check(r.status === 0 && st.made_by === 'owner' && st.from === 'the reel first' && st.direction.palette?.accent === '#ff7a1a' && st.direction.lens === LOOK.lens
    && fs.existsSync(path.join(sdir, 'shots', '02-pot.js')) && fs.existsSync(path.join(sdir, 'visual-plan.json')) && fs.existsSync(path.join(sdir, 'build', 'words.json')) && !fs.existsSync(path.join(sdir, 'audio')),
  `--from-reel saves a reel's look: its look file, its shots as the test reel, its plan's look, its timing and no audio${r.status ? ': ' + out(r) : ''}`);
  const j = findings(kit('style', 'check', 'market-saved', '--json'));
  check(j.findings.some((f) => f.level === 'WARN' && f.rule === 'same-look' && /night-market/.test(f.message)), 'a style whose palette is almost another style\'s is noticed');
  check(!rules(j).has('own-work') && !rules(j).has('direction'), 'a look saved from a reel is its own work and brings its decisions with it');
}

// -- 5. a Blender render as a layer of the custom stage (needs the browser) ------------------------------------------------
{
  const hasFfmpeg = spawnSync('ffmpeg', ['-version'], { encoding: 'utf8' }).status === 0;
  const p = path.join(tmp, 'plate-reel');
  const st = spawnSync('node', [path.join(STUDIO, 'tools', 'kit.mjs'), 'start', p, '--style', 'custom', '--anywhere'], { encoding: 'utf8' });
  if (st.status === 0 && hasFfmpeg) {
    fs.rmSync(path.join(p, 'shots'), { recursive: true, force: true });
    fs.mkdirSync(path.join(p, 'shots'), { recursive: true });
    writeJSON(path.join(p, 'cuts.json'), [{ id: '01-plate', from: 0 }]);
    fs.writeFileSync(path.join(p, 'look.js'), 'export default { captions: false, finish: { vignette: 0, grain: 0 } };\n');
    fs.writeFileSync(path.join(p, 'shots', '01-plate.js'), 'export default {\n  async build(S, shot) { shot.s.clip = await S.plate("p1"); },\n  cam: () => ({ x: 0, y: 0, zoom: 1 }),\n  draw(S, t, shot) { shot.s.clip.draw(t, { x: 0, y: 0, w: S.W, h: S.H, fit: "stretch" }); },\n};\n');
    const fdir = path.join(p, 'build', '3d', 'p1', 'frames');
    fs.mkdirSync(fdir, { recursive: true });
    // frames 0 to 4 are red, frames 5 to 9 are blue: the frame shown must follow the reel's clock
    spawnSync('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'color=c=red:s=64x64:r=30:d=0.167', '-start_number', '0', path.join(fdir, '%04d.png')]);
    spawnSync('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'color=c=blue:s=64x64:r=30:d=0.167', '-start_number', '5', path.join(fdir, '%04d.png')]);
    writeJSON(path.join(p, 'build', '3d', 'p1', 'cues.json'), { shot: 'p1', fps: 30, frames: 10, clip_start: 1.0, place: { x: 0, y: 0, w: 1080, h: 1920 } });
    const fr = spawnSync('node', [path.join(STUDIO, 'tools', 'kit.mjs'), 'frames', p, '1.05', '1.25', '--out', 'plate'], { encoding: 'utf8' });
    if (/frames: /.test(out(fr))) {
      const colour = (f) => { const r = spawnSync('ffmpeg', ['-v', 'error', '-i', f, '-vf', 'scale=1:1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { encoding: 'buffer' }); return [...(r.stdout || [])]; };
      const a = colour(path.join(p, 'stills', 'plate', 't1.05.jpg')), b = colour(path.join(p, 'stills', 'plate', 't1.25.jpg'));
      check(!/did not load|draw failed|build failed|error while drawing/.test(out(fr)) && a[0] > 150 && a[2] < 90 && b[2] > 150 && b[0] < 90,
        `a Blender render is a layer of the custom stage, and the frame shown follows the reel's clock (${a.join(',')} then ${b.join(',')})`);
    } else console.log('SKIPPED the Blender layer on the custom stage (no headless browser here)');
  } else console.log('SKIPPED the Blender layer on the custom stage (needs ffmpeg)');
}

fs.rmSync(tmp, { recursive: true, force: true });
if (failures) { console.error(`\n${failures} check(s) failed`); process.exit(1); }
console.log('\nown styles: all checks passed');
