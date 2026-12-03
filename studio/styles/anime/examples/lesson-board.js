// Example: shot / reverse-shot in the classroom, chalk notes on the board, a reaction shot to close.
// Techniques: a spoken bubble that lights up word by word, Ren's glasses glint, S.boardText rows on
// their words, a white focus-line reaction shot with an impact frame, subtitles moved below the board.
const tMemory = S.at("Memory"), tDay = S.at("day", tMemory), tWeek = S.at("week", tDay), tSticks = S.at("sticks", tWeek);

const [ask, teach, react] = S.cuts([
  { location: "classroom" },
  { location: "classroom", word: "Memory", enter: "whip-right", board: { clean: true } },
  { location: "plain", word: "sticks", enter: "zoom", color: "#FFFFFF" },
]);

// Cut 1: Yuki asks. The bubble text is the narration, so its words light up as they are spoken.
const yuki = ask.character("yuki", { ...ask.frame("medium", "center"), facing: "front", expression: "thinking", gesture: "think" });
S.narrate(yuki, 0, tMemory);
yuki.beats([{ word: "fast", expression: "sweat-drop", look: "up" }]);
ask.cam.push(1.1, 0, tMemory);
S.bubble("Why do we forget things so *fast*?", 0.2, tMemory - 0.05, { y: 0.24, tail: "down", tailX: 0.45 });

// Cut 2: Ren answers in front of a clean board; each chalk row is written on its word.
const ren = teach.character("ren", { ...teach.frame("medium", "right"), y: 640, facing: "left", expression: "calm", gesture: "glasses" });
ren.glint(tMemory + 0.15);
S.narrate(ren, tMemory, tSticks);
ren.beats([
  { word: "unless", gesture: "explain" },
  { word: "Review", gesture: "explain", expression: "serious", look: "up" },
  { word: "week", gesture: "point-up", expression: "smug" },
]);
S.boardText(teach, "Make it *stick*", ["Review: day 1", "Again: week 1"], [tDay - 0.2, tWeek - 0.2]);
teach.cam.set({ zoom: 1.02 }).push(1.08, tMemory + 0.4, tSticks - tMemory);
S.nameTag("ren", tMemory + 0.1, tMemory + 1.6, { side: "left", y: 0.6 });

// Cut 3: the reaction. White focus lines replace the room, an impact frame lands on the word.
const yuki2 = react.character("yuki", { ...react.frame("close", "center"), facing: "front", expression: "sparkle", gesture: "cheer" });
S.narrate(yuki2, tSticks, V.duration);
react.focusLines(tSticks, V.duration, { layer: "under", bg: "#FFFFFF" });
react.sparkles(tSticks + 0.1, V.duration, { count: 12, area: [0.12, 0.3, 0.76, 0.3] });
S.impact(tSticks, { y: 0.5 });
S.bigWord("It *sticks*!", tSticks + 0.08, { y: 0.24 });

S.subtitles({ y: 0.79 });
