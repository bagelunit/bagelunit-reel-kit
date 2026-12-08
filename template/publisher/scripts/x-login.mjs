#!/usr/bin/env node
// One-time sign-in for posting to an X account (OAuth 2.0 with PKCE, a confidential client).
// Usage:  node publisher/scripts/x-login.mjs <handle>        e.g.  node publisher/scripts/x-login.mjs yourhandle
//         node publisher/scripts/x-login.mjs <handle> --no-open   (print the address, do not open a browser)
//
// The X developer app's Client ID and Secret live in ~/.config/bagelunit-reels/x-app.json (never printed):
// {"client_id": "...", "client_secret": "..."}. One app signs in every brand's X account.
// Each X account signs in once and gets its own file (mode 600) holding its refresh token: run inside a brand folder, it is
// ~/.config/bagelunit-reels/x-<brand slug>.json, the file scripts/setup.mjs secrets reads; elsewhere x-<handle>.json. The app's callback address is http://127.0.0.1:8765/callback (registered in the X developer console).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { xAppFile, findBrand, brandSlug } from './lib.mjs';

const CONFIG_DIR = path.join(os.homedir(), '.config', 'bagelunit-reels');
const APP_FILE = xAppFile(CONFIG_DIR);
const PORT = 8765;
const REDIRECT = `http://127.0.0.1:${PORT}/callback`;
const SCOPES = ['tweet.read', 'tweet.write', 'users.read', 'media.write', 'offline.access'];
const TIMEOUT_MS = 280_000;

const handle = String(process.argv[2] || '').replace(/^@/, '').trim();
const noOpen = process.argv.includes('--no-open');
if (!handle) { console.log('usage: node publisher/scripts/x-login.mjs <handle>   (for example: yourhandle)'); process.exit(1); }

let app;
try { app = JSON.parse(fs.readFileSync(APP_FILE, 'utf8')); } catch { console.log(`Missing ${APP_FILE}.`); process.exit(1); }
if (!app.client_id || String(app.client_id).startsWith('PASTE') || !app.client_secret || String(app.client_secret).startsWith('PASTE')) {
  console.log('The X app file still has PASTE-... in place of the Client ID or Secret.'); process.exit(1);
}

const b64url = (b) => Buffer.from(b).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const verifier = b64url(crypto.randomBytes(48));
const challenge = b64url(crypto.createHash('sha256').update(verifier).digest());
const state = b64url(crypto.randomBytes(16));

const authUrl = 'https://x.com/i/oauth2/authorize?' + new URLSearchParams({
  response_type: 'code', client_id: app.client_id, redirect_uri: REDIRECT, scope: SCOPES.join(' '),
  state, code_challenge: challenge, code_challenge_method: 'S256',
}).toString();

console.log(`Opening the X sign-in page for @${handle}. Sign in as that account and choose Authorize app.`);
console.log('If no page opens, open this address yourself:');
console.log(authUrl);

const done = new Promise((resolve, reject) => {
  const timer = setTimeout(() => { server.close(); reject(new Error('Timed out waiting for the sign-in (about 4.5 minutes).')); }, TIMEOUT_MS);
  const server = http.createServer((req, res) => {
    const u = new URL(req.url, `http://127.0.0.1:${PORT}`);
    if (u.pathname !== '/callback') { res.writeHead(404); res.end('Not found'); return; }
    const err = u.searchParams.get('error');
    const code = u.searchParams.get('code');
    const gotState = u.searchParams.get('state');
    res.writeHead(200, { 'content-type': 'text/plain' });
    if (err) { res.end(`Sign-in refused: ${err}. You can close this tab.`); clearTimeout(timer); server.close(); reject(new Error(`X refused the sign-in: ${err}`)); return; }
    if (!code || gotState !== state) { res.end('Bad sign-in response. You can close this tab.'); return; }
    res.end('Signed in. You can close this tab and go back to the terminal.');
    clearTimeout(timer); server.close(); resolve(code);
  });
  server.listen(PORT, '127.0.0.1');
});

if (!noOpen) {
  const opener = process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'start' : 'xdg-open';
  try { spawn(opener, [authUrl], { stdio: 'ignore', detached: true }).unref(); } catch { /* the address is printed above */ }
}

let code;
try { code = await done; } catch (e) { console.log(e.message); process.exit(1); }

const basic = Buffer.from(`${app.client_id}:${app.client_secret}`).toString('base64');
const tokRes = await fetch('https://api.x.com/2/oauth2/token', {
  method: 'POST',
  headers: { 'content-type': 'application/x-www-form-urlencoded', authorization: `Basic ${basic}` },
  body: new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri: REDIRECT, code_verifier: verifier, client_id: app.client_id }),
});
const tok = await tokRes.json().catch(() => ({}));
if (!tok.access_token) { console.log('X did not return a token:', tok.error || tokRes.status, tok.error_description || ''); process.exit(1); }

// Which account signed in? (one small read of the account's own profile)
let who = {};
try {
  const me = await fetch('https://api.x.com/2/users/me', { headers: { authorization: `Bearer ${tok.access_token}` } });
  who = (await me.json()).data || {};
} catch { /* not fatal */ }

const brandRoot = findBrand(process.cwd());
const out = path.join(CONFIG_DIR, `x-${brandRoot ? brandSlug(brandRoot) : handle.toLowerCase()}.json`);
fs.writeFileSync(out, JSON.stringify({
  handle, user_id: who.id || null, username: who.username || null,
  refresh_token: tok.refresh_token || null, scope: tok.scope || null, signed_in_at: new Date().toISOString(),
}, null, 2), { mode: 0o600 });
fs.chmodSync(out, 0o600);

console.log(`Signed in as @${who.username || '(name not returned)'}. The refresh token is saved in ${out} (readable by you only; never printed).`);
if (who.username && who.username.toLowerCase() !== handle.toLowerCase()) console.log(`WARNING: you asked for @${handle} but signed in as @${who.username}.`);
