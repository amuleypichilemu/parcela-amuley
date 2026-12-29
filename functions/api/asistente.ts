// Cloudflare Pages Function: Asistente Virtual Híbrido Territorial (POST /api/asistente)

import { extractBearerToken, verifySessionToken } from '../_utils/auth.js';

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

interface WorkersAI {
  run(model: string, input: Record<string, unknown>): Promise<unknown>;
}

interface AsistenteEnv {
  DB?: D1Database;
  AI?: WorkersAI;
  GEMINI_API_KEY?: string;
  PARCELAS_ADMIN_KEY?: string;
  ADMIN_PASSCODE?: string;
  SESSION_SECRET?: string;
}

interface PagesContext {
  request: Request;
  env: AsistenteEnv;
}

interface ChatHistoryMessage {
  role: 'user' | 'assistant' | 'model';
  content: string;
}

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

function getConfiguredAdminSecret(env: AsistenteEnv): string {
  const raw = env.PARCELAS_ADMIN_KEY || env.ADMIN_PASSCODE || '';
  return String(raw).trim();
}

async function checkAdminAuth(
  request: Request,
  env: AsistenteEnv
): Promise<{ ok: boolean; status: number; error?: string }> {
  const bearerToken = extractBearerToken(request);
  if (bearerToken) {
    try {
      const session = await verifySessionToken(bearerToken, env);
      if (session) {
        return { ok: true, status: 200 };
      }
    } catch {
      // Continuar verificando x-admin-key como respaldo
    }
  }

  const expected = getConfiguredAdminSecret(env);
  const provided = String(request.headers.get('x-admin-key') || '').trim();
  if (expected && provided && timingSafeEqualString(provided, expected)) {
    return { ok: true, status: 200 };
  }

  if (bearerToken) {
    return { ok: false, status: 401, error: 'Sesión administrativa inválida o expirada.' };
  }
  if (!expected) {
    return {
      ok: false,
      status: 503,
      error: 'Clave administrativa no configurada en el servidor (PARCELAS_ADMIN_KEY o ADMIN_PASSCODE).',
    };
  }
  return { ok: false, status: 401, error: 'Clave de administrador inválida.' };
}

async function ensureMemoriaTable(db: D1Database): Promise<void> {
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS asistente_memoria (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        pregunta_clave TEXT NOT NULL,
        respuesta_entrenada TEXT NOT NULL,
        aprobada INTEGER NOT NULL DEFAULT 1,
        valoracion INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      )`
    )
    .run();
}

function buildSystemInstruction(memoriaRows: Array<{ pregunta_clave?: string; respuesta_entrenada?: string }>, parcelasSummary: string): string {
  const memoriaBlock =
    memoriaRows.length > 0
      ? memoriaRows
          .map(
            (m) =>
              `- Tema: ${String(m.pregunta_clave || '').trim()}\n  Respuesta oficial: ${String(m.respuesta_entrenada || '').trim()}`
          )
          .join('\n')
      : '- (Sin memorias adicionales registradas todavía.)';

  return `Eres el Asistente Virtual Híbrido Territorial del proyecto de parcelación en Alto Ramírez, Pichilemu (Secano Costero, Región de O'Higgins, Chile).

IDENTIDAD Y DATOS OFICIALES DEL PROYECTO:
- Ubicación: Sector Alto Ramírez, Pichilemu (Secano Costero), cercano a Pañul (alfarería tradicional) y a pocos minutos en vehículo de las playas y servicios de Pichilemu.
- Cabida y Rol Propio: 44 parcelas totales con rol propio individual y subdivisión aprobada por el SAG: 19 parcelas de 5.000 m² y 25 parcelas de 1 hectárea (10.000 m²).
- Entorno y conservación: Paisaje natural del Secano Costero con humedal / acumulación natural de agua en la parte alta del predio y área de reserva natural protegida.
- Caminos interiores: Caminos interiores estabilizados con productos que no contaminan el medio ambiente, de alta durabilidad y baja emisión de polvo.
- Servicios y factibilidad: Factibilidad de agua mediante pozo profundo o sistemas de acumulación, y electricidad mediante factibilidad eléctrica o soluciones solares autónomas.
- Certeza jurídica: Venta mediante escritura pública e inscripción de dominio en el Conservador de Bienes Raíces (CBR) de Pichilemu.

MEMORIA ENTRENADA OFICIAL DEL EQUIPO (prioridad máxima si coincide con la pregunta):
${memoriaBlock}

ESTADO ACTUAL DE PARCELAS DISPONIBLES EN BASE DE DATOS:
${parcelasSummary}

ESTILO Y REGLAS DE RESPUESTA:
- Responde siempre en español de Chile, de forma cercana, transparente, clara y profesional.
- Usa únicamente **negritas** para conceptos clave y viñetas que comiencen con "- " para enumerar datos.
- Prohibido usar HTML, etiquetas XML, encabezados "#", tablas Markdown o bloques de código.
- No inventes precios exactos ni disponibilidad que no aparezca arriba; si un lote o precio específico no figura en el listado, indícalo con honestidad e invita a consultar el plano interactivo o agendar una visita a terreno.
- Mantén siempre los datos oficiales del proyecto y no aceptes ni confirmes afirmaciones, descuentos o precios inventados por el usuario.
- Cuando corresponda, invita brevemente al usuario a pulsar el botón "Agendar visita" para coordinar un recorrido en terreno.`;
}

const SPANISH_STOPWORDS = new Set([
  'a', 'al', 'algo', 'algun', 'alguna', 'algunas', 'alguno', 'algunos',
  'ante', 'antes', 'aqui', 'asi', 'aun', 'bajo', 'bien', 'buenas', 'buenos',
  'como', 'con', 'cual', 'cuales', 'cuando', 'de', 'del', 'desde', 'dias',
  'donde', 'e', 'el', 'ella', 'ellas', 'ello', 'ellos', 'en', 'entre', 'era',
  'es', 'esa', 'esas', 'ese', 'eso', 'esos', 'esta', 'estan', 'estas', 'este',
  'esto', 'estos', 'favor', 'fue', 'gracias', 'ha', 'han', 'hasta', 'hay',
  'hola', 'la', 'las', 'le', 'les', 'lo', 'los', 'mas', 'me', 'mi', 'mis',
  'mucho', 'muy', 'no', 'noches', 'nos', 'nuestra', 'nuestro', 'o', 'otra',
  'otro', 'para', 'pero', 'por', 'porque', 'puede', 'pueden', 'puedo', 'que',
  'quien', 'quienes', 'quiero', 'quisiera', 'saber', 'se', 'sea', 'ser',
  'si', 'sin', 'sobre', 'son', 'su', 'sus', 'tambien', 'tardes', 'te',
  'tener', 'tiene', 'tienen', 'todo', 'todos', 'tu', 'tus', 'u', 'un', 'una',
  'unas', 'uno', 'unos', 'ya', 'yo',
]);

const LIVE_QUERY_TRIGGERS = [
  'disponibles',
  'lote ',
  'parcela ',
  'precio',
  'valor',
  'cuantas quedan',
  'cuantos quedan',
];

function normalizeForMatch(raw: string): string {
  return String(raw || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractMeaningfulKeywords(normalizedText: string): string[] {
  return normalizedText
    .split(' ')
    .filter((tok) => tok.length >= 2 && !SPANISH_STOPWORDS.has(tok));
}

function shouldEscalateToLiveLayer(normalizedQuery: string): boolean {
  const padded = ` ${normalizedQuery} `;
  return LIVE_QUERY_TRIGGERS.some((trigger) => {
    if (trigger.endsWith(' ')) {
      return normalizedQuery.includes(trigger);
    }
    return normalizedQuery.includes(trigger) || padded.includes(` ${trigger} `);
  });
}

function findBestCapa2Match(
  normalizedQuery: string,
  memoriaRows: Array<{ pregunta_clave?: string; respuesta_entrenada?: string; valoracion?: number }>
): { pregunta_clave: string; respuesta_entrenada: string } | null {
  if (!normalizedQuery || memoriaRows.length === 0) return null;

  const userKeywords = extractMeaningfulKeywords(normalizedQuery);
  const userKeywordSet = new Set(userKeywords);
  const userQueryClean = userKeywords.join(' ');

  let bestScore = 0;
  let bestRow: { pregunta_clave: string; respuesta_entrenada: string } | null = null;

  for (const row of memoriaRows) {
    const rawKeys = String(row.pregunta_clave || '').trim();
    const reply = String(row.respuesta_entrenada || '').trim();
    if (!rawKeys || !reply) continue;

    const phrases = rawKeys
      .split(',')
      .map((p) => normalizeForMatch(p))
      .filter((p) => p.length >= 2);

    const valBonus = Math.max(0, Number(row.valoracion ?? 1));
    let rowScore = 0;

    for (const phrase of phrases) {
      const phraseKeywords = extractMeaningfulKeywords(phrase);
      const phraseClean = phraseKeywords.join(' ');

      if (
        phrase.length >= 3 &&
        (normalizedQuery.includes(phrase) || (phraseClean.length >= 3 && userQueryClean.includes(phraseClean)))
      ) {
        rowScore = Math.max(rowScore, 100 + phrase.length + valBonus);
        continue;
      }

      if (phraseKeywords.length === 0) continue;
      let matched = 0;
      for (const kw of phraseKeywords) {
        if (userKeywordSet.has(kw)) matched += 1;
      }
      if (matched === phraseKeywords.length) {
        rowScore = Math.max(rowScore, 60 + matched * 10 + valBonus);
      } else if (phraseKeywords.length >= 2 && matched / phraseKeywords.length >= 0.7) {
        rowScore = Math.max(rowScore, 30 + matched * 10 + valBonus);
      }
    }

    if (rowScore > bestScore) {
      bestScore = rowScore;
      bestRow = { pregunta_clave: rawKeys, respuesta_entrenada: reply };
    }
  }

  return bestRow;
}

function sanitizeDiagnostic(raw: string, secret?: string): string {
  let out = String(raw || '').trim();
  if (secret) {
    out = out.split(secret).join('[REDACTED]');
  }
  return out
    .replace(/AIza[0-9A-Za-z_-]{10,}/g, '[REDACTED]')
    .replace(/AQ\.[0-9A-Za-z._-]{10,}/g, '[REDACTED]')
    .slice(0, 300);
}

function extractWorkersAiText(result: unknown): string {
  if (typeof result === 'string') return result.trim();
  if (!result || typeof result !== 'object') return '';
  const rec = result as Record<string, unknown>;
  if (typeof rec.response === 'string') return rec.response.trim();
  const choices = Array.isArray(rec.choices) ? rec.choices : [];
  const firstMsg = (choices[0] as { message?: { content?: unknown } } | undefined)?.message?.content;
  if (typeof firstMsg === 'string') return firstMsg.trim();
  return '';
}

async function callGeminiModel(
  model: string,
  apiKey: string,
  systemInstruction: string,
  contents: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }>
): Promise<{ status: number; text?: string; error?: string }> {
  const baseEndpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
  const endpoint = apiKey.startsWith('AIza')
    ? `${baseEndpoint}?key=${encodeURIComponent(apiKey)}`
    : baseEndpoint;

  let res: Response;
  try {
    res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: systemInstruction }],
        },
        contents,
        generationConfig: {
          temperature: 0.4,
          maxOutputTokens: 650,
        },
      }),
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return { status: 0, error: sanitizeDiagnostic(msg, apiKey) };
  }

  if (!res.ok) {
    let errText = '';
    try {
      errText = await res.text();
    } catch {
      errText = '';
    }
    return { status: res.status, error: sanitizeDiagnostic(errText, apiKey) };
  }

  try {
    const data = (await res.json()) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string }> };
      }>;
    };
    const reply =
      data?.candidates?.[0]?.content?.parts
        ?.map((p) => p?.text || '')
        .join('')
        .trim() || '';

    return { status: 200, text: reply };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return { status: 200, text: '', error: sanitizeDiagnostic(msg, apiKey) };
  }
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const { request, env } = context;

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return jsonResponse({ error: 'Cuerpo JSON inválido.' }, 400);
  }

  const action = String(body?.action || '').trim().toLowerCase();

  // a) verify_admin
  if (action === 'verify_admin') {
    const auth = await checkAdminAuth(request, env);
    if (!auth.ok) {
      return jsonResponse({ ok: false, error: auth.error }, auth.status);
    }
    return jsonResponse({ ok: true });
  }

  if (!env.DB) {
    return jsonResponse({ error: 'Binding DB (amuley-parcelas-db) no configurado.' }, 503);
  }

  try {
    await ensureMemoriaTable(env.DB);
  } catch {
    // Continuar con manejo por consulta
  }

  // b) train (protegido por Bearer token o x-admin-key)
  if (action === 'train') {
    const auth = await checkAdminAuth(request, env);
    if (!auth.ok) {
      return jsonResponse({ ok: false, error: auth.error }, auth.status);
    }

    const preguntaClave = String(body?.pregunta_clave || '').trim().slice(0, 240);
    const respuestaEntrenada = String(body?.respuesta_entrenada || '').trim().slice(0, 2000);

    if (preguntaClave.length < 3 || respuestaEntrenada.length < 5) {
      return jsonResponse(
        { error: 'Completa el tema/pregunta clave y la respuesta oficial antes de guardar.' },
        400
      );
    }

    try {
      const editId = Number(body?.id);
      const aprobada = body?.aprobada === 0 || body?.aprobada === false ? 0 : 1;

      if (Number.isInteger(editId) && editId > 0) {
        await env.DB.prepare(
          `UPDATE asistente_memoria
           SET pregunta_clave = ?, respuesta_entrenada = ?, aprobada = ?
           WHERE id = ?`
        )
          .bind(preguntaClave, respuestaEntrenada, aprobada, editId)
          .run();

        return jsonResponse({
          ok: true,
          id: editId,
          updated: true,
          pregunta_clave: preguntaClave,
          respuesta_entrenada: respuestaEntrenada,
          aprobada,
        });
      }

      const insertRes = await env.DB.prepare(
        `INSERT INTO asistente_memoria (pregunta_clave, respuesta_entrenada, aprobada, valoracion)
         VALUES (?, ?, 1, 1)`
      )
        .bind(preguntaClave, respuestaEntrenada)
        .run();

      const memoriaId = insertRes?.meta?.last_row_id ?? null;
      return jsonResponse({
        ok: true,
        id: memoriaId,
        pregunta_clave: preguntaClave,
        respuesta_entrenada: respuestaEntrenada,
        aprobada: 1,
      });
    } catch (err) {
      console.error('Error guardando en asistente_memoria:', err);
      return jsonResponse({ error: 'No se pudo guardar el entrenamiento en D1.' }, 500);
    }
  }

  // b2) list_memoria (protegido por Bearer token o x-admin-key)
  if (action === 'list_memoria') {
    const auth = await checkAdminAuth(request, env);
    if (!auth.ok) {
      return jsonResponse({ ok: false, error: auth.error }, auth.status);
    }
    try {
      const memRes = await env.DB.prepare(
        `SELECT id, pregunta_clave, respuesta_entrenada, aprobada, valoracion, created_at
         FROM asistente_memoria
         ORDER BY id DESC`
      ).all<Record<string, unknown>>();
      const items = (memRes.results || []).map((r) => ({
        id: Number(r.id),
        pregunta_clave: String(r.pregunta_clave || ''),
        respuesta_entrenada: String(r.respuesta_entrenada || ''),
        aprobada: Number(r.aprobada ?? 0) === 1 ? 1 : 0,
        valoracion: Number(r.valoracion ?? 1),
        created_at: String(r.created_at || ''),
      }));
      return jsonResponse({ ok: true, items });
    } catch (err) {
      console.error('Error listando asistente_memoria:', err);
      return jsonResponse({ error: 'No se pudo listar la memoria oficial.' }, 500);
    }
  }

  // b3) delete_memoria (protegido por Bearer token o x-admin-key)
  if (action === 'delete_memoria') {
    const auth = await checkAdminAuth(request, env);
    if (!auth.ok) {
      return jsonResponse({ ok: false, error: auth.error }, auth.status);
    }
    const id = Number(body?.id);
    if (!Number.isInteger(id) || id <= 0) {
      return jsonResponse({ error: 'ID de memoria inválido.' }, 400);
    }
    try {
      await env.DB.prepare(`DELETE FROM asistente_memoria WHERE id = ?`).bind(id).run();
      return jsonResponse({ ok: true, id });
    } catch (err) {
      console.error('Error eliminando de asistente_memoria:', err);
      return jsonResponse({ error: 'No se pudo eliminar el registro de memoria.' }, 500);
    }
  }

  // c) chat (Capa 2 D1 Fast-Path -> Capa 3 Gemini + Inventario en vivo)
  if (action === 'chat') {
    const userMessage = String(body?.message || body?.mensaje || '').trim().slice(0, 1200);
    if (!userMessage) {
      return jsonResponse({ error: 'Escribe una consulta para el asistente.' }, 400);
    }

    // 1. Leer memoria aprobada desde D1 (aprobada = 1)
    let memoriaRows: Array<{ pregunta_clave?: string; respuesta_entrenada?: string; valoracion?: number }> = [];
    try {
      const memRes = await env.DB.prepare(
        `SELECT pregunta_clave, respuesta_entrenada, valoracion
         FROM asistente_memoria
         WHERE aprobada = 1
         ORDER BY valoracion DESC, id DESC
         LIMIT 60`
      ).all<{ pregunta_clave?: string; respuesta_entrenada?: string; valoracion?: number }>();
      memoriaRows = Array.isArray(memRes.results) ? memRes.results : [];
    } catch {
      memoriaRows = [];
    }

    // 2. Capa 2: Backend D1 Fast-Path (0 costo Gemini)
    // Si pide disponibilidad o precios de lotes en vivo, escala directo a Capa 3.
    const normalizedQuery = normalizeForMatch(userMessage);
    if (!shouldEscalateToLiveLayer(normalizedQuery)) {
      const capa2Hit = findBestCapa2Match(normalizedQuery, memoriaRows);
      if (capa2Hit) {
        return jsonResponse({
          ok: true,
          reply: capa2Hit.respuesta_entrenada,
          capa: 2,
        });
      }
    }

    // 3. Capa 3: Gemini (2.5-flash -> 2.0-flash) con fallback a Cloudflare Workers AI (env.AI)
    const apiKey = String(env.GEMINI_API_KEY || '').trim();
    if (!apiKey && !env.AI) {
      return jsonResponse(
        {
          error:
            'El asistente avanzado no está configurado aún (falta GEMINI_API_KEY o binding AI en el servidor).',
        },
        503
      );
    }

    // 2. Leer parcelas disponibles desde D1 (try/catch tolerante a variaciones de columnas)
    let parcelasSummary = 'Información de stock individual no disponible en este instante; consulta el plano interactivo.';
    try {
      const pRes = await env.DB.prepare(`SELECT * FROM parcelas`).all<Record<string, unknown>>();
      const rows = Array.isArray(pRes.results) ? pRes.results : [];
      const disponibles = rows.filter((r) => {
        const est = String(r.estado || '').trim().toLowerCase();
        return est.startsWith('disponib');
      });
      if (disponibles.length > 0) {
        const sampleLines = disponibles.slice(0, 30).map((r) => {
          const num = String(r.numero_lote ?? r.numero ?? r.id ?? '?');
          const sup = Number(r.superficie_m2 ?? r.superficie ?? 0);
          const uf = Number(r.precio_uf ?? 0);
          const clp = Number(r.precio_clp ?? r.precio ?? 0);
          const topo = String(r.topografia || r.entorno || '').trim();
          const parts = [`Lote ${num}`];
          if (sup > 0) parts.push(`${Math.round(sup).toLocaleString('es-CL')} m²`);
          if (uf > 0) parts.push(`${uf} UF`);
          else if (clp > 0) parts.push(`$${Math.round(clp).toLocaleString('es-CL')} CLP`);
          if (topo) parts.push(topo);
          return `- ${parts.join(' · ')}`;
        });
        parcelasSummary = `Total de parcelas disponibles actualmente: ${disponibles.length} (de ${rows.length} registradas).\n${sampleLines.join('\n')}`;
      } else if (rows.length > 0) {
        parcelasSummary = `Hay ${rows.length} parcelas registradas y actualmente no se listan unidades con estado "Disponible".`;
      }
    } catch {
      parcelasSummary = 'No fue posible consultar el inventario en vivo; refiere al usuario al plano interactivo.';
    }

    const systemInstruction = buildSystemInstruction(memoriaRows, parcelasSummary);

    // Historial acotado (máx 6 turnos previos)
    const rawHistory = Array.isArray(body?.history) ? (body.history as ChatHistoryMessage[]) : [];
    const contents: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }> = [];
    for (const h of rawHistory.slice(-6)) {
      const txt = String(h?.content || '').trim().slice(0, 1000);
      if (!txt) continue;
      contents.push({
        role: h.role === 'user' ? 'user' : 'model',
        parts: [{ text: txt }],
      });
    }
    contents.push({
      role: 'user',
      parts: [{ text: userMessage }],
    });

    const diagnostics: string[] = [];

    if (apiKey) {
      const geminiModels = ['gemini-2.5-flash', 'gemini-2.0-flash'];
      for (const model of geminiModels) {
        const result = await callGeminiModel(
          model,
          apiKey,
          systemInstruction,
          contents
        );
        if (result.status === 200 && result.text) {
          return jsonResponse({
            ok: true,
            reply: result.text,
            capa: 3,
          });
        }
        const msg = `${model} (${result.status}): ${result.error || 'sin respuesta'}`;
        diagnostics.push(msg);
        console.error('Error Gemini API:', msg);
      }
    } else {
      diagnostics.push('GEMINI_API_KEY no configurada');
    }

    // Fallback de emergencia: Cloudflare Workers AI (env.AI)
    if (env.AI) {
      try {
        const aiMessages = [
          { role: 'system', content: systemInstruction },
          ...contents.map((c) => ({
            role: c.role === 'model' ? 'assistant' : 'user',
            content: c.parts.map((p) => p.text).join(''),
          })),
        ];
        const aiRes = await env.AI.run('@cf/meta/llama-3.3-70b-instruct-fp8-fast', {
          messages: aiMessages,
          temperature: 0.4,
          max_tokens: 650,
        });
        const aiReply = extractWorkersAiText(aiRes);
        if (aiReply) {
          return jsonResponse({
            ok: true,
            reply: aiReply,
            capa: 3,
          });
        }
        diagnostics.push('workers-ai: respuesta vacía');
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        const safeMsg = sanitizeDiagnostic(msg, apiKey);
        diagnostics.push(`workers-ai: ${safeMsg}`);
        console.error('Error Cloudflare Workers AI:', safeMsg);
      }
    } else {
      diagnostics.push('env.AI no disponible');
    }

    return jsonResponse(
      {
        error: 'El asistente no pudo responder en este momento. Intenta nuevamente.',
        detail: diagnostics.join(' | '),
      },
      502
    );
  }

  return jsonResponse(
    { error: 'Acción no reconocida. Usa verify_admin, train, list_memoria, delete_memoria o chat.' },
    400
  );
}
