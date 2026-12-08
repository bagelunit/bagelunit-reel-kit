#!/usr/bin/env node
// A standalone check of the X posting flow, with no Worker involved. It signs in with an account's saved token
// (~/.config/bagelunit-reels/x-<name>.json, where <name> is the brand slug or handle x-login.mjs used), uploads a video in segments, waits for X to process it, posts it,
// then deletes the post again (unless --keep). Costs about $0.015 of X API credit per run.
//   node publisher/scripts/x-test-post.mjs <handle> <video.mp4> ["post text"] [--keep] --rotate-live-token
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { xAppFile } from './lib.mjs';

const CONFIG_DIR = path.join(os.homedir(), '.config', 'bagelunit-reels');
const API = 'https://api.x.com';
const SEG = 4 * 1024 * 1024;
const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const keep = process.argv.includes('--keep');
const [handleRaw, videoPath, textArg] = args;
if (!handleRaw || !videoPath) { console.log('usage: node publisher/scripts/x-test-post.mjs <handle> <video.mp4> ["post text"] [--keep] --rotate-live-token'); process.exit(1); }
if (!process.argv.includes('--rotate-live-token')) {
  console.log('Stopped: this refreshes the X sign-in saved on this computer, and X retires the old refresh token each time. The live publisher keeps its own newest copy, so after the publisher has refreshed once this file is stale, and refreshing from it can break the publisher\'s X posting until x-login.mjs is run again. Add --rotate-live-token only if you mean that.');
  process.exit(1);
}
const handle = handleRaw.replace(/^@/, '').toLowerCase();
const text = textArg || 'Publisher test. This will be deleted in a minute.';

const app = JSON.parse(fs.readFileSync(xAppFile(CONFIG_DIR), 'utf8'));
const accFile = path.join(CONFIG_DIR, `x-${handle}.json`);
const acc = JSON.parse(fs.readFileSync(accFile, 'utf8'));
const show = (s) => String(s).replace(/Bearer\s+\S+/g, 'Bearer <hidden>');

// 1. a fresh access token (the refresh also returns a NEW refresh token, which must replace the saved one)
const basic = Buffer.from(`${app.client_id}:${app.client_secret}`).toString('base64');
const tr = await fetch(`${API}/2/oauth2/token`, {
  method: 'POST',
  headers: { 'content-type': 'application/x-www-form-urlencoded', authorization: `Basic ${basic}` },
  body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: acc.refresh_token, client_id: app.client_id }),
});
const tj = await tr.json().catch(() => ({}));
if (!tj.access_token) { console.log('token refresh failed:', tj.error || tr.status, tj.error_description || ''); process.exit(1); }
if (tj.refresh_token) { acc.refresh_token = tj.refresh_token; fs.writeFileSync(accFile, JSON.stringify(acc, null, 2), { mode: 0o600 }); fs.chmodSync(accFile, 0o600); }
const auth = { authorization: `Bearer ${tj.access_token}` };
console.log('1. signed in (token refreshed, new refresh token saved)');

const call = async (label, url, opts) => {
  const r = await fetch(url, opts);
  const body = await r.json().catch(() => ({}));
  if (!r.ok) { console.log(`${label} FAILED ${r.status}:`, show(JSON.stringify(body)).slice(0, 500)); process.exit(1); }
  return body;
};

const video = fs.readFileSync(videoPath);
// 2. initialize
const init = await call('initialize', `${API}/2/media/upload/initialize`, {
  method: 'POST', headers: { ...auth, 'content-type': 'application/json' },
  body: JSON.stringify({ media_category: 'tweet_video', media_type: 'video/mp4', total_bytes: video.length }),
});
const mediaId = init.data?.id || init.data?.media_id || init.media_id;
if (!mediaId) { console.log('initialize returned no id:', JSON.stringify(init).slice(0, 300)); process.exit(1); }
console.log(`2. upload started, ${video.length} bytes, media id ${mediaId}`);

// 3. append segments (raw bytes in multipart)
const segs = Math.ceil(video.length / SEG);
for (let i = 0; i < segs; i += 1) {
  const fd = new FormData();
  fd.append('segment_index', String(i));
  fd.append('media', new Blob([video.subarray(i * SEG, Math.min(video.length, (i + 1) * SEG))], { type: 'application/octet-stream' }), 'chunk');
  const r = await fetch(`${API}/2/media/upload/${mediaId}/append`, { method: 'POST', headers: auth, body: fd });
  if (!r.ok) { console.log(`append ${i} FAILED ${r.status}:`, (await r.text()).slice(0, 400)); process.exit(1); }
}
console.log(`3. ${segs} segment(s) sent`);

// 4. finalize, then wait until X says it can be used
let fin = await call('finalize', `${API}/2/media/upload/${mediaId}/finalize`, { method: 'POST', headers: auth });
let info = fin.data?.processing_info;
for (let n = 0; info && info.state !== 'succeeded' && n < 40; n += 1) {
  if (info.state === 'failed') { console.log('X could not process the video:', JSON.stringify(info).slice(0, 300)); process.exit(1); }
  await new Promise((r) => setTimeout(r, Math.max(1, Number(info.check_after_secs) || 3) * 1000));
  const st = await call('status', `${API}/2/media/upload?media_id=${mediaId}&command=STATUS`, { headers: auth });
  info = st.data?.processing_info || { state: 'succeeded' };
}
console.log('4. video processed:', info ? info.state : 'ready');

// 5. post it
const post = await call('post', `${API}/2/tweets`, {
  method: 'POST', headers: { ...auth, 'content-type': 'application/json' },
  body: JSON.stringify({ text, media: { media_ids: [String(mediaId)] } }),
});
const id = post.data?.id;
console.log(`5. posted: https://x.com/${handle}/status/${id}`);

if (keep) { console.log('kept (--keep). Delete it yourself when done.'); process.exit(0); }
await new Promise((r) => setTimeout(r, 4000));
const del = await fetch(`${API}/2/tweets/${id}`, { method: 'DELETE', headers: auth });
const dj = await del.json().catch(() => ({}));
console.log('6. deleted:', dj.data?.deleted === true ? 'yes' : `no (${del.status} ${JSON.stringify(dj).slice(0, 200)})`);
