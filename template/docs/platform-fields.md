# Every field, every platform

The rule: **no post goes out with a field empty.** This is the list. `publisher/scripts/schedule.mjs` builds the table for every reel, prints it in the summary, and stops the real run when a **CHECKED** field is empty. Claude fills these when it writes the platform texts (`/caption-and-hashtags`, `/reel-repurpose`), never after the post is live.

Status: **FILLED** (the publisher sends it), **CHECKED** (the scheduler refuses an empty one), **MANUAL** (the API cannot set it: done in the app), **GAP** (the API takes it; the publisher does not send it yet), **AUTH** (needs a sign-in with a wider permission).

## Instagram reel
| Field | Source | Status |
|---|---|---|
| Video | the Gate C file | FILLED |
| Caption | `out/caption.txt`: a first line under 125 characters, the body, the hashtags | FILLED, CHECKED |
| Hashtags (1 to 5) | in the caption | CHECKED (none, or more than 5, stops the run) |
| Cover image | `out/cover.jpg`, the one recorded at Gate C | FILLED, CHECKED |
| Share to feed | on | FILLED |
| AI info label | the brand's setting (`INSTAGRAM_AI_LABEL`) | FILLED |
| First comment | `out/first-comment.txt`: a keyword ask, or one real question | FILLED when the file exists (pin it by hand: the API cannot pin) |
| Collaborators, location | optional (`--collab`, `--location`) | optional |
| Alt text | not available for reels | MANUAL |

## Facebook reel (Page)
| Field | Source | Status |
|---|---|---|
| Video | the Gate C file | FILLED |
| Description | `out/caption.txt`, or `out/platforms/facebook.txt` | FILLED, CHECKED |
| Thumbnail | `out/cover.jpg`, set as the preferred one | FILLED, CHECKED |
| Title, location, tags | not in the reels API | MANUAL |

## YouTube Short
| Field | Source | Status |
|---|---|---|
| Title (100 characters at most) | the first line of `out/platforms/youtube.txt` | FILLED, CHECKED |
| Description | the rest of that file (`#Shorts` added) | FILLED, CHECKED |
| Tags (at least 3) | a `Tags: a, b, c` line and the #hashtags of that file | FILLED, CHECKED |
| Thumbnail | `out/cover.jpg` (a channel not yet verified for custom thumbnails is refused by YouTube; that is written down and the upload stays) | FILLED, CHECKED |
| Category | `YT_CATEGORY_ID` in the publisher (default 22, People and Blogs; 28 is Science and Technology) | FILLED |
| Language and audio language | `YT_LANGUAGE` (default `en`) | FILLED |
| Privacy, audience (made for kids) | public; not made for kids | FILLED |
| Altered or synthetic content | an explicit yes or no from the brand's AI setting | FILLED |
| Licence, embedding, public view counts | standard licence, on, on | FILLED |
| Subtitles, playlist | need a wider permission | AUTH |

## TikTok
| Field | Source | Status |
|---|---|---|
| Video | the Gate C file (a draft in the TikTok inbox until the app is audited) | FILLED |
| Caption | `out/caption.txt` or `out/platforms/tiktok.txt` | FILLED, CHECKED |
| Hashtags (at least 1) | in the caption | CHECKED |
| Privacy, comments, duet, stitch | the draft, or the chosen level; all allowed | FILLED |
| Cover | TikTok takes a frame time, not an image (`--thumb-offset`) | GAP |

## Threads
| Field | Source | Status |
|---|---|---|
| Text (500 characters a post) | `out/platforms/threads.txt`, or `threads-text.txt` for a text thread | FILLED, CHECKED |
| Topic | the first hashtag becomes the topic | CHECKED (needs at least 1 hashtag) |
| Thread (several posts) | `threads-text.txt`, one post per paragraph, `--text-thread` | FILLED |

## X
| Field | Source | Status |
|---|---|---|
| Text (280 characters a post, no link) | `out/platforms/x.txt`, or `x-text.txt` for a text thread | FILLED, CHECKED |
| Thread (several posts) | `x-text.txt`, one post per paragraph, `--text-thread` | FILLED |
| Hashtag | one, optional | optional |

## Adding a field
When a platform adds a field, or one turns out to be missing: add a row here, make the publisher send it, and add it to the `need(...)` list in `schedule.mjs` so an empty one stops the run.
