import { useEffect, useMemo, useRef } from 'react';
import type { LoteRecord } from '../types/parcela';
import { getLotStatusDotColor, sortLotesNumerically } from '../utils/fullscreenLotRail';

interface FullscreenLotRailProps {
  open: boolean;
  lotes: LoteRecord[];
  selectedLoteNumber: string | null;
  onSelectLote: (numeroLote: string) => void;
}

export function FullscreenLotRail({
  open,
  lotes,
  selectedLoteNumber,
  onSelectLote,
}: FullscreenLotRailProps) {
  const buttonRefs = useRef<Map<string, HTMLButtonElement | null>>(new Map());

  const orderedLotes = useMemo(() => sortLotesNumerically(lotes), [lotes]);

  useEffect(() => {
    if (!open || !selectedLoteNumber) return;
    const btn = buttonRefs.current.get(selectedLoteNumber);
    if (btn && typeof btn.scrollIntoView === 'function') {
      btn.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [open, selectedLoteNumber]);

  if (!open || orderedLotes.length === 0) return null;

  return (
    <aside
      aria-label="Listado rápido de parcelas en pantalla completa"
      data-testid="fullscreen-lot-rail"
      className="amuley-subtle-scroll absolute right-4 top-28 sm:top-20 bottom-20 z-30 overflow-y-auto pr-1 flex flex-col gap-1.5"
    >
      {orderedLotes.map((lote) => {
        const isSelected = lote.numero_lote === selectedLoteNumber;
        const dotColor = getLotStatusDotColor(lote.estado);

        return (
          <button
            key={lote.numero_lote}
            ref={(el) => {
              if (el) {
                buttonRefs.current.set(lote.numero_lote, el);
              } else {
                buttonRefs.current.delete(lote.numero_lote);
              }
            }}
            type="button"
            onClick={() => onSelectLote(lote.numero_lote)}
            aria-pressed={isSelected}
            aria-label={`Parcela #${lote.numero_lote} · ${lote.estado}`}
            title={`Parcela #${lote.numero_lote} · ${lote.estado}`}
            data-testid={`fullscreen-lot-btn-${lote.numero_lote}`}
            className={`inline-flex items-center justify-between gap-2.5 min-w-[74px] sm:min-w-[82px] px-3 py-2 rounded-xl backdrop-blur-md text-white transition-all duration-200 hover:scale-[1.03] active:scale-[0.96] cursor-pointer shrink-0 drop-shadow ${
              isSelected
                ? 'bg-emerald-500/45 border border-emerald-300 ring-2 ring-white/80 shadow-lg'
                : 'bg-white/20 border border-white/40 hover:bg-white/35'
            }`}
          >
            <span
              className="w-2.5 h-2.5 rounded-full shrink-0 ring-1 ring-white/25"
              style={{ backgroundColor: dotColor }}
              aria-hidden="true"
            />
            <span className="font-mono-nums tabular-nums font-bold text-xs sm:text-sm leading-none tracking-tight">
              #{lote.numero_lote}
            </span>
          </button>
        );
      })}
    </aside>
  );
}
