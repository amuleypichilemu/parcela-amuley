import type { VideoPromocional } from '../types/parcela';

/**
 * Política de permisos obligatoria para mantener intacta la interactividad 360°
 * (arrastre en escritorio, giroscopio móvil, XR espacial y pantalla completa).
 */
export const YOUTUBE_IFRAME_ALLOW =
  'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; xr-spatial-tracking; fullscreen';

/**
 * Extrae el atributo src de un código HTML <iframe> pegado por el usuario,
 * sin inyectar ni renderizar HTML crudo.
 */
function extractIframeSrc(raw: string): string | null {
  const match = raw.match(/<iframe\b[^>]*\bsrc\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s"'=<>`]+))/i);
  const src = match ? (match[1] ?? match[2] ?? match[3] ?? '').trim() : '';
  if (!src) return null;
  return src.replace(/&amp;/gi, '&');
}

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
 * - https://www.youtube.com/v/VIDEO_ID
 * - Código HTML completo <iframe ... src="https://www.youtube.com/embed/VIDEO_ID..."></iframe>
 * - El VIDEO_ID directo de 11 caracteres
 */
export function extractYouTubeVideoId(rawInput: string): {
  videoId: string | null;
  isShort: boolean;
} {
  const raw = String(rawInput ?? '').trim();
  if (!raw) {
    return { videoId: null, isShort: false };
  }

  // Si ya es un ID directo de 11 caracteres
  if (/^[a-zA-Z0-9_-]{11}$/.test(raw)) {
    return { videoId: raw, isShort: false };
  }

  // Si el usuario pegó un código <iframe> completo, extraemos únicamente el src seguro
  const isIframeSnippet = /<iframe\b/i.test(raw);
  const candidate = isIframeSnippet ? extractIframeSrc(raw) : raw;
  if (!candidate) {
    return { videoId: null, isShort: false };
  }

  const input = candidate.replace(/&amp;/gi, '&').trim();
  const isShortDetected = /youtube\.com\/shorts\//i.test(input);

  // Patrón para /shorts/ID
  const shortsMatch = input.match(/youtube\.com\/shorts\/([a-zA-Z0-9_-]{11})(?:[/?&#]|$)/i);
  if (shortsMatch && shortsMatch[1]) {
    return { videoId: shortsMatch[1], isShort: true };
  }

  // Patrón para youtu.be/ID
  const youtuBeMatch = input.match(/youtu\.be\/([a-zA-Z0-9_-]{11})(?:[/?&#]|$)/i);
  if (youtuBeMatch && youtuBeMatch[1]) {
    return { videoId: youtuBeMatch[1], isShort: isShortDetected };
  }

  // Patrón para /embed/ID, /live/ID o /v/ID
  const embedMatch = input.match(
    /youtube(?:-nocookie)?\.com\/(?:embed|live|v)\/([a-zA-Z0-9_-]{11})(?:[/?&#]|$)/i
  );
  if (embedMatch && embedMatch[1]) {
    return { videoId: embedMatch[1], isShort: isShortDetected };
  }

  // Patrón para ?v=ID o &v=ID en dominios de YouTube
  const vParamMatch = input.match(
    /youtube(?:-nocookie)?\.com\/[^"'\s]*[?&]v=([a-zA-Z0-9_-]{11})(?:[&#]|$)/i
  );
  if (vParamMatch && vParamMatch[1]) {
    return { videoId: vParamMatch[1], isShort: isShortDetected };
  }

  // Fallback estricto para ?v=ID / &v=ID en URLs parciales no-iframe
  if (!isIframeSnippet) {
    const looseVParam = input.match(/[?&]v=([a-zA-Z0-9_-]{11})(?:[&#]|$)/i);
    if (looseVParam && looseVParam[1] && /youtube|youtu\.be/i.test(input)) {
      return { videoId: looseVParam[1], isShort: isShortDetected };
    }
  }

  return { videoId: null, isShort: false };
}

/**
 * Retorna la URL de incrustación estándar de YouTube con soporte completo para videos 360° y reproducción inline.
 */
export function getYouTubeEmbedUrl(videoId: string): string {
  const cleanId = String(videoId ?? '').trim();
  return `https://www.youtube.com/embed/${encodeURIComponent(cleanId)}?rel=0&modestbranding=1&playsinline=1`;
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
