import { jsonResponse } from '../_utils/auth.js';

let cachedIndicators = null;
let lastCacheTime = 0;
const CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 horas

export async function onRequestGet(context) {
  const now = Date.now();
  if (cachedIndicators && now - lastCacheTime < CACHE_TTL_MS) {
    return jsonResponse({
      ok: true,
      ...cachedIndicators,
      cached: true,
    });
  }

  try {
    const res = await fetch('https://mindicador.cl/api', {
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) {
      throw new Error(`mindicador HTTP error ${res.status}`);
    }
    const data = await res.json();
    const ufValor = Number(data?.uf?.valor) || 38500;
    const dolarValor = Number(data?.dolar?.valor) || 950;

    cachedIndicators = {
      uf: {
        valor: ufValor,
        fecha: data?.uf?.fecha || new Date().toISOString(),
      },
      dolar: {
        valor: dolarValor,
        fecha: data?.dolar?.fecha || new Date().toISOString(),
      },
    };
    lastCacheTime = now;

    return jsonResponse({
      ok: true,
      ...cachedIndicators,
      cached: false,
    });
  } catch (err) {
    // Respaldo de valores recientes si la API externa falla o demora
    const fallback = cachedIndicators || {
      uf: { valor: 38500, fecha: new Date().toISOString() },
      dolar: { valor: 950, fecha: new Date().toISOString() },
    };

    return jsonResponse({
      ok: true,
      ...fallback,
      fallback: true,
      error: err instanceof Error ? err.message : 'Error al conectar con mindicador.cl',
    });
  }
}
