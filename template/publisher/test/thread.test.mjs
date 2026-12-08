// Text threads on X and Threads (no video): any number of posts, each a reply to the one before it.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import worker from '../src/worker.js';
import { runDue } from '../src/publish.js';
import { checkThread, THREAD_MAX } from '../src/limits.js';
import { checkReel, checkThreadPlan, scheduleThread, threadParts } from '../scripts/schedule.mjs';
import { env as baseEnv, schedule, soon, workerFetch, mp4, upload } from './helpers.mjs';

const LATER = () => Date.now() + 120000;
const env = (x = {}) => baseEnv({ X_CLIENT_ID: 'xid', X_CLIENT_SECRET: 'xsecret123', X_REFRESH_TOKEN: 'xrefresh1', PUBLISH_MODE_X: 'live', PUBLISH_MODE_THREADS: 'live', X_HANDLE: 'yourhandle', ...x });
const posts = (n, p = 'Post') => Array.from({ length: n }, (_, i) => `${p} ${i + 1} of the story.`);

async function drain(e, g, max = 8) {
  let r; for (let i = 0; i < max; i += 1) { [r] = await runDue(e, g, LATER() + i * 60000); if (r && r.status !== 'processing' && r.status !== 'pending') break; }
  return r;
}

// A stand-in for X: ids count up from 1000; opts.failOn makes that post number fail once with a server error.
function fakeX(opts = {}) {
  const calls = []; let id = 1000; let n = 0; let failed = false;
  const json = (b, status = 200) => new Response(JSON.stringify(b), { status });
  const f = async (url, init = {}) => {
    const u = new URL(url); const p = u.pathname;
    let body = null; try { body = typeof init.body === 'string' ? JSON.parse(init.body) : null; } catch { body = null; }
    calls.push({ path: p, method: init.method || 'GET', body });
    if (p === '/2/oauth2/token') return json({ access_token: 'XACCESS1', expires_in: 7200, refresh_token: 'XREFRESH2' });
    if (p === '/2/tweets') {
      n += 1;
      if (opts.failOn === n && !failed) { failed = true; if (opts.lostAnswer) throw new Error('network dropped'); if (opts.serverError) return json({ title: 'Service Unavailable', detail: 'try later' }, 503); return json({ title: 'Too Many Requests', detail: 'slow down' }, 429); }
      if (opts.refuse) return json({ title: 'Forbidden', detail: 'credits depleted' }, 403);
      id += 1; return json({ data: { id: String(id), text: body.text } });
    }
    return json({ error: 'no answer' }, 404);
  };
  f.calls = calls; f.tweets = () => calls.filter((c) => c.path === '/2/tweets');
  return f;
}

// A stand-in for Threads: each container and each published post gets its own id.
function fakeThreads(opts = {}) {
  const calls = []; let c = 0; let m = 0;
  const ok = (b) => new Response(JSON.stringify(b));
  const f = async (url, init = {}) => {
    const u = new URL(url); const p = u.pathname; const fields = u.searchParams.get('fields') || '';
    const body = init.body && typeof init.body === 'string' ? Object.fromEntries(new URLSearchParams(init.body)) : null;
    calls.push({ path: p, query: Object.fromEntries(u.searchParams), method: init.method || 'GET', body });
    if (p.endsWith('/TH1/threads') && init.method === 'POST') { c += 1; return ok({ id: `C${c}` }); }
    if (p.endsWith('/TH1/threads_publish')) { m += 1; return ok({ id: `M${m}` }); }
    if (p.endsWith('/TH1/threads_publishing_limit')) return ok({ data: [{ quota_usage: 1, config: { quota_total: 250 } }] });
    if (fields.startsWith('status')) return ok({ status: opts.status || 'FINISHED' });
    if (fields === 'permalink') return ok({ permalink: `https://www.threads.com/@testbrand/post/${p.split('/').pop()}` });
    return new Response(JSON.stringify({ error: { message: `no answer for ${p}` } }), { status: 404 });
  };
  f.calls = calls; f.creates = () => calls.filter((x) => x.path.endsWith('/TH1/threads') && x.method === 'POST');
  return f;
}

// X and Threads live on different hosts, so one fetch routes by host.
const both = (x, th) => async (url, init) => (new URL(url).host === 'api.x.com' ? x(url, init) : th(url, init));

test('thread limits: any number of posts up to the maximum, each within its platform', () => {
  assert.deepEqual(checkThread('x', posts(3)), []);
  assert.deepEqual(checkThread('x', posts(7)), []);
  assert.deepEqual(checkThread('threads', posts(10)), []);
  assert.match(checkThread('x', posts(THREAD_MAX + 1))[0], new RegExp(`${THREAD_MAX + 1} posts`));
  assert.match(checkThread('x', ['ok', 'a'.repeat(281)])[0], /x post 2 of 2.*280/);
  assert.match(checkThread('threads', ['a'.repeat(501)])[0], /threads post 1 of 1.*500/);
  assert.match(checkThread('x', ['see https://example.com'])[0], /link/);
  assert.match(checkThread('x', [])[0], /no posts/);
});

test('X thread of 7: the first post, then each next one a reply to the one before; permalink is the first post', async () => {
  const e = env();
  const r1 = await schedule(e, { kind: 'text', platforms: ['x'], thread: { x: posts(7) }, at: soon(), reel: 'story' });
  assert.equal(r1.json.error, undefined);
  const g = fakeX();
  const r = await drain(e, g);
  assert.equal(r.status, 'published');
  const t = g.tweets();
  assert.equal(t.length, 7);
  assert.equal(t[0].body.reply, undefined);
  t.slice(1).forEach((c, i) => assert.equal(c.body.reply.in_reply_to_tweet_id, String(1001 + i)));
  assert.deepEqual(t.map((c) => c.body.text), posts(7));
  assert.ok(t.every((c) => !c.body.media), 'no video on X');
  const view = JSON.stringify(await (await worker.fetch(new Request('https://pub.example/admin', { headers: { Authorization: 'Bearer admin-key-for-tests' } }), e, { waitUntil() {} })).json());
  assert.match(view, /x\.com\/yourhandle\/status\/1001/);
  assert.doesNotMatch(view, /xsecret123|xrefresh1|XACCESS1|XREFRESH2/);
});

test('X thread: a rate limit halfway is retried and carries on from the next post, never repeating one', async () => {
  const e = env();
  await schedule(e, { kind: 'text', platforms: ['x'], thread: { x: posts(5) }, at: soon(), reel: 'story' });
  const g = fakeX({ failOn: 4 });
  const r = await drain(e, g);
  assert.equal(r.status, 'published');
  const sent = g.tweets();
  assert.equal(sent.length, 6);                                          // post 4 was tried twice (429: X posted nothing), the rest once
  assert.deepEqual(sent.map((c) => c.body.text).filter((t, i, a) => a.indexOf(t) === i), posts(5));
  assert.equal(sent[5].body.reply.in_reply_to_tweet_id, '1004');       // the retry of post 5 still replies to post 4
});

test('X thread: a server error (X may or may not have posted) ends the thread with a plain note instead of risking a double post', async () => {
  const e = env();
  await schedule(e, { kind: 'text', platforms: ['x'], thread: { x: posts(4) }, at: soon(), reel: 'story' });
  const g = fakeX({ failOn: 3, serverError: true });
  const r = await drain(e, g);
  assert.equal(r.status, 'failed');
  assert.equal(g.tweets().length, 3);
});

test('X thread: when a post is sent but its answer is lost, the thread fails with a plain note and nothing is sent twice', async () => {
  const e = env();
  await schedule(e, { kind: 'text', platforms: ['x'], thread: { x: posts(4) }, at: soon(), reel: 'story' });
  const g = fakeX({ failOn: 3, lostAnswer: true });
  const r = await drain(e, g);
  assert.equal(r.status, 'failed');
  assert.equal(g.tweets().length, 3);                                  // posts 1 and 2, and the one whose answer was lost: never a fourth call
  assert.match(JSON.stringify(r) + JSON.stringify(await (await import('../src/publish.js')).listPosts(e)), /may or may not be up/);
});

test('X thread: a refused post fails in plain words', async () => {
  const e = env();
  await schedule(e, { kind: 'text', platforms: ['x'], thread: { x: posts(3) }, at: soon(), reel: 'story' });
  const r = await drain(e, fakeX({ refuse: true }));
  assert.equal(r.status, 'failed');
});

test('Threads thread of 4: text only, no link, each a reply (reply_to_id) to the post before', async () => {
  const e = env();
  const s = await schedule(e, { kind: 'text', platforms: ['threads'], thread: { threads: posts(4) }, at: soon(), reel: 'story' });
  assert.equal(s.json.error, undefined);
  const g = fakeThreads();
  const r = await drain(e, g);
  assert.equal(r.status, 'published');
  const c = g.creates();
  assert.equal(c.length, 4);
  assert.deepEqual(c.map((x) => x.body.text), posts(4));
  assert.ok(c.every((x) => x.body.media_type === 'TEXT' && !x.body.link_attachment && !x.body.video_url));
  assert.equal(c[0].body.reply_to_id, undefined);
  c.slice(1).forEach((x, i) => assert.equal(x.body.reply_to_id, `M${i + 1}`));
});

test('Threads thread: waits for a post that is not ready, and does not move on', async () => {
  const e = env();
  await schedule(e, { kind: 'text', platforms: ['threads'], thread: { threads: posts(3) }, at: soon(), reel: 'story' });
  const g = fakeThreads({ status: 'IN_PROGRESS' });
  const r = await drain(e, g, 3);
  assert.notEqual(r.status, 'published');
  assert.equal(g.creates().length, 1);
});

test('X and Threads together: one scheduled post, two different threads', async () => {
  const e = env();
  await schedule(e, { kind: 'text', platforms: ['x', 'threads'], thread: { x: posts(7, 'X'), threads: posts(3, 'T') }, at: soon(), reel: 'story' });
  const x = fakeX(); const th = fakeThreads();
  const r = await drain(e, both(x, th));
  assert.equal(r.status, 'published');
  assert.equal(x.tweets().length, 7); assert.equal(th.creates().length, 3);
});

test('text thread dry run: records what it would post, nothing leaves', async () => {
  const e = env({ PUBLISH_MODE_X: 'dry_run', PUBLISH_MODE_THREADS: 'dry_run' });
  await schedule(e, { kind: 'text', platforms: ['x', 'threads'], thread: { x: posts(2), threads: posts(2) }, at: soon(), reel: 'story' });
  const x = fakeX(); const th = fakeThreads();
  const [r] = await runDue(e, both(x, th), LATER());
  assert.equal(r.status, 'dry_run');
  assert.equal(x.calls.length + th.calls.length, 0);
});

test('a text thread refuses files, other platforms, no platforms, empty or too-long posts and links', async () => {
  const e = env();
  const v = (await upload(e, mp4(30))).json;
  assert.match((await schedule(e, { kind: 'text', platforms: ['x'], thread: { x: ['hi'] }, media: [{ key: v.key, sha256: v.sha256, role: 'video' }], at: soon() })).json.error, /no files|text only/);
  assert.match((await schedule(e, { kind: 'text', platforms: ['instagram'], thread: { x: ['hi'] }, at: soon() })).json.error, /x and threads only/);
  assert.match((await schedule(e, { kind: 'text', thread: { x: ['hi'] }, at: soon() })).json.error, /needs platforms/);
  assert.match((await schedule(e, { kind: 'text', platforms: ['x'], thread: { x: [] }, at: soon() })).json.error, /no posts/);
  assert.match((await schedule(e, { kind: 'text', platforms: ['x'], thread: { x: ['ok', 'a'.repeat(300)] }, at: soon() })).json.error, /post 2 of 2/);
  assert.match((await schedule(e, { kind: 'text', platforms: ['x'], thread: { x: ['read https://x.example'] }, at: soon() })).json.error, /link/);
  assert.match((await schedule(baseEnv({}), { kind: 'text', platforms: ['x'], thread: { x: ['hi'] }, at: soon() })).json.error, /x is not connected/);
});

// ---------- the command line ----------
const TMP = fs.existsSync('/private/tmp') ? '/private/tmp' : (await import('node:os')).tmpdir();
const ROOT = fs.mkdtempSync(path.join(TMP, 'bagelunit-thread-test-'));
after(() => fs.rmSync(ROOT, { recursive: true, force: true }));
const future = () => new Date(Date.now() + 3600e3).toISOString().replace('Z', '+00:00');
function workspace({ x = posts(7, 'X'), threads = posts(3, 'T'), post = true, textOnly } = {}) {
  const ws = fs.mkdtempSync(path.join(ROOT, 'brand-'));
  fs.mkdirSync(path.join(ws, 'brand')); fs.mkdirSync(path.join(ws, 'reels', 'r', 'out', 'platforms'), { recursive: true });
  fs.writeFileSync(path.join(ws, 'brand', 'brand.json'), JSON.stringify({ name: 'Test Brand', slug: 'testbrand', handle: 'testbrand', autopilot: { post }, posting: { timezone: 'America/Toronto', platforms: ['instagram', 'facebook', 'youtube', 'tiktok'], ...(textOnly ? { text_only: textOnly } : {}) } }));
  const out = path.join(ws, 'reels', 'r', 'out', 'platforms');
  if (x) fs.writeFileSync(path.join(out, 'x-text.txt'), x.join('\n\n') + '\n');
  if (threads) fs.writeFileSync(path.join(out, 'threads-text.txt'), threads.join('\n\n') + '\n');
  fs.writeFileSync(path.join(ws, 'reels', 'r', 'approvals.md'), '# Approvals\n\n## Posting\n');
  const cfg = fs.mkdtempSync(path.join(ROOT, 'cfg-'));
  fs.writeFileSync(path.join(cfg, 'publisher-testbrand.json'), JSON.stringify({ url: 'https://pub.example', admin_key: 'admin-key-for-tests' }));
  return { ws, reel: path.join(ws, 'reels', 'r'), cfg };
}

test('threadParts: one post per paragraph, any count', () => {
  assert.deepEqual(threadParts('a\n\nb\n\n\n c \n\nd'), ['a', 'b', 'c', 'd']);
  assert.equal(threadParts(posts(7).join('\n\n')).length, 7);
});

test('checkThreadPlan reads both files, checks every post, and a missing file is only left out when not asked for', () => {
  const { reel } = workspace();
  const c = checkThreadPlan(reel, { at: future() });
  assert.deepEqual(c.problems, []); assert.deepEqual(c.platforms, ['x', 'threads']);
  assert.equal(c.thread.x.length, 7); assert.equal(c.thread.threads.length, 3);
  const only = checkThreadPlan(workspace({ threads: null }).reel, { at: future() });
  assert.deepEqual(only.problems, []); assert.deepEqual(only.platforms, ['x']); assert.deepEqual(only.skipped, ['threads']);
  assert.match(checkThreadPlan(workspace({ threads: null }).reel, { at: future(), platforms: 'threads' }).problems.join(), /threads-text\.txt is missing/);
  assert.match(checkThreadPlan(workspace({ x: ['ok', 'a'.repeat(300)] }).reel, { at: future() }).problems.join(), /x post 2 of 2/);
  assert.match(checkThreadPlan(workspace().reel, { at: future(), platforms: 'instagram' }).problems.join(), /x and threads only/);
  assert.match(checkThreadPlan(workspace().reel, {}).problems.join(), /--at needs/);
});

test('scheduleThread: preview changes nothing; --yes schedules a text post (no files) and writes the Posting line', async () => {
  const { reel, cfg } = workspace();
  const e = env();
  const out = [];
  const pv = await scheduleThread(reel, { at: future(), preview: true }, { fetchImpl: workerFetch(e), configDir: cfg, log: (s) => out.push(s), confirm: async () => { throw new Error('must not ask'); } });
  assert.equal(pv.preview, true);
  assert.match(out.join('\n'), /TEXT thread.*no video/s); assert.match(out.join('\n'), /x: 7 posts.*\$0\.105/); assert.match(out.join('\n'), /threads: 3 posts/);
  assert.equal(e.MEDIA.m.size, 0);
  const r = await scheduleThread(reel, { at: future(), yes: true }, { fetchImpl: workerFetch(e), configDir: cfg, log: () => {} });
  assert.equal(r.mode, 'live');
  assert.match(fs.readFileSync(path.join(reel, 'approvals.md'), 'utf8'), /Scheduled a text thread on @testbrand .*x 7 posts, threads 3 posts/);
  assert.equal(e.MEDIA.m.size, 0);
  const x = fakeX(); const th = fakeThreads();
  let done; for (let i = 0; i < 6; i += 1) { [done] = await runDue(e, both(x, th), Date.now() + 2 * 3600e3 + i * 60000); if (done && done.status !== 'processing') break; }
  assert.equal(done.status, 'published'); assert.equal(x.tweets().length, 7); assert.equal(th.creates().length, 3);
});

test('scheduleThread refuses without autopilot.post when live, and with a handle typed wrong', async () => {
  const w = workspace({ post: false });
  await assert.rejects(scheduleThread(w.reel, { at: future(), yes: true }, { fetchImpl: workerFetch(env()), configDir: w.cfg, log: () => {} }), /autopilot\.post/);
  const w2 = workspace();
  await assert.rejects(scheduleThread(w2.reel, { at: future() }, { fetchImpl: workerFetch(env()), configDir: w2.cfg, log: () => {}, confirm: async () => 'nope' }), /Not confirmed/);
});

test('a brand with posting.text_only sends no video to those platforms from the command line unless --allow-video is given', () => {
  const real = { at: future(), _fields: true };
  const w = workspace({ textOnly: ['x', 'threads'] });
  const none = checkReel(w.reel, real);                       // the brand list is instagram, facebook, youtube, tiktok
  assert.ok(!none.platforms.includes('x') && !none.platforms.includes('threads'));
  const asked = checkReel(w.reel, { ...real, platforms: 'instagram,x' });
  assert.match(asked.problems.join(), /x gets text only in this brand.*posting\.text_only.*--text-thread/);
  const asked2 = checkReel(w.reel, { ...real, platforms: 'threads' });
  assert.match(asked2.problems.join(), /threads gets text only/);
  const ok = checkReel(w.reel, { ...real, platforms: 'instagram,x', 'allow-video': true });
  assert.doesNotMatch(ok.problems.join(), /gets text only/);
  const plain = checkReel(workspace().reel, { ...real, platforms: 'instagram,x' });   // no text_only (the default): the video may go to X
  assert.doesNotMatch(plain.problems.join(), /gets text only/);
});
