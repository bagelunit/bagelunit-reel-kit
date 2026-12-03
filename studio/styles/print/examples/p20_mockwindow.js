/* P20 · MOCK WINDOW. A no-face explainer scene: an AI chat window that types, works and answers on the voice's words, over a backdrop
   that never holds still, with pill captions ("captions": { "style": "pill" } and "presenter": false in reel.json).
   The cue words ('one', 'two', 'three') come from this example's script; use words from yours (wordAt), never typed seconds.
   Always moving: the sliding stripes (ambientBackdrop), the floating window, the turning spinners, the blinking caret, the breathing
   send button, the drifting camera (driftCam), and the pill that floats. See playbook/explainer.md. */
(() => {
  const T_ONE = wordAt('one', 3, 1, 4), T_TWO = wordAt('two', T_ONE, 1, 9), T_THREE = wordAt('three', T_TWO, 1, 14);
  const steps = [
    { kind: 'user', t0: 0.1, t1: Math.min(T_ONE - 0.4, 2.6), text: 'Fix my hook: "Hey everyone, today I want to talk about views."' },
    { kind: 'tool', t0: T_ONE - 0.3, t1: T_ONE + 1.0, text: 'Using the hook skill' },
    { kind: 'status', t0: T_ONE + 0.5, t1: T_TWO - 0.2, text: 'Reading your first 3 seconds' },
    { kind: 'card', t0: T_TWO, label: 'Mistake 2 of 5', text: 'No tension. Ask a question they cannot answer yet.' },
    { kind: 'answer', t0: T_THREE, t1: T_THREE + 2.4, text: 'Change the picture every second. Something always moves.' },
  ];
  SC.win = {
    label: '// 01 - the hook',
    back: (T, K, t) => ambientBackdrop(T, K, t),
    cam: t => driftCam(t, 0, sceneEnd('win'), { push: 0.03 }),   // never locked, and at rest on the cut
    draw: (T, K, t) => { aiWindow(T, K, 70, 240, 880, 1020, { t, title: 'assistant', model: 'Model 5', steps }); },
  };
})();
