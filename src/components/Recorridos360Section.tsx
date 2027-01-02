import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Compass, Layers, MapPin, X } from 'lucide-react';
import type { Tour360Collection, Tour360Hotspot } from '../types/parcela';
import { normalizeRecorridos360, sortTourScenes } from '../utils/tour360';
import { Tour360Viewer } from './Tour360Viewer';

export const DEFAULT_RECORRIDOS_360_TITULO =
  'Explora cada sector en vista esférica interactiva';
export const DEFAULT_RECORRIDOS_360_BAJADA =
  'Selecciona una colección para navegar sus tomas panorámicas conectadas, girar libremente en 360° y orientarte con la brújula y el radar.';

interface Recorridos360SectionProps {
  recorridos?: Tour360Collection[];
  brandName?: string;
  titulo?: string;
  bajada?: string;
  activeTourId?: string | null;
  activeSceneId?: string | null;
  onOpenTour?: (tourId: string, sceneId?: string) => void;
  onCloseTour?: () => void;
}

export function Recorridos360Section({
  recorridos = [],
  titulo,
  bajada,
  activeTourId,
  activeSceneId,
  onOpenTour,
  onCloseTour,
}: Recorridos360SectionProps) {
  const cleanTours = useMemo(() => normalizeRecorridos360(recorridos), [recorridos]);
  const [internalTourId, setInternalTourId] = useState<string | null>(null);
  const [internalSceneId, setInternalSceneId] = useState<string | null>(null);

  const selectedTourId = activeTourId !== undefined ? activeTourId : internalTourId;
  const selectedTour = useMemo(
    () => cleanTours.find((t) => t.id === selectedTourId) || null,
    [cleanTours, selectedTourId]
  );

  const tourScenes = useMemo(
    () => (selectedTour ? sortTourScenes(selectedTour.escenas) : []),
    [selectedTour]
  );

  const currentSceneId = activeSceneId && tourScenes.some((s) => s.id === activeSceneId)
    ? activeSceneId
    : internalSceneId && tourScenes.some((s) => s.id === internalSceneId)
      ? internalSceneId
      : tourScenes[0]?.id || null;

  const currentSceneIndex = Math.max(
    0,
    tourScenes.findIndex((s) => s.id === currentSceneId)
  );
  const currentScene = tourScenes[currentSceneIndex] || null;

  const openCollection = (tour: Tour360Collection, sceneId?: string) => {
    const firstId = sceneId || sortTourScenes(tour.escenas)[0]?.id || null;
    if (onOpenTour) {
      onOpenTour(tour.id, firstId || undefined);
    } else {
      setInternalTourId(tour.id);
    }
    setInternalSceneId(firstId);
  };

  const closeCollection = () => {
    if (onCloseTour) {
      onCloseTour();
    } else {
      setInternalTourId(null);
    }
    setInternalSceneId(null);
  };

  useEffect(() => {
    if (!selectedTour) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeCollection();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  if (cleanTours.length === 0) {
    return null;
  }

  const selectScene = (sceneId: string) => {
    setInternalSceneId(sceneId);
    if (selectedTour && onOpenTour) {
      onOpenTour(selectedTour.id, sceneId);
    }
  };

  const handleHotspotClick = (hotspot: Tour360Hotspot) => {
    const target = tourScenes.find((s) => s.id === hotspot.target_scene_id);
    if (target) {
      selectScene(target.id);
    }
  };

  return (
    <section
      id="recorridos-360"
      className="py-16 sm:py-24 bg-white border-t border-stone-200/70 scroll-mt-24"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="max-w-3xl mx-auto text-center mb-10 sm:mb-14 space-y-2.5">
          <p
            className="text-xs font-semibold uppercase tracking-[0.18em]"
            style={{ color: 'var(--brand-primary, #2D6A4F)' }}
          >
            Recorridos Virtuales 360°
          </p>
          <h2 className="font-display text-2xl sm:text-3xl lg:text-4xl font-bold text-stone-900 tracking-tight">
            {titulo?.trim() || DEFAULT_RECORRIDOS_360_TITULO}
          </h2>
          <p className="text-sm sm:text-base text-stone-600 leading-relaxed">
            {bajada?.trim() || DEFAULT_RECORRIDOS_360_BAJADA}
          </p>
        </div>

        {/* Cards Grid (centered for 1, 2, or partial rows) */}
        <div className="flex flex-wrap justify-center gap-6">
          {cleanTours.map((tour) => {
            const cover = tour.portada_url || tour.escenas[0]?.url_360 || '';
            const count = tour.escenas.length;
            const widthClass =
              cleanTours.length === 1
                ? 'w-full max-w-xl'
                : cleanTours.length === 2
                  ? 'w-full md:w-[calc(50%-0.75rem)] max-w-lg'
                  : 'w-full md:w-[calc(50%-0.75rem)] lg:w-[calc(33.333%-1rem)] max-w-md';

            return (
              <article
                key={tour.id}
                className={`group flex flex-col overflow-hidden rounded-2xl border border-stone-200/90 bg-white shadow-sm hover:shadow-md transition-shadow ${widthClass}`}
              >
                <button
                  type="button"
                  onClick={() => openCollection(tour)}
                  disabled={count === 0}
                  className="relative aspect-[16/10] w-full overflow-hidden bg-stone-900 text-left cursor-pointer disabled:cursor-default focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2D6A4F]"
                >
                  {cover ? (
                    <img
                      src={cover}
                      alt={tour.titulo}
                      loading="lazy"
                      className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-stone-400">
                      <Compass className="h-8 w-8" aria-hidden="true" />
                    </div>
                  )}
                  <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/70 via-black/25 to-transparent" />
                  <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between text-[11px] font-medium text-white/95">
                    <span className="inline-flex items-center gap-1.5">
                      <Compass className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
                      <span>Abrir vista 360°</span>
                    </span>
                    <span className="font-mono-nums tabular-nums text-white/85">
                      {count} {count === 1 ? 'escena' : 'escenas'}
                    </span>
                  </div>
                </button>

                <div className="flex flex-1 flex-col p-5 space-y-2">
                  <div className="flex items-center gap-2 text-xs text-stone-500">
                    <span className="font-semibold text-stone-700">{tour.categoria || 'Predio'}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-nums tabular-nums">
                      {count} {count === 1 ? 'panorámica' : 'panorámicas'}
                    </span>
                  </div>
                  <h3 className="font-display text-lg font-bold text-stone-900 leading-snug">
                    {tour.titulo}
                  </h3>
                  {tour.descripcion && (
                    <p className="text-sm text-stone-600 leading-relaxed line-clamp-2 flex-1">
                      {tour.descripcion}
                    </p>
                  )}
                  <div className="pt-2">
                    <button
                      type="button"
                      onClick={() => openCollection(tour)}
                      disabled={count === 0}
                      className="inline-flex items-center gap-1.5 text-sm font-semibold hover:opacity-80 disabled:opacity-40 transition-opacity cursor-pointer"
                      style={{ color: 'var(--brand-primary, #2D6A4F)' }}
                    >
                      <Layers className="h-4 w-4" aria-hidden="true" />
                      <span>Iniciar recorrido virtual</span>
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </div>

      {/* Collection Fullscreen Viewer Modal */}
      {selectedTour && currentScene && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Recorrido virtual ${selectedTour.titulo}`}
          data-testid="recorrido-360-modal"
          className="fixed inset-0 z-[1200] flex flex-col bg-stone-950/95 backdrop-blur-sm text-white"
        >
          {/* Top Bar: Tour Title */}
          <div className="flex items-center justify-between gap-4 border-b border-white/10 px-4 py-3 sm:px-6">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-[11px] uppercase tracking-wider text-emerald-300 font-semibold">
                <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{selectedTour.categoria || 'Predio'}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-nums tabular-nums text-white/75">
                  Escena {currentSceneIndex + 1} de {tourScenes.length}
                </span>
              </div>
              <h3 className="font-display text-base sm:text-xl font-bold text-white truncate">
                {selectedTour.titulo}
              </h3>
            </div>

            <button
              type="button"
              onClick={closeCollection}
              aria-label="Cerrar recorrido virtual"
              data-testid="recorrido-360-close"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/10 hover:bg-white/20 transition-colors cursor-pointer"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          {/* Center Interactive Panorama */}
          <div className="relative flex-1 min-h-0">
            <Tour360Viewer
              key={currentScene.id}
              imageUrl={currentScene.url_360}
              alt={`${selectedTour.titulo} — ${currentScene.titulo}`}
              northOffset={currentScene.north_offset}
              hotspots={currentScene.hotspots}
              onHotspotClick={handleHotspotClick}
              showRadar
              radarPoints={tourScenes.map((s, idx) => {
                const angle = (idx / Math.max(1, tourScenes.length)) * Math.PI * 2 - Math.PI / 2;
                return {
                  id: s.id,
                  label: s.titulo,
                  relX: tourScenes.length > 1 ? Math.cos(angle) * 0.65 : 0,
                  relY: tourScenes.length > 1 ? Math.sin(angle) * 0.65 : 0,
                  active: s.id === currentScene.id,
                };
              })}
              testId="collection-tour360-viewer"
            />

            {/* Prev / Next quick buttons */}
            {tourScenes.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    const prevIdx = (currentSceneIndex - 1 + tourScenes.length) % tourScenes.length;
                    selectScene(tourScenes[prevIdx].id);
                  }}
                  aria-label="Escena anterior"
                  className="absolute left-3 top-1/2 -translate-y-1/2 z-20 flex h-10 w-10 items-center justify-center rounded-full bg-stone-950/70 hover:bg-stone-900 border border-white/15 text-white transition-colors cursor-pointer"
                >
                  <ChevronLeft className="h-5 w-5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const nextIdx = (currentSceneIndex + 1) % tourScenes.length;
                    selectScene(tourScenes[nextIdx].id);
                  }}
                  aria-label="Siguiente escena"
                  className="absolute right-3 top-1/2 -translate-y-1/2 z-20 flex h-10 w-10 items-center justify-center rounded-full bg-stone-950/70 hover:bg-stone-900 border border-white/15 text-white transition-colors cursor-pointer"
                >
                  <ChevronRight className="h-5 w-5" aria-hidden="true" />
                </button>
              </>
            )}
          </div>

          {/* Bottom Bar: Scene Name, Brief Note & Only This Collection's Thumbnails */}
          <div className="border-t border-white/10 bg-stone-950/95 px-4 py-3 sm:px-6 space-y-2.5">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
              <div className="min-w-0">
                <p className="text-sm font-bold text-white truncate" data-testid="recorrido-360-scene-title">
                  {currentScene.titulo}
                </p>
                {currentScene.descripcion_escena && (
                  <p className="text-xs text-white/70 truncate">
                    {currentScene.descripcion_escena}
                  </p>
                )}
              </div>
              <span className="text-[11px] text-white/55 shrink-0">
                Arrastra para explorar · Rueda para zoom
              </span>
            </div>

            {tourScenes.length > 1 && (
              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                {tourScenes.map((scene, idx) => {
                  const isActive = scene.id === currentScene.id;
                  return (
                    <button
                      key={scene.id}
                      type="button"
                      onClick={() => selectScene(scene.id)}
                      className={`group relative flex shrink-0 items-center gap-2 rounded-lg border p-1 pr-3 text-left transition-all cursor-pointer ${
                        isActive
                          ? 'border-emerald-400 bg-emerald-500/20 text-white'
                          : 'border-white/15 bg-white/5 text-white/75 hover:bg-white/10'
                      }`}
                    >
                      <img
                        src={scene.url_360}
                        alt={scene.titulo}
                        className="h-9 w-14 rounded object-cover bg-stone-800"
                      />
                      <div className="max-w-[140px]">
                        <div className="text-[10px] font-mono-nums text-white/50">#{idx + 1}</div>
                        <div className="text-xs font-semibold truncate">{scene.titulo}</div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
