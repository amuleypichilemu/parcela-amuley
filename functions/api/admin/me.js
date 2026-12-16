import {
  hashPassword,
  jsonResponse,
  signSessionToken,
  verifyPassword,
} from '../../_utils/auth.js';

function timingSafeStringMatch(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function onRequestGet(context) {
  const { env, data } = context;
  let needsSetup = false;

  if (env.DB) {
    const countRow = await env.DB.prepare('SELECT COUNT(*) AS total FROM usuarios').first();
    const userCount = Number(countRow?.total ?? 0);
    const hasEnvPasscode = Boolean(env.ADMIN_PASSCODE && String(env.ADMIN_PASSCODE).trim());
    needsSetup = userCount === 0 && !hasEnvPasscode;
  }

  return jsonResponse({
    authenticated: Boolean(data.user),
    needsSetup,
    user: data.user || null,
  });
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
    return jsonResponse({ error: 'Solicitud JSON inválida.' }, 400);
  }

  const action = String(body?.action || 'login');

  if (action === 'logout') {
    return jsonResponse({ authenticated: false, user: null });
  }

  const countRow = await env.DB.prepare('SELECT COUNT(*) AS total FROM usuarios').first();
  const userCount = Number(countRow?.total ?? 0);
  const envPasscode = env.ADMIN_PASSCODE ? String(env.ADMIN_PASSCODE).trim() : '';

  if (action === 'setup') {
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

  const userRow = await env.DB.prepare(
    `SELECT id, email, nombre, rol, password_hash
     FROM usuarios
     WHERE LOWER(email) = ?
     LIMIT 1`
  )
    .bind(email)
    .first();

  if (!userRow || !(await verifyPassword(password, String(userRow.password_hash)))) {
    return jsonResponse({ error: 'Correo o contraseña incorrectos.' }, 401);
  }

  const user = {
    email: String(userRow.email),
    nombre: String(userRow.nombre),
    rol: String(userRow.rol || 'admin'),
  };
  const token = await signSessionToken(user, env);
  return jsonResponse({ authenticated: true, token, user });
}
