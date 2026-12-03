# Sound: the real-sound step

The engine writes its sound cues on every render (`build/sfx.json`) and, at export, mixes synthesised effects for them. Those effects can sound like code. The real-sound step replaces them with real recordings, placed on the frames where the motion actually happens. In a side-by-side test, earshot rated the synthesised mix as clearly code-made and the real-recording mix as a real recording.

It uses two open-source tools installed by the setup script into `~/dev/sound/` (not part of this repo):

| Tool | Licence | What it does here |
|---|---|---|
| [opus-sound-layer](https://github.com/Bodila51/opus-sound-layer) | MIT | a library of about 1,140 CC0 sounds (7 Kenney packs + Freesound) in 19 types, the mixer (`mix.py`) and the sound checks (`qa.py`) |
| [earshot](https://github.com/Leonxlnx/earshot) | MIT | lets Claude "listen": realness, critique, timelines, A/B |

## Run it

After `kit export <reel>`, run the step below. It leaves the final as `out/<name>.mp4` and keeps the kit-sound original in `build/pre-real/<name>-kitsound.mp4` (so the step can be redone). The gates, the posting card and the publisher all use that one name.

```bash
~/dev/sound/earshot/.venv/bin/python ~/.claude/skills/bagelunit-reels/tools/realsound.py <reel>
```

Use earshot's Python: it has numpy and soundfile. Options:

- `--hits louder` (default) mixes hits as the hero so they cut through the voice; `--hits softer` sits them under it.
- `--lufs -14` loudness target (Instagram).
- `--no-snap` keeps the word cues as they are; `--no-listen` skips earshot.
- With no `--video`, it picks the newest of `out/*.mp4`, `build/final.mp4`, `build/draft.mp4`. You can run it on the draft for the phone review.

## Plan the sound on words

The engine writes cut sounds by itself. To put a sound on a word, write it in the shot's `sound` list of `visual-plan.json` (`"pop @ten"`, `"stamp @mistakes -3"`, `"whoosh @cut"`; contract in `studio/playbook/visual-plan.md`) and run `kit soundplan <reel>`. It checks every line (a name the mixers know, the word is spoken in that shot, a gain of 0 or below), warns about a silent hook, big hits closer than 4 s, cues under 0.3 s apart, a shot of 3 s or more with no cue and a reel under 0.5 sound events a second, and writes `build/sfx.plan.json`. Both mixers (`kit sound` and the real-sound step below) add those cues to the engine's, and `kit export` mixes again when the file is newer than the mix.

## What it does

1. **Thin the cues:** reads `build/sfx.json` and keeps at most about one cue every 0.45 s; cuts, stamps and risers win over pops and ticks.
2. **Snap to the picture:** measures motion frame by frame in the rendered video and moves each hit onto the frame that matches it, using opus-sound-layer's own definitions: a whoosh lands on the motion peak, a cut on the hard frame change, a stamp or landing where the motion stops, anything else on the frame where the element slams in.
3. **Mix:** opus-sound-layer's `mix.py` puts real recordings under the voice (optional music ducked under it), adds a little room, and masters to -14 LUFS with a true-peak limit.
4. **Mux and listen:** writes the new mp4, then runs `earshot realness` and `earshot critique` on it.

Results go to `build/realsound/report.txt`: every picture check, the loudness, and earshot's numbers. Report them honestly; a person listens on a phone and decides.

## Checking by hand

- **opus qa:** the mix lives in `<reel>/build/realsound/` (`cues.json`, `audio/`). From that folder, `uv run --script ~/dev/sound/opus-sound-layer/scripts/qa.py <reel>/out/<name>-real.mp4 --audio audio` checks that each cue matches the picture (cut, move, land), the loudness, sync, that each sound is audible over the voice, that music stays under the voice, and that there is no dead silence. Hero cues fail, support cues warn.
- **earshot:** `~/dev/sound/earshot/.venv/bin/earshot realness out/<name>.mp4`, `earshot critique out/<name>.mp4`, `earshot timeline out/<name>.mp4`. The `earshot` and `real-sound` skills (installed into `~/.claude/skills`) teach Claude how to use them; the optional MCP server lets Claude call them as tools.

## Known limits

- Low whooshes and thumps can hide under a deep voice. The checks flag them; try `--hits louder` or a brighter sound.
- The 7 Kenney packs must be downloaded in a browser; the installer opens the pages and takes the zips from Downloads (see SETUP.md). Without them the library has about 830 sounds instead of about 1,140: the `ui` and `zap` sound types are empty and the impact and sci-fi sounds are thin. The kit checkup shows the count.
- earshot's first use downloads about 1.1 GB of open models; after that it works offline.

## The voice itself (a real voice with no outside tool)

`tools/voice.py` speaks `script.txt` and writes `audio/vo.mp3`, `build/words.json` and `build/word_index.txt` whichever voice it uses. `brand/brand.json` `voice.provider` picks it:

| `voice.provider` | What speaks | Cost |
|---|---|---|
| `"elevenlabs"` (default) or `"auto"` | ElevenLabs when a key is saved; otherwise the built-in voice | credits |
| `"local"` | the built-in voice: macOS `say`, Windows System.Speech, Linux `piper` (needs `voice.local_model`, a `.onnx` file) or `espeak-ng` | free, basic quality |
| `"command"` | your own text-to-speech command, `voice.command` | whatever that service charges |

A built-in voice is a real voice (QA and upload accept it, unlike the stand-in tone of `kit scene <reel> stand-in`) and ends every run with a note that a natural voice service such as ElevenLabs is a suggested upgrade (`kit suggest elevenlabs`). Optional settings in `voice`: `local_engine`, `local_voice` (the engine's voice name; `python3 tools/voicebank.py local` lists them), `local_rate`, `local_model`, `chunk_chars`.

**Word timings.** The words are always the script's own. If Whisper is installed (`brew install whisper-cpp` plus a ggml model in `~/.config/bagelunit-reels/ggml-base.bin`, or `pip3 install faster-whisper`) it times them from the audio. Without it they are estimated from the length of each piece of audio and each word's syllables; `build/voice_source.json` says `"timings": "estimated"` and captions and cuts may drift a little.

**Any other service.** Put a command in `brand.json`: `"voice": { "provider": "command", "command": "python3 /path/my-tts.py --in {text_file} --out {audio_file}" }`. The kit splits it into words (quotes group; no shell runs it, so `$VAR`, `~`, `;` and `|` do nothing), replaces only `{text_file}` (a UTF-8 file with the words) and `{audio_file}` (where to write audio in any format ffmpeg reads) and runs it once per piece of the script (a piece already made is not made again). Your wrapper calls the service; any key stays in the wrapper's own environment, never in the kit. A minimal wrapper:

```python
import sys, urllib.request
text = open(sys.argv[sys.argv.index('--in') + 1], encoding='utf-8').read()
out = sys.argv[sys.argv.index('--out') + 1]
# ... call the service here with your key from its own environment, then write the audio bytes:
open(out, 'wb').write(audio_bytes)
```

Because a command may call a paid service, it waits for Gate A in a brand folder; the built-in voice, which is free, does not.

**Direction.** `script.txt` can say how it is spoken: `*word*` (stress), `{pause 0.3}` or `{beat}` (a deliberate pause, 0.1 to 1.5 s), `{slow}...{/slow}` and `{fast}...{/fast}` (pace), `{say "BAY-gul"}Bagel{/say}` (how a name sounds; captions keep the written word), plus a pronunciation map in `brand.json` `voice.pronunciation` or `reel.json` `"pronounce"`. `python3 tools/direction.py <reel> --check` lists the markers and problems and prints the text each voice gets. Each voice gets only what it supports (ElevenLabs capitals, `<break>` tags on the v2 models, `...` on v3 and v4, IPA in slashes on eleven_v4; OpenAI instructions; `say` `[[emph +]]`, `[[slnc]]`, `[[rate]]`; espeak-ng SSML; a comma for piper and Windows); the rest is dropped and listed in `build/voice_source.json` `direction`. After the take every pause is set to its exact length and a phrase the voice could not pace is time-stretched; `build/words.json` keeps the written words. Your own command can take a third placeholder, `{direction_file}`: a JSON file per piece with each word's stress, pause, pace and sound, and a generic SSML version (pace and exact pauses are done by the kit afterwards, so do not apply them again). A script with no markup is sent exactly as before.
