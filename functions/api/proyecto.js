import { jsonResponse } from '../_utils/auth.js';
import {
  ensureMultiProyectoSchema,
  extractRequestHost,
  formatProyectoConfigFromRow,
  listAllProyectoSummaries,
  normalizeProyectoId,
  resolveProyectoRow,
} from '../_utils/proyectos.js';

function getErrorDetail(err) {
  return (
    (err && typeof err === 'object' && 'cause' in err && err.cause && err.cause.message) ||
    (err && err.message) ||
    String(err)
  );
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

export async function onRequestGet(context) {
  const { request, env, data } = context;

  try {
    const url = new URL(request.url);

    // Servir archivos multimedia o GeoJSON almacenados en R2 MEDIA_BUCKET (con soporte Range/206 para video)
    const mediaKey = url.searchParams.get('media');
    if (mediaKey) {
      if (
        !env.MEDIA_BUCKET ||
        mediaKey.startsWith('/') ||
        mediaKey.includes('..') ||
        (!mediaKey.startsWith('proyectos/') &&
          !mediaKey.startsWith('media/') &&
          !mediaKey.startsWith('data/') &&
          !mediaKey.startsWith('ia/'))
      ) {
        return jsonResponse({ error: 'Recurso no disponible.' }, 404);
      }

      const lowerKey = mediaKey.toLowerCase();
      const isVideoKey = lowerKey.endsWith('.mp4') || lowerKey.endsWith('.webm') || lowerKey.endsWith('.mov');
      const rangeHeader = request.headers.get('Range');

      if (rangeHeader && isVideoKey) {
        const match = /^bytes=(\d*)-(\d*)$/i.exec(rangeHeader.trim());
        if (!match || (match[1] === '' && match[2] === '')) {
          return new Response('Range Not Satisfiable', {
            status: 416,
            headers: { 'Content-Range': 'bytes */*', 'Accept-Ranges': 'bytes' },
          });
        }

        const headObj =
          typeof env.MEDIA_BUCKET.head === 'function'
            ? await env.MEDIA_BUCKET.head(mediaKey)
            : await env.MEDIA_BUCKET.get(mediaKey);
        if (!headObj) {
          return jsonResponse({ error: 'Objeto no encontrado en R2.' }, 404);
        }

        const totalSize = Number(headObj.size ?? 0);
        if (!Number.isFinite(totalSize) || totalSize <= 0) {
          return new Response('Range Not Satisfiable', {
            status: 416,
            headers: { 'Content-Range': 'bytes */*', 'Accept-Ranges': 'bytes' },
          });
        }

        let start;
        let end;
        if (match[1] === '') {
          const suffixLength = Number(match[2]);
          if (!Number.isFinite(suffixLength) || suffixLength <= 0) {
            return new Response('Range Not Satisfiable', {
              status: 416,
              headers: { 'Content-Range': `bytes */${totalSize}`, 'Accept-Ranges': 'bytes' },
            });
          }
          start = Math.max(0, totalSize - suffixLength);
          end = totalSize - 1;
        } else {
          start = Number(match[1]);
          end = match[2] === '' ? totalSize - 1 : Math.min(Number(match[2]), totalSize - 1);
        }

        if (
          !Number.isInteger(start) ||
          !Number.isInteger(end) ||
          start < 0 ||
          start >= totalSize ||
          end < start
        ) {
          return new Response('Range Not Satisfiable', {
            status: 416,
            headers: { 'Content-Range': `bytes */${totalSize}`, 'Accept-Ranges': 'bytes' },
          });
        }

        const length = end - start + 1;
        const rangedObj = await env.MEDIA_BUCKET.get(mediaKey, {
          range: { offset: start, length },
        });
        if (!rangedObj) {
          return jsonResponse({ error: 'Objeto no encontrado en R2.' }, 404);
        }

        const headers = new Headers();
        if (typeof rangedObj.writeHttpMetadata === 'function') {
          rangedObj.writeHttpMetadata(headers);
        }
        if (!headers.get('Content-Type')) {
          headers.set(
            'Content-Type',
            lowerKey.endsWith('.webm') ? 'video/webm' : 'video/mp4'
          );
        }
        if (rangedObj.httpEtag) {
          headers.set('etag', rangedObj.httpEtag);
        }
        headers.set('Accept-Ranges', 'bytes');
        headers.set('Content-Range', `bytes ${start}-${end}/${totalSize}`);
        headers.set('Content-Length', String(length));
        headers.set('X-Content-Type-Options', 'nosniff');
        headers.set('Cache-Control', 'public, max-age=86400');

        return new Response(rangedObj.body, { status: 206, headers });
      }

      const obj = await env.MEDIA_BUCKET.get(mediaKey);
      if (!obj) {
        return jsonResponse({ error: 'Objeto no encontrado en R2.' }, 404);
      }
      const headers = new Headers();
      if (typeof obj.writeHttpMetadata === 'function') {
        obj.writeHttpMetadata(headers);
      }
      if (lowerKey.endsWith('.pdf')) {
        if (!headers.get('Content-Type')) {
          headers.set('Content-Type', 'application/pdf');
        }
        headers.set('Content-Disposition', 'inline');
      } else if (lowerKey.endsWith('.geojson')) {
        if (!headers.get('Content-Type')) {
          headers.set('Content-Type', 'application/geo+json; charset=utf-8');
        }
      } else if (isVideoKey) {
        if (!headers.get('Content-Type')) {
          headers.set(
            'Content-Type',
            lowerKey.endsWith('.webm') ? 'video/webm' : 'video/mp4'
          );
        }
        headers.set('Accept-Ranges', 'bytes');
        if (Number.isFinite(Number(obj.size)) && Number(obj.size) > 0) {
          headers.set('Content-Length', String(Number(obj.size)));
        }
      }
      if (obj.httpEtag) {
        headers.set('etag', obj.httpEtag);
      }
      headers.set('X-Content-Type-Options', 'nosniff');
      if (lowerKey.endsWith('/logo')) {
        headers.set('Cache-Control', 'no-cache, no-store, must-revalidate');
        headers.set('Pragma', 'no-cache');
      } else if (isVideoKey) {
        headers.set('Cache-Control', 'public, max-age=86400');
      } else {
        headers.set('Cache-Control', 'public, max-age=300');
      }
      return new Response(obj.body, { headers });
    }

    if (!env.DB) {
      return jsonResponse(
        { error: 'Binding DB de Cloudflare D1 no configurado.' },
        503
      );
    }

    await ensureMultiProyectoSchema(env.DB);

    const requestHost = extractRequestHost(request);
    const proyectoParam = url.searchParams.get('proyecto');
    const proyectoIdParam = url.searchParams.get('proyecto_id');
    const includeInactive = Boolean(data?.user);

    const { row: proyectoRow, matchedCustomDomain } = await resolveProyectoRow(env.DB, {
      proyectoParam,
      proyectoIdParam,
      host: requestHost,
      includeInactive,
    });

    if (!proyectoRow) {
      return jsonResponse({ error: 'Proyecto no inicializado en D1.' }, 404);
    }

    const proyectoId = normalizeProyectoId(proyectoRow.id, 1);

    const autoRelease = url.searchParams.get('auto_release') === '1';
    const nowIso = new Date().toISOString();
    const expirationCutoffIso = new Date(Date.now() - 72 * 60 * 60 * 1000).toISOString();

    if (autoRelease) {
      try {
        await env.DB.prepare(
          `UPDATE parcelas
           SET estado = 'Disponible', fecha_reserva = NULL, updated_at = ?
           WHERE proyecto_id = ?
             AND estado = 'Reservado'
             AND COALESCE(fecha_reserva, updated_at) < ?`
        )
          .bind(nowIso, proyectoId, expirationCutoffIso)
          .run();
      } catch {
        // Ignorar si columnas opcionales no aplican
      }
    }

    let parcelasResult = await env.DB.prepare(
      `SELECT *
       FROM parcelas
       WHERE proyecto_id = ?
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

    const round2 = (n) => (Number.isFinite(n) ? Math.round((n + Number.EPSILON) * 100) / 100 : 0);
    const lotes = (parcelasResult.results || []).map((row) => {
      const total = round2(Number(row.superficie_m2 ?? 5000));
      const servidumbre = Math.max(0, round2(Number(row.superficie_servidumbre_m2 ?? 0)));
      const util =
        row.superficie_util_m2 !== undefined && row.superficie_util_m2 !== null
          ? Math.max(0, round2(Number(row.superficie_util_m2)))
          : Math.max(0, round2(total - servidumbre));
      const precioClp = Number(row.precio_clp ?? 0);
      const precioUf =
        row.precio_uf !== undefined && row.precio_uf !== null
          ? Number(row.precio_uf)
          : round2(precioClp / 39850);
      const estado = normalizeEstadoLote(row.estado);
      const numeroLote = normalizeNumeroLote(row.numero_lote) || String(row.numero_lote ?? '').trim();
      const fechaReserva =
        estado === 'Reservado'
          ? row.fecha_reserva || row.updated_at || nowIso
          : null;
      return {
        ...row,
        numero_lote: numeroLote,
        rol_sii: String(row.rol_sii ?? ''),
        estado,
        precio_clp: precioClp,
        precio_uf: precioUf,
        precio_modo_master: row.precio_modo_master || row.moneda_base || 'uf',
        superficie_m2: total,
        superficie_servidumbre_m2: servidumbre,
        superficie_util_m2: util,
        orientacion: String(row.orientacion ?? 'Norte'),
        topografia: String(row.topografia ?? 'Planicie suave'),
        cota_min_m: Number(row.cota_min_m ?? 140),
        cota_max_m: Number(row.cota_max_m ?? 148),
        pendiente_pct: Number(row.pendiente_pct ?? 4.5),
        rol_propio: row.rol_propio === undefined ? true : Boolean(row.rol_propio),
        vista_360_url: String(row.vista_360_url ?? ''),
        vista_360_fotos: (() => {
          if (typeof row.vista_360_fotos_json === 'string' && row.vista_360_fotos_json.trim()) {
            try {
              const parsed = JSON.parse(row.vista_360_fotos_json);
              if (Array.isArray(parsed)) return parsed;
            } catch {
              return [];
            }
          }
          return [];
        })(),
        notas: String(row.notas ?? ''),
        fecha_reserva: fechaReserva,
        updated_at: String(row.updated_at ?? nowIso),
      };
    });

    // Consulta estrictamente aislada por proyecto_id para avances_obra
    let avances = [];
    try {
      const avancesResult = await env.DB.prepare(
        `SELECT *
         FROM avances_obra
         WHERE proyecto_id = ?
         ORDER BY orden ASC, id ASC`
      )
        .bind(proyectoId)
        .all();
      avances = (avancesResult.results || []).map((row, idx) => ({
        ...row,
        id: String(row.id ?? idx + 1),
        titulo: String(row.titulo ?? ''),
        fecha: String(row.fecha ?? ''),
        descripcion: String(row.descripcion ?? ''),
        imagen_url: String(row.imagen_url ?? ''),
        orden: Number(row.orden ?? idx + 1),
      }));
    } catch {
      avances = [];
    }

    // Consulta estrictamente aislada por proyecto_id para documentos_legales
    let documentosLegales = [];
    try {
      const docsResult = await env.DB.prepare(
        `SELECT * FROM documentos_legales WHERE proyecto_id = ?`
      )
        .bind(proyectoId)
        .all();
      documentosLegales = (docsResult.results || []).map((row) => ({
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
        updated_at: String(row.updated_at || nowIso),
      }));
    } catch {
      documentosLegales = [];
    }

    // Prioridad GeoJSON aislada por proyecto: 1) R2 MEDIA_BUCKET, 2) D1 geojson_parcelas_json, 3) estático solo para proyecto 1
    let geojson = null;
    const defaultGeoKey = proyectoId === 1 ? 'data/amuley_parcelas.geojson' : `proyectos/${proyectoId}/plano.geojson`;
    const geojsonKey = String(proyectoRow.geojson_key || defaultGeoKey);

    if (env.MEDIA_BUCKET && geojsonKey) {
      try {
        const r2Object = await env.MEDIA_BUCKET.get(geojsonKey);
        if (r2Object) {
          geojson = await r2Object.json();
        }
      } catch (err) {
        console.warn('No se pudo leer GeoJSON desde R2:', err);
      }
    }

    if (
      !geojson &&
      typeof proyectoRow.geojson_parcelas_json === 'string' &&
      proyectoRow.geojson_parcelas_json.trim()
    ) {
      try {
        geojson = JSON.parse(proyectoRow.geojson_parcelas_json);
      } catch (err) {
        console.warn('GeoJSON guardado en D1 inválido:', err);
      }
    }

    if (!geojson && proyectoId === 1 && env.ASSETS) {
      try {
        const assetUrl = new URL('/data/amuley_parcelas.geojson', request.url);
        const assetRes = await env.ASSETS.fetch(assetUrl);
        if (assetRes.ok) {
          geojson = await assetRes.json();
        }
      } catch (err) {
        console.warn('No se pudo leer GeoJSON estático:', err);
      }
    }

    if (!geojson) {
      geojson = { type: 'FeatureCollection', features: [] };
    }

    if (geojson && Array.isArray(geojson.features)) {
      geojson = {
        ...geojson,
        features: geojson.features.map((f) => {
          const props = f && f.properties ? f.properties : {};
          const normNum =
            normalizeNumeroLote(props.numero_lote) || String(props.numero_lote ?? '').trim();
          return {
            ...f,
            properties: {
              ...props,
              numero_lote: normNum,
              ...(props.estado !== undefined
                ? { estado: normalizeEstadoLote(props.estado) }
                : {}),
            },
          };
        }),
      };
    }

    const allActiveProyectos = await listAllProyectoSummaries(env.DB, { onlyActive: true });
    const domainProyectos = matchedCustomDomain
      ? allActiveProyectos.filter(
          (p) => (p.dominio_personalizado || '').toLowerCase() === requestHost
        )
      : allActiveProyectos;

    const config = formatProyectoConfigFromRow(proyectoRow);

    return jsonResponse(
      {
        config,
        proyecto_id: proyectoId,
        proyectos: domainProyectos,
        lotes,
        avances,
        documentos_legales: documentosLegales,
        geojson,
        source: 'cloudflare-d1',
      },
      200,
      {
        'Cache-Control': 'no-store, no-cache, must-revalidate',
        Pragma: 'no-cache',
      }
    );
  } catch (err) {
    console.error('Error en GET /api/proyecto:', err);
    return jsonResponse(
      {
        error: 'Error al consultar el proyecto en D1.',
        detalle: getErrorDetail(err),
      },
      500
    );
  }
}
