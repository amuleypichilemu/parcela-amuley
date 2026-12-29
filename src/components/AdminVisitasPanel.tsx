import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CalendarPlus,
  Check,
  CheckCircle2,
  Download,
  Lock,
  Megaphone,
  PauseCircle,
  Pencil,
  PlayCircle,
  RefreshCw,
  Star,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type { HuinchaConfig, VisitaFechaItem } from './HuinchaYVisitas';

type ContactoFilter = 'todos' | 'asistieron' | 'vip';

interface InscritoItem {
  id: number;
  fecha_id: number;
  fecha_texto: string;
  nombre: string;
  contacto: string;
  interes_superficie: string;
  asistio: number;
  avisar_proximo_proyecto: number;
  origen_contacto: string;
  presupuesto_o_zona: string;
  notas: string;
  created_at: string;
}

const ORIGEN_BADGE_MAP: Record<string, { label: string; className: string }> = {
  WEB_VISITA: {
    label: 'Web Visita',
    className: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
  WHATSAPP: {
    label: 'WhatsApp',
    className: 'bg-green-50 text-green-800 border-green-200',
  },
  TERRENO: {
    label: 'Terreno',
    className: 'bg-sky-50 text-sky-800 border-sky-200',
  },
  LLAMADA: {
    label: 'Llamada',
    className: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  },
  REFERIDO: {
    label: 'Referido',
    className: 'bg-amber-50 text-amber-800 border-amber-200',
  },
};

function getOrigenBadge(raw: string): { label: string; className: string } {
  const key = String(raw || 'WEB_VISITA').trim().toUpperCase();
  return (
    ORIGEN_BADGE_MAP[key] || {
      label: key || 'Web Visita',
      className: 'bg-zinc-100 text-zinc-700 border-zinc-200',
    }
  );
}

function escapeCsvCell(raw: unknown): string {
  const s = String(raw ?? '');
  // Neutralizar fórmulas de Excel (=, +, -, @, tab, CR)
  const neutralized = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

interface AdminVisitasPanelProps {
  authToken?: string | null;
}

interface AdminCreds {
  bearer?: string | null;
  key?: string | null;
}

function buildAuthHeaders(creds: AdminCreds, includeJson = false): Record<string, string> {
  const headers: Record<string, string> = {};
  if (includeJson) headers['Content-Type'] = 'application/json';
  if (creds.key) headers['x-admin-key'] = creds.key;
  else if (creds.bearer) headers['Authorization'] = `Bearer ${creds.bearer}`;
  return headers;
}

export function AdminVisitasPanel({ authToken = null }: AdminVisitasPanelProps) {
  const [adminKeyInput, setAdminKeyInput] = useState('');
  const [adminKey, setAdminKey] = useState<string | null>(null);
  const [bearerDisabled, setBearerDisabled] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const activeBearer = authToken && !bearerDisabled ? authToken : null;
  const activeCreds = useMemo<AdminCreds | null>(() => {
    if (adminKey) return { key: adminKey };
    if (activeBearer) return { bearer: activeBearer };
    return null;
  }, [adminKey, activeBearer]);

  const [loadingData, setLoadingData] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Huincha state
  const [huinchaActivo, setHuinchaActivo] = useState(false);
  const [huinchaTexto, setHuinchaTexto] = useState(
    'Próxima Jornada de Visitas a Terreno en Alto Ramírez — Cupos limitados'
  );
  const [huinchaCta, setHuinchaCta] = useState('Agendar visita');
  const [savingHuincha, setSavingHuincha] = useState(false);

  // Fechas state
  const [fechas, setFechas] = useState<VisitaFechaItem[]>([]);
  const [nuevaFechaTexto, setNuevaFechaTexto] = useState('');
  const [nuevaFechaCupos, setNuevaFechaCupos] = useState('12');
  const [creatingFecha, setCreatingFecha] = useState(false);

  // Inscritos / CRM state
  const [inscritos, setInscritos] = useState<InscritoItem[]>([]);
  const [activeFilter, setActiveFilter] = useState<ContactoFilter>('todos');
  const [showManualForm, setShowManualForm] = useState(false);
  const [manualNombre, setManualNombre] = useState('');
  const [manualContacto, setManualContacto] = useState('');
  const [manualOrigen, setManualOrigen] = useState('WHATSAPP');
  const [manualInteres, setManualInteres] = useState('5.000 m²');
  const [manualZona, setManualZona] = useState('');
  const [manualNotas, setManualNotas] = useState('');
  const [manualAvisar, setManualAvisar] = useState(true);
  const [savingManual, setSavingManual] = useState(false);

  // Edición rápida de notas comerciales
  const [editingNoteId, setEditingNoteId] = useState<number | null>(null);
  const [editingNotaText, setEditingNotaText] = useState('');
  const [editingZonaText, setEditingZonaText] = useState('');
  const [savingNoteId, setSavingNoteId] = useState<number | null>(null);

  const countAsistieron = useMemo(
    () => inscritos.filter((r) => r.asistio === 1).length,
    [inscritos]
  );
  const countVip = useMemo(
    () => inscritos.filter((r) => r.avisar_proximo_proyecto === 1).length,
    [inscritos]
  );
  const filteredInscritos = useMemo(() => {
    if (activeFilter === 'asistieron') return inscritos.filter((r) => r.asistio === 1);
    if (activeFilter === 'vip') return inscritos.filter((r) => r.avisar_proximo_proyecto === 1);
    return inscritos;
  }, [inscritos, activeFilter]);

  const loadAdminData = useCallback(async (creds: AdminCreds) => {
    setLoadingData(true);
    try {
      const res = await fetch('/api/visitas?admin=1', {
        headers: buildAuthHeaders(creds),
        cache: 'no-store',
      });
      const data = (await res.json()) as {
        huincha?: HuinchaConfig;
        fechas?: VisitaFechaItem[];
        inscritos?: InscritoItem[];
        error?: string;
      };
      if (!res.ok) {
        setStatusMsg({ type: 'err', text: data.error || 'No se pudieron cargar los datos.' });
        if (res.status === 401) {
          if (creds.key) setAdminKey(null);
          if (creds.bearer) setBearerDisabled(true);
        }
        return;
      }
      if (data.huincha) {
        setHuinchaActivo(Number(data.huincha.activo) === 1);
        setHuinchaTexto(data.huincha.texto || '');
        setHuinchaCta(data.huincha.cta_texto || 'Agendar visita');
      }
      setFechas(Array.isArray(data.fechas) ? data.fechas : []);
      setInscritos(Array.isArray(data.inscritos) ? data.inscritos : []);
    } catch {
      setStatusMsg({ type: 'err', text: 'Error de red consultando /api/visitas?admin=1.' });
    } finally {
      setLoadingData(false);
    }
  }, []);

  useEffect(() => {
    setBearerDisabled(false);
  }, [authToken]);

  useEffect(() => {
    if (activeBearer && !adminKey) {
      void loadAdminData({ bearer: activeBearer });
    }
  }, [activeBearer, adminKey, loadAdminData]);

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    const key = adminKeyInput.trim();
    if (!key) return;
    setAuthLoading(true);
    setAuthError(null);
    try {
      const res = await fetch('/api/asistente', {
        method: 'POST',
        headers: buildAuthHeaders({ key }, true),
        body: JSON.stringify({ action: 'verify_admin' }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setAuthError(data.error || 'Clave de administrador inválida.');
        return;
      }
      setAdminKey(key);
      setAdminKeyInput('');
      setStatusMsg(null);
      await loadAdminData({ key });
    } catch {
      setAuthError('Error de conexión validando clave.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSaveHuincha = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCreds) return;
    setSavingHuincha(true);
    setStatusMsg(null);
    try {
      const res = await fetch('/api/visitas', {
        method: 'POST',
        headers: buildAuthHeaders(activeCreds, true),
        body: JSON.stringify({
          action: 'update_huincha',
          activo: huinchaActivo ? 1 : 0,
          texto: huinchaTexto.trim(),
          cta_texto: huinchaCta.trim() || 'Agendar visita',
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setStatusMsg({ type: 'err', text: data.error || 'No se pudo actualizar la huincha.' });
        return;
      }
      setStatusMsg({
        type: 'ok',
        text: huinchaActivo
          ? 'Huincha superior guardada y ACTIVADA en la portada pública.'
          : 'Huincha superior guardada y OCULTA en la portada pública.',
      });
    } catch {
      setStatusMsg({ type: 'err', text: 'Error de red guardando huincha.' });
    } finally {
      setSavingHuincha(false);
    }
  };

  const handleCreateFecha = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCreds) return;
    setCreatingFecha(true);
    setStatusMsg(null);
    try {
      const res = await fetch('/api/visitas', {
        method: 'POST',
        headers: buildAuthHeaders(activeCreds, true),
        body: JSON.stringify({
          action: 'create_fecha',
          fecha_texto: nuevaFechaTexto.trim(),
          cupos_max: Number(nuevaFechaCupos) || 12,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setStatusMsg({ type: 'err', text: data.error || 'No se pudo crear la fecha.' });
        return;
      }
      setNuevaFechaTexto('');
      setNuevaFechaCupos('12');
      setStatusMsg({ type: 'ok', text: 'Nueva jornada creada y publicada.' });
      await loadAdminData(activeCreds);
    } catch {
      setStatusMsg({ type: 'err', text: 'Error de red creando fecha.' });
    } finally {
      setCreatingFecha(false);
    }
  };

  const handleToggleFecha = async (item: VisitaFechaItem) => {
    if (!activeCreds) return;
    setStatusMsg(null);
    try {
      const nextActiva = item.activa === 1 ? 0 : 1;
      const res = await fetch('/api/visitas', {
        method: 'POST',
        headers: buildAuthHeaders(activeCreds, true),
        body: JSON.stringify({
          action: 'toggle_fecha',
          id: item.id,
          activa: nextActiva,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setStatusMsg({ type: 'err', text: data.error || 'No se pudo cambiar estado.' });
        return;
      }
      setFechas((prev) => prev.map((f) => (f.id === item.id ? { ...f, activa: nextActiva } : f)));
    } catch {
      setStatusMsg({ type: 'err', text: 'Error de red actualizando jornada.' });
    }
  };

  const handleToggleAsistencia = async (item: InscritoItem) => {
    if (!activeCreds) return;
    const nextAsistio = item.asistio === 1 ? 0 : 1;
    setInscritos((prev) => prev.map((r) => (r.id === item.id ? { ...r, asistio: nextAsistio } : r)));
    try {
      const res = await fetch('/api/visitas', {
        method: 'POST',
        headers: buildAuthHeaders(activeCreds, true),
        body: JSON.stringify({
          action: 'toggle_asistencia',
          id: item.id,
          asistio: nextAsistio,
        }),
      });
      if (!res.ok) {
        // Revertir si falla
        setInscritos((prev) =>
          prev.map((r) => (r.id === item.id ? { ...r, asistio: item.asistio } : r))
        );
        setStatusMsg({ type: 'err', text: 'No se pudo actualizar asistencia en D1.' });
      }
    } catch {
      setInscritos((prev) =>
        prev.map((r) => (r.id === item.id ? { ...r, asistio: item.asistio } : r))
      );
      setStatusMsg({ type: 'err', text: 'Error de red guardando asistencia.' });
    }
  };

  const handleCreateManual = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCreds) return;
    setSavingManual(true);
    setStatusMsg(null);
    try {
      const res = await fetch('/api/visitas', {
        method: 'POST',
        headers: buildAuthHeaders(activeCreds, true),
        body: JSON.stringify({
          action: 'create_contacto_manual',
          nombre: manualNombre.trim(),
          contacto: manualContacto.trim(),
          origen_contacto: manualOrigen,
          interes_superficie: manualInteres,
          presupuesto_o_zona: manualZona.trim(),
          notas: manualNotas.trim(),
          avisar_proximo_proyecto: manualAvisar ? 1 : 0,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setStatusMsg({ type: 'err', text: data.error || 'No se pudo guardar el contacto.' });
        return;
      }
      setManualNombre('');
      setManualContacto('');
      setManualOrigen('WHATSAPP');
      setManualInteres('5.000 m²');
      setManualZona('');
      setManualNotas('');
      setManualAvisar(true);
      setShowManualForm(false);
      setStatusMsg({ type: 'ok', text: 'Contacto manual guardado en la Base General.' });
      await loadAdminData(activeCreds);
    } catch {
      setStatusMsg({ type: 'err', text: 'Error de red guardando contacto manual.' });
    } finally {
      setSavingManual(false);
    }
  };

  const handleToggleProximoProyecto = async (item: InscritoItem) => {
    if (!activeCreds) return;
    const nextVal = item.avisar_proximo_proyecto === 1 ? 0 : 1;
    setInscritos((prev) =>
      prev.map((r) => (r.id === item.id ? { ...r, avisar_proximo_proyecto: nextVal } : r))
    );
    try {
      const res = await fetch('/api/visitas', {
        method: 'POST',
        headers: buildAuthHeaders(activeCreds, true),
        body: JSON.stringify({
          action: 'update_contacto_crm',
          id: item.id,
          avisar_proximo_proyecto: nextVal,
        }),
      });
      if (!res.ok) {
        setInscritos((prev) =>
          prev.map((r) =>
            r.id === item.id ? { ...r, avisar_proximo_proyecto: item.avisar_proximo_proyecto } : r
          )
        );
        setStatusMsg({ type: 'err', text: 'No se pudo actualizar aviso de próximo proyecto.' });
      }
    } catch {
      setInscritos((prev) =>
        prev.map((r) =>
          r.id === item.id ? { ...r, avisar_proximo_proyecto: item.avisar_proximo_proyecto } : r
        )
      );
      setStatusMsg({ type: 'err', text: 'Error de red actualizando estado VIP.' });
    }
  };

  const handleStartEditNote = (item: InscritoItem) => {
    setEditingNoteId(item.id);
    setEditingNotaText(item.notas || '');
    setEditingZonaText(item.presupuesto_o_zona || '');
  };

  const handleSaveNote = async (item: InscritoItem) => {
    if (!activeCreds) return;
    setSavingNoteId(item.id);
    setStatusMsg(null);
    try {
      const res = await fetch('/api/visitas', {
        method: 'POST',
        headers: buildAuthHeaders(activeCreds, true),
        body: JSON.stringify({
          action: 'update_contacto_crm',
          id: item.id,
          presupuesto_o_zona: editingZonaText.trim(),
          notas: editingNotaText.trim(),
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        presupuesto_o_zona?: string;
        notas?: string;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setStatusMsg({ type: 'err', text: data.error || 'No se pudo guardar la nota.' });
        return;
      }
      setInscritos((prev) =>
        prev.map((r) =>
          r.id === item.id
            ? {
                ...r,
                presupuesto_o_zona: data.presupuesto_o_zona ?? editingZonaText.trim(),
                notas: data.notas ?? editingNotaText.trim(),
              }
            : r
        )
      );
      setEditingNoteId(null);
    } catch {
      setStatusMsg({ type: 'err', text: 'Error de red guardando la nota comercial.' });
    } finally {
      setSavingNoteId(null);
    }
  };

  const handleExportCsv = () => {
    const header = [
      'ID',
      'Origen',
      'Jornada',
      'Nombre',
      'Contacto',
      'Interes',
      'Asistio',
      'Avisar_Proximo_Proyecto',
      'Que_Busca_Notas',
      'Fecha_Registro',
    ];
    const rows = filteredInscritos.map((r) => {
      const notaCombinada = [
        r.presupuesto_o_zona ? `[${r.presupuesto_o_zona}]` : '',
        r.notas || '',
      ]
        .filter(Boolean)
        .join(' ');
      return [
        r.id,
        getOrigenBadge(r.origen_contacto).label,
        r.fecha_texto,
        r.nombre,
        r.contacto,
        r.interes_superficie,
        r.asistio === 1 ? 'Sí' : 'No',
        r.avisar_proximo_proyecto === 1 ? 'Sí' : 'No',
        notaCombinada,
        r.created_at,
      ];
    });
    const csvLines = [header, ...rows].map((cols) => cols.map(escapeCsvCell).join(';')).join('\r\n');
    const bom = '\uFEFF';
    const blob = new Blob([bom + csvLines], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const suffix =
      activeFilter === 'vip'
        ? '_vip_proximo'
        : activeFilter === 'asistieron'
          ? '_asistieron'
          : '';
    a.download = `contactos_crm${suffix}_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  if (!activeCreds) {
    return (
      <div className="max-w-md mx-auto rounded-xl border border-zinc-200 bg-white p-6 shadow-xs space-y-4">
        <div className="flex items-center gap-3">
          <span className="w-10 h-10 rounded-full bg-emerald-50 text-[#2D6A4F] flex items-center justify-center shrink-0">
            <Lock className="w-5 h-5" aria-hidden="true" />
          </span>
          <div>
            <h3 className="font-display text-base font-bold text-zinc-900">
              Gestión de Huincha y Visitas a Terreno
            </h3>
            <p className="text-xs text-zinc-500">
              Valida la clave administrativa para gestionar jornadas e inscritos.
            </p>
          </div>
        </div>

        <form onSubmit={(e) => void handleAuth(e)} className="space-y-3">
          <input
            type="password"
            value={adminKeyInput}
            onChange={(e) => setAdminKeyInput(e.target.value)}
            placeholder="PARCELAS_ADMIN_KEY o ADMIN_PASSCODE"
            className="w-full px-3 py-2.5 rounded-lg border border-zinc-300 text-xs focus:outline-none focus:ring-2 focus:ring-[#2D6A4F]/40"
            required
          />
          {authError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
              {authError}
            </div>
          )}
          <button
            type="submit"
            disabled={authLoading}
            className="w-full py-2.5 rounded-lg bg-[#2D6A4F] hover:bg-[#1B4332] text-white text-xs font-bold disabled:opacity-60 cursor-pointer"
          >
            {authLoading ? 'Verificando clave...' : 'Ingresar al Panel de Visitas'}
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-lg font-bold text-zinc-900">
            Huincha Superior, Jornadas y Lista de Inscritos
          </h3>
          <p className="text-xs text-zinc-500">
            Los cambios se guardan directamente en Cloudflare D1 (tablas config_huincha,
            visitas_fechas y visitas_inscritos).
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadAdminData(activeCreds)}
            disabled={loadingData}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-semibold text-zinc-700 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingData ? 'animate-spin' : ''}`} />
            <span>Actualizar</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setAdminKey(null);
              if (authToken) setBearerDisabled(true);
              setInscritos([]);
              setFechas([]);
            }}
            className="px-3 py-2 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-semibold text-zinc-600 cursor-pointer"
          >
            Bloquear
          </button>
        </div>
      </div>

      {statusMsg && (
        <div
          className={`rounded-xl border px-4 py-3 text-xs flex items-center gap-2 ${
            statusMsg.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          {statusMsg.type === 'ok' && <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />}
          <span>{statusMsg.text}</span>
        </div>
      )}

      {/* 1. Configuración Huincha Superior */}
      <form
        onSubmit={(e) => void handleSaveHuincha(e)}
        className="rounded-xl border border-zinc-200 bg-white p-5 space-y-4 shadow-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Megaphone className="w-4 h-4 text-[#2D6A4F]" aria-hidden="true" />
            <h4 className="font-display text-sm font-bold text-zinc-900">Huincha Superior</h4>
          </div>
          <label className="inline-flex items-center gap-2 cursor-pointer text-xs font-semibold text-zinc-700">
            <input
              type="checkbox"
              checked={huinchaActivo}
              onChange={(e) => setHuinchaActivo(e.target.checked)}
              className="w-4 h-4 accent-[#2D6A4F]"
            />
            <span>{huinchaActivo ? 'Activa (visible en portada)' : 'Apagada (oculta)'}</span>
          </label>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
          <div className="md:col-span-2">
            <label className="block font-semibold text-zinc-700 mb-1">Texto de la huincha</label>
            <input
              type="text"
              value={huinchaTexto}
              onChange={(e) => setHuinchaTexto(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-zinc-300 text-xs focus:outline-none focus:ring-2 focus:ring-[#2D6A4F]/40"
              required
            />
          </div>
          <div>
            <label className="block font-semibold text-zinc-700 mb-1">Texto del botón (CTA)</label>
            <input
              type="text"
              value={huinchaCta}
              onChange={(e) => setHuinchaCta(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-zinc-300 text-xs focus:outline-none focus:ring-2 focus:ring-[#2D6A4F]/40"
              required
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={savingHuincha}
          className="px-4 py-2 rounded-lg bg-[#2D6A4F] hover:bg-[#1B4332] text-white text-xs font-bold disabled:opacity-60 cursor-pointer"
        >
          {savingHuincha ? 'Guardando...' : 'Guardar huincha superior'}
        </button>
      </form>

      {/* 2. Fechas de Visitas */}
      <div className="rounded-xl border border-zinc-200 bg-white p-5 space-y-4 shadow-xs">
        <div className="flex items-center gap-2">
          <CalendarPlus className="w-4 h-4 text-[#2D6A4F]" aria-hidden="true" />
          <h4 className="font-display text-sm font-bold text-zinc-900">Fechas de Visita a Terreno</h4>
        </div>

        <form
          onSubmit={(e) => void handleCreateFecha(e)}
          className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs items-end"
        >
          <div className="md:col-span-2">
            <label className="block font-semibold text-zinc-700 mb-1">Nueva jornada</label>
            <input
              type="text"
              value={nuevaFechaTexto}
              onChange={(e) => setNuevaFechaTexto(e.target.value)}
              placeholder="Ej. Sábado 18 de enero, 11:00 hrs"
              className="w-full px-3 py-2 rounded-lg border border-zinc-300 text-xs focus:outline-none focus:ring-2 focus:ring-[#2D6A4F]/40"
              required
            />
          </div>
          <div>
            <label className="block font-semibold text-zinc-700 mb-1">Cupos máximos</label>
            <input
              type="number"
              min={1}
              max={200}
              value={nuevaFechaCupos}
              onChange={(e) => setNuevaFechaCupos(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-zinc-300 text-xs focus:outline-none focus:ring-2 focus:ring-[#2D6A4F]/40"
              required
            />
          </div>
          <button
            type="submit"
            disabled={creatingFecha}
            className="py-2 px-4 rounded-lg bg-[#2D6A4F] hover:bg-[#1B4332] text-white text-xs font-bold disabled:opacity-60 cursor-pointer"
          >
            {creatingFecha ? 'Creando...' : '+ Crear fecha'}
          </button>
        </form>

        <div className="divide-y divide-zinc-200 border border-zinc-200 rounded-lg overflow-hidden">
          {fechas.length === 0 ? (
            <p className="p-4 text-xs text-zinc-500">Aún no hay jornadas creadas.</p>
          ) : (
            fechas.map((f) => (
              <div
                key={f.id}
                className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 bg-white text-xs"
              >
                <div>
                  <p className="font-semibold text-zinc-900">{f.fecha_texto}</p>
                  <p className="text-zinc-500">
                    Inscritos: <strong>{f.inscritos_count}</strong> / {f.cupos_max} (
                    {f.cupos_disponibles} disponibles)
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleToggleFecha(f)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                    f.activa === 1
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900 hover:bg-emerald-100'
                      : 'bg-zinc-100 border-zinc-300 text-zinc-700 hover:bg-zinc-200'
                  }`}
                >
                  {f.activa === 1 ? (
                    <>
                      <PauseCircle className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Activa · Pausar</span>
                    </>
                  ) : (
                    <>
                      <PlayCircle className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Pausada · Activar</span>
                    </>
                  )}
                </button>
              </div>
            ))
          )}
        </div>
      </div>

      {/* 3. Base de Contactos Centralizada (CRM) + Export CSV UTF-8 BOM */}
      <div className="rounded-xl border border-zinc-200 bg-white overflow-hidden shadow-xs">
        <div className="px-5 py-4 border-b border-zinc-200 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-[#2D6A4F]" aria-hidden="true" />
              <h4 className="font-display text-sm font-bold text-zinc-900">
                Base de Contactos CRM ({inscritos.length})
              </h4>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setShowManualForm((prev) => !prev)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#2D6A4F] hover:bg-[#1B4332] text-white text-xs font-bold cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{showManualForm ? 'Cerrar formulario' : '+ Nuevo Contacto Manual'}</span>
              </button>
              <button
                type="button"
                onClick={handleExportCsv}
                disabled={filteredInscritos.length === 0}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 disabled:opacity-45 text-white text-xs font-semibold cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Exportar CSV ({filteredInscritos.length})</span>
              </button>
            </div>
          </div>

          {/* Formulario rápido + Nuevo Contacto Manual */}
          {showManualForm && (
            <form
              onSubmit={(e) => void handleCreateManual(e)}
              className="rounded-lg border border-emerald-200 bg-emerald-50/40 p-4 space-y-3 text-xs"
            >
              <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                <div>
                  <label className="block font-semibold text-zinc-700 mb-1">Nombre *</label>
                  <input
                    type="text"
                    value={manualNombre}
                    onChange={(e) => setManualNombre(e.target.value)}
                    placeholder="Nombre y apellido"
                    className="w-full px-3 py-2 rounded-lg border border-zinc-300 bg-white text-xs focus:outline-none focus:ring-2 focus:ring-[#2D6A4F]/40"
                    required
                  />
                </div>
                <div>
                  <label className="block font-semibold text-zinc-700 mb-1">WhatsApp / Correo *</label>
                  <input
                    type="text"
                    value={manualContacto}
                    onChange={(e) => setManualContacto(e.target.value)}
                    placeholder="+56 9 ... o correo"
                    className="w-full px-3 py-2 rounded-lg border border-zinc-300 bg-white text-xs focus:outline-none focus:ring-2 focus:ring-[#2D6A4F]/40"
                    required
                  />
                </div>
                <div>
                  <label className="block font-semibold text-zinc-700 mb-1">Origen</label>
                  <select
                    value={manualOrigen}
                    onChange={(e) => setManualOrigen(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-zinc-300 bg-white text-xs focus:outline-none focus:ring-2 focus:ring-[#2D6A4F]/40"
                  >
                    <option value="WHATSAPP">WhatsApp</option>
                    <option value="TERRENO">Terreno</option>
                    <option value="LLAMADA">Llamada</option>
                    <option value="REFERIDO">Referido</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-zinc-700 mb-1">Superficie de interés</label>
                  <select
                    value={manualInteres}
                    onChange={(e) => setManualInteres(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-zinc-300 bg-white text-xs focus:outline-none focus:ring-2 focus:ring-[#2D6A4F]/40"
                  >
                    <option value="5.000 m²">5.000 m²</option>
                    <option value="1 Hectárea">1 Hectárea</option>
                    <option value="Ambas">Ambas</option>
                    <option value="Otro">Otro</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-zinc-700 mb-1">
                    Presupuesto / Zona (opcional)
                  </label>
                  <input
                    type="text"
                    value={manualZona}
                    onChange={(e) => setManualZona(e.target.value)}
                    placeholder="Ej. Hasta 1.500 UF · Pichilemu / Pañul"
                    className="w-full px-3 py-2 rounded-lg border border-zinc-300 bg-white text-xs focus:outline-none focus:ring-2 focus:ring-[#2D6A4F]/40"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block font-semibold text-zinc-700 mb-1">
                    Nota / Qué busca
                  </label>
                  <input
                    type="text"
                    value={manualNotas}
                    onChange={(e) => setManualNotas(e.target.value)}
                    placeholder="Ej. Busca vista despejada o bosque para segunda vivienda, avisar lanzamiento."
                    className="w-full px-3 py-2 rounded-lg border border-zinc-300 bg-white text-xs focus:outline-none focus:ring-2 focus:ring-[#2D6A4F]/40"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <label className="inline-flex items-center gap-2 cursor-pointer font-semibold text-zinc-800">
                  <input
                    type="checkbox"
                    checked={manualAvisar}
                    onChange={(e) => setManualAvisar(e.target.checked)}
                    className="w-4 h-4 accent-amber-500 cursor-pointer"
                  />
                  <span>Avisar próximo proyecto</span>
                </label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowManualForm(false)}
                    className="px-3 py-2 rounded-lg border border-zinc-300 bg-white hover:bg-zinc-50 text-zinc-700 font-semibold cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={savingManual}
                    className="px-4 py-2 rounded-lg bg-[#2D6A4F] hover:bg-[#1B4332] disabled:opacity-60 text-white font-bold cursor-pointer"
                  >
                    {savingManual ? 'Guardando...' : 'Guardar contacto'}
                  </button>
                </div>
              </div>
            </form>
          )}

          {/* Filtros rápidos CRM */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => setActiveFilter('todos')}
              className={`px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                activeFilter === 'todos'
                  ? 'bg-zinc-900 border-zinc-900 text-white'
                  : 'bg-white border-zinc-200 text-zinc-700 hover:bg-zinc-50'
              }`}
            >
              Todos ({inscritos.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveFilter('asistieron')}
              className={`px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                activeFilter === 'asistieron'
                  ? 'bg-[#2D6A4F] border-[#2D6A4F] text-white'
                  : 'bg-white border-zinc-200 text-zinc-700 hover:bg-zinc-50'
              }`}
            >
              Asistieron a Terreno ({countAsistieron})
            </button>
            <button
              type="button"
              onClick={() => setActiveFilter('vip')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                activeFilter === 'vip'
                  ? 'bg-amber-400 border-amber-500 text-stone-950 font-bold'
                  : 'bg-white border-zinc-200 text-zinc-700 hover:bg-amber-50'
              }`}
            >
              <Star className="w-3.5 h-3.5" aria-hidden="true" />
              <span>VIP Próximo Proyecto ({countVip})</span>
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-zinc-50 border-b border-zinc-200 text-zinc-600 uppercase text-[10px] tracking-wider">
              <tr>
                <th className="px-3 py-3">Asistió</th>
                <th className="px-3 py-3">Origen</th>
                <th className="px-3 py-3">Jornada</th>
                <th className="px-3 py-3">Nombre</th>
                <th className="px-3 py-3">Contacto</th>
                <th className="px-3 py-3">Interés</th>
                <th className="px-3 py-3">Próximo Proyecto</th>
                <th className="px-3 py-3 min-w-[210px]">Nota / Qué busca</th>
                <th className="px-3 py-3">Registro</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200">
              {filteredInscritos.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-6 text-center text-zinc-500">
                    {inscritos.length === 0
                      ? 'Todavía no hay contactos ni personas inscritas en jornadas de visita.'
                      : 'No hay contactos que coincidan con este filtro.'}
                  </td>
                </tr>
              ) : (
                filteredInscritos.map((r) => {
                  const badge = getOrigenBadge(r.origen_contacto);
                  const isVip = r.avisar_proximo_proyecto === 1;
                  const isEditing = editingNoteId === r.id;
                  return (
                    <tr key={r.id} className="hover:bg-zinc-50/70 align-top">
                      <td className="px-3 py-3">
                        <input
                          type="checkbox"
                          checked={r.asistio === 1}
                          onChange={() => void handleToggleAsistencia(r)}
                          aria-label={`Marcar asistencia de ${r.nombre}`}
                          className="w-4 h-4 accent-[#2D6A4F] cursor-pointer"
                        />
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[11px] font-semibold ${badge.className}`}
                        >
                          {badge.label}
                        </span>
                      </td>
                      <td className="px-3 py-3 font-medium text-zinc-800">{r.fecha_texto}</td>
                      <td className="px-3 py-3 font-semibold text-zinc-900">{r.nombre}</td>
                      <td className="px-3 py-3 text-zinc-700 whitespace-nowrap">{r.contacto}</td>
                      <td className="px-3 py-3 text-zinc-700 whitespace-nowrap">
                        {r.interes_superficie}
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => void handleToggleProximoProyecto(r)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border text-[11px] cursor-pointer transition-colors ${
                            isVip
                              ? 'bg-amber-400 border-amber-500 text-stone-950 font-bold hover:bg-amber-300'
                              : 'bg-white border-zinc-200 text-zinc-600 font-medium hover:bg-amber-50'
                          }`}
                        >
                          <Star
                            className={`w-3 h-3 ${isVip ? 'fill-stone-950' : ''}`}
                            aria-hidden="true"
                          />
                          <span>{isVip ? 'Sí · Avisar' : 'Próximo Proyecto'}</span>
                        </button>
                      </td>
                      <td className="px-3 py-3">
                        {isEditing ? (
                          <div className="space-y-1.5 min-w-[200px]">
                            <input
                              type="text"
                              value={editingZonaText}
                              onChange={(e) => setEditingZonaText(e.target.value)}
                              placeholder="Presupuesto / zona"
                              className="w-full px-2 py-1 rounded border border-zinc-300 text-[11px] focus:outline-none focus:ring-1 focus:ring-[#2D6A4F]"
                            />
                            <input
                              type="text"
                              value={editingNotaText}
                              onChange={(e) => setEditingNotaText(e.target.value)}
                              placeholder="Nota comercial / qué busca"
                              className="w-full px-2 py-1 rounded border border-zinc-300 text-[11px] focus:outline-none focus:ring-1 focus:ring-[#2D6A4F]"
                            />
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => void handleSaveNote(r)}
                                disabled={savingNoteId === r.id}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#2D6A4F] hover:bg-[#1B4332] text-white text-[11px] font-semibold cursor-pointer disabled:opacity-60"
                              >
                                <Check className="w-3 h-3" aria-hidden="true" />
                                <span>Guardar</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingNoteId(null)}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded border border-zinc-300 bg-white hover:bg-zinc-50 text-zinc-600 text-[11px] cursor-pointer"
                              >
                                <X className="w-3 h-3" aria-hidden="true" />
                                <span>Cancelar</span>
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex items-start justify-between gap-2">
                            <div className="space-y-0.5">
                              {r.presupuesto_o_zona && (
                                <p className="text-[11px] font-semibold text-zinc-800">
                                  {r.presupuesto_o_zona}
                                </p>
                              )}
                              <p className="text-[11px] text-zinc-600">
                                {r.notas || (
                                  <span className="italic text-zinc-400">Sin nota comercial</span>
                                )}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleStartEditNote(r)}
                              title="Editar nota comercial"
                              aria-label={`Editar nota de ${r.nombre}`}
                              className="p-1 rounded border border-zinc-200 bg-white hover:bg-zinc-100 text-zinc-600 shrink-0 cursor-pointer"
                            >
                              <Pencil className="w-3 h-3" aria-hidden="true" />
                            </button>
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-3 text-zinc-500 whitespace-nowrap">{r.created_at}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
