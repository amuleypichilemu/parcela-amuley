import {
  hashPassword,
  jsonResponse,
  signSessionToken,
  verifyPassword,
} from '../../_utils/auth.js';

function getErrorDetail(err) {
  return (
    (err && typeof err === 'object' && 'cause' in err && err.cause && err.cause.message) ||
    (err && err.message) ||
    String(err)
  );
}

function timingSafeStringMatch(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function ensureUsuariosSchema(db) {
  try {
    await db
      .prepare(
        `CREATE TABLE IF NOT EXISTS usuarios (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          email TEXT NOT NULL UNIQUE,
          nombre TEXT NOT NULL,
          rol TEXT NOT NULL DEFAULT 'admin',
          password_hash TEXT NOT NULL,
          created_at TEXT NOT NULL
        )`
      )
      .run();

    const info = await db.prepare(`PRAGMA table_info(usuarios)`).all();
    const cols = new Set((info.results || []).map((c) => String(c.name || '')));
    if (!cols.has('rol')) {
      await db
        .prepare(`ALTER TABLE usuarios ADD COLUMN rol TEXT NOT NULL DEFAULT 'admin'`)
        .run();
    }
  } catch {
    // Continuar con SELECT * compatible
  }
}

async function listAllUsersSafe(db) {
  try {
    const listResult = await db.prepare(`SELECT * FROM usuarios ORDER BY id ASC`).all();
    return listResult.results || [];
  } catch {
    try {
      const fallback = await db.prepare(`SELECT * FROM usuarios`).all();
      return fallback.results || [];
    } catch {
      return [];
    }
  }
}

export async function onRequestGet(context) {
  try {
    const { env, data } = context;
    let needsSetup = false;
    let users = [];

    if (env.DB) {
      const hasEnvPasscode = Boolean(env.ADMIN_PASSCODE && String(env.ADMIN_PASSCODE).trim());
      try {
        const allUsers = await listAllUsersSafe(env.DB);
        needsSetup = allUsers.length === 0 && !hasEnvPasscode;

        if (data?.user) {
          users = allUsers.map((u) => ({
            email: String(u.email || ''),
            nombre: String(u.nombre || 'Equipo Amuley'),
            rol: String(u.rol || 'admin'),
          }));
          if (!users.some((u) => u.email.toLowerCase() === String(data.user.email).toLowerCase())) {
            users.unshift({
              email: String(data.user.email),
              nombre: String(data.user.nombre || 'Equipo Amuley'),
              rol: String(data.user.rol || 'admin'),
            });
          }
        }
      } catch {
        needsSetup = !hasEnvPasscode;
      }
    }

    return jsonResponse({
      authenticated: Boolean(data?.user),
      needsSetup,
      user: data?.user || null,
      users,
    });
  } catch (err) {
    console.error('Error en GET /api/admin/me:', err);
    return jsonResponse(
      {
        error: 'Error interno al verificar la sesión administrativa.',
        detalle: getErrorDetail(err),
      },
      500
    );
  }
}

export async function onRequestPost(context) {
  try {
    const { request, env, data } = context;

    if (!env.DB) {
      return jsonResponse({ error: 'Binding DB de Cloudflare D1 no configurado.' }, 503);
    }

    let body;
    try {
      body = await request.json();
    } catch {
      return jsonResponse({ error: 'Solicitud JSON inválida.' }, 400);
    }

    const action = String(body?.action || 'login');

    if (action === 'logout') {
      return jsonResponse({ authenticated: false, user: null });
    }

    await ensureUsuariosSchema(env.DB);

    if (action === 'create_user') {
      if (!data?.user) {
        return jsonResponse({ error: 'Sesión administrativa requerida.' }, 401);
      }
      const email = String(body?.email || '').trim().toLowerCase();
      const nombre = String(body?.nombre || '').trim();
      const password = String(body?.password || '');
      const rol = body?.rol === 'admin' ? 'admin' : 'vendedor';

      if (!nombre || nombre.length < 2) {
        return jsonResponse({ error: 'Ingresa el nombre del vendedor.' }, 400);
      }
      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return jsonResponse({ error: 'Ingresa un correo electrónico válido.' }, 400);
      }
      if (password.length < 6) {
        return jsonResponse(
          { error: 'La contraseña debe tener al menos 6 caracteres.' },
          400
        );
      }

      const existing = await env.DB.prepare(
        `SELECT * FROM usuarios WHERE LOWER(email) = ? LIMIT 1`
      )
        .bind(email)
        .first();
      if (existing) {
        return jsonResponse({ error: 'Ya existe un usuario con ese correo.' }, 409);
      }

      const passwordHash = await hashPassword(password);
      const createdAt = new Date().toISOString();
      await env.DB.prepare(
        `INSERT INTO usuarios (email, nombre, rol, password_hash, created_at)
         VALUES (?, ?, ?, ?, ?)`
      )
        .bind(email.slice(0, 140), nombre.slice(0, 100), rol, passwordHash, createdAt)
        .run();

      const allUsers = await listAllUsersSafe(env.DB);
      const users = allUsers.map((u) => ({
        email: String(u.email || ''),
        nombre: String(u.nombre || 'Equipo Amuley'),
        rol: String(u.rol || 'admin'),
      }));

      return jsonResponse({ ok: true, users }, 201);
    }

    const envPasscode = env.ADMIN_PASSCODE ? String(env.ADMIN_PASSCODE).trim() : '';

    if (action === 'setup') {
      let userCount = 0;
      try {
        const countRow = await env.DB.prepare('SELECT COUNT(*) AS total FROM usuarios').first();
        userCount = Number(countRow?.total ?? 0);
      } catch {
        userCount = 0;
      }

      if (userCount > 0 || envPasscode) {
        return jsonResponse(
          { error: 'La cuenta administrativa ya fue configurada.' },
          403
        );
      }

      const email = String(body?.email || '').trim().toLowerCase();
      const nombre = String(body?.nombre || 'Administrador').trim();
      const password = String(body?.password || '');

      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return jsonResponse({ error: 'Ingresa un correo válido para el administrador.' }, 400);
      }
      if (password.length < 8) {
        return jsonResponse(
          { error: 'La contraseña debe tener al menos 8 caracteres.' },
          400
        );
      }

      const passwordHash = await hashPassword(password);
      const createdAt = new Date().toISOString();

      await env.DB.prepare(
        `INSERT INTO usuarios (email, nombre, rol, password_hash, created_at)
         VALUES (?, ?, 'admin', ?, ?)`
      )
        .bind(email.slice(0, 140), nombre.slice(0, 100), passwordHash, createdAt)
        .run();

      const user = { email, nombre: nombre.slice(0, 100), rol: 'admin' };
      const token = await signSessionToken(user, env);
      return jsonResponse({ authenticated: true, token, user }, 201);
    }

    // Flujo estándar de inicio de sesión
    const email = String(body?.email || '').trim().toLowerCase();
    const password = String(body?.password || '');

    if (!password) {
      return jsonResponse({ error: 'Ingresa tus credenciales.' }, 400);
    }

    if (envPasscode && timingSafeStringMatch(password, envPasscode)) {
      const user = {
        email: email || 'equipo@amuley.cl',
        nombre: 'Equipo Amuley',
        rol: 'admin',
      };
      const token = await signSessionToken(user, env);
      return jsonResponse({ authenticated: true, token, user });
    }

    if (!email) {
      return jsonResponse({ error: 'Ingresa tu correo electrónico.' }, 400);
    }

    let userRow = null;
    try {
      userRow = await env.DB.prepare(
        `SELECT *
         FROM usuarios
         WHERE LOWER(email) = ?
         LIMIT 1`
      )
        .bind(email)
        .first();
    } catch {
      userRow = null;
    }

    if (!userRow || !(await verifyPassword(password, String(userRow.password_hash || '')))) {
      return jsonResponse({ error: 'Correo o contraseña incorrectos.' }, 401);
    }

    const user = {
      email: String(userRow.email),
      nombre: String(userRow.nombre || 'Equipo Amuley'),
      rol: String(userRow.rol || 'admin'),
    };
    const token = await signSessionToken(user, env);
    return jsonResponse({ authenticated: true, token, user });
  } catch (err) {
    console.error('Error en POST /api/admin/me:', err);
    return jsonResponse(
      {
        error: 'Error interno al autenticar en el panel administrativo.',
        detalle: getErrorDetail(err),
      },
      500
    );
  }
}
