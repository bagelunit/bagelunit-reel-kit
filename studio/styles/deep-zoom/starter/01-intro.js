// Body of scene(V, S, root). Deep Zoom: one real-feeling object in a dark studio, every beat cued on a spoken word.
var ctx = S.scene(root, {});                               // canvas, main view, camera; dust, haze and grain are on
ctx.view.reflect = true;                                    // glossy floor: mirrors the nodes marked .reflect

// 1. Text first: the hook headline is on screen at once, and the subject is framed in the space that is left.
var title = S.say("Why is ice *slippery*?", { at: 0.15 }); // the one headline, top of the safe area
var R = ctx.regions({ head: title });                       // R.hero = safe area below the headline

// 2. The hero object: slow turntable plus a gentle float, so it is never still.
var cube = ctx.add(S.object("ice-cube", { material: "ice" }));
cube.reflect = true; cube.shadow = true; cube.subject = true;
cube.spin(12).float(0.03).enter(0, "rise", 2.2);
ctx.view.floor = cube.lo - 0.03;                            // stand it on the studio floor
ctx.camera.set({ pitch: 13, yaw: -12, fov: 28 });
S.frameSubject(ctx.camera, cube.r, R.hero, 0.7);           // 0.7, not 0.8: the push-in below adds about 20 %
ctx.camera.move("push-in", { from: 0, to: V.duration });

// 3. Beats on the words (S.when falls back to a share of the scene and reports a word the narration lacks).
var tFrozen = S.when("frozen", 0.3), tSlides = S.when("slides", 0.55), tWhy = S.when("why", 0.85);
S.label("Frozen water", { target: cube, offset: [0, cube.top, 0], sub: "Solid H2O", at: tFrozen, until: tWhy - 0.2 });
cube.to(tSlides - 0.15, { pos: [0.32, 0, 0], rot: [0, 0, -4] }, 1.3, "sine")      // it slides away from the fingers...
    .to(tSlides + 1.4, { pos: [0, 0, 0], rot: [0, 0, 0] }, 1.8, "sine");          // ...and settles back
S.highlight(function (t) { var p = cube.point(t); return [p[0], ctx.view.floor, p[2]]; }, { at: tWhy, r: 220, flat: true });  // where ice meets the floor
