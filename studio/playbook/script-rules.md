# Script rules (write the first draft to these, so it passes the first time)

Read this before drafting. Every rule below comes from one of two places: public evidence about Reels, TikTok and Shorts (tagged **E**, with how strong it is), or something the kit's own fresh readers marked down again and again (tagged **KIT**). Advice with no data behind it is tagged **UNPROVEN**: it is allowed as a style choice, never written up as a fact, and the kit's own numbers (`kit learn`) decide whether it stays. Research read 2026-12-03; platforms change these rules, so re-check a rule before building on it.

## What the platforms reward
- **E (platform statement, early 2025):** Instagram's head named three Reels signals: watch time, likes per reach and sends per reach. Sends count more for people who do not follow you, likes more for followers. Weights are not published, so any "a send is worth five likes" figure is made up.
- **E (Meta, 2025):** the first 3 seconds are a gate. The ranking model predicts whether a viewer leaves inside 3 seconds, and whether they watch longer than most viewers of reels that length. Instagram now reports a skip rate (left within 3 seconds) and a retention chart. No good or bad threshold is published, so judge a reel against your own account.
- **E (weak, correlational):** speech in the first 3 seconds beat a music-only opening (about 25 % better 10-second retention on Facebook Reels). A face on screen early added little. So: the voice starts at once, with no music-only intro, no logo sting, no greeting.
- **E (platform policy, 2024 to 2026):** original, rendered content is safe. Reposts, other apps' watermarks and mostly-borrowed accounts are not recommended. Reels over 90 seconds are not recommended in the Reels tab. Hashtags are capped at 5 and do not raise reach; words in the caption, on screen and in speech do the finding.
- **UNPROVEN:** pattern interrupts every 3 to 5 seconds, "best item last", numbered lists, captions as a retention lever (keep them as an accessibility default), music under voice, a cut every 1 to 1.5 seconds. The kit keeps them as defaults and tests them on its own reels.

## The hook (first 1.5 seconds)
0. **Every reel has a tease line in its first 10 seconds (owner rule 2026-12-03, `kit script` fails without one).** A tease holds back one concrete thing and the reel pays it off later: a question ("why does nobody tell you?"), a ranked withheld item ("the third one is the one nobody sees coming"), a contrarian claim the reel then proves ("none of them is the tool"). Write the payoff line when you write the tease, and keep the tease specific: the evidence on curiosity gaps (headline studies, not video) says a concrete question pulls attention and a vague teaser ("you will not believe this") loses likes and shares. A tease that is never paid off costs the send signal. A bare command ("stop doing X") or a count alone ("three mistakes") is not a tease.
1. The voice starts at frame 0. The first sentence is 13 words or fewer, names a specific thing, and says what is wrong or what the viewer gets. **E (speech early), the 13 is UNPROVEN style.**
2. State the claim by 5 seconds. **E (ads)**.
3. No vague tease ("you will not believe", "this changes everything"). A concrete tease that the reel pays off is fine; one that is not paid off costs sends. **E (headline studies, weak)**.
4. Say it, show it and put it on screen in the same first 3 seconds. **E (weak, ads)**. Keep on-screen text under about 8 words over speech: heavy text on a voice-led video did not help at 10 seconds.
5. The cover and the first line are about the same thing. **UNPROVEN, cheap**.
6. Label the hook type in `script-plan.json` (value promise, statement of intent, question) so `kit learn` can compare them. **E (the platform says to test types)**.

## Numbers and facts (found on the first one-line run, 2026-12-03)
- The fact check clears every spoken number against `brand/facts.md`. Words like "three", "two" or "ten" count, "first", "second" and "third" do not. In a brand with few cleared rows, announce the list without a count ("avoid these mistakes"), label the items "First mistake", "Second mistake", "Third mistake", and say "a short list" instead of "three bullets". The tease "the third one..." still works.
- Never spend a hook on a statistic the brand has not cleared. A how-to reel states no facts at all and needs none.

## The shape of a list script (the kit's own readers found these every time)
7. **One thesis that covers every item. KIT.** If the opening says "it is not the tool, it is the list of steps", every item must be an example of exactly that, or the line must be general ("none of them is the tool, all three are how you set it up"). A tease that fits one item out of three is scored as half answered, and that one finding costs about 12 points in open loop.
8. **One running example. KIT.** Pick the example in the opening (a signup that sends an email) and make every item a variation on it. A new thing in item three (texts and reports nobody has heard of) is the line a cold reader says they had to hear twice.
9. **Every name gets a plain word the first time. KIT.** "The app Sentry", "Notion, a notes app". A viewer who does not know the name should still follow.
10. **Every item is: header, a picture of the problem, the fix.** Same three beats in the same order, so the viewer learns the pattern by item two and watches for the fix.
11. **The cause line comes after the example, not before it.** A reader who has not yet seen the example does not know what "the list of steps" is. Open with the stake, show the example, then name the cause.
12. **The close lands on a result or an action the frame can show**, not on "fix these three this week". End on the one thing to do, with the takeaway the brief named. **KIT**.
13. **Length: 125 to 135 words for 45 seconds.** Longer than that and pace is marked down (a fast voice also makes the captions run past 17 characters a second). The median top reel in the public data runs 45 to 60 seconds, so there is no gain in going shorter than the idea needs. **E (correlational)**.
14. **Sentences of 6 to 14 words.** Four-word fragments in a row read as choppy. Item headers ("Mistake two: no alarm.") are the one exception.

## The ending and the ask
15. **One ask.** Pick it by what the content is: a reference or how-to people want to keep gets **save**; something relatable or worth forwarding gets **send** ("send this to the person who builds your automations"). **E (Reels skew to shares and comments, carousels to saves)**. One ask is **UNPROVEN** but it keeps the line short.
16. **Do not make "comment WORD" the whole ask.** Instagram's 2024 guidance says content that explicitly demands comments, shares or tags with a specific word is not recommended, though it also said automated-DM tools are allowed and earnest lead engagement is not bait. Put the keyword in the caption's second or third line and in the first comment (the kit's `playbook/explainer.md` already says so). A real keyword DM needs a qualifying action first, a 24-hour window and an approved tool.
17. **A seamless loop only helps clips of about 7 seconds or less** (replays up about 19 % in one Facebook dataset). Do not bend a 45-second explainer into a loop.
18. **Never a CTA that breaks the last line.** The ask is the last spoken sentence and the last frame; nothing after it.

## Writing three drafts and keeping the best
Do not rewrite one draft round after round. Write three that differ in the thesis or the running example, and run them side by side:
```
kit fix <reel> candidates init 3        make build/candidates/c1..c3
  (write each cK/script.txt; kit script must pass on each)
  one fresh cold reader per draft, started together, each writing cK/coldread.md from cK/script.txt only
  one fresh blind judge per draft, started together, each writing cK/script-judgment.json
kit fix <reel> candidates status        score all three
kit fix <reel> candidates pick          copy the best into script.txt
```
Voice only after the picked script scores 80 or more. After the voice, the words never change (`kit verify` fails if script.txt no longer matches what was voiced).

## What is not known yet (test it, do not assert it)
No platform publishes retention by length, cut rate or caption style. There is no independent evidence for the triple hook (the owner's own method), for the number-in-the-first-line habit, or for faceless motion-graphic first frames. The kit records hook type, length, cut rate and ask on every reel so `kit learn` can say, per brand, what its own audience does.

*Sources read for this page, 2026-12-03: Instagram's head of Reels statements as reported by Social Media Today and Search Engine Journal (Jan 2025); Meta's Reels ranking transparency page (Nov 2025); Meta's hook guidance for ads (Dec 2025); Emplifi's Facebook Reels creative analysis (2026); Socialinsider's Reels and carousel length study (2025 to 2026); Buffer's posting-frequency and TikTok length datasets (2025); Instagram's June 2024 creator guidance on engagement bait and the later ManyChat clarification; Instagram's originality and hashtag changes (2025 to 2026). Most platform statements were read through trade press, not the original posts.*
