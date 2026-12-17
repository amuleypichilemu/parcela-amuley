import type { EstadoLote, ParcelaFeature } from '../types/parcela';

export function formatCLP(value: number): string {
  return new Intl.NumberFormat('es-CL', {
    style: 'currency',
    currency: 'CLP',
    maximumFractionDigits: 0,
  }).format(value);
}

export function formatUF(value: number): string {
  return `${new Intl.NumberFormat('es-CL', {
    minimumFractionDigits: value % 1 === 0 ? 0 : (Math.round(value * 10) / 10 === value ? 1 : 2),
    maximumFractionDigits: 2,
  }).format(value)} UF`;
}

export function formatUSD(valueUSD: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(valueUSD);
}

export const DEFAULT_UF_RATE = 39850;
export const DEFAULT_DOLAR_RATE = 965;

export function formatIndicatorDate(fechaRaw?: string | null): string {
  if (!fechaRaw) return '';
  const trimmed = String(fechaRaw).trim();
  const ymdMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})(?:$|T00:00:00)/);
  if (ymdMatch) {
    return `${ymdMatch[3]}/${ymdMatch[2]}/${ymdMatch[1]}`;
  }
  const ts = Date.parse(trimmed);
  if (!Number.isFinite(ts)) return '';
  try {
    return new Intl.DateTimeFormat('es-CL', {
      timeZone: 'America/Santiago',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    }).format(new Date(ts));
  } catch {
    return new Date(ts).toLocaleDateString('es-CL');
  }
}

export function calculateConvertedPrices(
  inputVal: number,
  mode: 'uf' | 'clp',
  ufRate: number,
  dolarRate: number
): { precio_uf: number; precio_clp: number; precio_usd: number } {
  const uf = Number.isFinite(ufRate) && ufRate > 0 ? ufRate : DEFAULT_UF_RATE;
  const dolar = Number.isFinite(dolarRate) && dolarRate > 0 ? dolarRate : DEFAULT_DOLAR_RATE;
  const val = Number.isFinite(inputVal) && inputVal > 0 ? inputVal : 0;

  if (mode === 'clp') {
    const clp = Math.round(val);
    const calculatedUf = Math.round((clp / uf) * 100) / 100;
    const usd = Math.round(clp / dolar);
    return { precio_uf: calculatedUf, precio_clp: clp, precio_usd: usd };
  } else {
    const ufs = Math.round((val + Number.EPSILON) * 100) / 100;
    const clp = Math.round(ufs * uf);
    const usd = Math.round(clp / dolar);
    return { precio_uf: ufs, precio_clp: clp, precio_usd: usd };
  }
}

export function roundTo2Decimals(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function parseSurfaceDecimal(raw: unknown): number {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? roundTo2Decimals(raw) : NaN;
  }
  if (typeof raw !== 'string') return NaN;
  let cleaned = raw.trim().replace(/\s+/g, '');
  if (!cleaned) return NaN;

  // Handle thousands separators if both dot and comma are present (e.g. "5.000,25" or "5,000.25")
  const hasComma = cleaned.includes(',');
  const hasDot = cleaned.includes('.');
  if (hasComma && hasDot) {
    if (cleaned.lastIndexOf(',') > cleaned.lastIndexOf('.')) {
      cleaned = cleaned.replace(/\./g, '').replace(/,/g, '.');
    } else {
      cleaned = cleaned.replace(/,/g, '');
    }
  } else if (hasComma) {
    cleaned = cleaned.replace(/,/g, '.');
  }

  const parsed = parseFloat(cleaned);
  return Number.isFinite(parsed) ? roundTo2Decimals(parsed) : NaN;
}

export function formatDecimalForInput(value: number): string {
  if (!Number.isFinite(value)) return '';
  return String(roundTo2Decimals(value)).replace('.', ',');
}

export function formatSurfaceNumber(value: number): string {
  const num = Number.isFinite(value) ? roundTo2Decimals(value) : 0;
  return num.toLocaleString('es-CL', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
}

export function formatSquareMeters(value: number): string {
  return `${formatSurfaceNumber(value)} m²`;
}

export function normalizeEstadoLote(raw: unknown): EstadoLote {
  const s = String(raw ?? '').trim().toLowerCase();
  if (s.startsWith('reserv')) return 'Reservado';
  if (s.startsWith('vend')) return 'Vendido';
  return 'Disponible';
}

export function normalizeNumeroLote(raw: unknown): string {
  const stripped = String(raw ?? '')
    .replace(/^(?:lote|lotes|parcela|parcelas|hijuela|sitio|unidad|nro\.?|n[°ºo.]?|#)\s*/i, '')
    .trim();
  if (!stripped) return '';
  if (/^0+\d+$/.test(stripped)) {
    return String(parseInt(stripped, 10));
  }
  return stripped.slice(0, 32);
}

export function getEstadoColors(estado: EstadoLote | string | null | undefined): {
  fill: string;
  stroke: string;
  textClass: string;
  dotColor: string;
} {
  switch (normalizeEstadoLote(estado)) {
    case 'Disponible':
      return {
        fill: '#16A34A',
        stroke: '#14532D',
        textClass: 'text-emerald-800',
        dotColor: '#16A34A',
      };
    case 'Reservado':
      return {
        fill: '#D97706',
        stroke: '#92400E',
        textClass: 'text-amber-800',
        dotColor: '#D97706',
      };
    case 'Vendido':
      return {
        fill: '#DC2626',
        stroke: '#991B1B',
        textClass: 'text-red-800',
        dotColor: '#DC2626',
      };
    default:
      return {
        fill: '#16A34A',
        stroke: '#14532D',
        textClass: 'text-emerald-800',
        dotColor: '#16A34A',
      };
  }
}

/**
 * Calculates approximate geodesic area in m² for a GeoJSON Polygon/MultiPolygon ring.
 */
export function computeGeoJsonAreaM2(feature?: ParcelaFeature): number | null {
  if (!feature?.geometry) return null;
  const EARTH_RADIUS = 6378137;

  const ringArea = (coords: number[][]): number => {
    if (coords.length < 3) return 0;
    let total = 0;
    for (let i = 0; i < coords.length - 1; i++) {
      const [lon1, lat1] = coords[i];
      const [lon2, lat2] = coords[i + 1];
      const radLon1 = (lon1 * Math.PI) / 180;
      const radLon2 = (lon2 * Math.PI) / 180;
      const radLat1 = (lat1 * Math.PI) / 180;
      const radLat2 = (lat2 * Math.PI) / 180;
      total += (radLon2 - radLon1) * (2 + Math.sin(radLat1) + Math.sin(radLat2));
    }
    return Math.abs((total * EARTH_RADIUS * EARTH_RADIUS) / 2);
  };

  if (feature.geometry.type === 'Polygon') {
    const rings = feature.geometry.coordinates as number[][][];
    if (!rings.length) return null;
    let area = ringArea(rings[0]);
    for (let i = 1; i < rings.length; i++) {
      area -= ringArea(rings[i]);
    }
    return roundTo2Decimals(Math.max(0, area));
  }

  if (feature.geometry.type === 'MultiPolygon') {
    const polys = feature.geometry.coordinates as number[][][][];
    let total = 0;
    for (const rings of polys) {
      if (!rings.length) continue;
      let area = ringArea(rings[0]);
      for (let i = 1; i < rings.length; i++) {
        area -= ringArea(rings[i]);
      }
      total += Math.max(0, area);
    }
    return roundTo2Decimals(total);
  }

  return null;
}

export function computeFeatureCentroid(feature?: ParcelaFeature): [number, number] | null {
  if (!feature?.geometry) return null;
  let ring: number[][] = [];
  if (feature.geometry.type === 'Polygon') {
    const coords = feature.geometry.coordinates as number[][][];
    ring = coords[0] ?? [];
  } else if (feature.geometry.type === 'MultiPolygon') {
    const coords = feature.geometry.coordinates as number[][][][];
    ring = coords[0]?.[0] ?? [];
  }
  if (ring.length === 0) return null;
  const pts = ring.length > 1 ? ring.slice(0, -1) : ring;
  const sum = pts.reduce(
    (acc, [lng, lat]) => [acc[0] + lat, acc[1] + lng],
    [0, 0]
  );
  return [sum[0] / pts.length, sum[1] / pts.length];
}
