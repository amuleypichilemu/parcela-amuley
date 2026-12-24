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
      }
    } catch {
      // Continuar
    }

    const current = await env.DB.prepare(
      `SELECT * FROM parcelas WHERE proyecto_id = 1 AND numero_lote = ? LIMIT 1`
    )
      .bind(numeroLote)
      .first();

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

    await env.DB.prepare(
      `UPDATE parcelas
       SET rol_sii = ?, estado = ?, precio_clp = ?, precio_uf = ?, precio_modo_master = ?, superficie_m2 = ?,
           superficie_util_m2 = ?, superficie_servidumbre_m2 = ?,
           orientacion = ?, topografia = ?, cota_min_m = ?, cota_max_m = ?,
           pendiente_pct = ?, vista_360_url = ?, notas = ?, fecha_reserva = ?, updated_at = ?
       WHERE proyecto_id = 1 AND numero_lote = ?`
    )
      .bind(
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
        notas,
        nextFechaReserva,
        now,
        numeroLote
      )
      .run();

    const updated = await env.DB.prepare(
      `SELECT numero_lote, rol_sii, estado, precio_clp, precio_uf, precio_modo_master, superficie_m2,
              superficie_util_m2, superficie_servidumbre_m2,
              orientacion, topografia, cota_min_m, cota_max_m, pendiente_pct,
              rol_propio, vista_360_url, notas, fecha_reserva, updated_at
       FROM parcelas WHERE proyecto_id = 1 AND numero_lote = ? LIMIT 1`
    )
      .bind(numeroLote)
      .first();

    return jsonResponse({
      ok: true,
      lote: {
        ...updated,
        precio_modo_master: updated?.precio_modo_master || 'uf',
        superficie_m2: round2(Number(updated?.superficie_m2 ?? superficieM2)),
        superficie_util_m2: Math.max(0, round2(Number(updated?.superficie_util_m2 ?? utilM2))),
        superficie_servidumbre_m2: Math.max(
          0,
          round2(Number(updated?.superficie_servidumbre_m2 ?? servidumbreM2))
        ),
        rol_propio: Boolean(updated?.rol_propio),
        fecha_reserva:
          updated?.estado === 'Reservado'
            ? updated?.fecha_reserva || updated?.updated_at || now
            : null,
      },
    });
  }

  if (tipo === 'lotes_batch') {
    const updates = Array.isArray(body?.updates) ? body.updates : [];
    if (updates.length === 0) {
      return jsonResponse({ error: 'Lista de actualizaciones vacía.' }, 400);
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
      }
      if (!pCols.has('precio_modo_master')) {
        await env.DB.prepare(
          `ALTER TABLE parcelas ADD COLUMN precio_modo_master TEXT NOT NULL DEFAULT 'uf'`
        ).run();
      }
    } catch {
      // Continuar
    }

    const existingRows = await env.DB.prepare(
      `SELECT numero_lote FROM parcelas WHERE proyecto_id = 1`
    ).all();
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
        bindings.push(now, canonicalNum);
        statements.push(
          env.DB.prepare(
            `UPDATE parcelas SET ${setClauses.join(', ')} WHERE proyecto_id = 1 AND numero_lote = ?`
          ).bind(...bindings)
        );
      }
    }

    if (statements.length > 0) {
      await env.DB.batch(statements);
    }

    const all = await env.DB.prepare(
      `SELECT numero_lote, rol_sii, estado, precio_clp, precio_uf, precio_modo_master, superficie_m2,
              superficie_util_m2, superficie_servidumbre_m2,
              orientacion, topografia, cota_min_m, cota_max_m, pendiente_pct,
              rol_propio, vista_360_url, notas, fecha_reserva, updated_at
       FROM parcelas
       WHERE proyecto_id = 1
       ORDER BY CAST(numero_lote AS INTEGER) ASC, numero_lote ASC`
    ).all();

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

    return jsonResponse({ ok: true, updatedCount: statements.length, lotes: mapped });
  }

  if (tipo === 'proyecto') {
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
      if (!proyCols.has('videos_promocionales_json')) {
        await env.DB.prepare(
          `ALTER TABLE proyectos ADD COLUMN videos_promocionales_json TEXT NOT NULL DEFAULT ''`
        ).run();
      }
    } catch {
      // Continuar
    }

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
    } else if (typeof current.compra_tranquilidad_json === 'string' && current.compra_tranquilidad_json.trim()) {
      try {
        nextCompraTranquilidad = JSON.parse(current.compra_tranquilidad_json);
      } catch {
        nextCompraTranquilidad = null;
      }
    }
    const compraTranquilidadJson = nextCompraTranquilidad ? JSON.stringify(nextCompraTranquilidad) : '';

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

    await env.DB.prepare(
      `UPDATE proyectos
       SET brand_name = ?, brand_subtitle = ?, brand_color = ?, whatsapp_number = ?,
           project_desc = ?, project_legal = ?, marquee_text = ?, hero_image_url = ?,
           cost_escritura = ?, cost_agua = ?, cost_fosa = ?, cost_cerco = ?,
           pozo_profundidad_base_m = ?, pozo_factor_gradiente = ?,
           pozo_costo_metro_clp = ?, cierre_costo_metro_clp = ?,
           puntos_interes_json = ?, compra_tranquilidad_json = ?,
           videos_promocionales_json = ?, updated_at = ?
       WHERE id = 1`
    )
      .bind(
        brandName,
        brandSubtitle,
        brandColor,
        whatsappNumber,
        projectDesc,
        projectLegal,
        marqueeText,
        rawHeroImage,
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
        videosPromocionalesJson,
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
        marquee_text: marqueeText,
        hero_image_url: rawHeroImage,
        cost_escritura: costEscritura,
        cost_agua: costAgua,
        cost_fosa: costFosa,
        cost_cerco: costCerco,
        pozo_profundidad_base_m: pozoProfBaseM,
        pozo_factor_gradiente: pozoFactorGradiente,
        pozo_costo_metro_clp: pozoCostoMetroClp,
        cierre_costo_metro_clp: cierreCostoMetroClp,
        puntos_interes: nextPuntosInteres,
        compra_tranquilidad: nextCompraTranquilidad,
        videos_promocionales: nextVideosPromocionales,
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
    const geojsonKey = 'data/amuley_parcelas.geojson';
    const geojsonUrl = `/api/proyecto?media=${encodeURIComponent(geojsonKey)}`;

    try {
      // 1. Subir a R2 MEDIA_BUCKET si está configurado
      if (env.MEDIA_BUCKET) {
        await env.MEDIA_BUCKET.put(geojsonKey, serializedGeoJson, {
          httpMetadata: { contentType: 'application/geo+json; charset=utf-8' },
        });
      }

      // 2. Asegurar columnas en proyectos y parcelas si D1 es anterior
      const tableInfo = await env.DB.prepare(`PRAGMA table_info(proyectos)`).all();
      const existingCols = new Set(
        (tableInfo.results || []).map((c) => String(c.name || ''))
      );
      if (!existingCols.has('geojson_parcelas_url')) {
        await env.DB.prepare(
          `ALTER TABLE proyectos ADD COLUMN geojson_parcelas_url TEXT NOT NULL DEFAULT ''`
        ).run();
      }
      if (!existingCols.has('geojson_parcelas_json')) {
        await env.DB.prepare(
          `ALTER TABLE proyectos ADD COLUMN geojson_parcelas_json TEXT NOT NULL DEFAULT ''`
        ).run();
      }
      if (!existingCols.has('centro_lat')) {
        await env.DB.prepare(
          `ALTER TABLE proyectos ADD COLUMN centro_lat REAL NOT NULL DEFAULT -34.415`
        ).run();
      }
      if (!existingCols.has('centro_lng')) {
        await env.DB.prepare(
          `ALTER TABLE proyectos ADD COLUMN centro_lng REAL NOT NULL DEFAULT -71.9857`
        ).run();
      }

      const parcelaTableInfo = await env.DB.prepare(`PRAGMA table_info(parcelas)`).all();
      const parcelaCols = new Set(
        (parcelaTableInfo.results || []).map((c) => String(c.name || ''))
      );
      if (!parcelaCols.has('superficie_servidumbre_m2')) {
        await env.DB.prepare(
          `ALTER TABLE parcelas ADD COLUMN superficie_servidumbre_m2 REAL NOT NULL DEFAULT 0`
        ).run();
      }
      if (!parcelaCols.has('superficie_util_m2')) {
        await env.DB.prepare(
          `ALTER TABLE parcelas ADD COLUMN superficie_util_m2 REAL NOT NULL DEFAULT 5000`
        ).run();
      }

      const pruneMissing = body?.prune_missing === true;

      // 3. Guardar GeoJSON, URL y centroide en proyectos + sincronizar parcelas en batch preparado
      const statements = [
        env.DB.prepare(
          `UPDATE proyectos
           SET geojson_key = ?, geojson_parcelas_url = ?, geojson_parcelas_json = ?,
               centro_lat = ?, centro_lng = ?, updated_at = ?
           WHERE id = 1`
        ).bind(geojsonKey, geojsonUrl, serializedGeoJson, centroLat, centroLng, now),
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
                ) VALUES (1, ?, ?, 'Disponible', 25900000, 670, ?, ?, ?, 'Norte', 'Planicie suave', 140, 148, 4.5, 1, '', 'Parcela sincronizada desde plano georreferenciado.', ?)
                ON CONFLICT(numero_lote) DO UPDATE SET
                  superficie_m2 = excluded.superficie_m2,
                  superficie_servidumbre_m2 = excluded.superficie_servidumbre_m2,
                  superficie_util_m2 = ROUND(MAX(0, excluded.superficie_m2 - excluded.superficie_servidumbre_m2), 2),
                  updated_at = excluded.updated_at`
              ).bind(item.numeroLote, item.rolSii, item.superficieM2, item.utilM2, item.servidumbreM2, now)
            );
          } else {
            statements.push(
              env.DB.prepare(
                `INSERT INTO parcelas (
                  proyecto_id, numero_lote, rol_sii, estado, precio_clp, precio_uf, superficie_m2,
                  superficie_util_m2, superficie_servidumbre_m2,
                  orientacion, topografia, cota_min_m, cota_max_m, pendiente_pct, rol_propio,
                  vista_360_url, notas, updated_at
                ) VALUES (1, ?, ?, 'Disponible', 25900000, 670, ?, ?, 0, 'Norte', 'Planicie suave', 140, 148, 4.5, 1, '', 'Parcela sincronizada desde plano georreferenciado.', ?)
                ON CONFLICT(numero_lote) DO UPDATE SET
                  superficie_m2 = excluded.superficie_m2,
                  superficie_util_m2 = ROUND(MAX(0, excluded.superficie_m2 - COALESCE(parcelas.superficie_servidumbre_m2, 0)), 2),
                  updated_at = excluded.updated_at`
              ).bind(item.numeroLote, item.rolSii, item.superficieM2, item.superficieM2, now)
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
              ) VALUES (1, ?, ?, 'Disponible', 25900000, 670, ?, ?, ?, 'Norte', 'Planicie suave', 140, 148, 4.5, 1, '', 'Parcela sincronizada desde plano georreferenciado.', ?)`
            ).bind(item.numeroLote, item.rolSii, item.superficieM2, item.utilM2, item.servidumbreM2, now)
          );
        }
      }

      if (pruneMissing) {
        const existingRows = await env.DB.prepare(
          `SELECT numero_lote FROM parcelas WHERE proyecto_id = 1`
        ).all();
        for (const row of existingRows.results || []) {
          const existingNum = String(row.numero_lote || '').trim();
          if (existingNum && !seenLotNumbers.has(existingNum)) {
            statements.push(
              env.DB.prepare(
                `DELETE FROM parcelas WHERE proyecto_id = 1 AND numero_lote = ?`
              ).bind(existingNum)
            );
          }
        }
      }

      await env.DB.batch(statements);

      const parcelasResult = await env.DB.prepare(
        `SELECT numero_lote, rol_sii, estado, precio_clp, precio_uf, superficie_m2,
                superficie_util_m2, superficie_servidumbre_m2,
                orientacion, topografia, cota_min_m, cota_max_m, pendiente_pct,
                rol_propio, vista_360_url, notas, updated_at
         FROM parcelas WHERE proyecto_id = 1
         ORDER BY CAST(numero_lote AS INTEGER) ASC, numero_lote ASC`
      ).all();

      return jsonResponse({
        ok: true,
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
          return {
            ...r,
            numero_lote: normalizeNumeroLote(r.numero_lote) || String(r.numero_lote ?? '').trim(),
            estado: normalizeEstadoLote(r.estado),
            superficie_m2: total,
            superficie_servidumbre_m2: serv,
            superficie_util_m2: util,
            rol_propio: Boolean(r.rol_propio),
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

    try {
      await env.DB.prepare(
        `CREATE TABLE IF NOT EXISTS documentos_legales (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          proyecto_id INTEGER NOT NULL DEFAULT 1,
          tipo_doc TEXT NOT NULL UNIQUE,
          titulo TEXT NOT NULL DEFAULT '',
          archivo_url TEXT NOT NULL,
          r2_key TEXT NOT NULL DEFAULT '',
          nombre_archivo TEXT NOT NULL DEFAULT '',
          fecha_emision TEXT DEFAULT '',
          fecha_vencimiento TEXT DEFAULT '',
          vigencia_dias INTEGER,
          subido_por TEXT NOT NULL DEFAULT '',
          updated_at TEXT NOT NULL,
          FOREIGN KEY (proyecto_id) REFERENCES proyectos(id)
        )`
      ).run();
    } catch {
      // Continuar si ya existe
    }

    const listLegalDocs = async () => {
      const res = await env.DB.prepare(
        `SELECT * FROM documentos_legales WHERE proyecto_id = 1`
      ).all();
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
          `SELECT r2_key FROM documentos_legales WHERE proyecto_id = 1 AND tipo_doc = ? LIMIT 1`
        )
          .bind(tipoDoc)
          .first();
        if (existing?.r2_key && env.MEDIA_BUCKET) {
          await env.MEDIA_BUCKET.delete(String(existing.r2_key));
        }
      } catch {
        // Ignorar errores al limpiar objeto previo en R2
      }

      await env.DB.prepare(
        `DELETE FROM documentos_legales WHERE proyecto_id = 1 AND tipo_doc = ?`
      )
        .bind(tipoDoc)
        .run();

      const documentos_legales = await listLegalDocs();
      return jsonResponse({ ok: true, documentos_legales });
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

    const r2Key = `media/legal/${tipoDoc}_${Date.now()}_${filename}`;
    await env.MEDIA_BUCKET.put(r2Key, bytes, {
      httpMetadata: { contentType: 'application/pdf' },
    });

    // Limpiar versión anterior del mismo slot en R2 si existía
    try {
      const previous = await env.DB.prepare(
        `SELECT r2_key FROM documentos_legales WHERE proyecto_id = 1 AND tipo_doc = ? LIMIT 1`
      )
        .bind(tipoDoc)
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
      ) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(tipo_doc) DO UPDATE SET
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
    return jsonResponse({ ok: true, documentos_legales });
  }

  return jsonResponse({ error: 'Tipo de actualización no soportado.' }, 400);
}
