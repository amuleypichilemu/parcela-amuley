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

export async function ensurePostventaSchema(db) {
  if (!db) return;

  try {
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
          fase1_notaria TEXT NOT NULL DEFAULT '',
          fase2_cbr TEXT NOT NULL DEFAULT '',
          fase3_sii TEXT NOT NULL DEFAULT '',
          fase4_entrega TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          UNIQUE (proyecto_id, numero_lote),
          FOREIGN KEY (proyecto_id) REFERENCES proyectos(id)
        )`
      )
      .run();
  } catch {
    // Continuar si la tabla ya existe con variantes de esquema
  }

  try {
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
          updated_at TEXT NOT NULL,
          UNIQUE (proyecto_id, expediente_id, tipo_documento),
          FOREIGN KEY (proyecto_id) REFERENCES proyectos(id),
          FOREIGN KEY (expediente_id) REFERENCES ventas_expedientes(id) ON DELETE CASCADE
        )`
      )
      .run();
  } catch {
    // Continuar si la tabla ya existe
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

function normalizeExpedienteRow(row, fallbackProyectoId = 1) {
  return {
    id: Number(row.id),
    proyecto_id: normalizeProyectoId(row.proyecto_id, fallbackProyectoId),
    numero_lote: String(row.numero_lote || '').trim(),
    comprador_nombre: String(row.comprador_nombre || '').trim(),
    comprador_rut: String(row.comprador_rut || '').trim(),
    comprador_email: String(row.comprador_email || '').trim(),
    comprador_telefono: String(row.comprador_telefono || '').trim(),
    precio_uf: Number.isFinite(Number(row.precio_uf)) ? Number(row.precio_uf) : 0,
    modalidad_pago: VALID_MODALIDADES.includes(String(row.modalidad_pago))
      ? String(row.modalidad_pago)
      : 'Contado',
    estado_global: VALID_ESTADOS_GLOBALES.includes(String(row.estado_global))
      ? String(row.estado_global)
      : 'EN_NOTARIA',
    fase1_notaria: String(row.fase1_notaria || JSON.stringify([false, false, false])),
    fase2_cbr: String(row.fase2_cbr || JSON.stringify([false, false, false])),
    fase3_sii: String(row.fase3_sii || JSON.stringify([false, false])),
    fase4_entrega: String(row.fase4_entrega || JSON.stringify([false, false])),
    created_at: String(row.created_at || new Date().toISOString()),
    updated_at: String(row.updated_at || new Date().toISOString()),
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

export async function upsertPostventaExpediente(db, proyectoId, body) {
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

  // Marcar la parcela como Vendido dentro del proyecto activo
  try {
    await db
      .prepare(
        `UPDATE parcelas
         SET estado = 'Vendido', fecha_reserva = NULL, updated_at = ?
         WHERE CAST(proyecto_id AS TEXT) = CAST(? AS TEXT)
           AND LOWER(numero_lote) = LOWER(?)`
      )
      .bind(nowIso, proyectoId, numeroLote)
      .run();
  } catch {
    // Continuar aunque el lote aún no exista en parcelas
  }

  const existing = await db
    .prepare(
      `SELECT * FROM ventas_expedientes
       WHERE CAST(proyecto_id AS TEXT) = CAST(? AS TEXT)
         AND LOWER(numero_lote) = LOWER(?)
       LIMIT 1`
    )
    .bind(proyectoId, numeroLote)
    .first();

  if (existing) {
    await db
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
         WHERE CAST(id AS TEXT) = CAST(? AS TEXT)
           AND CAST(proyecto_id AS TEXT) = CAST(? AS TEXT)`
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
        existing.id,
        proyectoId
      )
      .run();
  } else {
    await db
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
      )
      .run();
  }

  const saved = await db
    .prepare(
      `SELECT * FROM ventas_expedientes
       WHERE CAST(proyecto_id AS TEXT) = CAST(? AS TEXT)
         AND LOWER(numero_lote) = LOWER(?)
       LIMIT 1`
    )
    .bind(proyectoId, numeroLote)
    .first();

  const expedientes = await listPostventaExpedientes(db, proyectoId);
  return {
    ok: true,
    proyecto_id: proyectoId,
    expediente: saved ? normalizeExpedienteRow(saved, proyectoId) : null,
    expedientes,
  };
}

function serializeFaseValue(val) {
  return typeof val === 'string' ? val : JSON.stringify(val);
}

export async function updatePostventaExpediente(db, proyectoId, expIdRaw, body) {
  const expId = String(expIdRaw ?? '').trim();
  if (!expId) {
    return { error: 'ID de expediente requerido.', status: 400 };
  }

  const existing = await db
    .prepare(
      `SELECT * FROM ventas_expedientes
       WHERE CAST(id AS TEXT) = CAST(? AS TEXT)
         AND CAST(proyecto_id AS TEXT) = CAST(? AS TEXT)
       LIMIT 1`
    )
    .bind(expId, proyectoId)
    .first();

  if (!existing) {
    return { error: 'Expediente no encontrado.', status: 404 };
  }

  const fase1 =
    body?.fase1_notaria !== undefined
      ? serializeFaseValue(body.fase1_notaria)
      : String(existing.fase1_notaria || JSON.stringify([false, false, false]));
  const fase2 =
    body?.fase2_cbr !== undefined
      ? serializeFaseValue(body.fase2_cbr)
      : String(existing.fase2_cbr || JSON.stringify([false, false, false]));
  const fase3 =
    body?.fase3_sii !== undefined
      ? serializeFaseValue(body.fase3_sii)
      : String(existing.fase3_sii || JSON.stringify([false, false]));
  const fase4 =
    body?.fase4_entrega !== undefined
      ? serializeFaseValue(body.fase4_entrega)
      : String(existing.fase4_entrega || JSON.stringify([false, false]));

  let estadoGlobal = String(existing.estado_global || 'EN_NOTARIA');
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
       WHERE CAST(id AS TEXT) = CAST(? AS TEXT)
         AND CAST(proyecto_id AS TEXT) = CAST(? AS TEXT)`
    )
    .bind(fase1, fase2, fase3, fase4, estadoGlobal, nowIso, existing.id, proyectoId)
    .run();

  const updated = await db
    .prepare(
      `SELECT * FROM ventas_expedientes
       WHERE CAST(id AS TEXT) = CAST(? AS TEXT)
         AND CAST(proyecto_id AS TEXT) = CAST(? AS TEXT)
       LIMIT 1`
    )
    .bind(existing.id, proyectoId)
    .first();

  return {
    ok: true,
    proyecto_id: proyectoId,
    expediente: updated ? normalizeExpedienteRow(updated, proyectoId) : null,
  };
}

export async function deletePostventaExpediente(db, bucket, proyectoId, expIdRaw) {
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
}

export async function uploadPostventaDocumento(
  db,
  bucket,
  proyectoId,
  expIdRaw,
  body,
  userEmail = 'equipo@amuley.cl'
) {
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

  // Eliminar archivo anterior del mismo slot si existía
  try {
    const prev = await db
      .prepare(
        `SELECT r2_key FROM ventas_documentos
         WHERE CAST(proyecto_id AS TEXT) = CAST(? AS TEXT)
           AND CAST(expediente_id AS TEXT) = CAST(? AS TEXT)
           AND tipo_documento = ?
         LIMIT 1`
      )
      .bind(proyectoId, exp.id, tipoDoc)
      .first();
    if (prev?.r2_key && String(prev.r2_key) !== r2Key) {
      await bucket.delete(String(prev.r2_key));
    }
  } catch {
    // Continuar
  }

  const archivoUrl = `/api/proyecto?media=${encodeURIComponent(r2Key)}`;
  const nowIso = new Date().toISOString();
  const subidoPor = String(userEmail || 'equipo@amuley.cl').slice(0, 140);

  await db
    .prepare(
      `INSERT INTO ventas_documentos (
        proyecto_id, expediente_id, tipo_documento, titulo,
        archivo_url, r2_key, nombre_archivo, subido_por, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(proyecto_id, expediente_id, tipo_documento) DO UPDATE SET
        titulo = excluded.titulo,
        archivo_url = excluded.archivo_url,
        r2_key = excluded.r2_key,
        nombre_archivo = excluded.nombre_archivo,
        subido_por = excluded.subido_por,
        updated_at = excluded.updated_at`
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

  const documentos = await listPostventaDocumentos(db, proyectoId);
  return { ok: true, proyecto_id: proyectoId, documentos };
}

export async function deletePostventaDocumento(db, bucket, proyectoId, expIdRaw, docIdRaw) {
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
}
