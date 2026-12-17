import { GoogleGenAI } from '@google/genai';
import { jsonResponse } from '../../_utils/auth.js';

const ALLOWED_MODELS = new Set(['gemini-2.5-flash-image', 'imagen-3.0-generate-002']);

const SCENE_DESCRIPTIONS = {
  'Vista Aérea Panorámica':
    'Elevated high-angle drone aerial photography capturing rolling coastal hills, native Chilean forest patches (boldos, quillayes, peumos, coastal espino), natural compacted gravel access roads, clear rural boundaries without invasive fences, and distant Pacific Ocean horizon on the western skyline under crisp afternoon coastal sunlight.',
  'Terreno Natural y Flora Nativa':
    'Eye-level landscape architectural photograph standing directly on the parcel terrain, showcasing untouched native central-south Chilean coastal flora (boldos, quillayes, peumos, wild coastal grasses), rich loam soil contours matching the real ground slope, expansive open horizon view, and soft natural daylight.',
  'Casa Sustentable con Paneles Solares':
    'Architectural photorealistic exterior view of a contemporary low-impact Chilean timber-and-dark-steel country home harmoniously nestled into the natural terrain contour, featuring sleek rooftop monocrystalline solar panels angled toward the northern sun, natural wood terrace deck overlooking the coastal valley, native drought-tolerant garden, and subtle off-grid sustainability.',
  'Luz de Atardecer y Vista':
    'Golden hour sunset coastal photograph bathed in warm amber and rose-gold Chilean Pacific light casting long soft shadows across gentle coastal hills, native evergreen trees, tall coastal grasses, and an unobstructed panoramic view toward the ocean and valley.',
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

function buildGeoreferencedPrompt(params) {
  const comuna = clampText(params.comuna, 80, 'Pichilemu');
  const region = clampText(params.region, 80, "Región de O'Higgins");
  const sector = clampText(params.sector, 80, 'Alto Ramírez');
  const lat = clampNumber(params.lat, -34.415, -56, -17);
  const lng = clampNumber(params.lng, -71.9857, -76, -66);
  const cotaM = Math.round(clampNumber(params.cota_m, 145, 0, 5000));
  const pendientePct = Math.round(clampNumber(params.pendiente_pct, 5, 0, 90) * 10) / 10;
  const orientacion = clampText(params.orientacion, 100, 'Norte · Vista abierta');
  const entornoTopografia = clampText(
    params.entorno_topografia,
    120,
    'Lomas costeras suaves y bosque nativo'
  );
  const estiloEscena = SCENE_DESCRIPTIONS[params.estilo_escena]
    ? params.estilo_escena
    : 'Vista Aérea Panorámica';
  const sceneDirective = SCENE_DESCRIPTIONS[estiloEscena];
  const objetivo = params.objetivo === 'parcela' ? 'parcela' : 'portada';
  const numeroLote = clampText(params.numero_lote, 24, '');
  const instruccionExtra = clampText(params.instruccion_extra, 360, '');

  const subjectLine =
    objetivo === 'parcela' && numeroLote
      ? `Rural 5,000 m² countryside land parcel #${numeroLote} visualization in Sector ${sector}, Comuna of ${comuna}, ${region}, Chile.`
      : `Panoramic real-estate hero landscape of countryside land subdivision in Sector ${sector}, Comuna of ${comuna}, ${region}, Chile.`;

  const extraSection = instruccionExtra
    ? ` Specific visual direction: ${instruccionExtra}.`
    : '';

  return [
    subjectLine,
    sceneDirective,
    `Exact geographic and topographic context (coordinates ${lat.toFixed(5)}, ${lng.toFixed(
      5
    )}): elevation approximately ${cotaM} meters above sea level (m.s.n.m.), natural terrain slope around ${pendientePct}%, topography "${entornoTopografia}", solar exposure & orientation "${orientacion}".`,
    'Authentic central-southern Chilean coastal flora, realistic coastal light, natural earthy tones, 35mm full-frame DSLR real-estate photography, sharp focus, high dynamic range, ultra-realistic textures.',
    'Strict rule: no text overlays, no watermarks, no property boundary lines, no labels, no logos, no UI elements.',
  ].join(' ') + extraSection;
}

function extractImageFromInteraction(interaction) {
  if (interaction?.output_image?.data) {
    return {
      data: interaction.output_image.data,
      mimeType: interaction.output_image.mime_type || 'image/png',
    };
  }
  for (const step of interaction?.steps ?? []) {
    if (step?.type === 'model_output' && Array.isArray(step.content)) {
      for (const block of step.content) {
        if (block?.type === 'image' && block?.data) {
          return {
            data: block.data,
            mimeType: block.mime_type || 'image/png',
          };
        }
      }
    }
  }
  return null;
}

function extractImageFromGenerateContent(response) {
  const candidates = response?.candidates ?? [];
  for (const cand of candidates) {
    const parts = cand?.content?.parts ?? [];
    for (const part of parts) {
      if (part?.inlineData?.data) {
        return {
          data: part.inlineData.data,
          mimeType: part.inlineData.mimeType || 'image/png',
        };
      }
    }
  }
  return null;
}

function getApiErrorDetails(err) {
  const status = Number(err?.status || err?.statusCode || 502);
  const message =
    (err && typeof err === 'object' && err.message) ||
    'Error al comunicarse con el servicio de generación de imágenes Gemini.';
  return {
    status: status >= 400 && status < 600 ? status : 502,
    message,
  };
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

    const target = body?.target === 'parcela' ? 'parcela' : 'portada';
    const numeroLote = clampText(body?.numero_lote, 32, '');
    const mimeType = String(body?.mimeType || 'image/png').trim().toLowerCase();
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
    const r2Key = `media/ia/${safeSlug}_${Date.now()}.${ext}`;

    await env.MEDIA_BUCKET.put(r2Key, bytes, {
      httpMetadata: { contentType: mimeType },
    });

    const publicUrl = `/api/proyecto?media=${encodeURIComponent(r2Key)}`;
    const now = new Date().toISOString();

    if (target === 'portada') {
      await env.DB.prepare(
        `UPDATE proyectos SET hero_image_url = ?, updated_at = ? WHERE id = 1`
      )
        .bind(publicUrl, now)
        .run();

      const updatedProyecto = await env.DB.prepare(
        `SELECT * FROM proyectos WHERE id = 1 LIMIT 1`
      ).first();

      return jsonResponse({
        ok: true,
        target: 'portada',
        r2_key: r2Key,
        url: publicUrl,
        hero_image_url: updatedProyecto?.hero_image_url || publicUrl,
      });
    }

    const existingLote = await env.DB.prepare(
      `SELECT numero_lote FROM parcelas WHERE proyecto_id = 1 AND numero_lote = ? LIMIT 1`
    )
      .bind(numeroLote)
      .first();

    if (!existingLote) {
      return jsonResponse({ error: `Parcela #${numeroLote} no encontrada en D1.` }, 404);
    }

    await env.DB.prepare(
      `UPDATE parcelas SET vista_360_url = ?, updated_at = ? WHERE proyecto_id = 1 AND numero_lote = ?`
    )
      .bind(publicUrl, now, numeroLote)
      .run();

    const updatedLote = await env.DB.prepare(
      `SELECT * FROM parcelas WHERE proyecto_id = 1 AND numero_lote = ? LIMIT 1`
    )
      .bind(numeroLote)
      .first();

    return jsonResponse({
      ok: true,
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

  const apiKey = typeof env.GEMINI_API_KEY === 'string' ? env.GEMINI_API_KEY.trim() : '';
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return jsonResponse(
      {
        error:
          'GEMINI_API_KEY no está configurada en las variables de entorno del servidor Cloudflare.',
      },
      503
    );
  }

  const requestedModel = String(body?.model || 'gemini-2.5-flash-image').trim();
  const model = ALLOWED_MODELS.has(requestedModel)
    ? requestedModel
    : 'gemini-2.5-flash-image';

  const prompt = buildGeoreferencedPrompt(body || {});

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });

  try {
    let generated = null;

    if (model === 'imagen-3.0-generate-002') {
      const imgRes = await ai.models.generateImages({
        model: 'imagen-3.0-generate-002',
        prompt,
        config: {
          numberOfImages: 1,
          aspectRatio: '16:9',
          outputMimeType: 'image/jpeg',
        },
      });
      const firstImg = imgRes?.generatedImages?.[0]?.image;
      if (firstImg?.imageBytes) {
        generated = {
          data: firstImg.imageBytes,
          mimeType: firstImg.mimeType || 'image/jpeg',
        };
      }
    } else {
      try {
        const interaction = await ai.interactions.create({
          model: 'gemini-2.5-flash-image',
          input: prompt,
          response_format: {
            type: 'image',
            aspect_ratio: '16:9',
          },
          store: false,
        });
        generated = extractImageFromInteraction(interaction);
      } catch (interactionErr) {
        const msg = String(interactionErr?.message || '');
        const code = Number(interactionErr?.status || 0);
        // Si el endpoint de Interactions rechaza el alias 2.5, respaldar con generateContent estándar
        if (code === 400 || code === 404 || msg.toLowerCase().includes('not supported')) {
          const contentRes = await ai.models.generateContent({
            model: 'gemini-2.5-flash-image',
            contents: prompt,
            config: {
              imageConfig: {
                aspectRatio: '16:9',
              },
            },
          });
          generated = extractImageFromGenerateContent(contentRes);
        } else {
          throw interactionErr;
        }
      }
    }

    if (!generated?.data) {
      return jsonResponse(
        {
          error:
            'El modelo no devolvió una imagen válida para este prompt. Intenta ajustar la escena o instrucción.',
        },
        502
      );
    }

    return jsonResponse({
      ok: true,
      model,
      mimeType: generated.mimeType,
      imageBase64: generated.data,
      dataUrl: `data:${generated.mimeType};base64,${generated.data}`,
      prompt,
    });
  } catch (err) {
    console.error('Error generating AI image in Cloudflare Function:', err);
    const { status, message } = getApiErrorDetails(err);
    return jsonResponse({ error: message }, status);
  }
}
