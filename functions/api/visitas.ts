// Cloudflare Pages Function: Huincha Superior y Agendamiento de Visitas a Terreno (/api/visitas)

interface D1Result<T = Record<string, unknown>> {
  results?: T[];
  meta?: { last_row_id?: number; changes?: number };
}

interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  all<T = Record<string, unknown>>(): Promise<D1Result<T>>;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  run(): Promise<D1Result>;
}

interface D1Database {
  prepare(query: string): D1PreparedStatement;
}

interface VisitasEnv {
  DB?: D1Database;
  PARCELAS_ADMIN_KEY?: string;
  ADMIN_PASSCODE?: string;
}

interface PagesContext {
  request: Request;
  env: VisitasEnv;
}

const VALID_INTERES = new Set(['5.000 m²', '1 Hectárea', 'Ambas']);

function jsonResponse(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store, no-cache, must-revalidate',
      Pragma: 'no-cache',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
    },
  });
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

function checkAdminAuth(request: Request, env: VisitasEnv): { ok: boolean; status: number; error?: string } {
  const expected = String(env.PARCELAS_ADMIN_KEY || env.ADMIN_PASSCODE || '').trim();
  if (!expected) {
    return {
      ok: false,
      status: 503,
      error: 'Clave administrativa no configurada en el servidor (PARCELAS_ADMIN_KEY o ADMIN_PASSCODE).',
    };
  }
  const provided = String(request.headers.get('x-admin-key') || '').trim();
  if (!provided || !timingSafeEqualString(provided, expected)) {
    return { ok: false, status: 401, error: 'Clave de administrador inválida.' };
  }
  return { ok: true, status: 200 };
}

async function ensureVisitasSchema(db: D1Database): Promise<void> {
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS config_huincha (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        activo INTEGER NOT NULL DEFAULT 0,
        texto TEXT NOT NULL DEFAULT 'Próxima Jornada de Visitas a Terreno en Alto Ramírez — Cupos limitados',
        cta_texto TEXT NOT NULL DEFAULT 'Agendar visita',
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      )`
    )
    .run();

  await db
    .prepare(
      `INSERT OR IGNORE INTO config_huincha (id, activo, texto, cta_texto)
       VALUES (1, 0, 'Próxima Jornada de Visitas a Terreno en Alto Ramírez — Cupos limitados', 'Agendar visita')`
    )
    .run();

  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS visitas_fechas (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        fecha_texto TEXT NOT NULL,
        cupos_max INTEGER NOT NULL DEFAULT 12,
        activa INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      )`
    )
    .run();

  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS visitas_inscritos (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        fecha_id INTEGER NOT NULL,
        nombre TEXT NOT NULL,
        contacto TEXT NOT NULL,
        interes_superficie TEXT NOT NULL,
        asistio INTEGER NOT NULL DEFAULT 0,
        notas TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        FOREIGN KEY (fecha_id) REFERENCES visitas_fechas(id)
      )`
    )
    .run();
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  if (!env.DB) {
    return jsonResponse({ error: 'Binding DB (amuley-parcelas-db) no configurado.' }, 503);
  }

  try {
    await ensureVisitasSchema(env.DB);
    const url = new URL(request.url);
    const isAdminQuery = url.searchParams.get('admin') === '1';

    if (isAdminQuery) {
      const auth = checkAdminAuth(request, env);
      if (!auth.ok) {
        return jsonResponse({ error: auth.error }, auth.status);
      }
    }

    const huinchaRow = await env.DB.prepare(
      `SELECT id, activo, texto, cta_texto, updated_at FROM config_huincha WHERE id = 1 LIMIT 1`
    ).first<{
      id: number;
      activo: number;
      texto: string;
      cta_texto: string;
      updated_at: string;
    }>();

    const huincha = {
      id: 1,
      activo: Number(huinchaRow?.activo ?? 0) === 1 ? 1 : 0,
      texto: String(
        huinchaRow?.texto ?? 'Próxima Jornada de Visitas a Terreno en Alto Ramírez — Cupos limitados'
      ),
      cta_texto: String(huinchaRow?.cta_texto ?? 'Agendar visita'),
      updated_at: String(huinchaRow?.updated_at ?? ''),
    };

    const fechasQuery = isAdminQuery
      ? `SELECT f.id, f.fecha_texto, f.cupos_max, f.activa, f.created_at,
                COUNT(i.id) AS inscritos_count
         FROM visitas_fechas f
         LEFT JOIN visitas_inscritos i ON i.fecha_id = f.id
         GROUP BY f.id
         ORDER BY f.id DESC`
      : `SELECT f.id, f.fecha_texto, f.cupos_max, f.activa, f.created_at,
                COUNT(i.id) AS inscritos_count
         FROM visitas_fechas f
         LEFT JOIN visitas_inscritos i ON i.fecha_id = f.id
         WHERE f.activa = 1
         GROUP BY f.id
         ORDER BY f.id ASC`;

    const fechasRes = await env.DB.prepare(fechasQuery).all<{
      id: number;
      fecha_texto: string;
      cupos_max: number;
      activa: number;
      created_at: string;
      inscritos_count: number;
    }>();

    const fechas = (fechasRes.results || []).map((f) => {
      const cuposMax = Math.max(1, Number(f.cupos_max ?? 12));
      const inscritosCount = Math.max(0, Number(f.inscritos_count ?? 0));
      return {
        id: Number(f.id),
        fecha_texto: String(f.fecha_texto || ''),
        cupos_max: cuposMax,
        activa: Number(f.activa ?? 0) === 1 ? 1 : 0,
        inscritos_count: inscritosCount,
        cupos_disponibles: Math.max(0, cuposMax - inscritosCount),
        created_at: String(f.created_at || ''),
      };
    });

    if (!isAdminQuery) {
      return jsonResponse({ huincha, fechas });
    }

    const inscritosRes = await env.DB.prepare(
      `SELECT i.id, i.fecha_id, i.nombre, i.contacto, i.interes_superficie,
              i.asistio, i.notas, i.created_at,
              COALESCE(f.fecha_texto, 'Jornada eliminada') AS fecha_texto
       FROM visitas_inscritos i
       LEFT JOIN visitas_fechas f ON f.id = i.fecha_id
       ORDER BY i.id DESC`
    ).all<Record<string, unknown>>();

    const inscritos = (inscritosRes.results || []).map((r) => ({
      id: Number(r.id),
      fecha_id: Number(r.fecha_id),
      fecha_texto: String(r.fecha_texto || ''),
      nombre: String(r.nombre || ''),
      contacto: String(r.contacto || ''),
      interes_superficie: String(r.interes_superficie || ''),
      asistio: Number(r.asistio ?? 0) === 1 ? 1 : 0,
      notas: String(r.notas || ''),
      created_at: String(r.created_at || ''),
    }));

    return jsonResponse({ huincha, fechas, inscritos });
  } catch (err) {
    console.error('Error en GET /api/visitas:', err);
    return jsonResponse({ error: 'No se pudo consultar las visitas en D1.' }, 500);
  }
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  if (!env.DB) {
    return jsonResponse({ error: 'Binding DB (amuley-parcelas-db) no configurado.' }, 503);
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return jsonResponse({ error: 'Cuerpo JSON inválido.' }, 400);
  }

  const action = String(body?.action || '').trim().toLowerCase();

  try {
    await ensureVisitasSchema(env.DB);

    // a) inscribir (público)
    if (action === 'inscribir') {
      const fechaId = Number(body?.fecha_id);
      const nombre = String(body?.nombre || '').trim().slice(0, 120);
      const contacto = String(body?.contacto || '').trim().slice(0, 160);
      const interes = String(body?.interes_superficie || '').trim();
      const notas = String(body?.notas || '').trim().slice(0, 400);

      if (!Number.isInteger(fechaId) || fechaId <= 0) {
        return jsonResponse({ error: 'Selecciona una jornada válida.' }, 400);
      }
      if (nombre.length < 2) {
        return jsonResponse({ error: 'Ingresa tu nombre completo.' }, 400);
      }
      if (contacto.length < 5) {
        return jsonResponse({ error: 'Ingresa un WhatsApp o correo válido.' }, 400);
      }
      if (!VALID_INTERES.has(interes)) {
        return jsonResponse(
          { error: 'Selecciona un interés válido: 5.000 m², 1 Hectárea o Ambas.' },
          400
        );
      }

      const fechaRow = await env.DB.prepare(
        `SELECT id, fecha_texto, cupos_max, activa FROM visitas_fechas WHERE id = ? LIMIT 1`
      )
        .bind(fechaId)
        .first<{ id: number; fecha_texto: string; cupos_max: number; activa: number }>();

      if (!fechaRow || Number(fechaRow.activa) !== 1) {
        return jsonResponse({ error: 'La jornada seleccionada no está disponible.' }, 404);
      }

      const countRow = await env.DB.prepare(
        `SELECT COUNT(*) AS total FROM visitas_inscritos WHERE fecha_id = ?`
      )
        .bind(fechaId)
        .first<{ total: number }>();
      const currentCount = Number(countRow?.total ?? 0);
      const cuposMax = Math.max(1, Number(fechaRow.cupos_max ?? 12));

      if (currentCount >= cuposMax) {
        return jsonResponse({ error: 'Esta jornada ya alcanzó el límite de cupos.' }, 409);
      }

      const insertRes = await env.DB.prepare(
        `INSERT INTO visitas_inscritos (fecha_id, nombre, contacto, interes_superficie, asistio, notas)
         VALUES (?, ?, ?, ?, 0, ?)`
      )
        .bind(fechaId, nombre, contacto, interes, notas)
        .run();

      return jsonResponse({
        ok: true,
        id: insertRes?.meta?.last_row_id ?? null,
        fecha_texto: fechaRow.fecha_texto,
        cupos_disponibles: Math.max(0, cuposMax - (currentCount + 1)),
      });
    }

    // Acciones administrativas protegidas por x-admin-key
    const auth = checkAdminAuth(request, env);
    if (!auth.ok) {
      return jsonResponse({ ok: false, error: auth.error }, auth.status);
    }

    if (action === 'update_huincha') {
      const activo = Number(body?.activo) === 1 || body?.activo === true ? 1 : 0;
      const texto = String(body?.texto || '').trim().slice(0, 220);
      const ctaTexto = String(body?.cta_texto || 'Agendar visita').trim().slice(0, 60) || 'Agendar visita';

      if (!texto) {
        return jsonResponse({ error: 'El texto de la huincha no puede estar vacío.' }, 400);
      }

      await env.DB.prepare(
        `INSERT INTO config_huincha (id, activo, texto, cta_texto, updated_at)
         VALUES (1, ?, ?, ?, datetime('now'))
         ON CONFLICT(id) DO UPDATE SET
           activo = excluded.activo,
           texto = excluded.texto,
           cta_texto = excluded.cta_texto,
           updated_at = datetime('now')`
      )
        .bind(activo, texto, ctaTexto)
        .run();

      return jsonResponse({
        ok: true,
        huincha: { id: 1, activo, texto, cta_texto: ctaTexto },
      });
    }

    if (action === 'create_fecha') {
      const fechaTexto = String(body?.fecha_texto || '').trim().slice(0, 140);
      const rawCupos = Number(body?.cupos_max ?? 12);
      const cuposMax = Number.isFinite(rawCupos) ? Math.min(200, Math.max(1, Math.round(rawCupos))) : 12;

      if (fechaTexto.length < 3) {
        return jsonResponse({ error: 'Ingresa la descripción de la fecha (ej. Sábado 15 de marzo, 11:00 hrs).' }, 400);
      }

      const res = await env.DB.prepare(
        `INSERT INTO visitas_fechas (fecha_texto, cupos_max, activa) VALUES (?, ?, 1)`
      )
        .bind(fechaTexto, cuposMax)
        .run();

      return jsonResponse({
        ok: true,
        id: res?.meta?.last_row_id ?? null,
        fecha_texto: fechaTexto,
        cupos_max: cuposMax,
        activa: 1,
      });
    }

    if (action === 'toggle_fecha') {
      const id = Number(body?.id);
      const activa = Number(body?.activa) === 1 || body?.activa === true ? 1 : 0;
      if (!Number.isInteger(id) || id <= 0) {
        return jsonResponse({ error: 'ID de fecha inválido.' }, 400);
      }

      await env.DB.prepare(`UPDATE visitas_fechas SET activa = ? WHERE id = ?`)
        .bind(activa, id)
        .run();

      return jsonResponse({ ok: true, id, activa });
    }

    if (action === 'toggle_asistencia') {
      const id = Number(body?.id);
      const asistio = Number(body?.asistio) === 1 || body?.asistio === true ? 1 : 0;
      if (!Number.isInteger(id) || id <= 0) {
        return jsonResponse({ error: 'ID de inscrito inválido.' }, 400);
      }

      await env.DB.prepare(`UPDATE visitas_inscritos SET asistio = ? WHERE id = ?`)
        .bind(asistio, id)
        .run();

      return jsonResponse({ ok: true, id, asistio });
    }

    return jsonResponse({ error: 'Acción no reconocida.' }, 400);
  } catch (err) {
    console.error('Error en POST /api/visitas:', err);
    return jsonResponse({ error: 'Error procesando la solicitud de visitas en D1.' }, 500);
  }
}
