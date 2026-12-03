---
name: script-research
description: >
  Researches a reel's topic before the script: writes the questions the viewer is asking, reads the sources (the brand's
  cleared facts first, then official docs, release notes, filings and repositories, then reputable press), and records every
  claim with its source, the date read and the exact passage it rests on in reels/<slug>/sources.json, checked by code. Ends
  with an evidence pack for /script-plan and proposed rows for brand/facts.md that the owner clears. Use on /script-research,
  before /script-plan for any reel that states a fact, number, price, date, product name or "best/only/first", or when the
  user says "research this topic", "find sources", "back this up" or "where does this number come from".
user-invokable: true
argument-hint: "[reel folder or topic]"
metadata:
  author: BagelUnit
  version: "1.0.0"
  category: research
---

# Script research: the evidence before the script

Inputs: the topic and angle (or the reel folder), `brand/voice.md`, `brand/facts.md`. Outputs: `reels/<slug>/sources.json`
(the evidence), `sources.md` (a readable copy), `evidence-pack.md` (what `/script-plan` reads) and `build/facts-proposed.md`
(rows for the owner to clear). Next step: `/script-plan`, which reads the evidence pack at the brief step.

A script written first and sourced afterwards ends up with claims nobody can find a page for. Here the claims come from the
pages, each with the passage it rests on, so the fact check later re-reads sources instead of hunting for them. Code checks
the file (`kit sources`); you do the reading.

## 0. The reel folder and the file
The reel folder exists first (`kit start reels/<slug> --style <style>`, after the style question). Then:
```
node ~/.claude/skills/bagelunit-reels/tools/kit.mjs sources reels/<slug> init
```
If `kit` does not know `sources` yet, run `python3 ~/.claude/skills/bagelunit-reels/tools/sources.py reels/<slug> init`
(same arguments for every step below). `sources.py schema` prints every field.

## 1. The viewer's questions first
Before reading anything, write 5 to 8 questions the viewer (one person, from `brand/voice.md`) is asking about the topic,
in their words: "Is it free?", "Does it work on my phone?", "What changed?". Put them in `"questions"`, and the topic and
angle in `"topic"` and `"angle"`. Real questions beat guessed ones: use `brand/research/`, `/comment-mining` output or the
comments the owner pasted if there are any, and never invent a count or a quote from a commenter. Research answers these
questions; a source that answers none of them is a tangent.

## 2. Where to look, in this order
1. **`brand/facts.md`.** A cleared row needs no new research: the check accepts it as it is. Do not copy it into `sources.json`.
2. **Primary sources:** the official docs, release notes, changelog, pricing page, the repository itself, a filing, a
   standard, a government statistic, the paper. A vendor's own feature is sourced from the vendor, never from a blog about it.
3. **Reputable secondary sources** (established press, a named author's analysis): for context, and as the second source of a
   number, never as the only source of a vendor's feature.

Never use: a page behind a login or a paywall, a private group or document, an AI-written summary, a content farm, or a social
post as proof of anything except what that account says about itself.

## 3. Which tool reads the pages
Use what this computer has, in this order:
1. a scrape tool connected to Claude Code (for example Firecrawl, Susanoo Crawl or another crawler set up as an MCP server),
   within its free or approved limits;
2. the browser tool (Claude in Chrome, `docs/browser.md`), one page at a time;
3. WebFetch for a page and WebSearch to find pages.

Read at human speed: one page at a time, no bulk crawling of a site, respect a site that blocks automated reading (use another
source). Never log in anywhere and never read a page that needs one. A search or scrape that costs money waits for the owner's
yes, with the cost said first.

## 4. Record each claim (one entry each)
```json
{ "id": "S1", "claim": "The free plan includes up to 3 projects", "kind": "number", "value": "3",
  "source_url": "https://example.com/pricing", "source_title": "Pricing", "publisher": "Example Inc.",
  "date_published": "", "date_read": "2026-12-02",
  "exact_text": "Free: up to 3 projects, unlimited viewers.",
  "second_source": "https://news.example.org/review", "volatile": true,
  "status": "verified", "role": "item", "notes": "pricing page, read logged out" }
```
- **claim** is the exact wording the reel may say. It says no more than the passage: keep "up to", "most", "can" and every
  "except". If the passage does not say "only", "best", "first", "all", "never", "always", "guaranteed" or "proven", neither
  does the claim, and the check fails a script sentence that adds one.
- **kind**: `number`, `quote`, `event`, `feature`, `price` or `definition`. **value**: the number or fact itself (required
  for a number or price).
- **source_url** is the page you read (the final URL after any redirect). **date_read** is today. **date_published** if the
  page shows one.
- **exact_text** is the passage the claim rests on, copied verbatim from the page, at most 25 words. Never longer (copyright:
  quote the passage, never copy the page), never a paraphrase in this field.
- **Every number and price is checked twice:** the primary source and a second, independent one in `second_source` (not the
  same site, not a page that only repeats the first). Where they disagree, use the primary source's figure, note the
  disagreement and mark it for the owner.
- **volatile: true** for anything that goes stale: stars, downloads, users, prices, rankings, "latest", beta or release status.
  The check fails a volatile claim read more than 3 days ago (`"stale_days"` or `--stale-days` changes it).
- **status**: `verified` only when you read the passage yourself today and it says the claim; `rejected` when it cannot be
  verified (say why in `notes`, so nobody researches it again); `draft` while it is open. A draft never reaches the script.
- **role** places it in the pack: `hook` (proof for the lean), `item`, `payoff`, or `caption`/`screen` for precision a listener
  cannot hold (an eligibility list, a menu path, a long name).
- A **quote** entry is the person's own words, where and when they said them; a named person is quoted only from their own
  page, talk or filing.

## 5. Rules
- **Never invent a claim to fill a gap.** If the viewer's question has no verified answer, the plan gets `{{needs cleared fact}}`
  in that beat and the owner hears about it. A rounder number, a likely date or "about right" is invented.
- **Never copy a source's wording or structure** beyond the 25-word quote: not its list order, its headings, its examples or its
  framing. The reel says the fact in the brand's own words.
- Numbers from memory do not count, even when you are sure. Read the page.
- A name in the script (a product, a company, a place) is a claim: it needs an entry or a cleared row. A word that only looks like
  a name (a person in a story, a made-up example) goes in `"not_claims"` with why, so the check skips it and the record shows it.

## 6. Check, pack, propose
```
node ~/.claude/skills/bagelunit-reels/tools/kit.mjs sources reels/<slug> check
node ~/.claude/skills/bagelunit-reels/tools/kit.mjs sources reels/<slug> pack
node ~/.claude/skills/bagelunit-reels/tools/kit.mjs sources reels/<slug> promote
```
- `check` validates every entry (URL, date read, quote length, second source, volatile and stale) and, once `script.txt` exists,
  maps every spoken number, price, date, product name and superlative to a verified entry or a cleared facts row, and flags a
  sentence that says more than its entry. Fix every ERROR. Run it again on each draft of the script, before the fact check.
- `pack` writes `evidence-pack.md`: the verified claims grouped by role, each with the exact wording to use, the viewer questions
  and the angle questions.
- `promote` writes `build/facts-proposed.md` and prints the rows. It never edits `brand/facts.md`: a pasted row stays uncleared
  until the owner writes the date in its Cleared cell. Only when the owner names the rows they clear (a question block, one
  option per row, multi-select) may you paste exactly those rows with the date the owner gives. Never clear a row yourself.

## 7. Stop and report
Stop here: the script is the next skill's job. Report in plain words:
- **Verified:** how many, each claim in one line with its publisher and the date read; the volatile ones and when they go stale.
- **Not verified:** each rejected or draft claim and why (no primary source, the sources disagree, behind a login).
- **For the owner to clear:** the rows in `build/facts-proposed.md`, and the gaps marked `{{needs cleared fact}}`.
- **Not checked:** anything you could not read.
Then point to `/script-plan` (it reads `evidence-pack.md` at the brief step). The claims are checked again, fresh, by
`/reel-factcheck` before Gate A: this research does not replace it.
