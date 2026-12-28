// Cloudflare Pages Function: Asistente Virtual Híbrido Territorial (POST /api/asistente)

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

interface AsistenteEnv {
  DB?: D1Database;
  GEMINI_API_KEY?: string;
  PARCELAS_ADMIN_KEY?: string;
  ADMIN_PASSCODE?: string;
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

function checkAdminAuth(request: Request, env: AsistenteEnv): { ok: boolean; status: number; error?: string } {
  const expected = getConfiguredAdminSecret(env);
  if (!expected) {
    return {
      ok: false,
      status: 503,
      error: 'Clave administrativa no configurada en el servidor (PARCELAS_ADMIN_KEY o ADMIN_PASSCODE).',
    };
  }
  const provided = String(request.headers.get('x-admin-key') || '').trim();
  if (!provided || !timingSafeEqualString(provided, expected)) {
    return { ok: false, status: 401, error: 'Clave de administrador inválida.' };
  }
  return { ok: true, status: 200 };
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
- Caminos interiores: Trazado interior estabilizado ecológicamente con tecnología Ecoroad.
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
- Cuando corresponda, invita brevemente al usuario a pulsar el botón "Agendar visita" para coordinar un recorrido en terreno.`;
}

async function callGeminiModel(
  model: string,
  apiKey: string,
  systemInstruction: string,
  contents: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }>
): Promise<{ status: number; text?: string; error?: string }> {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
  const res = await fetch(endpoint, {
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

  if (!res.ok) {
    let errText = '';
    try {
      errText = await res.text();
    } catch {
      errText = '';
    }
    return { status: res.status, error: errText.slice(0, 300) };
  }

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
    const auth = checkAdminAuth(request, env);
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

  // b) train (protegido por x-admin-key)
  if (action === 'train') {
    const auth = checkAdminAuth(request, env);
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
      });
    } catch (err) {
      console.error('Error guardando en asistente_memoria:', err);
      return jsonResponse({ error: 'No se pudo guardar el entrenamiento en D1.' }, 500);
    }
  }

  // c) chat (público)
  if (action === 'chat') {
    const userMessage = String(body?.message || body?.mensaje || '').trim().slice(0, 1200);
    if (!userMessage) {
      return jsonResponse({ error: 'Escribe una consulta para el asistente.' }, 400);
    }

    const apiKey = String(env.GEMINI_API_KEY || '').trim();
    if (!apiKey) {
      return jsonResponse(
        {
          error:
            'El asistente avanzado no está configurado aún (falta GEMINI_API_KEY en las variables del servidor).',
        },
        503
      );
    }

    // 1. Leer memoria aprobada desde D1
    let memoriaRows: Array<{ pregunta_clave?: string; respuesta_entrenada?: string }> = [];
    try {
      const memRes = await env.DB.prepare(
        `SELECT pregunta_clave, respuesta_entrenada
         FROM asistente_memoria
         WHERE aprobada = 1
         ORDER BY valoracion DESC, id DESC
         LIMIT 40`
      ).all<{ pregunta_clave?: string; respuesta_entrenada?: string }>();
      memoriaRows = Array.isArray(memRes.results) ? memRes.results : [];
    } catch {
      memoriaRows = [];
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

    try {
      let result = await callGeminiModel(
        'gemini-2.5-flash-lite',
        apiKey,
        systemInstruction,
        contents
      );
      if (result.status === 404) {
        result = await callGeminiModel(
          'gemini-2.5-flash',
          apiKey,
          systemInstruction,
          contents
        );
      }

      if (result.status !== 200 || !result.text) {
        console.error('Error Gemini API:', result.status, result.error);
        return jsonResponse(
          { error: 'El asistente no pudo responder en este momento. Intenta nuevamente.' },
          502
        );
      }

      return jsonResponse({
        ok: true,
        reply: result.text,
      });
    } catch (err) {
      console.error('Excepción llamando a Gemini:', err);
      return jsonResponse(
        { error: 'Error de conexión con el servicio de IA. Intenta en unos segundos.' },
        502
      );
    }
  }

  return jsonResponse({ error: 'Acción no reconocida. Usa verify_admin, train o chat.' }, 400);
}
