import { useState } from 'react';
import { ExternalLink, Film, Play, Sparkles } from 'lucide-react';
import type { VideoPromocional } from '../types/parcela';
import {
  YOUTUBE_IFRAME_ALLOW,
  getYouTubeEmbedUrl,
  getYouTubeThumbnailUrl,
  getYouTubeWatchUrl,
  sortVideos,
} from '../utils/youtube';

function Video360Action({ video }: { video: VideoPromocional }) {
  if (!video.es_360) return null;
  return (
    <div className="pt-1.5">
      <a
        href={getYouTubeWatchUrl(video.video_id, video.is_short)}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 px-3 py-1.5 text-xs font-semibold text-emerald-900 transition-colors"
      >
        <ExternalLink className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
        <span>Abrir experiencia 360° interactiva en YouTube</span>
      </a>
    </div>
  );
}

export const DEFAULT_VIDEOS_TITULO = 'Videos Promocionales y Recorridos en Terreno';
export const DEFAULT_VIDEOS_BAJADA =
  'Descubre las vistas panorámicas, caminos de servidumbre, vegetación nativa y topografía real de nuestro proyecto a través de nuestros registros audiovisuales.';

interface VideosSectionProps {
  videos?: VideoPromocional[];
  brandName?: string;
  comuna?: string;
  titulo?: string;
  bajada?: string;
}

export function VideosSection({
  videos = [],
  comuna,
  titulo,
  bajada,
}: VideosSectionProps) {
  const activeVideos = sortVideos(videos.filter((v) => v.activo));

  // 0 videos activos: la sección se mantiene 100% oculta sin dejar espacios vacíos
  if (activeVideos.length === 0) {
    return null;
  }

  const resolvedTitulo = titulo?.trim() || DEFAULT_VIDEOS_TITULO;
  const resolvedBajada = bajada?.trim() || DEFAULT_VIDEOS_BAJADA;

  return (
    <section id="videos" className="py-16 sm:py-24 bg-stone-50/60 border-t border-stone-200/60 scroll-mt-24">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Encabezado Editorial Común */}
        <div className="text-center max-w-3xl mx-auto mb-10 sm:mb-14 space-y-2.5">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200/80 text-emerald-800 text-xs font-semibold uppercase tracking-wider">
            <Film className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
            <span>Recorrido Audiovisual{comuna?.trim() ? ` · ${comuna.trim()}` : ''}</span>
          </div>
          <h2 className="font-display text-2xl sm:text-3xl lg:text-4xl font-bold text-stone-900 tracking-tight">
            {resolvedTitulo}
          </h2>
          <p className="text-sm sm:text-base text-stone-600 leading-relaxed">
            {resolvedBajada}
          </p>
        </div>

        {/* Distribución Adaptativa según cantidad de videos activos */}
        {activeVideos.length === 1 && <LayoutOneVideo video={activeVideos[0]} />}
        {activeVideos.length === 2 && <LayoutTwoVideos videos={activeVideos} />}
        {activeVideos.length === 3 && <LayoutThreeVideos videos={activeVideos} />}
        {activeVideos.length >= 4 && <LayoutFourPlusVideos videos={activeVideos} />}
      </div>
    </section>
  );
}

/**
 * 1 video activo: Layout centrado protagonista (max-w-4xl mx-auto) con reproductor 16:9 redondeado,
 * título editorial y descripción abajo.
 */
function LayoutOneVideo({ video }: { video: VideoPromocional }) {
  const isShort = Boolean(video.is_short);

  return (
    <div className="max-w-4xl mx-auto space-y-5 animate-spring-pop">
      <div
        className={`relative overflow-hidden rounded-3xl shadow-xl border border-stone-200/80 bg-stone-950 ${
          isShort ? 'max-w-sm mx-auto aspect-[9/16]' : 'w-full aspect-video'
        }`}
      >
        <iframe
          src={getYouTubeEmbedUrl(video.video_id)}
          title={video.titulo}
          className="w-full h-full border-0"
          allow={YOUTUBE_IFRAME_ALLOW}
          referrerPolicy="strict-origin-when-cross-origin"
          allowFullScreen
          loading="lazy"
        />
      </div>

      <div className="text-center max-w-2xl mx-auto space-y-2">
        <div className="flex flex-wrap items-center justify-center gap-2 text-[11px] font-bold uppercase tracking-wider">
          {video.es_360 && (
            <span className="text-emerald-700">VIDEO 360°</span>
          )}
          {isShort && (
            <span className="text-rose-700">YouTube Short (9:16)</span>
          )}
        </div>
        <h3 className="font-display text-xl sm:text-2xl font-bold text-stone-900">
          {video.titulo}
        </h3>
        {video.descripcion && (
          <p className="text-sm text-stone-600 leading-relaxed">
            {video.descripcion}
          </p>
        )}
        <Video360Action video={video} />
      </div>
    </div>
  );
}

/**
 * 2 videos activos: Grilla simétrica de 2 columnas (grid-cols-1 md:grid-cols-2 gap-6)
 * donde ambos videos se ven lado a lado en igual jerarquía.
 */
function LayoutTwoVideos({ videos }: { videos: VideoPromocional[] }) {
  return (
    <div className="max-w-6xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-6 lg:gap-8">
      {videos.map((video) => {
        const isShort = Boolean(video.is_short);
        return (
          <div
            key={video.id}
            className="flex flex-col bg-white rounded-3xl p-4 sm:p-5 border border-stone-200/70 shadow-lg hover:shadow-xl transition-shadow"
          >
            <div
              className={`relative overflow-hidden rounded-2xl bg-stone-950 border border-stone-200/60 ${
                isShort ? 'max-w-xs mx-auto aspect-[9/16]' : 'w-full aspect-video'
              }`}
            >
              <iframe
                src={getYouTubeEmbedUrl(video.video_id)}
                title={video.titulo}
                className="w-full h-full border-0"
                allow={YOUTUBE_IFRAME_ALLOW}
                referrerPolicy="strict-origin-when-cross-origin"
                allowFullScreen
                loading="lazy"
              />
            </div>

            <div className="mt-4 flex-1 flex flex-col justify-between space-y-2">
              <div>
                {(isShort || video.es_360) && (
                  <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-wider mb-1">
                    {video.es_360 && <span className="text-emerald-700">VIDEO 360°</span>}
                    {isShort && <span className="text-rose-700">Short</span>}
                  </div>
                )}
                <h3 className="font-display text-base sm:text-lg font-bold text-stone-900 leading-snug">
                  {video.titulo}
                </h3>
                {video.descripcion && (
                  <p className="text-xs sm:text-sm text-stone-600 leading-relaxed mt-1 line-clamp-3">
                    {video.descripcion}
                  </p>
                )}
                <Video360Action video={video} />
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

/**
 * 3 videos activos: Layout asimétrico editorial con el video principal grande a la izquierda (lg:col-span-2)
 * y los otros 2 videos apilados como tarjetas clicables a la derecha (lg:col-span-1) con miniatura de YouTube.
 */
function LayoutThreeVideos({ videos }: { videos: VideoPromocional[] }) {
  const [selectedIdx, setSelectedIdx] = useState(0);
  const currentVideo = videos[selectedIdx] ?? videos[0];
  const isShort = Boolean(currentVideo.is_short);

  return (
    <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-3 gap-6 lg:gap-8 items-start">
      {/* Video Principal Destacado (2 Columnas) */}
      <div className="lg:col-span-2 space-y-4">
        <div
          key={currentVideo.video_id}
          className={`relative overflow-hidden rounded-3xl shadow-xl border border-stone-200/80 bg-stone-950 animate-spring-pop ${
            isShort ? 'max-w-sm mx-auto aspect-[9/16]' : 'w-full aspect-video'
          }`}
        >
          <iframe
            src={getYouTubeEmbedUrl(currentVideo.video_id)}
            title={currentVideo.titulo}
            className="w-full h-full border-0"
            allow={YOUTUBE_IFRAME_ALLOW}
            referrerPolicy="strict-origin-when-cross-origin"
            allowFullScreen
            loading="lazy"
          />
        </div>

        <div className="bg-white p-5 rounded-2xl border border-stone-200/70 shadow-xs space-y-1.5">
          <div className="flex flex-wrap items-center gap-2 text-[10px] font-bold uppercase tracking-wider">
            <span className="text-emerald-800">Reproduciendo</span>
            {currentVideo.es_360 && (
              <>
                <span className="text-stone-300" aria-hidden="true">·</span>
                <span className="text-emerald-700">VIDEO 360°</span>
              </>
            )}
            {isShort && (
              <>
                <span className="text-stone-300" aria-hidden="true">·</span>
                <span className="text-rose-700">Short (9:16)</span>
              </>
            )}
          </div>
          <h3 className="font-display text-lg sm:text-xl font-bold text-stone-900">
            {currentVideo.titulo}
          </h3>
          {currentVideo.descripcion && (
            <p className="text-xs sm:text-sm text-stone-600 leading-relaxed">
              {currentVideo.descripcion}
            </p>
          )}
          <Video360Action video={currentVideo} />
        </div>
      </div>

      {/* Lista Lateral de Videos (1 Columna) */}
      <div className="space-y-4">
        <div className="flex items-center justify-between pb-1">
          <p className="text-xs font-bold uppercase tracking-wider text-stone-500">
            Lista de Videos ({videos.length})
          </p>
          <span className="text-[11px] text-stone-400">Haz clic para reproducir</span>
        </div>

        <div className="flex flex-col gap-3.5">
          {videos.map((vid, idx) => {
            const isSelected = selectedIdx === idx;
            const thumbUrl = getYouTubeThumbnailUrl(vid.video_id);

            return (
              <button
                key={vid.id}
                type="button"
                onClick={() => setSelectedIdx(idx)}
                className={`w-full text-left p-3 rounded-2xl border transition-all cursor-pointer flex gap-3.5 items-center group ${
                  isSelected
                    ? 'bg-emerald-50/80 border-emerald-400 shadow-sm ring-2 ring-emerald-500/20'
                    : 'bg-white border-stone-200/80 hover:border-stone-300 hover:bg-stone-50/80 shadow-xs'
                }`}
              >
                <div className="relative w-28 sm:w-32 aspect-video shrink-0 rounded-xl overflow-hidden bg-stone-900 border border-stone-200/60">
                  <img
                    src={thumbUrl}
                    alt={vid.titulo}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    loading="lazy"
                  />
                  <div
                    className={`absolute inset-0 flex items-center justify-center transition-colors ${
                      isSelected ? 'bg-emerald-950/40' : 'bg-black/25 group-hover:bg-black/10'
                    }`}
                  >
                    <div
                      className={`w-8 h-8 rounded-full flex items-center justify-center shadow-md transition-transform ${
                        isSelected
                          ? 'bg-[#2D6A4F] text-white scale-110'
                          : 'bg-white/90 text-stone-900 group-hover:scale-110'
                      }`}
                    >
                      <Play className="w-3.5 h-3.5 fill-current ml-0.5" aria-hidden="true" />
                    </div>
                  </div>
                </div>

                <div className="flex-1 min-w-0 pr-1">
                  <div className="flex items-center gap-1.5 mb-1">
                    <span
                      className={`text-[9px] font-bold uppercase px-1.5 py-0.5 rounded ${
                        isSelected ? 'bg-emerald-200/70 text-emerald-900' : 'bg-stone-100 text-stone-600'
                      }`}
                    >
                      #{idx + 1}
                    </span>
                    {vid.is_short && (
                      <span className="text-[9px] font-semibold text-rose-600 uppercase">Short</span>
                    )}
                  </div>
                  <h4
                    className={`text-xs sm:text-sm font-bold leading-snug line-clamp-2 ${
                      isSelected ? 'text-emerald-950' : 'text-stone-800 group-hover:text-stone-900'
                    }`}
                  >
                    {vid.titulo}
                  </h4>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/**
 * 4 o más videos activos: Reproductor principal destacado arriba (max-w-5xl mx-auto)
 * y una galería inferior en grilla responsiva (grid-cols-2 md:grid-cols-4 gap-4)
 * con las miniaturas y títulos de todos los videos para alternar con un clic y animación suave.
 */
function LayoutFourPlusVideos({ videos }: { videos: VideoPromocional[] }) {
  const [selectedIdx, setSelectedIdx] = useState(0);
  const currentVideo = videos[selectedIdx] ?? videos[0];
  const isShort = Boolean(currentVideo.is_short);

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      {/* Reproductor Principal Superior */}
      <div className="space-y-4">
        <div
          key={currentVideo.video_id}
          className={`relative overflow-hidden rounded-3xl shadow-2xl border border-stone-200/80 bg-stone-950 animate-spring-pop ${
            isShort ? 'max-w-md mx-auto aspect-[9/16]' : 'w-full aspect-video'
          }`}
        >
          <iframe
            src={getYouTubeEmbedUrl(currentVideo.video_id)}
            title={currentVideo.titulo}
            className="w-full h-full border-0"
            allow={YOUTUBE_IFRAME_ALLOW}
            referrerPolicy="strict-origin-when-cross-origin"
            allowFullScreen
            loading="lazy"
          />
        </div>

        <div className="bg-white p-5 sm:p-6 rounded-2xl border border-stone-200/70 shadow-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-[10px] font-bold uppercase tracking-wider">
              <span className="text-emerald-800">
                Reproduciendo Video {selectedIdx + 1} de {videos.length}
              </span>
              {currentVideo.es_360 && (
                <>
                  <span className="text-stone-300" aria-hidden="true">·</span>
                  <span className="text-emerald-700">VIDEO 360°</span>
                </>
              )}
              {isShort && (
                <>
                  <span className="text-stone-300" aria-hidden="true">·</span>
                  <span className="text-rose-700">Short 9:16</span>
                </>
              )}
            </div>
            <h3 className="font-display text-lg sm:text-xl font-bold text-stone-900">
              {currentVideo.titulo}
            </h3>
            {currentVideo.descripcion && (
              <p className="text-xs sm:text-sm text-stone-600 leading-relaxed max-w-3xl">
                {currentVideo.descripcion}
              </p>
            )}
            <Video360Action video={currentVideo} />
          </div>

          <div className="flex items-center gap-1.5 shrink-0 text-xs font-semibold text-stone-500 bg-stone-50 px-3 py-1.5 rounded-lg border border-stone-200/70 self-start sm:self-auto">
            <Sparkles className="w-3.5 h-3.5 text-amber-500" aria-hidden="true" />
            <span>{videos.length} videos en galería</span>
          </div>
        </div>
      </div>

      {/* Galería Inferior en Grilla Responsiva (2 col en móvil, 4 col en desktop) */}
      <div className="pt-2">
        <p className="text-xs font-bold uppercase tracking-wider text-stone-500 mb-3.5">
          Galería Completa de Recorridos ({videos.length})
        </p>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3.5 sm:gap-4">
          {videos.map((vid, idx) => {
            const isSelected = selectedIdx === idx;
            const thumbUrl = getYouTubeThumbnailUrl(vid.video_id);

            return (
              <button
                key={vid.id}
                type="button"
                onClick={() => setSelectedIdx(idx)}
                className={`text-left rounded-2xl p-2.5 sm:p-3 border transition-all cursor-pointer flex flex-col group ${
                  isSelected
                    ? 'bg-emerald-50/90 border-[#2D6A4F] shadow-md ring-2 ring-emerald-500/30'
                    : 'bg-white border-stone-200/80 hover:border-stone-300 hover:bg-stone-50 shadow-xs'
                }`}
              >
                <div className="relative w-full aspect-video rounded-xl overflow-hidden bg-stone-900 border border-stone-200/60 mb-2">
                  <img
                    src={thumbUrl}
                    alt={vid.titulo}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    loading="lazy"
                  />
                  <div
                    className={`absolute inset-0 flex items-center justify-center transition-colors ${
                      isSelected ? 'bg-emerald-950/35' : 'bg-black/20 group-hover:bg-black/10'
                    }`}
                  >
                    <div
                      className={`w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center shadow-md transition-transform ${
                        isSelected
                          ? 'bg-[#2D6A4F] text-white scale-110'
                          : 'bg-white/95 text-stone-900 group-hover:scale-110'
                      }`}
                    >
                      <Play className="w-3 h-3 fill-current ml-0.5" aria-hidden="true" />
                    </div>
                  </div>

                  {vid.is_short && (
                    <span className="absolute bottom-1 right-1 px-1.5 py-0.5 text-[8px] font-bold uppercase bg-rose-600/90 text-white rounded shadow-xs">
                      Short
                    </span>
                  )}
                </div>

                <div className="flex-1 flex flex-col justify-between">
                  <h4
                    className={`text-xs font-bold leading-snug line-clamp-2 ${
                      isSelected ? 'text-emerald-950' : 'text-stone-800 group-hover:text-stone-900'
                    }`}
                  >
                    {vid.titulo}
                  </h4>
                  <span
                    className={`text-[10px] mt-1 font-medium ${
                      isSelected ? 'text-[#2D6A4F] font-bold' : 'text-stone-400'
                    }`}
                  >
                    {isSelected ? '● Activo ahora' : `Video #${idx + 1}`}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
