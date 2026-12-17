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

    const estado = body?.estado !== undefined ? String(body.estado) : String(current.estado);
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

    const mapped = (all.results || []).map((row) => ({
      ...row,
      precio_modo_master: row.precio_modo_master || 'uf',
      superficie_m2: round2(Number(row.superficie_m2)),
      superficie_util_m2: Math.max(0, round2(Number(row.superficie_util_m2))),
      superficie_servidumbre_m2: Math.max(0, round2(Number(row.superficie_servidumbre_m2 || 0))),
      rol_propio: Boolean(row.rol_propio),
      fecha_reserva:
        row.estado === 'Reservado'
          ? row.fecha_reserva || row.updated_at || now
          : null,
    }));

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

    await env.DB.prepare(
      `UPDATE proyectos
       SET brand_name = ?, brand_subtitle = ?, brand_color = ?, whatsapp_number = ?,
           project_desc = ?, project_legal = ?, marquee_text = ?, hero_image_url = ?,
           cost_escritura = ?, cost_agua = ?, cost_fosa = ?, cost_cerco = ?, updated_at = ?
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
      const numeroLote =
        String(rawNumber)
          .replace(/^(?:Lote|Parcela)\s*/i, '')
          .trim()
          .slice(0, 32) || String(i + 1);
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

      // 3. Guardar GeoJSON y URL en configuración del proyecto + sincronizar parcelas en batch preparado
      const statements = [
        env.DB.prepare(
          `UPDATE proyectos
           SET geojson_key = ?, geojson_parcelas_url = ?, geojson_parcelas_json = ?, updated_at = ?
           WHERE id = 1`
        ).bind(geojsonKey, geojsonUrl, serializedGeoJson, now),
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

  return jsonResponse({ error: 'Tipo de actualización no soportado.' }, 400);
}
