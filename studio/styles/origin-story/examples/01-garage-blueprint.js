// Origin shot: a chapter card opens the era, the inventor walks in, and her first design draws itself on a
// blueprint with each spec landing on its spoken word.
// Techniques: S.chapter handing off to the world (until), a custom-look figure entering after the card,
// S.nameTag, S.productCard with specs on words, beats for pose + expression + mark in one list.
const tGarage = V.at("garage"), tAda = V.at("Ada"), tSketch = V.at("sketched");
const sc = S.scene({ empire: "garage", sky: "dawn", growth: 1 });
S.chapter("1937", "The garage years", { kicker: "Chapter one", sub: "Before the factories", at: 0, until: tGarage - 0.3 });

// an invented founder: the inventor rig with her own look (any look field can be overridden)
const ada = S.figure("inventor", { x: sc.heroX("left"), facing: "right", expression: "determined",
  look: { hairStyle: "bun", hair: "#5A3A28", glasses: "round", outfit: "overalls", suit: "#4C6B8A", build: 0.95 } });
ada.enter("left", tGarage - 0.6, 1.1);                     // hidden behind the chapter card, walks in on "garage"
S.narrate(ada, tGarage);
S.nameTag(ada, "Ada, founder", tAda);
S.headline("A *borrowed* garage", tGarage, { size: "xl", until: tSketch - 0.4 });   // one card per beat

// the first design: the sketch draws on, then each spec lands on its spoken word
S.productCard({ kind: "car", name: "Model One", year: "1937", kicker: "Patent drawing", at: tSketch - 0.2,
  specs: [{ text: "3 wheels", word: "wheels" }, { text: "Steel frame", word: "frame" }, { text: "Tiny engine", word: "suitcase" }] });
ada.beats([
  { word: "mechanic", pose: "wrench", expression: "determined" },
  { word: "sketched", pose: "blueprint", expression: "excited", mark: "idea" },
  { word: "suitcase", expression: "laughing", mark: "sparkle" },
]);
S.camera().rise(0, V.duration * 0.9);
