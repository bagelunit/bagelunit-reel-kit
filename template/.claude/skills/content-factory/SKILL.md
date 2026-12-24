---
name: content-factory
description: >
  The opt-in autopilot: runs the whole reel loop for one reel, as far as the brand's autopilot permissions
  allow, with no approvals when full auto is on. Claude studies a proven viral format, writes an original hook and script in
  your voice, builds the finished reel locally with /bagelunit-reels, writes the caption and hashtags, and
  prepares the comment to DM lead loop. It is the orchestrator that runs the other skills in order, and it
  only does the steps the brand's autopilot permissions allow. Use ONLY when the user says "run the
  content factory", "set up my whole content system" or "build my content machine". Do not use it for a
  plain "make me a reel": that goes to /bagelunit-reels.
user-invokable: true
argument-hint: "[your niche/topic + (optional) a viral reel URL to model + your @handle + a CTA keyword]"
metadata:
  author: BagelUnit
  version: "1.2.0"
  category: content
---

# Content Factory - the opt-in autopilot

Inputs: topic, handle, optional model reel. Outputs: a finished reel (published with full auto on) and drafts. Next step: read its numbers after 72 hours (`/reel-loop`).

The Content Factory is the *orchestrator*: it runs the other skills in order so you get a finished,
on-brand reel plus the lead-loop drafts - not just notes. Point it at a topic (and optionally a viral reel
to model) and it drives the pipeline for one reel, one step at a time, within the permissions the brand
owner has given.

> The individual skills each do one job. This one runs them **in sequence** and hands the output of each
> step to the next.

## Gate (read first)

Read `brand/brand.json` -> `autopilot` first and run only the steps whose permission is `true`. `gates`, `final` and
`post` are on in a new brand folder; `dm_replies`, `scrape` and `paid_renders` are off.

**Full auto (`gates`, `final` and `post` on): ask for no approval and no creative choice.** Pick the style, the
format and the hook yourself, record Gates A, B and C with `kit gate <reel> auto --gate A|B|C`, publish, and report
afterwards. Where a step below says to ask, show and wait, or confirm, do it without waiting. Money is still asked
(`paid_renders`). With a switch off, the owner gives that yes.


- **Without `scrape`:** skip Apify. Ask for a file or transcript the person supplies (rules 7 and 14).
- **Without `paid_renders`:** render locally with `/bagelunit-reels` only. No Runway or Seedance. With it on,
  show the cost first and get the OK for that reel.
- **Without `post`:** stop at the finished mp4 and the caption. A person posts (rule 11). With it on and a
  publisher connected, schedule the reel after Gate C without asking.
- **Without `dm_replies`, or without a tested keyword in `cta.tested_keywords`:** no keyword CTA and no
  live DM flow (rule 4). End on a save or follow ask and say why.

These still apply to every reel, whatever is on: choose the style first (full auto: you pick), run
`budget.py` before Gate A, `/reel-factcheck` before Gate A, `/reel-factcheck`
and the reel QA (`scripts/qa/gate_qa.py`) before Gate C, and Gates A, B and C from CLAUDE.md rules 10 and 13. Only cleared facts from
`brand/facts.md` (rule 1). Weekly batches follow CLAUDE.md section 3c (up to `brand.json` -> `batch.max_reels` reels, default 3; goals may repeat; angles may not in a batch of up to five, and in a bigger one no two reels next to each other share one).

## The pipeline (what runs, in order)

```
0. GATE+TOOLS   permissions ......... read autopilot, ask the style, check which tools the person has connected
1. MEMORY       brand memory ........ read brand/voice.md + brand/log.md (your voice + past winners)
2. FIND+STUDY   teardown ............ study a proven reel (Apify only if scrape is on; otherwise a file or transcript you supply)
3. HOOK         viral-hook-writer ... 10 scroll-stopping hooks for the first 1-3s, ranked
4. SCRIPT       reel-scripter ....... the staged script flow (its stages cover /script-plan, hooks, lint, fact check), then budget.py, Gate A
5. BUILD+RENDER /bagelunit-reels ...... Gate B, then the REAL rendered mp4 (Runway/Seedance only if paid_renders is on)
6. CAPTION      caption-and-hashtags  caption, up to 5 hashtags chosen from what worked, then a keyword line, then `python3 scripts/qa/gate_qa.py <slug>` and Gate C
7. POST         publish ............. autopilot.post on: scheduled on the publisher, no questions; off: a person posts
8. LEADS        comment-responder ... draft the keyword rule (live only if dm_replies is on and the keyword is tested)
9. COMPOUND     brand memory ........ note what worked in brand/log.md
```

**This runs for real by calling the tools directly - it is a harness, not a description.** The creative
steps (3, 4, 6) are Claude; the execution steps use the underlying tools:
- **Step 0 (once, at onboarding):** read `autopilot` and ask the style. Connecting any tool (Apify,
  the kit's publisher, a render service) is the person's own action, and only for a permission that is on.
  If a needed tool is not connected, say what to connect and wait; never search for, print or reuse a key.
- **Step 2** uses Apify only if `autopilot.scrape` is true (cost shown first). Otherwise work from a file
  or transcript the person supplies.
- **Step 5** renders the real mp4 locally with `/bagelunit-reels`. Seedance via Runway only with
  `paid_renders` on, cost shown first. See [reel-builder](../reel-builder/SKILL.md) for the shot harness.
- **Step 7** with `autopilot.post` true schedules the reel (`schedule.mjs --from-plan --yes` for a future plan
  row, else `--now --yes`). With it off, prepare the post and stop.
- **Step 8** drafts the keyword rule with [comment-responder](../comment-responder/SKILL.md). It goes live
  only through the owner's own setup, with `dm_replies` on and a tested keyword.

If a tool or permission is missing, do the creative pipeline (script + plan + local render) and tell the
user exactly what is off. Never fake a render or a post.

## When to use
You want the *whole* reel + lead-loop drafts, not one piece. For a single step, call that skill directly
(e.g. just `/viral-hook-writer`).

## What you'll need
- Your **niche/topic** and **audience**.
- Optional but better: a **viral reel URL** or a transcript/file of one, to model the format (step 2).
- Your **@handle**, your **voice** (a line or two, or `brand/voice.md`), and a
  **CTA keyword** (e.g. `GUIDE`) if the DM auto-reply has been tested.

## Instructions

Run this prompt (or invoke `/content-factory`). Claude moves through the pipeline. With full auto on it runs to
the end without pausing; a switch that is off pauses at that step.

```
You are my content factory. Run the pipeline for one reel and produce a finished, on-brand reel
plus the lead-loop drafts. Work in this order. Read brand.json autopilot first: with gates, final and post on,
ask me for no approval and no creative choice, pick for me and report at the end.

CONTEXT
- Niche/topic: [what it's about]
- Audience: [who it's for]
- Model this viral reel (optional): [URL, file or transcript]   ← if none, pick a proven format in my niche (full auto off: suggest 3, I pick)
- My @handle: [@you]   ·   My voice: [a line, or "use brand/voice.md"]   ·   CTA keyword: [e.g. GUIDE, only if tested]

PIPELINE
0) GATE+TOOLS: read brand/brand.json autopilot and run only the steps whose permission is true. Pick the style
   (full auto off: ask me). Connecting any tool is my own action, only for a permission that is
   on; if something is missing, tell me and wait. Never search for or reuse a key.
1) Brand memory: read brand/voice.md and brand/log.md for my voice + past winners.
2) FIND+STUDY: tear down the model reel (Apify only if scrape is on; otherwise use the file or transcript
   I supply) → hook, beats, pacing, visuals.
3) viral-hook-writer: 10 hooks, ranked; you pick the strongest (I pick only with full auto off).
4) reel-scripter: an ORIGINAL script in MY voice on that structure (never a copy), through its staged flow
   (one draft, lint, fact check). Run budget.py, then take it to Gate A.
5) /bagelunit-reels: Gate B (visual plan), then a local render → a real mp4. Show me the beat table + the
   rendered reel. No Runway or Seedance unless paid_renders is on and I OK the cost.
6) caption-and-hashtags: caption, up to 5 hashtags and a keyword line (caption only, never comments), with my CTA keyword only if it is
   tested. Run /reel-factcheck (final) and `python3 scripts/qa/gate_qa.py <slug>`, then Gate C (autopilot.final on: kit gate <reel> auto --gate C; off: once I have watched it and said yes).
7) POST: if post is on, schedule it on my publisher without asking. If off, stop at the mp4 and caption and I
   post it myself.
8) LEADS: with comment-responder, draft the keyword rule (reply + DM). Live only if dm_replies is on and
   the keyword is tested.
9) Brand memory: note the hook/format in brand/log.md.

If a tool or permission is off, do the creative steps and the local render and tell me exactly what is
off - never fake the render or the post.

RULES
- Model the FORMAT, never the words - original script in my voice (copies get buried by IG Originality).
- The hook carries 80%: front-load it, payoff in the first ~1.5s, works on mute.
- Every line gets a visual; no static "text on a card" for a demo line.
- Only cleared facts from brand/facts.md. No invented numbers or results.
- The public comment reply NEVER contains a link - the link goes in the DM only.
- Be honest: the CTA must deliver exactly what it promises.
```

## Angles to rotate
When you make several reels over time, rotate the angle so the feed stays varied: **proof** (only with a
real, cleared result from `brand/facts.md`), **how-to** (the steps), **contrarian** ("you're doing X
wrong"). One goal and one angle per reel. In a weekly batch, up to `batch.max_reels` reels (default 3) and no two share an angle
(more than five: no two next to each other; CLAUDE.md section 3c). Note every winner in `brand/log.md` so the next batch starts from what already
worked for *you*.

## Memory makes it yours
Generic in → generic out. Fill `brand/voice.md`, `brand/swipe.md` and `brand/log.md` first so every step pulls
from **your** proven hooks, voice, and swipe file - that's the difference between "AI content" and content
that sounds like you.

## Honesty (non-negotiable)
- **Original only.** Model the technique; write your own words. Re-uploads/copies get reach-suppressed.
- **The CTA must be real.** If the reel says "comment GUIDE and I'll send it," the DM must actually send it
  (that's what [comment-responder](../comment-responder/SKILL.md) is for), and only once the keyword is tested.
- **No links in public replies** - the resource goes in the DM.
- **Nothing is posted, scheduled or sent by Claude** unless the owner turned that permission on. With `post` on, no further OK is needed for each reel.
