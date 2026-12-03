// Starter shot: one print on the archive desk, a slow push that never settles, typed date, lower-third, pull quote.
S.desk(root);                                                  // wood desk, lamp, grain, dust, vignette, drifting camera
const tApril = V.at("April"), tShip = V.at("Titanic", tApril), tBig = V.at("largest", tShip);
const [slot] = S.slots(1, { lower: true, top: true });         // the safe area minus the date-stamp and lower-third bands
const ph = S.photo({ subject: "ship", tone: "sepia", cx: slot.cx, cy: slot.cy, w: slot.w * 0.92, rot: -1.5, caption: "Southampton, 1912", tape: true });
S.clutter(ph.rect, { tone: "sepia", count: 4 });               // old papers peeking out around the print
S.place(ph, 0, "develop", { dur: Math.max(1, tShip - 0.2) });  // the image comes up from blank paper
// the camera: starts wide on the print, then creeps in on the ship and keeps creeping to the end
S.camera.push(ph, 0, null, { from: 0.86, to: 1.1, anchor: [0.5, 0.5], anchorTo: [ph.focus.fx, 0.42], lower: true, top: true, cut: true });
S.dateStamp("April 10, 1912", { sub: "Southampton", at: tApril - 0.1, end: tBig - 0.4 });
S.lowerThird("The Titanic", { kicker: "Maiden voyage", sub: "Southampton to New York", at: tShip, end: tBig - 0.3 });
S.pullQuote("the *largest* moving object ever built", { at: tBig, pos: "bottom" });
