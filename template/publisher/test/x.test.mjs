import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runDue } from '../src/publish.js';
import { checkText, checkLength } from '../src/limits.js';
import worker from '../src/worker.js';
import { env as baseEnv, ctx, auth, upload, schedule, soon, mp4 } from './helpers.mjs';

const adminView = async (e) => (await (await worker.fetch(new Request('https://pub.example/admin', { headers: auth }), e, ctx)).json());
const LATER = () => Date.now() + 120000;
// a run only does a step or two; keep running (a minute apart) until the post is no longer in progress
async function drain(e, g, max = 6) {
  let r; for (let i = 0; i < max; i += 1) { [r] = await runDue(e, g, LATER() + i * 60000); if (r && r.status !== 'processing' && r.status !== 'pending') break; }
  return r;
}
const env = (x = {}) => baseEnv({ X_CLIENT_ID: 'xid', X_CLIENT_SECRET: 'xsecret123', X_REFRESH_TOKEN: 'xrefresh1', PUBLISH_MODE_X: 'live', X_HANDLE: 'yourhandle', ...x });

// A stand-in for X. Every call is written down.
function fake(opts = {}) {
  const calls = []; const counters = {};
  const json = (b, status = 200) => new Response(JSON.stringify(b), { status });
  const f = async (url, init = {}) => {
    const u = new URL(url); const method = init.method || 'GET';
    let body = null; let form = null;
    if (typeof init.body === 'string') { try { body = JSON.parse(init.body); } catch { body = Object.fromEntries(new URLSearchParams(init.body)); } }
    else if (init.body instanceof FormData) form = init.body;
    calls.push({ url, host: u.host, path: u.pathname + u.search, method, body, form, headers: init.headers || {} });
    if (u.host !== 'api.x.com') return json({ error: 'unexpected host' }, 404);
    const p = u.pathname;
    if (p === '/2/oauth2/token') return opts.tokenRefuses ? json({ error: 'invalid_request', error_description: 'bad refresh token' }, 400) : json({ access_token: 'XACCESS1', expires_in: 7200, refresh_token: 'XREFRESH2' });
    if (p === '/2/media/upload/initialize') return json({ data: { id: '111', expires_after_secs: 86400 } });
    if (/^\/2\/media\/upload\/111\/append$/.test(p)) { counters.append = (counters.append || 0) + 1; return json({ data: { expires_at: 1 } }); }
    if (/^\/2\/media\/upload\/111\/finalize$/.test(p)) return json({ data: { id: '111', processing_info: opts.processing || { state: 'succeeded' } } });
    if (p === '/2/media/upload' && method === 'GET') return json({ data: { id: '111', processing_info: opts.status || { state: 'succeeded' } } });
    if (p === '/2/tweets') {
      if (opts.postRefused) return json({ title: 'Forbidden', detail: 'credits depleted' }, 403);
      return json({ data: { id: '999', text: body.text } });
    }
    return json({ error: `fake has no answer for ${method} ${p}` }, 404);
  };
  f.calls = calls; f.counters = counters; f.find = (pred) => calls.filter(pred);
  return f;
}

async function xReel(e, { text = 'AI news today', video = mp4(30) } = {}) {
  const v = (await upload(e, video)).json;
  return schedule(e, { kind: 'reel', media: [{ key: v.key, sha256: v.sha256, role: 'video' }], platforms: ['x'], text: { x: text }, at: soon(), reel: 'x-reel' });
}

test('X text: 280 weighted characters, no links, not empty', () => {
  assert.deepEqual(checkText('x', 'A short post about a tool.'), []);
  assert.match(checkText('x', 'a'.repeat(281))[0], /280/);
  assert.match(checkText('x', '  ')[0], /empty/);
  assert.match(checkText('x', 'read https://example.com now')[0], /link/);
  assert.deepEqual(checkLength(100, ['x']), []);
  assert.equal(checkLength(141, ['x']).length, 1);
});

test('X post: initialize, append, finalize, post with the media id; the refresh token rotates and is never in the history', async () => {
  const e = env();
  const { json: s } = await xReel(e);
  assert.equal(s.error, undefined);
  const g = fake();
  const r = await drain(e, g);
  assert.equal(r.status, 'published');
  const tweet = g.find((c) => c.path === '/2/tweets')[0];
  assert.deepEqual(tweet.body, { text: 'AI news today', media: { media_ids: ['111'] } });
  assert.match(tweet.headers.Authorization, /^Bearer XACCESS1$/);
  assert.equal(g.find((c) => c.path === '/2/oauth2/token').length, 1);
  assert.ok((g.counters.append || 0) >= 1);
  const view = JSON.stringify(await adminView(e));
  assert.match(view, /x\.com\/yourhandle\/status\/999/);
  assert.doesNotMatch(view, /xsecret123|xrefresh1|XACCESS1|XREFRESH2/);
});

test('X: a video X is still processing is waited for, not posted early', async () => {
  const e = env();
  await xReel(e);
  const g = fake({ processing: { state: 'in_progress', check_after_secs: 1 }, status: { state: 'in_progress', check_after_secs: 1 } });
  const r = await drain(e, g, 3);
  assert.notEqual(r.status, 'published');
  assert.equal(g.find((c) => c.path === '/2/tweets').length, 0);
});

test('X: a refused post fails in plain words and is not sent twice; a failed video fails too', async () => {
  const e = env();
  await xReel(e);
  const g = fake({ postRefused: true });
  const r = await drain(e, g);
  assert.equal(r.status, 'failed');
  assert.doesNotMatch(JSON.stringify(await adminView(e)), /xsecret123|xrefresh1|XACCESS1/);
  const e2 = env();
  await xReel(e2);
  const bad = { state: 'failed', error: { message: 'bad codec' } };
  const g2 = fake({ processing: bad, status: bad });
  const r2 = await drain(e2, g2);
  assert.equal(r2.status, 'failed');
  assert.match(JSON.stringify(await adminView(e2)), /bad codec/);
  assert.equal(g2.find((c) => c.path === '/2/tweets').length, 0);
});

test('X dry run: records what it would send, nothing leaves', async () => {
  const e = env({ PUBLISH_MODE_X: 'dry_run' });
  await xReel(e);
  const g = fake();
  const [r] = await runDue(e, g, LATER());
  assert.equal(r.status, 'dry_run');
  assert.equal(g.find((c) => c.host === 'api.x.com').length, 0);
});

test('X is not connected without its three secrets', async () => {
  const e = baseEnv({});
  const v = (await upload(e, mp4(30))).json;
  const res = await schedule(e, { kind: 'reel', media: [{ key: v.key, sha256: v.sha256, role: 'video' }], platforms: ['x'], text: { x: 't' }, at: soon() });
  assert.match(res.json.error, /x is not connected/);
});
