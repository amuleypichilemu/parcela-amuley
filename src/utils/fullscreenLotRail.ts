import { bbox as turfBbox } from '@turf/turf';
import type { EstadoLote, LoteRecord, ParcelaFeature, ParcelaFeatureCollection } from '../types/parcela';
import { normalizeEstadoLote, normalizeNumeroLote } from './formatters';

export function sortLotesNumerically(lotes: readonly LoteRecord[]): LoteRecord[] {
  return [...lotes].sort((a, b) =>
    a.numero_lote.localeCompare(b.numero_lote, 'es', { numeric: true })
  );
}

export function getLotStatusDotColor(estado: EstadoLote | string | null | undefined): string {
  switch (normalizeEstadoLote(estado)) {
    case 'Disponible':
      return '#22C55E';
    case 'Reservado':
      return '#EAB308';
    case 'Vendido':
      return '#EF4444';
  }
}

export const MAPLIBRE_SATELLITE_SOURCE_CONFIG = {
  type: 'raster' as const,
  tiles: [
    'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
  ],
  tileSize: 256,
  maxzoom: 17,
  attribution: 'Imágenes © Esri, Maxar',
};

export const MAPLIBRE_3D_CAMERA_CONFIG = {
  pitch: 52,
  maxPitch: 52,
  bearing: -25,
} as const;

export const MAPLIBRE_PARCEL_FOCUS_FIT_OPTIONS = {
  padding: 110,
  maxZoom: 16.6,
  duration: 850,
} as const;

export interface SelectedLoteCameraTarget {
  bounds: [[number, number], [number, number]];
  center: [number, number];
}

export function findParcelaFeatureByNumber(
  geojson: ParcelaFeatureCollection | null,
  numeroLote: string | null | undefined
): ParcelaFeature | null {
  if (!geojson || !numeroLote) return null;
  const targetTrimmed = String(numeroLote).trim();
  const targetNormalized = normalizeNumeroLote(targetTrimmed);

  for (const feature of geojson.features) {
    const rawNum = String(feature.properties?.numero_lote ?? '').trim();
    if (!rawNum) continue;
    if (rawNum === targetTrimmed || normalizeNumeroLote(rawNum) === targetNormalized) {
      return feature;
    }
  }
  return null;
}

export function computeSelectedLoteCameraTarget(
  geojson: ParcelaFeatureCollection | null,
  numeroLote: string | null | undefined
): SelectedLoteCameraTarget | null {
  const feature = findParcelaFeatureByNumber(geojson, numeroLote);
  if (!feature) return null;

  try {
    const [minLng, minLat, maxLng, maxLat] = turfBbox(feature as unknown as GeoJSON.Feature);
    if (
      !Number.isFinite(minLng) ||
      !Number.isFinite(minLat) ||
      !Number.isFinite(maxLng) ||
      !Number.isFinite(maxLat)
    ) {
      return null;
    }
    return {
      bounds: [
        [minLng, minLat],
        [maxLng, maxLat],
      ],
      center: [(minLng + maxLng) / 2, (minLat + maxLat) / 2],
    };
  } catch {
    return null;
  }
}

export interface PolygonSelectionStyle {
  isSelected: boolean;
  isDimmed: boolean;
  fillOpacity: number;
  lineWidth: number;
  lineOpacity: number;
  strokeColor: string;
}

export function getPolygonSelectionStyle(
  isSelected: boolean,
  hasSelection: boolean,
  baseStrokeColor: string
): PolygonSelectionStyle {
  if (isSelected) {
    return {
      isSelected: true,
      isDimmed: false,
      fillOpacity: 0.62,
      lineWidth: 4,
      lineOpacity: 1,
      strokeColor: '#34D399',
    };
  }
  if (hasSelection) {
    return {
      isSelected: false,
      isDimmed: true,
      fillOpacity: 0.18,
      lineWidth: 1.5,
      lineOpacity: 0.48,
      strokeColor: baseStrokeColor,
    };
  }
  return {
    isSelected: false,
    isDimmed: false,
    fillOpacity: 0.36,
    lineWidth: 2,
    lineOpacity: 0.92,
    strokeColor: baseStrokeColor,
  };
}
