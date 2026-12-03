#!/usr/bin/env node
// How the score counts what the cold reader listed in (e), (f), (g) (studio/tools/score.py listed()): "None" is zero even when the reader then
// quotes words to explain itself; with bullets, one bullet is one complaint however many things it quotes; a bullet saying nothing was wrong is
// not a complaint; with no bullets, each quoted line counts.
//   node setup/test-coldread-count.mjs
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const TOOLS = path.join(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), 'studio', 'tools');
const PY = process.platform === 'win32' ? 'python' : 'python3';
let failures = 0;
const n = (text) => {
  const code = `import sys, json; sys.path.insert(0, ${JSON.stringify(TOOLS)}); import score; print(len(score.listed(json.loads(sys.stdin.read()))))`;
  return Number(spawnSync(PY, ['-c', code], { input: JSON.stringify(text), encoding: 'utf8' }).stdout.trim());
};
const check = (got, want, m) => { if (got === want) console.log('ok   ' + m); else { failures++; console.error(`FAIL: ${m} (got ${got}, want ${want})`); } };
check(n('None. "Automation" is defined in the reel ("a task that runs itself"). No names.'), 0, '"None." followed by quoted explanation is zero');
check(n('Nothing I had to hear twice.'), 0, '"Nothing ..." is zero');
check(n('- "turn on one alert, in any tool": "in any tool" is vague.\n- "Save this, then fix mistake one first.": no reason given.\n- I did not have to hear any line twice.'), 2, 'two complaint bullets, the "nothing wrong" bullet is not counted, a bullet with two quotes is one');
check(n('"the belt keeps rolling, bare" and "fix all three"'), 2, 'no bullets: each quoted line counts');
check(n('the machine, the chain'), 2, 'no bullets, no quotes: each comma item counts');
check(n(''), 0, 'empty is zero');
console.log(failures ? `\n${failures} failing` : '\nall cold-read count checks passed');
process.exit(failures ? 1 : 0);
