import type { LoteRecord } from '../types/parcela';
import { roundTo2Decimals } from './formatters';

function formatCsvNumber(val: number, decimals = 2): string {
  if (!Number.isFinite(val)) return '0';
  const fixed = decimals === 0 ? String(Math.round(val)) : val.toFixed(decimals);
  return fixed.replace('.', ',');
}

function escapeCsvCell(value: string | number | null | undefined): string {
  const str = value === null || value === undefined ? '' : String(value);
  if (str.includes(';') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportInventarioExcelCsv(
  lotes: LoteRecord[],
  ufRate: number,
  dolarRate: number,
  brandName = 'Parcelas Amuley'
): void {
  const activeUf = ufRate > 0 ? ufRate : 38500;
  const activeDolar = dolarRate > 0 ? dolarRate : 950;

  const sorted = [...lotes].sort((a, b) =>
    a.numero_lote.localeCompare(b.numero_lote, 'es', { numeric: true })
  );

  const lines: string[] = [];
  lines.push(
    [
      'N° Lote',
      'Rol SII',
      'Estado',
      'Superficie Útil (m²)',
      'Superficie Servidumbre (m²)',
      'Superficie Total (m²)',
      'Precio UF',
      'Precio CLP',
      'Precio USD',
      'Valor Unitario (UF/m²)',
      'Orientación Solar',
      'Topografía',
      'Pendiente (%)',
      'Fecha Reserva',
    ]
      .map(escapeCsvCell)
      .join(';')
  );

  let totalM2 = 0;
  let totalUtil = 0;
  let totalServ = 0;
  let totalUf = 0;
  let totalClp = 0;
  let totalUsd = 0;

  const byEstado = {
    Disponible: { count: 0, m2: 0, uf: 0, clp: 0, usd: 0 },
    Reservado: { count: 0, m2: 0, uf: 0, clp: 0, usd: 0 },
    Vendido: { count: 0, m2: 0, uf: 0, clp: 0, usd: 0 },
  };

  for (const lote of sorted) {
    const supTotal = roundTo2Decimals(Number(lote.superficie_m2 ?? 0));
    const supServ = Math.max(0, roundTo2Decimals(Number(lote.superficie_servidumbre_m2 ?? 0)));
    const supUtil = Number.isFinite(Number(lote.superficie_util_m2))
      ? Math.max(0, roundTo2Decimals(Number(lote.superficie_util_m2)))
      : Math.max(0, roundTo2Decimals(supTotal - supServ));

    const isMasterClp = lote.precio_modo_master === 'clp';
    const clp = isMasterClp
      ? Math.round(Math.max(0, Number(lote.precio_clp ?? 0)))
      : Math.round(Math.max(0, Number(lote.precio_uf ?? 0)) * activeUf);
    const uf = isMasterClp
      ? roundTo2Decimals(clp / activeUf)
      : roundTo2Decimals(Math.max(0, Number(lote.precio_uf ?? 0)));
    const usd = Math.round(clp / activeDolar);
    const ufM2 = supTotal > 0 ? uf / supTotal : 0;

    totalM2 += supTotal;
    totalUtil += supUtil;
    totalServ += supServ;
    totalUf += uf;
    totalClp += clp;
    totalUsd += usd;

    const bucket = byEstado[lote.estado];
    if (bucket) {
      bucket.count += 1;
      bucket.m2 += supTotal;
      bucket.uf += uf;
      bucket.clp += clp;
      bucket.usd += usd;
    }

    lines.push(
      [
        lote.numero_lote,
        lote.rol_sii,
        lote.estado,
        formatCsvNumber(supUtil, 2),
        formatCsvNumber(supServ, 2),
        formatCsvNumber(supTotal, 2),
        formatCsvNumber(uf, 2),
        formatCsvNumber(clp, 0),
        formatCsvNumber(usd, 0),
        formatCsvNumber(ufM2, 4),
        lote.orientacion,
        lote.topografia,
        formatCsvNumber(Number(lote.pendiente_pct ?? 0), 1),
        lote.estado === 'Reservado' && lote.fecha_reserva ? lote.fecha_reserva : '',
      ]
        .map(escapeCsvCell)
        .join(';')
    );
  }

  // Separador y Resumen Financiero Proyectado al 100%
  lines.push('');
  lines.push(
    [
      `RESUMEN FINANCIERO Y PROYECCIÓN (${brandName})`,
      `UF día: ${formatCsvNumber(activeUf, 2)}`,
      `Dólar día: ${formatCsvNumber(activeDolar, 2)}`,
      `Fecha exportación: ${new Date().toLocaleDateString('es-CL')}`,
    ]
      .map(escapeCsvCell)
      .join(';')
  );
  lines.push(
    [
      'Concepto',
      'Cantidad Lotes',
      'Avance / Participación (%)',
      'Superficie Útil (m²)',
      'Superficie Servidumbre (m²)',
      'Superficie Total (m²)',
      'Monto UF',
      'Monto CLP',
      'Monto USD',
      'Hectáreas Totales',
    ]
      .map(escapeCsvCell)
      .join(';')
  );

  const pct = (part: number, whole: number) =>
    whole > 0 ? roundTo2Decimals((part / whole) * 100) : 0;

  lines.push(
    [
      'Venta Total Proyectada (100% vendido)',
      sorted.length,
      formatCsvNumber(100, 1),
      formatCsvNumber(totalUtil, 2),
      formatCsvNumber(totalServ, 2),
      formatCsvNumber(totalM2, 2),
      formatCsvNumber(totalUf, 2),
      formatCsvNumber(totalClp, 0),
      formatCsvNumber(totalUsd, 0),
      formatCsvNumber(totalM2 / 10000, 2),
    ]
      .map(escapeCsvCell)
      .join(';')
  );

  lines.push(
    [
      'Stock Disponible (Por vender)',
      byEstado.Disponible.count,
      formatCsvNumber(pct(byEstado.Disponible.uf, totalUf), 1),
      '',
      '',
      formatCsvNumber(byEstado.Disponible.m2, 2),
      formatCsvNumber(byEstado.Disponible.uf, 2),
      formatCsvNumber(byEstado.Disponible.clp, 0),
      formatCsvNumber(byEstado.Disponible.usd, 0),
      formatCsvNumber(byEstado.Disponible.m2 / 10000, 2),
    ]
      .map(escapeCsvCell)
      .join(';')
  );

  lines.push(
    [
      'Stock Reservado (Comprometido)',
      byEstado.Reservado.count,
      formatCsvNumber(pct(byEstado.Reservado.uf, totalUf), 1),
      '',
      '',
      formatCsvNumber(byEstado.Reservado.m2, 2),
      formatCsvNumber(byEstado.Reservado.uf, 2),
      formatCsvNumber(byEstado.Reservado.clp, 0),
      formatCsvNumber(byEstado.Reservado.usd, 0),
      formatCsvNumber(byEstado.Reservado.m2 / 10000, 2),
    ]
      .map(escapeCsvCell)
      .join(';')
  );

  lines.push(
    [
      'Ventas Cerradas (Vendidas)',
      byEstado.Vendido.count,
      formatCsvNumber(pct(byEstado.Vendido.uf, totalUf), 1),
      '',
      '',
      formatCsvNumber(byEstado.Vendido.m2, 2),
      formatCsvNumber(byEstado.Vendido.uf, 2),
      formatCsvNumber(byEstado.Vendido.clp, 0),
      formatCsvNumber(byEstado.Vendido.usd, 0),
      formatCsvNumber(byEstado.Vendido.m2 / 10000, 2),
    ]
      .map(escapeCsvCell)
      .join(';')
  );

  const csvContent = '\uFEFF' + lines.join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const dateSlug = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = `Amuley_Inventario_Proyeccion_${dateSlug}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
