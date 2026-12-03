// Example: a journey on a parchment map. Places ink in as they are named, the route draws between them and the
// camera rides the head of the route, then pulls back to the whole voyage for the closing figure.
S.desk(root, { surface: "leather" });
const t0 = V.at("Lisbon"), t1 = V.at("Verde", t0), t2 = V.at("Recife", t1), t3 = V.at("Buenos", t2), tDays = V.at("ninety", t3);
const [slot] = S.slots(1, { lower: true, top: true });       // leave the date-stamp band and the lower-third band free
const map = S.map({
  title: "The Southern Passage", terrain: "coast", cx: slot.cx, cy: slot.cy, w: slot.w, h: slot.h * 0.98, rot: 0.6,
  places: [
    { name: "Lisbon", date: "March", x: 0.7, y: 0.25 },
    { name: "Cape Verde", x: 0.32, y: 0.44 },
    { name: "Recife", x: 0.64, y: 0.64 },
    { name: "Buenos Aires", date: "June", x: 0.36, y: 0.86 }
  ]
});
S.place(map, 0, "none");
map.drawPlaces([t0, t1, t2, t3]);
const route = map.route([t0 + 0.2, t1, t2, t3], { style: "sea" });
// camera: open close on the sheet, follow the ship, then back out to the whole voyage
const wide = S.camera.state(map, { fill: 0.96, lower: true, top: true });
S.camera.push(map, 0, t0 + 0.4, { cover: true, from: 1.0, to: 1.06, anchor: [0.55, 0.32], cut: true });   // open close on the top of the sheet
// follow keeps the ship inside the safe area and never lets the close-up slide off the parchment
S.camera.follow((t) => route.head(t), t0, { within: map, zoom: wide.zoom * 1.7, top: true, blend: 1.2 });
S.camera.push(map, tDays - 0.6, null, { from: 0.94, to: 1.0, lower: true, top: true, glide: 1.2 });
S.lowerThird("Ninety days at sea", { kicker: "Spring 1889", sub: "Four ports, one ship", at: tDays });
