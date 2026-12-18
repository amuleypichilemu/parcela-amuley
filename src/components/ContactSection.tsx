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
  const [nombre, setNombre] = useState('');
  const [email, setEmail] = useState('');
  const [telefono, setTelefono] = useState('');
  const [numeroLote, setNumeroLote] = useState(preselectedLote ?? '1');
  const [mensaje, setMensaje] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  const contactoConfig = config?.contenido_web?.contacto;
  const titulo = contactoConfig?.titulo || 'Agenda una visita o solicita carpeta legal';
  const descripcion =
    contactoConfig?.descripcion ||
    'Coordinamos recorridos presenciales por los deslindes de cada lote y enviamos plano de subdivisión aprobado por el SAG, certificados de dominio y factibilidad de agua.';
  const emailVal = contactoConfig?.email || 'amuleypichilemu@gmail.com';

  useEffect(() => {
    if (preselectedLote) {
      setNumeroLote(preselectedLote);
    }
  }, [preselectedLote]);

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
    <section id="visita" className="py-14 lg:py-20 bg-white">
      <div className="max-w-7xl mx-auto px-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-start">
          <div className="lg:col-span-5 space-y-4">
            <p className="text-xs font-medium text-zinc-500">
              Visitas guiadas en terreno · Pichilemu
            </p>
            <h2 className="font-display text-2xl lg:text-3xl font-bold tracking-tight text-zinc-900 text-balance">
              {titulo}
            </h2>
            <p className="text-base text-zinc-600 leading-relaxed">{descripcion}</p>

            <div className="pt-4 space-y-2 text-sm text-zinc-700">
              <p>
                Correo directo:{' '}
                <a
                  href={`mailto:${emailVal}`}
                  className="font-medium text-zinc-900 underline underline-offset-4"
                >
                  {emailVal}
                </a>
              </p>
              <p className="text-zinc-500">
                Atención de lunes a domingo previa coordinación horaria.
              </p>
            </div>
          </div>

          <div className="lg:col-span-7">
            {submitted ? (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-8 space-y-3">
                <div className="inline-flex items-center gap-2 text-emerald-900 font-display font-semibold text-lg">
                  <CheckCircle2 className="w-5 h-5 text-emerald-700" aria-hidden="true" />
                  <span>Solicitud registrada correctamente</span>
                </div>
                <p className="text-sm text-zinc-700 leading-relaxed">
                  Hemos recibido tu interés por el Lote {numeroLote}. Te contactaremos a la
                  brevedad con la carpeta técnica y horarios disponibles para visitar terreno.
                </p>
                <button
                  type="button"
                  onClick={() => setSubmitted(false)}
                  className="mt-2 text-xs font-medium text-emerald-900 underline underline-offset-4 cursor-pointer"
                >
                  Enviar otra consulta
                </button>
              </div>
            ) : (
              <form
                onSubmit={handleSubmit}
                className="rounded-xl border border-zinc-200 bg-[#FAFAF9] p-6 lg:p-7 space-y-4"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="visita-nombre"
                      className="block text-xs font-medium text-zinc-700 mb-1.5"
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
                      className="w-full px-3.5 py-2.5 text-sm bg-white border border-zinc-300 rounded-lg text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-emerald-800/30 focus:border-emerald-800"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="visita-telefono"
                      className="block text-xs font-medium text-zinc-700 mb-1.5"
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
                      className="w-full px-3.5 py-2.5 text-sm bg-white border border-zinc-300 rounded-lg text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-emerald-800/30 focus:border-emerald-800"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="visita-email"
                      className="block text-xs font-medium text-zinc-700 mb-1.5"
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
                      className="w-full px-3.5 py-2.5 text-sm bg-white border border-zinc-300 rounded-lg text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-emerald-800/30 focus:border-emerald-800"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="visita-lote"
                      className="block text-xs font-medium text-zinc-700 mb-1.5"
                    >
                      Parcela de interés
                    </label>
                    <select
                      id="visita-lote"
                      value={numeroLote}
                      onChange={(e) => setNumeroLote(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm bg-white border border-zinc-300 rounded-lg text-zinc-900 focus:outline-none focus:ring-2 focus:ring-emerald-800/30 focus:border-emerald-800"
                    >
                      {lotes.map((l) => (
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
                    className="block text-xs font-medium text-zinc-700 mb-1.5"
                  >
                    Comentarios o fecha estimada de visita
                  </label>
                  <textarea
                    id="visita-mensaje"
                    rows={3}
                    value={mensaje}
                    onChange={(e) => setMensaje(e.target.value)}
                    placeholder="Indícanos si prefieres visita presencial en terreno o envío de antecedentes legales..."
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-zinc-300 rounded-lg text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-emerald-800/30 focus:border-emerald-800"
                  />
                </div>

                {error && <p className="text-xs font-medium text-red-700">{error}</p>}

                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#14532D] hover:bg-[#166534] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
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
