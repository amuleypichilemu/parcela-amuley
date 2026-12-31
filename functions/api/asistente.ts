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
        categoria TEXT NOT NULL DEFAULT 'general',
        pregunta_clave TEXT NOT NULL,
        variaciones TEXT NOT NULL DEFAULT '',
        respuesta_entrenada TEXT NOT NULL,
        aprobada INTEGER NOT NULL DEFAULT 1,
        valoracion INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      )`
    )
    .run();

  const migrations = [
    `ALTER TABLE asistente_memoria ADD COLUMN categoria TEXT NOT NULL DEFAULT 'general'`,
    `ALTER TABLE asistente_memoria ADD COLUMN variaciones TEXT NOT NULL DEFAULT ''`,
  ];
  for (const sql of migrations) {
    try {
      await db.prepare(sql).run();
    } catch {
      // Columna ya existe en D1
    }
  }
}

export interface MemoriaRow {
  categoria?: string;
  pregunta_clave?: string;
  variaciones?: string;
  respuesta_entrenada?: string;
  aprobada?: number;
  valoracion?: number;
}

export interface PozoCalculoTecnico {
  numero_lote: string;
  cota_min_m: number;
  cota_min_predio: number;
  diferencia_cota_m: number;
  pozo_profundidad_base_m: number;
  pozo_factor_gradiente: number;
  pozo_costo_metro_clp: number;
  profundidad_estimada_m: number;
  costo_referencial_clp: number;
}

function buildSystemInstruction(
  memoriaRows: MemoriaRow[],
  parcelasSummary: string,
  pozoCalculo: PozoCalculoTecnico | null = null,
  pozoNotice: string | null = null
): string {
  const memoriaBlock =
    memoriaRows.length > 0
      ? memoriaRows
          .map((m) => {
            const cat = String(m.categoria || 'general').trim() || 'general';
            const tema = String(m.pregunta_clave || '').trim();
            const vars = String(m.variaciones || '').trim();
            const resp = String(m.respuesta_entrenada || '').trim();
            return `- [${cat}] Tema: ${tema}${vars ? `\n  Variaciones/sinónimos: ${vars}` : ''}\n  Respuesta oficial: ${resp}`;
          })
          .join('\n')
      : '- (Sin memorias adicionales registradas todavía.)';

  let pozoBlock = '';
  if (pozoCalculo) {
    const profLabel = pozoCalculo.profundidad_estimada_m.toLocaleString('es-CL', {
      maximumFractionDigits: 1,
    });
    const costoLabel = Math.round(pozoCalculo.costo_referencial_clp).toLocaleString('es-CL');
    const costoMetroLabel = Math.round(pozoCalculo.pozo_costo_metro_clp).toLocaleString('es-CL');
    pozoBlock = `

CÁLCULO TÉCNICO OFICIAL DE POZO PROFUNDO (RESUELTO EN SERVIDOR D1 — PRIORIDAD ABSOLUTA):
- Parcela / Lote consultado: #${pozoCalculo.numero_lote}
- Cota mínima del lote (cota_min_m): ${pozoCalculo.cota_min_m} m s.n.m.
- Cota mínima del predio (cota_min_predio): ${pozoCalculo.cota_min_predio} m s.n.m.
- Diferencia de cota: ${pozoCalculo.diferencia_cota_m} m
- Fórmula aplicada: ${pozoCalculo.pozo_profundidad_base_m} m (base) + ((${pozoCalculo.cota_min_m} - ${pozoCalculo.cota_min_predio}) × ${pozoCalculo.pozo_factor_gradiente} gradiente)
- Profundidad estimada EXACTA: **${profLabel} m**
- Costo por metro lineal (D1): $${costoMetroLabel} CLP/m
- Costo referencial EXACTO: **$${costoLabel} CLP**
REGLA ESTRICTA: PROHIBIDO inventar, alterar, estimar rangos diferentes o redondear distinto estas cifras. Debes informar exactamente **${profLabel} m** y **$${costoLabel} CLP** como valores referenciales, aclarando que la profundidad definitiva se confirma con estudio hidrogeológico o sondaje en terreno.`;
  } else if (pozoNotice) {
    pozoBlock = `\n\nNOTA TÉCNICA DE POZO PROFUNDO:\n- ${pozoNotice}\n- Prohibido inventar profundidades o costos que no estén respaldados en D1.`;
  }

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
${parcelasSummary}${pozoBlock}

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

const WATER_WELL_KEYWORDS = [
  'agua',
  'pozo',
  'pozos',
  'napa',
  'napas',
  'hidrico',
  'hidrica',
  'sondaje',
  'perforacion',
  'profundidad',
  'noria',
  'estanque',
  'apr',
  'caudal',
];

export function normalizeText(raw: string): string {
  return String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeForMatch(raw: string): string {
  return normalizeText(raw);
}

export function containsWholePhrase(normalizedHaystack: string, normalizedNeedle: string): boolean {
  const hay = normalizedHaystack.trim();
  const needle = normalizedNeedle.trim();
  if (!hay || !needle) return false;
  return ` ${hay} `.includes(` ${needle} `);
}

function extractMeaningfulKeywords(normalizedText: string): string[] {
  return normalizedText
    .split(' ')
    .filter((tok) => tok.length >= 2 && !SPANISH_STOPWORDS.has(tok));
}

export function extractQueriedLoteNumber(normalizedQuery: string): string | null {
  if (!normalizedQuery) return null;
  const match = normalizedQuery.match(
    /\b(?:parcela|lote)(?:\s+(?:n|num|numero|nro))?\s+(\d{1,4}[a-z]?)\b/
  );
  return match ? match[1] : null;
}

export function isWaterOrWellQuery(normalizedQuery: string): boolean {
  if (!normalizedQuery) return false;
  return WATER_WELL_KEYWORDS.some((kw) => containsWholePhrase(normalizedQuery, kw));
}

export function calculateWellEstimateForLote(
  proyectoRow: Record<string, unknown> | null,
  parcelasRows: Array<Record<string, unknown>>,
  loteNumber: string
): PozoCalculoTecnico | null {
  const cleanTarget = String(loteNumber || '').trim().toLowerCase().replace(/^0+(?=\d)/, '');
  if (!cleanTarget || parcelasRows.length === 0) return null;

  const targetRow = parcelasRows.find((r) => {
    const rawNum = String(r.numero_lote ?? r.numero ?? r.id ?? '')
      .trim()
      .toLowerCase()
      .replace(/^0+(?=\d)/, '');
    return rawNum === cleanTarget;
  });
  if (!targetRow) return null;

  const cotaLoteRaw = Number(targetRow.cota_min_m);
  if (!Number.isFinite(cotaLoteRaw) || cotaLoteRaw <= 0) return null;

  const validCotas = parcelasRows
    .map((r) => Number(r.cota_min_m))
    .filter((val) => Number.isFinite(val) && val > 0);
  if (validCotas.length === 0) return null;

  const cotaMinPredio = Math.min(...validCotas);
  const rawBase = Number(proyectoRow?.pozo_profundidad_base_m);
  const rawFactor = Number(proyectoRow?.pozo_factor_gradiente);
  const rawCostoMetro = Number(proyectoRow?.pozo_costo_metro_clp);

  const pozoBaseM = Number.isFinite(rawBase) && rawBase > 0 ? rawBase : 25;
  const pozoFactorGradiente = Number.isFinite(rawFactor) && rawFactor >= 0 ? rawFactor : 0.75;
  const pozoCostoMetroClp = Number.isFinite(rawCostoMetro) && rawCostoMetro > 0 ? rawCostoMetro : 120000;

  const diferenciaCotaM = Math.round((cotaLoteRaw - cotaMinPredio) * 100) / 100;
  const rawProfundidad = pozoBaseM + diferenciaCotaM * pozoFactorGradiente;
  const profundidadEstimadaM = Math.max(0, Math.round(rawProfundidad * 10) / 10);
  const costoReferencialClp = Math.round(profundidadEstimadaM * pozoCostoMetroClp);

  return {
    numero_lote: String(targetRow.numero_lote ?? targetRow.numero ?? loteNumber).trim(),
    cota_min_m: cotaLoteRaw,
    cota_min_predio: cotaMinPredio,
    diferencia_cota_m: diferenciaCotaM,
    pozo_profundidad_base_m: pozoBaseM,
    pozo_factor_gradiente: pozoFactorGradiente,
    pozo_costo_metro_clp: pozoCostoMetroClp,
    profundidad_estimada_m: profundidadEstimadaM,
    costo_referencial_clp: costoReferencialClp,
  };
}

function shouldEscalateToLiveLayer(normalizedQuery: string): boolean {
  if (isWaterOrWellQuery(normalizedQuery) && extractQueriedLoteNumber(normalizedQuery)) {
    return true;
  }
  return LIVE_QUERY_TRIGGERS.some((trigger) => {
    const cleanTrigger = trigger.trim();
    if (trigger.endsWith(' ')) {
      return containsWholePhrase(normalizedQuery, cleanTrigger);
    }
    return containsWholePhrase(normalizedQuery, cleanTrigger);
  });
}

export function findBestCapa2Match(
  normalizedQuery: string,
  memoriaRows: MemoriaRow[]
): { categoria: string; pregunta_clave: string; variaciones: string; respuesta_entrenada: string } | null {
  const cleanQuery = normalizeText(normalizedQuery);
  if (!cleanQuery || memoriaRows.length === 0) return null;

  const userKeywords = extractMeaningfulKeywords(cleanQuery);
  const userKeywordSet = new Set(userKeywords);
  const userQueryClean = userKeywords.join(' ');

  let bestScore = 0;
  let bestRow: {
    categoria: string;
    pregunta_clave: string;
    variaciones: string;
    respuesta_entrenada: string;
  } | null = null;

  for (const row of memoriaRows) {
    // Asegurar que solo se consideren registros aprobados (aprobada = 1)
    if (row.aprobada !== undefined && Number(row.aprobada) !== 1) continue;

    const categoria = String(row.categoria || 'general').trim() || 'general';
    const rawKeys = String(row.pregunta_clave || '').trim();
    const rawVariaciones = String(row.variaciones || '').trim();
    const reply = String(row.respuesta_entrenada || '').trim();
    if ((!rawKeys && !rawVariaciones) || !reply) continue;

    const phrases = [
      ...rawKeys.split(','),
      ...rawVariaciones.split(','),
    ]
      .map((p) => normalizeText(p))
      .filter((p) => p.length >= 2);

    const valBonus = Math.max(0, Number(row.valoracion ?? 1));
    let rowScore = 0;

    for (const phrase of phrases) {
      const phraseKeywords = extractMeaningfulKeywords(phrase);
      const phraseClean = phraseKeywords.join(' ');

      // Coincidencia por término/frase completa (evita falsos positivos de subcadenas)
      if (
        phrase.length >= 2 &&
        (containsWholePhrase(cleanQuery, phrase) ||
          (phraseClean.length >= 2 && containsWholePhrase(userQueryClean, phraseClean)))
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
      bestRow = {
        categoria,
        pregunta_clave: rawKeys,
        variaciones: rawVariaciones,
        respuesta_entrenada: reply,
      };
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

    const categoria = String(body?.categoria || 'general').trim().slice(0, 60) || 'general';
    const preguntaClave = String(body?.pregunta_clave || '').trim().slice(0, 240);
    const variaciones = String(body?.variaciones || '').trim().slice(0, 400);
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
           SET categoria = ?, pregunta_clave = ?, variaciones = ?, respuesta_entrenada = ?, aprobada = ?
           WHERE id = ?`
        )
          .bind(categoria, preguntaClave, variaciones, respuestaEntrenada, aprobada, editId)
          .run();

        return jsonResponse({
          ok: true,
          id: editId,
          updated: true,
          categoria,
          pregunta_clave: preguntaClave,
          variaciones,
          respuesta_entrenada: respuestaEntrenada,
          aprobada,
        });
      }

      const insertRes = await env.DB.prepare(
        `INSERT INTO asistente_memoria (categoria, pregunta_clave, variaciones, respuesta_entrenada, aprobada, valoracion)
         VALUES (?, ?, ?, ?, ?, 1)`
      )
        .bind(categoria, preguntaClave, variaciones, respuestaEntrenada, aprobada)
        .run();

      const memoriaId = insertRes?.meta?.last_row_id ?? null;
      return jsonResponse({
        ok: true,
        id: memoriaId,
        categoria,
        pregunta_clave: preguntaClave,
        variaciones,
        respuesta_entrenada: respuestaEntrenada,
        aprobada,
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
        `SELECT id, categoria, pregunta_clave, variaciones, respuesta_entrenada, aprobada, valoracion, created_at
         FROM asistente_memoria
         ORDER BY id DESC`
      ).all<Record<string, unknown>>();
      const items = (memRes.results || []).map((r) => ({
        id: Number(r.id),
        categoria: String(r.categoria || 'general'),
        pregunta_clave: String(r.pregunta_clave || ''),
        variaciones: String(r.variaciones || ''),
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
    let memoriaRows: MemoriaRow[] = [];
    try {
      const memRes = await env.DB.prepare(
        `SELECT categoria, pregunta_clave, variaciones, respuesta_entrenada, aprobada, valoracion
         FROM asistente_memoria
         WHERE aprobada = 1
         ORDER BY valoracion DESC, id DESC
         LIMIT 80`
      ).all<MemoriaRow>();
      memoriaRows = Array.isArray(memRes.results) ? memRes.results : [];
    } catch {
      try {
        const legacyRes = await env.DB.prepare(
          `SELECT pregunta_clave, respuesta_entrenada, aprobada, valoracion
           FROM asistente_memoria
           WHERE aprobada = 1
           ORDER BY valoracion DESC, id DESC
           LIMIT 80`
        ).all<MemoriaRow>();
        memoriaRows = Array.isArray(legacyRes.results) ? legacyRes.results : [];
      } catch {
        memoriaRows = [];
      }
    }

    // 2. Capa 2: Backend D1 Fast-Path (0 costo Gemini)
    // Si pide disponibilidad, precios o cálculo técnico de pozo por lote en vivo, escala directo a Capa 3.
    const normalizedQuery = normalizeForMatch(userMessage);
    const isWaterQuery = isWaterOrWellQuery(normalizedQuery);
    const queriedLoteNumber = extractQueriedLoteNumber(normalizedQuery);

    if (!shouldEscalateToLiveLayer(normalizedQuery)) {
      const capa2Hit = findBestCapa2Match(normalizedQuery, memoriaRows);
      if (capa2Hit) {
        return jsonResponse({
          ok: true,
          reply: capa2Hit.respuesta_entrenada,
          capa: 2,
          categoria: capa2Hit.categoria,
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

    // 2. Leer parcelas disponibles y datos de proyecto desde D1 (try/catch tolerante a variaciones de columnas)
    let parcelasSummary = 'Información de stock individual no disponible en este instante; consulta el plano interactivo.';
    let pozoCalculo: PozoCalculoTecnico | null = null;
    let pozoNotice: string | null = null;

    const requestedProyectoIdRaw = body?.proyecto_id;
    const requestedProyectoIdStr =
      requestedProyectoIdRaw !== undefined && requestedProyectoIdRaw !== null
        ? String(requestedProyectoIdRaw).trim()
        : '';
    const requestedProyectoIdNum = /^\d+$/.test(requestedProyectoIdStr)
      ? Number(requestedProyectoIdStr)
      : 1;

    try {
      const pRes = await env.DB.prepare(`SELECT * FROM parcelas`).all<Record<string, unknown>>();
      const allParcelasRows = Array.isArray(pRes.results) ? pRes.results : [];

      let proyectoRow: Record<string, unknown> | null = null;
      if (isWaterQuery && queriedLoteNumber) {
        try {
          if (requestedProyectoIdStr) {
            proyectoRow = await env.DB.prepare(
              `SELECT * FROM proyectos WHERE (id = ? OR id = ?) LIMIT 1`
            )
              .bind(requestedProyectoIdNum, requestedProyectoIdStr)
              .first<Record<string, unknown>>();
          }
          if (!proyectoRow) {
            proyectoRow =
              (await env.DB.prepare(`SELECT * FROM proyectos WHERE (id = ? OR id = ?) LIMIT 1`)
                .bind(1, '1')
                .first<Record<string, unknown>>()) ||
              (await env.DB.prepare(`SELECT * FROM proyectos LIMIT 1`).first<Record<string, unknown>>());
          }
        } catch {
          proyectoRow = null;
        }
      }

      const activeProyectoIdStr =
        proyectoRow?.id !== undefined && proyectoRow?.id !== null
          ? String(proyectoRow.id).trim()
          : requestedProyectoIdStr || '1';

      const hasProyectoIdCol = allParcelasRows.some(
        (r) => r.proyecto_id !== undefined && r.proyecto_id !== null && String(r.proyecto_id).trim() !== ''
      );
      const rows = hasProyectoIdCol
        ? allParcelasRows.filter((r) => String(r.proyecto_id).trim() === activeProyectoIdStr)
        : allParcelasRows;
      const scopedRows = rows.length > 0 ? rows : allParcelasRows;

      if (isWaterQuery && queriedLoteNumber) {
        pozoCalculo = calculateWellEstimateForLote(proyectoRow, scopedRows, queriedLoteNumber);
        if (!pozoCalculo) {
          pozoNotice = `El usuario preguntó por agua/pozo en el lote/parcela #${queriedLoteNumber}, pero no se encontró ese lote o no tiene dato de cota_min_m registrado en D1.`;
        }
      }

      const disponibles = scopedRows.filter((r) => {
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
        parcelasSummary = `Total de parcelas disponibles actualmente: ${disponibles.length} (de ${scopedRows.length} registradas).\n${sampleLines.join('\n')}`;
      } else if (scopedRows.length > 0) {
        parcelasSummary = `Hay ${scopedRows.length} parcelas registradas y actualmente no se listan unidades con estado "Disponible".`;
      }
    } catch {
      parcelasSummary = 'No fue posible consultar el inventario en vivo; refiere al usuario al plano interactivo.';
      if (isWaterQuery && queriedLoteNumber) {
        pozoNotice = `No fue posible consultar la cota del lote #${queriedLoteNumber} en D1 en este momento.`;
      }
    }

    const systemInstruction = buildSystemInstruction(
      memoriaRows,
      parcelasSummary,
      pozoCalculo,
      pozoNotice
    );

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
