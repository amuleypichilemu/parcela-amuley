import { useCallback, useState } from 'react';
import {
  CalendarPlus,
  CheckCircle2,
  Download,
  Lock,
  Megaphone,
  PauseCircle,
  PlayCircle,
  RefreshCw,
  Users,
} from 'lucide-react';
import type { HuinchaConfig, VisitaFechaItem } from './HuinchaYVisitas';

interface InscritoItem {
  id: number;
  fecha_id: number;
  fecha_texto: string;
  nombre: string;
  contacto: string;
  interes_superficie: string;
  asistio: number;
  notas: string;
  created_at: string;
}

function escapeCsvCell(raw: unknown): string {
  const s = String(raw ?? '');
  // Neutralizar fórmulas de Excel (=, +, -, @, tab, CR)
  const neutralized = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

export function AdminVisitasPanel() {
  const [adminKeyInput, setAdminKeyInput] = useState('');
  const [adminKey, setAdminKey] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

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

  // Inscritos state
  const [inscritos, setInscritos] = useState<InscritoItem[]>([]);

  const loadAdminData = useCallback(async (keyToUse: string) => {
    setLoadingData(true);
    try {
      const res = await fetch('/api/visitas?admin=1', {
        headers: { 'x-admin-key': keyToUse },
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
          setAdminKey(null);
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

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    const key = adminKeyInput.trim();
    if (!key) return;
    setAuthLoading(true);
    setAuthError(null);
    try {
      const res = await fetch('/api/asistente', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-key': key,
        },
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
      await loadAdminData(key);
    } catch {
      setAuthError('Error de conexión validando clave.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSaveHuincha = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminKey) return;
    setSavingHuincha(true);
    setStatusMsg(null);
    try {
      const res = await fetch('/api/visitas', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-key': adminKey,
        },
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
    if (!adminKey) return;
    setCreatingFecha(true);
    setStatusMsg(null);
    try {
      const res = await fetch('/api/visitas', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-key': adminKey,
        },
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
      await loadAdminData(adminKey);
    } catch {
      setStatusMsg({ type: 'err', text: 'Error de red creando fecha.' });
    } finally {
      setCreatingFecha(false);
    }
  };

  const handleToggleFecha = async (item: VisitaFechaItem) => {
    if (!adminKey) return;
    setStatusMsg(null);
    try {
      const nextActiva = item.activa === 1 ? 0 : 1;
      const res = await fetch('/api/visitas', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-key': adminKey,
        },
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
    if (!adminKey) return;
    const nextAsistio = item.asistio === 1 ? 0 : 1;
    setInscritos((prev) => prev.map((r) => (r.id === item.id ? { ...r, asistio: nextAsistio } : r)));
    try {
      const res = await fetch('/api/visitas', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-key': adminKey,
        },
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

  const handleExportCsv = () => {
    const header = [
      'ID',
      'Jornada',
      'Nombre',
      'Contacto',
      'Interés Superficie',
      'Asistió',
      'Notas',
      'Fecha Registro',
    ];
    const rows = inscritos.map((r) => [
      r.id,
      r.fecha_texto,
      r.nombre,
      r.contacto,
      r.interes_superficie,
      r.asistio === 1 ? 'Sí' : 'No',
      r.notas,
      r.created_at,
    ]);
    const csvLines = [header, ...rows].map((cols) => cols.map(escapeCsvCell).join(';')).join('\r\n');
    const bom = '\uFEFF';
    const blob = new Blob([bom + csvLines], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `visitas_inscritos_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  if (!adminKey) {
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
            onClick={() => void loadAdminData(adminKey)}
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

      {/* 3. Tabla de Inscritos + Export CSV UTF-8 BOM */}
      <div className="rounded-xl border border-zinc-200 bg-white overflow-hidden shadow-xs">
        <div className="px-5 py-4 border-b border-zinc-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-[#2D6A4F]" aria-hidden="true" />
            <h4 className="font-display text-sm font-bold text-zinc-900">
              Inscritos ({inscritos.length})
            </h4>
          </div>
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={inscritos.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 disabled:opacity-45 text-white text-xs font-semibold cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Descargar CSV (UTF-8)</span>
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-zinc-50 border-b border-zinc-200 text-zinc-600 uppercase text-[10px] tracking-wider">
              <tr>
                <th className="px-4 py-3">Asistió</th>
                <th className="px-4 py-3">Jornada</th>
                <th className="px-4 py-3">Nombre</th>
                <th className="px-4 py-3">Contacto</th>
                <th className="px-4 py-3">Interés</th>
                <th className="px-4 py-3">Registro</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200">
              {inscritos.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-center text-zinc-500">
                    Todavía no hay personas inscritas en jornadas de visita.
                  </td>
                </tr>
              ) : (
                inscritos.map((r) => (
                  <tr key={r.id} className="hover:bg-zinc-50/70">
                    <td className="px-4 py-3">
                      <input
                        type="checkbox"
                        checked={r.asistio === 1}
                        onChange={() => void handleToggleAsistencia(r)}
                        aria-label={`Marcar asistencia de ${r.nombre}`}
                        className="w-4 h-4 accent-[#2D6A4F] cursor-pointer"
                      />
                    </td>
                    <td className="px-4 py-3 font-medium text-zinc-800">{r.fecha_texto}</td>
                    <td className="px-4 py-3 font-semibold text-zinc-900">{r.nombre}</td>
                    <td className="px-4 py-3 text-zinc-700">{r.contacto}</td>
                    <td className="px-4 py-3 text-zinc-700">{r.interes_superficie}</td>
                    <td className="px-4 py-3 text-zinc-500 whitespace-nowrap">{r.created_at}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
