// The same reel on X, as a post with a video (X API v2, docs.x.com, read 2026-12-06; the client is xApi in video-apis.js).
//
// Flow, each step saved the moment X took it, so a run that stops halfway carries on where it left off:
//   1. POST /2/media/upload/initialize  (media_category tweet_video, media_type video/mp4, total_bytes) -> a media id
//   2. POST /2/media/upload/{id}/append  once per segment of X_SEGMENT bytes, read from storage by range
//   3. POST /2/media/upload/{id}/finalize, then GET /2/media/upload?media_id=..&command=STATUS until X says the video
//      is "succeeded" (a video can only go on a post once it has)
//   4. POST /2/tweets with the text and the media id
// Costs: X bills each post created ($0.015, or $0.20 when its text holds a link: limits.js refuses a link).
//
// Never twice: an init that was never followed by an append posts nothing, so a lost init answer is harmless; each
// segment is saved when X took it, and a segment whose answer was lost is sent again with the same index (X overwrites
// the same index). The one step that cannot be repeated is the post itself: it is marked as sent BEFORE the call, and
// if its answer is lost the post is failed with a plain note ("check the account on X"), never sent a second time.
export const X_SEGMENT = 4 * 1024 * 1024;
const STALE_MS = 30 * 60 * 1000;
const video = (post) => post.media.find((m) => m.role === 'video');
const save = (c) => (c.save ? c.save() : null);

export const segmentPlan = (size) => ({ segment: X_SEGMENT, total: Math.max(1, Math.ceil(size / X_SEGMENT)) });

export function describe(post, name, fake, env) {
  if (post.kind === 'text') return { mode: `a text thread of ${post.thread?.x?.length || 0} posts on X (no video)`, handle: env?.X_HANDLE ? `@${String(env.X_HANDLE).replace(/^@/, '')}` : null, posts: post.thread?.x || [] };
  return {
    mode: 'a post with the video on X',
    handle: env?.X_HANDLE ? `@${String(env.X_HANDLE).replace(/^@/, '')}` : null,
    text: post.text?.x || '',
    media_category: 'tweet_video',
  };
}

export const permalink = (env, id) => `https://x.com/${env?.X_HANDLE ? String(env.X_HANDLE).replace(/^@/, '') : 'i'}/status/${id}`;

// A text thread: the first post, then each next post as a reply to the one before it. Each post id is saved the moment
// X returns it, so a run that stops halfway carries on with the next post. A post is marked as being sent BEFORE the
// call; if its answer is lost the thread is failed with a plain note, never sent a second time.
async function threadStep(c) {
  const { api, post, t, env } = c;
  const parts = post.thread?.x || [];
  if (!parts.length) return c.fail('there are no posts in this X thread');
  t.ids ||= [];
  if (t.sending !== undefined && t.ids.length === t.sending) return c.fail(`post ${t.sending + 1} of the thread was sent to X but no answer came back, so it may or may not be up: check ${env.X_HANDLE ? `@${String(env.X_HANDLE).replace(/^@/, '')}` : 'the account'} on X before posting again`);
  while (t.ids.length < parts.length) {
    const i = t.ids.length;
    t.sending = i; await save(c);
    let r;
    try {
      r = await api.post('/2/tweets', { text: parts[i], ...(i ? { reply: { in_reply_to_tweet_id: t.ids[i - 1] } } : {}) });
    } catch (e) {
      if (e.status === 429 || (e.status >= 400 && e.status < 500 && e.status !== 408)) { delete t.sending; await save(c); }   // X refused: nothing was posted
      throw e;
    }
    if (!r.data?.id) return c.fail(`X did not return the id of post ${i + 1}`);
    t.ids.push(String(r.data.id)); delete t.sending; await save(c);
    c.log(`post ${i + 1} of ${parts.length} sent`, { post_id: t.ids[i] });
  }
  t.status = 'published'; t.published_at = c.stamp; t.media_id = t.ids[0]; t.permalink = permalink(env, t.ids[0]);
  return c.log('thread published', { posts: t.ids.length, post_id: t.ids[0] });
}

export async function step(c) {
  if (c.post.kind === 'text') return threadStep(c);
  const { api, post, t, env } = c;
  const vid = video(post);
  if (t.status === 'pending') {
    if (!t.x_media_id) {
      const head = await env.MEDIA.head(vid.key);
      if (!head) return c.fail('the video is gone from storage');
      const plan = segmentPlan(head.size);
      const r = await api.post('/2/media/upload/initialize', { media_category: 'tweet_video', media_type: 'video/mp4', total_bytes: head.size });
      const id = r.data?.id ?? r.data?.media_id;
      if (!id) return c.fail('X did not return a media id for the upload');
      t.x_media_id = String(id); t.size = head.size; t.segments = plan.total; t.segment_done = 0; t.started = c.stamp;
      c.log('video upload started on X', { segments: t.segments });
      await save(c);
    }
    while (t.segment_done < t.segments) {
      if (c.now - Date.parse(t.started) > STALE_MS) return c.fail('the upload to X ran past 30 minutes before the whole video was sent');
      const i = t.segment_done;
      const start = i * X_SEGMENT;
      const length = Math.min(X_SEGMENT, t.size - start);
      const obj = await env.MEDIA.get(vid.key, { range: { offset: start, length } });
      if (!obj) return c.fail('the video is gone from storage');
      await api.append(t.x_media_id, i, new Uint8Array(await new Response(obj.body).arrayBuffer()));
      t.segment_done = i + 1;
      c.log(`segment ${t.segment_done} of ${t.segments} sent`);
      await save(c);
    }
    if (!t.finalized) {
      const f = await api.post(`/2/media/upload/${t.x_media_id}/finalize`, {});
      t.finalized = true; t.processing = f.data?.processing_info || null;
      await save(c);
    }
    t.status = 'processing'; t.processing_since = c.stamp;
    return c.log('video sent to X, waiting for it to be processed');
  }
  if (t.status === 'processing') {
    let info = t.processing;
    if (info && info.state !== 'succeeded') {
      const s = await api.get(`/2/media/upload?media_id=${t.x_media_id}&command=STATUS`);
      info = s.data?.processing_info || { state: 'succeeded' };
      t.processing = info;
    }
    if (info?.state === 'failed') return c.fail(`X could not process the video: ${info.error?.message || info.error?.name || 'no reason given'}`);
    if (info && info.state !== 'succeeded') {
      if (c.now - Date.parse(t.processing_since || t.started) > STALE_MS) return c.fail(`X did not finish processing the video after 30 minutes (${info.state})`);
      return c.wait('waiting for X to process the video');
    }
    if (t.tweet_sent && !t.tweet_id) return c.fail(`the post request was sent to X but no answer came back, so it may or may not be up: check ${env.X_HANDLE ? `@${String(env.X_HANDLE).replace(/^@/, '')}` : 'the account'} on X before posting again`);
    if (!t.tweet_id) {
      t.tweet_sent = true; await save(c);                       // marked BEFORE the call: a post is never sent twice
      let r;
      try {
        r = await api.post('/2/tweets', { text: post.text?.x || '', media: { media_ids: [t.x_media_id] } });
      } catch (e) {
        if (e.status === 429 || (e.status >= 400 && e.status < 500 && e.status !== 408)) { t.tweet_sent = false; await save(c); }   // X refused: nothing was posted
        throw e;
      }
      if (!r.data?.id) return c.fail('X did not return the id of the new post');
      t.tweet_id = String(r.data.id);
    }
    t.status = 'published'; t.published_at = c.stamp; t.media_id = t.tweet_id; t.permalink = permalink(env, t.tweet_id);
    return c.log('published', { post_id: t.tweet_id });
  }
}
