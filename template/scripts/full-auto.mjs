#!/usr/bin/env node
// Full auto for this brand, run from the brand folder:  node scripts/full-auto.mjs on|off|status
// on = autopilot.gates, final, post and retime all true: a reel is made, checked and published with no approvals. off = all four false.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const file = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'brand', 'brand.json');
const cmd = process.argv[2] || 'status';
if (!['on', 'off', 'status'].includes(cmd)) { console.error('usage: node scripts/full-auto.mjs on|off|status'); process.exit(1); }
const brand = JSON.parse(fs.readFileSync(file, 'utf8'));
brand.autopilot = brand.autopilot || {};
if (cmd !== 'status') {
  for (const k of ['gates', 'final', 'post', 'retime']) brand.autopilot[k] = cmd === 'on';
  fs.writeFileSync(file, JSON.stringify(brand, null, 2) + '\n');
}
for (const [k, what] of [['gates', 'script and visual plan approve themselves'], ['final', 'the final video approves itself'], ['post', 'approved reels are published'], ['retime', 'posting times follow your own numbers']]) {
  console.log(`${brand.autopilot[k] === true ? 'ON ' : 'off'}  autopilot.${k}: ${what}`);
}
if (brand.autopilot.post === true) console.log('Publishing also needs this brand\'s publisher connected and live: node publisher/scripts/schedule.mjs status (set up with /reel-posting).');
