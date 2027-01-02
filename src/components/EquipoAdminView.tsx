import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Calculator,
  Check,
  Clock,
  Copy,
  Download,
  FileSpreadsheet,
  Link2,
  ListOrdered,
  Lock,
  LogOut,
  Plus,
  Sparkles,
  Tags,
  Trash2,
  Unlock,
  Upload,
  UserPlus,
  Video,
  X,
} from 'lucide-react';
import { AmuleyLogo } from './AmuleyLogo';
import { CadDxfImporterTab } from './CadDxfImporterTab';
import { CarpetaLegalTab } from './CarpetaLegalTab';
import { EstudioVisualIaTab } from './EstudioVisualIaTab';
import { FinancialSummaryBar } from './FinancialSummaryBar';
import { FotoRealOpcionIaModal } from './FotoRealOpcionIaModal';
import { ManualOperativoTab } from './ManualOperativoTab';
import { ManualPlanEditorTab } from './ManualPlanEditorTab';
import { NuevaParcelacionModal } from './NuevaParcelacionModal';
import { PdfSurfacesImporterCard } from './PdfSurfacesImporterCard';
import { VideosYouTubeTab } from './VideosYouTubeTab';
import { PostventaTab } from './PostventaTab';
import { AdminVisitasPanel } from './AdminVisitasPanel';
import { ColoresTemaTab } from './admin/ColoresTemaTab';
import { Tour360AdminTab } from './admin/Tour360AdminTab';
import { VentaExpedienteModal } from './VentaExpedienteModal';
import { DEFAULT_COMPRA_TRANQUILIDAD, DEFAULT_PUNTOS_INTERES } from '../data/fallbackProyecto';
import type {
  AvanceObraRecord,
  CompraTranquilidadConfig,
  ConsultaRecord,
  DocumentoLegalRecord,
  EstadoLote,
  LegalDocSlotId,
  LoteFoto360,
  LoteRecord,
  ParcelaFeatureCollection,
  ProjectConfig,
  ProjectSummary,
  PuntoInteresRecord,
  WebContentHeroHito,
} from '../types/parcela';
import { canCreateProjectsForRole } from '../utils/multiProyecto';
import { exportInventarioExcelCsv } from '../utils/csvExport';
import {
  computeFeatureCentroid,
  formatCLP,
  formatDecimalForInput,
  formatSquareMeters,
  formatUF,
  formatUSD,
  parseSurfaceDecimal,
  roundTo2Decimals,
} from '../utils/formatters';
import { fetchOpenMeteoElevations, isAiGeneratedMediaUrl } from '../utils/herramientas';
import { formatYmdSpanish, getExpiringLegalDocAlerts } from '../utils/legalDocs';
import { downloadAmuleyEps, downloadAmuleySvg } from '../utils/logoExport';
import {
  classifyParcelEntornos,
  normalizeEntornoLabel,
  STANDARD_ENTORNO_LABELS,
  type AutoClassifyEntornoItem,
} from '../utils/parcelFilters';
import { descargarBrochureProyectoPDF } from '../utils/brochurePdf';
import { buildSellerReferralLink } from '../utils/referral';
import { getReservationStatus } from '../utils/reservations';
import {
  createTourId,
  getLote360Photos,
  upload360Queue,
  type Optimized360Result,
  type Tour360QueueProgress,
} from '../utils/tour360';

interface AdminUser {
  email: string;
  nombre: string;
  rol: string;
}

interface EquipoAdminViewProps {
  lotes: LoteRecord[];
  avances: AvanceObraRecord[];
  documentosLegales: DocumentoLegalRecord[];
  geojson: ParcelaFeatureCollection | null;
  config: ProjectConfig;
  authToken: string | null;
  adminUser: AdminUser | null;
  ufRate?: number;
  dolarRate?: number;
  ufFecha?: string;
  onAuthSuccess: (token: string, user: AdminUser) => void;
  onLogout: () => void;
  onBackToMap: () => void;
  onSaveLote: (numeroLote: string, patch: Partial<LoteRecord>) => Promise<void>;
  onBatchUpdateLotes?: (
    updates: Array<{ numero_lote: string; patch: Partial<LoteRecord> }>
  ) => Promise<number | void>;
  onSaveConfig: (patch: Partial<ProjectConfig>) => Promise<void>;
  onConfigUpdated?: (updatedConfig: ProjectConfig) => void;
  onUploadGeoJson: (
    payload: ParcelaFeatureCollection,
    options?: { syncSuperficie?: boolean; pruneMissing?: boolean }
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
  onUploadLegalDoc: (payload: {
    tipo_doc: LegalDocSlotId;
    filename: string;
    base64Data: string;
    fecha_emision: string;
  }) => Promise<void>;
  onDeleteLegalDoc: (tipo_doc: LegalDocSlotId) => Promise<void>;
  onUploadTour360Media?: (
    optimized: Optimized360Result
  ) => Promise<{ url: string; r2_key?: string }>;
  onApplyAiMedia?: (result: {
    target: 'portada' | 'parcela';
    url: string;
    hero_image_url?: string;
    lote?: LoteRecord;
  }) => void;
  onOpenLogoModal?: () => void;
  proyectos?: ProjectSummary[];
  onSelectProyecto?: (slugOrId: string) => void;
  onProjectCreated?: (newProyecto: ProjectConfig, updatedList: ProjectSummary[]) => void;
  onProjectDeleted?: (deletedId: string, updatedList: ProjectSummary[]) => void;
  onLotesUpdated?: (updatedLotes: LoteRecord[]) => void;
}

const ESTADOS: readonly EstadoLote[] = ['Disponible', 'Reservado', 'Vendido'];

export function EquipoAdminView({
  lotes,
  avances,
  documentosLegales,
  geojson,
  config,
  authToken,
  adminUser,
  ufRate,
  dolarRate,
  ufFecha,
  onAuthSuccess,
  onLogout,
  onBackToMap,
  onSaveLote,
  onBatchUpdateLotes,
  onSaveConfig,
  onConfigUpdated,
  onUploadGeoJson,
  onSaveAvance,
  onDeleteAvance,
  onUploadAvanceMedia,
  onUploadLegalDoc,
  onDeleteLegalDoc,
  onUploadTour360Media,
  onApplyAiMedia,
  onOpenLogoModal,
  proyectos,
  onSelectProyecto,
  onProjectCreated,
  onProjectDeleted,
  onLotesUpdated,
}: EquipoAdminViewProps) {
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [adminProyectos, setAdminProyectos] = useState<ProjectSummary[]>(proyectos || []);
  const [nuevaParcelacionOpen, setNuevaParcelacionOpen] = useState(false);

  // Login / First-run setup form
  const [authNombre, setAuthNombre] = useState('Equipo Amuley');
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authSubmitting, setAuthSubmitting] = useState(false);

  const [activeTab, setActiveTab] = useState<
    | 'lotes'
    | 'avances'
    | 'videos'
    | 'tour360'
    | 'legal'
    | 'ia'
    | 'content'
    | 'dxf'
    | 'editor'
    | 'geojson'
    | 'config'
    | 'colores'
    | 'consultas'
    | 'manual'
    | 'postventa'
    | 'visitas'
  >('lotes');
  const [iaTargetLote, setIaTargetLote] = useState<string | null>(null);
  const [ventaModalLote, setVentaModalLote] = useState<LoteRecord | null>(null);
  const [selectedLote, setSelectedLote] = useState<string>(lotes[0]?.numero_lote ?? '1');
  const [lote360Uploading, setLote360Uploading] = useState(false);
  const [lote360Progress, setLote360Progress] = useState<Tour360QueueProgress | null>(null);

  const defaultUploadTour360Media = async (
    optimized: Optimized360Result
  ): Promise<{ url: string; r2_key?: string }> => {
    if (onUploadTour360Media) return onUploadTour360Media(optimized);
    if (!authToken) throw new Error('Sesión administrativa requerida para subir imágenes 360°.');
    const projId = config.id ? `?proyecto_id=${encodeURIComponent(String(config.id))}` : '';
    const res = await fetch(`/api/admin/actualizar${projId}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({
        tipo: 'tour360_upload_media',
        proyecto_id: config.id,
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
  };

  // Lote form state
  const [rolSii, setRolSii] = useState('');
  const [estado, setEstado] = useState<EstadoLote>('Disponible');
  const [precioClp, setPrecioClp] = useState('');
  const [precioUf, setPrecioUf] = useState('');
  const [precioModoMaster, setPrecioModoMaster] = useState<'uf' | 'clp'>('uf');
  const activeUfRate = ufRate || 39850;
  const activeDolarRate = dolarRate || 965;

  const handleUfChange = (val: string) => {
    setPrecioUf(val);
    const ufs = Number(val);
    if (Number.isFinite(ufs) && ufs >= 0) {
      const clp = Math.round(ufs * activeUfRate);
      setPrecioClp(String(clp));
    }
  };

  const handleClpChange = (val: string) => {
    setPrecioClp(val);
    const clps = Number(val);
    if (Number.isFinite(clps) && clps >= 0) {
      const ufs = Math.round((clps / activeUfRate) * 100) / 100;
      setPrecioUf(String(ufs));
    }
  };
  const [superficie, setSuperficie] = useState('');
  const [superficieServidumbre, setSuperficieServidumbre] = useState('0');
  const [superficieUtil, setSuperficieUtil] = useState('');
  const [topografia, setTopografia] = useState('');
  const [orientacion, setOrientacion] = useState('');
  const [cotaMin, setCotaMin] = useState('');
  const [cotaMax, setCotaMax] = useState('');
  const [pendiente, setPendiente] = useState('');
  const [notas, setNotas] = useState('');
  const [savingLote, setSavingLote] = useState(false);
  const [loteStatusMsg, setLoteStatusMsg] = useState<string | null>(null);

  const [loteStatusIsError, setLoteStatusIsError] = useState(false);

  // Correlative Roles modal & state
  interface CorrelativeItem {
    numero_lote: string;
    rol_actual: string;
    nuevo_rol: string;
  }
  const [correlativeModalOpen, setCorrelativeModalOpen] = useState(false);
  const [correlativeItems, setCorrelativeItems] = useState<CorrelativeItem[]>([]);
  const [correlativeError, setCorrelativeError] = useState<string | null>(null);
  const [correlativeInlineError, setCorrelativeInlineError] = useState<string | null>(null);
  const [correlativeSaving, setCorrelativeSaving] = useState(false);

  const handleStartCorrelative = () => {
    setLoteStatusMsg(null);
    setLoteStatusIsError(false);
    setCorrelativeError(null);
    setCorrelativeInlineError(null);
    const clean = rolSii.trim();
    if (!clean) {
      setCorrelativeInlineError(
        'Ingresa primero un Rol SII en la parcela actual (ejemplo: 1140-367).'
      );
      return;
    }

    let prefix = '';
    let startNum = NaN;
    let padLength = 0;

    if (clean.includes('-')) {
      const dashIdx = clean.lastIndexOf('-');
      prefix = clean.slice(0, dashIdx + 1);
      const numPart = clean.slice(dashIdx + 1).trim();
      if (prefix.slice(0, -1).trim().length > 0 && /^\d+$/.test(numPart)) {
        startNum = parseInt(numPart, 10);
        padLength = numPart.length;
      }
    } else {
      const match = clean.match(/^(.*?)(\d+)$/);
      if (match && match[1].trim().length > 0) {
        prefix = match[1];
        startNum = parseInt(match[2], 10);
        padLength = match[2].length;
      }
    }

    if (Number.isNaN(startNum) || !prefix) {
      setCorrelativeInlineError(
        'El Rol SII debe incluir un prefijo antes del guion y un número correlativo (ejemplo: 1140-367).'
      );
      return;
    }

    const sortedLotes = [...lotes].sort((a, b) =>
      a.numero_lote.localeCompare(b.numero_lote, 'es', { numeric: true })
    );

    const curIdx = sortedLotes.findIndex((l) => l.numero_lote === selectedLote);
    if (curIdx === -1) return;

    const subsequent = sortedLotes.slice(curIdx + 1);
    if (subsequent.length === 0) {
      setCorrelativeInlineError(
        `La Parcela #${selectedLote} es la última de la lista. No hay parcelas siguientes para autocompletar.`
      );
      return;
    }

    const items: CorrelativeItem[] = subsequent.map((lote, idx) => {
      const nextNum = startNum + (idx + 1);
      const formattedNum = String(nextNum).padStart(padLength, '0');
      return {
        numero_lote: lote.numero_lote,
        rol_actual: lote.rol_sii || 'Sin rol',
        nuevo_rol: `${prefix}${formattedNum}`,
      };
    });

    setCorrelativeItems(items);
    setCorrelativeModalOpen(true);
  };

  const handleConfirmCorrelatives = async () => {
    if (correlativeItems.length === 0) return;
    setCorrelativeSaving(true);
    setCorrelativeError(null);
    try {
      const updates = [
        { numero_lote: selectedLote, patch: { rol_sii: rolSii.trim() } },
        ...correlativeItems.map((it) => ({
          numero_lote: it.numero_lote,
          patch: { rol_sii: it.nuevo_rol },
        })),
      ];

      if (onBatchUpdateLotes) {
        await onBatchUpdateLotes(updates);
      } else {
        for (const u of updates) {
          await onSaveLote(u.numero_lote, u.patch);
        }
      }

      setCorrelativeModalOpen(false);
      setLoteStatusIsError(false);
      setLoteStatusMsg(
        `Se autocompletaron y sincronizaron ${correlativeItems.length} roles correlativos exitosamente (desde ${correlativeItems[0].nuevo_rol} hasta ${correlativeItems[correlativeItems.length - 1].nuevo_rol}).`
      );
    } catch (err) {
      setCorrelativeError(
        err instanceof Error ? err.message : 'Error al sincronizar roles correlativos.'
      );
    } finally {
      setCorrelativeSaving(false);
    }
  };

  // Proportional UF/m² pricing modal & state
  const [proportionalModalOpen, setProportionalModalOpen] = useState(false);
  const [proportionalScope, setProportionalScope] = useState<'all' | 'available'>('all');
  const [proportionalRateUfM2, setProportionalRateUfM2] = useState<number>(0);
  const [proportionalBaseUf, setProportionalBaseUf] = useState<number>(0);
  const [proportionalBaseM2, setProportionalBaseM2] = useState<number>(0);
  const [proportionalInlineError, setProportionalInlineError] = useState<string | null>(null);
  const [proportionalError, setProportionalError] = useState<string | null>(null);
  const [proportionalSaving, setProportionalSaving] = useState(false);

  const handleStartProportionalPricing = () => {
    setLoteStatusMsg(null);
    setLoteStatusIsError(false);
    setProportionalError(null);
    setProportionalInlineError(null);

    const parsedUf = Number(precioUf);
    const parsedM2 = parseSurfaceDecimal(superficie);
    const currentLotRecord = lotes.find((l) => l.numero_lote === selectedLote);
    const effectiveM2 =
      Number.isFinite(parsedM2) && parsedM2 > 0
        ? parsedM2
        : Number(currentLotRecord?.superficie_m2 ?? 0);

    if (!Number.isFinite(parsedUf) || parsedUf <= 0) {
      setProportionalInlineError(
        'Ingresa un Precio UF mayor a 0 en la parcela actual para calcular la tarifa UF/m².'
      );
      return;
    }

    if (!Number.isFinite(effectiveM2) || effectiveM2 <= 0) {
      setProportionalInlineError(
        'La parcela actual debe tener una Superficie Total mayor a 0 m².'
      );
      return;
    }

    const rate = parsedUf / effectiveM2;
    setProportionalRateUfM2(rate);
    setProportionalBaseUf(parsedUf);
    setProportionalBaseM2(effectiveM2);
    setProportionalScope('all');
    setProportionalModalOpen(true);
  };

  const proportionalTargetLotes = lotes
    .filter((l) => {
      if (proportionalScope === 'available' && l.estado !== 'Disponible') return false;
      const m2 =
        l.numero_lote === selectedLote && proportionalBaseM2 > 0
          ? proportionalBaseM2
          : Number(l.superficie_m2 ?? 0);
      return Number.isFinite(m2) && m2 > 0;
    })
    .sort((a, b) => a.numero_lote.localeCompare(b.numero_lote, 'es', { numeric: true }));

  const proportionalPreviewItems = proportionalTargetLotes.map((l) => {
    const m2 =
      l.numero_lote === selectedLote && proportionalBaseM2 > 0
        ? proportionalBaseM2
        : roundTo2Decimals(Number(l.superficie_m2 ?? 0));
    const nuevoUf =
      l.numero_lote === selectedLote
        ? roundTo2Decimals(proportionalBaseUf)
        : roundTo2Decimals(m2 * proportionalRateUfM2);
    const nuevoClp = Math.round(nuevoUf * activeUfRate);
    const nuevoUsd = Math.round(nuevoClp / activeDolarRate);
    return {
      numero_lote: l.numero_lote,
      estado: l.estado,
      superficie_m2: m2,
      precio_uf_anterior: l.precio_uf,
      nuevo_uf: nuevoUf,
      nuevo_clp: nuevoClp,
      nuevo_usd: nuevoUsd,
    };
  });

  const handleConfirmProportionalPricing = async () => {
    if (proportionalPreviewItems.length === 0) return;
    setProportionalSaving(true);
    setProportionalError(null);
    try {
      const updates = proportionalPreviewItems.map((item) => ({
        numero_lote: item.numero_lote,
        patch: {
          precio_uf: item.nuevo_uf,
          precio_clp: item.nuevo_clp,
          precio_modo_master: 'uf' as const,
        },
      }));

      if (onBatchUpdateLotes) {
        await onBatchUpdateLotes(updates);
      } else {
        for (const u of updates) {
          await onSaveLote(u.numero_lote, u.patch);
        }
      }

      setProportionalModalOpen(false);
      setLoteStatusIsError(false);
      const formattedRate = proportionalRateUfM2.toLocaleString('es-CL', {
        minimumFractionDigits: 4,
        maximumFractionDigits: 4,
      });
      setLoteStatusMsg(
        `Tarifa ${formattedRate} UF/m² aplicada a ${updates.length} ${
          updates.length === 1 ? 'parcela' : 'parcelas'
        } (${proportionalScope === 'available' ? 'solo disponibles' : 'todas'}) y sincronizada con Cloudflare D1.`
      );
    } catch (err) {
      setProportionalError(
        err instanceof Error
          ? err.message
          : 'Error al aplicar la valorización proporcional por m².'
      );
    } finally {
      setProportionalSaving(false);
    }
  };

  // Auto-clasificación inteligente de entornos según topografía y cota
  const [autoClassifyModalOpen, setAutoClassifyModalOpen] = useState(false);
  const [autoClassifyItems, setAutoClassifyItems] = useState<AutoClassifyEntornoItem[]>([]);
  const [autoClassifySaving, setAutoClassifySaving] = useState(false);
  const [autoClassifyError, setAutoClassifyError] = useState<string | null>(null);

  const entornoCategorySuggestions = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    const pushUnique = (val: string | undefined | null) => {
      const clean = normalizeEntornoLabel(val);
      if (!clean) return;
      const key = clean.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      list.push(clean);
    };
    for (const l of lotes) {
      pushUnique(l.topografia);
    }
    for (const std of STANDARD_ENTORNO_LABELS) {
      pushUnique(std);
    }
    return list;
  }, [lotes]);

  const handleStartAutoClassifyEntornos = () => {
    setLoteStatusMsg(null);
    setLoteStatusIsError(false);
    setAutoClassifyError(null);
    const classified = classifyParcelEntornos(lotes);
    setAutoClassifyItems(classified);
    setAutoClassifyModalOpen(true);
  };

  const handleChangeAutoClassifyItem = (numeroLote: string, nextTopografia: string) => {
    setAutoClassifyItems((prev) =>
      prev.map((it) =>
        it.numero_lote === numeroLote ? { ...it, nextTopografia } : it
      )
    );
  };

  const handleConfirmAutoClassifyEntornos = async () => {
    const validItems = autoClassifyItems.filter(
      (it) => normalizeEntornoLabel(it.nextTopografia).length > 0
    );
    if (validItems.length === 0) return;

    setAutoClassifySaving(true);
    setAutoClassifyError(null);
    try {
      const updates = validItems.map((it) => ({
        numero_lote: it.numero_lote,
        patch: {
          topografia: normalizeEntornoLabel(it.nextTopografia),
        },
      }));

      if (onBatchUpdateLotes) {
        await onBatchUpdateLotes(updates);
      } else {
        for (const u of updates) {
          await onSaveLote(u.numero_lote, u.patch);
        }
      }

      const updatedCurrent = validItems.find((it) => it.numero_lote === selectedLote);
      if (updatedCurrent) {
        setTopografia(normalizeEntornoLabel(updatedCurrent.nextTopografia));
      }

      const uniqueCategoriesCount = new Set(
        validItems.map((it) => normalizeEntornoLabel(it.nextTopografia).toLowerCase())
      ).size;

      setAutoClassifyModalOpen(false);
      setLoteStatusIsError(false);
      setLoteStatusMsg(
        `Entornos auto-clasificados para ${validItems.length} parcelas en ${uniqueCategoriesCount} categorías reales y sincronizados con Cloudflare D1.`
      );
    } catch (err) {
      setAutoClassifyError(
        err instanceof Error
          ? err.message
          : 'Error al guardar la auto-clasificación de entornos.'
      );
    } finally {
      setAutoClassifySaving(false);
    }
  };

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
  const DEFAULT_MARQUEE =
    'Preventa Exclusiva · Parcelas desde 5.000 m² · Rol Propio Individual · Alto Ramírez, Pichilemu';
  const DEFAULT_HERO_IMG = '/src/assets/images/hero_pichilemu_coast_1797440650210.jpg';
  const [brandName, setBrandName] = useState(config.brand_name);
  const [brandSubtitle, setBrandSubtitle] = useState(config.brand_subtitle);
  const [whatsappNumber, setWhatsappNumber] = useState(config.whatsapp_number);
  const [projectLegal, setProjectLegal] = useState(config.project_legal);
  const [marqueeText, setMarqueeText] = useState(config.marquee_text || DEFAULT_MARQUEE);
  const [heroImageUrl, setHeroImageUrl] = useState(config.hero_image_url || DEFAULT_HERO_IMG);
  const [uploadingHeroImg, setUploadingHeroImg] = useState(false);
  const heroFileInputRef = useRef<HTMLInputElement | null>(null);
  const [costEscritura, setCostEscritura] = useState(String(config.cost_escritura));
  const [costAgua, setCostAgua] = useState(String(config.cost_agua));
  const [costFosa, setCostFosa] = useState(String(config.cost_fosa));
  const [costCerco, setCostCerco] = useState(String(config.cost_cerco));
  const [pozoProfBaseM, setPozoProfBaseM] = useState(
    String(config.pozo_profundidad_base_m ?? 25)
  );
  const [pozoFactorGradiente, setPozoFactorGradiente] = useState(
    String(config.pozo_factor_gradiente ?? 0.75)
  );
  const [pozoCostoMetroClp, setPozoCostoMetroClp] = useState(
    String(config.pozo_costo_metro_clp ?? 120000)
  );
  const [cierreCostoMetroClp, setCierreCostoMetroClp] = useState(
    String(config.cierre_costo_metro_clp ?? 12000)
  );
  const [puntosInteres, setPuntosInteres] = useState<PuntoInteresRecord[]>(
    config.puntos_interes && config.puntos_interes.length > 0
      ? config.puntos_interes
      : DEFAULT_PUNTOS_INTERES
  );
  const [compraTranquilidad, setCompraTranquilidad] = useState<CompraTranquilidadConfig>(
    config.compra_tranquilidad || DEFAULT_COMPRA_TRANQUILIDAD
  );
  const [calculatingDem, setCalculatingDem] = useState(false);
  const [downloadingBrochure, setDownloadingBrochure] = useState(false);
  const [demStatusMsg, setDemStatusMsg] = useState<string | null>(null);
  const [demStatusIsError, setDemStatusIsError] = useState(false);
  const [savingConfig, setSavingConfig] = useState(false);
  const [configMsg, setConfigMsg] = useState<string | null>(null);
  const [projectActivo, setProjectActivo] = useState<boolean>(config.activo !== false);
  const [togglingActivo, setTogglingActivo] = useState(false);
  const [logoUrl, setLogoUrl] = useState<string>(config.logo_url || '');
  const logoFileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [logoUploadMsg, setLogoUploadMsg] = useState<string | null>(null);
  const [logoUploadErr, setLogoUploadErr] = useState<string | null>(null);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deleteConfirmSlug, setDeleteConfirmSlug] = useState('');
  const [deletingProyecto, setDeletingProyecto] = useState(false);
  const [deleteProyectoErr, setDeleteProyectoErr] = useState<string | null>(null);
  const prevConfigIdRef = useRef<number | undefined>(config.id);

  const buildDefaultLocationBadge = (cfg: ProjectConfig) => {
    const parts = [
      cfg.comuna?.trim(),
      cfg.sector?.trim() ? `Sector ${cfg.sector.trim()}` : '',
      'Chile',
    ].filter(Boolean);
    return parts.length > 1 ? parts.join(' · ') : 'Chile';
  };

  const buildDefaultMarquee = (cfg: ProjectConfig) => {
    const loc = [cfg.sector?.trim(), cfg.comuna?.trim()].filter(Boolean).join(', ');
    return `Preventa Exclusiva · ${cfg.brand_name} · Parcelas desde 5.000 m² · Rol Propio Individual${loc ? ` · ${loc}` : ''}`;
  };

  const buildDefaultContactEmail = (cfg: ProjectConfig) => {
    if (cfg.contact_email?.trim()) return cfg.contact_email.trim();
    const s = (cfg.slug || '').trim().toLowerCase();
    return s && s !== 'amuley' ? `contacto@${s}.cl` : 'amuleypichilemu@gmail.com';
  };

  const buildDefaultHeroHitos = (cfg: ProjectConfig): WebContentHeroHito[] => {
    const loc = [cfg.sector?.trim(), cfg.comuna?.trim()].filter(Boolean).join(' · ') || 'Entorno natural';
    if (Array.isArray(cfg.contenido_web?.hero?.hitos) && cfg.contenido_web.hero.hitos.length > 0) {
      return cfg.contenido_web.hero.hitos.slice(0, 4);
    }
    return [
      { label: 'Desde', value: 'Consultar', detail: 'Precios actualizados en UF' },
      { label: 'Superficie', value: '5.000 m² promedio', detail: 'Amplias superficies delimitadas' },
      { label: 'Situación Legal', value: 'Rol Propio SII', detail: 'Listas para escriturar' },
      { label: 'Entorno', value: 'Naturaleza y Plusvalía', detail: loc },
    ];
  };

  // Website Content Editor State
  const [webHeroBadge, setWebHeroBadge] = useState(
    config.contenido_web?.hero?.badge || buildDefaultLocationBadge(config)
  );
  const [webHeroTitle, setWebHeroTitle] = useState(
    config.contenido_web?.hero?.title || config.brand_name
  );
  const [webHeroSubtitle, setWebHeroSubtitle] = useState(
    config.contenido_web?.hero?.subtitle || config.brand_subtitle
  );
  const [webHeroDesc, setWebHeroDesc] = useState(
    config.contenido_web?.hero?.description || ''
  );
  const [webHeroHitos, setWebHeroHitos] = useState<WebContentHeroHito[]>(() =>
    buildDefaultHeroHitos(config)
  );
  const [webHeroImgUrl, setWebHeroImgUrl] = useState(
    config.hero_image_url || '/src/assets/images/hero_pichilemu_coast_1797440650210.jpg'
  );
  const [webHeroVideoUrl, setWebHeroVideoUrl] = useState(config.hero_video_url || '');
  const [uploadingHeroVideo, setUploadingHeroVideo] = useState(false);
  const [removingHeroVideo, setRemovingHeroVideo] = useState(false);
  const [heroVideoMsg, setHeroVideoMsg] = useState<string | null>(null);
  const [heroVideoErr, setHeroVideoErr] = useState<string | null>(null);
  const heroVideoInputRef = useRef<HTMLInputElement | null>(null);
  const [webMarqueeText, setWebMarqueeText] = useState(
    config.marquee_text || buildDefaultMarquee(config)
  );

  const [webConectTag, setWebConectTag] = useState(
    config.contenido_web?.conectividad?.tag || `Conectividad y entorno · ${buildDefaultLocationBadge(config)}`
  );
  const [webConectTitle, setWebConectTitle] = useState(
    config.contenido_web?.conectividad?.title || 'Entorno consolidado con excelente conectividad'
  );
  const [webConectDesc, setWebConectDesc] = useState(
    config.contenido_web?.conectividad?.description || ''
  );
  const [webConectImgUrl, setWebConectImgUrl] = useState(
    config.conectividad_image_url || '/src/assets/images/parcela_vista_mar_1797440652100.jpg'
  );
  const [webPuntosInteres, setWebPuntosInteres] = useState<PuntoInteresRecord[]>(
    config.puntos_interes && config.puntos_interes.length > 0
      ? config.puntos_interes
      : DEFAULT_PUNTOS_INTERES
  );

  const [webCompraTitulo, setWebCompraTitulo] = useState(
    config.contenido_web?.compra?.titulo || 'Compra con tranquilidad'
  );
  const [webCompraSub, setWebCompraSub] = useState(
    config.contenido_web?.compra?.subtitulo || 'Respaldo legal y modalidades comerciales'
  );
  const [webCompraConfig, setWebCompraConfig] = useState<CompraTranquilidadConfig>(
    config.compra_tranquilidad || DEFAULT_COMPRA_TRANQUILIDAD
  );

  const [webContactoTitulo, setWebContactoTitulo] = useState(
    config.contenido_web?.contacto?.titulo || 'Agenda una visita o solicita carpeta legal'
  );
  const [webContactoDesc, setWebContactoDesc] = useState(
    config.contenido_web?.contacto?.descripcion || ''
  );
  const [webContactoEmail, setWebContactoEmail] = useState(
    config.contenido_web?.contacto?.email || buildDefaultContactEmail(config)
  );
  const [webContactoPie, setWebContactoPie] = useState(
    config.contenido_web?.contacto?.pie_legal || 'Rol propio individual, listas para escriturar.'
  );
  const [webWhatsappNum, setWebWhatsappNum] = useState(config.whatsapp_number);
  const [webVideosTitulo, setWebVideosTitulo] = useState(
    config.contenido_web?.videos_titulo || 'Videos Promocionales y Recorridos en Terreno'
  );
  const [webVideosBajada, setWebVideosBajada] = useState(
    config.contenido_web?.videos_bajada ||
      'Descubre las vistas panorámicas, caminos de servidumbre, vegetación nativa y topografía real de nuestro proyecto a través de nuestros registros audiovisuales.'
  );
  const [webRecorridos360Titulo, setWebRecorridos360Titulo] = useState(
    config.contenido_web?.recorridos_360_titulo ||
      'Explora cada sector en vista esférica interactiva'
  );
  const [webRecorridos360Bajada, setWebRecorridos360Bajada] = useState(
    config.contenido_web?.recorridos_360_bajada ||
      'Selecciona una colección para navegar sus tomas panorámicas conectadas, girar libremente en 360° y orientarte con la brújula y el radar.'
  );

  const [savingWebContent, setSavingWebContent] = useState(false);
  const [webContentMsg, setWebContentMsg] = useState<string | null>(null);

  // Modal State for FotoRealOpcionIaModal
  const [fotoModalOpen, setFotoModalOpen] = useState(false);
  const [fotoModalTarget, setFotoModalTarget] = useState<'hero' | 'conectividad' | 'parcela'>('hero');
  const [fotoModalTitle, setFotoModalTitle] = useState('');
  const [fotoModalCurrentUrl, setFotoModalCurrentUrl] = useState('');

  const handleSaveWebContentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingWebContent(true);
    setWebContentMsg(null);
    try {
      await onSaveConfig({
        brand_name: webHeroTitle,
        brand_subtitle: webHeroSubtitle,
        marquee_text: webMarqueeText,
        hero_image_url: webHeroImgUrl,
        hero_video_url: webHeroVideoUrl,
        conectividad_image_url: webConectImgUrl,
        whatsapp_number: webWhatsappNum,
        contact_email: webContactoEmail,
        puntos_interes: webPuntosInteres.filter((p) => p.nombre.trim().length > 0),
        compra_tranquilidad: webCompraConfig,
        contenido_web: {
          ...(config.contenido_web || {}),
          hero: {
            badge: webHeroBadge,
            title: webHeroTitle,
            subtitle: webHeroSubtitle,
            description: webHeroDesc,
            hitos: webHeroHitos.filter((h) => h.label.trim() || h.value.trim()),
          },
          conectividad: {
            tag: webConectTag,
            title: webConectTitle,
            description: webConectDesc,
            imagen_url: webConectImgUrl,
          },
          compra: {
            titulo: webCompraTitulo,
            subtitulo: webCompraSub,
          },
          contacto: {
            titulo: webContactoTitulo,
            descripcion: webContactoDesc,
            email: webContactoEmail,
            pie_legal: webContactoPie,
          },
          videos_titulo: webVideosTitulo.trim(),
          videos_bajada: webVideosBajada.trim(),
          recorridos_360_titulo: webRecorridos360Titulo.trim(),
          recorridos_360_bajada: webRecorridos360Bajada.trim(),
        },
      });
      setWebContentMsg('✓ Textos y contenido web guardados exitosamente en Cloudflare D1.');
    } catch (err) {
      setWebContentMsg(err instanceof Error ? err.message : 'Error al guardar contenido web.');
    } finally {
      setSavingWebContent(false);
    }
  };

  const handleHeroVideoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setHeroVideoErr(null);
    setHeroVideoMsg(null);

    const isMp4Type = !file.type || file.type === 'video/mp4' || file.type === 'application/octet-stream';
    const isMp4Ext = file.name.toLowerCase().endsWith('.mp4');
    if (!isMp4Type || !isMp4Ext) {
      setHeroVideoErr('Formato no soportado. Selecciona un archivo de video .mp4 (H.264).');
      e.target.value = '';
      return;
    }
    const maxBytes = 15 * 1024 * 1024;
    if (file.size > maxBytes) {
      setHeroVideoErr('El archivo supera el límite máximo permitido de 15 MB.');
      e.target.value = '';
      return;
    }

    setUploadingHeroVideo(true);
    try {
      const formData = new FormData();
      formData.append('tipo', 'hero_upload_video');
      formData.append('proyecto_id', String(config.id ?? 1));
      formData.append('file', file);

      const res = await fetch('/api/admin/actualizar', {
        method: 'POST',
        headers: authToken ? { Authorization: `Bearer ${authToken}` } : undefined,
        body: formData,
      });
      const data = (await res.json()) as {
        error?: string;
        hero_video_url?: string;
        config?: ProjectConfig;
      };
      if (!res.ok) {
        throw new Error(data.error || 'No se pudo subir el video de portada a R2.');
      }

      const nextVideoUrl = data.hero_video_url || '';
      setWebHeroVideoUrl(nextVideoUrl);
      if (data.config && onConfigUpdated) {
        onConfigUpdated(data.config);
      } else {
        await onSaveConfig({ hero_video_url: nextVideoUrl });
      }
      setHeroVideoMsg('✓ Video de portada subido a R2 y activado en la portada pública.');
    } catch (err) {
      setHeroVideoErr(err instanceof Error ? err.message : 'Error al subir el video.');
    } finally {
      setUploadingHeroVideo(false);
      e.target.value = '';
    }
  };

  const handleRemoveHeroVideo = async () => {
    setHeroVideoErr(null);
    setHeroVideoMsg(null);
    setRemovingHeroVideo(true);
    try {
      await onSaveConfig({ hero_video_url: '' });
      setWebHeroVideoUrl('');
      setHeroVideoMsg('✓ Video quitado. La portada vuelve a mostrar la imagen estática.');
    } catch (err) {
      setHeroVideoErr(err instanceof Error ? err.message : 'Error al quitar el video.');
    } finally {
      setRemovingHeroVideo(false);
    }
  };

  useEffect(() => {
    setBrandName(config.brand_name);
    setBrandSubtitle(config.brand_subtitle);
    setWhatsappNumber(config.whatsapp_number);
    setProjectLegal(config.project_legal);
    setProjectActivo(config.activo !== false);
    setLogoUrl(config.logo_url || config.logo_data_url || '');
    setMarqueeText(config.marquee_text || buildDefaultMarquee(config));
    setHeroImageUrl(config.hero_image_url || DEFAULT_HERO_IMG);
    setCostEscritura(String(config.cost_escritura));
    setCostAgua(String(config.cost_agua));
    setCostFosa(String(config.cost_fosa));
    setCostCerco(String(config.cost_cerco));
    setPozoProfBaseM(String(config.pozo_profundidad_base_m ?? 25));
    setPozoFactorGradiente(String(config.pozo_factor_gradiente ?? 0.75));
    setPozoCostoMetroClp(String(config.pozo_costo_metro_clp ?? 120000));
    setCierreCostoMetroClp(String(config.cierre_costo_metro_clp ?? 12000));
    setPuntosInteres(
      config.puntos_interes && config.puntos_interes.length > 0
        ? config.puntos_interes
        : DEFAULT_PUNTOS_INTERES
    );
    setCompraTranquilidad(
      config.compra_tranquilidad || DEFAULT_COMPRA_TRANQUILIDAD
    );

    setWebHeroBadge(config.contenido_web?.hero?.badge || buildDefaultLocationBadge(config));
    setWebHeroTitle(config.contenido_web?.hero?.title || config.brand_name);
    setWebHeroSubtitle(config.contenido_web?.hero?.subtitle || config.brand_subtitle);
    setWebHeroDesc(config.contenido_web?.hero?.description || '');
    setWebHeroHitos(buildDefaultHeroHitos(config));
    setWebHeroImgUrl(config.hero_image_url || '/src/assets/images/hero_pichilemu_coast_1797440650210.jpg');
    setWebHeroVideoUrl(config.hero_video_url || '');
    setWebMarqueeText(config.marquee_text || buildDefaultMarquee(config));
    setWebConectTag(
      config.contenido_web?.conectividad?.tag || `Conectividad y entorno · ${buildDefaultLocationBadge(config)}`
    );
    setWebConectTitle(
      config.contenido_web?.conectividad?.title || 'Entorno consolidado con excelente conectividad'
    );
    setWebConectDesc(config.contenido_web?.conectividad?.description || '');
    setWebConectImgUrl(
      config.conectividad_image_url || '/src/assets/images/parcela_vista_mar_1797440652100.jpg'
    );
    setWebPuntosInteres(
      config.puntos_interes && config.puntos_interes.length > 0
        ? config.puntos_interes
        : DEFAULT_PUNTOS_INTERES
    );
    setWebCompraTitulo(config.contenido_web?.compra?.titulo || 'Compra con tranquilidad');
    setWebCompraSub(
      config.contenido_web?.compra?.subtitulo || 'Respaldo legal y modalidades comerciales'
    );
    setWebCompraConfig(config.compra_tranquilidad || DEFAULT_COMPRA_TRANQUILIDAD);
    setWebContactoTitulo(
      config.contenido_web?.contacto?.titulo || 'Agenda una visita o solicita carpeta legal'
    );
    setWebContactoDesc(config.contenido_web?.contacto?.descripcion || '');
    setWebContactoEmail(config.contenido_web?.contacto?.email || buildDefaultContactEmail(config));
    setWebContactoPie(
      config.contenido_web?.contacto?.pie_legal || 'Rol propio individual, listas para escriturar.'
    );
    setWebWhatsappNum(config.whatsapp_number);
    setWebVideosTitulo(
      config.contenido_web?.videos_titulo || 'Videos Promocionales y Recorridos en Terreno'
    );
    setWebVideosBajada(
      config.contenido_web?.videos_bajada ||
        'Descubre las vistas panorámicas, caminos de servidumbre, vegetación nativa y topografía real de nuestro proyecto a través de nuestros registros audiovisuales.'
    );
    setWebRecorridos360Titulo(
      config.contenido_web?.recorridos_360_titulo ||
        'Explora cada sector en vista esférica interactiva'
    );
    setWebRecorridos360Bajada(
      config.contenido_web?.recorridos_360_bajada ||
        'Selecciona una colección para navegar sus tomas panorámicas conectadas, girar libremente en 360° y orientarte con la brújula y el radar.'
    );

    if (prevConfigIdRef.current !== config.id) {
      prevConfigIdRef.current = config.id;
      setConfigMsg(null);
      setWebContentMsg(null);
      setLogoUploadMsg(null);
      setLogoUploadErr(null);
      setConfirmDeleteOpen(false);
      setDeleteConfirmSlug('');
      setDeleteProyectoErr(null);
    }
  }, [config]);

  const handleLogoFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setLogoUploadErr(null);
    setLogoUploadMsg(null);

    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setLogoUploadErr('Formato no soportado. Sube tu logo en PNG, JPG o WebP.');
      if (logoFileInputRef.current) logoFileInputRef.current.value = '';
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      setLogoUploadErr('El logo supera el límite permitido de 4 MB.');
      if (logoFileInputRef.current) logoFileInputRef.current.value = '';
      return;
    }

    setUploadingLogo(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('No se pudo leer el archivo del logo.'));
        reader.readAsDataURL(file);
      });
      const base64Data = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
      const res = await fetch('/api/admin/actualizar', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        },
        body: JSON.stringify({
          tipo: 'proyecto_upload_logo',
          proyecto_id: config.id ?? 1,
          contentType: file.type,
          base64Data,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        logo_url?: string;
        config?: ProjectConfig;
        error?: string;
      };
      if (!res.ok || !data.logo_url) {
        throw new Error(data.error || 'No se pudo subir el logo a R2.');
      }
      const nextConfig = data.config ?? null;
      const freshLogoUrl = (nextConfig?.logo_url || data.logo_url || '').trim();
      setLogoUrl(freshLogoUrl);
      setAdminProyectos((prev) =>
        prev.map((p) =>
          String(p.id) === String(config.id ?? 1) ? { ...p, logo_url: freshLogoUrl } : p
        )
      );
      if (nextConfig) {
        onConfigUpdated?.(nextConfig);
      } else {
        onConfigUpdated?.({ ...config, logo_url: freshLogoUrl });
      }
      setLogoUploadMsg('✓ Logo guardado en R2 y aplicado en Navbar, Hero y Footer.');
    } catch (err) {
      setLogoUploadErr(err instanceof Error ? err.message : 'Error al subir el logo.');
    } finally {
      setUploadingLogo(false);
      if (logoFileInputRef.current) logoFileInputRef.current.value = '';
    }
  };

  const handleRemoveLogo = async () => {
    setLogoUploadErr(null);
    setLogoUploadMsg(null);
    setUploadingLogo(true);
    try {
      await onSaveConfig({ logo_url: '' });
      setLogoUrl('');
      setLogoUploadMsg('Logo personalizado removido. Se mostrará la insignia del proyecto.');
    } catch (err) {
      setLogoUploadErr(err instanceof Error ? err.message : 'Error al quitar el logo.');
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleToggleProjectActivo = async () => {
    const nextActivo = !projectActivo;
    setTogglingActivo(true);
    setConfigMsg(null);
    try {
      await onSaveConfig({ activo: nextActivo });
      setProjectActivo(nextActivo);
      setAdminProyectos((prev) =>
        prev.map((p) =>
          String(p.id) === String(config.id ?? 1) ? { ...p, activo: nextActivo } : p
        )
      );
      setConfigMsg(
        nextActivo
          ? '✓ Visibilidad actualizada a Activo (Público): visible en el selector del Navbar.'
          : '✓ Visibilidad actualizada a Borrador: oculto del selector desplegable público.'
      );
    } catch (err) {
      setConfigMsg(err instanceof Error ? err.message : 'Error al cambiar la visibilidad pública.');
    } finally {
      setTogglingActivo(false);
    }
  };

  const handleConfirmDeleteProyecto = async () => {
    const targetId = String(config.id ?? '').trim();
    const expectedSlug = String(config.slug ?? '').trim().toLowerCase();
    if (!targetId || targetId === '1') return;
    if (!expectedSlug || deleteConfirmSlug.trim().toLowerCase() !== expectedSlug) {
      setDeleteProyectoErr(`Escribe exactamente "${config.slug}" para confirmar la eliminación.`);
      return;
    }
    setDeletingProyecto(true);
    setDeleteProyectoErr(null);
    try {
      const res = await fetch(`/api/admin/proyectos?id=${encodeURIComponent(targetId)}`, {
        method: 'DELETE',
        headers: {
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        },
      });
      const data = (await res.json()) as {
        ok?: boolean;
        deleted_id?: string;
        proyectos?: ProjectSummary[];
        error?: string;
      };
      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'No se pudo eliminar la parcelación.');
      }
      const nextList = Array.isArray(data.proyectos) ? data.proyectos : [];
      setAdminProyectos(nextList);
      setConfirmDeleteOpen(false);
      setDeleteConfirmSlug('');
      onProjectDeleted?.(targetId, nextList);
    } catch (err) {
      setDeleteProyectoErr(err instanceof Error ? err.message : 'Error al eliminar la parcelación.');
    } finally {
      setDeletingProyecto(false);
    }
  };

  // GeoJSON upload state
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadMsg, setUploadMsg] = useState<string | null>(null);
  const [uploadErr, setUploadErr] = useState<string | null>(null);

  // Leads & Sellers Referral state
  const [leads, setLeads] = useState<ConsultaRecord[]>([]);
  const [leadsError, setLeadsError] = useState<string | null>(null);
  const [leadSellerFilter, setLeadSellerFilter] = useState<string>('todos');
  const [teamUsers, setTeamUsers] = useState<AdminUser[]>([]);
  const [copiedSellerEmail, setCopiedSellerEmail] = useState<string | null>(null);
  const [newSellerNombre, setNewSellerNombre] = useState('');
  const [newSellerEmail, setNewSellerEmail] = useState('');
  const [newSellerPassword, setNewSellerPassword] = useState('');
  const [newSellerRol, setNewSellerRol] = useState<'vendedor' | 'admin'>('vendedor');
  const [creatingSeller, setCreatingSeller] = useState(false);
  const [sellerMsg, setSellerMsg] = useState<string | null>(null);
  const [sellerErr, setSellerErr] = useState<string | null>(null);
  const [releasingLote, setReleasingLote] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setCheckingAuth(true);
    fetch('/api/admin/me', {
      headers: authToken ? { Authorization: `Bearer ${authToken}` } : {},
      cache: 'no-store',
    })
      .then((r) => r.json())
      .then(
        (data: {
          authenticated?: boolean;
          needsSetup?: boolean;
          user?: AdminUser | null;
          users?: AdminUser[];
        }) => {
          if (!active) return;
          setNeedsSetup(Boolean(data.needsSetup));
          if (data.authenticated && Array.isArray(data.users)) {
            setTeamUsers(data.users);
          }
          if (!data.authenticated && authToken) {
            onLogout();
          }
        }
      )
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
    if (Array.isArray(proyectos) && proyectos.length > 0) {
      setAdminProyectos(proyectos);
    }
  }, [proyectos]);

  useEffect(() => {
    if (!authToken) return;
    let active = true;
    fetch('/api/admin/proyectos', {
      headers: { Authorization: `Bearer ${authToken}` },
      cache: 'no-store',
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { proyectos?: ProjectSummary[] } | null) => {
        if (active && data && Array.isArray(data.proyectos)) {
          setAdminProyectos(data.proyectos);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [authToken, config.id]);

  useEffect(() => {
    setSelectedLote(lotes[0]?.numero_lote ?? '');
    setEditingAvanceId(avances[0]?.id ?? null);
    setIaTargetLote(null);
    setLeads([]);
    setLeadsError(null);
    setUploadMsg(null);
    setUploadErr(null);
    setLoteStatusMsg(null);
    setAvanceMsg(null);
    setConfigMsg(null);
    setWebContentMsg(null);
    setDemStatusMsg(null);
    setCorrelativeModalOpen(false);
    setProportionalModalOpen(false);
    setAutoClassifyModalOpen(false);
    if (lotes.length === 0) {
      setRolSii('');
      setEstado('Disponible');
      setPrecioClp('');
      setPrecioUf('');
      setSuperficie('');
      setSuperficieServidumbre('0');
      setSuperficieUtil('');
      setTopografia('');
      setOrientacion('');
      setCotaMin('');
      setCotaMax('');
      setPendiente('');
      setNotas('');
    }
  }, [config.id]);

  useEffect(() => {
    const current = lotes.find((l) => l.numero_lote === selectedLote) ?? lotes[0];
    if (!current) return;
    if (current.numero_lote !== selectedLote) setSelectedLote(current.numero_lote);
    setRolSii(current.rol_sii);
    setEstado(current.estado);
    setPrecioClp(String(current.precio_clp));
    setPrecioUf(String(current.precio_uf));
    setPrecioModoMaster(current.precio_modo_master || 'uf');
    const totalM2 = roundTo2Decimals(Number(current.superficie_m2 ?? 0));
    const servM2 = Math.max(0, roundTo2Decimals(Number(current.superficie_servidumbre_m2 ?? 0)));
    const utilM2 = Number.isFinite(Number(current.superficie_util_m2))
      ? Math.max(0, roundTo2Decimals(Number(current.superficie_util_m2)))
      : Math.max(0, roundTo2Decimals(totalM2 - servM2));
    setSuperficie(formatDecimalForInput(totalM2));
    setSuperficieServidumbre(formatDecimalForInput(servM2));
    setSuperficieUtil(formatDecimalForInput(utilM2));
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
      const proyectoIdParam = encodeURIComponent(String(config.id ?? 1));
      fetch(`/api/leads?proyecto_id=${proyectoIdParam}`, {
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
  }, [activeTab, authToken, config.id]);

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
    setLoteStatusIsError(false);
    setCorrelativeInlineError(null);
    try {
      const parsedTotal = parseSurfaceDecimal(superficie);
      const parsedServRaw = parseSurfaceDecimal(superficieServidumbre);
      const parsedUtilRaw = parseSurfaceDecimal(superficieUtil);

      if (!Number.isFinite(parsedTotal) || parsedTotal <= 0) {
        throw new Error('Ingresa una Superficie Total válida (mayor a 0).');
      }
      if (superficieServidumbre.trim() !== '' && (!Number.isFinite(parsedServRaw) || parsedServRaw < 0)) {
        throw new Error('Ingresa una Superficie de Servidumbre válida (0 o mayor).');
      }
      if (superficieUtil.trim() !== '' && (!Number.isFinite(parsedUtilRaw) || parsedUtilRaw < 0)) {
        throw new Error('Ingresa una Superficie Útil válida (0 o mayor).');
      }

      const finalServ = Number.isFinite(parsedServRaw) ? Math.max(0, parsedServRaw) : 0;
      const finalUtil = Number.isFinite(parsedUtilRaw)
        ? Math.max(0, parsedUtilRaw)
        : Math.max(0, roundTo2Decimals(parsedTotal - finalServ));

      await onSaveLote(selectedLote, {
        rol_sii: rolSii,
        estado,
        precio_clp: Number(precioClp),
        precio_uf: Number(precioUf),
        precio_modo_master: precioModoMaster,
        superficie_m2: parsedTotal,
        superficie_servidumbre_m2: finalServ,
        superficie_util_m2: finalUtil,
        topografia,
        orientacion,
        cota_min_m: Number(cotaMin),
        cota_max_m: Number(cotaMax),
        pendiente_pct: Number(pendiente),
        notas,
      });
      setLoteStatusIsError(false);
      setLoteStatusMsg(`Parcela #${selectedLote} guardada vía /api/admin/actualizar.`);

      if (estado === 'Vendido') {
        const targetL = lotes.find((l) => l.numero_lote === selectedLote) || {
          numero_lote: selectedLote,
          rol_sii: rolSii,
          estado: 'Vendido',
          precio_clp: Number(precioClp),
          precio_uf: Number(precioUf),
          superficie_m2: parsedTotal,
          superficie_util_m2: finalUtil,
          superficie_servidumbre_m2: finalServ,
          orientacion,
          topografia,
          cota_min_m: Number(cotaMin),
          cota_max_m: Number(cotaMax),
          pendiente_pct: Number(pendiente),
          rol_propio: true,
          vista_360_url: '',
          notas,
          updated_at: new Date().toISOString(),
        };
        setVentaModalLote(targetL as LoteRecord);
      }
    } catch (err) {
      setLoteStatusIsError(true);
      setLoteStatusMsg(err instanceof Error ? err.message : 'Error al guardar cambios.');
    } finally {
      setSavingLote(false);
    }
  };

  const handleReleaseReservation = async (numeroLote: string) => {
    setReleasingLote(numeroLote);
    setLoteStatusMsg(null);
    setLoteStatusIsError(false);
    try {
      await onSaveLote(numeroLote, { estado: 'Disponible', fecha_reserva: null });
      if (selectedLote === numeroLote) {
        setEstado('Disponible');
      }
      setLoteStatusMsg(`Reserva de Parcela #${numeroLote} liberada a Disponible.`);
    } catch (err) {
      setLoteStatusIsError(true);
      setLoteStatusMsg(
        err instanceof Error ? err.message : 'No se pudo liberar la reserva.'
      );
    } finally {
      setReleasingLote(null);
    }
  };

  const handleCopyReferralLink = async (email: string) => {
    const link = buildSellerReferralLink(email);
    setSellerErr(null);
    try {
      await navigator.clipboard.writeText(link);
      setCopiedSellerEmail(email);
      setTimeout(() => {
        setCopiedSellerEmail((prev) => (prev === email ? null : prev));
      }, 2600);
    } catch {
      setSellerMsg(`Copia este enlace manualmente: ${link}`);
    }
  };

  const handleCreateSellerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authToken) return;
    setCreatingSeller(true);
    setSellerErr(null);
    setSellerMsg(null);
    try {
      const res = await fetch('/api/admin/me', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          action: 'create_user',
          nombre: newSellerNombre.trim(),
          email: newSellerEmail.trim().toLowerCase(),
          password: newSellerPassword,
          rol: newSellerRol,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        users?: AdminUser[];
        error?: string;
      };
      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'No se pudo registrar el vendedor.');
      }
      if (Array.isArray(data.users)) {
        setTeamUsers(data.users);
      }
      setNewSellerNombre('');
      setNewSellerEmail('');
      setNewSellerPassword('');
      setSellerMsg('Usuario registrado y enlace de referido habilitado.');
    } catch (err) {
      setSellerErr(err instanceof Error ? err.message : 'Error al registrar usuario.');
    } finally {
      setCreatingSeller(false);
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

  const handleHeroImageFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingHeroImg(true);
    setConfigMsg(null);
    try {
      const uploadedUrl = await onUploadAvanceMedia(file);
      setHeroImageUrl(uploadedUrl);
      setConfigMsg(
        'Fotografía de portada subida a R2. Haz clic en "Guardar Configuración" para publicarla.'
      );
    } catch (err) {
      setConfigMsg(err instanceof Error ? err.message : 'No se pudo subir la imagen de portada.');
    } finally {
      setUploadingHeroImg(false);
      if (heroFileInputRef.current) heroFileInputRef.current.value = '';
    }
  };

  const handleCalculateDemElevations = async () => {
    if (!geojson || geojson.features.length === 0) {
      setDemStatusIsError(true);
      setDemStatusMsg('No hay polígonos GeoJSON cargados para calcular centroides.');
      return;
    }

    setCalculatingDem(true);
    setDemStatusIsError(false);
    setDemStatusMsg(null);
    try {
      const coords: Array<{ numeroLote: string; lat: number; lng: number }> = [];
      for (const feat of geojson.features) {
        const num = String(feat.properties?.numero_lote ?? '').trim();
        if (!num) continue;
        const center = computeFeatureCentroid(feat);
        if (!center) continue;
        coords.push({ numeroLote: num, lat: center[0], lng: center[1] });
      }

      if (coords.length === 0) {
        throw new Error('No se pudieron obtener coordenadas válidas desde el GeoJSON.');
      }

      const elevationMap = await fetchOpenMeteoElevations(coords);
      const updates = Object.entries(elevationMap).map(([numero_lote, elev]) => ({
        numero_lote,
        patch: {
          cota_min_m: elev,
          cota_max_m: elev,
        },
      }));

      if (updates.length === 0) {
        throw new Error('La API DEM satelital no devolvió elevaciones válidas.');
      }

      if (onBatchUpdateLotes) {
        await onBatchUpdateLotes(updates);
      } else {
        for (const u of updates) {
          await onSaveLote(u.numero_lote, u.patch);
        }
      }

      const elevVals = Object.values(elevationMap);
      const minElev = Math.min(...elevVals);
      const maxElev = Math.max(...elevVals);
      const baseDepth = Number(pozoProfBaseM) || 25;
      const factor = Number(pozoFactorGradiente) || 0.75;
      const minDepth = Math.round(baseDepth);
      const maxDepth = Math.round(baseDepth + (maxElev - minElev) * factor);

      setDemStatusIsError(false);
      setDemStatusMsg(
        `Cotas DEM satelitales actualizadas en D1 para ${updates.length} parcelas (rango ${minElev}–${maxElev} m s.n.m. · napa estimada entre ${minDepth} y ${maxDepth} m).`
      );
    } catch (err) {
      setDemStatusIsError(true);
      setDemStatusMsg(
        err instanceof Error
          ? err.message
          : 'Error al consultar la API satelital de elevación (Open-Meteo).'
      );
    } finally {
      setCalculatingDem(false);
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
        marquee_text: marqueeText,
        hero_image_url: heroImageUrl,
        logo_url: (logoUrl || config.logo_url || '').trim(),
        activo: projectActivo,
        cost_escritura: Number(costEscritura),
        cost_agua: Number(costAgua),
        cost_fosa: Number(costFosa),
        cost_cerco: Number(costCerco),
        pozo_profundidad_base_m: Math.max(1, Number(pozoProfBaseM) || 25),
        pozo_factor_gradiente: Math.max(0, Number(pozoFactorGradiente) || 0.75),
        pozo_costo_metro_clp: Math.max(0, Math.round(Number(pozoCostoMetroClp) || 120000)),
        cierre_costo_metro_clp: Math.max(0, Math.round(Number(cierreCostoMetroClp) || 12000)),
        puntos_interes: puntosInteres.filter((p) => p.nombre.trim().length > 0),
        compra_tranquilidad: compraTranquilidad,
      });
      setConfigMsg('Parámetros de proyecto, puntos de interés y compra con tranquilidad guardados en D1.');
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
    a.download = `${config.slug || 'proyecto'}_parcelas.geojson`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="min-h-screen bg-[#F8F9FA] text-zinc-900 amuley-print-reset-container">
      <header
        className="px-4 sm:px-6 min-h-14 py-2 flex flex-wrap items-center justify-between gap-3 sticky top-0 z-30 print:hidden amuley-print-hide shadow-xs"
        style={{
          backgroundColor: 'var(--brand-primary, #2D6A4F)',
          color: 'var(--brand-btn-text, #FFFFFF)',
        }}
      >
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBackToMap}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer hover:brightness-95"
            style={{
              backgroundColor: 'color-mix(in srgb, var(--brand-btn-text, #FFFFFF) 16%, transparent)',
              color: 'var(--brand-btn-text, #FFFFFF)',
            }}
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Volver al Plano Público</span>
          </button>
          <div className="inline-flex items-center gap-2.5 min-w-0">
            <AmuleyLogo
              className="w-8 h-8 shrink-0 text-xs"
              alt={config.brand_name}
              logoUrl={logoUrl || config.logo_url || config.logo_data_url}
              logoDataUrl={config.logo_data_url}
              brandName={config.brand_name}
              slug={config.slug}
              brandColor={config.brand_color}
            />
            <span className="font-display font-semibold text-sm truncate">
              Panel de Gestión Equipo · {config.brand_name}
            </span>
          </div>
        </div>
        {adminUser && (
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <div
              className="inline-flex items-center gap-1.5 border rounded-lg px-2 py-1"
              style={{
                backgroundColor: 'color-mix(in srgb, var(--brand-btn-text, #FFFFFF) 12%, transparent)',
                borderColor: 'color-mix(in srgb, var(--brand-btn-text, #FFFFFF) 25%, transparent)',
              }}
            >
              <span className="text-[10px] font-semibold uppercase tracking-wider opacity-80 hidden md:inline">
                Editando:
              </span>
              <select
                aria-label="Seleccionar parcelación activa en panel equipo"
                data-testid="admin-project-switcher"
                value={config.slug || String(config.id ?? 1)}
                onChange={(e) => onSelectProyecto?.(e.target.value)}
                className="bg-transparent text-xs font-semibold focus:outline-none cursor-pointer max-w-[190px] truncate"
                style={{ color: 'var(--brand-btn-text, #FFFFFF)' }}
              >
                {(adminProyectos.length > 0
                  ? adminProyectos
                  : [
                      {
                        id: config.id ?? 1,
                        slug: config.slug || 'amuley',
                        brand_name: config.brand_name,
                        comuna: config.comuna,
                        region: config.region,
                        sector: config.sector,
                        dominio_personalizado: config.dominio_personalizado,
                        activo: config.activo ?? 1,
                      },
                    ]
                ).map((proj) => (
                  <option
                    key={proj.id}
                    value={proj.slug || String(proj.id)}
                    className="text-zinc-900 bg-white"
                  >
                    {proj.brand_name}
                    {proj.comuna ? ` (${proj.comuna})` : ''}
                    {proj.activo === false ? ' · Borrador' : ''}
                  </option>
                ))}
              </select>
            </div>

            {canCreateProjectsForRole(adminUser.rol) && (
              <button
                type="button"
                data-testid="open-nueva-parcelacion-btn"
                onClick={() => setNuevaParcelacionOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border rounded-lg transition-colors whitespace-nowrap cursor-pointer hover:brightness-95"
                style={{
                  backgroundColor: 'color-mix(in srgb, var(--brand-accent, #D97706) 28%, transparent)',
                  borderColor: 'color-mix(in srgb, var(--brand-btn-text, #FFFFFF) 38%, transparent)',
                  color: 'var(--brand-btn-text, #FFFFFF)',
                }}
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Nueva Parcelación</span>
              </button>
            )}

            <span className="text-xs opacity-85 hidden xl:inline">
              {adminUser.nombre} ({adminUser.email})
            </span>
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer hover:brightness-95"
              style={{
                backgroundColor: 'color-mix(in srgb, var(--brand-btn-text, #FFFFFF) 16%, transparent)',
                color: 'var(--brand-btn-text, #FFFFFF)',
              }}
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
              <AmuleyLogo
                className="w-16 h-16 text-xl"
                alt={config.brand_name}
                logoUrl={logoUrl || config.logo_url || config.logo_data_url}
                logoDataUrl={config.logo_data_url}
                brandName={config.brand_name}
                slug={config.slug}
                brandColor={config.brand_color}
              />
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
      ) : (() => {
        const expiringLegalAlerts = getExpiringLegalDocAlerts(documentosLegales);
        return (
        <div className="max-w-6xl mx-auto px-6 py-8 space-y-6 amuley-print-reset-container">
          {expiringLegalAlerts.length > 0 && (
            <div
              role="alert"
              className="rounded-xl border border-amber-300 bg-amber-50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs print:hidden amuley-print-hide"
            >
              <div className="flex items-start gap-3 text-amber-950">
                <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
                <div className="space-y-1 text-xs">
                  <p className="font-bold text-sm text-amber-950">
                    Alerta Preventiva de Vigencia Legal CBR (90 días)
                  </p>
                  <ul className="space-y-0.5 text-amber-900">
                    {expiringLegalAlerts.map((alert) => (
                      <li key={alert.slot.id}>
                        <strong>{alert.slot.shortTitle}:</strong>{' '}
                        <span className="font-semibold">{alert.status.badgeLabel}</span>
                        {alert.status.fechaVencimiento && (
                          <span>
                            {' '}
                            (vence {formatYmdSpanish(alert.status.fechaVencimiento)})
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
              {activeTab !== 'legal' && (
                <button
                  type="button"
                  onClick={() => setActiveTab('legal')}
                  className="px-3.5 py-2 text-xs font-semibold text-amber-950 bg-amber-200/80 hover:bg-amber-300/80 border border-amber-300 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Ir a ⚖️ Carpeta Legal (R2)
                </button>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-1 p-1 bg-zinc-200/70 rounded-lg w-fit print:hidden amuley-print-hide">
            {(
              [
                ['lotes', 'Lotes y Precios'],
                ['avances', 'Avance de Obra'],
                ['videos', '🎬 Videos YouTube'],
                ['tour360', '🌐 Recorridos 360°'],
                ['legal', '⚖️ Carpeta Legal (R2)'],
                ['ia', '🎨 Estudio Visual IA'],
                ['content', '📝 Textos y Contenido Web'],
                ['dxf', 'Importar Plano CAD (.DXF)'],
                ['editor', 'Editor Manual de Plano'],
                ['geojson', 'Polígonos GeoJSON'],
                ['config', 'Marca y Llave en Mano'],
                ['colores', '🎨 Colores y Tema'],
                ['consultas', 'Leads y Referidos'],
                ['manual', '📘 Manual Operativo'],
                ['postventa', '🗂️ Postventa y Escrituras'],
                ['visitas', '📅 Visitas y Huincha'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  if (id === 'ia') setIaTargetLote(null);
                  setActiveTab(id);
                }}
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

          {activeTab === 'videos' && (
            <VideosYouTubeTab config={config} onSaveConfig={onSaveConfig} />
          )}

          {activeTab === 'tour360' && (
            <Tour360AdminTab
              config={config}
              geojson={geojson}
              onSaveConfig={onSaveConfig}
              onUpload360Media={defaultUploadTour360Media}
            />
          )}

          {activeTab === 'content' && (
            <form onSubmit={handleSaveWebContentSubmit} className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="font-display text-base font-bold text-zinc-900">
                    Editor de Textos y Contenidos de la Página Pública
                  </h2>
                  <p className="text-xs text-zinc-500">
                    Modifica todos los textos editoriales, fotografías y puntos de interés del sitio público. Se guardan en D1 (contenido_web_json).
                  </p>
                </div>
                <button
                  type="submit"
                  disabled={savingWebContent}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-[#2D6A4F] hover:bg-[#1B4332] disabled:opacity-60 rounded-lg shadow-xs transition-colors cursor-pointer"
                >
                  <span>{savingWebContent ? 'Guardando en D1...' : '💾 Guardar Contenido Web'}</span>
                </button>
              </div>

              {webContentMsg && (
                <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs font-medium text-emerald-900">
                  {webContentMsg}
                </div>
              )}

              {/* Sección 1: Cinta y Portada Hero */}
              <div className="rounded-xl border border-zinc-200 bg-white p-6 space-y-4">
                <div className="border-b border-zinc-200 pb-3">
                  <h3 className="font-display text-sm font-bold text-zinc-900">
                    Sección 1: Cinta Móvil Superior y Portada Principal (Hero)
                  </h3>
                  <p className="text-xs text-zinc-500">Titulares principales, subtítulo, insignia y fotografía de portada con Doble Modo (Real o IA).</p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">
                      Cinta Móvil Superior (Marquee)
                    </label>
                    <input
                      type="text"
                      value={webMarqueeText}
                      onChange={(e) => setWebMarqueeText(e.target.value)}
                      className="w-full px-3.5 py-2 text-xs border border-zinc-300 rounded-lg"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">
                      Etiqueta / Sector Hero
                    </label>
                    <input
                      type="text"
                      value={webHeroBadge}
                      onChange={(e) => setWebHeroBadge(e.target.value)}
                      className="w-full px-3.5 py-2 text-xs border border-zinc-300 rounded-lg"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">
                      Titular Principal (Brand Name)
                    </label>
                    <input
                      type="text"
                      value={webHeroTitle}
                      onChange={(e) => setWebHeroTitle(e.target.value)}
                      className="w-full px-3.5 py-2 text-xs border border-zinc-300 rounded-lg"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">
                      Subtítulo / Bajada Corta
                    </label>
                    <input
                      type="text"
                      value={webHeroSubtitle}
                      onChange={(e) => setWebHeroSubtitle(e.target.value)}
                      className="w-full px-3.5 py-2 text-xs border border-zinc-300 rounded-lg"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    Párrafo Descriptivo de Portada
                  </label>
                  <textarea
                    rows={3}
                    value={webHeroDesc}
                    onChange={(e) => setWebHeroDesc(e.target.value)}
                    className="w-full px-3.5 py-2 text-xs border border-zinc-300 rounded-lg leading-relaxed"
                  />
                </div>

                <div className="space-y-2 pt-2">
                  <div className="flex items-center justify-between gap-4">
                    <span className="text-xs font-semibold text-zinc-700">Fotografía de Portada Principal (Hero)</span>
                    <button
                      type="button"
                      onClick={() => {
                        setFotoModalTarget('hero');
                        setFotoModalTitle('Fotografía Portada Principal (Hero)');
                        setFotoModalCurrentUrl(webHeroImgUrl);
                        setFotoModalOpen(true);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#2D6A4F] hover:bg-[#1B4332] rounded-lg transition-colors cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>🎨 Subir Real o Generar con IA (Doble Modo)</span>
                    </button>
                  </div>
                  <div className="relative aspect-video max-w-md rounded-xl overflow-hidden border border-zinc-200 bg-zinc-900">
                    <img src={webHeroImgUrl} alt="Hero" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                  </div>
                </div>

                {/* Video de Portada Inicial (MP4 H.264 -> Cloudflare R2) */}
                <div className="space-y-2.5 pt-4 border-t border-zinc-200">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="space-y-0.5">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-800">
                        <Video className="w-3.5 h-3.5 text-zinc-600" aria-hidden="true" />
                        <span>Video de Portada Inicial (MP4 H.264)</span>
                      </span>
                      <p className="text-[11px] text-zinc-500">
                        Opcional · Máximo 15 MB. Se almacena en Cloudflare R2 (MEDIA_BUCKET) y se reproduce en bucle silenciado usando la foto de arriba como carátula.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        ref={heroVideoInputRef}
                        type="file"
                        accept="video/mp4,.mp4"
                        onChange={handleHeroVideoFileChange}
                        className="hidden"
                        aria-label="Seleccionar video de portada MP4 H.264"
                      />
                      <button
                        type="button"
                        disabled={uploadingHeroVideo || removingHeroVideo}
                        onClick={() => heroVideoInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-zinc-900 hover:bg-zinc-800 disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
                      >
                        <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>
                          {uploadingHeroVideo
                            ? 'Subiendo a R2...'
                            : webHeroVideoUrl
                            ? 'Reemplazar Video MP4'
                            : 'Subir Video MP4'}
                        </span>
                      </button>
                      {webHeroVideoUrl && (
                        <button
                          type="button"
                          disabled={uploadingHeroVideo || removingHeroVideo}
                          onClick={handleRemoveHeroVideo}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{removingHeroVideo ? 'Quitando...' : 'Quitar video'}</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {heroVideoErr && (
                    <p className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                      {heroVideoErr}
                    </p>
                  )}
                  {heroVideoMsg && (
                    <p className="text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
                      {heroVideoMsg}
                    </p>
                  )}

                  {webHeroVideoUrl ? (
                    <div className="space-y-1.5">
                      <div className="relative aspect-video max-w-md rounded-xl overflow-hidden border border-zinc-200 bg-black">
                        <video
                          key={webHeroVideoUrl}
                          src={webHeroVideoUrl}
                          poster={webHeroImgUrl}
                          controls
                          muted
                          loop
                          playsInline
                          preload="metadata"
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <p className="text-[11px] text-zinc-500">
                        Vista previa activa. Si lo quitas, la portada volverá inmediatamente a la imagen estática.
                      </p>
                    </div>
                  ) : (
                    <p className="text-[11px] text-zinc-500 bg-zinc-50 border border-dashed border-zinc-300 rounded-lg px-3 py-2.5 max-w-md">
                      Sin video configurado. La portada pública muestra actualmente la fotografía estática.
                    </p>
                  )}
                </div>

                {/* Hitos / Indicadores de Portada */}
                <div className="space-y-3 pt-4 border-t border-zinc-200">
                  <div>
                    <h4 className="text-xs font-bold text-zinc-800">
                      Hitos de Portada (4 indicadores inferiores del Hero)
                    </h4>
                    <p className="text-[11px] text-zinc-500">
                      Se guardan de forma independiente por proyecto en D1 (`contenido_web.hero.hitos`).
                    </p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {webHeroHitos.map((hito, idx) => (
                      <div key={idx} className="p-3 rounded-lg border border-zinc-200 bg-zinc-50 space-y-2">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                          Hito #{idx + 1}
                        </p>
                        <input
                          type="text"
                          value={hito.label}
                          placeholder="Etiqueta (ej. Desde / Superficie)"
                          onChange={(e) => {
                            const next = [...webHeroHitos];
                            next[idx] = { ...next[idx], label: e.target.value };
                            setWebHeroHitos(next);
                          }}
                          className="w-full px-2.5 py-1.5 text-xs bg-white border border-zinc-300 rounded-md"
                        />
                        <input
                          type="text"
                          value={hito.value}
                          placeholder="Valor destacado (ej. 5.000 m²)"
                          onChange={(e) => {
                            const next = [...webHeroHitos];
                            next[idx] = { ...next[idx], value: e.target.value };
                            setWebHeroHitos(next);
                          }}
                          className="w-full px-2.5 py-1.5 text-xs bg-white border border-zinc-300 rounded-md font-semibold"
                        />
                        <input
                          type="text"
                          value={hito.detail}
                          placeholder="Bajada corta"
                          onChange={(e) => {
                            const next = [...webHeroHitos];
                            next[idx] = { ...next[idx], detail: e.target.value };
                            setWebHeroHitos(next);
                          }}
                          className="w-full px-2.5 py-1.5 text-xs bg-white border border-zinc-300 rounded-md"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Sección 2: Conectividad y Entorno */}
              <div className="rounded-xl border border-zinc-200 bg-white p-6 space-y-4">
                <div className="border-b border-zinc-200 pb-3">
                  <h3 className="font-display text-sm font-bold text-zinc-900">
                    Sección 2: Conectividad y Entorno (Puntos de Interés)
                  </h3>
                  <p className="text-xs text-zinc-500">Textos, fotografía lateral (con Doble Modo) y tabla de distancias y tiempos a servicios y playas.</p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">
                      Etiqueta Superior Entorno
                    </label>
                    <input
                      type="text"
                      value={webConectTag}
                      onChange={(e) => setWebConectTag(e.target.value)}
                      className="w-full px-3.5 py-2 text-xs border border-zinc-300 rounded-lg"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">
                      Titular Conectividad
                    </label>
                    <input
                      type="text"
                      value={webConectTitle}
                      onChange={(e) => setWebConectTitle(e.target.value)}
                      className="w-full px-3.5 py-2 text-xs border border-zinc-300 rounded-lg"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    Párrafo Descriptivo Entorno
                  </label>
                  <textarea
                    rows={3}
                    value={webConectDesc}
                    onChange={(e) => setWebConectDesc(e.target.value)}
                    className="w-full px-3.5 py-2 text-xs border border-zinc-300 rounded-lg leading-relaxed"
                  />
                </div>

                <div className="space-y-2 pt-2">
                  <div className="flex items-center justify-between gap-4">
                    <span className="text-xs font-semibold text-zinc-700">Fotografía Lateral de Conectividad</span>
                    <button
                      type="button"
                      onClick={() => {
                        setFotoModalTarget('conectividad');
                        setFotoModalTitle('Fotografía Conectividad y Entorno');
                        setFotoModalCurrentUrl(webConectImgUrl);
                        setFotoModalOpen(true);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#2D6A4F] hover:bg-[#1B4332] rounded-lg transition-colors cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>🎨 Subir Real o Generar con IA (Doble Modo)</span>
                    </button>
                  </div>
                  <div className="relative aspect-video max-w-md rounded-xl overflow-hidden border border-zinc-200 bg-zinc-900">
                    <img src={webConectImgUrl} alt="Conectividad" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                  </div>
                </div>

                <div className="pt-4 border-t border-zinc-200 space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="font-display text-xs font-bold text-zinc-900 uppercase tracking-wider">
                      Puntos de Interés Cercanos
                    </h4>
                    <button
                      type="button"
                      onClick={() =>
                        setWebPuntosInteres((prev) => [
                          ...prev,
                          {
                            id: `poi_${Date.now()}`,
                            nombre: 'Nuevo punto de interés',
                            distancia_km: 10,
                            tiempo_min: 15,
                            descripcion: 'Descripción del lugar...',
                          },
                        ])
                      }
                      className="inline-flex items-center gap-1 px-3 py-1 text-xs font-semibold text-emerald-950 bg-emerald-100 hover:bg-emerald-200 rounded-md cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Agregar Punto</span>
                    </button>
                  </div>

                  <div className="space-y-3">
                    {webPuntosInteres.map((poi, idx) => (
                      <div key={poi.id || idx} className="grid grid-cols-1 sm:grid-cols-12 gap-3 p-3 bg-zinc-50 rounded-lg border border-zinc-200 items-center">
                        <div className="sm:col-span-4">
                          <label className="block text-[11px] font-medium text-zinc-600 mb-0.5">Nombre</label>
                          <input
                            type="text"
                            value={poi.nombre}
                            onChange={(e) => {
                              const val = e.target.value;
                              setWebPuntosInteres((prev) =>
                                prev.map((p, i) => (i === idx ? { ...p, nombre: val } : p))
                              );
                            }}
                            className="w-full px-2.5 py-1.5 text-xs border border-zinc-300 rounded-md bg-white"
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <label className="block text-[11px] font-medium text-zinc-600 mb-0.5">Km</label>
                          <input
                            type="number"
                            step="0.1"
                            value={poi.distancia_km}
                            onChange={(e) => {
                              const val = parseFloat(e.target.value) || 0;
                              setWebPuntosInteres((prev) =>
                                prev.map((p, i) => (i === idx ? { ...p, distancia_km: val } : p))
                              );
                            }}
                            className="w-full px-2.5 py-1.5 text-xs font-mono-nums border border-zinc-300 rounded-md bg-white"
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <label className="block text-[11px] font-medium text-zinc-600 mb-0.5">Minutos</label>
                          <input
                            type="number"
                            value={poi.tiempo_min}
                            onChange={(e) => {
                              const val = parseInt(e.target.value, 10) || 0;
                              setWebPuntosInteres((prev) =>
                                prev.map((p, i) => (i === idx ? { ...p, tiempo_min: val } : p))
                              );
                            }}
                            className="w-full px-2.5 py-1.5 text-xs font-mono-nums border border-zinc-300 rounded-md bg-white"
                          />
                        </div>
                        <div className="sm:col-span-3">
                          <label className="block text-[11px] font-medium text-zinc-600 mb-0.5">Descripción</label>
                          <input
                            type="text"
                            value={poi.descripcion}
                            onChange={(e) => {
                              const val = e.target.value;
                              setWebPuntosInteres((prev) =>
                                prev.map((p, i) => (i === idx ? { ...p, descripcion: val } : p))
                              );
                            }}
                            className="w-full px-2.5 py-1.5 text-xs border border-zinc-300 rounded-md bg-white"
                          />
                        </div>
                        <div className="sm:col-span-1 flex justify-end">
                          <button
                            type="button"
                            onClick={() =>
                              setWebPuntosInteres((prev) => prev.filter((_, i) => i !== idx))
                            }
                            className="p-1.5 text-red-600 hover:bg-red-50 rounded-md cursor-pointer"
                            title="Eliminar punto"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Sección 3: Compra con Tranquilidad */}
              <div className="rounded-xl border border-zinc-200 bg-white p-6 space-y-4">
                <div className="border-b border-zinc-200 pb-3">
                  <h3 className="font-display text-sm font-bold text-zinc-900">
                    Sección 3: Compra con Tranquilidad (Respaldo y Pagos)
                  </h3>
                  <p className="text-xs text-zinc-500">Títulos, los 4 pilares de respaldo legal y las 2 modalidades comerciales.</p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">Título de Sección</label>
                    <input
                      type="text"
                      value={webCompraTitulo}
                      onChange={(e) => setWebCompraTitulo(e.target.value)}
                      className="w-full px-3.5 py-2 text-xs border border-zinc-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">Subtítulo / Bajada</label>
                    <input
                      type="text"
                      value={webCompraSub}
                      onChange={(e) => setWebCompraSub(e.target.value)}
                      className="w-full px-3.5 py-2 text-xs border border-zinc-300 rounded-lg"
                    />
                  </div>
                </div>

                <div className="space-y-3 pt-2">
                  <h4 className="font-display text-xs font-bold text-zinc-900 uppercase tracking-wider">
                    4 Pilares de Respaldo Legal y Técnico
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {webCompraConfig.pilares.map((pilar, pIdx) => (
                      <div key={pIdx} className="p-4 bg-zinc-50 rounded-lg border border-zinc-200 space-y-2">
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            value={pilar.numero}
                            onChange={(e) => {
                              const val = e.target.value;
                              setWebCompraConfig((prev) => ({
                                ...prev,
                                pilares: prev.pilares.map((p, i) => (i === pIdx ? { ...p, numero: val } : p)),
                              }));
                            }}
                            className="w-16 px-2 py-1 text-xs font-mono-nums border border-zinc-300 rounded bg-white font-semibold"
                          />
                          <input
                            type="text"
                            value={pilar.titulo}
                            onChange={(e) => {
                              const val = e.target.value;
                              setWebCompraConfig((prev) => ({
                                ...prev,
                                pilares: prev.pilares.map((p, i) => (i === pIdx ? { ...p, titulo: val } : p)),
                              }));
                            }}
                            className="flex-1 px-2.5 py-1 text-xs border border-zinc-300 rounded bg-white font-semibold"
                          />
                        </div>
                        <textarea
                          rows={2}
                          value={pilar.detalle}
                          onChange={(e) => {
                            const val = e.target.value;
                            setWebCompraConfig((prev) => ({
                              ...prev,
                              pilares: prev.pilares.map((p, i) => (i === pIdx ? { ...p, detalle: val } : p)),
                            }));
                          }}
                          className="w-full px-2.5 py-1.5 text-xs border border-zinc-300 rounded bg-white leading-relaxed"
                        />
                      </div>
                    ))}
                  </div>
                </div>

                <div className="space-y-3 pt-4 border-t border-zinc-200">
                  <h4 className="font-display text-xs font-bold text-zinc-900 uppercase tracking-wider">
                    Modalidades Comerciales (Contado y Crédito)
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {/* Modalidad 1 */}
                    <div className="p-4 bg-zinc-50 rounded-lg border border-zinc-200 space-y-2">
                      <p className="text-[11px] font-semibold text-[#2D6A4F]">Modalidad 1 (Contado)</p>
                      <input
                        type="text"
                        value={webCompraConfig.modalidad1.titulo}
                        onChange={(e) => {
                          const val = e.target.value;
                          setWebCompraConfig((prev) => ({
                            ...prev,
                            modalidad1: { ...prev.modalidad1, titulo: val },
                          }));
                        }}
                        className="w-full px-2.5 py-1 text-xs font-semibold border border-zinc-300 rounded bg-white"
                      />
                      <input
                        type="text"
                        value={webCompraConfig.modalidad1.subtitulo}
                        onChange={(e) => {
                          const val = e.target.value;
                          setWebCompraConfig((prev) => ({
                            ...prev,
                            modalidad1: { ...prev.modalidad1, subtitulo: val },
                          }));
                        }}
                        className="w-full px-2.5 py-1 text-xs border border-zinc-300 rounded bg-white text-zinc-500"
                      />
                      <textarea
                        rows={2}
                        value={webCompraConfig.modalidad1.descripcion}
                        onChange={(e) => {
                          const val = e.target.value;
                          setWebCompraConfig((prev) => ({
                            ...prev,
                            modalidad1: { ...prev.modalidad1, descripcion: val },
                          }));
                        }}
                        className="w-full px-2.5 py-1.5 text-xs border border-zinc-300 rounded bg-white leading-relaxed"
                      />
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={webCompraConfig.modalidad1.tag_izq}
                          onChange={(e) => {
                            const val = e.target.value;
                            setWebCompraConfig((prev) => ({
                              ...prev,
                              modalidad1: { ...prev.modalidad1, tag_izq: val },
                            }));
                          }}
                          className="px-2 py-1 text-xs border border-zinc-300 rounded bg-white"
                        />
                        <input
                          type="text"
                          value={webCompraConfig.modalidad1.tag_der}
                          onChange={(e) => {
                            const val = e.target.value;
                            setWebCompraConfig((prev) => ({
                              ...prev,
                              modalidad1: { ...prev.modalidad1, tag_der: val },
                            }));
                          }}
                          className="px-2 py-1 text-xs border border-zinc-300 rounded bg-white"
                        />
                      </div>
                    </div>

                    {/* Modalidad 2 */}
                    <div className="p-4 bg-zinc-50 rounded-lg border border-zinc-200 space-y-2">
                      <p className="text-[11px] font-semibold text-[#2D6A4F]">Modalidad 2 (Financiamiento)</p>
                      <input
                        type="text"
                        value={webCompraConfig.modalidad2.titulo}
                        onChange={(e) => {
                          const val = e.target.value;
                          setWebCompraConfig((prev) => ({
                            ...prev,
                            modalidad2: { ...prev.modalidad2, titulo: val },
                          }));
                        }}
                        className="w-full px-2.5 py-1 text-xs font-semibold border border-zinc-300 rounded bg-white"
                      />
                      <input
                        type="text"
                        value={webCompraConfig.modalidad2.subtitulo}
                        onChange={(e) => {
                          const val = e.target.value;
                          setWebCompraConfig((prev) => ({
                            ...prev,
                            modalidad2: { ...prev.modalidad2, subtitulo: val },
                          }));
                        }}
                        className="w-full px-2.5 py-1 text-xs border border-zinc-300 rounded bg-white text-zinc-500"
                      />
                      <textarea
                        rows={2}
                        value={webCompraConfig.modalidad2.descripcion}
                        onChange={(e) => {
                          const val = e.target.value;
                          setWebCompraConfig((prev) => ({
                            ...prev,
                            modalidad2: { ...prev.modalidad2, descripcion: val },
                          }));
                        }}
                        className="w-full px-2.5 py-1.5 text-xs border border-zinc-300 rounded bg-white leading-relaxed"
                      />
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={webCompraConfig.modalidad2.tag_izq}
                          onChange={(e) => {
                            const val = e.target.value;
                            setWebCompraConfig((prev) => ({
                              ...prev,
                              modalidad2: { ...prev.modalidad2, tag_izq: val },
                            }));
                          }}
                          className="px-2 py-1 text-xs border border-zinc-300 rounded bg-white"
                        />
                        <input
                          type="text"
                          value={webCompraConfig.modalidad2.tag_der}
                          onChange={(e) => {
                            const val = e.target.value;
                            setWebCompraConfig((prev) => ({
                              ...prev,
                              modalidad2: { ...prev.modalidad2, tag_der: val },
                            }));
                          }}
                          className="px-2 py-1 text-xs border border-zinc-300 rounded bg-white"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Sección 4: Agenda Visita y Pie de Página */}
              <div className="rounded-xl border border-zinc-200 bg-white p-6 space-y-4">
                <div className="border-b border-zinc-200 pb-3">
                  <h3 className="font-display text-sm font-bold text-zinc-900">
                    Sección 4: Agenda Visita, Contacto y Pie de Página
                  </h3>
                  <p className="text-xs text-zinc-500">Titulares de contacto, correo de atención, WhatsApp comercial y texto legal del footer.</p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">Titular de Contacto</label>
                    <input
                      type="text"
                      value={webContactoTitulo}
                      onChange={(e) => setWebContactoTitulo(e.target.value)}
                      className="w-full px-3.5 py-2 text-xs border border-zinc-300 rounded-lg"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">WhatsApp Comercial (Ej. 56987654321)</label>
                    <input
                      type="text"
                      value={webWhatsappNum}
                      onChange={(e) => setWebWhatsappNum(e.target.value)}
                      className="w-full px-3.5 py-2 text-xs border border-zinc-300 rounded-lg"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">Descripción del Formulario de Visita</label>
                  <textarea
                    rows={3}
                    value={webContactoDesc}
                    onChange={(e) => setWebContactoDesc(e.target.value)}
                    className="w-full px-3.5 py-2 text-xs border border-zinc-300 rounded-lg leading-relaxed"
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">Correo de Contacto</label>
                    <input
                      type="email"
                      value={webContactoEmail}
                      onChange={(e) => setWebContactoEmail(e.target.value)}
                      className="w-full px-3.5 py-2 text-xs border border-zinc-300 rounded-lg"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">Texto Legal del Pie de Página (Footer)</label>
                    <input
                      type="text"
                      value={webContactoPie}
                      onChange={(e) => setWebContactoPie(e.target.value)}
                      className="w-full px-3.5 py-2 text-xs border border-zinc-300 rounded-lg"
                    />
                  </div>
                </div>
              </div>

              {/* Sección 5: Encabezados de Videos y Recorridos Virtuales 360° */}
              <div className="rounded-xl border border-zinc-200 bg-white p-6 space-y-5">
                <div className="border-b border-zinc-200 pb-3">
                  <h3 className="font-display text-sm font-bold text-zinc-900">
                    Sección 5: Encabezados de Videos y Recorridos Virtuales 360°
                  </h3>
                  <p className="text-xs text-zinc-500">
                    Personaliza el título principal y la bajada de ambas secciones públicas. Si quedan vacíos, se usan los textos por defecto.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {/* Videos Promocionales */}
                  <div className="space-y-3 rounded-lg border border-zinc-200/80 bg-zinc-50/60 p-4">
                    <p className="text-xs font-bold text-zinc-900">Videos Promocionales</p>
                    <div>
                      <label className="block text-xs font-medium text-zinc-700 mb-1">
                        Título de la sección Videos
                      </label>
                      <input
                        type="text"
                        value={webVideosTitulo}
                        onChange={(e) => setWebVideosTitulo(e.target.value)}
                        placeholder="Videos Promocionales y Recorridos en Terreno"
                        data-testid="admin-videos-titulo-input"
                        className="w-full px-3.5 py-2 text-xs bg-white border border-zinc-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-zinc-700 mb-1">
                        Bajada / Subtítulo de Videos
                      </label>
                      <textarea
                        rows={3}
                        value={webVideosBajada}
                        onChange={(e) => setWebVideosBajada(e.target.value)}
                        placeholder="Descubre las vistas panorámicas, caminos de servidumbre, vegetación nativa y topografía real de nuestro proyecto a través de nuestros registros audiovisuales."
                        data-testid="admin-videos-bajada-input"
                        className="w-full px-3.5 py-2 text-xs bg-white border border-zinc-300 rounded-lg leading-relaxed"
                      />
                    </div>
                  </div>

                  {/* Recorridos Virtuales 360° */}
                  <div className="space-y-3 rounded-lg border border-zinc-200/80 bg-zinc-50/60 p-4">
                    <p className="text-xs font-bold text-zinc-900">Recorridos Virtuales 360°</p>
                    <div>
                      <label className="block text-xs font-medium text-zinc-700 mb-1">
                        Título de la sección Recorridos 360°
                      </label>
                      <input
                        type="text"
                        value={webRecorridos360Titulo}
                        onChange={(e) => setWebRecorridos360Titulo(e.target.value)}
                        placeholder="Explora cada sector en vista esférica interactiva"
                        data-testid="admin-recorridos360-titulo-input"
                        className="w-full px-3.5 py-2 text-xs bg-white border border-zinc-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-zinc-700 mb-1">
                        Bajada / Subtítulo de Recorridos 360°
                      </label>
                      <textarea
                        rows={3}
                        value={webRecorridos360Bajada}
                        onChange={(e) => setWebRecorridos360Bajada(e.target.value)}
                        placeholder="Selecciona una colección para navegar sus tomas panorámicas conectadas, girar libremente en 360° y orientarte con la brújula y el radar."
                        data-testid="admin-recorridos360-bajada-input"
                        className="w-full px-3.5 py-2 text-xs bg-white border border-zinc-300 rounded-lg leading-relaxed"
                      />
                    </div>
                  </div>
                </div>
              </div>
            </form>
          )}

          {activeTab === 'lotes' && (() => {
            const expiredReservations = lotes.filter((l) => getReservationStatus(l).expired);
            const currentLoteRecord = lotes.find((l) => l.numero_lote === selectedLote);
            const currentResStatus = currentLoteRecord
              ? getReservationStatus(currentLoteRecord)
              : null;

            return (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-base font-bold text-zinc-900">
                    Resumen Financiero, Inventario y Precios
                  </h2>
                  <p className="text-xs text-zinc-500">
                    Gestión centralizada con vencimiento automático de reservas (72h) y exportación a Excel.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    disabled={downloadingBrochure}
                    onClick={async () => {
                      setDownloadingBrochure(true);
                      try {
                        await descargarBrochureProyectoPDF({
                          config,
                          lotes,
                          documentosLegales,
                          ufRate: activeUfRate,
                          dolarRate: activeDolarRate,
                        });
                      } finally {
                        setDownloadingBrochure(false);
                      }
                    }}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-amber-950 bg-amber-100 hover:bg-amber-200 border border-amber-300 disabled:opacity-60 rounded-lg shadow-xs transition-colors cursor-pointer"
                  >
                    <span>
                      {downloadingBrochure
                        ? 'Generando Brochure PDF...'
                        : '📕 Descargar Brochure del Proyecto (PDF)'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={handleStartAutoClassifyEntornos}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-emerald-950 bg-emerald-100 hover:bg-emerald-200 border border-emerald-300 rounded-lg shadow-xs transition-colors cursor-pointer"
                  >
                    <span>🏷️ Auto-clasificar entornos según topografía y cota</span>
                  </button>
                  <button
                    type="button"
                    disabled={calculatingDem}
                    onClick={() => void handleCalculateDemElevations()}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-sky-950 bg-sky-100 hover:bg-sky-200 border border-sky-300 disabled:opacity-60 rounded-lg shadow-xs transition-colors cursor-pointer"
                  >
                    <span>
                      {calculatingDem
                        ? 'Consultando DEM Satelital...'
                        : '🛰️ Calcular Cotas y Estimar Napas (DEM Satelital)'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      exportInventarioExcelCsv(
                        lotes,
                        activeUfRate,
                        activeDolarRate,
                        config.brand_name
                      )
                    }
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#2D6A4F] hover:bg-[#1B4332] rounded-lg shadow-xs transition-colors cursor-pointer"
                  >
                    <FileSpreadsheet className="w-4 h-4" aria-hidden="true" />
                    <span>📊 Exportar Sábana Excel (.CSV)</span>
                  </button>
                </div>
              </div>

              {demStatusMsg && (
                <div
                  className={`rounded-lg border px-4 py-3 text-xs font-medium ${
                    demStatusIsError
                      ? 'bg-red-50 border-red-200 text-red-800'
                      : 'bg-sky-50 border-sky-200 text-sky-950'
                  }`}
                >
                  {demStatusMsg}
                </div>
              )}

              {expiredReservations.length > 0 && (
                <div className="rounded-xl border border-red-300 bg-red-50 p-4 space-y-3">
                  <div className="flex items-center gap-2 text-red-900 font-semibold text-sm">
                    <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" aria-hidden="true" />
                    <span>
                      ⚠️ Reserva Vencida (+72h): {expiredReservations.length}{' '}
                      {expiredReservations.length === 1
                        ? 'parcela excedió el plazo de reserva'
                        : 'parcelas excedieron el plazo de reserva'}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {expiredReservations.map((exp) => (
                      <div
                        key={exp.numero_lote}
                        className="inline-flex items-center gap-2.5 bg-white border border-red-200 rounded-lg px-3 py-1.5 text-xs"
                      >
                        <span className="font-semibold text-zinc-900">
                          Parcela #{exp.numero_lote}
                        </span>
                        <span className="text-red-700 font-medium">⚠️ +72h</span>
                        <button
                          type="button"
                          onClick={() => handleReleaseReservation(exp.numero_lote)}
                          disabled={releasingLote === exp.numero_lote}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-white bg-red-600 hover:bg-red-700 disabled:opacity-60 rounded-md transition-colors cursor-pointer"
                        >
                          <Unlock className="w-3 h-3" aria-hidden="true" />
                          <span>
                            {releasingLote === exp.numero_lote ? 'Liberando...' : 'Liberar Reserva'}
                          </span>
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <FinancialSummaryBar
                lotes={lotes}
                ufRate={activeUfRate}
                dolarRate={activeDolarRate}
                ufFecha={ufFecha}
              />

              <PdfSurfacesImporterCard
                lotes={lotes}
                onBatchUpdateLotes={onBatchUpdateLotes}
                onSaveLote={onSaveLote}
              />

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-4 rounded-xl border border-zinc-200 bg-white overflow-hidden">
                <div className="px-4 py-3 border-b border-zinc-200 bg-zinc-50 text-xs font-semibold text-zinc-600">
                  Selecciona una parcela
                </div>
                <div className="divide-y divide-zinc-200">
                  {lotes.map((l) => {
                    const resStatus = getReservationStatus(l);
                    return (
                    <button
                      key={l.numero_lote}
                      type="button"
                      onClick={() => {
                        setSelectedLote(l.numero_lote);
                        setLoteStatusMsg(null);
                        setLoteStatusIsError(false);
                        setCorrelativeInlineError(null);
                      }}
                      className={`w-full px-4 py-3 text-left flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                        l.numero_lote === selectedLote ? 'bg-emerald-50' : 'hover:bg-zinc-50'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="font-display text-sm font-semibold text-zinc-900">
                          Parcela #{l.numero_lote}{' '}
                          <span className="text-xs font-normal font-mono-nums text-zinc-500">
                            · Rol {l.rol_sii}
                          </span>
                        </p>
                        <p className="text-xs text-zinc-500 font-mono-nums">
                          {formatSquareMeters(l.superficie_m2)} (Útil{' '}
                          {formatSquareMeters(
                            Number.isFinite(l.superficie_util_m2)
                              ? l.superficie_util_m2
                              : Math.max(0, l.superficie_m2 - (l.superficie_servidumbre_m2 ?? 0))
                          )}
                          ) · {formatCLP(l.precio_clp)}
                        </p>
                        {resStatus.isReserved && (
                          <p
                            className={`text-[11px] font-semibold mt-0.5 ${
                              resStatus.expired ? 'text-red-700' : 'text-amber-700'
                            }`}
                          >
                            {resStatus.remainingLabel}
                          </p>
                        )}
                      </div>
                      <span
                        className={`text-xs font-semibold shrink-0 ${
                          l.estado === 'Disponible'
                            ? 'text-emerald-700'
                            : l.estado === 'Reservado'
                            ? resStatus.expired
                              ? 'text-red-700'
                              : 'text-amber-700'
                            : 'text-red-700'
                        }`}
                      >
                        {l.estado}
                      </span>
                    </button>
                    );
                  })}
                </div>
              </div>

              <form
                onSubmit={handleSaveLoteSubmit}
                className="lg:col-span-8 rounded-xl border border-zinc-200 bg-white p-6 space-y-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-zinc-200">
                  <div>
                    <h2 className="font-display text-lg font-bold text-zinc-900">
                      Editar Parcela #{selectedLote}
                    </h2>
                    {currentResStatus?.isReserved && (
                      <div className="mt-1 flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-semibold ${
                            currentResStatus.expired
                              ? 'bg-red-100 text-red-800 border border-red-200'
                              : 'bg-amber-100 text-amber-800 border border-amber-200'
                          }`}
                        >
                          <Clock className="w-3 h-3" aria-hidden="true" />
                          <span>{currentResStatus.remainingLabel}</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => handleReleaseReservation(selectedLote)}
                          disabled={releasingLote === selectedLote}
                          className="inline-flex items-center gap-1 px-2.5 py-0.5 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 disabled:opacity-60 rounded-md transition-colors cursor-pointer"
                        >
                          <Unlock className="w-3 h-3" aria-hidden="true" />
                          <span>
                            {releasingLote === selectedLote
                              ? 'Liberando...'
                              : 'Liberar a Disponible'}
                          </span>
                        </button>
                      </div>
                    )}
                  </div>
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

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-zinc-50 p-3 rounded-lg border border-zinc-200">
                  <div>
                    <span className="text-xs font-semibold text-zinc-900">Moneda Maestra del Lote</span>
                    <p className="text-[11px] text-zinc-500">
                      {precioModoMaster === 'uf'
                        ? 'Fijado en UF: el valor en CLP y USD se recalcula cada día según la UF del Banco Central.'
                        : 'Fijado en CLP: el valor maestro en pesos se mantiene fijo y la UF es referencial.'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] text-zinc-500 hidden sm:inline">
                      ≈ {formatUSD(Math.round(Number(precioClp || 0) / activeDolarRate))} USD
                    </span>
                    <div className="flex gap-1 p-1 bg-zinc-200/80 rounded-lg">
                      <button
                        type="button"
                        onClick={() => setPrecioModoMaster('uf')}
                        className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                          precioModoMaster === 'uf'
                            ? 'bg-[#2D6A4F] text-white shadow-xs'
                            : 'text-zinc-700 hover:text-zinc-900'
                        }`}
                      >
                        Maestro UF
                      </button>
                      <button
                        type="button"
                        onClick={() => setPrecioModoMaster('clp')}
                        className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                          precioModoMaster === 'clp'
                            ? 'bg-[#2D6A4F] text-white shadow-xs'
                            : 'text-zinc-700 hover:text-zinc-900'
                        }`}
                      >
                        Maestro CLP ($)
                      </button>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-zinc-700">Rol SII</label>
                    <input
                      type="text"
                      value={rolSii}
                      onChange={(e) => {
                        setRolSii(e.target.value);
                        if (correlativeInlineError) setCorrelativeInlineError(null);
                      }}
                      placeholder="Ej. 1140-367"
                      className="w-full px-3 py-2 text-sm font-mono-nums border border-zinc-300 rounded-lg"
                      required
                    />
                    <button
                      type="button"
                      onClick={handleStartCorrelative}
                      title="Autocompletar roles correlativos siguientes a partir del Rol actual"
                      className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold text-[#2D6A4F] bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors cursor-pointer text-center"
                    >
                      <ListOrdered className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>Autocompletar roles correlativos siguientes</span>
                    </button>
                    {correlativeInlineError && (
                      <p className="text-[11px] font-medium text-red-700 leading-snug">
                        {correlativeInlineError}
                      </p>
                    )}
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">
                      Precio CLP ($) {precioModoMaster === 'clp' ? '· (Maestro)' : '· (Calculado)'}
                    </label>
                    <input
                      type="number"
                      min={0}
                      step="1"
                      value={precioClp}
                      onChange={(e) => handleClpChange(e.target.value)}
                      className={`w-full px-3 py-2 text-sm font-mono-nums border rounded-lg ${
                        precioModoMaster === 'clp' ? 'border-[#2D6A4F] bg-emerald-50/30 font-semibold' : 'border-zinc-300'
                      }`}
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-zinc-700 mb-1">
                      Precio UF {precioModoMaster === 'uf' ? '· (Maestro)' : '· (Calculado)'}
                    </label>
                    <input
                      type="number"
                      min={0}
                      step="0.01"
                      value={precioUf}
                      onChange={(e) => {
                        handleUfChange(e.target.value);
                        if (proportionalInlineError) setProportionalInlineError(null);
                      }}
                      className={`w-full px-3 py-2 text-sm font-mono-nums border rounded-lg ${
                        precioModoMaster === 'uf' ? 'border-[#2D6A4F] bg-emerald-50/30 font-semibold' : 'border-zinc-300'
                      }`}
                      required
                    />
                    <button
                      type="button"
                      onClick={handleStartProportionalPricing}
                      title="Calcular tarifa UF/m² de esta parcela y aplicarla proporcionalmente"
                      className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold text-[#2D6A4F] bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors cursor-pointer text-center"
                    >
                      <Calculator className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>Aplicar tarifa UF/m² a todas las parcelas</span>
                    </button>
                    {proportionalInlineError && (
                      <p className="text-[11px] font-medium text-red-700 leading-snug">
                        {proportionalInlineError}
                      </p>
                    )}
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">
                      Superficie Total (m²)
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      placeholder="Ej. 5000 o 642,2"
                      value={superficie}
                      onChange={(e) => {
                        const val = e.target.value;
                        setSuperficie(val);
                        const parsedTotal = parseSurfaceDecimal(val);
                        const parsedServ = parseSurfaceDecimal(superficieServidumbre);
                        const totalNum = Number.isFinite(parsedTotal) ? parsedTotal : 0;
                        const servNum = Number.isFinite(parsedServ) ? Math.max(0, parsedServ) : 0;
                        setSuperficieUtil(
                          formatDecimalForInput(Math.max(0, roundTo2Decimals(totalNum - servNum)))
                        );
                      }}
                      className="w-full px-3 py-2 text-sm font-mono-nums border border-zinc-300 rounded-lg"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">
                      Superficie de Servidumbre (m²)
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      placeholder="Ej. 0 o 642,2"
                      value={superficieServidumbre}
                      onChange={(e) => {
                        const val = e.target.value;
                        setSuperficieServidumbre(val);
                        const parsedTotal = parseSurfaceDecimal(superficie);
                        const parsedServ = parseSurfaceDecimal(val);
                        const totalNum = Number.isFinite(parsedTotal) ? parsedTotal : 0;
                        const servNum = Number.isFinite(parsedServ) ? Math.max(0, parsedServ) : 0;
                        setSuperficieUtil(
                          formatDecimalForInput(Math.max(0, roundTo2Decimals(totalNum - servNum)))
                        );
                      }}
                      className="w-full px-3 py-2 text-sm font-mono-nums border border-zinc-300 rounded-lg"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">
                      Superficie Útil (m²) · Auto (Total - Serv.)
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      placeholder="Ej. 4357,8"
                      value={superficieUtil}
                      onChange={(e) => setSuperficieUtil(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono-nums font-semibold text-[#2D6A4F] bg-emerald-50/40 border border-emerald-300 rounded-lg"
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-zinc-700">
                      Topografía / Categoría de Entorno
                    </label>
                    <select
                      aria-label="Seleccionar categoría de entorno"
                      value={
                        entornoCategorySuggestions.find(
                          (cat) => cat.toLowerCase() === normalizeEntornoLabel(topografia).toLowerCase()
                        ) || ''
                      }
                      onChange={(e) => {
                        if (e.target.value) setTopografia(e.target.value);
                      }}
                      className="w-full px-2.5 py-1.5 text-xs bg-zinc-50 border border-zinc-300 rounded-lg text-zinc-700"
                    >
                      <option value="">Elegir categoría o escribir texto libre abajo...</option>
                      {entornoCategorySuggestions.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={topografia}
                      onChange={(e) => setTopografia(e.target.value)}
                      placeholder="Ej. Loma Alta · Vista Despejada"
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

                <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    {currentLoteRecord?.vista_360_url && (
                      <img
                        src={currentLoteRecord.vista_360_url}
                        alt={`Visualización Parcela #${selectedLote}`}
                        referrerPolicy="no-referrer"
                        className="w-20 h-12 rounded-md object-cover border border-zinc-200 shrink-0"
                      />
                    )}
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-zinc-900">
                        Visualización del Entorno · Parcela #{selectedLote}
                      </p>
                      <p className="text-[11px] text-zinc-500 truncate">
                        {isAiGeneratedMediaUrl(currentLoteRecord?.vista_360_url)
                          ? 'Visualización referencial del entorno (IA) asignada en R2'
                          : currentLoteRecord?.vista_360_url
                          ? 'Vista panorámica configurada actualmente'
                          : 'Sin imagen personalizada asignada'}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setIaTargetLote(selectedLote);
                      setActiveTab('ia');
                    }}
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#1B4332] bg-emerald-100 hover:bg-emerald-200 border border-emerald-300 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <span>🎨 Generar Imagen IA para Parcela #{selectedLote}</span>
                  </button>
                </div>

                {/* Fotografías 360° individuales por parcela (protegidas ante reimportación DXF) */}
                {(() => {
                  const lote360Photos: LoteFoto360[] = getLote360Photos(currentLoteRecord);
                  const handleUploadLote360 = async (filesList: FileList | null) => {
                    if (!filesList || filesList.length === 0) return;
                    const files = Array.from(filesList).filter(
                      (f) => /\.(jpe?g|webp|png)$/i.test(f.name) || f.type.startsWith('image/')
                    );
                    if (files.length === 0) return;
                    setLote360Uploading(true);
                    setLoteStatusMsg(null);
                    try {
                      const { uploaded, errors } = await upload360Queue(
                        files,
                        defaultUploadTour360Media,
                        (p) => setLote360Progress(p)
                      );
                      if (uploaded.length > 0) {
                        const added: LoteFoto360[] = uploaded.map((item, idx) => ({
                          id: createTourId('lote360'),
                          titulo: item.titulo || `Vista 360° #${lote360Photos.length + idx + 1}`,
                          url_360: item.url,
                          north_offset: 0,
                          created_at: new Date().toISOString(),
                        }));
                        const merged = [...lote360Photos, ...added];
                        await onSaveLote(selectedLote, {
                          vista_360_fotos: merged,
                          vista_360_url: merged[0]?.url_360 || '',
                        });
                        setLoteStatusIsError(false);
                        setLoteStatusMsg(
                          `${uploaded.length} toma(s) 360° subidas y vinculadas a Parcela #${selectedLote}.`
                        );
                      }
                      if (errors.length > 0) {
                        setLoteStatusIsError(true);
                        setLoteStatusMsg(`Error subiendo 360°: ${errors[0].message}`);
                      }
                    } finally {
                      setLote360Uploading(false);
                    }
                  };

                  const handleRemoveLote360 = async (photoId: string) => {
                    const next = lote360Photos.filter((p) => p.id !== photoId);
                    await onSaveLote(selectedLote, {
                      vista_360_fotos: next,
                      vista_360_url: next[0]?.url_360 || '',
                    });
                    setLoteStatusIsError(false);
                    setLoteStatusMsg(`Foto 360° removida de Parcela #${selectedLote}.`);
                  };

                  return (
                    <div className="rounded-lg border border-emerald-200/80 bg-emerald-50/40 p-3.5 space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <p className="text-xs font-semibold text-emerald-950">
                            Fotos 360° de Parcela #{selectedLote} ({lote360Photos.length})
                          </p>
                          <p className="text-[11px] text-emerald-900/75">
                            Se optimizan a máx. 4096×2048 en R2 y no se pierden al reimportar planos DXF.
                          </p>
                        </div>
                        <label className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#2D6A4F] hover:bg-[#1B4332] rounded-lg cursor-pointer shrink-0">
                          <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{lote360Uploading ? 'Optimizando…' : 'Subir 360°'}</span>
                          <input
                            type="file"
                            accept="image/jpeg,image/webp,image/png"
                            multiple
                            disabled={lote360Uploading}
                            onChange={(e) => {
                              void handleUploadLote360(e.target.files);
                              e.target.value = '';
                            }}
                            className="sr-only"
                          />
                        </label>
                      </div>

                      {lote360Uploading && lote360Progress && (
                        <div className="space-y-1">
                          <div className="flex justify-between text-[11px] text-emerald-900 font-medium">
                            <span className="truncate">{lote360Progress.currentFilename}</span>
                            <span className="font-mono-nums">{lote360Progress.percent}%</span>
                          </div>
                          <div className="h-1.5 w-full rounded-full bg-emerald-200/80 overflow-hidden">
                            <div
                              className="h-full bg-[#2D6A4F] transition-all"
                              style={{ width: `${lote360Progress.percent}%` }}
                            />
                          </div>
                        </div>
                      )}

                      {lote360Photos.length > 0 && (
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                          {lote360Photos.map((photo) => (
                            <div
                              key={photo.id}
                              className="relative group overflow-hidden rounded-lg border border-zinc-200 bg-white"
                            >
                              <img
                                src={photo.url_360}
                                alt={photo.titulo}
                                className="h-16 w-full object-cover"
                              />
                              <div className="px-2 py-1 text-[10px] font-medium text-zinc-700 truncate">
                                {photo.titulo}
                              </div>
                              <button
                                type="button"
                                onClick={() => void handleRemoveLote360(photo.id)}
                                aria-label={`Quitar ${photo.titulo}`}
                                className="absolute top-1 right-1 p-1 rounded-full bg-stone-950/75 text-white hover:bg-rose-600 transition-colors cursor-pointer"
                              >
                                <X className="w-3 h-3" aria-hidden="true" />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })()}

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
                    <p
                      className={`text-xs font-medium ${
                        loteStatusIsError ? 'text-red-700' : 'text-emerald-800'
                      }`}
                    >
                      {loteStatusMsg}
                    </p>
                  )}
                </div>
              </form>
              </div>
            </div>
            );
          })()}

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

          {activeTab === 'editor' && (
            <ManualPlanEditorTab
              geojson={geojson}
              lotes={lotes}
              onPublishGeoJson={onUploadGeoJson}
            />
          )}

          {activeTab === 'config' && (
            <div className="space-y-6 max-w-3xl">
              {/* Logo Personalizado & Estado Público/Borrador */}
              <div className="rounded-xl border border-zinc-200 bg-white p-5 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5">
                    <AmuleyLogo
                      className="w-16 h-16 shrink-0 text-lg"
                      alt={config.brand_name}
                      logoUrl={logoUrl || config.logo_url || config.logo_data_url}
                      logoDataUrl={config.logo_data_url}
                      brandName={config.brand_name}
                      slug={config.slug}
                      brandColor={config.brand_color}
                    />
                    <div>
                      <h2 className="font-display text-base font-bold text-zinc-900">
                        Logo Personalizado e Identidad de Marca
                      </h2>
                      <p className="text-xs text-zinc-600 mt-0.5">
                        Sube el logo propio de <strong>{config.brand_name}</strong> (PNG, JPG o WebP en R2 bajo{' '}
                        <code className="font-mono text-[11px] bg-zinc-100 px-1 rounded">
                          proyectos/{config.id ?? 1}/logo
                        </code>
                        ). Se mostrará en Navbar, Hero y Footer.
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <input
                      ref={logoFileInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={handleLogoFileUpload}
                      className="hidden"
                    />
                    <button
                      type="button"
                      disabled={uploadingLogo}
                      onClick={() => logoFileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#2D6A4F] hover:bg-[#1B4332] disabled:opacity-60 rounded-lg cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{uploadingLogo ? 'Subiendo...' : 'Subir Logo'}</span>
                    </button>
                    {logoUrl && (
                      <button
                        type="button"
                        disabled={uploadingLogo}
                        onClick={handleRemoveLogo}
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg cursor-pointer disabled:opacity-60"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Quitar</span>
                      </button>
                    )}
                    {(config.slug || 'amuley').toLowerCase() === 'amuley' && (
                      <>
                        <button
                          type="button"
                          onClick={() => void downloadAmuleySvg()}
                          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-zinc-800 border border-zinc-300 hover:bg-zinc-50 rounded-lg cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>SVG</span>
                        </button>
                        <button
                          type="button"
                          onClick={downloadAmuleyEps}
                          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-zinc-800 border border-zinc-300 hover:bg-zinc-50 rounded-lg cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>EPS</span>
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
                      </>
                    )}
                  </div>
                </div>
                {logoUploadMsg && (
                  <p className="text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 px-3 py-2 rounded-lg">
                    {logoUploadMsg}
                  </p>
                )}
                {logoUploadErr && (
                  <p className="text-xs font-medium text-rose-800 bg-rose-50 border border-rose-200 px-3 py-2 rounded-lg">
                    {logoUploadErr}
                  </p>
                )}

                <div className="pt-4 border-t border-zinc-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-bold text-zinc-900">
                      Visibilidad Pública (Activo / Borrador)
                    </h3>
                    <p className="text-xs text-zinc-600 mt-0.5">
                      {projectActivo
                        ? 'Activo: visible en el selector desplegable del Navbar público.'
                        : 'Borrador: oculto del selector desplegable del Navbar público. Solo visible en Admin.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={projectActivo}
                    disabled={togglingActivo}
                    onClick={handleToggleProjectActivo}
                    className={`inline-flex items-center gap-2.5 px-3.5 py-2 rounded-lg border text-xs font-semibold transition-colors cursor-pointer shrink-0 disabled:opacity-60 ${
                      projectActivo
                        ? 'bg-emerald-50 border-emerald-300 text-emerald-900 hover:bg-emerald-100'
                        : 'bg-amber-50 border-amber-300 text-amber-900 hover:bg-amber-100'
                    }`}
                  >
                    <span
                      className={`w-2.5 h-2.5 rounded-full ${
                        projectActivo ? 'bg-emerald-600' : 'bg-amber-500'
                      }`}
                      aria-hidden="true"
                    />
                    <span>
                      {togglingActivo
                        ? 'Actualizando...'
                        : projectActivo
                        ? 'Activo (Público)'
                        : 'Borrador (Oculto)'}
                    </span>
                  </button>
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

              <div className="pt-4 border-t border-zinc-200 space-y-4">
                <div>
                  <h3 className="font-display text-sm font-bold text-zinc-900">
                    Portada Editorial (Hero) y Cinta Superior Móvil
                  </h3>
                  <p className="text-xs text-zinc-500 mt-0.5">
                    Personaliza el mensaje promocional de la cinta animada superior y la fotografía aérea de portada.
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="config-marquee-text"
                    className="block text-xs font-medium text-zinc-700 mb-1"
                  >
                    Texto de la Cinta Superior Móvil (Marquee)
                  </label>
                  <input
                    id="config-marquee-text"
                    type="text"
                    maxLength={240}
                    value={marqueeText}
                    onChange={(e) => setMarqueeText(e.target.value)}
                    placeholder={DEFAULT_MARQUEE}
                    className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-[1fr_180px] gap-4 items-start">
                  <div className="space-y-2.5">
                    <label
                      htmlFor="config-hero-image-url"
                      className="block text-xs font-medium text-zinc-700"
                    >
                      Fotografía de Portada (URL o subida a R2)
                    </label>
                    <input
                      id="config-hero-image-url"
                      type="text"
                      value={heroImageUrl}
                      onChange={(e) => setHeroImageUrl(e.target.value)}
                      placeholder={DEFAULT_HERO_IMG}
                      className="w-full px-3 py-2 text-sm font-mono-nums border border-zinc-300 rounded-lg"
                    />
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        ref={heroFileInputRef}
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={handleHeroImageFile}
                        className="hidden"
                      />
                      <button
                        type="button"
                        disabled={uploadingHeroImg}
                        onClick={() => heroFileInputRef.current?.click()}
                        className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-zinc-800 bg-zinc-100 hover:bg-zinc-200 border border-zinc-200 rounded-lg cursor-pointer disabled:opacity-60"
                      >
                        <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>
                          {uploadingHeroImg
                            ? 'Subiendo portada...'
                            : 'Subir foto de portada a R2'}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setIaTargetLote(null);
                          setActiveTab('ia');
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#1B4332] bg-emerald-100 hover:bg-emerald-200 border border-emerald-300 rounded-lg cursor-pointer"
                      >
                        <span>🎨 Generar Portada con IA</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setHeroImageUrl(DEFAULT_HERO_IMG)}
                        className="px-3 py-2 text-xs font-medium text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100 rounded-lg cursor-pointer"
                      >
                        Restaurar foto por defecto
                      </button>
                    </div>
                  </div>

                  <div className="rounded-lg border border-zinc-200 bg-zinc-100 overflow-hidden aspect-[16/9]">
                    <img
                      src={heroImageUrl || DEFAULT_HERO_IMG}
                      alt="Vista previa de fotografía de portada"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                </div>
              </div>

              {/* Parámetros de Pozo Profundo (DEM) y Cierre Perimetral */}
              <div className="pt-4 border-t border-zinc-200 space-y-4">
                <div>
                  <h3 className="font-display text-sm font-bold text-zinc-900">
                    Factibilidad Hidrogeológica (Pozo) y Cierre Perimetral
                  </h3>
                  <p className="text-xs text-zinc-500 mt-0.5">
                    Define la fórmula de profundidad freática según cota satelital y los valores por metro lineal mostrados en la ficha de cada parcela.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">
                      Profundidad Base de Napa en zona baja (m)
                    </label>
                    <input
                      type="number"
                      min={1}
                      step="0.5"
                      value={pozoProfBaseM}
                      onChange={(e) => setPozoProfBaseM(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono-nums border border-zinc-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">
                      Factor de gradiente freático (ej. 0.75)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={3}
                      step="0.05"
                      value={pozoFactorGradiente}
                      onChange={(e) => setPozoFactorGradiente(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono-nums border border-zinc-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">
                      Valor Metro Lineal Perforación + Entubado (CLP/m)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step="1000"
                      value={pozoCostoMetroClp}
                      onChange={(e) => setPozoCostoMetroClp(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono-nums border border-zinc-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">
                      Valor Metro Lineal Cierre Perimetral (CLP/m)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step="500"
                      value={cierreCostoMetroClp}
                      onChange={(e) => setCierreCostoMetroClp(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono-nums border border-zinc-300 rounded-lg"
                    />
                  </div>
                </div>
              </div>

              {/* Puntos de Interés y Distancias Reales Editables */}
              <div className="pt-4 border-t border-zinc-200 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-display text-sm font-bold text-zinc-900">
                      📍 Puntos de Interés y Distancias
                    </h3>
                    <p className="text-xs text-zinc-500 mt-0.5">
                      Edita los lugares cercanos, kilómetros y tiempos reales mostrados en la sección de entorno del portal.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setPuntosInteres((prev) => [
                        ...prev,
                        {
                          id: `poi_${Date.now()}`,
                          nombre: 'Nuevo punto de interés',
                          distancia_km: 10,
                          tiempo_min: 15,
                          descripcion: '',
                        },
                      ])
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#2D6A4F] bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Agregar lugar</span>
                  </button>
                </div>

                <div className="space-y-3">
                  {puntosInteres.map((poi, idx) => (
                    <div
                      key={poi.id}
                      className="rounded-lg border border-zinc-200 bg-zinc-50/70 p-3.5 space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                          Punto #{idx + 1}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setPuntosInteres((prev) => prev.filter((item) => item.id !== poi.id))
                          }
                          aria-label={`Eliminar ${poi.nombre}`}
                          className="p-1 text-zinc-400 hover:text-red-600 rounded cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                        <div className="sm:col-span-6">
                          <label className="block text-[11px] font-medium text-zinc-600 mb-0.5">
                            Nombre del lugar
                          </label>
                          <input
                            type="text"
                            value={poi.nombre}
                            onChange={(e) =>
                              setPuntosInteres((prev) =>
                                prev.map((it) =>
                                  it.id === poi.id ? { ...it, nombre: e.target.value } : it
                                )
                              )
                            }
                            className="w-full px-2.5 py-1.5 text-xs bg-white border border-zinc-300 rounded-md"
                            required
                          />
                        </div>
                        <div className="sm:col-span-3">
                          <label className="block text-[11px] font-medium text-zinc-600 mb-0.5">
                            Distancia (km)
                          </label>
                          <input
                            type="number"
                            min={0}
                            step="0.1"
                            value={poi.distancia_km}
                            onChange={(e) =>
                              setPuntosInteres((prev) =>
                                prev.map((it) =>
                                  it.id === poi.id
                                    ? { ...it, distancia_km: Number(e.target.value) || 0 }
                                    : it
                                )
                              )
                            }
                            className="w-full px-2.5 py-1.5 text-xs font-mono-nums bg-white border border-zinc-300 rounded-md"
                          />
                        </div>
                        <div className="sm:col-span-3">
                          <label className="block text-[11px] font-medium text-zinc-600 mb-0.5">
                            Tiempo (min)
                          </label>
                          <input
                            type="number"
                            min={0}
                            step="1"
                            value={poi.tiempo_min}
                            onChange={(e) =>
                              setPuntosInteres((prev) =>
                                prev.map((it) =>
                                  it.id === poi.id
                                    ? { ...it, tiempo_min: Number(e.target.value) || 0 }
                                    : it
                                )
                              )
                            }
                            className="w-full px-2.5 py-1.5 text-xs font-mono-nums bg-white border border-zinc-300 rounded-md"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-[11px] font-medium text-zinc-600 mb-0.5">
                          Descripción breve
                        </label>
                        <input
                          type="text"
                          value={poi.descripcion}
                          onChange={(e) =>
                            setPuntosInteres((prev) =>
                              prev.map((it) =>
                                it.id === poi.id ? { ...it, descripcion: e.target.value } : it
                              )
                            )
                          }
                          placeholder="Ej. Supermercados, comercio local y playa principal..."
                          className="w-full px-2.5 py-1.5 text-xs bg-white border border-zinc-300 rounded-md"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Sección Compra con Tranquilidad & Modalidades Comerciales */}
              <div className="pt-4 border-t border-zinc-200 space-y-6">
                <div>
                  <h3 className="font-display text-sm font-bold text-zinc-900">
                    🛡️ Compra con Tranquilidad y Modalidades Comerciales
                  </h3>
                  <p className="text-xs text-zinc-500 mt-0.5">
                    Personaliza los 4 pilares de respaldo jurídico/técnico y las 2 modalidades comerciales (Contado y Financiamiento).
                  </p>
                </div>

                <div className="space-y-3">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-zinc-700">
                    Los 4 Pilares de Confianza
                  </h4>
                  {compraTranquilidad.pilares.map((pilar, idx) => (
                    <div
                      key={idx}
                      className="rounded-lg border border-zinc-200 bg-zinc-50/70 p-3.5 space-y-2.5"
                    >
                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                        <div className="sm:col-span-2">
                          <label className="block text-[11px] font-medium text-zinc-600 mb-0.5">
                            Número / Ícono
                          </label>
                          <input
                            type="text"
                            value={pilar.numero}
                            onChange={(e) => {
                              const val = e.target.value;
                              setCompraTranquilidad((prev) => {
                                const nextPilares = [...prev.pilares];
                                nextPilares[idx] = { ...nextPilares[idx], numero: val };
                                return { ...prev, pilares: nextPilares };
                              });
                            }}
                            className="w-full px-2.5 py-1.5 text-xs font-mono-nums bg-white border border-zinc-300 rounded-md"
                            required
                          />
                        </div>
                        <div className="sm:col-span-10">
                          <label className="block text-[11px] font-medium text-zinc-600 mb-0.5">
                            Título del Pilar #{idx + 1}
                          </label>
                          <input
                            type="text"
                            value={pilar.titulo}
                            onChange={(e) => {
                              const val = e.target.value;
                              setCompraTranquilidad((prev) => {
                                const nextPilares = [...prev.pilares];
                                nextPilares[idx] = { ...nextPilares[idx], titulo: val };
                                return { ...prev, pilares: nextPilares };
                              });
                            }}
                            className="w-full px-2.5 py-1.5 text-xs bg-white border border-zinc-300 rounded-md"
                            required
                          />
                        </div>
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-zinc-600 mb-0.5">
                          Detalle / Explicación
                        </label>
                        <textarea
                          rows={2}
                          value={pilar.detalle}
                          onChange={(e) => {
                            const val = e.target.value;
                            setCompraTranquilidad((prev) => {
                              const nextPilares = [...prev.pilares];
                              nextPilares[idx] = { ...nextPilares[idx], detalle: val };
                              return { ...prev, pilares: nextPilares };
                            });
                          }}
                          className="w-full px-2.5 py-1.5 text-xs bg-white border border-zinc-300 rounded-md"
                          required
                        />
                      </div>
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                  <div className="rounded-lg border border-zinc-200 bg-zinc-50/70 p-4 space-y-3">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-emerald-800">
                      Modalidad 01 · Pago al Contado
                    </h4>
                    <div>
                      <label className="block text-[11px] font-medium text-zinc-600 mb-0.5">Título principal</label>
                      <input
                        type="text"
                        value={compraTranquilidad.modalidad1.titulo}
                        onChange={(e) => {
                          const val = e.target.value;
                          setCompraTranquilidad((prev) => ({
                            ...prev,
                            modalidad1: { ...prev.modalidad1, titulo: val },
                          }));
                        }}
                        className="w-full px-2.5 py-1.5 text-xs bg-white border border-zinc-300 rounded-md"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-zinc-600 mb-0.5">Subtítulo / Categoría</label>
                      <input
                        type="text"
                        value={compraTranquilidad.modalidad1.subtitulo}
                        onChange={(e) => {
                          const val = e.target.value;
                          setCompraTranquilidad((prev) => ({
                            ...prev,
                            modalidad1: { ...prev.modalidad1, subtitulo: val },
                          }));
                        }}
                        className="w-full px-2.5 py-1.5 text-xs bg-white border border-zinc-300 rounded-md"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-zinc-600 mb-0.5">Descripción comercial</label>
                      <textarea
                        rows={3}
                        value={compraTranquilidad.modalidad1.descripcion}
                        onChange={(e) => {
                          const val = e.target.value;
                          setCompraTranquilidad((prev) => ({
                            ...prev,
                            modalidad1: { ...prev.modalidad1, descripcion: val },
                          }));
                        }}
                        className="w-full px-2.5 py-1.5 text-xs bg-white border border-zinc-300 rounded-md"
                        required
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[10px] font-medium text-zinc-600 mb-0.5">Etiqueta Izquierda (Reserva)</label>
                        <input
                          type="text"
                          value={compraTranquilidad.modalidad1.tag_izq}
                          onChange={(e) => {
                            const val = e.target.value;
                            setCompraTranquilidad((prev) => ({
                              ...prev,
                              modalidad1: { ...prev.modalidad1, tag_izq: val },
                            }));
                          }}
                          className="w-full px-2.5 py-1.5 text-xs bg-white border border-zinc-300 rounded-md"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-medium text-zinc-600 mb-0.5">Etiqueta Derecha (Plazo)</label>
                        <input
                          type="text"
                          value={compraTranquilidad.modalidad1.tag_der}
                          onChange={(e) => {
                            const val = e.target.value;
                            setCompraTranquilidad((prev) => ({
                              ...prev,
                              modalidad1: { ...prev.modalidad1, tag_der: val },
                            }));
                          }}
                          className="w-full px-2.5 py-1.5 text-xs bg-white border border-zinc-300 rounded-md"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="rounded-lg border border-zinc-200 bg-zinc-50/70 p-4 space-y-3">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-blue-800">
                      Modalidad 02 · Crédito / Financiamiento
                    </h4>
                    <div>
                      <label className="block text-[11px] font-medium text-zinc-600 mb-0.5">Título principal</label>
                      <input
                        type="text"
                        value={compraTranquilidad.modalidad2.titulo}
                        onChange={(e) => {
                          const val = e.target.value;
                          setCompraTranquilidad((prev) => ({
                            ...prev,
                            modalidad2: { ...prev.modalidad2, titulo: val },
                          }));
                        }}
                        className="w-full px-2.5 py-1.5 text-xs bg-white border border-zinc-300 rounded-md"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-zinc-600 mb-0.5">Subtítulo / Categoría</label>
                      <input
                        type="text"
                        value={compraTranquilidad.modalidad2.subtitulo}
                        onChange={(e) => {
                          const val = e.target.value;
                          setCompraTranquilidad((prev) => ({
                            ...prev,
                            modalidad2: { ...prev.modalidad2, subtitulo: val },
                          }));
                        }}
                        className="w-full px-2.5 py-1.5 text-xs bg-white border border-zinc-300 rounded-md"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-zinc-600 mb-0.5">Descripción comercial</label>
                      <textarea
                        rows={3}
                        value={compraTranquilidad.modalidad2.descripcion}
                        onChange={(e) => {
                          const val = e.target.value;
                          setCompraTranquilidad((prev) => ({
                            ...prev,
                            modalidad2: { ...prev.modalidad2, descripcion: val },
                          }));
                        }}
                        className="w-full px-2.5 py-1.5 text-xs bg-white border border-zinc-300 rounded-md"
                        required
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[10px] font-medium text-zinc-600 mb-0.5">Etiqueta Izquierda (Pie)</label>
                        <input
                          type="text"
                          value={compraTranquilidad.modalidad2.tag_izq}
                          onChange={(e) => {
                            const val = e.target.value;
                            setCompraTranquilidad((prev) => ({
                              ...prev,
                              modalidad2: { ...prev.modalidad2, tag_izq: val },
                            }));
                          }}
                          className="w-full px-2.5 py-1.5 text-xs bg-white border border-zinc-300 rounded-md"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-medium text-zinc-600 mb-0.5">Etiqueta Derecha (Cuotas)</label>
                        <input
                          type="text"
                          value={compraTranquilidad.modalidad2.tag_der}
                          onChange={(e) => {
                            const val = e.target.value;
                            setCompraTranquilidad((prev) => ({
                              ...prev,
                              modalidad2: { ...prev.modalidad2, tag_der: val },
                            }));
                          }}
                          className="w-full px-2.5 py-1.5 text-xs bg-white border border-zinc-300 rounded-md"
                        />
                      </div>
                    </div>
                  </div>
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

              {String(adminUser?.rol || '').trim().toLowerCase() === 'admin' &&
                String(config.id ?? '1') !== '1' && (
                  <div className="rounded-xl border border-rose-200 bg-rose-50/60 p-5 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <h3 className="font-display text-sm font-bold text-rose-900">
                          Eliminar Parcelación
                        </h3>
                        <p className="text-xs text-rose-800/80 mt-0.5">
                          Elimina permanentemente <strong>{config.brand_name}</strong>, sus parcelas,
                          documentos legales, avances, expedientes de postventa y archivos en R2.
                        </p>
                      </div>
                      {!confirmDeleteOpen && (
                        <button
                          type="button"
                          onClick={() => {
                            setDeleteProyectoErr(null);
                            setDeleteConfirmSlug('');
                            setConfirmDeleteOpen(true);
                          }}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg cursor-pointer shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Eliminar Parcelación</span>
                        </button>
                      )}
                    </div>

                    {confirmDeleteOpen && (() => {
                      const expectedSlug = String(config.slug || '').trim().toLowerCase();
                      const slugMatches =
                        expectedSlug.length > 0 &&
                        deleteConfirmSlug.trim().toLowerCase() === expectedSlug;

                      return (
                        <div className="rounded-lg border border-rose-300 bg-white p-4 space-y-3">
                          <p className="text-xs font-medium text-zinc-800">
                            Para confirmar la eliminación definitiva de{' '}
                            <strong>{config.brand_name}</strong> (ID {config.id}), escribe el slug
                            del proyecto:{' '}
                            <code className="font-mono font-bold text-rose-700 bg-rose-50 px-1.5 py-0.5 rounded border border-rose-200">
                              {config.slug}
                            </code>
                          </p>
                          <input
                            type="text"
                            value={deleteConfirmSlug}
                            onChange={(e) => {
                              setDeleteConfirmSlug(e.target.value);
                              if (deleteProyectoErr) setDeleteProyectoErr(null);
                            }}
                            placeholder={config.slug || 'slug-del-proyecto'}
                            aria-label="Confirmar slug del proyecto a eliminar"
                            autoComplete="off"
                            className="w-full sm:max-w-xs px-3 py-2 text-xs font-mono border border-rose-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-rose-500/30 focus:border-rose-500"
                          />
                          {deleteProyectoErr && (
                            <p className="text-xs font-medium text-rose-700">{deleteProyectoErr}</p>
                          )}
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              disabled={deletingProyecto || !slugMatches}
                              onClick={handleConfirmDeleteProyecto}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-rose-700 hover:bg-rose-800 rounded-lg cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>
                                {deletingProyecto
                                  ? 'Eliminando...'
                                  : 'Confirmar y Eliminar'}
                              </span>
                            </button>
                            <button
                              type="button"
                              disabled={deletingProyecto}
                              onClick={() => {
                                setConfirmDeleteOpen(false);
                                setDeleteConfirmSlug('');
                                setDeleteProyectoErr(null);
                              }}
                              className="px-3.5 py-2 text-xs font-medium text-zinc-700 bg-zinc-100 hover:bg-zinc-200 rounded-lg cursor-pointer disabled:opacity-60"
                            >
                              Cancelar
                            </button>
                          </div>
                        </div>
                      );
                    })()}
                  </div>
                )}
            </div>
          )}

          {activeTab === 'consultas' && (() => {
            const sellersList: AdminUser[] =
              teamUsers.length > 0 ? teamUsers : adminUser ? [adminUser] : [];
            const referredSet = new Set<string>(
              leads
                .map((l) => (l.vendedor_referido_email || '').trim().toLowerCase())
                .filter(Boolean)
            );
            sellersList.forEach((u) => {
              if (u.email) referredSet.add(u.email.trim().toLowerCase());
            });
            const sellerOptions = Array.from(referredSet).sort();

            const filteredLeads = leads.filter((c) => {
              const ref = (c.vendedor_referido_email || '').trim().toLowerCase();
              if (leadSellerFilter === 'todos') return true;
              if (leadSellerFilter === 'organico') return !ref;
              return ref === leadSellerFilter;
            });

            return (
              <div className="space-y-6">
                <div className="rounded-xl border border-zinc-200 bg-white overflow-hidden">
                  <div className="px-5 py-3.5 border-b border-zinc-200 bg-zinc-50 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <Link2 className="w-4 h-4 text-[#2D6A4F]" aria-hidden="true" />
                      <h2 className="font-display text-sm font-semibold text-zinc-800">
                        Enlaces de Seguimiento por Vendedor (?ref=email_vendedor)
                      </h2>
                    </div>
                    {adminUser && (
                      <button
                        type="button"
                        onClick={() => void handleCopyReferralLink(adminUser.email)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#2D6A4F] hover:bg-[#1B4332] rounded-lg transition-colors cursor-pointer"
                      >
                        {copiedSellerEmail === adminUser.email ? (
                          <Check className="w-3.5 h-3.5" aria-hidden="true" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                        <span>
                          {copiedSellerEmail === adminUser.email
                            ? '✓ Enlace copiado'
                            : '🔗 Copiar mi enlace de vendedor'}
                        </span>
                      </button>
                    )}
                  </div>

                  <div className="p-5 space-y-5">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {sellersList.map((u) => {
                        const url = buildSellerReferralLink(u.email);
                        const count = leads.filter(
                          (l) =>
                            (l.vendedor_referido_email || '').trim().toLowerCase() ===
                            u.email.trim().toLowerCase()
                        ).length;
                        return (
                          <div
                            key={u.email}
                            className="rounded-lg border border-zinc-200 bg-zinc-50/70 p-3.5 flex flex-col justify-between gap-2.5"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <p className="text-xs font-bold text-zinc-900 truncate">
                                  {u.nombre}{' '}
                                  <span className="font-normal text-zinc-500">({u.rol})</span>
                                </p>
                                <p className="text-[11px] font-mono-nums text-zinc-600 truncate">
                                  {u.email}
                                </p>
                              </div>
                              <span className="px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 text-[11px] font-semibold shrink-0">
                                {count} {count === 1 ? 'lead' : 'leads'}
                              </span>
                            </div>
                            <div className="flex items-center justify-between gap-2 bg-white border border-zinc-200 rounded-md px-2.5 py-1.5">
                              <span className="text-[11px] font-mono-nums text-zinc-500 truncate">
                                {url}
                              </span>
                              <button
                                type="button"
                                onClick={() => void handleCopyReferralLink(u.email)}
                                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-[#2D6A4F] hover:bg-emerald-50 rounded-md shrink-0 cursor-pointer"
                              >
                                {copiedSellerEmail === u.email ? (
                                  <Check className="w-3 h-3" aria-hidden="true" />
                                ) : (
                                  <Copy className="w-3 h-3" aria-hidden="true" />
                                )}
                                <span>
                                  {copiedSellerEmail === u.email ? 'Copiado' : 'Copiar'}
                                </span>
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    <form
                      onSubmit={handleCreateSellerSubmit}
                      className="rounded-lg border border-zinc-200 bg-zinc-50 p-4 space-y-3"
                    >
                      <div className="flex items-center gap-2 text-xs font-semibold text-zinc-800">
                        <UserPlus className="w-4 h-4 text-[#2D6A4F]" aria-hidden="true" />
                        <span>Registrar Vendedor o Miembro del Equipo</span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                        <input
                          type="text"
                          required
                          placeholder="Nombre completo"
                          value={newSellerNombre}
                          onChange={(e) => setNewSellerNombre(e.target.value)}
                          className="px-3 py-2 text-xs bg-white border border-zinc-300 rounded-lg"
                        />
                        <input
                          type="email"
                          required
                          placeholder="vendedor@parcelasamuley.cl"
                          value={newSellerEmail}
                          onChange={(e) => setNewSellerEmail(e.target.value)}
                          className="px-3 py-2 text-xs bg-white border border-zinc-300 rounded-lg"
                        />
                        <input
                          type="password"
                          required
                          minLength={8}
                          placeholder="Contraseña (mín. 8 car.)"
                          value={newSellerPassword}
                          onChange={(e) => setNewSellerPassword(e.target.value)}
                          className="px-3 py-2 text-xs bg-white border border-zinc-300 rounded-lg"
                        />
                        <div className="flex gap-2">
                          <select
                            aria-label="Rol del nuevo usuario"
                            value={newSellerRol}
                            onChange={(e) =>
                              setNewSellerRol(
                                e.target.value === 'admin' ? 'admin' : 'vendedor'
                              )
                            }
                            className="px-2.5 py-2 text-xs bg-white border border-zinc-300 rounded-lg"
                          >
                            <option value="vendedor">Vendedor</option>
                            <option value="admin">Admin</option>
                          </select>
                          <button
                            type="submit"
                            disabled={creatingSeller}
                            className="flex-1 px-3 py-2 text-xs font-semibold text-white bg-[#2D6A4F] hover:bg-[#1B4332] disabled:opacity-60 rounded-lg cursor-pointer whitespace-nowrap"
                          >
                            {creatingSeller ? 'Guardando...' : 'Agregar'}
                          </button>
                        </div>
                      </div>
                      {sellerMsg && (
                        <p className="text-xs font-medium text-emerald-800">{sellerMsg}</p>
                      )}
                      {sellerErr && (
                        <p className="text-xs font-medium text-red-700">{sellerErr}</p>
                      )}
                    </form>
                  </div>
                </div>

                <div className="rounded-xl border border-zinc-200 bg-white overflow-hidden">
                  <div className="px-5 py-3.5 border-b border-zinc-200 bg-zinc-50 flex flex-wrap items-center justify-between gap-3">
                    <h2 className="font-display text-sm font-semibold text-zinc-800">
                      Leads y Referidos (/api/leads) · {filteredLeads.length} registrados
                    </h2>
                    <div className="flex items-center gap-2">
                      <label
                        htmlFor="filter-lead-seller"
                        className="text-xs font-medium text-zinc-600"
                      >
                        Filtrar por vendedor:
                      </label>
                      <select
                        id="filter-lead-seller"
                        value={leadSellerFilter}
                        onChange={(e) => setLeadSellerFilter(e.target.value)}
                        className="px-3 py-1.5 text-xs bg-white border border-zinc-300 rounded-lg"
                      >
                        <option value="todos">Todos ({leads.length})</option>
                        <option value="organico">Orgánico / Directo</option>
                        {sellerOptions.map((email) => (
                          <option key={email} value={email}>
                            {email}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  {leadsError ? (
                    <p className="p-6 text-sm text-red-700">{leadsError}</p>
                  ) : filteredLeads.length === 0 ? (
                    <p className="p-8 text-center text-sm text-zinc-500">
                      No hay leads registrados para el filtro seleccionado.
                    </p>
                  ) : (
                    <div className="divide-y divide-zinc-200">
                      {filteredLeads.map((c) => (
                        <div
                          key={c.id}
                          className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="font-semibold text-sm text-zinc-900">
                                {c.nombre} · Parcela #{c.numero_lote}
                              </p>
                              <span className="px-2 py-0.5 rounded-md bg-zinc-100 border border-zinc-200 text-[11px] font-mono-nums font-semibold text-[#2D6A4F]">
                                {c.accion_origen || 'WEB'}
                              </span>
                              {c.vendedor_referido_email ? (
                                <span className="px-2 py-0.5 rounded-md bg-emerald-100 border border-emerald-200 text-[11px] font-semibold text-emerald-900">
                                  Referido por: {c.vendedor_referido_email}
                                </span>
                              ) : (
                                <span className="px-2 py-0.5 rounded-md bg-zinc-100 text-[11px] text-zinc-500">
                                  Orgánico / Directo
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-zinc-600">
                              {c.telefono}
                              {c.email ? ` · ${c.email}` : ''}
                            </p>
                            {c.mensaje && <p className="text-xs text-zinc-700">{c.mensaje}</p>}
                          </div>
                          <span className="text-xs font-mono-nums text-zinc-500 shrink-0">
                            {new Date(c.created_at).toLocaleString('es-CL')}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })()}

          {activeTab === 'legal' && (
            <CarpetaLegalTab
              documentosLegales={documentosLegales}
              onUploadLegalDoc={onUploadLegalDoc}
              onDeleteLegalDoc={onDeleteLegalDoc}
            />
          )}

          {activeTab === 'ia' && (
            <EstudioVisualIaTab
              config={config}
              lotes={lotes}
              geojson={geojson}
              authToken={authToken}
              initialTargetLote={iaTargetLote}
              onAssignedMedia={(result) => {
                if (result.target === 'portada') {
                  setHeroImageUrl(result.hero_image_url || result.url);
                }
                onApplyAiMedia?.(result);
              }}
            />
          )}

          {activeTab === 'postventa' && authToken && (
            <PostventaTab
              proyectoId={config.id ?? 1}
              token={authToken}
              lotes={lotes}
              onRefreshLotes={() => {}}
            />
          )}

          {activeTab === 'visitas' && <AdminVisitasPanel authToken={authToken} />}

          {activeTab === 'colores' && (
            <ColoresTemaTab
              config={config}
              authToken={authToken}
              onSaveConfig={onSaveConfig}
            />
          )}

          {activeTab === 'manual' && (
            <ManualOperativoTab
              config={config}
              lotes={lotes}
              documentosLegales={documentosLegales}
              ufRate={ufRate}
              dolarRate={dolarRate}
              adminUser={adminUser}
            />
          )}
        </div>
        );
      })()}

      {correlativeModalOpen && correlativeItems.length > 0 && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl bg-white shadow-2xl border border-zinc-200 overflow-hidden flex flex-col max-h-[85vh]">
            <div className="px-6 py-4 bg-[#2D6A4F] text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ListOrdered className="w-5 h-5 text-emerald-200" aria-hidden="true" />
                <h3 className="font-display font-bold text-base">
                  Confirmar Roles Correlativos
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setCorrelativeModalOpen(false)}
                className="p-1 text-white/80 hover:text-white rounded-md cursor-pointer"
                aria-label="Cerrar modal"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <div className="p-6 space-y-4 overflow-y-auto flex-1 text-sm text-zinc-700">
              <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3.5 space-y-1">
                <p className="font-semibold text-emerald-950">
                  Rol base actual (Parcela #{selectedLote}):{' '}
                  <span className="font-mono-nums text-[#2D6A4F] font-bold text-base">
                    {rolSii}
                  </span>
                </p>
                <p className="text-xs text-emerald-900 leading-relaxed">
                  Se conservará el prefijo y se asignará automáticamente el número correlativo incrementado en +1 a las siguientes <strong>{correlativeItems.length} parcelas</strong> ordenadas por número de lote (desde <strong>{correlativeItems[0].nuevo_rol}</strong> hasta <strong>{correlativeItems[correlativeItems.length - 1].nuevo_rol}</strong>).
                </p>
              </div>

              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500 mb-2">
                  Vista previa de asignación ({correlativeItems.length} parcelas)
                </p>
                <div className="border border-zinc-200 rounded-lg overflow-hidden max-h-56 overflow-y-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-zinc-50 text-zinc-500 border-b border-zinc-200 sticky top-0">
                      <tr>
                        <th className="py-2 px-3">Parcela</th>
                        <th className="py-2 px-3">Rol Anterior</th>
                        <th className="py-2 px-3 text-[#2D6A4F]">Nuevo Rol Asignado</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-200">
                      {correlativeItems.map((item) => (
                        <tr key={item.numero_lote} className="hover:bg-zinc-50">
                          <td className="py-2 px-3 font-semibold text-zinc-900">
                            Parcela #{item.numero_lote}
                          </td>
                          <td className="py-2 px-3 text-zinc-400 font-mono-nums">
                            {item.rol_actual}
                          </td>
                          <td className="py-2 px-3 font-bold text-[#2D6A4F] font-mono-nums">
                            {item.nuevo_rol}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {correlativeError && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{correlativeError}</span>
                </div>
              )}
            </div>

            <div className="px-6 py-3.5 bg-zinc-50 border-t border-zinc-200 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setCorrelativeModalOpen(false)}
                disabled={correlativeSaving}
                className="px-4 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-200 rounded-lg transition-colors cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmCorrelatives}
                disabled={correlativeSaving}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#2D6A4F] hover:bg-[#1B4332] rounded-lg transition-colors cursor-pointer disabled:opacity-50"
              >
                <Check className="w-4 h-4" aria-hidden="true" />
                <span>
                  {correlativeSaving
                    ? 'Sincronizando con base de datos...'
                    : `Confirmar y Sincronizar (${correlativeItems.length} parcelas)`}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
      {proportionalModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="w-full max-w-2xl rounded-2xl bg-white shadow-2xl border border-zinc-200 overflow-hidden flex flex-col max-h-[88vh]">
            <div className="px-6 py-4 bg-[#2D6A4F] text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Calculator className="w-5 h-5 text-emerald-200" aria-hidden="true" />
                <h3 className="font-display font-bold text-base">
                  Valorización Proporcional Automática por m²
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setProportionalModalOpen(false)}
                className="p-1 text-white/80 hover:text-white rounded-md cursor-pointer"
                aria-label="Cerrar modal"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <div className="p-6 space-y-4 overflow-y-auto flex-1 text-sm text-zinc-700">
              <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-semibold text-emerald-950">
                    Parcela base #{selectedLote}:{' '}
                    <span className="font-mono-nums">
                      {formatUF(proportionalBaseUf)} / {formatSquareMeters(proportionalBaseM2)}
                    </span>
                  </p>
                  <span className="px-2.5 py-1 rounded-md bg-white border border-emerald-300 font-mono-nums text-xs font-bold text-[#2D6A4F]">
                    Tarifa:{' '}
                    {proportionalRateUfM2.toLocaleString('es-CL', {
                      minimumFractionDigits: 4,
                      maximumFractionDigits: 4,
                    })}{' '}
                    UF/m²
                  </span>
                </div>
                <p className="text-xs text-emerald-900 leading-relaxed">
                  Cada lote seleccionado actualizará su <strong>Precio UF (Maestro)</strong>{' '}
                  multiplicando su superficie por esta tarifa unitaria, junto con su equivalente
                  exacto en CLP y USD (UF hoy: {formatCLP(activeUfRate)} · Dólar:{' '}
                  {formatCLP(activeDolarRate)}).
                </p>
              </div>

              <div className="space-y-1.5">
                <span className="block text-xs font-semibold text-zinc-700">
                  ¿A qué parcelas deseas aplicar esta tarifa?
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setProportionalScope('all')}
                    className={`px-3.5 py-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
                      proportionalScope === 'all'
                        ? 'border-[#2D6A4F] bg-emerald-50/70 text-emerald-950'
                        : 'border-zinc-200 bg-white hover:bg-zinc-50 text-zinc-700'
                    }`}
                  >
                    <p className="text-xs font-semibold">
                      Todas las parcelas ({lotes.filter((l) => l.superficie_m2 > 0).length})
                    </p>
                    <p className="text-[11px] text-zinc-500">
                      Incluye Disponibles, Reservadas y Vendidas.
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setProportionalScope('available')}
                    className={`px-3.5 py-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
                      proportionalScope === 'available'
                        ? 'border-[#2D6A4F] bg-emerald-50/70 text-emerald-950'
                        : 'border-zinc-200 bg-white hover:bg-zinc-50 text-zinc-700'
                    }`}
                  >
                    <p className="text-xs font-semibold">
                      Solo parcelas Disponibles (
                      {
                        lotes.filter(
                          (l) => l.estado === 'Disponible' && l.superficie_m2 > 0
                        ).length
                      }
                      )
                    </p>
                    <p className="text-[11px] text-zinc-500">
                      Mantiene intactos los valores de lotes Reservados o Vendidos.
                    </p>
                  </button>
                </div>
              </div>

              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500 mb-2">
                  Vista previa de valorización ({proportionalPreviewItems.length} parcelas)
                </p>
                {proportionalPreviewItems.length === 0 ? (
                  <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg p-3">
                    No hay parcelas dentro del filtro seleccionado para actualizar.
                  </p>
                ) : (
                  <div className="border border-zinc-200 rounded-lg overflow-hidden max-h-60 overflow-y-auto">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-zinc-50 text-zinc-500 border-b border-zinc-200 sticky top-0">
                        <tr>
                          <th className="py-2 px-3">Parcela</th>
                          <th className="py-2 px-3">Estado</th>
                          <th className="py-2 px-3 text-right">Superficie</th>
                          <th className="py-2 px-3 text-right text-[#2D6A4F]">Nuevo UF</th>
                          <th className="py-2 px-3 text-right">Nuevo CLP</th>
                          <th className="py-2 px-3 text-right">Equiv. USD</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-200">
                        {proportionalPreviewItems.map((item) => (
                          <tr key={item.numero_lote} className="hover:bg-zinc-50">
                            <td className="py-2 px-3 font-semibold text-zinc-900">
                              Parcela #{item.numero_lote}
                            </td>
                            <td className="py-2 px-3 text-zinc-600">{item.estado}</td>
                            <td className="py-2 px-3 text-right font-mono-nums text-zinc-700">
                              {formatSquareMeters(item.superficie_m2)}
                            </td>
                            <td className="py-2 px-3 text-right font-bold text-[#2D6A4F] font-mono-nums">
                              {formatUF(item.nuevo_uf)}
                            </td>
                            <td className="py-2 px-3 text-right font-mono-nums text-zinc-800">
                              {formatCLP(item.nuevo_clp)}
                            </td>
                            <td className="py-2 px-3 text-right font-mono-nums text-zinc-500">
                              {formatUSD(item.nuevo_usd)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {proportionalError && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{proportionalError}</span>
                </div>
              )}
            </div>

            <div className="px-6 py-3.5 bg-zinc-50 border-t border-zinc-200 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setProportionalModalOpen(false)}
                disabled={proportionalSaving}
                className="px-4 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-200 rounded-lg transition-colors cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmProportionalPricing}
                disabled={proportionalSaving || proportionalPreviewItems.length === 0}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#2D6A4F] hover:bg-[#1B4332] rounded-lg transition-colors cursor-pointer disabled:opacity-50"
              >
                <Check className="w-4 h-4" aria-hidden="true" />
                <span>
                  {proportionalSaving
                    ? 'Sincronizando precios...'
                    : `Confirmar y Aplicar (${proportionalPreviewItems.length} parcelas)`}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
      {autoClassifyModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="w-full max-w-3xl rounded-2xl bg-white shadow-2xl border border-zinc-200 overflow-hidden flex flex-col max-h-[88vh]">
            <div className="px-6 py-4 bg-[#2D6A4F] text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Tags className="w-5 h-5 text-emerald-200" aria-hidden="true" />
                <h3 className="font-display font-bold text-base">
                  Auto-clasificación inteligente de entornos ({autoClassifyItems.length} parcelas)
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setAutoClassifyModalOpen(false)}
                className="p-1 text-white/80 hover:text-white rounded-md cursor-pointer"
                aria-label="Cerrar modal"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <div className="p-6 space-y-4 overflow-y-auto flex-1 text-sm text-zinc-700">
              <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 space-y-1">
                <p className="font-semibold text-emerald-950 text-xs sm:text-sm">
                  Clasificación automática por cota satelital (m.s.n.m.) y pendiente topográfica (%)
                </p>
                <p className="text-xs text-emerald-900 leading-relaxed">
                  Las cotas superiores del predio se asignan a{' '}
                  <strong>Loma Alta · Vista Despejada</strong>, los paños de baja inclinación a{' '}
                  <strong>Planicie · Loma Suave</strong>, las zonas medias con relieve a{' '}
                  <strong>Loma Media · Pendiente Moderada</strong> y las quebradas o zonas con
                  vegetación densa a <strong>Bosque / Quebrada Nativa</strong>. Puedes editar
                  cualquier etiqueta antes de confirmar.
                </p>
              </div>

              <div className="border border-zinc-200 rounded-lg overflow-hidden max-h-72 overflow-y-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-zinc-50 text-zinc-500 border-b border-zinc-200 sticky top-0">
                    <tr>
                      <th className="py-2 px-3">Parcela</th>
                      <th className="py-2 px-3">Cota / Pend.</th>
                      <th className="py-2 px-3">Entorno Actual</th>
                      <th className="py-2 px-3 text-[#2D6A4F]">Entorno Propuesto (Editable)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-200">
                    {autoClassifyItems.map((item) => (
                      <tr key={item.numero_lote} className="hover:bg-zinc-50">
                        <td className="py-2 px-3 font-semibold text-zinc-900 whitespace-nowrap">
                          Parcela #{item.numero_lote}
                        </td>
                        <td className="py-2 px-3 font-mono-nums text-zinc-600 whitespace-nowrap">
                          {item.cotaPromedio} m · {item.pendiente_pct}%
                        </td>
                        <td className="py-2 px-3 text-zinc-500">
                          {item.currentTopografia}
                        </td>
                        <td className="py-1.5 px-3">
                          <input
                            type="text"
                            value={item.nextTopografia}
                            onChange={(e) =>
                              handleChangeAutoClassifyItem(item.numero_lote, e.target.value)
                            }
                            className="w-full px-2.5 py-1.5 text-xs font-semibold text-[#1B4332] bg-emerald-50/50 border border-emerald-200 rounded-md focus:outline-none focus:border-[#2D6A4F]"
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {autoClassifyError && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{autoClassifyError}</span>
                </div>
              )}
            </div>

            <div className="px-6 py-3.5 bg-zinc-50 border-t border-zinc-200 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setAutoClassifyModalOpen(false)}
                disabled={autoClassifySaving}
                className="px-4 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-200 rounded-lg transition-colors cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmAutoClassifyEntornos}
                disabled={autoClassifySaving || autoClassifyItems.length === 0}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#2D6A4F] hover:bg-[#1B4332] rounded-lg transition-colors cursor-pointer disabled:opacity-50"
              >
                <Check className="w-4 h-4" aria-hidden="true" />
                <span>
                  {autoClassifySaving
                    ? 'Sincronizando entornos...'
                    : `Aplicar y Sincronizar (${autoClassifyItems.length} parcelas)`}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      <FotoRealOpcionIaModal
        isOpen={fotoModalOpen}
        targetTitle={fotoModalTitle}
        currentUrl={fotoModalCurrentUrl}
        proyectoId={config.id ?? 1}
        georefParams={{
          lat: config.centro_lat || -34.415,
          lng: config.centro_lng || -71.985,
          cota_m: 145,
          pendiente_pct: 5,
          orientacion: 'Norte · Vista al mar',
          entorno_topografia: 'Lomas costeras y bosque nativo',
          sector:
            config.brand_subtitle ||
            [config.sector?.trim(), config.comuna?.trim()].filter(Boolean).join(', ') ||
            config.brand_name,
        }}
        authToken={authToken}
        onClose={() => setFotoModalOpen(false)}
        onSaveMedia={(newUrl) => {
          if (fotoModalTarget === 'hero') {
            setWebHeroImgUrl(newUrl);
            setWebContentMsg('Fotografía de portada actualizada. Haz clic en "Guardar Contenido Web" para guardarla en D1.');
          } else if (fotoModalTarget === 'conectividad') {
            setWebConectImgUrl(newUrl);
            setWebContentMsg('Fotografía de conectividad actualizada. Haz clic en "Guardar Contenido Web" para guardarla en D1.');
          }
        }}
      />

      <NuevaParcelacionModal
        open={nuevaParcelacionOpen}
        authToken={authToken}
        onClose={() => setNuevaParcelacionOpen(false)}
        onCreated={({ proyecto, proyectos: updatedList }) => {
          setAdminProyectos(updatedList);
          setNuevaParcelacionOpen(false);
          onProjectCreated?.(proyecto, updatedList);
        }}
      />

      {ventaModalLote && authToken && (
        <VentaExpedienteModal
          isOpen={Boolean(ventaModalLote)}
          onClose={() => setVentaModalLote(null)}
          lote={ventaModalLote}
          proyectoId={config.id ?? 1}
          token={authToken}
          onSuccess={(updatedLotes, soldNumeroLote) => {
            const targetNumero = String(soldNumeroLote || ventaModalLote.numero_lote || '').trim();
            const nowIso = new Date().toISOString();
            if (Array.isArray(updatedLotes) && updatedLotes.length > 0) {
              const patched = updatedLotes.map((l) =>
                l?.numero_lote?.toLowerCase() === targetNumero.toLowerCase()
                  ? { ...l, estado: 'Vendido' as const, fecha_reserva: null, fecha_venta: l.fecha_venta || nowIso }
                  : l
              );
              onLotesUpdated?.(patched);
            } else if (targetNumero) {
              const patched = lotes.map((l) =>
                l?.numero_lote?.toLowerCase() === targetNumero.toLowerCase()
                  ? { ...l, estado: 'Vendido' as const, fecha_reserva: null, fecha_venta: nowIso, updated_at: nowIso }
                  : l
              );
              onLotesUpdated?.(patched);
            }
            setVentaModalLote(null);
            setActiveTab('postventa');
          }}
        />
      )}
    </div>
  );
}
