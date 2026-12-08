#!/usr/bin/env node
// The watch scan: reads every source page in brand/watch.json once (public pages only, never logged in), adds the
// headlines it finds as new items, stamps each source's "checked" date, and flags sources that fail, so a dead link is
// replaced the same day. It writes no claim: every item stays status "new" and "title only (unchecked)" until a person or
// /reel-factcheck reads the official page and clears it in brand/facts.md (house rule 1).
// Pages are read with plain web requests, or with Susanoo Crawl when it is installed (~/dev/susanoo-crawl, or the path in
// SUSANOO_CRAWL), which also reads pages built by scripts. Social pages are listed for a read by hand. Costs nothing.
// Run it by hand or once a day from a scheduler (launchd, cron, Task Scheduler):
//   node scripts/watch-scan.mjs [--dry] [--only <group id>] [--limit 8]
// Writes brand/watch.json (a copy of the old one in brand/watch.before-scan.json) and brand/research/watch/<date>.md.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WATCH = path.join(ROOT, 'brand', 'watch.json');
const CRAWL = process.env.SUSANOO_CRAWL || path.join(os.homedir(), 'dev', 'susanoo-crawl', 'bin', 'susanoo-crawl.js');
const args = process.argv.slice(2);
const dry = args.includes('--dry');
const only = args.includes('--only') ? args[args.indexOf('--only') + 1] : '';
const perSource = Number(args.includes('--limit') ? args[args.indexOf('--limit') + 1] : 8);
const today = new Date().toISOString().slice(0, 10);
const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };

if (!fs.existsSync(WATCH)) { console.log('No brand/watch.json yet: add the pages to follow with /content-calendar watch, then run this again.'); process.exit(0); }
const watch = JSON.parse(fs.readFileSync(WATCH, 'utf8'));
const groups0 = watch.groups || watch.platforms || [];
const groups = groups0.filter((g) => !only || g.id === only);
const freshMs = (Number(watch.fresh_days) || 14) * 864e5;

// one page as markdown-style links ([text](url)): Susanoo Crawl when installed, else a plain request and the page's <a> tags
const unhtml0 = (s) => String(s || '').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
async function fetchPage(url) {
  try {
    const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (watch-scan)' }, signal: AbortSignal.timeout(45000) });
    if (!res.ok) return { ok: false, status: res.status, md: '' };
    const html = (await res.text()).replace(/<(script|style|noscript)[\s\S]*?<\/\1>/gi, ' ');
    // each link becomes [text](absolute url), with the text around it kept so a nearby date is still found
    const md = html.replace(/<a\b[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi, (m, href, inner) => {
      let abs = ''; try { abs = new URL(href.replace(/&amp;/g, '&'), url).href; } catch { return ' '; }
      return ` [${unhtml0(inner).replace(/[[\]]/g, '')}](${abs}) `;
    }).replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&nbsp;/g, ' ').replace(/[ \t]+/g, ' ');
    return { ok: true, status: res.status, md };
  } catch (e) { return { ok: false, status: 0, md: '', error: String(e.message || e).slice(0, 120) }; }
}
const scrape = (url) => (!fs.existsSync(CRAWL) ? fetchPage(url) : new Promise((resolve) => {
  execFile('node', [CRAWL, 'scrape', url, '--json', '--link-style', 'inline', '--max-chars', '120000', '--timeout', '45000'], { maxBuffer: 40 * 1024 * 1024, timeout: 90000 }, (err, stdout) => {
    try { const d = JSON.parse(stdout); resolve({ ok: d.success !== false && Number(d.status) < 400, status: d.status, md: d.markdown || '', error: d.error }); } catch { resolve({ ok: false, status: 0, md: '', error: err ? String(err.message).slice(0, 120) : 'no answer' }); }
  });
}));

// "Dec 5, 2026", "December 5 2026", "2026-12-05", "5 Dec 2026"
function findDate(text) {
  let m = text.match(/\b(20\d\d)-(\d\d)-(\d\d)\b/); if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = text.match(/\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.? (\d{1,2}),? (20\d\d)\b/i); if (m) return `${m[3]}-${String(MONTHS[m[1].toLowerCase()]).padStart(2, '0')}-${m[2].padStart(2, '0')}`;
  m = text.match(/\b(\d{1,2}) (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.? (20\d\d)\b/i); if (m) return `${m[3]}-${String(MONTHS[m[2].toLowerCase()]).padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  m = text.match(/\b(\d{1,2}) (hours?|days?) ago\b/i); if (m) return new Date(Date.now() - Number(m[1]) * (/hour/i.test(m[2]) ? 36e5 : 864e5)).toISOString().slice(0, 10);
  return '';
}
const DATE_TAIL = /\s*(?:\b(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.? \d{1,2},? 20\d\d|\b20\d\d-\d\d-\d\d|\b\d{1,2} (?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]* 20\d\d)\s*$/i;

function headlines(md, base, undatedOk) {
  const out = [], seen = new Set();
  const re = /\[([^\]]{12,400})\]\((https?:\/\/[^)\s]+)\)/g; let m;
  while ((m = re.exec(md))) {
    let text = m[1].replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/\s+/g, ' ').trim();
    const url = m[2].replace(/[#?].*$/, '');
    if (seen.has(url) || /\.(png|jpe?g|svg|gif|webp|css|js)$/i.test(url)) continue;
    const date = findDate(text) || findDate(md.slice(Math.max(0, m.index - 80), m.index + m[0].length + 80));
    const cut = text.search(/(?:\b(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.? \d{1,2},? 20\d\d|\b20\d\d-\d\d-\d\d|\b\d{1,2} (?:hours?|days?) ago|\b(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]* 20\d\d)/i);
    if (cut > 14) text = text.slice(0, cut);
    text = text.replace(DATE_TAIL, '').replace(/\s*\d+ ?min.*$/i, '').trim();
    if (text.length < 20 || text.length > 200 || text.split(' ').length < 3) continue;
    if (/^(read more|learn more|sign up|log in|get started|skip to|privacy|terms|cookie|subscribe|contact|careers|pricing)/i.test(text)) continue;
    let host = ''; try { host = new URL(url).hostname.replace(/^www\./, ''); } catch { continue; }
    let bhost = ''; try { bhost = new URL(base).hostname.replace(/^www\./, ''); } catch { /* */ }
    const sameSite = host === bhost || host.endsWith('.' + bhost.split('.').slice(-2).join('.')) || bhost.endsWith(host.split('.').slice(-2).join('.'));
    const articleish = /\/(index|news|blog|posts?|articles?|updates?|releases?|changelog|press|stories|research|20\d\d)\b/i.test(url) || /github\.com\/[^/]+\/[^/]+\/?$/.test(url);
    if (!sameSite || !articleish) continue;
    if (date && Date.parse(date) < Date.now() - freshMs) continue;     // old, not "new"
    if (!date && !undatedOk) continue;                                  // no date: only release-notes style sources may show undated items
    seen.add(url); out.push({ title: text, url, date });
  }
  return out;
}

// GitHub sources (kind "github"): read the repos themselves, not the page's menu links.
// - a source with "api" (a GitHub search query, e.g. "topic:self-hosted") asks GitHub's public search API for the repos in that
//   topic created in the last 30 days with the most stars (no key; GitHub allows 10 searches a minute, so they are spaced out)
// - github.com/trending pages are read from their HTML (one row per repo)
const GH_MAX = 10;
// repos that look like cracked software, malware bait or spam tools never become leads
const GH_BAD = /\b(crack(ed)?|keygen|activator|activation key|license key|serial key|patch(ed)? version|full version|pre-?activated|free download|for windows 1[01](\/1[01])?|auto-?registration|register(ing)? bot|account generator|mass (dm|follow)|stealth|bypass|undetect)/i;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ghQueue = Promise.resolve();
const ghSpaced = (fn) => (ghQueue = ghQueue.then(() => sleep(7000)).then(fn));
const unhtml = (s) => String(s || '').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim();
async function githubItems(s) {
  const headers = { 'User-Agent': 'watch-scan', Accept: 'application/vnd.github+json' };
  try {
    if (s.api) {
      const since = new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10);
      const q = `${s.api} created:>${since} stars:>20`;
      const ask = () => fetch(`https://api.github.com/search/repositories?q=${encodeURIComponent(q)}&sort=stars&order=desc&per_page=${GH_MAX}`, { headers });
      let res = await ghSpaced(ask);
      if (res.status === 403 || res.status === 429) res = await ghSpaced(() => sleep(61000).then(ask));   // GitHub's search limit: wait a minute, try once more
      if (!res.ok) return { ok: false, status: res.status };
      const d = await res.json();
      return { ok: true, items: (d.items || []).filter((r) => !GH_BAD.test(`${r.full_name} ${r.description || ''}`)).map((r) => ({ url: r.html_url, title: `${r.full_name}: ${unhtml(r.description).slice(0, 140) || 'no description'} (${r.stargazers_count.toLocaleString('en-US')} stars, new ${r.created_at.slice(0, 10)})` })) };
    }
    const res = await fetch(s.url, { headers: { 'User-Agent': 'Mozilla/5.0 (watch-scan)' } });
    if (!res.ok) return { ok: false, status: res.status };
    const html = await res.text();
    const items = [];
    for (const art of html.match(/<article class="Box-row">[\s\S]*?<\/article>/g) || []) {
      const n = art.match(/<h2[^>]*>\s*<a[^>]*href="\/([^"]+)"/); if (!n) continue;
      const desc = unhtml((art.match(/<p class="col-9[^"]*">([\s\S]*?)<\/p>/) || [])[1]);
      const st = (art.match(/([\d,]+) stars (today|this week|this month)/) || [])[0];
      if (GH_BAD.test(`${n[1]} ${desc}`)) continue;
      items.push({ url: `https://github.com/${n[1]}`, title: `${n[1]}: ${desc.slice(0, 140) || 'no description'}${st ? ` (${st})` : ''}` });
    }
    return items.length ? { ok: true, items } : { ok: false, status: 'no repos found on the page' };
  } catch (e) { return { ok: false, error: String(e.message || e).slice(0, 120) }; }
}

const known = new Set(groups.flatMap((g) => (g.items || []).map((i) => i.url)));
const tasks = groups.flatMap((g) => (g.sources || []).map((s) => ({ g, s })));
const report = { added: [], failed: [], social: [], read: 0 };
let next = 0;
async function worker() {
  while (next < tasks.length) {
    const { g, s } = tasks[next++];
    if (/^https?:\/\/([a-z0-9-]+\.)*(instagram|tiktok|youtube|x|twitter|facebook|threads)\.com\b|^https?:\/\/(blog|business)\.x\.com|youtube\.com\/@/i.test(s.url)) { report.social.push(`${g.name} / ${s.label}`); s.note = `Social page: not scanned automatically (read it by hand).`; continue; }
    if (s.kind === 'github') {
      const r = await githubItems(s);
      if (!r.ok) { report.failed.push(`${g.name} / ${s.label}: ${s.url} (${r.status || r.error})`); s.note = `Could not be read on ${today} (${r.status || r.error}). Check the link.`; continue; }
      report.read += 1; s.checked = today; if (/^Could not be read/.test(s.note || '')) s.note = '';
      for (const h of r.items.slice(0, GH_MAX)) {
        if (known.has(h.url)) continue; known.add(h.url);
        (g.items ||= []).unshift({ date: today, title: h.title, url: h.url, status: 'new', note: `${s.label}: repo lead (unchecked); date is the day it was first seen. Read its README, license and issues before a reel recommends it.` });
        report.added.push(`${g.name}: ${h.title}`);
      }
      continue;
    }
    const r = await scrape(s.url);
    if (!r.ok) { report.failed.push(`${g.name} / ${s.label}: ${s.url} (${r.status || r.error})`); s.note = `Could not be read on ${today} (${r.status || r.error}). Check the link.`; continue; }
    report.read += 1; s.checked = today; if (/^Could not be read/.test(s.note || '')) s.note = '';
    for (const h of headlines(r.md, s.url, ['notes', 'github'].includes(s.kind)).slice(0, ['notes', 'github'].includes(s.kind) ? 3 : perSource)) {
      if (known.has(h.url)) continue; known.add(h.url);
      const item = { date: h.date || today, title: h.title, url: h.url, status: 'new', note: `${s.label}: title only (unchecked)${h.date ? '' : '; no date shown, date is the day it was first seen'}.` };
      (g.items ||= []).unshift(item); report.added.push(`${g.name}: ${h.title}`);
    }
  }
}
await Promise.all([worker(), worker(), worker(), worker()]);

for (const g of groups) g.items = (g.items || []).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
watch.updated = today;
const digest = `# Watch scan ${today}\n\nRead ${report.read} of ${tasks.length} source pages. ${report.added.length} new item(s), ${report.failed.length} source(s) failed, ${report.social.length} social page(s) left for a manual read.\n\n## New\n${report.added.map((x) => `- ${x}`).join('\n') || '- none'}\n\n## Failed (check or replace the link)\n${report.failed.map((x) => `- ${x}`).join('\n') || '- none'}\n\nEvery item is a lead, not a fact: read the official page and clear it in brand/facts.md (or via /reel-factcheck sources.json) before a script states it.\n`;
if (dry) { console.log(digest); process.exit(0); }
fs.copyFileSync(WATCH, WATCH.replace(/\.json$/, `.before-scan.json`));
fs.writeFileSync(WATCH, JSON.stringify(watch, null, 2) + '\n');
fs.mkdirSync(path.join(ROOT, 'brand', 'research', 'watch'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'brand', 'research', 'watch', `${today}.md`), digest);
console.log(`watch scan: read ${report.read}/${tasks.length} pages, ${report.added.length} new items, ${report.failed.length} failed: brand/research/watch/${today}.md`);
