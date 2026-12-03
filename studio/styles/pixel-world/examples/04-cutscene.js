// Worked example: an RPG cutscene that turns into a quest log. The mentor speaks in a dialogue box that types each
// word as it is spoken (the line repeats the narration), the hero reacts with emotes, then the box gives way to a
// checklist whose rows tick on their words.
// Technique: g.dialog synced to the voice, actor.emote, actor.bubble, g.menu with check: true, a closing toast.
const g = S.game(root, { world: "cave", intro: "dither" });
const sa = g.safe, gy = g.groundY;
g.hud({ level: "WORLD 2-1 LEARN", score: false });

const orla = g.actor("orla", { x: sa.x0 + 34 });
const kit = g.actor("kit", { x: sa.x1 - 40, face: -1 });

// sentences 1 and 2 are said in the box (the text must match the narration so the typing follows the voice)
const tSimply = S.cue("simply"), tGaps = S.cue("gaps"), tFill = S.cue("fill");
const dlg = g.dialog([
  { who: "orla", text: "Sage Orla has one rule for learning anything." },
  { who: "orla", text: "Teach it back." },
], { until: tSimply - 0.35 });

kit.emote("?", S.cue("rule"), 1.2);
kit.emote("idea", S.cue("teach") + 0.2, 1.3);
orla.pose("point", S.cue("teach"), tSimply);

// the quest log takes the box's place; each row ticks on its word, and the hero says the last one back
g.menu(["Explain it simply", "Find the gaps", "Fill them"], {
  title: "QUEST LOG", check: true, at: tSimply - 0.3, picks: [tSimply, tGaps, tFill], y: gy + 14,
});
kit.bubble("GOT IT!", tFill + 0.35, Infinity);
kit.cheer(tFill + 0.35, 3);
g.sparkle(sa.cx, gy + 30, tFill, { screen: true });
