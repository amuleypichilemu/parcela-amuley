import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Crosshair, Layers, LocateFixed } from 'lucide-react';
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
import { HeroSection } from './components/HeroSection';
import { MapLibreMap, type BaseLayerMode, type UserGpsPosition } from './components/MapLibreMap';
import { LocationSection } from './components/LocationSection';
import { LogoDownloadModal } from './components/LogoDownloadModal';
import { ParcelTableSection } from './components/ParcelTableSection';
import { QuickGuideModal } from './components/QuickGuideModal';
import { SidebarInspector } from './components/SidebarInspector';
import { TopMarqueeStrip } from './components/TopMarqueeStrip';
import { Visor360Modal } from './components/Visor360Modal';
import { WhatsAppLeadModal } from './components/WhatsAppLeadModal';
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
  TipoParcelaFilter,
} from './types/parcela';
import { evaluarPosicionEnLoteo } from './utils/herramientas';
import {
  DEFAULT_DOLAR_RATE,
  DEFAULT_UF_RATE,
  formatIndicatorDate,
  normalizeEstadoLote,
  normalizeNumeroLote,
} from './utils/formatters';
import { downloadAmuleyEps, downloadAmuleySvg } from './utils/logoExport';
import { matchesTipoParcela } from './utils/parcelFilters';
import { captureReferralFromUrl } from './utils/referral';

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
  const [geojson, setGeojson] = useState<ParcelaFeatureCollection | null>(null);
  const [lotes, setLotes] = useState<LoteRecord[]>([]);
  const [avances, setAvances] = useState<AvanceObraRecord[]>(FALLBACK_AVANCES);
  const [documentosLegales, setDocumentosLegales] = useState<DocumentoLegalRecord[]>([]);
  const [config, setConfig] = useState<ProjectConfig>(FALLBACK_CONFIG);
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
  const [whatsappModalOpen, setWhatsappModalOpen] = useState(false);
  const [activeWhatsAppLoteNumber, setActiveWhatsAppLoteNumber] = useState<string | null>(null);
  const [cotizacionModalOpen, setCotizacionModalOpen] = useState(false);
  const [activeQuoteLoteNumber, setActiveQuoteLoteNumber] = useState<string | null>(null);
  const [compareLoteNumbers, setCompareLoteNumbers] = useState<string[]>([]);
  const [comparadorOpen, setComparadorOpen] = useState(false);
  const [logoModalOpen, setLogoModalOpen] = useState(false);
  const [quickGuideOpen, setQuickGuideOpen] = useState(false);
  const [adminAuthModalOpen, setAdminAuthModalOpen] = useState(false);
  const logoClicksRef = useRef<number[]>([]);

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
    setConfig(FALLBACK_CONFIG);
    const normFallbackLotes = normalizeLotesList(FALLBACK_LOTES);
    setLotes(normFallbackLotes);
    setAvances(FALLBACK_AVANCES);
    setGeojson(normalizeGeoJsonCollection(geo));
    setSelectedLoteNumber(normFallbackLotes[0]?.numero_lote ?? '1');
    document.title = `${FALLBACK_CONFIG.brand_name} | Plano Interactivo`;
  }, []);

  const fetchAllData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/proyecto', { cache: 'no-store' });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }

      const data = (await res.json()) as {
        config?: ProjectConfig;
        lotes?: LoteRecord[];
        avances?: AvanceObraRecord[];
        documentos_legales?: DocumentoLegalRecord[];
        geojson?: ParcelaFeatureCollection | null;
      };

      const nextConfig = data.config ?? FALLBACK_CONFIG;
      const nextLotes = normalizeLotesList(
        data.lotes && data.lotes.length > 0 ? data.lotes : FALLBACK_LOTES
      );
      const nextAvances =
        data.avances && data.avances.length > 0 ? data.avances : FALLBACK_AVANCES;
      const nextDocsLegales = Array.isArray(data.documentos_legales)
        ? data.documentos_legales
        : [];
      let nextGeo = data.geojson ?? null;

      if (!nextGeo) {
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

      setConfig(nextConfig);
      setLotes(nextLotes);
      setAvances(nextAvances);
      setDocumentosLegales(nextDocsLegales);
      setGeojson(normalizeGeoJsonCollection(nextGeo ?? FALLBACK_GEOJSON));
      document.title = `${nextConfig.brand_name} | Plano Interactivo`;

      if (nextLotes.length > 0) {
        setSelectedLoteNumber((prev) =>
          prev && nextLotes.some((l) => l.numero_lote === prev)
            ? prev
            : nextLotes[0].numero_lote
        );
      }
    } catch {
      await loadFallbackData();
    } finally {
      setLoading(false);
    }
  }, [loadFallbackData]);

  useEffect(() => {
    captureReferralFromUrl();
    fetchAllData();
    fetch('/api/indicadores', { cache: 'no-store' })
      .then((r) => r.json())
      .then((data: any) => {
        if (data && data.uf && data.dolar) {
          setIndicators({ uf: data.uf, dolar: data.dolar, fuente: data.fuente });
        }
      })
      .catch(() => {});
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
    setGpsActive(true);
    setGpsError(null);
    setUserPosition({
      lat: -34.41505,
      lng: -71.98695,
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
        numero_lote: numeroLote,
        ...patch,
      }),
    });
    const data = (await res.json()) as { lote?: LoteRecord; error?: string };
    if (!res.ok || !data.lote) {
      throw new Error(data.error || 'Error al actualizar el lote.');
    }
    const [normalizedUpdated] = normalizeLotesList([data.lote]);
    setLotes((prev) =>
      prev.map((l) => (l.numero_lote === normalizedUpdated.numero_lote ? normalizedUpdated : l))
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
        ...patch,
      }),
    });
    const data = (await res.json()) as { config?: ProjectConfig; error?: string };
    if (!res.ok || !data.config) {
      throw new Error(data.error || 'Error al actualizar la configuración.');
    }
    setConfig(data.config);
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
          onSaveLote={handleSaveLote}
          onBatchUpdateLotes={handleBatchUpdateLotes}
          onSaveConfig={handleSaveConfig}
          onUploadGeoJson={handleUploadGeoJson}
          onSaveAvance={handleSaveAvance}
          onDeleteAvance={handleDeleteAvance}
          onUploadAvanceMedia={handleUploadAvanceMedia}
          onUploadLegalDoc={handleUploadLegalDoc}
          onDeleteLegalDoc={handleDeleteLegalDoc}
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
          onOpenLogoModal={() => setLogoModalOpen(true)}
        />
        <LogoDownloadModal open={logoModalOpen} onClose={() => setLogoModalOpen(false)} />
      </>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F8F9FA] text-zinc-900">
      <TopMarqueeStrip text={config.marquee_text} />

      <header className="sticky top-0 z-[1000] bg-[#2D6A4F] text-white border-b border-[#1B4332]">
        <div className="max-w-full mx-auto px-5 h-16 flex items-center justify-between gap-8">
          <div className="inline-flex items-center gap-3 shrink-0">
            <span
              onClick={handleLogoTripleClick}
              className="inline-flex items-center justify-center shrink-0 select-none cursor-default"
            >
              <AmuleyLogo className="w-[46px] h-[46px] shrink-0" alt={config.brand_name} />
            </span>
            <a
              href="#plano"
              className="font-display text-base sm:text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0"
            >
              {config.brand_name}
            </a>
          </div>

          <nav
            aria-label="Navegación principal"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-white/90"
          >
            <a
              href="#plano"
              className="hover:text-white hover:underline underline-offset-4 whitespace-nowrap shrink-0"
            >
              Plano
            </a>
            <a
              href="#parcelas"
              className="hover:text-white hover:underline underline-offset-4 whitespace-nowrap shrink-0"
            >
              Valores
            </a>
            <a
              href="#avances"
              className="hover:text-white hover:underline underline-offset-4 whitespace-nowrap shrink-0"
            >
              Avances
            </a>
            <a
              href="#confianza"
              className="hover:text-white hover:underline underline-offset-4 whitespace-nowrap shrink-0"
            >
              Respaldo
            </a>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            {indicators && (
              <div
                title={
                  indicators.fuente
                    ? `Fuente: ${indicators.fuente}${indicatorsDateLabel ? ` · Fecha: ${indicatorsDateLabel}` : ''}`
                    : undefined
                }
                className="hidden lg:flex items-center gap-2.5 text-xs bg-white/10 px-3 py-1.5 rounded-lg border border-white/15"
              >
                <span>
                  UF: <strong className="font-mono-nums">${indicators.uf.valor.toLocaleString('es-CL')}</strong>
                </span>
                <span className="text-white/40">|</span>
                <span>
                  USD: <strong className="font-mono-nums">${indicators.dolar.valor.toLocaleString('es-CL')}</strong>
                </span>
                {indicatorsDateLabel && (
                  <>
                    <span className="text-white/40">|</span>
                    <span className="text-[11px] text-white/80 font-mono-nums">
                      {indicatorsDateLabel}
                    </span>
                  </>
                )}
              </div>
            )}
            <button
              type="button"
              onClick={() => setQuickGuideOpen(true)}
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs font-medium bg-white/10 hover:bg-white/20 text-white/95 border border-white/20 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>❓ Guía Rápida</span>
            </button>
            <button
              type="button"
              onClick={handleToggleGps}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                gpsActive
                  ? 'bg-white text-[#1B4332]'
                  : 'bg-white/20 hover:bg-white/30 text-white'
              }`}
            >
              <LocateFixed className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{gpsActive ? 'GPS Activo' : 'Mi GPS en terreno'}</span>
            </button>
          </div>
        </div>
      </header>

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
          className="grid grid-cols-1 lg:grid-cols-[1fr_410px] lg:h-[calc(100vh-64px)] border-b border-zinc-200"
        >
          <div className="relative h-[54vh] lg:h-full w-full bg-zinc-200">
            {loading && !geojson ? (
              <div className="w-full h-full flex items-center justify-center text-sm text-zinc-600">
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
                userPosition={userPosition}
                guidedLoteNumber={guidedLoteNumber}
                centroLat={config.centro_lat}
                centroLng={config.centro_lng}
                onSelectLote={(num) => setSelectedLoteNumber(num)}
              />
            )}

            <div className="absolute top-3 left-3 z-[900]">
              <button
                type="button"
                onClick={() => setViewMode3D((prev) => !prev)}
                aria-pressed={viewMode3D}
                className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs sm:text-sm font-bold rounded-lg border shadow-md transition-all whitespace-nowrap cursor-pointer ${
                  viewMode3D
                    ? 'bg-[#1B4332] hover:bg-[#143326] text-white border-[#2D6A4F]'
                    : 'bg-white/95 hover:bg-white text-zinc-900 border-zinc-200'
                }`}
              >
                <span>{viewMode3D ? '🗺️ Vista 2D Plano' : '🏔️ Vista 3D Relieve'}</span>
              </button>
            </div>

            <div className="absolute top-3 right-3 z-[900] flex flex-wrap items-center justify-end gap-2 max-w-[calc(100%-190px)] sm:max-w-[calc(100%-220px)]">
              <div className="hidden sm:flex items-center gap-1 p-1 bg-white/95 backdrop-blur-xs rounded-lg border border-zinc-200 shadow-sm">
                {FILTER_OPTIONS.map((option) => (
                  <button
                    key={option}
                    type="button"
                    onClick={() => setStatusFilter(option)}
                    className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                      statusFilter === option
                        ? 'bg-[#2D6A4F] text-white'
                        : 'text-zinc-700 hover:bg-zinc-100'
                    }`}
                  >
                    {option}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() =>
                  setBaseLayer((prev) => (prev === 'satellite' ? 'street' : 'satellite'))
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-white/95 hover:bg-white text-zinc-800 border border-zinc-200 rounded-lg shadow-sm whitespace-nowrap cursor-pointer"
              >
                <Layers className="w-3.5 h-3.5 text-[#2D6A4F]" aria-hidden="true" />
                <span>{baseLayer === 'satellite' ? 'Satélite' : 'Mapa Vial'}</span>
              </button>

              <button
                type="button"
                onClick={() => setFitTrigger((c) => c + 1)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-white/95 hover:bg-white text-zinc-800 border border-zinc-200 rounded-lg shadow-sm whitespace-nowrap cursor-pointer"
              >
                <Crosshair className="w-3.5 h-3.5 text-[#2D6A4F]" aria-hidden="true" />
                <span>Centrar</span>
              </button>
            </div>

            <div className="absolute bottom-5 left-4 z-[900] bg-white/95 backdrop-blur-xs px-3.5 py-2 rounded-lg border border-zinc-200 shadow-sm flex items-center gap-4 text-xs font-semibold text-zinc-800">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-xs bg-[#22C55E]" aria-hidden="true" />
                <span>Disponible</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-xs bg-[#EAB308]" aria-hidden="true" />
                <span>Reservada</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-xs bg-[#EF4444]" aria-hidden="true" />
                <span>Vendida</span>
              </span>
            </div>

            {error && (
              <div className="absolute top-16 left-4 right-4 z-[900] p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
                {error}
              </div>
            )}
          </div>

          <SidebarInspector
            lotes={lotes}
            selectedLote={selectedLote}
            selectedFeature={selectedFeature}
            config={config}
            gpsActive={gpsActive}
            gpsError={gpsError}
            userPosition={userPosition}
            gpsEvaluation={gpsEvaluation}
            guidedLoteNumber={guidedLoteNumber}
            compareLoteNumbers={compareLoteNumbers}
            ufRate={ufRate}
            dolarRate={dolarRate}
            onSelectLote={(num) => setSelectedLoteNumber(num)}
            onOpen360={() => setModal360Open(true)}
            onToggleGuideToLote={handleToggleGuideToLote}
            onSimulateFieldGps={handleSimulateFieldGps}
            onToggleCompareLote={handleToggleCompareLote}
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
            onScrollToContactForm={(num, prefillMessage) => {
              setPreselectedInquiryLote(num);
              if (prefillMessage) {
                setPrefilledInquiryMsg({ id: Date.now(), text: prefillMessage });
              }
              scrollToSection('visita');
            }}
          />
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
            scrollToSection('plano');
          }}
        />

        {/* 2. Bitácora Visual "Avance de Obra y Urbanización" */}
        <AvancesObraSection avances={avances} />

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

      <footer className="border-t border-zinc-200 bg-[#F8F9FA] py-8">
        <div className="max-w-7xl mx-auto px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-zinc-500">
          <div className="inline-flex items-center gap-2.5">
            <AmuleyLogo className="w-8 h-8 shrink-0" alt={config.brand_name} />
            <p>
              {config.brand_name} · {config.brand_subtitle}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-6">
            <a href="#plano" className="hover:text-zinc-900 transition-colors">
              Plano Satelital
            </a>
            <a href="#avances" className="hover:text-zinc-900 transition-colors">
              Avance de Obra
            </a>
            <a href="#confianza" className="hover:text-zinc-900 transition-colors">
              Formas de Pago
            </a>
            <span className="inline-flex items-center gap-2 text-zinc-500">
              <button
                type="button"
                onClick={() => setLogoModalOpen(true)}
                className="hover:text-zinc-900 underline-offset-4 hover:underline cursor-pointer"
              >
                Logo:
              </button>
              <button
                type="button"
                onClick={() => void downloadAmuleySvg()}
                className="font-medium text-[#2D6A4F] hover:underline cursor-pointer"
              >
                SVG
              </button>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={downloadAmuleyEps}
                className="font-medium text-[#2D6A4F] hover:underline cursor-pointer"
              >
                EPS
              </button>
            </span>
          </div>
        </div>
      </footer>

      <Visor360Modal
        open={modal360Open}
        loteNumber={selectedLote?.numero_lote ?? '1'}
        imageUrl={
          selectedLote?.vista_360_url ||
          '/src/assets/images/drone_panorama_pichilemu_1797440865592.jpg'
        }
        onClose={() => setModal360Open(false)}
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
        onClose={() => setQuickGuideOpen(false)}
        onGoToMap={() => {
          setQuickGuideOpen(false);
          scrollToSection('plano');
        }}
      />

      <AdminAuthModal
        open={adminAuthModalOpen}
        brandName={config.brand_name}
        onClose={() => setAdminAuthModalOpen(false)}
        onAuthSuccess={(token, user) => {
          setAuthToken(token);
          setAdminUser(user);
          setAdminAuthModalOpen(false);
          setViewMode('admin');
        }}
      />
    </div>
  );
}
