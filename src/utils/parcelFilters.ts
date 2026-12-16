import type { LoteRecord, TipoParcelaFilter } from '../types/parcela';

export const TIPO_PARCELA_OPTIONS: ReadonlyArray<{
  id: TipoParcelaFilter;
  label: string;
  sublabel: string;
}> = [
  {
    id: 'Todas',
    label: 'Todas',
    sublabel: 'Vista general del loteo',
  },
  {
    id: 'Vista al mar',
    label: 'Vista al mar',
    sublabel: 'Orientación abierta al Pacífico',
  },
  {
    id: 'Loma suave',
    label: 'Loma suave',
    sublabel: 'Planicies y lomajes constructivos',
  },
  {
    id: 'Bosque / Quebrada nativa',
    label: 'Bosque / Quebrada nativa',
    sublabel: 'Boldos, pinos y flora costera',
  },
];

export function matchesTipoParcela(
  lote: LoteRecord | undefined,
  tipo: TipoParcelaFilter
): boolean {
  if (tipo === 'Todas') return true;
  if (!lote) return false;

  const haystack = `${lote.orientacion} ${lote.topografia} ${lote.notas}`.toLowerCase();

  if (tipo === 'Vista al mar') {
    return haystack.includes('mar') || haystack.includes('océano') || haystack.includes('oceano');
  }
  if (tipo === 'Loma suave') {
    return (
      haystack.includes('loma') ||
      haystack.includes('planicie') ||
      haystack.includes('terraza') ||
      haystack.includes('suave')
    );
  }
  if (tipo === 'Bosque / Quebrada nativa') {
    return (
      haystack.includes('bosque') ||
      haystack.includes('quebrada') ||
      haystack.includes('boldo') ||
      haystack.includes('pino') ||
      haystack.includes('nativo')
    );
  }
  return true;
}
