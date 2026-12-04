// Body of scene(V, S, root). A mechanism shot: a crystal builds layer by layer, its top layer loosens on the word, and a
// blade glides across it. Shows S.lattice anchors, S.frameBox for a wide structure, a moving prop and a headline that
// is written word by word with the voice (sync).
// Narration: "At the surface, the top layer of molecules never fully locks in place. It stays loose,
//             almost liquid, even below freezing. A skate blade glides on that thin layer."
var ctx = S.scene(root, {});
var tSurf = S.when("surface", 0.1), tLoose = S.when("loose", 0.45), tBlade = S.when("blade", 0.75);

// The headline band is reserved from the start; its words arrive as they are spoken ("almost liquid").
var head = S.say("Almost *liquid*", { at: tLoose + 0.2, sync: true });
var R = ctx.regions({ head: head });

// The crystal: four bilayers that build bottom first, the top one disordered from "loose".
var lat = ctx.add(S.lattice({ layers: 4, radius: 2.1, dof: 0.45, buildFrom: 0.05, buildTo: Math.max(1.2, tSurf + 0.6),
  disorder: 1, disorderAt: tLoose, disorderLayers: 1 }));
ctx.camera.set({ pitch: 24, yaw: -22, fov: 30 });
var ext = S.boxView(lat.radiusXZ, (lat.topY - lat.bottomY) / 2 + 0.6, lat.radiusXZ * 0.87, -22, 24);
S.frameBox(ctx.camera, ext[0], ext[1], R.hero, 0.9);
ctx.camera.drift({ yaw: 1.6 });                           // on top of the default life: a slow orbit

// Labels on lattice anchors: they follow the molecules as the camera moves.
S.label("Ordered crystal", { target: lat.anchor("bottom-layer"), at: tSurf + 0.4, until: tBlade - 0.2, dir: "down", len: 80 });
S.label("Loose top layer", { target: lat.anchor("liquid-layer"), at: tLoose + 0.2, until: tBlade + 0.4, len: 90 });

// The blade: a polished steel prop that drops in before its word, then glides across the surface to the end.
var sz = lat.radiusXZ * 0.36;
var blade = ctx.add(S.object("skate-blade", { scale: sz, color: "#DCE6F0" }));
var y = lat.topY + 0.1 - blade.lo * sz, x0 = -lat.radiusXZ * 0.5, x1 = lat.radiusXZ * 0.5;
blade.to(0, { pos: [x0, y + lat.radiusXZ * 0.8, 0] }, 0)
     .to(tBlade - 0.9, { pos: [x0, y, 0] }, 1.0, "out")
     .to(tBlade + 0.2, { pos: [x1, y, 0] }, Math.max(0.8, V.duration - tBlade - 0.6), "sine");
blade.enter(tBlade - 0.9, "fade", 0.8);
