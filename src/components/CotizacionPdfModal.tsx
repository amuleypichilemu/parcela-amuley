import { useEffect, useState } from 'react';
import { CheckCircle2, FileText, Loader2, X } from 'lucide-react';
import type { LoteRecord, ParcelaFeature, ProjectConfig } from '../types/parcela';
import { formatCLP, formatUF } from '../utils/formatters';
import { descargarCotizacionFormalPDF } from '../utils/herramientas';
import { getStoredReferralEmail } from '../utils/referral';

interface CotizacionPdfModalProps {
  open: boolean;
  lote: LoteRecord | null;
  feature: ParcelaFeature | undefined;
  config: ProjectConfig;
  ufRate: number;
  dolarRate: number;
  onClose: () => void;
}

export function CotizacionPdfModal({
  open,
  lote,
  feature,
  config,
  ufRate,
  dolarRate,
  onClose,
}: CotizacionPdfModalProps) {
  const [nombre, setNombre] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [downloaded, setDownloaded] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setDownloaded(false);
  }, [open, lote?.numero_lote]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open || !lote) return null;

  const activeUf = ufRate > 0 ? ufRate : 38500;
  const effectiveClp =
    lote.precio_modo_master === 'clp'
      ? Math.round(lote.precio_clp)
      : Math.round(lote.precio_uf * activeUf);

  const expirationDate = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toLocaleDateString(
    'es-CL',
    { day: '2-digit', month: '2-digit', year: 'numeric' }
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    const vendedorReferido = getStoredReferralEmail();

    try {
      const res = await fetch('/api/leads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          proyecto_id: config?.id ?? 1,
          nombre: nombre.trim(),
          telefono: whatsapp.trim(),
          email: '',
          numero_lote: lote.numero_lote,
          mensaje: `Descargó Cotización Formal PDF para Parcela #${lote.numero_lote} (${formatUF(
            lote.precio_uf
          )} / ${formatCLP(effectiveClp)}). Precio contado vigente hasta ${expirationDate}.`,
          origen: 'cotizacion_pdf',
          accion_origen: 'COTIZACION_PDF',
          vendedor_referido_email: vendedorReferido,
        }),
      });

      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'No se pudo registrar la cotización.');
      }

      await descargarCotizacionFormalPDF({
        lote,
        feature,
        config,
        clienteNombre: nombre.trim(),
        clienteWhatsapp: whatsapp.trim(),
        ufRate: activeUf,
        dolarRate,
        vendedorReferido,
      });

      setDownloaded(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al generar la cotización PDF.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="cotizacion-modal-title"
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
              Parcela #{lote.numero_lote} · Rol {lote.rol_sii} · {formatUF(lote.precio_uf)}
            </p>
            <h3 id="cotizacion-modal-title" className="font-display text-base font-bold">
              📄 Cotización Formal (PDF)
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
          {downloaded ? (
            <div className="space-y-4">
              <div className="inline-flex items-center gap-2 text-emerald-900 font-display font-semibold">
                <CheckCircle2 className="w-5 h-5 text-emerald-700" aria-hidden="true" />
                <span>Cotización PDF generada y descargada</span>
              </div>
              <p className="text-xs text-zinc-600 leading-relaxed">
                El documento incluye el croquis del polígono, desglose de superficies y el congelamiento
                del valor contado de <strong>{formatCLP(effectiveClp)}</strong> válido hasta el{' '}
                <strong>{expirationDate}</strong>.
              </p>
              <button
                type="button"
                onClick={() =>
                  void descargarCotizacionFormalPDF({
                    lote,
                    feature,
                    config,
                    clienteNombre: nombre.trim(),
                    clienteWhatsapp: whatsapp.trim(),
                    ufRate: activeUf,
                    dolarRate,
                    vendedorReferido: getStoredReferralEmail(),
                  })
                }
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-xs font-semibold text-[#2D6A4F] bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors cursor-pointer"
              >
                <FileText className="w-4 h-4" aria-hidden="true" />
                <span>Volver a descargar PDF</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="w-full py-2 text-xs font-medium text-zinc-600 hover:text-zinc-900 cursor-pointer"
              >
                Cerrar ventana
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-3 text-xs text-amber-950 space-y-1">
                <p className="font-semibold">Condiciones que se estamparán en tu cotización:</p>
                <p className="text-[11px] leading-relaxed">
                  Valor oficial <strong>{formatUF(lote.precio_uf)}</strong> (UF al día de escritura).
                  Precio fijo contado de hoy <strong>{formatCLP(effectiveClp)}</strong> vigente
                  durante 14 días corridos hasta el <strong>{expirationDate}</strong>.
                </p>
              </div>

              <div>
                <label
                  htmlFor="cot-nombre"
                  className="block text-xs font-medium text-zinc-700 mb-1"
                >
                  Nombre completo
                </label>
                <input
                  id="cot-nombre"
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
                  htmlFor="cot-whatsapp"
                  className="block text-xs font-medium text-zinc-700 mb-1"
                >
                  WhatsApp / Teléfono
                </label>
                <input
                  id="cot-whatsapp"
                  type="tel"
                  required
                  minLength={7}
                  value={whatsapp}
                  onChange={(e) => setWhatsapp(e.target.value)}
                  placeholder="+56 9 8765 4321"
                  className="w-full px-3.5 py-2 text-sm bg-white border border-zinc-300 rounded-lg text-zinc-900 focus:outline-none focus:ring-2 focus:ring-[#2D6A4F]/30 focus:border-[#2D6A4F]"
                />
              </div>

              {error && <p className="text-xs font-medium text-red-700">{error}</p>}

              <button
                type="submit"
                disabled={submitting}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-semibold text-white bg-[#2D6A4F] hover:bg-[#1B4332] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
              >
                {submitting ? (
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                ) : (
                  <FileText className="w-4 h-4" aria-hidden="true" />
                )}
                <span>{submitting ? 'Generando PDF...' : 'Generar y Descargar Cotización PDF'}</span>
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
