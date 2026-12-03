# Name a real thing (any topic)

A reel lands harder when it points at something the viewer already knows. "Turn on a failure alert, like Sentry" is easier to act on than "turn on a failure alert". It works for every topic: a cooking reel names a pan or a technique, a money reel names an app or a form, a fitness reel names an exercise, a travel reel names a place, a book reel names the book.

## How to pick one

1. For each point that gives advice or a step, ask "what is the real thing a viewer could go and find?" One name per point at most, and not in every point: two or three names in a reel is plenty.
2. Prefer, in order: a thing the brand itself uses or sells (brand/brand.json `tools`, the connectors in `kit connectors`), then a well-known standard in the topic, then a thing from the reel's own research (`sources.json`).
3. Say it as an example, not as an endorsement: "like Sentry", "tools such as Sentry", "say, Sentry". Never "the best", never a price, a result or a comparison unless that exact claim is cleared.

## It is a claim, so it is cleared

A real name is a statement that the thing exists and does what the reel says. Run `kit named <reel>`: it lists every name in the script, marks the ones cleared in `brand/facts.md`, and writes a proposed row for the rest into `build/facts-proposed.md` (the Cleared cell empty; only the owner writes a date in it). The fact check (`/reel-factcheck`, `kit facts`) then judges it like any other claim, and Gate C refuses an uncleared one.

## What shows on screen

- The name as plain text in the reel's own type (a pill or label: "LIKE SENTRY"), cued on the word that says it.
- Never another company's logo, product screen or footage. A logo only appears when it is in the brand's own `brand/logos` (`/logo-library`) with its rights recorded, and then it goes through `kit licensed`.
- The reel's own drawing stays the hero; the name is a small label beside it.

## What the kit does with it

`kit named` lists and proposes. The script stage may suggest a name per beat; the visual plan carries it as a beat (`"action": "a plain LIKE <NAME> chip pops"`); `kit verify` does not fail on it, the fact check does.
