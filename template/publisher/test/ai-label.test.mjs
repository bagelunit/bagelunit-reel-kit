import test from 'node:test';
import assert from 'node:assert/strict';
import { mainBody, carouselBody, aiLabel } from '../src/instagram.js';

const url = (m) => `https://x/${m.key}`;
const reel = (options = {}) => ({ kind: 'reel', media: [{ key: 'v', role: 'video', type: 'video' }], text: { instagram: 'hi' }, options });

test('AI label off by default', () => {
  assert.equal(mainBody(reel(), 'instagram', url, {}).is_ai_generated, undefined);
});
test('worker variable labels every reel, including ones already scheduled', () => {
  assert.equal(mainBody(reel(), 'instagram', url, { INSTAGRAM_AI_LABEL: 'true' }).is_ai_generated, true);
});
test('per-post option wins over the worker variable', () => {
  assert.equal(aiLabel(reel({ instagram_ai_label: false }), { INSTAGRAM_AI_LABEL: 'true' }), false);
  assert.equal(aiLabel(reel({ instagram_ai_label: true }), {}), true);
  assert.equal(aiLabel(reel({ ai_generated: true }), {}), true);
});
test('stories, images and carousels are left alone', () => {
  const env = { INSTAGRAM_AI_LABEL: 'true' };
  assert.equal(mainBody({ kind: 'image', media: [{ key: 'i', type: 'image' }], text: {}, options: {} }, 'instagram', url, env).is_ai_generated, undefined);
  assert.equal(mainBody(reel(), 'instagram_story', url, env).is_ai_generated, undefined);
  assert.equal(carouselBody({ text: {}, options: {} }, ['1', '2']).is_ai_generated, undefined);
});
