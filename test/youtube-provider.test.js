'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createYouTubeProvider, formatDuration } = require('../src/services/media/youtube-provider');
const { createMediaProviderRegistry } = require('../src/services/media-provider-registry');

const VIDEO_ID = 'dQw4w9WgXcQ';
const VIDEO = {
  videoId: VIDEO_ID,
  title: 'Test Video Title',
  url: 'https://youtube.com/watch?v=' + VIDEO_ID,
  duration: { seconds: 213, timestamp: '3:33' },
  views: 1234567,
  author: { name: 'Test Channel' }
};

test('download resolves a watch URL to formatted video info', async () => {
  let received;
  const provider = createYouTubeProvider({
    searchFn: async (arg) => { received = arg; return VIDEO; }
  });
  const result = await provider.download(new URL('https://www.youtube.com/watch?v=' + VIDEO_ID));
  assert.equal(result.ok, true);
  assert.equal(received.videoId, VIDEO_ID);
  assert.match(result.text, /Test Video Title/);
  assert.match(result.text, /Test Channel/);
  assert.match(result.text, /3:33/);
  assert.match(result.text, /1,234,567/);
  assert.match(result.text, /youtube\.com\/watch\?v=dQw4w9WgXcQ/);
});

test('download accepts youtu.be, Shorts, embed and music links', async () => {
  const provider = createYouTubeProvider({ searchFn: async () => VIDEO });
  for (const raw of [
    'https://youtu.be/' + VIDEO_ID,
    'https://www.youtube.com/shorts/' + VIDEO_ID,
    'https://www.youtube.com/embed/' + VIDEO_ID,
    'https://music.youtube.com/watch?v=' + VIDEO_ID,
    'https://www.youtube.com/watch?v=' + VIDEO_ID + '&t=42s'
  ]) {
    const result = await provider.download(new URL(raw));
    assert.equal(result.ok, true, raw);
  }
});

test('download rejects non-video YouTube URLs', async () => {
  const provider = createYouTubeProvider({ searchFn: async () => VIDEO });
  for (const raw of [
    'https://www.youtube.com/playlist?list=PL1234567890',
    'https://www.youtube.com/channel/UC1234567890',
    'https://www.youtube.com/@somechannel',
    'https://www.youtube.com/watch',
    'https://www.youtube.com/watch?v=short'
  ]) {
    const result = await provider.download(new URL(raw));
    assert.deepEqual(result, { ok: false, reason: 'unsupported-media' }, raw);
  }
});

test('download maps a missing video to not-found and failures to provider-error', async () => {
  const missing = createYouTubeProvider({ searchFn: async () => ({}) });
  assert.deepEqual(
    await missing.download(new URL('https://youtu.be/' + VIDEO_ID)),
    { ok: false, reason: 'not-found' }
  );
  const failing = createYouTubeProvider({ searchFn: async () => { throw new Error('boom'); } });
  assert.deepEqual(
    await failing.download(new URL('https://youtu.be/' + VIDEO_ID)),
    { ok: false, reason: 'provider-error' }
  );
});

test('search returns the top matching video', async () => {
  const other = { ...VIDEO, videoId: 'aaaaaaaaaaa', title: 'Second Video' };
  const provider = createYouTubeProvider({
    searchFn: async (query) => {
      assert.equal(query, 'lofi hip hop');
      return { videos: [VIDEO, other] };
    }
  });
  const result = await provider.search('lofi hip hop');
  assert.equal(result.ok, true);
  assert.match(result.text, /Test Video Title/);
  assert.doesNotMatch(result.text, /Second Video/);
});

test('search rejects empty and oversized queries', async () => {
  const provider = createYouTubeProvider({ searchFn: async () => ({ videos: [VIDEO] }) });
  assert.deepEqual(await provider.search(''), { ok: false, reason: 'invalid-query' });
  assert.deepEqual(await provider.search('   '), { ok: false, reason: 'invalid-query' });
  assert.deepEqual(await provider.search('x'.repeat(101)), { ok: false, reason: 'invalid-query' });
});

test('search maps no results to not-found and failures to provider-error', async () => {
  const empty = createYouTubeProvider({ searchFn: async () => ({ videos: [] }) });
  assert.deepEqual(await empty.search('nothing matches this'), { ok: false, reason: 'not-found' });
  const failing = createYouTubeProvider({ searchFn: async () => { throw new Error('boom'); } });
  assert.deepEqual(await failing.search('lofi'), { ok: false, reason: 'provider-error' });
});

test('search times out a hung provider instead of hanging', async () => {
  const hanging = createYouTubeProvider({
    searchFn: () => new Promise(() => {}),
    timeoutMs: 10
  });
  const result = await hanging.search('lofi');
  assert.deepEqual(result, { ok: false, reason: 'provider-error' });
});

test('formats long durations as H:MM:SS and missing duration as LIVE', () => {
  assert.equal(formatDuration(3661), '1:01:01');
  assert.equal(formatDuration(61), '1:01');
  assert.equal(formatDuration(5), '0:05');
  assert.equal(formatDuration(0), 'LIVE');
  assert.equal(formatDuration(undefined), 'LIVE');
});

test('provider registers only public YouTube hosts', () => {
  const provider = createYouTubeProvider({ searchFn: async () => ({ videos: [] }) });
  assert.deepEqual(provider.hosts, ['youtube.com', 'www.youtube.com', 'youtu.be', 'music.youtube.com']);
  assert.doesNotThrow(() => createMediaProviderRegistry([provider]));
});
