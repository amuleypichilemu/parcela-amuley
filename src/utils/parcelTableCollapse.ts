import type { EstadoLote, LoteRecord, TipoParcelaFilter } from '../types/parcela';

export const DEFAULT_COLLAPSED_LOTE_LIMIT = 6;

export function shouldAutoExpandTable(params: {
  query: string;
  estadoFilter: 'Todos' | EstadoLote;
  tipoFilter: TipoParcelaFilter;
}): boolean {
  return (
    params.query.trim().length > 0 ||
    params.estadoFilter !== 'Todos' ||
    params.tipoFilter !== 'Todas'
  );
}

export function getVisibleTableLotes(
  filteredLotes: LoteRecord[],
  isExpanded: boolean,
  limit = DEFAULT_COLLAPSED_LOTE_LIMIT
): {
  visibleLotes: LoteRecord[];
  isCollapsible: boolean;
  hiddenCount: number;
} {
  const safeLimit = Math.max(1, limit);
  const isCollapsible = filteredLotes.length > safeLimit;
  const visibleLotes =
    isExpanded || !isCollapsible ? filteredLotes : filteredLotes.slice(0, safeLimit);
  const hiddenCount = Math.max(0, filteredLotes.length - visibleLotes.length);

  return {
    visibleLotes,
    isCollapsible,
    hiddenCount,
  };
}

export function getComparePopupButtonText(
  isInCompare: boolean,
  count: number,
  max = 6
): string {
  if (isInCompare) {
    return `✓ En Comparativa (${count}/${max})`;
  }
  return '⚖️ Agregar a Comparativa';
}
