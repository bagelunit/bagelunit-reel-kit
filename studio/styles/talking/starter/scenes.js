// ───────────────────────── scenes.js: one TH.scene per beat, cued on spoken words ─────────────────────────
// This example follows the template script in script.txt and shows every layout once. Replace it beat by beat for your take:
// open build/word_index.txt, pick the cue words, and build each beat's graphic for THIS script (styles/talking/GUIDE.md).
//   TH.scene(id, T('word'), 'SPLIT' | 'SEAM' | 'FACE' | 'PAPER' | 'TINT' | 'DARK', { noCap, face, k, cap, voice })
//   graphics go in s.el (under the face); overlays on FACE beats go in s.ov (above the face)
// Each beat sits in its own { } block so names don't collide.
// Safe zone (text and anything that matters): x 60 to 960, y 250 to 1620 on screen. SPLIT shows s.el at 0.8 from (540, 90), so author
// SPLIT graphics between y 290 and 830 (screen 250 to 760, clear of the caption); readable text is 44 px or more on screen (on SPLIT
// that is 55 px as authored).
const KEYWORD = String((REEL.cta && REEL.cta.keyword) || '').toUpperCase();
// the ending: a keyword ask only when reel.json has a tested keyword AND the take says "comment"; else the brand's save or follow ask
const ASK = (() => {   // the spoken ask verb and when it is said; with none, "save" on the last sentence
  const w = TH.W.find((x) => /^(save|follow|share|subscribe|bookmark)/.test(x.n));
  let i = w ? w.i : TH.W.length - 1;
  while (i > 0 && !/[.!?]["”]?$/.test(TH.W[i - 1].text)) i--;   // back to the first word of its sentence
  return { word: w ? w.text.replace(/[^\p{L}]/gu, '') : 'save', t: w ? w.s : (TH.W[i] || { s: 0 }).s + 0.3, i0: i };
})();
const ENDING = KEYWORD && TH.W.some((x) => /^comment/.test(x.n)) ? 'cta' : 'ask';

// 1 · HOOK (SPLIT): the tool card slams in on frame 0, FREE lands on its word
{ const s = TH.scene('hook', 0, 'SPLIT'), p = s.el;
  const card = mk(p, `<div class="ab" style="left:110px;top:300px;width:860px">${TH.paperCard(`<div style="padding:36px 44px">
      ${TH.tag('new tool', { size: 46 })}
      <div class="anton" style="margin-top:22px;font-size:160px;line-height:.95">REEL KIT</div>
      <div style="margin-top:14px;font:600 54px/1.2 Figtree;color:var(--mute)">one take in, one reel out</div></div>`)}</div>`);
  TH.slam(card, 0.02, { s0: 1.25 });
  const free = mk(p, `<div class="ab" style="left:650px;top:330px">${TH.tape('FREE', { size: 96, rot: 6 })}</div>`);
  TH.pop(free, T('free') - 0.04, { s0: 1.8, dy: 0, d: 0.3, ease: 'back.out(2.4)', sound: 'stamp', gain: 0 }); }

// 1b · TINT: one rough take turns into a finished reel (a hard cut keeps the face under 3 s a shot, kit lint FACE-LEN)
{ const s = TH.scene('turn', TH.cut('turns'), 'TINT'), p = s.el, tTake = T('take', s.t0), tReel = T('reel', tTake);
  const a = mk(p, `<div class="ab" style="left:0;width:1080px;top:420px;text-align:center">${TH.tag('take.mov', { kind: 'line', size: 72 })}</div>`);
  const b = mk(p, `<div class="ab" style="left:0;width:1080px;top:800px;text-align:center">${TH.tape('reel.mp4', { size: 120, rot: -3 })}</div>`);
  pop(a, s.t0 + 0.05, { dy: -40 });
  const pct = mk(p, `<div class="ab anton" style="left:0;width:1080px;top:560px;text-align:center;font-size:170px;line-height:1;color:var(--ink)">0%</div>`);
  pop(pct, s.t0 + 0.1, { dy: 30, sound: false });
  TH.count(pct, s.t0 + 0.1, tReel - 0.05, 0, 100, { suffix: '%' });   // the render runs while the words are said: never a still frame
  TH.slam(b, tReel - 0.05, { s0: 1.5 }); TH.drift(b, tReel + 0.3, s.t1, { to: 1.05 }); }

// 2 · PROOF (PAPER): the repo card, the star count rolls up on the spoken number
{ const s = TH.scene('proof', TH.cut("it's called"), 'PAPER'), p = s.el, tN = T('12,000');
  const w = mk(p, `<div class="ab" style="left:140px;top:300px;width:800px">${TH.paperCard(`<div style="padding:56px 40px">${TH.repoWidget('you', 'reel-kit')}</div>`)}</div>`);
  pop(w, s.t0, { dy: 80, s0: 0.92 }); TH.drift(w, s.t0 + 0.35, s.t1, { to: 1.05 });
  TH.count(w.querySelector('.rwN'), tN - 0.1, tN + 0.5, 0, 12000, { sound: 'pop' }); }

// 3 · FACE: "here's how it works", a tag lands on the take (overlays on FACE beats go in s.ov)
{ const s = TH.scene('how', TH.cut("here's"), 'FACE');
  const tg = mk(s.ov, `<div class="ab" style="left:80px;top:300px">${TH.tag('how it works', { kind: 'acc', size: 48 })}</div>`);
  pop(tg, T('works') - 0.1, { dx: -60, dy: 0 }); }

// 4 · DARK: the four steps on a lit card over its own blurred copy; the frame slides to each step as it is named
{ const s = TH.scene('steps', TH.cut('you record'), 'DARK'), p = s.el;
  const STEPS = [['01', 'You record one take'], ['02', 'Pauses get cut'], ['03', 'Captions get written'], ['04', 'Graphics get built']];
  const html = TH.glowCard(`<div style="padding:40px 34px 26px"><div class="row" style="justify-content:space-between;padding:0 12px">${TH.tag('how it works', { kind: 'acc', size: 40 })}<span class="mono" style="font-size:38px;color:var(--mute)">4 steps</span></div>
      ${STEPS.map(([n, t], k) => `<div class="st row" style="height:132px;padding:0 16px;border-top:2px solid ${TH.alpha(C.paper, 0.1)};margin-top:${k ? 0 : 24}px;gap:26px"><span class="anton" style="font-size:56px;color:var(--accent)">${n}</span><span style="font:700 46px Figtree">${t}</span></div>`).join('')}</div>`);
  TH.blurClone(p, html);
  const card = mk(p, `<div class="ab" style="left:100px;top:330px;width:860px">${html}</div>`);
  pop(card, s.t0, { dy: 80, s0: 0.92 }); TH.drift(card, s.t0 + 0.3, s.t1, { to: 1.04 });
  const cues = [T('record'), T('cuts')];
  TH.later(() => { const R = [...card.querySelectorAll('.st')].map((g) => TH.rectOf(g, card));
    TH.slider(card, R.slice(0, 2).map((r, k) => ({ x: r.x + 8, y: r.y + 8, w: r.w - 16, h: r.h - 16, at: cues[k] - 0.05 })), { r: 16 }); }); }

// 4b · SEAM: the same list on paper above the take for steps 3 and 4 (no shot over 5 s, kit lint SHOT-LEN); the frame carries on
{ const s = TH.scene('steps2', TH.cut('it writes'), 'SEAM'), p = s.el;
  const ROWS = [['03', 'Captions get written'], ['04', 'Graphics get built']];
  const card = mk(p, `<div class="ab" style="left:100px;top:330px;width:860px">${TH.paperCard(`<div style="padding:30px 34px 20px">${TH.tag('how it works', { kind: 'acc', size: 40 })}
      ${ROWS.map(([n, t]) => `<div class="st row" style="height:150px;padding:0 16px;gap:26px"><span class="anton" style="font-size:64px;color:var(--accent)">${n}</span><span style="font:700 54px Figtree">${t}</span></div>`).join('')}</div>`)}</div>`);
  pop(card, s.t0, { dy: 60, s0: 0.94, sound: false });
  const cues = [T('writes', s.t0 - 0.1), T('builds', s.t0)];
  TH.later(() => { const R = [...card.querySelectorAll('.st')].map((g) => TH.rectOf(g, card));
    TH.slider(card, R.map((r, k) => ({ x: r.x + 8, y: r.y + 8, w: r.w - 16, h: r.h - 16, at: Math.max(s.t0 + 0.05, cues[k] - 0.05) })), { r: 16 }); }); }

// 5 · FACE: "and the best part?" a tape sticker slaps onto the take
{ const s = TH.scene('best', TH.cut('and the best'), 'FACE');
  const st = mk(s.ov, `<div class="ab" style="left:150px;top:360px">${TH.tape('the best part', { size: 90, rot: -5 })}</div>`);
  TH.pop(st, T('best') - 0.04, { s0: 1.8, dy: 0, d: 0.3, ease: 'back.out(2.4)', sound: 'stamp' }); }

// 6 · SEAM: it runs on your own laptop (device mockup on grid paper; the take sits under the seam)
{ const s = TH.scene('laptop', TH.cut('it runs'), 'SEAM'), p = s.el;
  const screen = `<div style="height:100%;background:var(--sheet);padding:34px 38px;box-sizing:border-box;font:600 40px 'JetBrains Mono';color:var(--ink)">
      <div style="color:var(--mute)">~/reels $</div><div class="lpT" style="margin-top:14px"></div><div class="lpOk" style="margin-top:26px;color:var(--ink2)">✓ rendered on this machine</div></div>`;
  const d = mk(p, `<div class="ab" style="left:150px;top:280px">${TH.device(screen, 740, 380)}</div>`);
  pop(d, s.t0, { dy: 70, s0: 0.92 });
  TH.type(d.querySelector('.lpT'), 'kit render my-reel', s.t0 + 0.15, { cps: 34, caret: true });
  pop(d.querySelector('.lpOk'), T('laptop') - 0.05, { dx: -30, dy: 0, sound: 'pop' }); }

// 7 · TINT: 4 hours struck out, 20 minutes rolls up
{ const s = TH.scene('result', TH.cut('my last'), 'TINT'), p = s.el, t20 = T('20'), t4 = T('4', t20);
  const now = mk(p, `<div class="ab" style="left:0;width:1080px;top:380px;text-align:center"><div class="anton" style="font-size:260px;line-height:1"><span class="r20">0</span><span style="font-size:120px"> MIN</span></div><div style="margin-top:6px">${TH.tag('my last reel', { kind: 'ink2' })}</div></div>`);
  pop(now, s.t0, { dy: 60 });
  TH.count(now.querySelector('.r20'), t20 - 0.08, t20 + 0.4, 0, 20);
  const old = mk(p, `<div class="ab" style="left:0;width:1080px;top:830px;text-align:center"><span class="anton" style="font-size:130px;color:var(--mute)">4 HOURS</span></div>`);
  pop(old, t4 - 0.05, { dy: 30 });
  TH.strike(p, 330, 830, 420, 150, T('hours', t4) + 0.05); }

// 8 · THE ENDING (FACE, captions off: the ending replaces them). With a tested keyword in reel.json and "comment" in the take: the
//     keyword slams on the tape. Otherwise the brand's save or follow ask: the icon fills on the spoken verb (TH.ask).
if (ENDING === 'cta') { const s = TH.scene('cta', TH.cut('comment'), 'FACE', { noCap: true });
  TH.cta(s.ov, KEYWORD, T(KEYWORD, s.t0) - 0.05, { preAt: s.t0, sub: String((REEL.cta && REEL.cta.text) || "I'll send you the link").trim().slice(0, 48), subAt: T('send', s.t0) - 0.05 }); }
else { const s = TH.scene('ask', TH.cut(ASK.i0), 'FACE', { noCap: true });
  TH.ask(s.ov, ASK.word, ASK.t - 0.05, { preAt: s.t0 + 0.05, sub: String((REEL.cta && REEL.cta.text) || '').trim().slice(0, 48), y: 700 }); }

// ── captions: KEY words land on the accent tape (HOT ones on the second ink); numbers count up inside the caption
TH.captions(['free', 'reel', 'kit', '12,000', 'record', 'pauses', 'captions', 'graphic', 'best', 'laptop', '20', 'hours', KEYWORD || ASK.word], { hot: ['free', '20'] });
