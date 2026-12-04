# Deep Zoom - art direction

Cinematic macro photography meets a product render. Every scene is a real-feeling object or structure lit in a
near-black studio: glossy and translucent materials (ice, glass, water, metal), a soft key light from the upper left, a
cool rim light, specular highlights with a little bloom, a glossy floor with a faint reflection, out-of-focus dust in
front of and behind the subject, soft spill light in the studio air, film grain and a vignette. The camera moves slowly
and with weight. The signature move is the dive: one continuous camera move from an everyday object down through its
crystal, its molecules, an atom, the nucleus and the quarks, and back out again.

The look is adult, premium and documentary-grade. Think high-end science documentary or product cinematography. It is
never cartoony. Every reel is custom shot code written with the API in `docs.md`; start from `starter/01-intro.js` and
borrow techniques from `examples/SHOTS.md`.

## Golden rules

1. **Nothing childish (owner rule, 2026-11-13).** No cute faces, mascots or characters. No bouncy, elastic or
   overshooting motion: every ease is smooth and weighty (sine, glide, cubic, quart), and things settle, they never pop.
   No candy or saturated toy colours. No rounded or bubbly typography. No emoji-like icons, sparkles, stars or confetti.
   Prefer realistic materials, restrained motion, precise labels and a muted dark palette with the ice-blue accent.
2. **Bold documentary caps (owner rule, 2026-11-13).** All type is heavy upper case, white, tightly tracked at large
   sizes, in short lines anchored to the picture. Emphasis is size and weight, never colour: `*words*` in asterisks
   become the bigger, heaviest line of the block. Never a thin light sans with one gold word. **Never draw an accent
   line or bar** in front of, under or beside a lower third, caption or title. Text builds in with a line wipe and a
   short slide (or word by word with the voice, `sync`), not a plain fade.
3. **Lead with a 3D subject.** Every scene shows an object, a structure or a field of molecules first; text is the
   caption to it. At most one headline per scene (7 words or fewer), plus up to 4 short labels (4 words or fewer) on
   fine leader lines.
4. **Always moving, never bouncy, never frozen.** This is the calm style, so motion is slow, but no frame is ever still:
   the camera keeps its life (slow push, yaw sweep, float), the studio air and dust drift, and every subject that has
   landed keeps its own life (a turntable `spin`, a `float`, a slow sway hook, vibrating molecules, a breathing lattice).
   A held shot is a slow shot, not a still one.
5. **Zoom one level at a time.** Object, material or crystal, molecule, atom, charges; land on the idea; zoom back out
   (`S.dive`, and `S.dive(..., { reverse: true })` for the way back).
6. **Land on the word.** Every element arrives on its spoken word (`S.when("word", frac)`, dive keywords, `sync` text).
   Something is on screen by 0.3 s; everything is settled about 1 s before the scene ends.
7. **Cite on screen.** Any scene that states a finding, number or date from a paper or report gets an `S.source` that
   appears on its keyword and stays to the end, in the corner that is free.
8. **Palette.** Blue-black studio (`#06080E`), text white `#EAF2F8`, secondary text `#B4C3D2`. Accents: ice blue
   `#7FD8FF` (kickers, leader dots, rings, light paths, positive charge, the highlighted value), warm coral `#FF7A59` only
   for negative charge or heat. Atoms use muted chemistry colours (oxygen a deep brick red, hydrogen pearl, carbon
   graphite).
9. **Truth on screen.** Every number, date and scale note comes from the reel's research. Molecule geometry is real
   (water is bent at about 104.5 degrees; ice is a hexagonal lattice where every oxygen has four neighbours). Never draw
   a real person, a brand or a logo.

## Portrait composition (1080x1920)

- Three bands: the headline at the top of the safe area (y 250), the subject in the middle, a lower third at the bottom
  (ending at y 1450). Make the text first, then frame the subject in `ctx.regions({ head, foot }).hero`, so nothing
  overlaps and nothing crosses x 960 (the platform buttons) or y 1620 (the caption).
- One subject, big: it fills 0.7 to 0.9 of the hero region (0.7 under a push-in). A wide structure (lattice, particle
  field) is framed with `S.frameBox`.
- Labels sit beside the subject on leader lines, never across its centre; on a big round subject use `stem` labels.
- The bottom of the frame stays dark and quiet: it is where the floor reflection lives.

## Shot recipes

| Beat | Build it with |
|---|---|
| The hook: an everyday object | `S.object` + `spin`/`float`, glossy floor (`ctx.view.reflect`), the question as the headline at 0.15 s, one label on its word (`starter/01-intro.js`) |
| Going down (or back up) through scales | `S.dive(levels)` with a keyword per level and a numbered lower third per level (`examples/dive-down.js`) |
| One molecule: shape, angle, charges | `S.molecule`, `S.number` for the figure, `S.highlight` on the atom named, `mol.charge` and partial-charge `S.text` (`examples/molecule-charges.js`) |
| A mechanism in a material | `S.lattice` with `buildFrom`/`buildTo`, `disorder` on the word, `lat.anchor` labels, a prop moved with chained `node.to` (`examples/surface-layer.js`) |
| Molecules as a crowd | `S.particles({ behaviour })` with `at` on the word, labels on `anchorAt` points |
| Two states side by side | two `S.view({ rect, clip: true })` views, each with its own camera and subject |
| One headline figure | `S.number` big in the middle of the hero band, a slow turning object behind it at lower opacity |
| Pointing at one thing | `S.highlight(target)`; `flat: true` for a spot on the floor |

Vary the shots: do not use the same recipe twice in a row. A typical arc: the everyday object, a dive down to the level
that matters, the mechanism (lattice, molecule or particles), the idea (a figure or a comparison), a reverse dive back
to the object.

## Don'ts

- No flat cartoon shapes, outlines-only icons, doodles or mascots.
- No more than one headline; never put text over the subject's centre.
- No fast cuts inside a scene, no shake, no strobe, no lens-flare stars.
- Do not colour atoms or bars in bright saturated hues; keep the accent for the one thing that matters.
- Do not use coral for anything other than negative charge or heat, and do not colour single words for emphasis.
- No accent lines or bars next to text, no thin light type, no gold keyword.
- No text under 40 px in a reel, and no typed seconds: cue on words.
