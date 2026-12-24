import { jsonResponse } from '../../../_utils/auth.js';
import { ensureMultiProyectoSchema, normalizeProyectoId } from '../../../_utils/proyectos.js';
import {
  deletePostventaExpediente,
  ensurePostventaSchema,
  listPostventaDocumentos,
  listPostventaExpedientes,
  resolvePostventaProyecto,
  updatePostventaExpediente,
  upsertPostventaExpediente,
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

export async function onRequestGet(context) {
  const ctx = await initContext(context);
  if (ctx.response) return ctx.response;

  const { env } = context;
  const [expedientes, documentos] = await Promise.all([
    listPostventaExpedientes(env.DB, ctx.proyectoId),
    listPostventaDocumentos(env.DB, ctx.proyectoId),
  ]);

  const idParam = ctx.url.searchParams.get('id');
  if (idParam) {
    const found = expedientes.find((e) => String(e.id) === String(idParam).trim());
    if (!found) {
      return jsonResponse({ error: 'Expediente no encontrado.' }, 404);
    }
    return jsonResponse({
      ok: true,
      proyecto_id: ctx.proyectoId,
      expediente: found,
      documentos: documentos.filter((d) => String(d.expediente_id) === String(found.id)),
    });
  }

  return jsonResponse({ ok: true, proyecto_id: ctx.proyectoId, expedientes, documentos });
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

  const { env } = context;
  const action = String(body?.action || '').trim().toLowerCase();

  if (action === 'delete' || body?.delete === true) {
    const result = await deletePostventaExpediente(
      env.DB,
      env.MEDIA_BUCKET,
      ctx.proyectoId,
      body?.id ?? body?.expediente_id
    );
    return result.error ? jsonResponse({ error: result.error }, result.status || 400) : jsonResponse(result);
  }

  if (action === 'update') {
    const result = await updatePostventaExpediente(
      env.DB,
      ctx.proyectoId,
      body?.id ?? body?.expediente_id,
      body
    );
    return result.error ? jsonResponse({ error: result.error }, result.status || 400) : jsonResponse(result);
  }

  const result = await upsertPostventaExpediente(env.DB, ctx.proyectoId, body);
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
  const expId =
    ctx.url.searchParams.get('id') ||
    ctx.url.searchParams.get('expediente_id') ||
    body?.id ||
    body?.expediente_id;

  const result = await deletePostventaExpediente(env.DB, env.MEDIA_BUCKET, ctx.proyectoId, expId);
  return result.error ? jsonResponse({ error: result.error }, result.status || 400) : jsonResponse(result);
}
