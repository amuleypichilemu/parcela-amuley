import DxfParser, { type IDxf } from 'dxf-parser';
import proj4 from 'proj4';
import { area, booleanPointInPolygon, length, point, polygon, polygonToLine } from '@turf/turf';
import type { ParcelaFeature, ParcelaFeatureCollection } from '../types/parcela';

const EPSG_32719 = 'EPSG:32719';
const EPSG_4326 = 'EPSG:4326';

// UTM Zone 19S Chile (WGS84) -> Geographic WGS84 Lat/Lng
proj4.defs(EPSG_32719, '+proj=utm +zone=19 +south +datum=WGS84 +units=m +no_defs');

export interface DxfLayerSummary {
  name: string;
  closedPolygonCount: number;
  textCount: number;
}

export interface CadParsedLotRow {
  tempId: string;
  numero_lote: string;
  rawText: string;
  matchedText: boolean;
  superficie_m2: number;
  perimetro_metros: number;
  layer: string;
  coordinates: number[][][];
}

export interface DxfParseOverview {
  dxf: IDxf;
  layers: DxfLayerSummary[];
  defaultPolygonLayer: string;
  defaultTextLayer: string;
}

interface RawPoint2D {
  x: number;
  y: number;
}

interface AnyDxfEntity {
  type?: string;
  layer?: string;
  shape?: boolean;
  vertices?: RawPoint2D[];
  text?: string;
  position?: RawPoint2D;
  startPoint?: RawPoint2D;
  endPoint?: RawPoint2D;
  halign?: number;
  valign?: number;
}

export function cleanCadText(raw: string): string {
  if (!raw) return '';
  let text = String(raw);
  // Remove AutoCAD MTEXT formatting codes like \fArial|b0|i0; \H1.5x; \A1; \C2;
  text = text.replace(/\\[A-Za-z][^;]*;/g, '');
  text = text.replace(/\\P/gi, ' ');
  text = text.replace(/\\~/g, ' ');
  text = text.replace(/[{}]/g, '');
  text = text.replace(/%%[dDcCpP]/g, '');
  return text.replace(/\s+/g, ' ').trim();
}

export function extractLotNumberFromCadText(cleanText: string): string {
  if (!cleanText) return '';
  const stripped = cleanText
    .replace(/^(parcela|lote|sitio|hijuela|n[°ºo]?|#)\s*/i, '')
    .trim();
  return stripped || cleanText;
}

function isClosedPolyline(entity: AnyDxfEntity): boolean {
  if (entity.type !== 'LWPOLYLINE' && entity.type !== 'POLYLINE') return false;
  const verts = entity.vertices;
  if (!Array.isArray(verts) || verts.length < 3) return false;
  if (entity.shape === true) return true;
  const first = verts[0];
  const last = verts[verts.length - 1];
  if (!first || !last) return false;
  const dist = Math.hypot(Number(last.x) - Number(first.x), Number(last.y) - Number(first.y));
  return Number.isFinite(dist) && dist < 0.5;
}

function getTextCoordinates(entity: AnyDxfEntity): RawPoint2D | null {
  if (entity.type === 'MTEXT') {
    if (
      entity.position &&
      Number.isFinite(entity.position.x) &&
      Number.isFinite(entity.position.y)
    ) {
      return entity.position;
    }
    return null;
  }
  if (entity.type === 'TEXT') {
    const usesAlignmentPoint =
      Boolean(entity.halign || entity.valign) &&
      entity.endPoint &&
      Number.isFinite(entity.endPoint.x) &&
      Number.isFinite(entity.endPoint.y) &&
      (entity.endPoint.x !== 0 || entity.endPoint.y !== 0);
    const pt = usesAlignmentPoint ? entity.endPoint : entity.startPoint;
    if (pt && Number.isFinite(pt.x) && Number.isFinite(pt.y)) {
      return pt;
    }
  }
  return null;
}

function projectUtm19sToWgs84(x: number, y: number): [number, number] {
  const [lng, lat] = proj4(EPSG_32719, EPSG_4326, [x, y]);
  return [Number(lng.toFixed(7)), Number(lat.toFixed(7))];
}

export function parseDxfFileContent(dxfText: string): DxfParseOverview {
  const parser = new DxfParser();
  const dxf = parser.parseSync(dxfText);
  if (!dxf || !Array.isArray(dxf.entities)) {
    throw new Error('No se pudieron leer entidades geométricas desde el archivo .DXF.');
  }

  const layerMap = new Map<string, DxfLayerSummary>();
  const ensureLayer = (name: string): DxfLayerSummary => {
    const key = name || '0';
    let item = layerMap.get(key);
    if (!item) {
      item = { name: key, closedPolygonCount: 0, textCount: 0 };
      layerMap.set(key, item);
    }
    return item;
  };

  if (dxf.tables?.layer?.layers) {
    for (const layerName of Object.keys(dxf.tables.layer.layers)) {
      ensureLayer(layerName);
    }
  }

  for (const rawEntity of dxf.entities) {
    const entity = rawEntity as unknown as AnyDxfEntity;
    const summary = ensureLayer(entity.layer || '0');
    if (isClosedPolyline(entity)) {
      summary.closedPolygonCount += 1;
    } else if (
      (entity.type === 'TEXT' || entity.type === 'MTEXT') &&
      cleanCadText(entity.text || '').length > 0 &&
      getTextCoordinates(entity) !== null
    ) {
      summary.textCount += 1;
    }
  }

  const layers = Array.from(layerMap.values()).sort((a, b) => a.name.localeCompare(b.name));
  const polyLayers = layers.filter((l) => l.closedPolygonCount > 0);
  const textLayers = layers.filter((l) => l.textCount > 0);

  const preferredPoly =
    polyLayers.find((l) => /parcela|lote|poligono|deslinde|predio/i.test(l.name)) ||
    polyLayers[0] ||
    layers[0];

  const preferredText =
    textLayers.find((l) => /lote|numero|nro|texto|etiqueta|parcela/i.test(l.name)) ||
    textLayers[0] ||
    layers[0];

  return {
    dxf,
    layers,
    defaultPolygonLayer: preferredPoly?.name ?? '0',
    defaultTextLayer: preferredText?.name ?? '0',
  };
}

export function extractCadParcelsFromDxf(
  dxf: IDxf,
  polygonLayer: string,
  textLayer: string
): CadParsedLotRow[] {
  const entities = (dxf.entities || []) as unknown as AnyDxfEntity[];

  const projectedTexts = entities
    .filter((e) => (e.layer || '0') === textLayer && (e.type === 'TEXT' || e.type === 'MTEXT'))
    .map((e) => {
      const cleaned = cleanCadText(e.text || '');
      const coords = getTextCoordinates(e);
      if (!cleaned || !coords) return null;
      const [lng, lat] = projectUtm19sToWgs84(coords.x, coords.y);
      return {
        rawText: cleaned,
        lotCandidate: extractLotNumberFromCadText(cleaned),
        pt: point([lng, lat]),
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  const closedPolys = entities.filter(
    (e) => (e.layer || '0') === polygonLayer && isClosedPolyline(e)
  );

  const rows: CadParsedLotRow[] = [];

  for (let idx = 0; idx < closedPolys.length; idx++) {
    const polyEntity = closedPolys[idx];
    const ring: number[][] = [];

    for (const v of polyEntity.vertices || []) {
      if (!Number.isFinite(v.x) || !Number.isFinite(v.y)) continue;
      const [lng, lat] = projectUtm19sToWgs84(v.x, v.y);
      const prev = ring[ring.length - 1];
      if (!prev || prev[0] !== lng || prev[1] !== lat) {
        ring.push([lng, lat]);
      }
    }

    if (ring.length < 3) continue;
    const first = ring[0];
    const last = ring[ring.length - 1];
    if (first[0] !== last[0] || first[1] !== last[1]) {
      ring.push([first[0], first[1]]);
    }
    if (ring.length < 4) continue;

    const turfPoly = polygon([ring]);
    const areaM2 = Math.round(area(turfPoly));
    if (!Number.isFinite(areaM2) || areaM2 <= 0) continue;

    const perimeterM = Math.round(length(polygonToLine(turfPoly), { units: 'meters' }) * 10) / 10;

    // Cross polygon against all text entities inside
    const insideTexts = projectedTexts.filter((t) => booleanPointInPolygon(t.pt, turfPoly));

    // Prefer labels that do not look like area/dimension annotations (e.g., "5.000 m2")
    const bestText =
      insideTexts.find((t) => !/(m2|m²|ha\b|has\b)/i.test(t.rawText)) || insideTexts[0] || null;

    const numeroLote = bestText ? bestText.lotCandidate : `SIN-${rows.length + 1}`;

    rows.push({
      tempId: `cad_${idx}`,
      numero_lote: numeroLote,
      rawText: bestText?.rawText ?? '',
      matchedText: Boolean(bestText),
      superficie_m2: areaM2,
      perimetro_metros: perimeterM,
      layer: polygonLayer,
      coordinates: [ring],
    });
  }

  // Sort numerically when possible
  rows.sort((a, b) => {
    const na = Number(a.numero_lote);
    const nb = Number(b.numero_lote);
    if (Number.isFinite(na) && Number.isFinite(nb)) return na - nb;
    return a.numero_lote.localeCompare(b.numero_lote, 'es', { numeric: true });
  });

  return rows;
}

export function buildGeoJsonFromCadRows(rows: CadParsedLotRow[]): ParcelaFeatureCollection {
  const features: ParcelaFeature[] = rows.map((row) => ({
    type: 'Feature',
    properties: {
      numero_lote: row.numero_lote.trim(),
      superficie_m2: row.superficie_m2,
      perimetro_metros: row.perimetro_metros,
      capa_cad: row.layer,
    },
    geometry: {
      type: 'Polygon',
      coordinates: row.coordinates,
    },
  }));

  return {
    type: 'FeatureCollection',
    features,
  };
}
