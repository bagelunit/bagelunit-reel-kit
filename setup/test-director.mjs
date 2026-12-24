#!/usr/bin/env node
// The director's pass (studio/playbook/directing.md), with no key and no network, in temp folders:
//  1. director.py --selftest (the plan rules, the measures on made-up frames)
//  2. the shared moves (studio/styles/_core/moves.js): every ease starts at 0 and ends at 1, act has a wind-up before its word and
//     is continuous, land puts the contact on the word, follow dies to nothing, squash is flat on contact
//  3. the sound side: a beat's own sound becomes a cue on its word, the planned silence removes the cues inside it and is written
//     to build/sfx.silence.json, the mixers' merged cue list respects it, and the music dips (sound.py hush)
//  4. kit director on real renders made with ffmpeg: an evenly lit, half-empty clip is flagged (flat light, dead area, still
//     seconds, no wind-up); a clip with one bright pool that moves before and after its beat is not
//  5. the scene page embeds the moves as V.moves, and the depth and print runtimes load them
//  6. the custom look style: kit start copies its stage, look and example shots; plan scaffold writes a stub per shot with the
//     direction in it and never overwrites; the brief names its helper and files; with a browser the starter renders
//   node setup/test-director.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const STUDIO = path.join(REPO, 'studio');
const PY = process.platform === 'win32' ? 'python' : 'python3';
const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'director-')));
let failures = 0;
const ok = (m) => console.log('ok   ' + m);
const fail = (m) => { failures++; console.error('FAIL: ' + m); };
const check = (cond, m) => (cond ? ok(m) : fail(m));
const out = (r) => (r.stdout || '') + (r.stderr || '');
const py = (tool, ...a) => spawnSync(PY, [path.join(STUDIO, 'tools', tool), ...a], { encoding: 'utf8' });
const writeJSON = (f, d) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(d, null, 2) + '\n'); };
const readJSON = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const hasFfmpeg = spawnSync('ffmpeg', ['-version'], { encoding: 'utf8' }).status === 0;
const hasNumpy = spawnSync(PY, ['-c', 'import numpy'], { encoding: 'utf8' }).status === 0;

// -- 1. selftest ---------------------------------------------------------------------------------------------------------
if (hasNumpy) {
  const r = py('director.py', '--selftest');
  check(r.status === 0 && /selftest: ok/.test(out(r)), `director.py --selftest${r.status ? ': ' + out(r).slice(-600) : ''}`);
} else console.log('SKIPPED director.py --selftest (numpy is not installed)');

// -- 2. the shared moves -------------------------------------------------------------------------------------------------
{
  const m = await import(pathToFileURL(path.join(STUDIO, 'styles', '_core', 'moves.js')).href);
  const names = Object.keys(m.SHAPES);
  check(['settle', 'snap', 'glide', 'drop', 'drift', 'step', 'linear'].every((n) => names.includes(n)), 'the moves have every ease a plan can name');
  check(names.every((n) => Math.abs(m.SHAPES[n](0)) < 1e-9 && Math.abs(m.SHAPES[n](1) - 1) < 1e-9), 'every ease starts at 0 and ends at exactly 1');
  let peak = 0;
  for (let u = 0; u <= 1; u += 0.005) peak = Math.max(peak, m.SHAPES.settle(u));
  check(peak > 1.02 && peak < 1.1, `settle goes a little past its mark (${peak.toFixed(3)})`);
  let lowest = 1;
  for (let u = 0.62; u <= 1; u += 0.005) lowest = Math.min(lowest, m.SHAPES.drop(u));
  check(Math.abs(m.SHAPES.drop(0.62) - 1) < 1e-9 && lowest < 0.9 && lowest > 0.8, 'drop hits, bounces back once and lands');
  check(m.act(0.5, 1, 0.4) === 0 && m.act(0.9, 1, 0.4) < 0 && Math.abs(m.act(1.4, 1, 0.4) - 1) < 1e-9 && m.act(3, 1, 0.4) === 1,
    'act: nothing long before the word, pulled back just before it, 1 at the end');
  check(Math.abs(m.act(1, 1, 0.4, { land: true }) - 1) < 1e-9 && m.act(0.5, 1, 0.4, { land: true }) < 0, 'act with land: the contact is on the word and the wind-up comes earlier');
  check(m.act(0.9, 1, 0.4, { lead: 0 }) === 0, 'act with lead 0 has no wind-up');
  let step = 0;
  for (let t = 0.5; t < 1.6; t += 0.001) step = Math.max(step, Math.abs(m.act(t + 0.001, 1, 0.4) - m.act(t, 1, 0.4)));
  check(step < 0.05, `act is continuous (largest step in 1 ms: ${step.toFixed(4)})`);
  check(m.follow(1, 1) === 0 && Math.abs(m.follow(1.2, 1)) > 0.05 && Math.abs(m.follow(1.9, 1)) < 1e-9 && m.follow(5, 1) === 0, 'follow starts when the move lands and dies to nothing');
  const q = m.squash(1.02, 1);
  check(q.y < 1 && q.x > 1 && m.squash(2, 1).y === 1 && m.squash(0.5, 1).x === 1, 'squash is wide and flat on contact, and 1 before and after');
  check(m.shape('drop: gravity') === m.SHAPES.drop && m.shape('nothing known') === m.SHAPES.settle && m.lag(3, 0.05) === 0.15000000000000002 || m.lag(3, 0.05) === 0.15, 'shape reads a plan ease with its note; lag spaces the parts');
  let lo = 9, hi = -9;
  for (let t = 0; t < 60; t += 0.05) { const v = m.idle(t, 3); lo = Math.min(lo, v); hi = Math.max(hi, v); }
  check(lo >= -1.0001 && hi <= 1.0001 && hi - lo > 1.2 && m.idle(4.2, 3) === m.idle(4.2, 3), 'idle stays inside -1..1, keeps moving and is the same for the same time');
}

// -- a small directed reel -----------------------------------------------------------------------------------------------
const TEXT = 'Before a reindeer leaps, it crouches. When it lands, the bells keep swinging. Skip it and it is a robot.';
const WORDS = TEXT.split(' ').map((w, i) => ({ w, s: +(0.2 + i * 0.4).toFixed(3), e: +(0.2 + i * 0.4 + 0.3).toFixed(3) }));
const idx = (w, nth = 1) => WORDS.map((x, i) => [x.w.replace(/[^\w]/g, '').toLowerCase(), i]).filter(([x]) => x === w)[nth - 1][1];
function makeReel(name, mutate) {
  const dir = path.join(tmp, name);
  fs.mkdirSync(path.join(dir, 'build'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'script.txt'), TEXT + '\n');
  writeJSON(path.join(dir, 'reel.json'), { style: 'print', cta: { keyword: '' } });
  writeJSON(path.join(dir, 'build', 'words.json'), WORDS);
  const beat = (w, extra) => ({ word: w, index: idx(w), t: WORDS[idx(w)].s, action: `the reindeer ${w}`, ...extra });
  const direct = (size) => ({ feel: 'the held breath before the jump', size, angle: 'low',
    layers: { front: 'blown snow crossing the lens', subject: 'the reindeer on the ice', back: 'the lit cabin and the far hills' },
    eye: 'the brass bells, the only warm thing near the centre', light: 'the window rims its back, its face stays dark' });
  const plan = { version: 2, style: 'print', concept: { world: 'a frozen lake', props: ['reindeer', 'bells', 'cabin'], wow: ['the leap'], test: 'x' },
    direction: { place: 'a frozen lake in Lapland at 2 am, one cabin on the far shore', palette: { dark: '#0b1026', light: '#f4e4c1', accent: '#ffb347' },
      light: { key: 'the cabin window, left third, low in the frame', falloff: 'blue night, the far shore almost black' },
      lens: 'low and wide, the ice fills the bottom half, far hills soft', texture: 'packed snow with grain, soft fur, brass',
      type: 'white grotesque caps top centre, the key word in the amber accent', motion: 'a heavy animal: slow starts, long settles; the lens only glides',
      sound: { world: 'wind over ice, very low', contact: 'a hoof on packed snow, short and dry', silence: 'lands' },
      peak: '01-leap: the reindeer at the top of the leap against the green sky' },
    shots: [
      { id: '01-leap', name: 'the leap', words: [0, 5], t0: 0, t1: 3.1, idea: 'it gets ready before it goes', hero: 'the reindeer', zone: 'middle', on_stage: [],
        direct: direct('wide'), alive: ['snow falls'], camera: 'glide left with it', new_props: [], tool: 'code', asset: '', sound: ['whoosh @cut'], visual: 'a reindeer on a frozen lake',
        beats: [beat('leaps', { before: 'it crouches for six frames, ears back', after: 'snow hangs in the air behind it', ease: 'drop', sound: 'silent: the quiet before it lands' }),
          beat('crouches', { before: 'none: it is itself a wind-up', after: 'its weight settles into the haunches', ease: 'glide', sound: 'tick -6: a hoof shifts' })] },
      { id: '02-bells', name: 'the bells', words: [6, 12], t0: 3.1, t1: 6.6, idea: 'the bells carry on after it stops', hero: 'the bells', zone: 'middle', on_stage: [],
        direct: direct('close'), alive: ['breath steams'], camera: 'push in slowly', new_props: [], tool: 'code', asset: '', sound: [], visual: '',
        beats: [beat('lands', { before: 'its legs reach down early', after: 'the bells swing three times and die', ease: 'settle', sound: 'thud -2: four hooves on snow' }),
          beat('bells', { before: 'none: they are already moving', after: 'the last swing dies over a second', ease: 'drift', sound: 'shimmer -8' })] },
      { id: '03-robot', name: 'the robot', words: [13, WORDS.length - 1], t0: 6.6, t1: 10.1, idea: 'without it the thing is a machine', hero: 'the grey reindeer', zone: 'middle', on_stage: [],
        direct: direct('medium'), alive: ['the grid ticks'], camera: 'hold with drift', new_props: [], tool: 'code', asset: '', sound: [], visual: '',
        beats: [beat('robot', { before: 'none: a hard cut lands it', after: 'none: a machine stops dead, that is the joke', ease: 'linear: it is a machine in this shot', sound: 'click' })] },
    ] };
  if (mutate) mutate(plan);
  writeJSON(path.join(dir, 'visual-plan.json'), plan);
  return dir;
}

// -- 3. sound: the beats' cues, the silence, the dip ---------------------------------------------------------------------
{
  const dir = makeReel('sound');
  const ck = py('plan.py', dir, 'check', '--json');
  let res; try { res = JSON.parse(ck.stdout); } catch { res = { errors: [{ message: out(ck) }] }; }
  check(res.ok === true, `the directed fixture passes kit plan check${res.ok ? '' : ': ' + JSON.stringify((res.errors || []).slice(0, 3))}`);
  const r = py('soundplan.py', dir, '--json');
  let sp; try { sp = JSON.parse(r.stdout); } catch { sp = { cues: [], parse: out(r) }; }
  const tLands = WORDS[idx('lands')].s;
  check(r.status === 0 && sp.from_beats >= 3 && sp.cues.some((c) => c.name === 'thud' && Math.abs(c.t - tLands) < 1e-6 && c.gain === -2),
    `a beat's own sound becomes a cue on its word (${sp.from_beats} from the beats)${sp.parse ? ': ' + sp.parse.slice(-300) : ''}`);
  check(!sp.cues.some((c) => c.shot === '01-leap' && c.word.startsWith('leaps')), 'a beat that is silent adds no cue');
  check(sp.silence && Math.abs(sp.silence.to - tLands) < 1e-6 && Math.abs(sp.silence.from - (tLands - 0.5)) < 1e-6, 'the planned silence is the half second before its word');
  const sil = readJSON(path.join(dir, 'build', 'sfx.silence.json'));
  check(Array.isArray(sil) && sil.length === 1 && sil[0].to === sp.silence.to, 'build/sfx.silence.json holds the window');
  // an engine cue and a planned cue inside the window are both dropped; the hit on the word stays
  const dir2 = makeReel('sound2', (p) => { p.shots[1].sound = [`pop @it`]; });
  const tIt = WORDS[idx('it', 2)].s;
  writeJSON(path.join(dir2, 'build', 'sfx.json'), [{ t: +(tLands - 0.3).toFixed(3), name: 'swoosh', gain: -6 }, { t: 0.0, name: 'whoosh', gain: -4 }]);
  const r2 = py('soundplan.py', dir2, '--json');
  const sp2 = JSON.parse(r2.stdout);
  check(Math.abs(tIt - (tLands - 0.4)) < 1e-6 && sp2.hushed.length === 1 && sp2.hushed[0].name === 'pop' && !sp2.cues.some((c) => c.name === 'pop'),
    'a planned cue inside the silence is dropped and reported');
  const merged = spawnSync(PY, ['-c', `import sys, json; sys.path.insert(0, ${JSON.stringify(path.join(STUDIO, 'tools'))}); import soundplan; print(json.dumps(soundplan.merged_cues(${JSON.stringify(dir2)})))`], { encoding: 'utf8' });
  const mc = JSON.parse(merged.stdout || '[]');
  check(mc.some((c) => c.name === 'thud' && Math.abs(c.t - tLands) < 1e-6) && !mc.some((c) => c.name === 'swoosh') && mc.some((c) => c.name === 'whoosh'),
    'the mixers\' cue list drops the engine\'s own cue inside the silence and keeps the hit on the word');
  const none = makeReel('sound3', (p) => { p.direction.sound.silence = 'none: a list with no single payoff'; });
  const sp3 = JSON.parse(py('soundplan.py', none, '--json').stdout);
  check(sp3.silence === null && readJSON(path.join(none, 'build', 'sfx.silence.json')).length === 0, 'a silence of "none" writes no window');
  if (hasNumpy) {
    const h = spawnSync(PY, ['-c', `import sys; sys.path.insert(0, ${JSON.stringify(path.join(STUDIO, 'tools'))}); import numpy as np, sound
bed = np.ones(sound.RATE * 4)
out = sound.hush(bed, [(2.0, 2.5)])
i = lambda s: int(s * sound.RATE)
print(round(float(out[i(1.0)]), 3), round(float(out[i(2.2)]), 3), round(float(out[i(3.5)]), 3), bool(out[i(1.95)] < 1 and out[i(2.6)] < 1))`], { encoding: 'utf8' });
    check(h.status === 0 && h.stdout.trim() === '1.0 0.12 1.0 True', `the music dips to 12 % inside the silence and comes back after it (${(h.stdout || h.stderr).trim().slice(-200)})`);
  }
}

// -- 4. kit director on real renders -------------------------------------------------------------------------------------
if (hasFfmpeg && hasNumpy) {
  const total = WORDS.at(-1).e + 0.1;
  const tLeaps = WORDS[idx('leaps')].s, tLands = WORDS[idx('lands')].s;
  // a clip made of flat boxes on a flat ground; a box's x and y may be expressions of t (the overlay filter moves it frame by frame)
  const render = (dir, ground, boxes) => {
    const f = path.join(dir, 'build', 'draft.mp4');
    const T = total.toFixed(2);
    let graph = `color=c=${ground}:s=540x960:r=30:d=${T}[v0]`;
    boxes.forEach((b, i) => { graph += `;color=c=${b.c}:s=${b.w}x${b.h}:r=30:d=${T}[b${i}];[v${i}][b${i}]overlay=x='${b.x}':y='${b.y}':eval=frame[v${i + 1}]`; });
    const r = spawnSync('ffmpeg', ['-y', '-v', 'error', '-filter_complex', graph, '-map', `[v${boxes.length}]`, '-t', T, '-pix_fmt', 'yuv420p', f], { encoding: 'utf8' });
    return r.status === 0 ? f : (fail('ffmpeg could not draw the test clip: ' + out(r).slice(-300)), null);
  };
  // the cheap one: one flat grey, a small box that jumps on the word and stops dead, nothing in the lower half, long still stretches
  const flat = makeReel('flat');
  if (render(flat, '0x777777', [{ c: '0x999999', w: 90, h: 90, x: `if(lt(t,${tLeaps.toFixed(2)}),100,300)`, y: '200' }])) {
    const r = py('director.py', flat, '--json');
    let j; try { j = JSON.parse(r.stdout); } catch { j = { findings: [], parse: out(r) }; }
    const kinds = new Set((j.findings || []).map((f) => f.kind));
    check(r.status === 0 && kinds.has('light') && kinds.has('dead area') && kinds.has('still'), `a flat, half-empty, mostly still clip is flagged: ${[...kinds].join(', ')}${j.parse ? ' ' + j.parse.slice(-300) : ''}`);
    const s1 = (j.shots || [])[0] || {};
    check(s1.light_range < 90 && s1.dead_bands.length >= 2, `its first shot: light range ${s1.light_range} of 255, ${(s1.dead_bands || []).length} of 8 bands dead`);
    check((j.findings || []).some((f) => f.kind === 'moves' && /wind-up/.test(f.message) && /leaps/.test(f.message)), 'the beat that plans a wind-up but jumps from stillness is named');
    check(fs.existsSync(path.join(flat, 'build', 'direction.json')) && j.directed === true && Array.isArray(j.plan) && !j.plan.some((f) => f.level === 'ERROR'), 'build/direction.json is written; the plan\'s own direction has no error');
    const txt = py('director.py', flat, '--no-write');
    check(/Information only/.test(out(txt)) && /light/.test(out(txt)) && !/PASS|FAIL|score/i.test(out(txt)), 'the plain report is information only: no score, no verdict');
  }
  // the directed one: a dark frame, one bright pool, a box that drifts back before the word, crosses on it and keeps swaying, with
  // something always moving low in the frame
  const lit = makeReel('lit');
  const a = tLeaps, b = tLands;
  const x = `if(lt(t,${(a - 0.4).toFixed(2)}),100, if(lt(t,${a.toFixed(2)}),100-60*(t-${(a - 0.4).toFixed(2)}), if(lt(t,${(a + 0.3).toFixed(2)}),76+700*(t-${a.toFixed(2)}), 286+24*sin(9*(t-${a.toFixed(2)}))*exp(-1.2*(t-${(a + 0.3).toFixed(2)})))))`;
  const boxes = [{ c: '0xffe2a8', w: 135, h: 240, x: '0', y: '0' }, { c: '0xffb347', w: 90, h: 90, x, y: '420' },
    { c: '0x5a78c8', w: 80, h: 60, x: '230+200*sin(1.7*t)', y: '830' }, { c: '0x4a66b0', w: 60, h: 60, x: '230+180*sin(2.3*t+1)', y: '640' },
    { c: '0x4a66b0', w: 60, h: 60, x: '230+150*sin(1.1*t+2)', y: '300' }, { c: '0x5a78c8', w: 80, h: 50, x: '330+150*sin(1.9*t+3)', y: '60' }];
  if (render(lit, '0x0b1026', boxes)) {
    const r = py('director.py', lit, '--json');
    let j; try { j = JSON.parse(r.stdout); } catch { j = { findings: [], parse: out(r) }; }
    const kinds = (j.findings || []).map((f) => `${f.shot || 'reel'} ${f.kind}`);
    check(r.status === 0 && !(j.findings || []).some((f) => f.kind === 'light') && !(j.findings || []).some((f) => f.kind === 'still'),
      `a clip with one bright pool that keeps moving has no light or still finding (${kinds.join('; ') || 'nothing flagged'})${j.parse ? ' ' + j.parse.slice(-300) : ''}`);
    const s1 = (j.shots || [])[0] || {};
    check(s1.light_range > 90 && s1.brightest === 'top left', `its light: range ${s1.light_range} of 255, brightest area ${s1.brightest}`);
    check(!(j.findings || []).some((f) => f.kind === 'moves' && /leaps/.test(f.message)), 'the beat whose box pulls back before the word and sways after it is not flagged');
  }
  // only the plan, and a version 1 plan
  const p = py('director.py', lit, '--plan');
  check(p.status === 0 && /finding\(s\) in the plan's direction/.test(out(p)) && !/ERROR/.test(out(p)) && !/light range|brightest area/.test(out(p)), `kit director --plan reads only the plan: ${out(p).trim().split('\n').pop()}`);
  const v1 = makeReel('v1', (pl) => { pl.version = 1; delete pl.direction; pl.shots.forEach((s) => { delete s.direct; }); });
  fs.copyFileSync(path.join(lit, 'build', 'draft.mp4'), path.join(v1, 'build', 'draft.mp4'));
  const o = py('director.py', v1, '--no-write');
  check(o.status === 0 && /version 1/.test(out(o)) && /kit plan <reel> direct/.test(out(o)), 'a version 1 plan is measured too, with a note that says how to add the direction');
  // bare ramps in the shot code
  fs.mkdirSync(path.join(lit, 'shots'), { recursive: true });
  fs.writeFileSync(path.join(lit, 'shots', '01-leap.js'), 'const x = lerp(0, 400, prog(t, a, 0.5));\nconst y = lerp(0, 400, out3(prog(t, a, 0.5)));\nconst belt = lerp(0, 90, prog(t, b, 2));   // linear: a conveyor belt\n');
  const rr = JSON.parse(py('director.py', lit, '--json', '--no-write').stdout);
  check(rr.bare_ramps.length === 1 && rr.bare_ramps[0].line === 1 && rr.findings.some((f) => f.kind === 'eases'), 'a move on a bare time ramp is found; an eased one and one marked linear are not');
} else console.log('SKIPPED kit director on real renders (needs ffmpeg and numpy)');

// -- 5. the runtimes carry the moves --------------------------------------------------------------------------------------
{
  const dir = path.join(tmp, 'page');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'code.js'), 'root.textContent = String(V.moves.act(0.9, 1, 0.4) < 0);\n');
  const page = path.join(dir, 'scene.html');
  const r = spawnSync('node', [path.join(STUDIO, 'styles', '_core', 'build-scene.mjs'), '--code', path.join(dir, 'code.js'), '--duration', '2', '--out', page], { encoding: 'utf8' });
  const html = fs.existsSync(page) ? fs.readFileSync(page, 'utf8') : '';
  check(r.status === 0 && /window\.V\.moves = \{ act, follow, squash, shape, lag, idle, SHAPES \}/.test(html) && !/^export /m.test(html.split('window.V.moves')[0].split('directed motion').pop() || ''),
    `a scene page embeds the moves as V.moves${r.status ? ': ' + out(r).slice(-300) : ''}`);
  const stage = fs.readFileSync(path.join(STUDIO, 'styles', 'depth', 'runtime', 'stage.js'), 'utf8');
  const engine = fs.readFileSync(path.join(STUDIO, 'styles', 'print', 'runtime', 'engine.js'), 'utf8');
  check(/from '\/studio\/styles\/_core\/moves\.js'/.test(stage) && /act: MOVES\.act, follow: MOVES\.follow/.test(stage), 'the depth runtime gives shots k.act, k.follow, k.squash, k.shape');
  check(/window\.MV = await import\('\/studio\/styles\/_core\/moves\.js'\)/.test(engine), 'the print runtime gives scenes MV.act, MV.follow, MV.squash, MV.shape');
}

// -- 6. the custom look style: a blank stage that reads the plan -------------------------------------------------------------
{
  const kit = (...a) => spawnSync('node', [path.join(STUDIO, 'tools', 'kit.mjs'), ...a], { encoding: 'utf8', cwd: tmp });
  const list = kit('styles');
  check(/custom\s+Custom look/.test(out(list)) && /styles \(24\)/.test(out(list)), 'kit styles lists the custom look (24 styles)');
  const dir = path.join(tmp, 'own-look');
  const st = kit('start', dir, '--style', 'custom', '--anywhere');
  const has = (f) => fs.existsSync(path.join(dir, f));
  check(st.status === 0 && ['index.html', 'look.js', 'cuts.json', 'script.txt', 'reel.json', 'shots/01-counter.js', 'shots/04-land.js', 'shots/06-mark.js'].every(has)
    && readJSON(path.join(dir, 'reel.json')).style === 'custom', `kit start --style custom copies the stage page, the look and the example shots${st.status ? ': ' + out(st) : ''}`);
  const cuts = readJSON(path.join(dir, 'cuts.json'));
  check(cuts.length === 6 && cuts.every((c) => has(`shots/${c.id}.js`)), 'every shot of the starter\'s cut list has its file');
  // a plan of its own: scaffold writes a stub per shot and never over a file, and the brief names the style's helper and files
  const own = makeReel('own-plan', (p) => { p.style = 'custom'; });
  writeJSON(path.join(own, 'reel.json'), { style: 'custom', cta: { keyword: '' } });
  const sc = py('plan.py', own, 'scaffold');
  const stub = fs.existsSync(path.join(own, 'shots', '01-leap.js')) ? fs.readFileSync(path.join(own, 'shots', '01-leap.js'), 'utf8') : '';
  check(sc.status === 0 && ['shots/01-leap.js', 'shots/02-bells.js', 'shots/03-robot.js', 'look.js', 'index.html'].every((f) => fs.existsSync(path.join(own, f))),
    `plan scaffold for custom writes a stub per shot, the look file and the page${sc.status ? ': ' + out(sc) : ''}`);
  check(/shot\.at\(["']leaps["']/.test(stub) && /S\.act\(t, s\.tLeaps, 0\.45, \{ ease: ["']drop["'] \}\)/.test(stub) && /before: it crouches for six frames/.test(stub)
    && /the reel's light: the cabin window/.test(stub) && /layers: front: blown snow/.test(stub),
  'a stub cues each beat on its word and carries the shot\'s direction: the ease, the wind-up, the layers, the light');
  const again = py('plan.py', own, 'scaffold');
  check(/skipped shots\/01-leap\.js/.test(out(again)) && /skipped look\.js/.test(out(again)), 'a second scaffold never overwrites a shot or the look');
  const br = py('plan.py', own, 'brief', '--shots', '01-leap');
  check(br.status === 0 && /shot\.at\('word', fallback, nth\)/.test(out(br)) && /shots\/01-leap\.js/.test(out(br)) && /styles[\\/]custom[\\/]GUIDE\.md/.test(out(br)) && /S\.P\.accent/.test(out(br)),
    'the builder brief for a custom reel names its word helper, its files, its guide and its palette');
  // with a browser: the starter draws, frame by frame, with no error
  const fr = kit('frames', dir, '0.3', '6.4', '11', '--out', 'check');
  if (/frames: /.test(out(fr))) {
    check(!/error while drawing|did not load|draw failed|build failed/.test(out(fr)) && fs.existsSync(path.join(dir, 'stills', 'check')), `the starter renders frames with no error${/error/.test(out(fr)) ? ': ' + out(fr).slice(-400) : ''}`);
  } else console.log('SKIPPED rendering the custom starter (no headless browser here): ' + out(fr).trim().split('\n').pop().slice(0, 160));
}

fs.rmSync(tmp, { recursive: true, force: true });
if (failures) { console.error(`\n${failures} check(s) failed`); process.exit(1); }
console.log('\ndirector: all checks passed');
