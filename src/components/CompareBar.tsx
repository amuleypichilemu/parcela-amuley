import { Scale, X } from 'lucide-react';

interface CompareBarProps {
  selectedLotes: string[];
  onRemoveLote: (numeroLote: string) => void;
  onClearAll: () => void;
  onOpenComparator: () => void;
}

export function CompareBar({
  selectedLotes,
  onRemoveLote,
  onClearAll,
  onOpenComparator,
}: CompareBarProps) {
  if (selectedLotes.length === 0) return null;

  return (
    <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[1500] w-[calc(100%-24px)] max-w-3xl">
      <div
        className="animate-spring-pop rounded-2xl sm:rounded-full backdrop-blur-md border shadow-2xl px-4 sm:px-5 py-2.5 flex flex-wrap items-center justify-between gap-3"
        style={{
          backgroundColor: 'color-mix(in srgb, var(--marquee-bg, #18181B) 92%, transparent)',
          color: 'var(--marquee-text, #FFFFFF)',
          borderColor: 'color-mix(in srgb, var(--marquee-text, #FFFFFF) 16%, transparent)',
        }}
      >
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold opacity-95 shrink-0">
            <Scale
              className="w-4 h-4"
              style={{ color: 'var(--brand-accent, #D97706)' }}
              aria-hidden="true"
            />
            <span>Comparador ({selectedLotes.length}/6):</span>
          </span>

          <div className="flex flex-wrap items-center gap-1.5">
            {selectedLotes.map((num) => (
              <span
                key={num}
                className="inline-flex items-center gap-1 px-2.5 py-0.5 text-xs font-mono-nums font-semibold border rounded-full"
                style={{
                  backgroundColor: 'color-mix(in srgb, var(--marquee-text, #FFFFFF) 12%, transparent)',
                  borderColor: 'color-mix(in srgb, var(--marquee-text, #FFFFFF) 20%, transparent)',
                }}
              >
                <span>#{num}</span>
                <button
                  type="button"
                  onClick={() => onRemoveLote(num)}
                  aria-label={`Quitar Lote ${num} de la comparativa`}
                  className="opacity-75 hover:opacity-100 transition-opacity cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onClearAll}
            className="px-2.5 py-1.5 text-xs font-medium opacity-80 hover:opacity-100 transition-opacity cursor-pointer"
          >
            Limpiar
          </button>
          <button
            type="button"
            onClick={onOpenComparator}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold rounded-full transition-all duration-200 hover:brightness-90 hover:scale-[1.03] active:scale-[0.96] cursor-pointer"
            style={{
              backgroundColor: 'var(--brand-primary, #2D6A4F)',
              color: 'var(--brand-btn-text, #FFFFFF)',
            }}
          >
            <span>Ver Comparativa ({selectedLotes.length})</span>
          </button>
        </div>
      </div>
    </div>
  );
}
