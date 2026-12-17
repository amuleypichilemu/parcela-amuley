import { useState } from 'react';
import {
  CheckCircle2,
  Clock,
  ExternalLink,
  FileText,
  Scale,
  ShieldCheck,
} from 'lucide-react';
import type { DocumentoLegalRecord, LegalDocSlotId, ProjectConfig } from '../types/parcela';
import {
  LEGAL_DOC_SLOTS,
  formatYmdSpanish,
  getLegalDocValidityStatus,
} from '../utils/legalDocs';
import { CarpetaLegalIdModal } from './CarpetaLegalIdModal';

interface CarpetaLegalSectionProps {
  documentosLegales: DocumentoLegalRecord[];
  config: ProjectConfig;
  authToken?: string | null;
  onScheduleVisit: () => void;
}

const SESSION_STORAGE_KEY = 'amuley_legal_lead_v1';

export function CarpetaLegalSection({
  documentosLegales,
  config,
  authToken,
  onScheduleVisit,
}: CarpetaLegalSectionProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [targetDocId, setTargetDocId] = useState<LegalDocSlotId | 'general' | null>(null);
  const [pendingActionUrl, setPendingActionUrl] = useState<string | null>(null);

  const docsBySlot = new Map<LegalDocSlotId, DocumentoLegalRecord>(
    documentosLegales.map((d) => [d.tipo_doc, d])
  );

  const loadedCount = LEGAL_DOC_SLOTS.filter((s) =>
    Boolean(docsBySlot.get(s.id)?.archivo_url)
  ).length;

  const handleTriggerAction = (slotId: LegalDocSlotId | 'general', actionUrl?: string) => {
    setTargetDocId(slotId);
    setPendingActionUrl(actionUrl || null);

    try {
      const cached = sessionStorage.getItem(SESSION_STORAGE_KEY);
      if (cached) {
        // Ya registrado en esta sesión
        if (actionUrl) {
          window.open(actionUrl, '_blank', 'noopener,noreferrer');
        } else {
          onScheduleVisit();
        }
        return;
      }
    } catch {
      // Si falla sessionStorage, abrir modal por seguridad
    }

    setModalOpen(true);
  };

  const handleModalSuccess = () => {
    setModalOpen(false);
    const url = pendingActionUrl;
    setPendingActionUrl(null);
    setTargetDocId(null);

    if (url) {
      window.open(url, '_blank', 'noopener,noreferrer');
    } else {
      onScheduleVisit();
    }
  };

  return (
    <section
      id="carpeta-legal"
      className="py-14 lg:py-20 bg-white border-b border-zinc-200"
    >
      <div className="max-w-7xl mx-auto px-6 space-y-10">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-2 max-w-2xl">
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2D6A4F]">
              <Scale className="w-4 h-4" aria-hidden="true" />
              <span>Transparencia Jurídica · DL 3.516</span>
            </p>
            <h2 className="font-display text-2xl lg:text-3xl font-bold tracking-tight text-zinc-900">
              Carpeta Legal y Respaldo Jurídico
            </h2>
            <p className="text-sm text-zinc-600 leading-relaxed">
              Revisa o comparte directamente con tu abogado o notaría los 7 antecedentes legales del
              proyecto: dominio vigente, ausencia de gravámenes, subdivisión SAG, roles SII y
              servidumbres de tránsito.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 self-start md:self-auto">
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-semibold text-[#2D6A4F] font-mono-nums">
              <ShieldCheck className="w-4 h-4" aria-hidden="true" />
              <span>
                {loadedCount} de {LEGAL_DOC_SLOTS.length} documentos en línea
              </span>
            </span>
            <button
              type="button"
              onClick={() => handleTriggerAction('general')}
              className="text-xs sm:text-sm font-semibold text-[#2D6A4F] hover:underline underline-offset-4 whitespace-nowrap cursor-pointer"
            >
              Solicitar antecedentes por WhatsApp / correo
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {LEGAL_DOC_SLOTS.map((slot) => {
            const doc = docsBySlot.get(slot.id);
            const validity = getLegalDocValidityStatus(doc, slot);
            const hasFile = Boolean(doc?.archivo_url);

            const statusBadge = !hasFile
              ? {
                  label: slot.optional ? 'Opcional (crédito hipotecario)' : 'Disponible a solicitud',
                  classes: 'bg-zinc-100 text-zinc-600 border-zinc-200',
                }
              : validity.state === 'expired'
              ? {
                  label: 'En actualización CBR',
                  classes: 'bg-amber-50 text-amber-800 border-amber-200',
                }
              : validity.state === 'expiring_soon'
              ? {
                  label: `Vigente · ${validity.daysRemaining}d restantes`,
                  classes: 'bg-amber-50 text-amber-800 border-amber-200',
                }
              : validity.state === 'valid'
              ? {
                  label: validity.badgeLabel,
                  classes: 'bg-emerald-50 text-[#2D6A4F] border-emerald-200',
                }
              : {
                  label: slot.validityLabel,
                  classes: 'bg-emerald-50 text-[#2D6A4F] border-emerald-200',
                };

            return (
              <article
                key={slot.id}
                className="rounded-xl border border-zinc-200 bg-[#F8F9FA] p-5 flex flex-col justify-between gap-4 hover:border-zinc-300 transition-colors"
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-mono-nums text-xs font-bold text-[#2D6A4F]">
                      0{slot.order}.
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-semibold ${statusBadge.classes}`}
                    >
                      {hasFile ? (
                        <CheckCircle2 className="w-3 h-3 shrink-0" aria-hidden="true" />
                      ) : (
                        <Clock className="w-3 h-3 shrink-0" aria-hidden="true" />
                      )}
                      <span>{statusBadge.label}</span>
                    </span>
                  </div>

                  <div className="space-y-1">
                    <h3 className="font-display text-base font-bold text-zinc-900 leading-snug">
                      {slot.title}
                    </h3>
                    <p className="text-[11px] font-medium text-zinc-500">{slot.authority}</p>
                  </div>

                  <p className="text-xs text-zinc-600 leading-relaxed">{slot.description}</p>
                </div>

                <div className="pt-3 border-t border-zinc-200/80 flex items-center justify-between gap-3">
                  <div className="text-[11px] text-zinc-500 font-mono-nums min-w-0">
                    {hasFile && doc?.fecha_emision ? (
                      <span>Emitido: {formatYmdSpanish(doc.fecha_emision)}</span>
                    ) : (
                      <span>{slot.validityLabel}</span>
                    )}
                  </div>

                  {hasFile && doc ? (
                    <button
                      type="button"
                      onClick={() => handleTriggerAction(slot.id, doc.archivo_url)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#2D6A4F] hover:bg-[#1B4332] rounded-lg transition-colors shrink-0 cursor-pointer"
                    >
                      <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Ver PDF</span>
                      <ExternalLink className="w-3 h-3 opacity-80" aria-hidden="true" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleTriggerAction(slot.id)}
                      className="text-xs font-semibold text-[#2D6A4F] hover:underline shrink-0 cursor-pointer"
                    >
                      Solicitar copia →
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </div>

      <CarpetaLegalIdModal
        open={modalOpen}
        targetDocId={targetDocId}
        config={config}
        authToken={authToken}
        onClose={() => setModalOpen(false)}
        onSuccess={handleModalSuccess}
      />
    </section>
  );
}
