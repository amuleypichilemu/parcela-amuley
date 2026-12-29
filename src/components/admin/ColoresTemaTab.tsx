import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CalendarDays,
  Check,
  MessageCircle,
  Palette,
  RotateCcw,
  Save,
  Sparkles,
  Undo2,
} from 'lucide-react';
import type { BrandThemeConfig, ProjectConfig } from '../../types/parcela';
import {
  applyBrandTheme,
  DEFAULT_BRAND_THEME,
  isValidHexColor,
  normalizeBrandTheme,
  resolveBrandTheme,
  THEME_PRESETS,
} from '../../utils/theme';

type ThemeKey = keyof Required<BrandThemeConfig>;

interface ColorFieldMeta {
  key: ThemeKey;
  label: string;
  cssVar: string;
  hint: string;
}

const BRAND_FIELDS: ColorFieldMeta[] = [
  {
    key: 'brand_primary',
    label: 'Color Primario de Marca',
    cssVar: '--brand-primary',
    hint: 'Botones principales, encabezados y énfasis',
  },
  {
    key: 'brand_accent',
    label: 'Color de Acento',
    cssVar: '--brand-accent',
    hint: 'Insignias, destacados y llamadas secundarias',
  },
  {
    key: 'brand_bg',
    label: 'Fondo General del Portal',
    cssVar: '--brand-bg',
    hint: 'Superficie base detrás de todas las secciones',
  },
  {
    key: 'brand_surface',
    label: 'Fondo de Tarjetas',
    cssVar: '--brand-surface',
    hint: 'Tarjetas, modales y bloques de contenido',
  },
  {
    key: 'brand_text',
    label: 'Texto Principal',
    cssVar: '--brand-text',
    hint: 'Titulares y lectura general del sitio',
  },
];

const PLANO_STATUS_FIELDS: ColorFieldMeta[] = [
  {
    key: 'color_disponible',
    label: 'Estado Disponible',
    cssVar: '--color-disponible',
    hint: 'Lotes disponibles en plano e inventario',
  },
  {
    key: 'color_reservada',
    label: 'Estado Reservado',
    cssVar: '--color-reservada',
    hint: 'Lotes reservados temporalmente',
  },
  {
    key: 'color_vendida',
    label: 'Estado Vendido',
    cssVar: '--color-vendida',
    hint: 'Lotes vendidos en el plano',
  },
];

const MARQUEE_HUINCHA_FIELDS: ColorFieldMeta[] = [
  {
    key: 'marquee_bg',
    label: 'Fondo Cinta Móvil (Marquee)',
    cssVar: '--marquee-bg',
    hint: 'Franja superior deslizante de avisos',
  },
  {
    key: 'marquee_text',
    label: 'Texto Cinta Móvil (Marquee)',
    cssVar: '--marquee-text',
    hint: 'Texto y separadores de la franja superior',
  },
  {
    key: 'huincha_bg',
    label: 'Fondo Huincha de Visitas',
    cssVar: '--huincha-bg',
    hint: 'Banner de próximas visitas a terreno',
  },
  {
    key: 'huincha_text',
    label: 'Texto Huincha de Visitas',
    cssVar: '--huincha-text',
    hint: 'Mensajes y fecha dentro de la huincha',
  },
  {
    key: 'huincha_btn_bg',
    label: 'Fondo Botón de la Huincha',
    cssVar: '--huincha-btn-bg',
    hint: 'Botón principal para inscribirse a visita',
  },
  {
    key: 'huincha_btn_text',
    label: 'Texto Botón de la Huincha',
    cssVar: '--huincha-btn-text',
    hint: 'Color de texto del botón de inscripción',
  },
];

const WIDGET_FIELDS: ColorFieldMeta[] = [
  {
    key: 'chat_header_bg',
    label: 'Asistente Virtual (Cabecera y Botón)',
    cssVar: '--chat-header-bg',
    hint: 'Botón flotante derecho y cabecera del chat',
  },
  {
    key: 'visitas_btn_bg',
    label: 'Fondo Botón Flotante Visitas',
    cssVar: '--visitas-btn-bg',
    hint: 'Botón flotante izquierdo de visitas a terreno',
  },
  {
    key: 'visitas_btn_text',
    label: 'Texto Botón Flotante Visitas',
    cssVar: '--visitas-btn-text',
    hint: 'Texto e ícono del botón izquierdo de visitas',
  },
];

const ALL_THEME_KEYS: ThemeKey[] = [
  ...BRAND_FIELDS,
  ...PLANO_STATUS_FIELDS,
  ...MARQUEE_HUINCHA_FIELDS,
  ...WIDGET_FIELDS,
].map((f) => f.key);

function toHexInputs(theme: Required<BrandThemeConfig>): Record<ThemeKey, string> {
  return ALL_THEME_KEYS.reduce(
    (acc, key) => {
      acc[key] = theme[key].toUpperCase();
      return acc;
    },
    {} as Record<ThemeKey, string>
  );
}

function themesEqual(a: Required<BrandThemeConfig>, b: Required<BrandThemeConfig>): boolean {
  return ALL_THEME_KEYS.every((k) => a[k].toUpperCase() === b[k].toUpperCase());
}

interface ColorFieldProps {
  meta: ColorFieldMeta;
  colorValue: string;
  textValue: string;
  onPickerChange: (key: ThemeKey, value: string) => void;
  onTextChange: (key: ThemeKey, value: string) => void;
}

function ColorField({
  meta,
  colorValue,
  textValue,
  onPickerChange,
  onTextChange,
}: ColorFieldProps) {
  const inputId = `theme-hex-${meta.key}`;
  const pickerId = `theme-picker-${meta.key}`;
  const isInvalid = !isValidHexColor(textValue);

  return (
    <div className="rounded-xl border border-zinc-200 bg-white p-3.5 transition-colors hover:border-zinc-300">
      <div className="flex items-start justify-between gap-2 mb-2.5">
        <div className="min-w-0">
          <label
            htmlFor={inputId}
            className="block text-xs font-semibold text-zinc-900 leading-tight"
          >
            {meta.label}
          </label>
          <p className="text-[11px] text-zinc-500 mt-0.5 leading-snug">{meta.hint}</p>
        </div>
        <code className="shrink-0 rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-[10px] text-zinc-600">
          {meta.cssVar}
        </code>
      </div>

      <div className="flex items-center gap-2.5">
        <label
          htmlFor={pickerId}
          className="relative h-9 w-11 shrink-0 overflow-hidden rounded-lg border border-zinc-300 shadow-2xs cursor-pointer"
          style={{ backgroundColor: colorValue }}
          title={`Seleccionar color para ${meta.label}`}
        >
          <input
            id={pickerId}
            type="color"
            value={colorValue}
            onChange={(e) => onPickerChange(meta.key, e.target.value)}
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
            aria-label={`Selector de color para ${meta.label}`}
          />
        </label>

        <input
          id={inputId}
          type="text"
          value={textValue}
          onChange={(e) => onTextChange(meta.key, e.target.value)}
          spellCheck={false}
          maxLength={7}
          placeholder="#2D6A4F"
          className={`flex-1 rounded-lg border px-2.5 py-1.5 font-mono text-xs uppercase tracking-wider outline-none transition-colors ${
            isInvalid
              ? 'border-red-400 bg-red-50 text-red-700 focus:border-red-500'
              : 'border-zinc-300 bg-zinc-50 text-zinc-900 focus:border-zinc-500 focus:bg-white'
          }`}
          aria-invalid={isInvalid}
        />
      </div>

      {isInvalid && (
        <p className="mt-1.5 text-[11px] text-red-600">
          Usa formato hexadecimal válido (ej. #2D6A4F).
        </p>
      )}
    </div>
  );
}

interface ColoresTemaTabProps {
  config: ProjectConfig;
  onSaveConfig: (patch: Partial<ProjectConfig>) => Promise<void>;
}

export function ColoresTemaTab({ config, onSaveConfig }: ColoresTemaTabProps) {
  const savedTheme = useMemo(() => resolveBrandTheme(config), [config]);
  const savedThemeSignature = useMemo(
    () => `${config.id ?? 0}:${JSON.stringify(savedTheme)}`,
    [config.id, savedTheme]
  );

  const [draft, setDraft] = useState<Required<BrandThemeConfig>>(savedTheme);
  const [hexInputs, setHexInputs] = useState<Record<ThemeKey, string>>(() =>
    toHexInputs(savedTheme)
  );
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null);

  const latestSavedThemeRef = useRef<Required<BrandThemeConfig>>(savedTheme);
  useEffect(() => {
    latestSavedThemeRef.current = savedTheme;
  }, [savedTheme]);

  // Reset local draft when active project or saved theme changes
  useEffect(() => {
    setDraft(savedTheme);
    setHexInputs(toHexInputs(savedTheme));
    setSaveError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [savedThemeSignature]);

  // Apply instant live preview across the entire portal while editing
  useEffect(() => {
    applyBrandTheme(draft);
  }, [draft]);

  // Revert unsaved live preview if admin leaves this tab without saving
  useEffect(() => {
    return () => {
      applyBrandTheme(latestSavedThemeRef.current);
    };
  }, []);

  const invalidKeys = useMemo(
    () => ALL_THEME_KEYS.filter((k) => !isValidHexColor(hexInputs[k])),
    [hexInputs]
  );
  const hasInvalidHex = invalidKeys.length > 0;
  const isDirty = useMemo(() => !themesEqual(draft, savedTheme), [draft, savedTheme]);

  const handlePickerChange = (key: ThemeKey, raw: string) => {
    const normalized = raw.trim().toUpperCase();
    if (!isValidHexColor(normalized)) return;
    setDraft((prev) => ({ ...prev, [key]: normalized }));
    setHexInputs((prev) => ({ ...prev, [key]: normalized }));
    setSaveSuccess(null);
    setSaveError(null);
  };

  const handleTextChange = (key: ThemeKey, raw: string) => {
    const trimmed = raw.trim();
    const withHash = trimmed.length > 0 && !trimmed.startsWith('#') ? `#${trimmed}` : trimmed;
    const upper = withHash.toUpperCase();
    setHexInputs((prev) => ({ ...prev, [key]: upper }));
    if (isValidHexColor(upper)) {
      setDraft((prev) => ({ ...prev, [key]: upper }));
    }
    setSaveSuccess(null);
    setSaveError(null);
  };

  const applyThemeSnapshot = (theme: Required<BrandThemeConfig>) => {
    const normalized = normalizeBrandTheme(theme);
    setDraft(normalized);
    setHexInputs(toHexInputs(normalized));
    setSaveSuccess(null);
    setSaveError(null);
  };

  const handleSave = async () => {
    if (hasInvalidHex) {
      setSaveError('Corrige los códigos hexadecimales inválidos antes de guardar.');
      return;
    }
    setSaving(true);
    setSaveError(null);
    setSaveSuccess(null);
    try {
      const normalized = normalizeBrandTheme(draft);
      await onSaveConfig({
        brand_color: normalized.brand_primary,
        config_json: {
          ...(config.config_json || {}),
          tema: normalized,
        },
      });
      latestSavedThemeRef.current = normalized;
      setSaveSuccess('Colores guardados en D1 y aplicados al portal.');
    } catch (err) {
      setSaveError(
        err instanceof Error ? err.message : 'No se pudieron guardar los colores del tema.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Encabezado y acciones */}
      <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-2xs flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-white"
              style={{ backgroundColor: draft.brand_primary }}
            >
              <Palette className="h-4 w-4" aria-hidden="true" />
            </span>
            <h2 className="font-display text-lg font-bold text-zinc-900">
              Colores y Tema en Vivo
            </h2>
            {isDirty && (
              <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                Vista previa sin guardar
              </span>
            )}
          </div>
          <p className="text-xs text-zinc-600 max-w-2xl">
            Personaliza la identidad visual del portal, la cinta deslizante, la huincha de visitas
            y los widgets flotantes. Cada cambio se previsualiza al instante antes de guardarse en
            D1.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => applyThemeSnapshot(DEFAULT_BRAND_THEME)}
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 disabled:opacity-50 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Restaurar por defecto
          </button>

          {isDirty && (
            <button
              type="button"
              onClick={() => applyThemeSnapshot(savedTheme)}
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 disabled:opacity-50 cursor-pointer"
            >
              <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
              Descartar cambios
            </button>
          )}

          <button
            type="button"
            onClick={handleSave}
            disabled={saving || hasInvalidHex}
            className="inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold text-white shadow-xs transition-opacity hover:opacity-95 disabled:opacity-50 cursor-pointer"
            style={{ backgroundColor: draft.brand_primary }}
          >
            <Save className="h-3.5 w-3.5" aria-hidden="true" />
            {saving ? 'Guardando...' : 'Guardar Colores en D1'}
          </button>
        </div>
      </div>

      {saveError && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700"
        >
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{saveError}</span>
        </div>
      )}

      {saveSuccess && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800"
        >
          <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{saveSuccess}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12 items-start">
        {/* Columna izquierda: controles en 3 bloques */}
        <div className="space-y-6 xl:col-span-7">
          {/* Bloque A: Identidad de Marca y Fondos */}
          <section className="rounded-2xl border border-zinc-200 bg-zinc-50/70 p-5 space-y-4">
            <div className="flex flex-col gap-1">
              <h3 className="text-sm font-bold text-zinc-900">
                Bloque A: Identidad de Marca y Fondos
              </h3>
              <p className="text-xs text-zinc-600">
                Aplica una paleta completa en 1 clic o ajusta cada variable de marca y estado del
                plano.
              </p>
            </div>

            {/* 4 Paletas predefinidas */}
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {THEME_PRESETS.map((preset) => {
                const isActive = themesEqual(draft, preset.theme);
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => applyThemeSnapshot(preset.theme)}
                    className={`flex items-center justify-between gap-3 rounded-xl border p-3 text-left transition-all cursor-pointer ${
                      isActive
                        ? 'border-zinc-900 bg-white shadow-xs ring-1 ring-zinc-900/10'
                        : 'border-zinc-200 bg-white hover:border-zinc-300'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-bold text-zinc-900 truncate">
                          {preset.nombre}
                        </span>
                        {isActive && (
                          <Check
                            className="h-3.5 w-3.5 shrink-0 text-emerald-600"
                            aria-hidden="true"
                          />
                        )}
                      </div>
                      <p className="text-[11px] text-zinc-500 mt-0.5 line-clamp-1">
                        {preset.descripcion}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0" aria-hidden="true">
                      <span
                        className="h-5 w-5 rounded-full border border-black/10"
                        style={{ backgroundColor: preset.theme.brand_primary }}
                      />
                      <span
                        className="h-5 w-5 rounded-full border border-black/10"
                        style={{ backgroundColor: preset.theme.brand_accent }}
                      />
                      <span
                        className="h-5 w-5 rounded-full border border-black/10"
                        style={{ backgroundColor: preset.theme.marquee_bg }}
                      />
                      <span
                        className="h-5 w-5 rounded-full border border-black/10"
                        style={{ backgroundColor: preset.theme.huincha_btn_bg }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {BRAND_FIELDS.map((meta) => (
                <ColorField
                  key={meta.key}
                  meta={meta}
                  colorValue={draft[meta.key]}
                  textValue={hexInputs[meta.key]}
                  onPickerChange={handlePickerChange}
                  onTextChange={handleTextChange}
                />
              ))}
            </div>

            <div className="pt-2 border-t border-zinc-200/80 space-y-2.5">
              <p className="text-xs font-semibold text-zinc-700">
                Colores de estado del plano (opcional)
              </p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                {PLANO_STATUS_FIELDS.map((meta) => (
                  <ColorField
                    key={meta.key}
                    meta={meta}
                    colorValue={draft[meta.key]}
                    textValue={hexInputs[meta.key]}
                    onPickerChange={handlePickerChange}
                    onTextChange={handleTextChange}
                  />
                ))}
              </div>
            </div>
          </section>

          {/* Bloque B: Cinta Deslizante (Marquee) y Huincha de Visitas */}
          <section className="rounded-2xl border border-zinc-200 bg-zinc-50/70 p-5 space-y-4">
            <div className="flex flex-col gap-1">
              <h3 className="text-sm font-bold text-zinc-900">
                Bloque B: Cinta Deslizante (Marquee) y Huincha de Visitas
              </h3>
              <p className="text-xs text-zinc-600">
                Controla el contraste de las dos franjas superiores del portal y el botón de
                inscripción a terreno.
              </p>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {MARQUEE_HUINCHA_FIELDS.map((meta) => (
                <ColorField
                  key={meta.key}
                  meta={meta}
                  colorValue={draft[meta.key]}
                  textValue={hexInputs[meta.key]}
                  onPickerChange={handlePickerChange}
                  onTextChange={handleTextChange}
                />
              ))}
            </div>
          </section>

          {/* Bloque C: Botones Flotantes */}
          <section className="rounded-2xl border border-zinc-200 bg-zinc-50/70 p-5 space-y-4">
            <div className="flex flex-col gap-1">
              <h3 className="text-sm font-bold text-zinc-900">
                Bloque C: Botones Flotantes
              </h3>
              <p className="text-xs text-zinc-600">
                Personaliza el botón izquierdo de Visitas a Terreno y la cabecera/botón derecho del
                Asistente Virtual.
              </p>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {WIDGET_FIELDS.map((meta) => (
                <ColorField
                  key={meta.key}
                  meta={meta}
                  colorValue={draft[meta.key]}
                  textValue={hexInputs[meta.key]}
                  onPickerChange={handlePickerChange}
                  onTextChange={handleTextChange}
                />
              ))}
            </div>
          </section>
        </div>

        {/* Columna derecha: Vista Previa en Vivo */}
        <aside className="xl:col-span-5 xl:sticky xl:top-6">
          <div className="rounded-2xl border border-zinc-200 bg-white shadow-sm overflow-hidden">
            <div className="flex items-center justify-between border-b border-zinc-200 px-4 py-3 bg-zinc-50">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-zinc-700" aria-hidden="true" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-800">
                  Vista Previa en Vivo
                </h3>
              </div>
              <span className="text-[11px] font-medium text-zinc-500">
                Antes de guardar en D1
              </span>
            </div>

            {/* Simulación de Marquee */}
            <div
              className="px-3 py-1.5 text-[10px] font-semibold tracking-wider uppercase flex items-center justify-between gap-2 overflow-hidden"
              style={{
                backgroundColor: draft.marquee_bg,
                color: draft.marquee_text,
              }}
            >
              <span className="truncate">
                Parcelas 5.000 m² y 1 ha en Alto Ramírez
              </span>
              <span aria-hidden="true">•</span>
              <span className="truncate hidden sm:inline">Rol propio</span>
            </div>

            {/* Simulación de Huincha de Visitas */}
            <div
              className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2"
              style={{
                backgroundColor: draft.huincha_bg,
                color: draft.huincha_text,
              }}
            >
              <div className="flex items-center gap-2 min-w-0">
                <CalendarDays className="h-4 w-4 shrink-0" aria-hidden="true" />
                <div className="text-[11px] leading-tight truncate">
                  <span className="font-bold">Próxima Visita a Terreno</span>
                  <span className="opacity-85 ml-1.5">Cupos limitados</span>
                </div>
              </div>
              <span
                className="shrink-0 rounded-full px-3 py-1 text-[10px] font-bold shadow-xs"
                style={{
                  backgroundColor: draft.huincha_btn_bg,
                  color: draft.huincha_btn_text,
                }}
              >
                Inscribirme
              </span>
            </div>

            {/* Simulación de Fondo General + Tarjeta + Estados + Widgets */}
            <div
              className="p-4 space-y-4 transition-colors"
              style={{
                backgroundColor: draft.brand_bg,
                color: draft.brand_text,
              }}
            >
              {/* Tarjeta principal */}
              <div
                className="rounded-xl border border-black/10 p-4 shadow-xs space-y-3"
                style={{
                  backgroundColor: draft.brand_surface,
                  color: draft.brand_text,
                }}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider opacity-65">
                      {config.brand_name || 'Parcelación'}
                    </p>
                    <h4 className="text-sm font-bold leading-snug">
                      Secano Costero · Alto Ramírez
                    </h4>
                  </div>
                  <span
                    className="rounded-md px-2 py-0.5 text-[10px] font-bold text-white"
                    style={{ backgroundColor: draft.brand_accent }}
                  >
                    Destacado
                  </span>
                </div>

                <p className="text-[11px] opacity-80 leading-relaxed">
                  Vista ilustrativa de contraste entre el fondo general, la superficie de las
                  tarjetas y los botones principales.
                </p>

                {/* Estados del plano */}
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-black/10 bg-white/80 px-2 py-0.5 text-[10px] font-semibold text-zinc-800">
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: draft.color_disponible }}
                    />
                    Disponible
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-black/10 bg-white/80 px-2 py-0.5 text-[10px] font-semibold text-zinc-800">
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: draft.color_reservada }}
                    />
                    Reservado
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-black/10 bg-white/80 px-2 py-0.5 text-[10px] font-semibold text-zinc-800">
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: draft.color_vendida }}
                    />
                    Vendido
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <span
                    className="rounded-lg px-3 py-1.5 text-[11px] font-semibold text-white"
                    style={{ backgroundColor: draft.brand_primary }}
                  >
                    Explorar Plano
                  </span>
                  <span
                    className="rounded-lg border px-3 py-1.5 text-[11px] font-semibold"
                    style={{
                      borderColor: draft.brand_accent,
                      color: draft.brand_accent,
                    }}
                  >
                    Ver Valores
                  </span>
                </div>
              </div>

              {/* Simulación de Widgets Flotantes */}
              <div className="space-y-2.5 pt-1">
                <p className="text-[10px] font-bold uppercase tracking-wider opacity-60">
                  Widgets Flotantes
                </p>

                {/* Mini ventana de cabecera del chat */}
                <div className="ml-auto w-full max-w-[240px] overflow-hidden rounded-xl border border-black/10 bg-white shadow-sm">
                  <div
                    className="px-3 py-2 text-white flex items-center justify-between"
                    style={{ backgroundColor: draft.chat_header_bg }}
                  >
                    <div className="flex items-center gap-1.5">
                      <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      <span className="text-[11px] font-bold">Asistente Virtual</span>
                    </div>
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-300" />
                  </div>
                  <div className="px-3 py-2 text-[10px] text-zinc-700">
                    ¿Qué parcelas de 5.000 m² quedan disponibles?
                  </div>
                </div>

                {/* Fila de botones flotantes izquierdo y derecho */}
                <div className="flex items-center justify-between gap-2 pt-1">
                  <span
                    className="inline-flex items-center gap-1.5 rounded-full border border-black/10 px-3 py-1.5 text-[11px] font-bold shadow-sm"
                    style={{
                      backgroundColor: draft.visitas_btn_bg,
                      color: draft.visitas_btn_text,
                    }}
                  >
                    <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
                    Visitas a Terreno
                  </span>

                  <span
                    className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[11px] font-bold text-white shadow-sm"
                    style={{ backgroundColor: draft.chat_header_bg }}
                  >
                    <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                    Asistente
                  </span>
                </div>
              </div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
