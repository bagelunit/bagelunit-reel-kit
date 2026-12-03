---
name: radar
description: >
  The content format radar: finds the reels in the brand's niche that beat their own account's normal (2 times its median is a winner, 5 times a
  breakout), sorts the winners by format, shows the formats that win while few accounts use them, and turns one gap into a brief for the hook and
  script stages. Use on /radar, or when the user asks "what should I post", "what's working in my niche", "find content gaps", "which format
  should I try", "content format radar". It never copies another account's words or footage and never posts.
user-invokable: true
argument-hint: "[scan | gap <format>]"
metadata:
  author: BagelUnit
  version: "1.0.0"
  category: content
---

# Content format radar: find the format that wins and few use

Inputs: the accounts the brand tracks (`brand/research/<account>.csv`, written by `/content-calendar competitors sync`). Outputs: `brand/radar.md`, `brand/radar.json`, optionally `brand/radar-tags.json` and `brand/radar-brief.md`. Next step: `/viral-hook-writer`, then `/reel-scripter`.

The method: judge each reel against its OWN account's normal, so a small account's hit counts as much as a famous one's. Copy the small account's breakout, not the famous one's: it won on the idea, not the followers. Copy the idea and the structure only, never the words, footage, voice or look.

## 1. The accounts
Run `kit radar scan`. With fewer than about 5 tracked accounts, or accounts it calls too thin to rank, get more data first: `node .claude/skills/content-calendar/competitors.mjs add <handle> --tag niche` and `sync` (Meta's official API first; Apify only with `--apify`, only when `brand.json` `autopilot.scrape` is true, cost printed first), or `import <handle> <file.csv>` from an export you have. Pick niche accounts of different sizes, and include small ones. Never read an account by any other route.

## 2. Tag the winners in your own words
The scan guesses each format from the caption. Read the winners it lists (`brand/radar.md`, the top winners) and the captions in `brand/research/*.csv`, then write `brand/radar-tags.json`:
```json
{ "<post url>": { "format": "list | steps | myth-fact | before-after | comparison | take | news | demo | story | question | other",
                  "hook": "the hook idea in YOUR words, not theirs", "why": "one line: what the viewer gets" } }
```
Tag every winner (2x and up), not only the breakouts. Run `kit radar scan` again; the gaps now rest on your tags, not on keywords.

## 3. Pick the gap yourself
Read the Gaps part: a format whose hit rate beats the niche's overall rate while at most a quarter of the accounts post it, ranked by hit rate, winners, and how little you have used it. Take the top one unless the evidence is thin (a format with fewer than 3 reels or 1 winner is a hunch: say so) or it does not fit the brand's niche and voice (`brand/voice.md`, `brand/facts.md`). Say in one line which gap you took and why. Do not ask the owner which to pick.
Then `kit radar brief --format <id>`.

## 4. Make it
Follow the brief: `/viral-hook-writer` (the hook in the brand's own voice, ladder shape), `/reel-scripter`, then the gates as usual (`kit fix`, `kit gate`; `kit format` and `kit pick` choose the format timeline and the style). Use only cleared facts (`brand/facts.md`). Record `"radar_format": "<id>"` in the reel's `reel.json` so `kit radar` counts it as used.

## 5. Post it as a trial and read it
`/reel-posting` with the trial option (the brand's yes to its time and platforms, as always). Read it with `/reel-loop` after 72 hours and 500 views, add its numbers to `brand/insights.csv`, run `kit learn`, and say whether it beat the brand's own normal (the same 2x test on the brand's own median). One reel is a signal, not a rule.

## Rules
- A gap is an idea to test from a small sample, never a promise. Report the sample size every time.
- No other account's words, footage, voice or layout. Quote at most the short hook idea in your own words in the brief.
- Read other accounts only through the kit's guarded routes (Meta, Apify with the owner's flag, a file). Never post, follow, comment or message from here.
