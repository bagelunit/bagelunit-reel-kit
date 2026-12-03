#!/usr/bin/env node
// The format picker (studio/tools/formatpick.py), no key, no network: briefs go to the right format; the section shares add up to the whole; --format wins; a reel gets
// format-brief.md and "format" in reel.json; a brief with no format words falls back to the explainer; the paid ad carries its variants and compliance notes.
//   node setup/test-format.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FMT = path.join(REPO, 'studio', 'tools', 'formatpick.py');
const PY = process.platform === 'win32' ? 'python' : 'python3';
let failures = 0;
const ok = (m) => console.log('ok   ' + m);
const check = (c, m) => { if (c) ok(m); else { failures++; console.error('FAIL: ' + m); } };
const run = (...a) => spawnSync(PY, [FMT, ...a], { encoding: 'utf8' });
const j = (...a) => JSON.parse(run(...a, '--json').stdout);

check(j('--topic', 'a 30 second Meta ad for my course, 20 percent off, drive signups').format === 'paid-ad', 'a Meta ad brief -> paid-ad');
check(j('--topic', 'honest review unboxing creator style of my gadget').format === 'ugc', 'a creator review -> ugc');
check(j('--topic', 'launch promo hero shot for a premium bottle').format === 'product-promo', 'a launch promo -> product-promo');
check(j('--topic', 'kinetic typography logo sting intro').format === 'motion-design', 'kinetic type -> motion-design');
check(j('--topic', 'a carousel of saveable tips').format === 'static-post', 'a carousel -> static-post');
check(j('--topic', 'three automation mistakes explainer').format === 'explainer', 'an explainer -> explainer');
check(j('--topic', 'something unusual about nothing in particular').format === 'explainer', 'no format words -> the explainer default');
check(j('--topic', 'a Meta ad', '--format', 'ugc').format === 'ugc', '--format wins');
{
  const r = j('--topic', 'a Meta ad for my course', '--length', '24');
  const total = r.sections.reduce((a, s) => a + s.seconds, 0);
  check(Math.abs(total - 24) <= 0.6 && r.sections[0].section === 'hook' && r.sections[0].from_s === 0, `the paid ad's sections add up to the length (${total.toFixed(1)} of 24 s)`);
  check(r.compliance.some((c) => /label AI-generated/.test(c)) && r.rules.some((x) => /three hook variants/.test(x)), 'the paid ad carries compliance notes and the three hook variants');
  check(/Variants/.test(run('--topic', 'a Meta ad for my course').stdout), 'the printed brief has a Variants part for a paid ad');
}
{
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'fmt-'));
  const reel = path.join(d, 'r'); fs.mkdirSync(reel);
  fs.writeFileSync(path.join(reel, 'reel.json'), '{"style":"print"}');
  fs.writeFileSync(path.join(reel, 'script.txt'), 'Buy now with a discount. Sign up today for the offer.');
  const out = run(reel);
  check(out.status === 0 && fs.existsSync(path.join(reel, 'format-brief.md')) && JSON.parse(fs.readFileSync(path.join(reel, 'reel.json'), 'utf8')).format === 'paid-ad', 'a reel gets format-brief.md and "format" in reel.json');
  const again = run(reel);
  check(again.status === 0 && /paid-ad/.test(again.stdout), 'a recorded format is reused');
  fs.rmSync(d, { recursive: true, force: true });
}
console.log(failures ? `\n${failures} failing` : '\nall format checks passed');
process.exit(failures ? 1 : 0);
