import { jsonResponse } from '../../_utils/auth.js';

const VALID_ESTADOS = ['Disponible', 'Reservado', 'Vendido'];

function isSafeImageUrl(url) {
  if (!url) return true;
  if (url.startsWith('/')) return true;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export async function onRequestPost(context) {
  const { request, env, data } = context;

  if (!data.user) {
    return jsonResponse({ error: 'Acceso no autorizado.' }, 401);
  }
  if (!env.DB) {
    return jsonResponse({ error: 'Binding DB de Cloudflare D1 no configurado.' }, 503);
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ error: 'Cuerpo JSON inválido.' }, 400);
  }

  const tipo = String(body?.tipo || 'lote');
  const now = new Date().toISOString();

  if (tipo === 'lote') {
    const numeroLote = String(body?.numero_lote || '').trim();
    if (!numeroLote) {
      return jsonResponse({ error: 'Número de lote requerido.' }, 400);
    }

    const current = await env.DB.prepare(
      `SELECT * FROM parcelas WHERE proyecto_id = 1 AND numero_lote = ? LIMIT 1`
    )
      .bind(numeroLote)
      .first();

    if (!current) {
      return jsonResponse({ error: `Parcela #${numeroLote} no encontrada.` }, 404);
    }

    const estado = body?.estado !== undefined ? String(body.estado) : String(current.estado);
    if (!VALID_ESTADOS.includes(estado)) {
      return jsonResponse({ error: 'Estado inválido.' }, 400);
    }

    const precioClp =
      body?.precio_clp !== undefined ? Number(body.precio_clp) : Number(current.precio_clp);
    const precioUf =
      body?.precio_uf !== undefined ? Number(body.precio_uf) : Number(current.precio_uf);
    const superficieM2 =
      body?.superficie_m2 !== undefined
        ? Number(body.superficie_m2)
        : Number(current.superficie_m2);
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
    const vista360 =
      typeof body?.vista_360_url === 'string'
        ? body.vista_360_url.trim().slice(0, 300)
        : String(current.vista_360_url || '');
    if (!isSafeImageUrl(vista360)) {
      return jsonResponse({ error: 'URL de vista 360 inválida.' }, 400);
    }
    const notas =
      typeof body?.notas === 'string'
        ? body.notas.trim().slice(0, 500)
        : String(current.notas || '');

    await env.DB.prepare(
      `UPDATE parcelas
       SET rol_sii = ?, estado = ?, precio_clp = ?, precio_uf = ?, superficie_m2 = ?,
           orientacion = ?, topografia = ?, cota_min_m = ?, cota_max_m = ?,
           pendiente_pct = ?, vista_360_url = ?, notas = ?, updated_at = ?
       WHERE proyecto_id = 1 AND numero_lote = ?`
    )
      .bind(
        rolSii,
        estado,
        Math.round(precioClp),
        Math.round(precioUf * 10) / 10,
        Math.round(superficieM2),
        orientacion,
        topografia,
        Math.round(cotaMinM),
        Math.round(cotaMaxM),
        Math.round(pendientePct * 10) / 10,
        vista360,
        notas,
        now,
        numeroLote
      )
      .run();

    const updated = await env.DB.prepare(
      `SELECT numero_lote, rol_sii, estado, precio_clp, precio_uf, superficie_m2,
              orientacion, topografia, cota_min_m, cota_max_m, pendiente_pct,
              rol_propio, vista_360_url, notas, updated_at
       FROM parcelas WHERE proyecto_id = 1 AND numero_lote = ? LIMIT 1`
    )
      .bind(numeroLote)
      .first();

    return jsonResponse({
      ok: true,
      lote: { ...updated, rol_propio: Boolean(updated?.rol_propio) },
    });
  }

  if (tipo === 'proyecto') {
    const current = await env.DB.prepare(
      `SELECT * FROM proyectos WHERE id = 1 LIMIT 1`
    ).first();
    if (!current) {
      return jsonResponse({ error: 'Proyecto no encontrado.' }, 404);
    }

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

    await env.DB.prepare(
      `UPDATE proyectos
       SET brand_name = ?, brand_subtitle = ?, brand_color = ?, whatsapp_number = ?,
           project_desc = ?, project_legal = ?, cost_escritura = ?, cost_agua = ?,
           cost_fosa = ?, cost_cerco = ?, updated_at = ?
       WHERE id = 1`
    )
      .bind(
        brandName,
        brandSubtitle,
        brandColor,
        whatsappNumber,
        projectDesc,
        projectLegal,
        costEscritura,
        costAgua,
        costFosa,
        costCerco,
        now
      )
      .run();

    return jsonResponse({
      ok: true,
      config: {
        brand_name: brandName,
        brand_subtitle: brandSubtitle,
        brand_color: brandColor,
        whatsapp_number: whatsappNumber,
        project_desc: projectDesc,
        project_legal: projectLegal,
        cost_escritura: costEscritura,
        cost_agua: costAgua,
        cost_fosa: costFosa,
        cost_cerco: costCerco,
      },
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

    const normalizedFeatures = [];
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
        String(normalizedFeatures.length + 1);
      const numeroLote =
        String(rawNumber).replace(/^Lote\s*/i, '').trim() || String(i + 1);

      const superficieFromProps = Number(props.superficie_m2);
      const superficieM2 =
        Number.isFinite(superficieFromProps) && superficieFromProps > 0
          ? Math.round(superficieFromProps)
          : 5000;

      normalizedFeatures.push({
        type: 'Feature',
        properties: { ...props, numero_lote: numeroLote },
        geometry: feat.geometry,
      });

      await env.DB.prepare(
        `INSERT OR IGNORE INTO parcelas (
          proyecto_id, numero_lote, rol_sii, estado, precio_clp, precio_uf, superficie_m2,
          orientacion, topografia, cota_min_m, cota_max_m, pendiente_pct, rol_propio,
          vista_360_url, notas, updated_at
        ) VALUES (1, ?, ?, 'Disponible', 25900000, 670, ?, 'Norte', 'Planicie suave', 140, 148, 4.5, 1, '', 'Parcela sincronizada desde plano georreferenciado.', ?)`
      )
        .bind(numeroLote, `1234-${numeroLote}`, superficieM2, now)
        .run();

      if (body?.sync_superficie === true && Number.isFinite(superficieFromProps) && superficieFromProps > 0) {
        await env.DB.prepare(
          `UPDATE parcelas SET superficie_m2 = ?, updated_at = ? WHERE proyecto_id = 1 AND numero_lote = ?`
        )
          .bind(superficieM2, now, numeroLote)
          .run();
      }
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

    const geojsonKey = 'data/amuley_parcelas.geojson';
    if (env.MEDIA_BUCKET) {
      await env.MEDIA_BUCKET.put(geojsonKey, JSON.stringify(cleanGeoJson), {
        httpMetadata: { contentType: 'application/geo+json; charset=utf-8' },
      });
      await env.DB.prepare(`UPDATE proyectos SET geojson_key = ?, updated_at = ? WHERE id = 1`)
        .bind(geojsonKey, now)
        .run();
    }

    const parcelasResult = await env.DB.prepare(
      `SELECT numero_lote, rol_sii, estado, precio_clp, precio_uf, superficie_m2,
              orientacion, topografia, cota_min_m, cota_max_m, pendiente_pct,
              rol_propio, vista_360_url, notas, updated_at
       FROM parcelas WHERE proyecto_id = 1
       ORDER BY CAST(numero_lote AS INTEGER) ASC, numero_lote ASC`
    ).all();

    return jsonResponse({
      ok: true,
      count: normalizedFeatures.length,
      geojson: cleanGeoJson,
      lotes: (parcelasResult.results || []).map((r) => ({
        ...r,
        rol_propio: Boolean(r.rol_propio),
      })),
    });
  }

  if (tipo === 'avance_upload_media') {
    const filename = String(body?.filename || 'avance.jpg').replace(/[^a-zA-Z0-9._-]/g, '_');
    const contentType = String(body?.contentType || 'image/jpeg');
    const base64Data = String(body?.base64Data || '');

    if (!['image/jpeg', 'image/png', 'image/webp'].includes(contentType)) {
      return jsonResponse({ error: 'Formato de imagen no soportado (usa JPG, PNG o WebP).' }, 400);
    }
    if (!base64Data || base64Data.length > 4_500_000) {
      return jsonResponse({ error: 'Imagen vacía o demasiado pesada (máximo 3 MB).' }, 400);
    }
    if (!env.MEDIA_BUCKET) {
      return jsonResponse({ error: 'Binding MEDIA_BUCKET R2 no configurado.' }, 503);
    }

    const binary = atob(base64Data);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }

    const key = `media/avances/${Date.now()}_${filename}`;
    await env.MEDIA_BUCKET.put(key, bytes, {
      httpMetadata: { contentType },
    });

    return jsonResponse({
      ok: true,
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
         WHERE id = ? AND proyecto_id = 1`
      )
        .bind(titulo, fecha, descripcion, imagenUrl, orden, now, Number(idParam))
        .run();
    } else {
      await env.DB.prepare(
        `INSERT INTO avances_obra (proyecto_id, titulo, fecha, descripcion, imagen_url, orden, updated_at)
         VALUES (1, ?, ?, ?, ?, ?, ?)`
      )
        .bind(titulo, fecha, descripcion, imagenUrl, orden, now)
        .run();
    }

    const avancesRes = await env.DB.prepare(
      `SELECT id, titulo, fecha, descripcion, imagen_url, orden, updated_at
       FROM avances_obra WHERE proyecto_id = 1 ORDER BY orden ASC, id ASC`
    ).all();

    return jsonResponse({
      ok: true,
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

    await env.DB.prepare(`DELETE FROM avances_obra WHERE id = ? AND proyecto_id = 1`)
      .bind(Number(idParam))
      .run();

    const avancesRes = await env.DB.prepare(
      `SELECT id, titulo, fecha, descripcion, imagen_url, orden, updated_at
       FROM avances_obra WHERE proyecto_id = 1 ORDER BY orden ASC, id ASC`
    ).all();

    return jsonResponse({
      ok: true,
      avances: (avancesRes.results || []).map((r) => ({
        ...r,
        id: String(r.id),
        orden: Number(r.orden ?? 1),
      })),
    });
  }

  return jsonResponse({ error: 'Tipo de actualización no soportado.' }, 400);
}
