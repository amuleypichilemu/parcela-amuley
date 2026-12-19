import type {
  AvanceObraRecord,
  DocumentoLegalRecord,
  LoteRecord,
  ParcelaFeatureCollection,
  ProjectConfig,
} from '../types/parcela';

import { resolveProjectOfflineCacheKey } from './multiProyecto';

export const OFFLINE_CACHE_KEY = 'amuley_offline_cache';
export const TILE_CACHE_NAME = 'amuley-tiles-v1';
export const APP_CACHE_NAME = 'amuley-app-v2';
export const API_CACHE_NAME = 'amuley-api-v1';

export const DEFAULT_OFFLINE_ZOOMS = [14, 15, 16, 17] as const;

export interface OfflineIndicatorsSnapshot {
  uf: { valor: number; fecha: string };
  dolar: { valor: number; fecha: string };
  fuente?: string;
}

export interface OfflineTilePackMeta {
  downloadedAt: string;
  tileCount: number;
  zooms: number[];
  bbox: [number, number, number, number];
}

export interface AmuleyOfflineCache {
  version: 1;
  savedAt: string;
  proyecto: {
    config: ProjectConfig;
    lotes: LoteRecord[];
    avances: AvanceObraRecord[];
    documentos_legales: DocumentoLegalRecord[];
    geojson: ParcelaFeatureCollection;
  };
  indicadores?: OfflineIndicatorsSnapshot | null;
  tilePack?: OfflineTilePackMeta;
}

export interface OfflineRouteStep {
  step: number;
  title: string;
  detail: string;
  distanceLabel: string;
}

export interface OfflineLandmark {
  name: string;
  kmFromCenter: string;
  note: string;
}

export const OFFLINE_ROUTE_STEPS: readonly OfflineRouteStep[] = [
  {
    step: 1,
    title: 'Salida desde Centro de Pichilemu (Plaza Arturo Prat)',
    detail:
      'Toma Av. Ortúzar hacia el sur en dirección a la rotonda de salida hacia Cáhuil / Bucalemu (Ruta I-500).',
    distanceLabel: '0,0 km · 0 min',
  },
  {
    step: 2,
    title: 'Tramo costero hacia Sector Ciruelos / Cáhuil',
    detail:
      'Continúa por Ruta I-500 asfaltada pasando el desvío de Punta de Lobos hasta el sector de Alto Ramírez.',
    distanceLabel: '~10,8 km · 13 min',
  },
  {
    step: 3,
    title: 'Desvío interior Alto Ramírez',
    detail:
      'Toma el camino vecinal estabilizado con maicillo señalizado hacia lomas altas de Alto Ramírez (zona de baja señal celular).',
    distanceLabel: '~13,4 km · 16 min',
  },
  {
    step: 4,
    title: 'Portón de Acceso Parcelas Amuley',
    detail:
      'Llega al portón de pilares de piedra y madera. Desde aquí activa "Mi GPS en terreno" para ubicarte dentro de los polígonos sin señal.',
    distanceLabel: '~14,5 km · 18 min',
  },
];

export const OFFLINE_LANDMARKS: readonly OfflineLandmark[] = [
  {
    name: 'Rotonda salida sur Pichilemu',
    kmFromCenter: '1,6 km',
    note: 'Última zona con estación de servicio y cobertura móvil 4G/5G estable.',
  },
  {
    name: 'Cruce Punta de Lobos / Ruta I-500',
    kmFromCenter: '6,2 km',
    note: 'Mantener ruta principal asfaltada dirección sur-oriente.',
  },
  {
    name: 'Camino estabilizado Alto Ramírez',
    kmFromCenter: '13,4 km',
    note: 'Apto para vehículo sedán o SUV todo el año; señal intermitente desde este punto.',
  },
];

export function readOfflineProyectoCache(
  storage: Pick<Storage, 'getItem'> | null | undefined = typeof window !== 'undefined'
    ? window.localStorage
    : null,
  proyectoId: number | string | null = 1
): AmuleyOfflineCache | null {
  if (!storage) return null;
  const scopedKey = resolveProjectOfflineCacheKey(proyectoId);
  try {
    let raw = storage.getItem(scopedKey);
    if (!raw && (Number(proyectoId) === 1 || !proyectoId)) {
      raw = storage.getItem(OFFLINE_CACHE_KEY);
    }
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AmuleyOfflineCache>;
    if (!parsed || !parsed.proyecto || !parsed.proyecto.geojson || !Array.isArray(parsed.proyecto.lotes)) {
      return null;
    }
    return {
      version: 1,
      savedAt: typeof parsed.savedAt === 'string' ? parsed.savedAt : new Date().toISOString(),
      proyecto: parsed.proyecto,
      indicadores: parsed.indicadores ?? null,
      tilePack: parsed.tilePack,
    };
  } catch {
    return null;
  }
}

export function saveOfflineProyectoCache(
  patch: {
    proyecto?: AmuleyOfflineCache['proyecto'];
    indicadores?: OfflineIndicatorsSnapshot | null;
    tilePack?: OfflineTilePackMeta;
  },
  storage: Pick<Storage, 'getItem' | 'setItem'> | null | undefined = typeof window !== 'undefined'
    ? window.localStorage
    : null,
  proyectoId?: number | string | null
): AmuleyOfflineCache | null {
  if (!storage) return null;
  const resolvedId = proyectoId ?? patch.proyecto?.config?.id ?? 1;
  const scopedKey = resolveProjectOfflineCacheKey(resolvedId);
  const existing = readOfflineProyectoCache(storage, resolvedId);
  const proyecto = patch.proyecto ?? existing?.proyecto;
  if (!proyecto) return null;

  const next: AmuleyOfflineCache = {
    version: 1,
    savedAt: new Date().toISOString(),
    proyecto,
    indicadores:
      patch.indicadores !== undefined ? patch.indicadores : existing?.indicadores ?? null,
    tilePack: patch.tilePack !== undefined ? patch.tilePack : existing?.tilePack,
  };

  try {
    storage.setItem(scopedKey, JSON.stringify(next));
    return next;
  } catch {
    return null;
  }
}

export function lngLatToTileXY(
  lng: number,
  lat: number,
  zoom: number
): { x: number; y: number } {
  const n = Math.pow(2, zoom);
  const clampedLat = Math.max(-85.05112878, Math.min(85.05112878, lat));
  const latRad = (clampedLat * Math.PI) / 180;
  const x = Math.floor(((lng + 180) / 360) * n);
  const y = Math.floor(
    ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n
  );
  return {
    x: Math.max(0, Math.min(n - 1, x)),
    y: Math.max(0, Math.min(n - 1, y)),
  };
}

export function computeGeoJsonBboxWithPadding(
  geojson: ParcelaFeatureCollection | null,
  fallbackCenter: { lat?: number; lng?: number } = {},
  paddingDeg = 0.005
): [number, number, number, number] {
  let minLng = Infinity;
  let minLat = Infinity;
  let maxLng = -Infinity;
  let maxLat = -Infinity;

  const visit = (coords: unknown) => {
    if (!Array.isArray(coords) || coords.length === 0) return;
    if (typeof coords[0] === 'number' && typeof coords[1] === 'number') {
      const lng = coords[0];
      const lat = coords[1];
      if (Number.isFinite(lng) && Number.isFinite(lat)) {
        if (lng < minLng) minLng = lng;
        if (lng > maxLng) maxLng = lng;
        if (lat < minLat) minLat = lat;
        if (lat > maxLat) maxLat = lat;
      }
      return;
    }
    for (const item of coords) {
      visit(item);
    }
  };

  for (const feat of geojson?.features || []) {
    if (feat.geometry?.coordinates) {
      visit(feat.geometry.coordinates);
    }
  }

  if (
    !Number.isFinite(minLng) ||
    !Number.isFinite(maxLng) ||
    !Number.isFinite(minLat) ||
    !Number.isFinite(maxLat)
  ) {
    const cLat =
      typeof fallbackCenter.lat === 'number' && Number.isFinite(fallbackCenter.lat)
        ? fallbackCenter.lat
        : -34.415;
    const cLng =
      typeof fallbackCenter.lng === 'number' && Number.isFinite(fallbackCenter.lng)
        ? fallbackCenter.lng
        : -71.9857;
    return [cLng - paddingDeg, cLat - paddingDeg, cLng + paddingDeg, cLat + paddingDeg];
  }

  return [
    minLng - paddingDeg,
    minLat - paddingDeg,
    maxLng + paddingDeg,
    maxLat + paddingDeg,
  ];
}

export interface TileDescriptor {
  z: number;
  x: number;
  y: number;
  url: string;
}

export function buildEsriWorldImageryUrl(z: number, x: number, y: number): string {
  return `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`;
}

export function computeEsriTileUrlsForBbox(
  bbox: [number, number, number, number],
  zooms: readonly number[] = DEFAULT_OFFLINE_ZOOMS,
  maxTiles = 220
): TileDescriptor[] {
  const [minLng, minLat, maxLng, maxLat] = bbox;
  const descriptors: TileDescriptor[] = [];

  for (const z of zooms) {
    const topLeft = lngLatToTileXY(minLng, maxLat, z);
    const bottomRight = lngLatToTileXY(maxLng, minLat, z);
    const xStart = Math.min(topLeft.x, bottomRight.x);
    const xEnd = Math.max(topLeft.x, bottomRight.x);
    const yStart = Math.min(topLeft.y, bottomRight.y);
    const yEnd = Math.max(topLeft.y, bottomRight.y);

    for (let x = xStart; x <= xEnd; x++) {
      for (let y = yStart; y <= yEnd; y++) {
        if (descriptors.length >= maxTiles) {
          return descriptors;
        }
        descriptors.push({
          z,
          x,
          y,
          url: buildEsriWorldImageryUrl(z, x, y),
        });
      }
    }
  }

  return descriptors;
}

export function getProjectAccessCoordinates(
  geojson: ParcelaFeatureCollection | null,
  config: Pick<ProjectConfig, 'centro_lat' | 'centro_lng'>
): {
  lat: number;
  lng: number;
  formatted: string;
  googleMapsUrl: string;
  wazeUrl: string;
} {
  let lat =
    typeof config.centro_lat === 'number' && Number.isFinite(config.centro_lat)
      ? config.centro_lat
      : NaN;
  let lng =
    typeof config.centro_lng === 'number' && Number.isFinite(config.centro_lng)
      ? config.centro_lng
      : NaN;

  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    const bbox = computeGeoJsonBboxWithPadding(geojson, {}, 0);
    lng = (bbox[0] + bbox[2]) / 2;
    lat = (bbox[1] + bbox[3]) / 2;
  }

  const roundedLat = Math.round(lat * 1e5) / 1e5;
  const roundedLng = Math.round(lng * 1e5) / 1e5;

  return {
    lat: roundedLat,
    lng: roundedLng,
    formatted: `${roundedLat.toFixed(5)}, ${roundedLng.toFixed(5)}`,
    googleMapsUrl: `https://www.google.com/maps/dir/?api=1&destination=${roundedLat},${roundedLng}&travelmode=driving`,
    wazeUrl: `https://waze.com/ul?ll=${roundedLat},${roundedLng}&navigate=yes`,
  };
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit = {},
  timeoutMs = 5500
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export interface OfflineDownloadProgress {
  completed: number;
  total: number;
  percent: number;
  phase: 'data' | 'tiles' | 'done';
  message: string;
}

export async function downloadOfflineFieldPack(params: {
  proyecto: AmuleyOfflineCache['proyecto'];
  indicadores: OfflineIndicatorsSnapshot | null;
  onProgress?: (progress: OfflineDownloadProgress) => void;
}): Promise<OfflineTilePackMeta> {
  const { proyecto, indicadores, onProgress } = params;
  const bbox = computeGeoJsonBboxWithPadding(
    proyecto.geojson,
    { lat: proyecto.config.centro_lat, lng: proyecto.config.centro_lng },
    0.0055
  );
  const tightBbox = computeGeoJsonBboxWithPadding(
    proyecto.geojson,
    { lat: proyecto.config.centro_lat, lng: proyecto.config.centro_lng },
    0.0015
  );

  const tilesMap = new Map<string, TileDescriptor>();
  for (const tile of computeEsriTileUrlsForBbox(bbox, DEFAULT_OFFLINE_ZOOMS, 130)) {
    tilesMap.set(tile.url, tile);
  }
  for (const tile of computeEsriTileUrlsForBbox(tightBbox, [18], 36)) {
    tilesMap.set(tile.url, tile);
  }
  const tiles = Array.from(tilesMap.values());

  const projectId = proyecto.config.id ?? 1;
  const projectSlug = proyecto.config.slug;
  const assetUrls = new Set<string>([
    '/',
    '/manifest.json',
    '/amuley-logo.svg',
    '/api/indicadores',
    projectSlug ? `/api/proyecto?proyecto=${encodeURIComponent(projectSlug)}` : '/api/proyecto',
  ]);
  if (projectId === 1) {
    assetUrls.add('/api/proyecto');
    assetUrls.add('/data/amuley_parcelas.geojson');
  }
  if (proyecto.config.hero_image_url) {
    assetUrls.add(proyecto.config.hero_image_url);
  }
  if (proyecto.config.conectividad_image_url) {
    assetUrls.add(proyecto.config.conectividad_image_url);
  }
  for (const avance of proyecto.avances || []) {
    if (avance.imagen_url) assetUrls.add(avance.imagen_url);
  }
  for (const lote of proyecto.lotes || []) {
    if (lote.vista_360_url) assetUrls.add(lote.vista_360_url);
  }

  const assetList = Array.from(assetUrls);
  const total = tiles.length + assetList.length;
  let completed = 0;

  const report = (phase: OfflineDownloadProgress['phase'], message: string) => {
    const percent = total > 0 ? Math.min(100, Math.round((completed / total) * 100)) : 100;
    onProgress?.({ completed, total, percent, phase, message });
  };

  report('data', 'Guardando polígonos, valores y recursos locales...');

  // 1. Persist structured JSON snapshot in localStorage scoped by proyecto_id
  saveOfflineProyectoCache({ proyecto, indicadores }, undefined, projectId);

  // 2. Cache app assets & JSON endpoints in Cache API concurrently with timeout
  if (typeof caches !== 'undefined') {
    const appCache = await caches.open(APP_CACHE_NAME);
    const apiCache = await caches.open(API_CACHE_NAME);

    await Promise.all(
      assetList.map(async (url) => {
        try {
          const res = await fetchWithTimeout(url, {}, 5500);
          if (res.ok) {
            if (url.startsWith('/api/')) {
              await apiCache.put(url, res.clone());
            } else {
              await appCache.put(url, res.clone());
            }
          }
        } catch {
          // Ignore individual asset failure when offline or restricted
        } finally {
          completed += 1;
        }
      })
    );
    report('data', 'Guardando datos de parcelas e imágenes...');

    // Also notify active Service Worker so it keeps current shell scripts warm
    if (typeof navigator !== 'undefined' && navigator.serviceWorker?.controller) {
      navigator.serviceWorker.controller.postMessage({
        type: 'CACHE_URLS',
        urls: assetList,
      });
    }

    // 3. Pre-download Esri World Imagery tiles (z14-z17 + detalle z18) into TILE_CACHE_NAME
    const tileCache = await caches.open(TILE_CACHE_NAME);
    const batchSize = 10;

    for (let i = 0; i < tiles.length; i += batchSize) {
      const batch = tiles.slice(i, i + batchSize);
      await Promise.all(
        batch.map(async (tile) => {
          try {
            const existing = await tileCache.match(tile.url);
            if (!existing) {
              try {
                const corsRes = await fetchWithTimeout(tile.url, { mode: 'cors' }, 5500);
                if (corsRes.ok) {
                  await tileCache.put(tile.url, corsRes.clone());
                }
              } catch {
                const opaqueRes = await fetchWithTimeout(tile.url, { mode: 'no-cors' }, 5500);
                if (opaqueRes) {
                  await tileCache.put(tile.url, opaqueRes.clone());
                }
              }
            }
          } catch {
            // Skip failed tile without aborting pack
          } finally {
            completed += 1;
          }
        })
      );
      report(
        'tiles',
        `Descargando mapa satelital (${Math.min(i + batchSize, tiles.length)}/${tiles.length} teselas)...`
      );
    }
  } else {
    completed = total;
  }

  const tilePack: OfflineTilePackMeta = {
    downloadedAt: new Date().toISOString(),
    tileCount: tiles.length,
    zooms: [...DEFAULT_OFFLINE_ZOOMS],
    bbox,
  };

  saveOfflineProyectoCache({ proyecto, indicadores, tilePack }, undefined, projectId);
  completed = total;
  report('done', '✓ Listo para usar sin internet en terreno');

  return tilePack;
}
