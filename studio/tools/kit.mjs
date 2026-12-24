#!/usr/bin/env node
// kit.mjs · the one command for making a reel. `node tools/kit.mjs` alone prints the verbs (from the COMMANDS table below).
// What a style's page has to publish is in tools/session.mjs and styles/STYLE-RULES.md. Renders queue: one at a time per machine.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { serve, SKILL } from './server.mjs';
import { exclusive, openReel } from './session.mjs';
import * as folders from './folders.mjs';
const { findBrand } = folders;
import * as scenes from './scenes.mjs';
import * as ontext from './ontext.mjs';
import * as licensed from './licensed.mjs';
import { applyBrandCta } from './ctafill.mjs';
import * as suggest from './suggest.mjs';
import * as connectors from './connectors.mjs';
import { printTip } from './tips.mjs';

import * as styleLib from './styles.mjs';
import { animatic as animaticRun } from './animatic.mjs';
import * as aspects from './aspects.mjs';

// one list of styles: print, depth, talking (hand-written shot code) and the template styles (a scenes.json) are all styles in styles/
const STYLES = styleLib.ids(), SCENE_STYLES = STYLES.filter((id) => styleLib.kindOf(id) === 'scenes');
const isScene = (reel) => SCENE_STYLES.includes(reel.cfg.style);
const styleList = () => `${STYLES.join(', ')} (kit styles lists them with what each is for)`;
// a brand's own styles (brand/styles/<id>/style.json, tools/stylebook.py): the kit's styles are a starting set, not a limit
function brandWith(dir) {                            // the brand folder a path is in, or is (holds brand/brand.json)
  for (let d = path.resolve(dir); ; d = path.dirname(d)) {
    if (fs.existsSync(path.join(d, 'brand', 'brand.json'))) return d;
    if (path.dirname(d) === d) return null;
  }
}
function ownStyles(brand) {
  const root = brand ? path.join(brand, 'brand', 'styles') : null;
  if (!root || !fs.existsSync(root)) return [];
  return fs.readdirSync(root).sort().map((id) => ({ id, ...(readJSON(path.join(root, id, 'style.json'), null) || {}) })).filter((s) => s.base);
}
const PY = os.platform() === 'win32' ? 'python' : 'python3';
const NUMBER = /^-?\d+(\.\d+)?$/;

/* ── the command line: verb, reel folder, then --flags (a flag takes the next word as its value unless that is a flag too) ── */
const argv = process.argv.slice(2), verb = argv[0], hasTarget = argv[1] !== undefined && !argv[1].startsWith('--');
const target = hasTarget ? argv[1] : undefined, rest = argv.slice(hasTarget ? 2 : 1);   // `kit organize --apply` has flags and no folder
const flags = {}, loose = [];
for (let i = 0; i < rest.length; i++) {
  if (!rest[i].startsWith('--')) { loose.push(rest[i]); continue; }
  const next = rest[i + 1], takesValue = next !== undefined && !next.startsWith('--');
  flags[rest[i].slice(2)] = takesValue ? next : true;
  if (takesValue) i++;
}
const text = (name) => (typeof flags[name] === 'string' ? flags[name] : null);
const num = (name, fallback) => (name in flags ? Number(flags[name]) : fallback);

const die = (message) => { console.error(`kit: ${message}`); process.exit(1); };
const readJSON = (file, fallback) => { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return fallback; } };
const rel = (reel, file) => path.relative(reel.dir, file);

function ffmpeg(args) {
  if (spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args], { stdio: 'inherit' }).status !== 0) die(`ffmpeg failed: ${args.join(' ').slice(0, 300)}`);
}
function runPython(tool, args, required = false) {
  const status = spawnSync(PY, [path.join(SKILL, 'tools', tool), ...args], { stdio: 'inherit', env: { ...process.env, PYTHONIOENCODING: 'utf-8' } }).status;
  if (required && status !== 0) die(`${tool} failed`);
  process.exitCode = status ?? 1;
}

// the reel in <dir>: its folder, its reel.json and its name; stops with a plain-words reason when it isn't one
function reelAt(dir) {
  if (!dir) die('which reel? give its folder');
  const full = folders.resolveReelArg(dir), cfg = readJSON(path.join(full, 'reel.json'));   // a folder, reels/<slug> or the slug, flat or dated
  if (!cfg) die(`${full} has no reel.json, so it isn't a reel yet. Start one: node tools/kit.mjs start ${dir} --style print`);
  if (!STYLES.includes(cfg.style)) die(`reel.json asks for style "${cfg.style}", but the kit has: ${styleList()}`);
  return { dir: full, cfg, name: cfg.name || path.basename(full) };
}

// the saved look (host, theme, brand) from ~/.config/bagelunit-reels/config.json, laid over a new reel's reel.json
function applySavedLook(reel, style) {
  const cfgDir = [path.join(os.homedir(), '.config', 'bagelunit-reels'), path.join(os.homedir(), '.config', 'susanoo-reels')]   // second = migration fallback
    .find((d) => fs.existsSync(d)) || path.join(os.homedir(), '.config', 'bagelunit-reels');
  const saved = readJSON(path.join(cfgDir, 'config.json'), {});
  const host = saved.host ?? saved.presenter;
  if (host !== undefined && ('host' in reel || 'presenter' in reel || style === 'print')) reel['host' in reel ? 'host' : 'presenter'] = host;
  if (saved.theme && (style === 'print' || style === 'talking'))
    reel.theme = typeof saved.theme === 'string' ? saved.theme : { ...(typeof reel.theme === 'string' ? { preset: reel.theme } : reel.theme || {}), ...saved.theme };
  if (saved.brand && !reel.brand?.handle) reel.brand = { ...reel.brand, ...saved.brand };
  return reel;
}

// the brand folder a reel folder sits in: the nearest folder above it holding brand/brand.json and .kit-version
function brandFolderOf(dir) {
  for (let d = path.dirname(dir); ; d = path.dirname(d)) {
    if (fs.existsSync(path.join(d, 'brand', 'brand.json')) && fs.existsSync(path.join(d, '.kit-version'))) return d;
    if (path.dirname(d) === d) return null;
  }
}

// the brand's own settings, laid over a new reel's reel.json after the saved look, so each brand folder keeps its own handle,
// colours, voice and host even when the computer-wide ~/.config/bagelunit-reels/config.json belongs to another brand (that file
// stays the fallback for anything brand.json leaves empty). Returns the notes to print.
function applyBrandLook(reel, style, home, dir) {
  const notes = [];
  const brand = home ? readJSON(path.join(home, 'brand', 'brand.json'), null) : null;
  if (!brand || typeof brand !== 'object') return notes;
  const s = (v) => (typeof v === 'string' ? v.trim() : '');
  if (s(brand.handle)) reel.brand = { ...(reel.brand || {}), handle: s(brand.handle) };
  const c = brand.colors || {};
  if ('theme' in reel && (s(c.theme) || s(c.accent) || s(c.background) || s(c.ink))) {
    const now = typeof reel.theme === 'string' ? { preset: reel.theme } : { ...(reel.theme || {}) };
    reel.theme = { ...now, preset: s(c.theme) || now.preset || 'studio', ...(s(c.accent) ? { accent: s(c.accent) } : {}),
      ...(s(c.background) ? { paper: s(c.background) } : {}), ...(s(c.ink) ? { ink: s(c.ink) } : {}) };
  }
  const v = brand.voice || {};
  const voice = { ...(reel.voice || {}) };
  if (s(v.voice_id)) voice.voice_id = s(v.voice_id);
  if (s(v.voice_name)) voice.voice_name = s(v.voice_name);
  // brand.json voice.style is the owner's words for how the voice sounds; reel.json voice.style is ElevenLabs' style number.
  // A number is passed on as the setting, words are kept as a note and never sent as the setting.
  if (typeof v.style === 'number') voice.style = v.style;
  else if (s(v.style)) voice.description = s(v.style);
  if (Object.keys(voice).length) reel.voice = voice;
  notes.push(...applyBrandCta(reel, brand));     // the brand's tested comment keyword and short line, for the closing scene and the script check
  const h = brand.host || {};
  if ((style === 'print' || style === 'depth') && h.type === 'none' && h.enabled !== true) { reel.presenter = false; notes.push('brand.json host.type is none: the presenter is off'); }
  if (style === 'print') {
    if (h.type === 'stickers' && s(h.poses_dir)) {
      const posesDir = path.isAbsolute(s(h.poses_dir)) ? s(h.poses_dir) : path.resolve(home, s(h.poses_dir).replace(/^~(?=$|[\\/])/, os.homedir()));
      const linked = linkHost(dir, posesDir, reel);
      notes.push(linked.ok ? `the brand's sticker host is linked (${linked.poses} poses); cue them in reel.json, then kit host ${dir} --check`
        : `the brand's sticker host is not linked: ${linked.why} (make it with /sticker-host, then kit host ${dir})`);
    }
  }
  return notes;
}

/* ── verbs ──────────────────────────────────────────────────────────────────────────────────────────────────────────── */
// kit start without --style but with --topic "what the reel is about": the kit picks the style (tools/stylepick.py): the best fit for the topic, the
// brand and the format. The choice and its reason are printed; --style always wins.
function pickStyleFor(topic, dirHint) {
  const brand = folders.findBrand(path.dirname(path.resolve(dirHint || '.')));
  const args = [path.join(SKILL, 'tools', 'stylepick.py'), '--topic', topic, '--json', ...(brand ? ['--brand', brand] : [])];
  const r = spawnSync(process.platform === 'win32' ? 'python' : 'python3', args, { encoding: 'utf8' });
  try {
    const j = JSON.parse(r.stdout);
    const top = j.picks && j.picks[0];
    if (!top) return null;
    console.log(`style: ${top.id} (${j.confidence.split(' ')[0].toLowerCase()}): ${top.reasons[0] || top.best_for}` + (j.picks[1] && j.confidence !== 'CLEAR' ? `; runner-up ${j.picks[1].id}` : '') + `. Change it with --style <id> (kit pick shows the others).`);
    return top.id;
  } catch { return null; }
}
function start() {
  const style = text('style') ?? (text('topic') ? pickStyleFor(text('topic'), target) : null) ?? 'print';
  if (!target) die('usage: kit start <dir> --style <style>');
  // a style of the brand's own (kit style list) starts the reel with that look already decided
  const own = STYLES.includes(style) ? null : ownStyles(brandWith(target)).find((s) => s.id === style);
  if (!STYLES.includes(style) && !own) die(`--style takes one of the kit's styles: ${styleList()}, or one of this brand's own (kit style list; make one with /style-maker)`);
  let dir = path.resolve(target);
  // a reel named reels/<slug> goes where the brand's layout says (brand.json "reels": {"layout": "dated"} files it under its post
  // date: reels/2026/11 November/November 12/<slug>); a reel already filed somewhere under reels/ is carried on there
  const brand0 = folders.findBrand(path.dirname(dir));
  if (brand0 && path.dirname(dir) === path.join(brand0, 'reels')) {
    const slug = path.basename(dir), there = folders.findReel(brand0, slug);
    if (there) dir = there;
    else if (folders.layoutOf(brand0) === 'dated') {
      const p2 = (n) => String(n).padStart(2, '0'), t = new Date();
      const date = text('date') || folders.plannedDate(brand0, slug) || `${t.getFullYear()}-${p2(t.getMonth() + 1)}-${p2(t.getDate())}`;
      if (!folders.datedFolder(date)) die('--date takes a day like 2026-11-12');
      dir = folders.newReelDir(brand0, slug, date);
    }
  }
  if (fs.existsSync(path.join(dir, 'reel.json'))) die(`${dir} already holds a reel (reel.json is there)`);
  // local addition: reels are made only inside a set-up brand folder (<brand>-reels, holding brand/brand.json and .kit-version)
  if (!flags.anywhere) {
    const home = brandFolderOf(dir);
    if (!home) die(`${dir} is not inside a brand folder. Reels are made only in a brand's <brand>-reels folder (the one holding brand/ and .kit-version), so each brand's reels, facts and voice stay together. Open Claude Code in that folder and start the reel there. No brand folder yet? Type /brand-setup in the kit's folder. (--anywhere skips this check, for tests only.)`);
    if (fs.existsSync(path.join(path.dirname(home), 'studio', 'KIT.md'))) die(`${home} is the kit's own template, which every new brand is copied from. Make a brand folder with /brand-setup in the kit folder, open Claude Code there, and start the reel in that folder.`);
    if (!readJSON(path.join(home, 'brand', 'brand.json'), {}).name) die(`the brand in ${home} is not set up yet (brand.json has no name). Run /brand-setup in that folder first.`);
    if (!/-reels$/i.test(path.basename(home))) console.log(`note: brand folders are named <brand>-reels; this one is ${path.basename(home)}.`);
  }
  if (own) { runPython('stylebook.py', ['use', style, dir, '--brand', brandWith(target)], true); return; }
  if (SCENE_STYLES.includes(style)) { startScene(dir, style); return; }
  // local addition: never overwrite a file already in the folder (a script written before Gate A must survive)
  const starter = path.join(styleLib.dirOf(style), 'starter');
  const kept = fs.readdirSync(starter).filter(f => fs.existsSync(path.join(dir, f)));
  fs.cpSync(starter, dir, { recursive: true, force: false, errorOnExist: false });
  for (const sub of ['build', 'audio', 'stills', 'out', 'assets']) fs.mkdirSync(path.join(dir, sub), { recursive: true });
  const reel = applySavedLook({ ...readJSON(path.join(dir, 'reel.json'), {}), style, name: text('name') ?? path.basename(dir) }, style);
  const notes = applyBrandLook(reel, style, brandFolderOf(dir), dir);
  fs.writeFileSync(path.join(dir, 'reel.json'), JSON.stringify(reel, null, 2));
  for (const n of notes) console.log(`brand: ${n}`);
  const hasScript = kept.includes('script.txt');
  const next = style === 'talking'
    ? `record your take, then  ${PY} ${path.join(SKILL, 'tools', 'take.py')} ${dir} --video <your-take.mov>`
    : `${hasScript ? 'check' : 'write'} script.txt, then  ${PY} ${path.join(SKILL, 'tools', 'voice.py')} ${dir}`;
  console.log(`new ${style} reel: ${dir}`);
  if (kept.length) console.log(`kept what was already there (not replaced by the sample): ${kept.join(', ')}`);
  console.log(`next: ${next}`);
}

// a scenes-style reel starts from the style's own starter (one custom shot and a script), never over files already there
function startScene(dir, style) {
  fs.mkdirSync(dir, { recursive: true });
  const files = scenes.starterFiles(style), kept = Object.keys(files).filter((f) => fs.existsSync(path.join(dir, f)));
  for (const [f, body] of Object.entries(files)) if (!kept.includes(f)) { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), typeof body === 'string' ? body : JSON.stringify(body, null, 2) + '\n'); }
  for (const sub of ['build', 'audio', 'stills', 'out', 'assets']) fs.mkdirSync(path.join(dir, sub), { recursive: true });
  const reel = applySavedLook({ ...readJSON(path.join(dir, 'reel.json'), {}), style, name: text('name') ?? path.basename(dir) }, style);
  const notes = applyBrandLook(reel, style, brandFolderOf(dir), dir);
  fs.writeFileSync(path.join(dir, 'reel.json'), JSON.stringify(reel, null, 2));
  for (const n of notes) console.log(`brand: ${n}`);
  console.log(`new ${style} reel: ${dir}`);
  if (kept.length) console.log(`kept what was already there (not replaced by the sample): ${kept.join(', ')}`);
  console.log(`next: ${kept.includes('script.txt') ? 'check' : 'write'} script.txt, write one custom shot per idea in scenes/ and list them in scenes.json (read styles/${style}/docs.md and SKILL.md first), then  ${PY} ${path.join(SKILL, 'tools', 'voice.py')} ${dir}  and  kit scene ${dir} plan`);
}
// scene-style work stops with the plain-words reason instead of a stack trace
const sceneStep = async (job) => { try { return await job(); } catch (err) { die(err.message); } };

// a grid of stills, 4 across, for looking at before any video exists
function stillSheet(reel, files, folder) {
  const cols = Math.min(4, files.length), rows = Math.ceil(files.length / cols);
  const list = path.join(folder, '.list.txt'), sheet = path.join(folder, 'sheet.jpg');
  fs.writeFileSync(list, files.map((f) => `file '${f.replace(/'/g, "'\\''")}'`).join('\n'));
  ffmpeg(['-f', 'concat', '-safe', '0', '-i', list, '-vf', `scale=360:640,tile=${cols}x${rows}:padding=6:color=white`, '-frames:v', '1', sheet]);
  fs.rmSync(list);
  console.log(`sheet: ${rel(reel, sheet)}   (open it and LOOK before rendering video)`);
}

async function frames() {
  const reel = reelAt(target);
  const moments = loose.filter((x) => NUMBER.test(x)).map(Number);
  if (!moments.length) die('which moments? e.g.  kit frames <dir> 0.5 2 4.5');
  const folder = path.join(reel.dir, 'stills', text('out') ?? '');   // a builder may ask for its own folder, so nobody overwrites anybody
  fs.mkdirSync(folder, { recursive: true });
  await exclusive(async () => {
    const view = isScene(reel) ? await sceneStep(() => scenes.openScenes(reel, { scale: num('scale', 0.5) }))
      : await openReel(reel, { scale: num('scale', 0.5), query: flags.only ? `?only=${flags.only}` : '', page: text('page') ?? 'index.html', fail: die });
    const files = [];
    for (const t of moments) {
      const file = path.join(folder, `t${t.toFixed(2)}.jpg`);
      fs.writeFileSync(file, await view.frameAt(t));
      files.push(file);
    }
    await view.close();
    console.log('frames:', files.map((f) => rel(reel, f)).join(' '));
    if (files.length > 1 || flags.sheet) stillSheet(reel, files, folder);
  });
}

// the ffmpeg process that turns piped JPEG frames into an H.264 file
const BT709_TAGS = ['-color_range', 'tv', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709'];
function encoder({ fps, sub, w, h, final, out }) {
  const blend = sub > 1 ? `tmix=frames=${sub},select='not(mod(n\\,${sub}))',setpts=N/(${fps}*TB),` : '';
  return spawn('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', String(fps * sub), '-i', '-',
    '-vf', `${blend}scale=${w}:${h}:flags=lanczos+accurate_rnd+full_chroma_int:in_color_matrix=bt601:in_range=pc:out_color_matrix=bt709:out_range=tv,format=yuv420p,setparams=range=tv:color_primaries=bt709:color_trc=bt709:colorspace=bt709`, '-r', String(fps), '-c:v', 'libx264',
    '-preset', final ? 'medium' : 'veryfast', '-crf', String(final ? 16 : 22), ...BT709_TAGS, '-movflags', '+faststart', out], { stdio: ['pipe', 'inherit', 'inherit'] });
}

async function render() {
  const reel = reelAt(target);
  if (isScene(reel)) {   // local addition: scene by scene, unchanged scenes reused; writes build/video.mp4 and build/draft.mp4
    if (flags.scene === true) die('--scene takes a scene number or id, e.g. --scene 2');
    await exclusive(() => sceneStep(() => scenes.renderScenes(reel, { only: text('scene'), force: Boolean(flags.force) })));
    return;
  }
  const final = Boolean(flags.final), scale = num('scale', final ? 1 : 0.5), fps = num('fps', 30);
  const sub = num('blur', 1);   // --blur 2 blends two sub-frames: smoother pans, but text can double on punches
  const out = path.resolve(reel.dir, text('out') ?? (final ? 'build/video.mp4' : 'build/draft.mp4'));
  fs.mkdirSync(path.dirname(out), { recursive: true });
  await exclusive(async () => {
    const view = await openReel(reel, { scale, fail: die, init: ontext.PROBE_INIT });
    const from = num('from', 0), to = Math.min(num('to', view.info.seconds), view.info.seconds);
    // the text probe (tools/ontext.mjs): read the on-screen text every 0.1 s of the reel while frames are drawn anyway
    const probed = await ontext.attach(view.page), log = new ontext.TextLog(), every = Math.max(1, Math.round((fps * sub) * ontext.SAMPLE_DT));
    const w = Math.round((1080 * scale) / 2) * 2, h = Math.round((1920 * scale) / 2) * 2;
    const pipe = encoder({ fps, sub, w, h, final, out }), count = Math.round((to - from) * fps) * sub, began = Date.now();
    const elapsed = () => Math.round((Date.now() - began) / 1000);
    for (let k = 0; k < count; k++) {
      const jpg = await view.frameAt(from + k / (fps * sub), final ? 0.95 : 0.88);
      if (probed && (k % every === 0 || k === count - 1)) log.add(from + k / (fps * sub), await ontext.collect(view.page));
      if (!pipe.stdin.write(jpg)) await new Promise((r) => pipe.stdin.once('drain', r));
      if (k % 30 === 0) process.stdout.write(`\r${Math.round((100 * k) / count)}%  ${elapsed()}s `);
    }
    pipe.stdin.end();
    await new Promise((r) => pipe.on('close', r));
    // a whole-reel render writes build/on_screen_text.txt, build/text_boxes.json and (print) build/shots.json; a part of the reel writes none
    if (from > 1e-6 || to < view.info.seconds - 1 / fps) console.log('\non-screen text: only part of the reel was rendered, so build/on_screen_text.txt and build/text_boxes.json were left as they were');
    else {
      const shots = await view.page.evaluate(() => (window.studio && typeof window.studio.shots === 'function' ? window.studio.shots() : null)).catch(() => null);
      for (const n of ontext.writeAll(reel.dir, log, { seconds: view.info.seconds, shots: probed ? shots : null })) console.log(n);
    }
    await view.close();
    console.log(`\nrender: ${rel(reel, out)}  (${(to - from).toFixed(2)} s, ${w}x${h}, ${fps} fps, ${elapsed()} s)`);
  });
}

function sound() { runPython('sound.py', [reelAt(target).dir, ...rest], true); }

function exportReel() {
  const reel = reelAt(target);
  // --placement 4:5|1:1|all: after the 9:16 export, cut those feed placements from it (tools/placements.py, studio/aspects.json)
  let feed = null;
  if ('placement' in flags) { try { feed = aspects.parseArg(flags.placement, reel.cfg); } catch (e) { die(e.message); } }
  const picture = ['build/video.mp4', 'build/draft.mp4'].map((f) => path.join(reel.dir, f)).find((f) => fs.existsSync(f));
  if (!picture) die('nothing rendered yet: run  kit render <dir> --final');
  const mix = path.join(reel.dir, 'build', 'mix.wav');
  // a mix older than the voice take, the word timings or the sound cues is stale (a new take changes the length): mix again, never reuse it
  const newer = fs.existsSync(mix) ? ['audio/vo.mp3', 'build/words.json', 'build/sfx.json', 'build/sfx.plan.json'].find((f) => { const p = path.join(reel.dir, f); return fs.existsSync(p) && fs.statSync(p).mtimeMs > fs.statSync(mix).mtimeMs + 1000; }) : null;
  if (newer) console.log(`build/mix.wav is older than ${newer}: mixing the sound again (a new voice take changes the length)`);
  if (flags.remix || !fs.existsSync(mix) || newer) sound();
  const out = path.join(reel.dir, 'out', `${reel.name}.mp4`);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  // reel.json "look": {"lut": "<licensed LUT id>", "strength": 0-1}: the grade is applied here, on the final picture (tools/licensed.mjs)
  let grade = null;
  try { grade = licensed.gradeFor(reel.dir, reel.cfg, findBrand(reel.dir)); } catch (e) { die(e.message); }
  if (grade) console.log(grade.note);
  ffmpeg(['-i', picture, '-i', mix, ...(grade ? ['-filter_complex', grade.filter.replace(/\[v\]$/, ',scale=out_color_matrix=bt709:out_range=tv,format=yuv420p[v]'), '-map', '[v]'] : ['-map', '0:v', '-vf', 'scale=out_color_matrix=bt709:out_range=tv']), '-map', '1:a', '-c:v', 'libx264', '-preset', 'slow', '-crf', '18', '-maxrate', '12M', '-bufsize', '24M',
    '-profile:v', 'high', '-pix_fmt', 'yuv420p', ...BT709_TAGS, '-r', '30', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-shortest', '-movflags', '+faststart', out]);
  console.log('export:', path.relative(process.cwd(), out));
  if (feed) runPython('placements.py', [reel.dir, 'crop', '--placement', feed.join(','), '--video', out, ...(flags.force ? ['--force'] : [])]);
  else if (aspects.isMulti(reel.cfg)) console.log(`placements: this reel is also delivered as ${aspects.placementsOf(reel.cfg).slice(1).join(', ')}: cut them with  kit export ${target} --placement all`);
}

// local addition: link the brand's sticker host into a reel, list every pose in reel.json, and report poses a reel needs
// the reel's cover: its cover scene (cover.html, or a moment set in reel.json "cover") as out/cover.jpg, made to Meta's
// cover rules (JPEG, sRGB, 9:16 at 1080x1920, under 8 MB), plus build/cover-crops.jpg to look at what the profile grid
// (the middle 3:4) and a feed post (the middle square) will show. Gate C records the cover's fingerprint with the video.
// --image <file> (or reel.json "cover": {"image": "<file>"}): an image the owner made (a Blender still, any picture) is the base instead of cover.html or a
// moment of the reel; it must sit inside the brand folder (or the reel folder when there is no brand folder). --fit cover (default) fills 1080x1920 and
// crops the overflow; --fit contain keeps the whole picture on a white 1080x1920 page.
const COVER_IMAGE = ['.png', '.jpg', '.jpeg', '.webp', '.tif', '.tiff', '.bmp'];
async function cover() {
  const reel = reelAt(target);
  const set = reel.cfg.cover && typeof reel.cfg.cover === 'object' ? reel.cfg.cover : {};
  const imageArg = text('image') ?? (typeof set.image === 'string' ? set.image : null);
  if ('image' in flags && imageArg === null) die('--image needs a file: kit cover <dir> --image <file> [--fit cover|contain]');
  const fitMode = text('fit') ?? set.fit ?? 'cover';
  if (!['cover', 'contain'].includes(fitMode)) die(`--fit must be cover or contain (got "${fitMode}")`);
  if (imageArg !== null) {
    let src;
    try { src = licensed.resolveOwnFile(findBrand(reel.dir), reel.dir, imageArg, { where: 'cover image', exts: COVER_IMAGE, allowAbsolute: true }); } catch (e) { die(e.message); }
    fs.mkdirSync(path.join(reel.dir, 'out'), { recursive: true });
    fs.mkdirSync(path.join(reel.dir, 'build'), { recursive: true });
    const file = path.join(reel.dir, 'out', 'cover.jpg'), crops = path.join(reel.dir, 'build', 'cover-crops.jpg');
    const fill = fitMode === 'cover' ? 'scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,setsar=1,format=yuvj420p'
      : 'scale=1080:1920:force_original_aspect_ratio=decrease,pad=1080:1920:(ow-iw)/2:(oh-ih)/2:color=white,setsar=1,format=yuvj420p';
    ffmpeg(['-i', src, '-frames:v', '1', '-vf', fill, '-q:v', '3', file]);
    if (fs.statSync(file).size > 7.5 * 1024 * 1024) ffmpeg(['-i', src, '-frames:v', '1', '-vf', fill, '-q:v', '8', file]);
    const shade = 'color=black@0.55:t=fill';
    ffmpeg(['-i', file, '-vf', `drawbox=x=0:y=0:w=1080:h=240:${shade},drawbox=x=0:y=1680:w=1080:h=240:${shade},drawbox=x=0:y=240:w=1080:h=1440:color=white@0.95:t=5,drawbox=x=0:y=420:w=1080:h=1080:color=yellow@0.95:t=5,scale=540:960`, '-frames:v', '1', '-q:v', '3', crops]);
    console.log(`cover: ${rel(reel, file)} (1080x1920, ${Math.round(fs.statSync(file).size / 1024)} KB, from the image ${imageArg}, fit ${fitMode})`);
    console.log(`check: ${rel(reel, crops)}  white box = what the profile grid shows (middle 3:4), yellow box = a feed post (middle square). The title must sit inside the white box.`);
    return;
  }
  const page = text('page') ?? set.page ?? (fs.existsSync(path.join(reel.dir, 'cover.html')) ? 'cover.html' : null);
  let at = 'at' in flags ? num('at', 0) : set.at ?? (page ? 0 : null);
  let autoAt = false;
  if (page == null && at == null) {
    // No cover scene and no moment chosen: use the hook's strongest still (late in the first shot, when its hero and its headline are both up).
    // A designed cover.html is better; this keeps a one-line reel from having no cover at all.
    try {
      const plan = JSON.parse(fs.readFileSync(path.join(reel.dir, 'visual-plan.json'), 'utf8'));
      const t1 = plan.shots && plan.shots[0] && Number(plan.shots[0].t1);
      if (t1 > 0) at = Math.max(0.8, Math.round((t1 - 0.5) * 10) / 10);
    } catch { /* no plan: a fixed moment */ }
    if (at == null) at = 2;
    autoAt = true;
  }
  if (page == null && at == null) die('no cover scene yet. Make cover.html (this reel\'s page showing only the cover: a big title, the subject, the host if any, the handle; keep words inside the middle 1080x1440), or set reel.json "cover": {"at": <seconds>} to use a still moment of the reel. Then run kit cover again.');
  fs.mkdirSync(path.join(reel.dir, 'out'), { recursive: true });
  fs.mkdirSync(path.join(reel.dir, 'build'), { recursive: true });
  const raw = path.join(reel.dir, 'build', 'cover-raw.jpg'), file = path.join(reel.dir, 'out', 'cover.jpg'), crops = path.join(reel.dir, 'build', 'cover-crops.jpg');
  await exclusive(async () => {
    const view = isScene(reel) && !page ? await sceneStep(() => scenes.openScenes(reel, { scale: 1 })) : await openReel(reel, { scale: 1, page: page ?? 'index.html', fail: die });
    fs.writeFileSync(raw, await view.frameAt(at ?? 0, 0.95));
    await view.close();
  });
  const fit = 'scale=1080:1920:force_original_aspect_ratio=decrease,pad=1080:1920:(ow-iw)/2:(oh-ih)/2:color=white,format=yuvj420p';
  ffmpeg(['-i', raw, '-vf', fit, '-q:v', '3', file]);
  if (fs.statSync(file).size > 7.5 * 1024 * 1024) ffmpeg(['-i', raw, '-vf', fit, '-q:v', '8', file]);
  const shade = 'color=black@0.55:t=fill';
  ffmpeg(['-i', file, '-vf', `drawbox=x=0:y=0:w=1080:h=240:${shade},drawbox=x=0:y=1680:w=1080:h=240:${shade},drawbox=x=0:y=240:w=1080:h=1440:color=white@0.95:t=5,drawbox=x=0:y=420:w=1080:h=1080:color=yellow@0.95:t=5,scale=540:960`, '-q:v', '3', crops]);
  console.log(`cover: ${rel(reel, file)} (1080x1920, ${Math.round(fs.statSync(file).size / 1024)} KB, from ${page ? page : `the frame at ${at}s`})`);
  if (autoAt) console.log(`note: no cover.html, so the cover is the frame at ${at} s (the end of the hook). A designed cover is better: make cover.html, or set reel.json "cover": {"at": <seconds>}.`);
  console.log(`check: ${rel(reel, crops)}  white box = what the profile grid shows (middle 3:4), yellow box = a feed post (middle square). The title must sit inside the white box.`);
  const badge = seriesBadge(reel.cfg.series);
  if (badge) console.log(`series: the cover and frame 0 should show "${badge}" in the top safe area (a Print reel draws it under the chapter mark).`);
}

function seriesBadge(series) {
  if (!series) return '';
  const name = typeof series === 'string' ? series : series.name;
  if (!name) return '';
  const ep = typeof series === 'object' && series.episode != null && series.episode !== '' ? `EP ${series.episode}` : '';
  return (String(name) + (ep ? `  ${ep}` : '')).toUpperCase();
}

function host() {
  if (!target) die('usage: kit host <reel dir> [--dir <poses folder>] [--check]');
  const dir = folders.resolveReelArg(target);
  const cfgPath = path.join(dir, 'reel.json');
  if (!fs.existsSync(cfgPath)) die(`${dir} has no reel.json. Start the reel first: kit start ${target} --style print`);
  const home = brandFolderOf(dir);
  const brand = home ? readJSON(path.join(home, 'brand', 'brand.json'), {}) : {};
  let posesDir = text('dir') ?? brand.host?.poses_dir ?? '';
  if (!posesDir) die('no sticker host for this brand yet: brand.json has no host.poses_dir. Make one with /sticker-host.');
  if (!path.isAbsolute(posesDir)) posesDir = path.resolve(home ?? process.cwd(), posesDir.replace(/^~(?=$|[\\/])/, os.homedir()));
  if (!fs.existsSync(posesDir)) die(`the pose folder ${posesDir} does not exist. Make the set with /sticker-host.`);
  const have = fs.readdirSync(posesDir).filter((f) => f.toLowerCase().endsWith('.png')).map((f) => f.slice(0, -4)).sort();
  if (!have.includes('idle')) die(`${posesDir} has no idle.png. Every sticker host needs its base pose (idle).`);
  const reel = readJSON(cfgPath, {});
  const cues = Array.isArray(reel.presenter?.cues) ? reel.presenter.cues : [];
  const used = [...new Set(cues.map((c) => c[1]).filter(Boolean))];
  const missing = used.filter((p) => !have.includes(p));
  console.log(`sticker host: ${have.length} poses in ${posesDir}`);
  console.log(`cues use: ${used.length ? used.join(', ') : 'no cues yet'}`);
  if (missing.length) {
    for (const p of missing) {
      const at = cues.filter((c) => c[1] === p).map((c) => `"${c[0]}"`).join(', ');
      console.log(`MISSING: ${p} (cued at ${at}). Make it with /sticker-host add ${p}, or cue an existing pose; until then the host shows idle there.`);
    }
  } else if (used.length) console.log('every pose the cues use is in the set');
  if (flags.check) { process.exitCode = missing.length ? 2 : 0; return; }
  const r = linkHost(dir, posesDir, reel);
  if (!r.ok) die(r.why);
  fs.writeFileSync(cfgPath, JSON.stringify(reel, null, 2));
  console.log(`${r.linked ? 'linked' : 'copied'} the set to ${path.join(dir, 'host')}; reel.json lists all ${have.length} poses`);
  if (missing.length) process.exitCode = 2;
}

// link (or copy) a sticker host's pose folder into <dir>/host and list its poses in the reel's presenter (reel is changed in place)
function linkHost(dir, posesDir, reel) {
  if (!fs.existsSync(posesDir)) return { ok: false, why: `the pose folder ${posesDir} does not exist` };
  const have = fs.readdirSync(posesDir).filter((f) => f.toLowerCase().endsWith('.png')).map((f) => f.slice(0, -4)).sort();
  if (!have.includes('idle')) return { ok: false, why: `${posesDir} has no idle.png (every sticker host needs its base pose)` };
  const link = path.join(dir, 'host');
  let linked = false;
  try {
    const st = fs.lstatSync(link);
    if (st.isSymbolicLink()) fs.rmSync(link);
    else return { ok: false, why: `${link} is a real folder; move it away (or delete it) so the brand's set can be linked there` };
  } catch (e) { if (e.code !== 'ENOENT') throw e; }
  try { fs.symlinkSync(posesDir, link, 'dir'); linked = true; } catch { fs.cpSync(posesDir, link, { recursive: true }); }
  const old = reel.presenter && typeof reel.presenter === 'object' ? reel.presenter : {};
  const cues = Array.isArray(old.cues) ? old.cues : [];
  reel.presenter = { ...old, type: 'stickers', dir: 'host', poses: have, cues };
  return { ok: true, linked, poses: have.length };
}

// the brand folder for `organize` and `tidy`: the folder given, or the one you are in
function brandForFolders() {
  const root = folders.findBrand(target && !target.startsWith('--') && fs.existsSync(target) ? path.resolve(target) : process.cwd());
  if (!root) die('run this inside a brand folder (the one holding brand/brand.json)');
  return root;
}
function organize() {
  const root = brandForFolders();
  const layout = text('layout');
  if (layout && !['dated', 'flat'].includes(layout)) die('--layout takes dated or flat');
  const r = folders.organize(root, { layout, apply: !!flags.apply });
  console.log(`layout: ${r.layout}${layout ? ' (from --layout)' : ' (brand.json reels.layout)'}`);
  for (const m of r.moves) console.log(`${flags.apply ? 'moved' : 'would move'}  reels/${m.fromRel}  ->  reels/${m.toRel}${m.why ? `   (date from ${m.why})` : ''}`);
  console.log(`${r.moves.length} ${flags.apply ? 'moved' : 'to move'}, ${r.kept.length} already in place`);
  for (const p of r.problems) console.log(`note: ${p}`);
  if (!flags.apply && r.moves.length) console.log('Nothing was changed. Run it again with --apply to move them.');
  if (flags.apply && layout && layout !== folders.layoutOf(root)) console.log(`brand.json: reels.layout is now ${layout}`);
  if (flags.apply && r.moves.length) console.log('Plans, the log, insights numbers and posts use each reel\'s name, so they keep working. Open the dashboard again to see it.');
}
function tidy() {
  const root = brandForFolders();
  const all = !!flags.all;
  if (!all && !(target && !target.startsWith('--'))) die('which reel? give its folder or name, or --all for every posted reel');
  const r = folders.tidy(root, { target, all, audio: !!flags.audio, apply: !!flags.apply, force: !!flags.force });
  for (const x of r.reels) {
    console.log(`${x.slug}  ${folders.human(x.bytes)}`);
    for (const i of x.items) console.log(`   ${r.applied ? 'removed' : 'would remove'}  ${path.relative(path.join(root, 'reels', x.rel), i.path)}  (${folders.human(i.bytes)})`);
  }
  for (const s of r.skipped) console.log(`skipped ${s.slug}: ${s.why}`);
  console.log(`${r.applied ? 'freed' : 'would free'} ${folders.human(r.freed)} in ${r.reels.length} reel${r.reels.length === 1 ? '' : 's'}`);
  if (!r.applied && r.reels.length) console.log('Nothing was deleted. Run it again with --apply to delete these files. Kept: script, approvals, caption, reel.json, the approved video and cover.');
}

async function live() {
  const reel = reelAt(target);
  if (isScene(reel)) die('a scene-style reel has no live page yet: look with  kit frames <dir> <t...>  or play build/scenes/NNN.mp4 after kit render');
  const { url } = await serve(reel.dir, reel.cfg.style, num('port', 0));
  console.log(`live: ${url}/index.html?play     one frame: ${url}/index.html?t=3.5     (Ctrl+C to stop)`);
}

// kit styles [<style>]: every bagelunit style in one list (print, depth, talking and the template styles are all styles)
async function stylesVerb() {
  if (target) {
    const st = styleLib.info(target);
    if (!st) die(`no style "${target}". The kit has: ${styleList()}`);
    const ex = fs.existsSync(path.join(styleLib.dirOf(st.id), 'examples')) ? `, styles/${st.id}/examples/ (worked shots to learn techniques from)` : '';
    const guide = (st.kind === 'scenes' ? `styles/${st.id}/SKILL.md (art direction), styles/${st.id}/docs.md (the drawing API), styles/${st.id}/starter/ (a working first shot)` : `styles/${st.id}/GUIDE.md (the manual), styles/${st.id}/starter/`) + ex;
    console.log(`${st.id} · ${st.name}\n${st.description}\nread: ${guide}\nstart: kit start reels/<slug> --style ${st.id}`);
    return;
  }
  const mine = ownStyles(brandWith(process.cwd()));
  if (mine.length) {
    console.log(`your styles (${mine.length}), made for this brand:`);
    for (const st of mine) console.log(`  ${st.id.padEnd(17)} ${st.name || st.id}${st.status === 'approved' ? '' : ' (draft, not approved yet)'}: ${String(st.for || '').slice(0, 110)}`);
    console.log('');
  }
  console.log(`bagelunit styles (${STYLES.length}), each written as custom shot code:`);
  for (const st of styleLib.all()) console.log(`  ${st.id.padEnd(17)} ${st.name}: ${String(st.description).split('. ')[0].slice(0, 120)}`);
  console.log('\nstart one:  kit start reels/<slug> --style <id>      details:  kit styles <id>');
  console.log('These are a starting set, not a limit: a brand keeps as many styles of its own as it wants (kit style list, /style-maker).');
}

// kit scene list [<style>] · kit scene <dir> plan|check|stand-in (tools/scenes.mjs)
async function scene() {
  if (target === 'list') return sceneStep(() => scenes.listStyles(loose[0]));
  const reel = reelAt(target), action = loose[0] ?? 'plan';
  if (!isScene(reel)) die(`${reel.name} is a ${reel.cfg.style} reel; kit scene works on template-style reels (see kit styles)`);
  if (action === 'plan') return sceneStep(() => scenes.printPlan(reel));
  if (action === 'check') return exclusive(() => sceneStep(() => scenes.checkScenes(reel, { only: text('only'), times: text('times')?.split(',') ?? null })));
  if (action === 'stand-in') return sceneStep(() => scenes.standIn(reel, { pace: num('pace', 0.38), force: Boolean(flags.force) }));
  die(`kit scene ${target} takes plan, check or stand-in (not "${action}")`);
}

// the brand's licensed assets (any source): kit licensed add|list|check|remove (tools/licensed.mjs)
async function connectorsVerb() { process.exitCode = await connectors.cli(argv.slice(1).filter((a) => a !== '--anywhere'), { resolveReel: (a) => reelAt(a).dir }); }
async function suggestVerb() { process.exitCode = await suggest.cli(argv.slice(1)); }
async function licensedVerb() { process.exitCode = await licensed.cli(target, loose, flags); }

const COMMANDS = {
  styles: [stylesVerb, '[<style>]', 'every bagelunit style, with what it is for; with a style name, its details (template styles: their templates)'],
  start: [start, '<dir> --style <style> [--name n]', 'a new reel from that style\'s starter (a template style: a sample scenes.json; kit styles lists them all)'],
  frames: [frames, '<dir> 1.2 3.4 … [--scale 0.5] [--only <shot>] [--out <folder>] [--page other.html]',
    'stills → <dir>/stills[/<folder>]/ + sheet.jpg (--only presenter: the print presenter sheet)'],
  render: [render, '<dir> [--final] [--from s --to s] [--fps 30] [--blur 2] [--out file]  |  scene style: <dir> [--scene n] [--force]', 'half-size draft → build/draft.mp4 · --final (1080x1920) → build/video.mp4 · a scene style renders each changed scene, joins them and writes both'],
  pace: [() => runPython('pace.py', [reelAt(target).dir, ...rest]), '<dir>', 'does it keep moving? a score and the still stretches'],
  verify: [() => runPython('verify.py', [reelAt(target).dir, ...rest.filter((a) => a !== '--anywhere')]), '<dir> [--final | --draft | <video.mp4>] [--json] [--no-write] [--verbose]', 'one table, one verdict for a built reel: render freshness, plan check, pace, effort, lint, scene check, trace, picture checks (+ spec, loudness, sync on a final); writes build/verify.json, never build/qa.json'],
  soundplan: [() => runPython('soundplan.py', [reelAt(target).dir, ...rest.filter((a) => a !== '--anywhere')]), '<dir> [--json] [--no-write]', 'the sound plan: turns the visual plan\'s sound lines ("pop @ten", "whoosh @cut") into cues on those words, checks them, writes build/sfx.plan.json that the mixers add to the engine\'s cues'],
  trace: [() => runPython('tracecheck.py', [reelAt(target).dir, ...rest.filter((a) => a !== '--anywhere')]), '<dir> [video.mp4] [--json] [--no-write]', 'plan vs render: after a build, does the picture change on every beat word, at every cut and in the hook, is any shot still, is the action in its zone, and does it beat what random moments would score; writes build/trace.json, exit 1 on FAIL'],
  plan: [() => runPython('plan.py', [reelAt(target).dir, ...rest]), '<dir> init [--force] [--refresh-times] | <dir> direct | <dir> check [--json] | <dir> scaffold | <dir> brief [--shots 01-hook,02-x] [--solo] [--out file]', 'the visual plan (Gate B): init drafts visual-plan.json from the script, the words and script-plan.json (structure only); direct adds the empty direction fields (light, lens, layers, each beat\'s wind-up, follow-through, ease and sound) to an older plan; check runs every rule and writes build/plan-check.json; scaffold writes code stubs for the style, never over a file; brief writes a builder brief per shot (or --solo for all)'],
  animatic: [async () => { try { await animaticRun(reelAt(target), flags); } catch (e) { die(e.message); } }, '<dir> [--scale 0.5] [--out build/animatic.mp4] [--no-audio] [--fps 30]', 'the visual plan as a wireframe video with the voice, for Gate B: build/animatic.mp4, build/animatic-sheet.jpg and build/animatic.json; only for a plan that passed kit plan check'],
  style: [() => runPython('stylebook.py', argv.slice(1).filter((a) => a !== '--anywhere')), 'new <id> [--name N] [--base custom|depth] [--from-reel reels/<slug>] [--made-by owner|ai|reference] [--from "..."] [--for "..."]  |  list [--json]  |  show <id>  |  check <id> [--json]  |  frames <id>  |  approve <id> [--note "..."]', 'a brand\'s own styles (brand/styles/<id>/): a saved look (palette, the one light, lens, texture, type, motion, sound) with the code that draws it and a test reel that shows it. new makes one (from the kit\'s blank stage, or from a reel that exists); check lists what it still needs; frames renders its sheet and says what the render shows; approve records the owner\'s yes; kit start <reel> --style <id> starts a reel in it. No limit on how many'],
  director: [() => runPython('director.py', [reelAt(target).dir, ...rest.filter((a) => a !== '--anywhere')]), '<dir> [video.mp4] [--plan] [--json] [--no-write]', 'the director\'s pass on a render: is the plan\'s direction on screen? Per shot how far the brightest and darkest areas are apart (an evenly lit frame is flat), the parts of the frame where nothing ever changes, whether each planned wind-up and follow-through can be seen around its word, the still seconds, and moves in the shot code that run at one constant speed. --plan reads only the plan\'s direction. Information only: no score, nothing blocks a gate'],
  direct: [() => runPython('direction.py', [reelAt(target).dir, ...rest]), '<dir> [--check] [--json]', 'voice direction: lists every marker in the script (*stress*, {pause 0.3}, {slow}..{/slow}, {say "BAY-gul"}Bagel{/say}), flags problems and prints the text each voice provider gets'],
  hook: [() => runPython('hook.py', target && !target.startsWith('--') ? [folders.resolveReelArg(target), ...rest] : argv.slice(1)), '<hooks.txt | reel folder> [--topic "words"] [--pace 3] [--facts file] [--out file] [--json]  |  --hook "line" ...', 'take a batch of hooks apart and rank them: the ladder (steps, problem, outcome, time frame), the 5 s window, tension, the viewer, weak openers, claims not in the facts; says the next rung to add'],
  script: [() => runPython('scriptlint.py', [reelAt(target).dir, ...rest]), '<dir> [--seconds 45] [--sync-plan]', 'does the script make sense heard once? count vs items, loops, long sentences, jargon, spoken menu paths, seconds; writes build/script-lint.md'],
  effort: [() => runPython('effort.py', [reelAt(target).dir]), '<dir>', 'built for THIS script, or from ready-made pieces?'],
  lint: [() => runPython('lint.py', [reelAt(target).dir, ...rest]), '<dir> [video.mp4]', 'shot grammar: lengths, adjacent layouts, cuts on words, rhythm, first-frame motion'],
  qa: [() => runPython('qa.py', [reelAt(target).dir, ...rest]), '<dir> [video.mp4] [--placement 4:5|1:1]', 'final file checks: spec, loudness, black/frozen frames, text safe zone, A/V sync; writes build/qa.json (a placement file: build/qa-4x5.json or qa-1x1.json)'],
  sources: [() => runPython('sources.py', target === 'schema' ? ['schema'] : [reelAt(target).dir, ...rest]), '<dir> [check] [--stale-days 3] [--today yyyy-mm-dd] [--json]  |  <dir> init|pack|promote|render  |  schema', 'research evidence: check reels/<slug>/sources.json and map every number, price, date, name and superlative in script.txt to a verified entry or a cleared facts row; pack writes evidence-pack.md for /script-plan; promote proposes facts.md rows (never edits it)'],
  facts: [() => runPython('facts.py', [reelAt(target).dir, ...rest]), '<dir> [check] [--scope script|final]  |  <dir> record --scope script|final --result PASS|FAIL', 'fact check: mechanical check of the reel against brand/facts.md (writes build/factcheck.md), then record the fresh re-read verdict (/reel-factcheck)'],
  present: [() => runPython('present.py', [reelAt(target).dir, ...rest.filter((a) => a !== '--anywhere')]), '<dir> [--json] [--no-write]', 'the one final card the owner reads before Gate C: video, gates (by hand or autopilot, overrides with reasons), scores, verify, visual review, trace, sound cues, spend, files, format and style with why, and the honest still-under-the-bar list; writes PRESENT.md; never records a gate'],
  named: [() => runPython('named.py', [reelAt(target).dir, ...rest]), '<dir> [--json] [--no-write]', 'the real names the reel mentions (a tool, a brand, a place, a book, a person), which are cleared in brand/facts.md, and a proposed facts row for each that is not; names show as plain text, never a logo'],
  gaps: [() => runPython('gaps.py', target && target.startsWith('--') ? [target, ...rest] : rest), '[--brand <folder>] [--json] [--write] [--min-reels 2]', 'the ranked queue of what to build or fix next: capability-map GAP and PART rows, the brand\'s learnings, and checks that fail in 2 or more reels; --write puts it in brand/gaps.md (studio/GAPS.md outside a brand folder)'],
  gate: [() => runPython('gate.py', [reelAt(target).dir, ...rest]), '<dir> record|check|hash|auto [--gate A|B|C] [--note "text"] [--skip-facts|--skip-qa|--skip-order|--skip-plan "reason"]', 'record an approval in order A, B, C (gate C needs kit qa PASS and a review of this exact file, and hashes the final mp4), check it is unchanged, or print the final\'s fingerprint for the review line'],
  budget: [() => runPython('budget.py', target ? [path.join(reelAt(target).dir, 'script.txt'), ...rest] : rest), '<dir> [--takes 2]  |  --left [--json]', 'will the script fit in the ElevenLabs credits left? (before Gate A; --left: just the account)'],
  measure: [() => runPython('measure.py', [reelAt(target).dir, ...rest]), '<dir> [video]', 'facts only: cuts, words, loudness, silence, still stretches; contact sheets in build/measure'],
  calibrate: [() => runPython('calibrate.py', [target, ...rest]), '<insights.csv> [--project-root <reels>]', 'fit the estimator on this brand\'s own Instagram Insights (needs 8+ measured reels)'],
  predict: [() => runPython('predict.py', [reelAt(target).dir, ...rest]), '<dir>', 'measured facts, plus a watch-time and skip-rate estimate once calibrated'],
  sound: [sound, '<dir>', 'voice + effects (+ music) → build/mix.wav'],
  export: [exportReel, '<dir> [--remix] [--placement 4:5|1:1|all [--force]]', 'picture + sound → out/<name>.mp4, ready for Instagram; --placement also cuts the feed placements from it into out/placements/ (refused while a text would be cut)'],
  live: [live, '<dir> [--port n]', 'serve the reel and print a link to watch it play'],
  cover: [cover, '<dir> [--page cover.html] [--at <seconds>] [--image <file> [--fit cover|contain]]', 'the reel cover (--image: a picture you made, inside the brand folder, as the base): out/cover.jpg (1080x1920 JPEG to Meta\'s cover rules) and build/cover-crops.jpg showing what the grid and a feed post crop'],
  organize: [organize, '[--layout dated|flat] [--apply]', 'file the brand\'s reel folders by post date (reels/2026/11 November/November 12/<slug>) or back to reels/<slug>; shows the moves first, --apply does them. Nothing else changes: plans, logs and numbers use the slug'],
  tidy: [tidy, '<reel>|--all [--audio] [--force] [--apply]', 'free disk space in finished (posted) reels: removes build/, stills/ and unapproved files in out/; keeps the script, approvals, caption, reel.json and the approved video and cover. --audio also removes the voice take (re-voicing costs credits). Shows the list first'],
  scene: [scene, 'list [<style>]  |  <dir> plan|check|stand-in [--only n] [--times 20%,end] [--pace 0.38] [--force]',
    'template styles: list them and their templates; the plan with each scene\'s time from build/words.json; check every scene (errors, safe area, seeking) with stills in build/scenes/check/; a stand-in voice (a tone, fake word times, no key) for previews'],
  checkup: [() => { process.exitCode = spawnSync('node', [path.join(SKILL, 'tools', 'checkup.mjs'), ...rest], { stdio: 'inherit' }).status ?? 1; }, '[--quick]', 'the setup check: what is installed, what the kit found (programs, packages, voice key, sound library, optional tools) and what is missing. The same as node tools/checkup.mjs.'],
  licensed: [licensedVerb, 'add <file> --type music|sfx|stock-video|motion-graphic|lut|generated-image|generated-video --title "..." [--artist --url --channels a,b --credit --id --notes --licence --move]  (generated: --tool "..." [--prompt ".." --onscreen-label ".." --no-label "reason"])  |  list [--type T]  |  check [<reel>]  |  remove <id> [--keep-file]',
    'the brand\'s recorded assets (licensed or AI-generated, from any source): record a file with its hash, credit and, for generated media, the tool and the on-screen label; list them, check that every asset a reel uses exists, is unchanged and (generated) shows its label (Gate C refuses a reel that fails), remove one. Your own renders need no record: a scene\'s {"file": ...}'],
  learn: [() => runPython('learn.py', rest.filter((a) => a !== '--anywhere')), '[--brand <folder>] [--json] [--no-write]', 'the feedback loop: joins what each posted reel was made with (hook, style, pace, plan, sound, score) to its numbers in brand/insights.csv and writes brand/learnings.md for the hook, script and plan stages; says too few to conclude under 8 reels'],
  format: [() => runPython('formatpick.py', target && !target.startsWith('--') ? [target, ...rest.filter((a) => a !== '--anywhere')] : (target ? [target, ...rest] : rest)), '<dir> | --topic "the brief" [--format paid-ad] [--length 30] [--json]', 'what the reel is FOR (organic explainer, paid ad, UGC-style, product promo, motion design, static post): picks the format from the brief, prints the section timeline for the length, the rules, the compliance notes and what builds it in code, Blender or from outside; for a reel writes format-brief.md'],
  pick: [() => runPython('stylepick.py', target ? [target, ...rest.filter((a) => a !== '--anywhere')] : rest), '<dir | script.txt> | --topic "what it is about" [--json] [--top 3]', 'which style fits this reel: reads the topic, the script shape, the brand and the format (no face, constant motion) and its own numbers, prints the best three with reasons, why the others are out, and how sure it is'],
  radar: [() => runPython('radar.py', argv.slice(1).filter((a) => a !== '--anywhere')), 'scan [--posts 25] [--winner 2] [--breakout 5] [--min-posts 8] [--json]  |  brief --format <id>  |  formats', 'the content format radar: scores each reel of the tracked accounts against its own account\'s median (2x a winner, 5x a breakout), sorts the winners by format, lists the formats that win while few accounts use them, and turns one into a brief for the hook and script stages; reads brand/research only, never calls anything, never posts'],
  blender: [() => runPython('blender.py', target === 'recipes' ? ['recipes', ...rest] : [reelAt(target).dir, ...rest.filter((a) => a !== '--anywhere')]), '<dir> plan|clay|still|test|render|check [--shot <id>] [--recipe <id>] [--fps 30] [--size WxH] [--frame N] [--cut wide] [--clip webm|mov|none] [--no-measure] [--force] [--json]  |  recipes [--json]', 'a Blender shot for a visual-plan shot with tool blender, staged and proven by numbers: plan maps each beat word to a frame (cues.json) and measures one test frame; clay, still and test write 00-clay, 01-still, 02-test; render writes the RGBA frames and the clip, then check (frame count, none missing, empty, black or too dark, alpha band, safe area, edges, every beat within 1 frame); local Blender only, refuses politely without it'],
  'blender-fit': [() => runPython('blenderfit.py', [reelAt(target).dir, ...rest.filter((a) => a !== '--anywhere')]), '<dir> [--apply] [--json]', 'which shots earn Blender: rates every visual-plan shot BLENDER, CODE or EITHER with reasons, warns when Blender does what code does better or code fakes a plainly 3D hero, suggests a recipe and a subject; --apply sets the high-confidence shots (backup visual-plan.json.bak), never an author-set shot, nothing without Blender; writes build/blender-fit.json'],
  canva: [() => runPython('canva.py', [target, ...rest.filter((a) => a !== '--anywhere')].map((a, i) => (i === 1 && !a.startsWith('--') ? reelAt(a).dir : a)).filter((a) => a !== undefined)), 'brief|import|status <reel> [--kind cover|slide|ad-4x5|ad-1x1] [--text "a|b"] [--file <png>] [--design-id D...] [--no-cover]', 'the kit side of the Canva connector: brief writes the exact Canva format, size, safe area, brand and words; import validates the exported file (size, not blank, under 8 MB), copies it into build/canva/, records its provenance and for a cover runs kit cover --image; status lists what is on record. Claude makes and exports the design itself with the /canva-design skill'],
  variants: [() => runPython('variants.py', target && !target.startsWith('--') ? [folders.resolveReelArg(target), ...rest] : argv.slice(1)), '<reel> --hooks <file> [--opening 1] [--from-script-first-line] [--seconds 30] [--json]', 'the hook multiplier: 2 to 5 openings over one ad body, each a sibling reel (<slug>-a, -b, -c) with only the opening sentence(s) changed, ranked in <reel>/variants.md (hook score, ladder rungs, window words, lint, near duplicates, a body that no longer follows its hook) with the next commands; never voices or renders, never overwrites'],
  resize: [() => runPython('resize.py', target && !target.startsWith('--') ? [folders.resolveReelArg(target), ...rest] : argv.slice(1)), '<reel> --aspect 4:5|1:1|9:16 [--json] [--declare] [--render [--force]]', 'the ad resizer: a 4:5 or 1:1 placement is the middle of the 9:16 picture (text inside y 345..1575 or 500..1400); says which shots and texts fit the crop or would be cut, with the band to build each hero in; writes resize-report.md; --declare adds the placement to reel.json so every check holds the shots to it; --render cuts it from the final (kit export --placement does the same)'],
  localize: [() => runPython('localize.py', argv.slice(1)), 'prepare <reel> --to es[,de,...]  |  check <reel-or-variant> --from <slug> [--lang es] [--json]', 'the ad localizer: prepare makes <slug>-<lang> with reel.json language, the plans and a translation-brief.md (numbered sentences, protected items, beat and cue words, length budget, glyphs, voice note); check compares the translation (sentences, numbers, protected items, cues, length, glyphs, leftover source-language sentences, em dashes), PASS, WARN or FAIL; it never translates'],
  connectors: [connectorsVerb, '[<dir>] [--json]', 'which outside tool does which job at each stage (or the kit\'s own code), and for a reel: its planned non-code shots against what is connected and its spend against the ceiling; exit 1 on a problem'],
  spend: [() => runPython('spend.py', [reelAt(target).dir, ...rest.filter((a) => a !== '--anywhere')]), '<dir> list | check --tool T --credits N | add --tool T --credits N --what "..." [--quote]', 'the reel\'s money ledger for paid connector jobs: record a quote or a real cost, and check a job against the brand\'s per-reel ceiling (GO or ASK); never buys anything'],
  suggest: [suggestVerb, '[<tool id>] [--have a,b | --none | --other "text"] [--dismiss <id>] [--undismiss <id>] [--json]', 'optional outside tools (none are required): the catalog with what each adds, what you have, how to connect one; saves your answers in brand/brand.json; nothing is sent anywhere'],
  host: [host, '<dir> [--dir <poses folder>] [--check]', 'sticker host: link the brand\'s pose set into the reel, list every pose in reel.json, and name any pose the cues need that the set lacks'],
};

if (!COMMANDS[verb]) {
  console.log('kit · start a reel, look at it, render it, check it, ship it\n');
  for (const [name, [, usage, what]] of Object.entries(COMMANDS)) console.log(`  node tools/kit.mjs ${name} ${usage}\n      ${what}`);
  process.exit(verb ? 1 : 0);
}
await COMMANDS[verb][0]();
// one short optional-tool tip on stderr after the command (tools/tips.mjs: off with --no-tips, BAGELUNIT_NO_TIPS=1 or brand.json tools.tips=false);
// never changes the exit code or stdout, and says nothing when the command failed
const TIP_STEP = { start: 'start', cover: 'cover', sound: 'sound', export: 'export', render: flags.final ? 'render' : null };
if (TIP_STEP[verb] && !process.exitCode) {
  try { printTip(TIP_STEP[verb], { brandDir: folders.findBrand(target ? folders.resolveReelArg(target) : process.cwd()), flags }); } catch { /* a tip is never worth a failure */ }
}
