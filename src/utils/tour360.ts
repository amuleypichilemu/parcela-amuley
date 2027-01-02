import type {
  LoteFoto360,
  LoteRecord,
  ParcelaFeatureCollection,
  PuntoMapa360,
  Tour360Collection,
  Tour360Hotspot,
  Tour360Scene,
} from '../types/parcela';

export const TOUR_360_MAX_WIDTH = 4096;
export const TOUR_360_MAX_HEIGHT = 2048;
export const TOUR_360_QUALITY = 0.86;
export const TOUR_360_MAX_UPLOAD_BYTES = 15 * 1024 * 1024;
export const TOUR_360_CATEGORIES = ['Entorno', 'Predio', 'Accesos'] as const;

export function createTourId(prefix = 't360'): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${rand}`;
}

export function sanitize360Filename(raw: string, fallback = 'panorama_360.webp'): string {
  const base = String(raw || fallback).split(/[\\/]/).pop() || fallback;
  const withoutExt = base.replace(/\.[^.]+$/, '');
  const cleanBase = withoutExt
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 72);
  return `${cleanBase || 'panorama_360'}.webp`;
}

export function isSafe360MediaUrl(url: string | null | undefined): boolean {
  const trimmed = String(url ?? '').trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return true;
  if (trimmed.startsWith('blob:')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

/**
 * Calculates target dimensions capping at maxW x maxH (default 4096x2048)
 * without upscaling smaller photos and preserving aspect ratio (2:1 ideal).
 */
export function computeTarget360Dimensions(
  sourceWidth: number,
  sourceHeight: number,
  maxWidth = TOUR_360_MAX_WIDTH,
  maxHeight = TOUR_360_MAX_HEIGHT
): { width: number; height: number; resized: boolean } {
  const w = Math.max(1, Math.round(Number(sourceWidth) || 0));
  const h = Math.max(1, Math.round(Number(sourceHeight) || 0));
  if (w <= maxWidth && h <= maxHeight) {
    return { width: w, height: h, resized: false };
  }
  const scale = Math.min(maxWidth / w, maxHeight / h);
  return {
    width: Math.max(1, Math.round(w * scale)),
    height: Math.max(1, Math.round(h * scale)),
    resized: true,
  };
}

export function normalizeYawDeg(yaw: number): number {
  if (!Number.isFinite(yaw)) return 0;
  let result = yaw % 360;
  if (result < 0) result += 360;
  return result;
}

export function clampPitchDeg(pitch: number, limit = 82): number {
  if (!Number.isFinite(pitch)) return 0;
  return Math.max(-limit, Math.min(limit, pitch));
}

export function clampFovDeg(fov: number, minFov = 45, maxFov = 100): number {
  if (!Number.isFinite(fov)) return 75;
  return Math.max(minFov, Math.min(maxFov, fov));
}

/**
 * Signed shortest angular difference (target - current) in [-180, 180].
 */
export function shortestAngleDeltaDeg(currentDeg: number, targetDeg: number): number {
  const diff = ((targetDeg - currentDeg + 540) % 360) - 180;
  return diff === -180 ? 180 : diff;
}

/**
 * Real-world compass heading [0..360) synchronized with scene north_offset.
 */
export function computeCompassHeading(yawDeg: number, northOffsetDeg = 0): number {
  return normalizeYawDeg(yawDeg + (Number.isFinite(northOffsetDeg) ? northOffsetDeg : 0));
}

export function getCardinalLabel(headingDeg: number): string {
  const h = normalizeYawDeg(headingDeg);
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'];
  const idx = Math.round(h / 45) % 8;
  return dirs[idx];
}

export interface ProjectedPoint {
  x: number;
  y: number;
  visible: boolean;
  angleFromCenterDeg: number;
}

/**
 * Projects a spherical hotspot (yaw, pitch) onto a viewport of width x height
 * using rectilinear pinhole projection matching the WebGL/Canvas camera.
 */
export function projectHotspotToScreen(params: {
  hotspotYaw: number;
  hotspotPitch: number;
  cameraYaw: number;
  cameraPitch: number;
  fovDeg: number;
  width: number;
  height: number;
}): ProjectedPoint {
  const { hotspotYaw, hotspotPitch, cameraYaw, cameraPitch, fovDeg, width, height } = params;
  if (width <= 0 || height <= 0) {
    return { x: 0, y: 0, visible: false, angleFromCenterDeg: 180 };
  }

  const deg2rad = Math.PI / 180;
  const hYaw = hotspotYaw * deg2rad;
  const hPitch = hotspotPitch * deg2rad;
  const cYaw = cameraYaw * deg2rad;
  const cPitch = cameraPitch * deg2rad;

  // Hotspot unit vector in world space (Y up, -Z forward when yaw=0, +X right)
  const wx = Math.cos(hPitch) * Math.sin(hYaw);
  const wy = Math.sin(hPitch);
  const wz = -Math.cos(hPitch) * Math.cos(hYaw);

  // Rotate world vector into camera space by -cameraYaw around Y
  const cosY = Math.cos(cYaw);
  const sinY = Math.sin(cYaw);
  const rx = wx * cosY + wz * sinY;
  const ry = wy;
  const rz = -wx * sinY + wz * cosY;

  // Rotate by -cameraPitch around X
  const cosP = Math.cos(cPitch);
  const sinP = Math.sin(cPitch);
  const cx = rx;
  const cy = ry * cosP + rz * sinP;
  const cz = -ry * sinP + rz * cosP;

  // Forward is -Z in camera space
  const depth = -cz;
  const angleFromCenterDeg =
    (Math.acos(Math.max(-1, Math.min(1, depth))) * 180) / Math.PI;

  if (depth <= 0.08) {
    return { x: -999, y: -999, visible: false, angleFromCenterDeg };
  }

  const f = (height / 2) / Math.tan((fovDeg * deg2rad) / 2);
  const sx = width / 2 + (cx / depth) * f;
  const sy = height / 2 - (cy / depth) * f;
  const margin = 48;
  const visible = sx >= -margin && sx <= width + margin && sy >= -margin && sy <= height + margin;

  return { x: sx, y: sy, visible, angleFromCenterDeg };
}

/**
 * Inverse projection: given a click (px, py) on the viewer viewport, returns spherical (yaw, pitch).
 */
export function screenToYawPitch(params: {
  x: number;
  y: number;
  cameraYaw: number;
  cameraPitch: number;
  fovDeg: number;
  width: number;
  height: number;
}): { yaw: number; pitch: number } {
  const { x, y, cameraYaw, cameraPitch, fovDeg, width, height } = params;
  const deg2rad = Math.PI / 180;
  const rad2deg = 180 / Math.PI;

  const f = (height / 2) / Math.tan((fovDeg * deg2rad) / 2);
  const dx = (x - width / 2) / f;
  const dy = -(y - height / 2) / f;
  const dz = -1;
  const len = Math.hypot(dx, dy, dz) || 1;
  const cx = dx / len;
  const cy = dy / len;
  const cz = dz / len;

  // Inverse pitch rotation (+cameraPitch around X)
  const cosP = Math.cos(cameraPitch * deg2rad);
  const sinP = Math.sin(cameraPitch * deg2rad);
  const rx = cx;
  const ry = cy * cosP - cz * sinP;
  const rz = cy * sinP + cz * cosP;

  // Inverse yaw rotation (+cameraYaw around Y)
  const cosY = Math.cos(cameraYaw * deg2rad);
  const sinY = Math.sin(cameraYaw * deg2rad);
  const wx = rx * cosY - rz * sinY;
  const wy = ry;
  const wz = rx * sinY + rz * cosY;

  const pitch = clampPitchDeg(Math.asin(Math.max(-1, Math.min(1, wy))) * rad2deg);
  const yaw = normalizeYawDeg(Math.atan2(wx, -wz) * rad2deg);
  return {
    yaw: Math.round(yaw * 10) / 10,
    pitch: Math.round(pitch * 10) / 10,
  };
}

/**
 * Generates an SVG sector path for the radar mini-map vision cone.
 * 0 deg = North (up), clockwise positive.
 */
export function buildRadarConePath(
  cx: number,
  cy: number,
  radius: number,
  headingDeg: number,
  fovDeg = 70
): string {
  const halfFov = Math.max(10, Math.min(160, fovDeg)) / 2;
  const startRad = ((headingDeg - halfFov - 90) * Math.PI) / 180;
  const endRad = ((headingDeg + halfFov - 90) * Math.PI) / 180;

  const x1 = cx + radius * Math.cos(startRad);
  const y1 = cy + radius * Math.sin(startRad);
  const x2 = cx + radius * Math.cos(endRad);
  const y2 = cy + radius * Math.sin(endRad);
  const largeArc = fovDeg > 180 ? 1 : 0;

  return `M ${cx.toFixed(2)} ${cy.toFixed(2)} L ${x1.toFixed(2)} ${y1.toFixed(2)} A ${radius.toFixed(2)} ${radius.toFixed(2)} 0 ${largeArc} 1 ${x2.toFixed(2)} ${y2.toFixed(2)} Z`;
}

/**
 * Builds a GeoJSON Polygon wedge representing the 360° viewer cone on MapLibre.
 */
export function buildVisionConeGeoJson(
  lng: number,
  lat: number,
  headingDeg: number,
  fovDeg = 70,
  radiusMeters = 110,
  steps = 12
): GeoJSON.Feature<GeoJSON.Polygon> {
  const halfFov = Math.max(12, Math.min(150, fovDeg)) / 2;
  const metersPerDegLat = 111320;
  const metersPerDegLng = Math.max(1, 111320 * Math.cos((lat * Math.PI) / 180));

  const ring: number[][] = [[lng, lat]];
  for (let i = 0; i <= steps; i++) {
    const bearing = headingDeg - halfFov + (fovDeg * i) / steps;
    const rad = (bearing * Math.PI) / 180;
    const dLng = (radiusMeters * Math.sin(rad)) / metersPerDegLng;
    const dLat = (radiusMeters * Math.cos(rad)) / metersPerDegLat;
    ring.push([lng + dLng, lat + dLat]);
  }
  ring.push([lng, lat]);

  return {
    type: 'Feature',
    properties: { heading: normalizeYawDeg(headingDeg) },
    geometry: {
      type: 'Polygon',
      coordinates: [ring],
    },
  };
}

export function sortTourScenes(scenes: Tour360Scene[]): Tour360Scene[] {
  return [...scenes]
    .sort((a, b) => (a.orden ?? 0) - (b.orden ?? 0))
    .map((scene, idx) => ({ ...scene, orden: idx + 1 }));
}

export function validateHotspotTargetInTour(
  tour: Tour360Collection,
  sourceSceneId: string,
  targetSceneId: string
): boolean {
  if (!targetSceneId || targetSceneId === sourceSceneId) return false;
  return tour.escenas.some((s) => s.id === targetSceneId);
}

export function normalizeHotspots(raw: unknown, allowedSceneIds?: Set<string>): Tour360Hotspot[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item, idx) => {
      if (!item || typeof item !== 'object') return null;
      const obj = item as Record<string, unknown>;
      const targetId = String(obj.target_scene_id || '').trim();
      if (!targetId) return null;
      if (allowedSceneIds && !allowedSceneIds.has(targetId)) return null;
      return {
        id: String(obj.id || `hs_${idx + 1}`).trim(),
        pitch: clampPitchDeg(Number(obj.pitch ?? 0)),
        yaw: normalizeYawDeg(Number(obj.yaw ?? 0)),
        target_scene_id: targetId,
        label: typeof obj.label === 'string' ? obj.label.trim().slice(0, 80) : undefined,
      };
    })
    .filter(Boolean) as Tour360Hotspot[];
}

export function normalizeRecorridos360(raw: unknown): Tour360Collection[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item, idx) => {
      if (!item || typeof item !== 'object') return null;
      const obj = item as Record<string, unknown>;
      const rawScenes = Array.isArray(obj.escenas) ? obj.escenas : [];
      const parsedScenes: Tour360Scene[] = rawScenes
        .map((s, sIdx) => {
          if (!s || typeof s !== 'object') return null;
          const sc = s as Record<string, unknown>;
          const url = String(sc.url_360 || '').trim();
          if (!isSafe360MediaUrl(url)) return null;
          return {
            id: String(sc.id || `escena_${idx + 1}_${sIdx + 1}`).trim(),
            orden: Number.isFinite(Number(sc.orden)) ? Number(sc.orden) : sIdx + 1,
            titulo: String(sc.titulo || `Escena ${sIdx + 1}`).trim().slice(0, 120),
            descripcion_escena: String(sc.descripcion_escena || '').trim().slice(0, 320),
            url_360: url,
            north_offset: normalizeYawDeg(Number(sc.north_offset ?? 0)),
            hotspots: Array.isArray(sc.hotspots) ? (sc.hotspots as Tour360Hotspot[]) : [],
          };
        })
        .filter(Boolean) as Tour360Scene[];

      const sortedScenes = sortTourScenes(parsedScenes);
      const sceneIds = new Set(sortedScenes.map((s) => s.id));
      const cleanScenes = sortedScenes.map((s) => ({
        ...s,
        hotspots: normalizeHotspots(
          s.hotspots.filter((h) => h && h.target_scene_id !== s.id),
          sceneIds
        ),
      }));

      const portadaRaw = String(obj.portada_url || '').trim();
      const portadaUrl = isSafe360MediaUrl(portadaRaw)
        ? portadaRaw
        : cleanScenes[0]?.url_360 || '';

      return {
        id: String(obj.id || `recorrido_${idx + 1}`).trim(),
        titulo: String(obj.titulo || `Recorrido ${idx + 1}`).trim().slice(0, 120),
        categoria: String(obj.categoria || 'Predio').trim().slice(0, 40),
        descripcion: String(obj.descripcion || '').trim().slice(0, 400),
        portada_url: portadaUrl,
        escenas: cleanScenes,
      };
    })
    .filter(Boolean) as Tour360Collection[];
}

export function normalizePuntosMapa360(raw: unknown): PuntoMapa360[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item, idx) => {
      if (!item || typeof item !== 'object') return null;
      const obj = item as Record<string, unknown>;
      const lat = Number(obj.lat);
      const lng = Number(obj.lng);
      if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
        return null;
      }
      const url = String(obj.url_360 || '').trim();
      if (url && !isSafe360MediaUrl(url)) return null;
      const geoSource =
        obj.geo_source === 'exif' || obj.geo_source === 'filename' || obj.geo_source === 'manual'
          ? obj.geo_source
          : undefined;
      return {
        id: String(obj.id || `pin360_${idx + 1}`).trim(),
        titulo: String(obj.titulo || `Punto 360° #${idx + 1}`).trim().slice(0, 120),
        descripcion: typeof obj.descripcion === 'string' ? obj.descripcion.trim().slice(0, 240) : undefined,
        lat,
        lng,
        url_360: url,
        north_offset: normalizeYawDeg(Number(obj.north_offset ?? 0)),
        recorrido_id: typeof obj.recorrido_id === 'string' ? obj.recorrido_id.trim() : undefined,
        escena_id: typeof obj.escena_id === 'string' ? obj.escena_id.trim() : undefined,
        ...(geoSource ? { geo_source: geoSource } : {}),
      };
    })
    .filter(Boolean) as PuntoMapa360[];
}

export function getLote360Photos(lote: Partial<LoteRecord> | null | undefined): LoteFoto360[] {
  if (!lote) return [];
  let list: LoteFoto360[] = [];

  if (Array.isArray(lote.vista_360_fotos) && lote.vista_360_fotos.length > 0) {
    list = lote.vista_360_fotos;
  } else if (typeof lote.vista_360_fotos_json === 'string' && lote.vista_360_fotos_json.trim()) {
    try {
      const parsed = JSON.parse(lote.vista_360_fotos_json);
      if (Array.isArray(parsed)) list = parsed;
    } catch {
      list = [];
    }
  }

  const sanitized = list
    .map((item, idx) => {
      if (!item || typeof item !== 'object') return null;
      const url = String(item.url_360 || '').trim();
      if (!isSafe360MediaUrl(url)) return null;
      return {
        id: String(item.id || `lote360_${idx + 1}`).trim(),
        titulo: String(item.titulo || `Vista 360° #${idx + 1}`).trim().slice(0, 120),
        url_360: url,
        north_offset: normalizeYawDeg(Number(item.north_offset ?? 0)),
        created_at: item.created_at,
      };
    })
    .filter(Boolean) as LoteFoto360[];

  if (sanitized.length > 0) return sanitized;

  const singleUrl = String(lote.vista_360_url || '').trim();
  if (isSafe360MediaUrl(singleUrl)) {
    return [
      {
        id: `legacy_lote_${String(lote.numero_lote || '0')}`,
        titulo: `Panorámica 360° · Parcela #${String(lote.numero_lote || '').trim() || '—'}`,
        url_360: singleUrl,
        north_offset: 0,
      },
    ];
  }

  return [];
}

export interface Optimized360Result {
  blob: Blob;
  base64Data: string;
  contentType: 'image/webp' | 'image/jpeg';
  filename: string;
  width: number;
  height: number;
  originalSize: number;
  optimizedSize: number;
  resized: boolean;
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('No se pudo leer el archivo optimizado.'));
    reader.readAsDataURL(blob);
  });
}

async function loadImageSource(file: File): Promise<{
  source: CanvasImageSource;
  width: number;
  height: number;
  cleanup: () => void;
}> {
  if (typeof createImageBitmap === 'function') {
    const bitmap = await createImageBitmap(file);
    return {
      source: bitmap,
      width: bitmap.width,
      height: bitmap.height,
      cleanup: () => bitmap.close(),
    };
  }
  const objectUrl = URL.createObjectURL(file);
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      resolve({
        source: img,
        width: img.naturalWidth || img.width,
        height: img.naturalHeight || img.height,
        cleanup: () => URL.revokeObjectURL(objectUrl),
      });
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error(`No se pudo decodificar la imagen "${file.name}".`));
    };
    img.src = objectUrl;
  });
}

/**
 * Optimizes an equirectangular 360° photo directly in the browser via <canvas>
 * capped at 4096×2048 px (preserving aspect ratio, quality 0.86) before R2 upload.
 */
export async function optimize360ImageFile(
  file: File,
  options?: { maxWidth?: number; maxHeight?: number; quality?: number }
): Promise<Optimized360Result> {
  const maxWidth = options?.maxWidth ?? TOUR_360_MAX_WIDTH;
  const maxHeight = options?.maxHeight ?? TOUR_360_MAX_HEIGHT;
  const quality = options?.quality ?? TOUR_360_QUALITY;

  const loaded = await loadImageSource(file);
  try {
    const dims = computeTarget360Dimensions(loaded.width, loaded.height, maxWidth, maxHeight);
    const canvas = document.createElement('canvas');
    canvas.width = dims.width;
    canvas.height = dims.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('El navegador no soporta procesamiento de imágenes en Canvas.');

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(loaded.source, 0, 0, dims.width, dims.height);

    let contentType: 'image/webp' | 'image/jpeg' = 'image/webp';
    let blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/webp', quality)
    );

    if (!blob || blob.type !== 'image/webp') {
      contentType = 'image/jpeg';
      blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, 'image/jpeg', quality)
      );
    }

    if (!blob) {
      throw new Error('No se pudo comprimir la fotografía 360°.');
    }

    const baseName = sanitize360Filename(file.name);
    const filename =
      contentType === 'image/jpeg' ? baseName.replace(/\.webp$/i, '.jpg') : baseName;
    const base64Data = await blobToBase64(blob);

    return {
      blob,
      base64Data,
      contentType,
      filename,
      width: dims.width,
      height: dims.height,
      originalSize: file.size,
      optimizedSize: blob.size,
      resized: dims.resized,
    };
  } finally {
    loaded.cleanup();
  }
}

export interface Tour360QueueProgress {
  total: number;
  completed: number;
  currentIndex: number;
  currentFilename: string;
  stage: 'optimizing' | 'uploading' | 'done' | 'error';
  percent: number;
  originalSize?: number;
  optimizedSize?: number;
  dimensions?: string;
  error?: string;
}

export interface Tour360UploadedItem {
  url: string;
  r2_key?: string;
  filename: string;
  titulo: string;
  width: number;
  height: number;
  originalSize: number;
  optimizedSize: number;
}

/**
 * Optimizes and uploads 360° photographs strictly one-by-one in queue
 * with progress callbacks so mobile/desktop browsers never stall.
 */
export async function upload360Queue(
  files: File[],
  uploader: (optimized: Optimized360Result) => Promise<{ url: string; r2_key?: string }>,
  onProgress?: (progress: Tour360QueueProgress) => void
): Promise<{ uploaded: Tour360UploadedItem[]; errors: Array<{ filename: string; message: string }> }> {
  const uploaded: Tour360UploadedItem[] = [];
  const errors: Array<{ filename: string; message: string }> = [];
  const total = files.length;

  for (let i = 0; i < total; i++) {
    const file = files[i];
    try {
      onProgress?.({
        total,
        completed: i,
        currentIndex: i,
        currentFilename: file.name,
        stage: 'optimizing',
        percent: Math.round(((i + 0.15) / Math.max(1, total)) * 100),
      });

      const optimized = await optimize360ImageFile(file);

      onProgress?.({
        total,
        completed: i,
        currentIndex: i,
        currentFilename: optimized.filename,
        stage: 'uploading',
        percent: Math.round(((i + 0.55) / Math.max(1, total)) * 100),
        originalSize: optimized.originalSize,
        optimizedSize: optimized.optimizedSize,
        dimensions: `${optimized.width}×${optimized.height}`,
      });

      const res = await uploader(optimized);
      const niceTitle = file.name
        .replace(/\.[^.]+$/, '')
        .replace(/[_-]+/g, ' ')
        .trim()
        .slice(0, 80);

      uploaded.push({
        url: res.url,
        r2_key: res.r2_key,
        filename: optimized.filename,
        titulo: niceTitle || `Escena ${i + 1}`,
        width: optimized.width,
        height: optimized.height,
        originalSize: optimized.originalSize,
        optimizedSize: optimized.optimizedSize,
      });

      onProgress?.({
        total,
        completed: i + 1,
        currentIndex: i,
        currentFilename: optimized.filename,
        stage: 'done',
        percent: Math.round(((i + 1) / Math.max(1, total)) * 100),
        originalSize: optimized.originalSize,
        optimizedSize: optimized.optimizedSize,
        dimensions: `${optimized.width}×${optimized.height}`,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error al procesar/subir la foto 360°.';
      errors.push({ filename: file.name, message: msg });
      onProgress?.({
        total,
        completed: i + 1,
        currentIndex: i,
        currentFilename: file.name,
        stage: 'error',
        percent: Math.round(((i + 1) / Math.max(1, total)) * 100),
        error: msg,
      });
    }
  }

  return { uploaded, errors };
}

export function formatBytesCompact(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function getExteriorRing(geometry: ParcelaFeatureCollection['features'][number]['geometry'] | null | undefined): number[][] {
  if (!geometry || !Array.isArray(geometry.coordinates)) return [];
  if (geometry.type === 'Polygon') {
    const outer = (geometry.coordinates as number[][][])[0];
    return Array.isArray(outer) ? outer : [];
  }
  if (geometry.type === 'MultiPolygon') {
    const polys = geometry.coordinates as number[][][][];
    let bestRing: number[][] = [];
    let bestArea = -1;
    for (const poly of polys) {
      const outer = Array.isArray(poly?.[0]) ? poly[0] : [];
      if (outer.length < 3) continue;
      let area = 0;
      for (let i = 0; i < outer.length; i++) {
        const a = outer[i];
        const b = outer[(i + 1) % outer.length];
        if (!Array.isArray(a) || !Array.isArray(b)) continue;
        area += a[0] * b[1] - b[0] * a[1];
      }
      const absArea = Math.abs(area);
      if (absArea > bestArea) {
        bestArea = absArea;
        bestRing = outer;
      }
    }
    return bestRing;
  }
  return [];
}

function computeRingCentroid(ring: number[][]): [number, number] | null {
  const valid = ring.filter(
    (pt) => Array.isArray(pt) && pt.length >= 2 && Number.isFinite(pt[0]) && Number.isFinite(pt[1])
  );
  if (valid.length === 0) return null;

  let twiceArea = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < valid.length; i++) {
    const [x0, y0] = valid[i];
    const [x1, y1] = valid[(i + 1) % valid.length];
    const cross = x0 * y1 - x1 * y0;
    twiceArea += cross;
    cx += (x0 + x1) * cross;
    cy += (y0 + y1) * cross;
  }

  if (Math.abs(twiceArea) > 1e-12) {
    return [cx / (3 * twiceArea), cy / (3 * twiceArea)];
  }

  let sumX = 0;
  let sumY = 0;
  for (const [x, y] of valid) {
    sumX += x;
    sumY += y;
  }
  return [sumX / valid.length, sumY / valid.length];
}

export function computeParcelasBounds(
  geojson: ParcelaFeatureCollection | null | undefined
): [[number, number], [number, number]] | null {
  if (!geojson || !Array.isArray(geojson.features) || geojson.features.length === 0) {
    return null;
  }
  let minLng = Infinity;
  let minLat = Infinity;
  let maxLng = -Infinity;
  let maxLat = -Infinity;

  const visitCoord = (pt: unknown) => {
    if (!Array.isArray(pt) || pt.length < 2) return;
    const lng = Number(pt[0]);
    const lat = Number(pt[1]);
    if (!Number.isFinite(lng) || !Number.isFinite(lat)) return;
    if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return;
    if (lng < minLng) minLng = lng;
    if (lng > maxLng) maxLng = lng;
    if (lat < minLat) minLat = lat;
    if (lat > maxLat) maxLat = lat;
  };

  for (const feat of geojson.features) {
    const geom = feat?.geometry;
    if (!geom || !Array.isArray(geom.coordinates)) continue;
    if (geom.type === 'Polygon') {
      for (const ring of geom.coordinates as number[][][]) {
        if (!Array.isArray(ring)) continue;
        for (const pt of ring) visitCoord(pt);
      }
    } else if (geom.type === 'MultiPolygon') {
      for (const poly of geom.coordinates as number[][][][]) {
        if (!Array.isArray(poly)) continue;
        for (const ring of poly) {
          if (!Array.isArray(ring)) continue;
          for (const pt of ring) visitCoord(pt);
        }
      }
    }
  }

  if (!Number.isFinite(minLng) || !Number.isFinite(minLat) || !Number.isFinite(maxLng) || !Number.isFinite(maxLat)) {
    return null;
  }
  return [
    [minLng, minLat],
    [maxLng, maxLat],
  ];
}

export interface ParcelaLabelPointFeature {
  type: 'Feature';
  properties: {
    numero_lote: string;
    labelIcon: string;
  };
  geometry: {
    type: 'Point';
    coordinates: [number, number];
  };
}

export function buildParcelasLabelPoints(
  geojson: ParcelaFeatureCollection | null | undefined
): { type: 'FeatureCollection'; features: ParcelaLabelPointFeature[] } {
  if (!geojson || !Array.isArray(geojson.features) || geojson.features.length === 0) {
    return { type: 'FeatureCollection', features: [] };
  }

  const features: ParcelaLabelPointFeature[] = [];
  for (const feat of geojson.features) {
    const num = String(feat?.properties?.numero_lote ?? '').trim();
    if (!num) continue;
    const ring = getExteriorRing(feat?.geometry);
    const center = computeRingCentroid(ring);
    if (!center) continue;
    features.push({
      type: 'Feature',
      properties: {
        numero_lote: num,
        labelIcon: `admin-lot-label-${num}`,
      },
      geometry: {
        type: 'Point',
        coordinates: center,
      },
    });
  }

  return { type: 'FeatureCollection', features };
}

