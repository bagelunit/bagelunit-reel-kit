/* 03 · CTA, from CUT_CTA to the end: "Comment KEYWORD and I'll send you the link." (KEYWORD = reel.json cta.keyword, see timeline.js)
   timeline.js picks this ending only when reel.json has a cta.keyword AND the script says it (a keyword whose DM auto-reply was
   tested; otherwise the reel ends on scenes/ask.js, the brand's save or follow ask).
   The beats: the wipe clears and a big comment sheet springs up under the captions while the presenter points at its empty field ·
   on the spoken keyword, KEYWORD types into an outlined accent chip · Post presses (the one camera kick): the keyword slams in big
   as an accent pill, KEYWORD replies roll in under the posted comment and the thread scrolls, and the presenter celebrates · on
   "send" / "link" a DM bubble springs out of the presenter ("sent you the link" and a check) · the last beat is a thumbs-up and a
   wink, held to the end while the replies keep coming.
   The sheet is drawn at 1.55 times its own size, so its words read at 44 px or more on a phone.
   On-screen words come from uiText() (reel.json "language" and "ui"); the DM line is uiText('sentLink').
   The comment counter is off by default, because invented engagement numbers are not ok. Switch it on only with a real number:
   reel.json "cta": { "keyword": "REEL", "counter": 1480 } adds a red odometer badge to the sheet that rolls up to it after Post.
   reel.json "cta": { "keyword": "REEL", "text": "I'll send you the link" } adds a short line (cta.text, up to 48 characters) under the big keyword.
   Everything here sits inside the safe zone (top 250, bottom 300, left 60, right 120 px): the big keyword is capped to a 840 px wide pill.
   Sound only on the beats that matter (typing, the Post click and pop, the DM pop, the closing shimmer); the replies are silent. */
(() => {
  const S0 = CUT_CTA, S1 = DUR_END();

  /* ---------- timing, from the words ---------- */
  const spokenAt = wordIndex(KEYWORD, S0 - 0.2);
  const said = spokenAt >= 0 ? WORDS[spokenAt] : null;   // the keyword as the voice says it, when it does
  const T_TYPE = said ? said.s - 0.05 : S0 + 0.45;
  const typedBy = T_TYPE + KEYWORD.length / 16 + 0.1;   // typing runs at 16 letters a second
  const T_SEND = Math.max(typedBy, said ? said.e + 0.06 : T_TYPE + 0.6);
  const sendWord = cueAny(['send', 'link', 'dm', 'message'], T_SEND, T_SEND + 0.6);
  const T_DM = Math.max(T_SEND + 0.45, sendWord);
  const T_THUMB = Math.max(T_DM + 0.5, VO_END - 0.45);
  const SHEET_AT = { x: 40, y: 470 - TPL_LIFT, w: 640, k: 1.55, rows: 2 };   // drawn 640 wide at 1.55 times: 992 px on the stage
  const DM_AT = { x: 70, y: 1270 - TPL_LIFT, w: 660 };
  const BIG_AT = { x: 540, y: 1120 - TPL_LIFT };   // where the keyword lands big: the CTA's hero
  // replies under the posted comment (the thread scrolls as each one arrives, so the sheet never holds still)
  const between = (lo, hi, v) => Math.max(lo, Math.min(hi, v));
  const REPLIES = [];
  for (let k = 0, n = between(2, 10, Math.floor((S1 - T_SEND) / 0.28)); k < n; k++) {
    const settle = k > 1 ? (k - 1) * 0.06 : 0;   // the first two come quickly, later ones spread out
    REPLIES.push(T_SEND + 0.3 + k * 0.22 + settle);
  }
  // the optional comment counter (reel.json cta.counter): it creeps before Post, rolls fast after it and keeps climbing to the end
  const counterSetting = REEL.cta && REEL.cta.counter;
  const COUNT = Math.max(0, Math.round(+(counterSetting || 0))) || 0;
  const COUNT_CURVE = [[S0, 0.02], [T_SEND, 0.026], [T_SEND + 0.6, 0.28], [T_DM + 0.4, 0.65], [S1 + 0.5, 1]];   // [time, share of COUNT]
  const COUNT_KEYS = COUNT_CURVE.map(([at, share]) => [at, Math.round(share * COUNT)]);
  function ctaCount(t) {
    const next = COUNT_KEYS.findIndex((key, i) => i > 0 && !(t > key[0]));
    if (next < 0) return COUNT_KEYS[COUNT_KEYS.length - 1][1];
    const [a, va] = COUNT_KEYS[next - 1], [b, vb] = COUNT_KEYS[next];
    if (t <= a) return va;
    const ease = next === 2 ? E.outCubic : E.lin;   // the burst right after Post eases out; the rest is steady
    return lerp(va, vb, ease(clamp((t - a) / (b - a))));
  }

  const CTA_TEXT = String((REEL.cta && REEL.cta.text) || '').trim().slice(0, 48);   // the optional line under the keyword
  const SOUNDS = [['cue', T_SEND, 'click', 0], ['cue', T_SEND + 0.05, 'pop', -2], ['kick', T_SEND + 0.04, 0.6, 0.45], ['cue', T_TYPE, 'type', -8]];
  if (KEYWORD.length > 3) SOUNDS.push(['cue', T_TYPE + KEYWORD.length / 32, 'type', -9]);   // two keystrokes, not one per letter
  SOUNDS.push(['cue', T_DM, 'pop', -4], ['cue', T_THUMB, 'shimmer', -6]);
  for (const [kind, ...args] of SOUNDS) (kind === 'kick' ? kick : cue)(...args);

  const sheetY = t => SHEET_AT.y + (1 - clamp(pop(t - S0 - 0.08, 2.0, 0.64), 0, 1.2)) * 1300;   // springs up from below the frame
  const MOODS = [['celebrate', T_SEND + 0.02, T_DM - 0.06]];
  // the counter badge on the sheet's top-right corner (accent once posted), only with a real cta.counter
  function ctaCounter(T, K, t, sy) {
    const v = ctaCount(t);
    const speed = (ctaCount(t + 0.02) - ctaCount(t - 0.02)) / 0.04;
    const bump = 1 + 0.12 * ring(t - T_SEND - 0.02, 3, 7) * (t > T_SEND ? 1 : 0);
    const grown = clamp(pop(t - S0 - 0.3, 3, 0.5), 0, 1.2);
    X([T, K], SHEET_AT.x + SHEET_AT.w * SHEET_AT.k - 120, sy + 6, grown * bump, -4, () => {
      const face = { font: F.grot, weight: 700, size: 46 };
      const w = Math.max(180, measure(K, Math.floor(v).toLocaleString('en-US'), face) + 110);
      fillRR(T, -w / 2 + 8, -34, w, 76, 38, C.k45);
      fillRR(K, -w / 2, -38, w, 76, 38, t >= T_SEND ? C.red : C.ink);
      odometer(K, v, 20, 17, { size: 46, color: '#FFFFFF', align: 'center', vel: speed });
      ctaSpeechIcon(K, -w / 2 + 36, -2);
    });
  }
  // a small white speech-bubble icon
  function ctaSpeechIcon(K, x, y) {
    K.save();
    K.translate(x, y);
    fillRR(K, -14, -12, 28, 22, 7, '#FFFFFF');
    polyPath(K, [[-6, 9], [-10, 17], [2, 9]], true);   // its tail
    K.fillStyle = '#FFFFFF';
    K.fill();
    K.restore();
  }
  // after Post: the keyword slams in big on an accent pill (~130 px type), then floats
  function ctaBigKeyword(T, K, t) {
    const grown = clamp(pop(t - T_SEND - 0.02, 2.6, 0.5), 0, 1.25);
    const face = { font: F.grot, weight: 700, size: 132, ls: -2 };
    // a long keyword shrinks until its pill (the word plus 130 px) fits 840 px, so it never leaves x 60 to 960
    while (face.size > 60 && measure(K, KEYWORD, face) + 130 > 840) face.size -= 6;
    impact(T, K, BIG_AT.x, BIG_AT.y, t - T_SEND - 0.06, 1.1, 6);
    const y = BIG_AT.y + Math.sin(t * 2.2) * 5 * clamp(t - T_SEND - 0.5);
    const tilt = lerp(-9, -3, clamp(grown)) + Math.sin(t * 1.7) * 0.8;
    X([T, K], BIG_AT.x, y, lerp(0.35, 1, grown), tilt, () => {
      const w = measure(K, KEYWORD, face) + 130;
      fillRR(T, -w / 2 + 18, -80, w, 196, 98, C.k60);   // the printed drop shadow
      fillRR(K, -w / 2, -98, w, 196, 98, C.red);
      text(K, KEYWORD, 0, face.size * 0.36, Object.assign({}, face, { color: '#FFFFFF' }));
    });
    if (CTA_TEXT) {
      const line = { font: F.grot, weight: 700, size: 46, color: C.ink };
      while (line.size > 28 && measure(K, CTA_TEXT, line) > 840) line.size -= 2;
      const rise = clamp(pop(t - T_SEND - 0.3, 2.6, 0.5), 0, 1);
      text(K, CTA_TEXT, BIG_AT.x, BIG_AT.y + 150 + (1 - rise) * 24, line);   // between the pill and the DM bubble
    }
  }
  // the DM bubble springs out of the presenter, then a check pops on it
  function ctaDM(T, K, t) {
    const a = pop(t - T_DM, 2.2, 0.58);
    const dmY = DM_AT.y + (CTA_TEXT ? 70 : 0);   // under the optional line, when there is one
    const x = lerp(PRESENTER_DOCK.x - 100, DM_AT.x + DM_AT.w / 2, a), y = lerp(1500, dmY + 70, a);
    X([T, K], x, y, lerp(0.15, 1, a), lerp(10, 0, clamp(a)), () => {
      const h = dmBubble(T, K, -DM_AT.w / 2, -70, [{ txt: uiText('sentLink'), t0: T_DM + 0.12, size: 50 }], { t, w: DM_AT.w, title: uiText('newMessage') });
      const tick = pop(t - T_DM - 0.5, 3, 0.45);
      if (tick <= 0) return;
      X([K], DM_AT.w / 2 - 50, -70 + h / 2 + 10, tick, 0, () => {
        circle(K, 0, 0, 26, C.red);
        check(K, 1, 1, 30, clamp((t - T_DM - 0.52) / 0.2), '#FFFFFF', 7);
      });
    });
  }

  function readout(t) {
    const shown = COUNT ? Math.floor(ctaCount(t)).toLocaleString('en-US') : KEYWORD;
    return { k: uiText('comments'), v: shown, hot: t >= T_SEND };
  }
  // lean in on the field while it types, then a slow push
  function cam(t) {
    const lean = win(t, T_TYPE - 0.2, T_SEND + 0.3, 0.4, 0.5);
    const push = Math.max(0, t - T_SEND);
    const lift = win(t, T_SEND, S1 + 1, 0.4, 0.1);
    return { z: 1 + 0.03 * lean + 0.006 * push, y: -12 * lift };
  }
  function draw(T, K, t) {
    moodFx(T, K, t, MOODS);
    const sy = sheetY(t);
    const sheet = { t, w: SHEET_AT.w, rows: SHEET_AT.rows, keyword: KEYWORD, tType: T_TYPE, tSend: T_SEND, replies: REPLIES };
    const sway = idleSway(t, 4.2, 0.35);   // the sheet floats a little once it is up
    X([T, K], SHEET_AT.x + sway.dx, sy + sway.dy, SHEET_AT.k, sway.r * 0.5, () => commentSheet(T, K, 0, 0, sheet));
    if (COUNT) ctaCounter(T, K, t, sy);
    if (t >= T_SEND) ctaBigKeyword(T, K, t);
    if (t >= T_DM) ctaDM(T, K, t);
  }
  // the presenter: points at the field, then at the big keyword; holds while the DM lands; ends on a thumbs-up and a wink
  const span = (from, to, what) => [from, to, what];
  function acting() {
    const pointAt = [span(S0 + 0.2, T_SEND + 0.1, SHEET_AT.x + 400), span(T_SEND + 0.1, T_DM - 0.05, BIG_AT.x - 120)];
    pointAt[0].push(tt => sheetY(tt) + 470);
    pointAt[1].push(BIG_AT.y - 40);
    const poses = [['hold', T_DM, T_THUMB - 0.1], ['thumb', T_THUMB, S1 + 1]].map(([pose, from, to]) => [from, to, 'R', pose]);
    const looks = [span(T_DM, T_THUMB, { smile: 0.9, brow: 0.5 }), span(T_THUMB, S1 + 1, { smile: 0.95 }), span(T_THUMB + 0.14, S1 + 1, { wink: 1 })];
    return { focus: pointAt, beats: poses, faces: looks, gestures: false };
  }
  const guy = t => act(t, mood(t, MOODS, acting()));
  const back = NOFACE ? (T, K, t) => ambientBackdrop(T, K, t, { kind: 'dots' }) : undefined;   // no presenter: the page itself keeps moving
  SC.cta = { label: '// 03 - ' + uiText('sceneGet'), readout, cam, draw, guy, back };
})();
