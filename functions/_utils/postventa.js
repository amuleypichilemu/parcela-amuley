import {
  normalizeProyectoId,
  resolveProyectoRow,
  sanitizeFilename,
} from './proyectos.js';

export const VALID_MODALIDADES = [
  'Contado',
  'Instrucciones Notariales',
  'Crédito Directo',
];

export const VALID_ESTADOS_GLOBALES = [
  'EN_NOTARIA',
  'EN_CBR',
  'INSCRITA_SII',
  'ENTREGADA',
  'ARCHIVADA',
  'REPARADA',
];

export const VALID_POSTVENTA_DOC_TIPOS = {
  escritura_fea: 'Escritura Pública con Firma Electrónica Avanzada',
  instrucciones_notariales: 'Instrucciones Notariales de Pago',
  caratula_cbr: 'Carátula de Ingreso Conservador de Bienes Raíces',
  inscripcion_vigencia_cbr: 'Inscripción de Dominio y Certificado de Vigencia CBR',
  certificado_gp: 'Certificado de Gravámenes y Prohibiciones',
  aviso_sii_f2890: 'Aviso de Transferencia SII / Formulario 2890',
  liberacion_fondos: 'Comprobante de Liberación de Fondos / Saldo Precio',
  acta_entrega: 'Acta de Entrega Conforme y Recepción en Terreno',
};

export function getSqlErrorDetail(err) {
  return (
    (err && typeof err === 'object' && 'cause' in err && err.cause && err.cause.message) ||
    (err && err.message) ||
    String(err || 'Error SQL desconocido.')
  );
}

const VENTAS_EXPEDIENTES_REQUIRED_COLS = [
  ['proyecto_id', `INTEGER NOT NULL DEFAULT 1`],
  ['numero_lote', `TEXT NOT NULL DEFAULT ''`],
  ['comprador_nombre', `TEXT NOT NULL DEFAULT ''`],
  ['comprador_rut', `TEXT NOT NULL DEFAULT ''`],
  ['comprador_email', `TEXT NOT NULL DEFAULT ''`],
  ['comprador_telefono', `TEXT NOT NULL DEFAULT ''`],
  ['precio_uf', `REAL NOT NULL DEFAULT 0`],
  ['modalidad_pago', `TEXT NOT NULL DEFAULT 'Contado'`],
  ['estado_global', `TEXT NOT NULL DEFAULT 'EN_NOTARIA'`],
  ['fase1_notaria', `TEXT NOT NULL DEFAULT '[false,false,false]'`],
  ['fase2_cbr', `TEXT NOT NULL DEFAULT '[false,false,false]'`],
  ['fase3_sii', `TEXT NOT NULL DEFAULT '[false,false]'`],
  ['fase4_entrega', `TEXT NOT NULL DEFAULT '[false,false]'`],
  ['created_at', `TEXT NOT NULL DEFAULT ''`],
  ['updated_at', `TEXT NOT NULL DEFAULT ''`],
];

const VENTAS_DOCUMENTOS_REQUIRED_COLS = [
  ['proyecto_id', `INTEGER NOT NULL DEFAULT 1`],
  ['expediente_id', `INTEGER NOT NULL DEFAULT 0`],
  ['tipo_documento', `TEXT NOT NULL DEFAULT ''`],
  ['titulo', `TEXT NOT NULL DEFAULT ''`],
  ['archivo_url', `TEXT NOT NULL DEFAULT ''`],
  ['r2_key', `TEXT NOT NULL DEFAULT ''`],
  ['nombre_archivo', `TEXT NOT NULL DEFAULT ''`],
  ['subido_por', `TEXT NOT NULL DEFAULT ''`],
  ['updated_at', `TEXT NOT NULL DEFAULT ''`],
];

export async function ensurePostventaSchema(db) {
  if (!db) return;

  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS ventas_expedientes (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        proyecto_id INTEGER NOT NULL DEFAULT 1,
        numero_lote TEXT NOT NULL,
        comprador_nombre TEXT NOT NULL,
        comprador_rut TEXT NOT NULL DEFAULT '',
        comprador_email TEXT NOT NULL DEFAULT '',
        comprador_telefono TEXT NOT NULL DEFAULT '',
        precio_uf REAL NOT NULL DEFAULT 0,
        modalidad_pago TEXT NOT NULL DEFAULT 'Contado' CHECK (modalidad_pago IN ('Contado', 'Instrucciones Notariales', 'Crédito Directo')),
        estado_global TEXT NOT NULL DEFAULT 'EN_NOTARIA' CHECK (estado_global IN ('EN_NOTARIA', 'EN_CBR', 'INSCRITA_SII', 'ENTREGADA', 'ARCHIVADA', 'REPARADA')),
        fase1_notaria TEXT NOT NULL DEFAULT '[false,false,false]',
        fase2_cbr TEXT NOT NULL DEFAULT '[false,false,false]',
        fase3_sii TEXT NOT NULL DEFAULT '[false,false]',
        fase4_entrega TEXT NOT NULL DEFAULT '[false,false]',
        created_at TEXT NOT NULL DEFAULT '',
        updated_at TEXT NOT NULL DEFAULT '',
        UNIQUE (proyecto_id, numero_lote),
        FOREIGN KEY (proyecto_id) REFERENCES proyectos(id)
      )`
    )
    .run();

  try {
    const expInfo = await db.prepare(`PRAGMA table_info(ventas_expedientes)`).all();
    const expCols = new Set((expInfo?.results || []).map((c) => String(c?.name || '')));
    if (expCols.size > 0) {
      for (const [colName, colDef] of VENTAS_EXPEDIENTES_REQUIRED_COLS) {
        if (!expCols.has(colName)) {
          try {
            await db
              .prepare(`ALTER TABLE ventas_expedientes ADD COLUMN ${colName} ${colDef}`)
              .run();
          } catch {
            // Continuar si la columna ya fue agregada en paralelo o SQLite restringe la alteración
          }
        }
      }
    }
  } catch {
    // Continuar si PRAGMA no está soportado en entorno simulado
  }

  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS ventas_documentos (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        proyecto_id INTEGER NOT NULL DEFAULT 1,
        expediente_id INTEGER NOT NULL,
        tipo_documento TEXT NOT NULL,
        titulo TEXT NOT NULL DEFAULT '',
        archivo_url TEXT NOT NULL,
        r2_key TEXT NOT NULL DEFAULT '',
        nombre_archivo TEXT NOT NULL DEFAULT '',
        subido_por TEXT NOT NULL DEFAULT '',
        updated_at TEXT NOT NULL DEFAULT '',
        UNIQUE (proyecto_id, expediente_id, tipo_documento),
        FOREIGN KEY (proyecto_id) REFERENCES proyectos(id),
        FOREIGN KEY (expediente_id) REFERENCES ventas_expedientes(id) ON DELETE CASCADE
      )`
    )
    .run();

  try {
    const docInfo = await db.prepare(`PRAGMA table_info(ventas_documentos)`).all();
    const docCols = new Set((docInfo?.results || []).map((c) => String(c?.name || '')));
    if (docCols.size > 0) {
      for (const [colName, colDef] of VENTAS_DOCUMENTOS_REQUIRED_COLS) {
        if (!docCols.has(colName)) {
          try {
            await db
              .prepare(`ALTER TABLE ventas_documentos ADD COLUMN ${colName} ${colDef}`)
              .run();
          } catch {
            // Continuar si ya existe
          }
        }
      }
    }
  } catch {
    // Continuar
  }

  try {
    await db
      .prepare(
        `CREATE UNIQUE INDEX IF NOT EXISTS idx_ventas_expedientes_proyecto_lote ON ventas_expedientes(proyecto_id, numero_lote)`
      )
      .run();
    await db
      .prepare(
        `CREATE UNIQUE INDEX IF NOT EXISTS idx_ventas_documentos_proyecto_exp_tipo ON ventas_documentos(proyecto_id, expediente_id, tipo_documento)`
      )
      .run();
  } catch {
    // Continuar si existen filas legadas con duplicados
  }

  try {
    const parcelaInfo = await db.prepare(`PRAGMA table_info(parcelas)`).all();
    const parcelaCols = new Set((parcelaInfo?.results || []).map((c) => String(c?.name || '')));
    if (parcelaCols.size > 0 && !parcelaCols.has('fecha_venta')) {
      try {
        await db.prepare(`ALTER TABLE parcelas ADD COLUMN fecha_venta TEXT`).run();
      } catch {
        // Continuar si la columna ya existe o SQLite restringe la alteración
      }
    }
  } catch {
    // Continuar si PRAGMA no está soportado en entorno simulado
  }
}

export async function resolvePostventaProyecto(db, explicitProyectoIdRaw, explicitProyectoSlug) {
  const rawTarget =
    explicitProyectoIdRaw !== undefined &&
    explicitProyectoIdRaw !== null &&
    String(explicitProyectoIdRaw).trim() !== ''
      ? String(explicitProyectoIdRaw).trim()
      : explicitProyectoSlug !== undefined &&
        explicitProyectoSlug !== null &&
        String(explicitProyectoSlug).trim() !== ''
      ? String(explicitProyectoSlug).trim()
      : '';

  let proyectoRow = null;
  if (rawTarget) {
    proyectoRow = await db
      .prepare(
        `SELECT * FROM proyectos WHERE CAST(id AS TEXT) = CAST(? AS TEXT) OR LOWER(slug) = LOWER(?) LIMIT 1`
      )
      .bind(rawTarget, rawTarget)
      .first();
  }
  if (!proyectoRow && (!rawTarget || rawTarget === '1' || rawTarget.toLowerCase() === 'amuley')) {
    const resolved = await resolveProyectoRow(db, {
      proyectoIdParam: '1',
      includeInactive: true,
    });
    proyectoRow =
      resolved.row || (await db.prepare(`SELECT * FROM proyectos LIMIT 1`).first());
  }

  return proyectoRow;
}

function normalizeFaseJsonString(raw, count) {
  if (Array.isArray(raw)) {
    return JSON.stringify(Array.from({ length: count }, (_, i) => Boolean(raw[i])));
  }
  if (typeof raw === 'string' && raw.trim() !== '') {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return JSON.stringify(Array.from({ length: count }, (_, i) => Boolean(parsed[i])));
      }
    } catch {
      // Fallback a arreglo por defecto
    }
  }
  return JSON.stringify(Array.from({ length: count }, () => false));
}

function normalizeExpedienteRow(row, fallbackProyectoId = 1) {
  const safeRow = row && typeof row === 'object' ? row : {};
  const nowIso = new Date().toISOString();
  return {
    id: Number(safeRow.id),
    proyecto_id: normalizeProyectoId(safeRow.proyecto_id, fallbackProyectoId),
    numero_lote: String(safeRow.numero_lote || '').trim(),
    comprador_nombre: String(safeRow.comprador_nombre || '').trim(),
    comprador_rut: String(safeRow.comprador_rut || '').trim(),
    comprador_email: String(safeRow.comprador_email || '').trim(),
    comprador_telefono: String(safeRow.comprador_telefono || '').trim(),
    precio_uf: Number.isFinite(Number(safeRow.precio_uf)) ? Number(safeRow.precio_uf) : 0,
    modalidad_pago: VALID_MODALIDADES.includes(String(safeRow.modalidad_pago))
      ? String(safeRow.modalidad_pago)
      : 'Contado',
    estado_global: VALID_ESTADOS_GLOBALES.includes(String(safeRow.estado_global))
      ? String(safeRow.estado_global)
      : 'EN_NOTARIA',
    fase1_notaria: normalizeFaseJsonString(safeRow.fase1_notaria, 3),
    fase2_cbr: normalizeFaseJsonString(safeRow.fase2_cbr, 3),
    fase3_sii: normalizeFaseJsonString(safeRow.fase3_sii, 2),
    fase4_entrega: normalizeFaseJsonString(safeRow.fase4_entrega, 2),
    created_at: String(safeRow.created_at || nowIso),
    updated_at: String(safeRow.updated_at || nowIso),
  };
}

function normalizeDocumentoRow(row, fallbackProyectoId = 1) {
  return {
    id: Number(row.id),
    proyecto_id: normalizeProyectoId(row.proyecto_id, fallbackProyectoId),
    expediente_id: Number(row.expediente_id),
    tipo_documento: String(row.tipo_documento || ''),
    titulo: String(row.titulo || ''),
    archivo_url: String(row.archivo_url || ''),
    r2_key: String(row.r2_key || ''),
    nombre_archivo: String(row.nombre_archivo || ''),
    subido_por: String(row.subido_por || ''),
    updated_at: String(row.updated_at || new Date().toISOString()),
  };
}

function normalizeLoteRow(row, nowIso) {
  const rawEstado = String(row.estado || '').trim().toLowerCase();
  const estado = rawEstado.startsWith('reserv')
    ? 'Reservado'
    : rawEstado.startsWith('vend')
    ? 'Vendido'
    : 'Disponible';
  const round2 = (n) => (Number.isFinite(n) ? Math.round((n + Number.EPSILON) * 100) / 100 : 0);
  const total = round2(Number(row.superficie_m2 ?? 5000));
  const serv = Math.max(0, round2(Number(row.superficie_servidumbre_m2 ?? 0)));
  const util =
    row.superficie_util_m2 !== undefined && row.superficie_util_m2 !== null
      ? Math.max(0, round2(Number(row.superficie_util_m2)))
      : Math.max(0, round2(total - serv));
  return {
    ...row,
    numero_lote: String(row.numero_lote || '').trim(),
    rol_sii: String(row.rol_sii || ''),
    estado,
    precio_clp: Number(row.precio_clp ?? 0),
    precio_uf: Number(row.precio_uf ?? 0),
    precio_modo_master: row.precio_modo_master || 'uf',
    superficie_m2: total,
    superficie_servidumbre_m2: serv,
    superficie_util_m2: util,
    orientacion: String(row.orientacion || 'Norte'),
    topografia: String(row.topografia || 'Planicie suave'),
    cota_min_m: Number(row.cota_min_m ?? 140),
    cota_max_m: Number(row.cota_max_m ?? 148),
    pendiente_pct: Number(row.pendiente_pct ?? 4.5),
    rol_propio: row.rol_propio === undefined ? true : Boolean(row.rol_propio),
    vista_360_url: String(row.vista_360_url || ''),
    notas: String(row.notas || ''),
    fecha_reserva: estado === 'Reservado' ? row.fecha_reserva || row.updated_at || nowIso : null,
    fecha_venta: estado === 'Vendido' ? row.fecha_venta || row.updated_at || nowIso : row.fecha_venta || null,
    updated_at: String(row.updated_at || nowIso),
  };
}

export async function listPostventaExpedientes(db, proyectoId) {
  const res = await db
    .prepare(
      `SELECT * FROM ventas_expedientes
       WHERE CAST(proyecto_id AS TEXT) = CAST(? AS TEXT)
       ORDER BY CAST(numero_lote AS INTEGER) ASC, id DESC`
    )
    .bind(proyectoId)
    .all();
  return (res.results || []).map((r) => normalizeExpedienteRow(r, proyectoId));
}

export async function listPostventaDocumentos(db, proyectoId) {
  const res = await db
    .prepare(
      `SELECT * FROM ventas_documentos
       WHERE CAST(proyecto_id AS TEXT) = CAST(? AS TEXT)
       ORDER BY id ASC`
    )
    .bind(proyectoId)
    .all();
  return (res.results || []).map((r) => normalizeDocumentoRow(r, proyectoId));
}

async function listProyectoLotesSafe(db, proyectoId, nowIso) {
  let res = await db
    .prepare(
      `SELECT * FROM parcelas
       WHERE CAST(proyecto_id AS TEXT) = CAST(? AS TEXT)
       ORDER BY CAST(numero_lote AS INTEGER) ASC, numero_lote ASC`
    )
    .bind(proyectoId)
    .all();

  if (proyectoId === 1 && (!res.results || res.results.length === 0)) {
    const fallback = await db
      .prepare(
        `SELECT * FROM parcelas
         ORDER BY CAST(numero_lote AS INTEGER) ASC, numero_lote ASC`
      )
      .all();
    if (fallback.results && fallback.results.length > 0) {
      res = fallback;
    }
  }
  return (res.results || []).map((r) => normalizeLoteRow(r, nowIso));
}

export async function upsertPostventaExpediente(db, proyectoId, body) {
  try {
    const numeroLote = String(body?.numero_lote || '').trim().slice(0, 32);
    if (!numeroLote) {
      return { error: 'Número de lote obligatorio.', status: 400 };
    }

    const compradorNombre = String(body?.comprador_nombre || '').trim().slice(0, 120);
    if (!compradorNombre) {
      return { error: 'Nombre del comprador obligatorio.', status: 400 };
    }

    const compradorRut = String(body?.comprador_rut || '').trim().slice(0, 30);
    const compradorEmail = String(body?.comprador_email || '').trim().slice(0, 140);
    const compradorTelefono = String(body?.comprador_telefono || '').trim().slice(0, 40);
    const precioUf = Number(body?.precio_uf) > 0 ? Number(body.precio_uf) : 0;
    const modalidadPago = VALID_MODALIDADES.includes(String(body?.modalidad_pago))
      ? String(body.modalidad_pago)
      : 'Contado';
    const estadoGlobal = VALID_ESTADOS_GLOBALES.includes(String(body?.estado_global))
      ? String(body.estado_global)
      : 'EN_NOTARIA';

    const nowIso = new Date().toISOString();

    const existing = await db
      .prepare(
        `SELECT * FROM ventas_expedientes
         WHERE TRIM(LOWER(numero_lote)) = TRIM(LOWER(?))
         ORDER BY id DESC
         LIMIT 1`
      )
      .bind(numeroLote)
      .first();

    const existingNumericId = existing ? parseInt(String(existing.id), 10) : NaN;
    const isSameProyecto =
      existing &&
      (Number(existing.proyecto_id) === Number(proyectoId) ||
        String(existing.proyecto_id ?? '').trim() === String(proyectoId ?? '').trim());

    // Ejecutar INSERT/UPDATE en ventas_expedientes (sin depender de last_row_id ni CAST(id AS TEXT))
    const writeExpStmt =
      existing && isSameProyecto && Number.isFinite(existingNumericId)
        ? db
            .prepare(
              `UPDATE ventas_expedientes
               SET comprador_nombre = ?,
                   comprador_rut = ?,
                   comprador_email = ?,
                   comprador_telefono = ?,
                   precio_uf = ?,
                   modalidad_pago = ?,
                   estado_global = ?,
                   updated_at = ?
               WHERE id = ?`
            )
            .bind(
              compradorNombre || String(existing.comprador_nombre || ''),
              compradorRut || String(existing.comprador_rut || ''),
              compradorEmail || String(existing.comprador_email || ''),
              compradorTelefono || String(existing.comprador_telefono || ''),
              precioUf > 0 ? precioUf : Number(existing.precio_uf || 0),
              modalidadPago,
              estadoGlobal,
              nowIso,
              existingNumericId
            )
        : db
            .prepare(
              `INSERT INTO ventas_expedientes (
                proyecto_id, numero_lote, comprador_nombre, comprador_rut,
                comprador_email, comprador_telefono, precio_uf, modalidad_pago,
                estado_global, fase1_notaria, fase2_cbr, fase3_sii, fase4_entrega,
                created_at, updated_at
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
            )
            .bind(
              proyectoId,
              numeroLote,
              compradorNombre,
              compradorRut,
              compradorEmail,
              compradorTelefono,
              precioUf,
              modalidadPago,
              estadoGlobal,
              JSON.stringify([false, false, false]),
              JSON.stringify([false, false, false]),
              JSON.stringify([false, false]),
              JSON.stringify([false, false]),
              nowIso,
              nowIso
            );

    await writeExpStmt.run();

    // Verificar si la columna fecha_venta existe en parcelas antes de incluirla
    let hasFechaVenta = false;
    try {
      const parcelaInfo = await db.prepare(`PRAGMA table_info(parcelas)`).all();
      const parcelaCols = new Set((parcelaInfo?.results || []).map((c) => String(c?.name || '')));
      hasFechaVenta = parcelaCols.has('fecha_venta');
    } catch {
      hasFechaVenta = false;
    }

    // Determinar si hay un único proyecto para asegurar que la parcela siempre quede en 'Vendido'
    let totalProyectos = 1;
    try {
      const countRow = await db.prepare(`SELECT COUNT(*) AS total FROM proyectos`).first();
      if (countRow && Number.isFinite(Number(countRow.total))) {
        totalProyectos = Number(countRow.total);
      }
    } catch {
      totalProyectos = 1;
    }
    const useStrictProjectScope = totalProyectos > 1 && Number(proyectoId) !== 1;
    const numericProyectoId = parseInt(String(proyectoId), 10);
    const proyectoIdStr = String(proyectoId ?? '').trim();

    // Actualizar estado de la parcela a 'Vendido' en Cloudflare D1 garantizando persistencia real
    const parcelaIdRaw = String(body?.parcela_id ?? body?.lote_id ?? '').trim();
    const numericParcelaId = parseInt(parcelaIdRaw, 10);
    let parcelaUpdateResult = null;

    if (useStrictProjectScope) {
      if (hasFechaVenta) {
        try {
          parcelaUpdateResult = await db
            .prepare(
              `UPDATE parcelas
               SET estado = 'Vendido', fecha_venta = ?, fecha_reserva = NULL, updated_at = ?
               WHERE TRIM(numero_lote) = TRIM(?)
                 AND proyecto_id IN (?, ?)`
            )
            .bind(
              nowIso,
              nowIso,
              numeroLote,
              Number.isFinite(numericProyectoId) ? numericProyectoId : proyectoId,
              proyectoIdStr
            )
            .run();
        } catch {
          parcelaUpdateResult = null;
        }
      }
      if (!parcelaUpdateResult || !parcelaUpdateResult?.meta?.changes) {
        try {
          parcelaUpdateResult = await db
            .prepare(
              `UPDATE parcelas
               SET estado = 'Vendido', fecha_reserva = NULL, updated_at = ?
               WHERE TRIM(numero_lote) = TRIM(?)
                 AND proyecto_id IN (?, ?)`
            )
            .bind(
              nowIso,
              numeroLote,
              Number.isFinite(numericProyectoId) ? numericProyectoId : proyectoId,
              proyectoIdStr
            )
            .run();
        } catch {
          parcelaUpdateResult = await db
            .prepare(
              `UPDATE parcelas
               SET estado = 'Vendido', updated_at = ?
               WHERE TRIM(numero_lote) = TRIM(?)
                 AND proyecto_id IN (?, ?)`
            )
            .bind(
              nowIso,
              numeroLote,
              Number.isFinite(numericProyectoId) ? numericProyectoId : proyectoId,
              proyectoIdStr
            )
            .run();
        }
      }
    } else {
      // Proyecto principal (id 1 / '1') o instalación de proyecto único: actualizar por TRIM(numero_lote)
      if (hasFechaVenta) {
        try {
          parcelaUpdateResult = await db
            .prepare(
              `UPDATE parcelas
               SET estado = 'Vendido', fecha_venta = ?, fecha_reserva = NULL, updated_at = ?
               WHERE TRIM(numero_lote) = TRIM(?)
                 AND (proyecto_id IN (1, '1') OR proyecto_id IS NULL)`
            )
            .bind(nowIso, nowIso, numeroLote)
            .run();
        } catch {
          parcelaUpdateResult = null;
        }
      }
      if (!parcelaUpdateResult || !parcelaUpdateResult?.meta?.changes) {
        try {
          parcelaUpdateResult = await db
            .prepare(
              `UPDATE parcelas
               SET estado = 'Vendido', fecha_reserva = NULL, updated_at = ?
               WHERE TRIM(numero_lote) = TRIM(?)`
            )
            .bind(nowIso, numeroLote)
            .run();
        } catch {
          parcelaUpdateResult = await db
            .prepare(
              `UPDATE parcelas
               SET estado = 'Vendido', updated_at = ?
               WHERE TRIM(numero_lote) = TRIM(?)`
            )
            .bind(nowIso, numeroLote)
            .run();
        }
      }
      if (hasFechaVenta && (!parcelaUpdateResult || !parcelaUpdateResult?.meta?.changes)) {
        try {
          parcelaUpdateResult = await db
            .prepare(
              `UPDATE parcelas
               SET estado = 'Vendido', fecha_venta = ?, fecha_reserva = NULL, updated_at = ?
               WHERE TRIM(numero_lote) = TRIM(?)`
            )
            .bind(nowIso, nowIso, numeroLote)
            .run();
        } catch {
          parcelaUpdateResult = null;
        }
      }
      // Garantía final exacta sin filtro de proyecto_id para instalaciones de proyecto único
      if (!parcelaUpdateResult || !parcelaUpdateResult?.meta?.changes) {
        parcelaUpdateResult = await db
          .prepare(
            `UPDATE parcelas
             SET estado = 'Vendido', updated_at = ?
             WHERE TRIM(numero_lote) = TRIM(?)`
          )
          .bind(nowIso, numeroLote)
          .run();
      }
    }

    if (
      Number.isFinite(numericParcelaId) &&
      numericParcelaId > 0 &&
      parcelaUpdateResult?.meta?.changes === 0
    ) {
      try {
        await db
          .prepare(
            `UPDATE parcelas
             SET estado = 'Vendido', fecha_reserva = NULL, updated_at = ?
             WHERE id = ?`
          )
          .bind(nowIso, numericParcelaId)
          .run();
      } catch {
        await db
          .prepare(
            `UPDATE parcelas
             SET estado = 'Vendido', updated_at = ?
             WHERE id = ?`
          )
          .bind(nowIso, numericParcelaId)
          .run();
      }
    }

    // Releer siempre el expediente recién guardado desde D1 por TRIM(LOWER(numero_lote)) ORDER BY id DESC LIMIT 1
    const saved = await db
      .prepare(
        `SELECT * FROM ventas_expedientes
         WHERE TRIM(LOWER(numero_lote)) = TRIM(LOWER(?))
         ORDER BY id DESC
         LIMIT 1`
      )
      .bind(numeroLote)
      .first();

    if (!saved) {
      return {
        error: 'No se pudo confirmar el guardado del expediente en Cloudflare D1.',
        detail: 'La consulta posterior al INSERT no encontró la fila en ventas_expedientes.',
        status: 500,
      };
    }

    const [expedientes, documentos, lotes] = await Promise.all([
      listPostventaExpedientes(db, proyectoId),
      listPostventaDocumentos(db, proyectoId),
      listProyectoLotesSafe(db, proyectoId, nowIso),
    ]);

    const normalizedSaved = normalizeExpedienteRow(saved, proyectoId);
    const expDocs = documentos.filter(
      (d) => Number(d.expediente_id) === Number(normalizedSaved.id)
    );

    return {
      ok: true,
      proyecto_id: proyectoId,
      expediente: { ...normalizedSaved, documentos: expDocs },
      expedientes,
      documentos,
      lotes,
    };
  } catch (err) {
    const detail = getSqlErrorDetail(err);
    return { error: detail, detail, status: 500 };
  }
}

export async function updatePostventaExpediente(db, proyectoId, expIdRaw, body) {
  try {
    const numericId = parseInt(String(expIdRaw ?? ''), 10);
    const hasNumericId = Number.isFinite(numericId) && numericId > 0;
    const numeroLoteFallback = String(body?.numero_lote ?? '').trim();

    if (!hasNumericId && !numeroLoteFallback) {
      return { error: 'ID de expediente o número de lote requerido.', status: 400 };
    }

    let existing = null;
    if (hasNumericId) {
      existing = await db
        .prepare(
          `SELECT * FROM ventas_expedientes
           WHERE id = ?
           LIMIT 1`
        )
        .bind(numericId)
        .first();
    }

    // Fallback automático por numero_lote si no se encontró por id numérico
    if (!existing && numeroLoteFallback) {
      existing = await db
        .prepare(
          `SELECT * FROM ventas_expedientes
           WHERE TRIM(LOWER(numero_lote)) = TRIM(LOWER(?))
           ORDER BY id DESC
           LIMIT 1`
        )
        .bind(numeroLoteFallback)
        .first();
    }

    if (!existing) {
      return { error: 'No se encontró el expediente.', status: 404 };
    }

    const targetId = parseInt(String(existing.id), 10);
    const targetLote = String(existing.numero_lote ?? numeroLoteFallback).trim();

    const fase1 =
      body?.fase1_notaria !== undefined
        ? normalizeFaseJsonString(body.fase1_notaria, 3)
        : normalizeFaseJsonString(existing.fase1_notaria, 3);
    const fase2 =
      body?.fase2_cbr !== undefined
        ? normalizeFaseJsonString(body.fase2_cbr, 3)
        : normalizeFaseJsonString(existing.fase2_cbr, 3);
    const fase3 =
      body?.fase3_sii !== undefined
        ? normalizeFaseJsonString(body.fase3_sii, 2)
        : normalizeFaseJsonString(existing.fase3_sii, 2);
    const fase4 =
      body?.fase4_entrega !== undefined
        ? normalizeFaseJsonString(body.fase4_entrega, 2)
        : normalizeFaseJsonString(existing.fase4_entrega, 2);

    let estadoGlobal = VALID_ESTADOS_GLOBALES.includes(String(existing.estado_global))
      ? String(existing.estado_global)
      : 'EN_NOTARIA';
    if (
      body?.estado_global !== undefined &&
      VALID_ESTADOS_GLOBALES.includes(String(body.estado_global))
    ) {
      estadoGlobal = String(body.estado_global);
    }

    const nowIso = new Date().toISOString();

    await db
      .prepare(
        `UPDATE ventas_expedientes
         SET fase1_notaria = ?, fase2_cbr = ?, fase3_sii = ?, fase4_entrega = ?,
             estado_global = ?, updated_at = ?
         WHERE id = ?`
      )
      .bind(
        fase1,
        fase2,
        fase3,
        fase4,
        estadoGlobal,
        nowIso,
        Number.isFinite(targetId) ? targetId : existing.id
      )
      .run();

    // Releer la fila recién actualizada por id numérico directo y fallback por numero_lote
    let freshRow = await db
      .prepare(
        `SELECT * FROM ventas_expedientes
         WHERE id = ?
         LIMIT 1`
      )
      .bind(Number.isFinite(targetId) ? targetId : existing.id)
      .first();

    if (!freshRow && targetLote) {
      freshRow = await db
        .prepare(
          `SELECT * FROM ventas_expedientes
           WHERE TRIM(LOWER(numero_lote)) = TRIM(LOWER(?))
           ORDER BY id DESC
           LIMIT 1`
        )
        .bind(targetLote)
        .first();
    }

    if (!freshRow) {
      return {
        error: 'No se pudo leer el expediente actualizado desde Cloudflare D1.',
        detail: `No se encontró el expediente id=${existing.id} (lote=${targetLote}) después del UPDATE.`,
        status: 500,
      };
    }

    const normalizedExp = normalizeExpedienteRow(freshRow, proyectoId);
    const documentos = await listPostventaDocumentos(db, proyectoId);
    const expDocs = documentos.filter(
      (d) => Number(d.expediente_id) === Number(normalizedExp.id)
    );

    return {
      ok: true,
      proyecto_id: proyectoId,
      expediente: { ...normalizedExp, documentos: expDocs },
      documentos,
    };
  } catch (err) {
    const detail = getSqlErrorDetail(err);
    return { error: detail, detail, status: 500 };
  }
}

export async function deletePostventaExpediente(db, bucket, proyectoId, expIdRaw) {
  try {
    const expId = String(expIdRaw ?? '').trim();
    if (!expId) {
      return { error: 'ID de expediente inválido para eliminar.', status: 400 };
    }

    try {
      const docsRes = await db
        .prepare(
          `SELECT r2_key FROM ventas_documentos
           WHERE CAST(proyecto_id AS TEXT) = CAST(? AS TEXT)
             AND CAST(expediente_id AS TEXT) = CAST(? AS TEXT)`
        )
        .bind(proyectoId, expId)
        .all();
      if (bucket) {
        for (const row of docsRes.results || []) {
          if (row?.r2_key) {
            try {
              await bucket.delete(String(row.r2_key));
            } catch {
              // Ignorar si el objeto ya no existe en R2
            }
          }
        }
      }
    } catch {
      // Continuar con borrado en D1
    }

    await db
      .prepare(
        `DELETE FROM ventas_documentos
         WHERE CAST(proyecto_id AS TEXT) = CAST(? AS TEXT)
           AND CAST(expediente_id AS TEXT) = CAST(? AS TEXT)`
      )
      .bind(proyectoId, expId)
      .run();

    await db
      .prepare(
        `DELETE FROM ventas_expedientes
         WHERE CAST(id AS TEXT) = CAST(? AS TEXT)
           AND CAST(proyecto_id AS TEXT) = CAST(? AS TEXT)`
      )
      .bind(expId, proyectoId)
      .run();

    const [expedientes, documentos] = await Promise.all([
      listPostventaExpedientes(db, proyectoId),
      listPostventaDocumentos(db, proyectoId),
    ]);

    return { ok: true, proyecto_id: proyectoId, expedientes, documentos };
  } catch (err) {
    const detail = getSqlErrorDetail(err);
    return { error: detail, detail, status: 500 };
  }
}

export async function uploadPostventaDocumento(
  db,
  bucket,
  proyectoId,
  expIdRaw,
  body,
  userEmail = 'equipo@amuley.cl'
) {
  try {
    const expId = String(expIdRaw ?? '').trim();
    if (!expId) {
      return { error: 'ID de expediente requerido.', status: 400 };
    }

    const exp = await db
      .prepare(
        `SELECT id FROM ventas_expedientes
         WHERE CAST(id AS TEXT) = CAST(? AS TEXT)
           AND CAST(proyecto_id AS TEXT) = CAST(? AS TEXT)
         LIMIT 1`
      )
      .bind(expId, proyectoId)
      .first();

    if (!exp) {
      return { error: 'Expediente no encontrado.', status: 404 };
    }

    const tipoDoc = String(body?.tipo_documento || '').trim();
    const docTitle = VALID_POSTVENTA_DOC_TIPOS[tipoDoc];
    if (!docTitle) {
      return { error: 'Tipo de documento de postventa no válido.', status: 400 };
    }

    if (!bucket) {
      return { error: 'Binding MEDIA_BUCKET R2 no configurado.', status: 503 };
    }

    const base64Data = String(body?.base64Data || '').trim();
    if (!base64Data || base64Data.length > 15_000_000) {
      return { error: 'Archivo PDF vacío o excede 10 MB.', status: 400 };
    }

    let binary;
    try {
      binary = atob(base64Data);
    } catch {
      return { error: 'Contenido Base64 de PDF inválido.', status: 400 };
    }
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }

    const rawName = sanitizeFilename(body?.filename || `${tipoDoc}.pdf`, `${tipoDoc}.pdf`);
    const filename = rawName.toLowerCase().endsWith('.pdf') ? rawName : `${rawName}.pdf`;
    const r2Key = `proyectos/${proyectoId}/postventa/${Number(exp.id)}/${tipoDoc}_${Date.now()}_${filename}`;

    await bucket.put(r2Key, bytes, {
      httpMetadata: { contentType: 'application/pdf' },
    });

    const prev = await db
      .prepare(
        `SELECT id, r2_key FROM ventas_documentos
         WHERE CAST(proyecto_id AS TEXT) = CAST(? AS TEXT)
           AND CAST(expediente_id AS TEXT) = CAST(? AS TEXT)
           AND tipo_documento = ?
         LIMIT 1`
      )
      .bind(proyectoId, exp.id, tipoDoc)
      .first();

    if (prev?.r2_key && String(prev.r2_key) !== r2Key) {
      try {
        await bucket.delete(String(prev.r2_key));
      } catch {
        // Continuar
      }
    }

    const archivoUrl = `/api/proyecto?media=${encodeURIComponent(r2Key)}`;
    const nowIso = new Date().toISOString();
    const subidoPor = String(userEmail || 'equipo@amuley.cl').slice(0, 140);

    if (prev) {
      await db
        .prepare(
          `UPDATE ventas_documentos
           SET titulo = ?, archivo_url = ?, r2_key = ?, nombre_archivo = ?,
               subido_por = ?, updated_at = ?
           WHERE CAST(id AS TEXT) = CAST(? AS TEXT)
             AND CAST(proyecto_id AS TEXT) = CAST(? AS TEXT)`
        )
        .bind(docTitle, archivoUrl, r2Key, filename, subidoPor, nowIso, prev.id, proyectoId)
        .run();
    } else {
      await db
        .prepare(
          `INSERT INTO ventas_documentos (
            proyecto_id, expediente_id, tipo_documento, titulo,
            archivo_url, r2_key, nombre_archivo, subido_por, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .bind(
          proyectoId,
          Number(exp.id),
          tipoDoc,
          docTitle,
          archivoUrl,
          r2Key,
          filename,
          subidoPor,
          nowIso
        )
        .run();
    }

    const documentos = await listPostventaDocumentos(db, proyectoId);
    return { ok: true, proyecto_id: proyectoId, documentos };
  } catch (err) {
    const detail = getSqlErrorDetail(err);
    return { error: detail, detail, status: 500 };
  }
}

export async function deletePostventaDocumento(db, bucket, proyectoId, expIdRaw, docIdRaw) {
  try {
    const docId = String(docIdRaw ?? '').trim();
    const expId = String(expIdRaw ?? '').trim();
    if (!docId) {
      return { error: 'ID de documento requerido.', status: 400 };
    }

    const matchQuery = expId
      ? `SELECT id, r2_key FROM ventas_documentos
         WHERE CAST(proyecto_id AS TEXT) = CAST(? AS TEXT)
           AND CAST(expediente_id AS TEXT) = CAST(? AS TEXT)
           AND CAST(id AS TEXT) = CAST(? AS TEXT)
         LIMIT 1`
      : `SELECT id, r2_key FROM ventas_documentos
         WHERE CAST(proyecto_id AS TEXT) = CAST(? AS TEXT)
           AND CAST(id AS TEXT) = CAST(? AS TEXT)
         LIMIT 1`;

    const existing = await db
      .prepare(matchQuery)
      .bind(...(expId ? [proyectoId, expId, docId] : [proyectoId, docId]))
      .first();

    if (existing?.r2_key && bucket) {
      try {
        await bucket.delete(String(existing.r2_key));
      } catch {
        // Continuar
      }
    }

    const deleteQuery = expId
      ? `DELETE FROM ventas_documentos
         WHERE CAST(proyecto_id AS TEXT) = CAST(? AS TEXT)
           AND CAST(expediente_id AS TEXT) = CAST(? AS TEXT)
           AND CAST(id AS TEXT) = CAST(? AS TEXT)`
      : `DELETE FROM ventas_documentos
         WHERE CAST(proyecto_id AS TEXT) = CAST(? AS TEXT)
           AND CAST(id AS TEXT) = CAST(? AS TEXT)`;

    await db
      .prepare(deleteQuery)
      .bind(...(expId ? [proyectoId, expId, docId] : [proyectoId, docId]))
      .run();

    const documentos = await listPostventaDocumentos(db, proyectoId);
    return { ok: true, proyecto_id: proyectoId, documentos };
  } catch (err) {
    const detail = getSqlErrorDetail(err);
    return { error: detail, detail, status: 500 };
  }
}
