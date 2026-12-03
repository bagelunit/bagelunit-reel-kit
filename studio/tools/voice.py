#!/usr/bin/env python3
"""voice.py · script.txt in, the reel's voiceover and a clock for every word out.

  python3 tools/voice.py <project>                         speak the script with your saved voice
  python3 tools/voice.py <project> --voice <voice_id>      a different voice, this time only
  python3 tools/voice.py <project> --provider local        the free built-in voice (this computer's speech engine; no account, no credits)
  python3 tools/voice.py <project> --provider command      your own command (brand.json voice.command, see tools/localvoice.py)
  python3 tools/voice.py <project> --provider openai       OpenAI speech (word clock from Whisper)
  python3 tools/voice.py <project> --provider file --audio take.mp3    your own recording (word clock from Whisper)
  python3 tools/voice.py <project> --reuse                 re-cut the last take instead of paying for a new one
  python3 tools/voice.py <project> --before-gate-a "why"   the owner's override: pay for the voice before Gate A (a brand folder refuses otherwise)
  python3 tools/voice.py <project> --force                 pay for a new take even though the same one was already made
  tuning: --speed 1.05 (tempo once the pauses are cut)  --gap 0.28 (breath left where a long pause was)  --no-cut

Which provider: --provider, else brand.json / config voice.provider. "elevenlabs" (the default) and "auto" use ElevenLabs when a key is
saved, otherwise the built-in voice (macOS say, Windows SAPI, Linux piper or espeak-ng), a real voice that costs nothing; with
neither, this stops and says what to install. "local" and "command" are free of credits, so only "command" (it may call a paid
service) waits for Gate A in a brand folder. build/voice_source.json says which provider made the voice and how the words were timed.

Credit guard: before a paid call the script, provider, model, voice and settings are hashed and compared with
build/.markers/voice.json (tools/markers.py). The same request again prints "voice: reused (no credits spent)" and sends nothing.
If an earlier request timed out or broke after it was sent, it may have been billed: this run refuses to resend it until you
re-run with --force. Changing the script, voice, model or any setting is a new request and goes ahead.

Every mode reads what this writes:
  audio/vo.mp3           the finished voice: long pauses shortened, sped up, levelled to -14 LUFS
  build/words.json       [{"w": word, "s": start, "e": end}], seconds on the finished audio
  build/word_index.txt   "index  start  end  word", the list cue words are picked from
  build/voice_source.json  {"provider", "engine", "voice", "timings": "provider|whisper|estimated", "at"}: who spoke it
  vo_raw/                the untouched take and its alignment

Which voice and which defaults: tools/voicebank.py (saved in ~/.config/bagelunit-reels/config.json); reel.json "voice" overrides per reel.

Only the spoken lines are voiced: a note on its own line starting with #, // or [ is skipped.
Direction (tools/direction.py): *word* stress, {pause 0.3} / {beat}, {slow}..{/slow}, {fast}..{/fast}, {say "sound"}word{/say} and
the pronunciation maps are rendered for the provider; each pause is then set to its exact length and a {slow}/{fast} phrase the
engine could not pace is stretched, after the take. words.json still lists the written words. A script with no markup is sent
exactly as before. Check a script first:  python3 tools/direction.py <project> --check
"""
import base64, io, json, re, shutil, subprocess, sys, time, urllib.error, urllib.request
from pathlib import Path

from kitcore import (resolve_reel, Flags, CJK_CHAR, api_key, fail, ffmpeg, gate_a_problem, key_ready, media_length, saved_settings, reel_settings,
                     tidy_word, voice_settings, whisper_words, write_words, brand_root, brand_voice)
from markers import Markers, MaybeBilled, digest, file_sha
import localvoice
import direction

TOOL = 'voice'
LONG_PAUSE = 0.45                 # a pause longer than this is shortened to --gap
FALLBACK_MODEL = 'eleven_multilingual_v2'
FORMATS = ['mp3_44100_192', 'mp3_44100_128']    # Free/Starter plans refuse 192 kbps with HTTP 403; then 128 is used


def words_from_letters(chars, starts, ends):
    """ElevenLabs gives one time per character; join them into [word, start, end]. Whitespace ends a word, every CJK character
    is a word of its own (those scripts have no spaces), and stray punctuation is glued onto the word before it."""
    out, current = [], None
    for ch, a, b in zip(chars, starts, ends):
        cjk = bool(CJK_CHAR.match(ch))
        if ch.isspace() or cjk:
            if current:
                out.append(current)
                current = None
            if cjk:
                out.append([ch, a, b])
        elif current:
            current[0] += ch
            current[2] = b
        else:
            current = [ch, a, b]
    if current:
        out.append(current)
    glued = []
    for item in out:
        if glued and re.fullmatch(r'[^\w]+', item[0]):
            glued[-1] = [glued[-1][0] + item[0], glued[-1][1], item[2]]
        else:
            glued.append(item)
    return glued


def post_json(url, payload, headers):
    req = urllib.request.Request(url, data=json.dumps(payload).encode(), headers={**headers, 'Content-Type': 'application/json'})
    return urllib.request.urlopen(req, timeout=300)


def elevenlabs(text, opts, take, plan=None, post=None):
    """plan: a directed script (tools/direction.py); the text is then its rendering for opts["model"], re-rendered if the
    fallback model is used, and the words returned are the written words. post: the request function (tests pass a fake)."""
    voice_id = opts.get('voice_id') or fail(TOOL, 'no voice picked yet. Run  python3 tools/voicebank.py search "warm male narrator"  then  voicebank.py use <voice_id>')
    payload = {'text': text, 'voice_settings': {'stability': opts['stability'], 'similarity_boost': opts['similarity'], 'style': opts['style'], 'use_speaker_boost': True}}
    if opts.get('language'):
        payload['language_code'] = opts['language']
    key = {'xi-api-key': api_key('elevenlabs', TOOL)}
    post = post or post_json
    sent = {}

    def attempt(model):
        """One model, trying the better audio format first; returns (reply, None) or (None, (code, body))."""
        body = dict(payload)
        if plan is not None:
            sent['r'] = direction.render(plan, direction.target_of('elevenlabs', {'model': model}), opts)
            body['text'] = sent['r']['text']
        for fmt in FORMATS:
            url = f'https://api.elevenlabs.io/v1/text-to-speech/{voice_id}/with-timestamps?output_format={fmt}'
            try:
                return json.load(post(url, {**body, 'model_id': model}, key)), None
            except urllib.error.HTTPError as err:
                body = err.read().decode()[:400]
                plan_limit = err.code == 403 and ('output_format' in body or 'subscription_required' in body)
                if plan_limit and fmt != FORMATS[-1]:
                    continue
                return None, (err.code, body)
        return None, (0, 'no format accepted')

    reply, problem = attempt(opts['model'])
    if problem:
        code, body = problem
        if code in (400, 422) and 'model' in body.lower() and opts['model'] != FALLBACK_MODEL:
            print(f'{opts["model"]} is not on this account; voicing with {FALLBACK_MODEL} instead')
            reply, problem = attempt(FALLBACK_MODEL)
            if problem:
                if problem[0] >= 500 or problem[0] == 408:
                    raise MaybeBilled(f'ElevenLabs answered HTTP {problem[0]}: {problem[1]}')
                fail(TOOL, f'ElevenLabs answered HTTP {problem[0]}: {problem[1]}')
        elif code == 401:
            fail(TOOL, 'ElevenLabs refused the key, or the account is out of credits: ' + body)
        elif code >= 500 or code == 408:
            raise MaybeBilled(f'ElevenLabs answered HTTP {code}: {body}')
        else:
            fail(TOOL, f'ElevenLabs answered HTTP {code}: {body}')
    take.write_bytes(base64.b64decode(reply['audio_base64']))
    timing = reply.get('normalized_alignment') or reply['alignment']
    (take.parent / 'align.json').write_text(json.dumps(timing))
    if plan is None:
        return words_from_letters(timing['characters'], timing['character_start_times_seconds'], timing['character_end_times_seconds'])
    heard = words_from_letters(*direction.strip_tags(timing['characters'], timing['character_start_times_seconds'], timing['character_end_times_seconds']))
    words, share = direction.align_heard(plan, sent['r'], heard, media_length(take))
    SOURCE['direction_render'] = sent['r']
    return words


def openai(text, opts, take, plan=None, rendered=None, post=None):
    """plan + rendered: a directed script; Whisper's words are then matched back to the written words."""
    payload = {'model': opts.get('openai_model', 'gpt-4o-mini-tts'), 'voice': opts.get('openai_voice', 'ash'), 'input': text, 'format': 'mp3'}
    if opts.get('instructions'):
        payload['instructions'] = opts['instructions']
    try:
        take.write_bytes((post or post_json)('https://api.openai.com/v1/audio/speech', payload, {'Authorization': 'Bearer ' + api_key('openai', TOOL)}).read())
    except urllib.error.HTTPError as err:
        if err.code >= 500 or err.code == 408:
            raise MaybeBilled(f'OpenAI answered HTTP {err.code}: {err.read().decode()[:400]}')
        fail(TOOL, f'OpenAI answered HTTP {err.code}: {err.read().decode()[:400]}')
    if plan is None:
        return whisper_words(take, opts)
    return direction.align_heard(plan, rendered, whisper_words(take, opts), media_length(take))[0]


def silences(take, least=LONG_PAUSE):
    """(start, end) of every stretch quieter than -35 dB lasting over `least` seconds, from ffmpeg's silencedetect."""
    log = subprocess.run(['ffmpeg', '-hide_banner', '-i', str(take), '-af', f'silencedetect=n=-35dB:d={least}', '-f', 'null', '-'],
                         capture_output=True, text=True).stderr
    return list(zip(map(float, re.findall(r'silence_start: ([\d.]+)', log)), map(float, re.findall(r'silence_end: ([\d.]+)', log))))


class Cut:
    """The parts of the raw take that survive (each long pause loses its middle, a `gap`-long breath stays), and the
    mapping from raw-take seconds to seconds on the finished, sped-up voice.
    holds / stretch come from a directed script (tools/direction.py): holds = [[word index, seconds]], the pause after that
    word becomes exactly that long on the finished voice (trimmed, or padded with silence); stretch = [[first, last, factor]],
    those words are played at tempo speed x factor. With neither, nothing changes from before."""

    def __init__(self, take, words, gap, cut, speed, holds=(), stretch=()):
        start, end = max(0.0, words[0][1] - 0.06), min(media_length(take), words[-1][2] + 0.3)
        self.speed, self.spans, edge = speed, [], start
        self.items, self.held, self.shortened, self.anchors = None, 0, 0, []
        if holds or stretch:
            self._directed(take, words, gap, cut, speed, holds, stretch, start, end)
            return
        for q0, q1 in (silences(take) if cut else []):
            if q0 < edge or q1 <= edge or q1 - q0 <= LONG_PAUSE:
                continue
            mid = (q0 + q1) / 2
            self.spans.append((edge, mid - gap / 2))
            edge = mid + gap / 2
        self.spans.append((edge, end))

    def _directed(self, take, words, gap, cut, speed, holds, stretch, start, end):
        """The timeline as items: ["audio", a, b, tempo] (raw seconds a..b played at tempo) and ["silence", seconds] (on the
        finished clock). Edits are (x0, x1, insert): the raw x0..x1 is removed and `insert` seconds of silence put there."""
        bound = lambda i: (words[i][2] + words[i + 1][1]) / 2
        windows = [((bound(a - 1) if a > 0 else start), (bound(b) if b + 1 < len(words) else end), f) for a, b, f in stretch]
        factor_at = lambda x: next((f for s, e, f in windows if s <= x < e), 1.0)
        quiet = silences(take, 0.1) if holds else []
        edits, zones = [], []
        for i, secs in holds:
            if i + 1 >= len(words):
                continue
            a, b = words[i][2], words[i + 1][1]
            if b < a:
                a = b = (a + b) / 2
            mid = (a + b) / 2
            near = [q for q in quiet if q[1] >= mid - 0.35 and q[0] <= mid + 0.35]
            if near:                                         # the real silence there is more exact than a word clock
                a, b = min(near, key=lambda q: (max(0.0, q[0] - mid, mid - q[1]), q[0] - q[1]))
                self.anchors.append((i, a, b))
            tempo = speed * factor_at((a + b) / 2)
            natural, want, c = b - a, secs * tempo, (a + b) / 2
            if natural >= want:
                edits.append((c - (natural - want) / 2, c + (natural - want) / 2, 0.0))
            else:
                edits.append((c, c, (want - natural) / tempo))
            zones.append((a - 0.05, b + 0.05))
            self.held += 1
        for q0, q1 in (silences(take) if cut else []):
            if q1 - q0 <= LONG_PAUSE or any(q1 > z0 and q0 < z1 for z0, z1 in zones):
                continue
            mid = (q0 + q1) / 2
            edits.append((mid - gap / 2, mid + gap / 2, -1.0))  # the same cut as a take with no direction (-1: counted)
        items, edge = [], start
        for x0, x1, ins in sorted(edits):
            if x0 < edge or x0 >= end:
                continue
            self.shortened += ins < 0
            items.append(['audio', edge, x0])
            if ins > 0:
                items.append(['silence', ins])
            edge = x1
        items.append(['audio', edge, end])
        marks = sorted({x for s, e, f in windows for x in (s, e)})
        self.items = []
        for it in items:
            if it[0] == 'silence':
                self.items.append(it)
                continue
            pts = [it[1]] + [x for x in marks if it[1] < x < it[2]] + [it[2]]
            for x0, x1 in zip(pts, pts[1:]):
                if x1 - x0 > 0.002:
                    self.items.append(['audio', x0, x1, speed * factor_at((x0 + x1) / 2)])
        self.spans = [(it[1], it[2]) for it in self.items if it[0] == 'audio']

    def retime(self, words):
        """The words with their raw times fitted around each directed pause: a word clock (Whisper's most of all) often runs
        a word into the silence, and an estimated clock puts it a little early or late; the silence found in the audio is
        exact (a voice is quiet only between words), so the word before it ends where it starts and the word after it starts
        where it ends. Each run of words between two such pauses is scaled into that room, keeping its shape."""
        out = [list(w) for w in words]
        anchors = sorted(self.anchors)
        bounds = [(-1, None, None)] + anchors + [(len(out) - 1, None, None)]
        for (i0, _, lo), (i1, hi, _) in zip(bounds, bounds[1:]):
            seg = out[i0 + 1:i1 + 1]
            if not seg:
                continue
            s0, e0 = seg[0][1], seg[-1][2]
            s1 = lo if lo is not None and (s0 < lo or s0 - lo < 0.5) else s0
            e1 = hi if hi is not None and (e0 > hi or hi - e0 < 0.5) else e0
            if (s1, e1) == (s0, e0) or e1 - s1 < 0.02 * len(seg) or e0 <= s0:
                continue
            k = (e1 - s1) / (e0 - s0)
            for w in seg:
                w[1], w[2] = s1 + (w[1] - s0) * k, s1 + (w[2] - s0) * k
        return out

    def final_time(self, x):
        if self.items is not None:
            acc = 0.0
            for it in self.items:
                if it[0] == 'silence':
                    acc += it[1]
                    continue
                if x <= it[2]:
                    return acc + max(0.0, x - it[1]) / it[3]
                acc += (it[2] - it[1]) / it[3]
            return acc
        kept = 0.0
        for a, b in self.spans:
            if x <= b:
                return (kept + max(0.0, x - a)) / self.speed
            kept += b - a
        return kept / self.speed

    def filter_graph(self):
        if self.items is not None:
            one = all(abs(it[3] - self.speed) < 1e-9 for it in self.items if it[0] == 'audio')   # one tempo: applied once, after
            fmt = 'aformat=sample_fmts=fltp:sample_rates=44100:channel_layouts=mono'
            parts = ''
            for n, it in enumerate(self.items):
                if it[0] == 'audio':
                    tempo = '' if one or abs(it[3] - 1.0) < 1e-9 else f',atempo={it[3]:.6f}'
                    parts += f'[0:a]atrim={it[1]:.4f}:{it[2]:.4f},asetpts=PTS-STARTPTS,{fmt}{tempo}[p{n}];'
                else:
                    parts += f'aevalsrc=0:c=mono:s=44100:d={it[1] * (self.speed if one else 1.0):.4f},{fmt}[p{n}];'
            joins = ''.join(f'[p{n}]' for n in range(len(self.items)))
            after = f'atempo={self.speed},' if one else ''
            return f'{parts}{joins}concat=n={len(self.items)}:v=0:a=1,{after}loudnorm=I=-14:TP=-1.5:LRA=11,aresample=44100[out]'
        pieces = ''.join(f'[0:a]atrim={a:.4f}:{b:.4f},asetpts=PTS-STARTPTS[p{n}];' for n, (a, b) in enumerate(self.spans))
        joins = ''.join(f'[p{n}]' for n in range(len(self.spans)))
        return f'{pieces}{joins}concat=n={len(self.spans)}:v=0:a=1,atempo={self.speed},loudnorm=I=-14:TP=-1.5:LRA=11,aresample=44100[out]'


def gate_guard(project, flags):
    """In a brand folder a paid voice waits for Gate A (and for the words that were approved)."""
    why = gate_a_problem(project)
    skip = flags.get('before-gate-a')
    if skip is True:
        fail(TOOL, '--before-gate-a needs a reason in quotes')
    if why and not skip:
        fail(TOOL, why + ' (Only the owner goes ahead anyway, with  --before-gate-a "reason".)')
    if why and skip:
        # The override pays for a voice before Gate A, but never for a script that has not reached the bar: a voice at 86 is the start of
        # every later problem (a cold read, timings, cuts and review fingerprints all break at the first edit after it). To pay anyway the
        # owner says so a second time, with  --below-bar "reason".
        weak = below_bar_problem(project)
        if weak and not flags.get('below-bar'):
            fail(TOOL, weak + ' Fix the script first (kit fix <reel> status). Only the owner pays for a voice below the bar, with  --before-gate-a "reason" --below-bar "reason".')
        if weak:
            print(f'voice: paying below the bar, owner override: {flags.get("below-bar")}', file=sys.stderr)
        print(f'voice: paying before Gate A, owner override: {skip}', file=sys.stderr)


def below_bar_problem(project):
    """'' when the recorded script score is for THIS script and passes; else a sentence saying why not."""
    try:
        sc = json.loads((Path(project) / 'build' / 'script-score.json').read_text(encoding='utf-8'))
    except (OSError, ValueError):
        return 'There is no script score for this script yet (kit score <reel>).'
    try:
        from score import text_hash
        cur = text_hash((Path(project) / 'script.txt').read_text(encoding='utf-8'))
    except Exception:
        cur = ''
    if sc.get('script') and cur and sc['script'] != cur:
        return 'The script score on file is for other words (kit score <reel>).'
    return '' if sc.get('result') == 'PASS' else f'The script has not reached the bar ({sc.get("result", "no result")}).'


SOURCE = {}          # what the last record() learned about who spoke (voice_source.json)


def script_plan(project, flags):
    """(script path, the parsed script with its direction) or (path, None) when there is no script."""
    script = Path(flags.get('script') or project / 'script.txt')
    if not script.exists():
        return script, None
    return script, direction.parse(script.read_text(encoding='utf-8'), direction.pronounce_map(project))


def record(project, flags, opts, provider, take, saved, plan=None):
    """The raw take's words as [word, start, end]: from your file, the saved last take (--reuse) or a new synthesis."""
    if provider == 'file':
        shutil.copy(Path(flags.get('audio') or fail(TOOL, '--provider file needs --audio <your recording>')), take)
        return whisper_words(take, opts)
    if flags.on('reuse') and take.exists() and saved.exists():
        return json.loads(saved.read_text(encoding='utf-8'))
    script = Path(flags.get('script') or project / 'script.txt')
    if not script.exists() or plan is None:
        fail(TOOL, f'no script found at {script}')
    # the spoken lines only (a note line is never voiced); a script with no markup is this text, as before
    text = direction.plain_text(script.read_text(encoding='utf-8'))
    directed = plan.directed and bool(plan.words)
    if provider in ('local', 'command'):
        # free of credits: nothing is marked or logged as spent. A command may call a paid service, so it waits for Gate A.
        if provider == 'command':
            gate_guard(project, flags)
        words, info = localvoice.speak(text, opts, take, provider, flags.on('force'), brand_root(project) or project, plan if directed else None)
        SOURCE.update(info)
        return words
    speak = {'elevenlabs': elevenlabs, 'openai': openai}.get(provider) or fail(TOOL, f'unknown provider "{provider}" (elevenlabs, local, command, openai or file)')
    rendered = direction.render(plan, direction.target_of(provider, opts), opts) if directed else None
    if rendered:
        # the credit guard hashes what is sent: a direction change is a new take, on purpose (the Gate A fingerprint is not touched)
        text = rendered['text']
        if rendered['instructions']:
            opts = {**opts, 'instructions': rendered['instructions']}
        SOURCE['direction_render'] = rendered

    # credit guard: the same request again costs nothing; an unconfirmed one is not resent without --force
    keys = ('model', 'voice_id', 'stability', 'similarity', 'style', 'language', 'openai_model', 'openai_voice', 'instructions')
    # what is paid for is the take: the words and the voice settings. The tempo and the pause length are applied to the take
    # afterwards (main), so changing them re-cuts the saved take for free instead of paying for the same words again.
    request = {'text': text, 'provider': provider, **{k: opts.get(k) for k in keys}}
    outputs = [take, saved] + ([take.parent / 'align.json'] if provider == 'elevenlabs' else [])
    marks, h = Markers(project, TOOL), digest(request)
    state = marks.state('voice', h, flags.on('force'))
    if state == 'run' and not flags.on('force'):
        # a take recorded before this change carries a fingerprint that also held the tempo and the pause length; at the same
        # settings it is the same take, so it is reused and its record moved to the new fingerprint (never paid for twice)
        legacy = digest({**request, 'speed': float(flags.get('speed', opts['speed'])), 'gap': float(flags.get('gap', opts['gap']))})
        if marks.state('voice', legacy) == 'reuse':
            marks.done('voice', h, outputs)
            state = 'reuse'
    if state == 'reuse':
        marks.reused()
        return json.loads(saved.read_text(encoding='utf-8'))
    if state == 'blocked':
        marks.blocked('voice')
    gate_guard(project, flags)
    if not rendered:
        call = lambda: speak(text, opts, take)
    elif provider == 'elevenlabs':
        call = lambda: elevenlabs(text, opts, take, plan)
    else:
        call = lambda: openai(text, opts, take, plan, rendered)
    words = marks.paid('voice', h, call, 'voice')
    saved.write_text(json.dumps(words))
    marks.done('voice', h, outputs)
    log_spend(project, provider, opts, text)
    return words


def log_spend(project, provider, opts, text):
    """One line per paid voice call in build/voice-log.jsonl, so the brand's dashboard can show what each reel cost."""
    try:
        entry = {'at': time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime()), 'provider': provider, 'chars': len(text),
                 'model': opts.get('model') if provider == 'elevenlabs' else opts.get('openai_model')}
        with open(project / 'build' / 'voice-log.jsonl', 'a', encoding='utf-8') as f:
            f.write(json.dumps(entry) + '\n')
    except OSError:
        pass                                                   # a missing log never stops the voice step


def direct_cut(plan, provider, opts, engine, words):
    """(holds, stretch) for the cutter from a directed script, and the "direction" note in build/voice_source.json (what was
    applied, what was dropped). ([], []) for a script with no markup, which is cut exactly as before."""
    if plan is None or not plan.directed or not plan.words:
        return [], []
    if provider == 'file':
        SOURCE['direction'] = {'target': 'file', 'applied': [], 'ignored': ['all of it: your own recording is used as it was spoken']}
        return [], []
    r = SOURCE.get('direction_render') or direction.render(plan, direction.target_of(provider, opts, SOURCE.get('engine') or engine), opts)
    SOURCE['direction'] = {'target': r['target'], 'applied': r['applied'], 'ignored': list(r['ignored'])}
    if len(words) != len(plan.words):
        print('voice: the saved take is of an older script.txt (the words differ), so the pauses and pace of the direction are not applied. '
              'Voice it again to apply them.', file=sys.stderr)
        SOURCE['direction']['ignored'].append('pauses and pace: the take is of an older script')
        return [], []
    return r['holds'], r['stretch']


def explicit_speed(project):
    """Was a tempo chosen on purpose (saved config, brand.json or reel.json)? The built-in voice is not sped up unless it was."""
    return any('speed' in (d or {}) for d in (saved_settings().get('voice'), brand_voice(project), reel_settings(project).get('voice')))


def write_source(project, provider, info):
    """build/voice_source.json: who spoke audio/vo.mp3. A built-in or command voice is a real voice (not the stand-in tone of
    kit scene stand-in, which leaves build/voice-stand-in.json instead); "timings" says how the word clock was made."""
    old = {}
    try:
        old = json.loads((project / 'build' / 'voice_source.json').read_text(encoding='utf-8'))
    except (OSError, ValueError):
        pass
    info = dict(info or {})
    said = info.pop('direction', None)
    if not info and old.get('provider') == provider:
        info = {k: old[k] for k in ('engine', 'voice', 'timings') if k in old}           # a re-cut of the same take (--reuse)
    if said:
        info['direction'] = said                                                         # only a directed script has this key
    entry = {'provider': provider, **{k: v for k, v in (info or {}).items() if k != 'provider'}}
    entry.setdefault('timings', 'whisper' if provider in ('openai', 'file') else 'provider')
    entry['at'] = time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime())
    entry['vo_sha256'] = file_sha(project / 'audio' / 'vo.mp3')
    (project / 'build' / 'voice_source.json').write_text(json.dumps(entry, indent=1), encoding='utf-8')
    return entry


def main():
    flags = Flags()
    names = flags.positional()
    if not names:
        print(__doc__)
        raise SystemExit(1)
    project = resolve_reel(names[0])
    opts = voice_settings(project)
    if flags.get('voice'):
        if localvoice.choose_provider(opts, flags.get('provider'), True, True)[0] in ('local', 'command'):
            print('voice: --voice is an ElevenLabs voice id and is ignored by the built-in voice (set voice.local_voice instead)', file=sys.stderr)
        else:
            opts['voice_id'] = flags.get('voice')
    engine, why = localvoice.find_engine(opts)
    provider, note = localvoice.choose_provider(opts, flags.get('provider'), key_ready('elevenlabs'), bool(engine))
    if provider == 'standin':
        fail(TOOL, 'a reel needs a paid voice tool (owner rule): connect an ElevenLabs key (SETUP.md section 3), or set voice.provider "openai" or "command" with your own paid text-to-speech. The free built-in voice is not used for reels. '
                   'For a silent preview only: kit scene <reel> stand-in (a tone, never for posting).')
    if note:
        print(note, file=sys.stderr)
    own = provider in ('local', 'command')
    if own and flags.get('speed') is None and not explicit_speed(project):
        opts['speed'] = 1.0                                     # the built-in voice is already brisk: no extra x1.15
    speed, gap = float(flags.get('speed', opts['speed'])), float(flags.get('gap', opts['gap']))
    for sub in ('vo_raw', 'audio', 'build'):
        (project / sub).mkdir(exist_ok=True)
    take, saved = project / 'vo_raw' / 'raw.mp3', project / 'vo_raw' / 'words_raw.json'

    SOURCE.clear()
    script, plan = script_plan(project, flags)
    words = record(project, flags, opts, provider, take, saved, plan)
    saved.write_text(json.dumps(words))
    holds, stretch = direct_cut(plan, provider, opts, engine, words)
    cut = Cut(take, words, gap, not flags.on('no-cut'), speed, holds, stretch)
    final = project / 'audio' / 'vo.mp3'
    ffmpeg(['-i', str(take), '-filter_complex', cut.filter_graph(), '-map', '[out]', '-ac', '1', '-b:a', '192k', str(final)], TOOL)
    timed = [{'w': tidy_word(w), 's': round(cut.final_time(a), 3), 'e': round(cut.final_time(b), 3)}
             for w, a, b in (cut.retime(words) if cut.anchors else words) if tidy_word(w)]
    write_words(project, timed)
    (project / 'build' / 'voice-stand-in.json').unlink(missing_ok=True)      # a real voice replaces a stand-in tone
    SOURCE.pop('direction_render', None)
    source = write_source(project, provider, dict(SOURCE))
    shortened = f'{len(cut.spans) - 1} pauses shortened' if cut.items is None else \
        f'{cut.shortened} pauses shortened, {cut.held} set by direction' + (f', {len(stretch)} paced' if stretch else '')
    print(f'voice: audio/vo.mp3 {media_length(final):.2f} s (take {media_length(take):.2f} s, {shortened}, '
          f'tempo x{speed}) · {len(timed)} words → build/words.json + build/word_index.txt')
    if provider == 'local':
        print(localvoice.NOTE, file=sys.stderr)
    elif provider == 'command':
        print('voice: voiced by your own command (voice.command).', file=sys.stderr)
    if own and source.get('timings') == 'estimated':
        print('voice: estimated timings (Whisper is not installed or not used), so captions and cuts may drift a little. Install it for exact word timings: '
              'brew install whisper-cpp (and put a ggml model in ~/.config/bagelunit-reels/ggml-base.bin), or pip3 install faster-whisper.', file=sys.stderr)


if __name__ == '__main__':
    main()
