#!/usr/bin/env node
// The content format radar (studio/tools/radar.py), no network, planted data in a temp brand folder:
//  tiers (2x winner, 5x breakout) against the median of the account's OTHER reels; a thin account is listed but not ranked; formats guessed from captions and
//  overridden by brand/radar-tags.json; the gap finder (a format that wins while few accounts use it) ranks first, a common format is not a gap; your own use
//  lowers a gap's score; brief writes the evidence and the copy-the-idea rule; refusals outside a brand folder.
//   node setup/test-radar.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const RADAR = path.join(REPO, 'studio', 'tools', 'radar.py');
const PY = process.platform === 'win32' ? 'python' : 'python3';
let failures = 0;
const ok = (m) => console.log('ok   ' + m);
const check = (c, m) => { if (c) ok(m); else { failures++; console.error('FAIL: ' + m); } };
const run = (cwd, ...a) => spawnSync(PY, [RADAR, ...a], { encoding: 'utf8', cwd });
const json = (cwd, ...a) => JSON.parse(run(cwd, ...a, '--json', '--no-write').stdout);
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'radar-'));
const brand = path.join(tmp, 'b');
fs.mkdirSync(path.join(brand, 'brand', 'research'), { recursive: true });
fs.writeFileSync(path.join(brand, 'brand', 'brand.json'), '{"name":"b"}');

const day = (i) => `2026-11-${String(28 - i).padStart(2, '0')}T10:00:00Z`;
function account(name, scale, count, overrides = {}) {
  const rows = ['url,timestamp,views,likes,comments,caption,type'];
  for (let i = 0; i < count; i++) {
    const o = overrides[i] || {};
    const views = o.views ?? scale + (i % 3) * (scale / 20);                  // a flat normal with a little spread
    rows.push(`https://ig/${name}/${i},${day(i)},${Math.round(views)},1,1,"${o.caption ?? 'Here are 5 tips for your week'}",Video`);
  }
  fs.writeFileSync(path.join(brand, 'brand', 'research', `${name}.csv`), rows.join('\n') + '\n');
}
const myth = 'Myth: you need more followers. The reality is different';
account('big', 100000, 12, { 3: { views: 650000, caption: 'Here are 5 tips for growth' } });             // one 6x breakout in the common format
account('small', 2000, 12, { 1: { views: 7000, caption: myth }, 4: { views: 6500, caption: myth }, 6: { views: 8000, caption: myth }, 9: { views: 7500, caption: myth } });
account('mid', 20000, 12);
account('other', 5000, 12);
account('thin', 3000, 5, { 0: { views: 90000 } });                                                       // too few reels to rank
for (let i = 0; i < 3; i++) { const d = path.join(brand, 'reels', `r${i}`); fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(path.join(d, 'reel.json'), '{"style":"print","format":"list"}'); }

{ // scoring
  const r = json(brand, 'scan');
  check(r.reels_scored === 48 && r.ranked_accounts === 4, `48 reels scored over 4 ranked accounts (got ${r.reels_scored} over ${r.ranked_accounts})`);
  check(r.accounts.thin && r.accounts.thin.ranked === false && !r.winners.some((w) => w.account === 'thin'), 'a thin account is listed but never ranked: its 90k reel is not a winner');
  const big = r.winners.find((w) => w.url === 'https://ig/big/3');
  check(big && big.tier === 'breakout' && big.ratio > 5.5 && big.ratio < 7, `the 650k reel on a 100k account is a breakout at about 6x against the OTHER reels (${big && big.ratio})`);
  const sm = r.winners.filter((w) => w.account === 'small');
  check(sm.length === 4 && sm.every((w) => w.tier === 'winner' && w.ratio >= 2 && w.ratio < 5), 'the small account\'s 3x to 4x reels are winners, not breakouts');
  check(!r.winners.some((w) => w.account === 'mid' || w.account === 'other'), 'flat accounts have no winners');
}
{ // formats and gaps
  const r = json(brand, 'scan');
  const f = Object.fromEntries(r.formats.map((x) => [x.format, x]));
  check(f['myth-fact'].posts === 4 && f['myth-fact'].winners === 4 && f['myth-fact'].accounts_using === 1 && f.list.posts === 44, 'captions are guessed: myth/fact on the small account, a counted list everywhere else');
  check(r.gaps.length >= 1 && r.gaps[0].format === 'myth-fact', 'the format that wins while one of four accounts uses it is the first gap');
  check(!r.gaps.some((g) => g.format === 'list'), 'the common format is not a gap even though it has a breakout');
  check(f.list.you_used === 3 && r.untested.includes('before-after') && !r.untested.includes('list'), 'your own use is counted and formats nobody posts are listed as untested');
}
{ // tags override the guess
  fs.writeFileSync(path.join(brand, 'brand', 'radar-tags.json'), JSON.stringify({ 'https://ig/small/1': { format: 'demo', hook: 'a screen recording of the fix', why: 'shows it' } }));
  const r = json(brand, 'scan');
  const w = r.winners.find((x) => x.url === 'https://ig/small/1');
  check(w.format === 'demo' && w.tagged && w.hook === 'a screen recording of the fix' && r.tags_applied === 1 && r.untagged_winners === 4, 'a tag written by Claude overrides the keyword guess and is counted');
  fs.rmSync(path.join(brand, 'brand', 'radar-tags.json'));
}
{ // files, brief, refusals
  const r = run(brand, 'scan');
  check(r.status === 0 && fs.existsSync(path.join(brand, 'brand', 'radar.json')) && /Gaps: formats that win while few accounts use them/.test(fs.readFileSync(path.join(brand, 'brand', 'radar.md'), 'utf8')), 'scan writes brand/radar.json and brand/radar.md');
  const b = run(brand, 'brief', '--format', 'myth-fact');
  const t = fs.readFileSync(path.join(brand, 'brand', 'radar-brief.md'), 'utf8');
  check(b.status === 0 && /never the words, the footage, the voice/.test(t) && /https:\/\/ig\/small\//.test(t) && /idea to test, not a promise/.test(t) && /SMALLEST account/.test(t), 'brief carries the evidence links and the copy-the-idea rule');
  check(run(brand, 'brief').status !== 0 && run(brand, 'brief', '--format', 'nope').status !== 0, 'brief without or with an unknown format is refused');
  const bare = path.join(tmp, 'bare'); fs.mkdirSync(bare);
  check(run(bare, 'scan').status !== 0, 'refuses outside a brand folder');
  check(/list/.test(run(brand, 'formats').stdout), 'formats lists the ids');
}
fs.rmSync(tmp, { recursive: true, force: true });
console.log(failures ? `\n${failures} failing` : '\nall radar checks passed');
process.exit(failures ? 1 : 0);
