import { useEffect, useState } from 'react';
import { CheckCircle2, ExternalLink, MessageCircle, X } from 'lucide-react';
import type { LoteRecord, ProjectConfig } from '../types/parcela';
import { formatCLP } from '../utils/formatters';
import { getStoredReferralEmail } from '../utils/referral';

interface WhatsAppLeadModalProps {
  open: boolean;
  lote: LoteRecord | null;
  config: ProjectConfig;
  onClose: () => void;
}

export function WhatsAppLeadModal({
  open,
  lote,
  config,
  onClose,
}: WhatsAppLeadModalProps) {
  const [nombre, setNombre] = useState('');
  const [telefono, setTelefono] = useState('');
  const [mensaje, setMensaje] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sentUrl, setSentUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !lote) return;
    setError(null);
    setSentUrl(null);
    setMensaje(
      lote.estado === 'Vendido'
        ? `Hola! Estoy viendo el plano de ${config.brand_name} y veo que la Parcela #${lote.numero_lote} figura como Vendida. ¿Tienen opciones similares disponibles?`
        : `Hola! Estoy viendo el plano de ${config.brand_name} y me interesa consultar por la Parcela #${lote.numero_lote} (${formatCLP(lote.precio_clp)}).`
    );
  }, [open, lote, config.brand_name]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open || !lote) return null;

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
          telefono,
          email: '',
          numero_lote: lote.numero_lote,
          mensaje,
          origen: 'whatsapp',
          accion_origen: 'WHATSAPP',
          vendedor_referido_email: getStoredReferralEmail(),
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'No se pudo registrar tu consulta.');
      }

      const fullWhatsAppText = `${mensaje}\n\nMi nombre es ${nombre.trim()} (${telefono.trim()}).`;
      const waUrl = `https://wa.me/${config.whatsapp_number}?text=${encodeURIComponent(
        fullWhatsAppText
      )}`;
      setSentUrl(waUrl);

      // Abrir WhatsApp Web / App sin usar window.open()
      const link = document.createElement('a');
      link.href = waUrl;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al enviar tus datos.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="wa-modal-title"
      className="fixed inset-0 z-[2100] bg-black/65 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="animate-spring-pop w-full max-w-md rounded-xl bg-white border border-zinc-200 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 bg-[#2D6A4F] text-white flex items-center justify-between gap-4">
          <div>
            <p className="text-xs text-white/80">
              Parcela #{lote.numero_lote} ·{' '}
              {lote.estado === 'Vendido' ? 'Vendido' : formatCLP(lote.precio_clp)}
            </p>
            <h3 id="wa-modal-title" className="font-display text-base font-bold">
              Consultar / Reservar por WhatsApp
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar modal"
            className="p-1.5 rounded-lg bg-white/15 hover:bg-white/25 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6">
          {sentUrl ? (
            <div className="space-y-4">
              <div className="inline-flex items-center gap-2 text-emerald-900 font-display font-semibold">
                <CheckCircle2 className="w-5 h-5 text-emerald-700" aria-hidden="true" />
                <span>Datos registrados correctamente</span>
              </div>
              <p className="text-sm text-zinc-600 leading-relaxed">
                Si WhatsApp no se abrió automáticamente en una pestaña nueva, haz clic en el botón
                de abajo para iniciar la conversación con el mensaje listo.
              </p>
              <a
                href={sentUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-semibold text-white bg-[#25D366] hover:bg-[#1ebe5d] rounded-lg transition-colors"
              >
                <MessageCircle className="w-4 h-4" aria-hidden="true" />
                <span>Abrir WhatsApp ahora</span>
                <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
              </a>
              <button
                type="button"
                onClick={onClose}
                className="w-full py-2 text-xs font-medium text-zinc-600 hover:text-zinc-900 cursor-pointer"
              >
                Volver al plano
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <p className="text-xs text-zinc-600 leading-relaxed">
                Déjanos tu nombre y WhatsApp para enviarte la ubicación exacta, ficha técnica y
                coordinar tu consulta directa.
              </p>

              <div>
                <label
                  htmlFor="wa-nombre"
                  className="block text-xs font-medium text-zinc-700 mb-1"
                >
                  Nombre
                </label>
                <input
                  id="wa-nombre"
                  type="text"
                  required
                  minLength={2}
                  value={nombre}
                  onChange={(e) => setNombre(e.target.value)}
                  placeholder="Ej. Matías Rojas"
                  className="w-full px-3.5 py-2 text-sm bg-white border border-zinc-300 rounded-lg text-zinc-900 focus:outline-none focus:ring-2 focus:ring-[#2D6A4F]/30 focus:border-[#2D6A4F]"
                />
              </div>

              <div>
                <label
                  htmlFor="wa-telefono"
                  className="block text-xs font-medium text-zinc-700 mb-1"
                >
                  Teléfono / WhatsApp
                </label>
                <input
                  id="wa-telefono"
                  type="tel"
                  required
                  minLength={7}
                  value={telefono}
                  onChange={(e) => setTelefono(e.target.value)}
                  placeholder="+56 9 8765 4321"
                  className="w-full px-3.5 py-2 text-sm bg-white border border-zinc-300 rounded-lg text-zinc-900 focus:outline-none focus:ring-2 focus:ring-[#2D6A4F]/30 focus:border-[#2D6A4F]"
                />
              </div>

              <div>
                <label
                  htmlFor="wa-mensaje"
                  className="block text-xs font-medium text-zinc-700 mb-1"
                >
                  Mensaje pre-llenado
                </label>
                <textarea
                  id="wa-mensaje"
                  rows={3}
                  value={mensaje}
                  onChange={(e) => setMensaje(e.target.value)}
                  className="w-full px-3.5 py-2 text-xs bg-[#F8F9FA] border border-zinc-300 rounded-lg text-zinc-800 focus:outline-none focus:ring-2 focus:ring-[#2D6A4F]/30 focus:border-[#2D6A4F]"
                />
              </div>

              {error && <p className="text-xs font-medium text-red-700">{error}</p>}

              <button
                type="submit"
                disabled={submitting}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-semibold text-white bg-[#25D366] hover:bg-[#1ebe5d] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
              >
                <MessageCircle className="w-4 h-4" aria-hidden="true" />
                <span>{submitting ? 'Conectando...' : 'Continuar a WhatsApp'}</span>
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
