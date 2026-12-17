import { extractBearerToken, jsonResponse, verifySessionToken } from './_utils/auth.js';

export async function onRequest(context) {
  const { request, env, next, data } = context;
  const url = new URL(request.url);
  const pathname = url.pathname;

  // Pasar archivos estáticos (/assets/*.css, JS, imágenes, GeoJSON, HTML) sin modificar
  if (!pathname.startsWith('/api/')) {
    return await next();
  }

  try {
    data.db = env.DB || null;
    data.bucket = env.MEDIA_BUCKET || null;
    data.user = null;

    const token = extractBearerToken(request);
    if (token) {
      data.user = await verifySessionToken(token, env);
    }

    // Proteger endpoints administrativos (excepto /api/admin/me que gestiona login y estado)
    if (pathname.startsWith('/api/admin/') && pathname !== '/api/admin/me') {
      if (!data.user) {
        return jsonResponse(
          { error: 'Sesión administrativa requerida.' },
          401
        );
      }
    }

    const response = await next();
    const headers = new Headers(response.headers);
    headers.set('X-Content-Type-Options', 'nosniff');
    headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  } catch (err) {
    console.error('Unhandled error in Pages Function:', err);
    const detalle =
      (err && typeof err === 'object' && 'cause' in err && err.cause && err.cause.message) ||
      (err && err.message) ||
      String(err);
    return jsonResponse(
      {
        error: 'Error interno al procesar la solicitud.',
        detalle,
      },
      500
    );
  }
}
