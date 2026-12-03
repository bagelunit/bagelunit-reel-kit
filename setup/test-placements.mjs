#!/usr/bin/env node
// Multi-placement output by cropping (studio/aspects.json, tools/kitcore.py, tools/aspects.mjs, tools/placements.py, kit qa --placement,
// the kit verify placements row, kit resize --declare/--render). No Blender, no browser; ffmpeg makes a short synthetic final in temp folders.
//  maths     the crop rectangles (4:5 and 1:1 centred on the 1920 frame), each text area, the safe box for one, two and three
//            placements, the zones mapped into it, Python and JavaScript agreeing
//  default   a reel with no "placements" (or only 9:16) gets the very same safe zone and zones as before in every tool
//  refuse    a text box the crop would cut is refused with the shot, the time, the box and "move it inside y A..B"; --force crops anyway
//  crop      a clean crop: exact sizes, same fps, audio kept, the 9:16 final untouched and still "the newest out/*.mp4"
//  record    build/placements.json holds each file's SHA-256 and the final's; kit qa --placement writes build/qa-4x5.json, never build/qa.json
//  verify    the placements row: PASS, WARN (one missing or not checked), FAIL (older than the final); no row without placements
//  resize    --declare writes reel.json "placements"; the report judges the real text boxes; --render cuts the file
//   node setup/test-placements.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TOOLS = path.join(REPO, 'studio', 'tools');
const PY = process.platform === 'win32' ? 'python' : 'python3';
let failures = 0;
const check = (c, m) => { if (c) console.log('ok   ' + m); else { failures++; console.error('FAIL: ' + m); } };
const out = (r) => (r.stdout || '') + (r.stderr || '');
const py = (tool, args) => spawnSync(PY, [path.join(TOOLS, tool), ...args], { encoding: 'utf8' });
const pyEval = (code) => { const r = spawnSync(PY, ['-c', `import sys, json; sys.path.insert(0, ${JSON.stringify(TOOLS)})\n${code}`], { encoding: 'utf8' }); try { return JSON.parse(r.stdout); } catch { console.error(out(r)); return null; } };
const write = (f, d) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, typeof d === 'string' ? d : JSON.stringify(d, null, 2)); };
const readJ = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const AS = await import(pathToFileURL(path.join(TOOLS, 'aspects.mjs')).href);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/* ── maths ─────────────────────────────────────────────────────────────────────────────────────────────────────────── */
{
  const t = readJ(path.join(REPO, 'studio', 'aspects.json'));
  const c45 = t.placements['4:5'].crop, c11 = t.placements['1:1'].crop;
  check(c45.y === (1920 - 1350) / 2 && c45.h === 1350 && c45.w === 1080 && c11.y === (1920 - 1080) / 2 && c11.h === 1080, 'maths: 4:5 is y 285 h 1350 and 1:1 is y 420 h 1080, both centred on the 1920 frame');
  check(same(AS.textArea('9:16'), [60, 250, 960, 1620]) && same(AS.textArea('4:5'), [60, 345, 1020, 1575]) && same(AS.textArea('1:1'), [60, 500, 1020, 1400]), 'maths: text areas 9:16 y 250..1620, 4:5 y 345..1575, 1:1 y 500..1400 (9:16 pixels)');
  const both = [345, 1575], sq = [500, 1400];
  check(AS.textArea('4:5')[1] >= 250 && AS.textArea('4:5')[3] <= 1620 && AS.textArea('1:1')[1] >= 250 && AS.textArea('1:1')[3] <= 1620, 'maths: both feed text areas sit inside the 9:16 safe zone (y 250..1620)');
  check(same(AS.safeBox({}), [60, 250, 960, 1620]) && same(AS.safeBox(['9:16', '4:5']), [60, ...both.slice(0, 1), 960, both[1]]) && same(AS.safeBox(['9:16', '1:1']), [60, sq[0], 960, sq[1]]) && same(AS.safeBox(['9:16', '4:5', '1:1']), [60, sq[0], 960, sq[1]]),
    'maths: the safe box for one, two and three placements (x 60..960 kept: the 9:16 button rail)');
  check(same(AS.safeBox(['4:5']), AS.safeBox(['9:16', '4:5'])), 'maths: 9:16 is always part of the safe box (the main final is always made)');
  const z3 = AS.zoneBands({ placements: ['9:16', '4:5', '1:1'] });
  check(z3.top[0] === 500 && z3.full[1] === 1400 && z3.top[1] === z3.middle[0] && z3.middle[1] === z3.lower[0] && z3.lower[1] === 1400, `maths: the zones are mapped into the safe box end to end (${JSON.stringify(z3)})`);
  const pyv = pyEval(`import kitcore as k
print(json.dumps({'one': k.safe_box({}), 'two': k.safe_box(ids=['9:16','4:5']), 'sq': k.safe_box(ids=['9:16','1:1']), 'three': k.safe_box({'placements':['9:16','4:5','1:1']}),
 'z3': k.zone_bands({'placements':['1x1','4:5']}), 'z0': k.zone_bands({}), 'unknown': k.unknown_placements({'placements':['4:5','16:9']}), 'pl': k.placements({'placements':['1:1','4x5','16:9']})}))`);
  check(pyv && same(pyv.one, [60, 250, 960, 1620]) && same(pyv.two, [60, 345, 960, 1575]) && same(pyv.sq, [60, 500, 960, 1400]) && same(pyv.three, [60, 500, 960, 1400]), 'maths: kitcore.safe_box gives the same boxes as aspects.mjs');
  check(pyv && same(pyv.z3, z3) && same(pyv.pl, ['9:16', '4:5', '1:1']) && same(pyv.unknown, ['16:9']), 'maths: Python and JavaScript map the zones the same; ids are normalised (4x5) and put in order; an unknown one is named');
  let threw = '';
  try { AS.parseArg('16:9', {}); } catch (e) { threw = e.message; }
  check(/not a feed placement/.test(threw) && same(AS.parseArg('all', {}), ['4:5', '1:1']) && same(AS.parseArg('all', { placements: ['1:1'] }), ['1:1']) && same(AS.parseArg('1x1,4:5', {}), ['1:1', '4:5']), '--placement: all, a list, 4x5 spelling; an unknown one is refused');
}

/* ── default-safe: no "placements" key means the very same numbers everywhere ──────────────────────────────────────── */
{
  const d = pyEval(`import kitcore as k, qa, look, tracecheck, plan
print(json.dumps({'qa': qa.SAFE == k.safe_margins({}), 'qa2': qa.SAFE == k.safe_margins({'placements': ['9:16']}), 'look': look.SAFE == k.safe_margins({}),
 'trace': {z: list(b) for z, b in tracecheck.ZONES.items()} == {z: list(b) for z, b in k.zone_bands({}).items()},
 'plan': plan.zone_band_text({}) is plan.ZONE_BAND and plan.zone_band_text({'placements': ['9:16']}) is plan.ZONE_BAND,
 'multi': [k.multi_placement({}), k.multi_placement({'placements': ['9:16']}), k.multi_placement({'placements': ['4:5']})]}))`);
  check(d && d.qa && d.qa2 && d.look, 'default: qa and look keep SAFE top 250, bottom 300, left 60, right 120 with no placements or only 9:16');
  check(d && d.trace && d.plan, 'default: trace zones and the plan brief\'s zone text are the old ones');
  check(d && same(d.multi, [false, false, true]), 'default: only a feed placement makes a reel multi-placement');
  const AN = await import(pathToFileURL(path.join(TOOLS, 'animatic.mjs')).href);
  const words = [{ w: 'one', s: 0.1, e: 0.4 }, { w: 'two', s: 0.6, e: 0.9 }, { w: 'three', s: 1.2, e: 1.5 }];
  const plan = { shots: [{ id: 'a', words: [0, 1], zone: 'lower', hero: 'h', idea: 'i', camera: 'push' }, { id: 'b', words: [2, 2], zone: 'top', hero: 'h', idea: 'i', camera: 'push' }] };
  const base = AN.digest({ dir: os.tmpdir(), cfg: { style: 'print' }, name: 'x' }, plan, words);
  const m = AN.digest({ dir: os.tmpdir(), cfg: { style: 'print', placements: ['9:16', '1:1'] }, name: 'x' }, plan, words);
  check(!('placements' in base) && same(base.shots[0].box, { x: 60, y: 1250, w: 900, h: 370 }), 'default: the animatic digest has no placements and the old lower zone box');
  check(m.placements && same(m.placements.safe, { x: 60, y: 500, w: 900, h: 900 }) && m.shots[0].box.y >= 500 && m.shots[0].box.y + m.shots[0].box.h <= 1400 && m.placements.crops[0].y0 === 420, 'animatic: with placements the zones sit in the safe box and the crops are drawn');
}

if (spawnSync('ffmpeg', ['-version'], { stdio: 'ignore' }).status !== 0) {
  console.log('skip: ffmpeg is not installed (the crop, qa and verify parts need it)');
  console.log(failures ? `\n${failures} failing` : '\nplacements maths: all checks passed');
  process.exit(failures ? 1 : 0);
}

/* ── a synthetic reel with a 2 s final ───────────────────────────────────────────────────────────────────────────────── */
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'placements-'));
const reel = path.join(tmp, 'ad');
const final = path.join(reel, 'out', 'ad.mp4');
write(path.join(reel, 'reel.json'), { style: 'print', name: 'ad' });
write(path.join(reel, 'visual-plan.json'), { version: 1, style: 'print', shots: [
  { id: '01-hook', hero: 'a loaf', zone: 'top', t0: 0, t1: 1 }, { id: '02-cta', hero: 'the button', zone: 'lower', t0: 1, t1: 2 }] });
fs.mkdirSync(path.dirname(final), { recursive: true });
let r = spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc2=s=1080x1920:r=30:d=2', '-f', 'lavfi', '-i', 'aevalsrc=0.35*sin(2*PI*440*t):s=48000:d=2',
  '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', '-r', '30', '-c:a', 'aac', '-b:a', '128k', '-shortest', final], { encoding: 'utf8' });
check(r.status === 0 && fs.existsSync(final), 'setup: a 2 s 1080x1920 final with sound');
const finalSha = sha(final);
const boxes = (list) => write(path.join(reel, 'build', 'text_boxes.json'), { source: 'test', seconds: 2, boxes: list });
const inside = [{ t0: 0.1, t1: 0.9, x: 120, y: 600, w: 800, h: 90, size: 90, label: 'Flat bread again?', kind: 'text' },
  { t0: 1.1, t1: 1.9, x: 120, y: 1200, w: 800, h: 80, size: 80, label: 'Tap the link', kind: 'caption' },
  { t0: 0, t1: 2, x: 130, y: 132, w: 300, h: 40, size: 40, label: 'CHAPTER 1', kind: 'chrome' },
  { t0: 1.2, t1: 1.3, x: 120, y: 1550, w: 300, h: 60, size: 60, label: '42', kind: 'text' }];
const probe = (f) => { const p = spawnSync('ffprobe', ['-v', 'error', '-show_streams', '-of', 'json', f], { encoding: 'utf8' }); const s = JSON.parse(p.stdout).streams; return { v: s.find((x) => x.codec_type === 'video'), a: s.find((x) => x.codec_type === 'audio') }; };

/* ── refuse ──────────────────────────────────────────────────────────────────────────────────────────────────────────── */
{
  boxes([...inside, { t0: 1.1, t1: 1.9, x: 120, y: 1450, w: 800, h: 80, size: 80, label: 'Shop now', kind: 'caption' }]);
  r = py('placements.py', [reel, 'check', '--placement', '1:1']);
  check(r.status === 1 && /REFUSED/.test(out(r)) && /shot 02-cta at 1\.10 s/.test(out(r)) && /"Shop now"/.test(out(r)) && /y 1450\.\.1530/.test(out(r)) && /move it inside y 500\.\.1400/.test(out(r)),
    'refuse: a caption at y 1450..1530 is cut by the 1:1 crop: shot, time, box and "move it inside y 500..1400"');
  check(!/CHAPTER 1".*REFUSED|cuts through/.test(out(r)) && /drops out of the 1:1 crop whole/.test(out(r)), 'refuse: the engine chrome above the crop drops out whole (a note, not a refusal)');
  check(!/"42"/.test(out(r).split('note:')[0]), 'refuse: a text on screen under 0.3 s is not judged');
  r = py('placements.py', [reel, 'check', '--placement', '4:5']);
  check(r.status === 0 && /4:5: OK/.test(out(r)), 'refuse: the same caption fits 4:5 (y 345..1575)');
  r = py('placements.py', [reel, 'crop', '--placement', '1:1']);
  check(r.status === 1 && !fs.existsSync(path.join(reel, 'out', 'placements', 'ad-1x1.mp4')) && !fs.existsSync(path.join(reel, 'build', 'placements.json')), 'refuse: crop refuses and writes nothing');
  write(path.join(reel, 'reel.json'), { style: 'print', name: 'ad', placements: ['9:16', '4:5', '1:1'] });
  boxes([...inside, { t0: 1.1, t1: 1.9, x: 120, y: 1590, w: 800, h: 70, size: 70, label: 'Low line', kind: 'caption' }]);
  r = py('placements.py', [reel, 'check', '--placement', '4:5']);
  check(r.status === 1 && /y 500\.\.1400 keeps it inside every placement the reel declares/.test(out(r)), 'refuse: with 4:5 and 1:1 declared the fix names y 500..1400 too');
  r = py('placements.py', [reel, 'crop', '--placement', '1:1', '--force']);
  const rec = fs.existsSync(path.join(reel, 'build', 'placements.json')) ? readJ(path.join(reel, 'build', 'placements.json')) : {};
  check(r.status === 0 && rec.placements?.['1:1']?.forced === true && /FORCED/.test(rec.placements['1:1'].checked), '--force crops anyway and the record says FORCED');
  fs.rmSync(path.join(reel, 'build', 'placements.json'));
  fs.rmSync(path.join(reel, 'out', 'placements'), { recursive: true, force: true });
  write(path.join(reel, 'build', 'text_boxes.json'), { source: 'test', seconds: 9, boxes: inside });
  r = py('placements.py', [reel, 'check', '--placement', '4:5']);
  check(r.status === 1 && /render of 9\.0 s but the final is 2\.0 s/.test(out(r)), 'refuse: text boxes from a render of another length are not trusted');
  fs.rmSync(path.join(reel, 'build', 'text_boxes.json'));
  r = py('placements.py', [reel, 'check', '--placement', '4:5']);
  check(r.status === 1 && /no text-box data/.test(out(r)), 'refuse: no text-box data at all is refused (nothing shows the text survives)');
}

/* ── crop, record, qa ─────────────────────────────────────────────────────────────────────────────────────────────────── */
{
  boxes(inside);
  r = py('placements.py', [reel, 'crop', '--placement', 'all']);
  const f45 = path.join(reel, 'out', 'placements', 'ad-4x5.mp4'), f11 = path.join(reel, 'out', 'placements', 'ad-1x1.mp4');
  check(r.status === 0 && fs.existsSync(f45) && fs.existsSync(f11), `crop: --placement all makes out/placements/ad-4x5.mp4 and ad-1x1.mp4 (${out(r).trim().split('\n').pop()})`);
  const p45 = probe(f45), p11 = probe(f11), p0 = probe(final);
  check(p45.v.width === 1080 && p45.v.height === 1350 && p11.v.width === 1080 && p11.v.height === 1080, 'crop: exact sizes 1080x1350 and 1080x1080');
  check(p45.v.avg_frame_rate === p0.v.avg_frame_rate && p45.v.codec_name === 'h264' && p45.v.profile === 'High' && p45.v.pix_fmt === 'yuv420p', `crop: same fps (${p45.v.avg_frame_rate}), h264 high yuv420p`);
  check(p45.a && p45.a.codec_name === 'aac' && p11.a && Math.abs(Number(p45.a.duration) - Number(p0.a.duration)) < 0.05, 'crop: the audio is copied');
  check(sha(final) === finalSha, 'crop: the 9:16 final is untouched');
  const newest = pyEval(`import kitcore as k; print(json.dumps(str(k.newest_out(${JSON.stringify(reel)}))))`);
  check(newest === final, 'crop: "the newest out/*.mp4" (Gate C, qa, verify, trace) is still the 9:16 final');
  const rec = readJ(path.join(reel, 'build', 'placements.json'));
  check(rec.placements['4:5'].sha256 === sha(f45) && rec.placements['1:1'].sha256 === sha(f11) && rec.placements['4:5'].source_sha256 === finalSha && rec.placements['1:1'].file === 'out/placements/ad-1x1.mp4' && rec.placements['4:5'].forced === false,
    'record: build/placements.json holds each file\'s SHA-256, the final\'s SHA-256 and the path');
  fs.rmSync(path.join(reel, 'build', 'qa.json'), { force: true });
  r = py('qa.py', [reel, '--placement', '4:5']);
  const q45 = path.join(reel, 'build', 'qa-4x5.json');
  check(/PASS\s+spec\s+1080x1350/.test(out(r)) && fs.existsSync(q45) && !fs.existsSync(path.join(reel, 'build', 'qa.json')) && readJ(q45).sha256 === sha(f45), 'qa --placement 4:5: the spec wants 1080x1350, the result goes to build/qa-4x5.json, never build/qa.json');
  check(/PASS\s+text\s+.*4:5 placement/.test(out(r)), 'qa --placement 4:5: the text check uses the 4:5 text area');
  r = py('qa.py', [reel, f11]);
  check(/PASS\s+spec\s+1080x1080/.test(out(r)) && fs.existsSync(path.join(reel, 'build', 'qa-1x1.json')) && !fs.existsSync(path.join(reel, 'build', 'qa.json')), 'qa: a recorded placement file is known without --placement');
  r = py('qa.py', [reel, '--only', 'spec', '--no-write']);
  check(/PASS\s+spec\s+1080x1920/.test(out(r)), 'qa with no video still checks the 9:16 final');
  r = py('qa.py', [reel, '--placement', '16:9']);
  check(r.status !== 0 && /--placement takes one of/.test(out(r)), 'qa: an unknown placement is refused');
}

/* ── the kit verify row ──────────────────────────────────────────────────────────────────────────────────────────────── */
{
  const row = () => pyEval(`import placements as pl, kitcore as k
p = k.resolve_reel(${JSON.stringify(reel)}); v = p / 'out' / 'ad.mp4'
print(json.dumps(pl.verify_row(p, v, k.file_sha256(v))))`);
  const qaPass = (t, f) => write(path.join(reel, 'build', `qa-${t}.json`), { video: path.basename(f), sha256: sha(f), result: 'PASS', placement: t });
  const f45 = path.join(reel, 'out', 'placements', 'ad-4x5.mp4'), f11 = path.join(reel, 'out', 'placements', 'ad-1x1.mp4');
  qaPass('4x5', f45); qaPass('1x1', f11);
  let got = row();
  check(got && got[0] === 'PASS', `verify row: both placements cut from this final after it, kit qa PASS: PASS (${got && got[1]})`);
  fs.rmSync(path.join(reel, 'build', 'qa-1x1.json'));
  got = row();
  check(got && got[0] === 'WARN' && /1:1 qa-missing/.test(got[1]), 'verify row: a placement with no kit qa yet: WARN');
  qaPass('1x1', f11);
  const keep = fs.readFileSync(f11);
  fs.rmSync(f11);
  got = row();
  check(got && got[0] === 'WARN' && /1:1 missing/.test(got[1]), 'verify row: a declared placement with no file: WARN');
  fs.writeFileSync(f11, keep);
  const later = new Date(Date.now() + 5000);
  fs.utimesSync(final, later, later);
  got = row();
  check(got && got[0] === 'FAIL' && /older than the final/.test(got[1]), 'verify row: a placement older than the final: FAIL');
  const past = new Date(Date.now() - 60000);
  fs.utimesSync(final, past, past);
  write(path.join(reel, 'build', 'qa-4x5.json'), { sha256: sha(f45), result: 'FAIL' });
  got = row();
  check(got && got[0] === 'FAIL' && /qa-fail/.test(got[1]), 'verify row: kit qa FAILS a placement: FAIL');
  qaPass('4x5', f45);
  const v = pyEval(`import verify, kitcore as k
p = k.resolve_reel(${JSON.stringify(reel)}); vid = p / 'out' / 'ad.mp4'
x = verify.Verify(p, 'ad', vid, 'test', True, 'print', 'shots', True); x.sha = k.file_sha256(vid); x.placements()
y = verify.Verify(p, 'ad', vid, 'test', False, 'print', 'shots', True); y.sha = x.sha; y.placements()
print(json.dumps([x.rows, y.rows]))`);
  check(v && v[0].length === 1 && v[0][0].name === 'placements' && v[0][0].status === 'PASS' && v[1].length === 0, 'kit verify: the placements row on a final, none on a draft');
  write(path.join(reel, 'reel.json'), { style: 'print', name: 'ad' });
  got = row();
  const v2 = pyEval(`import verify, kitcore as k
p = k.resolve_reel(${JSON.stringify(reel)}); vid = p / 'out' / 'ad.mp4'
x = verify.Verify(p, 'ad', vid, 'test', True, 'print', 'shots', True); x.sha = k.file_sha256(vid); x.placements()
print(json.dumps(x.rows))`);
  check(got === null && v2 && v2.length === 0, 'default: a reel without "placements" gets no placements row');
}

/* ── kit resize ──────────────────────────────────────────────────────────────────────────────────────────────────────── */
{
  boxes([...inside, { t0: 1.1, t1: 1.9, x: 120, y: 1450, w: 800, h: 80, size: 80, label: 'Shop now', kind: 'caption' }]);
  r = py('resize.py', [reel, '--aspect', '1:1', '--json']);
  const j = JSON.parse(r.stdout);
  const cta = j.shots.find((s) => s.id === '02-cta'), hook = j.shots.find((s) => s.id === '01-hook');
  check(r.status === 1 && j.text_data && cta.status !== 'ok' && cta.captions.some((c) => /Shop now/.test(c.why) && /move it inside y 500\.\.1400/.test(c.why)), 'resize: the report judges the real text boxes, by shot, with the fix');
  check(cta.in_crop === 'cut' && same(cta.build_band, [1157, 1400]) && hook.in_crop === 'cut' && same(hook.build_band, [500, 796]), 'resize: the 9:16 top (250..700) and lower (1250..1620) zones are cut by the 1:1 crop; each gets its band inside y 500..1400');
  const md = fs.readFileSync(path.join(reel, 'resize-report.md'), 'utf8');
  check(/What the crop does, and what it does not/.test(md) && /native re-layout/.test(md) && !/What the engine cannot do yet/.test(md), 'resize: the report says what the crop does and that a native re-layout is future work');
  r = py('resize.py', [reel, '--aspect', '4:5', '--declare']);
  check(same(readJ(path.join(reel, 'reel.json')).placements, ['9:16', '4:5']) && /placements" is now/.test(out(r)), 'resize --declare writes reel.json "placements" (9:16 plus the aspect)');
  boxes(inside);
  fs.rmSync(path.join(reel, 'out', 'placements'), { recursive: true, force: true });
  r = py('resize.py', [reel, '--aspect', '4:5', '--render']);
  check(fs.existsSync(path.join(reel, 'out', 'placements', 'ad-4x5.mp4')) && /recorded in build\/placements\.json/.test(out(r)), 'resize --render cuts the 4:5 file from the final');
  r = py('resize.py', [reel, '--aspect', '3:4']);
  check(r.status === 2 && /--aspect must be/.test(out(r)), 'resize: an unknown aspect is refused');
}

/* ── kit export --placement: a wrong value stops before anything is exported ───────────────────────────────────────── */
{
  r = spawnSync('node', [path.join(TOOLS, 'kit.mjs'), 'export', reel, '--placement', '16:9'], { encoding: 'utf8', cwd: tmp });
  check(r.status === 1 && /not a feed placement/.test(out(r)) && sha(final) === finalSha, 'kit export --placement 16:9 is refused before the export');
}

fs.rmSync(tmp, { recursive: true, force: true });
console.log(failures ? `\n${failures} failing` : '\nplacements: all checks passed');
process.exit(failures ? 1 : 0);
