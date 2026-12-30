import { useMemo, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Clock,
  Compass,
  Download,
  Droplets,
  Fence,
  FileText,
  MapPin,
  MessageCircle,
  Scale,
  Send,
  Sun,
  Zap,
} from 'lucide-react';
import type {
  LoteRecord,
  ParcelaFeature,
  ProjectConfig,
} from '../types/parcela';
import {
  computeFeatureCentroid,
  DEFAULT_DOLAR_RATE,
  DEFAULT_UF_RATE,
  formatCLP,
  formatSquareMeters,
  formatUF,
  formatUSD,
  getEstadoColors,
  roundTo2Decimals,
} from '../utils/formatters';
import {
  calcularEstimacionPozo,
  calcularPerimetroMetros,
  descargarDXF,
  descargarFichaPDF,
  descargarKML,
  isAiGeneratedMediaUrl,
  simularSistemaSolarParcela,
  simularTrayectoriaSolar,
  type GpsEvaluationResult,
} from '../utils/herramientas';
import { getStoredReferralEmail } from '../utils/referral';
import { getReservationStatus } from '../utils/reservations';
import type { UserGpsPosition } from './MapLibreMap';
import { SolarArrayPreviewSvg } from './SolarArrayPreviewSvg';

interface SidebarInspectorProps {
  lotes: LoteRecord[];
  selectedLote: LoteRecord | null;
  selectedFeature: ParcelaFeature | undefined;
  config: ProjectConfig;
  gpsActive: boolean;
  gpsError: string | null;
  userPosition: UserGpsPosition | null;
  gpsEvaluation: GpsEvaluationResult | null;
  guidedLoteNumber: string | null;
  compareLoteNumbers: string[];
  ufRate?: number;
  dolarRate?: number;
  onSelectLote: (numeroLote: string) => void;
  onOpen360: () => void;
  onToggleGuideToLote: (numeroLote: string) => void;
  onSimulateFieldGps: () => void;
  onToggleCompareLote: (numeroLote: string) => void;
  onOpenCotizacionPdf: () => void;
  onOpenWhatsAppModal: () => void;
  onScrollToContactForm: (numeroLote: string, prefillMessage?: string) => void;
}

export function SidebarInspector({
  lotes,
  selectedLote,
  selectedFeature,
  config,
  gpsActive,
  gpsError,
  userPosition,
  gpsEvaluation,
  guidedLoteNumber,
  compareLoteNumbers,
  ufRate,
  dolarRate,
  onSelectLote,
  onOpen360,
  onToggleGuideToLote,
  onSimulateFieldGps,
  onToggleCompareLote,
  onOpenCotizacionPdf,
  onOpenWhatsAppModal,
  onScrollToContactForm,
}: SidebarInspectorProps) {
  const [activeTab, setActiveTab] = useState<'calc' | 'sol' | 'dem'>('calc');
  const [includeAgua, setIncludeAgua] = useState(true);
  const [includeFosa, setIncludeFosa] = useState(true);
  const [includeCerco, setIncludeCerco] = useState(false);

  // Pozo profundo simulator state (keyed by lote to avoid useEffect setState loops)
  const [pozoMetersOverride, setPozoMetersOverride] = useState<{
    lote: string;
    meters: number;
  } | null>(null);

  // Cerco perimetral toggle state
  const [cercoCompartido, setCercoCompartido] = useState(false);

  // Solar simulator state (default 10 paneles 620W + Inversor 12 kW)
  const [solarTemporada, setSolarTemporada] = useState<'verano' | 'invierno'>('verano');
  const [solarPanelCount, setSolarPanelCount] = useState<number>(10);

  // Kit Técnico form state
  const [kitNombre, setKitNombre] = useState('');
  const [kitTelefono, setKitTelefono] = useState('');
  const [kitSubmitting, setKitSubmitting] = useState(false);
  const [kitError, setKitError] = useState<string | null>(null);
  const [kitSent, setKitSent] = useState(false);

  const centroid = computeFeatureCentroid(selectedFeature);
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

  const perimetroMetros = useMemo(
    () => calcularPerimetroMetros(selectedFeature),
    [selectedFeature]
  );

  const pozoEstimacion = useMemo(
    () => (selectedLote ? calcularEstimacionPozo(selectedLote, lotes, config) : null),
    [selectedLote, lotes, config]
  );

  const activeUf = ufRate || DEFAULT_UF_RATE;
  const activeDolar = dolarRate || DEFAULT_DOLAR_RATE;
  const effectiveUf = selectedLote ? selectedLote.precio_uf : 0;
  const effectiveClp = selectedLote
    ? selectedLote.precio_modo_master === 'clp'
      ? selectedLote.precio_clp
      : Math.round(effectiveUf * activeUf)
    : 0;
  const effectiveUsd = Math.round(effectiveClp / activeDolar);

  const pozoCostPerMeter = Number(config.pozo_costo_metro_clp ?? 120000);
  const defaultPozoMeters = pozoEstimacion?.profundidadMedia ?? 25;
  const pozoMeters =
    pozoMetersOverride && pozoMetersOverride.lote === selectedLote?.numero_lote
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

  const totalLlaveEnMano = selectedLote
    ? effectiveClp +
      config.cost_escritura +
      (includeAgua ? pozoEstimatedClp : 0) +
      (includeFosa ? config.cost_fosa : 0) +
      (includeCerco ? cierreEstimatedClp : 0)
    : 0;

  return (
    <aside
      aria-label="Ficha de parcela y herramientas"
      className="bg-white border-t lg:border-t-0 lg:border-l border-zinc-200 overflow-y-auto p-5 space-y-5"
    >
      {/* Quick Lote Selector + Welcome Summary */}
      <div className="space-y-3 pb-4 border-b border-zinc-200">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display text-sm font-semibold text-zinc-900">
            Explora el Loteo
          </h2>
          <div className="flex items-center gap-1 flex-wrap justify-end">
            {lotes.map((l) => (
              <button
                key={l.numero_lote}
                type="button"
                onClick={() => onSelectLote(l.numero_lote)}
                className={`px-2.5 py-1 text-xs font-mono-nums font-semibold rounded-md transition-colors cursor-pointer ${
                  selectedLote?.numero_lote === l.numero_lote
                    ? 'bg-[#2D6A4F] text-white'
                    : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200'
                }`}
              >
                #{l.numero_lote}
              </button>
            ))}
          </div>
        </div>

        <p className="text-xs text-zinc-600 leading-relaxed">{config.project_desc}</p>

        <div className="bg-[#F8F9FA] p-2.5 rounded-lg border border-zinc-200">
          <p className="text-[11px] text-zinc-500">Estado Legal</p>
          <p className="text-xs font-semibold text-zinc-900 mt-0.5">{config.project_legal}</p>
        </div>

        {/* Live Field GPS Status Banner */}
        {(gpsActive || gpsError) && (
          <div className="p-3 rounded-lg border border-emerald-200 bg-emerald-50 text-xs text-emerald-950 space-y-1.5">
            {gpsError ? (
              <div className="space-y-2">
                <p className="text-amber-900 font-medium">{gpsError}</p>
                <button
                  type="button"
                  onClick={onSimulateFieldGps}
                  className="text-xs font-semibold text-[#2D6A4F] underline underline-offset-4 cursor-pointer"
                >
                  Probar con posición simulada en terreno
                </button>
              </div>
            ) : userPosition && gpsEvaluation ? (
              <>
                <p className="font-semibold">
                  {gpsEvaluation.insideLote
                    ? `Estás dentro de la Parcela #${gpsEvaluation.insideLote}`
                    : gpsEvaluation.nearestLote && gpsEvaluation.distanceMeters !== null
                    ? `A ${gpsEvaluation.distanceMeters} m dirección ${gpsEvaluation.compassLabel} de Parcela #${gpsEvaluation.nearestLote}`
                    : 'GPS activo en terreno'}
                </p>
                <p className="font-mono-nums text-[11px] text-emerald-800">
                  {userPosition.lat.toFixed(5)}, {userPosition.lng.toFixed(5)} · Precisión ±
                  {Math.round(userPosition.accuracy)} m
                  {userPosition.simulated ? ' (Simulado)' : ''}
                </p>
              </>
            ) : (
              <p>Obteniendo señal GPS de alta precisión...</p>
            )}
          </div>
        )}
      </div>

      {/* Selected Parcel Detail */}
      {selectedLote && (
        <div className="space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="font-display text-xl font-bold text-zinc-900">
                Parcela #{selectedLote.numero_lote}
              </h3>
              <p className="text-xs text-zinc-500 font-mono-nums mt-0.5">
                Rol SII: {selectedLote.rol_sii}
              </p>
            </div>
            <span
              className={`text-xs font-bold uppercase tracking-wide px-2.5 py-1 rounded-md border ${
                selectedLote.estado === 'Disponible'
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  : selectedLote.estado === 'Reservado'
                  ? 'bg-amber-50 text-amber-800 border-amber-200'
                  : 'bg-red-50 text-red-800 border-red-200'
              }`}
            >
              {selectedLote.estado}
            </span>
          </div>

          {selectedLote.estado === 'Reservado' && (() => {
            const resStatus = getReservationStatus(selectedLote);
            return (
              <div
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold border ${
                  resStatus.expired
                    ? 'bg-red-50 text-red-800 border-red-200'
                    : 'bg-amber-50 text-amber-900 border-amber-200'
                }`}
              >
                <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{resStatus.remainingLabel}</span>
              </div>
            );
          })()}

          <div className="space-y-1">
            {selectedLote.estado === 'Vendido' ? (
              <p className="font-display text-2xl font-bold text-zinc-500">Vendido</p>
            ) : (
              <>
                <div className="flex flex-wrap items-baseline gap-3">
                  <span
                    className={`font-mono-nums text-2xl font-bold ${
                      getEstadoColors(selectedLote.estado).textClass
                    }`}
                  >
                    {formatCLP(effectiveClp)}
                  </span>
                  <span className="font-mono-nums text-sm font-semibold text-zinc-700">
                    {formatUF(effectiveUf)}
                  </span>
                </div>
                <p className="font-mono-nums text-xs text-zinc-500">
                  ≈ {formatUSD(effectiveUsd)} USD{' '}
                  <span className="text-[11px] text-zinc-400">
                    (T/C ref. ${activeDolar.toLocaleString('es-CL')})
                  </span>
                </p>
              </>
            )}
          </div>

          {/* Desglose de Superficies (Total, Útil y Servidumbre) */}
          <div className="rounded-lg border border-zinc-200 bg-[#F8F9FA] p-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium text-zinc-500">Desglose de Superficie</span>
              <span className="text-[11px] font-semibold text-[#2D6A4F] font-mono-nums">
                Total {formatSquareMeters(selectedLote.superficie_m2)}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2 pt-1 border-t border-zinc-200">
              <div>
                <p className="text-[10px] uppercase tracking-wide text-zinc-500">Total</p>
                <p className="text-xs sm:text-sm font-bold text-zinc-900 font-mono-nums">
                  {formatSquareMeters(selectedLote.superficie_m2)}
                </p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wide text-zinc-500">Útil</p>
                <p className="text-xs sm:text-sm font-bold text-[#2D6A4F] font-mono-nums">
                  {formatSquareMeters(
                    Number.isFinite(selectedLote.superficie_util_m2)
                      ? selectedLote.superficie_util_m2
                      : Math.max(
                          0,
                          selectedLote.superficie_m2 - (selectedLote.superficie_servidumbre_m2 ?? 0)
                        )
                  )}
                </p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wide text-zinc-500">Servidumbre</p>
                <p className="text-xs sm:text-sm font-semibold text-zinc-700 font-mono-nums">
                  {formatSquareMeters(selectedLote.superficie_servidumbre_m2 ?? 0)}
                </p>
              </div>
            </div>
          </div>

          {/* 3-cell Technical Stats Grid */}
          <div className="grid grid-cols-2 gap-2.5">
            <div className="bg-[#F8F9FA] p-2.5 rounded-lg border border-zinc-200 col-span-2 sm:col-span-1">
              <p className="text-[11px] text-zinc-500">Topografía</p>
              <p className="text-sm font-semibold text-zinc-900 truncate mt-0.5">
                {selectedLote.topografia}
              </p>
            </div>
            <div className="bg-[#F8F9FA] p-2.5 rounded-lg border border-zinc-200">
              <p className="text-[11px] text-zinc-500">Altitud / Pendiente</p>
              <p className="text-sm font-semibold text-zinc-900 font-mono-nums mt-0.5">
                {selectedLote.cota_min_m === selectedLote.cota_max_m
                  ? `${selectedLote.cota_min_m} m`
                  : `${selectedLote.cota_min_m}–${selectedLote.cota_max_m} m`}{' '}
                · {selectedLote.pendiente_pct}%
              </p>
            </div>
            <div className="bg-[#F8F9FA] p-2.5 rounded-lg border border-zinc-200 col-span-2">
              <p className="text-[11px] text-zinc-500">Orientación Solar</p>
              <p className="text-sm font-semibold text-zinc-900 truncate mt-0.5">
                {selectedLote.orientacion}
              </p>
            </div>
          </div>

          {/* Visualización Referencial IA (si fue asignada en Estudio Visual IA) */}
          {selectedLote.vista_360_url && isAiGeneratedMediaUrl(selectedLote.vista_360_url) && (
            <button
              type="button"
              onClick={onOpen360}
              className="group relative w-full rounded-lg overflow-hidden border border-zinc-200 bg-zinc-900 aspect-video block text-left cursor-pointer"
            >
              <img
                src={selectedLote.vista_360_url}
                alt={`Visualización referencial del entorno de Parcela #${selectedLote.numero_lote}`}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
              />
              <span className="absolute bottom-2 left-2 px-2 py-0.5 rounded bg-black/75 backdrop-blur-xs text-white text-[10px] font-medium">
                Visualización referencial del entorno (IA)
              </span>
            </button>
          )}

          {/* Multimedia, Comparador & Field Guidance */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onOpen360}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-zinc-800 bg-white border border-zinc-300 hover:bg-zinc-50 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <Camera className="w-3.5 h-3.5 text-[#2D6A4F]" aria-hidden="true" />
              <span>Vista 360° Dron</span>
            </button>
            <button
              type="button"
              onClick={() => onToggleGuideToLote(selectedLote.numero_lote)}
              className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
                guidedLoteNumber === selectedLote.numero_lote
                  ? 'bg-blue-50 text-blue-800 border-blue-300'
                  : 'bg-white text-zinc-800 border-zinc-300 hover:bg-zinc-50'
              }`}
            >
              <Compass className="w-3.5 h-3.5 text-blue-600" aria-hidden="true" />
              <span>
                {guidedLoteNumber === selectedLote.numero_lote
                  ? 'Guía Activa'
                  : 'Guiarme al Lote'}
              </span>
            </button>
            {(() => {
              const isInCompare = compareLoteNumbers.includes(selectedLote.numero_lote);
              const isCompareFull = !isInCompare && compareLoteNumbers.length >= 6;
              return (
                <button
                  type="button"
                  disabled={isCompareFull}
                  onClick={() => onToggleCompareLote(selectedLote.numero_lote)}
                  title={
                    isCompareFull
                      ? 'Máximo 6 lotes en comparativa'
                      : 'Agregar o quitar lote del comparador lado a lado'
                  }
                  className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50 ${
                    selectedLote.estado === 'Disponible' ? '' : 'col-span-2'
                  } ${
                    isInCompare
                      ? 'bg-[#2D6A4F] text-white border-[#2D6A4F]'
                      : 'bg-white text-zinc-800 border-zinc-300 hover:bg-zinc-50'
                  }`}
                >
                  <Scale className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{isInCompare ? 'En Comparativa ✓' : '⚖️ Comparar Lote'}</span>
                </button>
              );
            })()}
            {selectedLote.estado === 'Disponible' && (
              <button
                type="button"
                onClick={onOpenCotizacionPdf}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#2D6A4F] bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>📄 Cotización Formal (PDF)</span>
              </button>
            )}
          </div>

          {/* Tool Tabs */}
          <div>
            <div className="flex border-b border-zinc-200 gap-1">
              <button
                type="button"
                onClick={() => setActiveTab('calc')}
                className={`flex-1 py-2 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                  activeTab === 'calc'
                    ? 'text-[#2D6A4F] border-[#2D6A4F]'
                    : 'text-zinc-500 border-transparent hover:text-zinc-800'
                }`}
              >
                Llave en Mano
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('sol')}
                className={`flex-1 py-2 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                  activeTab === 'sol'
                    ? 'text-[#2D6A4F] border-[#2D6A4F]'
                    : 'text-zinc-500 border-transparent hover:text-zinc-800'
                }`}
              >
                Sol / Sombra
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('dem')}
                className={`flex-1 py-2 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                  activeTab === 'dem'
                    ? 'text-[#2D6A4F] border-[#2D6A4F]'
                    : 'text-zinc-500 border-transparent hover:text-zinc-800'
                }`}
              >
                Kit Técnico
              </button>
            </div>

            {/* Tab 1: Llave en Mano + Simulador Pozo DEM + Cierre Perimetral */}
            {activeTab === 'calc' && (
              <div className="pt-3.5 space-y-4">
                <div className="space-y-2.5">
                  <p className="text-xs text-zinc-500">
                    Estima tu inversión total incluyendo escrituración e infraestructura:
                  </p>

                  <label className="flex items-center justify-between text-xs text-zinc-700 py-0.5">
                    <span className="inline-flex items-center gap-2">
                      <input type="checkbox" checked disabled className="accent-[#2D6A4F]" />
                      <span>Escrituración y CBR</span>
                    </span>
                    <strong className="font-mono-nums">{formatCLP(config.cost_escritura)}</strong>
                  </label>

                  <label className="flex items-center justify-between text-xs text-zinc-700 py-0.5 cursor-pointer">
                    <span className="inline-flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={includeAgua}
                        onChange={(e) => setIncludeAgua(e.target.checked)}
                        className="accent-[#2D6A4F]"
                      />
                      <span>Pozo profundo ({pozoMeters} m)</span>
                    </span>
                    <strong className="font-mono-nums">{formatCLP(pozoEstimatedClp)}</strong>
                  </label>

                  <label className="flex items-center justify-between text-xs text-zinc-700 py-0.5 cursor-pointer">
                    <span className="inline-flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={includeFosa}
                        onChange={(e) => setIncludeFosa(e.target.checked)}
                        className="accent-[#2D6A4F]"
                      />
                      <span>Fosa séptica instalada</span>
                    </span>
                    <strong className="font-mono-nums">{formatCLP(config.cost_fosa)}</strong>
                  </label>

                  <label className="flex items-center justify-between text-xs text-zinc-700 py-0.5 cursor-pointer">
                    <span className="inline-flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={includeCerco}
                        onChange={(e) => setIncludeCerco(e.target.checked)}
                        className="accent-[#2D6A4F]"
                      />
                      <span>
                        Cierre perimetral ({cercoCompartido ? '50%' : '100%'})
                      </span>
                    </span>
                    <strong className="font-mono-nums">{formatCLP(cierreEstimatedClp)}</strong>
                  </label>

                  {selectedLote.estado !== 'Vendido' && (
                    <div className="mt-2 p-3 rounded-lg bg-zinc-100 flex items-center justify-between">
                      <span className="text-xs font-semibold text-zinc-800">
                        Total Estimado Proyecto
                      </span>
                      <strong className="font-mono-nums text-base font-bold text-[#2D6A4F]">
                        {formatCLP(totalLlaveEnMano)}
                      </strong>
                    </div>
                  )}
                </div>

                {/* Herramienta 1: Estimación Satelital de Napa y Simulador de Pozo */}
                {pozoEstimacion && (
                  <div className="rounded-lg border border-sky-200 bg-sky-50/50 p-3.5 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <Droplets className="w-4 h-4 text-sky-700 shrink-0" aria-hidden="true" />
                        <h4 className="font-display text-xs font-bold text-zinc-900">
                          Simulador de Pozo Profundo por Cota
                        </h4>
                      </div>
                      <span className="font-mono-nums text-[10px] font-semibold px-2 py-0.5 rounded bg-white border border-sky-200 text-sky-900 shrink-0">
                        {pozoEstimacion.cotaParcela} m s.n.m.
                      </span>
                    </div>

                    <p className="text-xs text-zinc-700 leading-relaxed">
                      Rango estimado de napa:{' '}
                      <strong className="font-mono-nums text-sky-950">
                        ~{pozoEstimacion.profundidadMin} - {pozoEstimacion.profundidadMax} m
                      </strong>{' '}
                      según elevación satelital de{' '}
                      <span className="font-mono-nums">{pozoEstimacion.cotaParcela}</span> m s.n.m.
                      {pozoEstimacion.diferenciaCota > 0 && (
                        <span className="text-zinc-500">
                          {' '}
                          (+{pozoEstimacion.diferenciaCota} m sobre zona baja de{' '}
                          {pozoEstimacion.cotaMinimaPredio} m).
                        </span>
                      )}
                    </p>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-[11px]">
                        <label
                          htmlFor="pozo-depth-slider"
                          className="font-medium text-zinc-700"
                        >
                          Ajustar metros de perforación:
                        </label>
                        <span className="font-mono-nums font-bold text-sky-950">
                          {pozoMeters} m · {formatCLP(pozoCostPerMeter)}/m
                        </span>
                      </div>
                      <input
                        id="pozo-depth-slider"
                        type="range"
                        min={10}
                        max={120}
                        step={1}
                        value={pozoMeters}
                        onChange={(e) =>
                          setPozoMetersOverride({
                            lote: selectedLote.numero_lote,
                            meters: Number(e.target.value),
                          })
                        }
                        className="w-full accent-sky-700 cursor-pointer"
                      />
                      <div className="flex items-center justify-between text-[11px] pt-1 border-t border-sky-200/70">
                        <span className="text-zinc-600">Costo estimado perforación + entubado:</span>
                        <span className="font-mono-nums font-bold text-zinc-900">
                          {formatCLP(pozoEstimatedClp)}{' '}
                          <span className="font-normal text-zinc-500">
                            ({formatUF(pozoEstimatedUf)})
                          </span>
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        onScrollToContactForm(
                          selectedLote.numero_lote,
                          `Solicito Estudio Hidrogeológico (SEV) en terreno para la Parcela #${selectedLote.numero_lote} (elevación referencial ${pozoEstimacion.cotaParcela} m s.n.m., profundidad estimada ~${pozoEstimacion.profundidadMin}-${pozoEstimacion.profundidadMax} m).`
                        )
                      }
                      className="w-full py-2 px-3 text-xs font-semibold text-sky-950 bg-white hover:bg-sky-100/70 border border-sky-300 rounded-lg transition-colors cursor-pointer"
                    >
                      💧 Solicitar Estudio Hidrogeológico (SEV) en Terreno
                    </button>

                    <p className="text-[10px] text-zinc-500 leading-snug">
                      Nota: Estimación referencial basada en elevación satelital DEM y gradiente
                      freático. Sujeta a verificación hidrogeológica (SEV) en terreno.
                    </p>
                  </div>
                )}

                {/* Herramienta 4: Calculadora de Cierre Perimetral por Metro Lineal */}
                <div className="rounded-lg border border-zinc-200 bg-[#F8F9FA] p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <Fence className="w-4 h-4 text-[#2D6A4F] shrink-0" aria-hidden="true" />
                      <h4 className="font-display text-xs font-bold text-zinc-900">
                        Calculadora de Cierre Perimetral
                      </h4>
                    </div>
                    <span className="font-mono-nums text-[10px] font-semibold px-2 py-0.5 rounded bg-white border border-zinc-200 text-zinc-800">
                      {perimetroMetros > 0 ? `${perimetroMetros} m lineales` : 'Según plano'}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setCercoCompartido(false)}
                      className={`py-1.5 px-2 text-[11px] font-semibold rounded-md border transition-colors cursor-pointer ${
                        !cercoCompartido
                          ? 'bg-[#2D6A4F] text-white border-[#2D6A4F]'
                          : 'bg-white text-zinc-700 border-zinc-200 hover:bg-zinc-50'
                      }`}
                    >
                      Perímetro Completo (100%)
                    </button>
                    <button
                      type="button"
                      onClick={() => setCercoCompartido(true)}
                      className={`py-1.5 px-2 text-[11px] font-semibold rounded-md border transition-colors cursor-pointer ${
                        cercoCompartido
                          ? 'bg-[#2D6A4F] text-white border-[#2D6A4F]'
                          : 'bg-white text-zinc-700 border-zinc-200 hover:bg-zinc-50'
                      }`}
                    >
                      Deslindes Compartidos (50%)
                    </button>
                  </div>

                  <div className="flex items-center justify-between text-[11px] pt-1 border-t border-zinc-200">
                    <span className="text-zinc-600">
                      {cierreMetrosEfectivos > 0
                        ? `${cierreMetrosEfectivos} m × ${formatCLP(cierreCostPerMeter)}/m:`
                        : `Estimación base (${cercoCompartido ? '50%' : '100%'}):`}
                    </span>
                    <span className="font-mono-nums font-bold text-zinc-900">
                      {formatCLP(cierreEstimatedClp)}{' '}
                      <span className="font-normal text-zinc-500">
                        ({formatUF(cierreEstimatedUf)})
                      </span>
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* Tab 2: Simulador Solar + Distribución PV 620W */}
            {activeTab === 'sol' && (
              <div className="pt-3.5 space-y-3.5">
                <p className="text-xs text-zinc-500">
                  Simulación astronómica real SunCalc para esta coordenada:
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setSolarTemporada('verano')}
                    className={`py-2 px-2.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                      solarTemporada === 'verano'
                        ? 'bg-amber-50 text-amber-900 border-amber-300'
                        : 'bg-white text-zinc-700 border-zinc-200 hover:bg-zinc-50'
                    }`}
                  >
                    21 Dic (Verano)
                  </button>
                  <button
                    type="button"
                    onClick={() => setSolarTemporada('invierno')}
                    className={`py-2 px-2.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                      solarTemporada === 'invierno'
                        ? 'bg-sky-50 text-sky-900 border-sky-300'
                        : 'bg-white text-zinc-700 border-zinc-200 hover:bg-zinc-50'
                    }`}
                  >
                    21 Jun (Invierno)
                  </button>
                </div>

                <div className="rounded-lg border border-zinc-200 bg-[#F8F9FA] p-3 space-y-2 text-xs">
                  <div className="flex items-center gap-1.5 font-semibold text-zinc-900">
                    <Sun className="w-3.5 h-3.5 text-amber-600" aria-hidden="true" />
                    <span>{solarResult.fechaLabel}</span>
                  </div>
                  <div className="grid grid-cols-2 gap-y-1.5 font-mono-nums text-zinc-700 pt-1">
                    <span>Amanecer: {solarResult.amanecer}</span>
                    <span>Atardecer: {solarResult.atardecer}</span>
                    <span>Luz útil: {solarResult.duracionLuz}</span>
                    <span>Altura máx: {solarResult.alturaMaxGrados}°</span>
                  </div>
                  <p className="text-zinc-600 leading-relaxed pt-1 border-t border-zinc-200">
                    {solarResult.recomendacion}
                  </p>
                </div>

                {/* Herramienta 2: Simulador Solar de Distribución y Potencia */}
                <div className="rounded-lg border border-amber-200 bg-amber-50/40 p-3.5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <Zap className="w-4 h-4 text-amber-600 shrink-0" aria-hidden="true" />
                      <h4 className="font-display text-xs font-bold text-zinc-900">
                        Simulador Fotovoltaico (620W + Inversor 12 kW)
                      </h4>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-medium text-zinc-700">Cantidad de paneles (620W):</span>
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setSolarPanelCount((p) => Math.max(2, p - 1))}
                          className="w-5 h-5 rounded bg-white border border-zinc-300 text-xs font-bold text-zinc-700 hover:bg-zinc-100 cursor-pointer"
                          aria-label="Restar un panel"
                        >
                          -
                        </button>
                        <strong className="font-mono-nums text-zinc-900 min-w-[56px] text-center">
                          {solarSystem.panelCount} paneles
                        </strong>
                        <button
                          type="button"
                          onClick={() => setSolarPanelCount((p) => Math.min(24, p + 1))}
                          className="w-5 h-5 rounded bg-white border border-zinc-300 text-xs font-bold text-zinc-700 hover:bg-zinc-100 cursor-pointer"
                          aria-label="Sumar un panel"
                        >
                          +
                        </button>
                      </div>
                    </div>
                    <input
                      type="range"
                      aria-label="Cantidad de paneles solares de 620W"
                      min={2}
                      max={24}
                      step={1}
                      value={solarPanelCount}
                      onChange={(e) => setSolarPanelCount(Number(e.target.value))}
                      className="w-full accent-amber-600 cursor-pointer"
                    />
                  </div>

                  {/* % Inversor 12 kW */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-zinc-600">
                        Potencia pico:{' '}
                        <strong className="font-mono-nums text-zinc-900">
                          {solarSystem.totalWatts.toLocaleString('es-CL')} W ({solarSystem.totalKwp}{' '}
                          kWp)
                        </strong>
                      </span>
                      <span
                        className={`font-mono-nums font-bold ${
                          solarSystem.inverterUsagePct > 100 ? 'text-amber-700' : 'text-[#2D6A4F]'
                        }`}
                      >
                        {solarSystem.inverterUsagePct}% de 12 kW
                      </span>
                    </div>
                    <svg
                      viewBox="0 0 100 6"
                      className="w-full h-1.5 rounded-full overflow-hidden block bg-zinc-200"
                      aria-label={`Uso de capacidad del inversor de 12 kW: ${solarSystem.inverterUsagePct}%`}
                    >
                      <rect x={0} y={0} width={100} height={6} fill="#E4E4E7" />
                      <rect
                        x={0}
                        y={0}
                        width={Math.min(100, solarSystem.inverterUsagePct)}
                        height={6}
                        fill={solarSystem.inverterUsagePct > 100 ? '#D97706' : '#2D6A4F'}
                      />
                    </svg>
                  </div>

                  {/* Esquema SVG del arreglo orientado al Norte dentro del polígono real */}
                  <SolarArrayPreviewSvg
                    feature={selectedFeature}
                    panelCount={solarSystem.panelCount}
                    numeroLote={selectedLote.numero_lote}
                  />

                  <div className="grid grid-cols-2 gap-2 text-[11px]">
                    <div className="rounded-md bg-white border border-amber-200 p-2">
                      <p className="text-zinc-500">Generación Verano</p>
                      <p className="font-mono-nums font-bold text-amber-900 text-xs mt-0.5">
                        ~{solarSystem.kwhVeranoDia} kWh/día
                      </p>
                      <p className="text-[10px] text-zinc-400 font-mono-nums">
                        {solarSystem.hspVerano} HSP estimadas
                      </p>
                    </div>
                    <div className="rounded-md bg-white border border-sky-200 p-2">
                      <p className="text-zinc-500">Generación Invierno</p>
                      <p className="font-mono-nums font-bold text-sky-900 text-xs mt-0.5">
                        ~{solarSystem.kwhInviernoDia} kWh/día
                      </p>
                      <p className="text-[10px] text-zinc-400 font-mono-nums">
                        {solarSystem.hspInvierno} HSP estimadas
                      </p>
                    </div>
                  </div>

                  <p className="text-[11px] text-zinc-600 leading-snug">
                    Orientación recomendada:{' '}
                    <strong className="text-zinc-900">{solarSystem.optimalAzimuthLabel}</strong> ·
                    Inclinación óptima:{' '}
                    <strong className="font-mono-nums text-zinc-900">
                      {solarSystem.optimalTiltDeg}°
                    </strong>{' '}
                    (latitud {lat.toFixed(2)}°).
                  </p>
                </div>
              </div>
            )}

            {/* Tab 3: Kit Técnico DEM */}
            {activeTab === 'dem' && (
              <div className="pt-3.5 space-y-3">
                <p className="text-xs text-zinc-500">
                  Descarga los archivos georreferenciados preliminares de este polígono:
                </p>
                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={() => descargarFichaPDF(selectedLote, selectedFeature, config)}
                    className="w-full inline-flex items-center justify-between px-3 py-2 text-xs font-medium text-zinc-800 bg-white border border-zinc-300 hover:bg-zinc-50 rounded-lg transition-colors cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-2">
                      <FileText className="w-3.5 h-3.5 text-[#2D6A4F]" aria-hidden="true" />
                      <span>Ficha Técnica + Plano (PDF)</span>
                    </span>
                    <Download className="w-3.5 h-3.5 text-zinc-400" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => descargarKML(selectedLote, selectedFeature)}
                    className="w-full inline-flex items-center justify-between px-3 py-2 text-xs font-medium text-zinc-800 bg-white border border-zinc-300 hover:bg-zinc-50 rounded-lg transition-colors cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-2">
                      <MapPin className="w-3.5 h-3.5 text-[#2D6A4F]" aria-hidden="true" />
                      <span>Polígono Google Earth (KML)</span>
                    </span>
                    <Download className="w-3.5 h-3.5 text-zinc-400" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => descargarDXF(selectedLote, selectedFeature)}
                    className="w-full inline-flex items-center justify-between px-3 py-2 text-xs font-medium text-zinc-800 bg-white border border-zinc-300 hover:bg-zinc-50 rounded-lg transition-colors cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-2">
                      <Compass className="w-3.5 h-3.5 text-[#2D6A4F]" aria-hidden="true" />
                      <span>Polígono con Cota Z AutoCAD (DXF)</span>
                    </span>
                    <Download className="w-3.5 h-3.5 text-zinc-400" aria-hidden="true" />
                  </button>
                </div>

                <div className="rounded-lg border border-zinc-200 bg-[#F8F9FA] p-3 space-y-2.5">
                  <p className="text-[11px] font-semibold text-zinc-800">
                    Solicitar Kit Técnico Completo (Planos + Factibilidad)
                  </p>
                  {kitSent ? (
                    <div className="space-y-1.5 text-xs text-emerald-900">
                      <div className="inline-flex items-center gap-1.5 font-semibold">
                        <CheckCircle2 className="w-4 h-4 text-emerald-700" aria-hidden="true" />
                        <span>Kit técnico registrado y descargado</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setKitSent(false)}
                        className="block text-[11px] text-[#2D6A4F] underline underline-offset-4 cursor-pointer"
                      >
                        Enviar otra solicitud
                      </button>
                    </div>
                  ) : (
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        setKitError(null);
                        setKitSubmitting(true);
                        try {
                          const res = await fetch('/api/leads', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({
                              proyecto_id: config?.id ?? 1,
                              nombre: kitNombre.trim(),
                              telefono: kitTelefono.trim(),
                              email: '',
                              numero_lote: selectedLote.numero_lote,
                              mensaje: `Solicitó Kit Técnico DEM/KML/DXF de Parcela #${selectedLote.numero_lote}`,
                              origen: 'kit_tecnico',
                              accion_origen: 'KIT_TECNICO',
                              vendedor_referido_email: getStoredReferralEmail(),
                            }),
                          });
                          const data = (await res.json()) as { error?: string };
                          if (!res.ok) {
                            throw new Error(data.error || 'No se pudo registrar la solicitud.');
                          }
                          descargarFichaPDF(selectedLote, selectedFeature, config);
                          setKitSent(true);
                          setKitNombre('');
                          setKitTelefono('');
                        } catch (err) {
                          setKitError(
                            err instanceof Error ? err.message : 'Error al solicitar Kit Técnico.'
                          );
                        } finally {
                          setKitSubmitting(false);
                        }
                      }}
                      className="space-y-2"
                    >
                      <input
                        type="text"
                        required
                        minLength={2}
                        value={kitNombre}
                        onChange={(e) => setKitNombre(e.target.value)}
                        placeholder="Tu nombre"
                        className="w-full px-2.5 py-1.5 text-xs bg-white border border-zinc-300 rounded-md"
                      />
                      <input
                        type="tel"
                        required
                        minLength={7}
                        value={kitTelefono}
                        onChange={(e) => setKitTelefono(e.target.value)}
                        placeholder="WhatsApp (+56 9 ...)"
                        className="w-full px-2.5 py-1.5 text-xs bg-white border border-zinc-300 rounded-md"
                      />
                      {kitError && <p className="text-[11px] font-medium text-red-700">{kitError}</p>}
                      <button
                        type="submit"
                        disabled={kitSubmitting}
                        className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 px-3 text-xs font-semibold text-white bg-[#2D6A4F] hover:bg-[#1B4332] disabled:opacity-60 rounded-md transition-colors cursor-pointer"
                      >
                        <Send className="w-3 h-3" aria-hidden="true" />
                        <span>{kitSubmitting ? 'Registrando...' : 'Solicitar Kit Técnico'}</span>
                      </button>
                    </form>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* CTA WhatsApp & Form Inquiry */}
          <div className="pt-2 space-y-2">
            <button
              type="button"
              onClick={onOpenWhatsAppModal}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-semibold text-white bg-[#25D366] hover:bg-[#1ebe5d] rounded-lg transition-colors cursor-pointer"
            >
              <MessageCircle className="w-4 h-4" aria-hidden="true" />
              <span>Consultar / Reservar por WhatsApp</span>
            </button>

            <button
              type="button"
              onClick={() => onScrollToContactForm(selectedLote.numero_lote)}
              className="w-full py-2 px-3 text-xs font-medium text-zinc-600 hover:text-zinc-900 underline underline-offset-4 cursor-pointer"
            >
              O agendar visita por correo electrónico
            </button>
          </div>
        </div>
      )}
    </aside>
  );
}
