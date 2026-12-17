import {
  area,
  buffer,
  featureCollection,
  length,
  polygon,
  polygonToLine,
  union,
} from '@turf/turf';
import type { Feature, MultiPolygon, Polygon } from 'geojson';
import type { GeoJsonPolygonGeometry, ParcelaFeature } from '../types/parcela';
import { parseSurfaceDecimal, roundTo2Decimals } from './formatters';

export interface ParcelMetrics {
  superficie_m2: number;
  perimetro_metros: number;
  vertexCount: number;
}

function closeRing(coords: number[][]): number[][] {
  if (coords.length < 3) return coords.map(([lng, lat]) => [lng, lat]);
  const cleaned = coords.map(([lng, lat]) => [
    Number(lng.toFixed(7)),
    Number(lat.toFixed(7)),
  ]);
  const first = cleaned[0];
  const last = cleaned[cleaned.length - 1];
  if (first[0] !== last[0] || first[1] !== last[1]) {
    cleaned.push([first[0], first[1]]);
  }
  return cleaned;
}

function stripClosingPoint(ring: number[][]): number[][] {
  if (ring.length <= 1) return ring.map(([lng, lat]) => [lng, lat]);
  const first = ring[0];
  const last = ring[ring.length - 1];
  const open =
    first[0] === last[0] && first[1] === last[1] ? ring.slice(0, -1) : ring.slice();
  return open.map(([lng, lat]) => [Number(lng), Number(lat)]);
}

export function getPrimaryRingOpenCoords(geometry: GeoJsonPolygonGeometry): number[][] {
  if (geometry.type === 'Polygon') {
    const outer = (geometry.coordinates as number[][][])[0] || [];
    return stripClosingPoint(outer);
  }
  const firstPoly = (geometry.coordinates as number[][][][])[0] || [];
  const outer = firstPoly[0] || [];
  return stripClosingPoint(outer);
}

export function withPrimaryRingCoords(
  feature: ParcelaFeature,
  openCoords: number[][]
): ParcelaFeature {
  const closedOuter = closeRing(openCoords);
  let nextGeometry: GeoJsonPolygonGeometry;

  if (feature.geometry.type === 'Polygon') {
    const existing = feature.geometry.coordinates as number[][][];
    nextGeometry = {
      type: 'Polygon',
      coordinates: [closedOuter, ...existing.slice(1)],
    };
  } else {
    const existing = feature.geometry.coordinates as number[][][][];
    const firstPoly = existing[0] || [];
    nextGeometry = {
      type: 'Polygon',
      coordinates: [closedOuter, ...firstPoly.slice(1)],
    };
  }

  const draft: ParcelaFeature = {
    type: 'Feature',
    properties: { ...feature.properties },
    geometry: nextGeometry,
  };
  const metrics = measureFeatureMetrics(draft);
  const parsedServ = parseSurfaceDecimal(draft.properties?.superficie_servidumbre_m2 ?? 0);
  const servidumbre = Number.isFinite(parsedServ) && parsedServ >= 0 ? roundTo2Decimals(parsedServ) : 0;
  const util = Math.max(0, roundTo2Decimals(metrics.superficie_m2 - servidumbre));
  return {
    ...draft,
    properties: {
      ...draft.properties,
      superficie_m2: metrics.superficie_m2,
      superficie_servidumbre_m2: servidumbre,
      superficie_util_m2: util,
      perimetro_metros: metrics.perimetro_metros,
    },
  };
}

export function measureFeatureMetrics(feature: ParcelaFeature): ParcelMetrics {
  const turfFeat = feature as unknown as Feature<Polygon | MultiPolygon>;
  const rawArea = area(turfFeat);
  const superficie_m2 = Number.isFinite(rawArea) ? Math.max(0.01, roundTo2Decimals(rawArea)) : 0;

  let perimetro_metros = 0;
  let vertexCount = 0;
  try {
    if (feature.geometry.type === 'Polygon') {
      const outline = polygonToLine(turfFeat);
      const rawLen = length(outline, { units: 'meters' });
      perimetro_metros = Number.isFinite(rawLen) ? Math.round(rawLen * 10) / 10 : 0;
      vertexCount = getPrimaryRingOpenCoords(feature.geometry).length;
    } else if (feature.geometry.type === 'MultiPolygon') {
      const polys = feature.geometry.coordinates as number[][][][];
      let totalLen = 0;
      for (const polyCoords of polys) {
        if (!polyCoords.length) continue;
        const singlePoly = polygon(polyCoords.map(closeRing));
        const outline = polygonToLine(singlePoly);
        const partLen = length(outline, { units: 'meters' });
        if (Number.isFinite(partLen)) totalLen += partLen;
        vertexCount += stripClosingPoint(polyCoords[0] || []).length;
      }
      perimetro_metros = Math.round(totalLen * 10) / 10;
    }
  } catch {
    perimetro_metros = 0;
  }

  return { superficie_m2, perimetro_metros, vertexCount };
}

export function createNewParcelFeature(
  latLngPoints: Array<[number, number]>,
  numeroLote: string
): ParcelaFeature {
  if (latLngPoints.length < 3) {
    throw new Error('Un polígono necesita al menos 3 vértices.');
  }
  const lngLatRing = closeRing(latLngPoints.map(([lat, lng]) => [lng, lat]));
  const feat: ParcelaFeature = {
    type: 'Feature',
    properties: {
      numero_lote: numeroLote.trim(),
    },
    geometry: {
      type: 'Polygon',
      coordinates: [lngLatRing],
    },
  };
  const metrics = measureFeatureMetrics(feat);
  feat.properties.superficie_m2 = metrics.superficie_m2;
  feat.properties.superficie_servidumbre_m2 = 0;
  feat.properties.superficie_util_m2 = metrics.superficie_m2;
  feat.properties.perimetro_metros = metrics.perimetro_metros;
  return feat;
}

function toTurfPolyOrMulti(feature: ParcelaFeature): Feature<Polygon | MultiPolygon> {
  if (feature.geometry.type === 'Polygon') {
    const rings = (feature.geometry.coordinates as number[][][]).map(closeRing);
    return polygon(rings);
  }
  return {
    type: 'Feature',
    properties: {},
    geometry: {
      type: 'MultiPolygon',
      coordinates: (feature.geometry.coordinates as number[][][][]).map((polyRings) =>
        polyRings.map(closeRing)
      ),
    },
  };
}

function snapVerticesBetweenPolygons(
  polyA: Feature<Polygon | MultiPolygon>,
  polyB: Feature<Polygon | MultiPolygon>,
  toleranceDeg = 0.000012 // ~1.2 meters tolerance for small CAD sliver gaps
): Feature<Polygon | MultiPolygon> {
  if (polyA.geometry.type !== 'Polygon' || polyB.geometry.type !== 'Polygon') {
    return polyB;
  }
  const coordsA = polyA.geometry.coordinates[0] || [];
  const nextRingsB = polyB.geometry.coordinates.map((ring) =>
    ring.map(([bx, by]) => {
      let best: [number, number] | null = null;
      let bestDist = toleranceDeg;
      for (const [ax, ay] of coordsA) {
        const d = Math.hypot(ax - bx, ay - by);
        if (d <= bestDist) {
          bestDist = d;
          best = [ax, ay];
        }
      }
      return best ?? [bx, by];
    })
  );
  return polygon(nextRingsB.map(closeRing));
}

export function mergeTwoParcelFeatures(
  featureA: ParcelaFeature,
  featureB: ParcelaFeature,
  targetNumeroLote: string
): ParcelaFeature {
  const turfA = toTurfPolyOrMulti(featureA);
  const turfB = toTurfPolyOrMulti(featureB);

  let merged = union(featureCollection([turfA, turfB]));

  // If touching CAD faces had a tiny sliver gap producing MultiPolygon, snap close vertices & retry
  if (merged && merged.geometry.type === 'MultiPolygon') {
    const snappedB = snapVerticesBetweenPolygons(turfA, turfB);
    const retrySnap = union(featureCollection([turfA, snappedB]));
    if (retrySnap && retrySnap.geometry.type === 'Polygon') {
      merged = retrySnap;
    } else {
      // Final tiny micro-bridge fallback (~0.35m) to close sub-meter edge gap
      const bufA = buffer(turfA, 0.00035, { units: 'kilometers' });
      const bufB = buffer(turfB, 0.00035, { units: 'kilometers' });
      if (bufA && bufB) {
        const unitedBuf = union(featureCollection([bufA, bufB]));
        if (unitedBuf) {
          const shrunk = buffer(unitedBuf, -0.00035, { units: 'kilometers' });
          if (shrunk && shrunk.geometry.type === 'Polygon') {
            merged = shrunk;
          }
        }
      }
    }
  }

  if (!merged) {
    throw new Error('No se pudieron unir los polígonos seleccionados con turf.union().');
  }

  if (merged.geometry.type === 'MultiPolygon') {
    throw new Error(
      'Los 2 polígonos no son adyacentes o están separados por más de 1 metro. Acerca sus vértices o elige dos parcelas colindantes.'
    );
  }

  const servA = parseSurfaceDecimal(featureA.properties?.superficie_servidumbre_m2 ?? 0);
  const servB = parseSurfaceDecimal(featureB.properties?.superficie_servidumbre_m2 ?? 0);
  const combinedServidumbre = roundTo2Decimals(
    (Number.isFinite(servA) && servA > 0 ? servA : 0) +
      (Number.isFinite(servB) && servB > 0 ? servB : 0)
  );

  const out: ParcelaFeature = {
    type: 'Feature',
    properties: {
      ...featureA.properties,
      numero_lote: targetNumeroLote.trim(),
    },
    geometry: {
      type: 'Polygon',
      coordinates: merged.geometry.coordinates.map(closeRing),
    },
  };
  const metrics = measureFeatureMetrics(out);
  out.properties.superficie_m2 = metrics.superficie_m2;
  out.properties.superficie_servidumbre_m2 = combinedServidumbre;
  out.properties.superficie_util_m2 = Math.max(
    0,
    roundTo2Decimals(metrics.superficie_m2 - combinedServidumbre)
  );
  out.properties.perimetro_metros = metrics.perimetro_metros;
  return out;
}

export function suggestNextLotNumber(features: ParcelaFeature[]): string {
  const existing = new Set(
    features.map((f) => String(f.properties?.numero_lote ?? '').trim())
  );
  let maxNum = 0;
  for (const val of existing) {
    if (/^\d+$/.test(val)) {
      maxNum = Math.max(maxNum, Number(val));
    }
  }
  let candidate = maxNum + 1;
  while (existing.has(String(candidate))) {
    candidate += 1;
  }
  return String(candidate);
}

/**
 * Agrupa polígonos que comparten el mismo `numero_lote` (ej. parcela dividida
 * por servidumbre o camino) en una única Feature GeoJSON de tipo MultiPolygon,
 * sumando sus superficies y perímetros para mantener una única ficha en D1.
 */
export function unifyFeaturesByLotNumber(features: ParcelaFeature[]): ParcelaFeature[] {
  interface LotGroup {
    numeroLote: string;
    polygons: number[][][][];
    servidumbreSum: number;
    baseProperties: Record<string, unknown>;
  }

  const groups = new Map<string, LotGroup>();

  for (let i = 0; i < features.length; i++) {
    const feat = features[i];
    if (
      !feat ||
      feat.type !== 'Feature' ||
      !feat.geometry ||
      (feat.geometry.type !== 'Polygon' && feat.geometry.type !== 'MultiPolygon')
    ) {
      continue;
    }

    const rawNum = String(feat.properties?.numero_lote ?? '').trim() || String(i + 1);
    const key = rawNum.toLowerCase();

    const parsedServ = parseSurfaceDecimal(feat.properties?.superficie_servidumbre_m2 ?? 0);
    const partServ = Number.isFinite(parsedServ) && parsedServ >= 0 ? roundTo2Decimals(parsedServ) : 0;

    const polyParts: number[][][][] =
      feat.geometry.type === 'Polygon'
        ? [(feat.geometry.coordinates as number[][][]).map(closeRing)]
        : (feat.geometry.coordinates as number[][][][]).map((rings) => rings.map(closeRing));

    const existing = groups.get(key);
    if (!existing) {
      groups.set(key, {
        numeroLote: rawNum,
        polygons: [...polyParts],
        servidumbreSum: partServ,
        baseProperties: { ...(feat.properties || {}) },
      });
    } else {
      existing.polygons.push(...polyParts);
      existing.servidumbreSum = roundTo2Decimals(existing.servidumbreSum + partServ);
    }
  }

  const unified: ParcelaFeature[] = [];
  for (const group of groups.values()) {
    if (group.polygons.length === 0) continue;

    const geometry: GeoJsonPolygonGeometry =
      group.polygons.length === 1
        ? { type: 'Polygon', coordinates: group.polygons[0] }
        : { type: 'MultiPolygon', coordinates: group.polygons };

    const draft: ParcelaFeature = {
      type: 'Feature',
      properties: {
        ...group.baseProperties,
        numero_lote: group.numeroLote,
      },
      geometry,
    };

    const metrics = measureFeatureMetrics(draft);
    const serv = Math.max(0, roundTo2Decimals(group.servidumbreSum));
    const util = Math.max(0, roundTo2Decimals(metrics.superficie_m2 - serv));

    unified.push({
      type: 'Feature',
      properties: {
        ...draft.properties,
        numero_lote: group.numeroLote,
        superficie_m2: metrics.superficie_m2,
        superficie_servidumbre_m2: serv,
        superficie_util_m2: util,
        perimetro_metros: metrics.perimetro_metros,
      },
      geometry,
    });
  }

  return unified;
}
