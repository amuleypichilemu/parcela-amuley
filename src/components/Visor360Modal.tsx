import { useEffect, useRef, useState } from 'react';
import { Compass, RotateCcw, X, ZoomIn, ZoomOut } from 'lucide-react';
import { isAiGeneratedMediaUrl } from '../utils/herramientas';

interface Visor360ModalProps {
  open: boolean;
  loteNumber: string;
  imageUrl: string;
  onClose: () => void;
}

export function Visor360Modal({ open, loteNumber, imageUrl, onClose }: Visor360ModalProps) {
  const [yaw, setYaw] = useState(50); // 0 to 100 percentage horizontal pan
  const [pitch, setPitch] = useState(50); // 20 to 80 percentage vertical tilt
  const [zoom, setZoom] = useState(1.15);
  const draggingRef = useRef(false);
  const lastPosRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  const headingDeg = Math.round(((yaw % 100) / 100) * 360);

  const handlePointerDown = (e: React.PointerEvent) => {
    draggingRef.current = true;
    lastPosRef.current = { x: e.clientX, y: e.clientY };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!draggingRef.current) return;
    const dx = e.clientX - lastPosRef.current.x;
    const dy = e.clientY - lastPosRef.current.y;
    lastPosRef.current = { x: e.clientX, y: e.clientY };
    setYaw((prev) => Math.max(0, Math.min(100, prev - dx * 0.14)));
    setPitch((prev) => Math.max(15, Math.min(85, prev - dy * 0.12)));
  };

  const handlePointerUp = () => {
    draggingRef.current = false;
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-360-title"
      className="fixed inset-0 z-[2000] bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="animate-spring-pop w-full max-w-4xl bg-white rounded-xl overflow-hidden border border-zinc-200 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-3.5 bg-[#2D6A4F] text-white flex items-center justify-between gap-4">
          <div>
            <h3 id="modal-360-title" className="font-display text-base font-semibold">
              Vista Aérea Panorámica 360° · Parcela #{loteNumber}
            </h3>
            <p className="text-xs text-white/80">
              Arrastra la imagen para explorar el entorno y la vista al océano Pacífico
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white/15 hover:bg-white/25 rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
            <span>Cerrar</span>
          </button>
        </div>

        <div
          className="relative w-full h-[380px] sm:h-[460px] bg-zinc-950 overflow-hidden select-none cursor-grab active:cursor-grabbing touch-none"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
        >
          <img
            src={imageUrl}
            alt={`Vista aérea panorámica sobre Parcela #${loteNumber} en Alto Ramírez, Pichilemu`}
            referrerPolicy="no-referrer"
            draggable={false}
            className="w-full h-full object-cover transition-transform duration-75 will-change-transform"
            style={{
              objectPosition: `${yaw}% ${pitch}%`,
              transform: `scale(${zoom})`,
            }}
          />

          <div className="absolute bottom-4 left-4 right-4 flex items-center justify-between gap-2 pointer-events-none">
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-black/70 text-white text-xs font-mono-nums">
                <Compass className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                <span>Azimut {headingDeg}°</span>
              </div>
              {isAiGeneratedMediaUrl(imageUrl) && (
                <div className="inline-flex items-center px-2.5 py-1.5 rounded-lg bg-black/70 text-white/95 text-[11px] font-medium">
                  Visualización referencial del entorno (IA)
                </div>
              )}
            </div>

            <div className="flex items-center gap-1.5 pointer-events-auto">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(1, Number((z - 0.2).toFixed(2))))}
                aria-label="Alejar vista"
                className="p-2 rounded-lg bg-black/70 hover:bg-black/85 text-white transition-colors cursor-pointer"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(2.2, Number((z + 0.2).toFixed(2))))}
                aria-label="Acercar vista"
                className="p-2 rounded-lg bg-black/70 hover:bg-black/85 text-white transition-colors cursor-pointer"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setYaw(50);
                  setPitch(50);
                  setZoom(1.15);
                }}
                aria-label="Restablecer vista"
                className="p-2 rounded-lg bg-black/70 hover:bg-black/85 text-white transition-colors cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
