// aspects.mjs · the placements a reel is delivered in, for the JavaScript tools (the same maths as tools/kitcore.py, from one file:
// studio/aspects.json). Every engine renders the full 1080x1920 stage; a feed placement is a crop of the finished picture (4:5 the
// middle 1080x1350, 1:1 the middle 1080x1080). A reel lists them in reel.json "placements" (default ["9:16"]); with more than one,
// every shot is built inside the intersection of their text areas (safeBox), so it survives every crop. With no "placements" (or only
// "9:16") everything here returns the kit's one safe zone, x 60..960, y 250..1620, exactly as before. studio/playbook/placements.md.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const FILE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'aspects.json');
// used only when aspects.json cannot be read: the 9:16 stage alone, so a broken file never changes a single-placement reel
const FALLBACK = {
  frame: { w: 1080, h: 1920 }, default: ['9:16'], order: ['9:16'],
  zones: { top: [250, 700], middle: [700, 1250], lower: [1250, 1620], full: [250, 1620] },
  placements: { '9:16': { tag: '9x16', name: 'full screen', size: [1080, 1920], crop: { x: 0, y: 0, w: 1080, h: 1920 }, margin: { top: 250, bottom: 300, left: 60, right: 120 } } },
};
let cache = null;
export function table() {
  if (cache) return cache;
  try {
    const d = JSON.parse(fs.readFileSync(FILE, 'utf8'));
    cache = d && d.placements && d.placements['9:16'] && d.zones && d.frame ? d : FALLBACK;
  } catch { cache = FALLBACK; }
  return cache;
}

export const ids = () => table().order.filter((p) => table().placements[p]);
export const info = (id) => table().placements[id] || null;
export const tagOf = (id) => info(id)?.tag || String(id).replace(':', 'x');
const round = (v) => Math.floor(v + 0.5);

// '4:5', '4x5', '1:1', '1x1', '9:16' -> the id, or null
export function normalise(v) {
  const s = String(v ?? '').trim().toLowerCase().replace('x', ':');
  return ids().includes(s) ? s : null;
}

// the reel's placements, in the kit's order, always starting with 9:16 (the main final). cfg is reel.json (an object).
export function placementsOf(cfg) {
  const raw = cfg && Array.isArray(cfg.placements) ? cfg.placements : [];
  const want = new Set(raw.map(normalise).filter(Boolean));
  return ['9:16', ...ids().filter((p) => p !== '9:16' && want.has(p))];
}
export const unknownOf = (cfg) => (cfg && Array.isArray(cfg.placements) ? cfg.placements.filter((p) => !normalise(p)).map(String) : []);
export const isMulti = (cfg) => placementsOf(cfg).length > 1;

// [x0, y0, x1, y1]: where text may sit for one placement, in 9:16 frame pixels (its crop minus its margins)
export function textArea(id) {
  const p = info(id);
  if (!p) throw new Error(`no placement "${id}" (the kit has ${ids().join(', ')})`);
  const c = p.crop, m = p.margin;
  return [c.x + m.left, c.y + m.top, c.x + c.w - m.right, c.y + c.h - m.bottom];
}

// [x0, y0, x1, y1]: the intersection of the text areas of every placement listed (9:16 always included), in 9:16 pixels
export function safeBox(cfgOrIds) {
  const list = Array.isArray(cfgOrIds) ? cfgOrIds : placementsOf(cfgOrIds);
  const all = list.includes('9:16') ? list : ['9:16', ...list];
  return all.map(textArea).reduce((a, b) => [Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.min(a[2], b[2]), Math.min(a[3], b[3])]);
}

// {top, bottom, left, right}: the same box as margins of the 1080x1920 frame (the shape tools/qa.py's SAFE has)
export function safeMargins(cfgOrIds) {
  const [x0, y0, x1, y1] = safeBox(cfgOrIds), F = table().frame;
  return { top: y0, bottom: F.h - y1, left: x0, right: F.w - x1 };
}

// {top: [y0, y1], middle, lower, full}: the plan's zones mapped onto the safe box (each keeps its share of the 9:16 safe height)
export function zoneBands(cfgOrIds) {
  const base = textArea('9:16'), [, y0, , y1] = safeBox(cfgOrIds), span = base[3] - base[1];
  const m = (v) => round(y0 + ((v - base[1]) * (y1 - y0)) / span);
  return Object.fromEntries(Object.entries(table().zones).map(([z, [a, b]]) => [z, [m(a), m(b)]]));
}

// the crop of each feed placement the reel declares, for drawing: [{id, tag, y0, y1, area: [x0, y0, x1, y1]}]
export function cropsOf(cfg) {
  return placementsOf(cfg).filter((p) => p !== '9:16').map((p) => { const c = info(p).crop; return { id: p, tag: tagOf(p), y0: c.y, y1: c.y + c.h, area: textArea(p) }; });
}

// what `--placement` asked for: 'all' (the reel's declared feed placements, else every feed placement), one id or a comma list
export function parseArg(v, cfg) {
  if (v === true || v == null || v === '') throw new Error(`--placement takes ${ids().filter((p) => p !== '9:16').join(', ')} or all`);
  const s = String(v).trim().toLowerCase();
  if (s === 'all') {
    const declared = placementsOf(cfg).filter((p) => p !== '9:16');
    return declared.length ? declared : ids().filter((p) => p !== '9:16');
  }
  const out = [];
  for (const part of s.split(',').map((x) => x.trim()).filter(Boolean)) {
    const id = normalise(part);
    if (!id || id === '9:16') throw new Error(`--placement: "${part}" is not a feed placement (the kit has ${ids().filter((p) => p !== '9:16').join(', ')}, or all; 9:16 is the main final)`);
    if (!out.includes(id)) out.push(id);
  }
  if (!out.length) throw new Error('--placement needs a placement: 4:5, 1:1 or all');
  return out;
}
