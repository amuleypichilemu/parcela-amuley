// Cloudflare Pages Function: Gestión de Temas Predefinidos y Personalizados (/api/admin/temas)

import { extractBearerToken, jsonResponse, verifySessionToken } from '../../_utils/auth.js';
import {
  ensureTemasSchema,
  formatTemaRow,
  generateCustomTemaId,
  sanitizeThemeConfig,
} from '../../_utils/temas.js';

interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  all<T = Record<string, unknown>>(): Promise<{ results?: T[] }>;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  run(): Promise<{ success?: boolean; meta?: { changes?: number } }>;
}

interface D1Database {
  prepare(query: string): D1PreparedStatement;
}

interface TemasEnv {
  DB?: D1Database;
  PARCELAS_ADMIN_KEY?: string;
  ADMIN_PASSCODE?: string;
  SESSION_SECRET?: string;
}

interface PagesContext {
  request: Request;
  env: TemasEnv;
  data?: {
    user?: Record<string, unknown> | null;
  };
}

function timingSafeEqualString(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const ab = enc.encode(a);
  const bb = enc.encode(b);
  const maxLen = Math.max(ab.length, bb.length);
  let diff = ab.length ^ bb.length;
  for (let i = 0; i < maxLen; i++) {
    diff |= (ab[i] ?? 0) ^ (bb[i] ?? 0);
  }
  return diff === 0;
}

async function authorizeAdmin(context: PagesContext): Promise<boolean> {
  if (context.data?.user) {
    return true;
  }

  const bearerToken = extractBearerToken(context.request);
  if (bearerToken) {
    try {
      const session = await verifySessionToken(bearerToken, context.env);
      if (session) return true;
    } catch {
      // Continuar con validación de x-admin-key
    }
  }

  const expected = String(context.env.PARCELAS_ADMIN_KEY || context.env.ADMIN_PASSCODE || '').trim();
  const provided = String(context.request.headers.get('x-admin-key') || '').trim();
  if (expected && provided && timingSafeEqualString(provided, expected)) {
    return true;
  }

  return false;
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const { env } = context;

  if (!(await authorizeAdmin(context))) {
    return jsonResponse({ error: 'Sesión administrativa requerida.' }, 401);
  }

  if (!env.DB) {
    return jsonResponse({ error: 'Binding DB de Cloudflare D1 no configurado.' }, 503);
  }

  try {
    await ensureTemasSchema(env.DB);
    const result = await env.DB.prepare(
      `SELECT id, nombre, descripcion, es_personalizado, config_json, created_at, updated_at
       FROM temas
       ORDER BY es_personalizado ASC, created_at ASC, nombre ASC`
    ).all();

    const temas = (result.results || []).map((row) => formatTemaRow(row));
    return jsonResponse({ ok: true, temas });
  } catch (err) {
    return jsonResponse(
      {
        error:
          err instanceof Error
            ? `Error al listar temas en D1: ${err.message}`
            : 'Error al listar temas en Cloudflare D1.',
      },
      500
    );
  }
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const { request, env } = context;

  if (!(await authorizeAdmin(context))) {
    return jsonResponse({ error: 'Sesión administrativa requerida.' }, 401);
  }

  if (!env.DB) {
    return jsonResponse({ error: 'Binding DB de Cloudflare D1 no configurado.' }, 503);
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return jsonResponse({ error: 'Cuerpo JSON inválido.' }, 400);
  }

  const nombre = String(body?.nombre || '').trim().slice(0, 60);
  if (nombre.length < 2) {
    return jsonResponse(
      { error: 'Ingresa un nombre válido para el nuevo tema (mínimo 2 caracteres).' },
      400
    );
  }

  const descripcion = String(body?.descripcion || '').trim().slice(0, 140);
  const rawConfig = body?.config ?? body?.config_json ?? body?.colores ?? body?.theme;
  if (!rawConfig || typeof rawConfig !== 'object' || Array.isArray(rawConfig)) {
    return jsonResponse(
      { error: 'La configuración de colores del tema es obligatoria.' },
      400
    );
  }

  const sanitizedConfig = sanitizeThemeConfig(rawConfig);

  try {
    await ensureTemasSchema(env.DB);

    const existingByName = await env.DB.prepare(
      `SELECT id FROM temas WHERE LOWER(TRIM(nombre)) = LOWER(TRIM(?)) LIMIT 1`
    )
      .bind(nombre)
      .first();

    if (existingByName) {
      return jsonResponse(
        { error: `Ya existe un tema registrado con el nombre "${nombre}".` },
        409
      );
    }

    const newId = generateCustomTemaId(nombre);
    const now = new Date().toISOString();

    await env.DB.prepare(
      `INSERT INTO temas (
        id, nombre, descripcion, es_personalizado, config_json, created_at, updated_at
      ) VALUES (?, ?, ?, 1, ?, ?, ?)`
    )
      .bind(newId, nombre, descripcion, JSON.stringify(sanitizedConfig), now, now)
      .run();

    const createdRow = await env.DB.prepare(
      `SELECT id, nombre, descripcion, es_personalizado, config_json, created_at, updated_at
       FROM temas
       WHERE id = ?
       LIMIT 1`
    )
      .bind(newId)
      .first();

    if (!createdRow) {
      return jsonResponse({ error: 'No se pudo confirmar la creación del tema en D1.' }, 500);
    }

    return jsonResponse({ ok: true, tema: formatTemaRow(createdRow) }, 201);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (/UNIQUE/i.test(message)) {
      return jsonResponse(
        { error: `Ya existe un tema registrado con el nombre "${nombre}".` },
        409
      );
    }
    return jsonResponse({ error: `Error al guardar el tema en D1: ${message}` }, 500);
  }
}

export async function onRequestDelete(context: PagesContext): Promise<Response> {
  const { request, env } = context;

  if (!(await authorizeAdmin(context))) {
    return jsonResponse({ error: 'Sesión administrativa requerida.' }, 401);
  }

  if (!env.DB) {
    return jsonResponse({ error: 'Binding DB de Cloudflare D1 no configurado.' }, 503);
  }

  const url = new URL(request.url);
  let targetId = String(url.searchParams.get('id') || '').trim();
  if (!targetId) {
    try {
      const body = (await request.json()) as Record<string, unknown>;
      targetId = String(body?.id || '').trim();
    } catch {
      targetId = '';
    }
  }

  if (!targetId) {
    return jsonResponse({ error: 'Especifica el identificador del tema a eliminar.' }, 400);
  }

  try {
    await ensureTemasSchema(env.DB);

    const existing = await env.DB.prepare(
      `SELECT id, nombre, es_personalizado FROM temas WHERE id = ? LIMIT 1`
    )
      .bind(targetId)
      .first<{ id: string; nombre: string; es_personalizado: number }>();

    if (!existing) {
      return jsonResponse({ error: 'Tema no encontrado en D1.' }, 404);
    }

    if (Number(existing.es_personalizado) !== 1) {
      return jsonResponse(
        { error: 'Los temas predefinidos del sistema están protegidos y no se pueden eliminar.' },
        403
      );
    }

    await env.DB.prepare(`DELETE FROM temas WHERE id = ? AND es_personalizado = 1`)
      .bind(targetId)
      .run();

    return jsonResponse({ ok: true, deleted_id: targetId });
  } catch (err) {
    return jsonResponse(
      {
        error:
          err instanceof Error
            ? `Error al eliminar tema en D1: ${err.message}`
            : 'Error al eliminar tema en Cloudflare D1.',
      },
      500
    );
  }
}

export async function onRequestPut(context: PagesContext): Promise<Response> {
  const { request, env } = context;

  if (!(await authorizeAdmin(context))) {
    return jsonResponse({ error: 'Sesión administrativa requerida.' }, 401);
  }

  if (!env.DB) {
    return jsonResponse({ error: 'Binding DB de Cloudflare D1 no configurado.' }, 503);
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return jsonResponse({ error: 'Cuerpo JSON inválido.' }, 400);
  }

  const targetId = String(body?.id || '').trim();
  if (!targetId) {
    return jsonResponse({ error: 'Especifica el identificador del tema a editar.' }, 400);
  }

  const nombre = String(body?.nombre || '').trim().slice(0, 60);
  if (nombre.length < 2) {
    return jsonResponse(
      { error: 'Ingresa un nombre válido para el tema (mínimo 2 caracteres).' },
      400
    );
  }

  const descripcion = String(body?.descripcion || '').trim().slice(0, 140);
  const rawConfig = body?.config ?? body?.config_json ?? body?.colores ?? body?.theme;
  if (!rawConfig || typeof rawConfig !== 'object' || Array.isArray(rawConfig)) {
    return jsonResponse(
      { error: 'La configuración de colores del tema es obligatoria.' },
      400
    );
  }

  const sanitizedConfig = sanitizeThemeConfig(rawConfig);

  try {
    await ensureTemasSchema(env.DB);

    const existing = await env.DB.prepare(
      `SELECT id, nombre, es_personalizado FROM temas WHERE id = ? LIMIT 1`
    )
      .bind(targetId)
      .first<{ id: string; nombre: string; es_personalizado: number }>();

    if (!existing) {
      return jsonResponse({ error: 'Tema no encontrado en D1.' }, 404);
    }

    if (Number(existing.es_personalizado) !== 1) {
      return jsonResponse(
        {
          error:
            'Los temas predefinidos del sistema están protegidos y no se pueden editar. Usa "Guardar como tema nuevo".',
        },
        403
      );
    }

    const dupByName = await env.DB.prepare(
      `SELECT id FROM temas WHERE LOWER(TRIM(nombre)) = LOWER(TRIM(?)) AND id != ? LIMIT 1`
    )
      .bind(nombre, targetId)
      .first<{ id: string }>();

    if (dupByName) {
      return jsonResponse(
        { error: `Ya existe otro tema registrado con el nombre "${nombre}".` },
        409
      );
    }

    const now = new Date().toISOString();
    await env.DB.prepare(
      `UPDATE temas
       SET nombre = ?, descripcion = ?, config_json = ?, updated_at = ?
       WHERE id = ? AND es_personalizado = 1`
    )
      .bind(nombre, descripcion, JSON.stringify(sanitizedConfig), now, targetId)
      .run();

    const updatedRow = await env.DB.prepare(
      `SELECT id, nombre, descripcion, es_personalizado, config_json, created_at, updated_at
       FROM temas
       WHERE id = ?
       LIMIT 1`
    )
      .bind(targetId)
      .first();

    if (!updatedRow) {
      return jsonResponse({ error: 'No se pudo confirmar la actualización del tema.' }, 500);
    }

    return jsonResponse({ ok: true, tema: formatTemaRow(updatedRow) });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (/UNIQUE/i.test(message)) {
      return jsonResponse(
        { error: `Ya existe otro tema registrado con el nombre "${nombre}".` },
        409
      );
    }
    return jsonResponse({ error: `Error al actualizar tema en D1: ${message}` }, 500);
  }
}
