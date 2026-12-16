import type { LoteRecord, TipoParcelaFilter } from '../types/parcela';
import { TIPO_PARCELA_OPTIONS, matchesTipoParcela } from '../utils/parcelFilters';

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
  return (
    <section
      aria-label="Filtros rápidos por tipo de parcela"
      className="py-10 bg-white border-b border-zinc-200"
    >
      <div className="max-w-7xl mx-auto px-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-6">
          <div>
            <p className="text-xs font-medium text-zinc-500">
              Filtro rápido sobre el plano satelital
            </p>
            <h2 className="font-display text-xl lg:text-2xl font-bold tracking-tight text-zinc-900 mt-0.5">
              Elige tu entorno
            </h2>
          </div>
          <p className="text-xs text-zinc-500">
            Selecciona una característica para filtrar polígonos y valores
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {TIPO_PARCELA_OPTIONS.map((option) => {
            const matching = lotes.filter((l) => matchesTipoParcela(l, option.id));
            const disponibles = matching.filter((l) => l.estado === 'Disponible').length;
            const isActive = selectedTipo === option.id;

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
                    {disponibles} {disponibles === 1 ? 'disponible' : 'disponibles'}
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
                  {matching.length} {matching.length === 1 ? 'parcela' : 'parcelas'} en grupo
                </p>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
