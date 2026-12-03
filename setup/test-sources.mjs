#!/usr/bin/env node
// The research stage's evidence file (studio/tools/sources.py): reels/<slug>/sources.json checked by code. No key, no network.
//   1. selftest; schema prints; init writes an empty file and never overwrites it
//   2. a valid file and a script that rests on it pass (exit 0) and sources.md is written
//   3. an unmapped number is an error, reported with its sentence
//   4. a volatile claim read more than 3 days ago is stale (and --stale-days moves the limit)
//   5. an exact_text over 25 words is an error, at any status
//   6. an absolute word the entry does not say (only, always ...) is OVERREACH
//   7. promote writes build/facts-proposed.md with the table and leaves brand/facts.md byte for byte as it was
//   8. pack groups the verified claims by role and leaves out drafts, rejected and stale ones
//   9. facts.py's worksheet lists the evidence pages when sources.json exists (facts.py selftest still passes)
//   node setup/test-sources.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TOOLS = path.join(REPO, 'studio', 'tools');
const PY = process.platform === 'win32' ? 'python' : 'python3';
const out = (r) => `${r.stdout || ''}${r.stderr || ''}`;
const ok = (m) => console.log('ok   ' + m);
const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'sources-test-')));
const W = (f, body) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, body); };
const TODAY = '2026-12-02';

// a brand folder with one cleared facts row
const brand = path.join(tmp, 'shop-reels');
W(path.join(brand, 'brand', 'brand.json'), JSON.stringify({ name: 'Shopwise', handle: '@shopwise' }));
const FACTS_BODY = '# facts\n\n| Claim (exact wording) | Source | Cleared for public use (date) | Notes / limits |\n|---|---|---|---|\n'
  + '| We answer every message in a day | https://shopwise.example/support | 2026-11-20 | |\n\n## Never say\n- (none)\n';
const FACTS = path.join(brand, 'brand', 'facts.md');
W(FACTS, FACTS_BODY);

const entries = () => ([
  { id: 'S1', claim: 'Hyperframes has 12,000 stars on GitHub', kind: 'number', value: '12,000',
    source_url: 'https://github.com/example/hyperframes', source_title: 'example/hyperframes', publisher: 'GitHub',
    date_read: '2026-12-01', exact_text: '12k stars', second_source: 'https://news.example.org/hyperframes',
    volatile: true, status: 'verified', role: 'hook' },
  { id: 'S2', claim: 'Hyperframes renders HTML to MP4', kind: 'feature', source_url: 'https://hyperframes.example/docs',
    source_title: 'Docs', publisher: 'Hyperframes', date_read: '2026-12-01',
    exact_text: 'Render HTML compositions to MP4 video.', status: 'verified', role: 'item' },
  { id: 'S3', claim: 'Renders run at up to 60 fps', kind: 'number', value: '60', source_url: 'https://hyperframes.example/docs/fps',
    publisher: 'Hyperframes', date_read: '2026-12-01', exact_text: 'Renders run at up to 60 fps.',
    second_source: 'https://review.example.net/hyperframes', status: 'verified', role: 'payoff' },
  { id: 'S4', claim: 'It is used by 500 teams', kind: 'number', value: '500', source_url: 'https://blog.example.com/x',
    date_read: '2026-12-01', exact_text: 'some 500 teams', status: 'draft', role: 'item' },
  { id: 'S5', claim: 'It was the first HTML video tool', kind: 'event', status: 'rejected',
    notes: 'no primary source says first; two blogs disagree' },
]);
const GOOD_SCRIPT = '# Reel: hyperframes\nHyperframes has 12,000 stars on GitHub.\nIt renders HTML to MP4.\n'
  + 'Renders run at up to 60 fps.\nWe answer every message in a day.\nSave this for later.\n';

let n = 0;
function reel(script, list = entries(), extra = {}) {
  const dir = path.join(brand, 'reels', `r${++n}`);
  W(path.join(dir, 'reel.json'), JSON.stringify({ style: 'print', name: `r${n}` }));
  W(path.join(dir, 'sources.json'), JSON.stringify({ version: 1, topic: 'Hyperframes', angle: 'news',
    questions: ['Is it popular?', 'Can it make a reel?'], not_claims: [], entries: list, ...extra }, null, 2));
  if (script !== null) W(path.join(dir, 'script.txt'), script);
  return dir;
}
const run = (dir, ...a) => spawnSync(PY, [path.join(TOOLS, 'sources.py'), dir, ...a, '--today', TODAY], { encoding: 'utf8', cwd: brand });

/* 1 */
let r = spawnSync(PY, [path.join(TOOLS, 'sources.py'), '--selftest'], { encoding: 'utf8' });
assert.equal(r.status, 0, out(r));
r = spawnSync(PY, [path.join(TOOLS, 'sources.py'), 'schema'], { encoding: 'utf8' });
assert.equal(r.status, 0, out(r));
const schema = JSON.parse(r.stdout);
assert.deepEqual(schema.properties.entries.items.properties.kind.enum, ['number', 'quote', 'event', 'feature', 'price', 'definition']);
assert.deepEqual(schema.properties.entries.items.properties.status.enum, ['draft', 'verified', 'rejected']);
const fresh = path.join(brand, 'reels', 'fresh');
fs.mkdirSync(fresh, { recursive: true });
r = spawnSync(PY, [path.join(TOOLS, 'sources.py'), fresh, 'init'], { encoding: 'utf8' });
assert.equal(r.status, 0, out(r));
assert.deepEqual(JSON.parse(fs.readFileSync(path.join(fresh, 'sources.json'), 'utf8').replace(/\r\n/g, '\n')).entries, []);
r = spawnSync(PY, [path.join(TOOLS, 'sources.py'), fresh, 'init'], { encoding: 'utf8' });
assert.notEqual(r.status, 0, 'init never overwrites');
r = run(fresh, 'check');
assert.equal(r.status, 0, `an empty file with no script is not an error: ${out(r)}`);
assert.match(out(r), /NO-SCRIPT/);
ok('selftest, schema, init (never overwrites), empty file with no script');

/* 2 */
let dir = reel(GOOD_SCRIPT);
r = run(dir, 'check');
assert.equal(r.status, 0, `valid file and script pass:\n${out(r)}`);
assert.match(out(r), /SOURCES CHECK: OK/);
assert.match(out(r), /WARN\s+DRAFT/, 'a draft is a warning');
assert.ok(fs.existsSync(path.join(dir, 'sources.md')), 'sources.md is rendered');
assert.match(fs.readFileSync(path.join(dir, 'sources.md'), 'utf8').replace(/\r\n/g, '\n'), /\| S1 \| verified \| number \|/);
r = run(dir, 'check', '--json');
const js = JSON.parse(r.stdout);
assert.equal(js.ok, true);
assert.equal(js.verified, 3);
ok('a valid file and a script resting on it pass; sources.md written; --json');

/* 3 */
dir = reel(GOOD_SCRIPT + 'It is used by 500 teams in 40 countries.\n');
r = run(dir, 'check');
assert.notEqual(r.status, 0, 'an unmapped number fails');
assert.match(out(r), /NUMBER-UNMAPPED.*"40".*Sentence: It is used by 500 teams in 40 countries\./);
assert.match(out(r), /"500".*S4 has it but is still a draft/, 'a number only in a draft says so');
dir = reel('Hyperframes launched in March 2025 and ChatGPT loves it.\n');
r = run(dir, 'check');
assert.match(out(r), /DATE-UNMAPPED.*March 2025/);
assert.match(out(r), /NAME-UNMAPPED.*"ChatGPT"/);
dir = reel('Hyperframes launched in March 2025 and ChatGPT loves it.\n', entries(), { not_claims: [{ text: 'ChatGPT', why: 'test' }] });
r = run(dir, 'check');
assert.doesNotMatch(out(r), /NAME-UNMAPPED/, 'not_claims silences a name');
ok('unmapped number (with its sentence), date and product name are errors; not_claims');

/* 4 */
dir = reel(GOOD_SCRIPT);
r = spawnSync(PY, [path.join(TOOLS, 'sources.py'), dir, 'check', '--today', '2026-12-08'], { encoding: 'utf8' });
assert.notEqual(r.status, 0, 'a stale volatile claim fails');
assert.match(out(r), /ERROR STALE\s+entry S1: volatile claim .* read 7 days ago \(limit 3\)/);
r = spawnSync(PY, [path.join(TOOLS, 'sources.py'), dir, 'check', '--today', '2026-12-08', '--stale-days', '10'], { encoding: 'utf8' });
assert.equal(r.status, 0, `--stale-days 10 allows a week: ${out(r)}`);
const noVol = entries(); noVol[0].volatile = false;
dir = reel(GOOD_SCRIPT, noVol);
r = run(dir, 'check');
assert.match(out(r), /SHOULD-BE-VOLATILE.*stars/, 'a star count that is not marked volatile is a warning');
ok('stale volatile claim; --stale-days; a star count should be volatile');

/* 5 */
const long = entries();
long[4].exact_text = 'one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty twentyone twentytwo twentythree twentyfour twentyfive twentysix';
dir = reel(GOOD_SCRIPT, long);
r = run(dir, 'check');
assert.notEqual(r.status, 0, 'a quote over 25 words fails even on a rejected entry');
assert.match(out(r), /QUOTE-TOO-LONG\s+entry S5: exact_text is 26 words/);
const noUrl = entries(); delete noUrl[2].source_url; delete noUrl[2].date_read; delete noUrl[2].second_source;
dir = reel(GOOD_SCRIPT, noUrl);
r = run(dir, 'check');
assert.match(out(r), /ERROR NO-URL\s+entry S3/);
assert.match(out(r), /ERROR NO-DATE-READ\s+entry S3/);
assert.match(out(r), /WARN\s+NO-SECOND-SOURCE\s+entry S3/);
ok('exact_text over 25 words; a number with no URL, no date read, no second source');

/* 6 */
dir = reel('Hyperframes is the only tool with 12,000 stars on GitHub.\nIt always renders HTML to MP4.\nRenders run at 60 fps.\n');
r = run(dir, 'check');
assert.notEqual(r.status, 0);
assert.match(out(r), /OVERREACH.*"only" is stronger than S1/);
assert.match(out(r), /OVERREACH.*"always" is stronger than S2/);
assert.match(out(r), /HEDGE-DROPPED.*S3 says "up to"/);
ok('absolute words the entry does not say are OVERREACH; a dropped hedge is a warning');

/* 7 */
dir = reel(GOOD_SCRIPT);
const before = fs.readFileSync(FACTS);
const mtime = fs.statSync(FACTS).mtimeMs;
r = run(dir, 'promote');
assert.equal(r.status, 0, out(r));
assert.ok(fs.readFileSync(FACTS).equals(before) && fs.statSync(FACTS).mtimeMs === mtime, 'promote never touches brand/facts.md');
const prop = fs.readFileSync(path.join(dir, 'build', 'facts-proposed.md'), 'utf8').replace(/\r\n/g, '\n');
assert.match(prop, /\| Claim \(exact wording\) \| Source \| Cleared for public use \(date\) \| Notes \/ limits \|/);
assert.match(prop, /\| Hyperframes has 12,000 stars on GitHub \| GitHub, example\/hyperframes, https:\/\/github\.com\/example\/hyperframes \(read 2026-12-01\); also https:\/\/news\.example\.org\/hyperframes \|  \| .*VOLATILE/);
assert.doesNotMatch(prop, /\| It is used by 500 teams \|/, 'a draft is not proposed');
assert.match(prop, /Not proposed[^\n]*\n\n- S4 \(draft\)/);
assert.match(r.stdout, /3 rows proposed/);
// the pasted rows stay uncleared: facts.py refuses a row with an empty Cleared cell
const rows = prop.split('\n').filter((l) => /^\| Hyperframes renders/.test(l));
const cp = path.join(tmp, 'pasted-facts.md');
fs.writeFileSync(cp, FACTS_BODY.replace('\n\n## Never say', `\n${rows[0]}\n\n## Never say`));
r = spawnSync(PY, [path.join(TOOLS, 'facts.py'), dir, 'check', '--facts', cp], { encoding: 'utf8' });
assert.match(out(r), /NOT-CLEARED/, 'a pasted proposal is not cleared until the owner writes the date');
ok('promote writes the table, leaves facts.md untouched, and a pasted row stays uncleared');

/* 8 */
dir = reel(GOOD_SCRIPT);
r = run(dir, 'pack');
assert.equal(r.status, 0, out(r));
const pack = fs.readFileSync(path.join(dir, 'evidence-pack.md'), 'utf8').replace(/\r\n/g, '\n');
const section = (title) => { const i = pack.indexOf(`## ${title}`); assert.ok(i >= 0, title); return pack.slice(i, pack.indexOf('\n## ', i + 3)); };
assert.match(section('Hook proof'), /S1.*say "Hyperframes has 12,000 stars on GitHub"/);
assert.match(section('Items'), /S2.*say "Hyperframes renders HTML to MP4"/);
assert.doesNotMatch(section('Items'), /S4/, 'a draft is never in a group');
assert.match(section('Payoff'), /S3.*say "Renders run at up to 60 fps"/);
assert.match(section('Not usable yet'), /S4.*draft/);
assert.match(section('Not usable yet'), /S5.*rejected/);
assert.match(section('Viewer questions'), /1\. Is it popular\?/);
assert.match(section('Angle questions'), /sceptic/);
assert.match(section('Already cleared in brand/facts.md'), /We answer every message in a day/);
r = spawnSync(PY, [path.join(TOOLS, 'sources.py'), dir, 'pack', '--today', '2026-12-09'], { encoding: 'utf8' });
assert.match(fs.readFileSync(path.join(dir, 'evidence-pack.md'), 'utf8').replace(/\r\n/g, '\n'), /S1: "Hyperframes has 12,000 stars on GitHub" \(stale: read it again\)/);
ok('pack groups by role (hook proof, items, payoff) and holds back drafts, rejected and stale claims');

/* 9 */
r = spawnSync(PY, [path.join(TOOLS, 'facts.py'), '--selftest'], { encoding: 'utf8', cwd: TOOLS });
assert.equal(r.status, 0, out(r));
dir = reel(GOOD_SCRIPT);
spawnSync(PY, [path.join(TOOLS, 'facts.py'), dir, 'check'], { encoding: 'utf8' });
const sheet = fs.readFileSync(path.join(dir, 'build', 'factcheck.md'), 'utf8').replace(/\r\n/g, '\n');
assert.match(sheet, /## Pages the research read/);
assert.match(sheet, /- S1: https:\/\/github\.com\/example\/hyperframes \(read 2026-12-01\)/);
assert.doesNotMatch(sheet, /blog\.example\.com/, 'a draft entry is not listed');
ok('facts.py worksheet lists the verified pages for the fresh re-read');

fs.rmSync(tmp, { recursive: true, force: true });
console.log('sources tests: all passed');
