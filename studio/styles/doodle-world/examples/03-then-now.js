// Example: then versus now as a split screen. Technique: two S.scene calls with a viewport each (the top half a
// cave, the bottom half a modern street), each with its own camera; S.camera() returns the camera of the scene
// built last, so keep each scene's camera from the scene object (sc.cam). Labels as small headlines placed with
// x/y fractions, props held on their words, a callout linking the two halves.
// Script: examples/03-then-now.txt
const top = S.scene("cave", { viewport: { x: 0, y: 0, w: 1, h: 0.5 }, fireX: 0.78, charScale: 1.35 });
const og = S.character("og", { x: top.Ww * 0.36, facing: "right", expression: "hungry", scene: top });
const bot = S.scene("modern-city", { viewport: { x: 0, y: 0.5, w: 1, h: 0.5 }, charScale: 1.35 });
const nia = S.character("nia", { x: bot.Ww * 0.4, facing: "right", expression: "neutral", scene: bot });

const tThen = S.cue("then"), tSpear = S.cue("spear"), tNow = S.cue("now"), tPhone = S.cue("phone");
S.headline("THEN", tThen - 0.1, { x: 0.28, y: 0.17, size: "md", color: "yellow" });
S.headline("NOW", tNow - 0.1, { x: 0.28, y: 0.62, size: "md", color: "white" });

S.narrate(og, 0, tNow - 0.2);
og.hold("spear", tSpear - 0.15).pose("point", tSpear, 0.3).expression("excited", tSpear);
S.narrate(nia, tNow - 0.1);
nia.hold("phone", tPhone - 0.2).pose("hold", tPhone, 0.3).expression("smug", tPhone + 0.3);
S.callout("dinner", nia, tPhone + 0.3, { anchor: "handR", x: 0.72, y: 0.6 });

top.cam.set({ zoom: 1.05 }).push(1.15, tThen, 2.2);
bot.cam.set({ zoom: 1.05 }).push(1.15, tNow, 2.2);
