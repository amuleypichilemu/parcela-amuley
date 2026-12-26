import { jsonResponse } from '../../_utils/auth.js';
import {
  DEFAULT_CONECTIVIDAD_IMAGE,
  DEFAULT_HERO_IMAGE,
  ensureMultiProyectoSchema,
  formatProyectoConfigFromRow,
  listAllProyectoSummaries,
  normalizeDomainHost,
  slugifyProjectName,
  validateProjectSlug,
} from '../../_utils/proyectos.js';

export async function onRequestGet(context) {
  const { env, data } = context;

  if (!data?.user) {
    return jsonResponse({ error: 'Sesión administrativa requerida.' }, 401);
  }
  if (!env.DB) {
    return jsonResponse({ error: 'Binding DB de Cloudflare D1 no configurado.' }, 503);
  }

  await ensureMultiProyectoSchema(env.DB);
  const proyectos = await listAllProyectoSummaries(env.DB, { onlyActive: false });
  return jsonResponse({ proyectos });
}

export async function onRequestPost(context) {
  const { request, env, data } = context;

  if (!data?.user) {
    return jsonResponse({ error: 'Sesión administrativa requerida.' }, 401);
  }

  const userRole = String(data.user.rol || '').trim().toLowerCase();
  if (userRole !== 'admin') {
    return jsonResponse(
      { error: 'Solo los usuarios con rol ADMIN pueden crear nuevas parcelaciones.' },
      403
    );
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

  await ensureMultiProyectoSchema(env.DB);

  const brandName = String(body?.brand_name || '').trim().slice(0, 80);
  if (brandName.length < 2) {
    return jsonResponse(
      { error: 'Ingresa un nombre válido para el loteo (mínimo 2 caracteres).' },
      400
    );
  }

  const rawSlug = String(body?.slug || brandName).trim();
  const slug = slugifyProjectName(rawSlug);
  if (!validateProjectSlug(slug)) {
    return jsonResponse(
      {
        error:
          'El identificador URL (slug) debe usar solo minúsculas, números y guiones (ej. amuley-2).',
      },
      400
    );
  }

  const rawDominio = String(body?.dominio_personalizado || '').trim();
  const dominioPersonalizado = rawDominio ? normalizeDomainHost(rawDominio) : '';
  if (rawDominio && !dominioPersonalizado) {
    return jsonResponse(
      {
        error:
          'El dominio personalizado ingresado no es válido (ej. etapa2.parcelasamuley.cl).',
      },
      400
    );
  }

  const comuna = String(body?.comuna || '').trim().slice(0, 80) || 'Pichilemu';
  const region = String(body?.region || '').trim().slice(0, 80) || "O'Higgins";
  const sector = String(body?.sector || '').trim().slice(0, 80) || 'Sector Rural';
  const brandColor =
    typeof body?.brand_color === 'string' && /^#[0-9A-Fa-f]{6}$/.test(body.brand_color.trim())
      ? body.brand_color.trim()
      : '#2D6A4F';
  const whatsappNumber =
    String(body?.whatsapp_number || '')
      .replace(/[^\d]/g, '')
      .slice(0, 18) || '56987654321';

  const existingSlug = await env.DB.prepare(
    `SELECT id FROM proyectos WHERE LOWER(slug) = LOWER(?) LIMIT 1`
  )
    .bind(slug)
    .first();
  if (existingSlug) {
    return jsonResponse(
      { error: `Ya existe una parcelación registrada con el identificador URL "${slug}".` },
      409
    );
  }

  if (dominioPersonalizado) {
    const existingDomain = await env.DB.prepare(
      `SELECT id FROM proyectos WHERE LOWER(TRIM(dominio_personalizado)) = LOWER(?) LIMIT 1`
    )
      .bind(dominioPersonalizado)
      .first();
    if (existingDomain) {
      return jsonResponse(
        {
          error: `El dominio "${dominioPersonalizado}" ya está asignado a otro proyecto.`,
        },
        409
      );
    }
  }

  const now = new Date().toISOString();
  const brandSubtitle = `${sector ? `${sector}, ` : ''}${comuna} · Rol Propio`;
  const marqueeText = `Preventa Exclusiva · ${brandName} · Parcelas desde 5.000 m² · Rol Propio Individual · ${sector}, ${comuna}`;
  const projectDesc = `Explora en nuestro masterplan satelital 2D/3D cada parcela de ${brandName} en ${sector}, ${comuna} (${region}): valores en tiempo real, topografía, simulación solar, profundidad de napa y costos llave en mano.`;
  const projectLegal = `Subdivisión predial aprobada DL 3.516 en ${comuna}, ${region}. Rol propio individual.`;
  const puntosInteresJson = JSON.stringify([
    {
      id: 'poi_1',
      nombre: `Centro urbano de ${comuna}`,
      distancia_km: 12.0,
      tiempo_min: 15,
      descripcion: `Servicios principales, comercio local y conectividad comunal en ${comuna}.`,
    },
    {
      id: 'poi_2',
      nombre: `Sector ${sector}`,
      distancia_km: 2.5,
      tiempo_min: 5,
      descripcion: `Entorno inmediato del proyecto en la Región de ${region}.`,
    },
  ]);

  try {
    const nextIdRow = await env.DB.prepare(
      `SELECT COALESCE(MAX(CAST(id AS INTEGER)), 0) + 1 AS next_id FROM proyectos`
    ).first();
    const nextId = Math.max(1, Number(nextIdRow?.next_id || 1));
    const nextIdStr = String(nextId);
    const dominioValue = dominioPersonalizado ? dominioPersonalizado : null;

    await env.DB.prepare(
      `INSERT INTO proyectos (
        id, empresa_id, nombre, slug, dominio_personalizado, comuna, region, sector, activo,
        brand_name, brand_subtitle, brand_color, whatsapp_number,
        project_desc, project_legal, marquee_text, hero_image_url, conectividad_image_url,
        centro_lat, centro_lng,
        cost_escritura, cost_agua, cost_fosa, cost_cerco,
        pozo_profundidad_base_m, pozo_factor_gradiente, pozo_costo_metro_clp, cierre_costo_metro_clp,
        puntos_interes_json, geojson_key, geojson_parcelas_url, geojson_parcelas_json, updated_at
      ) VALUES (?, '1', ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, -34.415, -71.9857, 690000, 3500000, 1800000, 3480000, 25, 0.75, 120000, 12000, ?, '', '', '', ?)`
    )
      .bind(
        nextIdStr,
        brandName,
        slug,
        dominioValue,
        comuna,
        region,
        sector,
        brandName,
        brandSubtitle.slice(0, 120),
        brandColor,
        whatsappNumber,
        projectDesc,
        projectLegal,
        marqueeText.slice(0, 240),
        DEFAULT_HERO_IMAGE,
        DEFAULT_CONECTIVIDAD_IMAGE,
        puntosInteresJson,
        now
      )
      .run();

    const newId = nextId;
    const geojsonKey = `proyectos/${newId}/plano.geojson`;
    const geojsonUrl = `/api/proyecto?media=${encodeURIComponent(geojsonKey)}`;
    await env.DB.prepare(
      `UPDATE proyectos SET geojson_key = ?, geojson_parcelas_url = ? WHERE CAST(id AS TEXT) = CAST(? AS TEXT)`
    )
      .bind(geojsonKey, geojsonUrl, nextIdStr)
      .run();

    const createdRow = await env.DB.prepare(
      `SELECT * FROM proyectos WHERE CAST(id AS TEXT) = CAST(? AS TEXT) LIMIT 1`
    )
      .bind(nextIdStr)
      .first();

    const proyectos = await listAllProyectoSummaries(env.DB, { onlyActive: false });
    const config = formatProyectoConfigFromRow(createdRow);

    return jsonResponse(
      {
        ok: true,
        proyecto: config,
        config,
        proyectos,
      },
      201
    );
  } catch (err) {
    return jsonResponse(
      { error: err?.message || 'Error al crear el proyecto en Cloudflare D1.' },
      500
    );
  }
}

export async function onRequestDelete(context) {
  const { request, env, data } = context;

  if (!data?.user) {
    return jsonResponse({ error: 'Sesión administrativa requerida.' }, 401);
  }

  const userRole = String(data.user.rol || '').trim().toLowerCase();
  if (userRole !== 'admin') {
    return jsonResponse(
      { error: 'Solo los usuarios con rol ADMIN pueden eliminar parcelaciones.' },
      403
    );
  }

  if (!env.DB) {
    return jsonResponse({ error: 'Binding DB de Cloudflare D1 no configurado.' }, 503);
  }

  await ensureMultiProyectoSchema(env.DB);

  const url = new URL(request.url);
  let targetId = String(url.searchParams.get('id') || '').trim();
  if (!targetId) {
    try {
      const body = await request.json();
      targetId = String(body?.id ?? body?.proyecto_id ?? '').trim();
    } catch {
      targetId = '';
    }
  }

  if (!targetId) {
    return jsonResponse({ error: 'Debes indicar el ID de la parcelación a eliminar.' }, 400);
  }

  if (targetId === '1') {
    return jsonResponse(
      { error: 'La parcelación principal (ID 1) no puede ser eliminada.' },
      400
    );
  }

  const existing = await env.DB.prepare(
    `SELECT * FROM proyectos WHERE CAST(id AS TEXT) = CAST(? AS TEXT) LIMIT 1`
  )
    .bind(targetId)
    .first();

  if (!existing) {
    return jsonResponse({ error: 'Parcelación no encontrada en D1.' }, 404);
  }

  const canonicalId = String(existing.id);
  if (canonicalId === '1') {
    return jsonResponse(
      { error: 'La parcelación principal (ID 1) no puede ser eliminada.' },
      400
    );
  }

  try {
    const childTables = [
      'ventas_documentos',
      'ventas_expedientes',
      'documentos_legales',
      'avances_obra',
      'leads',
      'parcelas',
    ];
    for (const table of childTables) {
      try {
        await env.DB.prepare(`DELETE FROM ${table} WHERE CAST(proyecto_id AS TEXT) = CAST(? AS TEXT)`)
          .bind(canonicalId)
          .run();
      } catch {
        // Ignorar si una tabla opcional no existe aún en la base de datos
      }
    }

    await env.DB.prepare(`DELETE FROM proyectos WHERE CAST(id AS TEXT) = CAST(? AS TEXT)`)
      .bind(canonicalId)
      .run();

    // Limpieza opcional en R2 bajo el prefijo proyectos/{id}/
    if (env.MEDIA_BUCKET && typeof env.MEDIA_BUCKET.list === 'function') {
      try {
        const prefix = `proyectos/${canonicalId}/`;
        let cursor = undefined;
        do {
          const listed = await env.MEDIA_BUCKET.list(cursor ? { prefix, cursor } : { prefix });
          const keys = (listed?.objects || []).map((obj) => obj.key).filter(Boolean);
          if (keys.length > 0 && typeof env.MEDIA_BUCKET.delete === 'function') {
            await env.MEDIA_BUCKET.delete(keys);
          }
          cursor = listed?.truncated ? listed.cursor : undefined;
        } while (cursor);
      } catch {
        // Continuar aunque no se puedan purgar archivos de R2
      }
    }

    const proyectos = await listAllProyectoSummaries(env.DB, { onlyActive: false });
    return jsonResponse({
      ok: true,
      deleted_id: canonicalId,
      proyectos,
    });
  } catch (err) {
    return jsonResponse(
      { error: err?.message || 'Error al eliminar la parcelación en Cloudflare D1.' },
      500
    );
  }
}

