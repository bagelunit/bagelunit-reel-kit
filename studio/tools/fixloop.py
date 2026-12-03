#!/usr/bin/env python3
"""fixloop.py: the self-fixing script loop (kit fix). A failing check is a work order, not a stop sign. This tool does the bookkeeping a loop
needs so Claude can repair a script on its own and never hand the problem back mid-way: it scores the script as it is, writes the work
order, snapshots every round, remembers the BEST version, and says what the next step is. It decides nothing about the words: the rewrite
is Claude's, the fresh readers (cold read, blind judge) are fresh agents. Local files only, no network.

  python3 fixloop.py <reel> status [--max 6] [--json]      score now, record the round, print the verdict and the work order
  python3 fixloop.py <reel> restore-best                    put back the best recorded version of script.txt and script-plan.json
  python3 fixloop.py <reel> candidates init [N] | status | pick   best of N drafts, each with its own cold read and judge started at once
  python3 fixloop.py <reel> final                           the FINAL stage: the finished video's mechanical checks plus the fresh review, as one work order
  python3 fixloop.py <reel> build [--max 6] [--json]        the BUILD stage: verify + visual review of the rendered draft, record the round, work order
  python3 fixloop.py <reel> build restore-best              put back the best recorded set of shot files

status prints one of:
  PASS       every check passes and the retention score meets the bar: go on to Gate A.
  NEXT       what to do next, in this order: fix lint errors; run the cold read (fresh agent) if missing or older than the script; run the
             blind judge (fresh agent) if missing or for other words; otherwise REWRITE from the work order (the weakest criteria with
             their reasons and the judge's own fix) and start the round again with a new cold read.
  CONVERGED  no gain in 3 rounds in a row, or the round limit (default 6, plus 2 more while the latest round is the best, trusted, and within 5 points of the bar) is reached: restore the best version (restore-best), say what
             is left in plain words, and go on. It never asks the owner to carry on, and it never uses an owner-only override.

BUILD stage (kit fix <reel> build): the same loop for the picture. A round is one distinct set of shot files (scenes/, shots/, timeline.js,
cuts.js, scenes.js, scenes.json: text files only, hashed; 12 hex). Each call runs kit verify --draft --json (a subprocess) and reads the visual
review (kit look: build/look.json, valid only for the very draft it saw), snapshots the shot files into build/fix-rounds-build/<hash>/, keeps the
ledger build/fix-rounds-build.json and writes the work order build/fix-brief-build.md (every FAIL and WARN row, every open look finding with its
time, area, category and fix, the frame times to inspect, the rule). It prints one of:
  PASS       verify has no FAIL row and a recorded review of this draft has no critical or major finding and no objective error.
  NEXT       render (no draft, or it is older than the shot files) | verify (it could not run) | edit (a verify row or a finding fails: fix the CAUSE
             in the shot file named in the work order) | look-prepare (kit look <reel> prepare) | review (a FRESH agent reads build/look/brief.md and
             the sheets and writes build/look/findings.json) | record (kit look <reel> record --findings ...). After an edit: render, verify, look again.
  CONVERGED  6 rounds (--max), or 3 rounds in a row with no gain on the best, or (a near miss: the latest round is the best, verify clean, no critical,
             at most 2 major) 2 rounds more: restore the best set (build restore-best), render it, and go on, saying what is still open.
             Never asks the owner to carry on. The best round has the fewest verify FAILs, then critical, major and total findings.

A round is one distinct script text (its 12-hex fingerprint). Snapshots live in build/fix-rounds/<hash>/ (script.txt, script-plan.json,
coldread.md, script-judgment.json when present); the ledger is build/fix-rounds.json. The best version is the highest retention score among
rounds that have BOTH a valid cold read and an applied judgment (a score that has not been read blind is not trusted), else the highest.
"""
import datetime
import json
import os
import re
import shutil
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import kitcore            # noqa: E402

TOOL = 'fix'
LEDGER = 'fix-rounds.json'
MAX_ROUNDS = 6
EXTRA_ROUNDS = 2          # a near miss (within NEAR points of the bar, and the latest round is the best so far) earns these
NEAR = 5
STALE_ROUNDS = 3
FILES = ('script.txt', 'script-plan.json')
SIDE = (('build/coldread.md', 'coldread.md'), ('build/script-judgment.json', 'script-judgment.json'))


def run_score(project):
    override = os.environ.get('BAGELUNIT_FIX_SCORE_JSON')      # the tests feed a made-up report
    if override:
        return json.loads(Path(override).read_text(encoding='utf-8'))
    r = subprocess.run([sys.executable, str(HERE / 'score.py'), str(project), '--json'], capture_output=True, text=True)
    try:
        return json.loads(r.stdout)
    except ValueError:
        kitcore.fail(TOOL, 'kit score did not return a report: ' + (r.stderr or r.stdout)[-300:])


def load(project):
    d = kitcore.read_json(Path(project) / 'build' / LEDGER, {}) or {}
    return d if isinstance(d, dict) and isinstance(d.get('rounds'), list) else {'rounds': []}


def snapshot(project, h):
    dest = Path(project) / 'build' / 'fix-rounds' / h
    dest.mkdir(parents=True, exist_ok=True)
    for name in FILES:
        if (Path(project) / name).is_file():
            shutil.copy2(Path(project) / name, dest / name)
    for src, name in SIDE:
        if (Path(project) / src).is_file():
            shutil.copy2(Path(project) / src, dest / name)
        else:
            (dest / name).unlink(missing_ok=True)


def summarise(rep):
    ret = rep.get('retention') or {}
    cold, jud = rep.get('coldread') or {}, rep.get('judgment') or {}
    return {'hash': str(rep.get('script') or ''), 'retention': float(ret.get('score') or 0), 'bar': float(ret.get('bar') or 80),
            'result': rep.get('result'), 'fails': rep.get('fails') or [], 'lint_errors': int((rep.get('lint') or {}).get('errors') or 0),
            'human': (rep.get('human') or {}).get('verdict'), 'facts': (rep.get('facts') or {}).get('status'),
            'cold_ok': bool(cold.get('ok')), 'cold_present': bool(cold.get('present')), 'judged': jud.get('status') == 'applied',
            'at': datetime.datetime.now(datetime.timezone.utc).isoformat(timespec='seconds')}


def trusted(r):
    return r['cold_ok'] and r['judged'] and r['lint_errors'] == 0


def best_round(rounds):
    pool = [r for r in rounds if trusted(r)] or rounds
    return max(pool, key=lambda r: (r['retention'], -rounds.index(r))) if pool else None


def work_order(project, rep):
    ret = rep.get('retention') or {}
    rows = sorted(ret.get('checks') or [], key=lambda c: c.get('points', 0) - c.get('weight', 0))
    L = ['# Work order (what to fix, most points lost first)', '']
    for c in rows:
        lost = c.get('weight', 0) - c.get('points', 0)
        if lost < 0.5:
            continue
        L.append(f'- **{c["name"]}** {c["points"]:g}/{c["weight"]}: {c.get("detail") or ""}' + (f' | judge: {c["judge_note"]}' if c.get('judge_note') else '') + (f' | {c["why"]}' if c.get('why') else ''))
    jf = kitcore.read_json(Path(project) / 'build' / 'script-judgment.json', {}) or {}
    if isinstance(jf, dict) and jf.get('fix'):
        L += ['', f'The blind judge\'s own fix: {jf["fix"]}']
    for f in (rep.get('lint') or {}).get('findings') or []:
        L.append(f'- lint {f.get("level")}: {f.get("message")}')
    cold = (Path(project) / 'build' / 'coldread.md')
    if cold.is_file():
        parts = re.split(r'\n(?=\([a-h]\) )', cold.read_text(encoding='utf-8'))
        keep = [p.strip() for p in parts if re.match(r'\((d|e|f|g)\)', p.strip())]
        if keep:
            L += ['', '## What the cold reader did not follow (fix the cause in the words, not the reader)', ''] + keep
    L += ['', '## Rules for the rewrite', '',
          '- Change the smallest thing that gains the most. Name the viewer\'s situation in the first lines.',
          '- Every tease the script makes must be paid off in the script. Every term the viewer may not know gets a plain word or a one-clause gloss.',
          '- Use one name for one thing (do not swap belt, chain and line for the same object).',
          '- After the rewrite: update script-plan.json to match, run `kit script`, then a NEW cold read and a NEW blind judge on the new text.']
    return '\n'.join(L) + '\n'


def next_step(rep, last):
    if last['lint_errors']:
        return 'lint', 'fix the lint errors listed below, then run `kit fix <reel> status` again'
    cold = rep.get('coldread') or {}
    if not cold.get('present') or any('older than script' in p for p in (cold.get('problems') or [])):
        return 'coldread', 'run the cold read with a fresh agent on the spoken words only (script-coldread skill), save build/coldread.md'
    if not cold.get('ok'):
        return 'rewrite', 'the cold read is not valid (' + '; '.join(cold.get('problems') or ['see the work order']) + '): fix the words so the reader names the viewer and retells the promise'
    jud = rep.get('judgment') or {}
    if jud.get('status') in (None, 'none', 'stale'):
        return 'judge', 'run the blind judge with a fresh agent (script-score skill step 3); it writes build/script-judgment.json'
    return 'rewrite', 'REWRITE from the work order below, update script-plan.json, run `kit script`, then a new cold read and a new blind judge'


# -- the BUILD stage ---------------------------------------------------------------------------------------------------------------------
BUILD_LEDGER = 'fix-rounds-build.json'
BUILD_DIR = 'fix-rounds-build'
BUILD_BRIEF = 'fix-brief-build.md'
TRACKED_NAMES = ('timeline.js', 'cuts.js', 'scenes.js', 'scenes.json')
TRACKED_DIRS = ('scenes', 'shots')
TEXT_EXT = {'.js', '.mjs', '.json', '.css', '.html', '.md', '.txt'}
NEAR_MAJOR = 2


def tracked_files(project):
    """The shot files a round is made of, as sorted paths relative to the reel (text files only)."""
    project = Path(project)
    found = [project / n for n in TRACKED_NAMES if (project / n).is_file()]
    for d in TRACKED_DIRS:
        if (project / d).is_dir():
            found += [f for f in (project / d).rglob('*') if f.is_file() and f.suffix.lower() in TEXT_EXT]
    return sorted({f.relative_to(project).as_posix() for f in found})


def shot_hash(project):
    import hashlib
    h = hashlib.sha256()
    for rel in tracked_files(project):
        h.update(rel.encode('utf-8') + b'\0' + (Path(project) / rel).read_bytes() + b'\0')
    return h.hexdigest()[:12]


def build_snapshot(project, h):
    dest = Path(project) / 'build' / BUILD_DIR / h
    shutil.rmtree(dest, ignore_errors=True)
    dest.mkdir(parents=True, exist_ok=True)
    for rel in tracked_files(project):
        (dest / rel).parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(Path(project) / rel, dest / rel)


def build_ledger(project):
    d = kitcore.read_json(Path(project) / 'build' / BUILD_LEDGER, {}) or {}
    return d if isinstance(d, dict) and isinstance(d.get('rounds'), list) else {'rounds': []}


def build_key(r):
    return (0 if r['reviewed'] else 1, r['verify_fails'], r['critical'], r['major'], r['minor'] + r['objective_errors'], r['verify_warns'])


def build_best(rounds):
    pool = [r for r in rounds if r['reviewed']] or [r for r in rounds if r['rendered']] or rounds
    return min(pool, key=lambda r: (build_key(r), rounds.index(r))) if pool else None


def run_verify(project):
    """The verify report (dict) for the draft, or (None, why). BAGELUNIT_FIX_VERIFY_JSON feeds a made-up report in the tests."""
    override = os.environ.get('BAGELUNIT_FIX_VERIFY_JSON')
    if override:
        return json.loads(Path(override).read_text(encoding='utf-8')), ''
    r = subprocess.run([sys.executable, str(HERE / 'verify.py'), str(project), '--draft', '--json'], capture_output=True, text=True)
    try:
        return json.loads(r.stdout), ''
    except ValueError:
        return None, ((r.stdout or '') + (r.stderr or '')).strip().splitlines()[-1] if (r.stdout or r.stderr) else 'no output'


def plan_shot_files(project, times):
    """[(time, shot id, [files])]: which shot a time falls in (visual-plan.json) and the tracked files that carry its id."""
    plan = kitcore.read_json(Path(project) / 'visual-plan.json', None)
    shots = [s for s in (plan.get('shots') if isinstance(plan, dict) else []) or [] if isinstance(s, dict) and isinstance(s.get('t0'), (int, float))]
    files = tracked_files(project)
    out = []
    for t in times:
        sh = next((s for s in shots if s['t0'] - 1e-6 <= t < (s.get('t1') or 1e9)), None)
        if sh:
            sid = str(sh.get('id') or '')
            out.append((t, sid, [f for f in files if sid and sid in f]))
    return out


def build_work_order(project, arg, report, state, step, files):
    rows = (report or {}).get('checks') or []
    bad = [r for r in rows if r['status'] in ('FAIL', 'WARN') and r['name'] != 'look']
    times = set()
    L = ['# Work order, build stage (what to fix, in this order)', '']
    if step:
        L += [f'Next action: **{step[0]}**: {step[1]}', '']
    L += ['## Verify rows (FAIL first, then WARN)', '']
    for r in sorted(bad, key=lambda r: r['status'] != 'FAIL'):
        L.append(f'- **{r["name"]}** {r["status"]}: {r["detail"]}  (re-check: `{r["recheck"]}`)')
        for a, b in re.findall(r'(\d+\.\d+)(?:-(\d+\.\d+))?s', r['detail']):
            times.add(round(float(a), 2))
    if not bad:
        L.append('- none')
    doc = state.get('doc') or {}
    L += ['', '## Open visual findings (critical, major, minor; earliest first)', '']
    rank = {'critical': 0, 'major': 1, 'minor': 2}
    fs = sorted(doc.get('findings') or [], key=lambda f: (rank.get(f['severity'], 9), f['time']))
    for f in fs:
        a = f['area']
        L.append(f'- **{f["severity"]}** {f["time"]} s, {f["category"]}, x{a["x"]:g} y{a["y"]:g} {a["w"]:g}x{a["h"]:g}: {f["what"]} | FIX: {f["fix"]}' + (f' ({f["file"]})' if f.get('file') else ''))
        times.add(f['time'])
    for c in (doc.get('objective') or {}).get('checks', []):
        for i in c.get('items', []):
            if i.get('level') in ('error', 'warn'):
                L.append(f'- measured {i["level"]} ({c["name"]}) {i["time"]} s: ' + (i.get('what') or f'contrast {i.get("ratio")}:1 on "{i.get("label")}", needs {i.get("need")}:1'))
                times.add(i['time'])
    if not fs and not (doc.get('objective') or {}).get('checks'):
        L.append('- no visual review of this draft yet' if state['state'] != 'current' else '- none')
    ts = sorted(times)[:12]
    if ts:
        L += ['', '## Frame times to inspect', '', f'`kit frames {arg} ' + ' '.join(f'{t:g}' for t in ts) + ' --sheet`']
        for t, sid, fl in plan_shot_files(project, ts):
            L.append(f'- {t:g} s is in shot {sid}' + (f': {", ".join(fl)}' if fl else ''))
    L += ['', '## Shot files of this round', ''] + [f'- {f}' for f in files[:40]] + ['',
          '## Rules', '',
          '- Fix the CAUSE in the shot file (the prop, the timing, the position, the colour token), not the symptom, and change the smallest thing that clears the most.',
          f'- Then re-render (`kit render {arg}`), re-verify (`kit verify {arg} --draft`), and look again (`kit look {arg} prepare`, a FRESH agent reviews the sheets, `kit look {arg} record`).',
          '- A review belongs to one video: after any re-render the old findings are history and the new draft needs its own look.',
          f'- Then run `kit fix {arg} build` again. It ends at PASS or CONVERGED; never ask the owner whether to continue and never use an owner-only override.']
    return '\n'.join(L) + '\n', ts


def build_stage(project, flags, restore):
    import verify as verifylib
    import look as looklib
    ledger = build_ledger(project)
    rounds = ledger['rounds']
    if restore:
        b = build_best(rounds)
        if not b:
            kitcore.fail(TOOL, 'no build round recorded yet: run  kit fix <reel> build  first')
        src = Path(project) / 'build' / BUILD_DIR / b['hash']
        keep = {f.relative_to(src).as_posix() for f in src.rglob('*') if f.is_file()} if src.is_dir() else set()
        for rel in tracked_files(project):
            if rel not in keep:
                (Path(project) / rel).unlink()
        for rel in keep:
            (Path(project) / rel).parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(src / rel, Path(project) / rel)
        print(f'fix: restored the best set of shot files (round {b.get("n")}, {b["hash"]}: {b["verify_fails"]} verify FAIL, {b["critical"]} critical, {b["major"]} major, {b["minor"]} minor). '
              'Render it again (kit render), then kit verify --draft and kit look: the old draft and its review belong to the other files.')
        return 0
    mx = flags.get('max')
    try:
        max_rounds = int(mx) if mx and mx is not True else round_cap(project, MAX_ROUNDS)
    except ValueError:
        max_rounds = round_cap(project, MAX_ROUNDS)
    arg = flags.positional()[0]
    h = shot_hash(project)
    build_snapshot(project, h)
    video, _ = verifylib.pick_video(project, 'draft', None)
    report, why = run_verify(project) if video or os.environ.get('BAGELUNIT_FIX_VERIFY_JSON') else (None, 'no draft yet')
    rows = (report or {}).get('checks') or []
    stale = any(r['name'] == 'render' and r['status'] == 'FAIL' for r in rows)
    state = looklib.review_state(project, video) if video else {'state': 'none', 'prepared': False, 'counts': {'critical': 0, 'major': 0, 'minor': 0}, 'errors': 0, 'warnings': 0, 'doc': None}
    fails = [r for r in rows if r['status'] == 'FAIL' and r['name'] != 'look']
    warns = [r for r in rows if r['status'] == 'WARN' and r['name'] != 'look']
    c = state['counts']
    cur = {'hash': h, 'rendered': bool(video and report and not stale), 'verify_fails': len(fails) + (0 if report or not video else 1), 'verify_warns': len(warns),
           'failing': [r['name'] for r in fails], 'reviewed': state['state'] == 'current', 'critical': c['critical'], 'major': c['major'], 'minor': c['minor'],
           'objective_errors': state['errors'], 'at': datetime.datetime.now(datetime.timezone.utc).isoformat(timespec='seconds')}
    same = next((r for r in rounds if r['hash'] == h), None)
    if same:
        rounds[rounds.index(same)] = {**cur, 'n': same.get('n', rounds.index(same) + 1)}
    else:
        rounds.append({**cur, 'n': len(rounds) + 1})
    (Path(project) / 'build').mkdir(parents=True, exist_ok=True)
    (Path(project) / 'build' / BUILD_LEDGER).write_text(json.dumps(ledger, indent=1) + '\n', encoding='utf-8')
    best = build_best(rounds)
    files = tracked_files(project)
    passed = bool(report) and not fails and state['state'] == 'current' and not c['critical'] and not c['major'] and not state['errors'] and not stale
    keys = [build_key(r) for r in rounds]
    no_gain = len(rounds) > STALE_ROUNDS and min(keys[-STALE_ROUNDS:]) >= min(keys[:-STALE_ROUNDS])
    near = bool(best) and best['hash'] == h and cur['reviewed'] and not cur['verify_fails'] and not cur['critical'] and cur['major'] <= NEAR_MAJOR and not no_gain
    limit = max_rounds + (EXTRA_ROUNDS if near else 0)
    step = None
    if not passed:
        edit_files = ', '.join(files[:8]) + (' ...' if len(files) > 8 else '') or 'the shot files'
        if not video or stale:
            step = ('render', f'run  kit render {arg}  (' + ('no draft yet' if not video else 'the draft is older than the shot files') + '), then  kit fix ' + arg + ' build  again')
        elif not report:
            step = ('verify', f'kit verify could not run ({why}): fix that, then run  kit verify {arg} --draft')
        elif fails:
            step = ('edit', f'edit these files to fix the failing rows ({", ".join(r["name"] for r in fails)}): {edit_files}; then render, verify and look again')
        elif state['state'] != 'current':
            fp = Path(project) / 'build' / 'look' / 'findings.json'
            pp = Path(project) / 'build' / 'look' / 'prepare.json'
            if state['prepared'] and fp.is_file() and pp.is_file() and fp.stat().st_mtime >= pp.stat().st_mtime:
                step = ('record', f'run  kit look {arg} record --findings build/look/findings.json')
            elif state['prepared']:
                step = ('review', f'a FRESH agent reads build/look/brief.md and every sheet in build/look/ (Read tool), writes build/look/findings.json, then  kit look {arg} record --findings build/look/findings.json')
            else:
                step = ('look-prepare', f'run  kit look {arg} prepare  (sheets and the checklist for the fresh reviewer)')
        else:
            step = ('edit', f'edit these files to fix the open findings ({c["critical"]} critical, {c["major"]} major' + (f', {state["errors"]} measured error(s)' if state['errors'] else '') + f'): {edit_files}; then render, verify and look again')
    order, times = build_work_order(project, arg, report, state, step, files)
    (Path(project) / 'build' / BUILD_BRIEF).write_text(order, encoding='utf-8')
    open_now = ', '.join(x for x in ([f'verify {", ".join(cur["failing"])}'] if cur['failing'] else []) + ([f'{c["critical"]} critical'] if c['critical'] else []) + ([f'{c["major"]} major'] if c['major'] else [])
                         + ([f'{state["errors"]} measured error(s)'] if state['errors'] else []) + ([] if cur['reviewed'] else ['no visual review of the current draft'])) or 'nothing'
    out = {'stage': 'build', 'verdict': 'PASS' if passed else 'NEXT', 'round': len(rounds), 'hash': h, 'step': '', 'next': '', 'open': open_now,
           'verify': {'fails': cur['verify_fails'], 'warns': cur['verify_warns'], 'failing': cur['failing']},
           'look': {'reviewed': cur['reviewed'], 'critical': c['critical'], 'major': c['major'], 'minor': c['minor'], 'objective_errors': state['errors']},
           'best': best and {'hash': best['hash'], 'round': best.get('n'), 'verify_fails': best['verify_fails'], 'critical': best['critical'], 'major': best['major'], 'minor': best['minor']},
           'brief': f'build/{BUILD_BRIEF}', 'frames': times}
    if not passed and (len(rounds) >= limit or no_gain):
        out['verdict'] = 'CONVERGED'
        same_best = bool(best) and best['hash'] == h
        out['next'] = (f'the best set of shot files is already the current one' if same_best else f'run  kit fix {arg} build restore-best') + \
            f', render it, run kit verify --draft, then go on to the final and say plainly what is still open ({open_now}). Do not ask the owner to continue the loop and never use an owner-only override'
    elif not passed:
        out['step'], out['next'] = step
    if flags.on('json'):
        print(json.dumps(out, indent=2))
        return 0 if passed else 1
    print(f'fix build: round {out["round"]} of at most {max_rounds}: verify {cur["verify_fails"]} FAIL / {cur["verify_warns"]} WARN, look '
          + (f'{c["critical"]} critical, {c["major"]} major, {c["minor"]} minor' if cur['reviewed'] else 'not reviewed yet')
          + (f', best so far round {best.get("n")}' if best else ''))
    print(out['verdict'] + (f' [{out["step"]}]' if out['step'] else '') + (': ' + out['next'] if out['next'] else ''))
    if not passed:
        print(f'(work order: build/{BUILD_BRIEF})')
    return 0 if passed else 1


FINAL_LEDGER = 'fix-rounds-final.json'
FINAL_BAR = 80
FINAL_MAX = 5


def round_cap(project, default):
    """brand.json autopilot.max_rounds (default 2 when autopilot.gates is on): how many fix rounds before the loop presents the best build and
    says what is under the bar. A reel with no brand folder, or autopilot off, keeps the loop's own default."""
    d = Path(project).resolve()
    while d != d.parent:
        f = d / 'brand' / 'brand.json'
        if f.is_file():
            try:
                ap = (json.loads(f.read_text(encoding='utf-8')) or {}).get('autopilot') or {}
            except ValueError:
                return default
            if ap.get('gates') is True:
                m = ap.get('max_rounds', 2)
                return int(m) if isinstance(m, int) and m >= 1 else 2
            return default
        d = d.parent
    return default


def newest_final(project):
    outs = sorted((project / 'out').glob('*.mp4'), key=lambda f: f.stat().st_mtime) if (project / 'out').is_dir() else []
    outs = [f for f in outs if '.tmp' not in f.name]
    return outs[-1] if outs else None


def last_review(project, video_hash):
    """The newest 'Review:' line in approvals.md -> (score, fresh, line). fresh = it names this very video."""
    text = (project / 'approvals.md').read_text(encoding='utf-8') if (project / 'approvals.md').is_file() else ''
    lines = [l for l in text.splitlines() if re.search(r'\bReview:', l)]
    if not lines:
        return None, False, ''
    line = lines[-1]
    m = re.search(r'\((\d+)/100', line)
    return (int(m.group(1)) if m else None), (f'[video {video_hash}]' in line), line


def final_rows(project, video_hash):
    """The mechanical must-passes of the finished video: [(name, ok, why)]. Reads the files the other tools wrote; runs nothing slow."""
    rows = []

    def js(name):
        try:
            return json.loads((project / 'build' / name).read_text(encoding='utf-8'))
        except (OSError, ValueError):
            return None
    qa = js('qa.json')
    rows.append(('qa', bool(qa) and str(qa.get('result', qa.get('verdict', ''))).upper() == 'PASS', 'kit qa  (no build/qa.json or it is not PASS)'))
    ver = js('verify.json')
    bad = [r for r in (ver or {}).get('rows', []) if str(r.get('status', '')).upper() == 'FAIL']
    rows.append(('verify', bool(ver) and not bad, 'kit verify <reel> --final  ' + '; '.join(f"{r.get('name', '?')}: {str(r.get('message', ''))[:80]}" for r in bad[:4])))
    gq = js('qa-gate.json')
    rows.append(('gate_qa', bool(gq) and gq.get('passed') is True and str(gq.get('sha256', ''))[:12] == video_hash,
                 'python3 template/scripts/qa/gate_qa.py <reel>  (hook and safe zone, for this video)'))
    mx = js('mix.json')
    mixbad = [c for c in (mx or {}).get('checks', []) if str(c.get('status', '')).upper() == 'FAIL']
    rows.append(('mix', bool(mx) and not mixbad, 'python3 tools/mixcheck.py <reel>  ' + '; '.join(str(c.get('message', ''))[:90] for c in mixbad[:2])))
    ap = (project / 'approvals.md').read_text(encoding='utf-8') if (project / 'approvals.md').is_file() else ''
    finals = re.findall(r'Fact check \(final\): (PASS|FAIL)', ap)
    rows.append(('facts', bool(finals) and finals[-1] == 'PASS', 'kit facts <reel> check --scope final, then a fresh re-read (/reel-factcheck) and record PASS'))
    return rows


def final_stage(project, flags):
    """kit fix <reel> final: the loop for the finished video. Reads what exists, says PASS, NEXT (the one thing to do) or CONVERGED."""
    video = newest_final(project)
    if not video:
        print('NEXT [export]: no finished video in out/: kit render --final, kit export, the real-sound step')
        return 1
    import hashlib
    h = hashlib.sha256(video.read_bytes()).hexdigest()[:12]
    score, fresh, line = last_review(project, h)
    rows = final_rows(project, h)
    ledger_path = project / 'build' / FINAL_LEDGER
    try:
        ledger = json.loads(ledger_path.read_text(encoding='utf-8'))
    except (OSError, ValueError):
        ledger = {'rounds': []}
    rounds = ledger['rounds']
    failing = [r for r in rows if not r[1]]
    cur = {'hash': h, 'score': score if fresh else None, 'fails': [r[0] for r in failing]}
    if not any(r['hash'] == h for r in rounds):
        rounds.append({**cur, 'n': len(rounds) + 1})
    else:
        for r in rounds:
            if r['hash'] == h:
                r.update(cur)
    ledger_path.write_text(json.dumps(ledger, indent=1) + '\n', encoding='utf-8')
    scored = [r['score'] for r in rounds if r.get('score') is not None]
    stale = len(scored) > STALE_ROUNDS and max(scored[-STALE_ROUNDS:]) <= max(scored[:-STALE_ROUNDS]) + 0.5
    order = ['# Work order: the finished video (kit fix <reel> final)', '', f'video {h}, round {len(rounds)} of at most {FINAL_MAX}', '']
    for name, ok, why in rows:
        order.append(f'- {"PASS" if ok else "FAIL"} {name}' + ('' if ok else f': {why}'))
    order += ['', f'review: {score if score is not None else "none"}/100 ' + ('(this video)' if fresh else '(another video, or none: a fresh /reel-review is needed)'), '', line, '',
              'Rule: fix the CAUSE named in each FAIL and in the review\'s weakest points, in this order: mechanical FAILs, then the review\'s weakest points; change nothing that changes the voice (words and timing) unless the review says so; rebuild once for all of them; then run the checks and a fresh /reel-review again. Never record Gate C and never use an owner-only override.']
    (project / 'build' / 'fix-brief-final.md').write_text('\n'.join(order) + '\n', encoding='utf-8')
    passed = not failing and fresh and score is not None and score >= FINAL_BAR
    if passed:
        print(f'PASS: the video {h} has every mechanical check and a fresh review of {score}/100 (bar {FINAL_BAR}). Present it; Gate C is the owner\'s yes.')
        return 0
    if len(rounds) >= round_cap(project, FINAL_MAX) or stale:
        best = max((r for r in rounds if r.get('score') is not None), key=lambda r: r['score'], default=None)
        print(f'CONVERGED: {len(rounds)} round(s), best review {best["score"] if best else "none"}/100. Present the best build, say plainly what is under the bar (build/fix-brief-final.md), and do not ask the owner to continue the loop.')
        return 1
    if failing:
        print(f'NEXT [fix]: {len(failing)} mechanical check(s) fail: {", ".join(r[0] for r in failing)}. Work order: build/fix-brief-final.md')
    elif not fresh:
        print('NEXT [review]: no review of this video: a FRESH agent runs /reel-review, then  kit fix <reel> final  again')
    else:
        print(f'NEXT [fix]: review {score}/100 is under {FINAL_BAR}: fix its weakest points (build/fix-brief-final.md), rebuild, review again')
    return 1


CAND_DIR = 'candidates'


def facts_file(project):
    d = project.resolve()
    while d != d.parent:
        if (d / 'brand' / 'facts.md').is_file():
            return d / 'brand' / 'facts.md'
        d = d.parent
    return None


def score_candidate(project, cdir):
    """kit score on one candidate: its own script.txt, cold read and judgment, the reel's plan and brief."""
    cmd = [sys.executable, str(HERE / 'score.py'), str(cdir / 'script.txt'), '--json', '--no-write']
    plan = cdir / 'script-plan.json' if (cdir / 'script-plan.json').is_file() else project / 'script-plan.json'
    if plan.is_file():
        cmd += ['--plan', str(plan)]
    if (project / 'script-brief.md').is_file():
        cmd += ['--brief', str(project / 'script-brief.md')]
    if (cdir / 'coldread.md').is_file():
        cmd += ['--coldread', str(cdir / 'coldread.md')]
    if (cdir / 'script-judgment.json').is_file():
        cmd += ['--judgment', str(cdir / 'script-judgment.json')]
    ff = facts_file(project)
    if ff:
        cmd += ['--facts', str(ff)]
    r = subprocess.run(cmd, capture_output=True, text=True)
    try:
        rep = json.loads(r.stdout)
    except ValueError:
        return {'error': (r.stderr or r.stdout)[-200:]}
    ret = rep.get('retention') or {}
    return {'retention': ret.get('score', ret.get('total')), 'bar': ret.get('bar'), 'result': rep.get('result'), 'fails': rep.get('fails') or [],
            'coldread': bool((rep.get('coldread') or {}).get('valid')), 'judged': bool(rep.get('judgment'))}


def candidates_stage(project, flags, args):
    """kit fix <reel> candidates init [N] | status | pick: best of N drafts, judged in parallel, instead of one draft per round."""
    sub = args[0] if args else 'status'
    base = project / 'build' / CAND_DIR
    if sub == 'init':
        n = int(args[1]) if len(args) > 1 and args[1].isdigit() else 3
        for k in range(1, n + 1):
            c = base / f'c{k}'
            c.mkdir(parents=True, exist_ok=True)
            if (project / 'script-plan.json').is_file() and not (c / 'script-plan.json').is_file():
                shutil.copy2(project / 'script-plan.json', c / 'script-plan.json')
        print(f'candidates: {n} folders in build/{CAND_DIR}/c1..c{n}. Next, in this order:')
        print('  1. write a different draft into each cK/script.txt (different thesis or example, same brief; each one must pass  kit script  and follow playbook/script-rules.md)')
        print('  2. start ONE fresh cold reader per draft, all at once, each writing cK/coldread.md from cK/script.txt only')
        print('  3. start ONE fresh blind judge per draft, all at once, each writing cK/script-judgment.json')
        print(f'  4. kit fix <reel> candidates status   (scores them all)     5. kit fix <reel> candidates pick   (puts the best into script.txt)')
        return 0
    cands = sorted(d for d in base.glob('c*') if (d / 'script.txt').is_file()) if base.is_dir() else []
    if not cands:
        kitcore.fail(TOOL, 'no candidates with a script.txt: run  kit fix <reel> candidates init 3  and write the drafts')
    rows = []
    for c in cands:
        r = score_candidate(project, c)
        r['name'] = c.name
        r['needs'] = [x for x, ok in (('cold read', (c / 'coldread.md').is_file()), ('judge', (c / 'script-judgment.json').is_file())) if not ok]
        rows.append(r)
    (project / 'build' / 'candidates.json').write_text(json.dumps(rows, indent=1) + '\n', encoding='utf-8')
    for r in rows:
        print(f'  {r["name"]}: ' + (f'error {r["error"]}' if 'error' in r else f'{r.get("retention")}/{r.get("bar")}  {r.get("result")}' + (f'  needs {", ".join(r["needs"])}' if r['needs'] else '')))
    good = [r for r in rows if 'error' not in r and not r['needs'] and r.get('retention') is not None]
    best = max(good, key=lambda r: r['retention'], default=None)
    if sub == 'status':
        print('best so far: ' + (f'{best["name"]} at {best["retention"]}' if best else 'none fully judged yet'))
        return 0 if best and best.get('result') == 'PASS' else 1
    if sub == 'pick':
        if not best:
            kitcore.fail(TOOL, 'no candidate has both a cold read and a judgment yet')
        src = base / best['name']
        for name in FILES:
            if (src / name).is_file():
                shutil.copy2(src / name, project / name)
        for dest, name in SIDE:
            if (src / name).is_file():
                shutil.copy2(src / name, project / dest)
        print(f'picked {best["name"]} ({best["retention"]}/{best.get("bar")}, {best.get("result")}): copied its script, plan, cold read and judgment into the reel. Run  kit fix <reel> status  to record it as a round.')
        return 0 if best.get('result') == 'PASS' else 1
    kitcore.fail(TOOL, 'candidates takes init [N], status or pick')


def main(argv):
    flags = kitcore.Flags(argv)
    pos = flags.positional()
    if len(pos) < 2 or pos[1] not in ('status', 'restore-best', 'build', 'final', 'candidates') or (pos[1] == 'build' and len(pos) > 2 and pos[2] != 'restore-best'):
        print(__doc__)
        return 2
    project = kitcore.resolve_reel(pos[0])
    if not project.is_dir():
        kitcore.fail(TOOL, f'{pos[0]} is not a reel folder')
    if pos[1] == 'candidates':
        return candidates_stage(project, flags, pos[2:])
    if pos[1] == 'final':
        return final_stage(project, flags)
    if pos[1] == 'build':
        return build_stage(project, flags, len(pos) > 2)
    ledger = load(project)
    rounds = ledger['rounds']
    if pos[1] == 'restore-best':
        b = best_round(rounds)
        if not b:
            kitcore.fail(TOOL, 'no round recorded yet: run  kit fix <reel> status  first')
        src = project / 'build' / 'fix-rounds' / b['hash']
        for name in FILES:
            if (src / name).is_file():
                shutil.copy2(src / name, project / name)
        for dest, name in SIDE:
            if (src / name).is_file():
                shutil.copy2(src / name, project / dest)
        print(f'fix: restored the best version ({b["hash"]}, retention {b["retention"]:g}/{b["bar"]:g}). Run  kit score  to confirm; its cold read and judgment were restored with it.')
        return 0
    mx = flags.get('max')
    try:
        max_rounds = int(mx) if mx and mx is not True else round_cap(project, MAX_ROUNDS)
    except ValueError:
        max_rounds = round_cap(project, MAX_ROUNDS)
    rep = run_score(project)
    cur = summarise(rep)
    if cur['hash']:
        snapshot(project, cur['hash'])
        same = next((r for r in rounds if r['hash'] == cur['hash']), None)
        if same:
            rounds[rounds.index(same)] = {**cur, 'n': same.get('n', rounds.index(same) + 1)}
        else:
            rounds.append({**cur, 'n': len(rounds) + 1})
    (project / 'build').mkdir(parents=True, exist_ok=True)
    (project / 'build' / LEDGER).write_text(json.dumps(ledger, indent=1) + '\n', encoding='utf-8')
    best = best_round(rounds)
    passed = cur['result'] == 'PASS' and cur['retention'] >= cur['bar']
    gains = [r['retention'] for r in rounds if trusted(r)] or [r['retention'] for r in rounds]
    stale = len(gains) > STALE_ROUNDS and max(gains[-STALE_ROUNDS:]) <= max(gains[:-STALE_ROUNDS]) + 0.5
    out = {'verdict': 'PASS' if passed else 'NEXT', 'round': len(rounds), 'retention': cur['retention'], 'bar': cur['bar'],
           'best': best and {'hash': best['hash'], 'retention': best['retention'], 'round': best.get('n')}, 'next': '', 'step': ''}
    near_miss = bool(best) and best['hash'] == cur['hash'] and trusted(cur) and cur['retention'] >= cur['bar'] - NEAR and not stale
    limit = max_rounds + (EXTRA_ROUNDS if near_miss and round_cap(project, None) is None else 0)   # an autopilot cap is the cap: no extra rounds
    if not passed and (len(rounds) >= limit or stale):
        out['verdict'] = 'CONVERGED'
        out['next'] = ('restore the best version with  kit fix <reel> restore-best  (it is already the current text)' if best and best['hash'] == cur['hash'] else 'run  kit fix <reel> restore-best') + \
            f', then go on to Gate A and say plainly what is still under the bar ({", ".join(rep.get("fails") or []) or "the retention score"}). Do not ask the owner to continue the loop and never use an owner-only override'
    elif not passed:
        out['step'], out['next'] = next_step(rep, cur)
    order = work_order(project, rep)
    (project / 'build' / 'fix-brief.md').write_text(order, encoding='utf-8')
    if flags.on('json'):
        print(json.dumps(out, indent=2))
        return 0 if passed else 1
    print(f'fix: round {out["round"]} of at most {max_rounds}: retention {cur["retention"]:g}/{cur["bar"]:g}' + (f', best so far {best["retention"]:g} (round {best.get("n")})' if best else ''))
    print(out['verdict'] + (f' [{out["step"]}]' if out['step'] else '') + (': ' + out['next'] if out['next'] else ''))
    if not passed:
        print('(work order: build/fix-brief.md)')
    return 0 if passed else 1


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
