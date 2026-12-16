import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Download,
  Lock,
  LogOut,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import { AmuleyLogo } from './AmuleyLogo';
import { CadDxfImporterTab } from './CadDxfImporterTab';
import type {
  AvanceObraRecord,
  ConsultaRecord,
  EstadoLote,
  LoteRecord,
  ParcelaFeatureCollection,
  ProjectConfig,
} from '../types/parcela';
import { formatCLP, formatSquareMeters } from '../utils/formatters';
import { downloadAmuleyEps, downloadAmuleySvg } from '../utils/logoExport';

interface AdminUser {
  email: string;
  nombre: string;
  rol: string;
}

interface EquipoAdminViewProps {
  lotes: LoteRecord[];
  avances: AvanceObraRecord[];
  geojson: ParcelaFeatureCollection | null;
  config: ProjectConfig;
  authToken: string | null;
  adminUser: AdminUser | null;
  onAuthSuccess: (token: string, user: AdminUser) => void;
  onLogout: () => void;
  onBackToMap: () => void;
  onSaveLote: (numeroLote: string, patch: Partial<LoteRecord>) => Promise<void>;
  onSaveConfig: (patch: Partial<ProjectConfig>) => Promise<void>;
  onUploadGeoJson: (
    payload: ParcelaFeatureCollection,
    options?: { syncSuperficie?: boolean }
  ) => Promise<number>;
  onSaveAvance: (payload: {
    id?: string;
    titulo: string;
    fecha: string;
    descripcion: string;
    imagen_url: string;
    orden: number;
  }) => Promise<void>;
  onDeleteAvance: (id: string) => Promise<void>;
  onUploadAvanceMedia: (file: File) => Promise<string>;
  onOpenLogoModal?: () => void;
}

const ESTADOS: readonly EstadoLote[] = ['Disponible', 'Reservado', 'Vendido'];

export function EquipoAdminView({
  lotes,
  avances,
  geojson,
  config,
  authToken,
  adminUser,
  onAuthSuccess,
  onLogout,
  onBackToMap,
  onSaveLote,
  onSaveConfig,
  onUploadGeoJson,
  onSaveAvance,
  onDeleteAvance,
  onUploadAvanceMedia,
  onOpenLogoModal,
}: EquipoAdminViewProps) {
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [needsSetup, setNeedsSetup] = useState(false);

  // Login / First-run setup form
  const [authNombre, setAuthNombre] = useState('Equipo Amuley');
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authSubmitting, setAuthSubmitting] = useState(false);

  const [activeTab, setActiveTab] = useState<
    'lotes' | 'avances' | 'dxf' | 'geojson' | 'config' | 'consultas'
  >('lotes');
  const [selectedLote, setSelectedLote] = useState<string>(lotes[0]?.numero_lote ?? '1');

  // Lote form state
  const [rolSii, setRolSii] = useState('');
  const [estado, setEstado] = useState<EstadoLote>('Disponible');
  const [precioClp, setPrecioClp] = useState('');
  const [precioUf, setPrecioUf] = useState('');
  const [superficie, setSuperficie] = useState('');
  const [topografia, setTopografia] = useState('');
  const [orientacion, setOrientacion] = useState('');
  const [cotaMin, setCotaMin] = useState('');
  const [cotaMax, setCotaMax] = useState('');
  const [pendiente, setPendiente] = useState('');
  const [notas, setNotas] = useState('');
  const [savingLote, setSavingLote] = useState(false);
  const [loteStatusMsg, setLoteStatusMsg] = useState<string | null>(null);

  // Avance de Obra form state
  const [editingAvanceId, setEditingAvanceId] = useState<string | null>(
    avances[0]?.id ?? null
  );
  const [avanceTitulo, setAvanceTitulo] = useState('');
  const [avanceFecha, setAvanceFecha] = useState('');
  const [avanceDesc, setAvanceDesc] = useState('');
  const [avanceImgUrl, setAvanceImgUrl] = useState('');
  const [avanceOrden, setAvanceOrden] = useState('1');
  const [savingAvance, setSavingAvance] = useState(false);
  const [uploadingAvanceImg, setUploadingAvanceImg] = useState(false);
  const [avanceMsg, setAvanceMsg] = useState<string | null>(null);
  const avanceFileInputRef = useRef<HTMLInputElement | null>(null);

  // Project config form state
  const [brandName, setBrandName] = useState(config.brand_name);
  const [brandSubtitle, setBrandSubtitle] = useState(config.brand_subtitle);
  const [whatsappNumber, setWhatsappNumber] = useState(config.whatsapp_number);
  const [projectLegal, setProjectLegal] = useState(config.project_legal);
  const [costEscritura, setCostEscritura] = useState(String(config.cost_escritura));
  const [costAgua, setCostAgua] = useState(String(config.cost_agua));
  const [costFosa, setCostFosa] = useState(String(config.cost_fosa));
  const [costCerco, setCostCerco] = useState(String(config.cost_cerco));
  const [savingConfig, setSavingConfig] = useState(false);
  const [configMsg, setConfigMsg] = useState<string | null>(null);

  // GeoJSON upload state
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadMsg, setUploadMsg] = useState<string | null>(null);
  const [uploadErr, setUploadErr] = useState<string | null>(null);

  // Leads state
  const [leads, setLeads] = useState<ConsultaRecord[]>([]);
  const [leadsError, setLeadsError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setCheckingAuth(true);
    fetch('/api/admin/me', {
      headers: authToken ? { Authorization: `Bearer ${authToken}` } : {},
      cache: 'no-store',
    })
      .then((r) => r.json())
      .then((data: { authenticated?: boolean; needsSetup?: boolean; user?: AdminUser | null }) => {
        if (!active) return;
        setNeedsSetup(Boolean(data.needsSetup));
        if (!data.authenticated && authToken) {
          onLogout();
        }
      })
      .catch(() => {
        if (!active) return;
        setNeedsSetup(false);
      })
      .finally(() => {
        if (active) setCheckingAuth(false);
      });

    return () => {
      active = false;
    };
  }, [authToken, onLogout]);

  useEffect(() => {
    const current = lotes.find((l) => l.numero_lote === selectedLote) ?? lotes[0];
    if (!current) return;
    if (current.numero_lote !== selectedLote) setSelectedLote(current.numero_lote);
    setRolSii(current.rol_sii);
    setEstado(current.estado);
    setPrecioClp(String(current.precio_clp));
    setPrecioUf(String(current.precio_uf));
    setSuperficie(String(current.superficie_m2));
    setTopografia(current.topografia);
    setOrientacion(current.orientacion);
    setCotaMin(String(current.cota_min_m));
    setCotaMax(String(current.cota_max_m));
    setPendiente(String(current.pendiente_pct));
    setNotas(current.notas);
  }, [selectedLote, lotes]);

  useEffect(() => {
    if (editingAvanceId === '__new__') return;
    const item = avances.find((a) => a.id === editingAvanceId) ?? avances[0];
    if (!item) return;
    if (item.id !== editingAvanceId) setEditingAvanceId(item.id);
    setAvanceTitulo(item.titulo);
    setAvanceFecha(item.fecha);
    setAvanceDesc(item.descripcion);
    setAvanceImgUrl(item.imagen_url);
    setAvanceOrden(String(item.orden));
  }, [editingAvanceId, avances]);

  useEffect(() => {
    if (activeTab === 'consultas' && authToken) {
      setLeadsError(null);
      fetch('/api/leads', {
        headers: { Authorization: `Bearer ${authToken}` },
        cache: 'no-store',
      })
        .then(async (r) => {
          const data = (await r.json()) as { leads?: ConsultaRecord[]; error?: string };
          if (!r.ok) throw new Error(data.error || 'No se pudieron cargar los leads.');
          setLeads(data.leads ?? []);
        })
        .catch((err) => {
          setLeadsError(err instanceof Error ? err.message : 'Error al cargar leads.');
        });
    }
  }, [activeTab, authToken]);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthSubmitting(true);
    try {
      const res = await fetch('/api/admin/me', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: needsSetup ? 'setup' : 'login',
          nombre: authNombre,
          email: authEmail,
          password: authPassword,
        }),
      });
      const data = (await res.json()) as {
        authenticated?: boolean;
        token?: string;
        user?: AdminUser;
        error?: string;
      };
      if (!res.ok || !data.authenticated || !data.token || !data.user) {
        throw new Error(data.error || 'No se pudo autenticar la sesión.');
      }
      setAuthPassword('');
      setNeedsSetup(false);
      onAuthSuccess(data.token, data.user);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Error de autenticación.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleSaveLoteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingLote(true);
    setLoteStatusMsg(null);
    try {
      await onSaveLote(selectedLote, {
        rol_sii: rolSii,
        estado,
        precio_clp: Number(precioClp),
        precio_uf: Number(precioUf),
        superficie_m2: Number(superficie),
        topografia,
        orientacion,
        cota_min_m: Number(cotaMin),
        cota_max_m: Number(cotaMax),
        pendiente_pct: Number(pendiente),
        notas,
      });
      setLoteStatusMsg(`Parcela #${selectedLote} guardada vía /api/admin/actualizar.`);
    } catch (err) {
      setLoteStatusMsg(err instanceof Error ? err.message : 'Error al guardar cambios.');
    } finally {
      setSavingLote(false);
    }
  };

  const handleStartNewAvance = () => {
    setEditingAvanceId('__new__');
    setAvanceTitulo('');
    setAvanceFecha('Diciembre 2026');
    setAvanceDesc('');
    setAvanceImgUrl('');
    setAvanceOrden(String(avances.length + 1));
    setAvanceMsg(null);
  };

  const handleAvanceImageFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingAvanceImg(true);
    setAvanceMsg(null);
    try {
      const uploadedUrl = await onUploadAvanceMedia(file);
      setAvanceImgUrl(uploadedUrl);
      setAvanceMsg('Fotografía subida a R2 / almacenamiento correctamente.');
    } catch (err) {
      setAvanceMsg(err instanceof Error ? err.message : 'No se pudo subir la imagen.');
    } finally {
      setUploadingAvanceImg(false);
      if (avanceFileInputRef.current) avanceFileInputRef.current.value = '';
    }
  };

  const handleSaveAvanceSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingAvance(true);
    setAvanceMsg(null);
    try {
      await onSaveAvance({
        id: editingAvanceId && editingAvanceId !== '__new__' ? editingAvanceId : undefined,
        titulo: avanceTitulo,
        fecha: avanceFecha,
        descripcion: avanceDesc,
        imagen_url: avanceImgUrl,
        orden: Number(avanceOrden) || 1,
      });
      setAvanceMsg('Hito de avance guardado y publicado en la bitácora.');
      if (editingAvanceId === '__new__') {
        setEditingAvanceId(null);
      }
    } catch (err) {
      setAvanceMsg(err instanceof Error ? err.message : 'No se pudo guardar el hito.');
    } finally {
      setSavingAvance(false);
    }
  };

  const handleDeleteAvanceClick = async (id: string) => {
    setAvanceMsg(null);
    try {
      await onDeleteAvance(id);
      setEditingAvanceId(null);
      setAvanceMsg('Hito eliminado de la bitácora.');
    } catch (err) {
      setAvanceMsg(err instanceof Error ? err.message : 'No se pudo eliminar el hito.');
    }
  };

  const handleSaveConfigSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingConfig(true);
    setConfigMsg(null);
    try {
      await onSaveConfig({
        brand_name: brandName,
        brand_subtitle: brandSubtitle,
        whatsapp_number: whatsappNumber,
        project_legal: projectLegal,
        cost_escritura: Number(costEscritura),
        cost_agua: Number(costAgua),
        cost_fosa: Number(costFosa),
        cost_cerco: Number(costCerco),
      });
      setConfigMsg('Parámetros de proyecto guardados vía /api/admin/actualizar.');
    } catch (err) {
      setConfigMsg(err instanceof Error ? err.message : 'Error al guardar configuración.');
    } finally {
      setSavingConfig(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadErr(null);
    setUploadMsg(null);
    try {
      const parsed = JSON.parse(await file.text()) as ParcelaFeatureCollection;
      const count = await onUploadGeoJson(parsed);
      setUploadMsg(
        `Se sincronizaron ${count} polígonos en R2/GeoJSON y tabla parcelas.`
      );
    } catch (err) {
      setUploadErr(err instanceof Error ? err.message : 'Archivo GeoJSON inválido.');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDownloadGeoJson = () => {
    if (!geojson) return;
    const blob = new Blob([JSON.stringify(geojson, null, 2)], {
      type: 'application/geo+json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'amuley_parcelas.geojson';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="min-h-screen bg-[#F8F9FA] text-zinc-900">
      <header className="bg-[#2D6A4F] text-white px-6 h-14 flex items-center justify-between gap-6 sticky top-0 z-30">
        <div className="flex items-center gap-4 min-w-0">
          <button
            type="button"
            onClick={onBackToMap}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-white/15 hover:bg-white/25 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Volver al Plano Público</span>
          </button>
          <div className="inline-flex items-center gap-2.5 min-w-0">
            <AmuleyLogo className="w-8 h-8 shrink-0" alt={config.brand_name} />
            <span className="font-display font-semibold text-sm truncate">
              Panel de Gestión Equipo · {config.brand_name}
            </span>
          </div>
        </div>
        {adminUser && (
          <div className="flex items-center gap-3 shrink-0">
            <span className="text-xs text-white/85 hidden sm:inline">
              {adminUser.nombre} ({adminUser.email})
            </span>
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-white/15 hover:bg-white/25 rounded-lg transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Salir</span>
            </button>
          </div>
        )}
      </header>

      {!authToken || !adminUser ? (
        <div className="max-w-md mx-auto px-6 py-16">
          <div className="rounded-xl border border-zinc-200 bg-white p-7 space-y-5">
            <div className="flex justify-center">
              <AmuleyLogo className="w-16 h-16" alt={config.brand_name} />
            </div>
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#2D6A4F]">
                <Lock className="w-4 h-4" aria-hidden="true" />
                <span>Autenticación Equipo</span>
              </div>
              <h1 className="font-display text-xl font-bold text-zinc-900">
                {checkingAuth
                  ? 'Verificando sesión...'
                  : needsSetup
                  ? 'Configurar Primer Administrador'
                  : 'Iniciar sesión en Panel de Equipo'}
              </h1>
              <p className="text-xs text-zinc-600 leading-relaxed">
                {needsSetup
                  ? 'Crea la primera cuenta administrativa en la tabla usuarios para proteger los cambios en D1 y R2.'
                  : 'Ingresa tus credenciales para editar precios, hitos de avance, polígonos GeoJSON y revisar leads.'}
              </p>
            </div>

            {!checkingAuth && (
              <form onSubmit={handleAuthSubmit} className="space-y-4">
                {needsSetup && (
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">
                      Nombre completo
                    </label>
                    <input
                      type="text"
                      required
                      value={authNombre}
                      onChange={(e) => setAuthNombre(e.target.value)}
                      className="w-full px-3.5 py-2 text-sm border border-zinc-300 rounded-lg"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    Correo electrónico
                  </label>
                  <input
                    type="email"
                    required
                    value={authEmail}
                    onChange={(e) => setAuthEmail(e.target.value)}
                    placeholder="equipo@amuley.cl"
                    className="w-full px-3.5 py-2 text-sm border border-zinc-300 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    {needsSetup ? 'Contraseña (mínimo 8 caracteres)' : 'Contraseña o clave de equipo'}
                  </label>
                  <input
                    type="password"
                    required
                    minLength={needsSetup ? 8 : 1}
                    value={authPassword}
                    onChange={(e) => setAuthPassword(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm border border-zinc-300 rounded-lg"
                  />
                </div>

                {authError && <p className="text-xs font-medium text-red-700">{authError}</p>}

                <button
                  type="submit"
                  disabled={authSubmitting}
                  className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-[#2D6A4F] hover:bg-[#1B4332] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
                >
                  {authSubmitting
                    ? 'Verificando...'
                    : needsSetup
                    ? 'Crear Administrador y Entrar'
                    : 'Entrar al Panel'}
                </button>
              </form>
            )}
          </div>
        </div>
      ) : (
        <div className="max-w-6xl mx-auto px-6 py-8 space-y-6">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-zinc-200/70 rounded-lg w-fit">
            {(
              [
                ['lotes', 'Lotes y Precios'],
                ['avances', 'Avance de Obra'],
                ['dxf', 'Importar Plano CAD (.DXF)'],
                ['geojson', 'Polígonos GeoJSON'],
                ['config', 'Marca y Llave en Mano'],
                ['consultas', 'Leads Recibidos'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  activeTab === id
                    ? 'bg-white text-zinc-900 shadow-xs'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {activeTab === 'lotes' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-4 rounded-xl border border-zinc-200 bg-white overflow-hidden">
                <div className="px-4 py-3 border-b border-zinc-200 bg-zinc-50 text-xs font-semibold text-zinc-600">
                  Selecciona una parcela
                </div>
                <div className="divide-y divide-zinc-200">
                  {lotes.map((l) => (
                    <button
                      key={l.numero_lote}
                      type="button"
                      onClick={() => {
                        setSelectedLote(l.numero_lote);
                        setLoteStatusMsg(null);
                      }}
                      className={`w-full px-4 py-3 text-left flex items-center justify-between transition-colors cursor-pointer ${
                        l.numero_lote === selectedLote ? 'bg-emerald-50' : 'hover:bg-zinc-50'
                      }`}
                    >
                      <div>
                        <p className="font-display text-sm font-semibold text-zinc-900">
                          Parcela #{l.numero_lote}
                        </p>
                        <p className="text-xs text-zinc-500 font-mono-nums">
                          {formatSquareMeters(l.superficie_m2)} · {formatCLP(l.precio_clp)}
                        </p>
                      </div>
                      <span
                        className={`text-xs font-semibold ${
                          l.estado === 'Disponible'
                            ? 'text-emerald-700'
                            : l.estado === 'Reservado'
                            ? 'text-amber-700'
                            : 'text-red-700'
                        }`}
                      >
                        {l.estado}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <form
                onSubmit={handleSaveLoteSubmit}
                className="lg:col-span-8 rounded-xl border border-zinc-200 bg-white p-6 space-y-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-zinc-200">
                  <h2 className="font-display text-lg font-bold text-zinc-900">
                    Editar Parcela #{selectedLote}
                  </h2>
                  <div className="flex gap-1 p-1 bg-zinc-100 rounded-lg border border-zinc-200">
                    {ESTADOS.map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setEstado(opt)}
                        className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                          estado === opt
                            ? 'bg-white text-zinc-900 shadow-xs'
                            : 'text-zinc-600 hover:text-zinc-900'
                        }`}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">Rol SII</label>
                    <input
                      type="text"
                      value={rolSii}
                      onChange={(e) => setRolSii(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono-nums border border-zinc-300 rounded-lg"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">
                      Precio CLP
                    </label>
                    <input
                      type="number"
                      min={0}
                      step={100000}
                      value={precioClp}
                      onChange={(e) => setPrecioClp(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono-nums border border-zinc-300 rounded-lg"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">
                      Referencia UF
                    </label>
                    <input
                      type="number"
                      min={0}
                      step={0.5}
                      value={precioUf}
                      onChange={(e) => setPrecioUf(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono-nums border border-zinc-300 rounded-lg"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">
                      Superficie (m²)
                    </label>
                    <input
                      type="number"
                      min={100}
                      value={superficie}
                      onChange={(e) => setSuperficie(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono-nums border border-zinc-300 rounded-lg"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">
                      Topografía
                    </label>
                    <input
                      type="text"
                      value={topografia}
                      onChange={(e) => setTopografia(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">
                      Orientación Solar
                    </label>
                    <input
                      type="text"
                      value={orientacion}
                      onChange={(e) => setOrientacion(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">
                      Cota Mínima (m)
                    </label>
                    <input
                      type="number"
                      value={cotaMin}
                      onChange={(e) => setCotaMin(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono-nums border border-zinc-300 rounded-lg"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">
                      Cota Máxima (m)
                    </label>
                    <input
                      type="number"
                      value={cotaMax}
                      onChange={(e) => setCotaMax(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono-nums border border-zinc-300 rounded-lg"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">
                      Pendiente (%)
                    </label>
                    <input
                      type="number"
                      step={0.1}
                      min={0}
                      value={pendiente}
                      onChange={(e) => setPendiente(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono-nums border border-zinc-300 rounded-lg"
                      required
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    Notas técnicas
                  </label>
                  <textarea
                    rows={2}
                    value={notas}
                    onChange={(e) => setNotas(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-4">
                  <button
                    type="submit"
                    disabled={savingLote}
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#2D6A4F] hover:bg-[#1B4332] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
                  >
                    <Check className="w-4 h-4" aria-hidden="true" />
                    <span>{savingLote ? 'Guardando...' : 'Guardar Cambios'}</span>
                  </button>
                  {loteStatusMsg && (
                    <p className="text-xs font-medium text-emerald-800">{loteStatusMsg}</p>
                  )}
                </div>
              </form>
            </div>
          )}

          {activeTab === 'avances' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-5 rounded-xl border border-zinc-200 bg-white overflow-hidden">
                <div className="px-4 py-3 border-b border-zinc-200 bg-zinc-50 flex items-center justify-between">
                  <span className="text-xs font-semibold text-zinc-600">
                    Hitos publicados ({avances.length})
                  </span>
                  <button
                    type="button"
                    onClick={handleStartNewAvance}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-white bg-[#2D6A4F] hover:bg-[#1B4332] rounded-md cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Nuevo Hito</span>
                  </button>
                </div>
                <div className="divide-y divide-zinc-200">
                  {avances.map((a) => (
                    <div
                      key={a.id}
                      onClick={() => {
                        setEditingAvanceId(a.id);
                        setAvanceMsg(null);
                      }}
                      className={`p-4 flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                        editingAvanceId === a.id ? 'bg-emerald-50' : 'hover:bg-zinc-50'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-[11px] font-medium text-[#2D6A4F]">{a.fecha}</p>
                        <p className="font-display text-sm font-semibold text-zinc-900 truncate">
                          {a.titulo}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteAvanceClick(a.id);
                        }}
                        aria-label={`Eliminar hito ${a.titulo}`}
                        className="p-1.5 text-zinc-400 hover:text-red-600 rounded-md cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <form
                onSubmit={handleSaveAvanceSubmit}
                className="lg:col-span-7 rounded-xl border border-zinc-200 bg-white p-6 space-y-4"
              >
                <h2 className="font-display text-lg font-bold text-zinc-900 pb-3 border-b border-zinc-200">
                  {editingAvanceId === '__new__'
                    ? 'Agregar nuevo hito de avance'
                    : 'Editar hito de avance'}
                </h2>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-zinc-700 mb-1">
                      Título del hito
                    </label>
                    <input
                      type="text"
                      required
                      value={avanceTitulo}
                      onChange={(e) => setAvanceTitulo(e.target.value)}
                      placeholder="Ej. Estacado topográfico de deslindes"
                      className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">
                      Fecha visita terreno
                    </label>
                    <input
                      type="text"
                      required
                      value={avanceFecha}
                      onChange={(e) => setAvanceFecha(e.target.value)}
                      placeholder="Ej. Diciembre 2026"
                      className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                  <div className="sm:col-span-3">
                    <label className="block text-xs font-medium text-zinc-700 mb-1">
                      URL de fotografía (R2 o enlace directo)
                    </label>
                    <input
                      type="text"
                      value={avanceImgUrl}
                      onChange={(e) => setAvanceImgUrl(e.target.value)}
                      placeholder="/api/proyecto?media=media/avances/foto.jpg"
                      className="w-full px-3 py-2 text-sm font-mono-nums border border-zinc-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">Orden</label>
                    <input
                      type="number"
                      min={1}
                      value={avanceOrden}
                      onChange={(e) => setAvanceOrden(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono-nums border border-zinc-300 rounded-lg"
                    />
                  </div>
                </div>

                <div>
                  <input
                    ref={avanceFileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleAvanceImageFile}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={uploadingAvanceImg}
                    onClick={() => avanceFileInputRef.current?.click()}
                    className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-zinc-800 bg-zinc-100 hover:bg-zinc-200 border border-zinc-200 rounded-lg cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>
                      {uploadingAvanceImg
                        ? 'Subiendo fotografía...'
                        : 'Subir foto desde dispositivo a R2'}
                    </span>
                  </button>
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    Descripción del avance
                  </label>
                  <textarea
                    rows={3}
                    value={avanceDesc}
                    onChange={(e) => setAvanceDesc(e.target.value)}
                    placeholder="Detalle técnico de los trabajos ejecutados en terreno..."
                    className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-4">
                  <button
                    type="submit"
                    disabled={savingAvance}
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#2D6A4F] hover:bg-[#1B4332] disabled:opacity-60 rounded-lg cursor-pointer"
                  >
                    <Check className="w-4 h-4" aria-hidden="true" />
                    <span>{savingAvance ? 'Guardando...' : 'Guardar Hito'}</span>
                  </button>
                  {avanceMsg && (
                    <p className="text-xs font-medium text-emerald-800">{avanceMsg}</p>
                  )}
                </div>
              </form>
            </div>
          )}

          {activeTab === 'geojson' && (
            <div className="rounded-xl border border-zinc-200 bg-white p-6 space-y-5 max-w-2xl">
              <div>
                <h2 className="font-display text-lg font-bold text-zinc-900">
                  Sincronización GeoJSON (Cloudflare R2 + D1)
                </h2>
                <p className="text-sm text-zinc-600 mt-1 leading-relaxed">
                  Al subir tu archivo exportado desde Google My Maps, se guarda en R2 (
                  <code className="font-mono-nums text-zinc-900">MEDIA_BUCKET</code>) y se
                  registran los lotes nuevos automáticamente en D1.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".geojson,.json,application/geo+json,application/json"
                  onChange={handleFileChange}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#2D6A4F] hover:bg-[#1B4332] rounded-lg cursor-pointer"
                >
                  <Upload className="w-4 h-4" aria-hidden="true" />
                  <span>Subir GeoJSON</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadGeoJson}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-zinc-800 border border-zinc-300 hover:bg-zinc-50 rounded-lg cursor-pointer"
                >
                  <Download className="w-4 h-4" aria-hidden="true" />
                  <span>Descargar GeoJSON actual ({geojson?.features.length ?? 0} lotes)</span>
                </button>
              </div>

              {uploadMsg && <p className="text-xs font-medium text-emerald-800">{uploadMsg}</p>}
              {uploadErr && <p className="text-xs font-medium text-red-700">{uploadErr}</p>}
            </div>
          )}

          {activeTab === 'dxf' && <CadDxfImporterTab onPublishGeoJson={onUploadGeoJson} />}

          {activeTab === 'config' && (
            <div className="space-y-6 max-w-3xl">
              <div className="rounded-xl border border-zinc-200 bg-white p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3.5">
                  <AmuleyLogo className="w-14 h-14 shrink-0" alt={config.brand_name} />
                  <div>
                    <h2 className="font-display text-base font-bold text-zinc-900">
                      Identidad de Marca Vectorial
                    </h2>
                    <p className="text-xs text-zinc-600 mt-0.5">
                      Descarga el emblema oficial de {config.brand_name} para imprenta, señalética o web.
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => void downloadAmuleySvg()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#2D6A4F] hover:bg-[#1B4332] rounded-lg cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Descargar SVG</span>
                  </button>
                  <button
                    type="button"
                    onClick={downloadAmuleyEps}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-zinc-800 border border-zinc-300 hover:bg-zinc-50 rounded-lg cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Descargar EPS</span>
                  </button>
                  {onOpenLogoModal && (
                    <button
                      type="button"
                      onClick={onOpenLogoModal}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-100 rounded-lg cursor-pointer"
                    >
                      <span>Abrir / Copiar</span>
                    </button>
                  )}
                </div>
              </div>

              <form
                onSubmit={handleSaveConfigSubmit}
                className="rounded-xl border border-zinc-200 bg-white p-6 space-y-5"
              >
                <h2 className="font-display text-lg font-bold text-zinc-900">
                  Configuración Marca Blanca y Costos Llave en Mano
                </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    Nombre del proyecto
                  </label>
                  <input
                    type="text"
                    value={brandName}
                    onChange={(e) => setBrandName(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    Subtítulo / Sector
                  </label>
                  <input
                    type="text"
                    value={brandSubtitle}
                    onChange={(e) => setBrandSubtitle(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    Número WhatsApp (solo dígitos)
                  </label>
                  <input
                    type="text"
                    value={whatsappNumber}
                    onChange={(e) => setWhatsappNumber(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono-nums border border-zinc-300 rounded-lg"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    Estado legal general
                  </label>
                  <input
                    type="text"
                    value={projectLegal}
                    onChange={(e) => setProjectLegal(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    Escrituración y CBR (CLP)
                  </label>
                  <input
                    type="number"
                    value={costEscritura}
                    onChange={(e) => setCostEscritura(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono-nums border border-zinc-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    Pozo profundo / Agua (CLP)
                  </label>
                  <input
                    type="number"
                    value={costAgua}
                    onChange={(e) => setCostAgua(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono-nums border border-zinc-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    Fosa séptica instalada (CLP)
                  </label>
                  <input
                    type="number"
                    value={costFosa}
                    onChange={(e) => setCostFosa(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono-nums border border-zinc-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    Cerco perimetral completo (CLP)
                  </label>
                  <input
                    type="number"
                    value={costCerco}
                    onChange={(e) => setCostCerco(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono-nums border border-zinc-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4">
                <button
                  type="submit"
                  disabled={savingConfig}
                  className="px-5 py-2.5 text-sm font-semibold text-white bg-[#2D6A4F] hover:bg-[#1B4332] rounded-lg cursor-pointer"
                >
                  {savingConfig ? 'Guardando...' : 'Guardar Configuración'}
                </button>
                {configMsg && <p className="text-xs font-medium text-emerald-800">{configMsg}</p>}
              </div>
            </form>
            </div>
          )}

          {activeTab === 'consultas' && (
            <div className="rounded-xl border border-zinc-200 bg-white overflow-hidden">
              <div className="px-5 py-3.5 border-b border-zinc-200 bg-zinc-50">
                <h2 className="font-display text-sm font-semibold text-zinc-800">
                  Leads Recibidos (/api/leads)
                </h2>
              </div>
              {leadsError ? (
                <p className="p-6 text-sm text-red-700">{leadsError}</p>
              ) : leads.length === 0 ? (
                <p className="p-8 text-center text-sm text-zinc-500">
                  Aún no hay leads registrados desde el portal público.
                </p>
              ) : (
                <div className="divide-y divide-zinc-200">
                  {leads.map((c) => (
                    <div
                      key={c.id}
                      className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div>
                        <p className="font-semibold text-sm text-zinc-900">
                          {c.nombre} · Parcela #{c.numero_lote} ·{' '}
                          <span className="text-xs font-mono-nums text-[#2D6A4F]">
                            {c.accion_origen || 'WEB'}
                          </span>
                        </p>
                        <p className="text-xs text-zinc-600 mt-0.5">
                          {c.telefono}
                          {c.email ? ` · ${c.email}` : ''}
                        </p>
                        {c.mensaje && <p className="text-xs text-zinc-700 mt-1.5">{c.mensaje}</p>}
                      </div>
                      <span className="text-xs font-mono-nums text-zinc-500 shrink-0">
                        {new Date(c.created_at).toLocaleString('es-CL')}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
