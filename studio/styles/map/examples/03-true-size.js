// Example: true-size comparison. Britain's outline drops onto Australia, ghost copies tile across the country one
// after another, and the count lands as a giant headline. Technique: S.silhouette (solid + ghost), timing a series
// of copies across a word span, S.headline with *em*, S.camera.push to keep the frame alive.
const m = S.map(root, { region: "australia" });
const tB = V.at("Britain"), tT = V.at("tiny", tB), tF = V.at("fit", tT), tX = V.at("thirty", tF);

S.kicker("TRUE SIZE", { at: 0.2 });
S.camera.push(1.08, 0, V.duration);
S.silhouette("uk", "uluru", { at: tB, color: "yellow", label: "Britain" });

// ghost copies march across the land between "fit" and "thirty"
const spots = ["125,-20", "140,-22", "120,-28", "132,-18", "145,-30", "122,-32", "138,-27", "117,-24", "146,-21"];
spots.forEach((p, i) => S.silhouette("uk", p, { at: tF + (i * (tX - tF)) / spots.length, ghost: true, enter: "drop" }));

S.headline("FITS *30 TIMES*", { at: tX - 0.1, pos: "bottom", size: 130 });
