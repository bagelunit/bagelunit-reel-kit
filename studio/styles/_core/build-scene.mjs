// Turns one scene into one self-contained HTML page: runtime + style + your animation.
//
//   node core/build-scene.mjs --code scenes/001.js --words scenes/001.words.json \
//     --duration 12.4 --narration "Why is the sky blue?" --style styles/my-style --out scenes/001.html
//
// --style is optional. It points at a folder holding engine.css and engine.js.
// --template + --props use a template from that engine. Otherwise --code is the body of
// function scene(V, S, root).
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const { values: a } = parseArgs({
  options: {
    code: { type: 'string' },
    template: { type: 'string' },
    props: { type: 'string' },
    words: { type: 'string' },
    narration: { type: 'string', default: '' },
    duration: { type: 'string', default: '5' },
    width: { type: 'string', default: '1920' },
    height: { type: 'string', default: '1080' },
    seed: { type: 'string', default: '1' },
    style: { type: 'string' },
    out: { type: 'string' },
    // "none": open on the built picture (no build-in from nothing); a number: seconds of build-in to skip. See runtime.js.
    enter: { type: 'string' },
  },
});
if (!a.out || (!a.code && !a.template)) {
  console.error('Need --out and one of --code or --template');
  process.exit(1);
}

const read = (p) => (p && existsSync(p) ? readFileSync(p, 'utf8') : '');
const here = dirname(fileURLToPath(import.meta.url));
const runtime = readFileSync(join(here, 'runtime.js'), 'utf8').replaceAll('__RUNTIME_VERSION__', '1');
// directed motion (moves.js, an ES module shared with the shot styles): embedded here as V.moves, since a scene page loads no files
const moves = `(function () {\n${readFileSync(join(here, 'moves.js'), 'utf8').replace(/^export /gm, '')}\nwindow.V.moves = { act, follow, squash, shape, lag, idle, SHAPES };\n})();`;
const css = a.style ? read(join(a.style, 'engine.css')) : '';
const engine = a.style ? read(join(a.style, 'engine.js')) : '';

// ---- fonts: every scene page is self-contained (no network, no files), so the kit's own open-licensed fonts (studio/fonts, SIL OFL)
// are embedded as data. A style's CSS and code name system fonts (Impact, Segoe Print, Georgia...) that look different on every
// machine, so each such name is mapped onto a bundled font. The same reel then renders the same everywhere. Only the fonts a
// scene's engine, style and code actually name are embedded.
const FONT_DIR = join(here, '..', '..', 'fonts');
const FACES = {   // key: [file, css format, weight range]
  anton: ['Anton-Regular.ttf', 'truetype', '100 900'],
  inter500: ['Inter-Medium.ttf', 'truetype', '100 600'], inter700: ['Inter-Bold.ttf', 'truetype', '601 750'], inter800: ['Inter-ExtraBold.ttf', 'truetype', '751 900'],
  caveat: ['Caveat-700.woff2', 'woff2', '100 900'],
  playfair: ['PlayfairDisplay-var.ttf', 'truetype', '400 900'],
  plex500: ['IBMPlexMono-Medium.ttf', 'truetype', '100 550'], plex600: ['IBMPlexMono-SemiBold.ttf', 'truetype', '551 900'],
  figtree: ['Figtree-var.ttf', 'truetype', '300 900'],
  nunito: ['Nunito-var.ttf', 'truetype', '200 1000'],
  oswald: ['Oswald-var.ttf', 'truetype', '200 700'],
};
const FONT_MAP = [   // [bundled faces, the font names it stands in for]
  [['anton'], ['Impact', 'Haettenschweiler', 'Franklin Gothic Demi Cond', 'Franklin Gothic Heavy', 'Arial Narrow Bold', 'Luckiest Guy', 'Bangers', 'Anton']],
  [['inter800'], ['Arial Black', 'Archivo Black', 'Segoe UI Black']],
  [['caveat'], ['Segoe Print', 'Bradley Hand', 'Comic Sans MS', 'Chalkboard SE', 'Comic Neue', 'Patrick Hand', 'Caveat']],
  [['playfair'], ['Georgia', 'Palatino Linotype', 'Book Antiqua', 'Palatino', 'Times New Roman', 'Times', 'Noto Serif', 'Playfair Display']],
  [['plex500', 'plex600'], ['Courier New', 'Courier', 'Noto Sans Mono', 'IBM Plex Mono']],
  [['inter500', 'inter700', 'inter800'], ['Inter', 'Segoe UI', 'Helvetica Neue', 'Helvetica', 'Arial', 'Avenir Next', 'Noto Sans']],
  [['figtree'], ['Trebuchet MS', 'Verdana', 'Poppins', 'Figtree']],
  [['nunito'], ['Nunito', 'Baloo 2', 'Fredoka', 'Segoe UI Rounded']],
  [['oswald'], ['Oswald', 'Roboto Condensed', 'Liberation Sans Narrow', 'Arial Narrow']],
];
const escapeRe = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function fontScript(source) {
  const data = {}, specs = [];          // data: face key -> base64 (once); specs: [family name, face key, weight range]
  for (const [faces, names] of FONT_MAP) {
    // only a font named FIRST in a stack counts: a name that follows a comma is a fallback, and would embed a font nothing draws with
    const hit = names.filter((n) => new RegExp(`(?<!,\\s*[\\\\"']*\\s*)(?<![A-Za-z0-9-])${escapeRe(n)}(?![A-Za-z0-9])`).test(source));
    if (!hit.length) continue;
    for (const key of faces) {
      const path = join(FONT_DIR, FACES[key][0]);
      if (!existsSync(path)) continue;
      if (!data[key]) data[key] = readFileSync(path).toString('base64');
      for (const name of hit) specs.push([name, key, FACES[key][2]]);
    }
  }
  if (!specs.length) return { script: '', css: '' };
  // each font is decoded once and registered under every system-font name it stands in for; load() starts at once, so the
  // runtime's document.fonts.ready waits for them and canvas text never draws in a fallback
  const script = `<script>(function(){if(!window.FontFace||!document.fonts)return;var D=${JSON.stringify(data)},B={};function bytes(k){if(!B[k]){var s=atob(D[k]),u=new Uint8Array(s.length);for(var i=0;i<s.length;i++)u[i]=s.charCodeAt(i);B[k]=u.buffer;}return B[k];}${JSON.stringify(specs)}.forEach(function(x){try{var f=new FontFace(x[0],bytes(x[1]),{weight:x[2],style:"normal",display:"block"});document.fonts.add(f);f.load().catch(function(){});}catch(e){}});})();</script>`;
  return { script, css: '' };
}
const fontsEmbedded = fontScript(css + '\n' + engine + '\n' + read(a.code));
const fontLoad = fontsEmbedded.script;

// Safe to place inside an inline <script>.
const json = (v) => JSON.stringify(v).replace(/</g, '\\u003c').replace(/>/g, '\\u003e');
const safe = (js) => js.replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '<\\!--');

const input = {
  duration: Number(a.duration),
  width: Number(a.width),
  height: Number(a.height),
  seed: Number(a.seed),
  narration: a.narration,
  words: a.words ? JSON.parse(read(a.words) || '[]') : [],
};
const props = a.template && a.props ? JSON.parse(read(a.props) || '{}') : {};
// "enter" may also sit in the props (a kit that copies a scene's props as they are): it is a scene option, never a
// template prop, so it is taken out before the template sees the props. --enter wins.
const enterOf = (v) => (v === 'none' ? 'none' : v != null && v !== '' && Number.isFinite(Number(v)) ? Number(v) : null);
let enter = enterOf(a.enter);
if (props && typeof props === 'object' && 'enter' in props) { enter = enter ?? enterOf(props.enter); delete props.enter; }
if (a.enter != null && enter == null) { console.error(`--enter must be "none" or a number of seconds, not "${a.enter}"`); process.exit(1); }
if (enter != null) input.enter = enter;
const scene = a.template
  ? { templateId: a.template, props, narration: a.narration }
  : { narration: a.narration };

const custom = a.code ? `<script>window.__scene_code = function scene(V, S, root) {\n${safe(read(a.code))}\n};</script>` : '';

const boot = `(function () {
  var cfg = ${json(scene)};
  V.build(function (V, S, root) {
    try {
      if (cfg.templateId) S.render(cfg.templateId, root, cfg.props);
      else window.__scene_code(V, S, root);
      if (S && typeof S.flush === "function") S.flush();
    } catch (e) {
      V.error("[scene] " + (e && e.message ? e.message : String(e)));
      try { V.reset(); } catch (e2) {}
      if (S && S.fallback) S.fallback(root, cfg.narration);
    }
  });
})();`;

writeFileSync(
  a.out,
  `<!doctype html>
<html lang="en" data-seed="${input.seed}" data-duration="${input.duration}" data-width="${input.width}" data-height="${input.height}">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; media-src data: blob:; connect-src 'none'">
<meta name="viewport" content="width=${input.width}, height=${input.height}, initial-scale=1">
<style>html,body{margin:0;width:100%;height:100%;overflow:hidden;background:#fff}#scene-root{position:absolute;inset:0;overflow:hidden}${css}</style>
${fontLoad}
<script>window.__SCENE_INPUT__ = ${json(input)};</script>
<script>${safe(runtime)}</script>
<script>${safe(moves)}</script>
<script>window.SceneStyle = window.SceneStyle || {};</script>
<script>${safe(engine)}</script>
</head>
<body>
<div id="scene-root"></div>
${custom}
<script>${safe(boot)}</script>
</body>
</html>
`,
);
console.log(`built ${a.out}`);
