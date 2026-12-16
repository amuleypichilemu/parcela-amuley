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
    minimumFractionDigits: value % 1 === 0 ? 0 : 1,
    maximumFractionDigits: 1,
  }).format(value)} UF`;
}

export function formatSquareMeters(value: number): string {
  return `${new Intl.NumberFormat('es-CL').format(Math.round(value))} m²`;
}

export function getEstadoColors(estado: EstadoLote): {
  fill: string;
  stroke: string;
  textClass: string;
  dotColor: string;
} {
  switch (estado) {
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
    return Math.round(Math.max(0, area));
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
    return Math.round(total);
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
