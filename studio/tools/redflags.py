#!/usr/bin/env python3
"""redflags.py: the kinds of line that most often turn out wrong or go stale, with the safer way to say them (own wording, no network).
facts.py shows each hit as a WARN named RED-FLAG; a hit is a question for the fact check, never an error, because many of these lines are fine
when they carry a source and a date.

  python3 redflags.py "He runs the biggest company in the world."     print the hits for one line
"""
import re
import sys

FLAGS = [
    ('ranking', re.compile(r"\b(?:the )?(?:biggest|largest|richest|most valuable|best[- ]selling|number one|#1|top[- ]ranked)\b", re.I),
     'rankings change week to week: say what it was first to do, or give the date it held the spot'),
    ('price-or-worth', re.compile(r"\b(?:now )?(?:worth|valued at|is valued|market cap(?:italization)? of)\b", re.I),
     'prices and valuations move every day: say what it reached and when, not what it is worth now'),
    ('role-today', re.compile(r"\b(?:he|she|they|who) (?:runs|leads|heads|owns)\b|\bis the (?:ceo|founder|head|owner|president) of\b|\bcurrent (?:ceo|head|owner)\b", re.I),
     'people change jobs: check it today, or say what they founded or did'),
    ('quote', re.compile(r"\b(?:once|famously|famously once) said\b|\bsaid,? ?[\"“]|\bwho said\b", re.I),
     'quotes are often shortened or misattributed: use the original interview or document and name it'),
    ('first-or-only', re.compile(r"\bfirst ever\b|\bthe only (?:one|company|person|way)\b|\b(?:the )?first (?:company|person|to)\b|\bnever (?:been )?before\b|\bno one (?:has )?ever\b", re.I),
     'first and only are hard to prove and easy to disprove: source it, or say "one of the first"'),
    ('round-stat', re.compile(r"\b(?:\d{2}|eighty|ninety|seventy|sixty)\s?(?:%|percent) of\b|\bmost people\b|\bstudies (?:show|say|find)\b|\bresearch (?:shows|says|finds)\b", re.I),
     'round shares and "studies show" are often made up: give the real number with its source, or leave it out'),
    ('forever-claim', re.compile(r"\b(?:always|never|everyone|nobody|no one|every single)\b[^.]{0,40}\b(?:works|fails|happens|wins|loses|dies|breaks)\b", re.I),
     'a claim about every case: keep it only if it is a joke or an obvious example, else say "often" or name the case'),
]


def scan(sentence):
    """-> [(flag name, advice)] for one sentence."""
    return [(name, advice) for name, rx, advice in FLAGS if rx.search(sentence)]


if __name__ == '__main__':
    if len(sys.argv) < 2:
        print(__doc__)
        sys.exit(2)
    hits = scan(' '.join(sys.argv[1:]))
    for n, a in hits:
        print(f'{n}: {a}')
    print(f'redflags: {len(hits)} hit(s)')
