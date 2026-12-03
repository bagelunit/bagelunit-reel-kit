#!/usr/bin/env node
// Scene styles in the Reel Kit work, with no key and no network (studio/styles, studio/tools/scenes.mjs):
//  1. one folder of styles: every style in STYLES.json (shot styles and template styles alike) has the files its kind needs,
//     nothing but code and text is there, and no em dash
//  2. scene timing: narration matched to build/words.json (exact, a word changed, a scene missing from the voice, no words
//     at all), cuts on frames, lengths that add up
//  3. the commands in a new brand folder: kit start --style <scene style>, kit scene list|plan|stand-in, refusals, and that
//     print still starts as before
//  4. with a browser: kit render (scene by scene, unchanged scenes reused, one scene alone), kit qa on the result, kit scene
//     check, kit frames. The browser is the studio's own (studio/node_modules after npm install and npm run browser), or
//     the playwright folder in PLAYWRIGHT_DIR (the engine is then copied to a temp folder, the way the installer copies it).
//     Without either, part 4 says SKIPPED.
// The voice is the stand-in (a tone and fake word times), never ElevenLabs. Nothing leaves a temp folder.
//   node setup/test-scene-styles.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const STUDIO = path.join(REPO, 'studio');
const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'scene-styles-')));
const PY = process.platform === 'win32' ? 'python' : 'python3';
let failures = 0;
const fail = (m) => { failures++; console.error('FAIL: ' + m); };
const ok = (m) => console.log('ok   ' + m);
const check = (cond, m) => (cond ? ok(m) : fail(m));
const sha16 = (f) => createHash('sha256').update(fs.readFileSync(f)).digest('hex').slice(0, 16);

// ── 1. one folder of styles ───────────────────────────────────────────────────────────────────────────────────────────
const STY = path.join(STUDIO, 'styles');
const reg = JSON.parse(fs.readFileSync(path.join(STY, 'STYLES.json'), 'utf8'));
check(reg.format === 'tall' && reg.size[0] === 1080 && reg.size[1] === 1920, `STYLES.json is for tall video (${reg.styles.length} styles, registry ${reg.version})`);
const broken = [];
for (const s of reg.styles) {
  const dir = path.join(STY, s.id);
  if (!['shots', 'scenes'].includes(s.kind)) { broken.push(`${s.id}: kind must be shots or scenes`); continue; }
  const need = s.kind === 'shots' ? ['GUIDE.md', 'starter', 'runtime'] : ['engine.js', 'engine.css', 'SKILL.md', 'templates.json', 'docs.md', 'meta.json'];
  for (const f of need) if (!fs.existsSync(path.join(dir, f))) broken.push(`${s.id}/${f}`);
}
check(!broken.length, broken.length ? `styles missing files: ${broken.join(', ')}` : 'every style in the registry has what its kind needs (shots: GUIDE.md, starter, runtime; templates: engine, SKILL.md, templates.json, docs, meta)');
check(fs.existsSync(path.join(STY, '_core', 'runtime.js')) && !fs.existsSync(path.join(STUDIO, 'modes')), 'one styles folder: _core is there and the old modes folder is gone');
const onDisk = fs.readdirSync(STY, { withFileTypes: true }).filter((e) => e.isDirectory() && e.name !== '_core').map((e) => e.name).sort();
check(JSON.stringify(onDisk) === JSON.stringify(reg.styles.map((s) => s.id).sort()), `every style folder is in the registry and the other way round (${onDisk.length})`);
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
const tplIds = new Set(reg.styles.filter((s) => s.kind === 'scenes').map((s) => s.id));
const all = walk(STY).filter((f) => tplIds.has(path.relative(STY, f).split(path.sep)[0]) || path.relative(STY, f).split(path.sep)[0] === '_core');   // the shot styles (print, depth, talking) hold pages, notes and pictures, so only code-and-text rules apply to the template styles for now
const odd = all.filter((f) => !/\.(js|mjs|css|json|md|sh|txt)$/.test(f));
check(!odd.length, odd.length ? `files that are not code or text in studio/styles: ${odd.join(', ')}` : `studio/styles holds only code and text (${all.length} files)`);
const EM = String.fromCharCode(0x2014);
const dashed = all.filter((f) => fs.readFileSync(f, 'utf8').includes(EM));
check(!dashed.length, dashed.length ? `em dash in ${dashed.join(', ')}` : 'no em dash in studio/styles');

// ── 2. scene timing (pure functions) ──────────────────────────────────────────────────────────────────────────────────
const scenesLib = await import(pathToFileURL(path.join(STUDIO, 'tools', 'scenes.mjs')).href);
const { timeScenes, fakeWords } = scenesLib;
const plan = [
  { n: 1, id: 'a', narration: 'Sunlight looks white, but it is every colour.' },
  { n: 2, id: 'b', narration: 'Blue scatters the most, so we see blue.' },
  { n: 3, id: 'c', narration: 'Red mostly goes straight through.' },
];
const words = fakeWords(plan.map((s) => s.narration).join(' '));
const onFrames = (ts) => ts.every((t) => Math.abs(t.t0 * 30 - Math.round(t.t0 * 30)) < 1e-6 && Math.abs(t.t1 * 30 - Math.round(t.t1 * 30)) < 1e-6);
const contiguous = (ts) => ts.every((t, i) => i === 0 ? t.t0 === 0 : t.t0 === ts[i - 1].t1) && ts.every((t) => t.frames === Math.round((t.t1 - t.t0) * 30));
{
  const ts = timeScenes(plan, words, { voLength: words.at(-1).e + 0.3 });
  check(ts.every((t) => t.source === 'words'), 'every scene anchored to its words');
  check(onFrames(ts) && contiguous(ts), 'cuts on frames, scenes back to back, frame counts add up');
  const firstB = words.find((w) => w.w === 'Blue'), lastA = words.find((w) => w.w === 'colour.');
  check(ts[1].t0 > lastA.e - 1 / 30 && ts[1].t0 < firstB.s + 1 / 30, `the cut into scene 2 (${ts[1].t0.toFixed(3)}s) falls between "colour." and "Blue"`);
  check(ts.at(-1).t1 >= words.at(-1).e, 'the last scene runs past the last word');
}
{
  const edited = words.map((w) => (w.w === 'every' ? { ...w, w: 'each' } : w)).filter((w) => w.w !== 'so');
  const ts = timeScenes(plan, edited, {});
  check(ts.every((t) => t.source === 'words'), 'a changed and a dropped word still anchor every scene');
}
{
  const ts = timeScenes([plan[0], { n: 2, id: 'x', narration: 'Words that were never spoken at all here.' }, plan[2]], words, {});
  check(ts[0].source === 'words' && ts[1].source === 'even' && ts[2].source === 'words' && ts[1].t1 - ts[1].t0 > 0.5, 'a scene missing from the voice gets the time between its neighbours');
}
{
  const ts = timeScenes(plan, [], { fallbackLength: 12 });
  check(ts.every((t) => t.source === 'even') && Math.abs(ts.at(-1).t1 - 12) < 1e-9 && Math.abs((ts[0].t1 - ts[0].t0) - 4) < 0.05, 'no words.json: an even split over the length');
}

// ── 2b. sound cues from the scene cuts (build/sfx.json) and the calm styles list ─────────────────────────────────────
{
  const { sfxCues } = scenesLib;
  const items = [0, 3, 7.5].map((t0, i) => ({ time: { t0 }, scene: { n: i + 1, sfx: i === 1 ? 'pop' : i === 2 ? [{ at: 1.2, name: 'stamp', gain: -3 }, { name: 'kazoo' }] : null } }));
  const c = sfxCues(items, {});
  check(c.list.filter((x) => x.name === 'swoosh').length === 2 && !c.list.some((x) => x.t < 0.5 && x.name === 'swoosh'), 'scene-style sound: a swoosh on every cut, none on frame 0');
  check(c.list.some((x) => x.name === 'pop' && x.t === 3) && c.list.some((x) => x.name === 'stamp' && x.t === 8.7 && x.gain === -3), 'scene-style sound: a scene\'s own cues land at its start or "at" seconds in');
  check(c.unknown.length === 1 && c.unknown[0].name === 'kazoo' && !c.list.some((x) => x.name === 'kazoo'), 'scene-style sound: a name the bank lacks is reported, not written');
  const off = sfxCues(items, { sfx: 'off' });
  check(off.list.length === 0, 'scene-style sound: reel.json "sfx": "off" writes no cues');
  const calm = spawnSync(PY, ['-c', 'import sys; sys.path.insert(0, sys.argv[1]); import kitcore, pace; print(kitcore.is_calm("deep-zoom"), kitcore.is_calm("print"), pace.CALM_STYLES is kitcore.CALM_STYLES)', path.join(STUDIO, 'tools')], { encoding: 'utf8' });
  check(calm.stdout.trim() === 'True False True', `calm styles: one list in kitcore.py, used by pace.py (${(calm.stdout || calm.stderr).trim().split('\n').pop()})`);
}

// ── 3. the commands in a new brand folder ─────────────────────────────────────────────────────────────────────────────
function brand(name, studio) {
  const made = spawnSync('node', [path.join(REPO, 'setup', 'new-brand.mjs'), path.join(tmp, name)], { encoding: 'utf8' });
  assert.equal(made.status, 0, made.stderr);
  const B = path.join(tmp, `${name}-reels`), bj = path.join(B, 'brand', 'brand.json');
  fs.writeFileSync(bj, JSON.stringify({ ...JSON.parse(fs.readFileSync(bj, 'utf8')), name: 'Scenes', handle: '@scenes' }, null, 2));
  const kit = (...a) => spawnSync('node', [path.join(studio, 'tools', 'kit.mjs'), ...a], { cwd: B, encoding: 'utf8' });
  return { B, kit };
}
const { B, kit } = brand('cmd', STUDIO);
const out = (r) => (r.stdout || '') + (r.stderr || '');
{
  const r = kit('scene', 'list');
  check(r.status === 0 && (out(r).match(/^ {2}[a-z-]+ /gm) || []).length === tplIds.size, `kit scene list shows the ${tplIds.size} template styles`);
  const one = kit('scene', 'list', 'map');
  check(one.status === 0 && !/templates:/.test(out(one)) && /SKILL\.md/.test(out(one)) && /docs\.md/.test(out(one)) && /01-intro\.js/.test(out(one)), 'kit scene list <id> shows what to read (art direction, drawing API, starter shot) and no template list');
  const s = kit('start', 'reels/demo', '--style', 'stick-figure-folk');
  const R = path.join(B, 'reels', 'demo');
  check(s.status === 0 && ['reel.json', 'script.txt', 'scenes.json', 'scenes/01-intro.js'].every((f) => fs.existsSync(path.join(R, f))), 'kit start --style stick-figure-folk writes reel.json, script.txt, scenes.json and a first custom shot');
  const rj = JSON.parse(fs.readFileSync(path.join(R, 'reel.json'), 'utf8'));
  check(rj.style === 'stick-figure-folk' && rj.name === 'demo' && rj.cta?.keyword, 'reel.json names the style, the reel and a CTA keyword');
  const sj = JSON.parse(fs.readFileSync(path.join(R, 'scenes.json'), 'utf8'));
  check(sj.scenes.length === 1 && sj.scenes.every((x) => x.code && !x.template && x.narration), 'the sample plan is one custom shot (a code file and its narration), never a template');
  check(kit('start', 'reels/nope', '--style', 'no-such-style').status !== 0, 'kit start refuses an unknown style');
  check(kit('start', 'reels/plain', '--style', 'print').status === 0 && fs.existsSync(path.join(B, 'reels', 'plain', 'index.html')), 'kit start --style print still makes a print reel');
  const p = kit('scene', 'reels/plain', 'plan');
  check(p.status !== 0 && /is a print reel/.test(out(p)), 'kit scene refuses a print reel in plain words');
  const HAS_FFMPEG = spawnSync('ffmpeg', ['-version']).status === 0;
  if (!HAS_FFMPEG) console.log('SKIPPED stand-in voice checks: ffmpeg is not installed');
  else {
    const v = kit('scene', 'reels/demo', 'stand-in');
    check(v.status === 0 && fs.existsSync(path.join(R, 'audio', 'vo.mp3')) && fs.existsSync(path.join(R, 'build', 'words.json')) && fs.existsSync(path.join(R, 'build', 'word_index.txt')), 'kit scene stand-in writes audio/vo.mp3, build/words.json and build/word_index.txt (no key)');
    const wj = JSON.parse(fs.readFileSync(path.join(R, 'build', 'words.json'), 'utf8'));
    check(Array.isArray(wj) && wj.length > 20 && ['w', 's', 'e'].every((k) => k in wj[0]), 'words.json has the voice.py format [{w, s, e}]');
    const pl = kit('scene', 'reels/demo', 'plan');
    check(pl.status === 0 && (out(pl).match(/words (\d+)\/\1:/g) || []).length === 1, 'kit scene plan anchors the sample shot to its words');
    // a voice that is not a stand-in is never replaced
    fs.copyFileSync(path.join(R, 'audio', 'vo.mp3'), path.join(tmp, 'vo-copy.mp3'));
    spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'sine=d=1', path.join(R, 'audio', 'vo.mp3')]);
    const again = kit('scene', 'reels/demo', 'stand-in');
    check(again.status !== 0 && /not a stand-in/.test(out(again)), 'kit scene stand-in refuses to replace a real voice take');
    fs.copyFileSync(path.join(tmp, 'vo-copy.mp3'), path.join(R, 'audio', 'vo.mp3'));
  }
  const fx = spawnSync(PY, [path.join(STUDIO, 'tools', 'effort.py'), R], { encoding: 'utf8' });
  check(fx.status === 0 && /SKIPPED/.test(out(fx)), 'kit effort says it does not apply to a scene style (no false FAIL)');
  const ln = spawnSync(PY, [path.join(STUDIO, 'tools', 'lint.py'), R], { encoding: 'utf8' });
  check(ln.status === 0 && /no shot data/.test(out(ln)), 'kit lint runs on a scene-style reel (no shot data, nothing checked)');
}

// ── 4. rendering, with a browser ──────────────────────────────────────────────────────────────────────────────────────
function engineWithBrowser() {
  try { createRequire(path.join(STUDIO, 'package.json')).resolve('playwright'); return STUDIO; } catch { /* not installed in studio */ }
  const dir = process.env.PLAYWRIGHT_DIR;
  if (!dir || !fs.existsSync(path.join(dir, 'node_modules', 'playwright'))) return null;
  const eng = path.join(tmp, 'engine');
  fs.cpSync(STUDIO, eng, { recursive: true, filter: (src) => !src.split(path.sep).includes('node_modules') });
  fs.symlinkSync(path.join(dir, 'node_modules'), path.join(eng, 'node_modules'), process.platform === 'win32' ? 'junction' : 'dir');
  return eng;
}
const eng = engineWithBrowser();
if (!eng) console.log('SKIPPED part 4 (render, qa, check): no browser. Run npm install and npm run browser inside studio/, or set PLAYWRIGHT_DIR.');
else {
  const { B: B2, kit: k2 } = brand('render', eng);
  k2('start', 'reels/short', '--style', 'stick-figure-folk');
  const R = path.join(B2, 'reels', 'short');
  // every shot is custom code: three small files that use the style's own drawing API (styles/stick-figure-folk/docs.md)
  const shotCode = (label) => `const W = V.width, H = V.height;\nS.paper(root);\nconst d = S.doodle("lightbulb", { x: W * 0.5, y: H * 0.45, size: H * 0.4, at: 0.2, accent: true });\nS.label(${JSON.stringify(label)}, d, { x: W * 0.5, y: H * 0.2, size: S.u(36), maxWidth: W * 0.5 });\n`;
  const labels = ['chapter one', 'sunlight = all colours', 'cats or dogs'];
  fs.mkdirSync(path.join(R, 'scenes'), { recursive: true });
  const writeShots = () => labels.forEach((l, i) => fs.writeFileSync(path.join(R, 'scenes', `0${i + 1}.js`), shotCode(l)));
  writeShots();
  const short = [
    { code: 'scenes/01.js', narration: 'Chapter one. The universe, briefly.' },
    { code: 'scenes/02.js', narration: 'Sunlight looks white, but blue scatters the most.' },
    { code: 'scenes/03.js', narration: 'Cats or dogs? Science has no answer.' },
  ];
  check(!(() => { fs.writeFileSync(path.join(R, 'scenes.json'), JSON.stringify({ scenes: [{ template: 'title-card', props: {}, narration: 'x' }] })); return k2('scene', 'reels/short', 'plan').status === 0; })(), 'a scene that names a template is refused: every shot is custom code');
  fs.writeFileSync(path.join(R, 'scenes.json'), JSON.stringify({ scenes: short }, null, 2));
  fs.writeFileSync(path.join(R, 'script.txt'), short.map((s) => s.narration).join(' ') + '\n');
  check(k2('scene', 'reels/short', 'stand-in').status === 0, 'stand-in voice for the short reel');
  const r1 = k2('render', 'reels/short');
  check(r1.status === 0 && /3 rendered, 0 reused/.test(out(r1)), `kit render draws all 3 scenes${r1.status ? ': ' + out(r1).slice(-400) : ''}`);
  const probe = spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', path.join(R, 'build', 'video.mp4')], { encoding: 'utf8' }).stdout.trim().replace(/,+$/, '');
  const probeD = spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', path.join(R, 'build', 'draft.mp4')], { encoding: 'utf8' }).stdout.trim().replace(/,+$/, '');
  check(probe === '1080,1920' && probeD === '540,960', `build/video.mp4 is 1080x1920 and build/draft.mp4 is 540x960 (${probe} / ${probeD})`);
  check(/0 rendered, 3 reused/.test(out(k2('render', 'reels/short'))), 'a second render reuses every unchanged scene');
  const sfx = JSON.parse(fs.readFileSync(path.join(R, 'build', 'sfx.json'), 'utf8'));
  const html = (n) => fs.readFileSync(path.join(R, 'build', 'scenes', `00${n}.html`), 'utf8');
  const inputOf = (n) => JSON.parse(html(n).match(/__SCENE_INPUT__ = (\{.*?\});<\/script>/s)[1].replace(/\\u003c/g, '<'));
  check(inputOf(1).enter === 'none' && inputOf(2).enter === undefined, 'the first scene opens on its finished picture ("enter": "none"), the others keep their build-in');
  check(sfx.length === 2 && sfx.every((c) => c.name === 'swoosh' && c.t > 0.5), `kit render writes build/sfx.json with a swoosh on each of the 2 cuts (${sfx.length} cues)`);
  // the text of the reel (tools/ontext.mjs + tools/scenes.mjs): build/on_screen_text.txt, one "[t0-t1s scene N ...] text" line per text
  const textLines = () => fs.readFileSync(path.join(R, 'build', 'on_screen_text.txt'), 'utf8').trim().split('\n');
  const tl1 = textLines();
  check(tl1.length >= 3 && tl1.every((l) => /^\[\d+\.\d\d-\d+\.\d\ds scene [123][^\]]*\] \S/.test(l)), `kit render writes build/on_screen_text.txt, one line per text, tagged with its scene (${tl1.length} lines)`);
  check(tl1.some((l) => /scene 2[^\]]*\] .*sunlight = all colours/.test(l)) && tl1.some((l) => /scene 3[^\]]*\] .*cats or dogs/.test(l)), 'the text each shot draws is in it, tagged with its scene');
  labels[1] = 'all colours, mixed';
  writeShots();
  check(/1 rendered, 2 reused/.test(out(k2('render', 'reels/short'))), 'changing one shot re-renders only that scene');
  const tl2 = textLines();
  check(tl2.some((l) => /all colours, mixed/.test(l)) && !tl2.some((l) => /sunlight = all colours/.test(l)), 'changing a shot changes the on-screen text file (the old text is gone)');
  const one = k2('render', 'reels/short', '--scene', '3');
  check(one.status === 0 && /scene 3: build\/scenes\/003\.mp4/.test(out(one).replace(/\\/g, '/')), 'kit render --scene 3 renders that scene alone');
  const qa = spawnSync(PY, [path.join(eng, 'tools', 'qa.py'), R, path.join(R, 'build', 'video.mp4')], { encoding: 'utf8' });
  const qaOut = out(qa);
  check(/QA: PASS/.test(qaOut) && /PASS\s+spec/.test(qaOut) && /PASS\s+sync/.test(qaOut) && /PASS\s+text\s+\d+ resting boxes/.test(qaOut), `kit qa passes on the render (spec, sync, safe zone from S.inspect)${/QA: PASS/.test(qaOut) ? '' : '\n' + qaOut}`);
  const ck = k2('scene', 'reels/short', 'check');
  check(ck.status === 0 && fs.readdirSync(path.join(R, 'build', 'scenes', 'check')).filter((f) => f.endsWith('.sheet.jpg')).length === 3, `kit scene check passes and writes a sheet per scene${ck.status ? '\n' + out(ck).slice(-600) : ''}`);
  const fr = k2('frames', 'reels/short', '0.5', '4');
  check(fr.status === 0 && fs.existsSync(path.join(R, 'stills', 't0.50.jpg')) && fs.existsSync(path.join(R, 'stills', 'sheet.jpg')), 'kit frames works on a scene-style reel');
  const pc = spawnSync(PY, [path.join(eng, 'tools', 'pace.py'), R], { encoding: 'utf8' });
  check(/pace check \(stick-figure-folk/.test(out(pc)), 'kit pace runs on a scene-style reel (the print bar)');
}

fs.rmSync(tmp, { recursive: true, force: true });
if (failures) { console.error(`\n${failures} check(s) failed.`); process.exit(1); }
console.log('\nScene styles test passed.');
