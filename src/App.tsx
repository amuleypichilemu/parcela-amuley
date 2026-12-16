import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Crosshair, Layers, LocateFixed } from 'lucide-react';
import { ContactSection } from './components/ContactSection';
import { EquipoAdminView } from './components/EquipoAdminView';
import { LeafletMap, type BaseLayerMode, type UserGpsPosition } from './components/LeafletMap';
import { LocationSection } from './components/LocationSection';
import { ParcelTableSection } from './components/ParcelTableSection';
import { SidebarInspector } from './components/SidebarInspector';
import { Visor360Modal } from './components/Visor360Modal';
import { FALLBACK_CONFIG, FALLBACK_GEOJSON, FALLBACK_LOTES } from './data/fallbackProyecto';
import type {
  EstadoLote,
  LoteRecord,
  ParcelaFeatureCollection,
  ProjectConfig,
} from './types/parcela';
import { evaluarPosicionEnLoteo } from './utils/herramientas';

const FILTER_OPTIONS: readonly ('Todos' | EstadoLote)[] = [
  'Todos',
  'Disponible',
  'Reservado',
  'Vendido',
];

interface AdminUser {
  email: string;
  nombre: string;
  rol: string;
}

export default function App() {
  const [viewMode, setViewMode] = useState<'public' | 'admin'>('public');
  const [geojson, setGeojson] = useState<ParcelaFeatureCollection | null>(null);
  const [lotes, setLotes] = useState<LoteRecord[]>([]);
  const [config, setConfig] = useState<ProjectConfig>(FALLBACK_CONFIG);
  const [selectedLoteNumber, setSelectedLoteNumber] = useState<string | null>('1');
  const [preselectedInquiryLote, setPreselectedInquiryLote] = useState<string | null>('1');
  const [statusFilter, setStatusFilter] = useState<'Todos' | EstadoLote>('Todos');
  const [baseLayer, setBaseLayer] = useState<BaseLayerMode>('satellite');
  const [fitTrigger, setFitTrigger] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // In-memory admin auth session (never persisted in localStorage)
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [adminUser, setAdminUser] = useState<AdminUser | null>(null);

  // Field GPS state
  const [gpsActive, setGpsActive] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [userPosition, setUserPosition] = useState<UserGpsPosition | null>(null);
  const [guidedLoteNumber, setGuidedLoteNumber] = useState<string | null>(null);
  const watchIdRef = useRef<number | null>(null);

  // 360 modal state
  const [modal360Open, setModal360Open] = useState(false);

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
    setLotes(FALLBACK_LOTES);
    setGeojson(geo);
    setSelectedLoteNumber(FALLBACK_LOTES[0]?.numero_lote ?? '1');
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
        geojson?: ParcelaFeatureCollection | null;
      };

      const nextConfig = data.config ?? FALLBACK_CONFIG;
      const nextLotes = data.lotes && data.lotes.length > 0 ? data.lotes : FALLBACK_LOTES;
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
      setGeojson(nextGeo ?? FALLBACK_GEOJSON);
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
    fetchAllData();
  }, [fetchAllData]);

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

  const lotesMap = useMemo(
    () => new Map<string, LoteRecord>(lotes.map((l) => [l.numero_lote, l])),
    [lotes]
  );

  const selectedLote = selectedLoteNumber ? lotesMap.get(selectedLoteNumber) ?? null : null;
  const selectedFeature = geojson?.features.find(
    (f) => String(f.properties?.numero_lote ?? '').trim() === selectedLoteNumber
  );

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
    setLotes((prev) => prev.map((l) => (l.numero_lote === numeroLote ? data.lote! : l)));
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

  const handleUploadGeoJson = async (payload: ParcelaFeatureCollection): Promise<number> => {
    const res = await fetch('/api/admin/actualizar', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
      },
      body: JSON.stringify({
        tipo: 'geojson',
        geojson: payload,
      }),
    });
    const data = (await res.json()) as {
      ok?: boolean;
      count?: number;
      geojson?: ParcelaFeatureCollection;
      lotes?: LoteRecord[];
      error?: string;
    };
    if (!res.ok || !data.geojson || !data.lotes) {
      throw new Error(data.error || 'Error al procesar el archivo GeoJSON.');
    }
    setGeojson(data.geojson);
    setLotes(data.lotes);
    if (data.lotes.length > 0) {
      setSelectedLoteNumber(data.lotes[0].numero_lote);
    }
    setFitTrigger((c) => c + 1);
    return data.count ?? data.geojson.features.length;
  };

  const handleLogout = useCallback(() => {
    setAuthToken(null);
    setAdminUser(null);
  }, []);

  if (viewMode === 'admin') {
    return (
      <EquipoAdminView
        lotes={lotes}
        geojson={geojson}
        config={config}
        authToken={authToken}
        adminUser={adminUser}
        onAuthSuccess={(token, user) => {
          setAuthToken(token);
          setAdminUser(user);
        }}
        onLogout={handleLogout}
        onBackToMap={() => setViewMode('public')}
        onSaveLote={handleSaveLote}
        onSaveConfig={handleSaveConfig}
        onUploadGeoJson={handleUploadGeoJson}
      />
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F8F9FA] text-zinc-900">
      <header className="sticky top-0 z-[1000] bg-[#2D6A4F] text-white border-b border-[#1B4332]">
        <div className="max-w-full mx-auto px-5 h-14 flex items-center justify-between gap-8">
          <a
            href="#plano"
            className="font-display text-base sm:text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0"
          >
            {config.brand_name}
          </a>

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
              href="#entorno"
              className="hover:text-white hover:underline underline-offset-4 whitespace-nowrap shrink-0"
            >
              Entorno
            </a>
            <button
              type="button"
              onClick={() => setViewMode('admin')}
              className="hover:text-white hover:underline underline-offset-4 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Acceso Equipo
            </button>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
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
        <section
          id="plano"
          className="grid grid-cols-1 lg:grid-cols-[1fr_410px] lg:h-[calc(100vh-56px)] border-b border-zinc-200"
        >
          <div className="relative h-[54vh] lg:h-full w-full bg-zinc-200">
            {loading && !geojson ? (
              <div className="w-full h-full flex items-center justify-center text-sm text-zinc-600">
                Cargando plano satelital y polígonos...
              </div>
            ) : (
              <LeafletMap
                geojson={geojson}
                lotesMap={lotesMap}
                selectedLoteNumber={selectedLoteNumber}
                statusFilter={statusFilter}
                baseLayer={baseLayer}
                fitTrigger={fitTrigger}
                userPosition={userPosition}
                guidedLoteNumber={guidedLoteNumber}
                onSelectLote={(num) => setSelectedLoteNumber(num)}
              />
            )}

            <div className="absolute top-3 right-3 z-[900] flex flex-wrap items-center justify-end gap-2 max-w-[calc(100%-60px)]">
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
            onSelectLote={(num) => setSelectedLoteNumber(num)}
            onOpen360={() => setModal360Open(true)}
            onToggleGuideToLote={handleToggleGuideToLote}
            onSimulateFieldGps={handleSimulateFieldGps}
            onScrollToContactForm={(num) => {
              setPreselectedInquiryLote(num);
              scrollToSection('visita');
            }}
          />
        </section>

        <ParcelTableSection
          lotes={lotes}
          selectedLoteNumber={selectedLoteNumber}
          onSelectLoteAndFocusMap={(num) => {
            setSelectedLoteNumber(num);
            scrollToSection('plano');
          }}
        />

        <LocationSection />

        <ContactSection lotes={lotes} preselectedLote={preselectedInquiryLote} />
      </main>

      <footer className="border-t border-zinc-200 bg-[#F8F9FA] py-8">
        <div className="max-w-7xl mx-auto px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-zinc-500">
          <p>
            {config.brand_name} · {config.brand_subtitle}
          </p>
          <div className="flex items-center gap-6">
            <a href="#plano" className="hover:text-zinc-900 transition-colors">
              Plano Satelital
            </a>
            <a href="#parcelas" className="hover:text-zinc-900 transition-colors">
              Valores
            </a>
            <button
              type="button"
              onClick={() => setViewMode('admin')}
              className="hover:text-zinc-900 transition-colors cursor-pointer"
            >
              Acceso Equipo
            </button>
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
    </div>
  );
}
