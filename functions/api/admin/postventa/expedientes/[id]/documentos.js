import { jsonResponse } from '../../../../../_utils/auth.js';
import { ensureMultiProyectoSchema, normalizeProyectoId } from '../../../../../_utils/proyectos.js';
import {
  deletePostventaDocumento,
  ensurePostventaSchema,
  resolvePostventaProyecto,
  uploadPostventaDocumento,
} from '../../../../../_utils/postventa.js';

export async function onRequestPost(context) {
  const { request, env, data, params } = context;
  if (!data?.user) {
    return jsonResponse({ error: 'Sesión administrativa requerida.' }, 401);
  }
  if (!env.DB) {
    return jsonResponse({ error: 'Binding DB de Cloudflare D1 no configurado.' }, 503);
  }

  let body = {};
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ error: 'Cuerpo JSON inválido.' }, 400);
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
    return jsonResponse({ error: 'Parcelación / proyecto no encontrado.' }, 404);
  }

  const proyectoId = normalizeProyectoId(proyectoRow.id, 1);
  const expId = String(params?.id || '').trim();
  const result = await uploadPostventaDocumento(
    env.DB,
    env.MEDIA_BUCKET,
    proyectoId,
    expId,
    body,
    data.user?.email
  );
  return result.error ? jsonResponse({ error: result.error }, result.status || 400) : jsonResponse(result);
}

export async function onRequestDelete(context) {
  const { request, env, data, params } = context;
  if (!data?.user) {
    return jsonResponse({ error: 'Sesión administrativa requerida.' }, 401);
  }
  if (!env.DB) {
    return jsonResponse({ error: 'Binding DB de Cloudflare D1 no configurado.' }, 503);
  }

  await ensureMultiProyectoSchema(env.DB);
  await ensurePostventaSchema(env.DB);

  const url = new URL(request.url);
  const proyectoRow = await resolvePostventaProyecto(
    env.DB,
    url.searchParams.get('proyecto_id'),
    url.searchParams.get('proyecto')
  );
  if (!proyectoRow) {
    return jsonResponse({ error: 'Parcelación / proyecto no encontrado.' }, 404);
  }

  const proyectoId = normalizeProyectoId(proyectoRow.id, 1);
  const expId = String(params?.id || '').trim();
  const docId = url.searchParams.get('doc_id') || url.searchParams.get('id');
  const result = await deletePostventaDocumento(env.DB, env.MEDIA_BUCKET, proyectoId, expId, docId);
  return result.error ? jsonResponse({ error: result.error }, result.status || 400) : jsonResponse(result);
}
