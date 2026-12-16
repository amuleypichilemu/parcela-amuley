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

  const proyectoRow = await env.DB.prepare(
    `SELECT id, slug, brand_name, brand_subtitle, brand_color, whatsapp_number,
            project_desc, project_legal, cost_escritura, cost_agua, cost_fosa,
            cost_cerco, geojson_key, updated_at
     FROM proyectos
     WHERE id = 1
     LIMIT 1`
  ).first();

  if (!proyectoRow) {
    return jsonResponse({ error: 'Proyecto no inicializado en D1.' }, 404);
  }

  const parcelasResult = await env.DB.prepare(
    `SELECT numero_lote, rol_sii, estado, precio_clp, precio_uf, superficie_m2,
            orientacion, topografia, cota_min_m, cota_max_m, pendiente_pct,
            rol_propio, vista_360_url, notas, updated_at
     FROM parcelas
     WHERE proyecto_id = ?
     ORDER BY CAST(numero_lote AS INTEGER) ASC, numero_lote ASC`
  )
    .bind(proyectoRow.id)
    .all();

  const lotes = (parcelasResult.results || []).map((row) => ({
    ...row,
    rol_propio: Boolean(row.rol_propio),
  }));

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

  // Intentar cargar GeoJSON actualizado desde R2 MEDIA_BUCKET; si no existe, usar asset estático
  let geojson = null;
  const geojsonKey = String(proyectoRow.geojson_key || 'data/amuley_parcelas.geojson');

  if (env.MEDIA_BUCKET) {
    try {
      const r2Object = await env.MEDIA_BUCKET.get(geojsonKey);
      if (r2Object) {
        geojson = await r2Object.json();
      }
    } catch (err) {
      console.warn('No se pudo leer GeoJSON desde R2, usando asset estático:', err);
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
