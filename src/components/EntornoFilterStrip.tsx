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
      className="py-10 bg-white border-b border-zinc-200"
    >
      <div className="max-w-7xl mx-auto px-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-6">
          <div>
            <p className="text-xs font-medium text-zinc-500">
              Filtro dinámico según topografía del proyecto
            </p>
            <h2 className="font-display text-xl lg:text-2xl font-bold tracking-tight text-zinc-900 mt-0.5">
              Elige tu entorno
            </h2>
          </div>
          <p className="text-xs text-zinc-500">
            Categorías reales generadas desde inventario para filtrar polígonos y valores
          </p>
        </div>

        <div className={`grid ${gridColsClass} gap-4`}>
          {options.map((option) => {
            const isActive =
              normalizedSelected === normalizeEntornoLabel(option.id).toLowerCase();

            return (
              <button
                key={option.id}
                type="button"
                onClick={() => onSelectTipo(option.id)}
                className={`text-left p-4 rounded-xl border transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2D6A4F] ${
                  isActive
                    ? 'bg-[#2D6A4F] border-[#1B4332] text-white'
                    : 'bg-[#F8F9FA] border-zinc-200 text-zinc-900 hover:bg-white hover:border-zinc-300'
                }`}
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-display text-sm font-semibold">
                    {option.label}
                  </span>
                  <span
                    className={`font-mono-nums text-xs font-semibold shrink-0 ${
                      isActive ? 'text-emerald-100' : 'text-[#2D6A4F]'
                    }`}
                  >
                    {option.disponibles}{' '}
                    {option.disponibles === 1 ? 'disponible' : 'disponibles'}
                  </span>
                </div>
                <p
                  className={`text-xs mt-1.5 ${
                    isActive ? 'text-white/85' : 'text-zinc-600'
                  }`}
                >
                  {option.sublabel}
                </p>
                <p
                  className={`text-[11px] font-mono-nums mt-2 ${
                    isActive ? 'text-white/75' : 'text-zinc-500'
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
