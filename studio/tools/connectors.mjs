#!/usr/bin/env node
// connectors.mjs · which outside tool does which job, per stage, for this brand and (given a reel) for this reel's plan. Existence checks
// only (the same detection as kit suggest); nothing is sent anywhere and nothing is bought.
//   kit connectors                 every stage: what it uses now (a connected tool or the kit's own code) and what a connector would add
//   kit connectors <reel>          the same, plus the reel: each planned non-code shot (tool "blender", "generated", "clip" in
//                                  visual-plan.json) against what is connected, and the spend ledger against the brand's ceiling
//   kit connectors [<reel>] --json the same as data; exit 1 when a planned shot needs a connector that is not connected, or the
//                                  reel's spend passes its ceiling
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as suggest from './suggest.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const MAP_FILE = path.join(HERE, '..', 'connectors.json');
const readJson = (f, fb) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return fb; } };

export function ceilingFor(brandDir, tool) {
  const t = brandDir ? (readJson(path.join(brandDir, 'brand', 'brand.json'), {}).tools || {})[tool] : null;
  const v = t && typeof t === 'object' ? t.budget_per_reel : null;
  return typeof v === 'number' && v >= 0 ? v : null;
}

export function spendOf(reelDir) {
  const entries = (readJson(path.join(reelDir, 'build', 'spend.json'), {}).entries || []).filter((e) => e && typeof e === 'object');
  const byTool = {};
  for (const e of entries) {
    const t = (byTool[e.tool] ||= { spent: 0, quotedOpen: 0 });
    if (e.kind === 'spent') t.spent += Number(e.credits) || 0;
  }
  for (const e of entries) if (e.kind === 'quote' && !entries.some((s) => s.kind === 'spent' && s.tool === e.tool && s.what === e.what)) byTool[e.tool].quotedOpen += Number(e.credits) || 0;
  return byTool;
}

export function report({ brandDir, reelDir, mcp = suggest.mcpServers(), catalog = suggest.loadCatalog(), map = readJson(MAP_FILE, { stages: [], plan_tools: {} }) }) {
  const state = brandDir ? (() => { try { return suggest.stateOf(suggest.readBrandJson(brandDir).data); } catch { return suggest.stateOf({}); } })() : suggest.stateOf({});
  const rows = suggest.statusAll(catalog, state, mcp);
  const connected = (id) => rows.some((r) => r.id === id && r.status === 'connected');
  const stages = map.stages.map((s) => {
    const have = s.options.filter((o) => connected(o.tool));
    const names = (list) => list.map((o) => ({ tool: o.tool, name: (rows.find((r) => r.id === o.tool) || {}).name || o.tool, role: o.role }));
    let uses = have.length ? names(have) : [];
    let note = '';
    if (s.id === 'feedback' && brandDir) {
      const csv = path.join(brandDir, 'brand', 'insights.csv');
      const n = fs.existsSync(csv) ? Math.max(0, fs.readFileSync(csv, 'utf8').split(/\r?\n/).filter((l) => l.trim()).length - 1) : 0;
      note = `${n} posted reel(s) in brand/insights.csv`;
    }
    return { id: s.id, title: s.title, builtin: s.builtin, uses, available: names(s.options.filter((o) => !connected(o.tool))), doc: s.doc || '', note };
  });
  const out = { stages, reel: null, problems: [] };
  if (reelDir) {
    const plan = readJson(path.join(reelDir, 'visual-plan.json'), null);
    const shots = plan && Array.isArray(plan.shots) ? plan.shots : [];
    const planned = shots.filter((s) => s && s.tool && s.tool !== 'code').map((s) => {
      const options = map.plan_tools[s.tool] || [];
      const named = s.asset && options.find((o) => String(s.asset).toLowerCase().includes(o));
      const need = named ? [named] : options;
      const ok = need.some(connected);
      return { shot: s.id, tool: s.tool, asset: s.asset || '', needs: need, connected: ok };
    });
    for (const p of planned) if (!p.connected) out.problems.push(`${p.shot} uses "${p.tool}" but none of ${p.needs.join(', ')} is connected (kit suggest ${p.needs[0]} shows how). Every other shot is code and needs nothing.`);
    const spend = spendOf(reelDir), money = {};
    for (const [tool, v] of Object.entries(spend)) {
      const cap = ceilingFor(brandDir, tool);
      money[tool] = { ...v, ceiling: cap };
      if (cap !== null && v.spent > cap) out.problems.push(`${tool} spend ${v.spent} passes this reel's ceiling of ${cap} credits`);
      else if (cap !== null && v.spent + v.quotedOpen > cap) out.problems.push(`${tool}: ${v.spent} spent plus ${v.quotedOpen} quoted and not yet run passes the ceiling of ${cap} credits: ask the owner before running them`);
    }
    out.reel = { name: path.basename(reelDir), hasPlan: !!plan, codeShots: shots.length - planned.length, planned, money };
  }
  return out;
}

export function render(r) {
  const L = ['Connectors: the kit makes every reel from its own code; a connector only adds. Only connectors the kit is tied into are listed. Nothing is sent anywhere.', '',
    'Each stage has two paths. Path A uses a connector. Path B uses only the kit. Both finish the reel.', ''];
  for (const s of r.stages) {
    const on = s.uses.length ? 'A (a connector is connected)' : 'B (the kit alone)';
    L.push(`${s.title}   [you are on path ${on}]`);
    const withTools = [...s.uses.map((u) => ({ ...u, have: true })), ...s.available.map((u) => ({ ...u, have: false }))];
    if (withTools.length) {
      L.push('  Path A, with a connector:');
      for (const u of withTools) L.push(`    - ${u.name}: ${u.role}  ${u.have ? '[connected]' : `(kit suggest ${u.tool})`}`);
    } else L.push('  Path A: none (this stage needs no connector)');
    L.push(`  Path B, without: ${s.builtin}`);
    if (s.note) L.push(`  ${s.note}`);
    if (s.doc) L.push(`  see: ${s.doc}`);
    L.push('');
  }
  if (r.reel) {
    L.push('', `This reel (${r.reel.name}): ${r.reel.hasPlan ? `${r.reel.codeShots} shot(s) are code` : 'no visual-plan.json yet'}`);
    for (const p of r.reel.planned) L.push(`  ${p.shot}: ${p.tool}${p.asset ? ` (${p.asset})` : ''}  ${p.connected ? 'connector ready' : 'NOT CONNECTED: needs ' + p.needs.join(' or ')}`);
    for (const [tool, m] of Object.entries(r.reel.money)) L.push(`  ${tool}: ${m.spent} credits spent` + (m.ceiling !== null ? ` of ${m.ceiling}` : ' (no ceiling: ask before every job)') + (m.quotedOpen ? `, ${m.quotedOpen} quoted and not yet run` : ''));
    if (!r.reel.planned.length && !Object.keys(r.reel.money).length) L.push('  no connector shots and no spend');
  }
  for (const p of r.problems) L.push(`PROBLEM ${p}`);
  L.push(r.problems.length ? `\nconnectors: ${r.problems.length} problem(s)` : '\nconnectors: ok');
  return L.join('\n');
}

export async function cli(args, { cwd = process.cwd(), out = (s) => console.log(s), resolveReel } = {}) {
  const json = args.includes('--json');
  const pos = args.filter((a) => !a.startsWith('--'));
  let reelDir = null;
  if (pos[0]) { reelDir = resolveReel ? resolveReel(pos[0]) : path.resolve(cwd, pos[0]); if (!fs.existsSync(reelDir)) { console.error(`kit connectors: no reel folder ${pos[0]}`); return 2; } }
  const brandDir = suggest.findBrandDir(reelDir || cwd);
  const r = report({ brandDir, reelDir });
  out(json ? JSON.stringify(r, null, 2) : render(r));
  return r.problems.length ? 1 : 0;
}

const isMain = (() => { try { return fs.realpathSync.native(process.argv[1]) === fs.realpathSync.native(fileURLToPath(import.meta.url)); } catch { return false; } })();
if (isMain) cli(process.argv.slice(2)).then((c) => { process.exitCode = c; });
