# The story loop: keep one question open

People do not skip boring videos, they skip finished ones. Keep one question open from the first second to the last, and the moment one closes, open the next.

This is a writing check Claude runs on every script before Gate A. It is information for the writer, never a gate the owner has to pass, and it sits next to `kit script` (which warns on a flat stretch of about 10 seconds) and `/reel-factcheck`.

## The four parts, and the test for each

1. **Stakes (the first line, 0 to 3 s).** Who or what is affected, what could go wrong or be gained, and why now. Test: could a stranger say in one sentence why they should care after line one?
2. **The big question (by 5 s).** One clear question the viewer needs answered, in the words of the hook, not hidden. Test: write it as a question; the script's last beats must answer exactly that.
3. **The head fake (the middle).** Point at the expected answer, then snap to the real one (a "not this one", a "but", a twist). Test: is there one line where the viewer's guess is wrong or complicated? A list of facts with no snap fails.
4. **The re-hook (about every 8 s).** As each loop closes, open the next in the same line or the next: a new question, a number about to be revealed, a contrast or a "but". Test: no 8-second stretch where nothing new is promised or revealed.

## How it runs

- **Before Gate A,** Claude writes the four answers (the stakes line, the big question, the head-fake line, the re-hook lines with their seconds) into the Gate A note in `approvals.md`, and fixes any part that is missing before asking for Gate A. The optional `peaks` and `novelty` fields in `script-plan.json` (see `/script-plan`) record the re-hooks, and `kit script` checks them.
- **News and list reels:** when the items are independent, tie each one to the open question ("not this one", "next, the one that...") and put the weakest item early and the payoff last.
- **The ask (the last line) is part of the loop.** It follows from the answer (a specific save, send or follow ask, never a flat generic line), and its picture shows the action.
- **Posted reels:** `/analytics-readout` can read the skip rate against these four parts. A reel with a high early skip is checked for a missing stakes line or question first.
- **The facts rules stay on.** A head fake or a re-hook never invents or sharpens a claim (house rule 1).
- **Visual devices that help** (optional, in the Depth style): an open-loop progress bar that teases the open questions, a proof card that shows the official page behind a claim, and a loop ending where the last frame leads back to the first. See `playbook/visual-plan.md` in the engine ("Hook devices").
