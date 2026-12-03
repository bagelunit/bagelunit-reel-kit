// Icon Signal example: the recap. A numbered protocol list fills the frame; each row lands on its own spoken line and
// gets its tick a beat later, with a small pictogram on every row. Techniques: S.checklist with per-row `at` and
// `checkAt` from S.cue, a tab title, a warning triangle, a slow camera-free layout that still moves (rows wipe in,
// ticks slam, the triangle blinks), and S.ring on one row's icon (a screen rect) for the last, most important rule.
// Narration: "Before bed, three things. Lock the front door. Close every curtain. And leave one light on in the hall."
const sc = S.pictogram(root, { mode: "light" });
S.setting("none");                                   // no room: the list is the picture (the figure lives on the rows)
const tThree = S.cue("three", 0.12), tLock = S.cue("lock", 0.3), tClose = S.cue("close", 0.5), tLeave = S.cue("leave", 0.7);
const tHall = S.cue("hall", 0.9);

// A small figure at the top acts the beat: it walks across until the first row lands (the opening is never an empty page),
// then points down at the list.
const you = S.figure("you", { x: sc.safe.x1 - sc.fh * 0.3, y: sc.safe.y0 + sc.fh * 0.95, h: sc.fh * 0.8, pose: "stand", facing: "left", at: 0.1 });
you.walkTo(sc.safe.cx + sc.fh * 0.15, 0.2, Math.max(0.8, tLock - 0.6)).pose("point-down", tLock - 0.2);

S.triangle(0.15, { blink: true, size: 110 });

// The list: rows land on their own words, ticks follow 0.6 s later. Icons come from the row text (S.pickObject) or
// `icon`. The list is centred in the safe area below the figure.
const list = S.checklist([
  { text: "LOCK THE *FRONT DOOR*", icon: "key", at: tLock - 0.1, checkAt: tLock + 0.7 },
  { text: "CLOSE EVERY *CURTAIN*", icon: "window", at: tClose - 0.1, checkAt: tClose + 0.7 },
  { text: "ONE *LIGHT* ON IN THE HALL", icon: "bulb", at: tLeave - 0.1, checkAt: tHall + 0.1 },
], { title: "BEFORE BED", at: 0.2, y: 0.6 });                // the title is the hook frame

// The last rule matters most: ring its icon (iconRect is a screen rect) and pulse the figure.
S.ring(list.rows[2].iconRect, tHall + 0.3, { pad: 10 });
you.tremble(tHall + 0.2, 0.8, 0.6);
