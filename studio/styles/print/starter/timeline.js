/* timeline: the scene files, where the cuts fall, captions, and the few sounds that join the scenes.
   This runs after build/words.json is loaded (WORDS and SENTENCES exist) and before the scene files, so every scene can see the cut
   times below. Cue everything on words, never on hard-coded seconds: wordAt('comment'), sentenceAfter(t), wi(index).
   build/word_index.txt lists "index start end word" for picking cue words.
   The starter scenes are a pattern skeleton (styles/print/GUIDE.md Part 1): a stage that builds on the stressed words, live pieces
   that never freeze, a presenter who acts (or none: reel.json "presenter": false), wipes, and one of two endings. Their hook and
   middle props are plain stand-ins: replace each props block with objects invented for your script (playbook/ideas.md); the motion
   helpers are in parts/mechanics.js and parts/explain.js. */

SCENE_FILES = ['hook', 'middle', 'cta', 'ask'].map(name => `scenes/${name}.js`);

// no presenter on screen (reel.json "presenter": false, the no-face explainer): the scenes add a moving backdrop and use the full
// height, so nothing ever holds still (playbook/explainer.md)
const NOFACE = REEL.presenter === false;
// no presenter and pill captions at the bottom (reel.json "captions": { "style": "pill" }): the top of the frame is free, so the
// starter scenes sit this much higher (scene px)
const TPL_LIFT = NOFACE && REEL.captions && REEL.captions.style === 'pill' ? 180 : 0;
// reel.json cta.keyword in caps, or '' when the reel has none
const KEYWORD = String((REEL.cta || {}).keyword || '').toUpperCase();
// cut 1: the first sentence starting after ~18 % of the voice (the hook is its first one or two sentences)
const CUT_MIDDLE = sentenceAfter(Math.max(frac(0.18), 1.6)) - 0.1;
// the first words of a save or follow ask (prefix match; English plus the clear ones of the languages the kit translates)
const TPL_ASK_WORDS = ['save', 'follow', 'share', 'bookmark', 'subscribe', 'guarda', 'comparte', 'salva', 'compartilh', 'condivid',
  'speicher', 'enregistr', 'partage', 'сохран', 'подпиш', 'поделис', 'збереж', 'kaydet', 'paylaş'];
// the ending. A keyword ask ("Comment KEYWORD and I'll send you the link", scenes/cta.js) only when reel.json has a cta.keyword AND
// the script says it; anything else ends on the brand's save or follow ask (scenes/ask.js), cut at the sentence that asks.
const tplAskAt = (() => {
  const searchFrom = CUT_MIDDLE + 0.5;
  const comment = Math.max(commentIndex(searchFrom), KEYWORD ? wordIndex(KEYWORD, searchFrom) : -1);
  if (KEYWORD && comment >= 0) return { ending: 'cta', at: sentenceAt(WORDS[comment].s) };
  const asks = TPL_ASK_WORDS.map(w => wordIndex(w, searchFrom)).filter(i => i >= 0);
  const first = asks.length ? Math.min(...asks) : -1;
  return { ending: 'ask', at: first >= 0 ? sentenceAt(WORDS[first].s) : lastSentence() };
})();
const ENDING = tplAskAt.ending;
const CUT_CTA = Math.max(CUT_MIDDLE + 1.5, tplAskAt.at.s - 0.1);

// the stressed words of any script: up to n word indices in [t0, t1), at least `gap` s apart, in time order. Numbers rank first,
// then longer words, with a small bonus for a word that ends a clause. The starter scenes cue their build-up on these.
const tplHasDigit = str => [...str].some(ch => ch >= '0' && ch <= '9');
const tplEndsClause = str => str.length > 0 && ',.;:?!'.includes(str[str.length - 1]);
function tplBeats(t0, t1, n, gap = 0.4) {
  const ranked = [];
  WORDS.forEach((word, i) => {
    const inside = word.s >= t0 && word.s < t1;
    if (!inside || isStopWord(word.w)) return;
    const core = norm(word.w).split("'").join('');
    const numeric = tplHasDigit(core);
    if (core.length < 3 && !numeric) return;
    const score = (numeric ? 100 : 0) + core.length + (tplEndsClause(word.w) ? 1.5 : 0);
    ranked.push({ i, t: word.s, sc: score });
  });
  ranked.sort((a, b) => b.sc - a.sc || a.t - b.t);
  const picked = [];
  for (const q of ranked) {
    if (picked.length >= n) break;
    const spaced = picked.every(o => Math.abs(o.t - q.t) >= gap);
    if (spaced) picked.push(q);
  }
  return picked.sort((a, b) => a.t - b.t);
}
// an interface word with a fallback when the language has none (reel.json "ui" can set any key: "ui": { "problem": "stress" })
const tplText = (key, fallback) => {
  const said = uiText(key);
  return said === key ? fallback : said;
};
// a spoken word as an on-screen label: caps, no punctuation, '' when it is too long to read at size
const tplWord = (i, max = 10) => {
  const label = cleanWord(i).toUpperCase();
  return label.length <= max ? label : '';
};

TIMELINE = () => [
  ['hook', 0],
  ['middle', CUT_MIDDLE],
  [ENDING, CUT_CTA],
];

// captions: null = automatic phrases and key words (reel.json captions.emphasize lists words to mark).
// For full control list phrases by word index: [[firstIdx, lastIdx, [key word idxs]], ...]
PHRASES = null;

// the top-right readout (optional): t => ({ k: 'LABEL', v: 'value', hot: bool }); a scene can set its own readout(t)
READOUT = null;

// sound stays sparse and quiet: a whoosh into each cut, and a wipe into the middle (radial) and into the ending (diagonal)
for (const cut of [CUT_MIDDLE, CUT_CTA]) cue(cut - 0.12, 'whoosh', -4);   // each whoosh starts just before its cut
wipe(CUT_MIDDLE, 1);   // ink covers the hook's stage, then clears onto the middle
wipe(CUT_CTA, 0);
