# Staging: one hero at a time, a set that keeps filling

The rules below apply to every mode; `styles/<style>/GUIDE.md` adds that mode's own numbers on top.

## Building a shot

Picture each shot as a stage that starts busy and gets busier.

- **Open in motion.** Frame zero of the reel already has something happening in it: no blank set, no title card.
- **Each word the voice leans on adds a piece or changes one.** Pieces that came before shuffle aside or get smaller; they don't leave, and they keep breathing a little.
- **Around 3 s in, the stage holds three to six pieces.** That is full, not crowded, because only one of them is loud.
- **The hero is whatever arrived last.** Nothing else changes the frame as much, nothing else wears the accent colour, the host aims there and the lens drifts its way. The rest stay settled, smaller and plain.
- **The stage leaves as one.** At the cut the whole set is swallowed by the next object, drops away or whips out of frame together; never piece by piece.

## Rhythm

| Event | Rate |
|---|---|
| A piece arrives or changes | on each leaned-on word, roughly every 0.4 to 0.8 s |
| A big beat (slam, cut, whip, wipe, topple, host move) | 0.7 or more per second |
| A small movement somewhere | every 0.3 to 0.5 s |
| A frame with nothing moving | 1.2 s at the very most |
| A state the viewer has to read | stays put for 0.4 s or longer |

A big beat hits **on** the word that carries the sentence (usually its noun or its number), never early. A pause in the voice is not a pause in the picture.

**If that word is the last one in the shot,** the beat still lands on it, but it has to finish before the transition begins (each mode guide gives its transition length, such as the 0.3 s print sweep). Push the cut later before you pull the beat earlier; if the cut is fixed, use the word before. A beat hidden under a transition is a wasted beat.

**Let the payoff sit.** A shot's payoff (the reveal, the landed number, the stamp, the end state) stays readable for **1.0 s or more** before the cut. When the line is too short for that, the payoff gets a shot of its own or the cut moves.

## Text on screen

- Anything the viewer is meant to read is 40 px or larger (the table in `docs/craft-playbook.md` gives the floor and how the checks measure it); interface text shown inside a phone or a browser can go down to 28 px. Tiny labels and timestamps are decoration and may be smaller.
- Beyond the captions, keep the must-read text to about six words.
- Rings, boxes and underlines land exactly on what they mark; check them at full size.

## Host and accent

- Where the mode has a host, it aims at the hero nearly all the time, follows it when it moves, and changes gesture or expression with every phrase. It may step to the centre once in a reel; the rest of the time it keeps to its corner so the content stays big.
- The accent colour belongs to the one word or object that matters right now. Accent everything and you have accented nothing.

## Getting from one idea to the next

- Between ideas use a wipe, whip or swoop, picked from the words when possible (a page flip on "tomorrow", a freeze on "stop").
- Within one idea, cut hard.
- Two kinds of transition per reel at most, not counting the CTA.

## Captions

- Word by word with the voice; one emphasised word per phrase (two at the most), the noun or number doing the work.
- They keep to their zone and stay off the hero.

## The platform's chrome

**The safe area is for words, not for the picture.** The place carries on to every edge of the 1080x1920 frame: a floor, a foreground, a far wall, all lit by the plan's one light. A subject in the middle with an empty band above and below it is the most common cheap frame (`playbook/directing.md`).

Instagram and TikTok lay their own buttons and text over the bottom ~300 px and the right ~120 px, so keep anything important out of them: clear of the bottom 300 px and the right 120 px, and also of the top 250 px and the left 60 px (x 60 to 960, y 250 to 1620). The single source is `docs/craft-playbook.md`, "Safe zones and text size"; `kit qa`, `kit scene check` and the brand's `scripts/qa/gate_qa.py` use the same numbers.

## Sound

The voice is in front. The real-sound step (`KIT.md` section G, step 6) keeps at most one cue per 0.45 s, mixes hits louder than the rest by default, and keeps the voice on top. One effect per event that deserves it: a swoosh for a transition, a pop when something appears, a tick on a counter, a thud or stamp on a slam. No bells or dings, and no bursts of effects stacked on top of each other. Music is optional; many creators add a track inside the app.

Sound is directed like the picture (`playbook/directing.md`):
- **Every contact that is seen is heard.** Each beat names its own sound in the plan, so four hooves are four hits, not one pop for the whole jump.
- **The hits belong to the place.** Decide what a contact sounds like in this world (wood on wood, a soft paper tap) and pick the cues that fit, so every hit is not the same pop.
- **A quiet before the biggest hit.** Name the word in the plan's `direction.sound.silence`: for the half second before it no effect plays and the music dips, and the hit on the word lands in a clear space. A riser belongs just before that quiet.
- **Music that changes.** A bed that loops one chord with no change reads as stock. Pick one that moves, or cut and vary it.

## The last seconds

The ask is the brand's own (`brand.json` > `cta`). It shows large (as a card, a sign or a stamp) with the host pointing at it. Only a tested keyword ask shows the keyword next to a comment sheet. Keep the final frame up for about half a second after the voice stops.
