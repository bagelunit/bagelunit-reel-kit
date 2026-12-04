#!/usr/bin/env node
// kit animatic works, with no key, no voice provider and no network (studio/tools/animatic.mjs, studio/tools/animatic/animatic.js):
//  1. the palette for every style (STYLES.json for scenes styles, the theme for print, talking and depth) gives readable colours, and
//     the digest times every shot on the words (cuts on first words, contiguous, the tail after the last word), puts each zone's box
//     where playbook/visual-plan.md says, and marks a hero with no valid zone, a beat with no action and a tool with no asset as problems
//  2. it refuses in plain words, before any browser: no plan, no plan check, a failed check, a check of another version of the plan,
//     no words, no voice (unless --no-audio)
//  3. with a browser and ffmpeg: a 30-odd second fixture reel renders build/animatic.mp4 (540x960, the plan's length, with the voice),
//     build/animatic-sheet.jpg and build/animatic.json (the plan's sha, the video's sha); --no-audio --out writes a silent file
//  4. with a browser: frame t at a beat shows that beat's action and the word in the caption; the hero with a bad zone is drawn in red in
//     the platform strip (pixels) and a good one is not; a frame is byte-identical drawn twice, in any order, and in a second browser;
//     the page draws in the palette of print, depth, talking and two scenes styles
// Without a browser (npm install and npm run browser inside studio/, or PLAYWRIGHT_DIR) or ffmpeg, parts 3 and 4 say SKIPPED.
//   node setup/test-animatic.mjs            ANIMATIC_KEEP=1 keeps the fixture reel and prints where it is
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const STUDIO = path.join(REPO, 'studio');
const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'animatic-')));
let failures = 0;
const fail = (m) => { failures++; console.error('FAIL: ' + m); };
const ok = (m) => console.log('ok   ' + m);
const check = (cond, m) => (cond ? ok(m) : fail(m));
const out = (r) => (r.stdout || '') + (r.stderr || '');
const write = (f, s) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, typeof s === 'string' ? s : JSON.stringify(s, null, 2)); };
const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const HAS_FFMPEG = !spawnSync('ffmpeg', ['-version'], { stdio: 'ignore' }).error && !spawnSync('ffprobe', ['-version'], { stdio: 'ignore' }).error;

// the engine to run: the studio itself when it has Playwright, else a copy wired to PLAYWRIGHT_DIR (as setup/test-ontext.mjs does)
function engineWithBrowser() {
  try { createRequire(path.join(STUDIO, 'package.json')).resolve('playwright'); return STUDIO; } catch { /* not installed in studio */ }
  const dir = process.env.PLAYWRIGHT_DIR;
  if (!dir || !fs.existsSync(path.join(dir, 'node_modules', 'playwright'))) return null;
  const eng = path.join(tmp, 'engine');
  fs.cpSync(STUDIO, eng, { recursive: true, filter: (src) => !src.split(path.sep).includes('node_modules') });
  fs.symlinkSync(path.join(dir, 'node_modules'), path.join(eng, 'node_modules'), process.platform === 'win32' ? 'junction' : 'dir');
  return eng;
}
const ENG = engineWithBrowser() || STUDIO;
const HAS_BROWSER = ENG !== STUDIO || (() => { try { createRequire(path.join(STUDIO, 'package.json')).resolve('playwright'); return true; } catch { return false; } })();
const AN = await import(pathToFileURL(path.join(ENG, 'tools', 'animatic.mjs')).href);
const STY = await import(pathToFileURL(path.join(ENG, 'tools', 'styles.mjs')).href);
const run = (dir, ...a) => spawnSync('node', [path.join(ENG, 'tools', 'animatic.mjs'), dir, ...a], { encoding: 'utf8', cwd: tmp });

/* ── the fixture: a reel with a script, fake word times, a filled visual plan and a plan check that matches ──────────── */
const SCRIPT = `You check your inbox forty times a day. Every ping costs you twenty minutes of focus. Here is the fix nobody tries. Batch it.
Open email at ten, at one and at four. Nothing else. Turn off every badge and every sound. Your phone becomes a tool again, not a leash.
The first day feels wrong. By day three, the small fires put themselves out. People learn your rhythm faster than you think.
Try it for one week. Comment BATCH and I will send you the three slot schedule.`;

function fakeWords(text) {
  const out = [];
  let t = 0.15;
  for (const w of text.split(/\s+/).filter(Boolean)) {
    const d = 0.16 + 0.035 * w.replace(/[^A-Za-z0-9]/g, '').length;
    out.push({ w, s: Math.round(t * 1000) / 1000, e: Math.round((t + d) * 1000) / 1000 });
    t += d + 0.05 + (/[.?!]$/.test(w) ? 0.32 : /,$/.test(w) ? 0.14 : 0);
  }
  return out;
}
const WORDS = fakeWords(SCRIPT);
const at = (word, from = 0) => { const k = WORDS.findIndex((x, i) => i >= from && x.w.replace(/[^A-Za-z0-9]/g, '').toLowerCase() === word.toLowerCase()); if (k < 0) throw new Error(`fixture: no word ${word} after ${from}`); return k; };
const beat = (word, from, action) => { const k = at(word, from); return { word, index: k, t: WORDS[k].s, action }; };

function fixturePlan() {
  const cut = [0, at('Every'), at('Here'), at('Open'), at('Turn'), at('The', at('leash')), at('People'), at('Try')];
  const shots = [
    { id: '01-hook', name: 'forty checks', idea: 'An inbox counter spins past forty while the day drains away.', hero: 'inbox counter', zone: 'middle',
      on_stage: ['desk', 'wall clock'], alive: ['counter ticks up', 'clock hand sweeps'], camera: 'kick on forty', tool: 'code',
      beats: [beat('inbox', 0, 'the inbox icon slams onto the desk'), beat('forty', 0, 'the counter rolls 1 to 40 and rattles'), beat('day', 0, 'the clock face spins a full day')] },
    { id: '02-cost', name: 'the tax', idea: 'Each ping takes a bite out of a focus bar.', hero: 'focus bar', zone: 'top',
      on_stage: ['phone'], alive: ['phone buzzes', 'bar flickers'], camera: 'push on focus', tool: 'code',
      beats: [beat('ping', at('Every'), 'a ping bubble pops off the phone'), beat('twenty', at('Every'), 'a 20 MIN chunk snaps off the bar'), beat('focus', at('Every'), 'the bar drains to red')] },
    { id: '03-turn', name: 'the fix', idea: 'Everything stops and one word lands: BATCH.', hero: 'BATCH stamp', zone: 'full',
      on_stage: [], alive: ['stamp shadow breathes'], camera: 'cut', tool: 'code',
      beats: [beat('fix', at('Here'), 'the screen freezes mid-ping'), beat('Batch', at('Here'), 'BATCH stamps down across the frame')] },
    { id: '04-slots', name: 'three slots', idea: 'Three mail slots on a timeline, the rest of the day greyed out.', hero: 'three-slot timeline', zone: 'middle',
      on_stage: ['timeline', 'mail tray'], alive: ['slots glow in turn', 'now-marker slides'], camera: 'drift', tool: 'code',
      beats: [beat('ten', at('Open'), 'slot 10:00 opens and mail drops in'), beat('one', at('Open'), 'slot 13:00 opens'), beat('four', at('Open'), 'slot 16:00 opens'), beat('Nothing', at('Open'), 'the gaps grey out with a lock')] },
    { id: '05-quiet', name: 'badges off', idea: 'A phone whose badges get flicked off one by one, becoming a plain tool.', hero: 'phone', zone: 'bottom',
      on_stage: ['phone', 'leash'], alive: ['toggle knobs wobble'], camera: 'whip on Turn', tool: 'blender', asset: 'phone-toggle-v1',
      beats: [beat('badge', at('Turn'), 'red badges pop off the icons'), beat('sound', at('Turn'), ''), beat('tool', at('Turn'), 'the phone flips into a hand tool'), beat('leash', at('Turn'), 'a leash snaps and falls away')] },
    { id: '06-days', name: 'day one to three', idea: 'A three-day calendar where small fires burn out by themselves.', hero: 'three-day calendar', zone: 'lower',
      on_stage: ['calendar', 'small fires'], alive: ['flames flicker', 'pages lift'], camera: 'hold-with-drift', tool: 'code',
      beats: [beat('wrong', at('The', at('leash')), 'day 1 tilts, off kilter'), beat('three', at('By'), 'the page flips to day 3'), beat('fires', at('By'), 'the fires shrink and puff out')] },
    { id: '07-rhythm', name: 'they adapt', idea: 'Colleague avatars line up to the three slots like a metronome.', hero: 'metronome of avatars', zone: 'middle',
      on_stage: ['avatars'], alive: ['metronome swings'], camera: 'push on rhythm', tool: 'generated', asset: 'gen-avatars-03',
      beats: [beat('rhythm', at('People'), 'avatars snap into the three slots'), beat('faster', at('People'), 'the metronome speeds up and locks')] },
    { id: '08-ask', name: 'the ask', idea: 'A one-week chart and the keyword BATCH as the comment to leave.', hero: 'comment box with BATCH', zone: 'middle',
      on_stage: ['week chart'], alive: ['cursor blinks', 'chart bars rise'], camera: 'push on BATCH', tool: 'code',
      beats: [beat('week', at('Try'), 'a 7-day bar chart fills'), beat('BATCH', at('Try'), 'BATCH types into the comment box'), beat('schedule', at('Try'), 'the schedule card slides out')] },
  ];
  shots.forEach((s, i) => { s.words = [cut[i], (i + 1 < cut.length ? cut[i + 1] : WORDS.length) - 1]; s.t0 = WORDS[s.words[0]].s; s.t1 = WORDS[s.words[1]].e; s.new_props = []; s.sound = []; s.visual = ''; if (!s.asset) s.asset = ''; });
  return {
    version: 1, style: 'print',
    concept: { world: 'a desk whose inbox is a slot machine that keeps paying out interruptions', props: ['inbox counter', 'focus bar', 'mail slots', 'badge toggles'], wow: ['BATCH stamp', 'leash snap'], test: 'only this script has the three slots and the leash' },
    shots,
  };
}

function makeReel(name, style = 'print', { plan = fixturePlan(), checked = true, voice = true } = {}) {
  const dir = path.join(tmp, name);
  write(path.join(dir, 'reel.json'), { style, name, cta: { keyword: 'BATCH' } });
  write(path.join(dir, 'script.txt'), SCRIPT + '\n');
  write(path.join(dir, 'build', 'words.json'), WORDS);
  write(path.join(dir, 'visual-plan.json'), { ...plan, style });
  if (checked) write(path.join(dir, 'build', 'plan-check.json'), { result: 'PASS', plan_sha256: sha(path.join(dir, 'visual-plan.json')), errors: 0, warnings: 0 });
  if (voice && HAS_FFMPEG) {
    fs.mkdirSync(path.join(dir, 'audio'), { recursive: true });
    const dur = (WORDS.at(-1).e + 0.3).toFixed(2);
    spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'lavfi', '-i', `sine=frequency=220:duration=${dur}`, '-ar', '44100', '-b:a', '96k', path.join(dir, 'audio', 'vo.mp3')]);
  }
  return dir;
}
const reelOf = (dir) => { const cfg = JSON.parse(fs.readFileSync(path.join(dir, 'reel.json'), 'utf8')); return { dir, cfg, name: cfg.name }; };

/* ── 1. palettes and the digest ────────────────────────────────────────────────────────────────────────────────────── */
{
  const hex = /^#[0-9A-F]{6}$/;
  const lum = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0); };
  const cr = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  const ids = STY.ids();
  const bad = ids.filter((id) => { const p = AN.paletteFor({ style: id }); return ![p.bg, p.fg, p.accent, p.dim, p.onAccent].every((c) => hex.test(c)) || cr(p.fg, p.bg) < 4.5 || cr(p.dim, p.bg) < 2.2 || cr(p.onAccent, p.accent) < 1.6; });
  check(ids.length >= 20 && !bad.length, `every style (${ids.length}) has a palette with readable text: ${bad.join(', ') || 'all readable'}`);
  const st = AN.paletteFor({ style: 'print' }), hb = AN.paletteFor({ style: 'print', theme: 'harbor' }), own = AN.paletteFor({ style: 'print', theme: { preset: 'ochre', accent: '#00AA55' } });
  check(st.bg === '#F3F1EC' && st.accent === '#F2542D' && hb.accent === '#1F5EFF' && own.accent === '#00AA55' && own.bg === '#F3EEE2', 'print follows reel.json theme: the studio default, a preset, a preset with the brand\'s accent');
  const anime = AN.paletteFor({ style: 'anime' });
  check(anime.bg === '#FDF6FF' && anime.accent === '#FF4F8B' && anime.source === 'STYLES.json', 'a scenes style takes its palette from STYLES.json');

  const d = AN.digest({ dir: tmp, cfg: { style: 'print' }, name: 'x' }, fixturePlan(), WORDS);
  const s = d.shots;
  check(s[0].t0 === 0 && s.every((x, i) => i === 0 || x.t0 === WORDS[x.w0].s) && s.every((x, i) => i === 0 || x.t0 === s[i - 1].t1), 'shots are back to back and each cut lands on the shot\'s first word');
  check(Math.abs(d.length - (WORDS.at(-1).e + AN.TAIL)) < 1e-6 && s.at(-1).t1 === d.length, `the animatic runs to the last word plus the tail (${d.length.toFixed(2)} s)`);
  const middle = s.find((x) => x.id === '01-hook').box, top = s.find((x) => x.id === '02-cost').box, lower = s.find((x) => x.id === '06-days').box, full = s.find((x) => x.id === '03-turn').box;
  check(middle.y === 700 && middle.h === 550 && top.y === 250 && top.h === 450 && lower.y === 1250 && lower.h === 370 && full.y === 250 && full.h === 1370 && [middle, top, lower, full].every((b) => b.x === 60 && b.w === 900), 'zone boxes match playbook/visual-plan.md (top 250-700, middle 700-1250, lower 1250-1620, full)');
  const q = s.find((x) => x.id === '05-quiet');
  check(q.zoneBad && q.box.y >= 1620 && q.problems.some((p) => /outside the safe area/.test(p)) && q.problems.some((p) => /sound.*no action/.test(p)) && q.toolLabel === '3D', 'a zone that is not top, middle, lower or full puts the hero outside the safe area, a beat with no action is a problem, blender shows as 3D');
  check(s.every((x) => x.id === '05-quiet' || !x.problems.length), 'a complete shot has no problems');
  check(s[0].cameraKind === 'kick' && s[0].cameraWord === 'forty' && s[0].cameraT === WORDS[at('forty')].s && s[5].cameraKind === 'hold-with-drift', 'the camera word is found on its spoken word');
  const html = AN.pageHtml({ ...d, name: 'a </script> b' });
  check(!/<\/script> b/.test(html) && /GENERATED by kit animatic/.test(html) && /\/studio\/tools\/animatic\/animatic\.js/.test(html), 'the page says it is generated, loads the runtime from /studio/ and cannot be broken out of by the text');
}

/* ── 2. refusals ───────────────────────────────────────────────────────────────────────────────────────────────────── */
{
  const R = makeReel('refuse', 'print', { voice: false });
  const say = (r) => out(r).trim().split('\n').at(-1);
  let r = run(R);
  check(r.status === 1 && /audio\/vo\.mp3/.test(out(r)) && /--no-audio/.test(out(r)), 'no voice: refused, with --no-audio named: ' + say(r));
  fs.rmSync(path.join(R, 'build', 'plan-check.json'));
  r = run(R, '--no-audio');
  check(r.status === 1 && /not been checked/.test(out(r)) && /kit plan \S+ check/.test(out(r)), 'no plan check: refused, with the fix (kit plan <reel> check): ' + say(r));
  write(path.join(R, 'build', 'plan-check.json'), { result: 'FAIL', plan_sha256: sha(path.join(R, 'visual-plan.json')) });
  r = run(R, '--no-audio');
  check(r.status === 1 && /FAILED/.test(out(r)) && /kit plan \S+ check/.test(out(r)), 'a failed plan check: refused: ' + say(r));
  write(path.join(R, 'build', 'plan-check.json'), { result: 'PASS', plan_sha256: sha(path.join(R, 'visual-plan.json')) });
  fs.appendFileSync(path.join(R, 'visual-plan.json'), '\n');
  r = run(R, '--no-audio');
  check(r.status === 1 && /changed after it was checked/.test(out(r)) && /kit plan \S+ check/.test(out(r)), 'a plan changed since its check (stale sha): refused: ' + say(r));
  fs.rmSync(path.join(R, 'visual-plan.json'));
  r = run(R, '--no-audio');
  check(r.status === 1 && /no visual-plan\.json/.test(out(r)) && /kit plan \S+ init/.test(out(r)), 'no plan: refused, with kit plan <reel> init: ' + say(r));
  const R2 = makeReel('nowords', 'print', { voice: false });
  fs.rmSync(path.join(R2, 'build', 'words.json'));
  r = run(R2, '--no-audio');
  check(r.status === 1 && /words\.json/.test(out(r)) && /voice the script/.test(out(r)), 'no words: refused: ' + say(r));
  check(!fs.existsSync(path.join(R, 'build', 'animatic.mp4')) && !fs.existsSync(path.join(R2, 'build', 'animatic.json')), 'a refusal writes nothing');
}

/* ── 3. the render ─────────────────────────────────────────────────────────────────────────────────────────────────── */
const probe = (f) => JSON.parse(spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type,width,height:format=duration', '-of', 'json', f], { encoding: 'utf8' }).stdout || '{}');
let FIX = null;
if (!HAS_BROWSER) console.log('SKIPPED parts 3 and 4 (render, frames, pixels): no browser. Run npm install and npm run browser inside studio/, or set PLAYWRIGHT_DIR.');
else if (!HAS_FFMPEG) console.log('SKIPPED parts 3 and 4: ffmpeg is not installed');
else {
  FIX = makeReel('fixture');
  const began = Date.now();
  const r = run(FIX);
  const took = (Date.now() - began) / 1000;
  const mp4 = path.join(FIX, 'build', 'animatic.mp4'), sheet = path.join(FIX, 'build', 'animatic-sheet.jpg'), rec = path.join(FIX, 'build', 'animatic.json');
  check(r.status === 0 && fs.existsSync(mp4), `kit animatic renders build/animatic.mp4 (${took.toFixed(1)} s)${r.status ? '\n' + out(r).slice(-800) : ''}`);
  if (fs.existsSync(mp4)) {
    const p = probe(mp4), v = (p.streams || []).find((x) => x.codec_type === 'video'), a = (p.streams || []).find((x) => x.codec_type === 'audio');
    const length = WORDS.at(-1).e + AN.TAIL, dur = Number(p.format?.duration);
    check(v && v.width === 540 && v.height === 960, `the video is 540x960 at the default scale 0.5 (${v?.width}x${v?.height})`);
    check(Math.abs(dur - length) < 0.12, `the video is the plan's length (${dur.toFixed(2)} s for ${length.toFixed(2)} s)`);
    check(Boolean(a), 'the voice is under it (an audio stream)');
    const j = JSON.parse(fs.readFileSync(rec, 'utf8'));
    check(j.plan_sha256 === sha(path.join(FIX, 'visual-plan.json')) && j.video_sha256 === sha(mp4) && Math.abs(j.seconds - length) < 1e-6 && !Number.isNaN(Date.parse(j.rendered_at)), 'build/animatic.json carries the plan sha, the video sha, the seconds and when');
    check(fs.statSync(mp4).mtimeMs >= fs.statSync(path.join(FIX, 'visual-plan.json')).mtimeMs, 'the video is newer than the plan (what Gate B asks)');
    check(j.problems.some((x) => /05-quiet: hero outside/.test(x)), 'build/animatic.json lists what was drawn in red');
    const sp = probe(sheet).streams?.[0];
    check(fs.existsSync(sheet) && sp && sp.width >= 1600 && sp.height > sp.width * 0.8, `build/animatic-sheet.jpg is written (${sp?.width}x${sp?.height}, 4 across)`);
    check(/GENERATED by kit animatic/.test(fs.readFileSync(path.join(FIX, 'animatic.html'), 'utf8')), 'animatic.html is written in the reel folder and says it is generated');
    check(!fs.existsSync(path.join(FIX, 'build', 'sfx.json')) && !fs.existsSync(path.join(FIX, 'build', '.animatic-picture.mp4')), 'it leaves the reel\'s sound cues alone and no temporary file behind');
  }
  const r2 = run(FIX, '--no-audio', '--out', 'build/silent.mp4', '--scale', '0.25');
  const p2 = fs.existsSync(path.join(FIX, 'build', 'silent.mp4')) ? probe(path.join(FIX, 'build', 'silent.mp4')) : {};
  check(r2.status === 0 && (p2.streams || []).length === 1 && p2.streams[0].codec_type === 'video' && p2.streams[0].width === 270, '--no-audio --out --scale 0.25: a silent 270x480 file where asked');
}

/* ── 4. frames: actions on their words, the red state, determinism, every kind of style ────────────────────────────── */
if (FIX) {
  const { openReel } = await import(pathToFileURL(path.join(ENG, 'tools', 'session.mjs')).href);
  const failHere = (m) => { throw new Error(m); };
  const reel = reelOf(FIX);
  const view = await openReel(reel, { scale: 1, page: AN.PAGE, fail: failHere });
  try {
    const d = AN.digest(reel, fixturePlan(), WORDS);
    const slots = d.shots.find((s) => s.id === '04-slots'), b = slots.beats[1];
    const st = await view.page.evaluate((t) => window.animatic.state(t), b.t + 0.3);
    check(st.shot === '04-slots' && st.chips.some((c) => c.action === b.action) && st.chips.length === 2 && /\bONE\b/.test(st.caption), `a frame just after a beat shows its action ("${b.action}") and the word in the caption ("${st.caption}")`);
    const before = await view.page.evaluate((t) => window.animatic.state(t), b.t - 0.05);
    check(!before.chips.some((c) => c.action === b.action), 'and not before the word is spoken');
    const cut = await view.page.evaluate((t) => window.animatic.state(t), slots.t0 + 0.05);
    check(cut.cut && cut.shot === '04-slots', 'a cut is marked on the shot\'s first word');
    // pixels: the platform strip at the bottom holds the error red only when a hero is placed outside the safe area
    const redIn = (t) => view.page.evaluate(async (tt) => {
      await window.studio.show(tt);
      const c = document.getElementById('c'), x = c.getContext('2d').getImageData(0, Math.round(1640 * c.height / 1920), c.width, Math.round(260 * c.height / 1920)).data;
      let n = 0;
      for (let i = 0; i < x.length; i += 4) if (Math.abs(x[i] - 229) < 22 && Math.abs(x[i + 1] - 37) < 26 && Math.abs(x[i + 2] - 42) < 26) n++;
      return n;
    }, t);
    const quiet = d.shots.find((s) => s.id === '05-quiet');
    const redBad = await redIn(quiet.t0 + 0.8), redGood = await redIn(slots.t0 + 0.8);
    check(redBad > 2000 && redGood < 50, `a hero outside the safe area is drawn in red in the platform strip (${redBad} red pixels; a good shot: ${redGood})`);
    const qs = await view.page.evaluate((t) => window.animatic.state(t), quiet.beats[1].t + 0.2);
    check(qs.heroBad && qs.chips.some((c) => c.bad === 'no action'), 'the beat with no action text is in the red state');
    // determinism: the same moment, drawn twice with others in between, then in a second browser
    const t1 = slots.beats[2].t + 0.11;
    const a1 = await view.frameAt(t1, 0.92);
    await view.frameAt(3.3); await view.frameAt(0);
    const a2 = await view.frameAt(t1, 0.92);
    check(Buffer.compare(a1, a2) === 0, 'a frame is byte-identical drawn twice, in any order');
    const view2 = await openReel(reel, { scale: 1, page: AN.PAGE, fail: failHere });
    const a3 = await view2.frameAt(t1, 0.92);
    await view2.close();
    check(Buffer.compare(a1, a3) === 0, 'and byte-identical in a second browser');
  } finally { await view.close(); }

  // every kind of style: the page is the same, only the palette changes (the background pixel is the style's)
  for (const style of ['print', 'depth', 'talking', 'deep-zoom', 'comic']) {
    const R = makeReel(`style-${style}`, style, { voice: false });
    const rr = reelOf(R), pal = AN.paletteFor(rr.cfg);
    AN.writePage(rr, AN.digest(rr, JSON.parse(fs.readFileSync(path.join(R, 'visual-plan.json'), 'utf8')), WORDS, pal));
    const v = await openReel(rr, { scale: 1, page: AN.PAGE, fail: failHere });
    try {
      const px = await v.page.evaluate(async () => { await window.studio.show(2); return Array.from(document.getElementById('c').getContext('2d').getImageData(1050, 600, 1, 1).data.slice(0, 3)); });
      const n = parseInt(pal.bg.slice(1), 16), want = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
      const near = px.every((c, i) => Math.abs(c - Math.round(want[i] * 0.965 + [(parseInt(pal.fg.slice(1), 16) >> 16) & 255, (parseInt(pal.fg.slice(1), 16) >> 8) & 255, parseInt(pal.fg.slice(1), 16) & 255][i] * 0.035)) <= 3);
      check(near, `${style}: drawn in its palette (background ${pal.bg}, pixel ${px.join(',')})`);
    } finally { await v.close(); }
  }
}

if (process.env.ANIMATIC_KEEP && FIX) console.log(`kept the fixture reel: ${FIX}`);
else fs.rmSync(tmp, { recursive: true, force: true });
console.log(failures ? `\n${failures} check(s) FAILED` : '\nall animatic checks passed');
process.exit(failures ? 1 : 0);
