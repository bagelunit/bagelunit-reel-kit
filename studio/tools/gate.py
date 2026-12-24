#!/usr/bin/env python3
"""Approval gates: record what was approved, and prove later that the file is still that file.

  python3 tools/gate.py <project> record [--gate A|B|C] [--note "text"] [--skip-facts "reason"] [--skip-qa "reason"]
                                         [--skip-order "reason"] [--skip-plan "reason"]
  python3 tools/gate.py <project> check  [--gate C]
  python3 tools/gate.py <project> auto --gate A|B|C (autopilot, on by default in a new brand folder: see below)
  python3 tools/gate.py <project> hash      prints the first 12 hex characters of the SHA-256 of the newest out/*.mp4
                                            (kit gate <reel> hash)

<project> is a reel folder (reels/<slug>); the log is its approvals.md. Default gate: C. The gates go in order, in a brand
folder and for the engine on its own alike: Gate A (script), then Gate B (visual plan), then Gate C (final video).
There is no score anywhere: the kit does not grade a reel. The person watches it and decides (Gate C).
  record, gate A   appends one dated line under "## Gate A". Needs a current fact check PASS (tools/facts.py, scope script: the
                   script and facts.md unchanged since it was recorded).
  record, gate B   appends one dated line under "## Gate B". Needs Gate A recorded first, and a visual plan that passed  kit plan check  as it is now with
                   an animatic drawn from it (kit animatic); only the owner skips that, with --skip-plan "reason".
  record, gate C   needs Gates A and B recorded; a current fact check PASS (scope final: script, caption and facts.md unchanged) and
                   a build/qa.json (kit qa) whose result is PASS, with no FAIL check (SKIPPED checks are fine), written for the
                   very file approved (its "sha256" equals the newest out/*.mp4). Then it hashes the newest out/*.mp4
                   and appends a dated block under "## Gate C" holding the file name, the first 12 hex characters of the hash,
                   the cover (out/cover.jpg) with its hash when there is one, the QA result and the fact check.
                   Earlier text is never rewritten. By hand this is the person's yes; with autopilot.final on, the autopilot
                   records it when every check passes (nobody has watched the video then).
  check, gate C    hashes the approved mp4 (and the cover, if one was approved) again and compares them with the latest record:
                   MATCH, or CHANGED SINCE APPROVAL (exit code 1). Nothing is written.
Every refusal lists everything that is missing at once. Only the owner overrides a requirement, each with a reason in quotes
that is written into the record:
  --skip-facts "reason"          FACTS NOT RE-CHECKED: reason            (gates A and C)
  --skip-order "reason"          GATE ORDER SKIPPED: reason              (gates B and C: an earlier gate is not recorded)
  --skip-plan "reason"           VISUAL PLAN NOT CHECKED: reason         (gate B: no checked visual-plan.json and animatic)
  --skip-qa "reason"             QA NOT PASSED: reason                   (gate C: qa.json missing, failing or for another file)
Gate C also refuses when  kit licensed check <reel>  fails (an asset the reel uses is not recorded in brand/licensed/assets.json, its file is
missing or changed). That one has no override. The licensed assets the reel uses (title, artist, source, plan, credit) are written into the
Gate C block as "- Licensed asset:" lines (or "- Licensed assets: none used").
Autopilot (kit gate <reel> auto --gate A|B|C): on in a new brand folder. brand.json autopilot.gates true covers Gates A and B; autopilot.final true
covers Gate C (the owner sets either to false to approve by hand). With the switch off, it records nothing, lists exactly what is missing and says the
owner must switch it on (exit 1). With it on, it runs the gate's own checks (the same code as record, with no --skip flag taken from the command line)
and records the gate only when every check passes, labelled [AUTOPILOT]. It never overrides anything: facts, licensed assets (rights), spend ceilings,
the gate order, the visual plan and qa are all checked. Posting is a separate switch (autopilot.post, publisher/scripts/schedule.mjs).
No network, no keys.
"""
import json, re, shutil, subprocess, sys
from datetime import datetime
from pathlib import Path

import kitcore
from kitcore import resolve_reel, Flags, fail, read_json, spoken_hash, file_sha256, newest_out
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


AUTO_LABEL = 'AUTOPILOT'                     # shown as [AUTOPILOT] in approvals.md
def autopilot_flags(project):
    """brand.json autopilot.gates (A and B) and autopilot.final (C), True only when the file says exactly true. No brand folder = false."""
    root = kitcore.brand_root(project)
    data = read_json(root / 'brand' / 'brand.json', {}) if root else {}
    ap = (data or {}).get('autopilot') if isinstance(data, dict) else None
    ap = ap if isinstance(ap, dict) else {}
    return {'gates': ap.get('gates') is True, 'final': ap.get('final') is True}


class AutoFlags(Flags):
    """The flags of  gate auto : every --skip-* flag is ignored. The autopilot never takes an owner override, from the command line or
    from anywhere else: it records a gate only when the gate's own checks pass."""
    def __init__(self, project, grant=True, argv=None):
        super().__init__(argv or [])
        self.project, self.refused = project, []

    def get(self, name, fallback=None):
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
        h = spoken_hash(project / 'script.txt')
        if h:
            extra.append(f'script {h}')
    qa_text = ''
    if gate == 'C':
        digest = sha256(video)[:12]
        qa_bad, qa_text = qa_problem(project, video)
        if qa_bad:
            line = override(flags, 'skip-qa', 'QA NOT PASSED', problems,
                            f'{qa_bad}. Run  kit qa <reel>  on the final file (after the real-sound step) until it prints QA: PASS. '
                            f'Only the owner skips this, with  --skip-qa "reason"')
            if line:
                qa_text = f'{qa_text} | {line} ({qa_bad})'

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
        lines += [f'- QA: {qa_text}', f'- {facts_line}']
        lines += [f'- Licensed asset: {c}' for c in credits] or ['- Licensed assets: none used']
        lines += [f'- Generated-label check SKIPPED: {w}' for w in lic_warn]
        lines += [f'- {x}' for x in extra]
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
    """kit gate <reel> auto --gate A|B|C. Off unless brand.json autopilot.gates (A, B) or autopilot.final (C) is true. Runs the gate's own checks (record_gate, the same code as
    a recorded-by-hand gate, with no owner override from the command line) and records the gate labelled [AUTOPILOT] only when they all pass."""
    key = 'final' if gate == 'C' else 'gates'
    cfg = autopilot_flags(project)
    if recorded(text, gate):
        # A Gate A whose words changed since (its "[script <fingerprint>]" no longer matches script.txt) is recorded again:
        # voice.py asks for exactly that (kitcore.gate_a_problem), so the autopilot must not stop at the stale line.
        stale = False
        if gate == 'C':                          # a video rebuilt after its Gate C is checked and recorded again
            video = newest_out(project)
            found = re.findall(r'^- File: (.+?) \| sha256: ([0-9a-f]{12})', text, re.M)
            stale = bool(video and found and found[-1] != (video.name, sha256(video)[:12]))
        if gate == 'A':
            lines = re.findall(r'^.*Gate A \(script\) approved.*$', text, re.M)
            m = re.search(r'\[script ([0-9a-f]{12})\]', lines[-1]) if lines else None
            stale = bool(m and m.group(1) != spoken_hash(project / 'script.txt'))
        if not stale:
            print(f'Gate {gate} ({NAMES[gate]}) is already recorded in approvals.md')
            return
        print('Gate C (final video): the file changed since the last Gate C; checking and recording it again' if gate == 'C'
              else 'Gate A (script): the words changed since the last Gate A; recording it again for the new words')
    if not cfg[key]:
        probe = AutoFlags(project, grant=False)
        problems = record_gate(project, gate, probe, text, note, auto=True, dry=True)
        print(f'gate auto: Gate {gate} ({NAMES[gate]}) was not recorded: autopilot.{key} is false in brand/brand.json.', file=sys.stderr)
        print(f'  the owner must switch it on (set "{key}": true in the autopilot block of brand/brand.json, or run  node scripts/full-auto.mjs on).', file=sys.stderr)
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
