import { useState } from 'react';
import {
  Check,
  CheckCircle2,
  Compass,
  Copy,
  Download,
  ExternalLink,
  HardDriveDownload,
  LocateFixed,
  MapPin,
  Navigation,
  RefreshCw,
  Smartphone,
  WifiOff,
  X,
} from 'lucide-react';
import type {
  AvanceObraRecord,
  DocumentoLegalRecord,
  LoteRecord,
  ParcelaFeatureCollection,
  ProjectConfig,
} from '../types/parcela';
import {
  downloadOfflineFieldPack,
  getProjectAccessCoordinates,
  OFFLINE_LANDMARKS,
  OFFLINE_ROUTE_STEPS,
  type OfflineDownloadProgress,
  type OfflineIndicatorsSnapshot,
  type OfflineTilePackMeta,
} from '../utils/offlinePack';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface OfflineFieldModalProps {
  open: boolean;
  isOnline: boolean;
  config: ProjectConfig;
  lotes: LoteRecord[];
  avances: AvanceObraRecord[];
  documentosLegales: DocumentoLegalRecord[];
  geojson: ParcelaFeatureCollection | null;
  indicadores: OfflineIndicatorsSnapshot | null;
  tilePackMeta: OfflineTilePackMeta | null;
  lastSavedAt: string | null;
  onClose: () => void;
  onTilePackComplete: (meta: OfflineTilePackMeta) => void;
  onActivateFieldGps: () => void;
}

function formatSavedDate(iso: string | null | undefined): string {
  if (!iso) return '';
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return '';
  try {
    return new Intl.DateTimeFormat('es-CL', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(ts));
  } catch {
    return '';
  }
}

export function OfflineFieldModal({
  open,
  isOnline,
  config,
  lotes,
  avances,
  documentosLegales,
  geojson,
  indicadores,
  tilePackMeta,
  lastSavedAt,
  onClose,
  onTilePackComplete,
  onActivateFieldGps,
}: OfflineFieldModalProps) {
  const [downloading, setDownloading] = useState(false);
  const [progress, setProgress] = useState<OfflineDownloadProgress | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [copiedCoords, setCopiedCoords] = useState(false);
  const [showIosGuide, setShowIosGuide] = useState(false);

  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();

  if (!open) return null;

  const accessCoords = getProjectAccessCoordinates(geojson, config);
  const savedLabel = formatSavedDate(tilePackMeta?.downloadedAt || lastSavedAt);

  const handleStartDownload = async () => {
    if (downloading) return;
    setDownloading(true);
    setDownloadError(null);
    setProgress({
      completed: 0,
      total: 1,
      percent: 4,
      phase: 'data',
      message: 'Preparando descarga geográfica...',
    });

    try {
      const meta = await downloadOfflineFieldPack({
        proyecto: {
          config,
          lotes,
          avances,
          documentos_legales: documentosLegales,
          geojson: geojson ?? { type: 'FeatureCollection', features: [] },
        },
        indicadores,
        onProgress: (nextProgress) => {
          setProgress(nextProgress);
        },
      });
      onTilePackComplete(meta);
    } catch (err) {
      setDownloadError(
        err instanceof Error
          ? err.message
          : 'No pudimos completar la descarga de teselas satelitales.'
      );
    } finally {
      setDownloading(false);
    }
  };

  const handleCopyCoordinates = async () => {
    try {
      await navigator.clipboard.writeText(accessCoords.formatted);
      setCopiedCoords(true);
      setTimeout(() => setCopiedCoords(false), 2200);
    } catch {
      setCopiedCoords(false);
    }
  };

  const isPackReady = Boolean(tilePackMeta && tilePackMeta.tileCount > 0);

  return (
    <div
      className="fixed inset-0 z-[2050] bg-stone-950/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="offline-field-modal-title"
      data-testid="offline-field-modal"
    >
      <div className="animate-spring-pop w-full max-w-2xl max-h-[92vh] bg-white rounded-3xl border border-stone-200/80 shadow-2xl flex flex-col overflow-hidden">
        {/* Editorial Studio Header */}
        <div className="px-5 sm:px-6 py-4 border-b border-stone-200/70 bg-stone-50/70 flex items-start justify-between gap-4 shrink-0">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-stone-500">
                PWA & Caché Geográfico
              </span>
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wider border ${
                  isOnline
                    ? 'bg-emerald-50 text-[#2D6A4F] border-emerald-200/80'
                    : 'bg-amber-50 text-amber-800 border-amber-200/80'
                }`}
              >
                {!isOnline && <WifiOff className="w-3 h-3" aria-hidden="true" />}
                <span>{isOnline ? 'En línea' : 'Sin señal · Caché local'}</span>
              </span>
            </div>
            <h2
              id="offline-field-modal-title"
              className="font-display text-lg sm:text-xl font-semibold text-stone-900 tracking-tight mt-1"
            >
              Modo Terreno Offline
            </h2>
            <p className="text-xs text-stone-500 mt-0.5">
              Prepara tu teléfono con el mapa satelital, parcelas y ruta de llegada antes de salir a{' '}
              {config.sector || config.comuna || 'Alto Ramírez'}.
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar Modo Terreno Offline"
            className="p-2 rounded-full text-stone-500 hover:text-stone-900 hover:bg-stone-200/60 transition-colors shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="amuley-subtle-scroll flex-1 overflow-y-auto px-5 sm:px-6 py-5 space-y-5">
          {/* Installable PWA Prompt */}
          {!isInstalled && (isInstallable || isIOS) && (
            <div className="rounded-2xl border border-stone-200/70 bg-stone-50/90 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-9 h-9 rounded-xl bg-white border border-stone-200/80 flex items-center justify-center shrink-0">
                  <Smartphone className="w-4 h-4 text-[#2D6A4F]" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-stone-900">
                    Instalar Amuley en tu pantalla de inicio
                  </p>
                  <p className="text-[11px] text-stone-500">
                    Acceso directo tipo app nativa sin navegador cuando estés en terreno.
                  </p>
                </div>
              </div>

              {isInstallable ? (
                <button
                  type="button"
                  onClick={() => void install()}
                  className="px-3.5 py-2 text-xs font-semibold text-white bg-stone-900 hover:bg-stone-800 rounded-xl transition-colors whitespace-nowrap cursor-pointer"
                >
                  Instalar App
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowIosGuide((prev) => !prev)}
                  className="px-3.5 py-2 text-xs font-semibold text-stone-800 bg-white hover:bg-stone-100 border border-stone-200/80 rounded-xl transition-colors whitespace-nowrap cursor-pointer"
                >
                  Cómo instalar en iPhone
                </button>
              )}

              {showIosGuide && isIOS && (
                <p className="w-full text-[11px] text-stone-600 bg-white border border-stone-200/70 rounded-xl px-3 py-2">
                  En Safari toca <strong>Compartir</strong> y selecciona{' '}
                  <strong>Agregar a pantalla de inicio</strong> para abrir el plano sin cobertura.
                </p>
              )}
            </div>
          )}

          {/* Section A: Download Offline Field Pack */}
          <section
            aria-labelledby="offline-pack-heading"
            className="rounded-2xl border border-stone-200/80 bg-stone-50/60 p-4 sm:p-5 space-y-4"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-stone-500">
                  Paso 1 · Caché Geográfico y Datos
                </p>
                <h3
                  id="offline-pack-heading"
                  className="font-display text-base font-semibold text-stone-900"
                >
                  Descargar Paquete del Predio para Uso Sin Señal
                </h3>
                <p className="text-xs text-stone-600 leading-relaxed">
                  Guarda en tu dispositivo las teselas satelitales (Esri World Imagery, zoom 14 al
                  17), los {lotes.length} polígonos georreferenciados, precios en UF/CLP/USD y el
                  entorno del proyecto.
                </p>
              </div>
            </div>

            {/* Progress / Status */}
            {(downloading || progress || isPackReady) && (
              <div className="rounded-xl border border-stone-200/80 bg-white p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span
                    className={`inline-flex items-center gap-1.5 font-semibold ${
                      progress?.phase === 'done' || (!downloading && isPackReady)
                        ? 'text-[#2D6A4F]'
                        : 'text-stone-800'
                    }`}
                    data-testid="offline-pack-status"
                  >
                    {progress?.phase === 'done' || (!downloading && isPackReady) ? (
                      <>
                        <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>✓ Listo para usar sin internet en terreno</span>
                      </>
                    ) : (
                      <span>{progress?.message || 'Descargando paquete...'}</span>
                    )}
                  </span>

                  <span className="font-mono-nums tabular-nums text-[11px] font-semibold text-stone-500">
                    {downloading && progress
                      ? `${progress.percent}%`
                      : tilePackMeta
                      ? `${tilePackMeta.tileCount} teselas · z14–z17`
                      : '100%'}
                  </span>
                </div>

                <div
                  className="w-full h-2 rounded-full bg-stone-100 overflow-hidden"
                  role="progressbar"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={downloading && progress ? progress.percent : isPackReady ? 100 : 0}
                >
                  <div
                    className="h-full bg-[#2D6A4F] transition-all duration-300 rounded-full"
                    style={{
                      width: `${downloading && progress ? progress.percent : isPackReady ? 100 : 0}%`,
                    }}
                  />
                </div>

                {savedLabel && !downloading && (
                  <p className="text-[11px] text-stone-500">
                    Última sincronización guardada en dispositivo: {savedLabel}
                  </p>
                )}
              </div>
            )}

            {downloadError && (
              <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl px-3 py-2">
                {downloadError}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={downloading || (!isOnline && !isPackReady)}
                onClick={handleStartDownload}
                data-testid="download-offline-pack-btn"
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white bg-[#2D6A4F] hover:bg-[#1B4332] disabled:opacity-55 rounded-xl transition-colors cursor-pointer shadow-xs"
              >
                {downloading ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" aria-hidden="true" />
                    <span>Descargando paquete...</span>
                  </>
                ) : isPackReady ? (
                  <>
                    <HardDriveDownload className="w-4 h-4" aria-hidden="true" />
                    <span>Actualizar Paquete Offline</span>
                  </>
                ) : (
                  <>
                    <Download className="w-4 h-4" aria-hidden="true" />
                    <span>Descargar Paquete del Predio</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  onClose();
                  onActivateFieldGps();
                }}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold text-stone-800 bg-white hover:bg-stone-100 border border-stone-200/80 rounded-xl transition-colors cursor-pointer"
              >
                <LocateFixed className="w-3.5 h-3.5 text-[#2D6A4F]" aria-hidden="true" />
                <span>Activar Mi GPS en terreno</span>
              </button>
            </div>
          </section>

          {/* Section B: How to Get There (Offline Route + Maps/Waze) */}
          <section
            aria-labelledby="offline-route-heading"
            className="rounded-2xl border border-stone-200/80 bg-white p-4 sm:p-5 space-y-4"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wider text-stone-500">
                  Paso 2 · Ruta Offline + Enlaces Directos
                </p>
                <h3
                  id="offline-route-heading"
                  className="font-display text-base font-semibold text-stone-900 mt-0.5"
                >
                  Cómo Llegar desde {config.comuna || 'Pichilemu'} al Portón de Acceso
                </h3>
              </div>

              {/* Copyable Coordinates */}
              <div className="flex items-center gap-2 rounded-xl border border-stone-200/80 bg-stone-50 px-3 py-1.5">
                <MapPin className="w-3.5 h-3.5 text-[#2D6A4F] shrink-0" aria-hidden="true" />
                <span className="font-mono-nums tabular-nums text-xs font-semibold text-stone-900">
                  {accessCoords.formatted}
                </span>
                <button
                  type="button"
                  onClick={handleCopyCoordinates}
                  className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium text-stone-700 hover:text-stone-900 bg-white border border-stone-200/80 rounded-lg cursor-pointer transition-colors"
                >
                  {copiedCoords ? (
                    <>
                      <Check className="w-3 h-3 text-[#2D6A4F]" aria-hidden="true" />
                      <span className="text-[#2D6A4F]">Copiado</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" aria-hidden="true" />
                      <span>Copiar</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Direct Navigation Links (Google Maps / Waze) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <a
                href={accessCoords.googleMapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-stone-900 bg-stone-50 hover:bg-stone-100 border border-stone-200/80 rounded-xl transition-colors"
              >
                <Navigation className="w-3.5 h-3.5 text-[#2D6A4F]" aria-hidden="true" />
                <span>Abrir ruta en Google Maps</span>
                <ExternalLink className="w-3 h-3 text-stone-400" aria-hidden="true" />
              </a>

              <a
                href={accessCoords.wazeUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-stone-900 bg-stone-50 hover:bg-stone-100 border border-stone-200/80 rounded-xl transition-colors"
              >
                <Compass className="w-3.5 h-3.5 text-stone-700" aria-hidden="true" />
                <span>Abrir ruta en Waze</span>
                <ExternalLink className="w-3 h-3 text-stone-400" aria-hidden="true" />
              </a>
            </div>

            {/* Step-by-step Offline Directions */}
            <div className="space-y-2">
              {OFFLINE_ROUTE_STEPS.map((item) => (
                <div
                  key={item.step}
                  className="flex items-start gap-3 rounded-xl border border-stone-200/70 bg-stone-50/70 p-3"
                >
                  <span className="w-6 h-6 rounded-full bg-stone-900 text-white text-[11px] font-mono-nums font-semibold flex items-center justify-center shrink-0 mt-0.5">
                    {item.step}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <h4 className="text-xs font-semibold text-stone-900">{item.title}</h4>
                      <span className="font-mono-nums tabular-nums text-[11px] text-stone-500">
                        {item.distanceLabel}
                      </span>
                    </div>
                    <p className="text-xs text-stone-600 leading-relaxed mt-0.5">{item.detail}</p>
                  </div>
                </div>
              ))}
            </div>

            {/* Key Landmarks */}
            <div className="rounded-xl border border-stone-200/70 bg-stone-50/50 p-3.5 space-y-2">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-stone-500">
                Puntos de referencia clave en el camino
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {OFFLINE_LANDMARKS.map((lm) => (
                  <div
                    key={lm.name}
                    className="rounded-lg bg-white border border-stone-200/70 p-2.5 space-y-1"
                  >
                    <p className="font-mono-nums tabular-nums text-[10px] font-semibold text-[#2D6A4F]">
                      {lm.kmFromCenter}
                    </p>
                    <p className="text-xs font-semibold text-stone-900 leading-snug">{lm.name}</p>
                    <p className="text-[11px] text-stone-500 leading-snug">{lm.note}</p>
                  </div>
                ))}
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
