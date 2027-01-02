export const DEFAULT_MARQUEE =
  'Preventa Exclusiva · Parcelas desde 5.000 m² · Rol Propio Individual · Alto Ramírez, Pichilemu';
export const DEFAULT_HERO_IMAGE = '/src/assets/images/hero_pichilemu_coast_1797440650210.jpg';
export const DEFAULT_CONECTIVIDAD_IMAGE = '/src/assets/images/parcela_vista_mar_1797440652100.jpg';

export const DEFAULT_PUNTOS_INTERES = [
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

export function slugifyProjectName(raw) {
  return String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)
    .replace(/-+$/g, '');
}

export function validateProjectSlug(slug) {
  const s = String(slug || '').trim();
  if (s.length < 2 || s.length > 48) return false;
  return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(s);
}

export function normalizeDomainHost(raw) {
  let s = String(raw || '').trim().toLowerCase();
  if (!s) return '';
  s = s.replace(/^https?:\/\//i, '');
  s = s.split('/')[0].split('?')[0].split('#')[0];
  s = s.replace(/:\d+$/, '').trim();
  if (!s) return '';
  if (!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/.test(s)) {
    return '';
  }
  return s.slice(0, 120);
}

export function sanitizeFilename(raw, fallback = 'archivo') {
  const base = String(raw || fallback).split(/[\\/]/).pop() || fallback;
  const cleaned = base
    .replace(/\.\.+/g, '.')
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/^_+/, '')
    .slice(0, 120);
  return cleaned || fallback;
}

export function buildProjectR2Key(proyectoId, category, filename = '') {
  const idNum = Number(proyectoId);
  const safeId = Number.isInteger(idNum) && idNum > 0 ? idNum : 1;
  if (category === 'plano') {
    return `proyectos/${safeId}/plano.geojson`;
  }
  const safeFile = sanitizeFilename(filename, 'media.bin');
  if (category === 'legales') {
    return `proyectos/${safeId}/legales/${safeFile}`;
  }
  if (category === 'avances') {
    return `proyectos/${safeId}/media/avances/${safeFile}`;
  }
  if (category === 'ia') {
    return `proyectos/${safeId}/media/ia/${safeFile}`;
  }
  if (category === 'tour360') {
    return `proyectos/${safeId}/tour360/${safeFile}`;
  }
  return `proyectos/${safeId}/media/${safeFile}`;
}

export function extractRequestHost(request) {
  const rawHost =
    request.headers.get('x-forwarded-host') ||
    request.headers.get('host') ||
    new URL(request.url).hostname ||
    '';
  return String(rawHost).split(',')[0].trim().toLowerCase().replace(/:\d+$/, '');
}

export function normalizeProyectoId(raw, fallback = 1) {
  if (raw === null || raw === undefined) return fallback;
  const str = String(raw).trim();
  if (!str) return fallback;
  const num = Number(str);
  return Number.isInteger(num) && num > 0 ? num : fallback;
}

export async function ensureMultiProyectoSchema(db) {
  if (!db) return;

  // Asegurar tabla empresas y registro base id = 1 (requerido por FK empresa_id en proyectos)
  try {
    await db
      .prepare(
        `CREATE TABLE IF NOT EXISTS empresas (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          nombre TEXT NOT NULL,
          rut TEXT NOT NULL DEFAULT '',
          slug TEXT NOT NULL UNIQUE,
          email_contacto TEXT NOT NULL DEFAULT '',
          telefono TEXT NOT NULL DEFAULT '',
          plan TEXT NOT NULL DEFAULT 'pro',
          activa INTEGER NOT NULL DEFAULT 1,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        )`
      )
      .run();
    await db
      .prepare(
        `INSERT OR IGNORE INTO empresas (
          id, nombre, rut, slug, email_contacto, telefono, plan, activa, created_at, updated_at
        ) VALUES (
          1, 'Parcelas Amuley SpA', '77.000.000-0', 'amuley', 'amuleypichilemu@gmail.com', '56987654321', 'enterprise', 1, datetime('now'), datetime('now')
        )`
      )
      .run();
  } catch {
    // Continuar
  }

  try {
    const proyInfo = await db.prepare(`PRAGMA table_info(proyectos)`).all();
    const proyCols = new Set((proyInfo.results || []).map((c) => String(c.name || '')));
    const proyAlterCols = [
      ['empresa_id', `INTEGER NOT NULL DEFAULT 1`],
      ['nombre', `TEXT NOT NULL DEFAULT ''`],
      ['dominio_personalizado', `TEXT NOT NULL DEFAULT ''`],
      ['comuna', `TEXT NOT NULL DEFAULT 'Pichilemu'`],
      ['region', `TEXT NOT NULL DEFAULT 'O''Higgins'`],
      ['sector', `TEXT NOT NULL DEFAULT 'Alto Ramírez'`],
      ['activo', `INTEGER NOT NULL DEFAULT 1`],
      ['logo_url', `TEXT NOT NULL DEFAULT ''`],
      ['contact_email', `TEXT NOT NULL DEFAULT 'amuleypichilemu@gmail.com'`],
      ['project_sector', `TEXT NOT NULL DEFAULT 'Alto Ramírez, Pichilemu'`],
      ['project_location', `TEXT NOT NULL DEFAULT 'Pichilemu, Región de O''Higgins, Chile'`],
      ['marquee_text', `TEXT NOT NULL DEFAULT 'Preventa Exclusiva · Parcelas desde 5.000 m² · Rol Propio Individual · Alto Ramírez, Pichilemu'`],
      ['hero_image_url', `TEXT NOT NULL DEFAULT '/src/assets/images/hero_pichilemu_coast_1797440650210.jpg'`],
      ['hero_video_url', `TEXT NOT NULL DEFAULT ''`],
      ['conectividad_image_url', `TEXT NOT NULL DEFAULT '/src/assets/images/parcela_vista_mar_1797440652100.jpg'`],
      ['geojson_key', `TEXT NOT NULL DEFAULT 'data/amuley_parcelas.geojson'`],
      ['geojson_parcelas_url', `TEXT NOT NULL DEFAULT ''`],
      ['geojson_parcelas_json', `TEXT NOT NULL DEFAULT ''`],
      ['centro_lat', `REAL NOT NULL DEFAULT -34.415`],
      ['centro_lng', `REAL NOT NULL DEFAULT -71.9857`],
      ['cost_empalme', `INTEGER NOT NULL DEFAULT 1850000`],
      ['cost_cerco_ml', `INTEGER NOT NULL DEFAULT 12000`],
      ['pozo_profundidad_base_m', `REAL NOT NULL DEFAULT 25`],
      ['pozo_factor_gradiente', `REAL NOT NULL DEFAULT 0.75`],
      ['pozo_costo_metro_clp', `INTEGER NOT NULL DEFAULT 120000`],
      ['costo_pozo_metro_clp', `INTEGER NOT NULL DEFAULT 120000`],
      ['cierre_costo_metro_clp', `INTEGER NOT NULL DEFAULT 12000`],
      ['costo_cerco_metro_clp', `INTEGER NOT NULL DEFAULT 12000`],
      ['puntos_interes_json', `TEXT NOT NULL DEFAULT ''`],
      ['compra_tranquilidad_json', `TEXT NOT NULL DEFAULT ''`],
      ['contenido_web_json', `TEXT NOT NULL DEFAULT ''`],
      ['videos_promocionales_json', `TEXT NOT NULL DEFAULT ''`],
      ['theme_colors_json', `TEXT NOT NULL DEFAULT ''`],
      ['config_json', `TEXT NOT NULL DEFAULT ''`],
    ];
    for (const [colName, colDef] of proyAlterCols) {
      if (!proyCols.has(colName)) {
        await db.prepare(`ALTER TABLE proyectos ADD COLUMN ${colName} ${colDef}`).run();
      }
    }
  } catch {
    // Continuar
  }

  // Asegurar tabla documentos_legales con slot_id y UNIQUE(proyecto_id, slot_id) / UNIQUE(proyecto_id, tipo_doc)
  try {
    await db
      .prepare(
        `CREATE TABLE IF NOT EXISTS documentos_legales (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          proyecto_id INTEGER NOT NULL DEFAULT 1,
          slot_id TEXT DEFAULT NULL,
          tipo_doc TEXT NOT NULL,
          titulo TEXT NOT NULL DEFAULT '',
          archivo_url TEXT NOT NULL,
          r2_key TEXT NOT NULL DEFAULT '',
          nombre_archivo TEXT NOT NULL DEFAULT '',
          fecha_emision TEXT DEFAULT '',
          fecha_vencimiento TEXT DEFAULT '',
          vigencia_dias INTEGER,
          subido_por TEXT NOT NULL DEFAULT '',
          updated_at TEXT NOT NULL,
          UNIQUE (proyecto_id, tipo_doc),
          UNIQUE (proyecto_id, slot_id),
          FOREIGN KEY (proyecto_id) REFERENCES proyectos(id)
        )`
      )
      .run();

    const docInfo = await db.prepare(`PRAGMA table_info(documentos_legales)`).all();
    const docCols = new Set((docInfo.results || []).map((c) => String(c.name || '')));
    if (!docCols.has('slot_id')) {
      await db
        .prepare(`ALTER TABLE documentos_legales ADD COLUMN slot_id TEXT DEFAULT NULL`)
        .run();
    }

    const docMaster = await db
      .prepare(`SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'documentos_legales'`)
      .first();
    const docSql = String(docMaster?.sql || '');
    const needsDocRebuild =
      Boolean(docSql) &&
      /tipo_doc\s+TEXT\s+NOT\s+NULL\s+UNIQUE/i.test(docSql) &&
      !/UNIQUE\s*\(\s*proyecto_id\s*,\s*tipo_doc\s*\)/i.test(docSql);

    if (needsDocRebuild && typeof db.batch === 'function') {
      await db.batch([
        db.prepare(`PRAGMA foreign_keys = OFF`),
        db.prepare(`DROP TABLE IF EXISTS documentos_legales_new`),
        db.prepare(
          `CREATE TABLE documentos_legales_new (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            proyecto_id INTEGER NOT NULL DEFAULT 1,
            slot_id TEXT DEFAULT NULL,
            tipo_doc TEXT NOT NULL,
            titulo TEXT NOT NULL DEFAULT '',
            archivo_url TEXT NOT NULL,
            r2_key TEXT NOT NULL DEFAULT '',
            nombre_archivo TEXT NOT NULL DEFAULT '',
            fecha_emision TEXT DEFAULT '',
            fecha_vencimiento TEXT DEFAULT '',
            vigencia_dias INTEGER,
            subido_por TEXT NOT NULL DEFAULT '',
            updated_at TEXT NOT NULL,
            UNIQUE (proyecto_id, tipo_doc),
            UNIQUE (proyecto_id, slot_id),
            FOREIGN KEY (proyecto_id) REFERENCES proyectos(id)
          )`
        ),
        db.prepare(
          `INSERT INTO documentos_legales_new (
            id, proyecto_id, slot_id, tipo_doc, titulo, archivo_url, r2_key, nombre_archivo,
            fecha_emision, fecha_vencimiento, vigencia_dias, subido_por, updated_at
          )
          SELECT id, COALESCE(proyecto_id, 1), slot_id, tipo_doc, titulo, archivo_url, r2_key, nombre_archivo,
                 fecha_emision, fecha_vencimiento, vigencia_dias, subido_por, updated_at
          FROM documentos_legales`
        ),
        db.prepare(`DROP TABLE documentos_legales`),
        db.prepare(`ALTER TABLE documentos_legales_new RENAME TO documentos_legales`),
        db.prepare(
          `CREATE UNIQUE INDEX IF NOT EXISTS idx_documentos_legales_proyecto_slot ON documentos_legales(proyecto_id, slot_id)`
        ),
        db.prepare(
          `CREATE UNIQUE INDEX IF NOT EXISTS idx_documentos_legales_proyecto_tipo ON documentos_legales(proyecto_id, tipo_doc)`
        ),
        db.prepare(`PRAGMA foreign_keys = ON`),
      ]);
    } else {
      await db
        .prepare(
          `CREATE UNIQUE INDEX IF NOT EXISTS idx_documentos_legales_proyecto_slot ON documentos_legales(proyecto_id, slot_id)`
        )
        .run();
      await db
        .prepare(
          `CREATE UNIQUE INDEX IF NOT EXISTS idx_documentos_legales_proyecto_tipo ON documentos_legales(proyecto_id, tipo_doc)`
        )
        .run();
    }
  } catch {
    // Continuar
  }

  // Asegurar columnas en parcelas (incl. imagen_ia_url y galeria_fotos_json) y restricción compuesta UNIQUE(proyecto_id, numero_lote)
  try {
    const pInfo = await db.prepare(`PRAGMA table_info(parcelas)`).all();
    const pCols = new Set((pInfo.results || []).map((c) => String(c.name || '')));
    if (!pCols.has('superficie_servidumbre_m2')) {
      await db
        .prepare(`ALTER TABLE parcelas ADD COLUMN superficie_servidumbre_m2 REAL NOT NULL DEFAULT 0`)
        .run();
    }
    if (!pCols.has('superficie_util_m2')) {
      await db
        .prepare(`ALTER TABLE parcelas ADD COLUMN superficie_util_m2 REAL NOT NULL DEFAULT 5000`)
        .run();
      await db
        .prepare(
          `UPDATE parcelas SET superficie_util_m2 = ROUND(MAX(0, superficie_m2 - COALESCE(superficie_servidumbre_m2, 0)), 2)`
        )
        .run();
    }
    if (!pCols.has('precio_modo_master')) {
      await db
        .prepare(`ALTER TABLE parcelas ADD COLUMN precio_modo_master TEXT NOT NULL DEFAULT 'uf'`)
        .run();
    }
    if (!pCols.has('precio_uf')) {
      await db
        .prepare(`ALTER TABLE parcelas ADD COLUMN precio_uf REAL NOT NULL DEFAULT 0`)
        .run();
    }
    if (!pCols.has('fecha_reserva')) {
      await db.prepare(`ALTER TABLE parcelas ADD COLUMN fecha_reserva TEXT`).run();
    }
    if (!pCols.has('r2_media_key')) {
      await db
        .prepare(`ALTER TABLE parcelas ADD COLUMN r2_media_key TEXT NOT NULL DEFAULT ''`)
        .run();
    }
    if (!pCols.has('imagen_ia_url')) {
      await db
        .prepare(`ALTER TABLE parcelas ADD COLUMN imagen_ia_url TEXT NOT NULL DEFAULT ''`)
        .run();
    }
    if (!pCols.has('galeria_fotos_json')) {
      await db
        .prepare(`ALTER TABLE parcelas ADD COLUMN galeria_fotos_json TEXT NOT NULL DEFAULT '[]'`)
        .run();
    }
    if (!pCols.has('vista_360_fotos_json')) {
      await db
        .prepare(`ALTER TABLE parcelas ADD COLUMN vista_360_fotos_json TEXT NOT NULL DEFAULT '[]'`)
        .run();
    }

    const parcelaMaster = await db
      .prepare(`SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'parcelas'`)
      .first();
    const parcelaSql = String(parcelaMaster?.sql || '');
    const needsParcelaRebuild =
      Boolean(parcelaSql) &&
      /numero_lote\s+TEXT\s+NOT\s+NULL\s+UNIQUE/i.test(parcelaSql) &&
      !/UNIQUE\s*\(\s*proyecto_id\s*,\s*numero_lote\s*\)/i.test(parcelaSql);

    if (needsParcelaRebuild && typeof db.batch === 'function') {
      await db.batch([
        db.prepare(`PRAGMA foreign_keys = OFF`),
        db.prepare(`DROP TABLE IF EXISTS parcelas_new`),
        db.prepare(
          `CREATE TABLE parcelas_new (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            proyecto_id INTEGER NOT NULL DEFAULT 1,
            numero_lote TEXT NOT NULL,
            rol_sii TEXT NOT NULL DEFAULT '',
            estado TEXT NOT NULL DEFAULT 'Disponible' CHECK (estado IN ('Disponible', 'Reservado', 'Vendido')),
            precio_clp INTEGER NOT NULL DEFAULT 0,
            precio_uf REAL NOT NULL DEFAULT 0,
            precio_modo_master TEXT NOT NULL DEFAULT 'uf',
            superficie_m2 REAL NOT NULL DEFAULT 5000,
            superficie_util_m2 REAL NOT NULL DEFAULT 5000,
            superficie_servidumbre_m2 REAL NOT NULL DEFAULT 0,
            orientacion TEXT NOT NULL DEFAULT 'Norte',
            topografia TEXT NOT NULL DEFAULT 'Planicie suave',
            cota_min_m INTEGER NOT NULL DEFAULT 140,
            cota_max_m INTEGER NOT NULL DEFAULT 148,
            pendiente_pct REAL NOT NULL DEFAULT 4.5,
            rol_propio INTEGER NOT NULL DEFAULT 1,
            vista_360_url TEXT NOT NULL DEFAULT '',
            vista_360_fotos_json TEXT NOT NULL DEFAULT '[]',
            imagen_ia_url TEXT NOT NULL DEFAULT '',
            galeria_fotos_json TEXT NOT NULL DEFAULT '[]',
            r2_media_key TEXT NOT NULL DEFAULT '',
            notas TEXT NOT NULL DEFAULT '',
            fecha_reserva TEXT,
            updated_at TEXT NOT NULL,
            UNIQUE (proyecto_id, numero_lote),
            FOREIGN KEY (proyecto_id) REFERENCES proyectos(id)
          )`
        ),
        db.prepare(
          `INSERT INTO parcelas_new (
            id, proyecto_id, numero_lote, rol_sii, estado, precio_clp, precio_uf, precio_modo_master,
            superficie_m2, superficie_util_m2, superficie_servidumbre_m2, orientacion, topografia,
            cota_min_m, cota_max_m, pendiente_pct, rol_propio, vista_360_url, vista_360_fotos_json,
            imagen_ia_url, galeria_fotos_json, r2_media_key, notas, fecha_reserva, updated_at
          )
          SELECT id, COALESCE(proyecto_id, 1), numero_lote, rol_sii, estado, precio_clp, precio_uf,
                 COALESCE(precio_modo_master, 'uf'), superficie_m2,
                 COALESCE(superficie_util_m2, superficie_m2),
                 COALESCE(superficie_servidumbre_m2, 0),
                 orientacion, topografia, cota_min_m, cota_max_m, pendiente_pct, rol_propio,
                 vista_360_url, COALESCE(vista_360_fotos_json, '[]'),
                 COALESCE(imagen_ia_url, ''), COALESCE(galeria_fotos_json, '[]'),
                 COALESCE(r2_media_key, ''), notas, fecha_reserva, updated_at
          FROM parcelas`
        ),
        db.prepare(`DROP TABLE parcelas`),
        db.prepare(`ALTER TABLE parcelas_new RENAME TO parcelas`),
        db.prepare(
          `CREATE UNIQUE INDEX IF NOT EXISTS idx_parcelas_proyecto_lote ON parcelas(proyecto_id, numero_lote)`
        ),
        db.prepare(`PRAGMA foreign_keys = ON`),
      ]);
    } else {
      await db
        .prepare(
          `CREATE UNIQUE INDEX IF NOT EXISTS idx_parcelas_proyecto_lote ON parcelas(proyecto_id, numero_lote)`
        )
        .run();
    }
  } catch {
    // Continuar
  }

  // Asegurar que el proyecto principal tenga id = 1 y slug = 'amuley'
  try {
    const mainById = await db
      .prepare(`SELECT id, slug FROM proyectos WHERE CAST(id AS TEXT) = '1' LIMIT 1`)
      .first();
    if (mainById) {
      const currentSlug = String(mainById.slug || '').trim().toLowerCase();
      if (currentSlug !== 'amuley') {
        const slugConflict = await db
          .prepare(
            `SELECT id FROM proyectos WHERE LOWER(slug) = 'amuley' AND CAST(id AS TEXT) != '1' LIMIT 1`
          )
          .first();
        if (!slugConflict) {
          await db
            .prepare(`UPDATE proyectos SET slug = 'amuley' WHERE CAST(id AS TEXT) = '1'`)
            .run();
        }
      }
    } else {
      const legacyMain = await db
        .prepare(
          `SELECT rowid, id, slug FROM proyectos
           WHERE (id IS NULL OR TRIM(CAST(id AS TEXT)) = '' OR LOWER(COALESCE(slug, '')) IN ('amuley', 'amuley-pichilemu'))
           ORDER BY rowid ASC LIMIT 1`
        )
        .first();
      if (legacyMain) {
        const slugConflict = await db
          .prepare(`SELECT rowid FROM proyectos WHERE LOWER(slug) = 'amuley' AND rowid != ? LIMIT 1`)
          .bind(legacyMain.rowid)
          .first();
        if (!slugConflict) {
          await db
            .prepare(`UPDATE proyectos SET id = 1, slug = 'amuley' WHERE rowid = ?`)
            .bind(legacyMain.rowid)
            .run();
        } else {
          await db
            .prepare(`UPDATE proyectos SET id = 1 WHERE rowid = ?`)
            .bind(legacyMain.rowid)
            .run();
        }
      }
    }
  } catch {
    // Continuar
  }
}

export async function listAllProyectoSummaries(db, { onlyActive = false } = {}) {
  const validIdClause = `id IS NOT NULL AND TRIM(CAST(id AS TEXT)) != ''`;
  const whereClause = onlyActive
    ? `WHERE ${validIdClause} AND COALESCE(activo, 1) = 1`
    : `WHERE ${validIdClause}`;
  try {
    const res = await db
      .prepare(
        `SELECT id, slug, brand_name, brand_subtitle, brand_color,
                COALESCE(logo_url, '') AS logo_url,
                COALESCE(dominio_personalizado, '') AS dominio_personalizado,
                COALESCE(comuna, 'Pichilemu') AS comuna,
                COALESCE(region, 'O''Higgins') AS region,
                COALESCE(sector, 'Alto Ramírez') AS sector,
                COALESCE(activo, 1) AS activo
         FROM proyectos
         ${whereClause}
         ORDER BY CAST(id AS INTEGER) ASC`
      )
      .all();
    return (res.results || [])
      .filter((r) => {
        if (r.id === null || r.id === undefined) return false;
        const idStr = String(r.id).trim();
        if (!idStr) return false;
        const num = Number(idStr);
        return Number.isInteger(num) && num > 0;
      })
      .map((r) => {
        const numericId = normalizeProyectoId(r.id, 1);
        const fallbackSlug = numericId === 1 ? 'amuley' : `proyecto-${numericId}`;
        return {
          id: numericId,
          slug: String(r.slug || fallbackSlug).trim() || fallbackSlug,
          brand_name: String(r.brand_name || 'Parcelas Amuley'),
          brand_subtitle: String(r.brand_subtitle || ''),
          brand_color: String(r.brand_color || '#2D6A4F'),
          logo_url: String(r.logo_url || ''),
          dominio_personalizado: String(r.dominio_personalizado || ''),
          comuna: String(r.comuna || 'Pichilemu'),
          region: String(r.region || "O'Higgins"),
          sector: String(r.sector || 'Alto Ramírez'),
          activo: Number(r.activo ?? 1) === 1,
        };
      });
  } catch {
    return [];
  }
}

export async function resolveProyectoRow(db, { proyectoParam, proyectoIdParam, host, includeInactive = false } = {}) {
  const validIdCondition = `id IS NOT NULL AND TRIM(CAST(id AS TEXT)) != ''`;
  const activeCondition = includeInactive ? '' : 'AND COALESCE(activo, 1) = 1';

  const rawIdStr =
    proyectoIdParam !== undefined && proyectoIdParam !== null
      ? String(proyectoIdParam).trim()
      : '';
  if (rawIdStr) {
    const byId = await db
      .prepare(
        `SELECT * FROM proyectos WHERE ${validIdCondition} AND (id = ? OR LOWER(slug) = LOWER(?)) LIMIT 1`
      )
      .bind(rawIdStr, rawIdStr)
      .first();
    if (byId) return { row: byId, matchedCustomDomain: false };
  }

  const rawParam = String(proyectoParam || '').trim();
  if (rawParam) {
    const asInt = /^\d+$/.test(rawParam) ? parseInt(rawParam, 10) : -1;
    const byParam = await db
      .prepare(
        `SELECT * FROM proyectos WHERE ${validIdCondition} AND (id = ? OR LOWER(slug) = LOWER(?)) ${activeCondition} LIMIT 1`
      )
      .bind(asInt, rawParam)
      .first();
    if (byParam) return { row: byParam, matchedCustomDomain: false };
  }

  const cleanHost = String(host || '').trim().toLowerCase();
  if (cleanHost) {
    try {
      const byHost = await db
        .prepare(
          `SELECT * FROM proyectos WHERE ${validIdCondition} AND LOWER(TRIM(dominio_personalizado)) = ? AND TRIM(dominio_personalizado) != '' ${activeCondition} LIMIT 1`
        )
        .bind(cleanHost)
        .first();
      if (byHost) return { row: byHost, matchedCustomDomain: true };
    } catch {
      // Continuar con fallback
    }
  }

  const fallback =
    (await db
      .prepare(
        `SELECT * FROM proyectos WHERE ${validIdCondition} AND COALESCE(activo, 1) = 1 ORDER BY CAST(id AS INTEGER) ASC LIMIT 1`
      )
      .first()) ||
    (await db
      .prepare(`SELECT * FROM proyectos WHERE ${validIdCondition} ORDER BY CAST(id AS INTEGER) ASC LIMIT 1`)
      .first()) ||
    (await db.prepare(`SELECT * FROM proyectos ORDER BY rowid ASC LIMIT 1`).first());

  return { row: fallback || null, matchedCustomDomain: false };
}

export function formatProyectoConfigFromRow(proyectoRow) {
  let parsedPuntosInteres = DEFAULT_PUNTOS_INTERES;
  if (typeof proyectoRow.puntos_interes_json === 'string' && proyectoRow.puntos_interes_json.trim()) {
    try {
      const parsed = JSON.parse(proyectoRow.puntos_interes_json);
      if (Array.isArray(parsed) && parsed.length > 0) {
        parsedPuntosInteres = parsed.map((item, idx) => ({
          id: String(item?.id || `poi_${idx + 1}`),
          nombre: String(item?.nombre || 'Punto de interés'),
          distancia_km: Number.isFinite(Number(item?.distancia_km)) ? Number(item.distancia_km) : 0,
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
  if (
    typeof proyectoRow.compra_tranquilidad_json === 'string' &&
    proyectoRow.compra_tranquilidad_json.trim()
  ) {
    try {
      parsedCompraTranquilidad = JSON.parse(proyectoRow.compra_tranquilidad_json);
    } catch {
      parsedCompraTranquilidad = null;
    }
  }

  let parsedContenidoWeb = undefined;
  if (
    typeof proyectoRow.contenido_web_json === 'string' &&
    proyectoRow.contenido_web_json.trim()
  ) {
    try {
      parsedContenidoWeb = JSON.parse(proyectoRow.contenido_web_json);
    } catch {
      parsedContenidoWeb = undefined;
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

  let parsedConfigJson = undefined;
  if (typeof proyectoRow.config_json === 'string' && proyectoRow.config_json.trim()) {
    try {
      const parsedCfg = JSON.parse(proyectoRow.config_json);
      if (parsedCfg && typeof parsedCfg === 'object' && !Array.isArray(parsedCfg)) {
        parsedConfigJson = parsedCfg;
      }
    } catch {
      parsedConfigJson = undefined;
    }
  }

  let parsedThemeColors = undefined;
  if (typeof proyectoRow.theme_colors_json === 'string' && proyectoRow.theme_colors_json.trim()) {
    try {
      const parsedColors = JSON.parse(proyectoRow.theme_colors_json);
      if (parsedColors && typeof parsedColors === 'object' && !Array.isArray(parsedColors)) {
        parsedThemeColors = parsedColors;
      }
    } catch {
      parsedThemeColors = undefined;
    }
  } else if (
    proyectoRow.theme_colors_json &&
    typeof proyectoRow.theme_colors_json === 'object' &&
    !Array.isArray(proyectoRow.theme_colors_json)
  ) {
    parsedThemeColors = proyectoRow.theme_colors_json;
  }

  if (parsedThemeColors) {
    const existingTema =
      parsedConfigJson?.tema && typeof parsedConfigJson.tema === 'object'
        ? parsedConfigJson.tema
        : {};
    parsedConfigJson = {
      ...(parsedConfigJson || {}),
      tema: { ...existingTema, ...parsedThemeColors },
    };
  } else if (parsedConfigJson?.tema && typeof parsedConfigJson.tema === 'object') {
    parsedThemeColors = parsedConfigJson.tema;
  }

  const resolvedSlug = String(proyectoRow.slug || 'amuley').trim() || 'amuley';
  const resolvedComuna = String(proyectoRow.comuna ?? 'Pichilemu');
  const resolvedSector = String(proyectoRow.sector ?? (resolvedSlug === 'amuley' ? 'Alto Ramírez' : ''));
  const resolvedBrandName = String(proyectoRow.brand_name ?? (resolvedSlug === 'amuley' ? 'Parcelas Amuley' : resolvedSlug));
  const dynamicDefaultMarquee =
    resolvedSlug === 'amuley'
      ? DEFAULT_MARQUEE
      : `Preventa Exclusiva · ${resolvedBrandName} · Parcelas desde 5.000 m² · Rol Propio Individual${resolvedSector || resolvedComuna ? ` · ${[resolvedSector, resolvedComuna].filter(Boolean).join(', ')}` : ''}`;

  return {
    id: normalizeProyectoId(proyectoRow.id, 1),
    slug: resolvedSlug,
    dominio_personalizado: String(proyectoRow.dominio_personalizado ?? ''),
    comuna: resolvedComuna,
    region: String(proyectoRow.region ?? "O'Higgins"),
    sector: resolvedSector,
    activo: proyectoRow.activo === undefined ? true : Number(proyectoRow.activo) === 1,
    brand_name: resolvedBrandName,
    brand_subtitle: String(
      proyectoRow.brand_subtitle ??
        (resolvedSlug === 'amuley'
          ? 'Alto Ramírez, Pichilemu · Rol Propio'
          : `${[resolvedSector, resolvedComuna].filter(Boolean).join(', ')} · Rol Propio`)
    ),
    brand_color: String(proyectoRow.brand_color ?? '#2D6A4F'),
    ...(() => {
      const cleanLogoUrl = String(proyectoRow.logo_url || '').trim();
      const cleanLogoDataUrl = String(proyectoRow.logo_data_url || '').trim();
      if (cleanLogoUrl) {
        return { logo_url: cleanLogoUrl };
      }
      return {
        logo_url: cleanLogoDataUrl,
        ...(cleanLogoDataUrl ? { logo_data_url: cleanLogoDataUrl } : {}),
      };
    })(),
    whatsapp_number: String(proyectoRow.whatsapp_number ?? '56987654321'),
    contact_email: String(
      proyectoRow.contact_email ??
        (resolvedSlug === 'amuley' ? 'amuleypichilemu@gmail.com' : `contacto@${resolvedSlug}.cl`)
    ),
    project_desc: String(proyectoRow.project_desc ?? ''),
    project_legal: String(proyectoRow.project_legal ?? ''),
    marquee_text:
      typeof proyectoRow.marquee_text === 'string' && proyectoRow.marquee_text.trim()
        ? proyectoRow.marquee_text
        : dynamicDefaultMarquee,
    hero_image_url:
      typeof proyectoRow.hero_image_url === 'string' && proyectoRow.hero_image_url.trim()
        ? proyectoRow.hero_image_url
        : DEFAULT_HERO_IMAGE,
    hero_video_url:
      typeof proyectoRow.hero_video_url === 'string' ? proyectoRow.hero_video_url.trim() : '',
    conectividad_image_url:
      typeof proyectoRow.conectividad_image_url === 'string' &&
      proyectoRow.conectividad_image_url.trim()
        ? proyectoRow.conectividad_image_url
        : DEFAULT_CONECTIVIDAD_IMAGE,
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
    contenido_web: parsedContenidoWeb,
    videos_promocionales: parsedVideosPromocionales,
    ...(parsedThemeColors ? { theme_colors_json: parsedThemeColors } : {}),
    ...(parsedConfigJson ? { config_json: parsedConfigJson } : {}),
  };
}
