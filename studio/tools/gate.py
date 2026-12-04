#!/usr/bin/env python3
"""Approval gates: record what was approved, and prove later that the file is still that file.

  python3 tools/gate.py <project> record [--gate A|B|C] [--note "text"] [--skip-facts "reason"] [--skip-review "reason"]
                                         [--skip-script-review "reason"] [--skip-human "reason"] [--skip-qa "reason"] [--skip-order "reason"] [--skip-plan "reason"] [--skip-verify "reason"]
  python3 tools/gate.py <project> check  [--gate C]
  python3 tools/gate.py <project> auto --gate A|B   (autopilot, on by default in a new brand folder: see below)
  python3 tools/gate.py <project> hash      prints the first 12 hex characters of the SHA-256 of the newest out/*.mp4 (the
                                            "[video <hash>]" a /reel-review line ends with; kit gate <reel> hash)

<project> is a reel folder (reels/<slug>); the log is its approvals.md. Default gate: C. The gates go in order, in a brand
folder and for the engine on its own alike: Gate A (script), then Gate B (visual plan), then Gate C (final video).
  record, gate A   appends one dated line under "## Gate A". Needs a current fact check PASS (tools/facts.py, scope script: the
                   script and facts.md unchanged since it was recorded), the human score at its floor (brand.json
                   writing.human_score_min, default 70; --skip-human "reason" when the owner overrides) and the latest
                   "Script review:" line in approvals.md to say "meets the bar" with 80 or more and to carry the fingerprint of the
                   script as it is now ("[script a1b2c3d4e5f6]", from scriptlint.py <project> --hash). That 80 is the retention
                   score. Any change to the spoken words needs a new review (/script-score). No detector in the folder is not a failure.
                   Gate A also scores the reel again with score.py (kit score: the code's points, plus judged points from
                   build/script-judgment.json only where their quotes are really in the script, with build/coldread.md) and refuses
                   a line that claims more than that number. The verified per-criterion points go into the record.
  record, gate B   appends one dated line under "## Gate B". Needs Gate A recorded first, and a visual plan that passed  kit plan check  as it is now with
                   an animatic drawn from it (kit animatic); only the owner skips that, with --skip-plan "reason".
  record, gate C   needs Gates A and B recorded; a current fact check PASS (scope final: script, caption and facts.md unchanged);
                   a build/qa.json (kit qa) whose result is PASS, with no FAIL check (SKIPPED checks are fine), written for the
                   very file approved (its "sha256" equals the newest out/*.mp4); and the latest "Review:" line in approvals.md to
                   say "meets the bar" with 80 or more (out of 100; the older 4 out of 5 counts) and to end with
                   "[video <12 hex>]" equal to the newest out/*.mp4 (gate.py <project> hash). A review of another file, or a line
                   without the fingerprint, is refused: run /reel-review again on this file. Then it hashes the newest out/*.mp4
                   and appends a dated block under "## Gate C" holding the file name, the first 12 hex characters of the hash,
                   the cover (out/cover.jpg) with its hash when there is one, the QA result, the review line and the fact check.
                   Earlier text is never rewritten.
  check, gate C    hashes the approved mp4 (and the cover, if one was approved) again and compares them with the latest record:
                   MATCH, or CHANGED SINCE APPROVAL (exit code 1). Nothing is written.
Every refusal lists everything that is missing at once. Only the owner overrides a requirement, each with a reason in quotes
that is written into the record:
  --skip-facts "reason"          FACTS NOT RE-CHECKED: reason            (gates A and C)
  --skip-script-review "reason"  SCRIPT REVIEW BELOW THE BAR: reason     (gate A)
  --skip-human "reason"          HUMAN SCORE UNDER THE FLOOR: reason     (gate A: the human score is under its floor)
  --skip-order "reason"          GATE ORDER SKIPPED: reason              (gates B and C: an earlier gate is not recorded)
  --skip-plan "reason"           VISUAL PLAN NOT CHECKED: reason         (gate B: no checked visual-plan.json and animatic)
  --skip-verify "reason"         VERIFY NOT PASSED: reason               (gate C, a reel with a visual plan: no passing kit verify of this file)
  --skip-qa "reason"             QA NOT PASSED: reason                   (gate C: qa.json missing, failing or for another file)
  --skip-review "reason"         REVIEW BELOW THE BAR: reason            (gate C: under 80, no score, or not for this file)
Gate C also refuses when  kit licensed check <reel>  fails (an asset the reel uses is not recorded in brand/licensed/assets.json, its file is
missing or changed). That one has no override. The licensed assets the reel uses (title, artist, source, plan, credit) are written into the
Gate C block as "- Licensed asset:" lines (or "- Licensed assets: none used").
Autopilot (kit gate <reel> auto --gate A|B): on in a new brand folder (the template brand.json says "gates": true; the owner sets false to approve by hand). With it
off, it records nothing, lists exactly what is missing and says the owner must switch it on (exit 1). With it on, it runs the gate's own checks
(the same code as record, with no --skip flag taken from the command line) and records the gate only when every check passes, the line labelled
[AUTOPILOT]. When the script review is under the bar it may record the matching owner override, with the reason "autopilot: loop converged at
<score> against <bar>", but only if "overrides": true is also set AND the fix loop ledger (build/fix-rounds.json, kit fix) says CONVERGED with the best
text in place. Facts, licensed assets (rights), spend ceilings, posting, the human-score floor, the gate order, the visual plan, qa, verify and the
review of the final are never overridden by it. Gate C is never recorded automatically (kit present <reel> shows the final; the owner says yes).
No network, no keys.
"""
import json, re, shutil, subprocess, sys
from datetime import datetime
from pathlib import Path

import kitcore
from kitcore import resolve_reel, Flags, fail, read_json, review_score, MIN_SCORE, spoken_hash, file_sha256, newest_out
import facts as factlib

TOOL = 'gate'
NAMES = {'A': 'script', 'B': 'visual plan', 'C': 'final video'}
sha256 = file_sha256


def recorded(text, gate):
    """Is this gate recorded in approvals.md? Gates A and B are one line each ("Gate A (script) approved"), Gate C a block."""
    if gate == 'C':
        return bool(re.search(r'^- File: .+? \| sha256: [0-9a-f]{12}', text, re.M))
    return bool(re.search(rf'Gate {gate} \({re.escape(NAMES[gate])}\) approved', text))


def qa_problem(project, video):
    """(problem or None, the QA text for the record). build/qa.json must say PASS, hold no FAIL, and be for this very file."""
    qa = read_json(project / 'build' / 'qa.json', None)
    if not isinstance(qa, dict):
        return 'kit qa has not been run on it (no build/qa.json)', 'not run'
    rows = qa.get('checks') if isinstance(qa.get('checks'), list) else []
    failed = [str(r.get('check', '?')) for r in rows if isinstance(r, dict) and r.get('status') == 'FAIL']
    result = str(qa.get('result', '?'))
    skipped = [str(r.get('check', '?')) for r in rows if isinstance(r, dict) and r.get('status') == 'SKIPPED']
    text = f'{result} ({qa.get("file") or qa.get("video", "?")}' + (f'; skipped: {", ".join(skipped)}' if skipped else '') + ')'
    if result != 'PASS' or failed:
        return f'kit qa says {result}' + (f' (failed: {", ".join(failed)})' if failed else ''), text
    if not qa.get('sha256'):
        return 'build/qa.json has no fingerprint of the file it checked (written by an older kit qa)', text
    if qa['sha256'] != sha256(video):
        seen = qa.get('file') or qa.get('video') or 'another file'
        if seen in (f'out/{video.name}', video.name):
            return f'kit qa checked an earlier version of out/{video.name} (the file changed after kit qa ran)', text
        return f'kit qa checked {seen}, not out/{video.name}', text
    return None, text


def licensed_state(project):
    """(problems, credit lines, warnings). Every licensed asset the reel uses (kit licensed: look.lut, music, scene clips and overlays) must be in
    brand/licensed/assets.json, unchanged and inside brand/licensed/. A generated asset (AI-generated image or video, any tool) also needs its
    on-screen label (default "Re-creation" for video, "AI-generated" for images) to appear in the reel's on-screen text, unless the record carries a
    reason for having none. If the on-screen text cannot be read at all, that is a warning written into approvals.md, never a silent pass. Own files
    (a scene's {"file": ...}) are not licensed assets and are not listed. Runs tools/licensed.mjs check <reel> --json. There is no owner
    override: a licence is not a quality bar."""
    tool, node = Path(__file__).with_name('licensed.mjs'), shutil.which('node')
    if not tool.exists() or not node:
        return [], [], []
    done = subprocess.run([node, str(tool), 'check', str(project), '--json'], capture_output=True, text=True)
    try:
        data = json.loads((done.stdout or '').strip().splitlines()[-1])
    except (ValueError, IndexError):
        return [f'the licensed-assets check could not run ({(done.stderr or done.stdout or "no output").strip()[-200:]})'], [], []
    label_bad = [str(l) for l in data.get('label_problems') or []]
    skipped = [str(l) for l in data.get('label_skipped') or []]
    problems = []
    bad = [l for l in data.get('lines', []) if str(l).startswith('FAIL') and str(l) not in label_bad]
    if bad:
        problems.append(f'a licensed asset this reel uses is not in order: {"; ".join(b[6:] for b in bad)}. '
                        f'Run  kit licensed check <reel>  and fix it (record the download with kit licensed add, or take the asset out of the reel)')
    if label_bad:
        problems.append(f'a generated asset this reel uses has no on-screen label: {"; ".join(b[6:] for b in label_bad)}. '
                        f'Show the label in the reel and run  kit licensed check <reel>  again. There is no override')
    if problems:
        return problems, [], []
    return [], list(data.get('credits') or []), [s[9:] if s.startswith('SKIPPED: ') else s for s in skipped]


def review_problem(text, video_hash):
    """(problem or None, latest Review line)."""
    reviews = re.findall(r'^\s*(?:[-*]\s*)?(Review:.*)$', text, re.M)
    last = reviews[-1].strip() if reviews else ''
    score = review_score(last)
    if not last:
        return 'there is no "Review:" line in approvals.md yet', last
    if score is None:
        return 'the latest review line has no score (write it as "Review: meets the bar (92/100; ...)")', last
    if score < MIN_SCORE or 'meets the bar' not in last.lower():
        return f'the latest review scores {score:g}/100' + ('' if 'meets the bar' in last.lower() else ' and does not say "meets the bar"'), last
    m = re.search(r'\[video ([0-9a-f]{12})\]', last)
    if not m:
        return (f'the latest review line names no file: it has no [video <hash>]. Run /reel-review again on this file; its line ends '
                f'with [video {video_hash}] (kit gate <reel> hash)'), last
    if m.group(1) != video_hash:
        return (f'the latest review was of another file ([video {m.group(1)}]; the newest out/ file is {video_hash}). '
                f'Run /reel-review again on this file'), last
    return None, last


def plan_problem(project):
    """Gate B needs the visual plan: reels/<slug>/visual-plan.json that passed `kit plan check` AS IT IS NOW, and an animatic
    (`kit animatic`) drawn from that same plan. Returns (what is wrong, or '', the record line when it is fine)."""
    plan = project / 'visual-plan.json'
    if not plan.is_file():
        return ('there is no visual-plan.json: run  kit plan <reel> init , write the creative fields, then  kit plan <reel> check  '
                'and  kit animatic <reel>  and show the animatic', '')
    psha = sha256(plan)
    chk = read_json(project / 'build' / 'plan-check.json', None)
    if not isinstance(chk, dict):
        return ('the plan has not been checked: run  kit plan <reel> check  until it prints PASS', '')
    passed = chk.get('ok') is True or str(chk.get('result', '')).upper() == 'PASS'
    if not passed:
        return ('the last  kit plan check  failed: fix its errors and run it again', '')
    if chk.get('plan_sha256') != psha:
        return ('the plan changed after it was checked: run  kit plan <reel> check  again', '')
    an = read_json(project / 'build' / 'animatic.json', None)
    if not isinstance(an, dict):
        return ('there is no animatic: run  kit animatic <reel>  and show build/animatic.mp4 and build/animatic-sheet.jpg at Gate B', '')
    if an.get('plan_sha256') != psha:
        return ('the animatic was drawn from an older plan: run  kit animatic <reel>  again', '')
    vid = project / str(an.get('video') or 'build/animatic.mp4')
    if not vid.is_file() or an.get('video_sha256') != sha256(vid):
        return ('the animatic video is missing or was replaced: run  kit animatic <reel>  again', '')
    sh = chk.get('summary') or {}
    return '', f'Visual plan: PASS ({len(read_json(plan, {}).get("shots", []))} shots, animatic {an.get("video_sha256", "")[:12]}) [plan {psha[:12]}]'


def verify_problem(project, video):
    """Gate C, for a reel that has a visual plan: `kit verify` has to have run on THIS final file and found no FAIL.
    Returns (what is wrong, or '', the record line when it is fine)."""
    if not (project / 'visual-plan.json').is_file():
        return '', ''
    v = read_json(project / 'build' / 'verify.json', None)
    if not isinstance(v, dict):
        return 'there is no build/verify.json: run  kit verify <reel> --final  on the final file', ''
    if v.get('video_sha256') != sha256(video):
        return 'kit verify was run on a different file than this final: run  kit verify <reel> --final  again', ''
    if str(v.get('result', '')).upper() == 'FAIL':
        bad = [c for c in v.get('checks', []) if isinstance(c, dict) and str(c.get('status', '')).upper() == 'FAIL']
        names = ', '.join(c.get('name', '?') for c in bad[:4]) or 'a check'
        return f'kit verify found a FAIL ({names}): fix it and run  kit verify <reel> --final  until it passes', ''
    n = len(v.get('checks', []))
    return '', f'Verify: {str(v.get("result", "")).upper() or "PASS"} ({n} checks, {sha256(video)[:12]})'


def override(flags, name, label, problems, want):
    """The owner's override for one requirement: returns the record text, or adds the refusal to problems."""
    skip = flags.get(name)
    if skip is True:
        problems.append(f'--{name} needs a reason in quotes')
        return ''
    if skip:
        return f'{label}: {skip}'
    problems.append(want)
    return ''


def human_floor(project, flags, problems):
    """The human score is a floor (brand.json writing.human_score_min, default 70), not the 80 bar.
    No detector in this folder (an engine reel with no brand skills) is not a failure."""
    script = project / 'script.txt'
    if not script.is_file():
        return ''
    try:
        import score as gatescore
        got = gatescore.human_for(script.read_text(encoding='utf-8'), project)
    except Exception:
        return ''
    if not got:
        return ''
    score_n, floor = got
    if score_n >= floor:
        return f'Human score: {score_n:.1f} (floor {floor:.0f})'
    return override(flags, 'skip-human', 'HUMAN SCORE UNDER THE FLOOR', problems,
                    f'the human score is {score_n:.1f}, under the floor of {floor:.0f}. Rewrite the weakest check and run '
                    f'kit score again. Only the owner overrides this, with  --skip-human "reason"')


def verified_script_score(project, claimed):
    """(problem or '', record text). Gate A scores the reel again from its own files (script.txt, script-plan.json,
    script-brief.md, build/coldread.md, build/script-judgment.json) with score.py, the same code as kit score. The Script review
    line may not claim more than that: the code's points plus only the judged points backed by quotes that are in the script."""
    try:
        import score as gatescore
        report = gatescore.verify_for_gate(project)
    except SystemExit as e:
        return f'kit score could not score it again ({e})', ''
    except Exception as e:
        return f'kit score could not score it again ({type(e).__name__}: {e})', ''
    r = report['retention']
    got = float(r['score'])
    parts = ', '.join(f"{c['id']} {c['points']:g}/{c['weight']}" for c in r['checks'])
    if got + 0.05 >= claimed and got >= MIN_SCORE:
        return '', f'Script score verified: {got:g} ({parts})'
    j = report.get('judgment') or {}
    cold = report.get('coldread') or {}
    why = []
    if j.get('status') in ('none', 'stale'):
        why.append('no current build/script-judgment.json' if j.get('status') == 'none' else (j.get('problems') or ['the judgment is for other words'])[0])
    elif j.get('status') == 'untrusted':
        why.append((j.get('problems') or ['a quote is not in the script'])[0])
    if not cold.get('ok'):
        why.append('cold read not valid: ' + '; '.join(cold.get('problems') or ['missing']))
    if r.get('capped_by_lint'):
        why.append('a lint ERROR caps it at 89')
    refused = [f"{c['name']}: {c['judge_note']}" for c in r['checks'] if c.get('judge_note')]
    return (f'the line says {claimed:g}/100 but kit score, run again on these files, gives {got:g} ({parts})'
            + (f'; {"; ".join(why + refused[:3])}' if why or refused else '')
            + '. Run  kit score <reel>  and write the number it prints'), ''


AUTO_LABEL = 'AUTOPILOT'                     # shown as [AUTOPILOT] in approvals.md
# The only requirements the autopilot may override, and only when the fix loop converged under the bar. Never facts (skip-facts), rights
# (licensed assets have no override at all), spend ceilings or posting, never the order, the human floor, the plan, qa, verify or the
# review of the final (Gate C is never recorded automatically).
AUTO_OVERRIDABLE = {'skip-script-review': 'script'}


def autopilot_flags(project):
    """brand.json autopilot.gates and autopilot.overrides, each True only when the file says exactly true. No brand folder = both false."""
    root = kitcore.brand_root(project)
    data = read_json(root / 'brand' / 'brand.json', {}) if root else {}
    ap = (data or {}).get('autopilot') if isinstance(data, dict) else None
    ap = ap if isinstance(ap, dict) else {}
    return {'gates': ap.get('gates') is True, 'overrides': ap.get('overrides') is True}


def loop_converged(project, kind='script'):
    """-> (text 'loop converged at <score> against <bar>' or None, why not). Reads the fix loop ledger (build/fix-rounds.json, written by
    kit fix; build/fix-rounds-build.json for the build loop). CONVERGED means the loop gave up under the bar: an explicit
    "verdict": "CONVERGED" in the ledger, or the same rule kit fix uses (the round limit, or no gain in STALE_ROUNDS rounds). The text on
    disk must still be the last round's, which must be the best one (else run  kit fix <reel> restore-best  first)."""
    name = 'fix-rounds.json' if kind == 'script' else 'fix-rounds-build.json'
    ledger = read_json(project / 'build' / name, None)
    rounds = [r for r in (ledger or {}).get('rounds', []) if isinstance(r, dict)] if isinstance(ledger, dict) else []
    if not rounds:
        return None, f'there is no fix loop ledger (build/{name}): run  kit fix <reel> status  until it says PASS or CONVERGED'
    last = rounds[-1]
    try:
        score, bar = float(last.get('retention', last.get('score'))), float(last.get('bar') or MIN_SCORE)
    except (TypeError, ValueError):
        return None, f'the last round in build/{name} has no score'
    if score >= bar:
        return None, f'the loop did not end under the bar ({score:g} meets {bar:g})'
    verdict = str(ledger.get('verdict') or '').upper()
    if verdict:
        done = verdict == 'CONVERGED'
    else:
        import fixloop
        if kind == 'script':
            gains = [r['retention'] for r in rounds if fixloop.trusted(r)] or [r['retention'] for r in rounds]
        else:
            gains = [r.get('retention', r.get('score', 0)) for r in rounds]
        stale = len(gains) > fixloop.STALE_ROUNDS and max(gains[-fixloop.STALE_ROUNDS:]) <= max(gains[:-fixloop.STALE_ROUNDS]) + 0.5
        done = len(rounds) >= fixloop.round_cap(project, fixloop.MAX_ROUNDS) or stale   # autopilot.max_rounds is the cap when autopilot is on
    if not done:
        return None, f'the fix loop has not converged yet (round {len(rounds)}, {score:g} against {bar:g}): keep running  kit fix <reel> status'
    if kind == 'script':
        import fixloop
        best = fixloop.best_round(rounds) if all('cold_ok' in r for r in rounds) else None
        now = project / 'script.txt'
        if best and best.get('hash') != last.get('hash'):
            # The best round is not the last one tried (a later rewrite scored lower). That is fine once  kit fix <reel> restore-best
            # has put the best words back: the text on disk must be exactly the best round's, and the score is the best round's.
            bsnap = project / 'build' / 'fix-rounds' / str(best.get('hash')) / 'script.txt'
            if not (bsnap.is_file() and now.is_file() and bsnap.read_bytes() == now.read_bytes()):
                return None, 'the best round is not the current text: run  kit fix <reel> restore-best  first'
            last = best
            try:
                score = float(best.get('retention', best.get('score')))
            except (TypeError, ValueError):
                return None, 'the best round has no score'
        snap = project / 'build' / 'fix-rounds' / str(last.get('hash')) / 'script.txt'
        if snap.is_file() and now.is_file() and snap.read_bytes() != now.read_bytes():
            return None, 'script.txt changed after the last loop round: run  kit fix <reel> status  again'
    return f'loop converged at {score:g} against {bar:g}', ''


class AutoFlags(Flags):
    """The flags of  gate auto : the user's own --skip-* flags are ignored (the autopilot never takes an owner override from the command
    line), and the one override it may grant, AUTO_OVERRIDABLE, is granted only with autopilot.overrides true AND a converged ledger."""
    def __init__(self, project, grant=True, argv=None):
        super().__init__(argv or [])
        self.project, self.grant, self.refused = project, grant, []

    def get(self, name, fallback=None):
        if name not in AUTO_OVERRIDABLE:
            return fallback
        if not self.grant or not autopilot_flags(self.project)['overrides']:
            self.refused.append(f'autopilot.overrides is false in brand/brand.json, so the {name[5:]} check cannot be overridden by the autopilot: '
                                f'the owner switches it on, or the loop must reach the bar')
            return fallback
        why, missing = loop_converged(self.project, AUTO_OVERRIDABLE[name])
        if why:
            return f'autopilot: {why}'
        self.refused.append(missing)
        return fallback


def record_gate(project, gate, flags, text, note, auto=False, dry=False):
    """Check one gate and write its record. With dry=True nothing is written and the list of problems is returned (empty = it would record).
    auto=True labels the record [AUTOPILOT]; the flags then come from AutoFlags, which is where the only automatic overrides are decided."""
    problems, extra = [], []                    # extra: the owner's overrides, written into the record
    approvals = project / 'approvals.md'
    video = newest_out(project) if gate == 'C' else None
    if gate == 'C' and not video:
        fail(TOOL, 'no out/*.mp4 to approve: run  kit export <project>  first')

    # the order: B after A, C after A and B
    before = {'A': [], 'B': ['A'], 'C': ['A', 'B']}[gate]
    missing = [g for g in before if not recorded(text, g)]
    if missing:
        names = ' and '.join(f'Gate {g} ({NAMES[g]})' for g in missing)
        line = override(flags, 'skip-order', 'GATE ORDER SKIPPED', problems,
                        f'{names} {"is" if len(missing) == 1 else "are"} not recorded in approvals.md yet: the gates go A, B, C '
                        f'(record each with  kit gate <reel> record --gate {missing[0]}  after the approver says yes). '
                        f'Only the owner skips this, with  --skip-order "reason"')
        if line:
            extra.append(f'{line} (missing: {", ".join("Gate " + g for g in missing)})')

    if gate == 'B':
        plan_bad, plan_line = plan_problem(project)
        if plan_bad:
            line = override(flags, 'skip-plan', 'VISUAL PLAN NOT CHECKED', problems,
                            f'it needs a checked visual plan and an animatic, and {plan_bad}. '
                            f'Only the owner skips this, with  --skip-plan "reason"')
            if line:
                extra.append(f'{line} ({plan_bad})')
        elif plan_line:
            extra.append(plan_line)

    facts_line = ''
    if gate in ('A', 'C'):
        scope = 'script' if gate == 'A' else 'final'
        state, detail = factlib.status_for(project, scope)
        if state == 'PASS':
            facts_line = f'Fact check: PASS ({detail})'
        else:
            line = override(flags, 'skip-facts', 'FACTS NOT RE-CHECKED', problems,
                            f'it needs a current fact check, and it is {state}: {detail}. Run /reel-factcheck '
                            f'(or  facts.py <project> check  then  record --scope {scope} --result PASS). '
                            f'To go ahead without it, add  --skip-facts "reason"')
            if line:
                facts_line = f'{line} (state was {state})'

    if gate == 'A':
        sr = re.findall(r'^\s*(?:[-*]\s*)?(Script review:.*)$', text, re.M)
        last_s = sr[-1].strip() if sr else ''
        sscore = review_score(last_s)
        now_hash = spoken_hash(project / 'script.txt')
        m_h = re.search(r'\[script ([0-9a-f]{12})\]', last_s)
        s_ok = bool(last_s) and sscore is not None and sscore >= MIN_SCORE and 'meets the bar' in last_s.lower()
        h_ok = bool(m_h) and m_h.group(1) == now_hash
        v_bad, v_line = '', ''
        if s_ok and h_ok:
            v_bad, v_line = verified_script_score(project, sscore)
        if not (s_ok and h_ok) or v_bad:
            what = ('no "Script review:" line in approvals.md yet' if not last_s else
                    f'the latest script review scores {sscore:g}/100' if sscore is not None and not s_ok else
                    'the latest script review line has no score' if sscore is None else
                    'the script changed after it was reviewed (the line has no matching [script <hash>])' if not h_ok else v_bad)
            line = override(flags, 'skip-script-review', 'SCRIPT REVIEW BELOW THE BAR', problems,
                            f'it needs a script review of {MIN_SCORE}/100 or more for these exact words, and {what}. Run /script-score '
                            f'(after kit script and /script-coldread); it writes  Script review: meets the bar (NN/100; weakest: ...) [script {now_hash}] . '
                            f'Only the owner overrides this, with  --skip-script-review "reason"')
            if line:
                extra.append(f'{line} (latest: {last_s or "none recorded"})')
        elif v_line:
            extra.append(v_line)
        human_line = human_floor(project, flags, problems)
        if human_line:
            extra.append(human_line)

    qa_text, review_line, verdict = '', '', ''
    if gate == 'C':
        digest = sha256(video)[:12]
        qa_bad, qa_text = qa_problem(project, video)
        if qa_bad:
            line = override(flags, 'skip-qa', 'QA NOT PASSED', problems,
                            f'{qa_bad}. Run  kit qa <reel>  on the final file (after the real-sound step) until it prints QA: PASS. '
                            f'Only the owner skips this, with  --skip-qa "reason"')
            if line:
                qa_text = f'{qa_text} | {line} ({qa_bad})'
        vf_bad, vf_line = verify_problem(project, video)
        if vf_bad:
            line = override(flags, 'skip-verify', 'VERIFY NOT PASSED', problems,
                            f'a reel with a visual plan needs a passing  kit verify  of this exact file, and {vf_bad}. '
                            f'Only the owner skips this, with  --skip-verify "reason"')
            if line:
                qa_text = f'{qa_text} | {line} ({vf_bad})'
        elif vf_line:
            qa_text = f'{qa_text} | {vf_line}'
        rv_bad, verdict = review_problem(text, digest)
        if rv_bad:
            line = override(flags, 'skip-review', 'REVIEW BELOW THE BAR', problems,
                            f'it needs a review of {MIN_SCORE}/100 or more of this exact file, and {rv_bad}. Fix what the review named, '
                            f'rebuild, run /reel-review again, and repeat until it reaches {MIN_SCORE}. '
                            f'Only the owner overrides this, with  --skip-review "reason"')
            if line:
                review_line = f'{line} (latest: {verdict or "none recorded"})'

    credits, lic_warn = [], []
    if gate == 'C':
        lic_bad, credits, lic_warn = licensed_state(project)
        problems.extend(lic_bad)
        for w in lic_warn:
            print(f'WARNING: SKIPPED {w}', file=sys.stderr)

    if problems:
        if dry:
            return problems
        fail(TOOL, f'Gate {gate} ({NAMES[gate]}) is not recorded:\n' + '\n'.join(f'  - {p}' for p in problems))
    if dry:
        return []

    stamp = datetime.now().strftime('%Y-%m-%d %H:%M')
    if gate == 'C':
        lines = [f'### {stamp}', f'- File: {video.name} | sha256: {digest}']
        cover = project / 'out' / 'cover.jpg'
        if cover.exists():
            lines.append(f'- Cover: {cover.name} | sha256: {sha256(cover)[:12]}')
        lines += [f'- QA: {qa_text}', f'- {verdict or "none recorded"}', f'- {facts_line}']
        lines += [f'- Licensed asset: {c}' for c in credits] or ['- Licensed assets: none used']
        lines += [f'- Generated-label check SKIPPED: {w}' for w in lic_warn]
        lines += [f'- {x}' for x in extra] + ([f'- {review_line}'] if review_line else [])
        if note:
            lines.append(f'- Note: {note}')
        if auto:
            lines.append(f'- {AUTO_LABEL}')
        entry = '\n'.join(lines)
    else:
        entry = (f'- {stamp} Gate {gate} ({NAMES[gate]}) approved' + (f': {note}' if note else '')
                 + (f' [{facts_line}]' if facts_line else '') + ''.join(f' [{x}]' for x in extra) + (f' [{AUTO_LABEL}]' if auto else ''))

    heading = f'## Gate {gate}'
    lines = text.split('\n') if text else []
    idx = next((i for i, l in enumerate(lines) if l.strip() == heading), None)
    if idx is None:
        body = text.rstrip('\n')
        new = (body + '\n\n' if body else '') + f'{heading}\n\n{entry}\n'
    else:
        end = next((i for i in range(idx + 1, len(lines)) if lines[i].startswith('## ')), len(lines))
        section = '\n'.join(lines[idx:end]).rstrip('\n')
        glue = '\n' if gate != 'C' else '\n\n'      # one-line entries stay together; Gate C blocks are separated
        rest = '\n'.join(lines[end:])
        new = '\n'.join(lines[:idx]) + ('\n' if idx else '') + section + glue + entry + '\n' + ('\n' + rest.rstrip('\n') + '\n' if rest.strip() else '')
    approvals.write_text(new, encoding='utf-8')
    print(f'recorded Gate {gate} in {approvals}')
    print(entry)
    return []


def auto_gate(project, gate, flags, text, note):
    """kit gate <reel> auto --gate A|B. Off unless brand.json autopilot.gates is true. Runs the gate's own checks (record_gate, the same code as
    a recorded-by-hand gate, with no owner override from the command line) and records the gate labelled [AUTOPILOT] only when they all pass."""
    if gate == 'C':
        fail(TOOL, 'Gate C is never recorded by the autopilot: it is the one yes the owner gives to the final. Present it with  kit present <reel>  '
                   'and, when the owner says yes, record it with  kit gate <reel> record --gate C')
    cfg = autopilot_flags(project)
    if recorded(text, gate):
        print(f'Gate {gate} ({NAMES[gate]}) is already recorded in approvals.md')
        return
    if not cfg['gates']:
        probe = AutoFlags(project, grant=False)
        problems = record_gate(project, gate, probe, text, note, auto=True, dry=True)
        print(f'gate auto: Gate {gate} ({NAMES[gate]}) was not recorded: autopilot.gates is false in brand/brand.json.', file=sys.stderr)
        print('  the owner must switch it on (set "gates": true in the autopilot block of brand/brand.json); the kit never does that itself.', file=sys.stderr)
        print('  what is missing before the gate could be recorded:' if problems else '  all of this gate\'s checks pass right now; the switch is the only thing missing.', file=sys.stderr)
        for p in problems:
            print(f'  - {p}', file=sys.stderr)
        sys.exit(1)
    af = AutoFlags(project)
    problems = record_gate(project, gate, af, text, note or 'recorded by the autopilot (every check passed)', auto=True, dry=True)
    if problems:
        print(f'gate auto: Gate {gate} ({NAMES[gate]}) is not recorded; fix these, then run it again:', file=sys.stderr)
        for p in problems:
            print(f'  - {p}', file=sys.stderr)
        for r in dict.fromkeys(af.refused):
            print(f'  (autopilot) {r}', file=sys.stderr)
        sys.exit(1)
    record_gate(project, gate, AutoFlags(project), text, note or 'recorded by the autopilot (every check passed)', auto=True)


def main():
    flags = Flags()
    args = flags.positional()
    if len(args) < 2 or args[1] not in ('record', 'check', 'hash', 'auto'):
        print(__doc__)
        raise SystemExit(1)
    project, action = resolve_reel(args[0]), args[1]
    gate = str(flags.get('gate', 'C')).upper()
    if gate not in NAMES:
        fail(TOOL, '--gate must be A, B or C')
    note = flags.get('note')
    note = '' if note is True or note is None else str(note)
    if not project.is_dir():
        fail(TOOL, f'{project} is not a folder')
    approvals = project / 'approvals.md'
    text = approvals.read_text(encoding='utf-8') if approvals.exists() else ''

    if action == 'hash':
        video = newest_out(project)
        if not video:
            fail(TOOL, 'no out/*.mp4 yet: run  kit export <project>  first')
        print(sha256(video)[:12])
        return

    if action == 'check':
        if gate != 'C':
            fail(TOOL, 'check only applies to gate C (gates A and B do not hash anything)')
        found = re.findall(r'^- File: (.+?) \| sha256: ([0-9a-f]{12})', text, re.M)
        if not found:
            fail(TOOL, 'no Gate C record in approvals.md: run  gate.py <project> record --gate C  first')
        name, rec = found[-1]
        video = project / 'out' / name
        if not video.exists():
            print(f'CHANGED SINCE APPROVAL: {name} (recorded {rec}) is no longer in out/')
            sys.exit(1)
        now = sha256(video)[:12]
        if now != rec:
            print(f'CHANGED SINCE APPROVAL: {name} recorded {rec}, now {now}')
            sys.exit(1)
        covers = re.findall(r'^- Cover: (.+?) \| sha256: ([0-9a-f]{12})', text, re.M)
        block_start = text.rfind('- File: ')
        cover = next((c for c in reversed(covers) if text.rfind(f'- Cover: {c[0]} | sha256: {c[1]}') > block_start), None)
        if cover:
            cfile = project / 'out' / cover[0]
            cnow = sha256(cfile)[:12] if cfile.exists() else None
            if cnow != cover[1]:
                print(f'CHANGED SINCE APPROVAL: the cover {cover[0]} ' + (f'recorded {cover[1]}, now {cnow}' if cnow else 'is no longer in out/'))
                sys.exit(1)
            print(f'MATCH: {name} sha256 {now} and cover {cover[0]} sha256 {cover[1]} are the files that were approved')
            return
        print(f'MATCH: {name} sha256 {now} is the file that was approved')
        return                                  # check writes nothing: never fall through into the record step

    if action == 'auto':
        auto_gate(project, gate, flags, text, note)
        return
    record_gate(project, gate, flags, text, note)


if __name__ == '__main__':
    main()
