// Hook shot: the company plate, the founder over his empire, a headline and a number, each landing on its word.
const sc = S.scene({ empire: "auto", sky: "day", growth: 0.3 });           // aerial empire, sky, camera (it drifts by itself)
const boss = S.figure("founder", { x: sc.heroX("left"), facing: "right", expression: "confident" });
S.narrate(boss);                                                          // lip-sync every narration word
S.plate("Halvorine Motors", "1937 - 2026", { kicker: "The entire history of" });

const tGarage = V.at("garage"), tForty = V.at("forty"), tBillion = V.at("billion"), tNobody = V.at("nobody");
S.headline("From one garage to *forty* factories", tForty - 0.1, { pos: { x: 0.5, y: 0.36 }, until: tBillion - 0.3 });
S.grow(tGarage, tBillion);                                                // the missing factories pop in, in rank order
boss.pose("point-up", tForty - 0.15).expression("excited", tForty);
S.stat("$48B", "annual revenue", tBillion - 0.1, { pos: { x: 0.5, y: 0.36 }, size: "lg", until: tNobody - 0.3 });   // one card at a time
boss.pose("money", tBillion).emote("dollar", tBillion + 0.2);

// the turn: the cards clear, a new headline, the founder shrugs and the camera pushes in on his face
S.headline("Nobody *believed* it", tNobody, { pos: { x: 0.5, y: 0.36 }, size: "xl", rot: 1.5 });
boss.pose("shrug", tNobody).expression("skeptical", tNobody).emote("question", tNobody + 0.3);
S.camera().rise(0, tNobody).focus(boss, tNobody - 0.2, 0.9, 1.3);
