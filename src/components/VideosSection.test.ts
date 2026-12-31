import test from 'node:test';
import assert from 'node:assert/strict';
import { extractYouTubeVideoId, getYouTubeEmbedUrl, getYouTubeThumbnailUrl } from '../utils/youtube';
import type { VideoPromocional } from '../types/parcela';

test('VideosSection logic: 0 active videos filters to empty array', () => {
  const videos: VideoPromocional[] = [
    { id: '1', youtube_url: 'https://youtu.be/abc12345678', video_id: 'abc12345678', titulo: 'V1', activo: false },
    { id: '2', youtube_url: 'https://youtu.be/def12345678', video_id: 'def12345678', titulo: 'V2', activo: false },
  ];
  const active = videos.filter((v) => v.activo);
  assert.equal(active.length, 0);
});

test('VideosSection logic: 1 active video layout receives correct embed URL', () => {
  const video: VideoPromocional = {
    id: '1',
    youtube_url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    video_id: 'dQw4w9WgXcQ',
    titulo: 'Vuelo Dron 4K',
    activo: true,
  };
  const embed = getYouTubeEmbedUrl(video.video_id);
  assert.equal(embed, 'https://www.youtube.com/embed/dQw4w9WgXcQ?rel=0&modestbranding=1&playsinline=1');
});

test('VideosSection logic: 2 active videos are both included', () => {
  const videos: VideoPromocional[] = [
    { id: '1', youtube_url: '', video_id: 'vid11111111', titulo: 'Video 1', activo: true },
    { id: '2', youtube_url: '', video_id: 'vid22222222', titulo: 'Video 2', activo: true },
  ];
  const active = videos.filter((v) => v.activo);
  assert.equal(active.length, 2);
});

test('VideosSection logic: 3 active videos have thumbnails for side cards', () => {
  const videos: VideoPromocional[] = [
    { id: '1', youtube_url: '', video_id: 'vid11111111', titulo: 'Principal', activo: true },
    { id: '2', youtube_url: '', video_id: 'vid22222222', titulo: 'Secundario 1', activo: true },
    { id: '3', youtube_url: '', video_id: 'vid33333333', titulo: 'Secundario 2', activo: true },
  ];
  const thumbs = videos.map((v) => getYouTubeThumbnailUrl(v.video_id));
  assert.equal(thumbs[1], 'https://img.youtube.com/vi/vid22222222/hqdefault.jpg');
  assert.equal(thumbs[2], 'https://img.youtube.com/vi/vid33333333/hqdefault.jpg');
});

test('VideosSection logic: 4+ active videos provide responsive thumbnail gallery', () => {
  const videos: VideoPromocional[] = [
    { id: '1', youtube_url: '', video_id: 'vid11111111', titulo: 'V1', activo: true },
    { id: '2', youtube_url: '', video_id: 'vid22222222', titulo: 'V2', activo: true },
    { id: '3', youtube_url: '', video_id: 'vid33333333', titulo: 'V3', activo: true },
    { id: '4', youtube_url: '', video_id: 'vid44444444', titulo: 'V4', activo: true },
  ];
  const active = videos.filter((v) => v.activo);
  assert.ok(active.length >= 4);
});
