import { jsonResponse } from '../_utils/auth.js';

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
  const { request, env } = context;

  try {
    const url = new URL(request.url);

    // Servir archivos multimedia o GeoJSON almacenados en R2 MEDIA_BUCKET
    const mediaKey = url.searchParams.get('media');
    if (mediaKey) {
      if (
        !env.MEDIA_BUCKET ||
        (!mediaKey.startsWith('media/') &&
          !mediaKey.startsWith('data/') &&
          !mediaKey.startsWith('ia/')) ||
        mediaKey.includes('..')
      ) {
        return jsonResponse({ error: 'Recurso no disponible.' }, 404);
      }
      const obj = await env.MEDIA_BUCKET.get(mediaKey);
      if (!obj) {
        return jsonResponse({ error: 'Objeto no encontrado en R2.' }, 404);
      }
      const headers = new Headers();
      obj.writeHttpMetadata(headers);
      if (mediaKey.toLowerCase().endsWith('.pdf')) {
        if (!headers.get('Content-Type')) {
          headers.set('Content-Type', 'application/pdf');
        }
        headers.set('Content-Disposition', 'inline');
      }
      headers.set('etag', obj.httpEtag);
      headers.set('Cache-Control', 'public, max-age=300');
      return new Response(obj.body, { headers });
    }

    if (!env.DB) {
      return jsonResponse(
        { error: 'Binding DB de Cloudflare D1 no configurado.' },
        503
      );
    }

    const DEFAULT_MARQUEE =
      'Preventa Exclusiva · Parcelas desde 5.000 m² · Rol Propio Individual · Alto Ramírez, Pichilemu';
    const DEFAULT_HERO_IMAGE = '/src/assets/images/hero_pichilemu_coast_1797440650210.jpg';

    // Auto-migración segura de columnas opcionales en proyectos
    try {
      const proyInfo = await env.DB.prepare(`PRAGMA table_info(proyectos)`).all();
      const proyCols = new Set((proyInfo.results || []).map((c) => String(c.name || '')));
      if (!proyCols.has('marquee_text')) {
        await env.DB.prepare(
          `ALTER TABLE proyectos ADD COLUMN marquee_text TEXT NOT NULL DEFAULT 'Preventa Exclusiva · Parcelas desde 5.000 m² · Rol Propio Individual · Alto Ramírez, Pichilemu'`
        ).run();
      }
      if (!proyCols.has('hero_image_url')) {
        await env.DB.prepare(
          `ALTER TABLE proyectos ADD COLUMN hero_image_url TEXT NOT NULL DEFAULT '/src/assets/images/hero_pichilemu_coast_1797440650210.jpg'`
        ).run();
      }
      if (!proyCols.has('geojson_parcelas_url')) {
        await env.DB.prepare(
          `ALTER TABLE proyectos ADD COLUMN geojson_parcelas_url TEXT NOT NULL DEFAULT ''`
        ).run();
      }
      if (!proyCols.has('geojson_parcelas_json')) {
        await env.DB.prepare(
          `ALTER TABLE proyectos ADD COLUMN geojson_parcelas_json TEXT NOT NULL DEFAULT ''`
        ).run();
      }
      if (!proyCols.has('centro_lat')) {
        await env.DB.prepare(
          `ALTER TABLE proyectos ADD COLUMN centro_lat REAL NOT NULL DEFAULT -34.415`
        ).run();
      }
      if (!proyCols.has('centro_lng')) {
        await env.DB.prepare(
          `ALTER TABLE proyectos ADD COLUMN centro_lng REAL NOT NULL DEFAULT -71.9857`
        ).run();
      }
      if (!proyCols.has('pozo_profundidad_base_m')) {
        await env.DB.prepare(
          `ALTER TABLE proyectos ADD COLUMN pozo_profundidad_base_m REAL NOT NULL DEFAULT 25`
        ).run();
      }
      if (!proyCols.has('pozo_factor_gradiente')) {
        await env.DB.prepare(
          `ALTER TABLE proyectos ADD COLUMN pozo_factor_gradiente REAL NOT NULL DEFAULT 0.75`
        ).run();
      }
      if (!proyCols.has('pozo_costo_metro_clp')) {
        await env.DB.prepare(
          `ALTER TABLE proyectos ADD COLUMN pozo_costo_metro_clp INTEGER NOT NULL DEFAULT 120000`
        ).run();
      }
      if (!proyCols.has('cierre_costo_metro_clp')) {
        await env.DB.prepare(
          `ALTER TABLE proyectos ADD COLUMN cierre_costo_metro_clp INTEGER NOT NULL DEFAULT 12000`
        ).run();
      }
      if (!proyCols.has('puntos_interes_json')) {
        await env.DB.prepare(
          `ALTER TABLE proyectos ADD COLUMN puntos_interes_json TEXT NOT NULL DEFAULT ''`
        ).run();
      }
      if (!proyCols.has('compra_tranquilidad_json')) {
        await env.DB.prepare(
          `ALTER TABLE proyectos ADD COLUMN compra_tranquilidad_json TEXT NOT NULL DEFAULT ''`
        ).run();
      }
      if (!proyCols.has('videos_promocionales_json')) {
        await env.DB.prepare(
          `ALTER TABLE proyectos ADD COLUMN videos_promocionales_json TEXT NOT NULL DEFAULT ''`
        ).run();
      }
    } catch {
      // Continuar con SELECT * aunque PRAGMA/ALTER falle
    }

    let proyectoRow = null;
    try {
      proyectoRow = await env.DB.prepare(
        `SELECT * FROM proyectos WHERE id = 1 LIMIT 1`
      ).first();
    } catch {
      proyectoRow = await env.DB.prepare(`SELECT * FROM proyectos LIMIT 1`).first();
    }

    if (!proyectoRow) {
      return jsonResponse({ error: 'Proyecto no inicializado en D1.' }, 404);
    }

    const proyectoId = proyectoRow.id ?? 1;

    // Auto-migración segura de columnas opcionales en parcelas
    try {
      const pInfo = await env.DB.prepare(`PRAGMA table_info(parcelas)`).all();
      const pCols = new Set((pInfo.results || []).map((c) => String(c.name || '')));
      if (!pCols.has('superficie_servidumbre_m2')) {
        await env.DB.prepare(
          `ALTER TABLE parcelas ADD COLUMN superficie_servidumbre_m2 REAL NOT NULL DEFAULT 0`
        ).run();
      }
      if (!pCols.has('superficie_util_m2')) {
        await env.DB.prepare(
          `ALTER TABLE parcelas ADD COLUMN superficie_util_m2 REAL NOT NULL DEFAULT 5000`
        ).run();
        await env.DB.prepare(
          `UPDATE parcelas SET superficie_util_m2 = ROUND(MAX(0, superficie_m2 - COALESCE(superficie_servidumbre_m2, 0)), 2)`
        ).run();
      }
      if (!pCols.has('precio_modo_master')) {
        await env.DB.prepare(
          `ALTER TABLE parcelas ADD COLUMN precio_modo_master TEXT NOT NULL DEFAULT 'uf'`
        ).run();
      }
      if (!pCols.has('precio_uf')) {
        await env.DB.prepare(
          `ALTER TABLE parcelas ADD COLUMN precio_uf REAL NOT NULL DEFAULT 0`
        ).run();
      }
      if (!pCols.has('fecha_reserva')) {
        await env.DB.prepare(
          `ALTER TABLE parcelas ADD COLUMN fecha_reserva TEXT`
        ).run();
        await env.DB.prepare(
          `UPDATE parcelas SET fecha_reserva = updated_at WHERE estado = 'Reservado' AND (fecha_reserva IS NULL OR fecha_reserva = '')`
        ).run();
      }
    } catch {
      // Continuar con SELECT * aunque PRAGMA/ALTER falle
    }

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
        // Ignorar si columnas opcionales como fecha_reserva no existen aún
      }
    }

    let parcelasResult = { results: [] };
    try {
      parcelasResult = await env.DB.prepare(
        `SELECT *
         FROM parcelas
         WHERE proyecto_id = ?
         ORDER BY CAST(numero_lote AS INTEGER) ASC, numero_lote ASC`
      )
        .bind(proyectoId)
        .all();
    } catch {
      try {
        parcelasResult = await env.DB.prepare(
          `SELECT *
           FROM parcelas
           ORDER BY CAST(numero_lote AS INTEGER) ASC, numero_lote ASC`
        ).all();
      } catch {
        try {
          parcelasResult = await env.DB.prepare(`SELECT * FROM parcelas`).all();
        } catch {
          parcelasResult = { results: [] };
        }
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
        notas: String(row.notas ?? ''),
        fecha_reserva: fechaReserva,
        updated_at: String(row.updated_at ?? nowIso),
      };
    });

    // Consulta independiente a tabla opcional avances_obra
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
      try {
        const fallbackAvances = await env.DB.prepare(`SELECT * FROM avances_obra`).all();
        avances = (fallbackAvances.results || []).map((row, idx) => ({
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
    }

    // Consulta independiente a tabla opcional documentos_legales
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
      try {
        const fallbackDocs = await env.DB.prepare(`SELECT * FROM documentos_legales`).all();
        documentosLegales = (fallbackDocs.results || []).map((row) => ({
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
    }

    // Prioridad GeoJSON: 1) R2 MEDIA_BUCKET, 2) D1 geojson_parcelas_json, 3) asset estático
    let geojson = null;
    const geojsonKey = String(proyectoRow.geojson_key || 'data/amuley_parcelas.geojson');

    if (env.MEDIA_BUCKET) {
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

    if (!geojson && env.ASSETS) {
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

    const DEFAULT_PUNTOS_INTERES = [
      {
        id: 'poi_1',
        nombre: 'Centro de Pichilemu y servicios',
        distancia_km: 14.5,
        tiempo_min: 18,
        descripcion: 'Supermercados, comercio local y playa principal La Puntilla.',
      },
      {
        id: 'poi_2',
        nombre: 'Punta de Lobos',
        distancia_km: 17.2,
        tiempo_min: 22,
        descripcion: 'Santuario costero, miradores de acantilado y zona de surf.',
      },
      {
        id: 'poi_3',
        nombre: 'Laguna de Cáhuil y Barrancas',
        distancia_km: 15.8,
        tiempo_min: 20,
        descripcion: 'Salinas artesanales, estero navegable y ruta costera hacia Bucalemu.',
      },
    ];

    let parsedPuntosInteres = DEFAULT_PUNTOS_INTERES;
    if (typeof proyectoRow.puntos_interes_json === 'string' && proyectoRow.puntos_interes_json.trim()) {
      try {
        const parsed = JSON.parse(proyectoRow.puntos_interes_json);
        if (Array.isArray(parsed) && parsed.length > 0) {
          parsedPuntosInteres = parsed.map((item, idx) => ({
            id: String(item?.id || `poi_${idx + 1}`),
            nombre: String(item?.nombre || 'Punto de interés'),
            distancia_km: Number.isFinite(Number(item?.distancia_km))
              ? Number(item.distancia_km)
              : 0,
            tiempo_min: Number.isFinite(Number(item?.tiempo_min))
              ? Math.max(0, Math.round(Number(item.tiempo_min)))
              : 0,
            descripcion: String(item?.descripcion || ''),
          }));
        }
      } catch {
        parsedPuntosInteres = DEFAULT_PUNTOS_INTERES;
      }
    }

    let parsedCompraTranquilidad = null;
    if (typeof proyectoRow.compra_tranquilidad_json === 'string' && proyectoRow.compra_tranquilidad_json.trim()) {
      try {
        parsedCompraTranquilidad = JSON.parse(proyectoRow.compra_tranquilidad_json);
      } catch {
        parsedCompraTranquilidad = null;
      }
    }

    let parsedVideosPromocionales = [];
    if (
      typeof proyectoRow.videos_promocionales_json === 'string' &&
      proyectoRow.videos_promocionales_json.trim()
    ) {
      try {
        const parsedVids = JSON.parse(proyectoRow.videos_promocionales_json);
        if (Array.isArray(parsedVids)) {
          parsedVideosPromocionales = parsedVids;
        }
      } catch {
        parsedVideosPromocionales = [];
      }
    }

    return jsonResponse({
      config: {
        brand_name: String(proyectoRow.brand_name ?? 'Parcelas Amuley'),
        brand_subtitle: String(proyectoRow.brand_subtitle ?? 'Alto Ramírez, Pichilemu · Rol Propio'),
        brand_color: String(proyectoRow.brand_color ?? '#2D6A4F'),
        whatsapp_number: String(proyectoRow.whatsapp_number ?? '56987654321'),
        project_desc: String(proyectoRow.project_desc ?? ''),
        project_legal: String(proyectoRow.project_legal ?? ''),
        marquee_text:
          typeof proyectoRow.marquee_text === 'string' && proyectoRow.marquee_text.trim()
            ? proyectoRow.marquee_text
            : DEFAULT_MARQUEE,
        hero_image_url:
          typeof proyectoRow.hero_image_url === 'string' && proyectoRow.hero_image_url.trim()
            ? proyectoRow.hero_image_url
            : DEFAULT_HERO_IMAGE,
        centro_lat:
          proyectoRow.centro_lat !== undefined && proyectoRow.centro_lat !== null
            ? Number(proyectoRow.centro_lat)
            : -34.415,
        centro_lng:
          proyectoRow.centro_lng !== undefined && proyectoRow.centro_lng !== null
            ? Number(proyectoRow.centro_lng)
            : -71.9857,
        cost_escritura: Number(proyectoRow.cost_escritura ?? 690000),
        cost_agua: Number(proyectoRow.cost_agua ?? 3500000),
        cost_fosa: Number(proyectoRow.cost_fosa ?? 1800000),
        cost_cerco: Number(proyectoRow.cost_cerco ?? 3480000),
        pozo_profundidad_base_m:
          proyectoRow.pozo_profundidad_base_m !== undefined &&
          proyectoRow.pozo_profundidad_base_m !== null
            ? Number(proyectoRow.pozo_profundidad_base_m)
            : 25,
        pozo_factor_gradiente:
          proyectoRow.pozo_factor_gradiente !== undefined &&
          proyectoRow.pozo_factor_gradiente !== null
            ? Number(proyectoRow.pozo_factor_gradiente)
            : 0.75,
        pozo_costo_metro_clp:
          proyectoRow.pozo_costo_metro_clp !== undefined &&
          proyectoRow.pozo_costo_metro_clp !== null
            ? Number(proyectoRow.pozo_costo_metro_clp)
            : 120000,
        cierre_costo_metro_clp:
          proyectoRow.cierre_costo_metro_clp !== undefined &&
          proyectoRow.cierre_costo_metro_clp !== null
            ? Number(proyectoRow.cierre_costo_metro_clp)
            : 12000,
        puntos_interes: parsedPuntosInteres,
        compra_tranquilidad: parsedCompraTranquilidad,
        videos_promocionales: parsedVideosPromocionales,
      },
      lotes,
      avances,
      documentos_legales: documentosLegales,
      geojson,
      source: 'cloudflare-d1',
    });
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
