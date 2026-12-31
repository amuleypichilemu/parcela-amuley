import test from 'node:test';
import assert from 'node:assert/strict';
import {
  YOUTUBE_IFRAME_ALLOW,
  extractYouTubeVideoId,
  getYouTubeEmbedUrl,
  getYouTubeThumbnailUrl,
  sortVideos,
} from './youtube';
import type { VideoPromocional } from '../types/parcela';

test('extractYouTubeVideoId correctly parses standard youtube.com watch URLs', () => {
  const res = extractYouTubeVideoId('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
  assert.equal(res.videoId, 'dQw4w9WgXcQ');
  assert.equal(res.isShort, false);
});

test('extractYouTubeVideoId correctly parses youtu.be shortlinks with query params', () => {
  const res = extractYouTubeVideoId('https://youtu.be/dQw4w9WgXcQ?si=abcdef123456');
  assert.equal(res.videoId, 'dQw4w9WgXcQ');
  assert.equal(res.isShort, false);
});

test('extractYouTubeVideoId parses 360° youtu.be share URL cleanly', () => {
  const res = extractYouTubeVideoId('https://youtu.be/rYhUSjkMhTE?si=RMDbwm6n_rA5O4SO');
  assert.equal(res.videoId, 'rYhUSjkMhTE');
  assert.equal(res.isShort, false);
});

test('extractYouTubeVideoId parses full pasted iframe HTML snippets safely', () => {
  const doubleQuoted =
    '<iframe width="560" height="315" src="https://www.youtube.com/embed/rYhUSjkMhTE?si=RMDbwm6n_rA5O4SO&amp;controls=1" title="YouTube video player" frameborder="0" allowfullscreen></iframe>';
  const singleQuoted =
    "<iframe src='https://www.youtube-nocookie.com/embed/rYhUSjkMhTE?rel=0'></iframe>";
  assert.equal(extractYouTubeVideoId(doubleQuoted).videoId, 'rYhUSjkMhTE');
  assert.equal(extractYouTubeVideoId(doubleQuoted).isShort, false);
  assert.equal(extractYouTubeVideoId(singleQuoted).videoId, 'rYhUSjkMhTE');
});

test('extractYouTubeVideoId rejects non-YouTube iframe HTML snippets', () => {
  const res = extractYouTubeVideoId('<iframe src="https://evil.example/embed/rYhUSjkMhTE"></iframe>');
  assert.equal(res.videoId, null);
  assert.equal(res.isShort, false);
});

test('extractYouTubeVideoId correctly detects YouTube Shorts and marks isShort true', () => {
  const res = extractYouTubeVideoId('https://www.youtube.com/shorts/3X_d2b3Ff9k?feature=share');
  assert.equal(res.videoId, '3X_d2b3Ff9k');
  assert.equal(res.isShort, true);
});

test('extractYouTubeVideoId accepts raw 11-char video ID', () => {
  const res = extractYouTubeVideoId('dQw4w9WgXcQ');
  assert.equal(res.videoId, 'dQw4w9WgXcQ');
  assert.equal(res.isShort, false);
});

test('extractYouTubeVideoId returns null for invalid strings', () => {
  const res = extractYouTubeVideoId('https://example.com/not-youtube');
  assert.equal(res.videoId, null);
  assert.equal(res.isShort, false);
});

test('getYouTubeEmbedUrl builds standard 360°-compatible embed URL with playsinline', () => {
  const url = getYouTubeEmbedUrl('dQw4w9WgXcQ');
  assert.equal(
    url,
    'https://www.youtube.com/embed/dQw4w9WgXcQ?rel=0&modestbranding=1&playsinline=1'
  );
});

test('YOUTUBE_IFRAME_ALLOW includes required 360° permissions', () => {
  assert.match(YOUTUBE_IFRAME_ALLOW, /gyroscope/);
  assert.match(YOUTUBE_IFRAME_ALLOW, /xr-spatial-tracking/);
  assert.match(YOUTUBE_IFRAME_ALLOW, /fullscreen/);
  assert.match(YOUTUBE_IFRAME_ALLOW, /accelerometer/);
  assert.match(YOUTUBE_IFRAME_ALLOW, /web-share/);
});

test('getYouTubeThumbnailUrl builds standard hqdefault image url', () => {
  const url = getYouTubeThumbnailUrl('dQw4w9WgXcQ');
  assert.equal(url, 'https://img.youtube.com/vi/dQw4w9WgXcQ/hqdefault.jpg');
});

test('sortVideos preserves or sorts by numeric order', () => {
  const items: VideoPromocional[] = [
    { id: '1', youtube_url: '', video_id: 'a', titulo: 'A', activo: true, orden: 3 },
    { id: '2', youtube_url: '', video_id: 'b', titulo: 'B', activo: true, orden: 1 },
    { id: '3', youtube_url: '', video_id: 'c', titulo: 'C', activo: true, orden: 2 },
  ];
  const sorted = sortVideos(items);
  assert.deepEqual(sorted.map((s) => s.id), ['2', '3', '1']);
});
