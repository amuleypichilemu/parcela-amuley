import type { BrandThemeConfig, ProjectConfig } from '../types/parcela';

export const DEFAULT_BRAND_THEME: Required<BrandThemeConfig> = {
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

export interface ThemePreset {
  id: string;
  nombre: string;
  descripcion: string;
  theme: Required<BrandThemeConfig>;
}

export interface SavedThemeConfig extends BrandThemeConfig {
  imagen_fondo_url?: string;
  texto_marquee?: string;
}

export interface SavedThemeItem {
  id: string;
  nombre: string;
  descripcion: string;
  es_personalizado: boolean;
  config: SavedThemeConfig;
  created_at?: string;
  updated_at?: string;
}

export const THEME_PRESETS: ThemePreset[] = [
  {
    id: 'bosque_costero',
    nombre: 'Bosque Costero',
    descripcion: 'Verde bosque clásico con acento ámbar dorado',
    theme: { ...DEFAULT_BRAND_THEME },
  },
  {
    id: 'pacifico_azul',
    nombre: 'Pacífico Azul',
    descripcion: 'Azul marino costero y detalles arena cálida',
    theme: {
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
    theme: {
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
    theme: {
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

export function toFallbackPresetThemes(): SavedThemeItem[] {
  return THEME_PRESETS.map((preset) => ({
    id: preset.id,
    nombre: preset.nombre,
    descripcion: preset.descripcion,
    es_personalizado: false,
    config: { ...preset.theme },
  }));
}

export function isValidHexColor(value: unknown): value is string {
  return typeof value === 'string' && /^#[0-9A-Fa-f]{6}$/.test(value.trim());
}

function darkenHex(hex: string, factor = 0.25): string {
  if (!isValidHexColor(hex)) return '#1B4332';
  const clean = hex.trim().slice(1);
  const r = Math.max(0, Math.round(parseInt(clean.slice(0, 2), 16) * (1 - factor)));
  const g = Math.max(0, Math.round(parseInt(clean.slice(2, 4), 16) * (1 - factor)));
  const b = Math.max(0, Math.round(parseInt(clean.slice(4, 6), 16) * (1 - factor)));
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b
    .toString(16)
    .padStart(2, '0')}`.toUpperCase();
}

export function normalizeBrandTheme(
  raw?: Partial<BrandThemeConfig> | null,
  fallbackPrimary?: string
): Required<BrandThemeConfig> {
  const safePrimary = isValidHexColor(raw?.brand_primary)
    ? raw!.brand_primary.trim().toUpperCase()
    : isValidHexColor(fallbackPrimary)
      ? fallbackPrimary.trim().toUpperCase()
      : DEFAULT_BRAND_THEME.brand_primary;

  const pick = (val: unknown, fallback: string) =>
    isValidHexColor(val) ? val.trim().toUpperCase() : fallback;

  return {
    brand_primary: safePrimary,
    brand_accent: pick(raw?.brand_accent, DEFAULT_BRAND_THEME.brand_accent),
    brand_bg: pick(raw?.brand_bg, DEFAULT_BRAND_THEME.brand_bg),
    brand_surface: pick(raw?.brand_surface, DEFAULT_BRAND_THEME.brand_surface),
    brand_text: pick(raw?.brand_text, DEFAULT_BRAND_THEME.brand_text),
    brand_btn_text: pick(raw?.brand_btn_text, DEFAULT_BRAND_THEME.brand_btn_text),
    header_bg: pick(raw?.header_bg, DEFAULT_BRAND_THEME.header_bg),
    marquee_bg: pick(raw?.marquee_bg, DEFAULT_BRAND_THEME.marquee_bg),
    marquee_text: pick(raw?.marquee_text, DEFAULT_BRAND_THEME.marquee_text),
    huincha_bg: pick(raw?.huincha_bg, safePrimary),
    huincha_text: pick(raw?.huincha_text, DEFAULT_BRAND_THEME.huincha_text),
    huincha_btn_bg: pick(raw?.huincha_btn_bg, DEFAULT_BRAND_THEME.huincha_btn_bg),
    huincha_btn_text: pick(raw?.huincha_btn_text, DEFAULT_BRAND_THEME.huincha_btn_text),
    chat_header_bg: pick(raw?.chat_header_bg, safePrimary),
    visitas_btn_bg: pick(raw?.visitas_btn_bg, DEFAULT_BRAND_THEME.visitas_btn_bg),
    visitas_btn_text: pick(raw?.visitas_btn_text, safePrimary),
    color_disponible: pick(raw?.color_disponible, DEFAULT_BRAND_THEME.color_disponible),
    color_reservada: pick(raw?.color_reservada, DEFAULT_BRAND_THEME.color_reservada),
    color_vendida: pick(raw?.color_vendida, DEFAULT_BRAND_THEME.color_vendida),
  };
}

export function resolveBrandTheme(config?: Partial<ProjectConfig> | null): Required<BrandThemeConfig> {
  const fromConfigJson =
    config?.config_json?.tema && typeof config.config_json.tema === 'object'
      ? config.config_json.tema
      : {};

  let fromThemeColorsJson: Partial<BrandThemeConfig> = {};
  const rawThemeColors = config?.theme_colors_json;
  if (typeof rawThemeColors === 'string' && rawThemeColors.trim()) {
    try {
      const parsed = JSON.parse(rawThemeColors);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        fromThemeColorsJson = parsed as Partial<BrandThemeConfig>;
      }
    } catch {
      fromThemeColorsJson = {};
    }
  } else if (rawThemeColors && typeof rawThemeColors === 'object' && !Array.isArray(rawThemeColors)) {
    fromThemeColorsJson = rawThemeColors;
  }

  return normalizeBrandTheme(
    { ...fromConfigJson, ...fromThemeColorsJson },
    config?.brand_color
  );
}

export function applyBrandTheme(theme: Partial<BrandThemeConfig> | null | undefined): void {
  if (typeof document === 'undefined' || !document.documentElement) return;
  const normalized = normalizeBrandTheme(theme);
  const root = document.documentElement.style;

  // Marca y Base
  root.setProperty('--brand-primary', normalized.brand_primary);
  root.setProperty('--brand-color', normalized.brand_primary);
  root.setProperty('--brand-dark', darkenHex(normalized.brand_primary, 0.28));
  root.setProperty('--brand-accent', normalized.brand_accent);
  root.setProperty('--brand-bg', normalized.brand_bg);
  root.setProperty('--brand-surface', normalized.brand_surface);
  root.setProperty('--brand-text', normalized.brand_text);
  root.setProperty('--brand-btn-text', normalized.brand_btn_text);
  root.setProperty('--header-bg', normalized.header_bg);

  // Cinta Móvil Superior (Marquee)
  root.setProperty('--marquee-bg', normalized.marquee_bg);
  root.setProperty('--marquee-text', normalized.marquee_text);

  // Huincha de Visitas a Terreno
  root.setProperty('--huincha-bg', normalized.huincha_bg);
  root.setProperty('--huincha-text', normalized.huincha_text);
  root.setProperty('--huincha-btn-bg', normalized.huincha_btn_bg);
  root.setProperty('--huincha-btn-text', normalized.huincha_btn_text);

  // Widgets Flotantes
  root.setProperty('--chat-header-bg', normalized.chat_header_bg);
  root.setProperty('--visitas-btn-bg', normalized.visitas_btn_bg);
  root.setProperty('--visitas-btn-text', normalized.visitas_btn_text);

  // Estados del Plano
  root.setProperty('--color-disponible', normalized.color_disponible);
  root.setProperty('--color-reservada', normalized.color_reservada);
  root.setProperty('--color-vendida', normalized.color_vendida);

  // Actualizar meta theme-color para barra del navegador móvil
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', normalized.brand_primary);
  }
}
