import { jsonResponse } from '../_utils/auth.js';
import {
  ensureMultiProyectoSchema,
  extractRequestHost,
  normalizeProyectoId,
  resolveProyectoRow,
} from '../_utils/proyectos.js';

const NO_EMAIL_ACTIONS = new Set(['WHATSAPP', 'COTIZACION_PDF', 'KIT_TECNICO']);

async function ensureLeadsSchema(db) {
  try {
    const info = await db.prepare(`PRAGMA table_info(leads)`).all();
    const cols = new Set((info.results || []).map((c) => String(c.name || '')));
    if (!cols.has('accion_origen')) {
      await db
        .prepare(`ALTER TABLE leads ADD COLUMN accion_origen TEXT NOT NULL DEFAULT 'WEB'`)
        .run();
    }
    if (!cols.has('vendedor_referido_email')) {
      await db
        .prepare(
          `ALTER TABLE leads ADD COLUMN vendedor_referido_email TEXT NOT NULL DEFAULT ''`
        )
        .run();
    }
  } catch {
    // Continuar con esquema disponible
  }
}

export async function onRequestGet(context) {
  const { request, env, data } = context;

  if (!data.user) {
    return jsonResponse({ error: 'Acceso autorizado requerido para consultar leads.' }, 401);
  }
  if (!env.DB) {
    return jsonResponse({ error: 'Binding DB de Cloudflare D1 no configurado.' }, 503);
  }

  await ensureMultiProyectoSchema(env.DB);
  await ensureLeadsSchema(env.DB);

  const url = new URL(request.url);
  const { row: proyectoRow } = await resolveProyectoRow(env.DB, {
    proyectoParam: url.searchParams.get('proyecto'),
    proyectoIdParam: url.searchParams.get('proyecto_id'),
    host: extractRequestHost(request),
    includeInactive: true,
  });

  if (!proyectoRow) {
    return jsonResponse({ leads: [] });
  }
  const proyectoId = normalizeProyectoId(proyectoRow.id, 1);

  try {
    const result = await env.DB.prepare(
      `SELECT id, proyecto_id, nombre, email, telefono, numero_lote, mensaje, origen, accion_origen,
              vendedor_referido_email, created_at
       FROM leads
       WHERE CAST(proyecto_id AS TEXT) = CAST(? AS TEXT)
       ORDER BY id DESC
       LIMIT 200`
    )
      .bind(proyectoId)
      .all();
    return jsonResponse({ leads: result.results || [], proyecto_id: proyectoId });
  } catch {
    const result = await env.DB.prepare(
      `SELECT id, proyecto_id, nombre, email, telefono, numero_lote, mensaje, origen, created_at
       FROM leads
       WHERE CAST(proyecto_id AS TEXT) = CAST(? AS TEXT)
       ORDER BY id DESC
       LIMIT 200`
    )
      .bind(proyectoId)
      .all();
    return jsonResponse({ leads: result.results || [], proyecto_id: proyectoId });
  }
}

export async function onRequestPost(context) {
  const { request, env } = context;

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
  await ensureLeadsSchema(env.DB);

  const { row: proyectoRow } = await resolveProyectoRow(env.DB, {
    proyectoParam: body?.proyecto,
    proyectoIdParam: body?.proyecto_id,
    host: extractRequestHost(request),
  });
  const proyectoId = normalizeProyectoId(proyectoRow?.id, 1);

  const nombre = String(body?.nombre || '').trim();
  const email = String(body?.email || '').trim();
  const telefono = String(body?.telefono || '').trim();
  const numero_lote = String(body?.numero_lote || 'General').trim().slice(0, 20) || 'General';
  const mensaje = String(body?.mensaje || '').trim().slice(0, 600);
  const accion_origen =
    String(body?.accion_origen || body?.origen || 'WEB').trim().toUpperCase().slice(0, 40) ||
    'WEB';
  const origen = String(body?.origen || accion_origen.toLowerCase()).trim().slice(0, 40);
  const vendedor_referido_email = String(body?.vendedor_referido_email || '')
    .trim()
    .toLowerCase()
    .slice(0, 140);

  if (!nombre || nombre.length < 2) {
    return jsonResponse({ error: 'Por favor ingresa tu nombre completo.' }, 400);
  }
  if (!telefono || telefono.length < 7) {
    return jsonResponse({ error: 'Ingresa un número de teléfono o WhatsApp válido.' }, 400);
  }
  if (!NO_EMAIL_ACTIONS.has(accion_origen)) {
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return jsonResponse({ error: 'Ingresa un correo electrónico válido.' }, 400);
    }
  } else if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return jsonResponse({ error: 'Ingresa un correo electrónico válido.' }, 400);
  }

  const createdAt = new Date().toISOString();
  let lastId = Date.now();

  try {
    const info = await env.DB.prepare(
      `INSERT INTO leads (
         proyecto_id, nombre, email, telefono, numero_lote, mensaje,
         origen, accion_origen, vendedor_referido_email, created_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(
        proyectoId,
        nombre.slice(0, 120),
        email.slice(0, 140),
        telefono.slice(0, 40),
        numero_lote,
        mensaje,
        origen,
        accion_origen,
        vendedor_referido_email,
        createdAt
      )
      .run();
    lastId = info.meta?.last_row_id ?? lastId;
  } catch {
    const info = await env.DB.prepare(
      `INSERT INTO leads (proyecto_id, nombre, email, telefono, numero_lote, mensaje, origen, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(
        proyectoId,
        nombre.slice(0, 120),
        email.slice(0, 140),
        telefono.slice(0, 40),
        numero_lote,
        mensaje,
        accion_origen,
        createdAt
      )
      .run();
    lastId = info.meta?.last_row_id ?? lastId;
  }

  return jsonResponse(
    {
      ok: true,
      lead: {
        id: String(lastId),
        proyecto_id: proyectoId,
        nombre: nombre.slice(0, 120),
        email: email.slice(0, 140),
        telefono: telefono.slice(0, 40),
        numero_lote,
        mensaje,
        origen,
        accion_origen,
        vendedor_referido_email,
        created_at: createdAt,
      },
    },
    201
  );
}
