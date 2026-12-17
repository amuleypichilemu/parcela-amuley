import { useMemo } from 'react';
import { BadgeCheck, Clock, Layers, TrendingUp } from 'lucide-react';
import type { LoteRecord } from '../types/parcela';
import {
  formatCLP,
  formatIndicatorDate,
  formatSurfaceNumber,
  formatUF,
  formatUSD,
  roundTo2Decimals,
} from '../utils/formatters';

interface FinancialSummaryBarProps {
  lotes: LoteRecord[];
  ufRate: number;
  dolarRate: number;
  ufFecha?: string;
}

interface BucketTotals {
  count: number;
  m2: number;
  uf: number;
  clp: number;
  usd: number;
}

function createEmptyBucket(): BucketTotals {
  return { count: 0, m2: 0, uf: 0, clp: 0, usd: 0 };
}

export function FinancialSummaryBar({
  lotes,
  ufRate,
  dolarRate,
  ufFecha,
}: FinancialSummaryBarProps) {
  const activeUf = ufRate > 0 ? ufRate : 39850;
  const activeDolar = dolarRate > 0 ? dolarRate : 965;
  const formattedDate = formatIndicatorDate(ufFecha);

  const summary = useMemo(() => {
    const total = createEmptyBucket();
    const disponibles = createEmptyBucket();
    const reservados = createEmptyBucket();
    const vendidos = createEmptyBucket();

    for (const lote of lotes) {
      const m2 = Math.max(0, Number(lote.superficie_m2 ?? 0));
      const isMasterClp = lote.precio_modo_master === 'clp';

      const loteClp = isMasterClp
        ? Math.round(Math.max(0, Number(lote.precio_clp ?? 0)))
        : Math.round(Math.max(0, Number(lote.precio_uf ?? 0)) * activeUf);

      const loteUf = isMasterClp
        ? roundTo2Decimals(loteClp / activeUf)
        : roundTo2Decimals(Math.max(0, Number(lote.precio_uf ?? 0)));

      const loteUsd = Math.round(loteClp / activeDolar);

      total.count += 1;
      total.m2 += m2;
      total.uf += loteUf;
      total.clp += loteClp;
      total.usd += loteUsd;

      const target =
        lote.estado === 'Disponible'
          ? disponibles
          : lote.estado === 'Reservado'
          ? reservados
          : vendidos;

      target.count += 1;
      target.m2 += m2;
      target.uf += loteUf;
      target.clp += loteClp;
      target.usd += loteUsd;
    }

    total.uf = roundTo2Decimals(total.uf);
    total.m2 = roundTo2Decimals(total.m2);
    disponibles.uf = roundTo2Decimals(disponibles.uf);
    disponibles.m2 = roundTo2Decimals(disponibles.m2);
    reservados.uf = roundTo2Decimals(reservados.uf);
    reservados.m2 = roundTo2Decimals(reservados.m2);
    vendidos.uf = roundTo2Decimals(vendidos.uf);
    vendidos.m2 = roundTo2Decimals(vendidos.m2);

    const avanceComercialPct =
      total.uf > 0
        ? Math.min(100, Math.round((vendidos.uf / total.uf) * 1000) / 10)
        : total.count > 0
        ? Math.round((vendidos.count / total.count) * 1000) / 10
        : 0;

    return {
      total,
      disponibles,
      reservados,
      vendidos,
      totalHectareas: total.m2 / 10000,
      avanceComercialPct,
    };
  }, [lotes, activeUf, activeDolar]);

  const formatHa = (ha: number) =>
    ha.toLocaleString('es-CL', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });

  return (
    <section
      aria-label="Resumen Financiero y Proyección del Proyecto"
      className="space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-sm font-bold text-zinc-900">
          Resumen Financiero y Proyección del Proyecto
        </h2>
        <p className="text-xs font-mono-nums text-zinc-500">
          UF hoy: <strong className="text-zinc-800">{formatCLP(activeUf)}</strong> · Dólar:{' '}
          <strong className="text-zinc-800">{formatCLP(activeDolar)}</strong>
          {formattedDate && (
            <span className="ml-1.5 text-zinc-400">· Act. {formattedDate}</span>
          )}
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* 1. Venta Total Proyectada */}
        <div className="rounded-xl border border-zinc-200 bg-white p-4 flex flex-col justify-between space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-zinc-500">
                Venta Total Proyectada
              </p>
              <p className="text-[11px] text-zinc-400">100% vendido a precio actual</p>
            </div>
            <span className="w-8 h-8 rounded-lg bg-zinc-100 text-zinc-700 flex items-center justify-center shrink-0">
              <TrendingUp className="w-4 h-4" aria-hidden="true" />
            </span>
          </div>

          <div className="space-y-0.5">
            <p className="font-display text-xl font-bold text-zinc-900 font-mono-nums tabular-nums">
              {formatUF(summary.total.uf)}
            </p>
            <p className="text-xs font-mono-nums text-zinc-700 tabular-nums">
              {formatCLP(summary.total.clp)}
            </p>
            <p className="text-[11px] font-mono-nums text-zinc-500 tabular-nums">
              ≈ {formatUSD(summary.total.usd)} USD
            </p>
          </div>

          <div className="pt-2.5 border-t border-zinc-100 text-[11px] text-zinc-600 font-mono-nums flex items-center justify-between gap-2">
            <span>
              <strong>{summary.total.count}</strong>{' '}
              {summary.total.count === 1 ? 'lote' : 'lotes'}
            </span>
            <span>
              {formatSurfaceNumber(summary.total.m2)} m² ({formatHa(summary.totalHectareas)} ha)
            </span>
          </div>
        </div>

        {/* 2. Stock Disponible */}
        <div className="rounded-xl border border-emerald-200/80 bg-white p-4 flex flex-col justify-between space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-emerald-800">
                Stock Disponible
              </p>
              <p className="text-[11px] text-zinc-400">Pendiente por vender</p>
            </div>
            <span className="w-8 h-8 rounded-lg bg-emerald-50 text-[#2D6A4F] flex items-center justify-center shrink-0">
              <Layers className="w-4 h-4" aria-hidden="true" />
            </span>
          </div>

          <div className="space-y-0.5">
            <p className="font-display text-xl font-bold text-[#2D6A4F] font-mono-nums tabular-nums">
              {formatUF(summary.disponibles.uf)}
            </p>
            <p className="text-xs font-mono-nums text-zinc-700 tabular-nums">
              {formatCLP(summary.disponibles.clp)}
            </p>
            <p className="text-[11px] font-mono-nums text-zinc-500 tabular-nums">
              ≈ {formatUSD(summary.disponibles.usd)} USD
            </p>
          </div>

          <div className="pt-2.5 border-t border-zinc-100 text-[11px] text-zinc-600 font-mono-nums flex items-center justify-between gap-2">
            <span className="font-semibold text-emerald-800">
              {summary.disponibles.count}{' '}
              {summary.disponibles.count === 1 ? 'lote disponible' : 'lotes disponibles'}
            </span>
            <span>{formatSurfaceNumber(summary.disponibles.m2)} m²</span>
          </div>
        </div>

        {/* 3. Stock Reservado */}
        <div className="rounded-xl border border-amber-200/90 bg-white p-4 flex flex-col justify-between space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-amber-800">
                Stock Reservado
              </p>
              <p className="text-[11px] text-zinc-400">Monto comprometido</p>
            </div>
            <span className="w-8 h-8 rounded-lg bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
              <Clock className="w-4 h-4" aria-hidden="true" />
            </span>
          </div>

          <div className="space-y-0.5">
            <p className="font-display text-xl font-bold text-amber-700 font-mono-nums tabular-nums">
              {formatUF(summary.reservados.uf)}
            </p>
            <p className="text-xs font-mono-nums text-zinc-700 tabular-nums">
              {formatCLP(summary.reservados.clp)}
            </p>
            <p className="text-[11px] font-mono-nums text-zinc-500 tabular-nums">
              ≈ {formatUSD(summary.reservados.usd)} USD
            </p>
          </div>

          <div className="pt-2.5 border-t border-zinc-100 text-[11px] text-zinc-600 font-mono-nums flex items-center justify-between gap-2">
            <span className="font-semibold text-amber-800">
              {summary.reservados.count}{' '}
              {summary.reservados.count === 1 ? 'lote reservado' : 'lotes reservados'}
            </span>
            <span>{formatSurfaceNumber(summary.reservados.m2)} m²</span>
          </div>
        </div>

        {/* 4. Ventas Cerradas */}
        <div className="rounded-xl border border-zinc-200 bg-white p-4 flex flex-col justify-between space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-zinc-700">
                Ventas Cerradas
              </p>
              <p className="text-[11px] text-zinc-400">Parcelas vendidas</p>
            </div>
            <span className="w-8 h-8 rounded-lg bg-emerald-900 text-white flex items-center justify-center shrink-0">
              <BadgeCheck className="w-4 h-4" aria-hidden="true" />
            </span>
          </div>

          <div className="space-y-0.5">
            <p className="font-display text-xl font-bold text-zinc-900 font-mono-nums tabular-nums">
              {formatUF(summary.vendidos.uf)}
            </p>
            <p className="text-xs font-mono-nums text-zinc-700 tabular-nums">
              {formatCLP(summary.vendidos.clp)}
            </p>
            <p className="text-[11px] font-mono-nums text-zinc-500 tabular-nums">
              ≈ {formatUSD(summary.vendidos.usd)} USD
            </p>
          </div>

          <div className="pt-2.5 border-t border-zinc-100 space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-[11px] font-mono-nums">
              <span className="font-semibold text-zinc-800">
                {summary.vendidos.count}{' '}
                {summary.vendidos.count === 1 ? 'lote vendido' : 'lotes vendidos'}
              </span>
              <span className="font-semibold text-[#2D6A4F]">
                {summary.avanceComercialPct.toLocaleString('es-CL', {
                  minimumFractionDigits: 1,
                  maximumFractionDigits: 1,
                })}
                % avance
              </span>
            </div>
            <div
              className="w-full h-1.5 bg-zinc-100 rounded-full overflow-hidden"
              role="progressbar"
              aria-valuenow={summary.avanceComercialPct}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <svg
                className="w-full h-full block"
                viewBox="0 0 100 6"
                preserveAspectRatio="none"
                aria-hidden="true"
              >
                <rect
                  x="0"
                  y="0"
                  width={summary.avanceComercialPct}
                  height="6"
                  fill="#2D6A4F"
                  rx="3"
                />
              </svg>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
