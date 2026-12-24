import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { checkReel, scheduleReel, postingLine, cancel, status } from '../scripts/schedule.mjs';
import { pull } from '../scripts/pull.mjs';
import { followCheck, writeToml, steps, check, names, sendSecrets, saveUrl, secretPlan, subscribe, loginOf, deploy, countCrons, cronsIn, FREE_CRON_LIMIT } from '../scripts/setup.mjs';
import { lastGateC, appendUnder, parseArgs, sha256File, connection, Plain, isMain, zonedIso, planRows, planSlot } from '../scripts/lib.mjs';
import { forget } from '../scripts/forget.mjs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { runDue } from '../src/publish.js';
import { env, meta, workerFetch, kv, mp4 } from './helpers.mjs';

const TMP = fs.existsSync('/private/tmp') ? '/private/tmp' : (await import('node:os')).tmpdir();
const ROOT = fs.mkdtempSync(path.join(TMP, 'bagelunit-publisher-test-'));      // everything the tests write, removed at the end
after(() => fs.rmSync(ROOT, { recursive: true, force: true }));
const tmp = (p) => fs.mkdtempSync(path.join(ROOT, p));
const future = () => new Date(Date.now() + 3600e3).toISOString().replace('Z', '+00:00');
const KEY = 'admin-key-for-tests';

// A brand folder with one approved reel.
function workspace({ post = true, approve = true, tamper = false, coverTamper = false, cover = true, caption = 'Save this for later. #reels', threads = null, platformTexts = {}, handle = 'testbrand', seconds = 30 } = {}) {
  const ws = tmp('brand-');
  fs.mkdirSync(path.join(ws, 'brand')); fs.mkdirSync(path.join(ws, 'reels', 'r', 'out', 'platforms'), { recursive: true });
  fs.writeFileSync(path.join(ws, 'brand', 'brand.json'), JSON.stringify({ name: 'Test Brand', slug: 'testbrand', handle, autopilot: { post }, posting: { timezone: 'America/Toronto' } }));
  const out = path.join(ws, 'reels', 'r', 'out');
  fs.writeFileSync(path.join(out, 'r.mp4'), mp4(seconds));
  if (cover) fs.writeFileSync(path.join(out, 'cover.jpg'), 'cover bytes');
  const v = sha256File(path.join(out, 'r.mp4')).slice(0, 12);
  const c = cover ? sha256File(path.join(out, 'cover.jpg')).slice(0, 12) : null;
  fs.writeFileSync(path.join(ws, 'reels', 'r', 'approvals.md'), approve
    ? `# Approvals\n\n## Gate A\n\n- 2026-11-01 10:00 Gate A (script) approved\n\n## Gate C\n\n### 2026-11-08 10:00\n- File: r.mp4 | sha256: ${v}\n${c ? `- Cover: cover.jpg | sha256: ${c}\n` : ''}- QA: PASS\n`
    : '# Approvals\n');
  if (caption !== null) fs.writeFileSync(path.join(out, 'caption.txt'), caption);
  if (threads) fs.writeFileSync(path.join(out, 'platforms', 'threads.txt'), threads);
  for (const [k, v] of Object.entries(platformTexts)) fs.writeFileSync(path.join(out, 'platforms', `${k}.txt`), v);
  if (tamper) fs.writeFileSync(path.join(out, 'r.mp4'), mp4(seconds, { body: 'edited after approval' }));
  if (coverTamper) fs.writeFileSync(path.join(out, 'cover.jpg'), 'a different cover');
  const cfg = tmp('cfg-');
  fs.writeFileSync(path.join(cfg, 'publisher-testbrand.json'), JSON.stringify({ url: 'https://pub.example', admin_key: KEY }));
  return { ws, reel: path.join(ws, 'reels', 'r'), cfg };
}
const quiet = () => {};

// ---------- the offline checks ----------
test('a good reel passes, with its cover', () => {
  const { reel } = workspace();
  const c = checkReel(reel, { at: future() });
  assert.deepEqual(c.problems, []);
  assert.ok(c.cover.endsWith('cover.jpg')); assert.equal(c.handle, '@testbrand');
});
test('refusals: no Gate C, video changed, cover changed (autopilot.post is checked against the mode, below)', () => {
  assert.equal(checkReel(workspace({ post: false }).reel, { at: future() }).postAllowed, false);
  assert.match(checkReel(workspace({ approve: false }).reel, { at: future() }).problems.join(), /no Gate C/);
  assert.match(checkReel(workspace({ tamper: true }).reel, { at: future() }).problems.join(), /r\.mp4 changed since Gate C/);
  assert.match(checkReel(workspace({ coverTamper: true }).reel, { at: future() }).problems.join(), /cover\.jpg changed since Gate C/);
});
test('a cover that was not approved is not used', () => {
  const { reel } = workspace({ cover: false });
  fs.writeFileSync(path.join(reel, 'out', 'cover.jpg'), 'made after Gate C');
  const c = checkReel(reel, { at: future() });
  assert.deepEqual(c.problems, []); assert.equal(c.cover, null);
});
test('captions per platform, time, options', () => {
  assert.match(checkReel(workspace({ caption: null }).reel, { at: future() }).problems.join(), /caption\.txt/);
  assert.match(checkReel(workspace({ caption: 'x'.repeat(2201) }).reel, { at: future() }).problems.join(), /2,200/);
  assert.match(checkReel(workspace({ caption: 'x'.repeat(600) }).reel, { at: future(), platforms: 'instagram,threads' }).problems.join(), /Threads allows 500.*platforms\/threads\.txt/);
  assert.deepEqual(checkReel(workspace({ caption: 'x'.repeat(600), threads: 'Short one' }).reel, { at: future(), platforms: 'instagram,threads' }).problems, []);
  assert.match(checkReel(workspace().reel, { at: '2026-11-10 09:00' }).problems.join(), /timezone/);
  assert.match(checkReel(workspace().reel, { at: '2020-01-01T09:00:00-05:00' }).problems.join(), /past/);
  assert.match(checkReel(workspace().reel, { at: future(), platforms: 'threads', threads: 'text' }).problems.join(), /links to the Instagram post/);
  assert.match(checkReel(workspace().reel, { at: future(), collaborators: 'a,b,c,d' }).problems.join(), /up to 3/);
  assert.match(checkReel(workspace().reel, { at: future(), platforms: 'myspace' }).problems.join(), /unknown platform "myspace".*instagram, facebook, threads, youtube, tiktok/);
  // YouTube: the title is the first line and is at most 100 characters; TikTok's caption at most 2,200
  assert.match(checkReel(workspace({ caption: 'x'.repeat(150) }).reel, { at: future(), platforms: 'youtube' }).problems.join(), /YouTube title is 150 characters.*platforms\/youtube\.txt/);
  assert.deepEqual(checkReel(workspace({ caption: 'x'.repeat(150), platformTexts: { youtube: 'Short title\n\nthe body' } }).reel, { at: future(), platforms: 'youtube' }).problems, []);
  assert.match(checkReel(workspace({ caption: 'x'.repeat(2300) }).reel, { at: future(), platforms: 'tiktok' }).problems.join(), /TikTok caption is 2300 characters; TikTok allows 2,200/);
});

test('the video length is checked for every place it goes', () => {
  const at = future();
  const long = workspace({ seconds: 120 }).reel;
  assert.deepEqual(checkReel(long, { at, _connected: ['instagram', 'youtube', 'tiktok'] }).problems, []);   // Instagram, YouTube and TikTok take 2 minutes
  assert.match(checkReel(long, { at }).problems.join(), /a Facebook Reel must be 3 to 90 seconds/);                // nothing chosen means every platform, Facebook included
  assert.match(checkReel(workspace({ seconds: 200 }).reel, { at, platforms: 'youtube' }).problems.join(), /a YouTube Short must be up to 3 minutes/);
  assert.match(checkReel(long, { at, platforms: 'instagram,facebook' }).problems.join(), /out\/r\.mp4 is 120 seconds; a Facebook Reel must be 3 to 90 seconds \(leave facebook out/);
  assert.match(checkReel(long, { at, story: true }).problems.join(), /an Instagram story must be 3 to 60 seconds/);
  assert.deepEqual(checkReel(long, { at, platforms: 'instagram,threads', threads: 'text' }).problems, []);
  assert.match(checkReel(workspace({ seconds: 2 }).reel, { at }).problems.join(), /an Instagram reel must be 3 seconds to 15 minutes/);
  const c = checkReel(workspace({ seconds: 42.5 }).reel, { at, platforms: 'instagram,facebook' });
  assert.deepEqual(c.problems, []); assert.equal(c.seconds, 42.5);
});
test('logo gate: a reel whose logos are missing, stand-ins or not approved is refused; approved official or traced ones pass', () => {
  const w = workspace(); const root = path.dirname(path.dirname(w.reel));
  const reg = (logos) => { fs.mkdirSync(path.join(root, 'brand', 'library', 'logos'), { recursive: true }); fs.writeFileSync(path.join(root, 'brand', 'library', 'logos', 'index.json'), JSON.stringify({ logos })); };
  const uses = (ids) => fs.writeFileSync(path.join(w.reel, 'reel.json'), JSON.stringify({ style: 'print', logos: ids }));
  const probs = () => checkReel(w.reel, { at: future() }).problems.join('\n');
  assert.doesNotMatch(probs(), /logo/);                                                       // no reel.json logos: nothing to check
  uses(['acme']); reg([]); assert.match(probs(), /logo "acme" is not in brand\/library\/logos/);
  reg([{ id: 'acme', fidelity: 'official', rights: 'test-only' }]); assert.match(probs(), /logo "acme" is not approved for posting \(official, rights test-only\)/);
  reg([{ id: 'acme', fidelity: 'approx', rights: 'approved' }]); assert.match(probs(), /not approved for posting \(approx, rights approved\)/);
  reg([{ id: 'acme', fidelity: 'official', rights: 'approved' }]); assert.doesNotMatch(probs(), /logo/);
  reg([{ id: 'acme', fidelity: 'traced', rights: 'approved' }]); assert.doesNotMatch(probs(), /logo/);
});
test('Gate C parsing: the latest record and its own cover', () => {
  const t = '## Gate C\n\n### 1\n- File: a.mp4 | sha256: aaaaaaaaaaaa\n- Cover: cover.jpg | sha256: cccccccccccc\n\n### 2\n- File: b.mp4 | sha256: bbbbbbbbbbbb\n- QA: PASS\n';
  assert.deepEqual(lastGateC(t), { file: 'b.mp4', sha12: 'bbbbbbbbbbbb', cover: null });
  assert.deepEqual(lastGateC(t + '- Cover: cover.jpg | sha256: dddddddddddd\n').cover, { file: 'cover.jpg', sha12: 'dddddddddddd' });
});
test('appendUnder adds to the end of the section, before the next one', () => {
  const f = path.join(tmp('ap-'), 'approvals.md');
  fs.writeFileSync(f, '# A\n\n## Gate C\n\n- x\n');
  appendUnder(f, 'Posting', '- one'); appendUnder(f, 'Posting', '- two');
  fs.appendFileSync(f, '\n## Notes\n\n- n\n');
  appendUnder(f, 'Posting', '- three');
  assert.equal(fs.readFileSync(f, 'utf8'), '# A\n\n## Gate C\n\n- x\n\n## Posting\n\n- one\n- two\n- three\n\n## Notes\n\n- n\n');
});
test('args and the connection file', () => {
  assert.deepEqual(parseArgs(['reels/x', '--at', 'T', '--trial', '--threads=text']), { _: ['reels/x'], at: 'T', trial: true, threads: 'text' });
  assert.throws(() => connection('nobody', tmp('none-')), Plain);
});

// ---------- the whole flow against the real Worker code ----------
test('schedule: summary, handle typed, video and cover uploaded with SHA-256, Posting line written in the exact shape', async () => {
  const { reel, cfg } = workspace();
  const e = env({ PUBLISH_MODE: 'dry_run' });
  const out = [];
  const r = await scheduleReel(reel, { at: future(), platforms: 'instagram,threads', threads: 'text' }, { fetchImpl: workerFetch(e), configDir: cfg, confirm: async () => '@testbrand', log: (s) => out.push(s) });
  assert.equal(r.mode, 'dry_run');
  assert.match(out.join('\n'), /About to schedule on @testbrand/);
  assert.ok(!out.join('\n').includes(KEY));
  assert.equal(e.MEDIA.m.size, 2);                                                       // video and cover
  const text = fs.readFileSync(path.join(reel, 'approvals.md'), 'utf8');
  const line = text.split('\n').find((l) => l.includes('Scheduled on'));
  assert.match(line, /^- \d{4}-\d\d-\d\d \d\d:\d\d Scheduled on @testbrand for \S+: post [0-9a-f]{12}, file r\.mp4 sha256 [0-9a-f]{12}, platforms instagram,threads, publisher in dry_run mode$/);
  assert.match(text, /\n## Posting\n\n- /);
  const post = JSON.parse(await e.KV.get(`post:${r.id}`));
  assert.equal(post.media.find((m) => m.role === 'cover').type, 'image');
  assert.equal(post.options.threads_mode, 'text');
});
test('schedule: the wrong handle or a changed file uploads nothing', async () => {
  const { reel, cfg } = workspace();
  const e = env();
  await assert.rejects(scheduleReel(reel, { at: future() }, { fetchImpl: workerFetch(e), configDir: cfg, confirm: async () => '@other', log: quiet }), /Not confirmed/);
  assert.equal(e.MEDIA.m.size, 0);
  const w2 = workspace({ tamper: true });
  await assert.rejects(scheduleReel(w2.reel, { at: future(), yes: true }, { fetchImpl: workerFetch(e), configDir: w2.cfg, log: quiet }), /changed since Gate C/);
  assert.equal(e.MEDIA.m.size, 0);
});
test('schedule --preview: checks and summary, nothing uploaded, no Posting line', async () => {
  const { reel, cfg } = workspace();
  const e = env();
  const calls = [];
  const f = async (url, init) => { calls.push(`${init?.method || 'GET'} ${new URL(url).pathname}`); return workerFetch(e)(url, init); };
  const out = [];
  const r = await scheduleReel(reel, { at: future(), preview: true }, { fetchImpl: f, configDir: cfg, confirm: async () => { throw new Error('must not ask'); }, log: (s) => out.push(s) });
  assert.equal(r.preview, true);
  assert.equal(e.MEDIA.m.size, 0);
  assert.ok(calls.every((c) => c.startsWith('GET ')), calls.join(', '));
  assert.match(out.join('\n'), /Preview only/);
  assert.doesNotMatch(fs.readFileSync(path.join(reel, 'approvals.md'), 'utf8'), /Scheduled on/);
});

test('schedule: refuses mixed modes and unconnected platforms before uploading', async () => {
  const { reel, cfg } = workspace();
  const mixed = env({ PUBLISH_MODE: 'dry_run', PUBLISH_MODE_INSTAGRAM: 'live' });
  await assert.rejects(scheduleReel(reel, { at: future(), platforms: 'instagram,facebook', yes: true }, { fetchImpl: workerFetch(mixed), configDir: cfg, log: quiet }), /different modes/);
  const noTh = env({ THREADS_TOKEN: undefined });
  await assert.rejects(scheduleReel(reel, { at: future(), platforms: 'threads', yes: true }, { fetchImpl: workerFetch(noTh), configDir: cfg, log: quiet }), /threads is not connected/);
  const ig = env();
  await assert.rejects(scheduleReel(reel, { at: future(), collaborators: 'pal', yes: true }, { fetchImpl: workerFetch(ig), configDir: cfg, log: quiet }), /Unified Login/);
  assert.equal(mixed.MEDIA.m.size + noTh.MEDIA.m.size + ig.MEDIA.m.size, 0);
});
test('a trial reel line has the word trial; live mode is recorded', async () => {
  const { reel, cfg } = workspace();
  const e = env();
  const r = await scheduleReel(reel, { at: future(), trial: true, yes: true }, { fetchImpl: workerFetch(e), configDir: cfg, log: quiet });
  assert.match(r.line, /publisher in live mode, trial$/);
  assert.match(postingLine({ platforms: ['instagram'], options: { story: true }, handle: '@b', atStr: 'T', gate: { file: 'f.mp4' }, sha: 'a'.repeat(64) }, 'id', 'dry_run'), /platforms instagram,instagram story, publisher in dry_run mode$/);
});

// ---------- pull ----------
test('pull: brand/publisher.json, Posted on lines once per link, automatic replies in inbox-log.md once', async () => {
  const { ws, reel, cfg } = workspace();
  const e = env();
  const { id } = await scheduleReel(reel, { at: future(), platforms: 'instagram,facebook,threads', yes: true }, { fetchImpl: workerFetch(e), configDir: cfg, log: quiet });
  const g = meta(); const t = Date.now() + 2 * 3600e3;
  await runDue(e, g, t); await runDue(e, g, t + 60000); await runDue(e, g, t + 120000);
  await e.KV.put('lead:c77', JSON.stringify({ kind: 'lead', comment_id: 'c77', username: 'fan', at: '2026-11-09T15:30:00.000Z', rule: 'guide', reply: 'sent', dm: 'sent' }));
  await e.KV.put('dry:c78', JSON.stringify({ kind: 'dry', comment_id: 'c78', username: 'x', at: '2026-11-09T15:31:00.000Z', rule: 'guide' }));
  await e.KV.put('mention:mc1', JSON.stringify({ kind: 'mention', comment_id: 'mc1', media_id: 'mm1', at: '2026-11-09T15:00:00.000Z' }));
  await e.KV.put('mention:mc0', JSON.stringify({ kind: 'mention', comment_id: 'mc0', media_id: 'mm0', at: '2026-08-01T15:00:00.000Z' }));   // older than 90 days
  const NOW = Date.parse('2026-11-10T00:00:00.000Z');
  const r1 = await pull({ root: ws, fetchImpl: workerFetch(e), configDir: cfg, log: quiet, now: NOW });
  assert.equal(r1.added, 3); assert.equal(r1.logged, 1);
  if (process.platform !== 'win32') assert.equal(fs.statSync(path.join(ws, 'brand', 'publisher.json')).mode & 0o777, 0o600);   // Windows has no Unix file modes
  const pj = JSON.parse(fs.readFileSync(path.join(ws, 'brand', 'publisher.json'), 'utf8'));
  const p = pj.posts.find((x) => x.id === id);
  assert.equal(p.status, 'published');
  assert.equal(p.targets.instagram.permalink, 'https://www.instagram.com/reel/ABC123/');
  assert.equal(p.targets.facebook.media_id, 'V1');
  assert.deepEqual(pj.inbox.mentions.map((m) => m.comment_id), ['mc1']);   // mc0 is past the 90 days
  assert.equal(pj.keep_days, 90);
  assert.ok(!JSON.stringify(pj).includes(KEY) && !JSON.stringify(pj).includes('/media/'));
  const ap = fs.readFileSync(path.join(reel, 'approvals.md'), 'utf8');
  assert.match(ap, /\n- \d{4}-\d\d-\d\d \d\d:\d\d Posted on @testbrand: https:\/\/www\.instagram\.com\/reel\/ABC123\/\n/);
  assert.match(ap, /Posted on Facebook: https:\/\/www\.facebook\.com\/reel\/V1/);
  assert.match(ap, /Posted on Threads: https:\/\/www\.threads\.com\/@testbrand\/post\/xyz/);
  const log = fs.readFileSync(path.join(ws, 'brand', 'inbox-log.md'), 'utf8');
  assert.match(log, /\n- \d{4}-\d\d-\d\d \d\d:\d\d Automatic reply to @fan on comment c77 \(rule guide\): public reply and DM sent by the publisher\n/);
  const r2 = await pull({ root: ws, fetchImpl: workerFetch(e), configDir: cfg, log: quiet, now: NOW });
  assert.equal(r2.added, 0); assert.equal(r2.logged, 0);
  assert.equal(fs.readFileSync(path.join(reel, 'approvals.md'), 'utf8'), ap);
});

test('status shows the comment rules and what a dry run would have sent', async () => {
  const { ws: root, cfg } = workspace();
  const e = env();
  await e.KV.put('rules', fs.readFileSync(new URL('../rules.example.json', import.meta.url), 'utf8'));
  await e.KV.put('dry:c1', JSON.stringify({ kind: 'dry', comment_id: 'c1', username: 'fan', text: 'GUIDE please', at: new Date().toISOString(), why: 'dry run', rule: 'guide', would_reply: 'Sent! Check your DMs.', would_dm: 'Here is the guide' }));
  const out = [];
  await status({ root, fetchImpl: workerFetch(e), configDir: cfg, log: (x) => out.push(x) });
  const text = out.join('\n');
  assert.match(text, /Comment rules: guide \(guide\), not tested yet/i);
  assert.match(text, /@fan: "GUIDE please"  would have sent \(rule guide\), dry run: reply "Sent! Check your DMs\.", DM "Here is the guide"/);
  assert.doesNotMatch(text, /admin-key-for-tests/);
});

test('cancel writes a Cancelled line the dashboard reads', async () => {
  const { ws, reel, cfg } = workspace();
  const e = env();
  const { id } = await scheduleReel(reel, { at: future(), yes: true }, { fetchImpl: workerFetch(e), configDir: cfg, log: quiet });
  await cancel(id, { root: ws, fetchImpl: workerFetch(e), configDir: cfg, log: quiet });
  assert.match(fs.readFileSync(path.join(reel, 'approvals.md'), 'utf8'), new RegExp(`Cancelled post ${id} on the publisher`));
});

// ---------- setup ----------
test('setup: writes wrangler.toml once from the template, fills the KV id, prints the owner\'s steps', () => {
  const pub = tmp('pub-');
  fs.copyFileSync(new URL('../wrangler.template.toml', import.meta.url), path.join(pub, 'wrangler.template.toml'));
  const r = writeToml({ slug: 'my-brand', pubDir: pub, apiSetup: 'unified' });
  assert.equal(r.wrote, 'wrangler.toml');
  let toml = fs.readFileSync(r.file, 'utf8');
  assert.match(toml, /^name = "my-brand-publisher"$/m); assert.match(toml, /bucket_name = "my-brand-reels"/);
  assert.match(toml, /API_SETUP = "unified"/); assert.match(toml, /PUBLISH_MODE_INSTAGRAM = "dry_run"/); assert.match(toml, /MODE = "dry_run"/);
  assert.match(toml, /crons = \["\*\/5 \* \* \* \*"\]/);
  assert.ok(!toml.includes('{{'));
  assert.throws(() => writeToml({ slug: 'my-brand', pubDir: pub, kvId: 'nope' }), /32-character/);
  assert.equal(writeToml({ slug: 'my-brand', pubDir: pub, kvId: 'a'.repeat(32) }).wrote, 'kv id');
  toml = fs.readFileSync(r.file, 'utf8');
  assert.match(toml, /id = "a{32}"/);
  fs.writeFileSync(r.file, toml.replace('PUBLISH_MODE_INSTAGRAM = "dry_run"', 'PUBLISH_MODE_INSTAGRAM = "live"'));
  assert.equal(writeToml({ slug: 'my-brand', pubDir: pub }).wrote, null);                // never overwritten
  assert.match(fs.readFileSync(r.file, 'utf8'), /PUBLISH_MODE_INSTAGRAM = "live"/);
  const s = steps({ slug: 'my-brand', configDir: '/cfg' });
  for (const cmd of ['npx wrangler login', 'npx wrangler kv namespace create my-brand-kv', 'Storage & databases, R2, Overview', 'npx wrangler r2 bucket create my-brand-reels', 'node scripts/setup.mjs subscribe', 'node scripts/setup.mjs secrets --dry-run', 'node scripts/setup.mjs secrets', 'node scripts/setup.mjs deploy', 'cron triggers', 'node scripts/setup.mjs --url', path.join('/cfg', 'publisher-my-brand.json'), 'node scripts/setup.mjs check']) assert.ok(s.includes(cmd), cmd);
  assert.ok(s.indexOf('setup.mjs deploy') < s.indexOf('setup.mjs secrets'), 'the Worker exists before secrets are sent');
  assert.ok(!/\n\s*\n\s*\n/.test(s), 'no stray blank lines');
  assert.ok(!steps({ slug: 'b', kvReady: true }).includes('kv namespace create'));
  assert.equal(names('x').worker, 'x-publisher'); assert.equal(names('x').kv, 'x-kv');
  assert.ok(s.indexOf('R2, Overview') < s.indexOf('r2 bucket create'), 'R2 is turned on before the bucket is made');
  assert.match(fs.readFileSync(r.file, 'utf8'), /binding = "KV"/);                        // the binding stays KV for older setups
  assert.throws(() => writeToml({ slug: 'fb', pubDir: tmp('pub-'), apiSetup: 'facebook' }), /needs Instagram Login .* or Unified Login/);
  assert.ok(!/\u2014/.test(s));
});
test('setup check: asks again once when Cloudflare has not picked up a new secret yet', async () => {
  const { ws, cfg } = workspace();
  const answers = [{ brand: 'testbrand', platforms: { threads: { configured: false, mode: 'dry_run' } } }, { brand: 'testbrand', platforms: { threads: { configured: true, mode: 'dry_run' } } }];
  let calls = 0;
  const fetchImpl = async () => new Response(JSON.stringify(answers[Math.min(calls++, 1)]), { status: 200, headers: { 'content-type': 'application/json' } });
  const out = [];
  await check({ root: ws, fetchImpl, configDir: cfg, log: (l) => out.push(l), settle: 5 });
  assert.equal(calls, 2);
  assert.match(out.join('\n'), /can take a few seconds to pick up new secrets/);
  assert.match(out.join('\n'), /threads\s+connected, dry run/);
  calls = 0; await check({ root: ws, fetchImpl, configDir: cfg, log: quiet });                // without settle (tests, scripts) it asks once
  assert.equal(calls, 1);
});
test('setup check: asks GET /admin with the key and prints no secret', async () => {
  const { ws, cfg } = workspace();
  const out = [];
  const e = env({ KV: kv() });
  const a = await check({ root: ws, fetchImpl: workerFetch(e), configDir: cfg, log: (s) => out.push(s) });
  assert.equal(a.brand, 'testbrand');
  assert.match(out.join('\n'), /instagram\s+connected, LIVE/);
  assert.ok(!out.join('\n').includes(KEY));
  const bad = tmp('cfg-');
  fs.writeFileSync(path.join(bad, 'publisher-testbrand.json'), JSON.stringify({ url: 'https://pub.example', admin_key: 'wrong' }));
  await assert.rejects(check({ root: ws, fetchImpl: workerFetch(e), configDir: bad, log: quiet }), /refused the admin key/);
});

test('setup follow-check: uses the newest person who messaged, or an id, and says plainly what Meta answered', async () => {
  const { ws, cfg } = workspace();
  const e = env({ KV: kv() }); const out = []; const log = (s) => out.push(s);
  await assert.rejects(followCheck({ root: ws, fetchImpl: workerFetch(e), configDir: cfg, log }), /nobody has messaged/);
  await e.KV.put('message:m1', JSON.stringify({ kind: 'message', direction: 'received', from_id: '123456', at: '2026-11-11T10:00:00Z' }), { metadata: { kind: 'message', direction: 'received', from_id: '123456', at: '2026-11-11T10:00:00Z' } });
  const real = globalThis.fetch;
  try {
    globalThis.fetch = meta({ follows: { 123456: true } });
    let r = await followCheck({ root: ws, fetchImpl: workerFetch(e), configDir: cfg, log });
    assert.equal(r.follows, true); assert.match(out.join('\n'), /ending 3456/); assert.match(out.join('\n'), /follows the account/);
    globalThis.fetch = meta({ follows: { 123456: false } });
    out.length = 0; r = await followCheck({ root: ws, id: '123456', fetchImpl: workerFetch(e), configDir: cfg, log });
    assert.equal(r.follows, false); assert.match(out.join('\n'), /does NOT follow/);
    globalThis.fetch = meta({ follows: { 123456: 'missing' } });
    out.length = 0; r = await followCheck({ root: ws, id: '123456', fetchImpl: workerFetch(e), configDir: cfg, log });
    assert.equal(r.follows, null); assert.match(out.join('\n'), /did not answer/);
  } finally { globalThis.fetch = real; }
  assert.ok(!out.join('\n').includes('IGTOKEN123'));
});

test('setup secrets: read from the token files, sent on stdin, never printed, app secret removed after', () => {
  const cfg = tmp('cfg-');
  const w = (n, d) => fs.writeFileSync(path.join(cfg, `${n}-sb.json`), JSON.stringify(d));
  w('instagram', { access_token: 'IGSECRETTOKEN1', ig_user_id: '1784' });
  w('facebook', { page_id: '55', user_token: 'SHORTLIVED', app_id: '1', app_secret: 'x' });    // check not run yet
  w('threads', { access_token: 'THSECRETTOKEN1', user_id: '77' });
  w('publisher', { url: 'https://sb-publisher.me.workers.dev', app_secret: 'APPSECRET123' });
  const out = []; const calls = [];
  const run = (name, value, cwd) => { calls.push({ name, value, cwd }); return { status: 0, stdout: `Success! Uploaded secret ${name} (${value})`, stderr: '' }; };
  // a dry run sends nothing and makes nothing
  const dry = sendSecrets({ slug: 'sb', configDir: cfg, dryRun: true, run, log: (l) => out.push(l), pubDir: '/pub' });
  assert.equal(calls.length, 0); assert.equal(dry.sent.length, 0);
  assert.equal(JSON.parse(fs.readFileSync(path.join(cfg, 'publisher-sb.json'), 'utf8')).admin_key, undefined);
  assert.match(out.join('\n'), /ADMIN_KEY\s+would be made now .* and sent/);                 // not "skipped": the real run makes and sends it
  assert.deepEqual(dry.skipped.filter((n) => ['ADMIN_KEY', 'VERIFY_TOKEN'].includes(n)), []);
  const r = sendSecrets({ slug: 'sb', configDir: cfg, run, log: (l) => out.push(l), pubDir: '/pub' });
  assert.deepEqual(r.sent, ['ADMIN_KEY', 'VERIFY_TOKEN', 'APP_SECRET', 'IG_USER_ID', 'IG_TOKEN', 'THREADS_USER_ID', 'THREADS_TOKEN']);
  assert.deepEqual(r.skipped, ['FB_PAGE_ID', 'FB_PAGE_TOKEN', 'YT_CLIENT_ID', 'YT_CLIENT_SECRET', 'YT_REFRESH_TOKEN', 'TIKTOK_CLIENT_KEY', 'TIKTOK_CLIENT_SECRET', 'TIKTOK_REFRESH_TOKEN', 'X_CLIENT_ID', 'X_CLIENT_SECRET', 'X_REFRESH_TOKEN']);   // the Facebook check has not swapped the token yet; YouTube and TikTok are not connected
  assert.equal(calls.find((c) => c.name === 'IG_TOKEN').value, 'IGSECRETTOKEN1'); assert.equal(calls[0].cwd, '/pub');
  const pub = JSON.parse(fs.readFileSync(path.join(cfg, 'publisher-sb.json'), 'utf8'));
  assert.match(pub.admin_key, /^[0-9a-f]{64}$/); assert.match(pub.verify_token, /^[0-9a-f]{64}$/);
  assert.equal(pub.app_secret, undefined); assert.equal(pub.url, 'https://sb-publisher.me.workers.dev');
  if (process.platform !== 'win32') assert.equal(fs.statSync(path.join(cfg, 'publisher-sb.json')).mode & 0o777, 0o600);
  const text = out.join('\n');
  for (const secret of ['IGSECRETTOKEN1', 'THSECRETTOKEN1', 'APPSECRET123', pub.admin_key, pub.verify_token]) assert.ok(!text.includes(secret), 'a value was printed');
  // the same keys are kept on a second run; --only sends just those
  calls.length = 0;
  sendSecrets({ slug: 'sb', configDir: cfg, run, only: ['ADMIN_KEY'], log: quiet, pubDir: '/pub' });
  assert.deepEqual(calls.map((c) => c.name), ['ADMIN_KEY']); assert.equal(calls[0].value, pub.admin_key);
  // a wrangler failure is reported without the value
  const bad = []; sendSecrets({ slug: 'sb', configDir: cfg, only: ['IG_TOKEN'], run: (n, v) => ({ status: 1, stdout: '', stderr: `not logged in, value ${v}` }), log: (l) => bad.push(l), pubDir: '/pub' });
  assert.match(bad.join(), /IG_TOKEN\s+NOT sent: not logged in, value \*\*\*/);
  assert.equal(secretPlan({ slug: 'sb', configDir: cfg, make: false }).rows.length, 18);
});

test('setup --url saves the address next to the admin key', () => {
  const cfg = tmp('cfg-');
  fs.writeFileSync(path.join(cfg, 'publisher-u.json'), JSON.stringify({ admin_key: 'k' }));
  saveUrl({ slug: 'u', url: 'https://u-publisher.me.workers.dev/', configDir: cfg });
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(cfg, 'publisher-u.json'), 'utf8')), { admin_key: 'k', url: 'https://u-publisher.me.workers.dev' });
  assert.throws(() => saveUrl({ slug: 'u', url: 'not a url', configDir: cfg }), /--url takes/);
  assert.deepEqual(connection('u', cfg), { file: path.join(cfg, 'publisher-u.json'), url: 'https://u-publisher.me.workers.dev', key: 'k' });
});

// ---------- audit fixes ----------
test('--now schedules two minutes from now, and not together with --at', () => {
  const now = Date.now();
  const c = checkReel(workspace().reel, { now: true }, now);
  assert.equal(c.at.getTime(), now + 120000);
  assert.match(checkReel(workspace().reel, { now: true, at: future() }, now).problems.join(), /one of --now/);
});

test('dry run first: a reel can be scheduled in dry run before autopilot.post is on; live still needs it', async () => {
  const w = workspace({ post: false });
  const dry = env({ PUBLISH_MODE: 'dry_run' });
  const out = [];
  const r = await scheduleReel(w.reel, { at: future(), yes: true }, { fetchImpl: workerFetch(dry), configDir: w.cfg, log: (l) => out.push(l) });
  assert.equal(r.mode, 'dry_run');
  assert.match(out.join('\n'), /stays a dry run, even if the publisher goes live/);
  const live = env();
  await assert.rejects(scheduleReel(workspace({ post: false }).reel, { at: future(), yes: true }, { fetchImpl: workerFetch(live), configDir: w.cfg, log: quiet }), /autopilot\.post is not true.*a dry run can be scheduled without it/);
  await assert.rejects(scheduleReel(workspace({ post: false }).reel, { at: future(), preview: true }, { fetchImpl: workerFetch(live), configDir: w.cfg, log: quiet }), /autopilot\.post/);
  assert.equal(live.MEDIA.m.size, 0);
});

test('schedule: when the publisher refuses the post, the files just uploaded are deleted again', async () => {
  const { reel, cfg } = workspace();
  const e = env();
  const wf = workerFetch(e);
  const f = async (url, init = {}) => (new URL(url).pathname === '/admin/schedule' ? new Response(JSON.stringify({ error: 'refused for the test' }), { status: 400 }) : wf(url, init));
  await assert.rejects(scheduleReel(reel, { at: future(), yes: true }, { fetchImpl: f, configDir: cfg, log: quiet }), /Not scheduled \(the uploaded files were deleted again\): POST \/admin\/schedule: 400 refused for the test/);
  assert.equal(e.MEDIA.m.size, 0);
  assert.equal([...e.KV.m.keys()].filter((k) => k.startsWith('upload:')).length, 0);
  assert.doesNotMatch(fs.readFileSync(path.join(reel, 'approvals.md'), 'utf8'), /Scheduled on/);
});

test('forget.mjs: asks until done, then removes the person from inbox-log.md and publisher.json', async () => {
  const { ws, cfg } = workspace();
  const e = env();
  await e.KV.put('lead:c1', JSON.stringify({ kind: 'lead', username: 'fan', from_id: '123', at: '2026-11-09T15:30:00.000Z' }));
  await e.KV.put('message:m1', JSON.stringify({ kind: 'message', from_id: '123', to_id: '999', at: '2026-11-09T15:31:00.000Z' }));
  fs.writeFileSync(path.join(ws, 'brand', 'inbox-log.md'), '# inbox-log.md\n\n- 2026-11-09 15:30 Automatic reply to @fan on comment c1 (rule guide): public reply and DM sent by the publisher\n- 2026-11-09 15:40 Replied to @fanatic: "hi" (reply 1)\n- 2026-11-09 15:41 DM to @123: "hi"\n');
  fs.writeFileSync(path.join(ws, 'brand', 'publisher.json'), JSON.stringify({ inbox: { messages: [{ from_id: '123' }, { from_id: '5' }], replies: { sent: [{ username: 'fan' }], errors: [] } } }));
  const out = [];
  const r = await forget('@fan', { root: ws, fetchImpl: workerFetch(e), configDir: cfg, log: (l) => out.push(l) });
  assert.equal(r.removed, 2); assert.deepEqual(r.ids, ['123']); assert.equal(r.lines, 2); assert.equal(r.entries, 2);
  const log = fs.readFileSync(path.join(ws, 'brand', 'inbox-log.md'), 'utf8');
  assert.doesNotMatch(log, /@fan /); assert.doesNotMatch(log, /@123/); assert.match(log, /@fanatic/);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(ws, 'brand', 'publisher.json'), 'utf8')).inbox.messages, [{ from_id: '5' }]);
  assert.match(out.join('\n'), /Removed 2 line\(s\) about them from brand\/inbox-log\.md/);
});

test('the scripts run when reached through a symlink', () => {
  const dir = tmp('link-');
  const scripts = path.dirname(fileURLToPath(new URL('../scripts/forget.mjs', import.meta.url)));
  fs.symlinkSync(scripts, path.join(dir, 'scripts'), 'dir');
  const linked = path.join(dir, 'scripts', 'forget.mjs');
  assert.equal(isMain(new URL('../scripts/forget.mjs', import.meta.url).href, linked), true);
  assert.equal(isMain(new URL('../scripts/pull.mjs', import.meta.url).href, linked), false);
  const r = spawnSync(process.execPath, [linked], { cwd: dir, encoding: 'utf8' });          // no brand folder here: main() ran
  assert.match(r.stderr, /Run this inside the brand folder/);
});

test('setup secrets: a shared token file is used, its ids are not; the brand\'s ids file is', () => {
  const cfg = tmp('cfg-');
  fs.writeFileSync(path.join(cfg, 'instagram.json'), JSON.stringify({ access_token: 'SHAREDIG', ig_user_id: 'OTHER_BRANDS_ID' }));
  fs.writeFileSync(path.join(cfg, 'threads.json'), JSON.stringify({ access_token: 'SHAREDTH', user_id: 'OTHER_TH' }));
  fs.writeFileSync(path.join(cfg, 'facebook.json'), JSON.stringify({ access_token: 'SHAREDFB', page_id: 'OTHER_PAGE' }));
  const plan = () => Object.fromEntries(secretPlan({ slug: 'sb', configDir: cfg, make: false }).rows.map((r) => [r.name, r]));
  let p = plan();
  assert.equal(p.IG_TOKEN.value, 'SHAREDIG'); assert.equal(p.IG_USER_ID.value, '');           // never the shared file's id
  assert.equal(p.IG_USER_ID.from, path.join(cfg, 'instagram-sb.ids.json'));
  assert.match(p.IG_USER_ID.why, /instagram-sb\.ids\.json/);
  assert.equal(p.THREADS_TOKEN.value, 'SHAREDTH'); assert.equal(p.THREADS_USER_ID.value, '');
  assert.equal(p.FB_PAGE_TOKEN.value, ''); assert.equal(p.FB_PAGE_ID.value, '');              // a Page token is per brand only
  fs.writeFileSync(path.join(cfg, 'instagram-sb.ids.json'), JSON.stringify({ ig_user_id: '1784' }));
  fs.writeFileSync(path.join(cfg, 'threads-sb.ids.json'), JSON.stringify({ user_id: '77' }));
  p = plan();
  assert.equal(p.IG_USER_ID.value, '1784'); assert.equal(p.THREADS_USER_ID.value, '77');
  fs.writeFileSync(path.join(cfg, 'instagram-sb.json'), JSON.stringify({ access_token: 'OWNIG', ig_user_id: '42' }));   // the brand's own file wins
  p = plan();
  assert.equal(p.IG_TOKEN.value, 'OWNIG'); assert.equal(p.IG_USER_ID.value, '42'); assert.equal(p.IG_USER_ID.from, path.join(cfg, 'instagram-sb.json'));
});

test('setup secrets: a PASTE- placeholder is skipped and named, never sent', () => {
  const cfg = tmp('cfg-');
  fs.writeFileSync(path.join(cfg, 'instagram-ph.json'), JSON.stringify({ access_token: 'PASTE-YOUR-TOKEN-HERE', ig_user_id: '1784' }));
  fs.writeFileSync(path.join(cfg, 'publisher-ph.json'), JSON.stringify({ app_secret: 'PASTE-THE-APP-SECRET' }));
  const calls = []; const out = [];
  const r = sendSecrets({ slug: 'ph', configDir: cfg, run: (n, v) => { calls.push(n); return { status: 0, stdout: '', stderr: '' }; }, log: (l) => out.push(l), pubDir: '/pub' });
  assert.ok(r.skipped.includes('IG_TOKEN') && r.skipped.includes('APP_SECRET'));
  assert.ok(!calls.includes('IG_TOKEN') && !calls.includes('APP_SECRET'));
  assert.match(out.join('\n'), /IG_TOKEN\s+skipped: .*PASTE-\.\.\. placeholder/);
});

test('setup subscribe: turns on the account\'s notifications on the right host, token only in the header', async () => {
  const cfg = tmp('cfg-');
  const calls = [];
  const ok = async (url, init) => { calls.push({ url, init }); return { ok: true, status: 200, json: async () => ({ success: true }) }; };
  // Instagram Login: graph.instagram.com, comments and messages
  fs.writeFileSync(path.join(cfg, 'instagram-ig.json'), JSON.stringify({ access_token: 'IGTOKENSECRET', ig_user_id: '1784' }));
  const out = [];
  const a = await subscribe({ slug: 'ig', configDir: cfg, fetchImpl: ok, log: (l) => out.push(l) });
  assert.equal(calls[0].url, 'https://graph.instagram.com/v27.0/1784/subscribed_apps');
  assert.equal(calls[0].init.method, 'POST');
  assert.equal(calls[0].init.headers.Authorization, 'Bearer IGTOKENSECRET');
  assert.equal(new URLSearchParams(calls[0].init.body).get('subscribed_fields'), 'comments,messages,messaging_postbacks');
  assert.ok(!calls[0].url.includes('IGTOKENSECRET') && !calls[0].init.body.includes('IGTOKENSECRET'));
  assert.deepEqual(a.fields, ['comments', 'messages', 'messaging_postbacks']);
  assert.ok(!out.join('\n').includes('IGTOKENSECRET'));
  // Unified Login, shared token file: graph.facebook.com, the brand's own id, mentions too
  fs.writeFileSync(path.join(cfg, 'instagram.json'), JSON.stringify({ access_token: 'SUATSECRET', login: 'unified', ig_user_id: '999' }));
  fs.writeFileSync(path.join(cfg, 'instagram-un.ids.json'), JSON.stringify({ ig_user_id: '1785' }));
  await subscribe({ slug: 'un', configDir: cfg, fetchImpl: ok, log: quiet });
  assert.equal(calls[1].url, 'https://graph.facebook.com/v27.0/1785/subscribed_apps');
  assert.equal(new URLSearchParams(calls[1].init.body).get('subscribed_fields'), 'comments,mentions,messages,messaging_postbacks');
  // a dry run sends nothing
  const before = calls.length;
  const d = await subscribe({ slug: 'un', configDir: cfg, fetchImpl: ok, dryRun: true, log: quiet });
  assert.equal(calls.length, before); assert.equal(d.dryRun, true);
  // Meta's refusal is shown without the token
  const bad = async () => ({ ok: false, status: 400, json: async () => ({ error: { code: 100, message: 'Invalid token IGTOKENSECRET here' } }) });
  await assert.rejects(subscribe({ slug: 'ig', configDir: cfg, fetchImpl: bad, log: quiet }), (e) => e instanceof Plain && !e.message.includes('IGTOKENSECRET') && /did not turn the notifications on/.test(e.message));
  // the older Facebook Login setup, a placeholder, or no account id yet: refused plainly
  fs.writeFileSync(path.join(cfg, 'instagram-fb.json'), JSON.stringify({ access_token: 'X', login: 'facebook', ig_user_id: '1' }));
  await assert.rejects(subscribe({ slug: 'fb', configDir: cfg, fetchImpl: ok, log: quiet }), /needs Instagram Login .* or Unified Login/);
  assert.equal(loginOf('fb', cfg).login, 'facebook');
  fs.writeFileSync(path.join(cfg, 'instagram-ph.json'), JSON.stringify({ access_token: 'PASTE-YOUR-TOKEN-HERE', ig_user_id: '1' }));
  await assert.rejects(subscribe({ slug: 'ph', configDir: cfg, fetchImpl: ok, log: quiet }), /has no token yet/);
  fs.writeFileSync(path.join(cfg, 'instagram-noid.json'), JSON.stringify({ access_token: 'T' }));
  await assert.rejects(subscribe({ slug: 'noid', configDir: cfg, fetchImpl: ok, log: quiet }), /account id is not saved yet/);
});

// ---------- the brand's fixed platforms and the plan's time (1.16.0) ----------
function withBrand(ws, patch) {
  const f = path.join(ws, 'brand', 'brand.json');
  const b = JSON.parse(fs.readFileSync(f, 'utf8'));
  fs.writeFileSync(f, JSON.stringify({ ...b, ...patch, posting: { ...b.posting, ...(patch.posting || {}) } }));
}
const planMd = (rows) => `# plan.md\n\n## Week of 2026-11-30\n\n| Date | Topic | Goal | Angle | Reel (folder) | Notes |\n|---|---|---|---|---|---|\n${rows.join('\n')}\n\n## Week of 2026-12-07\n\n| Date | Topic | Reel (folder) |\n|---|---|---|\n| 2026-12-07 08:00 | later | other |\n`;

test('zonedIso gives the offset of that zone on that day, daylight saving included', () => {
  assert.equal(zonedIso('2026-11-12', '13:00', 'America/Toronto'), '2026-11-12T13:00:00-05:00');
  assert.equal(zonedIso('2026-07-12', '08:30', 'America/Toronto'), '2026-07-12T08:30:00-04:00');
  assert.equal(zonedIso('2026-03-08', '08:00', 'America/Toronto'), '2026-03-08T08:00:00-04:00');     // the morning clocks went forward
  assert.equal(zonedIso('2026-11-12', '9:05', 'UTC'), '2026-11-12T09:05:00+00:00');
  assert.equal(zonedIso('2026-11-12', '25:00', 'UTC'), null);
  assert.equal(zonedIso('2026-11-12', '09:00', 'Not/AZone'), null);
});

test('plan rows are read across weekly tables, and a reel finds its own row', () => {
  const { ws, reel } = workspace();
  const day = new Date(Date.now() + 5 * 864e5).toISOString().slice(0, 10);
  fs.writeFileSync(path.join(ws, 'brand', 'plan.md'), planMd([`| ${day} 13:00 | topic | save | x | r | note |`, `| ${day} 16:00 | other topic | save | x | \`reels/zz\` | |`]));
  assert.equal(planRows(fs.readFileSync(path.join(ws, 'brand', 'plan.md'), 'utf8')).length, 3);
  const slot = planSlot(ws, reel);
  assert.equal(slot.date, day); assert.equal(slot.time, '13:00');
  assert.match(planSlot(ws, path.join(ws, 'reels', 'nope')).problem, /no row for nope/);
});

test('posting.platforms is the default, --platforms overrides it, and a bad name is named', () => {
  const { ws, reel } = workspace();
  const all = ['instagram', 'facebook', 'threads', 'youtube', 'tiktok'];
  assert.deepEqual(checkReel(reel, { at: future() }).platforms, all);                                  // no setting: every platform
  assert.equal(checkReel(reel, { at: future() }).platformsFrom, 'all');
  const narrowed = checkReel(reel, { at: future(), _connected: ['instagram', 'tiktok'] });              // ...that the publisher has connected
  assert.deepEqual(narrowed.platforms, ['instagram', 'tiktok']); assert.deepEqual(narrowed.skipped, ['facebook', 'threads', 'youtube', 'x']);
  assert.match(checkReel(reel, { at: future(), _connected: [] }).problems.join(), /no platform connected/);
  withBrand(ws, { posting: { platforms: ['instagram', 'facebook', 'threads'] } });
  const c = checkReel(reel, { at: future() });
  assert.deepEqual(c.platforms, ['instagram', 'facebook', 'threads']); assert.equal(c.platformsFrom, 'brand');
  assert.deepEqual(checkReel(reel, { at: future(), platforms: 'instagram' }).platforms, ['instagram']);
  assert.equal(checkReel(reel, { at: future(), platforms: 'instagram' }).platformsFrom, 'flag');
  withBrand(ws, { posting: { platforms: ['instagram', 'myspace'] } });
  assert.match(checkReel(reel, { at: future() }).problems.join(), /unknown platform "myspace" in brand.json -> posting.platforms/);
});

test('--from-plan takes the time from the reel\'s plan row, and refuses without one', () => {
  const { ws, reel } = workspace();
  const day = new Date(Date.now() + 5 * 864e5).toISOString().slice(0, 10);
  fs.writeFileSync(path.join(ws, 'brand', 'plan.md'), planMd([`| ${day} 13:00 | topic | save | x | r | |`]));
  const c = checkReel(reel, { 'from-plan': true });
  assert.deepEqual(c.problems, []);
  assert.match(c.atStr, new RegExp(`^${day}T13:00:00-0[45]:00$`)); assert.equal(c.fromPlan.time, '13:00');
  assert.match(checkReel(reel, { 'from-plan': true, at: future() }).problems.join(), /--at or --from-plan, not both/);
  fs.writeFileSync(path.join(ws, 'brand', 'plan.md'), planMd([`| ${day} | topic | save | x | r | |`]));
  assert.match(checkReel(reel, { 'from-plan': true }).problems.join(), /date \(.*\) but no time/);
  fs.writeFileSync(path.join(ws, 'brand', 'plan.md'), planMd(['| 2020-01-02 09:00 | topic | save | x | r | |']));
  assert.match(checkReel(reel, { 'from-plan': true }).problems.join(), /already passed/);
  fs.writeFileSync(path.join(ws, 'brand', 'plan.md'), planMd([`| ${day} 13:00 | topic | save | x | someone-else | |`]));
  assert.match(checkReel(reel, { 'from-plan': true }).problems.join(), /no row for r/);
  withBrand(ws, { posting: { timezone: '' } });
  assert.match(checkReel(reel, { 'from-plan': true }).problems.join(), /posting.timezone is not set/);
  assert.match(checkReel(reel, {}).problems.join(), /--at needs a date.*--from-plan/);                  // neither flag
});

test('scheduling with --from-plan and the brand platforms posts them, and the preview says where they came from', async () => {
  const { ws, reel, cfg } = workspace();
  const day = new Date(Date.now() + 5 * 864e5).toISOString().slice(0, 10);
  fs.writeFileSync(path.join(ws, 'brand', 'plan.md'), planMd([`| ${day} 16:00 | topic | save | x | r | |`]));
  withBrand(ws, { posting: { platforms: ['instagram', 'facebook', 'threads'] } });
  const sent = [], logs = [];
  const fetchImpl = async (url, o = {}) => {
    const u = new URL(url);
    if (u.pathname === '/admin') return Response.json({ platforms: { instagram: { configured: true, mode: 'dry_run' }, facebook: { configured: true, mode: 'dry_run' }, threads: { configured: true, mode: 'dry_run' } }, api_setup: 'unified' });
    if (u.pathname === '/admin/upload') return Response.json({ key: `k${sent.length}` });
    if (u.pathname === '/admin/schedule') { sent.push(JSON.parse(o.body)); return Response.json({ id: 'abcdef012345', mode: 'dry_run' }); }
    return Response.json({});
  };
  const r = await scheduleReel(reel, { 'from-plan': true, preview: true }, { fetchImpl, configDir: cfg, log: (x) => logs.push(x) });
  assert.equal(r.preview, true);
  const text = logs.join('\n');
  assert.match(text, /\[from brand\/plan.md: .* 16:00\]/); assert.match(text, /instagram, facebook, threads {2}\[from brand.json -> posting.platforms\]/);
  await scheduleReel(reel, { 'from-plan': true, yes: true }, { fetchImpl, configDir: cfg, log: quiet });
  assert.deepEqual(sent[0].platforms, ['instagram', 'facebook', 'threads']);
  assert.match(sent[0].at, new RegExp(`^${day}T16:00:00-0[45]:00$`));
});

// ---------- YouTube and TikTok: default to every connected platform, secrets, sign-in ----------
const videoEnv = (x = {}) => env({
  YT_CLIENT_ID: 'ytclient', YT_CLIENT_SECRET: 'ytsecret123', YT_REFRESH_TOKEN: 'ytrefresh123',
  TIKTOK_CLIENT_KEY: 'ttkey', TIKTOK_CLIENT_SECRET: 'ttsecret123', TIKTOK_REFRESH_TOKEN: 'ttrefresh123', ...x,
});

test('schedule with no platforms goes to every connected platform, and says what a TikTok draft is', async () => {
  const { reel, cfg } = workspace({ platformTexts: { youtube: 'A title for the Short\n\nWhat it is about' } });
  const e = videoEnv({ PUBLISH_MODE: 'dry_run' });
  const out = [];
  const r = await scheduleReel(reel, { at: future(), yes: true }, { fetchImpl: workerFetch(e), configDir: cfg, log: (s) => out.push(s) });
  const post = JSON.parse(await e.KV.get(`post:${r.id}`));
  assert.deepEqual(post.platforms, ['instagram', 'facebook', 'threads', 'youtube', 'tiktok']);
  const text = out.join('\n');
  assert.match(text, /platforms   instagram, facebook, threads, youtube, tiktok  \[every platform the publisher has connected\]/);
  assert.match(text, /youtube     a Short, public; title: A title for the Short/);
  assert.match(text, /tiktok      a draft in the TikTok inbox: you tap the notification/);
  assert.equal(post.text.youtube, 'A title for the Short\n\nWhat it is about'); assert.equal(post.text.tiktok, 'Save this for later. #reels');
  assert.equal(post.options.tiktok_mode, 'draft'); assert.equal(post.options.youtube_privacy, 'public');

  // a platform that is not connected is left out and named, not a reason to stop
  const e2 = env({ PUBLISH_MODE: 'dry_run' }); const w2 = workspace();
  const out2 = [];
  const r2 = await scheduleReel(w2.reel, { at: future(), yes: true }, { fetchImpl: workerFetch(e2), configDir: w2.cfg, log: (s) => out2.push(s) });
  assert.deepEqual(JSON.parse(await e2.KV.get(`post:${r2.id}`)).platforms, ['instagram', 'facebook', 'threads']);
  assert.match(out2.join('\n'), /not connected  youtube, tiktok, x \(left out/);
  // asking for one that is not connected still stops
  await assert.rejects(scheduleReel(w2.reel, { at: future(), platforms: 'youtube', yes: true }, { fetchImpl: workerFetch(e2), configDir: w2.cfg, log: quiet }), /youtube is not connected on the publisher/);
});

test('schedule: YouTube and TikTok options reach the publisher; an unaudited public TikTok direct post is refused with the reason', async () => {
  const { reel, cfg } = workspace();
  const e = videoEnv({ PUBLISH_MODE: 'dry_run' });
  const r = await scheduleReel(reel, { at: future(), yes: true, platforms: 'youtube,tiktok', 'youtube-privacy': 'unlisted', 'tiktok-mode': 'direct', 'ai-generated': true, 'thumb-offset': '1200' }, { fetchImpl: workerFetch(e), configDir: cfg, log: quiet });
  const post = JSON.parse(await e.KV.get(`post:${r.id}`));
  assert.deepEqual(post.options, { ...post.options, youtube_privacy: 'unlisted', tiktok_mode: 'direct', tiktok_privacy: 'SELF_ONLY', ai_generated: true, thumb_offset: 1200 });
  const w2 = workspace();
  await assert.rejects(scheduleReel(w2.reel, { at: future(), yes: true, platforms: 'tiktok', 'tiktok-mode': 'direct', 'tiktok-privacy': 'PUBLIC_TO_EVERYONE' }, { fetchImpl: workerFetch(e), configDir: w2.cfg, log: quiet }), /TikTok has not audited this app/);
  assert.match(checkReel(workspace().reel, { at: future(), platforms: 'youtube', 'youtube-privacy': 'secret' }).problems.join(), /--youtube-privacy/);
  assert.match(checkReel(workspace().reel, { at: future(), platforms: 'tiktok', 'tiktok-mode': 'maybe' }).problems.join(), /--tiktok-mode/);
});

test('setup secrets: the YouTube and TikTok values come from their files; a PASTE-... placeholder is never sent', () => {
  const cfg = tmp('cfg-');
  fs.writeFileSync(path.join(cfg, 'youtube-yt.json'), JSON.stringify({ client_id: 'YTID', client_secret: 'YTSECRETVALUE', refresh_token: 'YTREFRESHVALUE' }));
  fs.writeFileSync(path.join(cfg, 'tiktok-yt.json'), JSON.stringify({ client_key: 'TTKEY', client_secret: 'PASTE-CLIENT-SECRET-HERE' }));
  const calls = []; const out = [];
  const r = sendSecrets({ slug: 'yt', configDir: cfg, only: ['YT_CLIENT_ID', 'YT_CLIENT_SECRET', 'YT_REFRESH_TOKEN', 'TIKTOK_CLIENT_KEY', 'TIKTOK_CLIENT_SECRET', 'TIKTOK_REFRESH_TOKEN'], run: (n, v) => { calls.push(n); return { status: 0, stdout: `ok ${v}`, stderr: '' }; }, log: (l) => out.push(l), pubDir: '/pub' });
  assert.deepEqual(r.sent, ['YT_CLIENT_ID', 'YT_CLIENT_SECRET', 'YT_REFRESH_TOKEN', 'TIKTOK_CLIENT_KEY']);
  assert.deepEqual(r.skipped, ['TIKTOK_CLIENT_SECRET', 'TIKTOK_REFRESH_TOKEN']);
  assert.match(out.join('\n'), /TIKTOK_CLIENT_SECRET\s+skipped: nothing in .*PASTE-\.\.\. placeholder/);
  assert.ok(!out.join('\n').includes('YTSECRETVALUE') && !out.join('\n').includes('YTREFRESHVALUE'));
});

// ---------- YouTube: only an upload-only sign-in goes to Cloudflare, and the Video Kit's file is a fallback ----------
const UP = 'https://www.googleapis.com/auth/youtube.upload';
const SSL = 'https://www.googleapis.com/auth/youtube.force-ssl';
const ytDirs = () => { const base = tmp('yt-'); const cfg = path.join(base, 'bagelunit-reels'); const video = path.join(base, 'bagelunit-video'); fs.mkdirSync(cfg); fs.mkdirSync(video); return { cfg, video }; };
const YT = ['YT_CLIENT_ID', 'YT_CLIENT_SECRET', 'YT_REFRESH_TOKEN'];
const sendYT = (cfg, video, slug = 'yt', dryRun = false) => { const calls = []; const out = []; const r = sendSecrets({ slug, configDir: cfg, videoDir: video, only: YT, dryRun, run: (n, v) => { calls.push([n, v]); return { status: 0, stdout: 'ok', stderr: '' }; }, log: (l) => out.push(l), pubDir: '/pub' }); return { r, calls, out: out.join('\n') }; };

test('setup secrets, YouTube: the Video Kit\'s file is used when the brand has none, but only when it is upload-only', () => {
  // no file of its own: the Video Kit's upload-only sign-in is sent, and the log says where it came from
  let d = ytDirs();
  fs.writeFileSync(path.join(d.video, 'youtube-yt.json'), JSON.stringify({ client_id: 'VID', client_secret: 'VSECRET1', refresh_token: 'VREFRESH1', scope: UP }));
  let x = sendYT(d.cfg, d.video);
  assert.deepEqual(x.r.sent, YT); assert.deepEqual(x.calls.map((c) => c[1]), ['VID', 'VSECRET1', 'VREFRESH1']);
  assert.match(x.out, /Video Kit's upload-only .*bagelunit-video.*youtube-yt\.json/);
  assert.ok(!x.out.includes('VSECRET1') && !x.out.includes('VREFRESH1'));
  // the default folder for a test's config folder is its sibling, never the real ~/.config/bagelunit-video
  assert.equal(secretPlan({ slug: 'yt', configDir: d.cfg, make: false }).rows.find((r) => r.name === 'YT_REFRESH_TOKEN').value, 'VREFRESH1');
  // the Video Kit's full sign-in (upload + force-ssl, its default) is never sent: one plain line says what to run
  d = ytDirs();
  fs.writeFileSync(path.join(d.video, 'youtube-yt.json'), JSON.stringify({ client_id: 'VID', client_secret: 'VSECRET1', refresh_token: 'VREFRESH1', scope: `${UP} ${SSL}` }));
  x = sendYT(d.cfg, d.video);
  assert.deepEqual(x.calls, []); assert.deepEqual(x.r.refused, YT); assert.deepEqual(x.r.sent, []);
  assert.match(x.out, /YT_CLIENT_ID\s+NOT sent: .*holds more than uploading \(youtube\.force-ssl\).*node publisher\/scripts\/video-login\.mjs youtube {2}for an upload-only sign-in/);
  assert.equal(x.out.match(/video-login\.mjs youtube/g).length, 1, 'the line is said once, not three times');
  assert.match(sendYT(d.cfg, d.video, 'yt', true).out, /YT_REFRESH_TOKEN\s+would NOT be sent/);
  // a Video Kit file that does not say its scope is not trusted either
  fs.writeFileSync(path.join(d.video, 'youtube-yt.json'), JSON.stringify({ client_id: 'VID', client_secret: 'VSECRET1', refresh_token: 'VREFRESH1' }));
  assert.match(sendYT(d.cfg, d.video).out, /does not say which permissions it holds/);
  // the brand's own file wins; a copy of the full sign-in in this kit's folder is refused the same way
  fs.writeFileSync(path.join(d.video, 'youtube-yt.json'), JSON.stringify({ client_id: 'VID', client_secret: 'VSECRET1', refresh_token: 'VREFRESH1', scope: UP }));
  fs.writeFileSync(path.join(d.cfg, 'youtube-yt.json'), JSON.stringify({ client_id: 'OWN', client_secret: 'OSECRET1', refresh_token: 'OREFRESH1', scope: `${UP},${SSL}` }));
  x = sendYT(d.cfg, d.video);
  assert.deepEqual(x.calls, []); assert.match(x.out, /bagelunit-reels.*youtube-yt\.json holds more than uploading/);
  fs.writeFileSync(path.join(d.cfg, 'youtube-yt.json'), JSON.stringify({ client_id: 'OWN', client_secret: 'OSECRET1', refresh_token: 'OREFRESH1', scope: UP }));
  x = sendYT(d.cfg, d.video);
  assert.deepEqual(x.calls.map((c) => c[1]), ['OWN', 'OSECRET1', 'OREFRESH1']); assert.ok(!/Video Kit/.test(x.out));
  // an own file with no token yet (the PASTE-... file video-login made) falls back to the Video Kit's upload-only one
  fs.writeFileSync(path.join(d.cfg, 'youtube-yt.json'), JSON.stringify({ client_id: 'PASTE-CLIENT-ID-HERE', client_secret: 'PASTE-CLIENT-SECRET-HERE' }));
  assert.deepEqual(sendYT(d.cfg, d.video).calls.map((c) => c[1]), ['VID', 'VSECRET1', 'VREFRESH1']);
  // the older own file with no "scope" field (made by this kit's upload-only sign-in) keeps working
  fs.writeFileSync(path.join(d.cfg, 'youtube-yt.json'), JSON.stringify({ client_id: 'OWN', client_secret: 'OSECRET1', refresh_token: 'OREFRESH1' }));
  assert.deepEqual(sendYT(d.cfg, d.video).r.sent, YT);
});

test('video-login, YouTube: asks for youtube.upload only, borrows only the Video Kit\'s client, and keeps no token that can do more', async () => {
  const { login, readCredentials } = await import('../scripts/video-login.mjs');
  const d = ytDirs();
  fs.writeFileSync(path.join(d.video, 'youtube-vk.json'), JSON.stringify({ client_id: 'VID', client_secret: 'VSECRET1', refresh_token: 'VREFRESH1', scope: `${UP} ${SSL}` }));
  const c = readCredentials('youtube', 'vk', d.cfg, d.video);
  assert.equal(c.cfg.client_id, 'VID'); assert.equal(c.cfg.refresh_token, undefined); assert.match(c.clientFrom, /bagelunit-video/);
  assert.equal(c.file, path.join(d.cfg, 'youtube-vk.json'));
  const sign = (scope) => {
    let asked = null;
    const fetchImpl = async () => new Response(JSON.stringify({ access_token: 'A', refresh_token: 'NEW-REFRESH-1', scope }));
    const open = async (url) => { const u = new URL(url); asked = u.searchParams.get('scope'); const b = new URL(u.searchParams.get('redirect_uri')); b.searchParams.set('code', 'C'); b.searchParams.set('state', u.searchParams.get('state')); await fetch(b); };
    const out = [];
    return { p: login('youtube', { slug: 'vk', configDir: d.cfg, videoDir: d.video, fetchImpl, open: (u) => { open(u); }, log: (l) => out.push(l) }), asked: () => asked, out };
  };
  // Google answering with more than upload: nothing is saved
  let s = sign(`${UP} ${SSL}`);
  await assert.rejects(s.p, /more than uploading \(youtube\.force-ssl\), so nothing was saved/);
  assert.equal(s.asked(), UP);
  assert.ok(!fs.existsSync(path.join(d.cfg, 'youtube-vk.json')));
  // the upload-only answer is saved in this kit's file; the Video Kit's file is left as it was
  s = sign(UP); await s.p;
  const saved = JSON.parse(fs.readFileSync(path.join(d.cfg, 'youtube-vk.json'), 'utf8'));
  assert.deepEqual([saved.client_id, saved.client_secret, saved.refresh_token, saved.scope], ['VID', 'VSECRET1', 'NEW-REFRESH-1', UP]);
  assert.match(s.out.join('\n'), /client id and secret from the Video Kit's/);
  assert.equal(JSON.parse(fs.readFileSync(path.join(d.video, 'youtube-vk.json'), 'utf8')).refresh_token, 'VREFRESH1');
  assert.deepEqual(sendYT(d.cfg, d.video, 'vk').r.sent, YT);
});

// ---------- deploy: the account's cron triggers first, one more try on 10007 ----------
const fakeWrangler = ({ who = { loggedIn: true, accounts: [{ id: 'acc1', name: 'A' }] }, token = { type: 'oauth', token: 'CF-OAUTH-SECRET' }, deploys = [{ status: 0, stdout: 'Deployed my-brand-publisher\n  https://my-brand-publisher.you.workers.dev\n', stderr: '' }] } = {}) => {
  const calls = []; let n = 0;
  const run = (args) => {
    calls.push(args.join(' '));
    if (args[0] === 'whoami') return who ? { status: 0, stdout: JSON.stringify(who) } : { status: 1, stdout: '{"loggedIn":false}' };
    if (args[0] === 'auth') return { status: 0, stdout: JSON.stringify(token) };
    if (args[0] === 'deploy') return deploys[Math.min(n++, deploys.length - 1)];
    return { status: 1, stdout: '' };
  };
  return { run, calls };
};
const cfApi = (workers) => { const seen = []; const f = async (url, init) => { seen.push({ url, auth: init.headers.Authorization }); const u = new URL(url); const m = u.pathname.match(/\/scripts\/([^/]+)\/schedules$/); if (m) return new Response(JSON.stringify({ success: true, result: { schedules: Array.from({ length: workers[decodeURIComponent(m[1])] || 0 }, () => ({ cron: '*/5 * * * *' })) } })); if (/\/workers\/scripts$/.test(u.pathname)) return new Response(JSON.stringify({ success: true, result: Object.keys(workers).map((id) => ({ id })) })); return new Response('{}', { status: 404 }); }; f.seen = seen; return f; };
const pubWithToml = () => { const pub = tmp('pub-'); fs.copyFileSync(new URL('../wrangler.template.toml', import.meta.url), path.join(pub, 'wrangler.template.toml')); writeToml({ slug: 'my-brand', pubDir: pub, kvId: 'a'.repeat(32) }); return pub; };

test('deploy: counts the cron triggers other workers use on the account and stops before the free plan\'s cap', async () => {
  const pub = pubWithToml();
  assert.equal(cronsIn(fs.readFileSync(path.join(pub, 'wrangler.toml'), 'utf8')), 1);
  assert.equal(FREE_CRON_LIMIT, 5);
  // 4 used by other workers (this publisher's own trigger is not counted twice on a redeploy): 5 of 5, it deploys
  let w = fakeWrangler(); let out = [];
  let fetchImpl = cfApi({ 'other-a': 2, 'other-b': 2, 'no-cron': 0, 'my-brand-publisher': 1 });
  let r = await deploy({ pubDir: pub, run: w.run, fetchImpl, env: {}, log: (l) => out.push(l), retryWait: 0 });
  assert.equal(r.deployed, true); assert.equal(r.crons.used, 4); assert.equal(r.crons.mine, 1);
  assert.match(out.join('\n'), /4 in use by other workers \(other-a 2, other-b 2\); this publisher needs 1\. That makes 5 of the free plan's 5/);
  assert.match(out.join('\n'), /Next: node scripts\/setup\.mjs --url https:\/\/my-brand-publisher\.you\.workers\.dev/);
  assert.ok(fetchImpl.seen.every((s) => s.auth === 'Bearer CF-OAUTH-SECRET') && fetchImpl.seen[0].url.includes('/accounts/acc1/workers/scripts'));
  assert.ok(!out.join('\n').includes('CF-OAUTH-SECRET'));
  // 5 used by others: nothing is deployed, and it says why in plain words; --anyway (Workers Paid) deploys
  w = fakeWrangler(); out = [];
  fetchImpl = cfApi({ 'a': 3, 'b': 2 });
  r = await deploy({ pubDir: pub, run: w.run, fetchImpl, env: {}, log: (l) => out.push(l), retryWait: 0 });
  assert.equal(r.deployed, false); assert.equal(r.capped, true); assert.ok(!w.calls.includes('deploy'));
  assert.match(out.join('\n'), /That makes 6 of the free plan's 5\..*\n.*over the free plan's 5 cron triggers per account.*Nothing was deployed.*deploy --anyway/);
  r = await deploy({ pubDir: pub, run: w.run, fetchImpl, env: {}, anyway: true, log: () => {}, retryWait: 0 });
  assert.equal(r.deployed, true);
  // the account comes from wrangler.toml or CLOUDFLARE_ACCOUNT_ID when the login has several
  const two = { loggedIn: true, accounts: [{ id: 'acc1' }, { id: 'acc2' }] };
  assert.match((await countCrons({ toml: 'name = "x"', run: fakeWrangler({ who: two }).run, fetchImpl: cfApi({}), env: {} })).why, /2 accounts .*account_id/);
  assert.equal((await countCrons({ toml: 'name = "x"', run: fakeWrangler({ who: two }).run, fetchImpl: cfApi({ y: 1 }), env: { CLOUDFLARE_ACCOUNT_ID: 'acc2' } })).accountId, 'acc2');
});

test('deploy: when it cannot count it says so and deploys; "This Worker does not exist" (10007) is tried once more, other errors are not', async () => {
  const pub = pubWithToml();
  // not logged in: a plain warning, then the deploy
  let w = fakeWrangler({ who: null }); let out = [];
  let r = await deploy({ pubDir: pub, run: w.run, fetchImpl: cfApi({}), env: {}, log: (l) => out.push(l), retryWait: 0 });
  assert.equal(r.deployed, true); assert.match(out.join('\n'), /Could not count the cron triggers .*not logged in.*allows 5 for all the account's workers together/);
  // Cloudflare refusing the API call (a token without the permission): a warning with the token blanked out
  const failing = async () => new Response(JSON.stringify({ success: false, errors: [{ message: 'Authentication error CF-OAUTH-SECRET' }] }), { status: 403 });
  out = []; await deploy({ pubDir: pub, run: fakeWrangler().run, fetchImpl: failing, env: {}, log: (l) => out.push(l), retryWait: 0 });
  assert.match(out.join('\n'), /Cloudflare did not answer \(Authentication error \*\*\*\)/); assert.ok(!out.join('\n').includes('CF-OAUTH-SECRET'));
  // 10007 on the first deploy of a new worker, then fine
  const missing = { status: 1, stdout: '', stderr: '✘ [ERROR] A request to the Cloudflare API failed. This Worker does not exist on your account. [code: 10007]' };
  const ok = { status: 0, stdout: 'Uploaded\n https://my-brand-publisher.you.workers.dev', stderr: '' };
  w = fakeWrangler({ deploys: [missing, ok] }); out = [];
  r = await deploy({ pubDir: pub, run: w.run, fetchImpl: cfApi({}), env: {}, log: (l) => out.push(l), retryWait: 0 });
  assert.equal(r.deployed, true); assert.equal(r.tries, 2); assert.equal(w.calls.filter((c) => c === 'deploy').length, 2);
  assert.match(out.join('\n'), /This Worker does not exist" \(code 10007\).*trying once more/);
  // 10007 twice: it stops after the second try
  w = fakeWrangler({ deploys: [missing, missing, ok] });
  await assert.rejects(deploy({ pubDir: pub, run: w.run, fetchImpl: cfApi({}), env: {}, log: () => {}, retryWait: 0 }), /did not finish \(tried twice\)/);
  assert.equal(w.calls.filter((c) => c === 'deploy').length, 2);
  // any other error is not retried; a cron limit error is explained
  w = fakeWrangler({ deploys: [{ status: 1, stdout: '', stderr: 'You have exceeded the limit of 5 cron triggers. [code: 100125]' }] });
  await assert.rejects(deploy({ pubDir: pub, run: w.run, fetchImpl: cfApi({}), env: {}, log: () => {}, retryWait: 0 }), /no cron trigger left \(the free plan allows 5 for all its workers together\)/);
  assert.equal(w.calls.filter((c) => c === 'deploy').length, 1);
  // no wrangler.toml, or no KV id yet: it says what to run first
  await assert.rejects(deploy({ pubDir: tmp('pub-'), run: w.run, log: () => {} }), /run {2}node publisher\/scripts\/setup\.mjs {2}first/);
  const p2 = tmp('pub-'); fs.copyFileSync(new URL('../wrangler.template.toml', import.meta.url), path.join(p2, 'wrangler.template.toml')); writeToml({ slug: 's', pubDir: p2 });
  await assert.rejects(deploy({ pubDir: p2, run: w.run, log: () => {} }), /no KV id/);
});

test('video-login: makes the credentials file, then signs in on this computer and saves the refresh token without printing it', async () => {
  const { login, authorizeUrl, readCredentials } = await import('../scripts/video-login.mjs');
  const cfg = tmp('cfg-');
  assert.throws(() => readCredentials('youtube', 'vl', cfg), /PASTE-\.\.\. in place of the client_id and client_secret/);
  assert.ok(fs.existsSync(path.join(cfg, 'youtube-vl.json')));
  assert.throws(() => readCredentials('youtube', 'vl', cfg), /still needs client_id and client_secret/);
  // a Google "Desktop app" download is read as it is
  fs.writeFileSync(path.join(cfg, 'youtube-vl.json'), JSON.stringify({ installed: { client_id: 'GID', client_secret: 'GSECRET123' } }));
  const out = []; let tokenReq = null;
  const fetchImpl = async (url, init) => { tokenReq = { url, body: Object.fromEntries(new URLSearchParams(init.body)) }; return new Response(JSON.stringify({ access_token: 'A', refresh_token: 'RT-SECRET-VALUE', scope: 'https://www.googleapis.com/auth/youtube.upload' })); };
  // the "browser": reads the sign-in address, checks it, then comes back to the loopback address with a code
  const open = async (url) => {
    const u = new URL(url);
    assert.equal(u.origin + u.pathname, 'https://accounts.google.com/o/oauth2/v2/auth');
    assert.equal(u.searchParams.get('scope'), 'https://www.googleapis.com/auth/youtube.upload');
    assert.equal(u.searchParams.get('access_type'), 'offline'); assert.equal(u.searchParams.get('code_challenge_method'), 'S256');
    const back = new URL(u.searchParams.get('redirect_uri')); assert.equal(back.hostname, '127.0.0.1');
    back.searchParams.set('code', 'CODE123'); back.searchParams.set('state', u.searchParams.get('state'));
    await fetch(back);
  };
  await login('youtube', { slug: 'vl', configDir: cfg, fetchImpl, open: (u) => { open(u); }, log: (l) => out.push(l) });
  assert.equal(tokenReq.url, 'https://oauth2.googleapis.com/token');
  assert.equal(tokenReq.body.code, 'CODE123'); assert.equal(tokenReq.body.client_secret, 'GSECRET123'); assert.ok(tokenReq.body.code_verifier);
  const saved = JSON.parse(fs.readFileSync(path.join(cfg, 'youtube-vl.json'), 'utf8'));
  assert.deepEqual([saved.client_id, saved.client_secret, saved.refresh_token, saved.installed], ['GID', 'GSECRET123', 'RT-SECRET-VALUE', undefined]);
  if (process.platform !== 'win32') assert.equal(fs.statSync(path.join(cfg, 'youtube-vl.json')).mode & 0o777, 0o600);
  assert.ok(!out.join('\n').includes('RT-SECRET-VALUE') && !out.join('\n').includes('GSECRET123'));
  assert.match(out.join('\n'), /setup\.mjs secrets --only YT_REFRESH_TOKEN/);

  // TikTok: a different redirect path, comma-separated scopes, and the code challenge is the HEX of the SHA-256
  fs.writeFileSync(path.join(cfg, 'tiktok-vl.json'), JSON.stringify({ client_key: 'TK', client_secret: 'TS123456' }));
  const url = authorizeUrl('tiktok', { client_key: 'TK' }, { redirect: 'http://127.0.0.1:5000/callback/', state: 's', verifier: 'v'.repeat(50), direct: true });
  const q = new URL(url).searchParams;
  assert.equal(new URL(url).origin + new URL(url).pathname, 'https://www.tiktok.com/v2/auth/authorize/');
  assert.equal(q.get('scope'), 'video.upload,video.publish'); assert.equal(q.get('client_key'), 'TK'); assert.match(q.get('code_challenge'), /^[0-9a-f]{64}$/);
  assert.equal(new URL(authorizeUrl('tiktok', { client_key: 'TK' }, { redirect: 'r', state: 's', verifier: 'v'.repeat(50) })).searchParams.get('scope'), 'video.upload');
  // a wrong state is refused, and nothing is saved
  const evil = async (u) => { const b = new URL(new URL(u).searchParams.get('redirect_uri')); b.searchParams.set('code', 'X'); b.searchParams.set('state', 'wrong'); await fetch(b); };
  await assert.rejects(login('tiktok', { slug: 'vl', configDir: cfg, fetchImpl, open: (u) => { evil(u); }, log: quiet }), /right "state"/);
  assert.equal(JSON.parse(fs.readFileSync(path.join(cfg, 'tiktok-vl.json'), 'utf8')).refresh_token, undefined);
});

test('placeholder-site: makes the two pages for a brand, escapes the text, refuses a used folder, a bad email or no name', async () => {
  const { makeSite } = await import('../scripts/placeholder-site.mjs');
  const out = path.join(tmp('site-'), 'new-site');
  const r = makeSite({ out, name: 'Cake & Co "Bakes"', email: 'hello@cakeandco.example', now: new Date('2026-11-12T12:00:00Z') });
  assert.deepEqual(r.files, ['index.html', 'privacy/index.html', 'style.css', 'wrangler.jsonc', '.assetsignore', 'README.md']);
  const home = fs.readFileSync(path.join(out, 'index.html'), 'utf8'); const priv = fs.readFileSync(path.join(out, 'privacy', 'index.html'), 'utf8');
  assert.match(home, /<h1>Cake &amp; Co &quot;Bakes&quot;<\/h1>/); assert.match(priv, /mailto:hello@cakeandco\.example/); assert.match(priv, /Last updated 12 November 2026/);
  assert.ok(!/\{\{|bagelunit|susanoo/i.test(home + priv), 'no placeholder left, and nothing from any real brand');
  assert.match(priv, /youtube\.upload/); assert.match(priv, /Limited Use/);
  assert.equal(JSON.parse(fs.readFileSync(path.join(out, 'wrangler.jsonc'), 'utf8')).name, 'cake-co-bakes-site');
  assert.match(fs.readFileSync(path.join(out, '.assetsignore'), 'utf8'), /wrangler\.jsonc/);
  assert.throws(() => makeSite({ out, name: 'X', email: 'a@b.co' }), /is not empty/);
  assert.throws(() => makeSite({ out: path.join(tmp('site-'), 'a'), name: 'X', email: 'not-an-email' }), /--email takes/);
  assert.throws(() => makeSite({ out: path.join(tmp('site-'), 'b'), name: ' ', email: 'a@b.co' }), /needs a name/);
});

test('every field filled: the real run stops on an empty field per platform, and the summary lists them', () => {
  const at = future();
  // the unit-test path does not enforce it, but the table is always built
  const loose = checkReel(workspace().reel, { at, platforms: 'instagram,youtube' });
  assert.equal(loose.fields.instagram.find((f) => f.name === 'cover').ok, true);
  assert.equal(loose.fields.youtube.find((f) => f.name === 'tags').ok, false);
  // the command line sets _fields: YouTube needs 3 tags, the cover, a title and a description
  const strict = checkReel(workspace().reel, { at, platforms: 'youtube', _fields: true }).problems.join();
  assert.match(strict, /youtube: tags is not filled/);
  const good = workspace({ platformTexts: { youtube: 'A title\n\nA body of text\nTags: AI news, Claude, ChatGPT' } });
  assert.deepEqual(checkReel(good.reel, { at, platforms: 'youtube', _fields: true }).problems, []);
  // no cover: Instagram, Facebook and YouTube each say so
  const noCover = checkReel(workspace({ cover: false, platformTexts: { youtube: 'A title\n\nBody\nTags: a, b, c' } }).reel, { at, platforms: 'instagram,facebook,youtube', _fields: true }).problems.join();
  assert.match(noCover, /instagram: cover is not filled/); assert.match(noCover, /facebook: cover is not filled/); assert.match(noCover, /youtube: thumbnail is not filled/);
  // Instagram takes 1 to 5 hashtags
  assert.match(checkReel(workspace({ caption: 'No tags here' }).reel, { at, platforms: 'instagram', _fields: true }).problems.join(), /instagram: hashtags is not filled/);
  assert.match(checkReel(workspace({ caption: '#a #b #c #d #e #f' }).reel, { at, platforms: 'instagram', _fields: true }).problems.join(), /instagram: hashtags is not filled/);
});
