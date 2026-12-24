#!/usr/bin/env python3
"""verify.py: one command, one verdict for a built reel (kit verify). No key, no network; it only reads and measures.

  python3 verify.py <reel> [--final | --draft | <video.mp4>] [--json] [--no-write] [--verbose]

Which video: the newest of out/*.mp4, build/video.mp4 and build/draft.mp4 (the line under the title says which and why);
--final the newest out/*.mp4, else build/video.mp4; --draft build/draft.mp4; or a file you name.

It runs every check that applies to the reel's style kind (styles/STYLES.json: `shots` for print, depth and talking, `scenes` for
the other 20) and prints ONE table, a row per check, each PASS, WARN, FAIL or SKIPPED (with the reason), then the verdict and the
first thing to fix with the command that re-checks it. Exit 1 on any FAIL, 0 otherwise, 2 when it cannot start.

  render     the video is newer than what it is drawn from: script.txt, visual-plan.json, reel.json, build/words.json,
             audio/vo.mp3 and the shot files (timeline.js, cuts.js, scenes.js, scenes.json, index.html, scenes/, shots/, lib/);
             a file in out/ is also checked against build/video.mp4 (a new final render that was not exported). Else FAIL, stale.
  plan       kit plan check on visual-plan.json as it is now (run here, in memory: build/plan-check.json is left as it is);
             SKIPPED without a plan. WARN when the plan changed after the last recorded kit plan check (Gate B saw another plan).
  pace       kit pace on this video (tools/pace.py): BELOW THE BAR is a FAIL; a calm style passes with its note.
  effort     kit effort (tools/effort.py); SKIPPED for a scenes style, as effort itself says.
  lint       kit lint (tools/lint.py) with this video; SKIPPED where it finds no shot data (the scenes styles); WARN on warnings.
  scenes     kit scene <reel> check (scenes styles only: errors, safe area, seeking per scene; up to a minute or two).
  trace      kit trace (tools/tracecheck.py) when the reel has a plan: do the beats land on their words in this video. SKIPPED when
             tracecheck.py is not installed. With --no-write it does not write build/trace.json either.
  direction  kit director (tools/director.py) when the reel has a plan: is the plan's direction on screen? Per shot the light (an
             evenly lit frame), the dead areas, each planned wind-up and follow-through, the still seconds, bare ramps in the shot
             code. Information only: WARN with the first thing it saw, never FAIL. It does not write build/direction.json here.
  motion, text, frozen, black
             the picture checks of kit qa, run as  qa.py <reel> <video> --only motion,shake,text,frozen,black --no-write  so a draft
             (540x960, the kit's own sound) is never failed on spec, loudness or sync, and build/qa.json is never touched.
  qa         on a final (1080x1920): spec, loudness and sync from one full  qa.py --no-write  run (the picture rows come from
             the same run). build/qa.json stays the one kit qa wrote; the row says whether it is for this very file (Gate C
             needs that). SKIPPED on a draft, and on a build/video.mp4 that has no sound yet (kit export adds it).
  placements only on a final of a reel that declares feed placements (reel.json "placements": ["9:16", "4:5", "1:1"]): PASS when
             every declared placement has its file in out/placements/ (kit export --placement), cut from this final after it was
             made and passed by kit qa (build/qa-4x5.json, build/qa-1x1.json); WARN when one is missing or not checked yet (or was
             cut with --force); FAIL when one is older than the final, was cut from another file, changed since, or fails kit qa.
             Read from the files only (tools/placements.py). A reel without "placements" has no such row.

Checks that read only the files run at the same time (they are separate read-only processes); a 40 s draft takes about a
minute. Each check's own output is kept out of the table: a FAIL row shows its last lines, --verbose shows all of it.
Writes build/verify.json {result, video, video_sha256, final, style, kind, checks: [{name, status, detail, recheck}], first_fix,
at} unless --no-write; --json prints that instead of the table.
"""
import concurrent.futures
import datetime
import json
import os
import re
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import kitcore            # noqa: E402

TOOL = 'verify'
PY = sys.executable or 'python3'
PICTURE = ('motion', 'shake', 'text', 'frozen', 'black')
FILE_CHECKS = ('spec', 'loudness', 'sync')
SOURCE_NAMES = ('script.txt', 'visual-plan.json', 'reel.json', 'build/words.json', 'audio/vo.mp3', 'timeline.js', 'cuts.js',
                'scenes.js', 'scenes.json', 'index.html')
SOURCE_GLOBS = ('scenes/**/*.js', 'shots/**/*.js', 'lib/**/*.js', '*.js')
ROW_RX = re.compile(r'^(PASS|WARN|FAIL|SKIPPED)\s+(\w+)\s+(.*)$')
DETAIL_MAX = 170


def run(cmd, timeout=900):
    """(exit code, stdout, stderr) of a check; a check that cannot start or runs too long is reported, never raised."""
    try:
        r = subprocess.run(cmd, capture_output=True, text=True, timeout=timeout, encoding='utf-8', errors='replace')
        return r.returncode, r.stdout or '', r.stderr or ''
    except subprocess.TimeoutExpired as e:
        return 124, (e.stdout or '') if isinstance(e.stdout, str) else '', f'timed out after {timeout} s'
    except OSError as e:
        return 127, '', f'could not start {cmd[0]}: {e}'


def short(text, n=DETAIL_MAX):
    t = re.sub(r'\s+', ' ', str(text)).strip()
    return t if len(t) <= n else t[:n - 3].rstrip() + '...'


def tail_lines(text, n=12):
    lines = [l.rstrip() for l in str(text).splitlines() if l.strip() and not re.match(r'^\s*\d+%\s+\d+s\s*$', l)]
    return lines[-n:]


def error_line(text):
    """The line that says what went wrong: a Python exception, a tool's own `name: message`, else the last line."""
    lines = tail_lines(text, 40)
    for l in reversed(lines):
        if re.match(r'^\s*[A-Za-z_.]*(Error|Exception)\b', l) or re.match(r'^(kit|trace|tracecheck|pace|effort|lint|qa|plan): ', l.strip()):
            return l.strip()
    return lines[-1].strip() if lines else 'no output'


def probe(video):
    out = subprocess.run(['ffprobe', '-v', 'error', '-show_streams', '-show_format', '-of', 'json', str(video)],
                         capture_output=True, text=True).stdout
    try:
        info = json.loads(out)
    except ValueError:
        return {}
    vs = next((s for s in info.get('streams', []) if s.get('codec_type') == 'video'), {})
    au = any(s.get('codec_type') == 'audio' for s in info.get('streams', []))
    try:
        dur = float(info.get('format', {}).get('duration') or 0)
    except ValueError:
        dur = 0.0
    return {'w': vs.get('width'), 'h': vs.get('height'), 'audio': au, 'seconds': dur}


def style_kind(style):
    reg = kitcore.read_json(kitcore.KIT_ROOT / 'styles' / 'STYLES.json', {}) or {}
    info = next((s for s in reg.get('styles') or [] if isinstance(s, dict) and s.get('id') == style), {})
    return info.get('kind') or ('shots' if style in ('print', 'depth', 'talking') else 'scenes'), info.get('name') or style


def renders(project):
    out = project / 'out'
    found = [f for f in out.glob('*.mp4') if '.tmp.' not in f.name] if out.is_dir() else []
    return found + [f for f in (project / 'build' / 'video.mp4', project / 'build' / 'draft.mp4') if f.is_file()]


def pick_video(project, mode, given):
    """(video or None, why it was picked, or the reason there is none)."""
    if given:
        p = Path(given).expanduser()
        for c in ([p] if p.is_absolute() else [Path.cwd() / p, project / p]):
            if c.is_file():
                return c.resolve(), 'the file you named'
        return None, f'{given} does not exist'
    if mode == 'final':
        outs = [f for f in renders(project) if f.parent.name == 'out']
        if outs:
            return max(outs, key=lambda f: f.stat().st_mtime), 'the newest file in out/ (--final)'
        v = project / 'build' / 'video.mp4'
        return (v, 'build/video.mp4 (--final; nothing in out/ yet)') if v.is_file() else (None, 'no final yet: nothing in out/ and no build/video.mp4')
    if mode == 'draft':
        d = project / 'build' / 'draft.mp4'
        return (d, 'build/draft.mp4 (--draft)') if d.is_file() else (None, 'no draft yet: no build/draft.mp4')
    found = renders(project)
    if not found:
        return None, 'nothing rendered yet'
    return max(found, key=lambda f: f.stat().st_mtime), 'the newest of out/*.mp4, build/video.mp4 and build/draft.mp4'


def rel(project, p):
    try:
        return Path(p).resolve().relative_to(project.resolve()).as_posix()
    except ValueError:
        return str(p)


def ago(seconds):
    s = abs(seconds)
    return f'{s:.0f} s' if s < 90 else f'{s / 60:.0f} min' if s < 5400 else f'{s / 3600:.1f} h' if s < 172800 else f'{s / 86400:.0f} days'


class Verify:
    def __init__(self, project, arg, video, why, final, style, kind, no_write):
        self.p, self.arg, self.video, self.why, self.final = project, arg, video, why, final
        self.style, self.kind, self.no_write = style, kind, no_write
        self.rows, self.outputs = [], {}

    def k(self, verb, extra=''):
        return f'kit {verb} {self.arg}' + (f' {extra}' if extra else '')

    def add(self, name, status, detail, recheck, output=None):
        self.rows.append({'name': name, 'status': status, 'detail': short(detail, 600), 'recheck': recheck})
        if output is not None:
            self.outputs[name] = output

    def verify_cmd(self):
        return self.k('verify', '--final' if self.final else '--draft')

    # -- render freshness --------------------------------------------------------------------------------------------
    def freshness(self, reason):
        if not self.video:
            self.add('render', 'FAIL', f'{reason}: render it first', self.k('render'))
            return
        vt = self.video.stat().st_mtime
        srcs = {self.p / n for n in SOURCE_NAMES if (self.p / n).is_file()}
        for g in SOURCE_GLOBS:
            srcs |= {f for f in self.p.glob(g) if f.is_file() and 'build' not in f.relative_to(self.p).parts}
        in_out = self.video.parent.resolve() == (self.p / 'out').resolve()
        if in_out and (self.p / 'build' / 'video.mp4').is_file():
            srcs.add(self.p / 'build' / 'video.mp4')
        newer = sorted(((f.stat().st_mtime - vt, f) for f in srcs if f.stat().st_mtime > vt), key=lambda x: -x[0])
        redo = (self.k('render', '--final') + ', then ' + self.k('export')) if in_out else self.k('render', '--final' if self.final else '')
        if newer:
            names = ', '.join(f'{rel(self.p, f)} ({ago(d)} after it)' for d, f in newer[:3]) + (f' and {len(newer) - 3} more' if len(newer) > 3 else '')
            self.add('render', 'FAIL', f'stale: {rel(self.p, self.video)} is older than {names}; every row below judges the old '
                     f'picture. Run {redo}', self.verify_cmd())
        else:
            self.add('render', 'PASS', f'{rel(self.p, self.video)} is newer than the {len(srcs)} files it is drawn from '
                     '(script, plan, voice, shot files)', self.verify_cmd())

    # -- plan check (in memory, nothing written) ----------------------------------------------------------------------
    def plan(self):
        pf = self.p / 'visual-plan.json'
        if not pf.is_file():
            self.add('plan', 'SKIPPED', f'no visual-plan.json (start one with {self.k("plan", "init")}; Gate B needs it)', self.k('plan', 'check'))
            return
        import io
        import contextlib
        import hashlib
        import plan as planlib
        with contextlib.redirect_stdout(io.StringIO()):
            findings, summary, _, raw = planlib.run_check(planlib.Reel(self.p))
        errs = [f for f in findings if f['level'] == 'ERROR']
        warns = [f for f in findings if f['level'] == 'WARN']
        lines = [f'{f["level"]:<5} {(f["shot"] or "plan"):<16} {f["rule"]}: {f["message"]}' for f in errs + warns]
        if errs:
            f = errs[0]
            self.add('plan', 'FAIL', f'{len(errs)} error(s), {len(warns)} warning(s); first: {f["shot"] or "plan"} {f["rule"]}: '
                     f'{f["message"]}', self.k('plan', 'check'), '\n'.join(lines))
            return
        last = kitcore.read_json(self.p / 'build' / 'plan-check.json', None)
        sha = hashlib.sha256(raw).hexdigest() if raw else None
        tail = f'{summary.get("shots", "?")} shots, {summary.get("beats", "?")} beats, {len(warns)} warning(s)' if summary else f'{len(warns)} warning(s)'
        if isinstance(last, dict) and last.get('plan_sha256') and last.get('plan_sha256') != sha:
            self.add('plan', 'WARN', f'passes ({tail}), but visual-plan.json changed after the last recorded kit plan check, so '
                     'Gate B saw another plan: run kit plan check again and show the change', self.k('plan', 'check'), '\n'.join(lines))
        else:
            self.add('plan', 'PASS', f'kit plan check passes: {tail}', self.k('plan', 'check'), '\n'.join(lines))

    # -- the tool checks (each a separate read-only process) ------------------------------------------------------------
    def jobs(self):
        p, v = str(self.p), str(self.video) if self.video else None
        jobs = {'effort': [PY, str(HERE / 'effort.py'), p], 'lint': [PY, str(HERE / 'lint.py'), p] + ([v] if v else [])}
        if v:
            jobs['pace'] = [PY, str(HERE / 'pace.py'), p, v]
        if self.kind == 'scenes':
            jobs['scenes'] = ['node', str(HERE / 'kit.mjs'), 'scene', p, 'check']
        if v and (self.p / 'visual-plan.json').is_file() and (HERE / 'tracecheck.py').is_file():
            jobs['trace'] = [PY, str(HERE / 'tracecheck.py'), p, v, '--json'] + (['--no-write'] if self.no_write else [])
        if v and (self.p / 'visual-plan.json').is_file() and (HERE / 'director.py').is_file():
            jobs['direction'] = [PY, str(HERE / 'director.py'), p, v, '--json', '--no-write']
        if v:
            full = self.final and not (self.video.name == 'video.mp4' and not self.info.get('audio'))
            jobs['qa'] = [PY, str(HERE / 'qa.py'), p, v, '--no-write'] + ([] if full else ['--only', ','.join(PICTURE)])
        return jobs

    def run_all(self):
        jobs = self.jobs()
        res = {}
        with concurrent.futures.ThreadPoolExecutor(max_workers=max(2, min(4, os.cpu_count() or 2))) as ex:
            futs = {ex.submit(run, cmd): name for name, cmd in jobs.items()}
            for f in concurrent.futures.as_completed(futs):
                res[futs[f]] = f.result()
        return res

    def voice_words(self):
        """The voice was made from these words: if script.txt says something else now, the picture and the cuts are timed to words that are gone.
        A script edit after the voice is the start of every later failure, so it fails here, early (owner 2026-12-03)."""
        words_f, script_f = self.p / 'build' / 'words.json', self.p / 'script.txt'
        if not words_f.is_file() or not script_f.is_file():
            return
        try:
            spoken = [str(w.get('w', '')) for w in json.loads(words_f.read_text(encoding='utf-8')) if isinstance(w, dict)]
        except ValueError:
            return
        try:
            from scriptlint import spoken_text, sentences
            text = ' '.join(sentences(spoken_text(script_f.read_text(encoding='utf-8'))))
        except Exception:
            return
        norm = lambda t: re.sub(r"[^\w']+", ' ', t.lower().replace('\u2019', "'")).split()
        a, b = norm(' '.join(spoken)), norm(text)
        if a == b:
            self.add('voice', 'PASS', f'the voice speaks the {len(a)} words of script.txt', self.k('voice'))
        else:
            n = next((i for i, (x, y) in enumerate(zip(a, b)) if x != y), min(len(a), len(b)))
            self.add('voice', 'FAIL', f'script.txt changed after the voice (first difference at word {n + 1}: voice "{" ".join(a[n:n + 3])}", script "{" ".join(b[n:n + 3])}"). Put the voiced script back (kit fix <reel> restore-best) or voice again; never edit the script after the voice', self.k('voice'))

    def pace(self, r):
        if not r:
            self.add('pace', 'SKIPPED', 'no video to measure', self.k('pace'))
            return
        code, out, err = r
        both = out + err
        m = [re.search(rx, out) for rx in (r'energy\s+([\d.]+)', r'hits/s\s+([\d.]+)', r'still\s+(\d+)%')]
        nums = ', '.join(f'{lab} {x.group(1)}{"%" if lab == "still" else ""}' for lab, x in zip(('energy', 'hits/s', 'still'), m) if x)
        stretches = [l.strip() for l in out.splitlines() if re.match(r'^\s+[\d.]+-\s*[\d.]+s\s', l) or re.match(r'^\s+hold\s', l)]
        if code == 0:
            calm = 'calm style' in out
            self.add('pace', 'PASS', (nums or 'PASS') + ('; a calm style: measured, passes with its note' if calm else ''), self.k('pace'), both)
        elif code == 3:
            last = next((l for l in reversed(out.splitlines()) if l.strip()), 'BELOW THE BAR')
            self.add('pace', 'FAIL', f'below the bar ({nums or last.strip()})' + (f'; first still stretch {stretches[0]}' if stretches else '')
                     + ': give each flat stretch a build-up, a secondary motion or a camera move', self.k('pace'), both)
        else:
            self.add('pace', 'FAIL', 'pace could not run: ' + error_line(both), self.k('pace'), both)

    def effort(self, r):
        code, out, err = r
        both = out + err
        if code == 0 and 'SKIPPED' in out:
            self.add('effort', 'SKIPPED', f'{self.style} is a scenes style: effort measures hand-written shot code, so it does not apply', self.k('effort'), both)
            return
        lps = re.search(r'lines/s\s+([\d.]+)', out)
        mps = re.search(r'makers/s\s+([\d.]+)', out)
        nums = ', '.join(x for x in (f'lines/s {lps.group(1)}' if lps else '', f'makers/s {mps.group(1)}' if mps else '') if x)
        if code == 0:
            self.add('effort', 'PASS', nums or 'PASS', self.k('effort'), both)
        elif code == 3:
            self.add('effort', 'FAIL', f'below the bar ({nums}): build props and mechanisms for THIS script (playbook/ideas.md)', self.k('effort'), both)
        else:
            self.add('effort', 'FAIL', 'effort could not run: ' + error_line(both), self.k('effort'), both)

    def lint(self, r):
        code, out, err = r
        both = out + err
        if code == 0 and 'no shot data' in out:
            self.add('lint', 'SKIPPED', f'no shot data for {self.style} ' + ('(a scenes style has no shot list; kit scene check covers it)'
                     if self.kind == 'scenes' else '(render the whole reel so kit render writes build/shots.json)'), self.k('lint'), both)
            return
        m = re.search(r'lint: (\d+) error\(s\), (\d+) warning\(s\)', out)
        first = next((l.strip() for l in out.splitlines() if re.match(r'^[A-Z-]{4,}\s+(error|warning)\s', l)), '')
        if code == 0:
            warns = int(m.group(2)) if m else 0
            self.add('lint', 'WARN' if warns else 'PASS', (f'{warns} warning(s); first: {first}' if warns else
                     ('clean' if 'lint: clean' in out else short(tail_lines(out, 1)[0] if out.strip() else 'clean'))), self.k('lint'), both)
        elif code == 3:
            self.add('lint', 'FAIL', (f'{m.group(1)} error(s), {m.group(2)} warning(s); ' if m else '') + f'first: {first}', self.k('lint'), both)
        else:
            self.add('lint', 'FAIL', 'lint could not run: ' + error_line(both), self.k('lint'), both)

    def scenes(self, r):
        if self.kind != 'scenes':
            self.add('scenes', 'SKIPPED', f'{self.style} is a shots style: kit scene check is for the scenes styles (kit frames and the '
                     'picture rows cover it)', self.k('scene', 'check'))
            return
        code, out, err = r
        both = out + err
        probs = re.search(r'PROBLEMS \((\d+)\)', out)
        plines = [l.strip() for l in out.split('PROBLEMS', 1)[-1].splitlines()[1:] if l.strip()] if probs else []
        if code == 0:
            unchecked = [l for l in plines if 'was NOT checked' in l]
            self.add('scenes', 'WARN' if unchecked else 'PASS', (f'{len(unchecked)} scene(s) not checked for the safe area: {unchecked[0]}'
                     if unchecked else 'no errors, nothing outside the safe area, every scene seekable') + '; LOOK at the sheets in '
                     'build/scenes/check/', self.k('scene', 'check'), both)
        elif code == 2 and probs:
            self.add('scenes', 'FAIL', f'{probs.group(1)} problem(s); first: {plines[0] if plines else "see the output"}', self.k('scene', 'check'), both)
        else:
            self.add('scenes', 'FAIL', 'kit scene check could not run: ' + error_line(both), self.k('scene', 'check'), both)

    def direction(self, r):
        """The director's pass: information only, so a finding is a WARN and never a FAIL."""
        if not (self.p / 'visual-plan.json').is_file():
            self.add('direction', 'SKIPPED', 'no visual-plan.json, so there is no direction to look for', self.k('director'))
            return
        if r is None:
            self.add('direction', 'SKIPPED', 'no video to look at', self.k('director'))
            return
        rc, out, err = r
        try:
            j = json.loads(out)
        except ValueError:
            self.add('direction', 'SKIPPED', 'kit director could not run: ' + error_line(out + err), self.k('director'), out + err)
            return
        shots = j.get('shots') or []
        lights = [s.get('light_range') for s in shots if isinstance(s.get('light_range'), (int, float))]
        head = (f'light {min(lights):.0f} to {max(lights):.0f} of 255 across {len(shots)} shots, moving in {j.get("moving_share", 0)} % of its seconds'
                if lights else 'nothing measured')
        if not j.get('directed'):
            head += '; the plan is version 1 (no direction: kit plan <reel> direct adds it)'
        finds = j.get('findings') or []
        lines = '\n'.join(f'{f.get("shot") or "reel"} {f.get("kind")}: {f.get("message")}' for f in finds)
        if finds:
            f0 = finds[0]
            self.add('direction', 'WARN', f'{head}; {len(finds)} thing(s) to look at, first: {f0.get("shot") or "reel"} {f0.get("kind")}: {f0.get("message")}',
                     self.k('director'), lines)
        else:
            self.add('direction', 'PASS', head + '; nothing flagged (it cannot see taste: watch it)', self.k('director'), lines)

    def trace(self, r):
        if not (self.p / 'visual-plan.json').is_file():
            self.add('trace', 'SKIPPED', 'no visual-plan.json, so there is no plan to trace', self.k('trace'))
            return
        if not (HERE / 'tracecheck.py').is_file():
            self.add('trace', 'SKIPPED', 'tools/tracecheck.py is not in this kit yet', self.k('trace'))
            return
        if not r:
            self.add('trace', 'SKIPPED', 'no video to trace', self.k('trace'))
            return
        code, out, err = r
        try:
            j = json.loads(out)
        except ValueError:
            j = None
        if not isinstance(j, dict):
            # --json gave no report: read trace's own text report instead (same checks, its summary line)
            cmd = [PY, str(HERE / 'tracecheck.py'), str(self.p), str(self.video), '--no-write']   # its --json failed, so writing would too
            c2, o2, e2 = run(cmd)
            m = re.search(r'beats on time (\d+) of (\d+) \((\d+)%.*?(\d+) error\(s\), (\d+) warning\(s\): (PASS|FAIL)', o2)
            if m and c2 in (0, 1):
                st = m.group(6) if m.group(6) == 'FAIL' else ('WARN' if int(m.group(5)) else 'PASS')
                first = next((l.strip() for l in o2.splitlines() if re.match(r'^\s*(ERROR|WARN)\s', l)), '')
                self.add('trace', st, f'beats on time {m.group(1)}/{m.group(2)} ({m.group(3)}%), {m.group(4)} error(s), {m.group(5)} '
                         f'warning(s)' + (f'; first: {first}' if first else '') + ' (from its text report: trace --json failed)',
                         self.k('trace'), o2 + e2)
                return
            self.add('trace', 'FAIL', 'trace could not run: ' + error_line(out + err), self.k('trace'), out + err)
            return
        fs = [f for f in j.get('findings') or [] if isinstance(f, dict)]
        errs = [f for f in fs if f.get('level') == 'ERROR']
        warns = [f for f in fs if f.get('level') == 'WARN']
        rate = j.get('hit_rate')
        head = f'beats on time {j.get("beats_hit", "?")}/{j.get("beats_total", "?")}' + (f' ({rate * 100:.0f}%)' if isinstance(rate, (int, float)) else '')
        lines = '\n'.join(f'{f.get("level")} {f.get("shot") or ""} {f.get("kind") or ""}: {f.get("message")}' for f in errs + warns)
        ok = j.get('ok') is True or str(j.get('result', '')).upper() == 'PASS'
        first = (errs or warns or [{}])[0]
        if ok:
            self.add('trace', 'WARN' if warns else 'PASS', head + (f', {len(warns)} warning(s); first: {first.get("shot") or ""} {first.get("message")}'
                     if warns else ''), self.k('trace'), lines)
        else:
            self.add('trace', 'FAIL', head + f', {len(errs)} error(s); first: {first.get("shot") or ""} {first.get("message")}', self.k('trace'), lines)

    def picture(self, r):
        if not r:
            for name in PICTURE:
                self.add(name, 'SKIPPED', 'no video to check', self.k('qa'))
            self.add('qa', 'SKIPPED', 'no video to check', self.k('qa'))
            return
        code, out, err = r
        got = {}
        for l in out.splitlines():
            m = ROW_RX.match(l)
            if m:
                got[m.group(2)] = (m.group(1), m.group(3))
        again = self.k('qa') if self.final else self.verify_cmd()
        for name in PICTURE:
            if name in got:
                self.add(name, got[name][0], got[name][1], again, out + err if got[name][0] == 'FAIL' else None)
            else:
                self.add(name, 'FAIL', 'qa.py could not run: ' + error_line(out + err), again, out + err)
        if not self.final:
            self.add('qa', 'SKIPPED', f'a draft ({self.info.get("w")}x{self.info.get("h")}, the kit\'s own sound): spec, loudness and sync are '
                     f'checked on the final ({self.k("verify", "--final")}, then {self.k("qa")} before Gate C)', self.k('qa'))
            return
        if not any(c in got for c in FILE_CHECKS):
            self.add('qa', 'SKIPPED', f'{rel(self.p, self.video)} has no sound yet: {self.k("export")} writes out/<name>.mp4, then '
                     f'{self.k("verify", "--final")}', self.k('export'))
            return
        sts = [got[c][0] for c in FILE_CHECKS if c in got]
        status = 'FAIL' if 'FAIL' in sts else 'WARN' if 'WARN' in sts else 'SKIPPED' if all(s == 'SKIPPED' for s in sts) else 'PASS'
        detail = '; '.join(f'{c} {got[c][0]} ({short(got[c][1], 60)})' for c in FILE_CHECKS if c in got)
        qa = kitcore.read_json(self.p / 'build' / 'qa.json', None)
        if self.video.parent.name == 'out':
            if isinstance(qa, dict) and qa.get('sha256') == self.sha and str(qa.get('result')) == 'PASS':
                detail += '; build/qa.json is a PASS for this very file (Gate C can use it)'
            else:
                detail += f'; build/qa.json is not a PASS for this file yet: run {self.k("qa")} before Gate C'
                status = 'WARN' if status == 'PASS' else status
        self.add('qa', status, detail, self.k('qa'), out + err if status == 'FAIL' else None)

    def placements(self):
        if not self.final or not self.video:
            return
        import placements as pl
        row = pl.verify_row(self.p, self.video, self.sha)
        if row:
            self.add('placements', row[0], row[1], self.k('export', '--placement all') if row[0] != 'PASS' else self.k('verify', '--final'))

    def verdict(self):
        fails = [r for r in self.rows if r['status'] == 'FAIL']
        return ('FAIL' if fails else 'PASS'), (fails[0] if fails else None)


def main(argv):
    switches = {'--final', '--draft', '--json', '--no-write', '--verbose'}
    unknown = [a for a in argv if a.startswith('--') and a not in switches]
    pos = [a for a in argv if not a.startswith('--')]
    if not pos or unknown:
        print(__doc__)
        if unknown:
            print(f'verify: unknown flag {", ".join(unknown)}')
        return 2
    if '--final' in argv and '--draft' in argv:
        print('verify: --final or --draft, not both')
        return 2
    project = kitcore.resolve_reel(pos[0])
    if not (project / 'reel.json').is_file():
        print(f'verify: {pos[0]} is not a reel folder (no reel.json)')
        return 2
    for tool in ('ffmpeg', 'ffprobe'):
        if run([tool, '-version'], 30)[0] != 0:
            print(f'verify: {tool} is missing; run the checkup (node tools/checkup.mjs) for the fix')
            return 2
    mode = 'final' if '--final' in argv else 'draft' if '--draft' in argv else None
    video, why = pick_video(project, mode, pos[1] if len(pos) > 1 else None)
    if pos[1:] and not video:
        print(f'verify: {why}')
        return 2
    cfg = kitcore.reel_settings(project)
    style = str(cfg.get('style') or 'print')
    kind, name = style_kind(style)
    info = probe(video) if video else {}
    final = bool(video) and (info.get('w'), info.get('h')) == (1080, 1920)
    v = Verify(project, pos[0], video, why, final, style, kind, '--no-write' in argv)
    v.info = info
    v.sha = kitcore.file_sha256(video) if video else None

    v.freshness(why)
    v.plan()
    v.voice_words()
    res = v.run_all()
    v.pace(res.get('pace'))
    v.effort(res['effort'])
    v.lint(res['lint'])
    v.scenes(res.get('scenes'))
    v.trace(res.get('trace'))
    v.direction(res.get('direction'))
    v.picture(res.get('qa'))
    v.placements()
    result, first = v.verdict()
    counts = {s: sum(r['status'] == s for r in v.rows) for s in ('PASS', 'WARN', 'FAIL', 'SKIPPED')}
    first_fix = {'check': first['name'], 'detail': first['detail'], 'recheck': first['recheck']} if first else None
    record = {'result': result, 'video': rel(project, video) if video else None, 'video_sha256': v.sha, 'final': final,
              'style': style, 'kind': kind, 'checks': v.rows, 'first_fix': first_fix,
              'at': datetime.datetime.now(datetime.timezone.utc).replace(microsecond=0).isoformat()}
    if '--no-write' not in argv:
        (project / 'build').mkdir(parents=True, exist_ok=True)
        (project / 'build' / 'verify.json').write_text(json.dumps(record, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')
    if '--json' in argv:
        print(json.dumps(record, indent=2, ensure_ascii=False))
        return 1 if result == 'FAIL' else 0

    print(f'verify: {project.name}  ({style}, {name}, a {kind} style)')
    if video:
        kindname = 'final' if final else 'draft'
        print(f'video:  {rel(project, video)}  ({kindname}, {info.get("w")}x{info.get("h")}, {info.get("seconds", 0):.1f} s'
              f'{"" if info.get("audio") else ", no sound"}; {why})')
    else:
        print(f'video:  none ({why})')
    print('')
    print(f'  {"CHECK":<9} {"RESULT":<8} DETAIL')
    for r in v.rows:
        print(f'  {r["name"]:<9} {r["status"]:<8} {short(r["detail"])}')
        out = v.outputs.get(r['name'])
        if out and ('--verbose' in argv or r['status'] == 'FAIL'):
            lines = [l.rstrip() for l in out.splitlines() if l.strip()] if '--verbose' in argv else tail_lines(out, 10)
            for l in lines:
                print(f'      | {l}')
    print('')
    print(f'verify: {result}  ({counts["PASS"]} passed, {counts["WARN"]} warned, {counts["FAIL"]} failed, {counts["SKIPPED"]} skipped)'
          + ('' if '--no-write' in argv else '  build/verify.json'))
    if first:
        print(f'first fix: {first["name"]}: {short(first["detail"], 220)}')
        print(f're-check:  {first["recheck"]}')
    else:
        warned = [r['name'] for r in v.rows if r['status'] == 'WARN']
        print('nothing failed' + (f'; look at the warnings: {", ".join(warned)}' if warned else '')
              + ('' if final else f'. Next: the sheet through playbook/taste.md, then {v.k("render", "--final")} and {v.k("export")}'))
    return 1 if result == 'FAIL' else 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
