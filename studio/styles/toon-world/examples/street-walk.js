// Example: a long world and a walk. Techniques: S.scene(loc, { span }) for a street three screens wide, .walkTo with the
// walk cycle, cam.follow to track the walker, S.motionLines, props that pop in on their words and get carried (.hold),
// a sticker whose bullet rows pop on their words (points + pointsAt), and a payoff with a burst, a hop and confetti.
const tWalk = S.at("walks"), tLitter = S.at("litter"), tHello = S.at("hello", tLitter), tPage = S.at("page", tHello);
const tFriday = S.at("friday", tPage), tFive = S.at("five", tFriday);

const sc = S.scene("city-street", { span: 3 });
const W0 = sc.Ww, end = sc.Wt - W0 * 0.5;
const kai = S.character("kai", { x: W0 * 0.45, facing: "right", expression: "happy", pose: "wave" });
const sam = S.character("sam", { x: W0 * 1.75, facing: "left", expression: "smile" });   // the neighbour, met on the way

// the walk: three legs between the beats, the camera follows with a little lead
kai.walkTo(W0 * 1.2, tWalk, Math.max(1, tLitter - tWalk - 0.2));
kai.walkTo(W0 * 1.45, tHello - 0.9, 0.8);
kai.walkTo(end, tPage + 0.4, Math.max(1, tFriday - tPage - 0.6));
S.motionLines(kai, tWalk, tFriday);
sc.cam.follow(kai, 0, tFriday, { lead: 40 });

// beats on the way
S.prop("coffee", { x: W0 * 1.22, y: sc.G - 18, size: 0.45, at: 0.2, until: tLitter + 0.1 });   // a dropped cup on the pavement
kai.pose("point-down", tLitter - 0.15).expression("determined", tLitter).emote("sparkle", tLitter + 0.2);
kai.pose("wave", tHello - 0.1).lookAt(sam, tHello - 0.2);
sam.pose("wave", tHello).expression("happy", tHello).emote("heart", tHello + 0.1);
kai.hold("book", tPage - 0.1, tFriday + 0.2).pose("hold", tPage - 0.1).expression("thinking", tPage);

const todo = S.sticker("On the way", tLitter - 0.4, { size: "lg", y: 0.2, points: ["Pick up litter", "Say hello", "Read one page"], until: tFriday - 0.1 });
todo.pointsAt([tLitter, tHello, tPage]);

// the payoff: Kai stops, turns to us, and the number lands
kai.face("front", tFriday).pose("celebrate", tFive - 0.1).expression("excited", tFive).hop(tFive, 18);
S.sticker("*5* pages", tFive - 0.05, { size: "xl", y: 0.2, sub: "by Friday", icon: "book" });
sc.cam.focus(kai, tFriday, 0.6, 1.25);
sc.cam.shake(tFive, 10, 0.35);
S.confetti(tFive);
S.captions();
