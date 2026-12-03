// Growth shot: the decades fly by on an era strip while the empire builds itself behind the boss.
// Techniques: S.timeline (marker travels to each year on its word), S.grow paced to the timeline,
// an assembly line behind the figure, a figure on the right facing left, a camera that climbs to reveal.
const tBoom = V.at("boom"), tFifty = V.at("fifty"), tSeventy = V.at("seventy"), tCont = V.at("continents");
const sc = S.scene({ empire: "auto", sky: "day", growth: 0.12 });
S.assemblyLine({ product: "car", back: true });                    // conveyor behind the figure (portrait-safe)
const exec = S.figure("executive", { x: sc.Ww * 0.64, facing: "left", expression: "confident" });
S.narrate(exec);
S.plate("Halvorine Motors", "1937 - 2026", { kicker: "The boom years", until: tBoom + 1.2 });

// the era strip: one label at a time, so it stays big in portrait; it takes over from the plate
const tl = S.timeline({ title: "Halvorine factories", at: tBoom + 1.0, points: [
  { year: "1937", label: "1 garage", word: "boom" },
  { year: "1950", label: "10 factories", word: "fifty" },
  { year: "1970", label: "*100* factories", word: "seventy" },
  { year: "2000", label: "4 continents", word: "continents" },
] });
S.grow(tFifty - 0.3, tCont);                                       // buildings pop in while the decades pass
exec.beats([
  { word: "boom", pose: "present", expression: "excited" },
  { word: "seventy", pose: "point-up", mark: "exclaim" },
  { word: "continents", pose: "celebrate", expression: "laughing", mark: "sparkle" },
]);
S.camera().rise(0, tCont + 0.5, { fromY: 590, toY: 480, fromZoom: 1.18, toZoom: 1.0 });
