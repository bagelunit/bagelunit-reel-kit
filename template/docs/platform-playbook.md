# Platform playbook: what makes a post work on each platform

Each platform scores a different action most heavily. A post works when its **first moment** and its **ask** match that action.

Researched in December 2026. The sources are the platforms' own statements where they exist (Instagram's leadership naming its main signals, Meta's March 2026 post on original Reels) and practitioner guides otherwise. Instagram, YouTube and X do **not** publish their weights or thresholds, so treat the mechanics below as strong guesses and test them on the brand's own numbers (`brand/insights.csv`). Read this with `docs/platform-fields.md` (every field filled) and `docs/story-loop.md` (stakes, one open question, a head fake, re-hooks).

## Instagram (reel)
- **Rewards:** watch time, likes per reach and sends (shares by DM) per reach, the three signals Instagram has named. A send counts somewhat more than a like; the bigger multipliers quoted online are not confirmed.
- **First 3 seconds:** a real hook in words and picture, not a title card. The viewer knows the stakes at once.
- **Ask:** chosen per reel (house rule 4). A send ask aimed at a specific person ("send this to the friend who...") fits most reels that teach or warn.
- **Fields:** the caption's first line under 125 characters; 1 to 5 hashtags; the designed cover (it is the grid image); a first comment (`out/first-comment.txt`) with a keyword ask or one real question.
- **Measure:** average watch time, skip rate, sends, saves and follows per reel.

## Facebook (reel on a Page)
- **Rewards:** original video that holds watch time. Meta said in March 2026 that views on original Reels about doubled and that unoriginal content gets less reach. Guides add that timely Reels, posted the same day as the news, surface more.
- **For a small Page,** recommendation by watch time is the main route, so a news reel goes out the day the news breaks.
- **Fields:** the description (the caption) and the cover as the preferred thumbnail.
- **Measure:** watch time, shares, comments.

## YouTube (Short)
- **Rewards:** "viewed versus swiped away" and the average percent viewed. A Short is shown to a small audience first and stops if people swipe early, so the first 2 to 3 seconds decide most of it. YouTube publishes no thresholds.
- **Title and thumbnail:** the Shorts feed autoplays, so they matter most on the channel page and in search. Fill them anyway, every time.
- **Fields:** a keyword title (100 characters at most), a description, 3 or more tags, the designed cover as the thumbnail, `#Shorts`.
- **Measure (YouTube Studio, Reach):** viewed versus swiped away, average percent viewed.

## TikTok
- **Rewards:** completion and rewatches, then shares and comments. The first second matters most.
- **Fields:** the caption with at least one hashtag; the cover frame.
- **Measure:** average watch time, completion, shares.

## X and Threads (text works best)
- **Rewards:** replies, above all a reply the author answers. Threads' leadership has said that a creator's replies are worth about as much as their posts. Engagement bait ("comment below", "tag a friend") can backfire; a real question does not. A link in the main X post cuts reach and costs more through the API, so the publisher refuses links on X.
- **A good post:** stands alone; a plain take; one specific question that is cheap to answer ("which would you use?"); the facts and sources in the replies; one hashtag at most. On Threads the first hashtag becomes the post's topic.
- **Voice:** a person posting, never the reel's script re-cut. X allows 280 characters a post, Threads 500. Write the X and Threads versions differently.
- **When to post there:** these channels reward replies, so a reel gets X or Threads text only when at least two of these are true: (1) it is timely (news, a release); (2) there is a take to state in one sentence; (3) there is a cheap question people can answer in a few words; (4) people already argue about the topic. Skip evergreen how-tos, reels whose value is the visuals, and posts that would only say "here is what happened".
- **How:** a text thread is `out/platforms/x-text.txt` and `threads-text.txt` (one post per paragraph), scheduled with `node publisher/scripts/schedule.mjs reels/<slug> --text-thread --at <time> --preview`, then `--yes` after the owner's yes to the exact posts. A brand that never posts the video there lists them in `brand.json` -> `posting.text_only`.
- **After posting:** answer replies in the first hour (drafts for the owner's yes, house rule 6).
- **Measure:** replies, reposts, profile clicks, and whether the brand answered.

## Per reel, before it is scheduled (Claude runs this list)
1. The story-loop check on the script (`docs/story-loop.md`).
2. The first 3 seconds: would a stranger stop? If the first spoken line is a label ("news you missed"), rewrite it into the claim or the tease.
3. The ask fits the reel and the platform (house rule 4).
4. The fields table that `schedule.mjs` prints: every field filled on every platform.
5. News reels go out the same day; say how old the news is.
6. X and Threads: only when the reel passes two of the four tests above; new text in a person's voice with one real question; the owner says yes before posting.
7. After 24 hours and after 7 days: read each platform's own measure (`/analytics-readout`) and write what changed into the brand's learnings.
