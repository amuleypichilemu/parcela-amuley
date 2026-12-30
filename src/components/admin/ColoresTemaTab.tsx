import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CalendarDays,
  Check,
  Image as ImageIcon,
  MessageCircle,
  Palette,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
  Type,
  Undo2,
  X,
} from 'lucide-react';
import type { BrandThemeConfig, ProjectConfig } from '../../types/parcela';
import {
  applyBrandTheme,
  DEFAULT_BRAND_THEME,
  isValidHexColor,
  normalizeBrandTheme,
  resolveBrandTheme,
  toFallbackPresetThemes,
  type SavedThemeItem,
} from '../../utils/theme';

type ThemeKey = keyof Required<BrandThemeConfig>;

interface ColorFieldMeta {
  key: ThemeKey;
  label: string;
  cssVar: string;
  hint: string;
}

const BRAND_CORE_FIELDS: ColorFieldMeta[] = [
  {
    key: 'brand_primary',
    label: 'Color Primario',
    cssVar: '--brand-primary',
    hint: 'Botones principales, insignia/círculo del logo y énfasis',
  },
  {
    key: 'brand_accent',
    label: 'Color Secundario / Acento',
    cssVar: '--brand-accent',
    hint: 'Etiquetas destacadas, numeración e iconos de acento',
  },
  {
    key: 'brand_bg',
    label: 'Fondo General del Sitio',
    cssVar: '--brand-bg',
    hint: 'Superficie base detrás de todas las secciones',
  },
  {
    key: 'header_bg',
    label: 'Fondo Barra Superior',
    cssVar: '--header-bg',
    hint: 'Color de fondo de la barra de navegación flotante',
  },
  {
    key: 'brand_surface',
    label: 'Fondo de Tarjetas',
    cssVar: '--brand-surface',
    hint: 'Tarjetas de datos, tabla, respaldo y formularios',
  },
  {
    key: 'brand_text',
    label: 'Texto Principal',
    cssVar: '--brand-text',
    hint: 'Titulares y lectura general sobre fondos y tarjetas',
  },
  {
    key: 'brand_btn_text',
    label: 'Texto dentro de Botones',
    cssVar: '--brand-btn-text',
    hint: 'Contraste de texto en botones primarios, logo y asistente',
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
    label: 'Fondo Cinta Superior (Marquee)',
    cssVar: '--marquee-bg',
    hint: 'Franja superior deslizante de anuncios',
  },
  {
    key: 'marquee_text',
    label: 'Texto Cinta Superior (Marquee)',
    cssVar: '--marquee-text',
    hint: 'Color del texto y separadores del marquee',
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
    hint: 'Color de letra del botón de inscripción',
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
  ...BRAND_CORE_FIELDS,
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

function isSafePreviewUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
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
  authToken?: string | null;
  onSaveConfig: (patch: Partial<ProjectConfig>) => Promise<void>;
}

export function ColoresTemaTab({ config, authToken, onSaveConfig }: ColoresTemaTabProps) {
  const savedTheme = useMemo(() => resolveBrandTheme(config), [config]);
  const savedHeroImg = (config.hero_image_url || '').trim();
  const savedMarqueeCopy = (config.marquee_text || '').trim();
  const savedSignature = useMemo(
    () => `${config.id ?? 0}:${JSON.stringify(savedTheme)}:${savedHeroImg}:${savedMarqueeCopy}`,
    [config.id, savedTheme, savedHeroImg, savedMarqueeCopy]
  );

  const [draft, setDraft] = useState<Required<BrandThemeConfig>>(savedTheme);
  const [hexInputs, setHexInputs] = useState<Record<ThemeKey, string>>(() =>
    toHexInputs(savedTheme)
  );
  const [draftHeroImg, setDraftHeroImg] = useState(savedHeroImg);
  const [draftMarqueeCopy, setDraftMarqueeCopy] = useState(savedMarqueeCopy);
  const [previewImgError, setPreviewImgError] = useState(false);

  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null);

  // Temas desde D1 (predefinidos y personalizados)
  const [temas, setTemas] = useState<SavedThemeItem[]>(() => toFallbackPresetThemes());
  const [loadingTemas, setLoadingTemas] = useState(false);
  const [temasError, setTemasError] = useState<string | null>(null);
  const [selectedTemaId, setSelectedTemaId] = useState<string>('');

  // Modal unificado: crear tema nuevo o editar tema personalizado existente
  const [temaModalMode, setTemaModalMode] = useState<'create' | 'edit' | null>(null);
  const [editingTemaId, setEditingTemaId] = useState<string | null>(null);
  const [modalNombre, setModalNombre] = useState('');
  const [modalDescripcion, setModalDescripcion] = useState('');
  const [submittingModal, setSubmittingModal] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  // Modal de confirmación para eliminar tema personalizado
  const [temaToDelete, setTemaToDelete] = useState<SavedThemeItem | null>(null);
  const [deletingTema, setDeletingTema] = useState(false);

  const latestSavedThemeRef = useRef<Required<BrandThemeConfig>>(savedTheme);
  useEffect(() => {
    latestSavedThemeRef.current = savedTheme;
  }, [savedTheme]);

  useEffect(() => {
    setDraft(savedTheme);
    setHexInputs(toHexInputs(savedTheme));
    setDraftHeroImg(savedHeroImg);
    setDraftMarqueeCopy(savedMarqueeCopy);
    setPreviewImgError(false);
    setSaveError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [savedSignature]);

  // Aplicar vista previa en vivo en todo el portal mientras se edita
  useEffect(() => {
    applyBrandTheme(draft);
  }, [draft]);

  // Revertir vista previa no guardada al salir de la pestaña
  useEffect(() => {
    return () => {
      applyBrandTheme(latestSavedThemeRef.current);
    };
  }, []);

  const loadTemasFromApi = useCallback(
    async (preferredSelectedId?: string) => {
      if (!authToken) {
        setTemas(toFallbackPresetThemes());
        return [] as SavedThemeItem[];
      }
      setLoadingTemas(true);
      setTemasError(null);
      try {
        const res = await fetch('/api/admin/temas', {
          headers: { Authorization: `Bearer ${authToken}` },
          cache: 'no-store',
        });
        const data = (await res.json()) as {
          ok?: boolean;
          temas?: SavedThemeItem[];
          error?: string;
        };
        if (!res.ok || !Array.isArray(data.temas)) {
          throw new Error(data.error || 'No se pudieron cargar los temas guardados.');
        }
        setTemas(data.temas);
        if (preferredSelectedId) {
          setSelectedTemaId(preferredSelectedId);
        } else {
          setSelectedTemaId((prev) => {
            if (prev && data.temas!.some((t) => t.id === prev)) return prev;
            const match = data.temas!.find((t) =>
              themesEqual(normalizeBrandTheme(t.config), savedTheme)
            );
            return match ? match.id : '';
          });
        }
        return data.temas;
      } catch (err) {
        setTemasError(
          err instanceof Error
            ? err.message
            : 'No se pudieron cargar los temas desde D1. Mostrando paletas base.'
        );
        return [] as SavedThemeItem[];
      } finally {
        setLoadingTemas(false);
      }
    },
    [authToken, savedTheme]
  );

  useEffect(() => {
    void loadTemasFromApi();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authToken]);

  const presetTemas = useMemo(() => temas.filter((t) => !t.es_personalizado), [temas]);
  const customTemas = useMemo(() => temas.filter((t) => t.es_personalizado), [temas]);
  const selectedTemaObj = useMemo(
    () => temas.find((t) => t.id === selectedTemaId) || null,
    [temas, selectedTemaId]
  );

  const invalidKeys = useMemo(
    () => ALL_THEME_KEYS.filter((k) => !isValidHexColor(hexInputs[k])),
    [hexInputs]
  );
  const hasInvalidHex = invalidKeys.length > 0;
  const isDirty = useMemo(
    () =>
      !themesEqual(draft, savedTheme) ||
      draftHeroImg.trim() !== savedHeroImg ||
      draftMarqueeCopy.trim() !== savedMarqueeCopy,
    [draft, savedTheme, draftHeroImg, savedHeroImg, draftMarqueeCopy, savedMarqueeCopy]
  );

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

  const applyThemeSnapshot = (
    theme: Required<BrandThemeConfig>,
    temaId?: string,
    extras?: { imagen_fondo_url?: string; texto_marquee?: string }
  ) => {
    const normalized = normalizeBrandTheme(theme);
    setDraft(normalized);
    setHexInputs(toHexInputs(normalized));
    if (temaId !== undefined) {
      setSelectedTemaId(temaId);
    }
    if (extras?.imagen_fondo_url !== undefined) {
      setDraftHeroImg(extras.imagen_fondo_url);
      setPreviewImgError(false);
    }
    if (extras?.texto_marquee !== undefined) {
      setDraftMarqueeCopy(extras.texto_marquee);
    }
    setSaveSuccess(null);
    setSaveError(null);
  };

  const handleSelectTemaById = (temaId: string) => {
    setSelectedTemaId(temaId);
    const found = temas.find((t) => t.id === temaId);
    if (found) {
      applyThemeSnapshot(normalizeBrandTheme(found.config), found.id, {
        imagen_fondo_url: found.config.imagen_fondo_url ?? savedHeroImg,
        texto_marquee: found.config.texto_marquee ?? savedMarqueeCopy,
      });
    }
  };

  const buildCurrentThemePayload = () => {
    const normalized = normalizeBrandTheme(draft);
    const payload: Record<string, string> = { ...normalized };
    if (isSafePreviewUrl(draftHeroImg)) {
      payload.imagen_fondo_url = draftHeroImg.trim();
    }
    if (draftMarqueeCopy.trim()) {
      payload.texto_marquee = draftMarqueeCopy.trim().slice(0, 240);
    }
    return payload;
  };

  const handleOpenCreateModal = () => {
    if (hasInvalidHex) {
      setSaveError('Corrige los códigos hexadecimales inválidos antes de crear un tema nuevo.');
      return;
    }
    setTemaModalMode('create');
    setEditingTemaId(null);
    setModalNombre('');
    setModalDescripcion('');
    setModalError(null);
  };

  const handleOpenEditModal = (tema: SavedThemeItem) => {
    if (!tema.es_personalizado) return;
    if (hasInvalidHex) {
      setSaveError('Corrige los códigos hexadecimales inválidos antes de editar el tema.');
      return;
    }
    // Cargar sus valores si aún no estaba seleccionado
    if (selectedTemaId !== tema.id) {
      applyThemeSnapshot(normalizeBrandTheme(tema.config), tema.id, {
        imagen_fondo_url: tema.config.imagen_fondo_url ?? savedHeroImg,
        texto_marquee: tema.config.texto_marquee ?? savedMarqueeCopy,
      });
    }
    setTemaModalMode('edit');
    setEditingTemaId(tema.id);
    setModalNombre(tema.nombre);
    setModalDescripcion(tema.descripcion || '');
    setModalError(null);
  };

  const handleSubmitTemaModal = async (e: React.FormEvent) => {
    e.preventDefault();
    const nombre = modalNombre.trim();
    if (nombre.length < 2) {
      setModalError('Ingresa un nombre descriptivo de al menos 2 caracteres.');
      return;
    }
    if (!authToken) {
      setModalError('Sesión administrativa requerida para gestionar temas en D1.');
      return;
    }

    setSubmittingModal(true);
    setModalError(null);
    setSaveError(null);
    setSaveSuccess(null);

    try {
      const isEdit = temaModalMode === 'edit' && Boolean(editingTemaId);
      const res = await fetch('/api/admin/temas', {
        method: isEdit ? 'PUT' : 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          ...(isEdit ? { id: editingTemaId } : {}),
          nombre,
          descripcion: modalDescripcion.trim(),
          config: buildCurrentThemePayload(),
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        tema?: SavedThemeItem;
        error?: string;
      };
      if (!res.ok || !data.tema) {
        throw new Error(
          data.error ||
            (isEdit
              ? 'No se pudo actualizar el tema personalizado en D1.'
              : 'No se pudo guardar el nuevo tema en D1.')
        );
      }

      const savedRecord = data.tema;
      await loadTemasFromApi(savedRecord.id);
      setTemas((prev) => {
        const exists = prev.some((t) => t.id === savedRecord.id);
        return exists
          ? prev.map((t) => (t.id === savedRecord.id ? savedRecord : t))
          : [...prev, savedRecord];
      });
      setSelectedTemaId(savedRecord.id);
      setTemaModalMode(null);
      setEditingTemaId(null);
      setSaveSuccess(
        isEdit
          ? `Tema personalizado "${savedRecord.nombre}" actualizado en D1.`
          : `Tema "${savedRecord.nombre}" creado en D1 y seleccionado.`
      );
    } catch (err) {
      setModalError(
        err instanceof Error ? err.message : 'Error al guardar el tema personalizado en D1.'
      );
    } finally {
      setSubmittingModal(false);
    }
  };

  const handleConfirmDeleteTema = async () => {
    if (!temaToDelete || !temaToDelete.es_personalizado) return;
    if (!authToken) {
      setSaveError('Sesión administrativa requerida para eliminar temas.');
      setTemaToDelete(null);
      return;
    }

    setDeletingTema(true);
    setSaveError(null);
    setSaveSuccess(null);

    try {
      const res = await fetch(`/api/admin/temas?id=${encodeURIComponent(temaToDelete.id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'No se pudo eliminar el tema personalizado.');
      }

      const deletedName = temaToDelete.nombre;
      const deletedId = temaToDelete.id;
      setTemaToDelete(null);
      const updated = await loadTemasFromApi();
      setTemas((prev) =>
        updated.length > 0 ? updated : prev.filter((t) => t.id !== deletedId)
      );
      if (selectedTemaId === deletedId) {
        setSelectedTemaId('');
      }
      setSaveSuccess(`Tema personalizado "${deletedName}" eliminado de D1.`);
    } catch (err) {
      setSaveError(
        err instanceof Error ? err.message : 'Error al eliminar el tema personalizado.'
      );
      setTemaToDelete(null);
    } finally {
      setDeletingTema(false);
    }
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
      const patch: Partial<ProjectConfig> = {
        brand_color: normalized.brand_primary,
        theme_colors_json: normalized,
        config_json: {
          ...(config.config_json || {}),
          tema: normalized,
        },
      };
      if (draftHeroImg.trim() && isSafePreviewUrl(draftHeroImg)) {
        patch.hero_image_url = draftHeroImg.trim();
      }
      if (draftMarqueeCopy.trim()) {
        patch.marquee_text = draftMarqueeCopy.trim().slice(0, 240);
      }

      await onSaveConfig(patch);
      latestSavedThemeRef.current = normalized;
      setSaveSuccess('Tema, colores y textos activos guardados en D1 y aplicados al portal.');
    } catch (err) {
      setSaveError(
        err instanceof Error ? err.message : 'No se pudieron guardar los colores del tema.'
      );
    } finally {
      setSaving(false);
    }
  };

  const effectivePreviewHeroImg = isSafePreviewUrl(draftHeroImg) && !previewImgError
    ? draftHeroImg.trim()
    : '';
  const effectivePreviewMarquee =
    draftMarqueeCopy.trim() ||
    config.marquee_text?.trim() ||
    'Preventa Exclusiva · Parcelas desde 5.000 m² · Rol Propio';

  return (
    <div className="space-y-6">
      {/* Encabezado y acciones */}
      <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-2xs flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg"
              style={{
                backgroundColor: draft.brand_primary,
                color: draft.brand_btn_text,
              }}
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
            Controla todas las variables CSS del portal, textos del anuncio, imagen de fondo y
            temas guardados en Cloudflare D1. Cualquier cambio se refleja al instante en la Vista
            Previa en Vivo.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              applyThemeSnapshot(DEFAULT_BRAND_THEME, '', {
                imagen_fondo_url: savedHeroImg,
                texto_marquee: savedMarqueeCopy,
              })
            }
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 disabled:opacity-50 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Restaurar
          </button>

          {isDirty && (
            <button
              type="button"
              onClick={() =>
                applyThemeSnapshot(savedTheme, undefined, {
                  imagen_fondo_url: savedHeroImg,
                  texto_marquee: savedMarqueeCopy,
                })
              }
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 disabled:opacity-50 cursor-pointer"
            >
              <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
              Descartar
            </button>
          )}

          <button
            type="button"
            onClick={handleOpenCreateModal}
            disabled={saving || hasInvalidHex}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-900 bg-white px-3.5 py-2 text-xs font-semibold text-zinc-900 hover:bg-zinc-100 disabled:opacity-50 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Guardar como tema nuevo
          </button>

          <button
            type="button"
            onClick={handleSave}
            disabled={saving || hasInvalidHex}
            className="inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold shadow-xs transition-opacity hover:opacity-95 disabled:opacity-50 cursor-pointer"
            style={{
              backgroundColor: draft.brand_primary,
              color: draft.brand_btn_text,
            }}
          >
            <Save className="h-3.5 w-3.5" aria-hidden="true" />
            {saving ? 'Guardando...' : 'Aplicar al Portal en D1'}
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
        {/* Columna izquierda: editor de temas y controles */}
        <div className="space-y-6 xl:col-span-7">
          {/* Bloque A: Selector de Temas en D1 + Paleta Principal */}
          <section className="rounded-2xl border border-zinc-200 bg-zinc-50/70 p-5 space-y-4">
            <div className="flex flex-col gap-1">
              <h3 className="text-sm font-bold text-zinc-900">
                Bloque A: Temas Guardados, Marca, Fondos y Textos
              </h3>
              <p className="text-xs text-zinc-600">
                Elige un tema predefinido o personalizado desde D1. Los temas base están protegidos;
                los personalizados se pueden editar o eliminar.
              </p>
            </div>

            {/* Selector rápido sincronizado */}
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between rounded-xl border border-zinc-200 bg-white p-3">
              <div className="flex-1 min-w-0 flex flex-col gap-1">
                <label
                  htmlFor="tema-selector-d1"
                  className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500"
                >
                  Tema activo ({temas.length} disponibles en D1)
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    id="tema-selector-d1"
                    value={selectedTemaId}
                    onChange={(e) => handleSelectTemaById(e.target.value)}
                    disabled={loadingTemas}
                    className="w-full sm:max-w-xs rounded-lg border border-zinc-300 bg-zinc-50 px-2.5 py-1.5 text-xs font-medium text-zinc-900 outline-none focus:border-zinc-500 focus:bg-white"
                  >
                    <option value="">— Personalización libre —</option>
                    {presetTemas.length > 0 && (
                      <optgroup label="Temas predefinidos (base protegidos)">
                        {presetTemas.map((tema) => (
                          <option key={tema.id} value={tema.id}>
                            {tema.nombre}
                          </option>
                        ))}
                      </optgroup>
                    )}
                    {customTemas.length > 0 && (
                      <optgroup label="Temas personalizados">
                        {customTemas.map((tema) => (
                          <option key={tema.id} value={tema.id}>
                            {tema.nombre}
                          </option>
                        ))}
                      </optgroup>
                    )}
                  </select>

                  {selectedTemaObj?.es_personalizado && (
                    <div className="inline-flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleOpenEditModal(selectedTemaObj)}
                        className="inline-flex items-center gap-1 rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-zinc-800 hover:bg-zinc-100 cursor-pointer"
                        title={`Editar tema "${selectedTemaObj.nombre}"`}
                      >
                        <Pencil className="h-3 w-3" aria-hidden="true" />
                        Editar
                      </button>
                      <button
                        type="button"
                        onClick={() => setTemaToDelete(selectedTemaObj)}
                        className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-[11px] font-semibold text-red-700 hover:bg-red-100 cursor-pointer"
                        title={`Eliminar tema "${selectedTemaObj.nombre}"`}
                      >
                        <Trash2 className="h-3 w-3" aria-hidden="true" />
                        Eliminar
                      </button>
                    </div>
                  )}
                </div>
              </div>
              {loadingTemas && (
                <span className="text-[11px] text-zinc-500 shrink-0">Actualizando D1...</span>
              )}
            </div>

            {temasError && (
              <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-800">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{temasError}</span>
              </div>
            )}

            {/* Tarjetas visuales de temas */}
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {temas.map((tema) => {
                const normalizedConfig = normalizeBrandTheme(tema.config);
                const isSelected = selectedTemaId === tema.id;
                const isExactMatch = themesEqual(draft, normalizedConfig);
                const isActive = isSelected || (!selectedTemaId && isExactMatch);

                return (
                  <div
                    key={tema.id}
                    className={`flex items-center justify-between gap-2 rounded-xl border p-3 transition-all ${
                      isActive
                        ? 'border-zinc-900 bg-white shadow-xs ring-1 ring-zinc-900/10'
                        : 'border-zinc-200 bg-white hover:border-zinc-300'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() =>
                        applyThemeSnapshot(normalizedConfig, tema.id, {
                          imagen_fondo_url: tema.config.imagen_fondo_url ?? savedHeroImg,
                          texto_marquee: tema.config.texto_marquee ?? savedMarqueeCopy,
                        })
                      }
                      className="flex flex-1 min-w-0 items-center justify-between gap-2.5 text-left cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-bold text-zinc-900 truncate">
                            {tema.nombre}
                          </span>
                          <span
                            className={`rounded px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide ${
                              tema.es_personalizado
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-zinc-100 text-zinc-600'
                            }`}
                          >
                            {tema.es_personalizado ? 'Personalizado' : 'Base'}
                          </span>
                          {isActive && (
                            <Check
                              className="h-3.5 w-3.5 shrink-0 text-emerald-600"
                              aria-hidden="true"
                            />
                          )}
                        </div>
                        <p className="text-[11px] text-zinc-500 mt-0.5 line-clamp-1">
                          {tema.descripcion || 'Tema personalizado guardado en D1'}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0" aria-hidden="true">
                        <span
                          className="h-4.5 w-4.5 rounded-full border border-black/10"
                          style={{ backgroundColor: normalizedConfig.brand_primary }}
                        />
                        <span
                          className="h-4.5 w-4.5 rounded-full border border-black/10"
                          style={{ backgroundColor: normalizedConfig.brand_accent }}
                        />
                        <span
                          className="h-4.5 w-4.5 rounded-full border border-black/10"
                          style={{ backgroundColor: normalizedConfig.marquee_bg }}
                        />
                      </div>
                    </button>

                    {tema.es_personalizado && (
                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleOpenEditModal(tema);
                          }}
                          aria-label={`Editar tema ${tema.nombre}`}
                          title={`Editar tema "${tema.nombre}"`}
                          className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-800 transition-colors cursor-pointer"
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setTemaToDelete(tema);
                          }}
                          aria-label={`Eliminar tema ${tema.nombre}`}
                          title={`Eliminar tema "${tema.nombre}"`}
                          className="rounded-lg p-1.5 text-zinc-400 hover:bg-red-50 hover:text-red-600 transition-colors cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Selectores principales */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {BRAND_CORE_FIELDS.map((meta) => (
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

            {/* Imagen de fondo y texto del anuncio para vista previa en vivo */}
            <div className="pt-3 border-t border-zinc-200/80 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-zinc-200 bg-white p-3.5 space-y-1.5">
                <label
                  htmlFor="tema-texto-marquee"
                  className="flex items-center gap-1.5 text-xs font-semibold text-zinc-900"
                >
                  <Type className="h-3.5 w-3.5 text-zinc-500" aria-hidden="true" />
                  Texto Cinta Superior (Marquee)
                </label>
                <input
                  id="tema-texto-marquee"
                  type="text"
                  value={draftMarqueeCopy}
                  onChange={(e) => {
                    setDraftMarqueeCopy(e.target.value);
                    setSaveSuccess(null);
                  }}
                  maxLength={240}
                  placeholder="Preventa Exclusiva · Parcelas desde 5.000 m²"
                  className="w-full rounded-lg border border-zinc-300 bg-zinc-50 px-2.5 py-1.5 text-xs text-zinc-900 outline-none focus:border-zinc-500 focus:bg-white"
                />
              </div>

              <div className="rounded-xl border border-zinc-200 bg-white p-3.5 space-y-1.5">
                <label
                  htmlFor="tema-imagen-hero"
                  className="flex items-center gap-1.5 text-xs font-semibold text-zinc-900"
                >
                  <ImageIcon className="h-3.5 w-3.5 text-zinc-500" aria-hidden="true" />
                  Imagen de Fondo (Portada / Hero)
                </label>
                <input
                  id="tema-imagen-hero"
                  type="text"
                  value={draftHeroImg}
                  onChange={(e) => {
                    setDraftHeroImg(e.target.value);
                    setPreviewImgError(false);
                    setSaveSuccess(null);
                  }}
                  maxLength={500}
                  placeholder="https://... o /src/assets/..."
                  className="w-full rounded-lg border border-zinc-300 bg-zinc-50 px-2.5 py-1.5 text-xs text-zinc-900 outline-none focus:border-zinc-500 focus:bg-white"
                />
              </div>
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

          {/* Bloque B: Cinta Superior (Marquee) y Huincha de Visitas */}
          <section className="rounded-2xl border border-zinc-200 bg-zinc-50/70 p-5 space-y-4">
            <div className="flex flex-col gap-1">
              <h3 className="text-sm font-bold text-zinc-900">
                Bloque B: Cinta Deslizante (Marquee) y Huincha de Visitas
              </h3>
              <p className="text-xs text-zinc-600">
                Ajusta el contraste de las dos franjas superiores del portal y el botón de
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

        {/* Columna derecha: Vista Previa en Vivo completa */}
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
                Tiempo real antes de guardar
              </span>
            </div>

            {/* Simulación de Marquee */}
            <div
              className="px-3 py-1.5 text-[10px] font-semibold tracking-wider uppercase overflow-hidden whitespace-nowrap text-ellipsis"
              style={{
                backgroundColor: draft.marquee_bg,
                color: draft.marquee_text,
              }}
            >
              {effectivePreviewMarquee}
            </div>

            {/* Simulación de Huincha de Visitas */}
            <div
              className="px-4 py-2 flex flex-wrap items-center justify-between gap-2"
              style={{
                backgroundColor: draft.huincha_bg,
                color: draft.huincha_text,
              }}
            >
              <div className="flex items-center gap-1.5 min-w-0">
                <CalendarDays className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="text-[10px] font-bold truncate">Próxima Visita a Terreno</span>
              </div>
              <span
                className="shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-bold shadow-xs"
                style={{
                  backgroundColor: draft.huincha_btn_bg,
                  color: draft.huincha_btn_text,
                }}
              >
                Inscribirme
              </span>
            </div>

            {/* Simulación de Fondo General + Barra Superior + Hero + Tarjetas + Widgets */}
            <div
              className="p-3 space-y-3 transition-colors"
              style={{
                backgroundColor: draft.brand_bg,
                color: draft.brand_text,
              }}
            >
              {/* Barra superior flotante */}
              <div
                className="rounded-full border border-black/10 px-3 py-1.5 flex items-center justify-between shadow-xs"
                style={{
                  backgroundColor: draft.header_bg,
                  color: draft.brand_text,
                }}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="h-6 w-6 rounded-full flex items-center justify-center text-[9px] font-bold shrink-0"
                    style={{
                      backgroundColor: draft.brand_primary,
                      color: draft.brand_btn_text,
                    }}
                  >
                    {(config.brand_name || 'PA').slice(0, 2).toUpperCase()}
                  </span>
                  <span className="text-[11px] font-bold truncate">
                    {config.brand_name || 'Proyecto'}
                  </span>
                </div>
                <div className="flex items-center gap-2 text-[9px] font-medium opacity-75">
                  <span>Plano</span>
                  <span>Valores</span>
                  <span>Respaldo</span>
                </div>
              </div>

              {/* Portada / Hero en vivo */}
              <div className="relative rounded-xl overflow-hidden border border-black/10 min-h-[120px] flex flex-col items-center justify-center p-4 text-center">
                {effectivePreviewHeroImg ? (
                  <img
                    src={effectivePreviewHeroImg}
                    alt="Vista previa de portada"
                    onError={() => setPreviewImgError(true)}
                    className="absolute inset-0 h-full w-full object-cover"
                  />
                ) : (
                  <div
                    className="absolute inset-0"
                    style={{
                      background: `linear-gradient(135deg, ${draft.brand_primary}, #0F172A)`,
                    }}
                  />
                )}
                <div className="absolute inset-0 bg-black/45" aria-hidden="true" />
                <div className="relative z-10 flex flex-col items-center gap-2">
                  <span
                    className="rounded-full border border-white/25 bg-black/30 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider"
                    style={{ color: draft.brand_accent }}
                  >
                    {config.comuna || 'Pichilemu'} · Rol Propio
                  </span>
                  <p className="text-sm font-bold text-white leading-tight drop-shadow-xs">
                    {config.brand_name || 'Parcelas'}
                  </p>
                  <span
                    className="rounded-lg px-3 py-1 text-[10px] font-bold shadow-xs"
                    style={{
                      backgroundColor: draft.brand_primary,
                      color: draft.brand_btn_text,
                    }}
                  >
                    Ver Masterplan Interactivo
                  </span>
                </div>
              </div>

              {/* Tarjeta inferior de datos */}
              <div
                className="rounded-xl border border-black/10 p-3.5 shadow-xs space-y-2.5"
                style={{
                  backgroundColor: draft.brand_surface,
                  color: draft.brand_text,
                }}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p
                      className="text-[9px] font-bold uppercase tracking-wider"
                      style={{ color: draft.brand_accent }}
                    >
                      01. Rol propio individual
                    </p>
                    <h4 className="text-xs font-bold leading-snug">
                      Secano Costero · Alto Ramírez
                    </h4>
                  </div>
                  <span
                    className="rounded-md px-2 py-0.5 text-[9px] font-bold"
                    style={{
                      backgroundColor: draft.brand_accent,
                      color: '#FFFFFF',
                    }}
                  >
                    Destacado
                  </span>
                </div>

                {/* Estados del plano */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 rounded-full border border-black/10 bg-white/85 px-2 py-0.5 text-[9px] font-semibold text-zinc-800">
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: draft.color_disponible }}
                    />
                    Disponible
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full border border-black/10 bg-white/85 px-2 py-0.5 text-[9px] font-semibold text-zinc-800">
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: draft.color_reservada }}
                    />
                    Reservado
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full border border-black/10 bg-white/85 px-2 py-0.5 text-[9px] font-semibold text-zinc-800">
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: draft.color_vendida }}
                    />
                    Vendido
                  </span>
                </div>
              </div>

              {/* Simulación de Widgets Flotantes */}
              <div className="space-y-2 pt-0.5">
                <div className="ml-auto w-full max-w-[230px] overflow-hidden rounded-xl border border-black/10 bg-white shadow-sm">
                  <div
                    className="px-3 py-1.5 flex items-center justify-between"
                    style={{
                      backgroundColor: draft.chat_header_bg,
                      color: draft.brand_btn_text,
                    }}
                  >
                    <div className="flex items-center gap-1.5">
                      <MessageCircle className="h-3 w-3" aria-hidden="true" />
                      <span className="text-[10px] font-bold">Asistente Virtual</span>
                    </div>
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-300" />
                  </div>
                  <div className="px-3 py-1.5 text-[9px] text-zinc-700">
                    ¿Qué parcelas quedan disponibles?
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span
                    className="inline-flex items-center gap-1 rounded-full border border-black/10 px-2.5 py-1 text-[10px] font-bold shadow-sm"
                    style={{
                      backgroundColor: draft.visitas_btn_bg,
                      color: draft.visitas_btn_text,
                    }}
                  >
                    <CalendarDays className="h-3 w-3" aria-hidden="true" />
                    Visitas a Terreno
                  </span>

                  <span
                    className="inline-flex items-center gap-1 rounded-full px-3 py-1 text-[10px] font-bold shadow-sm"
                    style={{
                      backgroundColor: draft.chat_header_bg,
                      color: draft.brand_btn_text,
                    }}
                  >
                    <MessageCircle className="h-3 w-3" aria-hidden="true" />
                    Asistente
                  </span>
                </div>
              </div>
            </div>
          </div>
        </aside>
      </div>

      {/* Modal: Crear o Editar tema personalizado */}
      {temaModalMode && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-tema-title"
        >
          <div className="w-full max-w-md rounded-2xl border border-zinc-200 bg-white shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-4 bg-zinc-50">
              <div className="flex items-center gap-2">
                {temaModalMode === 'edit' ? (
                  <Pencil className="h-4 w-4 text-zinc-800" aria-hidden="true" />
                ) : (
                  <Plus className="h-4 w-4 text-zinc-800" aria-hidden="true" />
                )}
                <h3
                  id="modal-tema-title"
                  className="font-display text-sm font-bold text-zinc-900"
                >
                  {temaModalMode === 'edit'
                    ? 'Editar tema personalizado'
                    : 'Guardar como tema nuevo'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setTemaModalMode(null)}
                disabled={submittingModal}
                className="rounded-lg p-1 text-zinc-500 hover:bg-zinc-200 hover:text-zinc-800 cursor-pointer"
                aria-label="Cerrar modal"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleSubmitTemaModal} className="p-5 space-y-4">
              <p className="text-xs text-zinc-600 leading-relaxed">
                {temaModalMode === 'edit'
                  ? 'Se actualizarán el nombre, la descripción y toda la configuración actual (colores, imagen y anuncio) en Cloudflare D1.'
                  : 'Se guardará la configuración actual (colores, imagen de fondo y texto de anuncio) como un tema personalizado en Cloudflare D1.'}
              </p>

              <div className="flex items-center gap-2 rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2">
                <span className="text-[11px] font-medium text-zinc-600">Paleta actual:</span>
                <div className="flex items-center gap-1.5" aria-hidden="true">
                  {[
                    draft.brand_primary,
                    draft.brand_accent,
                    draft.brand_bg,
                    draft.header_bg,
                    draft.marquee_bg,
                    draft.brand_btn_text,
                  ].map((hex, i) => (
                    <span
                      key={`${hex}-${i}`}
                      className="h-5 w-5 rounded-full border border-black/15"
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="modal-tema-nombre"
                  className="block text-xs font-semibold text-zinc-800"
                >
                  Nombre del tema <span className="text-red-500">*</span>
                </label>
                <input
                  id="modal-tema-nombre"
                  type="text"
                  value={modalNombre}
                  onChange={(e) => {
                    setModalNombre(e.target.value);
                    setModalError(null);
                  }}
                  maxLength={60}
                  autoFocus
                  placeholder="Ej. Atardecer Punta de Lobos"
                  className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-xs text-zinc-900 outline-none focus:border-zinc-700"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="modal-tema-descripcion"
                  className="block text-xs font-semibold text-zinc-800"
                >
                  Descripción breve <span className="text-zinc-400 font-normal">(opcional)</span>
                </label>
                <input
                  id="modal-tema-descripcion"
                  type="text"
                  value={modalDescripcion}
                  onChange={(e) => setModalDescripcion(e.target.value)}
                  maxLength={140}
                  placeholder="Ej. Versión cálida para campaña de verano"
                  className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-xs text-zinc-900 outline-none focus:border-zinc-700"
                />
              </div>

              {modalError && (
                <div
                  role="alert"
                  className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[11px] font-medium text-red-700"
                >
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{modalError}</span>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setTemaModalMode(null)}
                  disabled={submittingModal}
                  className="rounded-lg border border-zinc-300 bg-white px-3.5 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={submittingModal || modalNombre.trim().length < 2}
                  className="inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold shadow-xs hover:opacity-95 disabled:opacity-50 cursor-pointer"
                  style={{
                    backgroundColor: draft.brand_primary,
                    color: draft.brand_btn_text,
                  }}
                >
                  <Save className="h-3.5 w-3.5" aria-hidden="true" />
                  {submittingModal
                    ? 'Guardando...'
                    : temaModalMode === 'edit'
                    ? 'Guardar cambios'
                    : 'Crear y seleccionar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Confirmar eliminación de tema personalizado */}
      {temaToDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-eliminar-tema-title"
        >
          <div className="w-full max-w-sm rounded-2xl border border-zinc-200 bg-white p-5 shadow-2xl space-y-4">
            <div className="flex items-start gap-3">
              <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-red-100 text-red-600">
                <Trash2 className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="space-y-1">
                <h3
                  id="modal-eliminar-tema-title"
                  className="text-sm font-bold text-zinc-900"
                >
                  ¿Eliminar tema personalizado?
                </h3>
                <p className="text-xs text-zinc-600 leading-relaxed">
                  Se eliminará permanentemente <strong>{temaToDelete.nombre}</strong> de la base de
                  datos D1. Los temas base predefinidos siguen protegidos.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setTemaToDelete(null)}
                disabled={deletingTema}
                className="rounded-lg border border-zinc-300 bg-white px-3.5 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteTema}
                disabled={deletingTema}
                className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                {deletingTema ? 'Eliminando...' : 'Eliminar tema'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
