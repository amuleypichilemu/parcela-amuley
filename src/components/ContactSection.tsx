import { useEffect, useState } from 'react';
import { CheckCircle2, Send } from 'lucide-react';
import type { LoteRecord, ProjectConfig } from '../types/parcela';
import { getStoredReferralEmail } from '../utils/referral';

interface ContactSectionProps {
  lotes: LoteRecord[];
  preselectedLote: string | null;
  prefilledMessage?: { id: number; text: string } | null;
  config?: ProjectConfig;
}

export function ContactSection({ lotes, preselectedLote, prefilledMessage, config }: ContactSectionProps) {
  const selectableLotes = lotes.filter(
    (lote) => String(lote.estado || '').trim().toLowerCase() !== 'vendido'
  );
  const resolveSelectableLote = (candidate: string | null | undefined): string => {
    const clean = String(candidate || '').trim();
    if (clean === 'General') return 'General';
    if (clean && selectableLotes.some((l) => l.numero_lote === clean)) return clean;
    return selectableLotes[0]?.numero_lote ?? 'General';
  };

  const [nombre, setNombre] = useState('');
  const [email, setEmail] = useState('');
  const [telefono, setTelefono] = useState('');
  const [numeroLote, setNumeroLote] = useState(() => resolveSelectableLote(preselectedLote));
  const [mensaje, setMensaje] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  const contactoConfig = config?.contenido_web?.contacto;
  const titulo = contactoConfig?.titulo || 'Agenda una visita o solicita carpeta legal';
  const descripcion =
    contactoConfig?.descripcion ||
    'Coordinamos recorridos presenciales por los deslindes de cada lote y enviamos plano de subdivisión aprobado por el SAG, certificados de dominio y factibilidad de agua.';
  const emailVal =
    contactoConfig?.email ||
    config?.contact_email ||
    (config?.slug && config.slug !== 'amuley'
      ? `contacto@${config.slug}.cl`
      : 'amuleypichilemu@gmail.com');
  const locationParts = [
    config?.comuna?.trim(),
    config?.sector?.trim() ? `Sector ${config.sector.trim()}` : '',
    'Chile',
  ].filter(Boolean);
  const locationLabel = locationParts.length > 1 ? locationParts.join(' · ') : '';

  useEffect(() => {
    if (preselectedLote) {
      setNumeroLote(resolveSelectableLote(preselectedLote));
    } else if (
      numeroLote !== 'General' &&
      !selectableLotes.some((l) => l.numero_lote === numeroLote)
    ) {
      setNumeroLote(selectableLotes[0]?.numero_lote ?? 'General');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preselectedLote, lotes]);

  useEffect(() => {
    if (prefilledMessage?.text) {
      setMensaje(prefilledMessage.text);
      setSubmitted(false);
    }
  }, [prefilledMessage]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch('/api/leads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          proyecto_id: config?.id ?? 1,
          nombre,
          email,
          telefono,
          numero_lote: numeroLote,
          mensaje,
          origen: 'web',
          accion_origen: 'WEB',
          vendedor_referido_email: getStoredReferralEmail(),
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'No se pudo enviar la solicitud.');
      }
      setSubmitted(true);
      setNombre('');
      setEmail('');
      setTelefono('');
      setMensaje('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al enviar la solicitud.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section id="visita" className="scroll-mt-16 py-20 lg:py-24 bg-[#FAFAF9]">
      <div className="max-w-7xl mx-auto px-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-start">
          <div className="lg:col-span-5 space-y-4">
            <p className="text-[11px] uppercase tracking-wider font-medium text-stone-500">
              Visitas guiadas en terreno{locationLabel ? ` · ${locationLabel}` : ''}
            </p>
            <h2 className="font-display text-2xl lg:text-3xl font-bold tracking-tight text-stone-900 text-balance">
              {titulo}
            </h2>
            <p className="text-base text-stone-600 leading-relaxed">{descripcion}</p>

            <div className="pt-4 space-y-2 text-sm text-stone-700">
              <p>
                Correo directo:{' '}
                <a
                  href={`mailto:${emailVal}`}
                  className="font-medium text-stone-900 underline underline-offset-4"
                >
                  {emailVal}
                </a>
              </p>
              <p className="text-stone-500">
                Atención de lunes a domingo previa coordinación horaria.
              </p>
            </div>
          </div>

          <div className="lg:col-span-7">
            {submitted ? (
              <div
                className="rounded-2xl border border-black/10 p-8 space-y-3 shadow-[0_8px_30px_rgba(0,0,0,0.03)]"
                style={{
                  backgroundColor: 'var(--brand-surface, #FFFFFF)',
                  color: 'var(--brand-text, #18181B)',
                }}
              >
                <div className="inline-flex items-center gap-2 font-display font-semibold text-lg">
                  <CheckCircle2
                    className="w-5 h-5"
                    style={{ color: 'var(--brand-primary, #2D6A4F)' }}
                    aria-hidden="true"
                  />
                  <span>Solicitud registrada correctamente</span>
                </div>
                <p className="text-sm opacity-75 leading-relaxed">
                  Hemos recibido tu interés por el Lote {numeroLote}. Te contactaremos a la
                  brevedad con la carpeta técnica y horarios disponibles para visitar terreno.
                </p>
                <button
                  type="button"
                  onClick={() => setSubmitted(false)}
                  className="mt-2 text-xs font-semibold underline underline-offset-4 cursor-pointer"
                  style={{ color: 'var(--brand-primary, #2D6A4F)' }}
                >
                  Enviar otra consulta
                </button>
              </div>
            ) : (
              <form
                onSubmit={handleSubmit}
                className="rounded-2xl border border-black/10 p-7 lg:p-8 space-y-5 shadow-[0_8px_30px_rgba(0,0,0,0.03)]"
                style={{
                  backgroundColor: 'var(--brand-surface, #FFFFFF)',
                  color: 'var(--brand-text, #18181B)',
                }}
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="visita-nombre"
                      className="block text-[11px] uppercase tracking-wider font-medium text-stone-500 mb-1.5"
                    >
                      Nombre completo
                    </label>
                    <input
                      id="visita-nombre"
                      type="text"
                      required
                      value={nombre}
                      onChange={(e) => setNombre(e.target.value)}
                      placeholder="Ej. Camila Fuentes"
                      className="w-full px-3.5 py-2.5 text-sm bg-stone-50/70 border border-stone-200/80 rounded-xl text-stone-900 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-[#2D6A4F]/25 focus:border-[#2D6A4F]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="visita-telefono"
                      className="block text-[11px] uppercase tracking-wider font-medium text-stone-500 mb-1.5"
                    >
                      Teléfono o WhatsApp
                    </label>
                    <input
                      id="visita-telefono"
                      type="tel"
                      required
                      value={telefono}
                      onChange={(e) => setTelefono(e.target.value)}
                      placeholder="+56 9 8765 4321"
                      className="w-full px-3.5 py-2.5 text-sm bg-stone-50/70 border border-stone-200/80 rounded-xl text-stone-900 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-[#2D6A4F]/25 focus:border-[#2D6A4F]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="visita-email"
                      className="block text-[11px] uppercase tracking-wider font-medium text-stone-500 mb-1.5"
                    >
                      Correo electrónico
                    </label>
                    <input
                      id="visita-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="nombre@correo.cl"
                      className="w-full px-3.5 py-2.5 text-sm bg-stone-50/70 border border-stone-200/80 rounded-xl text-stone-900 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-[#2D6A4F]/25 focus:border-[#2D6A4F]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="visita-lote"
                      className="block text-[11px] uppercase tracking-wider font-medium text-stone-500 mb-1.5"
                    >
                      Parcela de interés
                    </label>
                    <select
                      id="visita-lote"
                      value={numeroLote}
                      onChange={(e) => setNumeroLote(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm bg-stone-50/70 border border-stone-200/80 rounded-xl text-stone-900 focus:outline-none focus:ring-2 focus:ring-[#2D6A4F]/25 focus:border-[#2D6A4F]"
                    >
                      {selectableLotes.map((l) => (
                        <option key={l.numero_lote} value={l.numero_lote}>
                          Lote {l.numero_lote} · {l.estado}
                        </option>
                      ))}
                      <option value="General">Consulta general del proyecto</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="visita-mensaje"
                    className="block text-[11px] uppercase tracking-wider font-medium text-stone-500 mb-1.5"
                  >
                    Comentarios o fecha estimada de visita
                  </label>
                  <textarea
                    id="visita-mensaje"
                    rows={3}
                    value={mensaje}
                    onChange={(e) => setMensaje(e.target.value)}
                    placeholder="Indícanos si prefieres visita presencial en terreno o envío de antecedentes legales..."
                    className="w-full px-3.5 py-2.5 text-sm bg-stone-50/70 border border-stone-200/80 rounded-xl text-stone-900 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-[#2D6A4F]/25 focus:border-[#2D6A4F]"
                  />
                </div>

                {error && <p className="text-xs font-medium text-red-700">{error}</p>}

                <button
                  type="submit"
                  disabled={submitting}
                  style={{
                    backgroundColor: 'var(--brand-primary, #2D6A4F)',
                    color: 'var(--brand-btn-text, #FFFFFF)',
                  }}
                  className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold disabled:opacity-60 rounded-xl transition-opacity hover:opacity-90 cursor-pointer shadow-xs"
                >
                  <Send className="w-4 h-4" aria-hidden="true" />
                  <span>{submitting ? 'Enviando solicitud...' : 'Solicitar Visita y Ficha'}</span>
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
