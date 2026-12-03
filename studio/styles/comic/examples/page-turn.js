// Example: a splash page that turns into a second page (a story beat and its answer).
// Techniques: a one-panel splash with a silhouette, rain and a slammed title; S.pageTurn to a page
// built underneath; an inset close-up on the eyes; a thought balloon; a push-in on a face rectangle.
const tNight = S.at("night"), tDrained = S.at("drained", tNight), tNobody = S.at("nobody", tDrained);
const tThen = S.at("then", tNobody), tSaw = S.at("saw", tThen), tSpark = S.at("spark", tSaw), tIdea = S.at("idea", tSpark);

// Page 1: the splash. One panel fills the safe area; the page is read at zoom 1, so the title can be big.
const p1 = S.page("splash");
const [SP] = p1.panels;
S.scene(SP, "city", { mood: "night" });
S.weather(SP, "rain");
const vex = S.character("vex", { panel: SP, shot: "full", x: 0.5, silhouette: true, pose: "hips", scale: 0.9 });
S.caption("Every night, the Baron drained the city's batteries.", { panel: SP, pos: "top", at: tNight - 0.2, label: "MEANWHILE..." });
S.sfx("FZZT!", { panel: SP, x: 0.8, y: 0.56, size: 100, at: tDrained, palette: "zap", burst: "#7FD8FF", cameraShake: true });
const title = S.logo("Lights Out", { x: SP.bbox.x + SP.bbox.w / 2, y: SP.bbox.y + SP.bbox.h * 0.8, maxW: SP.bbox.w * 0.9, maxH: SP.bbox.h * 0.16, at: tNobody, palette: "ice" });
// push in on the silhouette's face rectangle while "nobody knew how" hangs in the air
const face = vex.headRect();
S.camera.focus({ x: face.x - face.w, y: face.y - face.h * 0.6, w: face.w * 3, h: face.h * 3 }, tNobody + 0.3, Math.max(0.4, tThen - tNobody - 0.6), { zoom: 0.75, ease: "inOut" });

// Page 2 is built now but sits UNDER page 1 until the turn. Two panels, an inset close-up in the first.
const p2 = S.page("duo", { inset: { panel: 0, corner: "tr", size: 0.42, aspect: 1.6 } });
const [A, B, EYES] = p2.panels;
S.scene(A, "lab", { mood: "night" });
S.scene(B, "action", { palette: "yellow" });
S.scene(EYES, "focus", { palette: "blue" });
S.pageTurn(tThen - 0.3, 0.9);
S.camera.page(tThen - 0.3, 0.01);                   // the turn is seen at page size
// A and the inset are never revealed, so they are already drawn when page 1 peels away; B inks in later
S.read(A, tSaw, { lead: 0.5, reveal: false });

const nova = S.character("nova", { panel: A, shot: "mid", x: 0.24, scale: 0.9, pose: "think", expression: "think" });
S.character("nova", { panel: EYES, shot: "xclose", expression: "shock", at: tSaw, enter: "pop" });
S.balloon("A tiny *spark...*", { speaker: nova, kind: "thought", x: 0.66, y: 0.74, at: tSpark - 0.3, sync: false });
nova.expr("shock", tSaw);

S.read(B, tIdea, { style: "flash", lead: 0.35 });
S.character("nova", { panel: B, shot: "full", x: 0.5, pose: "cheer", expression: "grin" });
S.caption("...and had an *idea!*", { panel: B, pos: "top", at: tIdea - 0.1, tone: "white" });
S.sfx("PING!", { panel: B, x: 0.74, y: 0.68, at: tIdea + 0.1, palette: "gold", burst: true });
