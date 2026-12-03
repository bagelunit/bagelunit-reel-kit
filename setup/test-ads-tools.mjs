#!/usr/bin/env node
// The paid-ad tools (studio/tools/variants.py, resize.py, localize.py), no network, no Blender, no ffmpeg, temp folders:
//  variants  (a) sibling folders a, b, c with reel.json variant_of / variant, the plans and brief copied, approvals.md and build/ not  (b) ONLY the opening sentence differs
//            (c) the ranking in variants.md, best hook first, with ladder rungs and the window words  (d) near-duplicate hooks warned  (e) a body that no longer follows its hook warned
//            (f) refused with no script, with one hook, and when a variant exists (nothing overwritten, nothing else written)  (g) --from-script-first-line  (h) a dated brand layout  (i) --json
//  resize    (a) the crop and text area of each aspect  (b) zones cut by the 4:5 and 1:1 crops, the middle one fits, 9:16 all fine, the band to build in  (c) nothing squeezed
//            (d) captions and text boxes judged by the shot on screen against the text area  (e) no plan and an unknown aspect refused  (f) resize-report.md says what the crop
//            does and does not  (g) --declare writes reel.json "placements" (the crop itself is in setup/test-placements.mjs)
//  localize  (a) prepare: sibling folders, language in reel.json, plans copied, no script.txt, the brief (numbered sentences, protected items, counts, cues, budget, glyphs, voice)
//            (b) check passes a good translation  (c) a changed number, a lost protected item, a wrong sentence count, an over-long text, an uncovered glyph, a missing cue,
//            a leftover English sentence and an em dash each FAIL (exit 1)  (d) never overwrites
//   node setup/test-ads-tools.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TOOLS = path.join(REPO, 'studio', 'tools');
const PY = process.platform === 'win32' ? 'python' : 'python3';
let failures = 0;
const ok = (m) => console.log('ok   ' + m);
const fail = (m) => { failures++; console.error('FAIL: ' + m); };
const check = (c, m) => (c ? ok(m) : fail(m));
const out = (r) => (r.stdout || '') + (r.stderr || '');
const py = (tool, args) => spawnSync(PY, [path.join(TOOLS, tool), ...args], { encoding: 'utf8', env: { ...process.env, BAGELUNIT_NO_TIPS: '1', PYTHONIOENCODING: 'utf-8' } });
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ads-'));
const write = (f, text) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, typeof text === 'string' ? text : JSON.stringify(text, null, 2)); };
const read = (f) => fs.readFileSync(f, 'utf8');
const lines = (f) => read(f).split('\n');

const SCRIPT = [
  '# A note the voice skips.',
  'Your sourdough goes flat for three simple reasons.',
  'Fix them and your first slice looks like it came from a bakery.',
  'Here are the three.',
  'One. A weak starter. If it does not double after a feed, the loaf will not rise.',
  'Two. Cold dough. Dough in a chilly kitchen rises slowly, so find the warmest spot.',
  'Three. Cutting too soon. A hot loaf is still setting inside.',
  'Check those three and your bread rises again.',
  'Save this for your next bake.', ''].join('\n');
const PLAN = { viewer: 'a home baker', promise: 'three checks', announced_count: 3,
  beats: [{ id: 1, role: 'hook', says: 'flat sourdough', visual: 'a flat loaf', cue: 'sourdough', words: 8 },
    { id: 2, role: 'item', says: 'a weak starter', visual: 'a jar', cue: 'starter', words: 15 },
    { id: 3, role: 'cta', says: 'save', visual: 'a save button', cue: 'Save', words: 5 }] };

function makeReel(dir, { script = SCRIPT, plan = true, vplan = true } = {}) {
  fs.mkdirSync(dir, { recursive: true });
  write(path.join(dir, 'reel.json'), { style: 'print', name: 'Sourdough ad', cta: { keyword: 'BAKE' }, brand: { name: 'BagelBake', handle: '@bagelbake' } });
  if (script !== null) write(path.join(dir, 'script.txt'), script);
  if (plan) write(path.join(dir, 'script-plan.json'), PLAN);
  write(path.join(dir, 'script-brief.md'), '# brief\nthe brief\n');
  if (vplan) write(path.join(dir, 'visual-plan.json'), { version: 1, style: 'print', shots: [{ id: '01-hook', zone: 'top' }] });
  write(path.join(dir, 'approvals.md'), 'Gate A (script) approved\n');
  write(path.join(dir, 'build', 'words.json'), '[]');
  return dir;
}

/* ── variants ─────────────────────────────────────────────────────────────────────────────────────────────────────── */
{
  const base = path.join(tmp, 'v', 'reels'), reel = makeReel(path.join(base, 'ad'));
  const hooks = path.join(tmp, 'v', 'hooks.txt');
  write(hooks, ['# three openings', '1. Avoid these 3 sourdough mistakes if you want your first perfect loaf in 10 days.', '- Your sourdough goes flat, and nobody tells you the real reason.', 'Here is some bread advice.', ''].join('\n'));
  let r = py('variants.py', [reel, '--hooks', hooks]);
  check(r.status === 0 || r.status === 1, `variants runs (exit ${r.status})`);
  const dirs = ['ad-a', 'ad-b', 'ad-c'].map((d) => path.join(base, d));
  check(dirs.every((d) => fs.existsSync(path.join(d, 'script.txt'))), 'variants (a) sibling reels ad-a, ad-b and ad-c next to the reel');
  const cfgs = dirs.map((d) => JSON.parse(read(path.join(d, 'reel.json'))));
  check(cfgs.every((c, i) => c.variant_of === 'ad' && c.variant === 'abc'[i] && c.style === 'print' && c.cta.keyword === 'BAKE'), 'variants (a) reel.json records variant_of and variant and keeps the rest');
  check(dirs.every((d) => ['script-plan.json', 'script-brief.md', 'visual-plan.json'].every((n) => fs.existsSync(path.join(d, n)))), 'variants (a) the plans and the brief are copied');
  check(dirs.every((d) => !fs.existsSync(path.join(d, 'approvals.md')) && !fs.existsSync(path.join(d, 'build', 'words.json')) && !fs.existsSync(path.join(d, 'out'))), 'variants (a) approvals.md and the voice are not copied, nothing is rendered');
  const orig = lines(path.join(reel, 'script.txt'));
  const a = lines(path.join(dirs[0], 'script.txt'));
  check(a[0] === orig[0] && a[1].startsWith('Avoid these 3 sourdough mistakes') && a.length === orig.length, 'variants (b) the opening line is the hook and the note line stays');
  check(a.slice(2).join('\n') === orig.slice(2).join('\n') && lines(path.join(dirs[2], 'script.txt')).slice(2).join('\n') === orig.slice(2).join('\n'), 'variants (b) every other line is identical in every variant');
  const md = read(path.join(reel, 'variants.md'));
  const row = (t) => md.split('\n').findIndex((l) => l.startsWith('| ') && l.includes(t));
  check(row('Avoid these 3 sourdough mistakes') > 0 && row('Avoid these 3 sourdough mistakes') < row('Here is some bread advice.'), 'variants (c) the ranking puts the richer hook first');
  check(/ladder/.test(md) && /steps\+problem\+(outcome\+)?time/.test(md) && /first sentence/.test(md) && /\d+ words, [\d.]+ s/.test(md), 'variants (c) the ranking lists the ladder rungs and the window words');
  check(/What sets each one apart/.test(md) && /its own words/.test(md), 'variants (c) it says how each differs from the others');
  check(/kit gate .*record --gate A/.test(md) && /voice\.py/.test(md) && !fs.existsSync(path.join(dirs[0], 'build', 'voice.mp3')), 'variants prints the next commands and spends nothing');
  r = py('variants.py', [reel, '--hooks', hooks]);
  check(r.status === 2 && /already exists/.test(out(r)) && fs.readdirSync(base).sort().join() === 'ad,ad-a,ad-b,ad-c', 'variants (f) never overwrites an existing variant and writes nothing else');
  check(read(path.join(dirs[0], 'script.txt')) === a.join('\n'), 'variants (f) the existing variant is untouched');
}
{ // near duplicates and a body that no longer follows the hook
  const base = path.join(tmp, 'v2', 'reels'), reel = makeReel(path.join(base, 'ad'));
  const hooks = path.join(tmp, 'v2', 'hooks.txt');
  write(hooks, ['Avoid these 5 sourdough mistakes in 10 days.', 'Avoid these 5 sourdough mistakes in 10 days!', 'Why is your bread flat?', ''].join('\n'));
  const r = py('variants.py', [reel, '--hooks', hooks, '--json']);
  let j = null;
  try { j = JSON.parse(r.stdout); } catch { fail('variants (i) --json prints json: ' + out(r).slice(0, 200)); }
  if (j) {
    check(j.variants.length === 3 && j.report.endsWith('variants.md'), 'variants (i) --json lists the variants and the report');
    check(j.warnings.some((w) => /near duplicates/.test(w) && /A and B/.test(w)), 'variants (d) two near-identical hooks are warned about');
    const aw = j.variants.find((v) => v.variant === 'a').body_warnings.join(' ');
    check(/promises 5/.test(aw) && /numbers 3/.test(aw), 'variants (e) a hook promising 5 over a body that numbers 3 is warned about');
    check(/claims "10"/.test(aw), 'variants (e) a number in the hook that the body never says is warned about');
    check(j.variants.find((v) => v.variant === 'c').body_warnings.length === 0, 'variants (e) a hook with no promise has no body warning');
  }
}
{ // refusals
  const base = path.join(tmp, 'v3', 'reels'), noScript = makeReel(path.join(base, 'noscript'), { script: null });
  const hooks = path.join(tmp, 'v3', 'hooks.txt');
  write(hooks, 'One hook only.\n');
  let r = py('variants.py', [noScript, '--hooks', hooks]);
  check(r.status === 2 && /no script\.txt/.test(out(r)) && fs.readdirSync(base).join() === 'noscript', 'variants (f) refuses a reel with no script and writes nothing');
  const reel = makeReel(path.join(base, 'ad'));
  r = py('variants.py', [reel, '--hooks', hooks]);
  check(r.status === 2 && /2 to 5/.test(out(r)) && !fs.existsSync(path.join(base, 'ad-a')), 'variants (f) refuses a single hook');
  write(path.join(base, 'ad', 'script.txt'), '# only a note\n');
  r = py('variants.py', [reel, '--hooks', hooks]);
  check(r.status === 2, 'variants (f) refuses a script with only notes');
}
{ // the script's own opening as variant A; a two sentence opening; a dated brand layout
  const brand = path.join(tmp, 'brand');
  write(path.join(brand, 'brand', 'brand.json'), { name: 'BagelBake' });
  const reel = makeReel(path.join(brand, 'reels', '2026', '12 December', 'December 2', 'ad'));
  const hooks = path.join(tmp, 'h4.txt');
  write(hooks, 'Stop wasting flour on flat loaves, you can fix it today.\nWhy does your loaf never rise?\n');
  const r = py('variants.py', [reel, '--hooks', hooks, '--from-script-first-line']);
  const day = path.dirname(reel);
  check(['ad-a', 'ad-b', 'ad-c'].every((d) => fs.existsSync(path.join(day, d, 'script.txt'))), 'variants (h) a dated brand layout: the variants sit in the same date folder' + (r.status > 1 ? ' ' + out(r).slice(-200) : ''));
  check(read(path.join(day, 'ad-a', 'script.txt')) === read(path.join(reel, 'script.txt')), 'variants (g) --from-script-first-line: variant A is the original script');
  const rr = py('variants.py', [reel, '--hooks', hooks, '--opening', '2']);
  check(rr.status === 2, 'variants (f) variants of a reel that already has them are refused in a dated layout too');
  const reel2 = makeReel(path.join(brand, 'reels', 'two'));
  const rt = py('variants.py', [reel2, '--hooks', hooks, '--opening', '2']);
  const t = lines(path.join(brand, 'reels', 'two-a', 'script.txt'));
  check(t[1] === 'Stop wasting flour on flat loaves, you can fix it today.' && t[2] === 'Here are the three.', 'variants --opening 2 replaces two opening sentences and keeps the rest' + (t.length < 3 ? ' ' + out(rt).slice(-200) : ''));
}

/* ── resize ───────────────────────────────────────────────────────────────────────────────────────────────────────── */
{
  const reel = path.join(tmp, 'rs', 'reels', 'ad');
  write(path.join(reel, 'reel.json'), { style: 'print' });
  write(path.join(reel, 'visual-plan.json'), { version: 1, style: 'print', shots: [
    { id: '01-hook', hero: 'a flat loaf', zone: 'top', t0: 0, t1: 3 },
    { id: '02-proof', hero: 'a chart', zone: 'middle', t0: 3, t1: 6 },
    { id: '03-cta', hero: 'the button', zone: 'lower', t0: 6, t1: 9 },
    { id: '04-end', hero: 'the product', zone: 'full', t0: 9, t1: 12 }] });
  const rs = (aspect, extra = []) => { const r = py('resize.py', [reel, '--aspect', aspect, '--json', ...extra]); try { return { r, j: JSON.parse(r.stdout) }; } catch { fail(`resize ${aspect} gave no json: ${out(r).slice(0, 200)}`); return { r, j: null }; } };
  const area = (a) => { const { j } = rs(a); return j && [j.frame.join('x'), j.safe_area.x0, j.safe_area.x1, j.safe_area.y0, j.safe_area.y1, j.crop.y].join(' '); };
  check(area('9:16') === '1080x1920 60 960 250 1620 0', 'resize (a) 9:16 is 1080x1920 with the safe area x 60..960, y 250..1620');
  check(area('4:5') === '1080x1350 60 1020 60 1290 285', 'resize (a) 4:5 is the middle 1080x1350 (from y 285) with 60 px text margins');
  check(area('1:1') === '1080x1080 60 1020 80 980 420', 'resize (a) 1:1 is the middle 1080x1080 (from y 420) with 80 px top and 100 px bottom text margins');
  const n916 = rs('9:16');
  check(n916.j && n916.r.status === 0 && n916.j.summary.ok === 4, 'resize (b) every zone fits 9:16 as drawn (exit 0)');
  const n45 = rs('4:5');
  const st = (j, id) => j.shots.find((s) => s.id === id).status;
  check(n45.j && n45.r.status === 1 && st(n45.j, '02-proof') === 'ok' && st(n45.j, '01-hook') === 'move' && st(n45.j, '03-cta') === 'move' && st(n45.j, '04-end') === 'move', 'resize (b) the middle zone fits the 4:5 crop, the top, lower and full zones are cut by it, exit 1');
  const band = n45.j.shots.find((s) => s.id === '03-cta').build_band;
  check(band[0] >= 345 && band[1] <= 1575 && band[0] < band[1], `resize (b) the band to build the lower zone in sits inside the 4:5 text area (${band})`);
  const n11 = rs('1:1');
  check(st(n11.j, '02-proof') === 'ok' && st(n11.j, '03-cta') === 'move' && n11.j.shots.find((s) => s.id === '01-hook').build_band[0] === 500, 'resize (b) the same on 1:1, built inside y 500..1400');
  check(n45.j.vertical_scale === undefined && /Nothing is squeezed: text keeps its size/.test(read(path.join(reel, 'resize-report.md'))), 'resize (c) a crop squeezes nothing: no scale, text keeps its size');
  // text boxes: judged by the shot on screen, against the placement's text area
  write(path.join(reel, 'build', 'text_boxes.json'), { source: 'test', seconds: 12, boxes: [
    { t0: 0.5, t1: 2.5, x: 100, y: 300, w: 800, h: 70, size: 66, label: 'Flat bread again?', kind: null },
    { t0: 3.5, t1: 5.5, x: 100, y: 800, w: 800, h: 60, size: 56, label: 'Small headline', kind: null },
    { t0: 6.5, t1: 8.5, x: 100, y: 1400, w: 800, h: 60, size: 80, label: 'Shop now', kind: 'caption' },
    { t0: 6.5, t1: 8.5, x: 100, y: 1510, w: 800, h: 50, size: 50, label: 'Footer', kind: 'caption' },
    { t0: 0.5, t1: 2.5, x: 100, y: 500, w: 900, h: 60, size: 60, label: 'Too wide', kind: null }] });
  const t45 = rs('4:5').j, t916 = rs('9:16').j, t11 = rs('1:1').j;
  const shot = (j, id) => j.shots.find((s) => s.id === id);
  check(t45.text_data && shot(t45, '01-hook').texts.length === 1 && shot(t45, '03-cta').captions.length === 0 && shot(t11, '03-cta').captions.length === 2, 'resize (d) text boxes and captions are assigned to the shot on screen');
  check(shot(t45, '01-hook').texts.some((t) => /Flat bread again/.test(t.why) && /top or bottom margin/.test(t.why) && /move it inside y 345\.\.1575/.test(t.why)), 'resize (d) a text in the 4:5 top margin is reported with the band to move it into');
  check(!shot(t45, '02-proof').problems.length && !shot(t11, '02-proof').problems.length, 'resize (d) a text inside the text area is fine (no size rule: nothing is squeezed)');
  check(shot(t11, '03-cta').captions.some((c) => /Footer/.test(c.why) && c.level === 'outside') && shot(t11, '03-cta').status === 'outside', 'resize (d) a caption below the 1:1 crop is lost: outside');
  check(shot(t916, '01-hook').texts.some((t) => /Too wide/.test(t.why) && /side margin/.test(t.why)) && !shot(t45, '01-hook').texts.some((t) => /Too wide/.test(t.why)), 'resize (d) text past x 960 is reported on 9:16 (the button rail) but fits a feed crop (x 60..1020)');
  const md = read(path.join(reel, 'resize-report.md'));
  check(/Resize check/.test(md) && /What the crop does/.test(md), 'resize the 1:1 report has the crop section');
  rs('9:16');
  check(/What the crop does/.test(read(path.join(reel, 'resize-report.md'))) === false, 'resize 9:16 report has no crop section (nothing to cut)');
  rs('4:5');
  const md45 = read(path.join(reel, 'resize-report.md'));
  check(/native re-layout/.test(md45) && /future work/.test(md45) && /session\.mjs/.test(md45) && /scenes\.mjs/.test(md45) && /kit export <reel> --placement 4:5/.test(md45), 'resize (f) the report says what the crop does, and that a native re-layout per placement is future work, file by file');
  write(path.join(reel, 'reel.json'), { style: 'print', size: '4:5' });
  rs('4:5');
  check(/"size": "4:5", which is ignored/.test(read(path.join(reel, 'resize-report.md'))), 'resize (f) a reel.json "size" is reported as ignored by the engine');
  rs('4:5', ['--declare']);
  check(JSON.stringify(JSON.parse(read(path.join(reel, 'reel.json'))).placements) === '["9:16","4:5"]', 'resize (g) --declare writes reel.json "placements" (9:16 plus the aspect)');
  let r = py('resize.py', [reel, '--aspect', '3:4']);
  check(r.status === 2 && /--aspect must be/.test(out(r)), 'resize (e) an unknown aspect is refused');
  const bare = path.join(tmp, 'rs', 'reels', 'bare');
  write(path.join(bare, 'reel.json'), { style: 'print' });
  r = py('resize.py', [bare, '--aspect', '4:5']);
  check(r.status === 2 && /visual-plan\.json/.test(out(r)) && !fs.existsSync(path.join(bare, 'resize-report.md')), 'resize (e) a reel with no visual plan is refused and writes no report');
}

/* ── localize ─────────────────────────────────────────────────────────────────────────────────────────────────────── */
const SRC = [
  '# note, not spoken',
  'Stop losing 10,000 views a month on Instagram, @bagelbake.',
  'Here are three mistakes to avoid.',
  'One. A weak starter from BagelBake.',
  'Two. Cold dough at 30% hydration.',
  'Three. Cutting too soon.',
  'Comment BAKE and I will send the guide to bagelbake.com/start.', ''].join('\n');
const ES = [
  '# nota',
  'Deja de perder 10.000 vistas al mes en Instagram, @bagelbake.',
  'Aqui tienes tres errores que evitar.',
  'Uno. Un iniciador debil de BagelBake.',
  'Dos. Masa fria al 30% de hidratacion.',
  'Tres. Cortar demasiado pronto.',
  'Comenta BAKE y te envio la guia a bagelbake.com/start.', ''].join('\n');
const ESPLAN = { beats: [{ id: 1, role: 'hook', cue: 'vistas' }, { id: 2, role: 'item', cue: ['iniciador', 'masa'] }, { id: 3, role: 'cta', cue: 'BAKE' }] };
{
  const base = path.join(tmp, 'l', 'reels'), reel = path.join(base, 'ad');
  write(path.join(reel, 'reel.json'), { style: 'print', cta: { keyword: 'BAKE' }, brand: { name: 'BagelBake', handle: '@bagelbake' }, product: 'Starter Kit' });
  write(path.join(reel, 'script.txt'), SRC);
  write(path.join(reel, 'script-plan.json'), { beats: [{ id: 1, role: 'hook', cue: 'views' }, { id: 2, role: 'item', cue: ['starter', 'dough'] }, { id: 3, role: 'cta', cue: 'BAKE' }] });
  write(path.join(reel, 'visual-plan.json'), { version: 1, style: 'print', shots: [{ id: '01-hook' }, { id: '02-item' }] });
  write(path.join(reel, 'build', 'words.json'), JSON.stringify(Array.from({ length: 5 }, (_, i) => ({ w: 'w' + i, s: i * 2.4, e: (i + 1) * 2.4 }))));
  const noScript = path.join(base, 'empty');
  write(path.join(noScript, 'reel.json'), { style: 'print' });
  let r = py('localize.py', ['prepare', noScript, '--to', 'es']);
  check(r.status === 2 && /nothing to translate/.test(out(r)), 'localize prepare refuses a reel with no script');
  r = py('localize.py', ['prepare', reel, '--to', 'es,ja']);
  check(r.status === 0, 'localize prepare runs' + (r.status ? ' ' + out(r).slice(-300) : ''));
  const es = path.join(base, 'ad-es'), ja = path.join(base, 'ad-ja');
  const cfg = JSON.parse(read(path.join(es, 'reel.json')));
  check(cfg.language === 'es' && cfg.localized_from === 'ad' && cfg.cta.keyword === 'BAKE' && JSON.parse(read(path.join(ja, 'reel.json'))).language === 'ja', 'localize (a) sibling reels carry reel.json with their language');
  check(JSON.parse(read(path.join(es, 'visual-plan.json'))).shots[1].id === '02-item' && JSON.parse(read(path.join(es, 'script-plan.json'))).beats.length === 3, 'localize (a) the plans are copied with the same shot ids');
  check(!fs.existsSync(path.join(es, 'script.txt')) && !fs.existsSync(path.join(es, 'build')), 'localize (a) no script.txt is written (the translation is Claude\'s) and no voice is copied');
  const brief = read(path.join(es, 'translation-brief.md'));
  check(/The 9 sentences/.test(brief) && /^1\. Stop losing 10,000 views/m.test(brief) && /^9\. Comment BAKE/m.test(brief), 'localize (a) the brief numbers every sentence');
  check(/\| cta keyword \| `BAKE`/.test(brief) && /\| brand name \| `BagelBake`/.test(brief) && /\| handle \| `@bagelbake`/.test(brief) && /bagelbake\.com\/start/.test(brief), 'localize (a) the protected items: keyword, brand, handle, URL');
  check(!/Starter Kit/.test(brief), 'localize (a) a product name the script never says is not forced into the brief');
  check(/10,000/.test(brief) && /30%/.test(brief) && /Sentences: 9/.test(brief) && /Beats in script-plan\.json: 3/.test(brief), 'localize (a) the numbers, the sentence count and the beat count');
  check(/Cue words, per beat/.test(brief) && /\| 2 \| item \| starter, dough \| 4, 6 \|/.test(brief) && /REALLY spoken/.test(brief), 'localize (a) the cue words per beat, with where each is spoken, and the rule that they must be said');
  check(/budget is 15(\.0)? s/.test(brief) && /25 percent/.test(brief), 'localize (a) the length budget is the source seconds plus 25 percent');
  check(/Latin alphabet/.test(brief) && /voice must speak Spanish/.test(brief) && /voicebank\.py search/.test(brief) && /language code sent is "es"/.test(brief), 'localize (a) the glyph coverage and the voice note');
  check(/NotoSansCJKjp/.test(read(path.join(ja, 'translation-brief.md'))), 'localize (a) a Japanese brief names the CJK font it needs');
  r = py('localize.py', ['prepare', reel, '--to', 'es']);
  check(r.status === 2 && /already exists/.test(out(r)), 'localize (d) never overwrites an existing translation');
  r = py('localize.py', ['prepare', reel, '--to', 'fr,xx!']);
  check(r.status === 2 && !fs.existsSync(path.join(base, 'ad-fr')), 'localize prepare refuses a bad language code before writing anything');

  // check
  const target = (text, plan = ESPLAN) => { write(path.join(es, 'script.txt'), text); write(path.join(es, 'script-plan.json'), plan); };
  const chk = (extra = []) => { const r = py('localize.py', ['check', es, '--from', 'ad', '--json', ...extra]); try { return { r, j: JSON.parse(r.stdout) }; } catch { fail('localize check gave no json: ' + out(r).slice(0, 300)); return { r, j: { rules: [] } }; } };
  const level = (c, rule) => c.j.rules.filter((x) => x.rule === rule).map((x) => x.level).join();
  target(ES);
  let c = chk();
  check(c.r.status === 0 && c.j.fails === 0 && ['sentences', 'numbers', 'protected', 'cues', 'length', 'glyphs', 'leftover', 'em dashes'].every((k) => level(c, k) === 'PASS'), 'localize (b) a good translation passes every rule (exit 0)' + (c.r.status ? ' ' + JSON.stringify(c.j.rules.filter((x) => x.level !== 'PASS')) : ''));
  check(chk(['--lang', 'es']).r.status === 0, 'localize check takes --lang');
  target(ES.replace('10.000', '1.000'));
  c = chk();
  check(c.r.status === 1 && level(c, 'numbers') === 'FAIL' && /10,000/.test(c.j.rules.find((x) => x.rule === 'numbers').detail), 'localize (c) a changed number FAILs and names it');
  target(ES.replace('10.000', '10000'));
  check(level(chk(), 'numbers') === 'PASS', 'localize (c) the same number written another way still passes');
  target(ES.replace('Cinco', 'x').replace('Tres. Cortar', 'Cortar'));
  c = chk();
  check(c.r.status === 1 && level(c, 'sentences') === 'FAIL', 'localize (c) a different sentence count FAILs');
  target(ES.replace('bagelbake.com/start', 'bagelbake.es/inicio'));
  c = chk();
  check(c.r.status === 1 && level(c, 'protected') === 'FAIL' && /bagelbake\.com\/start/.test(c.j.rules.find((x) => x.rule === 'protected').detail), 'localize (c) a changed URL FAILs as a lost protected item');
  target(ES.replace('Comenta BAKE', 'Comenta RECETA'));
  check(level(chk(), 'protected') === 'FAIL', 'localize (c) a translated call-to-action keyword FAILs');
  target(ES.replace('@bagelbake', '@panaderia'));
  check(level(chk(), 'protected') === 'FAIL', 'localize (c) a changed @handle FAILs');
  target(ES.replace('Masa fria', 'Masa muy fria que se queda quieta'), ESPLAN);
  check(level(chk(), 'cues') === 'PASS', 'localize (c) cue words still spoken pass');
  target(ES, { beats: [{ id: 1, role: 'hook', cue: 'views' }, { id: 2, role: 'item', cue: ['iniciador', 'masa'] }, { id: 3, role: 'cta', cue: 'BAKE' }] });
  c = chk();
  check(c.r.status === 1 && level(c, 'cues') === 'FAIL' && /views/.test(c.j.rules.find((x) => x.rule === 'cues').detail), 'localize (c) a cue word that is not spoken in the new script FAILs');
  target(ES, { beats: ESPLAN.beats.slice(0, 2) });
  check(level(chk(), 'beats') === 'FAIL', 'localize (c) a different number of beats FAILs');
  target(ES.replace('Aqui tienes tres errores que evitar.', 'Aqui tienes tres errores que evitar y todavia mas errores que de verdad conviene evitar siempre en tu cocina cada dia del ano para tener pan perfecto y crujiente.') + 'Esta frase extra es larguisima y no existe en el original pero alarga mucho el texto total del anuncio para probar la regla del tiempo.\n');
  c = chk();
  check(level(c, 'length') === 'FAIL' && /ratio/.test(c.j.rules.find((x) => x.rule === 'length').detail), 'localize (c) a translation far over the length budget FAILs');
  target(ES.replace('Deja de perder', 'ཀཁག perder'));
  c = chk();
  check(level(c, 'glyphs') === 'FAIL', 'localize (c) characters no font covers FAIL');
  target(ES);
  c = chk(['--lang', 'ja']);
  check(c.r.status === 1 && c.j.rules.some((x) => x.rule === 'glyphs' && x.level === 'FAIL' && /japanese script/.test(x.detail)), 'localize (c) a Japanese reel written in Latin letters FAILs the glyph rule');
  target(ES.replace('Deja de perder 10.000 vistas al mes en Instagram', 'Stop losing 10.000 vistas a month on the Instagram and the business, you can have your guide'));
  c = chk();
  check(['leftover'].every((k) => level(c, k) !== 'PASS'), 'localize (c) a sentence still in English is reported');
  target(ES.replace('Aqui tienes tres errores que evitar.', 'Here are three mistakes to avoid.'));
  c = chk();
  check(c.r.status === 1 && level(c, 'leftover') === 'FAIL' && /word for word/.test(c.j.rules.find((x) => x.rule === 'leftover').detail), 'localize (c) a source sentence left untranslated FAILs');
  target(ES.replace('Tres. Cortar demasiado pronto.', 'Tres ' + String.fromCharCode(0x2014) + ' cortar demasiado pronto.'));
  c = chk();
  check(c.r.status === 1 && level(c, 'em dashes') === 'FAIL', 'localize (c) an em dash FAILs');
  fs.rmSync(path.join(es, 'script.txt'));
  c = chk();
  check(c.r.status === 1 && level(c, 'script') === 'FAIL', 'localize check with no translation yet FAILs');
  const plain = py('localize.py', ['check', es, '--from', 'ad']);
  check(/PASS|WARN|FAIL/.test(out(plain)) && /FAIL: 1 fail/.test(out(plain)), 'localize check prints PASS, WARN or FAIL per rule and a total');
  const dated = py('localize.py', ['check', es]);
  check(dated.status === 1 && !/which reel is the source/.test(out(dated)), 'localize check finds the source from reel.json localized_from when --from is left out');
}

fs.rmSync(tmp, { recursive: true, force: true });
if (failures) { console.error(`\n${failures} check(s) failed`); process.exit(1); }
console.log('\nads tools: all checks passed');
