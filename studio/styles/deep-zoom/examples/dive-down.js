// Body of scene(V, S, root). The signature move: one continuous dive from an object down to an atom.
// Narration: "Zoom into a single snowflake. Inside, water molecules lock into a hexagonal crystal.
//             Each molecule is one oxygen and two hydrogens. And every atom is mostly empty space."
var ctx = S.scene(root, {});

// The headline leaves once the dive starts; the bottom band is kept for one lower third per level.
var title = S.say("How small does it *go*?", { at: 0.15 });
var R = ctx.regions({ head: title, foot: 300 });

// Each level lands on its keyword. S.dive builds one view per level and moves the camera through them.
var levels = [
  { kind: "object", object: "snowflake", label: "One snowflake", note: "Six arms, one crystal", keyword: "snowflake" },
  { kind: "crystal-lattice", label: "Hexagonal crystal", note: "Molecules locked in rings", keyword: "crystal" },
  { kind: "molecule", label: "One water molecule", note: "One oxygen, two hydrogens", keyword: "oxygen" },
  { kind: "atom", label: "One atom", note: "Mostly empty space", keyword: "empty" }
];
var dv = S.dive(levels, { center: [R.hero.cx, R.hero.cy], fill: 0.66 });
title.until = Math.max(1.2, dv.arrive[1] - dv.trans[1] - 0.1);

// One lower third per level: it arrives halfway into the dive and leaves as the next dive starts.
for (var j = 0; j < dv.n; j++) {
  var lv = levels[dv.visit[j]];
  var at = j === 0 ? 0.3 : dv.arrive[j] - dv.trans[j] * 0.45;
  var until = j < dv.n - 1 ? dv.arrive[j + 1] - dv.trans[j + 1] * 0.55 : null;
  S.lowerThird(lv.label, lv.note, { at: at, until: until, kicker: "0" + (j + 1) + " / 0" + dv.n, size: 72 });
}
