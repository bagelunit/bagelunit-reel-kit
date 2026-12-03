// Worked example: a boss battle. The problem is the boss, each fix is an attack that lands on its own word, the HP
// drains hit by hit, and a battle menu in the free ground area moves its cursor to each move as it is named.
// Technique: g.boss + hits on S.cue times, hero runTo / attack pose / jump back, g.menu with picks, a victory banner.
const g = S.game(root, { world: "city", intro: "wipe" });
const sa = g.safe, gy = g.groundY;
g.hud({ level: "FINAL BOSS", hearts: 3 });

const tBoss = S.cue("boss");
const moves = [
  { text: "2-MINUTE RULE", t: S.cue("rule") },
  { text: "SET A TIMER", t: S.cue("timer") },
  { text: "TINY FIRST STEP", t: S.cue("step") },
];
const tWin = S.cue("defeated");

// the boss rises in on "boss"; every move is a hit, and it explodes on "defeated"
const boss = g.boss("golem", { name: "PROCRASTINATION", appear: tBoss - 0.6, hits: moves.map((m) => m.t + 0.12), defeat: tWin });

// the hero dashes in, strikes on the word and hops back, then cheers when the boss falls
const homeX = sa.x0 + 24, reach = boss.x - 34;
const kit = g.actor("kit", { x: homeX });
kit.emote("!", tBoss - 0.2, 0.8);
moves.forEach((m) => {
  kit.runTo(reach, m.t - 0.3, 0.26);
  kit.pose("attack", m.t - 0.05, m.t + 0.22);
  kit.jump(m.t + 0.2, { h: 10, dur: 0.32, dx: homeX - reach });
  g.popup("-33", boss.x, boss.top + 6, m.t + 0.12, { color: "white" });
});
kit.cheer(tWin + 0.3, 3);

// battle menu below the floor: the cursor sits on each move as it is named, used moves turn yellow
g.menu(moves, { title: "MOVES", at: tBoss, picks: moves.map((m) => m.t), y: gy + 14, dim: true });

g.banner("VICTORY!", tWin + 0.05, { scale: 3, y: sa.y0 + 70 });
