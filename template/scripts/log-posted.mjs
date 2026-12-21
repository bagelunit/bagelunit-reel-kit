#!/usr/bin/env node
// Records every posted reel in brand/log.md, so nobody has to run /reel-posting for it by hand.
// A reel counts as posted when its approvals.md has a "Posted ..." line under ## Posting (written by
// publisher/scripts/pull.mjs or by hand). Appends one row per reel not yet in the log; never rewrites rows.
// Usage: node scripts/log-posted.mjs [--dry]
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const dry = process.argv.includes('--dry');
const read = (p) => { try { return fs.readFileSync(p, 'utf8'); } catch { return ''; } };
const cells = (l) => l.split('|').slice(1, -1).map((c) => c.trim());
const clean = (s) => String(s || '').replace(/\|/g, '/').replace(/\s+/g, ' ').trim();

const logPath = path.join(root, 'brand', 'log.md');
const log = read(logPath);
if (!log) { console.error('brand/log.md not found: run from the brand folder'); process.exit(1); }
const logged = new Set(log.split('\n').filter((l) => l.startsWith('| 20')).map((l) => cells(l)[1]));

// plan rows by folder, for goal and angle
const plan = new Map();
for (const l of read(path.join(root, 'brand', 'plan.md')).split('\n').filter((x) => x.startsWith('| 20'))) {
  const c = cells(l);
  if (c[4]) plan.set(c[4].replace(/^reels\//, '').replace(/\/$/, ''), { goal: c[2], angle: c[3] });
}

// every reel folder, flat or dated layout
const dirs = [];
const walk = (d, depth) => {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    if (!e.isDirectory() || e.name.startsWith('_') || e.name.startsWith('.')) continue;
    const p = path.join(d, e.name);
    if (fs.existsSync(path.join(p, 'approvals.md'))) dirs.push(p);
    else if (depth < 3) walk(p, depth + 1);
  }
};
walk(path.join(root, 'reels'), 0);

const rows = [];
for (const dir of dirs.sort()) {
  const slug = path.basename(dir);
  if (logged.has(slug) || slug.startsWith('test-')) continue;
  const posting = (read(path.join(dir, 'approvals.md')).split(/^## Posting\s*$/m)[1] || '').split(/^## /m)[0];
  const posted = posting.split('\n').filter((l) => /^-\s+\d{4}-\d{2}-\d{2}.*\bPosted\b/.test(l));
  if (!posted.length) continue;
  const date = posted.map((l) => l.match(/\d{4}-\d{2}-\d{2}/)[0]).sort()[0];
  const where = [...new Set(posted.map((l) => {
    const m = l.match(/Posted (?:by hand )?on ([^:]+):/); return m ? m[1].replace(/^@.*/, 'Instagram').trim() : 'posted';
  }))].join(', ');
  const base = slug.replace(/-link$/, '');
  const p = plan.get(slug) || plan.get(base) || {};
  const first = clean((read(path.join(dir, 'script.txt')).split('\n').find((l) => l.trim()) || '-'));
  const note = `${where} (auto from posting lines)${slug.endsWith('-link') ? `; link version of ${base}` : ''}`;
  rows.push(`| ${date} | ${slug} | - | ${first} | ${clean(p.goal) || '-'} | ${clean(p.angle) || '-'} | - | ${clean(note)} |`);
}

if (!rows.length) { console.log('log-posted: nothing new to record'); process.exit(0); }
if (!dry) fs.appendFileSync(logPath, (log.endsWith('\n') ? '' : '\n') + rows.join('\n') + '\n');
console.log(`log-posted: ${dry ? 'would add' : 'added'} ${rows.length} row(s) to brand/log.md`);
for (const r of rows) console.log('  ' + cells(r).slice(0, 2).join('  '));
