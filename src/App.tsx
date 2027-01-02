import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Compass, Crosshair, Layers, LocateFixed } from 'lucide-react';
import { AdminAuthModal, type AdminUser } from './components/AdminAuthModal';
import { AmuleyLogo } from './components/AmuleyLogo';
import { AvancesObraSection } from './components/AvancesObraSection';
import { CarpetaLegalSection } from './components/CarpetaLegalSection';
import { ComparadorLotesModal } from './components/ComparadorLotesModal';
import { CompareBar } from './components/CompareBar';
import { ConfianzaPagoSection } from './components/ConfianzaPagoSection';
import { ContactSection } from './components/ContactSection';
import { CotizacionPdfModal } from './components/CotizacionPdfModal';
import { EntornoFilterStrip } from './components/EntornoFilterStrip';
import { EquipoAdminView } from './components/EquipoAdminView';
import { FullscreenLotRail } from './components/FullscreenLotRail';
import { HeroSection } from './components/HeroSection';
import { MapLibreMap, type BaseLayerMode, type UserGpsPosition } from './components/MapLibreMap';
import { LocationSection } from './components/LocationSection';
import { LogoDownloadModal } from './components/LogoDownloadModal';
import { OfflineFieldModal } from './components/OfflineFieldModal';
import { ParcelTableSection } from './components/ParcelTableSection';
import { ParcelMapPopup } from './components/ParcelMapPopup';
import { QuickGuideModal } from './components/QuickGuideModal';
import { Recorridos360Section } from './components/Recorridos360Section';
import { TopMarqueeStrip } from './components/TopMarqueeStrip';
import { VideosSection } from './components/VideosSection';
import { Visor360Modal } from './components/Visor360Modal';
import { AsistenteParcelas } from './components/AsistenteParcelas';
import { HuinchaSuperior, HuinchaYVisitas, useVisitasPublicas } from './components/HuinchaYVisitas';
import { WhatsAppLeadModal } from './components/WhatsAppLeadModal';
import { useOnlineStatus } from './hooks/usePWAInstall';
import {
  FALLBACK_AVANCES,
  FALLBACK_CONFIG,
  FALLBACK_GEOJSON,
  FALLBACK_LOTES,
} from './data/fallbackProyecto';
import type {
  AvanceObraRecord,
  DocumentoLegalRecord,
  EstadoLote,
  LegalDocSlotId,
  LoteRecord,
  ParcelaFeatureCollection,
  ProjectConfig,
  ProjectSummary,
  PuntoMapa360,
  TipoParcelaFilter,
} from './types/parcela';
import { getLote360Photos, type Optimized360Result } from './utils/tour360';
import { evaluarPosicionEnLoteo } from './utils/herramientas';
import {
  computeFeatureCentroid,
  DEFAULT_DOLAR_RATE,
  DEFAULT_UF_RATE,
  formatIndicatorDate,
  normalizeEstadoLote,
  normalizeNumeroLote,
} from './utils/formatters';
import { downloadAmuleyEps, downloadAmuleySvg } from './utils/logoExport';
import { shouldShowPublicProjectSwitcher } from './utils/multiProyecto';
import {
  readOfflineProyectoCache,
  saveOfflineProyectoCache,
  type OfflineTilePackMeta,
} from './utils/offlinePack';
import { matchesTipoParcela } from './utils/parcelFilters';
import { captureReferralFromUrl } from './utils/referral';
import { applyBrandTheme, applyDynamicFavicon, resolveBrandTheme } from './utils/theme';

export { applyBrandTheme };

function readProyectoParamFromUrl(): string | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  return params.get('proyecto') || params.get('proyecto_id') || null;
}

function normalizeLotesList(list: LoteRecord[]): LoteRecord[] {
  return list.map((l) => ({
    ...l,
    numero_lote: normalizeNumeroLote(l.numero_lote) || String(l.numero_lote ?? '').trim(),
    estado: normalizeEstadoLote(l.estado),
  }));
}

function normalizeGeoJsonCollection(
  geo: ParcelaFeatureCollection
): ParcelaFeatureCollection {
  return {
    type: 'FeatureCollection',
    features: (geo.features || []).map((f) => {
      const rawNum = f.properties?.numero_lote;
      const normNum = normalizeNumeroLote(rawNum) || String(rawNum ?? '').trim();
      return {
        ...f,
        properties: {
          ...f.properties,
          numero_lote: normNum,
          ...(f.properties?.estado !== undefined
            ? { estado: normalizeEstadoLote(f.properties.estado) }
            : {}),
        },
      };
    }),
  };
}

const FILTER_OPTIONS: readonly ('Todos' | EstadoLote)[] = [
  'Todos',
  'Disponible',
  'Reservado',
  'Vendido',
];

export default function App() {
  const [viewMode, setViewMode] = useState<'public' | 'admin'>('public');
  const [activeProyectoParam, setActiveProyectoParam] = useState<string | null>(() =>
    readProyectoParamFromUrl()
  );
  const [availableProyectos, setAvailableProyectos] = useState<ProjectSummary[]>([]);
  const [geojson, setGeojson] = useState<ParcelaFeatureCollection | null>(null);
  const [lotes, setLotes] = useState<LoteRecord[]>([]);
  const [avances, setAvances] = useState<AvanceObraRecord[]>(FALLBACK_AVANCES);
  const [documentosLegales, setDocumentosLegales] = useState<DocumentoLegalRecord[]>([]);
  const [config, setConfig] = useState<ProjectConfig>(FALLBACK_CONFIG);
  const [configLoaded, setConfigLoaded] = useState(false);
  const activeProyectoId = config.id ?? 1;

  useEffect(() => {
    if (!configLoaded) return;
    const themeColors = resolveBrandTheme(config);
    applyBrandTheme(themeColors);
    applyDynamicFavicon(config, themeColors);
  }, [config, configLoaded]);
  const activeProyectoIdRef = useRef<number>(activeProyectoId);
  activeProyectoIdRef.current = activeProyectoId;
  const [selectedLoteNumber, setSelectedLoteNumber] = useState<string | null>('1');
  const [preselectedInquiryLote, setPreselectedInquiryLote] = useState<string | null>('1');
  const [prefilledInquiryMsg, setPrefilledInquiryMsg] = useState<{
    id: number;
    text: string;
  } | null>(null);
  const [statusFilter, setStatusFilter] = useState<'Todos' | EstadoLote>('Todos');
  const [tipoFilter, setTipoFilter] = useState<TipoParcelaFilter>('Todas');
  const [baseLayer, setBaseLayer] = useState<BaseLayerMode>('satellite');
  const [viewMode3D, setViewMode3D] = useState(false);
  const [fitTrigger, setFitTrigger] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [indicators, setIndicators] = useState<{
    uf: { valor: number; fecha: string };
    dolar: { valor: number; fecha: string };
    fuente?: string;
  } | null>(null);

  // In-memory admin auth session (never persisted in localStorage)
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [adminUser, setAdminUser] = useState<AdminUser | null>(null);

  // Field GPS state
  const [gpsActive, setGpsActive] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [userPosition, setUserPosition] = useState<UserGpsPosition | null>(null);
  const [guidedLoteNumber, setGuidedLoteNumber] = useState<string | null>(null);
  const watchIdRef = useRef<number | null>(null);

  // Modals & comparator state
  const [modal360Open, setModal360Open] = useState(false);
  const [showTour360Layer, setShowTour360Layer] = useState(false);
  const [activeTourPin, setActiveTourPin] = useState<PuntoMapa360 | null>(null);
  const [viewerHeadingDeg, setViewerHeadingDeg] = useState(0);
  const [viewerFovDeg, setViewerFovDeg] = useState(75);
  const [activeTourCollectionId, setActiveTourCollectionId] = useState<string | null>(null);
  const [activeTourSceneId, setActiveTourSceneId] = useState<string | null>(null);
  const [whatsappModalOpen, setWhatsappModalOpen] = useState(false);
  const [activeWhatsAppLoteNumber, setActiveWhatsAppLoteNumber] = useState<string | null>(null);
  const [cotizacionModalOpen, setCotizacionModalOpen] = useState(false);
  const [activeQuoteLoteNumber, setActiveQuoteLoteNumber] = useState<string | null>(null);
  const [compareLoteNumbers, setCompareLoteNumbers] = useState<string[]>([]);
  const [comparadorOpen, setComparadorOpen] = useState(false);
  const [logoModalOpen, setLogoModalOpen] = useState(false);
  const [quickGuideOpen, setQuickGuideOpen] = useState(false);
  const [adminAuthModalOpen, setAdminAuthModalOpen] = useState(false);
  const [offlineModalOpen, setOfflineModalOpen] = useState(false);
  const [visitasModalOpen, setVisitasModalOpen] = useState(false);
  const { huincha: visitasHuincha, fechas: visitasFechas, reload: reloadVisitas } =
    useVisitasPublicas();
  const [mapPopupOpen, setMapPopupOpen] = useState(false);
  const [isMapFullscreen, setIsMapFullscreen] = useState(false);
  const [focusLoteTrigger, setFocusLoteTrigger] = useState(0);
  const logoClicksRef = useRef<number[]>([]);

  // Offline / PWA persistence state
  const isOnline = useOnlineStatus();
  const [usingOfflineCache, setUsingOfflineCache] = useState(false);
  const [offlineLastSavedAt, setOfflineLastSavedAt] = useState<string | null>(
    () => readOfflineProyectoCache(undefined, activeProyectoId)?.savedAt ?? null
  );
  const [offlineTilePack, setOfflineTilePack] = useState<OfflineTilePackMeta | null>(
    () => readOfflineProyectoCache(undefined, activeProyectoId)?.tilePack ?? null
  );

  const hydrateFromOfflineCache = useCallback((proyectoIdHint?: number): boolean => {
    const cached = readOfflineProyectoCache(
      undefined,
      proyectoIdHint ?? activeProyectoIdRef.current
    );
    if (!cached) return false;
    const normLotes = normalizeLotesList(cached.proyecto.lotes);
    const normGeo = normalizeGeoJsonCollection(cached.proyecto.geojson);
    const cachedTheme = resolveBrandTheme(cached.proyecto.config);
    applyBrandTheme(cachedTheme);
    applyDynamicFavicon(cached.proyecto.config, cachedTheme);
    setConfig(cached.proyecto.config);
    setConfigLoaded(true);
    setLotes(normLotes);
    setAvances(cached.proyecto.avances);
    setDocumentosLegales(cached.proyecto.documentos_legales || []);
    setGeojson(normGeo);
    if (cached.indicadores?.uf && cached.indicadores?.dolar) {
      setIndicators(cached.indicadores);
    }
    if (normLotes.length > 0) {
      setSelectedLoteNumber((prev) =>
        prev && normLotes.some((l) => l.numero_lote === prev) ? prev : normLotes[0].numero_lote
      );
    } else {
      setSelectedLoteNumber(null);
      setMapPopupOpen(false);
    }
    document.title = `${cached.proyecto.config.brand_name} | Plano Interactivo`;
    setOfflineLastSavedAt(cached.savedAt);
    setOfflineTilePack(cached.tilePack ?? null);
    setUsingOfflineCache(true);
    return true;
  }, []);

  const loadFallbackData = useCallback(async () => {
    let geo: ParcelaFeatureCollection = FALLBACK_GEOJSON;
    try {
      const staticGeoRes = await fetch('/data/amuley_parcelas.geojson', { cache: 'no-store' });
      if (staticGeoRes.ok) {
        geo = (await staticGeoRes.json()) as ParcelaFeatureCollection;
      }
    } catch {
      // Usar respaldo embebido
    }
    const fallbackTheme = resolveBrandTheme(FALLBACK_CONFIG);
    applyBrandTheme(fallbackTheme);
    applyDynamicFavicon(FALLBACK_CONFIG, fallbackTheme);
    setConfig(FALLBACK_CONFIG);
    setConfigLoaded(true);
    const normFallbackLotes = normalizeLotesList(FALLBACK_LOTES);
    setLotes(normFallbackLotes);
    setAvances(FALLBACK_AVANCES);
    setGeojson(normalizeGeoJsonCollection(geo));
    setSelectedLoteNumber(normFallbackLotes[0]?.numero_lote ?? '1');
    document.title = `${FALLBACK_CONFIG.brand_name} | Plano Interactivo`;
  }, []);

  const fetchAllData = useCallback(
    async (explicitParam?: string | null) => {
      setLoading(true);
      setError(null);

      const paramToFetch =
        explicitParam !== undefined ? explicitParam : readProyectoParamFromUrl() ?? activeProyectoParam;
      const previousId = activeProyectoIdRef.current;

      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        const numericHint =
          paramToFetch && /^\d+$/.test(paramToFetch) ? Number(paramToFetch) : previousId;
        const hydrated = hydrateFromOfflineCache(numericHint);
        if (!hydrated && numericHint === 1) {
          await loadFallbackData();
        }
        setLoading(false);
        return;
      }

      try {
        const apiUrl = paramToFetch
          ? `/api/proyecto?proyecto=${encodeURIComponent(paramToFetch)}`
          : '/api/proyecto';
        const res = await fetch(apiUrl, {
          cache: 'no-store',
          headers: authToken ? { Authorization: `Bearer ${authToken}` } : {},
        });
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }

        const data = (await res.json()) as {
          config?: ProjectConfig;
          proyecto_id?: number;
          proyectos?: ProjectSummary[];
          lotes?: LoteRecord[];
          avances?: AvanceObraRecord[];
          documentos_legales?: DocumentoLegalRecord[];
          geojson?: ParcelaFeatureCollection | null;
        };

        const nextConfig = data.config ?? FALLBACK_CONFIG;
        const resolvedId = Number(data.proyecto_id ?? nextConfig.id ?? 1);
        const isDefaultProject = resolvedId === 1;

        const nextLotes = normalizeLotesList(
          Array.isArray(data.lotes)
            ? data.lotes.length > 0
              ? data.lotes
              : isDefaultProject
              ? FALLBACK_LOTES
              : []
            : isDefaultProject
            ? FALLBACK_LOTES
            : []
        );
        const nextAvances = Array.isArray(data.avances)
          ? data.avances.length > 0
            ? data.avances
            : isDefaultProject
            ? FALLBACK_AVANCES
            : []
          : isDefaultProject
          ? FALLBACK_AVANCES
          : [];
        const nextDocsLegales = Array.isArray(data.documentos_legales)
          ? data.documentos_legales
          : [];

        let nextGeo = data.geojson ?? null;
        if (!nextGeo && isDefaultProject) {
          try {
            const staticGeoRes = await fetch('/data/amuley_parcelas.geojson', {
              cache: 'no-store',
            });
            if (staticGeoRes.ok) {
              nextGeo = (await staticGeoRes.json()) as ParcelaFeatureCollection;
            }
          } catch {
            nextGeo = FALLBACK_GEOJSON;
          }
        }
        const normalizedGeo = normalizeGeoJsonCollection(
          nextGeo ?? { type: 'FeatureCollection', features: [] }
        );

        const switchedProject = resolvedId !== previousId;
        if (switchedProject) {
          setMapPopupOpen(false);
          setCompareLoteNumbers([]);
          setStatusFilter('Todos');
          setTipoFilter('Todas');
          setGuidedLoteNumber(null);
          setPrefilledInquiryMsg(null);
        }

        const nextCfgWithId = { ...nextConfig, id: resolvedId };
        const loadedTheme = resolveBrandTheme(nextCfgWithId);
        applyBrandTheme(loadedTheme);
        applyDynamicFavicon(nextCfgWithId, loadedTheme);
        setConfig(nextCfgWithId);
        setConfigLoaded(true);
        if (Array.isArray(data.proyectos)) {
          setAvailableProyectos(data.proyectos);
        }
        setLotes(nextLotes);
        setAvances(nextAvances);
        setDocumentosLegales(nextDocsLegales);
        setGeojson(normalizedGeo);
        setUsingOfflineCache(false);
        document.title = `${nextConfig.brand_name} | Plano Interactivo`;

        const savedSnapshot = saveOfflineProyectoCache(
          {
            proyecto: {
              config: { ...nextConfig, id: resolvedId },
              lotes: nextLotes,
              avances: nextAvances,
              documentos_legales: nextDocsLegales,
              geojson: normalizedGeo,
            },
          },
          undefined,
          resolvedId
        );
        if (savedSnapshot) {
          setOfflineLastSavedAt(savedSnapshot.savedAt);
          setOfflineTilePack(savedSnapshot.tilePack ?? null);
        } else {
          const cachedMeta = readOfflineProyectoCache(undefined, resolvedId);
          setOfflineLastSavedAt(cachedMeta?.savedAt ?? null);
          setOfflineTilePack(cachedMeta?.tilePack ?? null);
        }

        if (nextLotes.length > 0) {
          setSelectedLoteNumber((prev) =>
            !switchedProject && prev && nextLotes.some((l) => l.numero_lote === prev)
              ? prev
              : nextLotes[0].numero_lote
          );
          setPreselectedInquiryLote(nextLotes[0].numero_lote);
        } else {
          setSelectedLoteNumber(null);
          setPreselectedInquiryLote('General');
        }

        if (switchedProject) {
          setFitTrigger((c) => c + 1);
        }
      } catch {
        const numericHint =
          paramToFetch && /^\d+$/.test(paramToFetch) ? Number(paramToFetch) : previousId;
        const hydrated = hydrateFromOfflineCache(numericHint);
        if (!hydrated && numericHint === 1) {
          await loadFallbackData();
        }
      } finally {
        setLoading(false);
        setConfigLoaded(true);
      }
    },
    [activeProyectoParam, authToken, hydrateFromOfflineCache, loadFallbackData]
  );

  const handleSwitchProyecto = useCallback(
    (slugOrId: string, options?: { syncUrl?: boolean }) => {
      const cleanParam = String(slugOrId || '').trim();
      if (!cleanParam) return;
      setActiveProyectoParam(cleanParam);
      if (options?.syncUrl !== false && typeof window !== 'undefined') {
        const nextUrl = new URL(window.location.href);
        nextUrl.searchParams.set('proyecto', cleanParam);
        window.history.pushState({ proyecto: cleanParam }, '', nextUrl.toString());
      }
      void fetchAllData(cleanParam);
    },
    [fetchAllData]
  );

  useEffect(() => {
    const onPopState = () => {
      const urlParam = readProyectoParamFromUrl();
      setActiveProyectoParam(urlParam);
      void fetchAllData(urlParam);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [fetchAllData]);

  useEffect(() => {
    captureReferralFromUrl();
    void fetchAllData();

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      const cached = readOfflineProyectoCache(undefined, activeProyectoIdRef.current);
      if (cached?.indicadores?.uf && cached?.indicadores?.dolar) {
        setIndicators(cached.indicadores);
      }
      return;
    }

    fetch('/api/indicadores', { cache: 'no-store' })
      .then((r) => {
        if (!r.ok) throw new Error('HTTP error');
        return r.json();
      })
      .then((data: any) => {
        if (data && data.uf && data.dolar) {
          const nextInd = { uf: data.uf, dolar: data.dolar, fuente: data.fuente };
          setIndicators(nextInd);
          saveOfflineProyectoCache({ indicadores: nextInd }, undefined, activeProyectoIdRef.current);
        }
      })
      .catch(() => {
        const cached = readOfflineProyectoCache(undefined, activeProyectoIdRef.current);
        if (cached?.indicadores?.uf && cached?.indicadores?.dolar) {
          setIndicators(cached.indicadores);
        }
      });
  }, [fetchAllData]);

  const ufRate = indicators?.uf?.valor ?? DEFAULT_UF_RATE;
  const dolarRate = indicators?.dolar?.valor ?? DEFAULT_DOLAR_RATE;
  const indicatorsDateLabel = formatIndicatorDate(indicators?.uf?.fecha);

  // Cleanup geolocation watcher on unmount
  useEffect(() => {
    return () => {
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
    };
  }, []);

  // Cerrar pop-up de mapa o salir de pantalla completa con tecla Escape
  useEffect(() => {
    if (!mapPopupOpen && !isMapFullscreen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (
        comparadorOpen ||
        cotizacionModalOpen ||
        whatsappModalOpen ||
        modal360Open ||
        logoModalOpen ||
        quickGuideOpen ||
        adminAuthModalOpen ||
        offlineModalOpen
      ) {
        return;
      }
      if (mapPopupOpen) {
        setMapPopupOpen(false);
      } else if (isMapFullscreen) {
        setIsMapFullscreen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    mapPopupOpen,
    isMapFullscreen,
    comparadorOpen,
    cotizacionModalOpen,
    whatsappModalOpen,
    modal360Open,
    logoModalOpen,
    quickGuideOpen,
    adminAuthModalOpen,
    offlineModalOpen,
  ]);

  const stopGps = () => {
    if (watchIdRef.current !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    setGpsActive(false);
    setGpsError(null);
    setUserPosition(null);
    setGuidedLoteNumber(null);
  };

  const startGps = () => {
    setGpsActive(true);
    setGpsError(null);

    if (!navigator.geolocation) {
      setGpsError('Tu navegador no soporta geolocalización GPS en tiempo real.');
      return;
    }

    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        setGpsError(null);
        setUserPosition({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
          simulated: false,
        });
      },
      () => {
        setGpsError('No pudimos acceder a tu GPS o el permiso fue denegado.');
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 10000 }
    );
  };

  const handleToggleGps = () => {
    if (gpsActive) {
      stopGps();
    } else {
      startGps();
    }
  };

  const handleSimulateFieldGps = () => {
    const firstCenter = computeFeatureCentroid(geojson?.features[0]);
    setGpsActive(true);
    setGpsError(null);
    setUserPosition({
      lat: firstCenter?.[0] ?? -34.41485,
      lng: firstCenter?.[1] ?? -71.986,
      accuracy: 6,
      simulated: true,
    });
  };

  const handleToggleGuideToLote = (numeroLote: string) => {
    if (guidedLoteNumber === numeroLote) {
      setGuidedLoteNumber(null);
      return;
    }
    setGuidedLoteNumber(numeroLote);
    if (!gpsActive) {
      startGps();
    }
  };

  const handleSelectTipoFilter = (tipo: TipoParcelaFilter) => {
    setTipoFilter(tipo);
    const firstMatch = lotes.find((l) => matchesTipoParcela(l, tipo));
    if (firstMatch && !matchesTipoParcela(lotesMap.get(selectedLoteNumber ?? ''), tipo)) {
      setSelectedLoteNumber(firstMatch.numero_lote);
    }
    setFitTrigger((c) => c + 1);
  };

  const handleSelectLotFromRail = (numeroLote: string) => {
    const targetLote = lotesMap.get(numeroLote);
    if (targetLote) {
      if (statusFilter !== 'Todos' && normalizeEstadoLote(targetLote.estado) !== statusFilter) {
        setStatusFilter('Todos');
      }
      if (activeTipoFilter !== 'Todas' && !matchesTipoParcela(targetLote, activeTipoFilter)) {
        setTipoFilter('Todas');
      }
    }
    setSelectedLoteNumber(numeroLote);
    setMapPopupOpen(true);
    setFocusLoteTrigger((c) => c + 1);
  };

  const lotesMap = useMemo(
    () => new Map<string, LoteRecord>(lotes.map((l) => [l.numero_lote, l])),
    [lotes]
  );

  const activeTipoFilter = useMemo<TipoParcelaFilter>(() => {
    if (!tipoFilter || tipoFilter === 'Todas') return 'Todas';
    if (lotes.length === 0) return tipoFilter;
    const exists = lotes.some((l) => matchesTipoParcela(l, tipoFilter));
    return exists ? tipoFilter : 'Todas';
  }, [lotes, tipoFilter]);

  const selectedLote = selectedLoteNumber ? lotesMap.get(selectedLoteNumber) ?? null : null;
  const selectedFeature = geojson?.features.find(
    (f) => String(f.properties?.numero_lote ?? '').trim() === selectedLoteNumber
  );

  const compareLotes = useMemo(
    () =>
      compareLoteNumbers
        .map((num) => lotesMap.get(num))
        .filter((l): l is LoteRecord => Boolean(l)),
    [compareLoteNumbers, lotesMap]
  );

  const activeWhatsAppLote = activeWhatsAppLoteNumber
    ? lotesMap.get(activeWhatsAppLoteNumber) ?? selectedLote
    : selectedLote;

  const activeQuoteLote = activeQuoteLoteNumber
    ? lotesMap.get(activeQuoteLoteNumber) ?? selectedLote
    : selectedLote;

  const activeQuoteFeature = geojson?.features.find(
    (f) => String(f.properties?.numero_lote ?? '').trim() === activeQuoteLote?.numero_lote
  );

  const handleToggleCompareLote = useCallback((numeroLote: string) => {
    setCompareLoteNumbers((prev) => {
      if (prev.includes(numeroLote)) {
        return prev.filter((n) => n !== numeroLote);
      }
      if (prev.length >= 6) {
        return prev;
      }
      return [...prev, numeroLote];
    });
  }, []);

  const gpsEvaluation = useMemo(() => {
    if (!userPosition) return null;
    return evaluarPosicionEnLoteo(
      userPosition.lat,
      userPosition.lng,
      geojson,
      guidedLoteNumber
    );
  }, [userPosition, geojson, guidedLoteNumber]);

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleSaveLote = async (numeroLote: string, patch: Partial<LoteRecord>) => {
    const res = await fetch('/api/admin/actualizar', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
      },
      body: JSON.stringify({
        tipo: 'lote',
        proyecto_id: activeProyectoId,
        numero_lote: numeroLote,
        ...patch,
      }),
    });
    const data = (await res.json()) as { lote?: LoteRecord; error?: string };
    if (!res.ok || !data.lote || !data.lote.numero_lote) {
      throw new Error(data.error || 'Error al actualizar el lote.');
    }
    const [normalizedUpdated] = normalizeLotesList([data.lote]);
    const targetNumero = normalizeNumeroLote(normalizedUpdated.numero_lote);
    setLotes((prev) =>
      prev.map((l) =>
        normalizeNumeroLote(l.numero_lote) === targetNumero ? normalizedUpdated : l
      )
    );
  };

  const handleBatchUpdateLotes = async (
    updates: Array<{ numero_lote: string; patch: Partial<LoteRecord> }>
  ): Promise<number> => {
    const res = await fetch('/api/admin/actualizar', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
      },
      body: JSON.stringify({
        tipo: 'lotes_batch',
        proyecto_id: activeProyectoId,
        updates,
      }),
    });
    const data = (await res.json()) as {
      updatedCount?: number;
      lotes?: LoteRecord[];
      error?: string;
    };
    if (res.ok && data.lotes && Array.isArray(data.lotes)) {
      setLotes(normalizeLotesList(data.lotes));
      return data.updatedCount ?? updates.length;
    }

    if (res.status === 400 && data.error?.includes('no soportado')) {
      for (const item of updates) {
        await handleSaveLote(item.numero_lote, item.patch);
      }
      return updates.length;
    }

    throw new Error(data.error || 'Error al sincronizar actualización masiva de lotes.');
  };

  const handleSaveConfig = async (patch: Partial<ProjectConfig>) => {
    const res = await fetch('/api/admin/actualizar', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
      },
      body: JSON.stringify({
        tipo: 'proyecto',
        proyecto_id: activeProyectoId,
        ...patch,
      }),
    });
    const data = (await res.json()) as { config?: ProjectConfig; error?: string };
    if (!res.ok || !data.config) {
      throw new Error(data.error || 'Error al actualizar la configuración.');
    }
    const savedCfg = data.config;
    syncProyectoConfigInState(savedCfg);
  };

  const syncProyectoConfigInState = (savedCfg: ProjectConfig) => {
    setConfig(savedCfg);
    const savedTheme = resolveBrandTheme(savedCfg);
    applyBrandTheme(savedTheme);
    applyDynamicFavicon(savedCfg, savedTheme);
    setAvailableProyectos((prev) =>
      prev.map((p) =>
        p.id === (savedCfg.id ?? activeProyectoId)
          ? {
              ...p,
              brand_name: savedCfg.brand_name,
              brand_subtitle: savedCfg.brand_subtitle,
              brand_color: savedCfg.brand_color,
              comuna: savedCfg.comuna ?? p.comuna,
              region: savedCfg.region ?? p.region,
              sector: savedCfg.sector ?? p.sector,
              dominio_personalizado: savedCfg.dominio_personalizado ?? p.dominio_personalizado,
              activo: savedCfg.activo ?? p.activo,
              logo_url: savedCfg.logo_url ?? p.logo_url,
            }
          : p
      )
    );
  };

  const handleUploadGeoJson = async (
    payload: ParcelaFeatureCollection,
    options?: { syncSuperficie?: boolean; pruneMissing?: boolean }
  ): Promise<number> => {
    const res = await fetch('/api/admin/actualizar', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
      },
      body: JSON.stringify({
        tipo: 'geojson',
        proyecto_id: activeProyectoId,
        geojson: payload,
        sync_superficie: Boolean(options?.syncSuperficie),
        prune_missing: Boolean(options?.pruneMissing),
      }),
    });
    const data = (await res.json()) as {
      ok?: boolean;
      count?: number;
      geojson?: ParcelaFeatureCollection;
      lotes?: LoteRecord[];
      centro_lat?: number;
      centro_lng?: number;
      error?: string;
      detail?: string;
    };
    if (!res.ok || !data.geojson || !data.lotes) {
      const msg = data.detail && !data.error?.includes(data.detail)
        ? `${data.error || 'Error'} (${data.detail})`
        : data.error || 'Error al procesar el archivo GeoJSON.';
      throw new Error(msg);
    }
    const normalizedGeo = normalizeGeoJsonCollection(data.geojson);
    const normalizedLotes = normalizeLotesList(data.lotes);
    setGeojson(normalizedGeo);
    setLotes(normalizedLotes);
    if (
      typeof data.centro_lat === 'number' &&
      typeof data.centro_lng === 'number' &&
      Number.isFinite(data.centro_lat) &&
      Number.isFinite(data.centro_lng)
    ) {
      setConfig((prev) => ({
        ...prev,
        centro_lat: data.centro_lat,
        centro_lng: data.centro_lng,
      }));
    }
    if (normalizedLotes.length > 0) {
      setSelectedLoteNumber(normalizedLotes[0].numero_lote);
    }
    setFitTrigger((c) => c + 1);
    return data.count ?? normalizedGeo.features.length;
  };

  const handleSaveAvance = async (payload: {
    id?: string;
    titulo: string;
    fecha: string;
    descripcion: string;
    imagen_url: string;
    orden: number;
  }) => {
    const res = await fetch('/api/admin/actualizar', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
      },
      body: JSON.stringify({
        tipo: 'avance_upsert',
        proyecto_id: activeProyectoId,
        ...payload,
      }),
    });
    const data = (await res.json()) as { avances?: AvanceObraRecord[]; error?: string };
    if (!res.ok || !data.avances) {
      throw new Error(data.error || 'Error al guardar el hito.');
    }
    setAvances(data.avances);
  };

  const handleDeleteAvance = async (id: string) => {
    const res = await fetch('/api/admin/actualizar', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
      },
      body: JSON.stringify({
        tipo: 'avance_delete',
        proyecto_id: activeProyectoId,
        id,
      }),
    });
    const data = (await res.json()) as { avances?: AvanceObraRecord[]; error?: string };
    if (!res.ok || !data.avances) {
      throw new Error(data.error || 'Error al eliminar el hito.');
    }
    setAvances(data.avances);
  };

  const handleUploadAvanceMedia = async (file: File): Promise<string> => {
    const buffer = await file.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    let binary = '';
    for (let i = 0; i < bytes.length; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    const base64Data = btoa(binary);

    const res = await fetch('/api/admin/actualizar', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
      },
      body: JSON.stringify({
        tipo: 'avance_upload_media',
        proyecto_id: activeProyectoId,
        filename: file.name,
        contentType: file.type || 'image/jpeg',
        base64Data,
      }),
    });
    const data = (await res.json()) as { url?: string; error?: string };
    if (!res.ok || !data.url) {
      throw new Error(data.error || 'Error al subir la fotografía.');
    }
    return data.url;
  };

  const handleUploadLegalDoc = async (payload: {
    tipo_doc: LegalDocSlotId;
    filename: string;
    base64Data: string;
    fecha_emision: string;
  }) => {
    const res = await fetch('/api/admin/actualizar', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
      },
      body: JSON.stringify({
        tipo: 'legal_doc_upload',
        proyecto_id: activeProyectoId,
        ...payload,
      }),
    });
    const data = (await res.json()) as {
      documentos_legales?: DocumentoLegalRecord[];
      error?: string;
    };
    if (!res.ok || !data.documentos_legales) {
      throw new Error(data.error || 'Error al subir el documento legal.');
    }
    setDocumentosLegales(data.documentos_legales);
  };

  const handleDeleteLegalDoc = async (tipo_doc: LegalDocSlotId) => {
    const res = await fetch('/api/admin/actualizar', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
      },
      body: JSON.stringify({
        tipo: 'legal_doc_delete',
        proyecto_id: activeProyectoId,
        tipo_doc,
      }),
    });
    const data = (await res.json()) as {
      documentos_legales?: DocumentoLegalRecord[];
      error?: string;
    };
    if (!res.ok || !data.documentos_legales) {
      throw new Error(data.error || 'Error al eliminar el documento legal.');
    }
    setDocumentosLegales(data.documentos_legales);
  };

  const handleLogout = useCallback(() => {
    setAuthToken(null);
    setAdminUser(null);
    setViewMode('public');
  }, []);

  const handleLogoTripleClick = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const now = Date.now();
    const recent = logoClicksRef.current.filter((ts) => now - ts < 1000);
    recent.push(now);
    logoClicksRef.current = recent;
    if (recent.length >= 3) {
      logoClicksRef.current = [];
      if (authToken && adminUser) {
        setViewMode('admin');
      } else {
        setAdminAuthModalOpen(true);
      }
    }
  };

  if (viewMode === 'admin') {
    return (
      <>
        <EquipoAdminView
          lotes={lotes}
          avances={avances}
          documentosLegales={documentosLegales}
          geojson={geojson}
          config={config}
          proyectos={availableProyectos}
          authToken={authToken}
          adminUser={adminUser}
          ufRate={ufRate}
          dolarRate={dolarRate}
          ufFecha={indicators?.uf?.fecha}
          onAuthSuccess={(token, user) => {
            setAuthToken(token);
            setAdminUser(user);
          }}
          onLogout={handleLogout}
          onBackToMap={() => setViewMode('public')}
          onSelectProyecto={(slugOrId) => handleSwitchProyecto(slugOrId, { syncUrl: true })}
          onProjectCreated={(newProyecto, updatedList) => {
            const createdId = Number(newProyecto.id ?? 1);
            const nextParam = newProyecto.slug || String(createdId);
            setAvailableProyectos(updatedList);
            setActiveProyectoParam(nextParam);
            if (typeof window !== 'undefined') {
              const nextUrl = new URL(window.location.href);
              nextUrl.searchParams.set('proyecto', nextParam);
              window.history.pushState({ proyecto: nextParam }, '', nextUrl.toString());
            }
            setConfig({ ...newProyecto, id: createdId });
            setLotes([]);
            setAvances([]);
            setDocumentosLegales([]);
            setGeojson({ type: 'FeatureCollection', features: [] });
            setSelectedLoteNumber(null);
            setMapPopupOpen(false);
            setCompareLoteNumbers([]);
            setStatusFilter('Todos');
            setTipoFilter('Todas');
            setGuidedLoteNumber(null);
            setPreselectedInquiryLote('General');
            setFitTrigger((c) => c + 1);
            document.title = `${newProyecto.brand_name} | Plano Interactivo`;
          }}
          onProjectDeleted={(deletedId, updatedList) => {
            setAvailableProyectos(updatedList);
            if (String(activeProyectoId) === String(deletedId)) {
              const fallbackProj = updatedList.find((p) => p.id === 1) ?? updatedList[0];
              if (fallbackProj) {
                void handleSwitchProyecto(fallbackProj.slug || String(fallbackProj.id), {
                  syncUrl: true,
                });
              }
            }
          }}
          onSaveLote={handleSaveLote}
          onBatchUpdateLotes={handleBatchUpdateLotes}
          onSaveConfig={handleSaveConfig}
          onConfigUpdated={syncProyectoConfigInState}
          onUploadGeoJson={handleUploadGeoJson}
          onSaveAvance={handleSaveAvance}
          onDeleteAvance={handleDeleteAvance}
          onUploadAvanceMedia={handleUploadAvanceMedia}
          onUploadLegalDoc={handleUploadLegalDoc}
          onDeleteLegalDoc={handleDeleteLegalDoc}
          onUploadTour360Media={async (optimized: Optimized360Result) => {
            if (!authToken) throw new Error('Sesión administrativa requerida.');
            const query = activeProyectoId ? `?proyecto_id=${encodeURIComponent(String(activeProyectoId))}` : '';
            const res = await fetch(`/api/admin/actualizar${query}`, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${authToken}`,
              },
              body: JSON.stringify({
                tipo: 'tour360_upload_media',
                proyecto_id: activeProyectoId,
                filename: optimized.filename,
                contentType: optimized.contentType,
                base64Data: optimized.base64Data,
              }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok || !data?.url) {
              throw new Error(data?.error || 'No se pudo subir la fotografía 360° a R2.');
            }
            return { url: String(data.url), r2_key: data.r2_key ? String(data.r2_key) : undefined };
          }}
          onApplyAiMedia={(result) => {
            if (result.target === 'portada') {
              const nextHero = result.hero_image_url || result.url;
              setConfig((prev) => ({
                ...prev,
                hero_image_url: nextHero,
              }));
            } else if (result.target === 'parcela' && result.lote) {
              const [norm] = normalizeLotesList([result.lote]);
              setLotes((prev) =>
                prev.map((l) => (l.numero_lote === norm.numero_lote ? norm : l))
              );
            }
          }}
          onLotesUpdated={(updatedLotes) => {
            if (Array.isArray(updatedLotes) && updatedLotes.length > 0) {
              const nextLotes = normalizeLotesList(updatedLotes);
              setLotes(nextLotes);
              const savedSnapshot = saveOfflineProyectoCache(
                {
                  proyecto: {
                    config,
                    lotes: nextLotes,
                    avances,
                    documentos_legales: documentosLegales,
                    geojson: geojson ?? { type: 'FeatureCollection', features: [] },
                  },
                },
                undefined,
                activeProyectoIdRef.current
              );
              if (savedSnapshot) {
                setOfflineLastSavedAt(savedSnapshot.savedAt);
                setOfflineTilePack(savedSnapshot.tilePack ?? null);
              }
            }
          }}
          onOpenLogoModal={() => setLogoModalOpen(true)}
        />
        <LogoDownloadModal open={logoModalOpen} onClose={() => setLogoModalOpen(false)} />
      </>
    );
  }

  const showPublicProjectSwitcher = shouldShowPublicProjectSwitcher(availableProyectos);
  const activePublicProjects = availableProyectos.filter((p) => p.activo !== false);

  // Carga limpia sin parpadeos (FOUC): pantalla neutra hasta recibir configuración real desde D1
  if (!configLoaded) {
    return (
      <div
        className="min-h-screen flex flex-col bg-[#F4F4F5] text-zinc-900"
        aria-busy="true"
        aria-label="Cargando proyecto..."
      >
        <div className="h-8 w-full bg-zinc-200/90 animate-pulse" />
        <div className="mx-auto mt-4 w-[calc(100%-2rem)] max-w-6xl h-16 rounded-full bg-white/90 border border-zinc-200/80 shadow-xs px-6 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-zinc-200 animate-pulse" />
            <div className="w-32 h-4 rounded bg-zinc-200 animate-pulse" />
          </div>
          <div className="hidden md:flex items-center gap-6">
            <div className="w-14 h-3 rounded bg-zinc-200 animate-pulse" />
            <div className="w-14 h-3 rounded bg-zinc-200 animate-pulse" />
            <div className="w-16 h-3 rounded bg-zinc-200 animate-pulse" />
            <div className="w-16 h-3 rounded bg-zinc-200 animate-pulse" />
          </div>
          <div className="w-24 h-8 rounded-full bg-zinc-200 animate-pulse" />
        </div>
        <div className="flex-1 flex flex-col items-center justify-center px-6 py-16 gap-5">
          <div className="w-40 h-6 rounded-full bg-zinc-200 animate-pulse" />
          <div className="w-16 h-16 rounded-full bg-zinc-200 animate-pulse" />
          <div className="w-full max-w-xl h-12 rounded-xl bg-zinc-200 animate-pulse" />
          <div className="w-full max-w-md h-5 rounded-lg bg-zinc-200/80 animate-pulse" />
          <div className="flex items-center gap-3 pt-2">
            <div className="w-48 h-11 rounded-xl bg-zinc-300/80 animate-pulse" />
            <div className="w-48 h-11 rounded-xl bg-zinc-200 animate-pulse" />
          </div>
        </div>
        <div className="max-w-6xl w-full mx-auto px-6 pb-8 grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="h-20 rounded-2xl bg-white border border-zinc-200/70 animate-pulse" />
          <div className="h-20 rounded-2xl bg-white border border-zinc-200/70 animate-pulse" />
          <div className="h-20 rounded-2xl bg-white border border-zinc-200/70 animate-pulse" />
          <div className="h-20 rounded-2xl bg-white border border-zinc-200/70 animate-pulse" />
        </div>
      </div>
    );
  }

  return (
    <div
      className="min-h-screen flex flex-col"
      style={{
        backgroundColor: 'var(--brand-bg, #FAFAF9)',
        color: 'var(--brand-text, #18181B)',
      }}
    >
      <TopMarqueeStrip text={config.marquee_text} />
      <HuinchaSuperior
        huincha={visitasHuincha}
        onOpenModal={() => setVisitasModalOpen(true)}
      />

      <header
        className="sticky top-3 z-40 w-[calc(100%-1rem)] sm:w-[calc(100%-2rem)] max-w-6xl mx-auto mt-3 rounded-full backdrop-blur-xl border border-black/10 shadow-lg"
        style={{
          backgroundColor: 'color-mix(in srgb, var(--header-bg, #FFFFFF) 90%, transparent)',
          color: 'var(--brand-text, #18181B)',
        }}
      >
        <div className="px-3.5 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-4">
          <div className="inline-flex items-center gap-1.5 sm:gap-3 shrink-0">
            <span
              onClick={handleLogoTripleClick}
              className="inline-flex items-center justify-center shrink-0 select-none cursor-default"
            >
              <AmuleyLogo
                className="w-[30px] h-[30px] sm:w-[38px] sm:h-[38px] shrink-0 text-xs sm:text-sm"
                alt={config.brand_name}
                logoUrl={config.logo_url || config.logo_data_url}
                logoDataUrl={config.logo_data_url}
                brandName={config.brand_name}
                slug={config.slug}
                brandColor={config.brand_color}
              />
            </span>
            <a
              href="#plano"
              className="font-display text-sm sm:text-base lg:text-lg font-bold tracking-tight text-stone-900 whitespace-nowrap shrink-0"
            >
              <span className="hidden sm:inline">{config.brand_name}</span>
              <span className="sm:hidden max-w-[105px] truncate inline-block align-bottom">
                {config.brand_name}
              </span>
            </a>

            {showPublicProjectSwitcher && (
              <div className="inline-flex items-center shrink-0">
                <select
                  aria-label="Cambiar parcelación"
                  data-testid="public-project-switcher"
                  value={config.slug || String(activeProyectoId)}
                  onChange={(e) => handleSwitchProyecto(e.target.value, { syncUrl: true })}
                  className="max-w-[130px] sm:max-w-[185px] truncate text-[11px] sm:text-xs font-semibold bg-stone-100/95 hover:bg-stone-200/80 text-stone-800 border border-stone-200/80 rounded-full px-2.5 sm:px-3 py-1 sm:py-1.5 transition-colors cursor-pointer focus:outline-none focus:border-[#2D6A4F]"
                >
                  {activePublicProjects.map((proj) => (
                    <option key={proj.id} value={proj.slug || String(proj.id)}>
                      {proj.brand_name}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <nav
            aria-label="Navegación principal"
            className="hidden md:flex items-center gap-5 lg:gap-7 text-sm font-medium text-stone-600"
          >
            <a
              href="#plano"
              className="hover:text-stone-900 hover:underline underline-offset-4 whitespace-nowrap shrink-0"
            >
              Plano
            </a>
            <a
              href="#parcelas"
              className="hover:text-stone-900 hover:underline underline-offset-4 whitespace-nowrap shrink-0"
            >
              Valores
            </a>
            <a
              href="#avances"
              className="hover:text-stone-900 hover:underline underline-offset-4 whitespace-nowrap shrink-0"
            >
              Avances
            </a>
            <a
              href="#confianza"
              className="hover:text-stone-900 hover:underline underline-offset-4 whitespace-nowrap shrink-0"
            >
              Respaldo
            </a>
          </nav>

          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            {indicators && (
              <div
                title={
                  indicators.fuente
                    ? `Fuente: ${indicators.fuente}${indicatorsDateLabel ? ` · Fecha: ${indicatorsDateLabel}` : ''}`
                    : undefined
                }
                className="hidden xl:flex items-center gap-2.5 text-xs text-stone-500 px-2 py-1"
              >
                <span>
                  UF:{' '}
                  <strong className="font-mono-nums tabular-nums text-stone-800">
                    ${indicators.uf.valor.toLocaleString('es-CL')}
                  </strong>
                </span>
                <span className="text-stone-300">|</span>
                <span>
                  USD:{' '}
                  <strong className="font-mono-nums tabular-nums text-stone-800">
                    ${indicators.dolar.valor.toLocaleString('es-CL')}
                  </strong>
                </span>
                {indicatorsDateLabel && (
                  <>
                    <span className="text-stone-300">|</span>
                    <span className="text-[11px] text-stone-400 font-mono-nums tabular-nums">
                      {indicatorsDateLabel}
                    </span>
                  </>
                )}
              </div>
            )}
            <button
              type="button"
              onClick={() => setQuickGuideOpen(true)}
              title="Guía rápida de uso"
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-[11px] sm:text-xs font-medium bg-stone-100/90 hover:bg-stone-200/80 text-stone-700 border border-stone-200/70 rounded-full transition-all duration-200 hover:scale-[1.03] active:scale-[0.96] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span className="hidden sm:inline">❓ Guía Rápida</span>
              <span className="sm:hidden">❓</span>
            </button>
            <button
              type="button"
              onClick={() => setOfflineModalOpen(true)}
              data-testid="open-offline-modal-btn"
              className="relative inline-flex items-center gap-1.5 px-2.5 sm:px-3.5 py-1.5 text-[11px] sm:text-xs font-medium bg-stone-900 hover:bg-stone-800 text-white rounded-full transition-all duration-200 hover:scale-[1.03] active:scale-[0.96] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span className="hidden sm:inline">📥 Modo Terreno Offline</span>
              <span className="sm:hidden">📥 Offline</span>
              {offlineTilePack && (
                <span
                  className="w-2 h-2 rounded-full bg-emerald-400 shrink-0"
                  title="Paquete offline guardado en el dispositivo"
                  aria-hidden="true"
                />
              )}
            </button>
            <button
              type="button"
              onClick={handleToggleGps}
              className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3.5 py-1.5 text-[11px] sm:text-xs font-semibold rounded-full transition-all duration-200 hover:scale-[1.03] active:scale-[0.96] whitespace-nowrap shrink-0 cursor-pointer ${
                gpsActive
                  ? 'bg-stone-900 text-white'
                  : 'bg-[#2D6A4F] hover:bg-[#1B4332] text-white'
              }`}
            >
              <LocateFixed className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">
                {gpsActive ? 'GPS Activo' : 'Mi GPS en terreno'}
              </span>
              <span className="sm:hidden">{gpsActive ? 'GPS' : 'Mi GPS'}</span>
            </button>
          </div>
        </div>
      </header>

      {(!isOnline || usingOfflineCache) && (
        <div
          role="status"
          data-testid="offline-mode-capsule"
          className="fixed top-[84px] left-1/2 -translate-x-1/2 z-40 max-w-[calc(100%-24px)] pointer-events-none"
        >
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full backdrop-blur-md bg-stone-900/88 text-stone-100 border border-white/15 shadow-lg text-xs font-medium whitespace-nowrap">
            <span>📡 Modo Sin Señal (Datos guardados en dispositivo)</span>
          </div>
        </div>
      )}

      <main className="flex-1">
        <HeroSection
          config={config}
          lotes={lotes}
          ufRate={ufRate}
          onScrollToMasterplan={() => scrollToSection('plano')}
          onOpenWhatsApp={() => {
            setActiveWhatsAppLoteNumber(
              selectedLote?.numero_lote ?? lotes[0]?.numero_lote ?? null
            );
            setWhatsappModalOpen(true);
          }}
        />

        <section
          id="plano"
          className="scroll-mt-16 py-12 lg:py-20 bg-[#FAFAF9] border-b border-stone-200/70"
        >
          <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8">
            <div
              className={
                isMapFullscreen
                  ? 'fixed inset-0 z-50 w-screen h-screen rounded-none bg-stone-200'
                  : 'relative z-0 w-full h-[82vh] min-h-[680px] sm:h-[75vh] sm:min-h-[540px] rounded-3xl overflow-hidden bg-stone-200 shadow-[0_20px_50px_-12px_rgba(28,25,23,0.12)] border border-stone-200/80'
              }
            >
              {loading && !geojson ? (
                <div className="w-full h-full flex items-center justify-center text-sm text-stone-600">
                  Cargando plano satelital y polígonos...
                </div>
              ) : (
                <MapLibreMap
                  geojson={geojson}
                  lotesMap={lotesMap}
                  selectedLoteNumber={selectedLoteNumber}
                  statusFilter={statusFilter}
                  tipoFilter={activeTipoFilter}
                  baseLayer={baseLayer}
                  viewMode3D={viewMode3D}
                  fitTrigger={fitTrigger}
                  focusLoteTrigger={focusLoteTrigger}
                  isFullscreen={isMapFullscreen}
                  ufRate={ufRate}
                  userPosition={userPosition}
                  guidedLoteNumber={guidedLoteNumber}
                  centroLat={config.centro_lat}
                  centroLng={config.centro_lng}
                  puntosMapa360={config.contenido_web?.puntos_mapa_360 ?? []}
                  showTour360Layer={showTour360Layer}
                  activeTourPinId={activeTourPin?.id ?? null}
                  viewerHeadingDeg={viewerHeadingDeg}
                  viewerFovDeg={viewerFovDeg}
                  onSelectTourPin={(pin) => {
                    setActiveTourPin(pin);
                    setViewerHeadingDeg(pin.north_offset || 0);
                  }}
                  onSelectLote={(num) => {
                    setSelectedLoteNumber(num);
                    setMapPopupOpen(true);
                    setFocusLoteTrigger((c) => c + 1);
                  }}
                />
              )}

              {/* Floating Pill Controls */}
              <div className="absolute top-4 inset-x-4 z-[900] flex flex-wrap items-center justify-between gap-2 pointer-events-none">
                <div className="pointer-events-auto inline-flex items-center gap-1 p-1 rounded-full backdrop-blur-md bg-stone-900/75 text-white border border-white/15 shadow-lg">
                  <button
                    type="button"
                    onClick={() => setViewMode3D((prev) => !prev)}
                    aria-pressed={viewMode3D}
                    className={`px-3.5 py-1.5 text-xs font-medium rounded-full transition-all duration-200 hover:scale-[1.03] active:scale-[0.96] whitespace-nowrap cursor-pointer ${
                      viewMode3D
                        ? 'bg-[#2D6A4F] text-white shadow-xs'
                        : 'text-white/90 hover:bg-white/15'
                    }`}
                  >
                    {viewMode3D ? '🗺️ Vista 2D Plano' : '🏔️ Vista 3D Relieve'}
                  </button>

                  <button
                    type="button"
                    onClick={() => setIsMapFullscreen((prev) => !prev)}
                    aria-pressed={isMapFullscreen}
                    className={`px-3.5 py-1.5 text-xs font-medium rounded-full transition-all duration-200 hover:scale-[1.03] active:scale-[0.96] whitespace-nowrap cursor-pointer ${
                      isMapFullscreen
                        ? 'bg-white text-stone-900'
                        : 'text-white/90 hover:bg-white/15'
                    }`}
                  >
                    {isMapFullscreen ? '✕ Salir de Pantalla Completa' : '⛶ Ampliar Mapa'}
                  </button>
                </div>

                <div className="pointer-events-auto flex flex-wrap items-center gap-2">
                  <div className="hidden sm:inline-flex items-center gap-1 p-1 rounded-full backdrop-blur-md bg-white/90 text-stone-800 border border-white/60 shadow-lg">
                    {FILTER_OPTIONS.map((option) => (
                      <button
                        key={option}
                        type="button"
                        onClick={() => setStatusFilter(option)}
                        className={`px-3 py-1.5 text-xs font-medium rounded-full transition-all duration-200 hover:scale-[1.03] active:scale-[0.96] whitespace-nowrap cursor-pointer ${
                          statusFilter === option
                            ? 'bg-stone-900 text-white'
                            : 'text-stone-700 hover:bg-stone-200/60'
                        }`}
                      >
                        {option}
                      </button>
                    ))}
                  </div>

                  <div className="inline-flex items-center gap-1 p-1 rounded-full backdrop-blur-md bg-white/90 text-stone-800 border border-white/60 shadow-lg">
                    <button
                      type="button"
                      onClick={() =>
                        setBaseLayer((prev) => (prev === 'satellite' ? 'street' : 'satellite'))
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-stone-800 hover:bg-stone-200/60 rounded-full transition-all duration-200 hover:scale-[1.03] active:scale-[0.96] whitespace-nowrap cursor-pointer"
                    >
                      <Layers className="w-3.5 h-3.5 text-stone-600" aria-hidden="true" />
                      <span>{baseLayer === 'satellite' ? 'Satélite' : 'Mapa Vial'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setFitTrigger((c) => c + 1)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-stone-800 hover:bg-stone-200/60 rounded-full transition-all duration-200 hover:scale-[1.03] active:scale-[0.96] whitespace-nowrap cursor-pointer"
                    >
                      <Crosshair className="w-3.5 h-3.5 text-stone-600" aria-hidden="true" />
                      <span>Centrar</span>
                    </button>

                    {(config.contenido_web?.puntos_mapa_360?.length ?? 0) > 0 && (
                      <button
                        type="button"
                        data-testid="toggle-tour360-layer"
                        aria-pressed={showTour360Layer}
                        onClick={() => {
                          setShowTour360Layer((prev) => {
                            if (prev) setActiveTourPin(null);
                            return !prev;
                          });
                        }}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-full transition-all duration-200 hover:scale-[1.03] active:scale-[0.96] whitespace-nowrap cursor-pointer ${
                          showTour360Layer
                            ? 'bg-[#2D6A4F] text-white'
                            : 'text-stone-800 hover:bg-stone-200/60'
                        }`}
                      >
                        <Compass className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Capa Tour 360°</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {(gpsActive || gpsError) && (
                <div
                  className={`absolute top-28 sm:top-16 right-3 z-[920] max-w-[calc(100%-24px)] sm:max-w-xs backdrop-blur-md bg-white/92 text-stone-800 border border-white/60 rounded-2xl shadow-lg px-4 py-2.5 text-xs space-y-1 ${
                    isMapFullscreen ? 'sm:right-28' : 'sm:right-4'
                  }`}
                >
                  {gpsError ? (
                    <div className="space-y-1.5">
                      <p className="text-amber-900 font-medium">{gpsError}</p>
                      <button
                        type="button"
                        onClick={handleSimulateFieldGps}
                        className="text-xs font-semibold text-[#2D6A4F] underline underline-offset-4 cursor-pointer"
                      >
                        Probar con posición simulada en terreno
                      </button>
                    </div>
                  ) : userPosition && gpsEvaluation ? (
                    <>
                      <p className="font-semibold text-stone-900" data-testid="gps-status-text">
                        {gpsEvaluation.insideLote
                          ? `Estás dentro de Parcela #${gpsEvaluation.insideLote}`
                          : gpsEvaluation.nearestLote && gpsEvaluation.distanceMeters !== null
                          ? `A ${gpsEvaluation.distanceMeters} m dirección ${gpsEvaluation.compassLabel} de Parcela #${gpsEvaluation.nearestLote}`
                          : 'GPS activo en terreno'}
                      </p>
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-mono-nums tabular-nums text-[11px] text-stone-500">
                          {userPosition.lat.toFixed(5)}, {userPosition.lng.toFixed(5)} · ±
                          {Math.round(userPosition.accuracy)} m
                        </p>
                        {gpsEvaluation.insideLote && (
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedLoteNumber(gpsEvaluation.insideLote);
                              setMapPopupOpen(true);
                            }}
                            className="text-[11px] font-semibold text-[#2D6A4F] hover:underline whitespace-nowrap cursor-pointer"
                          >
                            Ver ficha
                          </button>
                        )}
                      </div>
                    </>
                  ) : (
                    <p className="text-stone-600">Obteniendo señal GPS de alta precisión...</p>
                  )}
                </div>
              )}

              <ParcelMapPopup
                key={selectedLote?.numero_lote ?? 'none'}
                open={mapPopupOpen}
                lote={selectedLote}
                lotes={lotes}
                feature={selectedFeature}
                config={config}
                compareLoteNumbers={compareLoteNumbers}
                guidedLoteNumber={guidedLoteNumber}
                ufRate={ufRate}
                dolarRate={dolarRate}
                onClose={() => setMapPopupOpen(false)}
                onToggleCompareLote={handleToggleCompareLote}
                onOpenComparator={() => setComparadorOpen(true)}
                onOpenCotizacionPdf={() => {
                  if (selectedLote) {
                    setActiveQuoteLoteNumber(selectedLote.numero_lote);
                    setCotizacionModalOpen(true);
                  }
                }}
                onOpenWhatsAppModal={() => {
                  setActiveWhatsAppLoteNumber(selectedLote?.numero_lote ?? null);
                  setWhatsappModalOpen(true);
                }}
                onOpen360={() => setModal360Open(true)}
                onToggleGuideToLote={handleToggleGuideToLote}
                onScrollToContactForm={(num, prefillMessage) => {
                  setMapPopupOpen(false);
                  setIsMapFullscreen(false);
                  setPreselectedInquiryLote(num);
                  if (prefillMessage) {
                    setPrefilledInquiryMsg({ id: Date.now(), text: prefillMessage });
                  }
                  scrollToSection('visita');
                }}
              />

              {/* Fullscreen Right Floating Lot Rail */}
              <FullscreenLotRail
                open={isMapFullscreen}
                lotes={lotes}
                selectedLoteNumber={selectedLoteNumber}
                onSelectLote={handleSelectLotFromRail}
              />

              {/* Legend Pill */}
              <div
                className={`absolute bottom-11 sm:bottom-4 left-3 sm:left-4 z-[900] backdrop-blur-md bg-white/90 text-stone-800 border border-white/60 shadow-lg px-3 sm:px-4 py-1.5 sm:py-2 rounded-full items-center gap-2.5 sm:gap-4 text-[11px] sm:text-xs font-medium ${
                  mapPopupOpen || compareLoteNumbers.length > 0 ? 'hidden sm:flex' : 'flex'
                }`}
              >
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#22C55E]" aria-hidden="true" />
                  <span>Disponible</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#EAB308]" aria-hidden="true" />
                  <span>Reservada</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#EF4444]" aria-hidden="true" />
                  <span>Vendida</span>
                </span>
              </div>

              {error && (
                <div className="absolute top-16 left-4 right-4 z-[900] p-3 rounded-2xl bg-red-50/95 backdrop-blur-md border border-red-200 text-xs text-red-800">
                  {error}
                </div>
              )}
            </div>
          </div>
        </section>

        {/* 1. Filtros rápidos por Tipo de Parcela ("Elige tu entorno") */}
        <EntornoFilterStrip
          lotes={lotes}
          selectedTipo={activeTipoFilter}
          onSelectTipo={handleSelectTipoFilter}
        />

        {/* Tabla de Inventario sincronizada con filtro */}
        <ParcelTableSection
          lotes={lotes}
          selectedLoteNumber={selectedLoteNumber}
          tipoFilter={activeTipoFilter}
          ufRate={ufRate}
          dolarRate={dolarRate}
          onResetTipoFilter={() => handleSelectTipoFilter('Todas')}
          onSelectLoteAndFocusMap={(num) => {
            setSelectedLoteNumber(num);
            setMapPopupOpen(true);
            setFocusLoteTrigger((c) => c + 1);
            scrollToSection('plano');
          }}
        />

        {/* 2. Bitácora Visual "Avance de Obra y Urbanización" */}
        <AvancesObraSection avances={avances} config={config} />

        {/* Recorridos Virtuales 360° por Colecciones */}
        <Recorridos360Section
          recorridos={config.contenido_web?.recorridos_360}
          brandName={config.brand_name}
          titulo={config.contenido_web?.recorridos_360_titulo}
          bajada={config.contenido_web?.recorridos_360_bajada}
          activeTourId={activeTourCollectionId}
          activeSceneId={activeTourSceneId}
          onOpenTour={(tourId, sceneId) => {
            setActiveTourCollectionId(tourId);
            setActiveTourSceneId(sceneId || null);
          }}
          onCloseTour={() => {
            setActiveTourCollectionId(null);
            setActiveTourSceneId(null);
          }}
        />

        {/* Videos Promocionales y Recorridos (YouTube) - 100% condicional */}
        <VideosSection
          videos={config.videos_promocionales}
          brandName={config.brand_name}
          comuna={config.comuna}
          titulo={config.contenido_web?.videos_titulo}
          bajada={config.contenido_web?.videos_bajada}
        />

        {/* 3. Bloque de Confianza y Formas de Pago ("Compra con tranquilidad") */}
        <ConfianzaPagoSection config={config} onScheduleVisit={() => scrollToSection('visita')} />

        {/* 4. Carpeta Legal y Respaldo Jurídico (7 Documentos DL 3.516) */}
        <CarpetaLegalSection
          documentosLegales={documentosLegales}
          config={config}
          authToken={authToken}
          onScheduleVisit={() => scrollToSection('visita')}
        />

        {/* Entorno Costero Pichilemu */}
        <LocationSection config={config} puntosInteres={config.puntos_interes} />

        {/* Formulario de Contacto y Visita */}
        <ContactSection
          lotes={lotes}
          preselectedLote={preselectedInquiryLote}
          prefilledMessage={prefilledInquiryMsg}
          config={config}
        />
      </main>

      <footer className="border-t border-stone-200/70 bg-white py-12">
        <div className="max-w-7xl mx-auto px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-stone-500">
          <div className="inline-flex items-center gap-2.5">
            <AmuleyLogo
              className="w-8 h-8 shrink-0 text-xs"
              alt={config.brand_name}
              logoUrl={config.logo_url || config.logo_data_url}
              logoDataUrl={config.logo_data_url}
              brandName={config.brand_name}
              slug={config.slug}
              brandColor={config.brand_color}
            />
            <div>
              <p className="font-medium text-stone-700">
                © {new Date().getFullYear()} {config.brand_name}. Todos los derechos reservados.
              </p>
              <p className="text-[11px] text-stone-500">
                {[config.comuna?.trim(), config.sector?.trim() ? `Sector ${config.sector.trim()}` : '', 'Chile']
                  .filter(Boolean)
                  .join(' · ') || config.brand_subtitle}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-6">
            <a href="#plano" className="hover:text-stone-900 transition-colors">
              Plano Satelital
            </a>
            <a href="#avances" className="hover:text-stone-900 transition-colors">
              Avance de Obra
            </a>
            <a href="#confianza" className="hover:text-stone-900 transition-colors">
              Formas de Pago
            </a>
            {(config.slug || 'amuley').toLowerCase() === 'amuley' &&
              !config.logo_url &&
              !config.logo_data_url && (
              <span className="inline-flex items-center gap-2 text-stone-500">
                <button
                  type="button"
                  onClick={() => setLogoModalOpen(true)}
                  className="hover:text-stone-900 underline-offset-4 hover:underline cursor-pointer"
                >
                  Logo:
                </button>
                <button
                  type="button"
                  onClick={() => void downloadAmuleySvg()}
                  className="font-medium text-stone-700 hover:text-stone-900 hover:underline cursor-pointer"
                >
                  SVG
                </button>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={downloadAmuleyEps}
                  className="font-medium text-stone-700 hover:text-stone-900 hover:underline cursor-pointer"
                >
                  EPS
                </button>
              </span>
            )}
          </div>
        </div>
      </footer>

      <Visor360Modal
        isOpen={modal360Open}
        title={`Parcela #${selectedLote?.numero_lote ?? '1'}`}
        subtitle={config.brand_name}
        photos={getLote360Photos(selectedLote)}
        imageUrl={
          selectedLote?.vista_360_url ||
          '/src/assets/images/drone_panorama_pichilemu_1797440865592.jpg'
        }
        onClose={() => setModal360Open(false)}
      />

      <Visor360Modal
        isOpen={Boolean(activeTourPin)}
        title={activeTourPin?.titulo || 'Punto 360°'}
        subtitle={activeTourPin?.descripcion || config.brand_name}
        imageUrl={activeTourPin?.url_360 || ''}
        northOffset={activeTourPin?.north_offset ?? 0}
        onHeadingChange={(heading, fov) => {
          setViewerHeadingDeg(heading);
          setViewerFovDeg(fov);
        }}
        onClose={() => setActiveTourPin(null)}
      />

      {/* 4. Modal Inteligente de Captura Previa a WhatsApp */}
      <WhatsAppLeadModal
        open={whatsappModalOpen}
        lote={activeWhatsAppLote}
        config={config}
        onClose={() => {
          setWhatsappModalOpen(false);
          setActiveWhatsAppLoteNumber(null);
        }}
      />

      <CotizacionPdfModal
        open={cotizacionModalOpen}
        lote={activeQuoteLote}
        feature={activeQuoteFeature}
        config={config}
        ufRate={ufRate}
        dolarRate={dolarRate}
        onClose={() => {
          setCotizacionModalOpen(false);
          setActiveQuoteLoteNumber(null);
        }}
      />

      <CompareBar
        selectedLotes={compareLoteNumbers}
        onRemoveLote={(num) =>
          setCompareLoteNumbers((prev) => prev.filter((n) => n !== num))
        }
        onClearAll={() => {
          setCompareLoteNumbers([]);
          setComparadorOpen(false);
        }}
        onOpenComparator={() => setComparadorOpen(true)}
      />

      <ComparadorLotesModal
        open={comparadorOpen}
        lotes={compareLotes}
        ufRate={ufRate}
        dolarRate={dolarRate}
        onClose={() => setComparadorOpen(false)}
        onRemoveLote={(num) =>
          setCompareLoteNumbers((prev) => prev.filter((n) => n !== num))
        }
        onOpenWhatsAppForLote={(num) => {
          setActiveWhatsAppLoteNumber(num);
          setWhatsappModalOpen(true);
        }}
        onOpenCotizacionForLote={(num) => {
          setActiveQuoteLoteNumber(num);
          setCotizacionModalOpen(true);
        }}
      />

      <LogoDownloadModal open={logoModalOpen} onClose={() => setLogoModalOpen(false)} />

      <QuickGuideModal
        open={quickGuideOpen}
        brandName={config.brand_name}
        logoUrl={config.logo_url || config.logo_data_url}
        slug={config.slug}
        brandColor={config.brand_color}
        onClose={() => setQuickGuideOpen(false)}
        onGoToMap={() => {
          setQuickGuideOpen(false);
          scrollToSection('plano');
        }}
      />

      <OfflineFieldModal
        open={offlineModalOpen}
        isOnline={isOnline}
        config={config}
        lotes={lotes}
        avances={avances}
        documentosLegales={documentosLegales}
        geojson={geojson}
        indicadores={indicators}
        tilePackMeta={offlineTilePack}
        lastSavedAt={offlineLastSavedAt}
        onClose={() => setOfflineModalOpen(false)}
        onTilePackComplete={(meta) => {
          setOfflineTilePack(meta);
          setOfflineLastSavedAt(meta.downloadedAt);
        }}
        onActivateFieldGps={() => {
          if (!gpsActive) {
            startGps();
          }
          scrollToSection('plano');
        }}
      />

      <AdminAuthModal
        open={adminAuthModalOpen}
        brandName={config.brand_name}
        logoUrl={config.logo_url || config.logo_data_url}
        slug={config.slug}
        brandColor={config.brand_color}
        onClose={() => setAdminAuthModalOpen(false)}
        onAuthSuccess={(token, user) => {
          setAuthToken(token);
          setAdminUser(user);
          setAdminAuthModalOpen(false);
          setViewMode('admin');
        }}
      />
      <HuinchaYVisitas
        fechas={visitasFechas}
        modalOpen={visitasModalOpen}
        brandColor={config.brand_color}
        onOpenModal={() => setVisitasModalOpen(true)}
        onCloseModal={() => setVisitasModalOpen(false)}
        onRegistered={reloadVisitas}
      />

      <AsistenteParcelas
        brandName={config.brand_name}
        brandColor={config.brand_color}
        proyectoId={activeProyectoId}
        onOpenVisitasModal={() => setVisitasModalOpen(true)}
      />
    </div>
  );
}
