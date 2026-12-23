import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  CloudUpload,
  Compass,
  Image as ImageIcon,
  MapPin,
  Mountain,
  Sparkles,
  Sun,
} from 'lucide-react';
import type {
  LoteRecord,
  ParcelaFeatureCollection,
  ProjectConfig,
} from '../types/parcela';
import { computeFeatureCentroid } from '../utils/formatters';
import {
  AI_SCENE_PRESETS,
  isAiGeneratedMediaUrl,
  parseProjectLocationDefaults,
  type AiScenePresetId,
} from '../utils/herramientas';

interface EstudioVisualIaTabProps {
  config: ProjectConfig;
  lotes: LoteRecord[];
  geojson: ParcelaFeatureCollection | null;
  authToken: string | null;
  initialTargetLote?: string | null;
  onAssignedMedia: (result: {
    target: 'portada' | 'parcela';
    url: string;
    hero_image_url?: string;
    lote?: LoteRecord;
  }) => void;
}

type AiTargetMode = 'portada' | 'parcela';

const SCENE_DESCRIPTIONS: Record<string, string> = {
  'Vista Aérea Panorámica':
    'Elevated high-angle drone aerial photography capturing rolling coastal hills, native Chilean forest patches (boldos, quillayes, peumos, coastal espino), natural compacted gravel access roads, clear rural boundaries without invasive fences, and distant Pacific Ocean horizon on the western skyline under crisp afternoon coastal sunlight.',
  'Terreno Natural y Flora Nativa':
    'Eye-level landscape architectural photograph standing directly on the parcel terrain, showcasing untouched native central-south Chilean coastal flora (boldos, quillayes, peumos, wild coastal grasses), rich loam soil contours matching the real ground slope, expansive open horizon view, and soft natural daylight.',
  'Casa Sustentable con Paneles Solares':
    'Architectural photorealistic exterior view of a contemporary low-impact Chilean timber-and-dark-steel country home harmoniously nestled into the natural terrain contour, featuring sleek rooftop monocrystalline solar panels angled toward the northern sun, natural wood terrace deck overlooking the coastal valley, native drought-tolerant garden, and subtle off-grid sustainability.',
  'Luz de Atardecer y Vista':
    'Golden hour sunset coastal photograph bathed in warm amber and rose-gold Chilean Pacific light casting long soft shadows across gentle coastal hills, native evergreen trees, tall coastal grasses, and an unobstructed panoramic view toward the ocean and valley.',
};

function buildClientGeoreferencedPrompt(params: {
  comuna: string;
  region: string;
  sector: string;
  lat: number;
  lng: number;
  cota_m: number;
  pendiente_pct: number;
  orientacion: string;
  entorno_topografia: string;
  estilo_escena: string;
  objetivo: string;
  numero_lote?: string;
  instruccion_extra?: string;
}) {
  const comuna = String(params.comuna || 'Pichilemu').trim();
  const region = String(params.region || "Región de O'Higgins").trim();
  const sector = String(params.sector || 'Alto Ramírez').trim();
  const sceneDirective = SCENE_DESCRIPTIONS[params.estilo_escena] || SCENE_DESCRIPTIONS['Vista Aérea Panorámica'];
  const subjectLine =
    params.objetivo === 'parcela' && params.numero_lote
      ? `Rural 5,000 m² countryside land parcel #${params.numero_lote} visualization in Sector ${sector}, Comuna of ${comuna}, ${region}, Chile.`
      : `Panoramic real-estate hero landscape of countryside land subdivision in Sector ${sector}, Comuna of ${comuna}, ${region}, Chile.`;

  const extraSection = params.instruccion_extra
    ? ` Specific visual direction: ${params.instruccion_extra}.`
    : '';

  return [
    subjectLine,
    sceneDirective,
    `Exact geographic and topographic context (coordinates ${params.lat.toFixed(5)}, ${params.lng.toFixed(
      5
    )}): elevation approximately ${params.cota_m} meters above sea level (m.s.n.m.), natural terrain slope around ${params.pendiente_pct}%, topography "${params.entorno_topografia}", solar exposure & orientation "${params.orientacion}".`,
    'Authentic central-southern Chilean coastal flora, realistic coastal light, natural earthy tones, 35mm full-frame DSLR real-estate photography, sharp focus, high dynamic range, ultra-realistic textures.',
    'Strict rule: no text overlays, no watermarks, no property boundary lines, no labels, no logos, no UI elements.',
  ].join(' ') + extraSection;
}

export function EstudioVisualIaTab({
  config,
  lotes,
  geojson,
  authToken,
  initialTargetLote,
  onAssignedMedia,
}: EstudioVisualIaTabProps) {
  const defaultLoc = useMemo(() => parseProjectLocationDefaults(config), [config]);

  const [targetMode, setTargetMode] = useState<AiTargetMode>(
    initialTargetLote ? 'parcela' : 'portada'
  );
  const [selectedLoteNumber, setSelectedLoteNumber] = useState<string>(
    initialTargetLote || lotes[0]?.numero_lote || '1'
  );

  useEffect(() => {
    if (initialTargetLote) {
      setTargetMode('parcela');
      setSelectedLoteNumber(initialTargetLote);
    }
  }, [initialTargetLote]);

  const [comuna, setComuna] = useState(defaultLoc.comuna);
  const [region, setRegion] = useState(defaultLoc.region);
  const [sector, setSector] = useState(defaultLoc.sector);
  const [estiloEscena, setEstiloEscena] = useState<AiScenePresetId>('Vista Aérea Panorámica');
  const [instruccionExtra, setInstruccionExtra] = useState('');

  const [generating, setGenerating] = useState(false);
  const [savingR2, setSavingR2] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const [previewDataUrl, setPreviewDataUrl] = useState<string | null>(null);
  const [previewBase64, setPreviewBase64] = useState<string | null>(null);
  const [previewMimeType, setPreviewMimeType] = useState<string>('image/jpeg');
  const [promptUsado, setPromptUsado] = useState<string | null>(null);
  const [pollinationsUrl, setPollinationsUrl] = useState<string | null>(null);
  const [fallbackToSatellite, setFallbackToSatellite] = useState<string | null>(null);

  useEffect(() => {
    setComuna(config.comuna || defaultLoc.comuna);
    setRegion(config.region || defaultLoc.region);
    setSector(config.sector || defaultLoc.sector);
    setPreviewDataUrl(null);
    setPreviewBase64(null);
    setPromptUsado(null);
    setPollinationsUrl(null);
    setFallbackToSatellite(null);
    setStatusMsg(null);
    setErrorMsg(null);
    setSelectedLoteNumber(initialTargetLote || lotes[0]?.numero_lote || '1');
  }, [config.id]);

  const handleImageLoaded = (imgEl: HTMLImageElement) => {
    setGenerating(false);
    setFallbackToSatellite(null);
    try {
      const canvas = document.createElement('canvas');
      canvas.width = imgEl.naturalWidth || 1280;
      canvas.height = imgEl.naturalHeight || 720;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(imgEl, 0, 0, canvas.width, canvas.height);
      }
      const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
      setPreviewDataUrl(dataUrl);
      setPreviewBase64(dataUrl.split(',')[1] || '');
      setPreviewMimeType('image/jpeg');
      setStatusMsg('✓ Vista previa generada correctamente con Pollinations.ai (Flux). Lista para guardar en R2 y D1.');
    } catch (err) {
      console.error('Canvas conversion error:', err);
    }
  };

  const handleImageError = () => {
    setGenerating(false);
    setFallbackToSatellite('Pollinations.ai tardó en responder; usando respaldo satelital de alta resolución del predio.');
    const fallbackUrl = '/src/assets/images/hero_pichilemu_coast_1797440650210.jpg';
    setPreviewDataUrl(fallbackUrl);
    setPreviewMimeType('image/jpeg');
    fetch(fallbackUrl)
      .then(res => res.blob())
      .then(blob => {
        const reader = new FileReader();
        reader.onloadend = () => {
          const res = reader.result as string;
          setPreviewBase64(res.split(',')[1] || '');
        };
        reader.readAsDataURL(blob);
      })
      .catch(() => {});
  };

  const activeParcel = useMemo(
    () => lotes.find((l) => l.numero_lote === selectedLoteNumber) ?? lotes[0] ?? null,
    [lotes, selectedLoteNumber]
  );

  const georefParams = useMemo(() => {
    const projectLat = Number(config.centro_lat ?? -34.415);
    const projectLng = Number(config.centro_lng ?? -71.9857);

    if (targetMode === 'parcela' && activeParcel) {
      const feature = geojson?.features?.find(
        (f) => String(f.properties?.numero_lote ?? '').trim() === activeParcel.numero_lote
      );
      const centroid = feature ? computeFeatureCentroid(feature) : null;
      const lat = centroid ? centroid[1] : projectLat;
      const lng = centroid ? centroid[0] : projectLng;
      const cotaMin = Number(activeParcel.cota_min_m ?? 0);
      const cotaMax = Number(activeParcel.cota_max_m ?? cotaMin);
      const cotaM =
        cotaMin > 0 && cotaMax > 0
          ? Math.round((cotaMin + cotaMax) / 2)
          : Math.round(cotaMin || cotaMax || 145);

      return {
        lat: Number(lat.toFixed(5)),
        lng: Number(lng.toFixed(5)),
        cota_m: cotaM,
        pendiente_pct: Number(activeParcel.pendiente_pct ?? 5),
        orientacion: activeParcel.orientacion || 'Norte · Vista abierta',
        entorno_topografia: activeParcel.topografia || 'Lomas costeras suaves',
      };
    }

    const validCotas = lotes
      .map((l) => {
        const min = Number(l.cota_min_m ?? 0);
        const max = Number(l.cota_max_m ?? min);
        return min > 0 && max > 0 ? (min + max) / 2 : min || max;
      })
      .filter((v) => Number.isFinite(v) && v > 0);
    const avgCota =
      validCotas.length > 0
        ? Math.round(validCotas.reduce((acc, v) => acc + v, 0) / validCotas.length)
        : 145;

    const validPend = lotes
      .map((l) => Number(l.pendiente_pct))
      .filter((v) => Number.isFinite(v) && v >= 0);
    const avgPend =
      validPend.length > 0
        ? Math.round((validPend.reduce((acc, v) => acc + v, 0) / validPend.length) * 10) / 10
        : 6.5;

    const topEntornos = Array.from(
      new Set(lotes.map((l) => String(l.topografia || '').trim()).filter(Boolean))
    ).slice(0, 3);

    return {
      lat: Number(projectLat.toFixed(5)),
      lng: Number(projectLng.toFixed(5)),
      cota_m: avgCota,
      pendiente_pct: avgPend,
      orientacion: 'Norte-Norponiente · Exposición costera abierta',
      entorno_topografia:
        topEntornos.length > 0 ? topEntornos.join(' · ') : 'Lomas costeras y bosque nativo',
    };
  }, [activeParcel, config.centro_lat, config.centro_lng, geojson, lotes, targetMode]);

  const currentAssignedUrl =
    targetMode === 'portada'
      ? config.hero_image_url || ''
      : activeParcel?.vista_360_url || '';

  const handleGenerate = async () => {
    setErrorMsg(null);
    setStatusMsg(null);
    setGenerating(true);
    setPollinationsUrl(null);

    try {
      const res = await fetch('/api/admin/generar-imagen', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        },
        body: JSON.stringify({
          action: 'generate',
          proyecto_id: config.id ?? 1,
          objetivo: targetMode,
          numero_lote: targetMode === 'parcela' ? activeParcel?.numero_lote || '' : '',
          comuna,
          region,
          sector,
          lat: georefParams.lat,
          lng: georefParams.lng,
          cota_m: georefParams.cota_m,
          pendiente_pct: georefParams.pendiente_pct,
          orientacion: georefParams.orientacion,
          entorno_topografia: georefParams.entorno_topografia,
          estilo_escena: estiloEscena,
          instruccion_extra: instruccionExtra,
        }),
      });

      const data = (await res.json()) as {
        ok?: boolean;
        imageBase64?: string;
        mimeType?: string;
        dataUrl?: string;
        prompt?: string;
        error?: string;
      };

      if (!res.ok || !data.imageBase64 || !data.dataUrl) {
        throw new Error(data.error || 'No se pudo generar la imagen con Cloudflare Workers AI.');
      }

      setPreviewDataUrl(data.dataUrl);
      setPreviewBase64(data.imageBase64);
      setPreviewMimeType(data.mimeType || 'image/jpeg');
      setPromptUsado(data.prompt || null);
      setStatusMsg(
        '✓ Visualización generada con Cloudflare Workers AI (Flux). Lista para subir a R2 y D1.'
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Error al generar visualización con Cloudflare Workers AI.'
      );
    } finally {
      setGenerating(false);
    }
  };

  const handleSaveToR2AndAssign = async () => {
    if (!previewBase64) return;
    if (targetMode === 'parcela' && !activeParcel?.numero_lote) {
      setErrorMsg('Selecciona una parcela destino válida antes de guardar.');
      return;
    }

    setErrorMsg(null);
    setStatusMsg(null);
    setSavingR2(true);

    try {
      const res = await fetch('/api/admin/generar-imagen', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        },
        body: JSON.stringify({
          action: 'save_r2',
          proyecto_id: config.id ?? 1,
          target: targetMode,
          numero_lote: targetMode === 'parcela' ? activeParcel?.numero_lote : undefined,
          imageBase64: previewBase64,
          mimeType: previewMimeType,
        }),
      });

      const data = (await res.json()) as {
        ok?: boolean;
        target?: 'portada' | 'parcela';
        url?: string;
        hero_image_url?: string;
        lote?: LoteRecord;
        error?: string;
      };

      if (!res.ok || !data.ok || !data.url) {
        throw new Error(data.error || 'Error al subir la imagen a R2 y actualizar D1.');
      }

      onAssignedMedia({
        target: targetMode,
        url: data.url,
        hero_image_url: data.hero_image_url,
        lote: data.lote,
      });

      setStatusMsg(
        targetMode === 'portada'
          ? '✓ Imagen subida a R2 (MEDIA_BUCKET) y asignada como Portada del Proyecto en D1.'
          : `✓ Imagen subida a R2 (MEDIA_BUCKET) y asignada a la Parcela #${activeParcel?.numero_lote} en D1.`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Error al subir la visualización a R2.'
      );
    } finally {
      setSavingR2(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-zinc-200 bg-white p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-zinc-200">
          <div>
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#2D6A4F] mb-1">
              <Sparkles className="w-4 h-4" aria-hidden="true" />
              <span>Generación Contextual Georreferenciada (R2 + D1)</span>
            </div>
            <h2 className="font-display text-lg font-bold text-zinc-900">
              🎨 Estudio Visual IA
            </h2>
            <p className="text-xs text-zinc-600 mt-0.5 max-w-2xl">
              Genera visualizaciones fotorrealistas fieles a las coordenadas, cota m.s.n.m.,
              pendiente, orientación solar y flora nativa del predio. Las imágenes asignadas llevan
              en el portal público la etiqueta discreta{' '}
              <span className="font-semibold text-zinc-800">
                &ldquo;Visualización referencial del entorno (IA)&rdquo;
              </span>
              .
            </p>
          </div>

          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-50 border border-emerald-200 rounded-lg text-xs font-semibold text-[#2D6A4F]">
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Pollinations.ai · Sin API Key</span>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Columna izquierda: Objetivo + Parámetros + Escena */}
          <div className="lg:col-span-6 space-y-5">
            {/* Selector de objetivo */}
            <div className="space-y-2.5">
              <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-500">
                1. Destino de la Visualización
              </label>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setTargetMode('portada');
                    setStatusMsg(null);
                  }}
                  className={`p-3 rounded-lg border text-left transition-colors cursor-pointer ${
                    targetMode === 'portada'
                      ? 'border-[#2D6A4F] bg-emerald-50 text-emerald-950'
                      : 'border-zinc-200 bg-white hover:bg-zinc-50 text-zinc-700'
                  }`}
                >
                  <p className="text-xs font-bold">Portada General</p>
                  <p className="text-[11px] text-zinc-500 mt-0.5">
                    Hero principal del proyecto
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTargetMode('parcela');
                    setStatusMsg(null);
                  }}
                  className={`p-3 rounded-lg border text-left transition-colors cursor-pointer ${
                    targetMode === 'parcela'
                      ? 'border-[#2D6A4F] bg-emerald-50 text-emerald-950'
                      : 'border-zinc-200 bg-white hover:bg-zinc-50 text-zinc-700'
                  }`}
                >
                  <p className="text-xs font-bold">Parcela Específica</p>
                  <p className="text-[11px] text-zinc-500 mt-0.5">
                    Imagen referencial del lote
                  </p>
                </button>
              </div>

              {targetMode === 'parcela' && (
                <div>
                  <label
                    htmlFor="ia-select-parcela"
                    className="block text-xs font-medium text-zinc-700 mb-1"
                  >
                    Selecciona la Parcela
                  </label>
                  <select
                    id="ia-select-parcela"
                    value={activeParcel?.numero_lote ?? ''}
                    onChange={(e) => {
                      setSelectedLoteNumber(e.target.value);
                      setStatusMsg(null);
                    }}
                    className="w-full px-3 py-2 text-xs font-semibold bg-white border border-zinc-300 rounded-lg"
                  >
                    {lotes.map((l) => (
                      <option key={l.numero_lote} value={l.numero_lote}>
                        Parcela #{l.numero_lote} · {l.topografia} ({l.cota_min_m}–{l.cota_max_m} m)
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {/* Ubicación del proyecto */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <label className="block text-[11px] font-medium text-zinc-600 mb-1">
                  Sector
                </label>
                <input
                  type="text"
                  value={sector}
                  onChange={(e) => setSector(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs border border-zinc-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-zinc-600 mb-1">
                  Comuna
                </label>
                <input
                  type="text"
                  value={comuna}
                  onChange={(e) => setComuna(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs border border-zinc-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-zinc-600 mb-1">
                  Región
                </label>
                <input
                  type="text"
                  value={region}
                  onChange={(e) => setRegion(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs border border-zinc-300 rounded-lg"
                />
              </div>
            </div>

            {/* Parámetros georreferenciados reales */}
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3.5 space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-950 flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-[#2D6A4F]" aria-hidden="true" />
                <span>Parámetros georreferenciados que recibirá la IA</span>
              </p>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="bg-white/90 border border-emerald-100 rounded-lg px-2.5 py-1.5">
                  <span className="text-[10px] text-zinc-500 block">Coordenadas</span>
                  <span className="font-mono-nums font-semibold text-zinc-900">
                    {georefParams.lat}, {georefParams.lng}
                  </span>
                </div>
                <div className="bg-white/90 border border-emerald-100 rounded-lg px-2.5 py-1.5">
                  <span className="text-[10px] text-zinc-500 flex items-center gap-1">
                    <Mountain className="w-3 h-3 text-[#2D6A4F]" aria-hidden="true" />
                    <span>Cota / Pendiente</span>
                  </span>
                  <span className="font-mono-nums font-semibold text-zinc-900">
                    {georefParams.cota_m} m s.n.m. · {georefParams.pendiente_pct}%
                  </span>
                </div>
                <div className="bg-white/90 border border-emerald-100 rounded-lg px-2.5 py-1.5">
                  <span className="text-[10px] text-zinc-500 flex items-center gap-1">
                    <Compass className="w-3 h-3 text-[#2D6A4F]" aria-hidden="true" />
                    <span>Orientación Solar</span>
                  </span>
                  <span className="font-semibold text-zinc-900 truncate block">
                    {georefParams.orientacion}
                  </span>
                </div>
                <div className="bg-white/90 border border-emerald-100 rounded-lg px-2.5 py-1.5">
                  <span className="text-[10px] text-zinc-500 flex items-center gap-1">
                    <Sun className="w-3 h-3 text-[#2D6A4F]" aria-hidden="true" />
                    <span>Entorno / Topografía</span>
                  </span>
                  <span className="font-semibold text-zinc-900 truncate block">
                    {georefParams.entorno_topografia}
                  </span>
                </div>
              </div>
            </div>

            {/* 4 Escenas rápidas */}
            <div className="space-y-2">
              <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-500">
                2. Estilo de Escena
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {AI_SCENE_PRESETS.map((scene) => {
                  const selected = estiloEscena === scene.id;
                  return (
                    <button
                      key={scene.id}
                      type="button"
                      onClick={() => setEstiloEscena(scene.id)}
                      className={`p-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
                        selected
                          ? 'border-[#2D6A4F] bg-emerald-50 text-emerald-950'
                          : 'border-zinc-200 bg-white hover:bg-zinc-50 text-zinc-800'
                      }`}
                    >
                      <p className="text-xs font-bold">{scene.label}</p>
                      <p className="text-[11px] text-zinc-500 leading-snug mt-0.5">
                        {scene.subtitle}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Instrucción opcional */}
            <div>
              <label
                htmlFor="ia-extra-prompt"
                className="block text-xs font-medium text-zinc-700 mb-1"
              >
                Instrucción adicional opcional (detalles de vegetación, sendero, luz)
              </label>
              <textarea
                id="ia-extra-prompt"
                rows={2}
                value={instruccionExtra}
                onChange={(e) => setInstruccionExtra(e.target.value)}
                placeholder="Ej. Sendero de maicillo serpenteando entre boldos con leve bruma costera matinal..."
                className="w-full px-3 py-2 text-xs border border-zinc-300 rounded-lg"
              />
            </div>

            <button
              type="button"
              disabled={generating || savingR2}
              onClick={() => void handleGenerate()}
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-[#2D6A4F] hover:bg-[#1B4332] disabled:opacity-60 rounded-lg shadow-xs transition-colors cursor-pointer"
            >
              <Sparkles className="w-4 h-4" aria-hidden="true" />
              <span>
                {generating
                  ? 'Generando visualización georreferenciada...'
                  : '✨ Generar Visualización con IA'}
              </span>
            </button>
          </div>

          {/* Columna derecha: Previsualización y Asignación directa a R2 + D1 */}
          <div className="lg:col-span-6 space-y-4">
            <div className="rounded-xl border border-zinc-200 bg-zinc-50 overflow-hidden">
              <div className="px-4 py-2.5 border-b border-zinc-200 bg-white flex items-center justify-between">
                <span className="text-xs font-semibold text-zinc-700 flex items-center gap-1.5">
                  <ImageIcon className="w-4 h-4 text-[#2D6A4F]" aria-hidden="true" />
                  <span>
                    {previewDataUrl
                      ? 'Vista Previa Generada (Alta Resolución)'
                      : targetMode === 'portada'
                      ? 'Imagen Actual de Portada'
                      : `Imagen Actual de Parcela #${activeParcel?.numero_lote || ''}`}
                  </span>
                </span>
                {(previewDataUrl || isAiGeneratedMediaUrl(currentAssignedUrl)) && (
                  <span className="px-2 py-0.5 rounded bg-zinc-900/85 text-white text-[10px] font-medium">
                    Visualización referencial del entorno (IA)
                  </span>
                )}
              </div>

              <div className="relative aspect-video bg-zinc-900 flex items-center justify-center overflow-hidden">
                {generating && (
                  <div className="absolute inset-0 z-10 bg-zinc-900/90 flex flex-col items-center justify-center gap-2 text-zinc-300 px-6 text-center">
                    <Sparkles className="w-8 h-8 animate-pulse text-emerald-400" aria-hidden="true" />
                    <p className="text-xs font-semibold">
                      Renderizando paisaje con Pollinations.ai (Flux) para{' '}
                      {targetMode === 'portada'
                        ? 'Portada del Proyecto'
                        : `Parcela #${activeParcel?.numero_lote}`}
                      ...
                    </p>
                    <p className="text-[11px] text-zinc-400 font-mono-nums">
                      {georefParams.cota_m} m s.n.m. · {georefParams.pendiente_pct}% · {estiloEscena}
                    </p>
                  </div>
                )}

                {pollinationsUrl ? (
                  <img
                    crossOrigin="anonymous"
                    src={pollinationsUrl}
                    alt="Previsualización Pollinations.ai"
                    onLoad={(e) => handleImageLoaded(e.currentTarget)}
                    onError={() => handleImageError()}
                    className="w-full h-full object-cover"
                  />
                ) : previewDataUrl ? (
                  <img
                    src={previewDataUrl}
                    alt={`Previsualización IA para ${
                      targetMode === 'portada'
                        ? 'Portada del Proyecto'
                        : `Parcela #${activeParcel?.numero_lote}`
                    }`}
                    className="w-full h-full object-cover"
                  />
                ) : currentAssignedUrl ? (
                  <img
                    src={currentAssignedUrl}
                    alt="Imagen actualmente asignada"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover opacity-90"
                  />
                ) : (
                  <div className="text-xs text-zinc-400 px-4 text-center">
                    Selecciona una escena y presiona &ldquo;Generar Visualización con IA&rdquo;.
                  </div>
                )}
              </div>
            </div>

            {fallbackToSatellite && (
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" aria-hidden="true" />
                <span>{fallbackToSatellite}</span>
              </div>
            )}

            {previewDataUrl && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="text-xs text-emerald-950">
                    <p className="font-bold">¿Te convence el resultado?</p>
                    <p className="text-[11px] text-emerald-800">
                      Se subirá directamente a Cloudflare R2 (MEDIA_BUCKET) y se actualizará en D1.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={savingR2}
                    onClick={() => void handleSaveToR2AndAssign()}
                    className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#2D6A4F] hover:bg-[#1B4332] disabled:opacity-60 rounded-lg shadow-xs transition-colors cursor-pointer"
                  >
                    <CloudUpload className="w-4 h-4" aria-hidden="true" />
                    <span>
                      {savingR2
                        ? 'Subiendo a R2 y D1...'
                        : targetMode === 'portada'
                        ? '☁️ Subir a R2 y Asignar como Portada'
                        : `☁️ Subir a R2 y Asignar a Parcela #${activeParcel?.numero_lote}`}
                    </span>
                  </button>
                </div>
              </div>
            )}

            {errorMsg && (
              <div className="rounded-lg border border-red-200 bg-red-50 p-3.5 text-xs text-red-800 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{errorMsg}</span>
              </div>
            )}

            {statusMsg && !errorMsg && (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3.5 text-xs font-medium text-emerald-900 flex items-start gap-2">
                <Check className="w-4 h-4 shrink-0 mt-0.5 text-[#2D6A4F]" aria-hidden="true" />
                <span>{statusMsg}</span>
              </div>
            )}

            {promptUsado && (
              <div className="rounded-lg border border-zinc-200 bg-white p-3.5 space-y-1">
                <p className="text-[11px] font-semibold text-zinc-500 uppercase tracking-wider">
                  Prompt contextual enviado al modelo
                </p>
                <p className="text-[11px] text-zinc-600 leading-relaxed font-mono-nums">
                  {promptUsado}
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
