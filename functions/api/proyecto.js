import { jsonResponse } from '../_utils/auth.js';

export async function onRequestGet(context) {
  const { request, env } = context;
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
  } catch {
    // Continuar si PRAGMA falla
  }

  let proyectoRow;
  try {
    proyectoRow = await env.DB.prepare(
      `SELECT id, slug, brand_name, brand_subtitle, brand_color, whatsapp_number,
              project_desc, project_legal, marquee_text, hero_image_url,
              cost_escritura, cost_agua, cost_fosa,
              cost_cerco, geojson_key, geojson_parcelas_url, geojson_parcelas_json, updated_at
       FROM proyectos
       WHERE id = 1
       LIMIT 1`
    ).first();
  } catch {
    proyectoRow = await env.DB.prepare(
      `SELECT id, slug, brand_name, brand_subtitle, brand_color, whatsapp_number,
              project_desc, project_legal, cost_escritura, cost_agua, cost_fosa,
              cost_cerco, geojson_key, updated_at
       FROM proyectos
       WHERE id = 1
       LIMIT 1`
    ).first();
  }

  if (!proyectoRow) {
    return jsonResponse({ error: 'Proyecto no inicializado en D1.' }, 404);
  }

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
    if (!pCols.has('fecha_reserva')) {
      await env.DB.prepare(
        `ALTER TABLE parcelas ADD COLUMN fecha_reserva TEXT`
      ).run();
      await env.DB.prepare(
        `UPDATE parcelas SET fecha_reserva = updated_at WHERE estado = 'Reservado' AND (fecha_reserva IS NULL OR fecha_reserva = '')`
      ).run();
    }
  } catch {
    // Continuar con SELECT compatible si PRAGMA falla en entorno limitado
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
        .bind(nowIso, proyectoRow.id, expirationCutoffIso)
        .run();
    } catch {
      // Continuar
    }
  }

  const parcelasResult = await env.DB.prepare(
    `SELECT numero_lote, rol_sii, estado, precio_clp, precio_uf, precio_modo_master, superficie_m2,
            superficie_util_m2, superficie_servidumbre_m2,
            orientacion, topografia, cota_min_m, cota_max_m, pendiente_pct,
            rol_propio, vista_360_url, notas, fecha_reserva, updated_at
     FROM parcelas
     WHERE proyecto_id = ?
     ORDER BY CAST(numero_lote AS INTEGER) ASC, numero_lote ASC`
  )
    .bind(proyectoRow.id)
    .all();

  const round2 = (n) => (Number.isFinite(n) ? Math.round((n + Number.EPSILON) * 100) / 100 : 0);
  const lotes = (parcelasResult.results || []).map((row) => {
    const total = round2(Number(row.superficie_m2 ?? 0));
    const servidumbre = Math.max(0, round2(Number(row.superficie_servidumbre_m2 ?? 0)));
    const util =
      row.superficie_util_m2 !== undefined && row.superficie_util_m2 !== null
        ? Math.max(0, round2(Number(row.superficie_util_m2)))
        : Math.max(0, round2(total - servidumbre));
    const fechaReserva =
      row.estado === 'Reservado'
        ? row.fecha_reserva || row.updated_at || nowIso
        : null;
    return {
      ...row,
      precio_modo_master: row.precio_modo_master || 'uf',
      superficie_m2: total,
      superficie_servidumbre_m2: servidumbre,
      superficie_util_m2: util,
      rol_propio: Boolean(row.rol_propio),
      fecha_reserva: fechaReserva,
    };
  });

  let avances = [];
  try {
    const avancesResult = await env.DB.prepare(
      `SELECT id, titulo, fecha, descripcion, imagen_url, orden, updated_at
       FROM avances_obra
       WHERE proyecto_id = ?
       ORDER BY orden ASC, id ASC`
    )
      .bind(proyectoRow.id)
      .all();
    avances = (avancesResult.results || []).map((row) => ({
      ...row,
      id: String(row.id),
      orden: Number(row.orden ?? 1),
    }));
  } catch {
    avances = [];
  }

  // Prioridad GeoJSON: 1) D1 geojson_parcelas_json si fue publicado recientemente, 2) R2 MEDIA_BUCKET, 3) asset estático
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

  if (!geojson && typeof proyectoRow.geojson_parcelas_json === 'string' && proyectoRow.geojson_parcelas_json.trim()) {
    try {
      geojson = JSON.parse(proyectoRow.geojson_parcelas_json);
    } catch (err) {
      console.warn('GeoJSON guardado en D1 inválido:', err);
    }
  }

  if (!geojson && env.ASSETS) {
    const assetUrl = new URL('/data/amuley_parcelas.geojson', request.url);
    const assetRes = await env.ASSETS.fetch(assetUrl);
    if (assetRes.ok) {
      geojson = await assetRes.json();
    }
  }

  return jsonResponse({
    config: {
      brand_name: proyectoRow.brand_name,
      brand_subtitle: proyectoRow.brand_subtitle,
      brand_color: proyectoRow.brand_color,
      whatsapp_number: proyectoRow.whatsapp_number,
      project_desc: proyectoRow.project_desc,
      project_legal: proyectoRow.project_legal,
      marquee_text:
        typeof proyectoRow.marquee_text === 'string' && proyectoRow.marquee_text.trim()
          ? proyectoRow.marquee_text
          : DEFAULT_MARQUEE,
      hero_image_url:
        typeof proyectoRow.hero_image_url === 'string' && proyectoRow.hero_image_url.trim()
          ? proyectoRow.hero_image_url
          : DEFAULT_HERO_IMAGE,
      cost_escritura: Number(proyectoRow.cost_escritura),
      cost_agua: Number(proyectoRow.cost_agua),
      cost_fosa: Number(proyectoRow.cost_fosa),
      cost_cerco: Number(proyectoRow.cost_cerco),
    },
    lotes,
    avances,
    geojson,
    source: 'cloudflare-d1',
  });
}
