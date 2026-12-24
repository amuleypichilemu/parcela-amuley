import { jsonResponse } from '../../_utils/auth.js';
import {
  buildProjectR2Key,
  ensureMultiProyectoSchema,
  normalizeProyectoId,
  resolveProyectoRow,
} from '../../_utils/proyectos.js';

const SCENE_DESCRIPTIONS = {
  'Vista Aérea Panorámica':
    'Elevated drone aerial photography of rolling coastal hills, native Chilean forest (boldos, quillayes), gravel road, Pacific ocean horizon, sunny.',
  'Terreno Natural y Flora Nativa':
    'Eye-level architecture landscape photo on parcel terrain, native Chilean coastal flora, rich soil slope, open horizon view, soft daylight.',
  'Casa Sustentable con Paneles Solares':
    'Photorealistic exterior view of low-impact Chilean timber country home on terrain contour, rooftop solar panels, wood deck, valley view.',
  'Luz de Atardecer y Vista':
    'Golden hour sunset coastal photograph, warm amber light, shadows on coastal hills, evergreen trees, ocean panorama.',
};

function clampText(val, maxLen, fallback = '') {
  const s = String(val ?? fallback).trim().replace(/\s+/g, ' ');
  return s ? s.slice(0, maxLen) : fallback;
}

function clampNumber(val, fallback, min, max) {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function buildConcisePrompt(params) {
  const sector = clampText(params.sector, 40, 'Pichilemu');
  const cotaM = Math.round(clampNumber(params.cota_m, 145, 0, 5000));
  const pendientePct = Math.round(clampNumber(params.pendiente_pct, 5, 0, 90));
  const rawScene = String(params.estilo_escena || 'Vista Aérea Panorámica');
  const desc = SCENE_DESCRIPTIONS[rawScene] || SCENE_DESCRIPTIONS['Vista Aérea Panorámica'];
  const extra = clampText(params.instruccion_extra, 80, '');

  const prompt = `Chilean rural land in ${sector}, elevation ${cotaM}m, slope ${pendientePct}%, ${desc}${extra ? ` ${extra}` : ''}. Photorealistic, 8k, no text, no watermarks.`;
  return prompt.slice(0, 350);
}

export async function onRequestPost(context) {
  const { request, env, data } = context;

  if (!data || !data.user) {
    return jsonResponse({ error: 'Sesión administrativa requerida.' }, 401);
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ error: 'Cuerpo JSON inválido.' }, 400);
  }

  const action = String(body?.action || 'generate').trim();

  if (action === 'save_r2') {
    if (!env.MEDIA_BUCKET) {
      return jsonResponse({ error: 'Binding MEDIA_BUCKET R2 no configurado.' }, 503);
    }
    if (!env.DB) {
      return jsonResponse({ error: 'Binding DB de Cloudflare D1 no configurado.' }, 503);
    }

    await ensureMultiProyectoSchema(env.DB);
    const { row: proyectoRow } = await resolveProyectoRow(env.DB, {
      proyectoIdParam: body?.proyecto_id ?? 1,
      includeInactive: true,
    });
    if (!proyectoRow) {
      return jsonResponse({ error: 'Proyecto destino no encontrado en D1.' }, 404);
    }
    const proyectoId = normalizeProyectoId(proyectoRow.id, 1);

    const target = body?.target === 'parcela' ? 'parcela' : 'portada';
    const numeroLote = clampText(body?.numero_lote, 32, '');
    const mimeType = String(body?.mimeType || 'image/jpeg').trim().toLowerCase();
    const imageBase64 = String(body?.imageBase64 || '').trim();

    if (!['image/png', 'image/jpeg', 'image/webp'].includes(mimeType)) {
      return jsonResponse({ error: 'Tipo de imagen no soportado (PNG, JPEG o WebP).' }, 400);
    }
    if (!imageBase64 || imageBase64.length > 12_000_000) {
      return jsonResponse({ error: 'Imagen vacía o excede el tamaño máximo permitido.' }, 400);
    }
    if (target === 'parcela' && !numeroLote) {
      return jsonResponse({ error: 'Debes especificar el número de parcela destino.' }, 400);
    }

    let binary;
    try {
      binary = atob(imageBase64);
    } catch {
      return jsonResponse({ error: 'Contenido Base64 de imagen inválido.' }, 400);
    }
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }

    const ext = mimeType === 'image/jpeg' ? 'jpg' : mimeType === 'image/webp' ? 'webp' : 'png';
    const safeSlug =
      target === 'portada'
        ? 'portada'
        : `lote_${numeroLote.replace(/[^a-zA-Z0-9_-]/g, '_')}`;
    const r2Key = buildProjectR2Key(proyectoId, 'ia', `${safeSlug}_${Date.now()}.${ext}`);

    await env.MEDIA_BUCKET.put(r2Key, bytes, {
      httpMetadata: { contentType: mimeType },
    });

    const publicUrl = `/api/proyecto?media=${encodeURIComponent(r2Key)}`;
    const now = new Date().toISOString();

    if (target === 'portada') {
      await env.DB.prepare(
        `UPDATE proyectos SET hero_image_url = ?, updated_at = ? WHERE CAST(id AS TEXT) = CAST(? AS TEXT)`
      )
        .bind(publicUrl, now, proyectoId)
        .run();

      const updatedProyecto = await env.DB.prepare(
        `SELECT * FROM proyectos WHERE CAST(id AS TEXT) = CAST(? AS TEXT) LIMIT 1`
      )
        .bind(proyectoId)
        .first();

      return jsonResponse({
        ok: true,
        proyecto_id: proyectoId,
        target: 'portada',
        r2_key: r2Key,
        url: publicUrl,
        hero_image_url: updatedProyecto?.hero_image_url || publicUrl,
      });
    }

    const existingLote = await env.DB.prepare(
      `SELECT numero_lote FROM parcelas WHERE CAST(proyecto_id AS TEXT) = CAST(? AS TEXT) AND numero_lote = ? LIMIT 1`
    )
      .bind(proyectoId, numeroLote)
      .first();

    if (!existingLote) {
      return jsonResponse({ error: `Parcela #${numeroLote} no encontrada en D1.` }, 404);
    }

    await env.DB.prepare(
      `UPDATE parcelas SET vista_360_url = ?, updated_at = ? WHERE CAST(proyecto_id AS TEXT) = CAST(? AS TEXT) AND numero_lote = ?`
    )
      .bind(publicUrl, now, proyectoId, numeroLote)
      .run();

    const updatedLote = await env.DB.prepare(
      `SELECT * FROM parcelas WHERE CAST(proyecto_id AS TEXT) = CAST(? AS TEXT) AND numero_lote = ? LIMIT 1`
    )
      .bind(proyectoId, numeroLote)
      .first();

    return jsonResponse({
      ok: true,
      proyecto_id: proyectoId,
      target: 'parcela',
      r2_key: r2Key,
      url: publicUrl,
      lote: updatedLote
        ? {
            ...updatedLote,
            rol_propio: Boolean(updatedLote.rol_propio),
          }
        : null,
    });
  }

  // Generation via Cloudflare Workers AI (@cf/black-forest-labs/flux-1-schnell)
  if (!env.AI) {
    return jsonResponse({ error: 'Binding AI de Cloudflare Workers AI no configurado.' }, 503);
  }

  const prompt = buildConcisePrompt(body || {});

  try {
    const aiRes = await env.AI.run('@cf/black-forest-labs/flux-1-schnell', { prompt });

    let buffer;
    if (aiRes instanceof ArrayBuffer) {
      buffer = aiRes;
    } else if (ArrayBuffer.isView(aiRes)) {
      buffer = aiRes.buffer;
    } else if (aiRes && typeof aiRes.getReader === 'function') {
      const reader = aiRes.getReader();
      const chunks = [];
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
      }
      const totalLength = chunks.reduce((acc, c) => acc + c.length, 0);
      const combined = new Uint8Array(totalLength);
      let offset = 0;
      for (const c of chunks) {
        combined.set(c, offset);
        offset += c.length;
      }
      buffer = combined.buffer;
    } else if (aiRes && aiRes.image) {
      const bin = atob(aiRes.image);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      buffer = bytes.buffer;
    } else {
      throw new Error('Respuesta inválida de Workers AI.');
    }

    const uint8 = new Uint8Array(buffer);
    let binary = '';
    const chunkSize = 8192;
    for (let i = 0; i < uint8.length; i += chunkSize) {
      const chunk = uint8.subarray(i, i + chunkSize);
      binary += String.fromCharCode.apply(null, Array.from(chunk));
    }
    const base64 = btoa(binary);
    const mimeType = 'image/jpeg';

    return jsonResponse({
      ok: true,
      mimeType,
      imageBase64: base64,
      dataUrl: `data:${mimeType};base64,${base64}`,
      prompt,
    });
  } catch (err) {
    console.error('Error generating image via Cloudflare Workers AI:', err);
    return jsonResponse(
      {
        error:
          err instanceof Error ? err.message : 'Error al generar imagen con Cloudflare Workers AI.',
      },
      502
    );
  }
}
