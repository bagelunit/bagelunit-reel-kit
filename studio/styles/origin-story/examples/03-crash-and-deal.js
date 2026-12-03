// Turn shot: the crash hits (storm sky, a falling chart, a camera shake), then a rival walks in and the deal is
// signed and sealed on its words.
// Techniques: two figures at a smaller scale, one entering mid-scene, S.chart with falling points on words,
// a card that hands over to the next card (until), S.contract signatures and seal on words, cam.shake + focus.
const tCrash = V.at("crash"), tHalf = V.at("half"), tBanks = V.at("banks"), tRival = V.at("rival"), tBought = V.at("bought");
const sc = S.scene({ empire: "auto", sky: "storm", growth: 0.8 });
const [xL, xR] = sc.slots(2);                                     // two evenly spaced stage marks
const boss = S.figure("founder", { x: xL, facing: "right", expression: "worried", scale: 0.86 });
S.narrate(boss, 0, tRival - 0.2);
const rival = S.figure("investor", { x: xR, facing: "left", expression: "smug", scale: 0.86 });
rival.enter("right", tRival - 0.4, 1.0);                          // hidden until he walks in on "rival"
S.narrate(rival, tRival);

S.headline("The *crash*", tCrash - 0.05, { size: "xl", color: "#C8503C", until: tHalf - 0.6 });
S.camera().shake(tCrash, 18, 0.6);
S.chart({ title: "Yearly sales", falling: true, at: tHalf - 0.5, until: tRival - 0.3, points: [
  { label: "1979", value: 9.4 }, { label: "1980", value: 7.1, word: "half" }, { label: "1981", value: 4.6, note: "banks call", word: "banks" },
], prefix: "$", suffix: "B" });
boss.beats([
  { word: "crash", pose: "facepalm", expression: "shocked", mark: "sweat" },
  { word: "banks", pose: "worried", expression: "worried", mark: "exclaim" },
]);

S.contract({ title: "Sale agreement", amount: "$2 billion", parties: ["Halvorine", "Rival group"],
  at: tBought - 0.3, signAt: V.at("two", tBought), sealAt: V.at("dollars", tBought) });
rival.pose("handshake", tBought).expression("laughing", tBought);
boss.pose("sad", tBought).expression("sad", tBought);
S.camera().focus(rival, tRival - 0.2, 0.8, 1.15, { dx: 50 }).to({ x: sc.Ww / 2, zoom: 1.0 }, tBought, 1.0);   // dx keeps him off the right edge
