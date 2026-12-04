#!/usr/bin/env node
// Checks voice direction (studio/tools/direction.py and its use in voice.py / localvoice.py) with NO network and NO paid call:
//   1. the parser and renderers, through python: clean text and words, clamps, problems, golden text for every voice,
//      the Gate A fingerprint on clean words (the same as kitcore's for a script with no markup)
//   2. voice.py end to end with a FAKE ElevenLabs / OpenAI (the request function is replaced; needs ffmpeg): a script with no
//      markup sends exactly the old request and credit-guard hash; a directed one sends the rendered text, gets a new hash,
//      and words.json holds the written words with each pause exactly as long as written
//   3. the built-in voice with fake `say` / `espeak-ng` programs and a user command with {direction_file} (needs ffmpeg)
//   4. direction.py on the command line (--check, --json)
// A real run with this computer's own `say` (never in CI):  REAL_LOCAL_VOICE=1 node setup/test-direction.mjs
// Run in CI: node setup/test-direction.mjs   (KEEP=1 keeps the temporary folder for a look)
process.env.BAGELUNIT_ALLOW_FREE_VOICE = '1';   // these tests exercise the free voice itself
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const kit = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tools = path.join(kit, 'studio', 'tools');
const WIN = process.platform === 'win32';
const PY = WIN ? 'python' : 'python3';
const tmp = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'direction-test-')));
const home = path.join(tmp, 'home');
fs.mkdirSync(path.join(home, '.config', 'bagelunit-reels'), { recursive: true });
const baseEnv = { ...process.env, HOME: home, USERPROFILE: home, BAGELUNIT_VOICE_TIMINGS: 'estimated' };
delete baseEnv.ELEVENLABS_API_KEY;
delete baseEnv.OPENAI_API_KEY;
const out = (r) => `${r.stdout || ''}${r.stderr || ''}`;
const W = (f, body) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, typeof body === 'string' ? body : JSON.stringify(body, null, 1)); };
const readJSON = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const has = (cmd) => spawnSync(cmd, ['-version'], { encoding: 'utf8' }).status === 0;
let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };
const eq = (a, b, msg) => { assert.deepEqual(a, b, msg); checks++; };
const near = (a, b, tol, msg) => ok(Math.abs(a - b) <= tol, `${msg} (${a} vs ${b}, tolerance ${tol})`);
const py = (code, env = baseEnv) => {
  const f = path.join(tmp, `probe-${checks}-${Math.random().toString(36).slice(2)}.py`);
  W(f, `import json, sys\nsys.path.insert(0, ${JSON.stringify(tools)})\n${code}`);
  const r = spawnSync(PY, [f], { encoding: 'utf8', env });
  if (r.status !== 0) { console.error(out(r)); process.exit(1); }
  return JSON.parse(r.stdout);
};

const GOLD = 'Most people *never* check this. {pause 0.4} Here is the fix.\n{slow}Comment the word SAVE{/slow} and I send it.\nMade by {say "Bagel Unit"}BagelUnit{/say}, it is *free*, {beat} really.\n';
const PLAIN = 'Most people never check this. Here is the fix. Comment the word SAVE and I send it. Made by BagelUnit, it is free, really.';

/* ── 1. parser and renderers ─────────────────────────────────────────────────────────────────────────────────────────── */
W(path.join(tmp, 'gold.txt'), GOLD);
W(path.join(tmp, 'gold-clean.txt'), PLAIN + '\n');
const R = py(String.raw`
import re, direction as D, localvoice as L, kitcore as K
r = {}
gold = open(${JSON.stringify(path.join(tmp, 'gold.txt'))}, encoding='utf-8').read()
p = D.parse(gold)
r['clean'] = p.clean
r['words'] = [w['w'] for w in p.words]
r['script_words'] = L.script_words(p.clean)
r['directed'] = p.directed
r['stress'] = [w['w'] for w in p.words if w['stress']]
r['pauses'] = [[w['w'], w['pause']] for w in p.words if w['pause']]
r['problems'] = p.problems
r['render'] = {}
for t in ('elevenlabs-v4', 'elevenlabs-v3', 'elevenlabs-v2', 'openai', 'say', 'espeak', 'piper', 'sapi', 'command'):
    x = D.render(p, t, {})
    r['render'][t] = {'text': x['text'], 'instructions': x['instructions'], 'holds': x['holds'], 'stretch': x['stretch'], 'ignored': x['ignored']}
r['say_rate'] = D.render(p, 'say', {'local_rate': 200})['text']
r['oa_user'] = D.render(p, 'openai', {'instructions': 'Warm and calm.'})['instructions']
r['oa_tts1'] = D.render(p, 'openai', {'openai_model': 'tts-1'})
r['oa_tts1'] = [r['oa_tts1']['instructions'], r['oa_tts1']['ignored']]
r['targets'] = [D.target_of('elevenlabs', {'model': m}) for m in ('eleven_v4', 'eleven_v3', 'eleven_multilingual_v2', 'eleven_flash_v2_5', 'eleven_turbo_v2_5', 'something_new')] \
    + [D.target_of('local', {}, e) for e in ('say', 'espeak-ng', 'espeak', 'piper', 'sapi')] + [D.target_of('openai', {}), D.target_of('command', {})]
# no markup: not directed, the old text, kitcore's fingerprint
plain_scripts = ['Hello world.', '# a note\nLine one.\n\n  Line two,  spaced.  \n[visual]\n// x\nThree.', '5 * 3 is {{needs cleared fact}} and {loud}.', 'a*b and *c d', '今日は good.']
r['plain'] = []
for s in plain_scripts:
    q = D.parse(s)
    f = ${JSON.stringify(path.join(tmp, 'plain.txt'))}
    open(f, 'w', encoding='utf-8').write(s)
    r['plain'].append({'directed': q.directed, 'same_text': q.clean == D.plain_text(s) == re.sub(r'\s+', ' ', ' '.join(D.spoken_lines(s))).strip(),
                       'same_hash': D.spoken_hash(f) == K.spoken_hash(f), 'words': [w['w'] for w in q.words] == L.script_words(q.clean)})
r['hash_gold'] = D.spoken_hash(${JSON.stringify(path.join(tmp, 'gold.txt'))})
r['hash_gold_clean_kitcore'] = K.spoken_hash(${JSON.stringify(path.join(tmp, 'gold-clean.txt'))})
r['hash_gold_raw_kitcore'] = K.spoken_hash(${JSON.stringify(path.join(tmp, 'gold.txt'))})
r['lines_vs_whole'] = re.sub(r'\s+', ' ', ' '.join(D.clean_line(l) for l in D.spoken_lines(gold))).strip() == D.clean_text(gold)
# clamps and problems
def probs(s, **kw):
    q = D.check(D.parse(s, kw.get('pm')), None, kw.get('reel'))
    return [x['level'] + ': ' + x['msg'] for x in q.problems]
r['clamp'] = [[w['pause'] for w in D.parse(s).words if w['pause']] for s in ('a {pause 3} b', 'a {pause 0.01} b', 'a {pause} b', 'a {beat} b', 'a {pause 0.33s} b')]
r['pace'] = [[sp['factor'] for sp in D.parse(s).paces.values()] for s in ('{slow 0.5}a b{/slow} c', '{fast 2}a{/fast} b', '{slow}a{/slow} b', '{fast 1.1}a{/fast} b')]
r['probs'] = {
  'unclosed_slow': probs('{slow}a b c'), 'stray_close': probs('a {/fast} b'), 'nested': probs('{slow}a {fast}b{/fast} c{/slow}'),
  'unclosed_say': probs('{say "x"}a b'), 'empty_say': probs('{say ""}a{/say} b'), 'same_say': probs('{say "word"}Word{/say} b'),
  'unknown': probs('a {loud} b'), 'inside': probs('Bag{beat}el c'), 'first': probs('{beat} a b'), 'last': probs('a b {beat}'),
  'too_much': probs('*one* *two* three *four*.'), 'stop': probs('This is *the* way.'), 'two_in_sentence': probs('I *never* said *that* today. Ok.'),
  'reel_map_missing': probs('a b c', reel=[('Zorp', 'zorp', 'reel')]), 'bad_pause': probs('a {pause soon} b'),
  'many_pauses': probs(' '.join('w%d {beat}' % i for i in range(8)) + ' end'), 'long_stress': probs('*one two three four* five.'),
}
r['bad_clean'] = [D.parse(s).clean for s in ('{slow}a b c', 'a {/fast} b', '{say "x"}a b', 'a {loud} b')]
r['unclosed_say_render'] = D.render(D.parse('{say "x"}a b'), 'elevenlabs-v4')['text']
# pronunciation maps and IPA
q = D.parse('BagelUnit is the kit. bagelunit, again. {say "Bay gul"}BagelUnit{/say} here.', [('BagelUnit', 'Bagel Unit', 'brand')])
r['map'] = [q.map_hits, D.render(q, 'elevenlabs-v4')['text'], [w['w'] for w in q.words]]
ipa = D.parse('Say {say "/ˈbeɪɡəl/"}Bagel{/say} now.')
r['ipa'] = {t: [D.render(ipa, t)['text'], D.render(ipa, t)['ignored']] for t in ('elevenlabs-v4', 'elevenlabs-v2', 'say')}
r['ipa_tokens'] = D.tokens_of(ipa, ipa.units[1])
multi = D.parse('I met {say "dee jay Kaled"}DJ Khaled{/say} today.')
r['multi_units'] = multi.units
heard = [['I', 0.0, 0.2], ['met', 0.2, 0.5], ['dee', 0.6, 0.8], ['jay', 0.8, 1.0], ['Kaled', 1.0, 1.6], ['today', 1.7, 2.2]]
r['multi_clock'] = D.align_heard(multi, D.render(multi, 'elevenlabs-v4'), heard, 2.4)
cjk = D.parse('{say "kyou"}今日{/say}は *good*.')
r['cjk'] = [[w['w'] for w in cjk.words], D.render(cjk, 'elevenlabs-v4')['text'], L.script_words(cjk.clean) == [w['w'] for w in cjk.words]]
# clocks
r['est'] = D.estimate_tokens(['a', 'b', 'c'], [0.0, 0.5, 0.0], 0.0, 2.0)
tagged = 'Hi <break time="0.3s" /> [pause] yo'
r['strip'] = D.strip_tags(list(tagged), list(range(len(tagged))), list(range(1, len(tagged) + 1)))
caps = D.parse('*it* and *who* and *really* and *us*.')
r['caps'] = [D.render(caps, 'elevenlabs-v4')['text'], D.render(caps, 'elevenlabs-v4')['ignored']]
print(json.dumps(r, ensure_ascii=False))
`);

eq(R.clean, PLAIN, 'clean text: markers removed, written words kept, notes skipped');
eq(R.words, R.script_words, 'the clean words split exactly as the voice splits words');
ok(R.directed, 'a script with markers is directed');
eq(R.stress, ['never', 'free,'], 'stressed words');
eq(R.pauses, [['this.', 0.4], ['free,', 0.5]], 'pauses sit after the word before them; {beat} is 0.5 s');
eq(R.problems, [], 'the golden script has no problems');
const G = R.render;
eq(G['elevenlabs-v4'].text, 'Most people NEVER check this. Here is the fix. Comment the word SAVE and I send it. Made by Bagel Unit, it is FREE... really.', 'golden: ElevenLabs v4 (capitals, ellipsis, respelling, no SSML)');
eq(G['elevenlabs-v3'].text, G['elevenlabs-v4'].text, 'golden: ElevenLabs v3 is the same as v4');
eq(G['elevenlabs-v2'].text, 'Most people NEVER check this. <break time="0.4s" /> Here is the fix. Comment the word SAVE and I send it. Made by Bagel Unit, it is FREE, <break time="0.5s" /> really.', 'golden: ElevenLabs v2 (break tags)');
eq(G.openai.text, 'Most people never check this. Here is the fix. Comment the word SAVE and I send it. Made by Bagel Unit, it is free... really.', 'golden: OpenAI text');
eq(G.openai.instructions, 'Read the text exactly as written. Put clear emphasis on: "never", "free".', 'golden: OpenAI instructions name the stressed words');
eq(R.oa_user, 'Warm and calm. Read the text exactly as written. Put clear emphasis on: "never", "free".', 'OpenAI: the brand\'s own instructions come first');
ok(R.oa_tts1[0] === null && /takes no instructions/.test(R.oa_tts1[1].join(' ')), 'OpenAI tts-1: stress dropped and named');
eq(G.say.text, 'Most people [[emph +]]never check this. [[slnc 400]] Here is the fix. [[rate 157]] Comment the word SAVE [[rate 185]] and I send it. Made by Bagel Unit, it is [[emph +]]free, [[slnc 500]] really.', 'golden: macOS say');
ok(R.say_rate.includes('[[rate 170]] Comment') && R.say_rate.includes('[[rate 200]] and'), 'say: pace is relative to the brand\'s local_rate');
eq(G.espeak.text, 'Most people <emphasis>never</emphasis> check this. <break time="400ms"/> Here is the fix. <prosody rate="85%">Comment the word SAVE</prosody> and I send it. Made by Bagel Unit, it is <emphasis>free,</emphasis> <break time="500ms"/> really.', 'golden: espeak-ng SSML');
eq(G.piper.text, 'Most people never check this. Here is the fix. Comment the word SAVE and I send it. Made by Bagel Unit, it is free, really.', 'golden: piper');
eq(G.sapi.text, G.piper.text, 'golden: SAPI as piper');
eq(G.command.text, G.piper.text, 'golden: your command gets the words as they should sound');
ok(/stress/.test(G.piper.ignored.join(' ')) && /stress/.test(G.sapi.ignored.join(' ')), 'piper and SAPI: stress is dropped and said so');
for (const t of Object.keys(G)) eq(G[t].holds, [[4, 0.4], [22, 0.5]], `${t}: the cutter sets both pauses`);
for (const t of ['elevenlabs-v4', 'elevenlabs-v2', 'openai', 'piper', 'sapi', 'command']) eq(G[t].stretch, [[9, 12, 0.85]], `${t}: the slow phrase is stretched after the take`);
for (const t of ['say', 'espeak']) eq(G[t].stretch, [], `${t}: the engine paces the phrase itself`);
eq(R.targets, ['elevenlabs-v4', 'elevenlabs-v3', 'elevenlabs-v2', 'elevenlabs-v2', 'elevenlabs-v2', 'elevenlabs-v3', 'say', 'espeak', 'espeak', 'piper', 'sapi', 'openai', 'command'],
  'targets: break tags only on the v2 family; an unknown model gets no SSML');
for (const [i, p] of R.plain.entries()) {
  ok(!p.directed, `no markup (${i}): not directed`);
  ok(p.same_text, `no markup (${i}): the voice gets the old text`);
  ok(p.same_hash, `no markup (${i}): the Gate A fingerprint is kitcore's`);
  ok(p.words, `no markup (${i}): the same words`);
}
eq(R.hash_gold, R.hash_gold_clean_kitcore, 'Gate A fingerprint of a directed script = the fingerprint of its clean words');
eq(R.hash_gold_raw_kitcore, R.hash_gold, 'kitcore.spoken_hash (the one the gates call) already ignores the markers: a direction-only edit keeps Gate A');
ok(R.lines_vs_whole, 'cleaning line by line gives the same text as the whole script');
eq(R.clamp, [[1.5], [0.1], [0.3], [0.5], [0.35]], 'pause clamps: 3 -> 1.5, 0.01 -> 0.1, bare 0.3, beat 0.5, "0.33s" -> 0.35');
eq(R.pace, [[0.7], [1.25], [0.85], [1.1]], 'pace clamps: slow 0.5 -> 0.7, fast 2 -> 1.25, defaults 0.85, given 1.1');
const P = R.probs;
const has1 = (list, level, re) => list.some((m) => m.startsWith(level) && re.test(m));
ok(has1(P.unclosed_slow, 'error', /never closed/), 'unbalanced {slow} is an error');
ok(has1(P.stray_close, 'error', /closes nothing/), 'a stray {/fast} is an error');
ok(has1(P.nested, 'error', /inside another/), 'nested pace is an error');
ok(has1(P.unclosed_say, 'error', /never closed/), 'unclosed {say} is an error');
ok(has1(P.empty_say, 'error', /needs the sound/), 'empty {say ""} is an error');
ok(has1(P.same_say, 'warn', /changes nothing/), 'a {say} equal to the word is a warning');
ok(has1(P.unknown, 'error', /not a direction marker/), 'an unknown {marker} is an error');
ok(has1(P.inside, 'warn', /inside the word/), 'a pause inside a word is ignored with a warning');
ok(has1(P.first, 'warn', /before the first word/) && has1(P.last, 'warn', /after the last word/), 'pauses at the very start or end are removed');
ok(has1(P.too_much, 'warn', /3 of 4 words are stressed/), 'stress on more than 25 percent of the words');
ok(has1(P.stop, 'warn', /small word/), 'a stressed stop word');
ok(has1(P.two_in_sentence, 'warn', /2 stresses in the sentence/), 'two stresses in one sentence');
ok(has1(P.reel_map_missing, 'warn', /never says it/), 'a reel pronunciation for a word the script does not have');
ok(has1(P.bad_pause, 'error', /needs seconds/), 'a pause with no number is an error');
ok(has1(P.many_pauses, 'warn', /choppy/), 'too many pauses');
ok(has1(P.long_stress, 'warn', /stresses 4 words/), 'a stress pair over too many words');
eq(R.bad_clean, ['a b c', 'a b', 'a b', 'a {loud} b'], 'broken markers are removed from the words; an unknown one is read as written');
eq(R.unclosed_say_render, 'a b', 'an unclosed {say} speaks the written words');
eq(R.map, [2, 'Bagel Unit is the kit. Bagel Unit, again. Bay gul here.', ['BagelUnit', 'is', 'the', 'kit.', 'bagelunit,', 'again.', 'BagelUnit', 'here.']],
  'pronunciation map: whole words, any case; a {say} in the script wins; captions keep the written words');
eq(R.ipa['elevenlabs-v4'][0], 'Say /ˈbeɪɡəl/ now.', 'IPA goes to eleven_v4 as written');
eq(R.ipa['elevenlabs-v2'][0], 'Say Bagel now.', 'IPA is dropped on other models: the written word is spoken');
ok(/IPA/.test(R.ipa['elevenlabs-v2'][1].join(' ')) && /IPA/.test(R.ipa.say[1].join(' ')), 'and the drop is named');
eq(R.ipa_tokens, ['Bagel'], 'an IPA sound is matched to the clock by its written word');
eq(R.multi_units, [[0], [1], [2, 3], [4]], 'one {say} over two words is one unit');
const mc = R.multi_clock[0];
eq(mc.map((w) => w[0]), ['I', 'met', 'DJ', 'Khaled', 'today.'], 'clock: the written words come back');
ok(mc[2][1] === 0.6 && mc[3][2] === 1.6 && mc[2][2] <= mc[3][1], 'clock: the two written words share the time their sound took');
eq(R.cjk[0], ['今', '日', 'は', 'good.'], 'CJK: one word per character, as the voice splits it');
eq(R.cjk[1], 'kyouは GOOD.', 'CJK: no spaces are added between characters');
ok(R.cjk[2], 'CJK: words match localvoice.script_words');
ok(R.est[1][2] + 0.5 <= R.est[2][1] + 1e-6 && R.est[2][2] <= 2.0001, 'estimated clock leaves the known silence after the token');
eq(R.strip[0].join(''), 'Hi   yo', 'ElevenLabs clock: tags are not words');
eq(R.caps[0], '*it* and *who* and REALLY and *us*.'.replace(/\*/g, ''), 'capitals only for words of 3+ letters that are not read as acronyms');
ok(/short word/.test(R.caps[1].join(' ')), 'and the skipped ones are named');

/* ── 2. voice.py with a fake ElevenLabs / OpenAI ─────────────────────────────────────────────────────────────────────── */
if (WIN || !has('ffmpeg')) {
  console.log(`SKIPPED voice.py checks: ${WIN ? 'they use helper programs written for Linux and macOS' : 'ffmpeg is not installed'}`);
} else {
  const pyExe = spawnSync(PY, ['-c', 'import sys; print(sys.executable)'], { encoding: 'utf8' }).stdout.trim();
  const fake = path.join(tmp, 'fake_api.py');
  W(fake, String.raw`"""Runs voice.py with the request function and Whisper replaced: nothing leaves this computer."""
import base64, io, json, math, os, re, struct, subprocess, sys, tempfile, wave
tools, reel = sys.argv[1], sys.argv[2]
sys.path.insert(0, tools)
import voice
RATE = 22050

def synth(text):
    # 0.05 s of tone per character; a break tag is silence of its own length; "..." 0.35 s; a sentence end 0.25 s
    chars, starts, ends, pcm, t = [], [], [], bytearray(), [0.0]
    tags = [(m.start(), m.end(), float(re.search(r'([\d.]+)s', m.group(0)).group(1)) if 'break' in m.group(0) else 0.0) for m in re.finditer(r'<[^>]*>', text)]
    def add(sec, tone):
        n = int(sec * RATE)
        for i in range(n):
            pcm.extend(struct.pack('<h', int(9000 * math.sin(2 * math.pi * 220 * (len(pcm) // 2) / RATE)) if tone else 0))
        t[0] += n / RATE
    i = 0
    while i < len(text):
        tag = next((g for g in tags if g[0] == i), None)
        if tag:
            a = t[0]; add(tag[2], False); span = tag[1] - tag[0]
            for k in range(span):
                chars.append(text[i + k]); starts.append(a + (t[0] - a) * k / span); ends.append(a + (t[0] - a) * (k + 1) / span)
            i = tag[1]; continue
        ch = text[i]; a = t[0]; add(0.05, not ch.isspace())
        chars.append(ch); starts.append(a); ends.append(t[0])
        if ch == '.' and text[max(0, i - 2):i + 1] == '...':
            add(0.35, False)
        elif ch in '.!?' and (i + 1 == len(text) or text[i + 1] == ' '):
            add(0.25, False)
        i += 1
    add(0.3, False)
    d = tempfile.mkdtemp()
    w = wave.open(os.path.join(d, 'a.wav'), 'wb'); w.setnchannels(1); w.setsampwidth(2); w.setframerate(RATE); w.writeframes(bytes(pcm)); w.close()
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', os.path.join(d, 'a.wav'), '-ar', '44100', os.path.join(d, 'a.mp3')], check=True)
    return open(os.path.join(d, 'a.mp3'), 'rb').read(), {'characters': chars, 'character_start_times_seconds': starts, 'character_end_times_seconds': ends}

def fake_post(url, payload, headers):
    with open(os.path.join(reel, 'calls.jsonl'), 'a') as f:
        f.write(json.dumps({'url': url.split('?')[0], 'payload': payload}) + '\n')
    audio, align = synth(payload.get('text') or payload.get('input'))
    if 'elevenlabs' in url:
        return io.BytesIO(json.dumps({'audio_base64': base64.b64encode(audio).decode(), 'alignment': align}).encode())
    open(os.path.join(reel, 'heard.json'), 'w').write(json.dumps(align))
    return io.BytesIO(audio)

def fake_whisper(audio, opts):
    al = json.load(open(os.path.join(reel, 'heard.json')))
    return voice.words_from_letters(al['characters'], al['character_start_times_seconds'], al['character_end_times_seconds'])

voice.post_json = fake_post
voice.whisper_words = fake_whisper
sys.argv = ['voice.py', reel] + sys.argv[3:]
voice.main()
`);
  const run = (reel, args = [], env = {}) => spawnSync(pyExe, [fake, tools, reel, ...args], { encoding: 'utf8', env: { ...baseEnv, ELEVENLABS_API_KEY: 'fake-key', OPENAI_API_KEY: 'fake-key', ...env } });
  const mk = (name, script, voice) => { const d = path.join(tmp, name); W(path.join(d, 'reel.json'), { style: 'print', name, voice }); W(path.join(d, 'script.txt'), script); return d; };
  const calls = (d) => (fs.existsSync(path.join(d, 'calls.jsonl')) ? fs.readFileSync(path.join(d, 'calls.jsonl'), 'utf8').trim().split('\n').filter(Boolean).map(JSON.parse) : []);
  const marker = (d) => readJSON(path.join(d, 'build', '.markers', 'voice.json')).hash;
  const words = (d) => readJSON(path.join(d, 'build', 'words.json'));
  const gapAfter = (ws, w) => { const i = ws.findIndex((x) => x.w === w); return +(ws[i + 1].s - ws[i].e).toFixed(3); };
  const quiet = (f) => [...spawnSync('ffmpeg', ['-hide_banner', '-i', f, '-af', 'silencedetect=n=-35dB:d=0.1', '-f', 'null', '-'], { encoding: 'utf8' }).stderr.matchAll(/silence_duration: ([\d.]+)/g)].map((m) => +m[1]);
  const digest = (obj) => py(`from markers import digest\nprint(json.dumps(digest(json.loads(${JSON.stringify(JSON.stringify(obj))}))))`);
  const V = { voice_id: 'abc', model: 'eleven_v4' };
  const settings = { model: 'eleven_v4', voice_id: 'abc', stability: 0.45, similarity: 0.8, style: 0.2, language: null, openai_model: null, openai_voice: null, instructions: null };

  // a. no markup: the old request, the old credit-guard hash, the script words, no "direction" in voice_source.json
  const rawA = 'Most people never check this. Here is the fix!\nComment the word SAVE, and I will send it.   Made by BagelUnit.\n';
  const a = mk('plain', rawA, V);
  const ra = run(a);
  ok(ra.status === 0, 'no markup: voices with the fake ElevenLabs\n' + out(ra));
  const oldText = rawA.replace(/\s+/g, ' ').trim();
  eq(calls(a).map((c) => c.payload.text), [oldText], 'no markup: the text sent is the old text, byte for byte');
  eq(marker(a), digest({ text: oldText, provider: 'elevenlabs', ...settings }), 'no markup: the credit-guard hash is the old one');
  eq(words(a).map((w) => w.w).join(' '), oldText, 'no markup: words.json lists the script words');
  ok(!('direction' in readJSON(path.join(a, 'build', 'voice_source.json'))), 'no markup: voice_source.json is as before');
  ok(/1 pauses shortened, tempo x1\.05\)/.test(ra.stdout), 'no markup: the same summary line\n' + ra.stdout);

  // b. directed, eleven_v4: the rendered text is sent, the hash changes, the pauses are exact, the words are the written ones
  const rawB = 'Most people *never* check this. {pause 0.8} Here is the fix!\n{slow}Comment the word SAVE{/slow}, and I will send it. Made by {say "Bagel Unit"}BagelUnit{/say}, it is *free* {beat} really.\n';
  const b = mk('v4', rawB, V);
  const rb = run(b);
  ok(rb.status === 0, 'directed v4 voices\n' + out(rb));
  eq(calls(b).map((c) => c.payload.text), ['Most people NEVER check this. Here is the fix! Comment the word SAVE, and I will send it. Made by Bagel Unit, it is FREE... really.'], 'v4: the directed text is sent');
  const cleanB = 'Most people never check this. Here is the fix! Comment the word SAVE, and I will send it. Made by BagelUnit, it is free really.';
  eq(marker(b), digest({ text: calls(b)[0].payload.text, provider: 'elevenlabs', ...settings }), 'v4: the credit guard hashes the text actually sent');
  ok(marker(b) !== digest({ text: cleanB, provider: 'elevenlabs', ...settings }), 'v4: a directed script is a different request from its clean words');
  const wb = words(b);
  eq(wb.map((w) => w.w).join(' '), cleanB, 'v4: words.json lists exactly the written words');
  near(gapAfter(wb, 'this.'), 0.8, 0.011, 'v4: the 0.8 s pause is 0.8 s on the word clock');
  near(gapAfter(wb, 'free'), 0.5, 0.011, 'v4: the beat is 0.5 s on the word clock');
  ok(wb.every((w, i) => w.e > w.s && (i === 0 || w.s >= wb[i - 1].e - 1e-6)), 'v4: the clock is in order');
  const qb = quiet(path.join(b, 'audio', 'vo.mp3'));
  ok(qb.some((s) => Math.abs(s - 0.8) < 0.06) && qb.some((s) => Math.abs(s - 0.5) < 0.06), `v4: the finished voice has the two silences (${qb})`);
  const i0 = wb.findIndex((w) => w.w === 'Comment'), i1 = wb.findIndex((w) => w.w === 'SAVE,');
  near(+(wb[i1].e - wb[i0].s).toFixed(3), +(22 * 0.05 / 1.05 / 0.85).toFixed(3), 0.03, 'v4: the slow phrase is stretched x0.85');
  const srcB = readJSON(path.join(b, 'build', 'voice_source.json')).direction;
  ok(srcB && srcB.target === 'elevenlabs-v4' && srcB.applied.some((x) => /CAPITALS/.test(x)) && srcB.applied.some((x) => /stretching/.test(x)), 'v4: voice_source.json says what was applied');
  // the same request again spends nothing; a pause length change on v4 is applied after the take, so it re-cuts for free
  const rb2 = run(b);
  ok(/reused \(no credits spent\)/.test(out(rb2)) && calls(b).length === 1, 'v4: the same directed request again is reused');
  W(path.join(b, 'script.txt'), rawB.replace('{pause 0.8}', '{pause 0.5}'));
  const hashBefore = marker(b);
  const rb3 = run(b);
  ok(rb3.status === 0 && calls(b).length === 1 && marker(b) === hashBefore, 'v4: a new pause length re-cuts the same take (nothing new is sent)');
  near(gapAfter(words(b), 'this.'), 0.5, 0.011, 'v4: and the new pause length is applied');
  W(path.join(b, 'script.txt'), rawB.replace('*never*', 'never'));
  const rb4 = run(b);
  ok(rb4.status === 0 && calls(b).length === 2 && marker(b) !== hashBefore, 'v4: a stress change is a new request (paid for on purpose)');
  const hashes = py(`import direction\nprint(json.dumps([direction.spoken_hash(${JSON.stringify(path.join(b, 'script.txt'))}), direction.spoken_hash(${JSON.stringify(path.join(a, 'script.txt'))})]))`);
  W(path.join(tmp, 'b-clean', 'script.txt'), cleanB + '\n');
  eq(hashes[0], py(`import kitcore\nprint(json.dumps(kitcore.spoken_hash(${JSON.stringify(path.join(tmp, 'b-clean', 'script.txt'))})))`), 'the Gate A fingerprint ignores the direction');

  // c. directed, eleven_multilingual_v2: break tags, which the clock must not count as words
  const c = mk('v2', rawB, { voice_id: 'abc', model: 'eleven_multilingual_v2' });
  const rc = run(c);
  ok(rc.status === 0, 'directed v2 voices\n' + out(rc));
  eq(calls(c)[0].payload.text, 'Most people NEVER check this. <break time="0.8s" /> Here is the fix! Comment the word SAVE, and I will send it. Made by Bagel Unit, it is FREE <break time="0.5s" /> really.', 'v2: break tags are sent');
  const wc = words(c);
  eq(wc.map((w) => w.w).join(' '), cleanB, 'v2: words.json lists the written words (no tag words)');
  near(gapAfter(wc, 'this.'), 0.8, 0.011, 'v2: the 0.8 s pause');
  near(gapAfter(wc, 'free'), 0.5, 0.011, 'v2: the beat');

  // d. OpenAI: the stressed words go in the instructions; Whisper's words are matched back to the written words
  const d = mk('oa', rawB, { provider: 'openai' });
  const rd = run(d, ['--provider', 'openai']);
  ok(rd.status === 0, 'directed OpenAI voices\n' + out(rd));
  eq(calls(d)[0].payload.instructions, 'Read the text exactly as written. Put clear emphasis on: "never", "free".', 'OpenAI: instructions sent');
  eq(calls(d)[0].payload.input, 'Most people never check this. Here is the fix! Comment the word SAVE, and I will send it. Made by Bagel Unit, it is free... really.', 'OpenAI: the text sent');
  const wd = words(d);
  eq(wd.map((w) => w.w).join(' '), cleanB, 'OpenAI: words.json lists the written words');
  near(gapAfter(wd, 'this.'), 0.8, 0.011, 'OpenAI: the 0.8 s pause');
  const plainOA = mk('oa-plain', rawA, { provider: 'openai' });
  run(plainOA, ['--provider', 'openai']);
  ok(!('instructions' in calls(plainOA)[0].payload) && calls(plainOA)[0].payload.input === oldText, 'OpenAI, no markup: the old request');

  // e. a note line is never voiced (the documented rule; budget.py already counted it this way)
  const e = mk('notes', '# hook: energy\nMost people never check this.\n[visual: phone]\n// cut here\nHere is the fix.\n', V);
  run(e);
  eq(calls(e)[0].payload.text, 'Most people never check this. Here is the fix.', 'notes on their own lines are not sent to the voice');

  /* ── 3. the built-in voice and your own command, with fake programs ────────────────────────────────────────────────── */
  const bin = path.join(tmp, 'fakebin');
  const log = path.join(tmp, 'engine.log');
  // a fake engine: 0.3 s of tone per spoken word, real silence for [[slnc N]] or <break time="Nms"/>, commands and tags not spoken
  const engine = (name) => `#!${pyExe}
import sys, math, struct, wave, re, subprocess, json
a = sys.argv[1:]
out = a[a.index('-o' if '-o' in a else '-w') + 1]
text = open(a[a.index('-f') + 1], encoding='utf-8').read()
open(${JSON.stringify(log)}, 'a').write(json.dumps({'engine': '${name}', 'ssml': '-m' in a, 'text': text}) + '\\n')
pcm = bytearray()
def add(sec, tone):
    for i in range(int(sec * 22050)):
        pcm.extend(struct.pack('<h', int(8000 * math.sin(i / 9)) if tone else 0))
for part in re.split(r'(\\[\\[[^\\]]*\\]\\]|<[^>]*>)', text):
    m = re.match(r'\\[\\[slnc (\\d+)\\]\\]|<break time="(\\d+)ms"/>', part)
    if m:
        add(int(m.group(1) or m.group(2)) / 1000, False)
    elif not part.startswith(('[[', '<')):
        for w in part.split():
            add(0.3, True)
wav = out + '.wav'
w = wave.open(wav, 'wb'); w.setnchannels(1); w.setsampwidth(2); w.setframerate(22050); w.writeframes(bytes(pcm)); w.close()
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', wav, '-f', '${name === 'say' ? 'aiff' : 'wav'}', out], check=True)
`;
  W(path.join(bin, 'say'), engine('say')); fs.chmodSync(path.join(bin, 'say'), 0o755);
  const only = path.join(tmp, 'onlybin');
  W(path.join(only, 'espeak-ng'), engine('espeak-ng')); fs.chmodSync(path.join(only, 'espeak-ng'), 0o755);
  const which = (cmd) => spawnSync('which', [cmd], { encoding: 'utf8' }).stdout.trim();
  for (const t of ['ffmpeg', 'ffprobe']) fs.symlinkSync(which(t), path.join(only, t));
  const sayEnv = { ...baseEnv, PATH: `${bin}${path.delimiter}${process.env.PATH}` };
  const voice = (reel, args, env) => spawnSync(pyExe, [path.join(tools, 'voice.py'), reel, ...args], { encoding: 'utf8', env });
  const engineCalls = () => (fs.existsSync(log) ? fs.readFileSync(log, 'utf8').trim().split('\n').filter(Boolean).map(JSON.parse) : []);
  const rawL = 'Most people *never* check this. {pause 0.6} Here is the fix.\n{slow}Comment the word SAVE{/slow} and I send it. It is *free*, {beat} really.\n';
  const cleanL = 'Most people never check this. Here is the fix. Comment the word SAVE and I send it. It is free, really.';

  const f = mk('local-say', rawL, { provider: 'local' });
  const rf = voice(f, [], sayEnv);
  ok(rf.status === 0, 'built-in say voices a directed script\n' + out(rf));
  eq(engineCalls().at(-1).text, 'Most people [[emph +]]never check this. [[slnc 600]] Here is the fix. [[rate 157]] Comment the word SAVE [[rate 185]] and I send it. It is [[emph +]]free, [[slnc 500]] really.', 'say gets its own commands');
  const wf = words(f);
  eq(wf.map((w) => w.w).join(' '), cleanL, 'say: words.json lists the written words');
  near(gapAfter(wf, 'this.'), 0.6, 0.011, 'say: the 0.6 s pause on the word clock (estimated timings)');
  near(gapAfter(wf, 'free,'), 0.5, 0.011, 'say: the beat');
  const qf = quiet(path.join(f, 'audio', 'vo.mp3'));
  ok(qf.some((s) => Math.abs(s - 0.6) < 0.06) && qf.some((s) => Math.abs(s - 0.5) < 0.06), `say: the finished voice has both silences (${qf})`);
  const srcF = readJSON(path.join(f, 'build', 'voice_source.json'));
  ok(srcF.direction && srcF.direction.target === 'say' && srcF.direction.applied.some((x) => /by the engine/.test(x)), 'say: voice_source.json says the engine paced it');
  const nCalls = engineCalls().length;
  voice(f, [], sayEnv);
  eq(engineCalls().length, nCalls, 'say: a second run makes no piece again');
  W(path.join(f, 'script.txt'), rawL.replace('*never*', 'never'));
  voice(f, [], sayEnv);
  ok(engineCalls().length === nCalls + 1 && !engineCalls().at(-1).text.includes('[[emph +]]never'), 'say: a direction change makes the piece again');

  const plainSay = mk('local-plain', cleanL + '\n', { provider: 'local' });
  voice(plainSay, [], sayEnv);
  eq(engineCalls().at(-1).text, cleanL, 'say, no markup: the plain text, as before');
  ok(!('direction' in readJSON(path.join(plainSay, 'build', 'voice_source.json'))), 'say, no markup: voice_source.json as before');

  const g = mk('local-espeak', rawL, { provider: 'local' });
  const rg = voice(g, [], { ...baseEnv, PATH: only });
  ok(rg.status === 0, 'espeak-ng voices a directed script\n' + out(rg));
  const ec = engineCalls().at(-1);
  ok(ec.engine === 'espeak-ng' && ec.ssml && ec.text.includes('<prosody rate="85%">Comment the word SAVE</prosody>') && ec.text.includes('<break time="600ms"/>'), 'espeak-ng gets SSML with -m');
  eq(words(g).map((w) => w.w).join(' '), cleanL, 'espeak-ng: words.json lists the written words');
  near(gapAfter(words(g), 'this.'), 0.6, 0.011, 'espeak-ng: the pause');

  // your own command with {direction_file}
  const cmd = path.join(tmp, 'my tts.py');
  W(cmd, `import sys, json, math, struct, wave
a = sys.argv
text = open(a[a.index('--in') + 1], encoding='utf-8').read()
d = json.load(open(a[a.index('--dir') + 1], encoding='utf-8'))
open(${JSON.stringify(path.join(tmp, 'cmd-saw.json'))}, 'w').write(json.dumps({'text': text, 'dir': d}))
w = wave.open(a[a.index('--out') + 1], 'wb'); w.setnchannels(1); w.setsampwidth(2); w.setframerate(22050)
w.writeframes(b''.join(struct.pack('<h', int(8000 * math.sin(i / 20))) for i in range(int(22050 * 0.3 * len(text.split())))))
w.close()
`);
  const h = mk('cmd', rawL, { provider: 'command', command: `"${pyExe}" "${cmd}" --in {text_file} --out {audio_file} --dir {direction_file}` });
  const rh = voice(h, [], { ...baseEnv, PATH: only });
  ok(rh.status === 0, 'your own command voices a directed script\n' + out(rh));
  const saw = readJSON(path.join(tmp, 'cmd-saw.json'));
  eq(saw.text, cleanL, 'command: {text_file} holds the words as they should sound');
  ok(saw.dir.words.find((w) => w.w === 'never').stress && saw.dir.words.find((w) => w.w === 'this.').pause_after === 0.6 && saw.dir.words.find((w) => w.w === 'SAVE').pace === 0.85,
    'command: {direction_file} holds each word\'s stress, pause and pace');
  ok(saw.dir.ssml.startsWith('<speak>') && saw.dir.ssml.includes('<emphasis>never</emphasis>') && /do not apply them again/.test(saw.dir.note), 'command: a generic SSML version and the note');
  eq(words(h).map((w) => w.w).join(' '), cleanL, 'command: words.json lists the written words');
  near(gapAfter(words(h), 'this.'), 0.6, 0.011, 'command: the pause is set after the take');

  // the stand-in clock of an older take: direction is not applied to a take of other words
  W(path.join(f, 'script.txt'), rawL + 'One more sentence here.\n');
  const rr = voice(f, ['--reuse'], sayEnv);
  ok(rr.status === 0 && /older script/.test(rr.stderr), '--reuse of a take of older words: the direction is not applied, and it says so\n' + out(rr));

  // a real run with this computer's own say (never in CI)
  if (process.env.REAL_LOCAL_VOICE && which('say')) {
    const real = mk('real', rawL, { provider: 'local' });
    const rr2 = voice(real, [], { ...process.env, HOME: home, BAGELUNIT_VOICE_TIMINGS: process.env.REAL_TIMINGS || '' });
    console.log(out(rr2));
    console.log(fs.readFileSync(path.join(real, 'build', 'word_index.txt'), 'utf8'));
    ok(rr2.status === 0, 'the real say speaks a directed script');
  }
}

/* ── 4. direction.py on the command line ─────────────────────────────────────────────────────────────────────────────── */
const cli = (reel, ...args) => {
  const r = spawnSync(PY, [path.join(tools, 'direction.py'), reel, ...args], { encoding: 'utf8', env: baseEnv });
  r.stdout = (r.stdout || '').replace(/\r\n/g, '\n'); r.stderr = (r.stderr || '').replace(/\r\n/g, '\n');   // Windows prints CRLF
  return r;
};
const good = path.join(tmp, 'cli-good');
W(path.join(good, 'reel.json'), { style: 'print', name: 'x', pronounce: { Zorp: 'zorp' } });
W(path.join(good, 'script.txt'), GOLD);
const c1 = cli(good, '--check');
ok(c1.status === 0 && /check: OK/.test(c1.stdout) && /ElevenLabs eleven_v4:\n {4}Most people NEVER/.test(c1.stdout) && /never says it/.test(c1.stdout), '--check: OK, every voice listed, a reel pronunciation not in the script warned\n' + out(c1));
const j = JSON.parse(cli(good, '--json').stdout);
ok(j.directed && j.voices['elevenlabs-v2'].text.includes('<break time="0.4s" />') && j.spoken_hash === R.hash_gold, '--json: the same, as data');
const bad = path.join(tmp, 'cli-bad');
W(path.join(bad, 'reel.json'), { style: 'print', name: 'y' });
W(path.join(bad, 'script.txt'), 'A {slow}broken line {loud} here.\n');
const c2 = cli(bad, '--check');
ok(c2.status === 1 && /check: FAIL \(2 error/.test(c2.stdout), '--check: unbalanced and unknown markers fail\n' + out(c2));
const c3 = cli(path.join(bad, 'script.txt'));
ok(c3.status === 0, 'without --check it reports and exits 0 (a script file works as the argument)');
const plainDir = path.join(tmp, 'cli-plain');
W(path.join(plainDir, 'reel.json'), { style: 'print', name: 'z' });
W(path.join(plainDir, 'script.txt'), PLAIN + '\n');
ok(/no direction markers/.test(cli(plainDir, '--check').stdout), 'a script with no markup says it is sent as before');

if (!process.env.KEEP) fs.rmSync(tmp, { recursive: true, force: true });
console.log(`test-direction: ${checks} checks passed`);
