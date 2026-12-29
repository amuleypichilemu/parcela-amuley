// Utilidades compartidas para la tabla `temas` en Cloudflare D1

export const DEFAULT_THEME_COLORS = {
  brand_primary: '#2D6A4F',
  brand_accent: '#D97706',
  brand_bg: '#FAFAF9',
  brand_surface: '#FFFFFF',
  brand_text: '#18181B',
  brand_btn_text: '#FFFFFF',
  header_bg: '#FFFFFF',
  marquee_bg: '#18181B',
  marquee_text: '#FFFFFF',
  huincha_bg: '#2D6A4F',
  huincha_text: '#FFFFFF',
  huincha_btn_bg: '#FBBF24',
  huincha_btn_text: '#18181B',
  chat_header_bg: '#2D6A4F',
  visitas_btn_bg: '#FFFFFF',
  visitas_btn_text: '#2D6A4F',
  color_disponible: '#22C55E',
  color_reservada: '#EAB308',
  color_vendida: '#EF4444',
};

export const ALLOWED_THEME_COLOR_KEYS = Object.keys(DEFAULT_THEME_COLORS);

export const DEFAULT_PRESET_TEMAS = [
  {
    id: 'bosque_costero',
    nombre: 'Bosque Costero',
    descripcion: 'Verde bosque clásico con acento ámbar dorado',
    es_personalizado: 0,
    config: { ...DEFAULT_THEME_COLORS },
  },
  {
    id: 'pacifico_azul',
    nombre: 'Pacífico Azul',
    descripcion: 'Azul marino costero y detalles arena cálida',
    es_personalizado: 0,
    config: {
      brand_primary: '#0F4C5C',
      brand_accent: '#E07A5F',
      brand_bg: '#F8FAFC',
      brand_surface: '#FFFFFF',
      brand_text: '#0F172A',
      brand_btn_text: '#FFFFFF',
      header_bg: '#FFFFFF',
      marquee_bg: '#0B2E38',
      marquee_text: '#F8FAFC',
      huincha_bg: '#0F4C5C',
      huincha_text: '#FFFFFF',
      huincha_btn_bg: '#F4A261',
      huincha_btn_text: '#0F172A',
      chat_header_bg: '#0F4C5C',
      visitas_btn_bg: '#FFFFFF',
      visitas_btn_text: '#0F4C5C',
      color_disponible: '#16A34A',
      color_reservada: '#F59E0B',
      color_vendida: '#DC2626',
    },
  },
  {
    id: 'terracota_secano',
    nombre: 'Terracota Secano',
    descripcion: 'Tonos tierra y greda inspirados en Pañul',
    es_personalizado: 0,
    config: {
      brand_primary: '#9A3412',
      brand_accent: '#CA8A04',
      brand_bg: '#FAF7F2',
      brand_surface: '#FFFFFF',
      brand_text: '#292524',
      brand_btn_text: '#FFFFFF',
      header_bg: '#FFFDF9',
      marquee_bg: '#292524',
      marquee_text: '#FEF3C7',
      huincha_bg: '#7C2D12',
      huincha_text: '#FFFFFF',
      huincha_btn_bg: '#FACC15',
      huincha_btn_text: '#1C1917',
      chat_header_bg: '#9A3412',
      visitas_btn_bg: '#FFFBEB',
      visitas_btn_text: '#7C2D12',
      color_disponible: '#22C55E',
      color_reservada: '#EAB308',
      color_vendida: '#EF4444',
    },
  },
  {
    id: 'grafito_editorial',
    nombre: 'Grafito Editorial',
    descripcion: 'Estilo sobrio oscuro con acentos bronce',
    es_personalizado: 0,
    config: {
      brand_primary: '#18181B',
      brand_accent: '#B45309',
      brand_bg: '#F4F4F5',
      brand_surface: '#FFFFFF',
      brand_text: '#09090B',
      brand_btn_text: '#FFFFFF',
      header_bg: '#FAFAFA',
      marquee_bg: '#09090B',
      marquee_text: '#F4F4F5',
      huincha_bg: '#27272A',
      huincha_text: '#FFFFFF',
      huincha_btn_bg: '#F59E0B',
      huincha_btn_text: '#09090B',
      chat_header_bg: '#18181B',
      visitas_btn_bg: '#FFFFFF',
      visitas_btn_text: '#18181B',
      color_disponible: '#10B981',
      color_reservada: '#F59E0B',
      color_vendida: '#E11D48',
    },
  },
];

const HEX_COLOR_RE = /^#[0-9A-Fa-f]{6}$/;

export function isValidHexColor(value) {
  return typeof value === 'string' && HEX_COLOR_RE.test(value.trim());
}

function sanitizeImageUrl(raw) {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim().slice(0, 500);
  if (!trimmed) return undefined;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return undefined;
  }
  return undefined;
}

export function sanitizeThemeConfig(rawInput) {
  const source = rawInput && typeof rawInput === 'object' ? rawInput : {};
  const result = {};

  for (const key of ALLOWED_THEME_COLOR_KEYS) {
    const rawVal = source[key];
    result[key] = isValidHexColor(rawVal)
      ? rawVal.trim().toUpperCase()
      : DEFAULT_THEME_COLORS[key];
  }

  const imagenFondo = sanitizeImageUrl(source.imagen_fondo_url ?? source.hero_image_url);
  if (imagenFondo) {
    result.imagen_fondo_url = imagenFondo;
  }

  if (typeof source.texto_marquee === 'string') {
    const cleanMarquee = source.texto_marquee.trim().slice(0, 240);
    if (cleanMarquee) {
      result.texto_marquee = cleanMarquee;
    }
  }

  return result;
}

export function slugifyTemaNombre(nombre) {
  return String(nombre || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 32);
}

export function generateCustomTemaId(nombre) {
  const slug = slugifyTemaNombre(nombre) || 'tema';
  const randBytes = new Uint8Array(4);
  crypto.getRandomValues(randBytes);
  const suffix = Array.from(randBytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `custom_${slug}_${suffix}`;
}

export async function ensureTemasSchema(db) {
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS temas (
        id TEXT PRIMARY KEY,
        nombre TEXT NOT NULL UNIQUE COLLATE NOCASE,
        descripcion TEXT NOT NULL DEFAULT '',
        es_personalizado INTEGER NOT NULL DEFAULT 1 CHECK (es_personalizado IN (0, 1)),
        config_json TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      )`
    )
    .run();

  try {
    await db
      .prepare(`CREATE UNIQUE INDEX IF NOT EXISTS idx_temas_nombre ON temas(nombre COLLATE NOCASE)`)
      .run();
  } catch {
    // Índice ya existe o la tabla previa lo define como UNIQUE
  }

  try {
    await db
      .prepare(
        `CREATE INDEX IF NOT EXISTS idx_temas_personalizado ON temas(es_personalizado, created_at)`
      )
      .run();
  } catch {
    // Ignorar error de índice no crítico
  }

  const now = new Date().toISOString();
  for (const preset of DEFAULT_PRESET_TEMAS) {
    await db
      .prepare(
        `INSERT OR IGNORE INTO temas (
          id, nombre, descripcion, es_personalizado, config_json, created_at, updated_at
        ) VALUES (?, ?, ?, 0, ?, ?, ?)`
      )
      .bind(preset.id, preset.nombre, preset.descripcion, JSON.stringify(preset.config), now, now)
      .run();
  }
}

export function formatTemaRow(row) {
  let parsedConfig = {};
  if (typeof row?.config_json === 'string' && row.config_json.trim()) {
    try {
      parsedConfig = JSON.parse(row.config_json);
    } catch {
      parsedConfig = {};
    }
  } else if (row?.config_json && typeof row.config_json === 'object') {
    parsedConfig = row.config_json;
  }

  const esPersonalizado = Number(row?.es_personalizado) === 1;

  return {
    id: String(row?.id || ''),
    nombre: String(row?.nombre || ''),
    descripcion: String(row?.descripcion || ''),
    es_personalizado: esPersonalizado,
    config: sanitizeThemeConfig(parsedConfig),
    created_at: row?.created_at ? String(row.created_at) : undefined,
    updated_at: row?.updated_at ? String(row.updated_at) : undefined,
  };
}
