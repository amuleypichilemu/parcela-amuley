import type { VideoPromocional } from '../types/parcela';

/**
 * Extrae el VIDEO_ID de 11 caracteres y detecta si es un formato YouTube Short (9:16).
 * Soporta:
 * - https://www.youtube.com/watch?v=VIDEO_ID
 * - https://m.youtube.com/watch?v=VIDEO_ID
 * - https://youtu.be/VIDEO_ID
 * - https://www.youtube.com/shorts/VIDEO_ID
 * - https://www.youtube.com/embed/VIDEO_ID
 * - https://www.youtube-nocookie.com/embed/VIDEO_ID
 * - https://www.youtube.com/live/VIDEO_ID
 * - El VIDEO_ID directo de 11 caracteres
 */
export function extractYouTubeVideoId(rawInput: string): {
  videoId: string | null;
  isShort: boolean;
} {
  const input = String(rawInput ?? '').trim();
  if (!input) {
    return { videoId: null, isShort: false };
  }

  // Si ya es un ID directo de 11 caracteres
  if (/^[a-zA-Z0-9_-]{11}$/.test(input)) {
    return { videoId: input, isShort: false };
  }

  const isShortDetected = /youtube\.com\/shorts\//i.test(input);

  // Patrón para /shorts/ID
  const shortsMatch = input.match(/youtube\.com\/shorts\/([a-zA-Z0-9_-]{11})/i);
  if (shortsMatch && shortsMatch[1]) {
    return { videoId: shortsMatch[1], isShort: true };
  }

  // Patrón para youtu.be/ID
  const youtuBeMatch = input.match(/youtu\.be\/([a-zA-Z0-9_-]{11})/i);
  if (youtuBeMatch && youtuBeMatch[1]) {
    return { videoId: youtuBeMatch[1], isShort: isShortDetected };
  }

  // Patrón para /embed/ID o /live/ID
  const embedMatch = input.match(/youtube(?:-nocookie)?\.com\/(?:embed|live)\/([a-zA-Z0-9_-]{11})/i);
  if (embedMatch && embedMatch[1]) {
    return { videoId: embedMatch[1], isShort: isShortDetected };
  }

  // Patrón para ?v=ID o &v=ID
  const vParamMatch = input.match(/[?&]v=([a-zA-Z0-9_-]{11})/i);
  if (vParamMatch && vParamMatch[1]) {
    return { videoId: vParamMatch[1], isShort: isShortDetected };
  }

  // Patrón genérico de 11 caracteres en URL de YouTube
  const genericMatch = input.match(/(?:youtube(?:-nocookie)?\.com|youtu\.be).*?([a-zA-Z0-9_-]{11})/i);
  if (genericMatch && genericMatch[1]) {
    return { videoId: genericMatch[1], isShort: isShortDetected };
  }

  return { videoId: null, isShort: false };
}

/**
 * Retorna la URL de incrustación segura y sin cookies de rastreo de YouTube.
 */
export function getYouTubeEmbedUrl(videoId: string): string {
  const cleanId = String(videoId ?? '').trim();
  return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(cleanId)}?rel=0&modestbranding=1`;
}

/**
 * Retorna la URL de la miniatura oficial de YouTube (calidad alta).
 */
export function getYouTubeThumbnailUrl(videoId: string): string {
  const cleanId = String(videoId ?? '').trim();
  return `https://img.youtube.com/vi/${encodeURIComponent(cleanId)}/hqdefault.jpg`;
}

/**
 * Retorna la URL pública directa para abrir en la app de YouTube o nueva pestaña.
 */
export function getYouTubeWatchUrl(videoId: string, isShort?: boolean): string {
  const cleanId = String(videoId ?? '').trim();
  return isShort
    ? `https://www.youtube.com/shorts/${encodeURIComponent(cleanId)}`
    : `https://www.youtube.com/watch?v=${encodeURIComponent(cleanId)}`;
}

/**
 * Ordena la lista de videos por la propiedad 'orden' y asegura IDs estables.
 */
export function sortVideos(videos: readonly VideoPromocional[]): VideoPromocional[] {
  return [...videos].sort((a, b) => (a.orden ?? 0) - (b.orden ?? 0));
}
