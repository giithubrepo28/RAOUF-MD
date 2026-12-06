'use strict';

// YouTube link/search resolution for RAOUF-MD.
//
// This adapter resolves public YouTube videos to verified metadata
// (title, channel, duration, views, canonical watch link). It does NOT
// download media bytes: no audio/video file is ever fetched or sent.
// Search uses the free `yt-search` library (no API key, no paid service).
// All URLs reaching this adapter have already passed the registry's
// public-HTTPS + exact-host validation.

const DEFAULT_TIMEOUT_MS = 15000;
const MAX_QUERY_LENGTH = 100;
const MAX_TITLE_LENGTH = 150;
const VIDEO_ID_PATTERN = /^[A-Za-z0-9_-]{11}$/;
const HOSTS = ['youtube.com', 'www.youtube.com', 'youtu.be', 'music.youtube.com'];

function extractVideoId(url) {
  if (!url || typeof url !== 'object') return null;
  const host = String(url.hostname || '').toLowerCase();
  const path = url.pathname || '';
  if (host === 'youtu.be') {
    const id = path.split('/').filter(Boolean)[0];
    return id && VIDEO_ID_PATTERN.test(id) ? id : null;
  }
  if (host === 'youtube.com' || host === 'www.youtube.com' || host === 'music.youtube.com') {
    if (path === '/watch') {
      const id = url.searchParams.get('v');
      return id && VIDEO_ID_PATTERN.test(id) ? id : null;
    }
    const short = path.match(/^\/(?:shorts|embed|live|v)\/([A-Za-z0-9_-]{11})(?:\/|$)/);
    if (short) return short[1];
  }
  return null;
}

function cleanText(value, fallback) {
  if (typeof value !== 'string' || !value.trim()) return fallback;
  return value.replace(/[\r\n]+/g, ' ').trim();
}

function formatDuration(seconds) {
  if (!Number.isFinite(seconds) || seconds <= 0) return 'LIVE';
  const total = Math.floor(seconds);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  const minutePart = hours > 0 ? String(minutes).padStart(2, '0') : String(minutes);
  return (hours > 0 ? hours + ':' : '') + minutePart + ':' + String(secs).padStart(2, '0');
}

function formatViews(views) {
  if (!Number.isFinite(views)) return 'unknown';
  return Math.floor(views).toLocaleString('en-US');
}

function formatVideo(video) {
  let title = cleanText(video.title, 'Untitled video');
  if (title.length > MAX_TITLE_LENGTH) title = title.slice(0, MAX_TITLE_LENGTH - 1) + '…';
  const author = cleanText(video.author && video.author.name, 'Unknown channel');
  const duration = formatDuration(video.duration && video.duration.seconds);
  const views = formatViews(video.views);
  const url = cleanText(video.url, 'https://www.youtube.com/watch?v=' + video.videoId);
  return '🎬 ' + title + '\n👤 ' + author + '\n⏱ ' + duration + '  •  👁 ' + views + ' views\n🔗 ' + url;
}

function withTimeout(promise, timeoutMs) {
  let timer = null;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error('provider-timeout')), timeoutMs);
  });
  return Promise.race([promise, timeout]).finally(() => {
    if (timer) clearTimeout(timer);
  });
}

function createYouTubeProvider(options = {}) {
  const searchFn = typeof options.searchFn === 'function' ? options.searchFn : require('yt-search');
  const timeoutMs = Number.isFinite(options.timeoutMs) && options.timeoutMs > 0
    ? options.timeoutMs : DEFAULT_TIMEOUT_MS;

  async function resolveVideo(videoId) {
    const info = await withTimeout(searchFn({ videoId }), timeoutMs);
    if (!info || typeof info !== 'object' || !VIDEO_ID_PATTERN.test(info.videoId || '')) {
      return { ok: false, reason: 'not-found' };
    }
    return { ok: true, text: formatVideo(info) };
  }

  async function download(url) {
    const videoId = extractVideoId(url);
    if (!videoId) return { ok: false, reason: 'unsupported-media' };
    try {
      return await resolveVideo(videoId);
    } catch {
      return { ok: false, reason: 'provider-error' };
    }
  }

  async function search(query) {
    if (typeof query !== 'string' || !query.trim() || query.length > MAX_QUERY_LENGTH) {
      return { ok: false, reason: 'invalid-query' };
    }
    try {
      const result = await withTimeout(searchFn(query.trim()), timeoutMs);
      const videos = result && Array.isArray(result.videos) ? result.videos : [];
      const video = videos.find((entry) => entry && VIDEO_ID_PATTERN.test(entry.videoId || ''));
      if (!video) return { ok: false, reason: 'not-found' };
      return { ok: true, text: formatVideo(video) };
    } catch {
      return { ok: false, reason: 'provider-error' };
    }
  }

  return Object.freeze({
    name: 'youtube',
    hosts: [...HOSTS],
    download,
    search
  });
}

module.exports = { createYouTubeProvider, extractVideoId, formatDuration, formatVideo };
