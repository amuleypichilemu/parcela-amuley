import { useMemo, useState } from 'react';
import {
  Camera,
  Clock,
  Compass,
  Droplets,
  Fence,
  FileText,
  MessageCircle,
  Sun,
  X,
  Zap,
} from 'lucide-react';
import type { LoteRecord, ParcelaFeature, ProjectConfig } from '../types/parcela';
import {
  computeFeatureCentroid,
  DEFAULT_DOLAR_RATE,
  DEFAULT_UF_RATE,
  formatCLP,
  formatSquareMeters,
  formatUF,
  formatUSD,
  roundTo2Decimals,
} from '../utils/formatters';
import {
  calcularEstimacionPozo,
  calcularPerimetroMetros,
  isAiGeneratedMediaUrl,
  simularSistemaSolarParcela,
  simularTrayectoriaSolar,
} from '../utils/herramientas';
import { getComparePopupButtonText } from '../utils/parcelTableCollapse';
import { getReservationStatus } from '../utils/reservations';
import { getLote360Photos } from '../utils/tour360';
import { SolarArrayPreviewSvg } from './SolarArrayPreviewSvg';
import { Tour360Viewer } from './Tour360Viewer';

interface ParcelMapPopupProps {
  open: boolean;
  lote: LoteRecord | null;
  lotes: LoteRecord[];
  feature: ParcelaFeature | undefined;
  config: ProjectConfig;
  compareLoteNumbers: string[];
  guidedLoteNumber?: string | null;
  ufRate?: number;
  dolarRate?: number;
  onClose: () => void;
  onToggleCompareLote: (numeroLote: string) => void;
  onOpenComparator: () => void;
  onOpenCotizacionPdf: () => void;
  onOpenWhatsAppModal: () => void;
  onOpen360: () => void;
  onToggleGuideToLote?: (numeroLote: string) => void;
  onScrollToContactForm: (numeroLote: string, prefillMessage?: string) => void;
}

export function ParcelMapPopup({
  open,
  lote,
  lotes,
  feature,
  config,
  compareLoteNumbers,
  guidedLoteNumber,
  ufRate,
  dolarRate,
  onClose,
  onToggleCompareLote,
  onOpenComparator,
  onOpenCotizacionPdf,
  onOpenWhatsAppModal,
  onOpen360,
  onToggleGuideToLote,
  onScrollToContactForm,
}: ParcelMapPopupProps) {
  const [activeToolTab, setActiveToolTab] = useState<'resumen' | 'pozo_cierre' | 'solar'>(
    'resumen'
  );
  const [showInline360, setShowInline360] = useState(false);
  const [inline360Idx, setInline360Idx] = useState(0);
  const [pozoMetersOverride, setPozoMetersOverride] = useState<{
    lote: string;
    meters: number;
  } | null>(null);
  const [cercoCompartido, setCercoCompartido] = useState(false);
  const [includeAgua, setIncludeAgua] = useState(true);
  const [includeFosa, setIncludeFosa] = useState(true);
  const [includeCerco, setIncludeCerco] = useState(false);

  const [solarTemporada, setSolarTemporada] = useState<'verano' | 'invierno'>('verano');
  const [solarPanelCount, setSolarPanelCount] = useState<number>(10);

  const centroid = computeFeatureCentroid(feature);
  const lat = centroid?.[0] ?? -34.415;
  const lng = centroid?.[1] ?? -71.986;

  const solarResult = useMemo(
    () => simularTrayectoriaSolar(lat, lng, solarTemporada),
    [lat, lng, solarTemporada]
  );

  const solarSystem = useMemo(
    () => simularSistemaSolarParcela(lat, lng, solarPanelCount),
    [lat, lng, solarPanelCount]
  );

  const perimetroMetros = useMemo(() => calcularPerimetroMetros(feature), [feature]);

  const pozoEstimacion = useMemo(
    () => (lote ? calcularEstimacionPozo(lote, lotes, config) : null),
    [lote, lotes, config]
  );

  if (!open || !lote) return null;

  const activeUf = ufRate || DEFAULT_UF_RATE;
  const activeDolar = dolarRate || DEFAULT_DOLAR_RATE;
  const effectiveUf = lote.precio_uf;
  const effectiveClp =
    lote.precio_modo_master === 'clp' ? lote.precio_clp : Math.round(effectiveUf * activeUf);
  const effectiveUsd = Math.round(effectiveClp / activeDolar);

  const superficieUtil = Number.isFinite(lote.superficie_util_m2)
    ? lote.superficie_util_m2
    : Math.max(0, lote.superficie_m2 - (lote.superficie_servidumbre_m2 ?? 0));
  const superficieServ = lote.superficie_servidumbre_m2 ?? 0;

  const pozoCostPerMeter = Number(config.pozo_costo_metro_clp ?? 120000);
  const defaultPozoMeters = pozoEstimacion?.profundidadMedia ?? 25;
  const pozoMeters =
    pozoMetersOverride && pozoMetersOverride.lote === lote.numero_lote
      ? pozoMetersOverride.meters
      : defaultPozoMeters;
  const pozoEstimatedClp = Math.round(pozoMeters * pozoCostPerMeter);
  const pozoEstimatedUf = roundTo2Decimals(pozoEstimatedClp / activeUf);

  const cierreCostPerMeter = Number(config.cierre_costo_metro_clp ?? 12000);
  const cierreMetrosFactor = cercoCompartido ? 0.5 : 1;
  const cierreMetrosEfectivos = Math.round(perimetroMetros * cierreMetrosFactor);
  const cierreEstimatedClp =
    perimetroMetros > 0
      ? Math.round(perimetroMetros * cierreMetrosFactor * cierreCostPerMeter)
      : Math.round(config.cost_cerco * cierreMetrosFactor);
  const cierreEstimatedUf = roundTo2Decimals(cierreEstimatedClp / activeUf);

  const totalLlaveEnMano =
    effectiveClp +
    config.cost_escritura +
    (includeAgua ? pozoEstimatedClp : 0) +
    (includeFosa ? config.cost_fosa : 0) +
    (includeCerco ? cierreEstimatedClp : 0);

  const isInCompare = compareLoteNumbers.includes(lote.numero_lote);
  const isCompareFull = !isInCompare && compareLoteNumbers.length >= 6;
  const compareButtonText = getComparePopupButtonText(isInCompare, compareLoteNumbers.length, 6);

  const isVendido = lote.estado === 'Vendido';
  const resStatus = lote.estado === 'Reservado' ? getReservationStatus(lote) : null;
  const hasCompareBar = compareLoteNumbers.length > 0;
  const isGuiding = guidedLoteNumber === lote.numero_lote;

  return (
    <div
      key={lote.numero_lote}
      role="dialog"
      aria-modal="false"
      aria-label={`Ficha flotante Parcela #${lote.numero_lote}`}
      data-testid="parcel-map-popup"
      className={`absolute z-[950] inset-x-0 bottom-0 top-auto w-full max-w-full max-h-[65vh] rounded-t-3xl rounded-b-none animate-spring-sheet md:inset-x-auto md:left-4 md:top-16 md:w-[368px] md:max-w-[380px] md:max-h-none md:rounded-2xl md:animate-spring-pop backdrop-blur-xl bg-white/92 border border-white/60 shadow-2xl flex flex-col overflow-hidden ${
        hasCompareBar ? 'md:bottom-20' : 'md:bottom-16'
      }`}
    >
      {/* Mobile Bottom Sheet Drag Handle */}
      <div className="md:hidden pt-2.5 pb-1 flex justify-center shrink-0 bg-white/50">
        <span className="w-10 h-1 rounded-full bg-stone-300/90" aria-hidden="true" />
      </div>

      {/* Editorial Glass Header */}
      <div className="px-5 py-3 md:py-4 border-b border-stone-200/70 bg-white/50 flex items-start justify-between gap-3 shrink-0">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h3 className="font-display text-xl font-semibold tracking-tight text-stone-900 tabular-nums">
              Parcela #{lote.numero_lote}
            </h3>
            <span
              className={`text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full border ${
                lote.estado === 'Disponible'
                  ? 'bg-stone-100/90 text-[#2D6A4F] border-stone-200/80'
                  : lote.estado === 'Reservado'
                  ? 'bg-amber-50/90 text-amber-800 border-amber-200/70'
                  : 'bg-stone-100/90 text-stone-500 border-stone-200/80'
              }`}
            >
              {lote.estado}
            </span>
          </div>
          <p className="text-[10px] uppercase tracking-wider font-mono-nums text-stone-500 mt-1">
            Rol SII · {lote.rol_sii}
          </p>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar ficha de parcela"
          className="p-1.5 rounded-full text-stone-500 hover:text-stone-900 hover:bg-stone-200/60 transition-colors shrink-0 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Subtle Scrollable Body */}
      <div className="amuley-subtle-scroll flex-1 overflow-y-auto px-5 py-4 space-y-4 text-stone-900">
        {resStatus && (
          <div
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border w-full ${
              resStatus.expired
                ? 'bg-red-50/80 text-red-800 border-red-200/70'
                : 'bg-amber-50/80 text-amber-900 border-amber-200/70'
            }`}
          >
            <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{resStatus.remainingLabel}</span>
          </div>
        )}

        {/* Precio UF / CLP / USD (oculto si el lote está Vendido) */}
        {isVendido ? (
          <div className="rounded-xl border border-stone-200/70 bg-stone-50/80 p-3.5 space-y-1">
            <div className="flex items-center justify-between gap-2 py-0.5">
              <span className="text-[10px] uppercase tracking-wider text-stone-500 font-medium">
                Estado comercial
              </span>
              <span className="font-display text-xl font-semibold tracking-tight text-stone-600">
                Vendido
              </span>
            </div>
          </div>
        ) : (
          <div
            data-testid="parcel-price-box"
            className="rounded-xl border p-3.5 space-y-1 shadow-xs"
            style={{
              backgroundColor: 'var(--brand-primary, #2D6A4F)',
              color: 'var(--brand-btn-text, #FFFFFF)',
              borderColor: 'color-mix(in srgb, var(--brand-primary, #2D6A4F) 80%, transparent)',
            }}
          >
            <p className="text-[10px] uppercase tracking-wider opacity-80 font-medium">
              Valor de inversión
            </p>
            <div className="flex flex-wrap items-baseline justify-between gap-2 pt-0.5">
              <span className="font-mono-nums tabular-nums text-2xl font-semibold tracking-tight">
                {formatCLP(effectiveClp)}
              </span>
              <span className="font-mono-nums tabular-nums text-sm font-semibold opacity-95">
                {formatUF(effectiveUf)}
              </span>
            </div>
            <p className="font-mono-nums tabular-nums text-xs opacity-85">
              ≈ {formatUSD(effectiveUsd)} USD{' '}
              <span className="text-[11px] opacity-75">
                (T/C ref. ${activeDolar.toLocaleString('es-CL')})
              </span>
            </p>
          </div>
        )}

        {/* Superficies Total / Útil / Servidumbre */}
        <div className="grid grid-cols-3 gap-2 rounded-xl border border-stone-200/70 bg-stone-50/80 p-3 text-center">
          <div>
            <p className="text-[10px] uppercase tracking-wider text-stone-500">Sup. Total</p>
            <p className="text-xs font-semibold text-stone-900 font-mono-nums tabular-nums mt-1">
              {formatSquareMeters(lote.superficie_m2)}
            </p>
          </div>
          <div className="border-x border-stone-200/70 px-1">
            <p className="text-[10px] uppercase tracking-wider text-stone-500">Sup. Útil</p>
            <p className="text-xs font-semibold text-stone-900 font-mono-nums tabular-nums mt-1">
              {formatSquareMeters(superficieUtil)}
            </p>
          </div>
          <div>
            <p className="text-[10px] uppercase tracking-wider text-stone-500">Servidumbre</p>
            <p className="text-xs font-medium text-stone-600 font-mono-nums tabular-nums mt-1">
              {formatSquareMeters(superficieServ)}
            </p>
          </div>
        </div>

        {/* Cota m.s.n.m. & Pendiente */}
        <div className="grid grid-cols-2 gap-2.5">
          <div className="rounded-xl border border-stone-200/70 bg-stone-50/80 p-3">
            <p className="text-[10px] uppercase tracking-wider text-stone-500">Cota m.s.n.m.</p>
            <p className="font-mono-nums tabular-nums text-xs font-semibold text-stone-900 mt-1">
              {lote.cota_min_m === lote.cota_max_m
                ? `${lote.cota_min_m} m s.n.m.`
                : `${lote.cota_min_m}–${lote.cota_max_m} m s.n.m.`}
            </p>
          </div>
          <div className="rounded-xl border border-stone-200/70 bg-stone-50/80 p-3">
            <p className="text-[10px] uppercase tracking-wider text-stone-500">Pendiente</p>
            <p className="font-mono-nums tabular-nums text-xs font-semibold text-stone-900 mt-1 leading-snug">
              {lote.pendiente_pct}% · {lote.topografia}
            </p>
          </div>
        </div>

        {/* Primary & Secondary Actions */}
        <div className="space-y-2">
          <div className={`grid gap-2 ${isVendido ? 'grid-cols-1' : 'grid-cols-2'}`}>
            <button
              type="button"
              onClick={onOpenWhatsAppModal}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-semibold text-white bg-[#2D6A4F] hover:bg-[#1B4332] rounded-xl shadow-xs transition-all duration-200 hover:scale-[1.03] active:scale-[0.96] whitespace-nowrap cursor-pointer"
            >
              <MessageCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>WhatsApp</span>
            </button>

            {!isVendido && (
              <button
                type="button"
                onClick={onOpenCotizacionPdf}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-medium text-stone-800 bg-stone-50/80 hover:bg-stone-100 border border-stone-200/70 rounded-xl transition-all duration-200 hover:scale-[1.03] active:scale-[0.96] whitespace-nowrap cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5 shrink-0 text-stone-600" aria-hidden="true" />
                <span>
                  {lote.estado === 'Disponible' ? 'Cotización PDF' : 'Cotización (Ref.)'}
                </span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={isCompareFull}
              onClick={() => onToggleCompareLote(lote.numero_lote)}
              title={
                isCompareFull
                  ? 'Máximo 6 lotes en comparativa'
                  : 'Agregar o quitar parcela de la comparativa'
              }
              className={`flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs rounded-xl border transition-all duration-200 hover:scale-[1.03] active:scale-[0.96] cursor-pointer disabled:opacity-50 ${
                isInCompare
                  ? 'bg-[#2D6A4F]/10 text-[#2D6A4F] border-[#2D6A4F]/35 font-semibold hover:bg-[#2D6A4F]/15'
                  : 'bg-stone-50/80 text-stone-800 border-stone-200/70 font-medium hover:bg-stone-100'
              }`}
            >
              <span>{compareButtonText}</span>
            </button>

            {compareLoteNumbers.length > 0 && (
              <button
                type="button"
                onClick={onOpenComparator}
                className="px-3 py-2 text-xs font-medium rounded-xl transition-all duration-200 hover:brightness-90 hover:scale-[1.03] active:scale-[0.96] whitespace-nowrap cursor-pointer"
                style={{
                  backgroundColor: 'var(--marquee-bg, #18181B)',
                  color: 'var(--marquee-text, #FFFFFF)',
                }}
              >
                Comparador ({compareLoteNumbers.length})
              </button>
            )}
          </div>
        </div>

        {/* Sub-tabs inside Glass Card */}
        <div className="space-y-3 pt-1">
          <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-stone-100/80 border border-stone-200/60">
            <button
              type="button"
              onClick={() => setActiveToolTab('resumen')}
              className={`py-1.5 text-[11px] font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                activeToolTab === 'resumen'
                  ? 'bg-white text-stone-900 shadow-xs'
                  : 'text-stone-500 hover:text-stone-900'
              }`}
            >
              Ficha
            </button>
            <button
              type="button"
              onClick={() => setActiveToolTab('pozo_cierre')}
              className={`py-1.5 text-[11px] font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                activeToolTab === 'pozo_cierre'
                  ? 'bg-white text-stone-900 shadow-xs'
                  : 'text-stone-500 hover:text-stone-900'
              }`}
            >
              Pozo y Cierre
            </button>
            <button
              type="button"
              onClick={() => setActiveToolTab('solar')}
              className={`py-1.5 text-[11px] font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                activeToolTab === 'solar'
                  ? 'bg-white text-stone-900 shadow-xs'
                  : 'text-stone-500 hover:text-stone-900'
              }`}
            >
              Solar (620W + 12kW)
            </button>
          </div>

          {activeToolTab === 'resumen' && (
            <div className="space-y-3 text-xs">
              <div className="rounded-xl border border-stone-200/70 bg-stone-50/80 p-3 space-y-1">
                <p className="text-[10px] uppercase tracking-wider text-stone-500">
                  Orientación Solar
                </p>
                <p className="font-semibold text-stone-900">{lote.orientacion}</p>
                {lote.notas && (
                  <p className="text-stone-600 leading-relaxed pt-1">{lote.notas}</p>
                )}
              </div>

              {(() => {
                const lote360List = getLote360Photos(lote);
                const has360 = lote360List.length > 0;
                const activeInlinePhoto = lote360List[inline360Idx] || lote360List[0];

                return (
                  <div className="space-y-2.5">
                    {has360 && (
                      <div className="flex items-center justify-between rounded-xl border border-stone-200 bg-stone-50 px-3 py-2">
                        <div className="flex items-center gap-2 text-xs font-semibold text-stone-800">
                          <Compass className="w-3.5 h-3.5 text-[#2D6A4F]" aria-hidden="true" />
                          <span>Vista 360° ({lote360List.length})</span>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={showInline360}
                          data-testid="parcel-popup-360-switch"
                          onClick={() => setShowInline360((v) => !v)}
                          className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors cursor-pointer ${
                            showInline360 ? 'bg-[#2D6A4F]' : 'bg-stone-300'
                          }`}
                        >
                          <span
                            className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${
                              showInline360 ? 'translate-x-4.5' : 'translate-x-1'
                            }`}
                          />
                        </button>
                      </div>
                    )}

                    {has360 && showInline360 && activeInlinePhoto ? (
                      <div className="space-y-2">
                        <div className="relative h-48 w-full overflow-hidden rounded-xl border border-stone-200 bg-stone-950">
                          <Tour360Viewer
                            key={activeInlinePhoto.id}
                            imageUrl={activeInlinePhoto.url_360}
                            alt={activeInlinePhoto.titulo}
                            northOffset={activeInlinePhoto.north_offset ?? 0}
                            compact
                            showRadar={false}
                            testId="parcel-inline-360"
                          />
                        </div>
                        {lote360List.length > 1 && (
                          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                            {lote360List.map((photo, idx) => (
                              <button
                                key={photo.id}
                                type="button"
                                onClick={() => setInline360Idx(idx)}
                                className={`shrink-0 rounded-md border px-2 py-1 text-[11px] font-semibold cursor-pointer ${
                                  idx === inline360Idx
                                    ? 'border-[#2D6A4F] bg-emerald-50 text-emerald-900'
                                    : 'border-stone-200 bg-white text-stone-600'
                                }`}
                              >
                                {photo.titulo || `Toma #${idx + 1}`}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    ) : (
                      lote.vista_360_url &&
                      isAiGeneratedMediaUrl(lote.vista_360_url) && (
                        <button
                          type="button"
                          onClick={onOpen360}
                          className="group relative w-full rounded-xl overflow-hidden border border-stone-200/70 bg-stone-900 aspect-video block text-left cursor-pointer"
                        >
                          <img
                            src={lote.vista_360_url}
                            alt={`Visualización referencial Parcela #${lote.numero_lote}`}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                          <span className="absolute bottom-2 left-2 px-2 py-0.5 rounded-md bg-stone-900/75 backdrop-blur-xs text-white text-[10px] font-medium">
                            Visualización referencial (IA)
                          </span>
                        </button>
                      )
                    )}

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={onOpen360}
                        className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-stone-800 bg-stone-50/80 border border-stone-200/70 hover:bg-stone-100 rounded-xl transition-all duration-200 hover:scale-[1.03] active:scale-[0.96] cursor-pointer"
                      >
                        <Camera className="w-3.5 h-3.5 text-stone-600" aria-hidden="true" />
                        <span>{has360 ? 'Ampliar 360°' : 'Vista 360° Dron'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onScrollToContactForm(lote.numero_lote)}
                        className="inline-flex items-center justify-center px-3 py-2 text-xs font-medium text-stone-800 bg-stone-50/80 border border-stone-200/70 hover:bg-stone-100 rounded-xl transition-all duration-200 hover:scale-[1.03] active:scale-[0.96] cursor-pointer"
                      >
                        Agendar Visita
                      </button>
                    </div>
                  </div>
                );
              })()}

              {onToggleGuideToLote && (
                <button
                  type="button"
                  onClick={() => onToggleGuideToLote(lote.numero_lote)}
                  className={`w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-xl border transition-all duration-200 hover:scale-[1.03] active:scale-[0.96] cursor-pointer ${
                    isGuiding
                      ? 'bg-[#2D6A4F] text-white border-[#2D6A4F]'
                      : 'bg-stone-50/80 text-stone-700 border-stone-200/70 hover:bg-stone-100'
                  }`}
                >
                  <Compass className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>
                    {isGuiding ? 'Detener guía GPS al lote' : 'Guiarme al lote en terreno (GPS)'}
                  </span>
                </button>
              )}
            </div>
          )}

          {activeToolTab === 'pozo_cierre' && (
            <div className="space-y-3">
              {pozoEstimacion && (
                <div className="rounded-xl border border-stone-200/70 bg-stone-50/80 p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <Droplets className="w-3.5 h-3.5 text-stone-600 shrink-0" aria-hidden="true" />
                      <h4 className="text-[10px] uppercase tracking-wider font-semibold text-stone-600">
                        Pozo Profundo
                      </h4>
                    </div>
                    <span className="font-mono-nums tabular-nums text-[11px] font-medium text-stone-600">
                      ~{pozoEstimacion.profundidadMin}–{pozoEstimacion.profundidadMax} m
                    </span>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <label htmlFor="popup-pozo-slider" className="text-stone-600">
                        Profundidad:
                      </label>
                      <span className="font-mono-nums tabular-nums font-semibold text-stone-900">
                        {pozoMeters} m · {formatCLP(pozoEstimatedClp)}
                      </span>
                    </div>
                    <input
                      id="popup-pozo-slider"
                      type="range"
                      min={10}
                      max={120}
                      step={1}
                      value={pozoMeters}
                      onChange={(e) =>
                        setPozoMetersOverride({
                          lote: lote.numero_lote,
                          meters: Number(e.target.value),
                        })
                      }
                      className="w-full accent-[#2D6A4F] cursor-pointer"
                    />
                    <p className="text-[11px] font-mono-nums tabular-nums text-stone-500">
                      Ref. {formatUF(pozoEstimatedUf)} ({formatCLP(pozoCostPerMeter)}/m)
                    </p>
                  </div>
                </div>
              )}

              <div className="rounded-xl border border-stone-200/70 bg-stone-50/80 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <Fence className="w-3.5 h-3.5 text-stone-600 shrink-0" aria-hidden="true" />
                    <h4 className="text-[10px] uppercase tracking-wider font-semibold text-stone-600">
                      Cierre Perimetral
                    </h4>
                  </div>
                  <span className="font-mono-nums tabular-nums text-[11px] font-medium text-stone-600">
                    {perimetroMetros > 0 ? `${perimetroMetros} m` : 'Según plano'}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setCercoCompartido(false)}
                    className={`py-1.5 px-2 text-[11px] font-medium rounded-lg border transition-colors cursor-pointer ${
                      !cercoCompartido
                        ? 'bg-stone-900 text-white border-stone-900'
                        : 'bg-white text-stone-700 border-stone-200/70'
                    }`}
                  >
                    Completo (100%)
                  </button>
                  <button
                    type="button"
                    onClick={() => setCercoCompartido(true)}
                    className={`py-1.5 px-2 text-[11px] font-medium rounded-lg border transition-colors cursor-pointer ${
                      cercoCompartido
                        ? 'bg-stone-900 text-white border-stone-900'
                        : 'bg-white text-stone-700 border-stone-200/70'
                    }`}
                  >
                    Compartido (50%)
                  </button>
                </div>

                <div className="flex items-center justify-between text-[11px] pt-2 border-t border-stone-200/70">
                  <span className="text-stone-600">
                    {cierreMetrosEfectivos > 0
                      ? `${cierreMetrosEfectivos} m × ${formatCLP(cierreCostPerMeter)}/m:`
                      : 'Estimación base:'}
                  </span>
                  <strong className="font-mono-nums tabular-nums text-stone-900">
                    {formatCLP(cierreEstimatedClp)} ({formatUF(cierreEstimatedUf)})
                  </strong>
                </div>
              </div>

              <div className="rounded-xl border border-stone-200/70 bg-stone-50/80 p-3.5 space-y-2 text-xs">
                <p className="text-[10px] uppercase tracking-wider font-semibold text-stone-500">
                  Llave en Mano Estimado
                </p>
                <label className="flex items-center justify-between text-stone-700 cursor-pointer">
                  <span className="inline-flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={includeAgua}
                      onChange={(e) => setIncludeAgua(e.target.checked)}
                      className="accent-[#2D6A4F]"
                    />
                    <span>Pozo ({pozoMeters} m)</span>
                  </span>
                  <span className="font-mono-nums tabular-nums">{formatCLP(pozoEstimatedClp)}</span>
                </label>
                <label className="flex items-center justify-between text-stone-700 cursor-pointer">
                  <span className="inline-flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={includeFosa}
                      onChange={(e) => setIncludeFosa(e.target.checked)}
                      className="accent-[#2D6A4F]"
                    />
                    <span>Fosa séptica</span>
                  </span>
                  <span className="font-mono-nums tabular-nums">{formatCLP(config.cost_fosa)}</span>
                </label>
                <label className="flex items-center justify-between text-stone-700 cursor-pointer">
                  <span className="inline-flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={includeCerco}
                      onChange={(e) => setIncludeCerco(e.target.checked)}
                      className="accent-[#2D6A4F]"
                    />
                    <span>Cierre ({cercoCompartido ? '50%' : '100%'})</span>
                  </span>
                  <span className="font-mono-nums tabular-nums">{formatCLP(cierreEstimatedClp)}</span>
                </label>
                {!isVendido && (
                  <div className="pt-2 border-t border-stone-200/70 flex items-center justify-between font-semibold text-stone-900">
                    <span>Total + Escritura</span>
                    <span className="font-mono-nums tabular-nums text-[#2D6A4F]">
                      {formatCLP(totalLlaveEnMano)}
                    </span>
                  </div>
                )}
              </div>
            </div>
          )}

          {activeToolTab === 'solar' && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setSolarTemporada('verano')}
                  className={`py-1.5 px-2 text-[11px] font-medium rounded-lg border transition-colors cursor-pointer ${
                    solarTemporada === 'verano'
                      ? 'bg-stone-900 text-white border-stone-900'
                      : 'bg-stone-50/80 text-stone-700 border-stone-200/70'
                  }`}
                >
                  21 Dic (Verano)
                </button>
                <button
                  type="button"
                  onClick={() => setSolarTemporada('invierno')}
                  className={`py-1.5 px-2 text-[11px] font-medium rounded-lg border transition-colors cursor-pointer ${
                    solarTemporada === 'invierno'
                      ? 'bg-stone-900 text-white border-stone-900'
                      : 'bg-stone-50/80 text-stone-700 border-stone-200/70'
                  }`}
                >
                  21 Jun (Invierno)
                </button>
              </div>

              <div className="rounded-xl border border-stone-200/70 bg-stone-50/80 p-3 text-[11px] space-y-1.5">
                <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider font-semibold text-stone-500">
                  <Sun className="w-3.5 h-3.5 text-stone-600" aria-hidden="true" />
                  <span>{solarResult.fechaLabel}</span>
                </div>
                <div className="grid grid-cols-2 gap-y-1 font-mono-nums tabular-nums text-stone-700">
                  <span>Amanecer: {solarResult.amanecer}</span>
                  <span>Atardecer: {solarResult.atardecer}</span>
                  <span>Luz: {solarResult.duracionLuz}</span>
                  <span>Altura máx: {solarResult.alturaMaxGrados}°</span>
                </div>
              </div>

              <div className="rounded-xl border border-stone-200/70 bg-stone-50/80 p-3.5 space-y-2.5">
                <div className="flex items-center gap-1.5">
                  <Zap className="w-3.5 h-3.5 text-stone-600 shrink-0" aria-hidden="true" />
                  <h4 className="text-[10px] uppercase tracking-wider font-semibold text-stone-600">
                    Simulador Solar · 620W + Inversor 12 kW
                  </h4>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-stone-600">Paneles (620W):</span>
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setSolarPanelCount((p) => Math.max(2, p - 1))}
                        aria-label="Restar un panel solar"
                        className="w-5 h-5 rounded-md bg-white border border-stone-200/80 text-xs font-semibold text-stone-700 cursor-pointer"
                      >
                        -
                      </button>
                      <strong className="font-mono-nums tabular-nums text-stone-900">
                        {solarSystem.panelCount} paneles
                      </strong>
                      <button
                        type="button"
                        onClick={() => setSolarPanelCount((p) => Math.min(24, p + 1))}
                        aria-label="Sumar un panel solar"
                        className="w-5 h-5 rounded-md bg-white border border-stone-200/80 text-xs font-semibold text-stone-700 cursor-pointer"
                      >
                        +
                      </button>
                    </div>
                  </div>
                  <input
                    type="range"
                    aria-label="Cantidad de paneles solares 620W en pop-up"
                    min={2}
                    max={24}
                    step={1}
                    value={solarPanelCount}
                    onChange={(e) => setSolarPanelCount(Number(e.target.value))}
                    className="w-full accent-[#2D6A4F] cursor-pointer"
                  />
                </div>

                <div className="flex items-center justify-between text-[11px] font-mono-nums tabular-nums">
                  <span className="text-stone-700">
                    {solarSystem.totalWatts.toLocaleString('es-CL')} W ({solarSystem.totalKwp} kWp)
                  </span>
                  <span
                    className={`font-semibold ${
                      solarSystem.inverterUsagePct > 100 ? 'text-amber-700' : 'text-[#2D6A4F]'
                    }`}
                  >
                    {solarSystem.inverterUsagePct}% de 12 kW
                  </span>
                </div>

                <SolarArrayPreviewSvg
                  feature={feature}
                  panelCount={solarSystem.panelCount}
                  numeroLote={lote.numero_lote}
                />

                <div className="grid grid-cols-2 gap-2 text-[11px] font-mono-nums tabular-nums">
                  <div className="rounded-lg bg-white border border-stone-200/70 p-2">
                    <p className="text-[10px] uppercase tracking-wider text-stone-500 font-sans">
                      Verano
                    </p>
                    <p className="font-semibold text-stone-900 mt-0.5">
                      ~{solarSystem.kwhVeranoDia} kWh/día
                    </p>
                  </div>
                  <div className="rounded-lg bg-white border border-stone-200/70 p-2">
                    <p className="text-[10px] uppercase tracking-wider text-stone-500 font-sans">
                      Invierno
                    </p>
                    <p className="font-semibold text-stone-900 mt-0.5">
                      ~{solarSystem.kwhInviernoDia} kWh/día
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
