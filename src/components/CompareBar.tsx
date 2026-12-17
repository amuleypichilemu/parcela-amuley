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
      <div className="rounded-xl bg-zinc-900/95 backdrop-blur-md text-white border border-zinc-700 shadow-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-300 shrink-0">
            <Scale className="w-4 h-4" aria-hidden="true" />
            <span>Comparador ({selectedLotes.length}/6):</span>
          </span>

          <div className="flex flex-wrap items-center gap-1.5">
            {selectedLotes.map((num) => (
              <span
                key={num}
                className="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-mono-nums font-semibold bg-zinc-800 border border-zinc-600 rounded-md"
              >
                <span>#{num}</span>
                <button
                  type="button"
                  onClick={() => onRemoveLote(num)}
                  aria-label={`Quitar Lote ${num} de la comparativa`}
                  className="text-zinc-400 hover:text-white cursor-pointer"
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
            className="px-2.5 py-1.5 text-xs font-medium text-zinc-300 hover:text-white transition-colors cursor-pointer"
          >
            Limpiar
          </button>
          <button
            type="button"
            onClick={onOpenComparator}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#2D6A4F] hover:bg-[#1B4332] rounded-lg transition-colors cursor-pointer"
          >
            <span>Ver Comparativa ({selectedLotes.length})</span>
          </button>
        </div>
      </div>
    </div>
  );
}
