import { useEffect, useState } from 'react';
import { AlertCircle, Check, Scale, X } from 'lucide-react';
import type { DocumentoLegalRecord, LegalDocSlotId, ProjectConfig } from '../types/parcela';
import { LEGAL_DOC_SLOTS } from '../utils/legalDocs';
import { getStoredReferralEmail } from '../utils/referral';

interface CarpetaLegalIdModalProps {
  open: boolean;
  targetDocId?: LegalDocSlotId | 'general' | null;
  config: ProjectConfig;
  authToken?: string | null;
  onClose: () => void;
  onSuccess: (actionUrl?: string) => void;
}

const SESSION_STORAGE_KEY = 'amuley_legal_lead_v1';

export function CarpetaLegalIdModal({
  open,
  targetDocId,
  config,
  authToken,
  onClose,
  onSuccess,
}: CarpetaLegalIdModalProps) {
  const [nombre, setNombre] = useState('');
  const [email, setEmail] = useState('');
  const [telefono, setTelefono] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const slotMeta =
    targetDocId && targetDocId !== 'general'
      ? LEGAL_DOC_SLOTS.find((s) => s.id === targetDocId)
      : null;

  useEffect(() => {
    if (!open) return;
    try {
      const cached = sessionStorage.getItem(SESSION_STORAGE_KEY);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (parsed?.nombre) setNombre(parsed.nombre);
        if (parsed?.email) setEmail(parsed.email);
        if (parsed?.telefono) setTelefono(parsed.telefono);
      }
    } catch {
      // Ignorar error de lectura de sessionStorage
    }
  }, [open]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const cleanNombre = nombre.trim();
    const cleanEmail = email.trim().toLowerCase();
    const cleanTel = telefono.trim();

    if (cleanNombre.length < 2) {
      setErrorMsg('Por favor ingresa tu nombre completo o el de tu estudio jurídico.');
      return;
    }
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setErrorMsg('Ingresa un correo electrónico válido.');
      return;
    }
    if (cleanTel.length < 7) {
      setErrorMsg('Ingresa un número de teléfono o WhatsApp válido.');
      return;
    }

    setSubmitting(true);

    try {
      const docLabel = slotMeta ? slotMeta.title : 'Carpeta Legal y Respaldo Jurídico (General)';
      const vendedorRef = getStoredReferralEmail();

      const res = await fetch('/api/leads', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        },
        body: JSON.stringify({
          proyecto_id: config?.id ?? 1,
          nombre: cleanNombre,
          email: cleanEmail,
          telefono: cleanTel,
          numero_lote: 'Legal',
          mensaje: `Estudio de Títulos / Descarga de documento: ${docLabel}`,
          accion_origen: 'CARPETA_LEGAL',
          vendedor_referido_email: vendedorRef || '',
        }),
      });

      if (!res.ok) {
        const data = (await res.json()) as { error?: string };
        throw new Error(data.error || 'Error al registrar la solicitud.');
      }

      try {
        sessionStorage.setItem(
          SESSION_STORAGE_KEY,
          JSON.stringify({ nombre: cleanNombre, email: cleanEmail, telefono: cleanTel })
        );
      } catch {
        // Ignorar
      }

      onSuccess();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error al procesar la solicitud.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-legal-id-title"
      className="fixed inset-0 z-[2500] bg-black/70 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="animate-spring-pop w-full max-w-md bg-white rounded-2xl overflow-hidden border border-zinc-200 shadow-2xl flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 bg-[#2D6A4F] text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Scale className="w-5 h-5 text-emerald-200" aria-hidden="true" />
            <div>
              <h3 id="modal-legal-id-title" className="font-display font-bold text-base">
                Estudio de Títulos y Respaldo Legal
              </h3>
              <p className="text-[11px] text-emerald-100">
                {slotMeta ? `Documento: ${slotMeta.shortTitle}` : 'Acceso a Carpeta Legal DL 3.516'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-white/80 hover:text-white rounded-md cursor-pointer"
            aria-label="Cerrar modal"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3.5 space-y-1">
            <p className="text-xs font-semibold text-emerald-950">
              Identificación Obligatoria para Descarga
            </p>
            <p className="text-[11px] text-emerald-900 leading-relaxed">
              Para resguardar la trazabilidad jurídica de los títulos de dominio y habilitar la descarga oficial de certificados (CBR, SAG, SII, TGR), ingresa tus datos de contacto o los de tu abogado.
            </p>
          </div>

          <div className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">
                Nombre completo (o del abogado / estudio)
              </label>
              <input
                type="text"
                required
                value={nombre}
                onChange={(e) => setNombre(e.target.value)}
                placeholder="Ej. Juan Pérez / Estudio Jurídico Soto"
                className="w-full px-3.5 py-2 text-sm border border-zinc-300 rounded-lg focus:outline-none focus:border-[#2D6A4F]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">
                Correo electrónico
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="abogado@estudio.cl"
                className="w-full px-3.5 py-2 text-sm border border-zinc-300 rounded-lg focus:outline-none focus:border-[#2D6A4F]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">
                WhatsApp / Teléfono de contacto
              </label>
              <input
                type="tel"
                required
                value={telefono}
                onChange={(e) => setTelefono(e.target.value)}
                placeholder="+56 9 8765 4321"
                className="w-full px-3.5 py-2 text-sm font-mono-nums border border-zinc-300 rounded-lg focus:outline-none focus:border-[#2D6A4F]"
              />
            </div>
          </div>

          {errorMsg && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="pt-2 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="px-4 py-2.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100 rounded-lg transition-colors cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 text-xs font-semibold text-white bg-[#2D6A4F] hover:bg-[#1B4332] disabled:opacity-50 rounded-lg transition-colors cursor-pointer shadow-xs"
            >
              <Check className="w-4 h-4" aria-hidden="true" />
              <span>
                {submitting ? 'Registrando acceso...' : 'Confirmar y Ver Documento / Antecedentes'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
