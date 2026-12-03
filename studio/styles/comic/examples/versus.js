// Example: a versus page. Two tall panels face off, then the camera pulls back for the fight.
// Techniques: page weights for a tall top row, reading small panels at camera zoom (each fills the screen),
// villain vs hero staging with facing, icons inked into a panel, speed and focus lines, then a page-size
// SFX outside any panel (x, y in page px) with a flash and a shake.
const tOld = S.at("old"), tAcid = S.at("acid", tOld), tLith = S.at("lithium", tAcid), tReady = S.at("ready", tLith);
const tRound = S.at("round", tReady), tFight = S.at("fight", tRound);

// Rows: a tall top row of two panels (weights), a short bottom panel for the bell
const pg = S.page(3, { weights: [2.3, 1], slant: 2 });
const [OLD, NEW, BELL] = pg.panels;
S.scene(OLD, "halftone", { palette: "purple" });
S.scene(NEW, "speed", { palette: "blue" });
S.scene(BELL, "action", { palette: "red" });

// Left corner: the villain plays the old battery. A half-width panel is read at about zoom 1.6,
// so its lettering can be smaller on the page and still reads 44 px or more on screen.
S.read(OLD, 0);
const vex = S.character("vex", { panel: OLD, shot: "full", x: 0.5, y: 0.97, facing: "right", pose: "crossed", expression: "smirk" });
S.caption("The old battery", { panel: OLD, pos: "top", at: 0.2, label: "IN THIS CORNER" });
S.icon("battery", OLD.bg, OLD.w * 0.78, OLD.h * 0.42, 90);
S.balloon("Heavy, slow, and full of *acid.*", { speaker: vex, at: S.at("heavy", tOld), end: tLith - 0.5 });
vex.pose("fist", tAcid).expr("angry", tAcid);

// Right corner: the hero plays lithium; speed lines already move behind him
S.read(NEW, tLith, { lead: 0.5 });
const ace = S.character("ace", { panel: NEW, shot: "full", x: 0.5, y: 0.97, facing: "left", pose: "fight", expression: "determined" });
S.caption("Lithium", { panel: NEW, pos: "top", at: tLith - 0.1, label: "AND IN THIS CORNER", tone: "white" });
S.icon("bolt", NEW.bg, NEW.w * 0.22, NEW.h * 0.42, 90);
S.balloon("Light, fast, and *ready.*", { speaker: ace, at: S.at("light", tLith), end: tRound - 0.3, kind: "shout" });
ace.pose("cheer", tReady).expr("grin", tReady);

// The bell: pull back to the whole page, the bottom panel inks in, a page-size SFX lands on "fight"
S.camera.page(tRound - 0.5, 0.6);
S.revealPanel(BELL, tRound - 0.2, "flash");
S.caption("Round one...", { panel: BELL, pos: "tl", at: tRound - 0.1, tone: "dark" });
S.focusLines(BELL, { at: tFight - 0.1, cx: 0.6, cy: 0.5, clear: 0.25 });
S.sfx("FIGHT!", { x: pg.area.x + pg.area.w * 0.6, y: BELL.bbox.y + BELL.bbox.h * 0.55, at: tFight, size: 170, palette: "fire", burst: true, rotate: -6 });
S.camera.flash(tFight + 0.15, 0.7);
S.camera.shake(tFight + 0.2, 18, 0.6);
