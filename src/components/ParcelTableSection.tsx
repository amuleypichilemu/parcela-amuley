import { useMemo, useState } from 'react';
import { ArrowUpDown, Search } from 'lucide-react';
import type { EstadoLote, LoteRecord, TipoParcelaFilter } from '../types/parcela';
import {
  formatCLP,
  formatSquareMeters,
  formatUF,
  formatUSD,
  getEstadoColors,
} from '../utils/formatters';
import { matchesTipoParcela } from '../utils/parcelFilters';
import {
  DEFAULT_COLLAPSED_LOTE_LIMIT,
  getVisibleTableLotes,
} from '../utils/parcelTableCollapse';

interface ParcelTableSectionProps {
  lotes: LoteRecord[];
  selectedLoteNumber: string | null;
  tipoFilter: TipoParcelaFilter;
  ufRate?: number;
  dolarRate?: number;
  onResetTipoFilter: () => void;
  onSelectLoteAndFocusMap: (numeroLote: string) => void;
}

type SortKey = 'numero_lote' | 'superficie_m2' | 'precio_clp';

export function ParcelTableSection({
  lotes,
  selectedLoteNumber,
  tipoFilter,
  ufRate,
  dolarRate,
  onResetTipoFilter,
  onSelectLoteAndFocusMap,
}: ParcelTableSectionProps) {
  const [query, setQuery] = useState('');
  const [estadoFilter, setEstadoFilter] = useState<'Todos' | EstadoLote>('Todos');
  const [sortKey, setSortKey] = useState<SortKey>('numero_lote');
  const [sortAsc, setSortAsc] = useState(true);
  const [isExpanded, setIsExpanded] = useState(false);
  const [prevTipoFilter, setPrevTipoFilter] = useState<TipoParcelaFilter>(tipoFilter);

  if (tipoFilter !== prevTipoFilter) {
    setPrevTipoFilter(tipoFilter);
    if (tipoFilter !== 'Todas') {
      setIsExpanded(true);
    }
  }

  const activeUf = ufRate || 38500;
  const activeDolar = dolarRate || 950;

  const filteredLotes = useMemo(() => {
    const q = query.trim().toLowerCase();
    return lotes
      .filter((lote) => {
        if (!matchesTipoParcela(lote, tipoFilter)) return false;
        if (estadoFilter !== 'Todos' && lote.estado !== estadoFilter) return false;
        if (!q) return true;
        return (
          lote.numero_lote.toLowerCase().includes(q) ||
          lote.orientacion.toLowerCase().includes(q) ||
          lote.topografia.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        let cmp = 0;
        if (sortKey === 'numero_lote') {
          cmp = a.numero_lote.localeCompare(b.numero_lote, 'es', { numeric: true });
        } else if (sortKey === 'precio_clp') {
          const aSold = a.estado === 'Vendido';
          const bSold = b.estado === 'Vendido';
          if (aSold !== bSold) return aSold ? 1 : -1;
          const clpA = a.precio_modo_master === 'clp' ? a.precio_clp : Math.round(a.precio_uf * activeUf);
          const clpB = b.precio_modo_master === 'clp' ? b.precio_clp : Math.round(b.precio_uf * activeUf);
          cmp = clpA - clpB;
        } else {
          cmp = a[sortKey] - b[sortKey];
        }
        return sortAsc ? cmp : -cmp;
      });
  }, [lotes, query, estadoFilter, tipoFilter, sortKey, sortAsc, activeUf]);

  const { visibleLotes, isCollapsible, hiddenCount } = useMemo(
    () => getVisibleTableLotes(filteredLotes, isExpanded, DEFAULT_COLLAPSED_LOTE_LIMIT),
    [filteredLotes, isExpanded]
  );

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortAsc((prev) => !prev);
    } else {
      setSortKey(key);
      setSortAsc(true);
    }
  };

  return (
    <section id="parcelas" className="scroll-mt-16 py-20 lg:py-24 bg-[#FAFAF9] border-b border-stone-200/70">
      <div className="max-w-7xl mx-auto px-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
          <div className="space-y-2">
            <p className="text-[11px] uppercase tracking-wider font-medium text-stone-500">
              Inventario actualizado · Base de datos de lotes
              {isCollapsible && !isExpanded
                ? ` · Mostrando ${visibleLotes.length} de ${filteredLotes.length} parcelas`
                : filteredLotes.length > 0
                ? ` · ${filteredLotes.length} ${filteredLotes.length === 1 ? 'parcela' : 'parcelas'}`
                : ''}
            </p>
            <h2 className="font-display text-2xl lg:text-3xl font-bold tracking-tight text-stone-900">
              Listado y Valores de Lotes
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {tipoFilter !== 'Todas' && (
              <button
                type="button"
                onClick={onResetTipoFilter}
                className="px-3 py-2 text-xs font-medium text-stone-800 bg-stone-100 border border-stone-200/80 hover:bg-stone-200/70 rounded-xl transition-colors whitespace-nowrap cursor-pointer"
              >
                Entorno: {tipoFilter} · Quitar filtro
              </button>
            )}
            <div className="relative">
              <Search
                className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={query}
                onChange={(e) => {
                  const nextQuery = e.target.value;
                  setQuery(nextQuery);
                  if (nextQuery.trim().length > 0) {
                    setIsExpanded(true);
                  }
                }}
                placeholder="Buscar lote u orientación..."
                aria-label="Buscar lote u orientación"
                className="pl-9 pr-3 py-2 text-sm bg-white border border-stone-200/80 rounded-xl text-stone-900 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-[#2D6A4F]/25 focus:border-[#2D6A4F] w-60"
              />
            </div>

            <select
              value={estadoFilter}
              onChange={(e) => {
                const nextEstado = e.target.value as 'Todos' | EstadoLote;
                setEstadoFilter(nextEstado);
                if (nextEstado !== 'Todos') {
                  setIsExpanded(true);
                }
              }}
              aria-label="Filtrar tabla por estado"
              className="px-3 py-2 text-sm bg-white border border-stone-200/80 rounded-xl text-stone-800 focus:outline-none focus:ring-2 focus:ring-[#2D6A4F]/25 focus:border-[#2D6A4F]"
            >
              <option value="Todos">Todos los estados</option>
              <option value="Disponible">Solo Disponibles</option>
              <option value="Reservado">Solo Reservados</option>
              <option value="Vendido">Solo Vendidos</option>
            </select>
          </div>
        </div>

        <div
          className="rounded-2xl border border-black/10 overflow-hidden shadow-[0_6px_28px_rgba(0,0,0,0.03)]"
          style={{
            backgroundColor: 'var(--brand-surface, #FFFFFF)',
            color: 'var(--brand-text, #18181B)',
          }}
        >
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-stone-200/70 bg-stone-50/70 text-[11px] uppercase tracking-wider font-medium text-stone-500">
                  <th className="py-3.5 px-5">
                    <button
                      type="button"
                      onClick={() => toggleSort('numero_lote')}
                      className="inline-flex items-center gap-1.5 uppercase tracking-wider hover:text-stone-900 cursor-pointer"
                    >
                      <span>Lote</span>
                      <ArrowUpDown className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </th>
                  <th className="py-3.5 px-5">Estado</th>
                  <th className="py-3.5 px-5">Orientación y Topografía</th>
                  <th className="py-3.5 px-5 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => toggleSort('superficie_m2')}
                      className="inline-flex items-center gap-1.5 uppercase tracking-wider hover:text-stone-900 cursor-pointer ml-auto"
                    >
                      <span>Superficie</span>
                      <ArrowUpDown className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </th>
                  <th className="py-3.5 px-5 text-right whitespace-nowrap">Valor UF</th>
                  <th className="py-3.5 px-5 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => toggleSort('precio_clp')}
                      className="inline-flex items-center gap-1.5 uppercase tracking-wider hover:text-stone-900 cursor-pointer ml-auto"
                    >
                      <span>Valor CLP</span>
                      <ArrowUpDown className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </th>
                  <th className="py-3.5 px-5 text-right whitespace-nowrap">Valor USD</th>
                  <th className="py-3.5 px-5 text-right whitespace-nowrap">Plano</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-200/70 text-sm">
                {visibleLotes.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-10 px-5 text-center text-stone-500">
                      No hay parcelas que coincidan con el filtro aplicado.
                    </td>
                  </tr>
                ) : (
                  visibleLotes.map((lote) => {
                    const isSelected = lote.numero_lote === selectedLoteNumber;
                    const colors = getEstadoColors(lote.estado);

                    const effectiveUf = lote.precio_uf;
                    const effectiveClp =
                      lote.precio_modo_master === 'clp'
                        ? lote.precio_clp
                        : Math.round(effectiveUf * activeUf);
                    const effectiveUsd = Math.round(effectiveClp / activeDolar);

                    return (
                      <tr
                        key={lote.numero_lote}
                        onClick={() => onSelectLoteAndFocusMap(lote.numero_lote)}
                        className={`transition-colors cursor-pointer ${
                          isSelected ? 'bg-stone-100/80' : 'hover:bg-stone-50/70'
                        }`}
                      >
                        <td className="py-3.5 px-5 font-display font-semibold text-stone-900 tabular-nums whitespace-nowrap">
                          Lote {lote.numero_lote}
                        </td>
                        <td className={`py-3.5 px-5 font-medium whitespace-nowrap ${colors.textClass}`}>
                          {lote.estado}
                        </td>
                        <td className="py-3.5 px-5 text-stone-600">
                          <span className="text-stone-900 font-medium">{lote.orientacion}</span>
                          <span className="mx-1.5 text-stone-300" aria-hidden="true">
                            ·
                          </span>
                          <span>{lote.topografia}</span>
                        </td>
                        <td className="py-3.5 px-5 text-right font-mono-nums tabular-nums text-stone-800 whitespace-nowrap">
                          <div>{formatSquareMeters(lote.superficie_m2)}</div>
                          <div className="text-[11px] text-stone-500">
                            Útil{' '}
                            {formatSquareMeters(
                              Number.isFinite(lote.superficie_util_m2)
                                ? lote.superficie_util_m2
                                : Math.max(
                                    0,
                                    lote.superficie_m2 - (lote.superficie_servidumbre_m2 ?? 0)
                                  )
                            )}
                            {(lote.superficie_servidumbre_m2 ?? 0) > 0
                              ? ` · Serv. ${formatSquareMeters(lote.superficie_servidumbre_m2)}`
                              : ''}
                          </div>
                        </td>
                        {lote.estado === 'Vendido' ? (
                          <td
                            colSpan={3}
                            className="py-3.5 px-5 text-center text-xs font-semibold uppercase tracking-wider text-stone-500 whitespace-nowrap"
                          >
                            Vendido
                          </td>
                        ) : (
                          <>
                            <td className="py-3.5 px-5 text-right font-mono-nums tabular-nums text-stone-600 font-medium whitespace-nowrap">
                              {formatUF(effectiveUf)}
                            </td>
                            <td className="py-3.5 px-5 text-right font-mono-nums tabular-nums font-semibold text-stone-900 whitespace-nowrap">
                              {formatCLP(effectiveClp)}
                            </td>
                            <td className="py-3.5 px-5 text-right font-mono-nums tabular-nums text-xs text-stone-500 whitespace-nowrap">
                              {formatUSD(effectiveUsd)}
                            </td>
                          </>
                        )}
                        <td className="py-3.5 px-5 text-right">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onSelectLoteAndFocusMap(lote.numero_lote);
                            }}
                            className="text-xs font-semibold hover:underline underline-offset-4 whitespace-nowrap cursor-pointer"
                            style={{ color: 'var(--brand-primary, #2D6A4F)' }}
                          >
                            Ver en mapa
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {isCollapsible && (
            <div className="border-t border-stone-200/70 bg-stone-50/70 px-5 py-4 flex flex-col sm:flex-row items-center justify-between gap-3">
              <p className="text-xs text-stone-600">
                {isExpanded
                  ? `Mostrando todas las ${filteredLotes.length} parcelas del inventario.`
                  : `Vista resumida: mostrando ${visibleLotes.length} de ${filteredLotes.length} parcelas (${hiddenCount} ocultas).`}
              </p>
              <button
                type="button"
                aria-expanded={isExpanded}
                onClick={() => setIsExpanded((prev) => !prev)}
                className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold text-stone-900 bg-white hover:bg-stone-100 border border-stone-200/80 rounded-xl transition-colors whitespace-nowrap cursor-pointer shadow-xs"
              >
                <span>
                  {isExpanded
                    ? '🔼 Contraer listado'
                    : `🔽 Desplegar listado completo (${filteredLotes.length} lotes)`}
                </span>
              </button>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
