import { jsonResponse } from '../../../../../../_utils/auth.js';
import { ensureMultiProyectoSchema, normalizeProyectoId } from '../../../../../../_utils/proyectos.js';
import {
  deletePostventaDocumento,
  ensurePostventaSchema,
  resolvePostventaProyecto,
} from '../../../../../../_utils/postventa.js';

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
  const result = await deletePostventaDocumento(
    env.DB,
    env.MEDIA_BUCKET,
    proyectoId,
    params?.id,
    params?.doc_id
  );
  return result.error ? jsonResponse({ error: result.error }, result.status || 400) : jsonResponse(result);
}
