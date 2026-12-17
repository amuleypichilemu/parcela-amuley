import { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  FileCheck2,
  FileText,
  Scale,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { DocumentoLegalRecord, LegalDocSlotId } from '../types/parcela';
import {
  LEGAL_DOC_SLOTS,
  type LegalDocSlotConfig,
  type LegalPdfAnalysisResult,
  addDaysToYmd,
  analyzeLegalPdf,
  diffDaysYmd,
  formatYmdSpanish,
  getLegalDocValidityStatus,
  getTodayChileYmd,
} from '../utils/legalDocs';

interface CarpetaLegalTabProps {
  documentosLegales: DocumentoLegalRecord[];
  onUploadLegalDoc: (payload: {
    tipo_doc: LegalDocSlotId;
    filename: string;
    base64Data: string;
    fecha_emision: string;
  }) => Promise<void>;
  onDeleteLegalDoc: (tipo_doc: LegalDocSlotId) => Promise<void>;
}

interface PendingUploadReview {
  slot: LegalDocSlotConfig;
  file: File;
  base64Data: string;
  analysis: LegalPdfAnalysisResult;
  fechaEmisionInput: string;
  confirmMismatch: boolean;
}

function uint8ArrayToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  const chunks: string[] = [];
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, Math.min(i + chunkSize, bytes.length));
    chunks.push(String.fromCharCode(...slice));
  }
  return btoa(chunks.join(''));
}

export function CarpetaLegalTab({
  documentosLegales,
  onUploadLegalDoc,
  onDeleteLegalDoc,
}: CarpetaLegalTabProps) {
  const [analyzingSlotId, setAnalyzingSlotId] = useState<LegalDocSlotId | null>(null);
  const [uploadingSlotId, setUploadingSlotId] = useState<LegalDocSlotId | null>(null);
  const [deletingSlotId, setDeletingSlotId] = useState<LegalDocSlotId | null>(null);
  const [confirmDeleteSlotId, setConfirmDeleteSlotId] = useState<LegalDocSlotId | null>(null);
  const [pendingReview, setPendingReview] = useState<PendingUploadReview | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const fileInputRefs = useRef<Partial<Record<LegalDocSlotId, HTMLInputElement | null>>>({});

  const docsBySlot = useMemo(() => {
    const map = new Map<LegalDocSlotId, DocumentoLegalRecord>();
    for (const d of documentosLegales) {
      map.set(d.tipo_doc, d);
    }
    return map;
  }, [documentosLegales]);

  const uploadedCount = useMemo(
    () => LEGAL_DOC_SLOTS.filter((s) => Boolean(docsBySlot.get(s.id)?.archivo_url)).length,
    [docsBySlot]
  );

  const handleSelectPdfFile = async (
    slot: LegalDocSlotConfig,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setStatusMessage(null);
    setErrorMessage(null);

    const isPdf =
      file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    if (!isPdf) {
      setErrorMessage('Solo se aceptan archivos en formato PDF (.pdf).');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setErrorMessage('El archivo PDF supera el máximo permitido de 10 MB.');
      return;
    }

    setAnalyzingSlotId(slot.id);
    try {
      const [analysis, buffer] = await Promise.all([
        analyzeLegalPdf(file, slot.id),
        file.arrayBuffer(),
      ]);
      const base64Data = uint8ArrayToBase64(new Uint8Array(buffer));

      setPendingReview({
        slot,
        file,
        base64Data,
        analysis,
        fechaEmisionInput: analysis.detectedIssueDate || '',
        confirmMismatch: !analysis.keywordMismatch,
      });
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? `No se pudo leer el PDF (${err.message}).`
          : 'Error al analizar el PDF con pdfjs-dist.'
      );
    } finally {
      setAnalyzingSlotId(null);
    }
  };

  const handleConfirmUpload = async () => {
    if (!pendingReview) return;
    if (pendingReview.analysis.keywordMismatch && !pendingReview.confirmMismatch) {
      return;
    }

    const slotId = pendingReview.slot.id;
    setUploadingSlotId(slotId);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      await onUploadLegalDoc({
        tipo_doc: slotId,
        filename: pendingReview.file.name,
        base64Data: pendingReview.base64Data,
        fecha_emision: pendingReview.fechaEmisionInput.trim(),
      });
      setStatusMessage(
        `Documento "${pendingReview.slot.shortTitle}" subido a R2 y sincronizado en D1 correctamente.`
      );
      setPendingReview(null);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Error al subir el PDF a Cloudflare R2.'
      );
    } finally {
      setUploadingSlotId(null);
    }
  };

  const handleDeleteSlot = async (slotId: LegalDocSlotId) => {
    setDeletingSlotId(slotId);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      await onDeleteLegalDoc(slotId);
      setConfirmDeleteSlotId(null);
      setStatusMessage('Documento eliminado de la Carpeta Legal.');
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'No se pudo eliminar el documento.'
      );
    } finally {
      setDeletingSlotId(null);
    }
  };

  // Live calculations inside review modal when user edits fechaEmisionInput
  const reviewExpirySummary = useMemo(() => {
    if (!pendingReview || !pendingReview.slot.expiryDays) return null;
    const ymd = pendingReview.fechaEmisionInput.trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) {
      return {
        hasDate: false,
        daysElapsed: null as number | null,
        daysRemaining: null as number | null,
        expiryDate: null as string | null,
        isExpired: false,
        isExpiringSoon: false,
      };
    }
    const elapsed = diffDaysYmd(ymd, getTodayChileYmd());
    const expiryDate = addDaysToYmd(ymd, pendingReview.slot.expiryDays);
    if (elapsed === null) {
      return {
        hasDate: false,
        daysElapsed: null,
        daysRemaining: null,
        expiryDate,
        isExpired: false,
        isExpiringSoon: false,
      };
    }
    const remaining = pendingReview.slot.expiryDays - elapsed;
    return {
      hasDate: true,
      daysElapsed: elapsed,
      daysRemaining: remaining,
      expiryDate,
      isExpired: remaining < 0,
      isExpiringSoon: remaining <= 7,
    };
  }, [pendingReview]);

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-zinc-200 bg-white p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#2D6A4F]">
              <Scale className="w-4 h-4" aria-hidden="true" />
              <span>Carpeta Legal Inteligente · Cloudflare R2 + D1</span>
            </div>
            <h2 className="font-display text-lg font-bold text-zinc-900">
              7 Documentos Legales del Proyecto (DL 3.516)
            </h2>
            <p className="text-xs text-zinc-600 max-w-2xl leading-relaxed">
              Sube cada certificado en su ranura fija. Antes de guardar en R2, el sistema analiza
              el PDF con <code className="font-mono-nums bg-zinc-100 px-1 rounded">pdfjs-dist</code>{' '}
              para validar palabras clave del documento y detectar fechas de emisión en certificados
              con vigencia de 90 días.
            </p>
          </div>
          <div className="px-4 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-right shrink-0">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-emerald-800">
              Avance de carpeta
            </p>
            <p className="font-display text-xl font-bold text-[#2D6A4F] font-mono-nums">
              {uploadedCount} / {LEGAL_DOC_SLOTS.length}
            </p>
          </div>
        </div>

        {statusMessage && (
          <div className="p-3 rounded-lg border border-emerald-200 bg-emerald-50 text-xs font-medium text-emerald-900 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-[#2D6A4F] shrink-0" aria-hidden="true" />
            <span>{statusMessage}</span>
          </div>
        )}

        {errorMessage && (
          <div className="p-3 rounded-lg border border-red-200 bg-red-50 text-xs font-medium text-red-800 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0" aria-hidden="true" />
            <span>{errorMessage}</span>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 gap-4">
        {LEGAL_DOC_SLOTS.map((slot) => {
          const doc = docsBySlot.get(slot.id);
          const validity = getLegalDocValidityStatus(doc, slot);
          const isAnalyzing = analyzingSlotId === slot.id;
          const isUploading = uploadingSlotId === slot.id;
          const isDeleting = deletingSlotId === slot.id;
          const isConfirmingDelete = confirmDeleteSlotId === slot.id;

          const badgeClasses =
            validity.state === 'expired'
              ? 'bg-red-100 text-red-800 border-red-200'
              : validity.state === 'expiring_soon'
              ? 'bg-amber-100 text-amber-900 border-amber-300'
              : validity.state === 'valid' || validity.state === 'permanent'
              ? 'bg-emerald-100 text-emerald-900 border-emerald-200'
              : validity.state === 'optional_missing'
              ? 'bg-zinc-100 text-zinc-600 border-zinc-200'
              : 'bg-amber-50 text-amber-800 border-amber-200';

          return (
            <div
              key={slot.id}
              className="rounded-xl border border-zinc-200 bg-white p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
            >
              <div className="space-y-2 min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center justify-center w-6 h-6 rounded-md bg-zinc-100 border border-zinc-200 text-xs font-mono-nums font-bold text-zinc-700 shrink-0">
                    {slot.order}
                  </span>
                  <h3 className="font-display text-sm sm:text-base font-bold text-zinc-900">
                    {slot.title}
                  </h3>
                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md border text-[11px] font-semibold ${badgeClasses}`}
                  >
                    {validity.state === 'expired' || validity.state === 'expiring_soon' ? (
                      <AlertTriangle className="w-3 h-3 shrink-0" aria-hidden="true" />
                    ) : doc ? (
                      <FileCheck2 className="w-3 h-3 shrink-0" aria-hidden="true" />
                    ) : null}
                    <span>{validity.badgeLabel}</span>
                  </span>
                </div>

                <p className="text-xs text-zinc-600 leading-relaxed">{slot.description}</p>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-zinc-500">
                  <span>
                    Entidad: <strong className="text-zinc-700">{slot.authority}</strong>
                  </span>
                  <span>
                    Regla: <strong className="text-zinc-700">{slot.validityLabel}</strong>
                  </span>
                  <span>
                    Palabras clave:{' '}
                    <span className="font-mono-nums text-zinc-700">
                      {slot.displayKeywords.join(', ')}
                    </span>
                  </span>
                </div>

                {doc && (
                  <div className="mt-2 pt-2 border-t border-zinc-100 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-zinc-700">
                    <span className="inline-flex items-center gap-1.5 font-medium text-zinc-900">
                      <FileText className="w-3.5 h-3.5 text-[#2D6A4F]" aria-hidden="true" />
                      <span>{doc.nombre_archivo}</span>
                    </span>
                    {doc.fecha_emision && (
                      <span className="font-mono-nums text-[11px] text-zinc-600">
                        Emisión: <strong>{formatYmdSpanish(doc.fecha_emision)}</strong>
                      </span>
                    )}
                    {doc.fecha_vencimiento && (
                      <span className="font-mono-nums text-[11px] text-zinc-600">
                        Vencimiento (90d): <strong>{formatYmdSpanish(doc.fecha_vencimiento)}</strong>
                      </span>
                    )}
                    <span className="text-[11px] text-zinc-400">
                      Actualizado: {new Date(doc.updated_at).toLocaleDateString('es-CL')}
                    </span>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <input
                  ref={(el) => {
                    fileInputRefs.current[slot.id] = el;
                  }}
                  type="file"
                  accept="application/pdf,.pdf"
                  className="hidden"
                  onChange={(e) => void handleSelectPdfFile(slot, e)}
                />

                {doc?.archivo_url && (
                  <a
                    href={doc.archivo_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#2D6A4F] bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors"
                  >
                    <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Ver PDF</span>
                  </a>
                )}

                <button
                  type="button"
                  disabled={isAnalyzing || isUploading}
                  onClick={() => fileInputRefs.current[slot.id]?.click()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#2D6A4F] hover:bg-[#1B4332] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>
                    {isAnalyzing
                      ? 'Analizando PDF...'
                      : isUploading
                      ? 'Subiendo...'
                      : doc
                      ? 'Reemplazar PDF'
                      : 'Subir PDF'}
                  </span>
                </button>

                {doc && !isConfirmingDelete && (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteSlotId(slot.id)}
                    className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-semibold text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 rounded-lg transition-colors cursor-pointer"
                    title="Eliminar documento"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                )}

                {doc && isConfirmingDelete && (
                  <div className="inline-flex items-center gap-1.5 bg-red-50 border border-red-200 rounded-lg px-2 py-1">
                    <button
                      type="button"
                      disabled={isDeleting}
                      onClick={() => void handleDeleteSlot(slot.id)}
                      className="px-2 py-1 text-[11px] font-semibold text-white bg-red-600 hover:bg-red-700 rounded cursor-pointer"
                    >
                      {isDeleting ? 'Borrando...' : 'Confirmar'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteSlotId(null)}
                      className="px-2 py-1 text-[11px] font-medium text-zinc-700 hover:bg-zinc-200 rounded cursor-pointer"
                    >
                      Cancelar
                    </button>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Modal de Validación Pre-Subida (pdfjs-dist) */}
      {pendingReview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="w-full max-w-xl rounded-2xl bg-white shadow-2xl border border-zinc-200 overflow-hidden flex flex-col max-h-[90vh]">
            <div className="px-6 py-4 bg-[#2D6A4F] text-white flex items-center justify-between">
              <div className="flex items-center gap-2 min-w-0">
                <Scale className="w-5 h-5 text-emerald-200 shrink-0" aria-hidden="true" />
                <div className="min-w-0">
                  <h3 className="font-display font-bold text-base truncate">
                    Validación Inteligente de PDF
                  </h3>
                  <p className="text-[11px] text-emerald-100 truncate">
                    {pendingReview.slot.title}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPendingReview(null)}
                className="p-1 text-white/80 hover:text-white rounded-md cursor-pointer"
                aria-label="Cerrar validación"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <div className="p-6 space-y-4 overflow-y-auto flex-1 text-sm text-zinc-700">
              <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-3.5 text-xs space-y-1">
                <p className="font-semibold text-zinc-900 break-all">
                  Archivo seleccionado: {pendingReview.file.name}
                </p>
                <p className="text-zinc-500 font-mono-nums">
                  Tamaño: {(pendingReview.file.size / 1024).toFixed(1)} KB · Caracteres de texto
                  extraídos: {pendingReview.analysis.rawTextLength}
                </p>
              </div>

              {/* Validación de palabras clave */}
              {pendingReview.analysis.isScannedOrEmpty ? (
                <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3.5 text-xs text-zinc-700 space-y-1">
                  <p className="font-semibold text-zinc-900">
                    PDF escaneado o sin capa de texto seleccionable
                  </p>
                  <p>
                    No se encontró texto legible automáticamente. Verifica visualmente que el archivo
                    corresponda a <strong>{pendingReview.slot.shortTitle}</strong>.
                  </p>
                </div>
              ) : pendingReview.analysis.keywordMismatch ? (
                <div className="rounded-xl border border-red-300 bg-red-50 p-4 space-y-2.5">
                  <div className="flex items-start gap-2 text-red-900">
                    <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" aria-hidden="true" />
                    <div className="space-y-1">
                      <p className="font-bold text-xs uppercase tracking-wide">
                        Advertencia: Posible documento equivocado
                      </p>
                      <p className="text-xs leading-relaxed">
                        El contenido del PDF no contiene ninguna de las palabras clave esperadas para{' '}
                        <strong>{pendingReview.slot.shortTitle}</strong>:{' '}
                        <span className="font-mono-nums font-semibold">
                          {pendingReview.slot.displayKeywords.join(', ')}
                        </span>
                        .
                      </p>
                    </div>
                  </div>
                  <label className="flex items-start gap-2 text-xs font-semibold text-red-950 cursor-pointer pt-1">
                    <input
                      type="checkbox"
                      checked={pendingReview.confirmMismatch}
                      onChange={(e) =>
                        setPendingReview((prev) =>
                          prev ? { ...prev, confirmMismatch: e.target.checked } : prev
                        )
                      }
                      className="mt-0.5 rounded border-red-400 text-red-600"
                    />
                    <span>
                      Confirmo que revisé este PDF y deseo subirlo igualmente a esta ranura.
                    </span>
                  </label>
                </div>
              ) : (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs text-emerald-950 flex items-start gap-2">
                  <CheckCircle2
                    className="w-4 h-4 text-[#2D6A4F] shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <div>
                    <p className="font-semibold">Contenido verificado correctamente</p>
                    <p className="text-emerald-900">
                      Palabras clave detectadas:{' '}
                      <strong className="font-mono-nums">
                        {pendingReview.analysis.matchedKeywords.join(', ')}
                      </strong>
                    </p>
                  </div>
                </div>
              )}

              {/* Control de fecha de emisión y vigencia de 90 días */}
              {pendingReview.slot.expiryDays && (
                <div className="rounded-xl border border-zinc-200 bg-white p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label
                      htmlFor="legal-fecha-emision"
                      className="text-xs font-bold text-zinc-900"
                    >
                      Fecha de Emisión (Vigencia {pendingReview.slot.expiryDays} días)
                    </label>
                    {pendingReview.analysis.detectedIssueDate ? (
                      <span className="text-[11px] font-semibold text-[#2D6A4F]">
                        Detectada automáticamente del PDF
                      </span>
                    ) : (
                      <span className="text-[11px] font-medium text-amber-700">
                        No detectada automáticamente · Ingrésala manualmente
                      </span>
                    )}
                  </div>

                  <input
                    id="legal-fecha-emision"
                    type="date"
                    value={pendingReview.fechaEmisionInput}
                    onChange={(e) =>
                      setPendingReview((prev) =>
                        prev ? { ...prev, fechaEmisionInput: e.target.value } : prev
                      )
                    }
                    className="w-full px-3 py-2 text-xs font-mono-nums border border-zinc-300 rounded-lg"
                  />

                  {reviewExpirySummary?.hasDate && (
                    <div
                      className={`p-3 rounded-lg border text-xs space-y-1 ${
                        reviewExpirySummary.isExpired
                          ? 'bg-red-50 border-red-300 text-red-900'
                          : reviewExpirySummary.isExpiringSoon
                          ? 'bg-amber-50 border-amber-300 text-amber-900'
                          : 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      }`}
                    >
                      {reviewExpirySummary.isExpired ? (
                        <>
                          <p className="font-bold flex items-center gap-1.5">
                            <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                            <span>
                              ⚠️ Certificado Vencido (+{pendingReview.slot.expiryDays} días)
                            </span>
                          </p>
                          <p>
                            Emitido hace <strong>{reviewExpirySummary.daysElapsed} días</strong>{' '}
                            (venció el{' '}
                            <strong>{formatYmdSpanish(reviewExpirySummary.expiryDate)}</strong>).
                            Recomendamos solicitar una copia vigente en el Conservador de Bienes
                            Raíces.
                          </p>
                        </>
                      ) : reviewExpirySummary.isExpiringSoon ? (
                        <>
                          <p className="font-bold flex items-center gap-1.5">
                            <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                            <span>
                              Próximo a vencer: quedan {reviewExpirySummary.daysRemaining} días
                            </span>
                          </p>
                          <p>
                            Vencimiento calculado:{' '}
                            <strong>{formatYmdSpanish(reviewExpirySummary.expiryDate)}</strong>. Se
                            activará la alerta preventiva para el equipo.
                          </p>
                        </>
                      ) : (
                        <p>
                          <strong>Vigente:</strong> quedan{' '}
                          <strong>{reviewExpirySummary.daysRemaining} días</strong> de vigencia
                          (hasta el {formatYmdSpanish(reviewExpirySummary.expiryDate)}).
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="px-6 py-3.5 bg-zinc-50 border-t border-zinc-200 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setPendingReview(null)}
                disabled={uploadingSlotId !== null}
                className="px-4 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-200 rounded-lg transition-colors cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmUpload()}
                disabled={
                  uploadingSlotId !== null ||
                  (pendingReview.analysis.keywordMismatch && !pendingReview.confirmMismatch)
                }
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#2D6A4F] hover:bg-[#1B4332] disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  {uploadingSlotId ? 'Subiendo a R2...' : 'Confirmar y Subir a R2'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
