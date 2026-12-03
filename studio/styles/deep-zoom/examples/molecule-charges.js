// Body of scene(V, S, root). One molecule, held still enough to read: a figure, a highlight, partial charges.
// Narration: "A water molecule is bent, at about one hundred and four degrees. Oxygen pulls the shared
//             electrons toward itself, so it carries a slight negative charge, and the hydrogens a slight positive one."
var ctx = S.scene(root, {});
var tBent = S.when("bent", 0.15), tOxy = S.when("oxygen", 0.4), tNeg = S.when("negative", 0.65), tPos = S.when("positive", 0.85);

// The figure sits in the headline band while the shape is the point, then makes room for the charge labels.
var big = S.number({ value: 104.5, suffix: "\u00b0", at: tBent, until: tOxy - 0.3, y: 470, size: 200 });
var R = ctx.regions({ head: big });

var mol = ctx.add(S.molecule({ preset: "water" }));
mol.subject = true;
mol.enter(0, "grow", 1.4);
mol.hook(function (t, s) { s.rot[1] += 22 * Math.sin((2 * Math.PI * t) / 16); });   // a slow sway that keeps the bend readable
ctx.camera.set({ pitch: 6, yaw: 0, fov: 26 });
ctx.camera.life = { push: 0.12, yaw: 5, pitch: 1 };                                  // a calmer sweep (set before framing)
S.frameSubject(ctx.camera, mol.r, R.hero, 0.9);

// Point at the oxygen when it is named, then show the charges on their words.
var O = function (t) { return mol.atomWorld(t, 0); };
S.highlight(O, { at: tOxy, until: tNeg - 0.2, r: 125 });
var rO = mol.atoms[0].r;                                                              // atom radius, world units
S.label("Oxygen", { target: function (t) { return S.vec.add(O(t), [0, rO, 0]); }, sub: "Pulls electrons", stem: true, len: 150, at: tOxy + 0.1, until: tNeg - 0.2 });
mol.charge = function (t) { return V.progress(t, tNeg - 0.3, tNeg + 0.9, "inOutSine"); };   // coral glow on O, ice on H
S.text("\u03b4\u2212", { target: function (t) { return S.vec.add(O(t), [0, 0.95, 0]); }, upper: false, size: 84, weight: 900, color: "coral", align: "center", valign: "middle", at: tNeg });
[1, 2].forEach(function (i) {
  S.text("\u03b4+", { target: function (t) { return S.vec.add(mol.atomWorld(t, i), [0, -0.62, 0]); }, upper: false, size: 72, weight: 900, color: "ice", align: "center", valign: "middle", at: tPos + (i - 1) * 0.15 });
});
