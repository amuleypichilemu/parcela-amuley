import { jsonResponse } from '../../../_utils/auth.js';
import { ensureMultiProyectoSchema, normalizeProyectoId } from '../../../_utils/proyectos.js';
import {
  deletePostventaDocumento,
  ensurePostventaSchema,
  resolvePostventaProyecto,
  uploadPostventaDocumento,
} from '../../../_utils/postventa.js';

async function initContext(context, body = null) {
  const { request, env, data } = context;
  if (!data?.user) {
    return { response: jsonResponse({ error: 'Sesión administrativa requerida.' }, 401) };
  }
  if (!env.DB) {
    return { response: jsonResponse({ error: 'Binding DB de Cloudflare D1 no configurado.' }, 503) };
  }
  await ensureMultiProyectoSchema(env.DB);
  await ensurePostventaSchema(env.DB);

  const url = new URL(request.url);
  const proyectoRow = await resolvePostventaProyecto(
    env.DB,
    body?.proyecto_id ?? url.searchParams.get('proyecto_id'),
    body?.proyecto ?? url.searchParams.get('proyecto')
  );
  if (!proyectoRow) {
    return { response: jsonResponse({ error: 'Parcelación / proyecto no encontrado.' }, 404) };
  }
  return {
    url,
    proyectoId: normalizeProyectoId(proyectoRow.id, 1),
  };
}

export async function onRequestPost(context) {
  let body = {};
  try {
    body = await context.request.json();
  } catch {
    return jsonResponse({ error: 'Cuerpo JSON inválido.' }, 400);
  }

  const ctx = await initContext(context, body);
  if (ctx.response) return ctx.response;

  const { env, data } = context;
  const action = String(body?.action || '').trim().toLowerCase();

  if (action === 'delete' || body?.delete === true) {
    const result = await deletePostventaDocumento(
      env.DB,
      env.MEDIA_BUCKET,
      ctx.proyectoId,
      body?.expediente_id,
      body?.id ?? body?.doc_id
    );
    return result.error ? jsonResponse({ error: result.error }, result.status || 400) : jsonResponse(result);
  }

  const result = await uploadPostventaDocumento(
    env.DB,
    env.MEDIA_BUCKET,
    ctx.proyectoId,
    body?.expediente_id ?? ctx.url.searchParams.get('expediente_id'),
    body,
    data.user?.email
  );
  return result.error ? jsonResponse({ error: result.error }, result.status || 400) : jsonResponse(result);
}

export async function onRequestDelete(context) {
  let body = null;
  try {
    const text = await context.request.text();
    if (text) body = JSON.parse(text);
  } catch {
    body = null;
  }

  const ctx = await initContext(context, body);
  if (ctx.response) return ctx.response;

  const { env } = context;
  const docId =
    ctx.url.searchParams.get('doc_id') ||
    ctx.url.searchParams.get('id') ||
    body?.doc_id ||
    body?.id;
  const expId = ctx.url.searchParams.get('expediente_id') || body?.expediente_id;

  const result = await deletePostventaDocumento(
    env.DB,
    env.MEDIA_BUCKET,
    ctx.proyectoId,
    expId,
    docId
  );
  return result.error ? jsonResponse({ error: result.error }, result.status || 400) : jsonResponse(result);
}
