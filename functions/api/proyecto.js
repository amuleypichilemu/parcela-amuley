import { jsonResponse } from '../_utils/auth.js';

function getErrorDetail(err) {
  return (
    (err && typeof err === 'object' && 'cause' in err && err.cause && err.cause.message) ||
    (err && err.message) ||
    String(err)
  );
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
        (!mediaKey.startsWith('media/') && !mediaKey.startsWith('data/')) ||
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
          : round2(precioClp / 38500);
      const fechaReserva =
        row.estado === 'Reservado'
          ? row.fecha_reserva || row.updated_at || nowIso
          : null;
      return {
        ...row,
        numero_lote: String(row.numero_lote ?? ''),
        rol_sii: String(row.rol_sii ?? ''),
        estado: row.estado || 'Disponible',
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
        cost_escritura: Number(proyectoRow.cost_escritura ?? 690000),
        cost_agua: Number(proyectoRow.cost_agua ?? 3500000),
        cost_fosa: Number(proyectoRow.cost_fosa ?? 1800000),
        cost_cerco: Number(proyectoRow.cost_cerco ?? 3480000),
      },
      lotes,
      avances,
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
