import { jsonResponse } from '../_utils/auth.js';

const DEFAULT_UF_VALOR = 39850;
const DEFAULT_DOLAR_VALOR = 965;

const FETCH_HEADERS = {
  Accept: 'application/json',
  'User-Agent': 'Mozilla/5.0 (compatible; ParcelasAmuley/1.0; +https://parcela-amuley.pages.dev)',
};

function isValidIndicatorNumber(val) {
  const n = Number(val);
  return Number.isFinite(n) && n > 100;
}

function isFreshIndicatorDate(fechaRaw) {
  if (!fechaRaw) return false;
  const ts = Date.parse(String(fechaRaw));
  if (!Number.isFinite(ts)) return false;
  const ageDays = (Date.now() - ts) / 86_400_000;
  // Permite hasta 4 días por fines de semana o feriados bancarios
  return ageDays <= 4 && ageDays >= -2;
}

function getTodayIsoDate() {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Santiago',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

async function fetchFromMindicador() {
  const res = await fetch('https://mindicador.cl/api', {
    headers: FETCH_HEADERS,
    cache: 'no-store',
  });
  if (!res.ok) {
    throw new Error(`mindicador HTTP ${res.status}`);
  }
  const data = await res.json();
  const ufValor = Number(data?.uf?.valor);
  const ufFecha = data?.uf?.fecha ? String(data.uf.fecha) : '';
  const dolarValor = Number(data?.dolar?.valor);
  const dolarFecha = data?.dolar?.fecha ? String(data.dolar.fecha) : '';

  return {
    uf:
      isValidIndicatorNumber(ufValor) && isFreshIndicatorDate(ufFecha)
        ? { valor: ufValor, fecha: ufFecha }
        : isValidIndicatorNumber(ufValor)
        ? { valor: ufValor, fecha: ufFecha || new Date().toISOString(), stale: true }
        : null,
    dolar:
      isValidIndicatorNumber(dolarValor) && isFreshIndicatorDate(dolarFecha)
        ? { valor: dolarValor, fecha: dolarFecha }
        : isValidIndicatorNumber(dolarValor)
        ? { valor: dolarValor, fecha: dolarFecha || new Date().toISOString(), stale: true }
        : null,
  };
}

async function fetchFromBoostr() {
  const res = await fetch('https://api.boostr.cl/economy/indicators.json', {
    headers: FETCH_HEADERS,
    cache: 'no-store',
  });
  if (!res.ok) {
    throw new Error(`boostr HTTP ${res.status}`);
  }
  const json = await res.json();
  const root = json?.data || json || {};
  const ufRaw = root?.uf;
  const dolarRaw = root?.dolar;

  const ufValor = Number(ufRaw?.value ?? ufRaw?.valor);
  const ufFecha = ufRaw?.date || ufRaw?.fecha || getTodayIsoDate();
  const dolarValor = Number(dolarRaw?.value ?? dolarRaw?.valor);
  const dolarFecha = dolarRaw?.date || dolarRaw?.fecha || getTodayIsoDate();

  return {
    uf: isValidIndicatorNumber(ufValor) ? { valor: ufValor, fecha: String(ufFecha) } : null,
    dolar: isValidIndicatorNumber(dolarValor)
      ? { valor: dolarValor, fecha: String(dolarFecha) }
      : null,
  };
}

async function fetchDolarFromOpenErApi() {
  const res = await fetch('https://open.er-api.com/v6/latest/USD', {
    headers: FETCH_HEADERS,
    cache: 'no-store',
  });
  if (!res.ok) {
    throw new Error(`open.er-api HTTP ${res.status}`);
  }
  const data = await res.json();
  const clp = Number(data?.rates?.CLP);
  if (!isValidIndicatorNumber(clp)) return null;
  return {
    valor: Math.round(clp * 100) / 100,
    fecha: data?.time_last_update_utc
      ? new Date(data.time_last_update_utc).toISOString()
      : new Date().toISOString(),
  };
}

export async function onRequestGet() {
  let uf = null;
  let dolar = null;
  const sources = [];
  const errors = [];

  try {
    const primary = await fetchFromMindicador();
    if (primary.uf && !primary.uf.stale) {
      uf = primary.uf;
      sources.push('mindicador.cl');
    } else if (primary.uf) {
      uf = primary.uf;
    }
    if (primary.dolar && !primary.dolar.stale) {
      dolar = primary.dolar;
      if (!sources.includes('mindicador.cl')) sources.push('mindicador.cl');
    } else if (primary.dolar) {
      dolar = primary.dolar;
    }
  } catch (err) {
    errors.push(err instanceof Error ? err.message : 'mindicador error');
  }

  // Si mindicador falló o entregó fecha antigua, consultar respaldo boostr.cl
  if (!uf || uf.stale || !dolar || dolar.stale) {
    try {
      const backup = await fetchFromBoostr();
      if ((!uf || uf.stale) && backup.uf) {
        uf = backup.uf;
        sources.push('boostr.cl');
      }
      if ((!dolar || dolar.stale) && backup.dolar) {
        dolar = backup.dolar;
        if (!sources.includes('boostr.cl')) sources.push('boostr.cl');
      }
    } catch (err) {
      errors.push(err instanceof Error ? err.message : 'boostr error');
    }
  }

  // Respaldo adicional para Dólar observado / mercado si sigue pendiente
  if (!dolar || dolar.stale) {
    try {
      const erDolar = await fetchDolarFromOpenErApi();
      if (erDolar) {
        dolar = erDolar;
        sources.push('open.er-api.com');
      }
    } catch (err) {
      errors.push(err instanceof Error ? err.message : 'open.er-api error');
    }
  }

  const todayIso = new Date().toISOString();
  const isFallbackUf = !uf;
  const isFallbackDolar = !dolar;

  const finalUf = uf
    ? { valor: uf.valor, fecha: uf.fecha }
    : { valor: DEFAULT_UF_VALOR, fecha: todayIso };
  const finalDolar = dolar
    ? { valor: dolar.valor, fecha: dolar.fecha }
    : { valor: DEFAULT_DOLAR_VALOR, fecha: todayIso };

  const res = jsonResponse({
    ok: true,
    uf: finalUf,
    dolar: finalDolar,
    cached: false,
    fallback: isFallbackUf || isFallbackDolar,
    fuente: sources.length > 0 ? sources.join(' + ') : 'respaldo-local',
    ...(errors.length > 0 ? { warnings: errors } : {}),
  });
  res.headers.set('Cache-Control', 'no-store, no-cache, must-revalidate');
  return res;
}
