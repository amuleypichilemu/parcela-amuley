import DxfParser, { type IDxf } from 'dxf-parser';
import proj4 from 'proj4';
import {
  area,
  booleanPointInPolygon,
  featureCollection,
  length,
  lineString,
  point,
  polygonize,
  polygonToLine,
} from '@turf/turf';
import type { Feature, LineString, Polygon } from 'geojson';
import type { ParcelaFeature, ParcelaFeatureCollection } from '../types/parcela';
import { parseSurfaceDecimal, roundTo2Decimals } from './formatters';
import { unifyFeaturesByLotNumber } from './geometryEditor';

const EPSG_32719 = 'EPSG:32719';
const EPSG_4326 = 'EPSG:4326';

export const DEFAULT_MIN_PARCELA_M2 = 3000;
export const DEFAULT_MAX_PARCELA_M2 = 30000;
export const DEFAULT_SNAP_TOLERANCE_M = 0.05;

// UTM Zone 19S Chile (WGS84) -> Geographic WGS84 Lat/Lng
proj4.defs(EPSG_32719, '+proj=utm +zone=19 +south +datum=WGS84 +units=m +no_defs');

export interface DxfLayerSummary {
  name: string;
  lineCount: number;
  polylineCount: number;
  geometryTotal: number;
  textCount: number;
}

export interface CadParsedLotRow {
  tempId: string;
  numero_lote: string;
  rawText: string;
  matchedText: boolean;
  textLayerMatched?: string;
  matchedViaFallback?: boolean;
  superficie_m2: number;
  superficie_util_m2: number;
  superficie_servidumbre_m2: number;
  perimetro_metros: number;
  layer: string;
  coordinates: number[][][];
}

export interface CadExtractStats {
  rawSegments: number;
  nodedSegments: number;
  totalPolygonized: number;
  discardedOutOfRange: number;
  minAreaM2: number;
  maxAreaM2: number;
  snapToleranceM: number;
  layerCount: number;
  matchedFallbackCount: number;
}

export interface CadExtractResult {
  rows: CadParsedLotRow[];
  stats: CadExtractStats;
}

export interface DxfParseOverview {
  dxf: IDxf;
  layers: DxfLayerSummary[];
  defaultPolygonLayers: string[];
  defaultTextLayers: string[];
}

interface RawPoint2D {
  x: number;
  y: number;
}

interface AnyDxfEntity {
  type?: string;
  layer?: string;
  name?: string;
  handle?: unknown;
  shape?: boolean;
  vertices?: RawPoint2D[];
  text?: string;
  position?: RawPoint2D;
  startPoint?: RawPoint2D;
  endPoint?: RawPoint2D;
  halign?: number;
  valign?: number;
  horizontalJustification?: number;
  verticalJustification?: number;
  xScale?: number;
  yScale?: number;
  rotation?: number;
}

class AttribEntityHandler {
  public ForEntityName = 'ATTRIB' as const;

  public parseEntity(
    scanner: { next: () => { code: number; value: unknown }; isEOF: () => boolean },
    curr: { code: number; value: unknown }
  ) {
    const entity: AnyDxfEntity = {
      type: String(curr.value),
      startPoint: { x: 0, y: 0 },
      endPoint: { x: 0, y: 0 },
    };
    curr = scanner.next();
    while (!scanner.isEOF()) {
      if (curr.code === 0) break;
      switch (curr.code) {
        case 1:
          entity.text = String(curr.value ?? '');
          break;
        case 5:
          entity.handle = curr.value;
          break;
        case 8:
          entity.layer = String(curr.value ?? '0');
          break;
        case 10:
          entity.startPoint!.x = Number(curr.value);
          break;
        case 20:
          entity.startPoint!.y = Number(curr.value);
          break;
        case 11:
          entity.endPoint!.x = Number(curr.value);
          break;
        case 21:
          entity.endPoint!.y = Number(curr.value);
          break;
        case 72:
          entity.horizontalJustification = Number(curr.value);
          break;
        case 74:
          entity.verticalJustification = Number(curr.value);
          break;
        default:
          break;
      }
      curr = scanner.next();
    }
    return entity;
  }
}

const IGNORED_LOT_WORDS = new Set([
  'DE',
  'DEL',
  'LA',
  'EL',
  'EN',
  'CON',
  'SIN',
  'PARA',
  'POR',
  'TIPO',
  'TOTAL',
  'AREA',
  'SUPERFICIE',
  'SUP',
  'M2',
]);

export function cleanCadText(raw: string): string {
  if (!raw) return '';
  let text = String(raw);
  // Preserve paragraph/column breaks (\P, \N) as real newlines BEFORE stripping ; parameters
  text = text.replace(/\\P|\\N/g, '\n');
  text = text.replace(/\\~/g, ' ');
  // Strip AutoCAD MTEXT formatting codes like {\fArial|b0|i0|c0|p34;LOTE 43}, \H1.5x;, \A1;, \C2;, \pxql;
  text = text.replace(/\\[fFcChHtTqQwWaApS][^;\n]*;/g, '');
  text = text.replace(/\\[A-Za-z][^;\n]*;/g, '');
  text = text.replace(/\\[LlOoKk]/g, '');
  text = text.replace(/[{}]/g, '');
  text = text.replace(/%%[dDoO]/g, '°');
  text = text.replace(/%%[cCpP]/g, '');

  return text
    .split(/\r?\n/)
    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
    .filter(Boolean)
    .join('\n');
}

export function isIgnoredAreaOrDecimalText(cleanLine: string): boolean {
  if (!cleanLine) return true;
  if (/m2|m²/i.test(cleanLine)) return true;
  if (cleanLine.includes(',')) return true;
  if (/\b(?:ha|has|hectareas?)\b/i.test(cleanLine)) return true;
  return false;
}

export function extractLotNumberFromCadText(cleanText: string): string | null {
  if (!cleanText) return null;

  // 1. Prioritize explicit LOTE patterns even in multiline MTEXT containing m² on another line
  // e.g. "LOTE 43\n30.852,00 m²"
  const explicitLoteRegex = /\bLOTE[ \t]*(?:(?:N[°ºO.]?|#|NRO\.?)[ \t]*|:[ \t]*)?([0-9A-Za-z-]+)/gi;
  for (const match of cleanText.matchAll(explicitLoteRegex)) {
    const token = match[1]?.toUpperCase();
    if (token && !IGNORED_LOT_WORDS.has(token)) {
      return token;
    }
  }

  // 2. Secondary explicit parcel labels (PARCELA / SITIO / HIJUELA)
  const secondaryLabelRegex =
    /\b(?:PARCELA|SITIO|HIJUELA)[ \t]*(?:(?:N[°ºO.]?|#|NRO\.?)[ \t]*|:[ \t]*)?([0-9A-Za-z-]+)/gi;
  for (const match of cleanText.matchAll(secondaryLabelRegex)) {
    const token = match[1]?.toUpperCase();
    if (token && !IGNORED_LOT_WORDS.has(token)) {
      return token;
    }
  }

  // 3. Line-by-line fallback for standalone lot numbers, skipping area/decimal lines
  const lines = cleanText.split(/\r?\n/);
  for (const line of lines) {
    if (isIgnoredAreaOrDecimalText(line)) continue;
    const pureNumberOrCode = line.match(
      /^(?:n[°ºo.]?[ \t]*|#[ \t]*)?([a-z]?\d{1,4}[a-z]?(?:-[a-z0-9]{1,3})?)$/i
    );
    if (pureNumberOrCode?.[1]) {
      return pureNumberOrCode[1].toUpperCase();
    }
  }

  return null;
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
  if (entity.type === 'TEXT' || entity.type === 'ATTRIB' || entity.type === 'ATTDEF') {
    const hasAlignment =
      Boolean(entity.halign || entity.valign) ||
      Boolean(entity.horizontalJustification || entity.verticalJustification);
    const usesAlignmentPoint =
      hasAlignment &&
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

function transformInsertPoint(
  localPt: RawPoint2D,
  blockBase: RawPoint2D | undefined,
  insertEntity: AnyDxfEntity
): RawPoint2D {
  const bx = blockBase?.x ?? 0;
  const by = blockBase?.y ?? 0;
  const sx = Number.isFinite(insertEntity.xScale) ? Number(insertEntity.xScale) : 1;
  const sy = Number.isFinite(insertEntity.yScale) ? Number(insertEntity.yScale) : 1;
  const rotRad = ((Number(insertEntity.rotation) || 0) * Math.PI) / 180;
  const ix = insertEntity.position?.x ?? 0;
  const iy = insertEntity.position?.y ?? 0;

  const dx = (localPt.x - bx) * sx;
  const dy = (localPt.y - by) * sy;
  const cos = Math.cos(rotRad);
  const sin = Math.sin(rotRad);

  return {
    x: ix + dx * cos - dy * sin,
    y: iy + dx * sin + dy * cos,
  };
}

function projectUtm19sToWgs84(x: number, y: number): [number, number] {
  const [lng, lat] = proj4(EPSG_32719, EPSG_4326, [x, y]);
  return [Number(lng.toFixed(7)), Number(lat.toFixed(7))];
}

function collectSegmentsFromEntity(
  entity: AnyDxfEntity,
  transform?: (pt: RawPoint2D) => RawPoint2D
): Array<[RawPoint2D, RawPoint2D]> {
  const mapPt = transform ?? ((p: RawPoint2D) => ({ x: p.x, y: p.y }));
  const segments: Array<[RawPoint2D, RawPoint2D]> = [];

  if (entity.type === 'LINE') {
    const v0 = entity.vertices?.[0] ?? entity.startPoint;
    const v1 = entity.vertices?.[1] ?? entity.endPoint;
    if (
      v0 &&
      v1 &&
      Number.isFinite(v0.x) &&
      Number.isFinite(v0.y) &&
      Number.isFinite(v1.x) &&
      Number.isFinite(v1.y)
    ) {
      const p0 = mapPt(v0);
      const p1 = mapPt(v1);
      if (Math.hypot(p1.x - p0.x, p1.y - p0.y) > 0.01) {
        segments.push([p0, p1]);
      }
    }
    return segments;
  }

  if (entity.type === 'LWPOLYLINE' || entity.type === 'POLYLINE') {
    const verts = (entity.vertices || []).filter(
      (v) => v && Number.isFinite(v.x) && Number.isFinite(v.y)
    );
    if (verts.length < 2) return segments;

    for (let i = 0; i < verts.length - 1; i++) {
      const p0 = mapPt(verts[i]);
      const p1 = mapPt(verts[i + 1]);
      if (Math.hypot(p1.x - p0.x, p1.y - p0.y) > 0.01) {
        segments.push([p0, p1]);
      }
    }

    if (entity.shape === true && verts.length >= 3) {
      const pLast = mapPt(verts[verts.length - 1]);
      const pFirst = mapPt(verts[0]);
      if (Math.hypot(pFirst.x - pLast.x, pFirst.y - pLast.y) > 0.01) {
        segments.push([pLast, pFirst]);
      }
    }
  }

  return segments;
}

function extractRawSegmentsFromLayers(
  dxf: IDxf,
  selectedLayers: string[]
): Array<[RawPoint2D, RawPoint2D]> {
  const layerSet = new Set(selectedLayers);
  const entities = (dxf.entities || []) as unknown as AnyDxfEntity[];
  const blocks = dxf.blocks || {};
  const segments: Array<[RawPoint2D, RawPoint2D]> = [];

  for (const entity of entities) {
    const entityLayer = entity.layer || '0';
    if (entity.type === 'INSERT' && entity.name && blocks[entity.name]) {
      const block = blocks[entity.name];
      const blockEntities = (block.entities || []) as unknown as AnyDxfEntity[];
      for (const child of blockEntities) {
        const childLayer = child.layer && child.layer !== '0' ? child.layer : entityLayer;
        if (!layerSet.has(childLayer)) continue;
        segments.push(
          ...collectSegmentsFromEntity(child, (pt) =>
            transformInsertPoint(pt, block.position, entity)
          )
        );
      }
      continue;
    }

    if (!layerSet.has(entityLayer)) continue;
    segments.push(...collectSegmentsFromEntity(entity));
  }

  return segments;
}

interface ExtractedTextCandidate {
  layer: string;
  rawText: string;
  lotCandidate: string;
  pt: ReturnType<typeof point>;
}

function extractTextCandidates(dxf: IDxf): Array<{ layer: string; rawText: string; coords: RawPoint2D }> {
  const entities = (dxf.entities || []) as unknown as AnyDxfEntity[];
  const blocks = dxf.blocks || {};
  const results: Array<{ layer: string; rawText: string; coords: RawPoint2D }> = [];

  for (const entity of entities) {
    const entityLayer = entity.layer || '0';

    if (entity.type === 'TEXT' || entity.type === 'MTEXT' || entity.type === 'ATTRIB') {
      const cleaned = cleanCadText(entity.text || '');
      const coords = getTextCoordinates(entity);
      if (cleaned && coords) {
        results.push({ layer: entityLayer, rawText: cleaned, coords });
      }
      continue;
    }

    if (entity.type === 'INSERT' && entity.name && blocks[entity.name]) {
      const block = blocks[entity.name];
      const blockEntities = (block.entities || []) as unknown as AnyDxfEntity[];
      for (const child of blockEntities) {
        if (
          child.type === 'TEXT' ||
          child.type === 'MTEXT' ||
          child.type === 'ATTRIB' ||
          child.type === 'ATTDEF'
        ) {
          const cleaned = cleanCadText(child.text || '');
          const localCoords = getTextCoordinates(child);
          if (!cleaned || !localCoords) continue;
          const worldCoords = transformInsertPoint(localCoords, block.position, entity);
          const effectiveLayer = child.layer && child.layer !== '0' ? child.layer : entityLayer;
          results.push({ layer: effectiveLayer, rawText: cleaned, coords: worldCoords });
          // Also associate with INSERT's own layer if child had its own layer
          if (effectiveLayer !== entityLayer) {
            results.push({ layer: entityLayer, rawText: cleaned, coords: worldCoords });
          }
        }
      }
    }
  }

  return results;
}

/**
 * Snap vertices within 0.05 meters in UTM 19S using a spatial grid index,
 * split segments at T-junctions and intersections, and reproject canonical
 * shared nodes to WGS84 so turf.polygonize() sees exact coincident endpoints.
 */
function buildNodedWgs84Lines(
  rawSegments: Array<[RawPoint2D, RawPoint2D]>,
  snapToleranceM = DEFAULT_SNAP_TOLERANCE_M
): {
  lines: Feature<LineString>[];
  nodedCount: number;
} {
  if (rawSegments.length === 0) {
    return { lines: [], nodedCount: 0 };
  }

  const SNAP_TOL = snapToleranceM;
  const SPLIT_TOL = Math.max(snapToleranceM, 0.05);
  const CELL_SIZE = Math.max(SNAP_TOL * 2, 0.1);

  const spatialGrid = new Map<string, RawPoint2D[]>();
  const snapPoint = (pt: RawPoint2D): RawPoint2D => {
    const cx = Math.floor(pt.x / CELL_SIZE);
    const cy = Math.floor(pt.y / CELL_SIZE);

    let closest: RawPoint2D | null = null;
    let closestDist = SNAP_TOL;

    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        const bucket = spatialGrid.get(`${cx + dx},${cy + dy}`);
        if (!bucket) continue;
        for (const candidate of bucket) {
          const d = Math.hypot(candidate.x - pt.x, candidate.y - pt.y);
          if (d <= closestDist) {
            closestDist = d;
            closest = candidate;
          }
        }
      }
    }

    if (closest) return closest;

    const created: RawPoint2D = { x: pt.x, y: pt.y };
    const key = `${cx},${cy}`;
    const list = spatialGrid.get(key);
    if (list) list.push(created);
    else spatialGrid.set(key, [created]);
    return created;
  };

  const snappedSegments: Array<[RawPoint2D, RawPoint2D]> = [];
  for (const [a, b] of rawSegments) {
    const sa = snapPoint(a);
    const sb = snapPoint(b);
    if (sa !== sb && Math.hypot(sb.x - sa.x, sb.y - sa.y) > SNAP_TOL) {
      snappedSegments.push([sa, sb]);
    }
  }

  const allNodes: RawPoint2D[] = [];
  for (const bucket of spatialGrid.values()) {
    allNodes.push(...bucket);
  }

  // Track bounding boxes of snapped segments for fast intersection pruning
  const segBounds = snappedSegments.map(([a, b]) => ({
    minX: Math.min(a.x, b.x) - SPLIT_TOL,
    maxX: Math.max(a.x, b.x) + SPLIT_TOL,
    minY: Math.min(a.y, b.y) - SPLIT_TOL,
    maxY: Math.max(a.y, b.y) + SPLIT_TOL,
  }));

  const splitParams: number[][] = snappedSegments.map(() => [0, 1]);

  for (let i = 0; i < snappedSegments.length; i++) {
    const [a1, a2] = snappedSegments[i];
    const box1 = segBounds[i];
    const dx1 = a2.x - a1.x;
    const dy1 = a2.y - a1.y;
    const len1Sq = dx1 * dx1 + dy1 * dy1;
    if (len1Sq < SNAP_TOL * SNAP_TOL) continue;

    // 1. T-junction splits from any canonical endpoint falling on segment i
    for (const node of allNodes) {
      if (node === a1 || node === a2) continue;
      if (
        node.x < box1.minX ||
        node.x > box1.maxX ||
        node.y < box1.minY ||
        node.y > box1.maxY
      ) {
        continue;
      }
      const t = ((node.x - a1.x) * dx1 + (node.y - a1.y) * dy1) / len1Sq;
      if (t <= 0.0001 || t >= 0.9999) continue;
      const projX = a1.x + t * dx1;
      const projY = a1.y + t * dy1;
      if (Math.hypot(node.x - projX, node.y - projY) <= SPLIT_TOL) {
        splitParams[i].push(t);
      }
    }

    // 2. Crossing segment-segment splits
    for (let j = i + 1; j < snappedSegments.length; j++) {
      const box2 = segBounds[j];
      if (
        box1.maxX < box2.minX ||
        box1.minX > box2.maxX ||
        box1.maxY < box2.minY ||
        box1.minY > box2.maxY
      ) {
        continue;
      }

      const [b1, b2] = snappedSegments[j];
      const dx2 = b2.x - b1.x;
      const dy2 = b2.y - b1.y;
      const denom = dx1 * dy2 - dy1 * dx2;
      if (Math.abs(denom) < 1e-6) continue;

      const t = ((b1.x - a1.x) * dy2 - (b1.y - a1.y) * dx2) / denom;
      const u = ((b1.x - a1.x) * dy1 - (b1.y - a1.y) * dx1) / denom;

      if (t > 0.0001 && t < 0.9999 && u > 0.0001 && u < 0.9999) {
        const ix = a1.x + t * dx1;
        const iy = a1.y + t * dy1;
        snapPoint({ x: ix, y: iy });
        splitParams[i].push(t);
        splitParams[j].push(u);
      }
    }
  }

  const projectedByNode = new Map<RawPoint2D, [number, number]>();
  const getProjected = (pt: RawPoint2D): [number, number] => {
    const snapped = snapPoint(pt);
    let cached = projectedByNode.get(snapped);
    if (!cached) {
      cached = projectUtm19sToWgs84(snapped.x, snapped.y);
      projectedByNode.set(snapped, cached);
    }
    return cached;
  };

  const uniqueEdgeKeys = new Set<string>();
  const lines: Feature<LineString>[] = [];

  for (let i = 0; i < snappedSegments.length; i++) {
    const [a, b] = snappedSegments[i];
    const params = Array.from(new Set(splitParams[i])).sort((p, q) => p - q);
    const dx = b.x - a.x;
    const dy = b.y - a.y;

    for (let k = 0; k < params.length - 1; k++) {
      const t0 = params[k];
      const t1 = params[k + 1];
      if (t1 - t0 < 1e-5) continue;

      const p0 = t0 === 0 ? a : snapPoint({ x: a.x + t0 * dx, y: a.y + t0 * dy });
      const p1 = t1 === 1 ? b : snapPoint({ x: a.x + t1 * dx, y: a.y + t1 * dy });
      if (p0 === p1 || Math.hypot(p1.x - p0.x, p1.y - p0.y) <= 0.02) continue;

      const c0 = getProjected(p0);
      const c1 = getProjected(p1);
      if (c0[0] === c1[0] && c0[1] === c1[1]) continue;

      const kA = `${c0[0]},${c0[1]}`;
      const kB = `${c1[0]},${c1[1]}`;
      const edgeKey = kA < kB ? `${kA}|${kB}` : `${kB}|${kA}`;
      if (uniqueEdgeKeys.has(edgeKey)) continue;
      uniqueEdgeKeys.add(edgeKey);

      lines.push(lineString([c0, c1]));
    }
  }

  return { lines, nodedCount: lines.length };
}

export function parseDxfFileContent(dxfText: string): DxfParseOverview {
  const parser = new DxfParser();
  parser.registerEntityHandler(AttribEntityHandler as never);

  const dxf = parser.parseSync(dxfText);
  if (!dxf || !Array.isArray(dxf.entities)) {
    throw new Error('No se pudieron leer entidades geométricas desde el archivo .DXF.');
  }

  const layerMap = new Map<string, DxfLayerSummary>();
  const ensureLayer = (name: string): DxfLayerSummary => {
    const key = name || '0';
    let item = layerMap.get(key);
    if (!item) {
      item = {
        name: key,
        lineCount: 0,
        polylineCount: 0,
        geometryTotal: 0,
        textCount: 0,
      };
      layerMap.set(key, item);
    }
    return item;
  };

  if (dxf.tables?.layer?.layers) {
    for (const layerName of Object.keys(dxf.tables.layer.layers)) {
      ensureLayer(layerName);
    }
  }

  const entities = dxf.entities as unknown as AnyDxfEntity[];
  const blocks = dxf.blocks || {};

  for (const entity of entities) {
    const entityLayer = entity.layer || '0';
    const summary = ensureLayer(entityLayer);
    if (entity.type === 'LINE') {
      summary.lineCount += 1;
      summary.geometryTotal += 1;
    } else if (entity.type === 'LWPOLYLINE' || entity.type === 'POLYLINE') {
      summary.polylineCount += 1;
      summary.geometryTotal += 1;
    } else if (
      entity.type === 'INSERT' &&
      entity.name &&
      blocks[entity.name]?.entities
    ) {
      const blockEntities = blocks[entity.name].entities as unknown as AnyDxfEntity[];
      for (const child of blockEntities) {
        const childLayer = child.layer && child.layer !== '0' ? child.layer : entityLayer;
        const target = ensureLayer(childLayer);
        if (child.type === 'LINE') {
          target.lineCount += 1;
          target.geometryTotal += 1;
        } else if (child.type === 'LWPOLYLINE' || child.type === 'POLYLINE') {
          target.polylineCount += 1;
          target.geometryTotal += 1;
        }
      }
    }
  }

  const textEntries = extractTextCandidates(dxf);
  const dedupedTextCountKeys = new Set<string>();
  for (const t of textEntries) {
    const key = `${t.layer}|${t.rawText}|${t.coords.x}|${t.coords.y}`;
    if (dedupedTextCountKeys.has(key)) continue;
    dedupedTextCountKeys.add(key);
    ensureLayer(t.layer).textCount += 1;
  }

  const layers = Array.from(layerMap.values()).sort((a, b) => {
    if (b.geometryTotal !== a.geometryTotal) return b.geometryTotal - a.geometryTotal;
    return a.name.localeCompare(b.name);
  });

  const geomLayers = layers.filter((l) => l.geometryTotal > 0);
  const textLayers = layers.filter((l) => l.textCount > 0);

  const boundaryKeywordLayers = geomLayers.filter((l) =>
    /cerco|deslinde|eje|servidumbre|parcela|lote|poligono|predio|terreno|sitio/i.test(l.name)
  );
  const defaultPolygonLayers =
    boundaryKeywordLayers.length > 0
      ? boundaryKeywordLayers.map((l) => l.name)
      : geomLayers.length > 0
      ? [geomLayers[0].name]
      : [layers[0]?.name ?? '0'];

  const keywordTextLayers = textLayers.filter((l) =>
    /lote|numero|nro|texto|etiqueta|parcela|sitio/i.test(l.name)
  );
  const defaultTextLayers =
    keywordTextLayers.length > 0
      ? keywordTextLayers.map((l) => l.name)
      : textLayers.length > 0
      ? textLayers.map((l) => l.name)
      : [];

  return {
    dxf,
    layers,
    defaultPolygonLayers,
    defaultTextLayers,
  };
}

export function extractCadParcelsFromDxf(
  dxf: IDxf,
  polygonLayers: string[],
  textLayers: string[],
  minAreaM2 = DEFAULT_MIN_PARCELA_M2,
  maxAreaM2 = DEFAULT_MAX_PARCELA_M2,
  snapToleranceM = DEFAULT_SNAP_TOLERANCE_M,
  autoFallbackAllTextLayers = true
): CadExtractResult {
  const rawTextCandidates = extractTextCandidates(dxf);
  const selectedTextLayerSet = new Set(textLayers);
  const allProjectedTexts: Array<ExtractedTextCandidate & { isExplicitLote: boolean }> = [];

  for (const item of rawTextCandidates) {
    const lotCandidate = extractLotNumberFromCadText(item.rawText);
    if (!lotCandidate) continue;
    const [lng, lat] = projectUtm19sToWgs84(item.coords.x, item.coords.y);
    allProjectedTexts.push({
      layer: item.layer,
      rawText: item.rawText,
      lotCandidate,
      isExplicitLote: /\b(?:lote|parcela|sitio|hijuela)\b/i.test(item.rawText),
      pt: point([lng, lat]),
    });
  }

  const rawSegments = extractRawSegmentsFromLayers(dxf, polygonLayers);
  const { lines, nodedCount } = buildNodedWgs84Lines(rawSegments, snapToleranceM);

  const polygonizedPolys: Array<Feature<Polygon>> = [];
  if (lines.length >= 3) {
    const fc = polygonize(featureCollection(lines));
    for (const feat of fc.features) {
      if (feat.geometry?.type === 'Polygon') {
        polygonizedPolys.push(feat);
      }
    }
  }

  const layerSummaryLabel = polygonLayers.join(' + ');
  const rows: CadParsedLotRow[] = [];
  let discardedOutOfRange = 0;
  let matchedFallbackCount = 0;

  for (let idx = 0; idx < polygonizedPolys.length; idx++) {
    const turfPoly = polygonizedPolys[idx];
    const areaM2 = roundTo2Decimals(area(turfPoly));
    if (!Number.isFinite(areaM2) || areaM2 < minAreaM2 || areaM2 > maxAreaM2) {
      discardedOutOfRange += 1;
      continue;
    }

    const perimeterM =
      Math.round(length(polygonToLine(turfPoly), { units: 'meters' }) * 10) / 10;

    // 1. Check texts in the user-selected text layers
    const insideSelected =
      selectedTextLayerSet.size > 0
        ? allProjectedTexts.filter(
            (t) => selectedTextLayerSet.has(t.layer) && booleanPointInPolygon(t.pt, turfPoly)
          )
        : [];

    let bestText =
      insideSelected.find((t) => t.isExplicitLote) || insideSelected[0] || null;
    let matchedViaFallback = false;

    // 2. Automatic fallback across all DXF text layers when no match in selected layers
    if (!bestText && (autoFallbackAllTextLayers || selectedTextLayerSet.size === 0)) {
      const insideAny = allProjectedTexts.filter((t) =>
        booleanPointInPolygon(t.pt, turfPoly)
      );
      bestText = insideAny.find((t) => t.isExplicitLote) || insideAny[0] || null;
      if (bestText && selectedTextLayerSet.size > 0) {
        matchedViaFallback = true;
        matchedFallbackCount += 1;
      }
    }

    const numeroLote = bestText ? bestText.lotCandidate : `SIN-${rows.length + 1}`;

    rows.push({
      tempId: `cad_${idx}`,
      numero_lote: numeroLote,
      rawText: bestText ? bestText.rawText.replace(/\r?\n/g, ' · ') : '',
      matchedText: Boolean(bestText),
      textLayerMatched: bestText?.layer,
      matchedViaFallback,
      superficie_m2: areaM2,
      superficie_util_m2: areaM2,
      superficie_servidumbre_m2: 0,
      perimetro_metros: perimeterM,
      layer: layerSummaryLabel,
      coordinates: turfPoly.geometry.coordinates,
    });
  }

  rows.sort((a, b) => {
    const na = Number(a.numero_lote);
    const nb = Number(b.numero_lote);
    if (Number.isFinite(na) && Number.isFinite(nb)) return na - nb;
    return a.numero_lote.localeCompare(b.numero_lote, 'es', { numeric: true });
  });

  return {
    rows,
    stats: {
      rawSegments: rawSegments.length,
      nodedSegments: nodedCount,
      totalPolygonized: polygonizedPolys.length,
      discardedOutOfRange,
      minAreaM2,
      maxAreaM2,
      snapToleranceM,
      layerCount: polygonLayers.length,
      matchedFallbackCount,
    },
  };
}

export function buildGeoJsonFromCadRows(rows: CadParsedLotRow[]): ParcelaFeatureCollection {
  const rawFeatures: ParcelaFeature[] = rows.map((row) => {
    const parsedServ = parseSurfaceDecimal(row.superficie_servidumbre_m2 ?? 0);
    const servidumbre = Number.isFinite(parsedServ) && parsedServ >= 0 ? roundTo2Decimals(parsedServ) : 0;
    const total = roundTo2Decimals(row.superficie_m2);
    const util = Math.max(0, roundTo2Decimals(total - servidumbre));
    return {
      type: 'Feature',
      properties: {
        numero_lote: row.numero_lote.trim(),
        superficie_m2: total,
        superficie_servidumbre_m2: servidumbre,
        superficie_util_m2: util,
        perimetro_metros: row.perimetro_metros,
        capa_cad: row.layer,
      },
      geometry: {
        type: 'Polygon',
        coordinates: row.coordinates,
      },
    };
  });

  return {
    type: 'FeatureCollection',
    features: unifyFeaturesByLotNumber(rawFeatures),
  };
}
