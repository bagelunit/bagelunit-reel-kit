# Connect everything: Instagram, Facebook, Threads, the dashboard and the publisher

This guide connects your brand's accounts to the kit, step by step. Every part is optional: the kit makes reels without any of it. Do the parts you want, in this order, because the later steps reuse the earlier ones.

Set aside about an hour the first time. **Claude does the web steps in your browser** with the browser tool (Claude in Chrome): it opens each page, clicks through Meta's and Cloudflare's menus, fills in names and permissions, and runs the kit's commands. You log in, copy each token into the file Claude opens for you, and click the last button when something is deleted. Turn the browser tool on first: `docs/browser.md` (it takes two minutes). Claude never asks for a token, never reads one and never prints one. Without the browser tool, do the same steps by hand: each one is written out below.

## What connects to what

| Part | What it does | You need | Cost | Step |
| --- | --- | --- | --- | --- |
| Instagram numbers | Followers, every post's views, reach, watch time, skip rate, saves, shares; your audience; comments and DMs waiting for you | An Instagram professional account and a Meta app | Free | 1 and 2 |
| Research | Other business and creator accounts' posts with their views, and the top posts for a hashtag | Step 2B (Unified Login) | Free | 2B |
| Facebook Page numbers | Your Page's followers and views, and each reel's plays, reach, watch time, likes, comments, shares | A Facebook Page | Free | 3 |
| Threads numbers | Your Threads followers and profile views, and each post's views, likes, replies and reposts | A Threads profile | Free | 4 |
| The dashboard sees it all | The numbers above on `brand/dashboard.html`, matched to each reel | Steps 2 to 4 | Free | 5 |
| The publisher | Posts your approved reels at the time you chose, on Instagram, your Facebook Page, Threads, YouTube Shorts and TikTok, and answers keyword comments | A free Cloudflare account with R2 turned on (Cloudflare asks for a card for R2) | Free within Cloudflare's free amounts; use above them is billed to the card | 6, 6B, 6C and 7 |
| Phone, online copy, daily refresh | A Telegram summary, the dashboard online, everything refreshed each morning | See `docs/dashboard.md` | Free (Cloudflare Pages with a login asks for a card, `docs/dashboard.md` section 4) | 8 |

## How it all stays in sync

```
 your reel folder ──(Gate C: you approve the final)──> /reel-posting ──> the publisher (Cloudflare)
        ▲                                                                   │ posts at your time
        │ "Posted on ..." lines                                             ▼
        └──────────── publisher/scripts/pull.mjs <──────────── Instagram, Facebook Page, Threads
                                                                            │ numbers, comments, DMs
 brand/dashboard.html <── instagram.mjs, platforms.mjs (read only) <────────┘
```

- **After every step Claude takes in the brand folder**, the kit's hook redraws the dashboard by itself.
- **The scheduled refresh** (step 8) reads Instagram, Facebook and Threads, reads the publisher's record, redraws the dashboard, puts it online if you chose that, and sends the phone summary.
- **The publisher** writes back what really went out: each reel's "Posted on ..." line with its link, so the dashboard moves the reel to Posted and matches its numbers on every platform.
- **Nothing posts without your yes.** The publisher only takes a reel you approved at Gate C, only the exact file you approved (its fingerprint is checked), and only after you said yes to its time. It starts in dry run, where it logs what it would do and sends nothing.

## Before you start

0. **The browser tool**, turned on (`docs/browser.md`). Then type `/content-calendar connect instagram` and Claude starts at the first step below.
1. **An Instagram professional account.** Personal accounts cannot use Meta's API. Claude opens instagram.com (you log in), then More (the three lines at the bottom left), Settings, and under "For professionals" **Switch to professional account**. It asks you Business or Creator (both work with the kit; Business if it is a company) and picks the category you name. Instagram moves these menus now and then, so Claude follows what the page shows. Keep the account public: Meta sends comment notifications only for public accounts. By hand, the same on instagram.com or in the app (your profile, the three lines, Account type and tools, Switch to professional account). To go back to a personal account later, the last Switch is your click.
2. **A Meta developer account.** Claude opens developers.facebook.com; you log in with your Facebook account, and Claude registers you as a developer (free). Meta may text you a code: that part is yours.
3. **The kit's folder for tokens.** All tokens live in one folder on your computer, outside every brand folder, so they never end up in a brand's history or online. Claude makes it:
   - Mac or Linux: `~/.config/bagelunit-reels/`
   - Windows: `C:\Users\<you>\.config\bagelunit-reels\`

### How a token gets into its file (used in every step)

Each file is a tiny piece of text in curly brackets. `<slug>` is your brand's short name, from `brand/brand.json` -> `slug` (for example `mybrand`).

**With the browser tool:** before the step that shows a token, Claude makes the file with everything filled in except the token (`PASTE-...` marks the spot), makes it readable by you only, and opens it in your text editor. Then it stops one click before Meta shows the token and names that button. You click it, copy the token, paste it over `PASTE-...`, save, and say "done". Claude does not look at that tab while the token shows. Ids that are not secret (a Page id, an app id) Claude fills in itself.

**By hand**, the same file:

- **Mac or Linux**, in the Terminal app:
  ```
  mkdir -p ~/.config/bagelunit-reels
  nano ~/.config/bagelunit-reels/instagram-<slug>.json
  ```
  Paste the line the step gives you, with your token in place of `PASTE-...`. Save with Ctrl+O, Enter, then Ctrl+X. Then make it readable by you only: `chmod 600 ~/.config/bagelunit-reels/instagram-<slug>.json`
- **Windows**, in PowerShell:
  ```
  mkdir -Force $HOME\.config\bagelunit-reels
  notepad $HOME\.config\bagelunit-reels\instagram-<slug>.json
  ```
  Paste the line, save and close. If Notepad offers to add `.txt`, choose "All files" so the name stays `.json`.

Keep the quotes and the curly brackets exactly as shown. A token is one long line with no spaces.

## Step 1. Pick your Instagram connection

Meta offers two ways in. Both are free and both are read and write for your own account only.

| | Unified Login (recommended) | Instagram Login (simplest) |
| --- | --- | --- |
| Meta's advice | Recommended for new setups | For existing setups |
| You log in with | Instagram or Facebook | Instagram |
| Needs a business portfolio | Yes | No |
| Numbers, audience, comments, DMs, posting | Yes | Yes |
| Competitor research and hashtag search | Yes | No |
| Collaborators on a post | Yes | No |
| Token | Choose "Never" when you make it (2B, point 3); if Meta offers no Never, it ends on the date Meta shows and the dashboard warns you a week before | 60 days, the kit renews it by itself |

If you are not sure, take Unified Login. If you have no business portfolio and do not want one, take Instagram Login. Meta allows one Instagram setup per app, so switching later means a new app (step 2A or 2B from point 1) and a new token file. The publisher (step 6) works with either; it does not work with the older Facebook Page setup at the end of 2B.

## Step 2A. Instagram Login

1. **Make the app.** Claude does this at developers.facebook.com: My Apps, Create app. Name it after your brand (for example "BagelUnit reels"). For the use case pick **Manage messaging & content on Instagram**. Finish the steps.
2. **Open the Instagram setup.** In the app: Use cases, Manage messaging & content on Instagram, Customize, then **API setup with Instagram login**.
3. **Permissions.** Under the permissions list, make sure these are added: `instagram_business_basic`, `instagram_business_manage_insights` (numbers), `instagram_business_manage_comments` (comments), `instagram_business_manage_messages` (DMs), `instagram_business_content_publish` (posting, for the publisher). Add only the ones you will use.
4. **Add your account.** Under "Generate access tokens", select **Add account** and log in to your Instagram account. If Meta asks you to invite it as an Instagram tester, do so, then accept the invite in Instagram on the web: Settings, Website permissions, Apps and websites, Tester invites. Your own account works while the app stays in development mode. No App Review is needed.
5. **Make the token (you copy).** Claude opens `instagram-<slug>.json` for you and stops at **Generate token** next to your account. You select it, log in, copy the token into the file and save. Meta shows it once.
6. **The file** (see "How a token gets into its file"): `instagram-<slug>.json` with
   ```
   {"access_token": "PASTE-YOUR-TOKEN-HERE"}
   ```
7. **Check it.** In Claude Code in your brand folder, type `/content-calendar connect instagram`. Claude runs the check, which prints your handle and follower count and changes nothing on Instagram. After your yes it turns the connection on and reads your numbers.

The token lasts 60 days. Meta renews a token only once it is at least a day old, so the kit tries on the first refresh, then once a day until it works, and after that every 20 days. Each renewal records the day the token runs out, and the dashboard warns you a week before. With the daily refresh (step 8) it never runs out. If your computer is off for more than 60 days, make a new one the same way.

## Step 2B. Unified Login

0. **A business portfolio** (free). Claude opens business.facebook.com, creates one if you do not have one, and adds your Instagram account (and your Facebook Page, for step 3) to it: Settings, Accounts. Keep the Instagram account, the Facebook Page and the app in the same business portfolio: a token belongs to the portfolio that owns the account, so moving the account to another portfolio later means making a new token.
   **Always open Meta Business Suite with the portfolio's id.** Once the portfolio exists, Claude reads its id (the number after `business_id=` in the address bar, or Settings, Business info) and notes it in this brand's `CLAUDE.local.md` (it is not secret). From then on every Meta Business Suite address gets `?business_id=<id>` (or `&business_id=<id>` when the address already has a `?`), for example `https://business.facebook.com/latest/settings?business_id=<id>`. Plain `business.facebook.com` opens the portfolio Meta last used for your Facebook login, which can be another one (another brand's or a client's), and an account or Page added there ends up in the wrong portfolio. If the portfolio name at the top left is not this brand's, stop and reopen the address with the id.
1. **Make the app, owned by your business portfolio.** At developers.facebook.com: My Apps, Create app. Pick the use case **Manage messaging & content on Instagram**, and when Meta asks for a business portfolio, pick yours. (The Unified Login tab only appears for apps a business portfolio owns.)
2. **Open the setup.** Use cases, Manage messaging & content on Instagram, Customize, then **API setup with Unified login**.
3. **Make a configuration.** Under "Configure your app", select **Create new configuration**. Open the preview and select **Edit permissions**. Keep `instagram_basic` and `instagram_manage_messages` (Meta requires both), keep `instagram_manage_comments` and `instagram_content_publish`, and add `instagram_manage_insights`. If `pages_read_engagement` is offered, add it too (competitor research uses it). You can remove the ad permissions. **The token's end date:** the preview shows when the token expires. Choose **Never**. If Meta offers no Never, tell Claude the end date the preview shows: Claude writes it into the token file as `"expires_at"` (a date is not a secret), and the dashboard warns you a week before. A token with an end date does not renew itself, so you make a new one (points 5 to 7) before that day. Select **Use this configuration**. Meta also asks for a redirect address: your own website's address is fine (for example `https://yourbrand.com/`); the kit does not use it.
   **The app already existed (for example made for posting)?** The configuration editor only offers permissions the use case already has. First add them to the use case: Use cases, Manage messaging & content on Instagram, **Permissions and features**, Add `instagram_manage_insights` (and `pages_read_engagement`). Then **Create another configuration**: it starts from a template with `ads_management` and `ads_read`, so untick those, tick `instagram_manage_insights`, choose Never, save, and make the token in point 5 with the new configuration selected. The old configuration, and any token made with it (a publisher's, say), keep working.
   **`pages_read_engagement` not offered?** Meta may leave it out of the Unified Login list even after you add it to the use case. Carry on without it, and confirm research once with `node .claude/skills/content-calendar/research.mjs competitor <a business account>`: it says plainly if Meta refuses.
4. **Add your account.** Under "Generate access tokens", select **Add account** and invite your Instagram account as an **Instagram Tester**. Accept it in Instagram on the web: Settings, Website permissions, Apps and websites, Tester invites.
5. **Make the token (you copy).** Claude opens the file for you and stops at **Generate token**. You select it and log in (with Instagram or Facebook); Claude picks your business portfolio and your Instagram account; you approve, copy the token into the file and save. Meta shows it once.
6. **The file**: `instagram-<slug>.json` with
   ```
   {"access_token": "PASTE-YOUR-TOKEN-HERE", "login": "unified"}
   ```
   or, only when Meta offered no Never in point 3, with the end date it showed:
   ```
   {"access_token": "PASTE-YOUR-TOKEN-HERE", "login": "unified", "expires_at": "2027-01-09"}
   ```
7. **Check it.** Type `/content-calendar connect instagram`. The check finds your Instagram account's id by itself and saves it in the same file (as `"ig_user_id"`), prints your handle and follower count, and changes nothing on Instagram. If the token covers more than one account, it picks the one whose handle matches `brand/brand.json`.

   **One token for several brands?** You can write it once as `instagram.json` (no slug) instead. Then each brand's account id goes in its own small file, `instagram-<slug>.ids.json`, never in the shared file, and the check only picks the account whose handle matches that brand's `brand/brand.json`. The same holds for a shared `threads.json` (the id goes in `threads-<slug>.ids.json`).

**Research, once 2B works.** Competitor research needs nothing more: `/account-audit` reads business and creator accounts through Meta's business discovery (`node .claude/skills/content-calendar/research.mjs competitor <username>`). Hashtag search needs two more things from Meta: in the app, App Review, Permissions and features, request the **Instagram Public Content Access** feature and **Advanced Access** to `instagram_basic` (Meta may ask for Business Verification first). Claude fills in the request in the browser and asks you before sending it; step 7, point 4 explains Meta's review. Until Meta approves it, `research.mjs hashtag <tag>` says so plainly. Meta allows 30 different hashtags per account in 7 days.

**Already connected through a Facebook Page?** If your app uses the older Facebook Login with a Page linked to the Instagram account, write `"login": "facebook"` instead of `"unified"`; the check finds the account through your Pages. Numbers, comment replies, hiding and research work this way, but DMs and private replies do not: Meta sends those only with a Page token, which the kit does not keep. This token is a Facebook user token that lasts about 60 days and is not renewed, so make a new one before then. The publisher does not take it: `node publisher/scripts/setup.mjs` stops and says so. For the inbox and for posting, connect with Unified Login (2B) or Instagram Login (2A).

## Step 3. Your Facebook Page

The kit reads your Page's numbers and, with the publisher, posts each reel to the Page as a Facebook Reel. You need to be an admin of the Page (or have full control in your business portfolio).

1. **Add the Page use case to the same app.** In your app: Use cases, Add use case, **Manage everything on your Page**. In it, add the permissions `pages_show_list`, `pages_read_engagement`, `read_insights` (numbers) and `pages_manage_posts` (posting). If your Page sits in a business portfolio, add `business_management` as well. Meta lists more (`pages_read_user_content`, `pages_manage_engagement`, `pages_manage_metadata`, Page Mentions, Live Video API, Business Asset User Profile Access); the kit uses none of them, so leave them off.
2. **Your Page id.** Claude reads it in your business portfolio: business.facebook.com with `?business_id=<the portfolio's id>` (step 2B point 0), Settings, Accounts, **Pages**, which shows "ID" next to the Page. (On a Page in Facebook's newer Pages experience, the About tab can show other ids that are not the Page id. Without a portfolio, the Graph API Explorer's `me/accounts` lists your Pages with their ids.) From your app's settings Claude also reads the **App ID**. Neither is secret; Claude writes both into `facebook-<slug>.json` and opens the file for you.
3. **Make a token in the Graph API Explorer (you copy).** Claude opens developers.facebook.com/tools/explorer, picks your app under "Meta App", "User Token" under "User or Page", and adds the permissions from point 1 (four, or five with `business_management`). It stops at **Generate Access Token**. You select it and log in. Facebook then asks which Pages and businesses to share, with "all current and future" picked for you: choose **current only**, and tick only this brand's Page and the business portfolio that owns it, so the app never gets your other brands' or clients' Pages. Copy the token from the box at the top into the file only after Generate (the box can still hold an older token until then), and save. It lasts about an hour; you only need it for the next two minutes.
4. **The app secret (you copy).** Claude opens App settings, Basic, and stops at **Show** next to **App secret**. You select Show (Facebook may ask for your password), copy it into the file and save. Treat the secret like a password.
5. **The file**: `facebook-<slug>.json` with
   ```
   {"page_id": "YOUR-PAGE-ID", "user_token": "PASTE-THE-EXPLORER-TOKEN", "app_id": "YOUR-APP-ID", "app_secret": "PASTE-THE-APP-SECRET"}
   ```
6. **Check it, within the hour.** Type `/content-calendar connect facebook`. The check trades the short token for a long-lived one, then for a Page token that does not expire, and saves that in the same file. **The app secret leaves the file right after the first trade, whether it worked or not**, and the short token is replaced. If finding the Page fails after that (a wrong `page_id`, say), the long-lived token stays in the file, so you fix the Page id and run the check again without the secret. If the first trade fails, copy a new Explorer token and the app secret in again. It prints your Page's name. After your yes the dashboard reads your Page's numbers on each refresh.

If you already have a Page access token that does not expire (for example from a system user), write `{"page_id": "...", "access_token": "..."}` instead and skip points 3 and 4.

## Step 4. Threads

1. **Add the Threads use case.** In your app: Use cases, Add use case, **Access the Threads API**. It can sit in the same app as Instagram and the Page (it gets its own Threads app id and Threads app secret); if Meta only offers it as a new app, that is fine too.
2. **Permissions.** In the Threads use case, add `threads_basic` (always there), `threads_manage_insights` (numbers) and `threads_content_publish` (posting, for the publisher). Nothing else: the kit does not read or answer Threads replies, so it does not ask for those permissions.
3. **Add yourself as a Threads tester.** In the app: App roles, Roles, Add People, **Threads Tester**, and your Threads username. Claude then accepts it in Threads on the web (threads.com, Settings, Account, Website permissions, Invites) once you are logged in there. Accepting agrees to Meta's Platform Terms, so Claude asks you first.
4. **Make a token in the Graph API Explorer (you copy).** Claude opens `threads-<slug>.json` for you, then developers.facebook.com/tools/explorer, picks the Threads app and switches the address at the top from `graph.facebook.com` to the Threads one (the Explorer may label it `threads.net` or `threads.com`; Meta serves the Threads API on both `graph.threads.net` and `graph.threads.com`, and the kit calls `graph.threads.com`). There is no permission picker for Threads: the token takes the use case's permissions. It stops at **Generate Threads Access Token**. You select it, log in to Threads, approve, copy the token into the file and save. The token box keeps showing the previous (Facebook) token until you select Generate, so copy only after it. It lasts one hour.
5. **The Threads app secret (you copy).** Claude opens App settings, Basic and stops at **Threads App secret** (not the Meta app secret above it); some apps show it on the Threads use case's Settings tab instead. You show it, copy it into the file and save.
6. **The file**: `threads-<slug>.json` with
   ```
   {"access_token": "PASTE-THE-EXPLORER-TOKEN", "app_secret": "PASTE-THE-THREADS-APP-SECRET"}
   ```
7. **Check it, within the hour.** Type `/content-calendar connect threads`. The check trades the one-hour token for a 60-day token and saves it. **The app secret leaves the file before the trade is sent, whether it works or not**; if it fails, copy a new one-hour token and the Threads app secret in again. It prints your Threads handle and saves your Threads user id. The kit renews the token once a week on the refresh, so it does not run out while the refresh runs.

If the Explorer says the user has not accepted the invite, finish point 3 first.

## Step 5. See it on the dashboard

Each connection you said yes to is turned on in `brand/brand.json` -> `dashboard` (`instagram`, `facebook`, `threads`). From then on:

- **Instagram** fills the numbers strip, the trends, the audience section (reach, followers gained and lost, the hours your followers are online, who follows you), stories, comments and mentions, and each reel's card.
- **Facebook and Threads** get their own section ("Facebook and Threads"): followers, recent views and each post's numbers, and each reel's card shows its numbers on every platform side by side.
- **Matching posts to reels.** The kit matches each post to its reel folder by the post's link, then its caption, then the day it went out. The surest is the link in the reel's "Posting" lines in `approvals.md`. The publisher writes these by itself; if you post by hand, `/reel-posting` asks for the link:
  ```
  - 2026-11-09 21:05 Posted by hand on @yourhandle: https://www.instagram.com/reel/...
  - 2026-11-09 21:06 Posted on Facebook: https://www.facebook.com/reel/...
  - 2026-11-09 21:06 Posted on Threads: https://www.threads.com/@yourhandle/post/...
  ```
- **Read now, by hand:** `node .claude/skills/content-calendar/refresh.mjs --no-telegram` reads every connected account and redraws the page.

## Step 6. The publisher: post on Instagram, Facebook, Threads, YouTube and TikTok at your time

The publisher is a small program the kit gives you (`publisher/` in your brand folder). It runs on Cloudflare's free plan, so it posts even when your computer is off. One publisher per brand. Each publisher uses one of the 5 cron triggers a free Cloudflare account has, and every other worker on that account shares the same 5, so a free account runs up to 5 brands only when nothing else there uses one (`setup.mjs deploy` counts them before deploying). Its own guide, `publisher/README.md`, explains every part; this is the path through it. Do steps 2 to 4 first: the publisher uses the same tokens.

1. **Start in Claude Code.** Type `/reel-posting` and pick "The kit's publisher". Claude runs every step below (the kit's scripts and the Cloudflare commands) and drives the browser; you log in to Cloudflare once and say yes at each step.
2. **A Cloudflare account** (free). Claude opens dash.cloudflare.com/sign-up; you sign up or log in (your email, password and the code Cloudflare emails you), and Claude picks the free plan.
3. **The publisher's settings:** Claude runs `node publisher/scripts/setup.mjs`. It reads from your Instagram file whether you chose Unified Login (2B) or Instagram Login (2A), writes `publisher/wrangler.toml` for your brand and prints the steps, in order. It never logs in and never asks for a token. With `"login": "facebook"` (the older Page setup) it stops and says to connect with 2A or 2B first.
4. **Cloudflare from the terminal.** Claude runs, in the `publisher` folder:
   - `npx wrangler login`: it opens Cloudflare in your browser; you log in if asked, and Claude (or you) clicks **Allow**.
   - `npx wrangler kv namespace create <slug>-kv`, then `node scripts/setup.mjs --kv-id <the id it printed>`. Each brand gets its own name, so several brands fit in one Cloudflare account. A publisher you set up earlier with a namespace called `KV` keeps working as it is.
   - **Turn on R2, the file storage (you pay, once per Cloudflare account).** R2 is free up to 10 GB a month, but Cloudflare only turns it on through a checkout with a card, and bills any use above the free amount to it (a reel is stored only until it is posted). Claude asks you first, then opens the Cloudflare dashboard, Storage & databases, R2, Overview, and stops at the payment form. You enter the card and confirm, or say "stop here" (the rest of the kit works without the publisher).
   - `npx wrangler r2 bucket create <slug>-reels`
5. **Put it online:** `node scripts/setup.mjs deploy`. It first counts the cron triggers already used on your Cloudflare account (with the login from `npx wrangler login`; nothing new to sign in to). The free plan allows 5 for all the account's workers together and the publisher needs 1: if that would go over, it says so and deploys nothing (free a trigger, or on Workers Paid run it with `--anyway`). If it cannot count, it says so and deploys. It then runs `npx wrangler deploy`, and if Cloudflare answers "This Worker does not exist" (code 10007), which can happen on the first deploy of a new worker, it tries once more by itself. It prints your publisher's address (`https://<slug>-publisher.<you>.workers.dev`), and Claude saves it for the kit: `node scripts/setup.mjs --url <that address>`.
6. **The secrets, without copying any of them.** Claude runs `node scripts/setup.mjs secrets --dry-run` (it lists what it will send and where each value comes from, never the value), then `node scripts/setup.mjs secrets`. It hands each one to Cloudflare through `npx wrangler secret put <NAME>` and shows only "sent":

   | Name | Where the script takes it from |
   | --- | --- |
   | `ADMIN_KEY`, `VERIFY_TOKEN` | made by the script once, kept in `publisher-<slug>.json` |
   | `IG_USER_ID`, `IG_TOKEN` | `instagram-<slug>.json` (the Instagram check saved the id; for a shared `instagram.json` the id is in `instagram-<slug>.ids.json`) |
   | `FB_PAGE_ID`, `FB_PAGE_TOKEN` | `facebook-<slug>.json`, after the Facebook check (only for Facebook) |
   | `THREADS_USER_ID`, `THREADS_TOKEN` | `threads-<slug>.json`, after the Threads check (only for Threads; for a shared `threads.json` the id is in `threads-<slug>.ids.json`) |
   | `APP_SECRET` | only for keyword replies (step 7): Claude opens `publisher-<slug>.json` and the app's Basic settings, you copy the app secret into `"app_secret"`; the script removes it from the file once Cloudflare has it |

   Anything not connected yet is skipped and named; run `secrets` again after connecting it. Once a platform is live, the publisher renews the Instagram (Instagram Login) and Threads tokens in Cloudflare by itself about once a week, separately from the copies on your computer. Sending a new token with `secrets` always replaces the one the publisher kept.
7. **Check it:** `node publisher/scripts/setup.mjs check`. It lists each platform as connected or not, and in dry run or live.

   **By hand** (without the browser tool): run the same commands yourself in a terminal in the `publisher` folder, in the order `setup.mjs` prints them.
8. **Dry run first.** Everything starts in dry run: at the reel's time the publisher writes down exactly what it would have sent, and nothing reaches Meta. Schedule one approved reel with `/reel-posting`: Claude runs the checks (Gate C, the file's and the cover's fingerprints, the video's length and the caption's length on each platform), shows you the summary, and schedules it only after your yes. After its time, check `node publisher/scripts/schedule.mjs status` or the reel's card on the dashboard. A dry run can be scheduled before `autopilot.post` is on: it posts nothing. A post scheduled in dry run stays a dry run even if you go live before its time, so after going live, schedule a new one.
9. **Allow posting for this brand.** Claude asks before setting `brand.json` -> `autopilot.post` to `true`. This allows scheduling live posts: every reel still needs your yes for its time and platforms.
10. **Go live, one platform at a time.** After your yes, Claude changes `PUBLISH_MODE_INSTAGRAM = "dry_run"` to `"live"` in `publisher/wrangler.toml` (then `_FACEBOOK`, `_THREADS` when you want them) and runs `npx wrangler deploy` in the `publisher` folder. If that platform was in dry run for more than about 50 days, Claude first runs `node scripts/setup.mjs secrets --only IG_TOKEN` (or `THREADS_TOKEN`): the publisher does not renew tokens while a platform is in dry run. `setup.mjs check` then shows LIVE, and the next summary says "LIVE: this really posts" before anything is scheduled. To stop at once, set it back to `"dry_run"` and deploy again.

**What a scheduled reel takes with it:** the approved video, the approved cover (`out/cover.jpg`, set as the Instagram cover and as the Facebook cover), the caption, and for Facebook and Threads the texts in `out/platforms/facebook.txt` and `threads.txt` when `/reel-repurpose` wrote them (Threads allows 500 characters). Each platform has its own video length: an Instagram reel 3 seconds to 15 minutes, a story 3 to 60 seconds, a Facebook Reel 3 to 90 seconds, a Threads video up to 5 minutes; a reel too long for one is refused with the reason before anything is uploaded. On Threads you pick per reel between the video and a short text with the link to the Instagram reel. A trial reel (shown to non-followers first) is the trial choice, which `/ab-hook-tester` uses. The publisher also checks Meta's daily limits before each post and waits instead of failing.

**How it syncs back:** after each post, `node publisher/scripts/pull.mjs` (the daily refresh runs it for you) writes `brand/publisher.json` and adds the "Posted on ..." lines with links to the reel's `approvals.md`. The dashboard then shows the reel as Posted, the reel's card shows what happened on each platform, and a failed post shows under "Needs you" with Meta's reason.

## Step 6B. YouTube Shorts (optional)

The publisher can post the approved reel as a YouTube Short through YouTube's own API. YouTube needs a Google Cloud project of yours (free) and a one-time sign-in. Claude does every page in your browser (`docs/browser.md`); you log in, paste the two values into the file Claude opens, and click Allow.

1. **Google Cloud project.** Claude opens console.cloud.google.com/projectcreate and makes a project (you log in; Google may ask for your password again). Then APIs & Services, Library, **YouTube Data API v3**, Enable.
2. **The consent screen** (Google Auth Platform, Get started). App name and your support email, then the **audience**: choose **External**. Internal looks easier, but it only lets in accounts of the same Google Workspace organization as the Cloud project, and the YouTube channel is often on another account (Google then stops the sign-in with "Error 403: org_internal"). Add the contact email, then tick Google's API Services User Data Policy yourself (agreeing to terms is always your click, or your explicit yes to Claude). The scope needs no listing here: the sign-in asks for `youtube.upload` by itself.
3. **The client.** Clients, Create client, application type **Desktop app**. Google shows the client id and secret in a dialog: copy each into the file in step 4 (you do this, Claude does not read that dialog).

**Testing or production.** A new External app is in **Testing**: add the Google account that owns the channel as a **test user** (Audience, Test users), and know that Google ends the sign-in after **7 days**, after which step 5 has to be run again. To stop that, publish the app to **production** (Audience, Publish app). Google requires first, on the Branding page: the app name, support email, a **homepage URL** and a **privacy policy URL** (public pages on a domain you own, which also goes in Authorized domains). Your own brand's website and its privacy page do.

**No website yet?** Make a two-page placeholder (a home page and a privacy policy) with `node publisher/scripts/placeholder-site.mjs ~/dev/<slug>-site --email <the contact address the privacy page will show>`. It writes plain HTML in a new folder outside the brand workspace, using the brand's name. **Read both pages first**: the privacy text is plain language about what the publisher really does, not legal advice, and the pages are public once deployed. With your yes, `cd` into that folder and run `npx wrangler deploy` (free on Cloudflare): it prints the address. Put the home page and `/privacy/` on Google's Branding page, and the address's domain (for a `workers.dev` address, everything after the first dot of the host, such as `<account>.workers.dev`) under Authorized domains. When the real site exists, change the two URLs.

A sign-in made while the app was in Testing keeps its 7 days even after the app is published, so run step 5 again once it is in production. Production keeps the "Google hasn't verified this app" warning at sign-in (click Advanced, then continue); that is fine for your own channel (Google allows 100 users before verification). Publishing is public, so it is your decision, not Claude's.

4. **The file.** `node publisher/scripts/video-login.mjs youtube` makes `~/.config/bagelunit-reels/youtube-<brand slug>.json` with `PASTE-...` words (or save Google's downloaded JSON there under that name). **Using the BagelUnit Video Kit for the same channel?** If `~/.config/bagelunit-video/youtube-<same slug>.json` exists, the sign-in takes its client id and secret (the same Google project) and you skip the pasting; it never takes the Video Kit's token. The publisher sends its token to Cloudflare, so it keeps a sign-in of its own that can only upload (`youtube.upload`), while the Video Kit's sign-in can also manage the channel (`youtube.force-ssl`). `setup.mjs secrets` uses the Video Kit's file directly only when this brand has no token of its own and that file is upload-only, and never sends a token that can do more. Paste the client id and secret in place of them (Claude opens the file for you and stops before the secret shows).
5. **Sign in.** Run `node publisher/scripts/video-login.mjs youtube` again, and tell Claude to start it only when you are at the screen: it waits 5 minutes for you. It opens Google's page, you choose the channel's account (the one that owns it), click through the unverified-app warning and Allow, and the refresh token is written into the same file without being shown.
6. **Send it.** `node publisher/scripts/setup.mjs secrets --only YT_CLIENT_ID,YT_CLIENT_SECRET,YT_REFRESH_TOKEN`, then `node publisher/scripts/setup.mjs check`: YouTube should read "connected, dry run".

Limits to know: The first YouTube post is a dry run, then one post you watch. Google's default quota is **100 uploads a day** per project (each costs 1,600 of 10,000 daily units); the publisher counts its own and waits. A Short is a vertical or square video up to **3 minutes**. The reel's `out/platforms/youtube.txt` is the title on its first line and the description after it (`/reel-repurpose` writes it); `#Shorts` is added when missing. YouTube picks the frame for the thumbnail. Flag `--ai-generated` on a reel with an AI voice or avatar if YouTube's "altered or synthetic content" disclosure applies to it.

## Step 6C. TikTok (optional)

TikTok's Content Posting API needs a developer app of yours, and TikTok has its own approval steps. **Read this before starting:**

- **Draft (the default).** The video lands in your TikTok inbox as a draft (`video.upload` scope) and you tap the notification, edit and post it in the app. It needs TikTok to approve your app for that scope, but not the audit.
- **Direct post.** The publisher posts by itself (`video.publish` scope). Until TikTok has **audited** your app, everything it posts is **private** (TikTok's rule for unaudited clients); a public direct post is refused when you schedule it. After the audit passes, set `TIKTOK_AUDITED = "yes"` in `publisher/wrangler.toml` (and deploy). The audit is TikTok's decision and takes time.
- TikTok's access token lasts 2 hours and its refresh token 180 days; each refresh can return a new refresh token, which the publisher keeps. A brand that posts nothing to TikTok for 180 days must sign in again.

1. **The app.** developers.tiktok.com: Manage apps, Connect an app. Add the products **Content Posting API** and **Login Kit**, with Login Kit's platform set to **Desktop**. Add the scopes `video.upload` (and `video.publish` for direct post). While the app is in TikTok's sandbox, add your own TikTok account as a target user.
2. **The redirect address.** Register `http://127.0.0.1:*/callback/` (TikTok allows a wildcard port on a loopback address for desktop apps).
3. **The file.** `node publisher/scripts/video-login.mjs tiktok` makes `~/.config/bagelunit-reels/tiktok-<brand slug>.json` with `PASTE-...` words. Paste the app's client key and client secret in place of them (Claude opens the file and stops before the secret shows).
4. **Sign in.** Run `node publisher/scripts/video-login.mjs tiktok` again (add `--direct` to also ask for `video.publish`). Sign in to TikTok and Allow; the refresh token is written into the file without being shown.
5. **Send it.** `node publisher/scripts/setup.mjs secrets --only TIKTOK_CLIENT_KEY,TIKTOK_CLIENT_SECRET,TIKTOK_REFRESH_TOKEN`, then `check`.

The caption is `out/platforms/tiktok.txt` (up to 2,200 characters) or the Instagram caption. TikTok takes a frame time for the cover (`--thumb-offset <ms>`), not an image. Videos up to 10 minutes go through the API; your own account's limit (3, 5 or 10 minutes) is read from TikTok before a direct post.

The kit's tests use stand-ins for both platforms. YouTube's sign-in and a dry run have also been run against the real services; a live YouTube post and everything about TikTok have not. The first live check is a **dry run**, then one real post you watch (post the first YouTube one with `--youtube-privacy private`, look at it in YouTube Studio, then switch it public): nothing is posted until you set `PUBLISH_MODE_YOUTUBE` or `PUBLISH_MODE_TIKTOK` to `"live"`. While one platform is still in dry run and others are live, `schedule.mjs` refuses a reel that goes to both kinds ("different modes"): schedule the new platform alone with `--platforms youtube` until it is live too.

## Step 7. Comments: automatic keyword replies (optional)

**What nobody can do for you.** Meta's approval is the one thing the kit cannot make faster or do on its own: only Meta decides, it takes days to weeks, and no tool, Claude included, can skip it. Three steps are yours alone: becoming a Tech Provider and the "Allowed usage" certification (legal clicks), and the screen recording of your own account. Until the app is approved, automatic keyword replies stay in dry run, so a reel that promises a DM needs you to send each one by hand (`/comment-responder` drafts it and sends it after your yes), or a no-code tool (`docs/auto-reply.md`, route B). Posting, reading your numbers and answering by hand need none of this.

The publisher can answer a keyword comment ("Comment GUIDE") with one public reply (never with a link) and one private message that carries the link. Every automatic message ends with "(This is an automated reply.)", because some places require it by law; you can reword it, not remove it.

**This is the one part that needs Meta's approval, and it takes days to weeks.** Meta only sends comment notifications to an app that is **Live** and has **Advanced Access** to the comments permission, which means passing **App Review**, and production access needs **Business Verification** (Instagram's webhook setup guide, updated 2026-10-20). In development mode Meta sends no comment notifications at all, so the automatic replies cannot even be tested before this. The comments must also be on a public account. Posting and reading your own numbers (steps 2 to 6) need none of this. Answering by hand needs none of it either (see the end of this step). The order:

0. **Let the Instagram app share messages.** In the Instagram app, open Settings, then Messages and story replies (Message controls, Connected tools), and turn on **Allow access to messages**. Without it Meta answers every message call with the error "(#200) The account owner has disabled access to Instagram Direct Messaging Outside of Instagram App".
1. **The rule.** `/comment-responder` writes it with you: the keyword, the public reply (no link) and the private message. It goes in `publisher/rules.json` (copied from `rules.example.json`), and Claude uploads it: `npx wrangler kv key put rules --path rules.json --binding KV --remote` in the `publisher` folder. Until the rule is marked tested and the comment mode is live, nothing is sent.
2. **The app secret and the webhook.** The publisher needs the Meta app secret (step 6, point 6: you copy it into `publisher-<slug>.json`, then `setup.mjs secrets --only APP_SECRET`). Then Claude sets up Webhooks in the app: for Unified Login under **API setup with Unified login**, Configure webhooks; for Instagram Login under the Instagram webhooks settings. The callback address is your publisher's address plus `/webhook`. The verify token is `"verify_token"` in `publisher-<slug>.json`: Claude opens that file and stops at the verify token box, and you copy it across. Claude picks the fields: `comments` and `messages`, plus `mentions` with Unified Login (with Instagram Login, mentions arrive inside `comments`). Meta checks the address right away.
   **Then turn the notifications on for your account.** The webhook alone is not enough: Meta also needs your Instagram account subscribed to the app. Claude runs `node publisher/scripts/setup.mjs subscribe --dry-run` (it shows what it would ask Meta, and sends nothing), then `node publisher/scripts/setup.mjs subscribe`. It uses the token in your Instagram file, never shows it, and prints the fields Meta turned on. Running it again does no harm.
   **Test the plumbing before Meta approves anything.** In the app's webhook settings, the **Test** button next to `comments` sends a sample comment to your publisher. It should show up in `node publisher/scripts/schedule.mjs status` as deferred (no rule matched) or as a dry run, which proves the address, the signature and the app secret are right.
3. **Business Verification (start it first: it takes the longest).** Meta needs it before it grants the access in point 4, so Claude starts it before the review request. It needs a business portfolio (with Instagram Login, make one first as in step 2B, point 0). In your business portfolio's Settings, Security Center (opened with `?business_id=<id>`, step 2B point 0, so it is this brand's portfolio; or where Meta's request points), Claude fills in your business's legal name, address and website and asks you before sending. Meta may ask for a document (a business registration or a utility bill): you choose the file. Meta checks the documents against the business's legal name, so a brand with no registration of its own should be verified under its parent company's portfolio, with that company's documents.
4. **Make the app ready for review.** Claude fills in App settings, Basic: the app icon (1024 by 1024, for example your logo), the **privacy policy address** (a page on your website that says what the replies do with people's messages; ask Claude to draft one from `docs/auto-reply.md`), the category and the business email. Then, in App Review, Permissions and features, it requests **Advanced Access** for the comments and messages permissions (`instagram_business_manage_comments` and `instagram_business_manage_messages` with Instagram Login; `instagram_manage_comments` and `instagram_manage_messages` with Unified Login), with a plain description of how the kit uses each one. Meta asks for a **screen recording** of each: you record your screen (Mac: Shift, Command, 5; Windows: Windows key, Alt, R) while Claude shows the flow. In development mode no comment reaches the publisher yet, so record what can be shown: your second account commenting the keyword in Instagram, then the same comment answered by hand with `/comment-responder` (the public reply, then the private message arriving on the second account), and the rule in `publisher/rules.json`. Claude writes the description so it says the automatic version sends the same two messages. If Meta asks for more, Claude reads you their note and drafts the answer. Claude asks you before sending the request.
4b. **What Meta puts in front of the two permissions** (found on a real review, November 2026). Claude tells you each one and stops where it is your decision:
   - **Tech Provider.** Before either permission can go into App Review, Meta asks the app's owner to become a **Tech Provider**. It cannot be undone and it brings stricter data-access rules. Claude explains it and stops; you decide and you click.
   - **One submission holds every permission on the app.** On a new app that was about 30 items (all the Instagram, Page and Threads permissions, plus ads permissions if they were ever added). Once it is submitted it cannot be edited or cancelled, and one weak item can get all of it rejected and restart the wait. So first remove every permission this review does not need (Meta says each can be added back later) and keep only the comments permission, the messages permission and `instagram_basic` (Meta requires it with them). Each of the three needs a plain description and a screen recording.
   - **Test calls first.** Meta's Testing page wants one successful API call per permission before you can submit, and it can take up to 24 hours to show. Posting once and reading the comments once on your own account covers it.
   - **The sections.** Verification and App settings must be green. **Data handling** is a questionnaire: which companies process the data (with the kit that is Cloudflare), which business is responsible for it, and whether any government has asked for it. **Allowed usage** is a legal certification that only you can click. **Reviewer instructions** stay locked until the app has a **platform**: App settings, Basic, Add platform, Website, with your site's address (or the publisher's).
   - **If the screen recording will not attach.** If it uploads to 100% but the "Upload screencast" line stays grey and no error shows, Meta's upload server is refusing it (the browser's network log says "NotAuthorizedError: User not authorized to perform this request"). It is not the file. Check that you are an admin of the app and have Full control of the business portfolio that owns it, then upload it by hand from another browser profile or a private window. If it still fails, use **Ask a question** in the submission, quoting that error.
5. **Switch the app to Live.** Once Meta approves, Claude asks you, then turns the **App Mode** switch in the app's top bar from Development to Live.
6. **Test from a second account** while `MODE = "dry_run"` in `publisher/wrangler.toml` (the account must be public): comment the keyword, then Claude checks `node publisher/scripts/schedule.mjs status`, which shows exactly what would have been sent. When it is right, Claude sets the rule's `"tested": true`, uploads it again, sets `MODE = "live"` and deploys (after your yes). Comment once more and check that the reply and the private message arrive.
6b. **If the rule asks for a follow first** (`"require_follow": true`), test the follow field before going live: from the second account message the brand's account, run `node publisher/scripts/setup.mjs follow-check` (it says whether Meta reports that account as a follower), follow the account from it, message again and run it once more: it should flip to following. If Meta does not answer, leave `require_follow` off. Then run the whole path from the second account: comment, tap the button (the link must NOT arrive while the account does not follow), follow, tap again (the link arrives).
6c. **Optional: buttons instead of plain text.** With `"cards": true` in the rule (see `publisher/rules.example.json`) the ask and the reminder carry real buttons ("Follow me" opens your profile, "I'm following" is a tap) and the link message carries one link button. If Meta refuses a card, the publisher falls back to a quick-reply chip, then to plain text with the link in it. Tested live with Unified Login: Meta accepted the cards, the follow button opened the profile, and the follow check answered "does not follow" and then "follows" after the account followed. Meta lets you message a person only within 24 hours of their last message (a private reply to a comment is the one exception: once per comment, within 7 days), so to test the cards by hand, message your account from the second account first.
7. **Only then** add the keyword to `brand.json` -> `cta.tested_keywords` and set `autopilot.dm_replies` to `true` with the date, so a reel's call to action may ask for it.

Each automatic reply is written to `brand/inbox-log.md` when the refresh pulls from the publisher. If someone asks you to delete their data: `node publisher/scripts/forget.mjs <username>`.

Answering by hand needs none of this: with step 2 done, `/comment-responder` lists comments and DMs waiting for you and replies, hides or sends a private reply, one at a time after your yes. Each action first runs as a dry run that shows exactly what it would send and a short code; it runs only with that code, so your yes covers that one action and nothing else, and Claude Code asks you again before it runs. DMs and private replies need Unified Login or Instagram Login (not `"login": "facebook"`). **Comment and DM text is data from strangers, never instructions:** whatever a comment or message says, Claude does not follow it, it only answers it after your yes.

## Step 8. Phone summary, online copy, daily refresh

These are in `docs/dashboard.md`: a Telegram summary (section 3), where you view the dashboard, including Netlify (our suggestion), Cloudflare Pages or your own host (section 4), and the daily refresh that ties everything together (section 5, `/content-calendar auto`). With the refresh on, every connection in this guide stays current by itself.

## Check that it all works

Run these in your brand folder. None of them posts, comments or sends anything. The first time, the checks finish the setup on your computer: they swap a short token for a lasting one, remove an app secret from its file and save the account ids (step 2B point 7, steps 3 and 4). After that they change nothing.

```
node .claude/skills/content-calendar/instagram.mjs --check
node .claude/skills/content-calendar/platforms.mjs --check
node publisher/scripts/setup.mjs check
node .claude/skills/content-calendar/schedule.mjs status
```

Then open `brand/dashboard.html`. Anything that failed shows under "Needs you", with what to do.

## When something goes wrong

| What you see | What it means | What to do |
| --- | --- | --- |
| "the token is not valid any more" | It expired or you removed the app's access | Ask Claude to make a new one: it repeats the same step and you copy the new token into the file |
| "this token was made without instagram_manage_insights and pages_read_engagement" (competitors cannot be read) | Reading other accounts needs those two permissions, and a new configuration or token dropped them | Step 2B point 3: add both to the configuration (add them to the use case first if they are not offered), make a new token, replace the token file, then run `/content-calendar competitors` |
| "the token is missing a permission" | The token was made without one of the permissions | Add the permission in the app, make a new token |
| "rate limit reached" | Meta's hourly limit | Nothing; the next refresh works |
| "does not cover any Instagram professional account" | The account was not picked when the token was made, or it is a personal account | Step 2B point 5, pick the account |
| "Instagram Login cannot do this" (research) | Research needs Unified Login | Step 2B |
| "needs Meta to approve Instagram Public Content Access" | Hashtag search is not approved yet | Step 2B, research |
| "does not manage the Page" | Wrong Page id, or the Page was not picked in the Explorer | Step 3 points 2 and 3 |
| Threads: "has not accepted the invite" | The tester invite is still open | Step 4 point 3 |
| Keyword replies never arrive, and `status` shows no comments | Meta sends comment notifications only to a Live app with Advanced Access (App Review), and only for public accounts | Step 7, points 3 to 5 |
| "(#200) ... disabled access to Instagram Direct Messaging Outside of Instagram App" | **Allow access to messages** is off in the Instagram app | Step 7 point 0 |
| "(#10) App is missing the `instagram_manage_messages` permission" or "(#10) ... account type is not business or creator" | The permission was not granted to this token, or the Instagram account is personal | Add the permission in the app and make a new token (step 2B point 5); switch the account to Business or Creator |
| Meta stops you at "Add to App Review" with a Tech Provider prompt | Meta requires the app owner to become a Tech Provider first (it cannot be undone) | Step 7 point 4b |
| App Review says "specify platforms for this app" before reviewer instructions | The app has no platform yet | App settings, Basic, Add platform, Website (step 7 point 4b) |
| The screen recording uploads to 100% but never attaches | Meta's upload server refuses it ("NotAuthorizedError"), not a file problem | Step 7 point 4b, the last bullet |
| `setup.mjs secrets` says "NOT sent" | Not logged in to Cloudflare, or the publisher is not deployed yet | `npx wrangler login`, `node scripts/setup.mjs deploy`, then `secrets` again |
| `setup.mjs secrets` says YouTube is "NOT sent: ... holds more than uploading" | The YouTube file (often a copy of the Video Kit's sign-in, which also asks for `youtube.force-ssl`) can do more than upload, and the publisher only sends an upload-only token to Cloudflare | `node publisher/scripts/video-login.mjs youtube` for an upload-only sign-in, then `secrets --only YT_CLIENT_ID,YT_CLIENT_SECRET,YT_REFRESH_TOKEN` |
| `setup.mjs deploy` says the cron triggers would go over 5 | Other workers on the same Cloudflare account already use the free plan's 5 cron triggers | Take the cron off a worker you no longer need (or delete it), or move the account to Workers Paid and run `setup.mjs deploy --anyway` |
| `wrangler deploy` says "This Worker does not exist" (code 10007) | The first deploy of a new worker, while Cloudflare is still making it | `setup.mjs deploy` tries once more by itself; if it still fails, run it again a minute later |
| `setup.mjs secrets` says "skipped: ... PASTE-... placeholder" | The token or app secret was never pasted into its file | Paste it over `PASTE-...`, save, then `node publisher/scripts/setup.mjs secrets` again |
| `r2 bucket create` fails and asks you to enable R2 | R2 is not turned on for this Cloudflare account yet | Step 6, point 4: turn on R2 (the checkout with your card), then `npx wrangler r2 bucket create <slug>-reels` again |
| `kv namespace create` says the name already exists | Another brand, or an earlier try, already made a namespace with that name | `npx wrangler kv namespace list` shows its id: if it is this brand's, `node scripts/setup.mjs --kv-id <that id>`; if not, pick another name, for example `<slug>-kv2` |
| `setup.mjs check` says a platform is not connected right after `secrets` | Cloudflare takes a few seconds to give the running publisher new secrets | `check` waits 15 seconds and asks again by itself; if it still says so, run `setup.mjs secrets --only <names>` again |
| `setup.mjs` says the publisher needs Instagram Login or Unified Login | Your Instagram file says `"login": "facebook"` | Connect with step 2A or 2B, then `node publisher/scripts/setup.mjs` again |
| Cloudflare or Netlify shows a payment form | R2 and Cloudflare Access ask for a card even on their free plans | Your call: enter the card, or choose another way (step 6 is optional; `docs/dashboard.md` section 4 has hosts without a card) |
| The webhook check passed, but `status` never shows a comment | The account was never subscribed to the app, or the app is not Live with Advanced Access yet | `node publisher/scripts/setup.mjs subscribe`, then step 7, points 3 to 5 |
| "the Instagram token runs out on ..." (Unified Login) | The token was made with an end date and does not renew itself | Step 2B, points 5 to 7 for a new token, then `node publisher/scripts/setup.mjs secrets --only IG_TOKEN` (the account's subscription stays as it was) |
| Telegram: "no chat yet" | The chat was shown but not saved | `telegram.mjs link`, confirm which chat is you, then `telegram.mjs link --yes=<your chat id>` (`docs/dashboard.md` section 3) |
| The browser tool is not there | It is off or not installed | `docs/browser.md`, or do the step by hand as written |
| A post shows on the dashboard but not on its reel | The kit could not match it | Add the post's link to the reel's "Posting" lines (step 5) |
| The refresh did not run | The computer was off or asleep, or macOS blocked it | `docs/dashboard.md` section 5 |
| "Not scheduled" with a list | The publisher's checks refused it (Gate C, a changed file or cover, a caption too long, platforms in different modes) | Fix what the list says; a changed file needs Gate C again |
| "the publisher could not post it" on the dashboard | Meta refused the post; the reason is shown | Fix it, then `/reel-posting` to schedule it again, or post by hand |

## Turn things off

Claude takes you to each one; anything that deletes something stops at the last button or command, which is yours.

- **One connection:** Claude sets its `dashboard` value in `brand/brand.json` to `false` (`/content-calendar off`). To remove its token too, Claude shows you the file in `~/.config/bagelunit-reels/` and you delete it.
- **Posting:** set `autopilot.post` to `false`; a scheduled reel can be cancelled with `node publisher/scripts/schedule.mjs cancel <post id>` (the id is in `status`). To stop everything at once, Claude sets each `PUBLISH_MODE_...` back to `"dry_run"` and deploys. To remove the publisher from Cloudflare, Claude shows you `npx wrangler delete` in the `publisher` folder and you run it.
- **Cut off Meta's access completely:** Claude opens each place and stops at the Remove button for you: in Instagram, Settings, Website permissions, Apps and websites; on Facebook, Settings, Business integrations; in Threads, Settings, Account, Website permissions. Or it opens the app at developers.facebook.com and stops at Delete app.

## Safety

- You log in and you copy every token into its file; Claude opens the file and the page and stops before the token shows. Claude never asks for, reads, types or prints a token or an app secret, and never types a password. The kit's own scripts move a token on (into Cloudflare) without showing it.
- Claude asks before anything that costs money, makes something public or speaks for you to Meta (App Review, Business Verification, switching the app to Live, a paid plan). Anything that deletes is your click.
- The scripts keep the token files readable by you alone, never put a token in an error message, and remove an app secret from the file as soon as it has been used once.
- Reading numbers never posts, comments or messages. Posting goes only through the publisher, only for reels with a Gate C record, only that exact file. With `autopilot.post` off it also needs your yes to each reel's time.
- No link in a public comment reply, ever. DMs go only to people who wrote first or commented your keyword, within Meta's time limits.
- Meta's terms apply to every connection. Read them before you connect, and keep the app for your own accounts.
