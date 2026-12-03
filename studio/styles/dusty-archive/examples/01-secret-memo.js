// Example: a typed memo read up close. The page types itself while the camera rides the typing head, the reason is
// redacted on the word "blacked", a red pencil underlines the order, then a hard stamp lands and the camera pulls back.
S.desk(root, { surface: "felt" });
const tMarch = V.at("March"), tOrder = V.at("ordered", tMarch), tBlack = V.at("blacked", tOrder), tStamp = V.at("stamped", tBlack), tFifty = V.at("fifty", tStamp);
const [slot] = S.slots(1, { top: true });
const memo = S.document({
  header: "Ministry of Works, Northern District", title: "Memorandum", date: "12 March 1943", to: "Captain R. Hale", from: "District Office",
  subject: "Old river bridge", body: "You are ordered to destroy the old river bridge before dawn. The reason is that the enemy convoy will cross at first light. Burn this note.",
  redact: ["the enemy convoy will cross at first light"], cx: slot.cx, cy: slot.cy, w: slot.w * 0.96, h: slot.h * 0.84, rot: -0.8, clip: true, cpl: 28,
  typeAt: tMarch - 0.4, typeEnd: tBlack - 0.2
});
S.clutter(memo.rect, { count: 3, kinds: ["envelope", "pen", "photo"], tone: "silver" });
S.place(memo, 0, "none");
memo.redactAt(tBlack);
// the reader's eye: open on the whole page, ride the typing head close, then pull back for the stamp
const page = S.camera.state(memo, { fill: 0.9, top: true });
S.camera.set(page.x, page.y, page.zoom * 0.96, page.rot);
S.camera.follow((t) => { const h = memo.head(t); return { x: memo.point(0.5, 0.5)[0], y: h.y }; }, tMarch - 0.2, { within: memo, zoom: page.zoom * 1.32, top: true, blend: 1.0 });
S.camera.push(memo, tStamp - 0.7, null, { from: 0.9, to: 0.98, top: true, glide: 0.8 });
// marks on the page, all cued on the words
memo.find("destroy the old river bridge").forEach((r, i) => S.underline(memo, r, tOrder + 0.2 + i * 0.3));   // a phrase may wrap: one stroke per line
S.stamp(memo, "Top Secret", { at: tStamp, fx: 0.6, fy: 0.9, rot: -9, size: memo.w * 0.1 });
S.pullQuote("Sealed for *fifty* years", { at: tFifty - 0.2, pos: "top", italic: false });
