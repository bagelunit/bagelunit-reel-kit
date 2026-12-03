// Example: an evidence board on cork. The case and the scene of the crime are up from frame 0; suspects are pinned
// up as they are named, red string runs from the vault to each of them, the camera visits each face, pulls back to
// the whole board, then circles the one who talked.
S.desk(root, { surface: "cork", drift: 1.4 });
const tLedger = V.at("ledger"), tClerk = V.at("clerk", tLedger), tBank = V.at("banker", tClerk), tWatch = V.at("watchman", tBank);
const tOnly = V.at("Only", tWatch), tTalk = V.at("talked", tOnly);
const W = V.width, s = V.s;
// already on the board at frame 0, so the opening frame is never empty
const caseCard = S.labelStrip("Case 114: the missing ledger", { cx: s(690), cy: s(360), h: s(70), maxW: s(500), rot: -1.2, color: "white" });
const vault = S.photo({ subject: "building", tone: "silver", cx: s(720), cy: s(640), w: s(320), rot: 3, caption: "The vault", border: "white" });
S.pin(vault, 0.5, 0.04);
// the suspects: a zigzag down the tall frame, each a print with an index card pinned over its foot
const people = [
  { who: "The clerk", note: "Kept the books", subj: "portrait", cx: 290, cy: 620, t: tClerk },
  { who: "The banker", note: "Held the vault key", subj: "portrait-woman", cx: 730, cy: 1080, t: tBank },
  { who: "The watchman", note: "On duty that night", subj: "group", cx: 300, cy: 1180, t: tWatch }
].map((p, i) => {
  const ph = S.photo({ subject: p.subj, tone: "silver", cx: s(p.cx), cy: s(p.cy), w: s(300), rot: i % 2 ? 2.5 : -2.5, border: "white", seed: 900 + i * 37 });
  const card = S.indexCard({ title: p.who, lines: [p.note], cx: s(p.cx + (i % 2 ? -10 : 20)), cy: s(p.cy + 250), w: s(330), rot: i % 2 ? -1.5 : 1.8, layer: "front" });
  S.place(ph, p.t - 0.5, "drop");
  S.place(card, p.t - 0.25, "drop");
  S.string(S.pin(vault, 0.3 + i * 0.2, 0.92), S.pin(ph, 0.5, 0.05), { at: p.t + 0.1, dur: 0.8 });
  return { ph, card, t: p.t };
});
S.place(caseCard, 0, "none");
S.place(vault, 0, "none");
// camera: the whole board, a visit to each suspect as they are named, the whole board again, then the one who talked
const both = (a, b) => S.bounds(a, b);                                           // one rect around a print and its card
const board = S.bounds(caseCard, vault, people.map((p) => [p.ph, p.card]));       // everything on the board
S.camera.push(both(caseCard, vault), 0, tClerk - 0.3, { from: 0.8, to: 0.9, cut: true });   // open close on the case
people.forEach((p) => S.camera.focus(both(p.ph, p.card), p.t - 0.25, 0.9, { fill: 0.78 }));
S.camera.push(board, tOnly - 0.9, tTalk - tOnly + 0.7, { from: 0.96, to: 1.0, glide: 0.9, lower: true });   // lower: leave the quote band free
const last = people[2];
S.camera.push(both(last.ph, last.card), tTalk - 0.1, null, { from: 0.76, to: 0.86, glide: 0.8 });
S.inkCircle(last.card, 0.42, 0.2, 0.8, 0.3, tTalk + 0.15, { dur: 0.7 });
S.stamp(last.ph, "Talked", { at: tTalk + 0.6, fx: 0.5, fy: 0.42, color: "red", size: s(54) });
S.pullQuote("Only *one* of them ever talked", { at: tOnly, end: tTalk - 0.15, pos: "bottom" });
