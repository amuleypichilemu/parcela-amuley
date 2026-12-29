import { useCallback, useEffect, useState } from 'react';
import { CalendarDays, CheckCircle2, MapPin, Users, X } from 'lucide-react';

export interface HuinchaConfig {
  id: number;
  activo: number;
  texto: string;
  cta_texto: string;
  updated_at?: string;
}

export interface VisitaFechaItem {
  id: number;
  fecha_texto: string;
  cupos_max: number;
  activa: number;
  inscritos_count: number;
  cupos_disponibles: number;
  created_at?: string;
}

const DEFAULT_HUINCHA: HuinchaConfig = {
  id: 1,
  activo: 0,
  texto: 'Próxima Jornada de Visitas a Terreno en Alto Ramírez — Cupos limitados',
  cta_texto: 'Agendar visita',
};

export function useVisitasPublicas() {
  const [huincha, setHuincha] = useState<HuinchaConfig>(DEFAULT_HUINCHA);
  const [fechas, setFechas] = useState<VisitaFechaItem[]>([]);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    try {
      const res = await fetch('/api/visitas', { cache: 'no-store' });
      if (!res.ok) return;
      const data = (await res.json()) as {
        huincha?: HuinchaConfig;
        fechas?: VisitaFechaItem[];
      };
      if (data.huincha) {
        setHuincha({
          id: 1,
          activo: Number(data.huincha.activo) === 1 ? 1 : 0,
          texto: String(data.huincha.texto || DEFAULT_HUINCHA.texto),
          cta_texto: String(data.huincha.cta_texto || DEFAULT_HUINCHA.cta_texto),
          updated_at: data.huincha.updated_at,
        });
      }
      if (Array.isArray(data.fechas)) {
        setFechas(data.fechas);
      }
    } catch {
      // Silencioso si no hay conexión o backend D1 en entorno local
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { huincha, fechas, loading, reload };
}

interface HuinchaSuperiorProps {
  huincha: HuinchaConfig;
  brandColor?: string;
  onOpenModal: () => void;
}

export function HuinchaSuperior({
  huincha,
  onOpenModal,
}: HuinchaSuperiorProps) {
  if (Number(huincha.activo) !== 1) return null;

  return (
    <div
      className="w-full px-4 py-2 text-xs sm:text-[13px] border-b border-black/15 transition-colors"
      style={{
        backgroundColor: 'var(--huincha-bg, #2D6A4F)',
        color: 'var(--huincha-text, #FFFFFF)',
      }}
    >
      <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 text-center">
        <span className="inline-flex items-center gap-1.5 font-medium">
          <CalendarDays
            className="w-3.5 h-3.5 shrink-0"
            style={{ color: 'var(--huincha-btn-bg, #FBBF24)' }}
            aria-hidden="true"
          />
          <span>{huincha.texto}</span>
        </span>
        <button
          type="button"
          onClick={onOpenModal}
          style={{
            backgroundColor: 'var(--huincha-btn-bg, #FBBF24)',
            color: 'var(--huincha-btn-text, #18181B)',
          }}
          className="px-3.5 py-1 rounded-full hover:opacity-90 font-bold text-[11px] sm:text-xs shadow-xs transition-opacity cursor-pointer whitespace-nowrap"
        >
          {huincha.cta_texto || 'Agendar visita'}
        </button>
      </div>
    </div>
  );
}

export interface HuinchaYVisitasProps {
  fechas: VisitaFechaItem[];
  modalOpen: boolean;
  brandColor?: string;
  onOpenModal: () => void;
  onCloseModal: () => void;
  onRegistered: () => Promise<void> | void;
}

const INTERES_OPTIONS = ['5.000 m²', '1 Hectárea', 'Ambas'] as const;

export function HuinchaYVisitas({
  fechas,
  modalOpen,
  brandColor = '#2D6A4F',
  onOpenModal,
  onCloseModal,
  onRegistered,
}: HuinchaYVisitasProps) {
  const safeColor = /^#[0-9A-Fa-f]{6}$/.test(brandColor) ? brandColor : '#2D6A4F';
  const [selectedFechaId, setSelectedFechaId] = useState<string>('');
  const [nombre, setNombre] = useState('');
  const [contacto, setContacto] = useState('');
  const [interes, setInteres] = useState<(typeof INTERES_OPTIONS)[number]>('5.000 m²');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (modalOpen) {
      const firstAvailable = fechas.find((f) => f.cupos_disponibles > 0) ?? fechas[0];
      setSelectedFechaId(firstAvailable ? String(firstAvailable.id) : '');
      setError(null);
      setSuccessMsg(null);
    }
  }, [modalOpen, fechas]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    if (!selectedFechaId) {
      setError('Selecciona una jornada disponible.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/visitas', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'inscribir',
          fecha_id: Number(selectedFechaId),
          nombre: nombre.trim(),
          contacto: contacto.trim(),
          interes_superficie: interes,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        fecha_texto?: string;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setError(data.error || 'No se pudo completar tu inscripción.');
        return;
      }

      setSuccessMsg(
        `Tu cupo quedó confirmado para "${data.fecha_texto || 'la jornada seleccionada'}". Te contactaremos con las coordenadas y detalles.`
      );
      setNombre('');
      setContacto('');
      await onRegistered();
    } catch {
      setError('Error de conexión. Intenta nuevamente en unos segundos.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      {/* Botón flotante simétrico en esquina inferior izquierda (solo si hay fechas activas) */}
      {fechas.length > 0 && (
        <button
          type="button"
          onClick={onOpenModal}
          style={{
            backgroundColor: 'var(--visitas-btn-bg, #FFFFFF)',
            color: 'var(--visitas-btn-text, #2D6A4F)',
            borderColor: 'color-mix(in srgb, var(--visitas-btn-text, #2D6A4F) 28%, transparent)',
          }}
          className="fixed left-4 bottom-[84px] md:bottom-[20px] z-40 inline-flex items-center gap-2 px-4 py-3 rounded-full border shadow-xl hover:opacity-95 active:scale-[0.98] text-xs sm:text-sm font-bold transition-all cursor-pointer"
        >
          <CalendarDays
            className="w-4 h-4 shrink-0"
            style={{ color: 'var(--visitas-btn-text, #2D6A4F)' }}
            aria-hidden="true"
          />
          <span>Visitas a Terreno</span>
        </button>
      )}

      {/* Modal limpio de inscripción */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="visitas-modal-title"
          className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs"
          onClick={onCloseModal}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white border border-stone-200 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div
              style={{ backgroundColor: `var(--brand-primary, ${safeColor})` }}
              className="px-5 py-4 text-white flex items-start justify-between gap-3"
            >
              <div>
                <p className="text-[11px] uppercase tracking-wider font-semibold text-white/80 flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Alto Ramírez · Pichilemu</span>
                </p>
                <h2 id="visitas-modal-title" className="font-display text-lg font-bold mt-0.5">
                  Agendar Visita a Terreno
                </h2>
              </div>
              <button
                type="button"
                onClick={onCloseModal}
                aria-label="Cerrar modal de visitas"
                className="p-1 rounded-lg text-white/90 hover:bg-white/15 cursor-pointer"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              {fechas.length === 0 ? (
                <div className="text-center py-6 space-y-3">
                  <CalendarDays className="w-9 h-9 text-stone-300 mx-auto" aria-hidden="true" />
                  <p className="text-sm font-semibold text-stone-800">
                    No hay jornadas grupales abiertas por ahora
                  </p>
                  <p className="text-xs text-stone-500 leading-relaxed">
                    Déjanos tus datos en la sección de Contacto o escríbenos por el chat para
                    coordinar una visita privada a Alto Ramírez.
                  </p>
                  <button
                    type="button"
                    onClick={onCloseModal}
                    className="px-4 py-2 rounded-lg bg-stone-900 text-white text-xs font-semibold cursor-pointer"
                  >
                    Entendido
                  </button>
                </div>
              ) : successMsg ? (
                <div className="text-center py-4 space-y-3">
                  <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto" aria-hidden="true" />
                  <h3 className="font-display text-base font-bold text-stone-900">
                    Inscripción registrada
                  </h3>
                  <p className="text-xs text-stone-600 leading-relaxed">{successMsg}</p>
                  <button
                    type="button"
                    onClick={onCloseModal}
                    style={{ backgroundColor: `var(--brand-primary, ${safeColor})` }}
                    className="px-5 py-2.5 rounded-lg text-white text-xs font-bold hover:opacity-95 cursor-pointer"
                  >
                    Volver al plano
                  </button>
                </div>
              ) : (
                <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3.5 text-xs">
                  <div>
                    <label
                      htmlFor="visita-jornada"
                      className="block font-semibold text-stone-700 mb-1"
                    >
                      Jornada disponible
                    </label>
                    <select
                      id="visita-jornada"
                      value={selectedFechaId}
                      onChange={(e) => setSelectedFechaId(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-lg border border-stone-300 bg-white text-stone-900 text-xs focus:outline-none focus:ring-2 focus:ring-[#2D6A4F]/40"
                      required
                    >
                      {fechas.map((f) => (
                        <option
                          key={f.id}
                          value={String(f.id)}
                          disabled={f.cupos_disponibles <= 0}
                        >
                          {f.fecha_texto} —{' '}
                          {f.cupos_disponibles > 0
                            ? `${f.cupos_disponibles} cupos disp.`
                            : 'Cupos agotados'}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="visita-nombre"
                      className="block font-semibold text-stone-700 mb-1"
                    >
                      Nombre completo
                    </label>
                    <input
                      id="visita-nombre"
                      type="text"
                      value={nombre}
                      onChange={(e) => setNombre(e.target.value)}
                      placeholder="Ej. Carolina Muñoz"
                      className="w-full px-3 py-2.5 rounded-lg border border-stone-300 bg-white text-stone-900 text-xs focus:outline-none focus:ring-2 focus:ring-[#2D6A4F]/40"
                      required
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="visita-contacto"
                      className="block font-semibold text-stone-700 mb-1"
                    >
                      WhatsApp o Correo
                    </label>
                    <input
                      id="visita-contacto"
                      type="text"
                      value={contacto}
                      onChange={(e) => setContacto(e.target.value)}
                      placeholder="+56 9 1234 5678 o correo@ejemplo.cl"
                      className="w-full px-3 py-2.5 rounded-lg border border-stone-300 bg-white text-stone-900 text-xs focus:outline-none focus:ring-2 focus:ring-[#2D6A4F]/40"
                      required
                    />
                  </div>

                  <div>
                    <span className="block font-semibold text-stone-700 mb-1.5">
                      Superficie de interés
                    </span>
                    <div className="grid grid-cols-3 gap-2">
                      {INTERES_OPTIONS.map((opt) => {
                        const active = interes === opt;
                        return (
                          <button
                            key={opt}
                            type="button"
                            onClick={() => setInteres(opt)}
                            className={`px-2 py-2 rounded-lg border text-[11px] font-semibold transition-colors cursor-pointer ${
                              active
                                ? 'bg-emerald-50 border-[#2D6A4F] text-[#1B4332]'
                                : 'bg-stone-50 border-stone-200 text-stone-600 hover:bg-white'
                            }`}
                          >
                            {opt}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {error && (
                    <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-rose-800">
                      {error}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={submitting}
                    style={{ backgroundColor: `var(--brand-primary, ${safeColor})` }}
                    className="w-full py-2.5 rounded-xl text-white font-bold text-sm hover:opacity-95 disabled:opacity-60 transition-opacity flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Users className="w-4 h-4" aria-hidden="true" />
                    <span>{submitting ? 'Confirmando cupo...' : 'Confirmar asistencia'}</span>
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
