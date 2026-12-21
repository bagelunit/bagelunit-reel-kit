#!/usr/bin/env python3
"""competitor-patterns.py - what works and what does not, post by post, across the tracked competitors.

  python3 scripts/competitor-patterns.py            -> brand/research/patterns.md (+ patterns.json)

Reads brand/competitors.json and each account's brand/research/<handle>.csv (written by competitors.mjs sync).
Every post is scored against its OWN account's median views (so a 1k account's hit counts like a 1M account's).
Winner = 2x or more, breakout = 5x or more, flop = half or less. Then it compares how often each feature
(hook shape, call to action, follow ask, topic, format, length, hour, weekday) shows up in winners vs flops.
Lift > 1 means the feature is more common in winners. Small samples are marked; treat them as leads, not laws.
Topics: brand/research/pattern-topics.json ({"Topic name": "regex", ...}) if you make one, otherwise a short neutral set
(free, money, how-to, news, tools, list).
Standard library only. Reads and writes files in this folder; calls nothing on the network.
"""
import csv, json, re, statistics, pathlib, datetime, collections

ROOT = pathlib.Path(__file__).resolve().parent.parent
R = ROOT / "brand" / "research"

HOOKS = [
    ("number list (\"5 tools\", \"3 tricks\")", r"^\W*(\d+|three|four|five|seven|ten)\s+\w+"),
    ("size or number contrast (\"X takes 953 MB. This...\")", r"^[^.?!]{0,80}\d[\d,.]*\s*(mb|gb|kb|ms|%|x|times|seconds|minutes|hours|\$)\b[^.?!]{0,40}[.?!]\s*(this|it|one)\b"),
    ("discovery (\"This tool / Someone just / One person\")", r"^\W*(this|someone|somebody|one developer|a developer|meet|there's a|there is a)\b"),
    ("contrarian (\"Stop / Don't / You don't need\")", r"^\W*(stop|don't|do not|never|you don't need|quit)\b"),
    ("capability news (\"X can now / X just released\")", r"^[^.?!]{0,60}\b(can now|just (released|launched|dropped|open.?sourced)|is here|now (lets|works))\b"),
    ("second person (\"Your phone / You can\")", r"^\W*(your|you)\b"),
    ("question", r"^[^.!]{0,120}\?"),
    ("secret / hidden trick", r"\b(secret|hidden|nobody (knows|talks)|almost nobody|most people (don't|never))\b"),
]
# Topics come from brand/research/pattern-topics.json, a file of {"Topic name": "regex", ...} that you write for your own niche.
# When the file is missing, this short neutral set is used.
DEFAULT_TOPICS = {
    "free": r"\bfree\b", "money / income": r"\$\d|money|income|clients?|revenue|paid",
    "how-to / tutorial": r"how to|step.?by.?step|tutorial|guide", "news / launch": r"announc|launch|released|update|just (dropped|released)",
    "tools / apps": r"\btools?\b|\bapps?\b|software", "list / roundup": r"^\W*\d+\s+\w+|\btop \d+|\bbest \d+",
}


def load_topics():
    p = R / "pattern-topics.json"
    if p.exists():
        try:
            t = json.loads(p.read_text())
            if isinstance(t, dict) and t:
                return {str(k): str(v) for k, v in t.items()}
        except Exception:
            pass
    return DEFAULT_TOPICS


TOPICS = load_topics()
CTA_KEYWORD = r"comment\s+[\"“”'‘’]?[A-Za-z0-9]+|dm me|drop\s+[\"“”']"
FOLLOW_ASK = r"\bfollow\b"
LINK_IN_BIO = r"link in (my )?bio|in my bio|pinned comment"


def feats(r):
    cap = (r.get("caption") or "").strip()
    low = cap.lower()
    first = re.split(r"(?<=[.!?])\s|\n", cap, maxsplit=1)[0] if cap else ""
    # many captions open with the CTA; judge the hook on the first sentence that is not the CTA
    body = re.sub(r"^\s*(follow me then )?comment[^.!?\n]*[.!?👇\n]+\s*", "", cap, flags=re.I)
    hookline = re.split(r"(?<=[.!?])\s|\n", body, maxsplit=1)[0] if body else first
    f = set()
    for name, pat in HOOKS:
        if re.search(pat, hookline, re.I):
            f.add("hook: " + name)
    for name, pat in TOPICS.items():
        if re.search(pat, low, re.I):
            f.add("topic: " + name)
    f.add("CTA: comment keyword" if re.search(CTA_KEYWORD, cap, re.I) else "CTA: no comment keyword")
    if re.search(FOLLOW_ASK, low): f.add("asks to follow")
    if re.search(LINK_IN_BIO, low): f.add("points to bio or pinned comment")
    n = len(cap)
    f.add("caption: short (<120 chars)" if n < 120 else "caption: long (500+ chars)" if n >= 500 else "caption: medium (120-499)")
    f.add("format: " + ((r.get("type") or "?").upper()))
    try:
        t = datetime.datetime.fromisoformat(r["timestamp"].replace("+0000", "+00:00"))
        f.add(f"weekday: {t.strftime('%a')}")
        f.add(f"hour (UTC): {t.hour // 3 * 3:02d}-{t.hour // 3 * 3 + 2:02d}")
    except Exception:
        pass
    return f


def main():
    comps = json.loads((ROOT / "brand" / "competitors.json").read_text()).get("accounts", [])
    allposts, per = [], {}
    for a in comps:
        h = a["handle"]; p = R / f"{h}.csv"
        if not p.exists():
            continue
        rows = list(csv.DictReader(open(p)))
        v = [int(x["views"]) for x in rows if x.get("views")]
        if len(v) < 6:
            per[h] = {"note": "no view counts from Meta (likes only)", "posts": len(rows)}
            continue
        med = statistics.median(v)
        ts = sorted(x["timestamp"] for x in rows if x.get("timestamp"))
        days = max(1, (datetime.datetime.fromisoformat(ts[-1][:19]) - datetime.datetime.fromisoformat(ts[0][:19])).days) if len(ts) > 1 else 1
        scored = []
        for x in rows:
            if not x.get("views"):
                continue
            s = int(x["views"]) / med if med else 0
            d = dict(x, handle=h, x=round(s, 2), feats=sorted(feats(x)))
            scored.append(d); allposts.append(d)
        scored.sort(key=lambda d: -d["x"])
        per[h] = {"median": med, "posts": len(rows), "per_week": round(len(rows) / days * 7, 1),
                  "winners": sum(d["x"] >= 2 for d in scored), "flops": sum(d["x"] <= 0.5 for d in scored),
                  "top": [(d["x"], d["views"], d["url"], d["caption"][:140]) for d in scored[:3]],
                  "bottom": [(d["x"], d["views"], d["url"], d["caption"][:140]) for d in scored[-3:]]}
    win = [d for d in allposts if d["x"] >= 2]; flop = [d for d in allposts if d["x"] <= 0.5]
    cw = collections.Counter(f for d in win for f in d["feats"]); cf = collections.Counter(f for d in flop for f in d["feats"])
    call = collections.Counter(f for d in allposts for f in d["feats"])
    rows = []
    for f, n in call.items():
        if n < 8:
            continue
        rw = cw[f] / max(1, len(win)); rf = cf[f] / max(1, len(flop))
        hit = sum(1 for d in allposts if f in d["feats"] and d["x"] >= 2) / n
        rows.append((f, n, rw, rf, (rw + 0.01) / (rf + 0.01), hit))
    rows.sort(key=lambda t: -t[4])
    base = len(win) / max(1, len(allposts))
    out = [f"# What works for the tracked competitors (written {datetime.date.today()} by scripts/competitor-patterns.py)", "",
           f"{len(allposts)} posts with views across {sum(1 for v in per.values() if 'median' in v)} accounts. Each post is scored against its own account's median. "
           f"Winners (2x+): {len(win)} ({base:.0%}). Flops (0.5x or less): {len(flop)}. Lift = how much more often a feature appears in winners than in flops. "
           "Hit rate = share of posts with that feature that became winners (base rate above). Features seen on fewer than 8 posts are left out.", "",
           "## Features, best first", "", "| Feature | Posts | In winners | In flops | Lift | Hit rate |", "|---|---|---|---|---|---|"]
    for f, n, rw, rf, lift, hit in rows:
        out.append(f"| {f} | {n} | {rw:.0%} | {rf:.0%} | {lift:.2f} | {hit:.0%} |")
    out += ["", "## Each account: how often it posts, what won, what flopped", ""]
    for h, v in per.items():
        if "median" not in v:
            out.append(f"### @{h}\n{v['note']} ({v['posts']} posts read)\n"); continue
        out.append(f"### @{h}  (median {v['median']:,.0f} views, {v['per_week']} posts a week, {v['winners']} winners, {v['flops']} flops of {v['posts']})")
        for tag, lst in (("Best", v["top"]), ("Worst", v["bottom"])):
            for x, vw, url, cap in lst:
                out.append(f"- {tag} {x}x ({int(vw):,}): {url} | {cap}")
        out.append("")
    (R / "patterns.md").write_text("\n".join(out) + "\n")
    (R / "patterns.json").write_text(json.dumps({"features": rows, "accounts": per}, indent=1, default=str))
    print(f"wrote brand/research/patterns.md: {len(allposts)} posts, {len(win)} winners, {len(flop)} flops")


if __name__ == "__main__":
    main()
