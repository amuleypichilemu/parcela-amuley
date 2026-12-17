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
          const clpA = a.precio_modo_master === 'clp' ? a.precio_clp : Math.round(a.precio_uf * activeUf);
          const clpB = b.precio_modo_master === 'clp' ? b.precio_clp : Math.round(b.precio_uf * activeUf);
          cmp = clpA - clpB;
        } else {
          cmp = a[sortKey] - b[sortKey];
        }
        return sortAsc ? cmp : -cmp;
      });
  }, [lotes, query, estadoFilter, tipoFilter, sortKey, sortAsc, activeUf]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortAsc((prev) => !prev);
    } else {
      setSortKey(key);
      setSortAsc(true);
    }
  };

  return (
    <section id="parcelas" className="py-14 lg:py-20 bg-[#FAFAF9] border-b border-zinc-200">
      <div className="max-w-7xl mx-auto px-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-8">
          <div className="space-y-2">
            <p className="text-xs font-medium text-zinc-500">
              Inventario actualizado · Base de datos de lotes
            </p>
            <h2 className="font-display text-2xl lg:text-3xl font-bold tracking-tight text-zinc-900">
              Listado y Valores de Lotes
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {tipoFilter !== 'Todas' && (
              <button
                type="button"
                onClick={onResetTipoFilter}
                className="px-3 py-2 text-xs font-semibold text-[#2D6A4F] bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                Entorno: {tipoFilter} · Quitar filtro
              </button>
            )}
            <div className="relative">
              <Search
                className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar lote u orientación..."
                aria-label="Buscar lote u orientación"
                className="pl-9 pr-3 py-2 text-sm bg-white border border-zinc-200 rounded-lg text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-emerald-800/30 focus:border-emerald-800 w-60"
              />
            </div>

            <select
              value={estadoFilter}
              onChange={(e) => setEstadoFilter(e.target.value as 'Todos' | EstadoLote)}
              aria-label="Filtrar tabla por estado"
              className="px-3 py-2 text-sm bg-white border border-zinc-200 rounded-lg text-zinc-800 focus:outline-none focus:ring-2 focus:ring-emerald-800/30 focus:border-emerald-800"
            >
              <option value="Todos">Todos los estados</option>
              <option value="Disponible">Solo Disponibles</option>
              <option value="Reservado">Solo Reservados</option>
              <option value="Vendido">Solo Vendidos</option>
            </select>
          </div>
        </div>

        <div className="rounded-xl border border-zinc-200 bg-white overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-zinc-200 bg-zinc-50/70 text-xs font-medium text-zinc-500">
                  <th className="py-3.5 px-5">
                    <button
                      type="button"
                      onClick={() => toggleSort('numero_lote')}
                      className="inline-flex items-center gap-1.5 hover:text-zinc-900 cursor-pointer"
                    >
                      <span>Lote</span>
                      <ArrowUpDown className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </th>
                  <th className="py-3.5 px-5">Estado</th>
                  <th className="py-3.5 px-5">Orientación y Topografía</th>
                  <th className="py-3.5 px-5 text-right">
                    <button
                      type="button"
                      onClick={() => toggleSort('superficie_m2')}
                      className="inline-flex items-center gap-1.5 hover:text-zinc-900 cursor-pointer ml-auto"
                    >
                      <span>Superficie</span>
                      <ArrowUpDown className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </th>
                  <th className="py-3.5 px-5 text-right">Valor UF</th>
                  <th className="py-3.5 px-5 text-right">
                    <button
                      type="button"
                      onClick={() => toggleSort('precio_clp')}
                      className="inline-flex items-center gap-1.5 hover:text-zinc-900 cursor-pointer ml-auto"
                    >
                      <span>Valor CLP</span>
                      <ArrowUpDown className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </th>
                  <th className="py-3.5 px-5 text-right">Valor USD</th>
                  <th className="py-3.5 px-5 text-right">Plano</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200 text-sm">
                {filteredLotes.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-10 px-5 text-center text-zinc-500">
                      No hay parcelas que coincidan con el filtro aplicado.
                    </td>
                  </tr>
                ) : (
                  filteredLotes.map((lote) => {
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
                          isSelected ? 'bg-emerald-50/60' : 'hover:bg-zinc-50'
                        }`}
                      >
                        <td className="py-3.5 px-5 font-display font-semibold text-zinc-900 tabular-nums">
                          Lote {lote.numero_lote}
                        </td>
                        <td className={`py-3.5 px-5 font-medium ${colors.textClass}`}>
                          {lote.estado}
                        </td>
                        <td className="py-3.5 px-5 text-zinc-600">
                          <span className="text-zinc-900 font-medium">{lote.orientacion}</span>
                          <span className="mx-1.5 text-zinc-300" aria-hidden="true">
                            ·
                          </span>
                          <span>{lote.topografia}</span>
                        </td>
                        <td className="py-3.5 px-5 text-right font-mono-nums text-zinc-800">
                          <div>{formatSquareMeters(lote.superficie_m2)}</div>
                          <div className="text-[11px] text-zinc-500">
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
                        <td className="py-3.5 px-5 text-right font-mono-nums text-zinc-600 font-medium">
                          {formatUF(effectiveUf)}
                        </td>
                        <td className="py-3.5 px-5 text-right font-mono-nums font-semibold text-zinc-900">
                          {formatCLP(effectiveClp)}
                        </td>
                        <td className="py-3.5 px-5 text-right font-mono-nums text-xs text-zinc-500">
                          {formatUSD(effectiveUsd)}
                        </td>
                        <td className="py-3.5 px-5 text-right">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onSelectLoteAndFocusMap(lote.numero_lote);
                            }}
                            className="text-xs font-medium text-[#14532D] hover:underline underline-offset-4 whitespace-nowrap cursor-pointer"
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
        </div>
      </div>
    </section>
  );
}
