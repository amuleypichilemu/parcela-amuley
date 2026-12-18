import { useMemo } from 'react';
import type { LoteRecord, TipoParcelaFilter } from '../types/parcela';
import { extractDynamicEntornos, normalizeEntornoLabel } from '../utils/parcelFilters';

interface EntornoFilterStripProps {
  lotes: LoteRecord[];
  selectedTipo: TipoParcelaFilter;
  onSelectTipo: (tipo: TipoParcelaFilter) => void;
}

export function EntornoFilterStrip({
  lotes,
  selectedTipo,
  onSelectTipo,
}: EntornoFilterStripProps) {
  const options = useMemo(() => extractDynamicEntornos(lotes), [lotes]);
  const normalizedSelected = normalizeEntornoLabel(selectedTipo).toLowerCase() || 'todas';

  const gridColsClass =
    options.length <= 1
      ? 'grid-cols-1 max-w-sm'
      : options.length === 2
        ? 'grid-cols-1 sm:grid-cols-2'
        : options.length === 3
          ? 'grid-cols-1 sm:grid-cols-3'
          : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4';

  return (
    <section
      aria-label="Filtros rápidos por tipo de parcela"
      className="py-20 bg-white border-b border-stone-200/70"
    >
      <div className="max-w-7xl mx-auto px-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div>
            <p className="text-[11px] uppercase tracking-wider font-medium text-stone-500">
              Filtro dinámico según topografía del proyecto
            </p>
            <h2 className="font-display text-2xl lg:text-3xl font-bold tracking-tight text-stone-900 mt-1">
              Elige tu entorno
            </h2>
          </div>
          <p className="text-xs text-stone-500">
            Categorías reales generadas desde inventario para filtrar polígonos y valores
          </p>
        </div>

        <div className={`grid ${gridColsClass} gap-5`}>
          {options.map((option) => {
            const isActive =
              normalizedSelected === normalizeEntornoLabel(option.id).toLowerCase();

            return (
              <button
                key={option.id}
                type="button"
                onClick={() => onSelectTipo(option.id)}
                className={`text-left p-5 rounded-2xl border transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2D6A4F] ${
                  isActive
                    ? 'bg-stone-900 border-stone-900 text-white shadow-md'
                    : 'bg-stone-50/70 border-stone-200/70 text-stone-900 hover:bg-white hover:border-stone-300 shadow-[0_2px_12px_rgba(0,0,0,0.02)]'
                }`}
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-display text-sm font-semibold">
                    {option.label}
                  </span>
                  <span
                    className={`font-mono-nums tabular-nums text-xs font-semibold shrink-0 ${
                      isActive ? 'text-stone-300' : 'text-stone-700'
                    }`}
                  >
                    {option.disponibles}{' '}
                    {option.disponibles === 1 ? 'disponible' : 'disponibles'}
                  </span>
                </div>
                <p
                  className={`text-xs mt-1.5 ${
                    isActive ? 'text-stone-300' : 'text-stone-600'
                  }`}
                >
                  {option.sublabel}
                </p>
                <p
                  className={`text-[11px] font-mono-nums tabular-nums mt-2.5 ${
                    isActive ? 'text-stone-400' : 'text-stone-500'
                  }`}
                >
                  {option.total} {option.total === 1 ? 'parcela' : 'parcelas'} en grupo
                </p>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
