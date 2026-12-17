import type { LoteRecord, TipoParcelaFilter } from '../types/parcela';

export const STANDARD_ENTORNO_LABELS: readonly string[] = [
  'Loma Alta · Vista Despejada',
  'Loma Media · Pendiente Moderada',
  'Planicie · Loma Suave',
  'Bosque / Quebrada Nativa',
];

export interface DynamicEntornoOption {
  id: TipoParcelaFilter;
  label: string;
  sublabel: string;
  total: number;
  disponibles: number;
}

export interface AutoClassifyEntornoItem {
  numero_lote: string;
  cotaPromedio: number;
  pendiente_pct: number;
  currentTopografia: string;
  nextTopografia: string;
}

export function normalizeEntornoLabel(raw: string | undefined | null): string {
  return String(raw ?? '')
    .trim()
    .replace(/\s+/g, ' ');
}

export function extractDynamicEntornos(lotes: LoteRecord[]): DynamicEntornoOption[] {
  const totalLots = lotes.length;
  const totalDisponibles = lotes.filter((l) => l.estado === 'Disponible').length;

  const groups = new Map<
    string,
    {
      label: string;
      total: number;
      disponibles: number;
      sumCota: number;
      countCota: number;
      sumPendiente: number;
      countPendiente: number;
    }
  >();

  for (const lote of lotes) {
    const clean = normalizeEntornoLabel(lote.topografia);
    if (!clean) continue;

    const key = clean.toLowerCase();
    const existing = groups.get(key);
    const hasCota =
      Number.isFinite(Number(lote.cota_min_m)) && Number.isFinite(Number(lote.cota_max_m));
    const avgCota = hasCota ? (Number(lote.cota_min_m) + Number(lote.cota_max_m)) / 2 : 0;
    const hasPendiente = Number.isFinite(Number(lote.pendiente_pct));
    const pend = hasPendiente ? Number(lote.pendiente_pct) : 0;

    if (existing) {
      existing.total += 1;
      if (lote.estado === 'Disponible') existing.disponibles += 1;
      if (hasCota && avgCota > 0) {
        existing.sumCota += avgCota;
        existing.countCota += 1;
      }
      if (hasPendiente) {
        existing.sumPendiente += pend;
        existing.countPendiente += 1;
      }
    } else {
      groups.set(key, {
        label: clean,
        total: 1,
        disponibles: lote.estado === 'Disponible' ? 1 : 0,
        sumCota: hasCota && avgCota > 0 ? avgCota : 0,
        countCota: hasCota && avgCota > 0 ? 1 : 0,
        sumPendiente: hasPendiente ? pend : 0,
        countPendiente: hasPendiente ? 1 : 0,
      });
    }
  }

  const dynamicCards: DynamicEntornoOption[] = Array.from(groups.values())
    .sort((a, b) => {
      if (b.disponibles !== a.disponibles) return b.disponibles - a.disponibles;
      if (b.total !== a.total) return b.total - a.total;
      return a.label.localeCompare(b.label, 'es', { sensitivity: 'base' });
    })
    .map((g) => {
      const parts: string[] = [];
      if (g.countCota > 0) {
        parts.push(`Cota prom. ${Math.round(g.sumCota / g.countCota)} m`);
      }
      if (g.countPendiente > 0) {
        const avgP = Math.round((g.sumPendiente / g.countPendiente) * 10) / 10;
        parts.push(`Pend. ${avgP}%`);
      }
      return {
        id: g.label,
        label: g.label,
        sublabel: parts.length > 0 ? parts.join(' · ') : 'Categoría activa del proyecto',
        total: g.total,
        disponibles: g.disponibles,
      };
    });

  return [
    {
      id: 'Todas',
      label: 'Todas',
      sublabel: 'Vista general del loteo',
      total: totalLots,
      disponibles: totalDisponibles,
    },
    ...dynamicCards,
  ];
}

export function matchesTipoParcela(
  lote: LoteRecord | undefined,
  tipo: TipoParcelaFilter
): boolean {
  const normFilter = normalizeEntornoLabel(tipo);
  if (!normFilter || normFilter.toLowerCase() === 'todas') return true;
  if (!lote) return false;
  return normalizeEntornoLabel(lote.topografia).toLowerCase() === normFilter.toLowerCase();
}

export function classifyParcelEntornos(lotes: LoteRecord[]): AutoClassifyEntornoItem[] {
  if (lotes.length === 0) return [];

  const cotas = lotes.map((l) => {
    const cMin = Number(l.cota_min_m);
    const cMax = Number(l.cota_max_m);
    if (Number.isFinite(cMin) && Number.isFinite(cMax) && (cMin > 0 || cMax > 0)) {
      return (cMin + cMax) / 2;
    }
    if (Number.isFinite(cMin) && cMin > 0) return cMin;
    if (Number.isFinite(cMax) && cMax > 0) return cMax;
    return 0;
  });

  const validCotas = cotas.filter((c) => c > 0);
  const minCota = validCotas.length > 0 ? Math.min(...validCotas) : 0;
  const maxCota = validCotas.length > 0 ? Math.max(...validCotas) : 0;
  const span = maxCota - minCota;

  return lotes
    .map((l, idx) => {
      const cota = cotas[idx];
      const pend = Number.isFinite(Number(l.pendiente_pct)) ? Number(l.pendiente_pct) : 0;
      const cotaRatio = span >= 4 && cota > 0 ? (cota - minCota) / span : 0.5;
      const textHints = `${l.topografia ?? ''} ${l.orientacion ?? ''} ${l.notas ?? ''}`.toLowerCase();

      const hasNativeHints =
        textHints.includes('bosque') ||
        textHints.includes('quebrada') ||
        textHints.includes('nativo') ||
        textHints.includes('nativa') ||
        textHints.includes('boldo');

      let nextTopografia: string;

      if (cotaRatio >= 0.66 && pend < 12) {
        nextTopografia = 'Loma Alta · Vista Despejada';
      } else if (hasNativeHints || pend >= 9.5 || (span >= 4 && cotaRatio <= 0.33 && pend >= 4.5)) {
        nextTopografia = 'Bosque / Quebrada Nativa';
      } else if (span >= 4 && cotaRatio <= 0.33 && pend <= 6.5) {
        nextTopografia = 'Planicie · Loma Suave';
      } else if (pend <= 6.5) {
        nextTopografia = 'Planicie · Loma Suave';
      } else {
        nextTopografia = 'Loma Media · Pendiente Moderada';
      }

      return {
        numero_lote: l.numero_lote,
        cotaPromedio: Math.round(cota),
        pendiente_pct: Math.round(pend * 10) / 10,
        currentTopografia: normalizeEntornoLabel(l.topografia) || 'Sin categoría',
        nextTopografia,
      };
    })
    .sort((a, b) => a.numero_lote.localeCompare(b.numero_lote, 'es', { numeric: true }));
}
