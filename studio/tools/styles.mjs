// styles.mjs · the one list of bagelunit styles. Every style, whether its reel is hand-written shot code ('shots': print, depth,
// talking) or a scenes.json of shot files ('scenes'), is a folder in styles/ and an entry in styles/STYLES.json.
import fs from 'node:fs';
import path from 'node:path';
import { SKILL } from './server.mjs';

export const STYLES_DIR = path.join(SKILL, 'styles');
const readJSON = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };

export const registry = () => readJSON(path.join(STYLES_DIR, 'STYLES.json'), { styles: [] });

// every style the kit can make a tall reel in: in the registry, with its folder on disk and what it needs to run
export function all() {
  return (registry().styles || [])
    .filter((s) => (s.formats || []).includes('tall') && fs.existsSync(path.join(STYLES_DIR, s.id)))
    .filter((s) => (s.kind === 'shots' ? fs.existsSync(path.join(STYLES_DIR, s.id, 'starter')) : fs.existsSync(path.join(STYLES_DIR, s.id, 'engine.js'))));
}
export const ids = () => all().map((s) => s.id);
export const info = (id) => all().find((s) => s.id === id) || null;
export const kindOf = (id) => info(id)?.kind || null;
export const dirOf = (id) => path.join(STYLES_DIR, id);
