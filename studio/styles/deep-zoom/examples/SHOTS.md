# Deep Zoom examples

Worked shots for fresh authoring. Each file is the body of `function scene(V, S, root)`; its header comment holds the
narration it was written for. Borrow the technique, never paste the shot: every reel gets its own shot code. Every cue
goes through `S.when(word, fraction)`, so a shot still plays (and the check names the word) when a script never says it.

| File | The picture | Narration it fits | Technique |
|---|---|---|---|
| `../starter/01-intro.js` | An ice cube turns and floats under the hook headline, slides on "slides", a floor ring lights on "why" | "Start with something ordinary, a cube of frozen water. ... Why is ice so slippery?" | text first, `ctx.regions` for framing, `node.float`, a keyed slide, `S.highlight({ flat: true })` on the floor |
| `dive-down.js` | One continuous dive: snowflake, hexagonal crystal, water molecule, atom; a numbered lower third per level | "Zoom into a single snowflake. Inside, water molecules lock into a hexagonal crystal. Each molecule is one oxygen and two hydrogens. And every atom is mostly empty space." | `S.dive` with keywords, its `visit` / `arrive` / `trans` times for the lower thirds, a headline that leaves when the dive starts |
| `molecule-charges.js` | A water molecule sways; 104.5 degrees counts up, the oxygen gets a ring and a stem label, then coral and ice partial charges | "A water molecule is bent, at about one hundred and four degrees. Oxygen pulls the shared electrons toward itself, so it carries a slight negative charge, and the hydrogens a slight positive one." | `S.number` in the head band then `ctx.regions({ head })`, `mol.atomWorld` targets with `S.vec.add` offsets, `mol.charge`, `S.text` with `upper: false`, a calmer `camera.life` set before framing |
| `surface-layer.js` | A crystal builds bottom first, its top layer loosens on "loose", "Almost liquid" writes itself word by word, a steel blade glides across | "At the surface, the top layer of molecules never fully locks in place. It stays loose, almost liquid, even below freezing. A skate blade glides on that thin layer." | `S.lattice` build and disorder on words, `lat.anchor` labels, `S.frameBox` / `S.boxView` for a wide structure, `S.say({ sync: true })`, a prop moved with chained `node.to` keys |

Tested 2026-12-02 through the kit (stand-in voice, `kit scene check`, `kit render --final`, `qa.py`): no errors, nothing
outside the safe area, motion passes in every 0.3 s.
