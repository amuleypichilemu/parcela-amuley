import { useEffect, useState } from 'react';
import { Compass, X } from 'lucide-react';
import type { LoteFoto360 } from '../types/parcela';
import { isSafe360MediaUrl } from '../utils/tour360';
import { Tour360Viewer } from './Tour360Viewer';

interface Visor360ModalProps {
  isOpen: boolean;
  onClose: () => void;
  imageUrl?: string;
  photos?: LoteFoto360[];
  initialPhotoId?: string;
  title: string;
  subtitle?: string;
  northOffset?: number;
  onHeadingChange?: (headingDeg: number, fovDeg: number) => void;
}

export function Visor360Modal({
  isOpen,
  onClose,
  imageUrl = '',
  photos,
  initialPhotoId,
  title,
  subtitle,
  northOffset = 0,
  onHeadingChange,
}: Visor360ModalProps) {
  const effectivePhotos: LoteFoto360[] =
    photos && photos.length > 0
      ? photos
      : isSafe360MediaUrl(imageUrl)
        ? [{ id: 'single', titulo: title, url_360: imageUrl, north_offset: northOffset }]
        : [];

  const [selectedId, setSelectedId] = useState<string>(
    initialPhotoId || effectivePhotos[0]?.id || ''
  );

  useEffect(() => {
    if (!isOpen) return;
    if (initialPhotoId && effectivePhotos.some((p) => p.id === initialPhotoId)) {
      setSelectedId(initialPhotoId);
    } else {
      setSelectedId(effectivePhotos[0]?.id || '');
    }
  }, [isOpen, initialPhotoId, imageUrl, photos?.length]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen || effectivePhotos.length === 0) return null;

  const activePhoto =
    effectivePhotos.find((p) => p.id === selectedId) || effectivePhotos[0];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Vista 360° ${title}`}
      data-testid="visor-360-modal"
      className="fixed inset-0 z-[1300] flex flex-col bg-stone-950/95 backdrop-blur-sm text-white"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-4 border-b border-white/10 px-4 py-3 sm:px-6">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-emerald-300">
            <Compass className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Vista Panorámica 360°</span>
            {effectivePhotos.length > 1 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono-nums text-white/75">
                  {effectivePhotos.length} tomas
                </span>
              </>
            )}
          </div>
          <h3 className="font-display text-base sm:text-lg font-bold text-white truncate">
            {title}
          </h3>
          {subtitle && (
            <p className="text-xs text-white/70 truncate">{subtitle}</p>
          )}
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar vista 360°"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/10 hover:bg-white/20 transition-colors cursor-pointer"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      {/* Viewer */}
      <div className="relative flex-1 min-h-0">
        <Tour360Viewer
          key={activePhoto.id}
          imageUrl={activePhoto.url_360}
          alt={activePhoto.titulo || title}
          northOffset={activePhoto.north_offset ?? northOffset}
          showRadar
          onHeadingChange={onHeadingChange}
          testId="visor360-modal-viewer"
        />
      </div>

      {/* Footer / Multi-photo selector */}
      <div className="border-t border-white/10 bg-stone-950/95 px-4 py-3 sm:px-6 space-y-2">
        <div className="flex items-center justify-between gap-3">
          <p className="text-xs font-semibold text-white/90 truncate">
            {activePhoto.titulo || title}
          </p>
          <span className="text-[11px] text-white/55 shrink-0">
            Arrastra para girar 360° · Rueda para zoom
          </span>
        </div>

        {effectivePhotos.length > 1 && (
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {effectivePhotos.map((photo, idx) => {
              const isActive = photo.id === activePhoto.id;
              return (
                <button
                  key={photo.id}
                  type="button"
                  onClick={() => setSelectedId(photo.id)}
                  className={`flex shrink-0 items-center gap-2 rounded-lg border p-1 pr-3 transition-colors cursor-pointer ${
                    isActive
                      ? 'border-emerald-400 bg-emerald-500/20 text-white'
                      : 'border-white/15 bg-white/5 text-white/75 hover:bg-white/10'
                  }`}
                >
                  <img
                    src={photo.url_360}
                    alt={photo.titulo}
                    className="h-8 w-12 rounded object-cover bg-stone-800"
                  />
                  <span className="text-xs font-semibold max-w-[140px] truncate">
                    #{idx + 1} {photo.titulo}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
