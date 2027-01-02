import { jsonResponse } from '../../_utils/auth.js';
import {
  buildProjectR2Key,
  DEFAULT_CONECTIVIDAD_IMAGE,
  DEFAULT_HERO_IMAGE,
  DEFAULT_MARQUEE,
  DEFAULT_PUNTOS_INTERES,
  ensureMultiProyectoSchema,
  formatProyectoConfigFromRow,
  normalizeDomainHost,
  normalizeProyectoId,
  resolveProyectoRow,
} from '../../_utils/proyectos.js';
import {
  deletePostventaDocumento,
  deletePostventaExpediente,
  ensurePostventaSchema,
  getSqlErrorDetail,
  listPostventaDocumentos,
  listPostventaExpedientes,
  updatePostventaExpediente,
  uploadPostventaDocumento,
  upsertPostventaExpediente,
} from '../../_utils/postventa.js';

const VALID_ESTADOS = ['Disponible', 'Reservado', 'Vendido'];
const MAX_HERO_VIDEO_BYTES = 15 * 1024 * 1024; // 15 MB

function isSafeImageUrl(url) {
  if (!url) return true;
  if (url.startsWith('/') && !url.startsWith('//')) return true;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function isSafeVideoUrl(url) {
  if (!url) return true;
  if (url.startsWith('/') && !url.startsWith('//')) return true;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function hasValidMp4Signature(bytes) {
  // Los archivos ISO BMFF (.mp4 H.264/AAC) llevan la caja 'ftyp' en los bytes 4..7
  if (!(bytes instanceof Uint8Array) || bytes.byteLength < 12) return false;
  return (
    bytes[4] === 0x66 && // 'f'
    bytes[5] === 0x74 && // 't'
    bytes[6] === 0x79 && // 'y'
    bytes[7] === 0x70 // 'p'
  );
}

function detectAllowed360ImageType(bytes) {
  if (!(bytes instanceof Uint8Array) || bytes.byteLength < 12) return null;
  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { contentType: 'image/jpeg', ext: 'jpg' };
  }
  // WebP: RIFF....WEBP
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return { contentType: 'image/webp', ext: 'webp' };
  }
  return null;
}

function sanitizeTour360Fotos(raw) {
  if (!Array.isArray(raw)) return [];
  const clean = [];
  for (let i = 0; i < Math.min(raw.length, 30); i++) {
    const item = raw[i];
    if (!item || typeof item !== 'object') continue;
    const url = String(item.url_360 || '').trim().slice(0, 400);
    if (!url || !isSafeImageUrl(url)) continue;
    clean.push({
      id: String(item.id || `lote360_${Date.now()}_${i}`).trim().slice(0, 80),
      titulo: String(item.titulo || `Vista 360° #${i + 1}`).trim().slice(0, 120),
      url_360: url,
      north_offset: Number.isFinite(Number(item.north_offset))
        ? ((Number(item.north_offset) % 360) + 360) % 360
        : 0,
      created_at:
        typeof item.created_at === 'string' && item.created_at.trim()
          ? item.created_at.trim().slice(0, 40)
          : new Date().toISOString(),
    });
  }
  return clean;
}

function extractHeroVideoR2Key(url, proyectoId) {
  if (!url || typeof url !== 'string') return null;
  try {
    const parsed = new URL(url, 'https://amuley.local');
    const mediaParam = parsed.searchParams.get('media');
    if (!mediaParam) return null;
    const prefix = `proyectos/${proyectoId}/hero_video_`;
    if (
      mediaParam.startsWith(prefix) &&
      !mediaParam.includes('..') &&
      mediaParam.toLowerCase().endsWith('.mp4')
    ) {
      return mediaParam;
    }
  } catch {
    return null;
  }
  return null;
}

function round2(value) {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function parseSurfaceDecimal(raw) {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? round2(raw) : NaN;
  }
  if (typeof raw !== 'string') return NaN;
  let cleaned = raw.trim().replace(/\s+/g, '');
  if (!cleaned) return NaN;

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
  return Number.isFinite(parsed) ? round2(parsed) : NaN;
}

function normalizeEstadoLote(raw) {
  const s = String(raw ?? '').trim().toLowerCase();
  if (s.startsWith('reserv')) return 'Reservado';
  if (s.startsWith('vend')) return 'Vendido';
  return 'Disponible';
}

function normalizeNumeroLote(raw) {
  const stripped = String(raw ?? '')
    .replace(/^(?:lote|lotes|parcela|parcelas|hijuela|sitio|unidad|nro\.?|n[°ºo.]?|#)\s*/i, '')
    .trim();
  if (!stripped) return '';
  if (/^0+\d+$/.test(stripped)) {
    return String(parseInt(stripped, 10));
  }
  return stripped.slice(0, 32);
}

function computeGeoJsonCentroid(geojson) {
  let minLng = Infinity;
  let minLat = Infinity;
  let maxLng = -Infinity;
  let maxLat = -Infinity;

  const visit = (coords) => {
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
    if (feat?.geometry?.coordinates) {
      visit(feat.geometry.coordinates);
    }
  }

  if (
    !Number.isFinite(minLng) ||
    !Number.isFinite(maxLng) ||
    !Number.isFinite(minLat) ||
    !Number.isFinite(maxLat)
  ) {
    return { centroLat: -34.415, centroLng: -71.9857 };
  }

  return {
    centroLat: Math.round(((minLat + maxLat) / 2) * 1e6) / 1e6,
    centroLng: Math.round(((minLng + maxLng) / 2) * 1e6) / 1e6,
  };
}

export async function onRequestPost(context) {
  const { request, env, data } = context;

  if (!data.user) {
    return jsonResponse({ error: 'Acceso no autorizado.' }, 401);
  }
  if (!env.DB) {
    return jsonResponse({ error: 'Binding DB de Cloudflare D1 no configurado.' }, 503);
  }

  const rawContentType = String(request.headers.get('content-type') || '').toLowerCase();
  const isMultipart = rawContentType.includes('multipart/form-data');

  let body = {};
  let multipartFile = null;
  if (isMultipart) {
    try {
      const formData = await request.formData();
      const tipoField = formData.get('tipo');
      const pidField = formData.get('proyecto_id');
      const slugField = formData.get('proyecto');
      const fileField = formData.get('file') || formData.get('video');
      body = {
        tipo: typeof tipoField === 'string' ? tipoField : 'hero_upload_video',
        ...(typeof pidField === 'string' ? { proyecto_id: pidField } : {}),
        ...(typeof slugField === 'string' ? { proyecto: slugField } : {}),
      };
      if (fileField && typeof fileField === 'object' && typeof fileField.arrayBuffer === 'function') {
        multipartFile = fileField;
      }
    } catch {
      return jsonResponse({ error: 'Formulario multipart inválido.' }, 400);
    }
  } else {
    try {
      body = await request.json();
    } catch {
      return jsonResponse({ error: 'Cuerpo JSON inválido.' }, 400);
    }
  }

  await ensureMultiProyectoSchema(env.DB);

  const url = new URL(request.url);
  const explicitProyectoIdRaw = body?.proyecto_id ?? url.searchParams.get('proyecto_id');
  const explicitProyectoSlug = body?.proyecto ?? url.searchParams.get('proyecto');

  const rawTarget =
    explicitProyectoIdRaw !== undefined &&
    explicitProyectoIdRaw !== null &&
    String(explicitProyectoIdRaw).trim() !== ''
      ? String(explicitProyectoIdRaw).trim()
      : explicitProyectoSlug !== undefined &&
        explicitProyectoSlug !== null &&
        String(explicitProyectoSlug).trim() !== ''
      ? String(explicitProyectoSlug).trim()
      : '';

  let proyectoRow = null;
  if (rawTarget) {
    const rawTargetNum = /^\d+$/.test(rawTarget) ? Number(rawTarget) : -1;
    proyectoRow = await env.DB.prepare(
      `SELECT * FROM proyectos WHERE (id = ? OR id = ?) OR LOWER(slug) = LOWER(?) LIMIT 1`
    )
      .bind(rawTargetNum, rawTarget, rawTarget)
      .first();
  }
  if (!proyectoRow && (!rawTarget || rawTarget === '1' || rawTarget.toLowerCase() === 'amuley')) {
    const resolved = await resolveProyectoRow(env.DB, {
      proyectoIdParam: '1',
      includeInactive: true,
    });
    proyectoRow =
      resolved.row ||
      (await env.DB.prepare(`SELECT * FROM proyectos LIMIT 1`).first());
  }

  if (!proyectoRow) {
    return jsonResponse({ error: 'Parcelación / proyecto no encontrado.' }, 404);
  }

  const proyectoId = normalizeProyectoId(proyectoRow.id, 1);
  const tipo = String(body?.tipo || 'lote');
  const now = new Date().toISOString();

  if (tipo === 'hero_upload_video') {
    if (!env.MEDIA_BUCKET) {
      return jsonResponse({ error: 'Binding MEDIA_BUCKET R2 no configurado.' }, 503);
    }

    let videoBytes = null;
    if (multipartFile) {
      const fileType = String(multipartFile.type || '').trim().toLowerCase();
      const fileName = String(multipartFile.name || '').trim().toLowerCase();
      if (fileType && fileType !== 'video/mp4' && fileType !== 'application/octet-stream') {
        return jsonResponse(
          { error: 'Formato de video no soportado. Sube un archivo .mp4 (H.264).' },
          400
        );
      }
      if (fileName && !fileName.endsWith('.mp4')) {
        return jsonResponse(
          { error: 'El video de portada debe tener extensión .mp4 (H.264).' },
          400
        );
      }
      if (Number(multipartFile.size || 0) > MAX_HERO_VIDEO_BYTES) {
        return jsonResponse(
          { error: 'El video supera el tamaño máximo permitido de 15 MB.' },
          413
        );
      }
      videoBytes = new Uint8Array(await multipartFile.arrayBuffer());
    } else {
      const base64Data = String(body?.base64Data || '').trim();
      const fileType = String(body?.contentType || 'video/mp4').trim().toLowerCase();
      if (fileType !== 'video/mp4') {
        return jsonResponse(
          { error: 'Formato de video no soportado. Sube un archivo .mp4 (H.264).' },
          400
        );
      }
      if (!base64Data) {
        return jsonResponse({ error: 'Debes seleccionar un archivo .mp4 válido.' }, 400);
      }
      if (base64Data.length > Math.ceil((MAX_HERO_VIDEO_BYTES * 4) / 3) + 16) {
        return jsonResponse(
          { error: 'El video supera el tamaño máximo permitido de 15 MB.' },
          413
        );
      }
      let binary;
      try {
        binary = atob(base64Data);
      } catch {
        return jsonResponse({ error: 'Datos de video inválidos.' }, 400);
      }
      videoBytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        videoBytes[i] = binary.charCodeAt(i);
      }
    }

    if (!videoBytes || videoBytes.byteLength === 0) {
      return jsonResponse({ error: 'El archivo de video está vacío.' }, 400);
    }
    if (videoBytes.byteLength > MAX_HERO_VIDEO_BYTES) {
      return jsonResponse(
        { error: 'El video supera el tamaño máximo permitido de 15 MB.' },
        413
      );
    }
    if (!hasValidMp4Signature(videoBytes)) {
      return jsonResponse(
        { error: 'El archivo no parece ser un video MP4 válido (se requiere MP4 H.264).' },
        400
      );
    }

    const r2Key = `proyectos/${proyectoId}/hero_video_${Date.now()}.mp4`;
    await env.MEDIA_BUCKET.put(r2Key, videoBytes, {
      httpMetadata: { contentType: 'video/mp4' },
    });

    const previousVideoKey = extractHeroVideoR2Key(proyectoRow.hero_video_url, proyectoId);
    if (previousVideoKey && previousVideoKey !== r2Key) {
      try {
        await env.MEDIA_BUCKET.delete(previousVideoKey);
      } catch {
        // Ignorar error de limpieza no crítico
      }
    }

    const heroVideoUrl = `/api/proyecto?media=${encodeURIComponent(r2Key)}`;
    await env.DB.prepare(
      `UPDATE proyectos SET hero_video_url = ?, updated_at = ? WHERE (id = ? OR id = ?)`
    )
      .bind(heroVideoUrl, now, proyectoId, String(proyectoId))
      .run();

    const updatedRow = await env.DB.prepare(
      `SELECT * FROM proyectos WHERE (id = ? OR id = ?) LIMIT 1`
    )
      .bind(proyectoId, String(proyectoId))
      .first();

    return jsonResponse({
      ok: true,
      proyecto_id: proyectoId,
      r2_key: r2Key,
      hero_video_url: heroVideoUrl,
      size: videoBytes.byteLength,
      config: formatProyectoConfigFromRow(updatedRow || { ...proyectoRow, hero_video_url: heroVideoUrl }),
    });
  }

  if (tipo === 'tour360_upload_media') {
    if (!env.MEDIA_BUCKET) {
      return jsonResponse({ error: 'Binding MEDIA_BUCKET R2 no configurado.' }, 503);
    }

    const MAX_TOUR_IMAGE_BYTES = 15 * 1024 * 1024;
    let imgBytes = null;
    let rawName = 'panorama_360.webp';

    if (multipartFile) {
      rawName = String(multipartFile.name || 'panorama_360.webp');
      const fileType = String(multipartFile.type || '').trim().toLowerCase();
      if (
        fileType &&
        fileType !== 'image/webp' &&
        fileType !== 'image/jpeg' &&
        fileType !== 'image/jpg' &&
        fileType !== 'application/octet-stream'
      ) {
        return jsonResponse(
          { error: 'Formato no permitido. Sube una imagen equirectangular .webp o .jpg.' },
          400
        );
      }
      if (Number(multipartFile.size || 0) > MAX_TOUR_IMAGE_BYTES) {
        return jsonResponse(
          { error: 'La imagen supera el tamaño máximo permitido de 15 MB.' },
          413
        );
      }
      imgBytes = new Uint8Array(await multipartFile.arrayBuffer());
    } else {
      rawName = String(body?.filename || 'panorama_360.webp');
      const base64Data = String(body?.base64Data || '').trim();
      const fileType = String(body?.contentType || 'image/webp').trim().toLowerCase();
      if (fileType !== 'image/webp' && fileType !== 'image/jpeg' && fileType !== 'image/jpg') {
        return jsonResponse(
          { error: 'Formato no permitido. Sube una imagen equirectangular .webp o .jpg.' },
          400
        );
      }
      if (!base64Data) {
        return jsonResponse({ error: 'Debes seleccionar una fotografía 360° válida.' }, 400);
      }
      if (base64Data.length > Math.ceil((MAX_TOUR_IMAGE_BYTES * 4) / 3) + 16) {
        return jsonResponse(
          { error: 'La imagen supera el tamaño máximo permitido de 15 MB.' },
          413
        );
      }
      let binary;
      try {
        binary = atob(base64Data);
      } catch {
        return jsonResponse({ error: 'Datos de imagen inválidos.' }, 400);
      }
      imgBytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        imgBytes[i] = binary.charCodeAt(i);
      }
    }

    if (!imgBytes || imgBytes.byteLength === 0) {
      return jsonResponse({ error: 'El archivo de imagen está vacío.' }, 400);
    }
    if (imgBytes.byteLength > MAX_TOUR_IMAGE_BYTES) {
      return jsonResponse(
        { error: 'La imagen supera el tamaño máximo permitido de 15 MB.' },
        413
      );
    }

    const detected = detectAllowed360ImageType(imgBytes);
    if (!detected) {
      return jsonResponse(
        { error: 'El archivo no parece ser una imagen JPEG o WebP válida.' },
        400
      );
    }

    const safeBase = rawName
      .split(/[\\/]/)
      .pop()
      ?.replace(/\.[^.]+$/, '')
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 72) || 'panorama_360';
    const r2Key = buildProjectR2Key(
      proyectoId,
      'tour360',
      `${Date.now()}_${safeBase}.${detected.ext}`
    );

    await env.MEDIA_BUCKET.put(r2Key, imgBytes, {
      httpMetadata: { contentType: detected.contentType },
    });

    const mediaUrl = `/api/proyecto?media=${encodeURIComponent(r2Key)}`;
    return jsonResponse({
      ok: true,
      proyecto_id: proyectoId,
      r2_key: r2Key,
      url: mediaUrl,
      content_type: detected.contentType,
      size: imgBytes.byteLength,
    });
  }

  if (tipo === 'lote') {
    const numeroLote = String(body?.numero_lote || '').trim();
    if (!numeroLote) {
      return jsonResponse({ error: 'Número de lote requerido.' }, 400);
    }

    let current = await env.DB.prepare(
      `SELECT * FROM parcelas
       WHERE TRIM(numero_lote) = TRIM(?)
         AND (proyecto_id = ? OR (? = 1 AND proyecto_id IS NULL))
       LIMIT 1`
    )
      .bind(numeroLote, proyectoId, proyectoId)
      .first();

    if (!current && proyectoId === 1) {
      const hasAnyForMain = await env.DB.prepare(
        `SELECT 1 AS ok FROM parcelas WHERE proyecto_id = ? LIMIT 1`
      )
        .bind(proyectoId)
        .first();
      if (!hasAnyForMain) {
        current = await env.DB.prepare(
          `SELECT * FROM parcelas WHERE TRIM(numero_lote) = TRIM(?) LIMIT 1`
        )
          .bind(numeroLote)
          .first();
      }
    }

    if (!current) {
      return jsonResponse({ error: `Parcela #${numeroLote} no encontrada.` }, 404);
    }

    const estado = normalizeEstadoLote(
      body?.estado !== undefined ? body.estado : current.estado
    );
    if (!VALID_ESTADOS.includes(estado)) {
      return jsonResponse({ error: 'Estado inválido.' }, 400);
    }

    const precioModoMaster =
      body?.precio_modo_master === 'clp' || body?.precio_modo_master === 'uf'
        ? body.precio_modo_master
        : String(current.precio_modo_master || 'uf');

    const precioClp =
      body?.precio_clp !== undefined ? Number(body.precio_clp) : Number(current.precio_clp);
    const precioUf =
      body?.precio_uf !== undefined ? Number(body.precio_uf) : Number(current.precio_uf);
    const superficieM2 =
      body?.superficie_m2 !== undefined
        ? parseSurfaceDecimal(body.superficie_m2)
        : parseSurfaceDecimal(current.superficie_m2);
    const servidumbreM2 =
      body?.superficie_servidumbre_m2 !== undefined
        ? parseSurfaceDecimal(body.superficie_servidumbre_m2)
        : parseSurfaceDecimal(current.superficie_servidumbre_m2 ?? 0);
    const computedUtil = Math.max(0, round2(superficieM2 - servidumbreM2));
    const utilM2 =
      body?.superficie_util_m2 !== undefined
        ? parseSurfaceDecimal(body.superficie_util_m2)
        : computedUtil;
    const cotaMinM =
      body?.cota_min_m !== undefined ? Number(body.cota_min_m) : Number(current.cota_min_m);
    const cotaMaxM =
      body?.cota_max_m !== undefined ? Number(body.cota_max_m) : Number(current.cota_max_m);
    const pendientePct =
      body?.pendiente_pct !== undefined
        ? Number(body.pendiente_pct)
        : Number(current.pendiente_pct);

    if (
      !Number.isFinite(precioClp) ||
      precioClp < 0 ||
      !Number.isFinite(precioUf) ||
      precioUf < 0 ||
      !Number.isFinite(superficieM2) ||
      superficieM2 <= 0 ||
      !Number.isFinite(servidumbreM2) ||
      servidumbreM2 < 0 ||
      !Number.isFinite(utilM2) ||
      utilM2 < 0 ||
      !Number.isFinite(cotaMinM) ||
      !Number.isFinite(cotaMaxM) ||
      !Number.isFinite(pendientePct) ||
      pendientePct < 0
    ) {
      return jsonResponse({ error: 'Valores numéricos inválidos.' }, 400);
    }

    const rolSii =
      typeof body?.rol_sii === 'string' && body.rol_sii.trim()
        ? body.rol_sii.trim().slice(0, 40)
        : String(current.rol_sii);
    const orientacion =
      typeof body?.orientacion === 'string' && body.orientacion.trim()
        ? body.orientacion.trim().slice(0, 120)
        : String(current.orientacion);
    const topografia =
      typeof body?.topografia === 'string' && body.topografia.trim()
        ? body.topografia.trim().slice(0, 120)
        : String(current.topografia);
    const hasVista360FotosUpdate = Array.isArray(body?.vista_360_fotos);
    const nextVista360Fotos = hasVista360FotosUpdate
      ? sanitizeTour360Fotos(body.vista_360_fotos)
      : (() => {
          if (typeof current.vista_360_fotos_json === 'string' && current.vista_360_fotos_json.trim()) {
            try {
              const parsed = JSON.parse(current.vista_360_fotos_json);
              if (Array.isArray(parsed)) return sanitizeTour360Fotos(parsed);
            } catch {
              return [];
            }
          }
          return [];
        })();
    const vista360 =
      typeof body?.vista_360_url === 'string'
        ? body.vista_360_url.trim().slice(0, 400)
        : hasVista360FotosUpdate
          ? nextVista360Fotos[0]?.url_360 || ''
          : String(current.vista_360_url || '');
    if (!isSafeImageUrl(vista360)) {
      return jsonResponse({ error: 'URL de vista 360 inválida.' }, 400);
    }
    const notas =
      typeof body?.notas === 'string'
        ? body.notas.trim().slice(0, 500)
        : String(current.notas || '');

    let nextFechaReserva = null;
    if (estado === 'Reservado') {
      if (typeof body?.fecha_reserva === 'string' && body.fecha_reserva.trim()) {
        nextFechaReserva = body.fecha_reserva.trim();
      } else if (String(current.estado) !== 'Reservado') {
        nextFechaReserva = now;
      } else {
        nextFechaReserva = current.fecha_reserva || now;
      }
    }

    const hasReservadaPorEmail = Object.prototype.hasOwnProperty.call(
      current,
      'reservada_por_email'
    );
    const hasVista360FotosCol = Object.prototype.hasOwnProperty.call(
      current,
      'vista_360_fotos_json'
    );
    const clearReservaExtraSql =
      estado === 'Disponible' && hasReservadaPorEmail ? ', reservada_por_email = NULL' : '';
    const vista360FotosSql = hasVista360FotosCol ? ', vista_360_fotos_json = ?' : '';
    const vista360FotosSelectSql = hasVista360FotosCol ? ', vista_360_fotos_json' : '';

    const rowPk = current.id;
    const hasRowPk = rowPk !== undefined && rowPk !== null;
    const whereClause = hasRowPk ? 'WHERE id = ?' : 'WHERE TRIM(numero_lote) = TRIM(?)';
    const whereBind = hasRowPk ? rowPk : String(current.numero_lote);

    const updateBinds = [
      rolSii,
      estado,
      Math.round(precioClp),
      Math.round(precioUf * 100) / 100,
      precioModoMaster,
      round2(superficieM2),
      Math.max(0, round2(utilM2)),
      Math.max(0, round2(servidumbreM2)),
      orientacion,
      topografia,
      Math.round(cotaMinM),
      Math.round(cotaMaxM),
      Math.round(pendientePct * 10) / 10,
      vista360,
      ...(hasVista360FotosCol ? [JSON.stringify(nextVista360Fotos)] : []),
      notas,
      estado === 'Disponible' ? null : nextFechaReserva,
      now,
      whereBind,
    ];

    let updated = null;
    try {
      await env.DB.prepare(
        `UPDATE parcelas
         SET rol_sii = ?, estado = ?, precio_clp = ?, precio_uf = ?, precio_modo_master = ?, superficie_m2 = ?,
             superficie_util_m2 = ?, superficie_servidumbre_m2 = ?,
             orientacion = ?, topografia = ?, cota_min_m = ?, cota_max_m = ?,
             pendiente_pct = ?, vista_360_url = ?${vista360FotosSql}, notas = ?, fecha_reserva = ?${clearReservaExtraSql}, updated_at = ?
         ${whereClause}`
      )
        .bind(...updateBinds)
        .run();

      updated = await env.DB.prepare(
        `SELECT numero_lote, rol_sii, estado, precio_clp, precio_uf, precio_modo_master, superficie_m2,
                superficie_util_m2, superficie_servidumbre_m2,
                orientacion, topografia, cota_min_m, cota_max_m, pendiente_pct,
                rol_propio, vista_360_url${vista360FotosSelectSql}, notas, fecha_reserva, updated_at
         FROM parcelas
         ${whereClause}
         LIMIT 1`
      )
        .bind(whereBind)
        .first();
    } catch (err) {
      return jsonResponse({ error: err?.message || String(err) }, 500);
    }

    if (!updated || !updated.numero_lote) {
      return jsonResponse(
        { error: 'No se pudo confirmar la actualización de la parcela en D1.' },
        500
      );
    }

    return jsonResponse({
      ok: true,
      proyecto_id: proyectoId,
      lote: {
        ...updated,
        vista_360_fotos: nextVista360Fotos,
        precio_modo_master: updated.precio_modo_master || 'uf',
        superficie_m2: round2(Number(updated.superficie_m2 ?? superficieM2)),
        superficie_util_m2: Math.max(0, round2(Number(updated.superficie_util_m2 ?? utilM2))),
        superficie_servidumbre_m2: Math.max(
          0,
          round2(Number(updated.superficie_servidumbre_m2 ?? servidumbreM2))
        ),
        rol_propio: Boolean(updated.rol_propio),
        fecha_reserva:
          updated.estado === 'Reservado'
            ? updated.fecha_reserva || updated.updated_at || now
            : null,
      },
    });
  }

  if (tipo === 'lotes_batch') {
    const updates = Array.isArray(body?.updates) ? body.updates : [];
    if (updates.length === 0) {
      return jsonResponse({ error: 'Lista de actualizaciones vacía.' }, 400);
    }

    let existingRows = await env.DB.prepare(
      `SELECT numero_lote FROM parcelas
       WHERE (proyecto_id = ? OR (? = 1 AND proyecto_id IS NULL))`
    )
      .bind(proyectoId, proyectoId)
      .all();
    if (proyectoId === 1 && (!existingRows.results || existingRows.results.length === 0)) {
      const fallbackExisting = await env.DB.prepare(`SELECT numero_lote FROM parcelas`).all();
      if (fallbackExisting.results && fallbackExisting.results.length > 0) {
        existingRows = fallbackExisting;
      }
    }

    const canonicalLotByLower = new Map();
    for (const row of existingRows.results || []) {
      const lotNum = String(row.numero_lote || '').trim();
      if (lotNum) {
        canonicalLotByLower.set(lotNum.toLowerCase(), lotNum);
      }
    }

    const statements = [];
    for (const item of updates) {
      const rawNum = String(item.numero_lote || '').trim();
      if (!rawNum) continue;
      const canonicalNum = canonicalLotByLower.get(rawNum.toLowerCase());
      if (!canonicalNum) continue;

      const patch = item.patch || {};
      const setClauses = [];
      const bindings = [];

      if (patch.rol_sii !== undefined) {
        const nextRol = String(patch.rol_sii).trim().slice(0, 40);
        if (nextRol) {
          setClauses.push('rol_sii = ?');
          bindings.push(nextRol);
        }
      }

      if (patch.superficie_m2 !== undefined) {
        const val = parseSurfaceDecimal(patch.superficie_m2);
        if (!Number.isFinite(val) || val <= 0) {
          return jsonResponse(
            { error: `Superficie total inválida para Parcela #${canonicalNum}.` },
            400
          );
        }
        setClauses.push('superficie_m2 = ?');
        bindings.push(round2(val));
      }

      if (patch.superficie_util_m2 !== undefined) {
        const val = parseSurfaceDecimal(patch.superficie_util_m2);
        if (!Number.isFinite(val) || val < 0) {
          return jsonResponse(
            { error: `Superficie útil inválida para Parcela #${canonicalNum}.` },
            400
          );
        }
        setClauses.push('superficie_util_m2 = ?');
        bindings.push(Math.max(0, round2(val)));
      }

      if (patch.superficie_servidumbre_m2 !== undefined) {
        const val = parseSurfaceDecimal(patch.superficie_servidumbre_m2);
        if (!Number.isFinite(val) || val < 0) {
          return jsonResponse(
            { error: `Superficie de servidumbre inválida para Parcela #${canonicalNum}.` },
            400
          );
        }
        setClauses.push('superficie_servidumbre_m2 = ?');
        bindings.push(Math.max(0, round2(val)));
      }

      if (patch.precio_clp !== undefined) {
        const val = Number(patch.precio_clp);
        if (!Number.isFinite(val) || val < 0) {
          return jsonResponse(
            { error: `Precio CLP inválido para Parcela #${canonicalNum}.` },
            400
          );
        }
        setClauses.push('precio_clp = ?');
        bindings.push(Math.round(val));
      }

      if (patch.precio_uf !== undefined) {
        const val = Number(patch.precio_uf);
        if (!Number.isFinite(val) || val < 0) {
          return jsonResponse(
            { error: `Precio UF inválido para Parcela #${canonicalNum}.` },
            400
          );
        }
        setClauses.push('precio_uf = ?');
        bindings.push(round2(val));
      }

      if (patch.precio_modo_master === 'uf' || patch.precio_modo_master === 'clp') {
        setClauses.push('precio_modo_master = ?');
        bindings.push(patch.precio_modo_master);
      }

      if (patch.cota_min_m !== undefined) {
        const val = Number(patch.cota_min_m);
        if (!Number.isFinite(val)) {
          return jsonResponse(
            { error: `Cota mínima inválida para Parcela #${canonicalNum}.` },
            400
          );
        }
        setClauses.push('cota_min_m = ?');
        bindings.push(Math.round(val));
      }

      if (patch.cota_max_m !== undefined) {
        const val = Number(patch.cota_max_m);
        if (!Number.isFinite(val)) {
          return jsonResponse(
            { error: `Cota máxima inválida para Parcela #${canonicalNum}.` },
            400
          );
        }
        setClauses.push('cota_max_m = ?');
        bindings.push(Math.round(val));
      }

      if (patch.pendiente_pct !== undefined) {
        const val = Number(patch.pendiente_pct);
        if (!Number.isFinite(val) || val < 0) {
          return jsonResponse(
            { error: `Pendiente inválida para Parcela #${canonicalNum}.` },
            400
          );
        }
        setClauses.push('pendiente_pct = ?');
        bindings.push(Math.round(val * 10) / 10);
      }

      if (patch.topografia !== undefined) {
        const nextTopo = String(patch.topografia).trim().slice(0, 120);
        if (nextTopo) {
          setClauses.push('topografia = ?');
          bindings.push(nextTopo);
        }
      }

      if (patch.orientacion !== undefined) {
        const nextOrient = String(patch.orientacion).trim().slice(0, 120);
        if (nextOrient) {
          setClauses.push('orientacion = ?');
          bindings.push(nextOrient);
        }
      }

      if (setClauses.length > 0) {
        setClauses.push('updated_at = ?');
        bindings.push(now, canonicalNum, proyectoId, proyectoId);
        statements.push(
          env.DB.prepare(
            `UPDATE parcelas
             SET ${setClauses.join(', ')}
             WHERE TRIM(numero_lote) = TRIM(?)
               AND (proyecto_id = ? OR (? = 1 AND proyecto_id IS NULL))`
          ).bind(...bindings)
        );
      }
    }

    if (statements.length > 0) {
      await env.DB.batch(statements);
    }

    let all = await env.DB.prepare(
      `SELECT *
       FROM parcelas
       WHERE (proyecto_id = ? OR (? = 1 AND proyecto_id IS NULL))
       ORDER BY CAST(numero_lote AS INTEGER) ASC, numero_lote ASC`
    )
      .bind(proyectoId, proyectoId)
      .all();
    if (proyectoId === 1 && (!all.results || all.results.length === 0)) {
      const fallbackAll = await env.DB.prepare(
        `SELECT *
         FROM parcelas
         ORDER BY CAST(numero_lote AS INTEGER) ASC, numero_lote ASC`
      ).all();
      if (fallbackAll.results && fallbackAll.results.length > 0) {
        all = fallbackAll;
      }
    }

    const mapped = (all.results || []).map((row) => {
      const estadoNorm = normalizeEstadoLote(row.estado);
      return {
        ...row,
        numero_lote: normalizeNumeroLote(row.numero_lote) || String(row.numero_lote ?? '').trim(),
        estado: estadoNorm,
        precio_modo_master: row.precio_modo_master || 'uf',
        superficie_m2: round2(Number(row.superficie_m2)),
        superficie_util_m2: Math.max(0, round2(Number(row.superficie_util_m2))),
        superficie_servidumbre_m2: Math.max(0, round2(Number(row.superficie_servidumbre_m2 || 0))),
        rol_propio: Boolean(row.rol_propio),
        fecha_reserva:
          estadoNorm === 'Reservado'
            ? row.fecha_reserva || row.updated_at || now
            : null,
      };
    });

    return jsonResponse({ ok: true, proyecto_id: proyectoId, updatedCount: statements.length, lotes: mapped });
  }

  if (tipo === 'proyecto') {
    const current = proyectoRow;

    const brandName =
      typeof body?.brand_name === 'string' && body.brand_name.trim()
        ? body.brand_name.trim().slice(0, 80)
        : String(current.brand_name);
    const brandSubtitle =
      typeof body?.brand_subtitle === 'string' && body.brand_subtitle.trim()
        ? body.brand_subtitle.trim().slice(0, 120)
        : String(current.brand_subtitle);
    const brandColor =
      typeof body?.brand_color === 'string' && /^#[0-9A-Fa-f]{6}$/.test(body.brand_color)
        ? body.brand_color
        : String(current.brand_color);
    const whatsappNumber =
      typeof body?.whatsapp_number === 'string' && body.whatsapp_number.trim()
        ? body.whatsapp_number.replace(/[^\d]/g, '').slice(0, 18) ||
          String(current.whatsapp_number)
        : String(current.whatsapp_number);
    const projectDesc =
      typeof body?.project_desc === 'string' && body.project_desc.trim()
        ? body.project_desc.trim().slice(0, 400)
        : String(current.project_desc);
    const projectLegal =
      typeof body?.project_legal === 'string' && body.project_legal.trim()
        ? body.project_legal.trim().slice(0, 200)
        : String(current.project_legal);
    const marqueeText =
      typeof body?.marquee_text === 'string'
        ? body.marquee_text.trim().slice(0, 240) || DEFAULT_MARQUEE
        : String(current.marquee_text || DEFAULT_MARQUEE);
    const rawHeroImage =
      typeof body?.hero_image_url === 'string'
        ? body.hero_image_url.trim().slice(0, 400) || DEFAULT_HERO_IMAGE
        : String(current.hero_image_url || DEFAULT_HERO_IMAGE);
    if (!isSafeImageUrl(rawHeroImage)) {
      return jsonResponse({ error: 'URL de fotografía de portada inválida.' }, 400);
    }
    const rawHeroVideo =
      typeof body?.hero_video_url === 'string'
        ? body.hero_video_url.trim().slice(0, 400)
        : String(current.hero_video_url || '').trim();
    if (!isSafeVideoUrl(rawHeroVideo)) {
      return jsonResponse({ error: 'URL de video de portada inválida.' }, 400);
    }
    const rawConectividadImage =
      typeof body?.conectividad_image_url === 'string'
        ? body.conectividad_image_url.trim().slice(0, 400) || DEFAULT_CONECTIVIDAD_IMAGE
        : String(current.conectividad_image_url || DEFAULT_CONECTIVIDAD_IMAGE);
    if (!isSafeImageUrl(rawConectividadImage)) {
      return jsonResponse({ error: 'URL de fotografía de conectividad inválida.' }, 400);
    }

    let rawLogoUrl =
      body?.logo_url !== undefined
        ? String(body.logo_url || '').trim().slice(0, 400)
        : String(current.logo_url || '');
    if (rawLogoUrl && !isSafeImageUrl(rawLogoUrl)) {
      return jsonResponse({ error: 'URL de logo personalizado inválida.' }, 400);
    }
    if (rawLogoUrl && /\/api\/proyecto\?media=proyectos(%2F|\/)\d+(%2F|\/)logo(?:$|[&#])/i.test(rawLogoUrl)) {
      const hasVersion = /[?&]v=\d+/.test(rawLogoUrl);
      if (!hasVersion) {
        const currentLogo = String(current.logo_url || '').trim();
        rawLogoUrl = /[?&]v=\d+/.test(currentLogo)
          ? currentLogo
          : `${rawLogoUrl}${rawLogoUrl.includes('?') ? '&' : '?'}v=${Date.now()}`;
      }
    }
    const contactEmail =
      typeof body?.contact_email === 'string'
        ? body.contact_email.trim().slice(0, 120)
        : String(current.contact_email || '');
    const activoFlag =
      body?.activo !== undefined
        ? body.activo === true || body.activo === 1 || body.activo === '1' || body.activo === 'true'
          ? 1
          : 0
        : current.activo === undefined || current.activo === null
        ? 1
        : Number(current.activo) === 1
        ? 1
        : 0;

    const comuna =
      typeof body?.comuna === 'string' && body.comuna.trim()
        ? body.comuna.trim().slice(0, 80)
        : String(current.comuna || 'Pichilemu');
    const region =
      typeof body?.region === 'string' && body.region.trim()
        ? body.region.trim().slice(0, 80)
        : String(current.region || "O'Higgins");
    const sector =
      typeof body?.sector === 'string' && body.sector.trim()
        ? body.sector.trim().slice(0, 80)
        : String(current.sector || '');

    let dominioPersonalizado = String(current.dominio_personalizado || '');
    if (body?.dominio_personalizado !== undefined) {
      const rawDom = String(body.dominio_personalizado || '').trim();
      if (!rawDom) {
        dominioPersonalizado = '';
      } else {
        const cleanDom = normalizeDomainHost(rawDom);
        if (!cleanDom) {
          return jsonResponse({ error: 'Dominio personalizado inválido.' }, 400);
        }
        const dupDom = await env.DB.prepare(
          `SELECT id FROM proyectos WHERE LOWER(TRIM(dominio_personalizado)) = LOWER(?) AND id != ? AND id != ? LIMIT 1`
        )
          .bind(cleanDom, proyectoId, String(proyectoId))
          .first();
        if (dupDom) {
          return jsonResponse(
            { error: `El dominio "${cleanDom}" ya está asignado a otro proyecto.` },
            409
          );
        }
        dominioPersonalizado = cleanDom;
      }
    }

    const costEscritura =
      body?.cost_escritura !== undefined && Number.isFinite(Number(body.cost_escritura))
        ? Math.max(0, Math.round(Number(body.cost_escritura)))
        : Number(current.cost_escritura);
    const costAgua =
      body?.cost_agua !== undefined && Number.isFinite(Number(body.cost_agua))
        ? Math.max(0, Math.round(Number(body.cost_agua)))
        : Number(current.cost_agua);
    const costFosa =
      body?.cost_fosa !== undefined && Number.isFinite(Number(body.cost_fosa))
        ? Math.max(0, Math.round(Number(body.cost_fosa)))
        : Number(current.cost_fosa);
    const costCerco =
      body?.cost_cerco !== undefined && Number.isFinite(Number(body.cost_cerco))
        ? Math.max(0, Math.round(Number(body.cost_cerco)))
        : Number(current.cost_cerco);

    const pozoProfBaseM =
      body?.pozo_profundidad_base_m !== undefined &&
      Number.isFinite(Number(body.pozo_profundidad_base_m))
        ? Math.max(1, round2(Number(body.pozo_profundidad_base_m)))
        : Number(current.pozo_profundidad_base_m ?? 25);
    const pozoFactorGradiente =
      body?.pozo_factor_gradiente !== undefined &&
      Number.isFinite(Number(body.pozo_factor_gradiente))
        ? Math.max(0, round2(Number(body.pozo_factor_gradiente)))
        : Number(current.pozo_factor_gradiente ?? 0.75);
    const pozoCostoMetroClp =
      body?.pozo_costo_metro_clp !== undefined &&
      Number.isFinite(Number(body.pozo_costo_metro_clp))
        ? Math.max(0, Math.round(Number(body.pozo_costo_metro_clp)))
        : Number(current.pozo_costo_metro_clp ?? 120000);
    const cierreCostoMetroClp =
      body?.cierre_costo_metro_clp !== undefined &&
      Number.isFinite(Number(body.cierre_costo_metro_clp))
        ? Math.max(0, Math.round(Number(body.cierre_costo_metro_clp)))
        : Number(current.cierre_costo_metro_clp ?? 12000);

    let nextPuntosInteres = DEFAULT_PUNTOS_INTERES;
    if (Array.isArray(body?.puntos_interes)) {
      nextPuntosInteres = body.puntos_interes
        .slice(0, 12)
        .map((item, idx) => ({
          id: String(item?.id || `poi_${idx + 1}`).slice(0, 40),
          nombre: String(item?.nombre || '').trim().slice(0, 120),
          distancia_km: Number.isFinite(Number(item?.distancia_km))
            ? Math.max(0, round2(Number(item.distancia_km)))
            : 0,
          tiempo_min: Number.isFinite(Number(item?.tiempo_min))
            ? Math.max(0, Math.round(Number(item.tiempo_min)))
            : 0,
          descripcion: String(item?.descripcion || '').trim().slice(0, 220),
        }))
        .filter((item) => item.nombre.length > 0);
    } else if (
      typeof current.puntos_interes_json === 'string' &&
      current.puntos_interes_json.trim()
    ) {
      try {
        const parsed = JSON.parse(current.puntos_interes_json);
        if (Array.isArray(parsed) && parsed.length > 0) {
          nextPuntosInteres = parsed;
        }
      } catch {
        nextPuntosInteres = DEFAULT_PUNTOS_INTERES;
      }
    }
    const puntosInteresJson = JSON.stringify(nextPuntosInteres);

    let nextCompraTranquilidad = null;
    if (body?.compra_tranquilidad && typeof body.compra_tranquilidad === 'object') {
      nextCompraTranquilidad = body.compra_tranquilidad;
    } else if (
      typeof current.compra_tranquilidad_json === 'string' &&
      current.compra_tranquilidad_json.trim()
    ) {
      try {
        nextCompraTranquilidad = JSON.parse(current.compra_tranquilidad_json);
      } catch {
        nextCompraTranquilidad = null;
      }
    }
    const compraTranquilidadJson = nextCompraTranquilidad
      ? JSON.stringify(nextCompraTranquilidad)
      : '';

    let nextContenidoWeb = null;
    if (body?.contenido_web && typeof body.contenido_web === 'object') {
      nextContenidoWeb = body.contenido_web;
    } else if (
      typeof current.contenido_web_json === 'string' &&
      current.contenido_web_json.trim()
    ) {
      try {
        nextContenidoWeb = JSON.parse(current.contenido_web_json);
      } catch {
        nextContenidoWeb = null;
      }
    }
    const contenidoWebJson = nextContenidoWeb ? JSON.stringify(nextContenidoWeb) : '';

    let nextVideosPromocionales = [];
    if (Array.isArray(body?.videos_promocionales)) {
      nextVideosPromocionales = body.videos_promocionales;
    } else if (
      typeof current.videos_promocionales_json === 'string' &&
      current.videos_promocionales_json.trim()
    ) {
      try {
        nextVideosPromocionales = JSON.parse(current.videos_promocionales_json);
      } catch {
        nextVideosPromocionales = [];
      }
    }
    const videosPromocionalesJson = JSON.stringify(nextVideosPromocionales);

    const ALLOWED_THEME_KEYS = [
      'brand_primary',
      'brand_accent',
      'brand_bg',
      'brand_surface',
      'brand_text',
      'brand_btn_text',
      'header_bg',
      'marquee_bg',
      'marquee_text',
      'huincha_bg',
      'huincha_text',
      'huincha_btn_bg',
      'huincha_btn_text',
      'chat_header_bg',
      'visitas_btn_bg',
      'visitas_btn_text',
      'color_disponible',
      'color_reservada',
      'color_vendida',
    ];
    let existingConfigJson = {};
    if (typeof current.config_json === 'string' && current.config_json.trim()) {
      try {
        const parsedExistingCfg = JSON.parse(current.config_json);
        if (parsedExistingCfg && typeof parsedExistingCfg === 'object' && !Array.isArray(parsedExistingCfg)) {
          existingConfigJson = parsedExistingCfg;
        }
      } catch {
        existingConfigJson = {};
      }
    }
    let existingThemeColors = {};
    if (typeof current.theme_colors_json === 'string' && current.theme_colors_json.trim()) {
      try {
        const parsedExistingTheme = JSON.parse(current.theme_colors_json);
        if (parsedExistingTheme && typeof parsedExistingTheme === 'object' && !Array.isArray(parsedExistingTheme)) {
          existingThemeColors = parsedExistingTheme;
        }
      } catch {
        existingThemeColors = {};
      }
    } else if (existingConfigJson.tema && typeof existingConfigJson.tema === 'object') {
      existingThemeColors = { ...existingConfigJson.tema };
    }

    let incomingThemeObj = null;
    if (typeof body?.theme_colors_json === 'string' && body.theme_colors_json.trim()) {
      try {
        const parsed = JSON.parse(body.theme_colors_json);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          incomingThemeObj = parsed;
        }
      } catch {
        return jsonResponse({ error: 'Formato inválido en theme_colors_json.' }, 400);
      }
    } else if (
      body?.theme_colors_json &&
      typeof body.theme_colors_json === 'object' &&
      !Array.isArray(body.theme_colors_json)
    ) {
      incomingThemeObj = body.theme_colors_json;
    }

    const bodyCfgTema =
      body?.config_json &&
      typeof body.config_json === 'object' &&
      !Array.isArray(body.config_json) &&
      body.config_json.tema &&
      typeof body.config_json.tema === 'object'
        ? body.config_json.tema
        : null;

    const mergedRawTema =
      incomingThemeObj || bodyCfgTema
        ? { ...(bodyCfgTema || {}), ...(incomingThemeObj || {}) }
        : null;

    const nextConfigJson = { ...existingConfigJson };
    let nextThemeColors = { ...existingThemeColors };
    if (mergedRawTema) {
      const sanitizedTema = { ...existingThemeColors };
      for (const key of ALLOWED_THEME_KEYS) {
        const rawVal = mergedRawTema[key];
        if (typeof rawVal === 'string' && /^#[0-9A-Fa-f]{6}$/.test(rawVal.trim())) {
          sanitizedTema[key] = rawVal.trim().toUpperCase();
        }
      }
      nextThemeColors = sanitizedTema;
      nextConfigJson.tema = sanitizedTema;
    }
    const themeColorsJsonStr =
      Object.keys(nextThemeColors).length > 0 ? JSON.stringify(nextThemeColors) : '';
    const configJsonStr =
      Object.keys(nextConfigJson).length > 0 ? JSON.stringify(nextConfigJson) : '';
    const effectiveBrandColor =
      nextThemeColors &&
      typeof nextThemeColors.brand_primary === 'string' &&
      /^#[0-9A-Fa-f]{6}$/.test(nextThemeColors.brand_primary)
        ? nextThemeColors.brand_primary
        : brandColor;

    const previousHeroVideoUrl = String(current.hero_video_url || '').trim();
    const shouldCleanupOldHeroVideo =
      previousHeroVideoUrl && previousHeroVideoUrl !== rawHeroVideo;

    const runProjectUpdate = async ({ includeConfigJson = true, includeThemeColorsJson = true } = {}) => {
      const optionalSets = [];
      const optionalBinds = [];
      if (includeThemeColorsJson) {
        optionalSets.push('theme_colors_json = ?');
        optionalBinds.push(themeColorsJsonStr);
      }
      if (includeConfigJson) {
        optionalSets.push('config_json = ?');
        optionalBinds.push(configJsonStr);
      }
      const optionalSql = optionalSets.length > 0 ? `${optionalSets.join(', ')}, ` : '';
      return env.DB.prepare(
        `UPDATE proyectos
         SET brand_name = ?, brand_subtitle = ?, brand_color = ?, logo_url = ?, whatsapp_number = ?,
             contact_email = ?, activo = ?,
             project_desc = ?, project_legal = ?, marquee_text = ?, hero_image_url = ?, hero_video_url = ?,
             conectividad_image_url = ?, dominio_personalizado = ?, comuna = ?, region = ?, sector = ?,
             cost_escritura = ?, cost_agua = ?, cost_fosa = ?, cost_cerco = ?,
             pozo_profundidad_base_m = ?, pozo_factor_gradiente = ?,
             pozo_costo_metro_clp = ?, cierre_costo_metro_clp = ?,
             puntos_interes_json = ?, compra_tranquilidad_json = ?,
             contenido_web_json = ?, videos_promocionales_json = ?, ${optionalSql}updated_at = ?
         WHERE (id = ? OR id = ?)`
      )
        .bind(
          brandName,
          brandSubtitle,
          effectiveBrandColor,
          rawLogoUrl,
          whatsappNumber,
          contactEmail,
          activoFlag,
          projectDesc,
          projectLegal,
          marqueeText,
          rawHeroImage,
          rawHeroVideo,
          rawConectividadImage,
          dominioPersonalizado ? dominioPersonalizado : null,
          comuna,
          region,
          sector,
          costEscritura,
          costAgua,
          costFosa,
          costCerco,
          pozoProfBaseM,
          pozoFactorGradiente,
          pozoCostoMetroClp,
          cierreCostoMetroClp,
          puntosInteresJson,
          compraTranquilidadJson,
          contenidoWebJson,
          videosPromocionalesJson,
          ...optionalBinds,
          now,
          proyectoId,
          String(proyectoId)
        )
        .run();
    };

    try {
      await runProjectUpdate({ includeConfigJson: true, includeThemeColorsJson: true });
    } catch (updateErr) {
      const msg = String(updateErr?.message || updateErr || '').toLowerCase();
      const missingConfig = msg.includes('config_json');
      const missingTheme = msg.includes('theme_colors_json');
      if (missingConfig || missingTheme) {
        await runProjectUpdate({
          includeConfigJson: !missingConfig,
          includeThemeColorsJson: !missingTheme,
        });
      } else {
        throw updateErr;
      }
    }

    if (shouldCleanupOldHeroVideo && env.MEDIA_BUCKET) {
      const oldKey = extractHeroVideoR2Key(previousHeroVideoUrl, proyectoId);
      if (oldKey) {
        try {
          await env.MEDIA_BUCKET.delete(oldKey);
        } catch {
          // Ignorar error de limpieza no crítico
        }
      }
    }

    const updatedRow = await env.DB.prepare(`SELECT * FROM proyectos WHERE (id = ? OR id = ?) LIMIT 1`)
      .bind(proyectoId, String(proyectoId))
      .first();

    if (!updatedRow) {
      return jsonResponse({ error: 'No se pudo confirmar la actualización del proyecto en D1.' }, 500);
    }

    return jsonResponse({
      ok: true,
      proyecto_id: proyectoId,
      config: formatProyectoConfigFromRow(updatedRow),
    });
  }

  if (tipo === 'proyecto_upload_logo') {
    const contentType = String(body?.contentType || 'image/png').trim().toLowerCase();
    const base64Data = String(body?.base64Data || '').trim();

    if (!['image/png', 'image/jpeg', 'image/webp'].includes(contentType)) {
      return jsonResponse(
        { error: 'Formato de logo no soportado. Usa PNG (ideal con transparencia), JPG o WebP.' },
        400
      );
    }
    if (!base64Data || base64Data.length > 6_000_000) {
      return jsonResponse({ error: 'Logo vacío o demasiado pesado (máximo 4 MB).' }, 400);
    }
    if (!env.MEDIA_BUCKET) {
      return jsonResponse({ error: 'Binding MEDIA_BUCKET R2 no configurado.' }, 503);
    }

    const binary = atob(base64Data);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }

    const key = `proyectos/${proyectoId}/logo`;
    await env.MEDIA_BUCKET.put(key, bytes, {
      httpMetadata: { contentType },
    });

    const logoUrl = `/api/proyecto?media=${encodeURIComponent(key)}&v=${Date.now()}`;
    try {
      await env.DB.prepare(
        `UPDATE proyectos SET logo_url = ?, logo_data_url = '', updated_at = ? WHERE (id = ? OR id = ?)`
      )
        .bind(logoUrl, now, proyectoId, String(proyectoId))
        .run();
    } catch (updateErr) {
      const msg = String(updateErr?.message || updateErr || '').toLowerCase();
      if (msg.includes('logo_data_url')) {
        await env.DB.prepare(
          `UPDATE proyectos SET logo_url = ?, updated_at = ? WHERE (id = ? OR id = ?)`
        )
          .bind(logoUrl, now, proyectoId, String(proyectoId))
          .run();
      } else {
        throw updateErr;
      }
    }

    const updatedRow = await env.DB.prepare(
      `SELECT * FROM proyectos WHERE (id = ? OR id = ?) LIMIT 1`
    )
      .bind(proyectoId, String(proyectoId))
      .first();

    return jsonResponse({
      ok: true,
      proyecto_id: proyectoId,
      r2_key: key,
      logo_url: logoUrl,
      config: updatedRow ? formatProyectoConfigFromRow(updatedRow) : undefined,
    });
  }

  if (tipo === 'geojson') {
    const payload = body?.geojson;
    if (
      !payload ||
      payload.type !== 'FeatureCollection' ||
      !Array.isArray(payload.features) ||
      payload.features.length === 0
    ) {
      return jsonResponse(
        { error: 'El archivo debe ser un GeoJSON FeatureCollection válido.' },
        400
      );
    }

    const syncSuperficie = body?.sync_superficie === true;
    const seenLotNumbers = new Set();
    const groupedByLot = new Map();

    for (let i = 0; i < payload.features.length; i++) {
      const feat = payload.features[i];
      if (
        !feat ||
        feat.type !== 'Feature' ||
        !feat.geometry ||
        (feat.geometry.type !== 'Polygon' && feat.geometry.type !== 'MultiPolygon')
      ) {
        continue;
      }

      const props = feat.properties || {};
      const rawNumber =
        props.numero_lote ??
        props.Name ??
        props.name ??
        props.lote ??
        String(groupedByLot.size + 1);
      const numeroLote = normalizeNumeroLote(rawNumber) || String(i + 1);
      const lotKey = numeroLote.toLowerCase();

      const polyParts =
        feat.geometry.type === 'Polygon'
          ? [feat.geometry.coordinates]
          : feat.geometry.coordinates;

      const superficieFromProps = parseSurfaceDecimal(props.superficie_m2);
      const hasValidSuperficie =
        Number.isFinite(superficieFromProps) && superficieFromProps > 0;

      const servidumbreParsed = parseSurfaceDecimal(props.superficie_servidumbre_m2);
      const hasExplicitServidumbre =
        props.superficie_servidumbre_m2 !== undefined &&
        props.superficie_servidumbre_m2 !== null &&
        Number.isFinite(servidumbreParsed) &&
        servidumbreParsed >= 0;

      const existingGroup = groupedByLot.get(lotKey);
      if (!existingGroup) {
        groupedByLot.set(lotKey, {
          numeroLote,
          baseProps: { ...props },
          polygons: [...polyParts],
          superficieSum: hasValidSuperficie ? round2(superficieFromProps) : 0,
          hasValidSuperficie,
          servidumbreSum: hasExplicitServidumbre ? round2(servidumbreParsed) : 0,
          hasExplicitServidumbre,
        });
      } else {
        existingGroup.polygons.push(...polyParts);
        if (hasValidSuperficie) {
          existingGroup.superficieSum = round2(
            existingGroup.superficieSum + round2(superficieFromProps)
          );
          existingGroup.hasValidSuperficie = true;
        }
        if (hasExplicitServidumbre) {
          existingGroup.servidumbreSum = round2(
            existingGroup.servidumbreSum + round2(servidumbreParsed)
          );
          existingGroup.hasExplicitServidumbre = true;
        }
      }
    }

    const normalizedFeatures = [];
    const lotMetaList = [];

    for (const group of groupedByLot.values()) {
      if (group.polygons.length === 0) continue;
      seenLotNumbers.add(group.numeroLote);

      const geometry =
        group.polygons.length === 1
          ? { type: 'Polygon', coordinates: group.polygons[0] }
          : { type: 'MultiPolygon', coordinates: group.polygons };

      const superficieM2 = group.hasValidSuperficie ? round2(group.superficieSum) : 5000;
      const servidumbreM2 = group.hasExplicitServidumbre
        ? round2(group.servidumbreSum)
        : 0;
      const utilM2 = Math.max(0, round2(superficieM2 - servidumbreM2));

      const nextProps = {
        ...group.baseProps,
        numero_lote: group.numeroLote,
      };
      if (group.hasValidSuperficie) {
        nextProps.superficie_m2 = superficieM2;
        nextProps.superficie_util_m2 = utilM2;
      }
      if (group.hasExplicitServidumbre) {
        nextProps.superficie_servidumbre_m2 = servidumbreM2;
      }

      normalizedFeatures.push({
        type: 'Feature',
        properties: nextProps,
        geometry,
      });

      lotMetaList.push({
        numeroLote: group.numeroLote,
        rolSii: `1234-${group.numeroLote}`.slice(0, 40),
        superficieM2,
        servidumbreM2,
        utilM2,
        hasValidSuperficie: group.hasValidSuperficie,
        hasExplicitServidumbre: group.hasExplicitServidumbre,
      });
    }

    if (normalizedFeatures.length === 0) {
      return jsonResponse(
        { error: 'No se encontraron polígonos válidos en el GeoJSON.' },
        400
      );
    }

    const cleanGeoJson = {
      type: 'FeatureCollection',
      features: normalizedFeatures,
    };
    const { centroLat, centroLng } = computeGeoJsonCentroid(cleanGeoJson);
    const serializedGeoJson = JSON.stringify(cleanGeoJson);
    const geojsonKey = buildProjectR2Key(proyectoId, 'plano');
    const geojsonUrl = `/api/proyecto?media=${encodeURIComponent(geojsonKey)}`;

    try {
      if (env.MEDIA_BUCKET) {
        await env.MEDIA_BUCKET.put(geojsonKey, serializedGeoJson, {
          httpMetadata: { contentType: 'application/geo+json; charset=utf-8' },
        });
      }

      const pruneMissing = body?.prune_missing === true;

      const statements = [
        env.DB.prepare(
          `UPDATE proyectos
           SET geojson_key = ?, geojson_parcelas_url = ?, geojson_parcelas_json = ?,
               centro_lat = ?, centro_lng = ?, updated_at = ?
           WHERE (id = ? OR id = ?)`
        ).bind(geojsonKey, geojsonUrl, serializedGeoJson, centroLat, centroLng, now, proyectoId, String(proyectoId)),
      ];

      for (const item of lotMetaList) {
        if (syncSuperficie && item.hasValidSuperficie) {
          if (item.hasExplicitServidumbre) {
            statements.push(
              env.DB.prepare(
                `INSERT INTO parcelas (
                  proyecto_id, numero_lote, rol_sii, estado, precio_clp, precio_uf, superficie_m2,
                  superficie_util_m2, superficie_servidumbre_m2,
                  orientacion, topografia, cota_min_m, cota_max_m, pendiente_pct, rol_propio,
                  vista_360_url, notas, updated_at
                ) VALUES (?, ?, ?, 'Disponible', 25900000, 670, ?, ?, ?, 'Norte', 'Planicie suave', 140, 148, 4.5, 1, '', 'Parcela sincronizada desde plano georreferenciado.', ?)
                ON CONFLICT(proyecto_id, numero_lote) DO UPDATE SET
                  superficie_m2 = excluded.superficie_m2,
                  superficie_servidumbre_m2 = excluded.superficie_servidumbre_m2,
                  superficie_util_m2 = ROUND(MAX(0, excluded.superficie_m2 - excluded.superficie_servidumbre_m2), 2),
                  updated_at = excluded.updated_at`
              ).bind(
                proyectoId,
                item.numeroLote,
                item.rolSii,
                item.superficieM2,
                item.utilM2,
                item.servidumbreM2,
                now
              )
            );
          } else {
            statements.push(
              env.DB.prepare(
                `INSERT INTO parcelas (
                  proyecto_id, numero_lote, rol_sii, estado, precio_clp, precio_uf, superficie_m2,
                  superficie_util_m2, superficie_servidumbre_m2,
                  orientacion, topografia, cota_min_m, cota_max_m, pendiente_pct, rol_propio,
                  vista_360_url, notas, updated_at
                ) VALUES (?, ?, ?, 'Disponible', 25900000, 670, ?, ?, 0, 'Norte', 'Planicie suave', 140, 148, 4.5, 1, '', 'Parcela sincronizada desde plano georreferenciado.', ?)
                ON CONFLICT(proyecto_id, numero_lote) DO UPDATE SET
                  superficie_m2 = excluded.superficie_m2,
                  superficie_util_m2 = ROUND(MAX(0, excluded.superficie_m2 - COALESCE(parcelas.superficie_servidumbre_m2, 0)), 2),
                  updated_at = excluded.updated_at`
              ).bind(proyectoId, item.numeroLote, item.rolSii, item.superficieM2, item.superficieM2, now)
            );
          }
        } else {
          statements.push(
            env.DB.prepare(
              `INSERT OR IGNORE INTO parcelas (
                proyecto_id, numero_lote, rol_sii, estado, precio_clp, precio_uf, superficie_m2,
                superficie_util_m2, superficie_servidumbre_m2,
                orientacion, topografia, cota_min_m, cota_max_m, pendiente_pct, rol_propio,
                vista_360_url, notas, updated_at
              ) VALUES (?, ?, ?, 'Disponible', 25900000, 670, ?, ?, ?, 'Norte', 'Planicie suave', 140, 148, 4.5, 1, '', 'Parcela sincronizada desde plano georreferenciado.', ?)`
            ).bind(
              proyectoId,
              item.numeroLote,
              item.rolSii,
              item.superficieM2,
              item.utilM2,
              item.servidumbreM2,
              now
            )
          );
        }
      }

      if (pruneMissing) {
        const existingRows = await env.DB.prepare(
          `SELECT numero_lote FROM parcelas WHERE proyecto_id = ?`
        )
          .bind(proyectoId)
          .all();
        for (const row of existingRows.results || []) {
          const existingNum = String(row.numero_lote || '').trim();
          if (existingNum && !seenLotNumbers.has(existingNum)) {
            statements.push(
              env.DB.prepare(
                `DELETE FROM parcelas WHERE proyecto_id = ? AND numero_lote = ?`
              ).bind(proyectoId, existingNum)
            );
          }
        }
      }

      await env.DB.batch(statements);

      let parcelasResult = await env.DB.prepare(
        `SELECT *
         FROM parcelas WHERE proyecto_id = ?
         ORDER BY CAST(numero_lote AS INTEGER) ASC, numero_lote ASC`
      )
        .bind(proyectoId)
        .all();
      if (proyectoId === 1 && (!parcelasResult.results || parcelasResult.results.length === 0)) {
        const fallbackParcelas = await env.DB.prepare(
          `SELECT *
           FROM parcelas
           ORDER BY CAST(numero_lote AS INTEGER) ASC, numero_lote ASC`
        ).all();
        if (fallbackParcelas.results && fallbackParcelas.results.length > 0) {
          parcelasResult = fallbackParcelas;
        }
      }

      return jsonResponse({
        ok: true,
        proyecto_id: proyectoId,
        count: normalizedFeatures.length,
        geojson_parcelas_url: geojsonUrl,
        centro_lat: centroLat,
        centro_lng: centroLng,
        geojson: cleanGeoJson,
        lotes: (parcelasResult.results || []).map((r) => {
          const total = round2(Number(r.superficie_m2 ?? 0));
          const serv = Math.max(0, round2(Number(r.superficie_servidumbre_m2 ?? 0)));
          const util =
            r.superficie_util_m2 !== undefined && r.superficie_util_m2 !== null
              ? Math.max(0, round2(Number(r.superficie_util_m2)))
              : Math.max(0, round2(total - serv));
          const estadoNorm = normalizeEstadoLote(r.estado);
          return {
            ...r,
            numero_lote: normalizeNumeroLote(r.numero_lote) || String(r.numero_lote ?? '').trim(),
            estado: estadoNorm,
            precio_modo_master: r.precio_modo_master || 'uf',
            superficie_m2: total,
            superficie_servidumbre_m2: serv,
            superficie_util_m2: util,
            rol_propio: Boolean(r.rol_propio),
            fecha_reserva: estadoNorm === 'Reservado' ? r.fecha_reserva || r.updated_at || now : null,
          };
        }),
      });
    } catch (err) {
      const detail =
        (err && typeof err === 'object' && 'cause' in err && err.cause && err.cause.message) ||
        (err && err.message) ||
        String(err);
      return jsonResponse(
        {
          error: `Error SQL al publicar plano en D1: ${detail}`,
          detail,
        },
        500
      );
    }
  }

  if (tipo === 'avance_upload_media' || tipo === 'upload_media') {
    const filename = String(body?.filename || (tipo === 'avance_upload_media' ? 'avance.jpg' : 'media.jpg')).replace(
      /[^a-zA-Z0-9._-]/g,
      '_'
    );
    const contentType = String(body?.contentType || 'image/jpeg');
    const base64Data = String(body?.base64Data || '');

    if (!['image/jpeg', 'image/png', 'image/webp'].includes(contentType)) {
      return jsonResponse({ error: 'Formato de imagen no soportado (usa JPG, PNG o WebP).' }, 400);
    }
    if (!base64Data || base64Data.length > 12_000_000) {
      return jsonResponse({ error: 'Imagen vacía o demasiado pesada (máximo 8 MB).' }, 400);
    }
    if (!env.MEDIA_BUCKET) {
      return jsonResponse({ error: 'Binding MEDIA_BUCKET R2 no configurado.' }, 503);
    }

    const binary = atob(base64Data);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }

    const category = tipo === 'avance_upload_media' ? 'avances' : 'media';
    const key = buildProjectR2Key(proyectoId, category, `${Date.now()}_${filename}`);
    await env.MEDIA_BUCKET.put(key, bytes, {
      httpMetadata: { contentType },
    });

    return jsonResponse({
      ok: true,
      proyecto_id: proyectoId,
      r2_key: key,
      url: `/api/proyecto?media=${encodeURIComponent(key)}`,
    });
  }

  if (tipo === 'avance_upsert') {
    const titulo = String(body?.titulo || '').trim().slice(0, 120);
    const fecha = String(body?.fecha || '').trim().slice(0, 60);
    const descripcion = String(body?.descripcion || '').trim().slice(0, 400);
    const imagenUrl = String(body?.imagen_url || '').trim().slice(0, 400);
    const orden = Number.isFinite(Number(body?.orden)) ? Math.max(1, Math.round(Number(body.orden))) : 1;

    if (!titulo || !fecha) {
      return jsonResponse({ error: 'El título y la fecha del hito son obligatorios.' }, 400);
    }
    if (!isSafeImageUrl(imagenUrl)) {
      return jsonResponse({ error: 'URL de fotografía inválida.' }, 400);
    }

    const idParam = body?.id ? String(body.id).trim() : '';

    if (idParam && /^\d+$/.test(idParam)) {
      await env.DB.prepare(
        `UPDATE avances_obra
         SET titulo = ?, fecha = ?, descripcion = ?, imagen_url = ?, orden = ?, updated_at = ?
         WHERE id = ? AND proyecto_id = ?`
      )
        .bind(titulo, fecha, descripcion, imagenUrl, orden, now, Number(idParam), proyectoId)
        .run();
    } else {
      await env.DB.prepare(
        `INSERT INTO avances_obra (proyecto_id, titulo, fecha, descripcion, imagen_url, orden, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
        .bind(proyectoId, titulo, fecha, descripcion, imagenUrl, orden, now)
        .run();
    }

    const avancesRes = await env.DB.prepare(
      `SELECT id, titulo, fecha, descripcion, imagen_url, orden, updated_at
       FROM avances_obra WHERE proyecto_id = ? ORDER BY orden ASC, id ASC`
    )
      .bind(proyectoId)
      .all();

    return jsonResponse({
      ok: true,
      proyecto_id: proyectoId,
      avances: (avancesRes.results || []).map((r) => ({
        ...r,
        id: String(r.id),
        orden: Number(r.orden ?? 1),
      })),
    });
  }

  if (tipo === 'avance_delete') {
    const idParam = String(body?.id || '').trim();
    if (!idParam || !/^\d+$/.test(idParam)) {
      return jsonResponse({ error: 'ID de hito inválido.' }, 400);
    }

    await env.DB.prepare(`DELETE FROM avances_obra WHERE id = ? AND proyecto_id = ?`)
      .bind(Number(idParam), proyectoId)
      .run();

    const avancesRes = await env.DB.prepare(
      `SELECT id, titulo, fecha, descripcion, imagen_url, orden, updated_at
       FROM avances_obra WHERE proyecto_id = ? ORDER BY orden ASC, id ASC`
    )
      .bind(proyectoId)
      .all();

    return jsonResponse({
      ok: true,
      proyecto_id: proyectoId,
      avances: (avancesRes.results || []).map((r) => ({
        ...r,
        id: String(r.id),
        orden: Number(r.orden ?? 1),
      })),
    });
  }

  if (tipo === 'legal_doc_upload' || tipo === 'legal_doc_delete') {
    const VALID_LEGAL_SLOTS = {
      dominio_vigente: {
        titulo: 'Certificado de Dominio Vigente (CBR)',
        vigencia_dias: 90,
      },
      hipotecas_gravamenes: {
        titulo: 'Certificado de Hipotecas, Gravámenes y Prohibiciones (CBR)',
        vigencia_dias: 90,
      },
      plano_sag_cbr: {
        titulo: 'Plano de Subdivisión Timbrado SAG y Agregado en CBR',
        vigencia_dias: null,
      },
      roles_sii: {
        titulo: 'Certificado de Asignación de Roles Individuales (SII)',
        vigencia_dias: null,
      },
      contribuciones_tgr: {
        titulo: 'Certificado de Deuda de Contribuciones (TGR)',
        vigencia_dias: null,
      },
      no_expropiacion: {
        titulo: 'Certificado de No Expropiación (Municipal / SERVIU)',
        vigencia_dias: null,
      },
      escritura_servidumbre: {
        titulo: 'Escritura de Constitución de Servidumbres de Tránsito',
        vigencia_dias: null,
      },
    };

    const tipoDoc = String(body?.tipo_doc || '').trim();
    const slotMeta = VALID_LEGAL_SLOTS[tipoDoc];
    if (!slotMeta) {
      return jsonResponse({ error: 'Tipo de documento legal no válido.' }, 400);
    }

    const listLegalDocs = async () => {
      const res = await env.DB.prepare(
        `SELECT * FROM documentos_legales WHERE proyecto_id = ?`
      )
        .bind(proyectoId)
        .all();
      return (res.results || []).map((row) => ({
        tipo_doc: String(row.tipo_doc || ''),
        titulo: String(row.titulo || ''),
        archivo_url: String(row.archivo_url || ''),
        r2_key: String(row.r2_key || ''),
        nombre_archivo: String(row.nombre_archivo || ''),
        fecha_emision: row.fecha_emision ? String(row.fecha_emision) : null,
        fecha_vencimiento: row.fecha_vencimiento ? String(row.fecha_vencimiento) : null,
        vigencia_dias:
          row.vigencia_dias !== null && row.vigencia_dias !== undefined
            ? Number(row.vigencia_dias)
            : null,
        subido_por: String(row.subido_por || ''),
        updated_at: String(row.updated_at || now),
      }));
    };

    if (tipo === 'legal_doc_delete') {
      try {
        const existing = await env.DB.prepare(
          `SELECT r2_key FROM documentos_legales WHERE proyecto_id = ? AND tipo_doc = ? LIMIT 1`
        )
          .bind(proyectoId, tipoDoc)
          .first();
        if (existing?.r2_key && env.MEDIA_BUCKET) {
          await env.MEDIA_BUCKET.delete(String(existing.r2_key));
        }
      } catch {
        // Ignorar errores al limpiar objeto previo en R2
      }

      await env.DB.prepare(
        `DELETE FROM documentos_legales WHERE proyecto_id = ? AND tipo_doc = ?`
      )
        .bind(proyectoId, tipoDoc)
        .run();

      const documentos_legales = await listLegalDocs();
      return jsonResponse({ ok: true, proyecto_id: proyectoId, documentos_legales });
    }

    if (!env.MEDIA_BUCKET) {
      return jsonResponse({ error: 'Binding MEDIA_BUCKET R2 no configurado.' }, 503);
    }

    const rawFilename = String(body?.filename || `${tipoDoc}.pdf`)
      .replace(/[^a-zA-Z0-9._-]/g, '_')
      .slice(0, 120);
    const filename = rawFilename.toLowerCase().endsWith('.pdf')
      ? rawFilename
      : `${rawFilename}.pdf`;
    const base64Data = String(body?.base64Data || '');

    if (!base64Data || base64Data.length > 14_500_000) {
      return jsonResponse(
        { error: 'El archivo PDF está vacío o supera el límite permitido (máx. 10 MB).' },
        400
      );
    }

    const binary = atob(base64Data);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }

    const r2Key = buildProjectR2Key(proyectoId, 'legales', `${tipoDoc}_${Date.now()}_${filename}`);
    await env.MEDIA_BUCKET.put(r2Key, bytes, {
      httpMetadata: { contentType: 'application/pdf' },
    });

    try {
      const previous = await env.DB.prepare(
        `SELECT r2_key FROM documentos_legales WHERE proyecto_id = ? AND tipo_doc = ? LIMIT 1`
      )
        .bind(proyectoId, tipoDoc)
        .first();
      if (previous?.r2_key && String(previous.r2_key) !== r2Key) {
        await env.MEDIA_BUCKET.delete(String(previous.r2_key));
      }
    } catch {
      // Continuar
    }

    const fechaEmisionRaw = String(body?.fecha_emision || '').trim();
    const fechaEmision = /^\d{4}-\d{2}-\d{2}$/.test(fechaEmisionRaw) ? fechaEmisionRaw : '';
    let fechaVencimiento = '';
    if (slotMeta.vigencia_dias && fechaEmision) {
      const [y, m, d] = fechaEmision.split('-').map(Number);
      const dt = new Date(Date.UTC(y, m - 1, d));
      dt.setUTCDate(dt.getUTCDate() + slotMeta.vigencia_dias);
      fechaVencimiento = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(
        2,
        '0'
      )}-${String(dt.getUTCDate()).padStart(2, '0')}`;
    }

    const archivoUrl = `/api/proyecto?media=${encodeURIComponent(r2Key)}`;
    const subidoPor = String(data.user?.email || 'equipo@amuley.cl').slice(0, 140);

    await env.DB.prepare(
      `INSERT INTO documentos_legales (
        proyecto_id, tipo_doc, titulo, archivo_url, r2_key, nombre_archivo,
        fecha_emision, fecha_vencimiento, vigencia_dias, subido_por, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(proyecto_id, tipo_doc) DO UPDATE SET
        titulo = excluded.titulo,
        archivo_url = excluded.archivo_url,
        r2_key = excluded.r2_key,
        nombre_archivo = excluded.nombre_archivo,
        fecha_emision = excluded.fecha_emision,
        fecha_vencimiento = excluded.fecha_vencimiento,
        vigencia_dias = excluded.vigencia_dias,
        subido_por = excluded.subido_por,
        updated_at = excluded.updated_at`
    )
      .bind(
        proyectoId,
        tipoDoc,
        slotMeta.titulo,
        archivoUrl,
        r2Key,
        filename,
        fechaEmision,
        fechaVencimiento,
        slotMeta.vigencia_dias,
        subidoPor,
        now
      )
      .run();

    const documentos_legales = await listLegalDocs();
    return jsonResponse({ ok: true, proyecto_id: proyectoId, documentos_legales });
  }

  const postventaAction = String(body?.tipo || body?.action || '').trim().toLowerCase();
  if (postventaAction.startsWith('postventa_')) {
    try {
      await ensurePostventaSchema(env.DB);
      if (postventaAction === 'postventa_list') {
        const [expedientes, documentos] = await Promise.all([
          listPostventaExpedientes(env.DB, proyectoId),
          listPostventaDocumentos(env.DB, proyectoId),
        ]);
        return jsonResponse({ ok: true, proyecto_id: proyectoId, expedientes, documentos });
      }
      if (postventaAction === 'postventa_create') {
        const res = await upsertPostventaExpediente(env.DB, proyectoId, body);
        return res.error
          ? jsonResponse({ error: res.error, detail: res.detail || res.error }, res.status || 400)
          : jsonResponse(res);
      }
      if (postventaAction === 'postventa_update') {
        const res = await updatePostventaExpediente(
          env.DB,
          proyectoId,
          body?.id ?? body?.expediente_id,
          body
        );
        return res.error
          ? jsonResponse({ error: res.error, detail: res.detail || res.error }, res.status || 400)
          : jsonResponse(res);
      }
      if (postventaAction === 'postventa_delete') {
        const res = await deletePostventaExpediente(
          env.DB,
          env.MEDIA_BUCKET,
          proyectoId,
          body?.id ?? body?.expediente_id
        );
        return res.error
          ? jsonResponse({ error: res.error, detail: res.detail || res.error }, res.status || 400)
          : jsonResponse(res);
      }
      if (postventaAction === 'postventa_doc_upload') {
        const res = await uploadPostventaDocumento(
          env.DB,
          env.MEDIA_BUCKET,
          proyectoId,
          body?.expediente_id ?? body?.id,
          body,
          data.user?.email
        );
        return res.error
          ? jsonResponse({ error: res.error, detail: res.detail || res.error }, res.status || 400)
          : jsonResponse(res);
      }
      if (postventaAction === 'postventa_doc_delete') {
        const res = await deletePostventaDocumento(
          env.DB,
          env.MEDIA_BUCKET,
          proyectoId,
          body?.expediente_id,
          body?.doc_id ?? body?.id
        );
        return res.error
          ? jsonResponse({ error: res.error, detail: res.detail || res.error }, res.status || 400)
          : jsonResponse(res);
      }
    } catch (err) {
      const detail = getSqlErrorDetail(err);
      return jsonResponse({ error: detail, detail }, 500);
    }
  }

  return jsonResponse({ error: 'Tipo de actualización no soportado.' }, 400);
}
