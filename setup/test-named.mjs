// kit named: lists real names in a script, marks cleared ones, proposes rows for the rest
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import assert from 'node:assert'; import { spawnSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), root = path.join(here, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'named-'));
fs.mkdirSync(path.join(tmp, 'brand'), { recursive: true }); fs.mkdirSync(path.join(tmp, 'reels', 'r1'), { recursive: true });
fs.writeFileSync(path.join(tmp, 'brand', 'brand.json'), '{}');
fs.writeFileSync(path.join(tmp, 'brand', 'facts.md'), '| Claim | Source | Cleared | Notes |\n|---|---|---|---|\n| Sentry sends alerts when software fails | sentry.io | 2026-12-03 | name only |\n');
fs.writeFileSync(path.join(tmp, 'reels', 'r1', 'script.txt'), 'Turn on a failure alert, like Sentry. Then ask Notion to track it, say Linear for tickets.\n');
const r = spawnSync(process.platform === 'win32' ? 'python' : 'python3', [path.join(root, 'studio', 'tools', 'named.py'), path.join(tmp, 'reels', 'r1'), '--json'], { encoding: 'utf8', env: { ...process.env, PYTHONIOENCODING: 'utf-8' } });
assert.equal(r.status, 0, r.stderr);
const o = JSON.parse(r.stdout), by = Object.fromEntries(o.map((x) => [x.name, x.cleared]));
assert.equal(by.Sentry, true, 'Sentry is cleared');
assert.equal(by.Linear, false, 'Linear is not cleared');
assert.ok(fs.readFileSync(path.join(tmp, 'reels', 'r1', 'build', 'facts-proposed.md'), 'utf8').includes('Linear'), 'a row is proposed for Linear');
assert.ok(!fs.readFileSync(path.join(tmp, 'reels', 'r1', 'build', 'facts-proposed.md'), 'utf8').includes('| Sentry'), 'no row for the cleared name');
console.log('test-named: 4 checks passed');
