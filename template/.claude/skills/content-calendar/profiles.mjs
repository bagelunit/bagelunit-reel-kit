#!/usr/bin/env node
// Read-only: each tracked competitor's public profile (bio, website, followers, posts) through Meta's business discovery.
//   node .claude/skills/content-calendar/profiles.mjs   -> brand/research/profiles.json
import fs from 'node:fs';
import path from 'node:path';
import { brandRoot, writeAtomic, readJSON } from './lib.mjs';
import { connect } from './instagram.mjs';
const root = brandRoot();
let api;
try { api = connect(root); } catch (e) { console.error(String(e.message || e)); process.exit(1); }
const list = readJSON(path.join(root, 'brand', 'competitors.json'), { accounts: [] }).accounts;
const out = {};
for (const a of list) {
  try {
    const r = await api.get(api.me, { fields: `business_discovery.username(${a.handle}){username,name,biography,website,followers_count,follows_count,media_count}` });
    out[a.handle] = r.business_discovery;
  } catch (e) { out[a.handle] = { error: String(e.message || e).slice(0, 120) }; }
}
writeAtomic(path.join(root, 'brand', 'research', 'profiles.json'), JSON.stringify(out, null, 2) + '\n');
for (const [h, p] of Object.entries(out)) console.log(`@${h} | ${p.name || ''} | ${p.followers_count ?? ''} | ${p.media_count ?? ''} posts | ${p.website || ''} | ${(p.biography || p.error || '').replace(/\n/g, ' / ')}`);
