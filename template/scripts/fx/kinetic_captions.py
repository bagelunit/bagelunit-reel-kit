#!/usr/bin/env python3
"""kinetic_captions.py: word-by-word pop captions from the reel's own word times .
  python3 scripts/fx/kinetic_captions.py reels/<slug> in.mp4 out.mp4 [--y 1280] [--size 88]
      [--style paper|dark] [--font Inter-ExtraBold.ttf] [--case upper|as-written] [--until 21.6] [--crf 18]
  --style dark: a dark frosted pill with white words and the accent on the spoken word (the studio films' step-card look).
  --until S: no caption after S seconds (an end card that already shows the words). --pop: how much the spoken word grows
  (0.12; 0 for colour only, which never overlaps the next word). --crf: x264 quality.
Reads <reel>/build/words.json ([{w, s, e}] in seconds), draws the current 3 to 4 words with the active word popping, and overlays it on in.mp4.
This ffmpeg has no libass/drawtext, so frames are drawn with PIL and streamed in. Keep the captions out of the bottom 300 px (default y=1280)."""
import argparse, json, pathlib, subprocess, sys
from PIL import Image, ImageDraw, ImageFont
ap = argparse.ArgumentParser(); ap.add_argument('reel'); ap.add_argument('inp'); ap.add_argument('out'); ap.add_argument('--y', type=int, default=1280); ap.add_argument('--size', type=int, default=88)
ap.add_argument('--style', default='paper', choices=['paper', 'dark']); ap.add_argument('--font', default='Anton-Regular.ttf'); ap.add_argument('--case', default='upper', choices=['upper', 'as-written'])
ap.add_argument('--until', type=float, default=None); ap.add_argument('--crf', default='18'); ap.add_argument('--pop', type=float, default=0.12); a = ap.parse_args()
words = json.load(open(pathlib.Path(a.reel) / 'build' / 'words.json'))
F = str(pathlib.Path.home() / '.claude/skills/bagelunit-reels/fonts' / a.font); sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent)); from brandcolors import colors, rgb
_c = colors(); INK = rgb(_c['ink']); RED = rgb(_c['accent']); PAPER = rgb(_c['paper'], 235)   # the brand's own colours (brand/brand.json)
if a.style == 'dark':
    PAPER = rgb(_c['ink'], 200); INK = (255, 255, 255)
dur = float(subprocess.check_output(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', a.inp], text=True)); FPS = 30
groups = []; cur = []
font = ImageFont.truetype(F, a.size)
_m = ImageDraw.Draw(Image.new('RGBA', (8, 8)))
def _w(ws): return _m.textlength(' '.join(x['w'].upper() if a.case == 'upper' else x['w'] for x in ws), font=font)
MAXW = 820          # the box (text + 48 px padding) stays inside the safe area, x 60 to 960 (centred: 130 to 950)
END = ('.', '?', '!', ',', ':', ';')
for i, w in enumerate(words):
    cur.append(w)
    nxt = words[i + 1]['w'].rstrip() if i + 1 < len(words) else ''
    # at 4 words, take one more when it closes the phrase, so a lone word ("on:") never starts the next group
    too_wide = i + 1 < len(words) and _w(cur + [words[i + 1]]) > MAXW
    if too_wide and nxt.endswith(END) and len(cur) >= 3 and not w['w'].rstrip().endswith(END):
        groups.append(cur[:-1]); cur = cur[-1:]          # a width break never leaves the phrase's last word alone ("Claude" + "Code,")
    elif w['w'].rstrip().endswith(END) or len(cur) >= 5 or (len(cur) >= 4 and not nxt.endswith(END)) or too_wide: groups.append(cur); cur = []
if cur: groups.append(cur)
if a.until is not None: groups = [g for g in groups if g[0]['s'] <= a.until]
p = subprocess.Popen(['ffmpeg', '-loglevel', 'error', '-y', '-i', a.inp, '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', '1080x300', '-r', str(FPS), '-i', '-', '-filter_complex', f'[0:v][1:v]overlay=0:{a.y}:format=auto,format=yuv420p', '-c:v', 'libx264', '-crf', str(a.crf), '-c:a', 'copy', a.out], stdin=subprocess.PIPE)
for i in range(int(dur * FPS)):
    t = i / FPS; im = Image.new('RGBA', (1080, 300), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    g = next((g for g in groups if g[0]['s'] - 0.05 <= t <= g[-1]['e'] + 0.25), None)
    if a.until is not None and t > a.until: g = None
    if g:
        txt = [x['w'].upper() if a.case == 'upper' else x['w'] for x in g]; widths = [d.textlength(x + ' ', font=font) for x in txt]; total = sum(widths); x0 = (1080 - total) / 2
        d.rounded_rectangle((x0 - 28, 70, x0 + total + 20, 70 + a.size + 50), 28, fill=PAPER)
        for x, wd, wo in zip(txt, widths, g):
            active = wo['s'] <= t <= wo['e'] + 0.08
            pop = 1 + a.pop * max(0, 1 - (t - wo['s']) / 0.12) if active else 1
            f2 = ImageFont.truetype(F, int(a.size * pop)) if active else font
            d.text((x0, 80 + (a.size - int(a.size * pop)) * 0.2), x, font=f2, fill=RED if active else INK)
            x0 += wd
    p.stdin.write(im.tobytes())
p.stdin.close(); p.wait(); print('captions:', a.out)
