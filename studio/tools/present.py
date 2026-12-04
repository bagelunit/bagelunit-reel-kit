#!/usr/bin/env python3
"""present.py: the one final card the owner reads before Gate C (kit present). It gathers what the reel's own files say, prints it, and writes
<reel>/PRESENT.md. Read only: it runs no check, spends nothing and NEVER records a gate (Gate C is the owner's yes to this card).
Local files only, no network.

  python3 present.py <reel> [--json] [--no-write]

The card, in this order (anything stale comes first):
  STALE      the video is older than the plan, the script, reel.json, the voice or the shots it is drawn from (then the rest may describe another video)
  video      path, length, size; the first 12 hex of its fingerprint (the one Gate C carries)
  gates      A, B and C: recorded by hand or by the autopilot ([AUTOPILOT]); every owner override with its reason
  measured   what the kit measured, as information and never as a grade: the verify table (build/verify.json), the trace hit rate
             (build/trace.json), the sound plan cues (build/soundplan.json)
  spend      what paid connector jobs cost against the brand's ceiling (build/spend.json)
  files      caption (out/caption.txt), first comment, cover (out/cover.jpg)
  made as    the format and the style, and why (format-brief.md, reel.json)
  FLAGGED    what the kit's measurements flagged (a WARN or FAIL left in verify or trace, an override, skipped checks, estimated word
             timings). Empty = "nothing". Nothing here blocks anything: the person watches the reel and decides.
"""
import datetime
import json
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import kitcore            # noqa: E402

TOOL = 'present'
SOURCES = ('script.txt', 'visual-plan.json', 'reel.json', 'build/words.json', 'audio/vo.mp3', 'timeline.js', 'cuts.js', 'scenes.js', 'scenes.json')
SOURCE_GLOBS = ('scenes/**/*.js', 'shots/**/*.js', 'lib/**/*.js')
OVERRIDE_LABELS = ('FACTS NOT RE-CHECKED', 'GATE ORDER SKIPPED', 'VISUAL PLAN NOT CHECKED', 'QA NOT PASSED')


def jread(p):
    d = kitcore.read_json(p, None)
    return d if isinstance(d, dict) else None


def pick_video(p):
    v = kitcore.newest_out(p)
    if v:
        return v, 'out'
    for rel in ('build/video.mp4', 'build/draft.mp4'):
        if (p / rel).is_file():
            return p / rel, 'draft' if 'draft' in rel else 'build'
    return None, ''


def stale_reasons(p, video):
    if not video:
        return []
    vt = video.stat().st_mtime
    newer = []
    for n in SOURCES:
        f = p / n
        if f.is_file() and f.stat().st_mtime > vt + 1:
            newer.append(n)
    for g in SOURCE_GLOBS:
        for f in p.glob(g):
            if f.is_file() and f.stat().st_mtime > vt + 1:
                newer.append(str(f.relative_to(p)))
                break
    return newer


def gate_state(text):
    """{A: {...}, B: {...}, C: {...}, overrides: [...]} read from approvals.md."""
    out = {'overrides': []}
    for g, name in (('A', 'script'), ('B', 'visual plan')):
        lines = [l for l in text.splitlines() if re.search(rf'Gate {g} \({re.escape(name)}\) approved', l)]
        last = lines[-1] if lines else ''
        out[g] = {'recorded': bool(last), 'by': ('autopilot' if '[AUTOPILOT]' in last else 'hand') if last else '',
                  'at': (re.match(r'- (\d{4}-\d\d-\d\d \d\d:\d\d)', last) or [None, ''])[1] if last else ''}
    m = re.findall(r'^- File: (.+?) \| sha256: ([0-9a-f]{12})', text, re.M)
    out['C'] = {'recorded': bool(m), 'by': 'hand' if m else '', 'file': m[-1][0] if m else '', 'sha': m[-1][1] if m else ''}
    for l in text.splitlines():
        for lab in OVERRIDE_LABELS:
            for mm in re.finditer(r'(?<![A-Z] )' + re.escape(lab) + r': ?([^\]|]*)', l):
                reason = re.split(r' \((?:latest|state was|missing)', mm.group(1))[0].strip().rstrip(')').strip()
                out['overrides'].append({'what': lab, 'reason': reason, 'by': 'autopilot' if 'autopilot:' in reason.lower() else 'owner'})
    return out


def spend_state(p):
    try:
        import spend
        entries = spend.load(p)
        t = spend.totals(entries)
    except Exception:
        return []
    return [{'tool': k, 'spent': v['spent'], 'ceiling': spend.ceiling(p, k), 'quoted_open': v['quoted_open']} for k, v in t.items()]


def length_of(video):
    try:
        return kitcore.media_length(video)
    except Exception:
        return 0.0


def read_first(p, names, n=500):
    for nm in names:
        f = p / nm
        if f.is_file():
            t = f.read_text(encoding='utf-8', errors='replace').strip()
            return nm, (t[:n] + ('...' if len(t) > n else ''))
    return None, ''


def collect(p):
    video, kind = pick_video(p)
    text = (p / 'approvals.md').read_text(encoding='utf-8') if (p / 'approvals.md').is_file() else ''
    cfg = kitcore.reel_settings(p)
    ver = jread(p / 'build' / 'verify.json')
    tr = jread(p / 'build' / 'trace.json')
    sp = jread(p / 'build' / 'soundplan.json')
    gates = gate_state(text)
    d = {'reel': p.name, 'path': str(p), 'stale': stale_reasons(p, video), 'gates': gates}
    d['video'] = {'path': str(video) if video else None, 'kind': kind, 'seconds': round(length_of(video), 1) if video else None,
                  'bytes': video.stat().st_size if video else None, 'sha12': kitcore.file_sha256(video)[:12] if video else None}
    if ver:
        rows = [c for c in ver.get('checks', []) if isinstance(c, dict)]
        d['verify'] = {'result': str(ver.get('result', '?')).upper(), 'rows': [{'name': c.get('name'), 'status': str(c.get('status', '')).upper(), 'detail': c.get('detail', '')} for c in rows],
                       'for_this_video': bool(video) and ver.get('video_sha256') == kitcore.file_sha256(video)}
    else:
        d['verify'] = None
    d['trace'] = {'hit_rate': tr.get('hit_rate'), 'result': str(tr.get('result', '')).upper(), 'hit': tr.get('beats_hit'), 'total': tr.get('beats_total')} if tr else None
    d['sound'] = {'cues': len(sp.get('cues') or []), 'result': str(sp.get('result', '')).upper()} if sp else None
    d['spend'] = spend_state(p)
    out = p / 'out'
    d['files'] = {'caption': str(out / 'caption.txt') if (out / 'caption.txt').is_file() else None,
                  'first_comment': str(out / 'first-comment.txt') if (out / 'first-comment.txt').is_file() else None,
                  'cover': str(out / 'cover.jpg') if (out / 'cover.jpg').is_file() else None}
    fb, fbt = read_first(p, ['format-brief.md'], 400)
    d['made_as'] = {'format': cfg.get('format'), 'style': cfg.get('style'), 'why': cfg.get('style_why') or cfg.get('pick_reason') or '',
                    'format_brief': fbt, 'format_brief_path': str(p / fb) if fb else None}
    under = []
    for o in gates['overrides']:
        under.append(f'{o["what"].lower()}: passed only by an override ({"autopilot" if o["by"] == "autopilot" else "the owner"}): {o["reason"] or "no reason recorded"}')
    if d['verify']:
        for c in d['verify']['rows']:
            if c['status'] in ('WARN', 'FAIL'):
                under.append(f'verify {c["name"]}: {c["status"]}' + (f' ({c["detail"]})' if c['detail'] else ''))
        if not d['verify']['for_this_video'] and video:
            under.append('verify was run on a different file than this video: run  kit verify <reel> --final  again')
    else:
        under.append('kit verify has not been run (no build/verify.json)')
    if d['trace'] and d['trace']['result'] == 'FAIL':
        under.append('trace: beats do not land on their words (FAIL)')
    for s in d['spend']:
        if s['ceiling'] is not None and s['spent'] > s['ceiling']:
            under.append(f'spend on {s["tool"]} ({s["spent"]:g}) is over the ceiling of {s["ceiling"]:g}')
    vs = jread(p / 'build' / 'voice_source.json') or {}
    if vs.get('timings') == 'estimated':
        under.append('word times are estimated (the free built-in voice): cuts and captions have less room')
    d['flagged'] = under
    return d


def card(d):
    L = [f'# Final: {d["reel"]}', '']
    if d['stale']:
        L += [f'**STALE: the video is older than {", ".join(d["stale"][:4])}.** What follows may describe another video. Rebuild and export, then run `kit present` again.', '']
    v = d['video']
    if v['path']:
        L += ['## Video', f'- {v["path"]} ({v["kind"]}), {v["seconds"]:g} s, {v["bytes"] / 1e6:.1f} MB, fingerprint {v["sha12"]}' if v['seconds'] is not None else f'- {v["path"]}', '']
    else:
        L += ['## Video', '- no video yet (no out/*.mp4): export first', '']
    g = d['gates']
    L.append('## Gates')
    for k, nm in (('A', 'script'), ('B', 'visual plan'), ('C', 'final video')):
        e = g[k]
        L.append(f'- Gate {k} ({nm}): ' + (f'recorded {"by the AUTOPILOT" if e["by"] == "autopilot" else "by hand"}' + (f' {e["at"]}' if e.get('at') else '') if e['recorded']
                 else ('waiting for the owner\'s yes to this card' if k == 'C' else 'not recorded')))
    for o in g['overrides']:
        L.append(f'- Override ({o["by"]}): {o["what"]}: {o["reason"] or "no reason recorded"}')
    L.append('')
    L += ['## Measured (information, not a grade)']
    ver = d['verify']
    L.append('- Verify: ' + (f'{ver["result"]} ({len(ver["rows"])} checks)' + ('' if ver['for_this_video'] else ', NOT for this video') if ver else 'not run'))
    t = d['trace']
    L.append('- Trace: ' + (f'beats on time {t["hit"]}/{t["total"]}' + (f' ({float(t["hit_rate"]) * (100 if float(t["hit_rate"]) <= 1 else 1):.0f}%)' if t['hit_rate'] is not None else '') + f', {t["result"]}' if t else 'not run'))
    L.append('- Sound plan: ' + (f'{d["sound"]["cues"]} cues, {d["sound"]["result"]}' if d['sound'] else 'none'))
    if ver:
        L += ['', '### Verify table']
        L += [f'- {c["status"]:<7} {c["name"]}' + (f': {c["detail"]}' if c['detail'] else '') for c in ver['rows']]
    L += ['', '## Spend']
    L += [f'- {s["tool"]}: {s["spent"]:g} credits' + (f' of {s["ceiling"]:g}' if s['ceiling'] is not None else ' (no ceiling set)') for s in d['spend']] or ['- nothing spent']
    f = d['files']
    L += ['', '## Files', f'- Caption: {f["caption"] or "missing"}', f'- First comment: {f["first_comment"] or "none"}', f'- Cover: {f["cover"] or "none"}', '']
    m = d['made_as']
    L += ['## Made as', f'- Format: {m["format"] or "not recorded"}; style: {m["style"] or "not recorded"}' + (f' ({m["why"]})' if m['why'] else '')]
    if m['format_brief']:
        L.append(f'- Why this format (from {m["format_brief_path"]}): ' + ' '.join(m['format_brief'].split())[:300])
    L += ['', '## Flagged by the kit (nothing here blocks anything)']
    L += [f'- {x}' for x in d['flagged']] or ['- nothing']
    L += ['', '---', 'Watch it. If you like it, say yes: Gate C is `kit gate <reel> record --gate C`. This card never records a gate.']
    return '\n'.join(L) + '\n'


def main(argv):
    flags = kitcore.Flags(argv)
    pos = flags.positional()
    if len(pos) < 1:
        print(__doc__)
        return 2
    p = kitcore.resolve_reel(pos[0])
    if not p.is_dir():
        kitcore.fail(TOOL, f'{pos[0]} is not a reel folder')
    d = collect(p)
    d['at'] = datetime.datetime.now(datetime.timezone.utc).isoformat(timespec='seconds')
    md = card(d)
    if not flags.on('no-write'):
        (p / 'PRESENT.md').write_text(md, encoding='utf-8')
    print(json.dumps(d, indent=2, ensure_ascii=False) if flags.on('json') else md, end='' if not flags.on('json') else '\n')
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
