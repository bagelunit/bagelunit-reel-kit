/* 03 · ASK, from CUT_CTA to the end: the brand's save, follow or share ask ("Save this for your next review", "Follow for part
   two"). timeline.js picks this ending when reel.json has no cta.keyword, or when the script never says it (a keyword ask needs a
   keyword whose auto-reply was tested; otherwise the brand's ask is save or follow, brand.json "cta").
   The beats: the wipe clears on a recap, one card per chapter of this reel dealt into a fan (their names are the scenes' labels) ·
   the ask's icon drops in under them (a bookmark for save, a person with a plus for follow, a paper plane for share: picked from the
   spoken verb) · on the verb a cursor presses the ask button, the icon fills with the accent from the bottom, the recap cards fly
   into it one after another and a "+N" badge counts them in · the presenter (when there is one) points at the icon, then a thumbs-up
   and a wink, held to the end while the icon sways and the button breathes.
   Nothing here is an invented number: the badge counts this reel's own chapters. Everything readable is 46 px or more in scene space.
   Replace the recap with this script's own objects when you can (a stack of its props going into the folder reads even better). */
(() => {
  const S0 = CUT_CTA, S1 = DUR_END();

  /* ---------- timing and words, from the voice ---------- */
  // the ask verb (save / follow / share, in the reel's language) and the icon that goes with it
  const ASK_GROUPS = [
    ['save', ['save', 'bookmark', 'guarda', 'salva', 'speicher', 'enregistr', 'сохран', 'збереж', 'kaydet']],
    ['follow', ['follow', 'subscribe', 'подпиш', 'segu', 'sigue', 'abonn', 'folg', 'takip']],
    ['share', ['share', 'send', 'comparte', 'compartilh', 'condivid', 'partage', 'поделис', 'teile', 'paylaş']],
  ];
  let found = { kind: 'save', i: -1 };
  for (const [kind, words] of ASK_GROUPS) {
    for (const w of words) {
      const i = wordIndex(w, S0 - 0.2);
      if (i >= 0 && (found.i < 0 || i < found.i)) found = { kind, i };
    }
  }
  const KIND = found.kind;
  const VERB = (found.i >= 0 ? tplWord(found.i, 12) : '') || tplText(KIND, KIND.toUpperCase()).toUpperCase();
  const T_VERB = found.i >= 0 ? Math.max(S0 + 0.7, WORDS[found.i].s) : Math.max(S0 + 0.7, lerp(S0, VO_END, 0.35));
  const T_THUMB = Math.max(T_VERB + 1.0, VO_END - 0.4);
  const LAYOUT = {
    fan: { x: 540, y: 500 - TPL_LIFT * 0.5, w: 560, h: 120 },   // the recap cards
    icon: { x: 540, y: 900 - TPL_LIFT * 0.5 },     // the ask's icon, its centre
    button: { x: 540, y: 1180 - TPL_LIFT * 0.5 },  // the button under it (clear of the presenter's head and of pill captions at y 1500)
  };
  const { fan: FAN, icon: ICON, button: BTN } = LAYOUT;
  // the recap: this reel's chapter names (each scene's label, "// 01 - the problem" -> THE PROBLEM), read at draw time
  const askChapters = () => SCENES.filter(s => s.key !== 'ask' && s.key !== 'presenter' && s.start < S0)
    .map(s => String(s.label || s.key).replace(/^\s*\/\/\s*\d*\s*[-,.:]*\s*/, '').replace(/^[^\p{L}\p{N}]+/u, '').toUpperCase()).filter(Boolean).slice(0, 4);
  const dealAt = k => S0 + 0.12 + k * 0.16;
  const flyAt = k => T_VERB + 0.12 + k * 0.12;

  const SOUNDS = [['cue', S0 + 0.12, 'swoosh', -6], ['cue', S0 + 0.32, 'thud', -4], ['cue', T_VERB - 0.06, 'click', -2], ['cue', T_VERB, 'pop', -1],
    ['kick', T_VERB + 0.03, 0.8, 0.6], ['cue', T_VERB + 0.5, 'shimmer', -6], ['cue', T_THUMB, 'pop', -6]];
  for (const [kind, ...args] of SOUNDS) (kind === 'kick' ? kick : cue)(...args);

  /* ---------- the props ---------- */
  // the icon's outline for each kind, centred on 0, 0, about 300 x 360
  function askIconPath(ctx) {
    ctx.beginPath();
    if (KIND === 'save') {   // a bookmark ribbon
      ctx.moveTo(-130, -170);
      ctx.lineTo(130, -170);
      ctx.lineTo(130, 180);
      ctx.lineTo(0, 80);
      ctx.lineTo(-130, 180);
      ctx.closePath();
    } else if (KIND === 'follow') {   // a person with a plus
      ctx.arc(-30, -90, 78, 0, TAU);
      ctx.moveTo(-180, 170);
      ctx.bezierCurveTo(-180, 20, 120, 20, 120, 170);
      ctx.closePath();
      ctx.rect(120, -60, 50, 150);
      ctx.rect(70, -10, 150, 50);
    } else {   // a paper plane
      ctx.moveTo(-170, 10);
      ctx.lineTo(170, -150);
      ctx.lineTo(60, 170);
      ctx.lineTo(10, 60);
      ctx.closePath();
    }
  }
  // the icon: drops in, sways; on the verb it squashes and fills with the accent from the bottom up
  function askIcon(T, K, t) {
    const land = S0 + 0.32, age = t - land;
    if (age < -0.25) return;
    const fall = age < 0 ? (age / 0.25) * 700 : 0;
    const squash = ring(age, 4, 8) * 0.12 + ring(t - T_VERB, 5, 9) * 0.14 * (t >= T_VERB ? 1 : 0);
    const sway = idleSway(t, 3.1, 0.8);
    const filled = E.outCubic(clamp((t - T_VERB) / 0.35));
    glow(T, ICON.x, ICON.y + 40, 330, 300, 0.25 + 0.35 * filled + 0.08 * Math.sin(t * 4));
    X([T, K], ICON.x + sway.dx, ICON.y + fall + sway.dy, 1, sway.r * 2, () => {
      T.save(); K.save();
      T.scale(1 + squash, 1 - squash); K.scale(1 + squash, 1 - squash);
      T.translate(16, 18);
      askIconPath(T);
      T.fillStyle = C.k45;
      T.fill('evenodd');
      T.translate(-16, -18);
      askIconPath(K);
      K.fillStyle = CARD;
      K.fill('evenodd');
      if (filled > 0) {   // the accent rises from the bottom
        K.save();
        askIconPath(K);
        K.clip('evenodd');
        K.fillStyle = C.red;
        K.fillRect(-260, 200 - 400 * filled, 520, 400 * filled + 10);
        K.restore();
      }
      askIconPath(K);
      Object.assign(K, { strokeStyle: C.ink, lineWidth: 8, lineJoin: 'round' });
      K.stroke();
      T.restore(); K.restore();
    });
    if (t >= T_VERB) impact(T, K, ICON.x, ICON.y, t - T_VERB - 0.02, 1.2, 3);
  }
  // the recap cards: dealt into a fan, then each flies into the icon on the verb (shrinking, spinning) and is gone
  function askRecap(T, K, t) {
    const names = askChapters();
    names.forEach((name, k) => {
      const age = t - dealAt(k);
      if (age < 0) return;
      const spread = k - (names.length - 1) / 2;
      const rest = { x: FAN.x + spread * 46, y: FAN.y + k * (FAN.h * 0.62), r: spread * 3.5 };
      const deal = clamp(pop(age, 2.6, 0.5), 0, 1.2);
      const fly = E.inCubic(clamp((t - flyAt(k)) / 0.3));
      if (fly >= 1) return;
      const sway = idleSway(t, k * 1.9, 0.5 * clamp(age - 0.4));
      const x = lerp(lerp(1300, rest.x, Math.min(1, deal)), ICON.x, fly) + sway.dx;
      const y = lerp(rest.y, ICON.y - 40, fly) - Math.sin(fly * Math.PI) * 140 + sway.dy;
      X([T, K], x, y, lerp(1, 0.18, fly) * lerp(0.8, 1, Math.min(1, deal)), rest.r + sway.r + fly * 40, () => {
        uiCard(T, K, -FAN.w / 2, -FAN.h / 2, FAN.w, FAN.h, { r: 24 });
        circle(K, -FAN.w / 2 + 50, 0, 22, C.red);
        text(K, String(k + 1), -FAN.w / 2 + 50, 10, { font: F.anton, weight: 400, size: 30, color: '#FFFFFF', texture: true });
        const face = { font: F.voice, weight: 500, size: 50, ls: 1 };
        while (face.size > 46 && measure(K, name, face) > FAN.w - 120) face.size -= 2;
        text(K, name, -FAN.w / 2 + 92, 18, { ...face, color: C.ink, align: 'left' });
      });
    });
  }
  // the button: the spoken verb on an outlined pill that breathes; the press fills it and a check pops; a badge counts the cards in
  function askButton(T, K, t) {
    const grown = clamp(pop(t - S0 - 0.45, 2.6, 0.5), 0, 1.2);
    if (grown <= 0) return;
    const pressed = t >= T_VERB;
    const press = win(t, T_VERB - 0.08, T_VERB + 0.06, 0.05, 0.12);
    const breathe = 1 + 0.025 * Math.sin(t * 4.2);
    const face = { font: F.anton, weight: 400, size: 96, ls: 1 };
    const w = Math.min(860, measure(K, VERB, face) + (pressed ? 230 : 150)), h = 150;
    X([T, K], BTN.x, BTN.y, grown * breathe * (1 - press * 0.08), -2, () => {
      fillRR(T, -w / 2 + 14, -h / 2 + 16, w, h, h / 2, C.k60);
      fillRR(K, -w / 2, -h / 2, w, h, h / 2, pressed ? C.red : CARD);
      strokeRR(K, -w / 2, -h / 2, w, h, h / 2, pressed ? C.red : C.ink, 6);
      const tx = pressed ? -40 : 0;
      text(K, VERB, tx, face.size * 0.36, { ...face, color: pressed ? '#FFFFFF' : C.ink });
      if (pressed) {
        const k = clamp(pop(t - T_VERB - 0.1, 3, 0.45), 0, 1.2);
        X([K], w / 2 - 80, 0, k, 0, () => {
          circle(K, 0, 0, 44, '#FFFFFF');
          check(K, 1, 2, 50, clamp((t - T_VERB - 0.12) / 0.2), C.red, 9);
        });
      }
    });
    // the badge: +N, one per recap card that has flown in
    const n = askChapters().filter((_, k) => t >= flyAt(k) + 0.3).length;
    if (n > 0) {
      const bump = 1 + ring(t - flyAt(n - 1) - 0.3, 4, 8) * 0.2;
      X([K], ICON.x + 150, ICON.y - 170, bump, 8, () => {
        circle(K, 0, 0, 60, C.ink);
        text(K, '+' + n, 0, 18, { font: F.anton, weight: 400, size: 64, color: '#FFFFFF' });
      });
    }
    // the cursor comes in from the side, presses on the verb, then drifts away
    const arrive = E.outCubic(clamp((t - (T_VERB - 0.5)) / 0.4)), leave = E.inCubic(clamp((t - (T_VERB + 0.5)) / 0.5));
    if (arrive > 0 && leave < 1) cursor(K, lerp(1000, BTN.x + 60, arrive) + leave * 300, lerp(1500, BTN.y + 20, arrive) + leave * 200, 2.2, press);
  }

  function readout(t) {
    return { k: VERB, v: t >= T_VERB ? '✓' : '...', hot: t >= T_VERB };
  }
  function cam(t) {
    const drift = driftCam(t, S0, S1 + 1, { push: 0.03, sway: NOFACE ? 10 : 5 });
    drift.z += 0.025 * win(t, T_VERB - 0.3, T_VERB + 0.8, 0.3, 0.6);
    return drift;
  }
  function draw(T, K, t) {
    moodFx(T, K, t, MOODS);
    askIcon(T, K, t);
    askRecap(T, K, t);
    askButton(T, K, t);
  }
  const MOODS = [['celebrate', T_VERB + 0.05, Math.min(T_VERB + 0.8, T_THUMB - 0.1)]];
  const guy = t => act(t, mood(t, MOODS, {
    focus: [[S0 + 0.2, T_VERB + 0.1, FAN.x - 100, FAN.y + 60], [T_VERB + 0.1, S1 + 1, ICON.x - 60, ICON.y]],
    beats: [[T_THUMB, S1 + 1, 'R', 'thumb']],
    faces: [[T_THUMB, S1 + 1, { smile: 0.95 }], [T_THUMB + 0.14, S1 + 1, { wink: 1 }]],
    gestures: false,
  }));
  SC.ask = {
    label: '// 03 - ' + VERB.toLowerCase(), readout, cam, draw, guy,
    back: NOFACE ? (T, K, t) => ambientBackdrop(T, K, t, { kind: 'rings', y: 980 }) : undefined,
  };
})();
