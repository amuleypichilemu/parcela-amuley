import { jsonResponse } from '../_utils/auth.js';

export async function onRequestGet(context) {
  const { env, data } = context;

  if (!data.user) {
    return jsonResponse({ error: 'Acceso autorizado requerido para consultar leads.' }, 401);
  }
  if (!env.DB) {
    return jsonResponse({ error: 'Binding DB de Cloudflare D1 no configurado.' }, 503);
  }

  const result = await env.DB.prepare(
    `SELECT id, nombre, email, telefono, numero_lote, mensaje, origen, created_at
     FROM leads
     WHERE proyecto_id = 1
     ORDER BY id DESC
     LIMIT 100`
  ).all();

  return jsonResponse({ leads: result.results || [] });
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

  const nombre = String(body?.nombre || '').trim();
  const email = String(body?.email || '').trim();
  const telefono = String(body?.telefono || '').trim();
  const numero_lote = String(body?.numero_lote || 'General').trim().slice(0, 20) || 'General';
  const mensaje = String(body?.mensaje || '').trim().slice(0, 600);
  const origen = String(body?.origen || 'web').trim().slice(0, 40) || 'web';

  if (!nombre || nombre.length < 2) {
    return jsonResponse({ error: 'Por favor ingresa tu nombre completo.' }, 400);
  }
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return jsonResponse({ error: 'Ingresa un correo electrónico válido.' }, 400);
  }
  if (!telefono || telefono.length < 7) {
    return jsonResponse({ error: 'Ingresa un número de teléfono o WhatsApp válido.' }, 400);
  }

  const createdAt = new Date().toISOString();

  const info = await env.DB.prepare(
    `INSERT INTO leads (proyecto_id, nombre, email, telefono, numero_lote, mensaje, origen, created_at)
     VALUES (1, ?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(
      nombre.slice(0, 120),
      email.slice(0, 140),
      telefono.slice(0, 40),
      numero_lote,
      mensaje,
      origen,
      createdAt
    )
    .run();

  return jsonResponse(
    {
      ok: true,
      lead: {
        id: String(info.meta?.last_row_id ?? Date.now()),
        nombre: nombre.slice(0, 120),
        email: email.slice(0, 140),
        telefono: telefono.slice(0, 40),
        numero_lote,
        mensaje,
        origen,
        created_at: createdAt,
      },
    },
    201
  );
}
