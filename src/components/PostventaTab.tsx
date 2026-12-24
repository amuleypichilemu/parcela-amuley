import React, { useEffect, useState } from 'react';
import type { LoteRecord, VentasExpedienteRecord, VentasDocumentoRecord, PostventaDocTipo, EstadoGlobalVenta } from '../types/parcela';
import {
  formatSafePostventaDate,
  getSafeExpedienteDocumentos,
  isLoteMarkedSold,
  safeNormalizeExpediente,
  safeParseHitos,
} from '../utils/postventa';

interface PostventaTabProps {
  proyectoId: number;
  token: string;
  lotes: LoteRecord[];
  onRefreshLotes: () => void;
}

const FASE1_HITOS = [
  'Redacción de escritura de compraventa',
  'Firma de partes ante notario',
  'Pago de gastos operacionales e instrucciones notariales',
];
const FASE2_HITOS = [
  'Ingreso de carátula en el Conservador de Bienes Raíces (CBR)',
  'Subsanación de reparos en CBR (si aplica)',
  'Inscripción de dominio final y certificado de vigencia',
];
const FASE3_HITOS = [
  'Aviso de transferencia F2890 al Servicio de Impuestos Internos (SII)',
  'Actualización de rol propio y avalúo fiscal',
];
const FASE4_HITOS = [
  'Liberación formal de fondos / saldo de precio',
  'Acta de entrega conforme en terreno y firma de recepción',
];

const DOC_SLOTS: Array<{ tipo: PostventaDocTipo; label: string; desc: string }> = [
  { tipo: 'escritura_fea', label: 'Escritura Pública (Firma Electrónica Avanzada)', desc: 'Documento notarial definitivo firmado digitalmente' },
  { tipo: 'instrucciones_notariales', label: 'Instrucciones Notariales de Pago', desc: 'Instrucciones firmadas para liberación de fondos' },
  { tipo: 'caratula_cbr', label: 'Carátula de Ingreso CBR', desc: 'Comprobante de ingreso al Conservador' },
  { tipo: 'inscripcion_vigencia_cbr', label: 'Inscripción y Certificado Vigencia CBR', desc: 'Dominio inscrito a nombre del comprador' },
  { tipo: 'certificado_gp', label: 'Certificado de Gravámenes y Prohibiciones', desc: 'Emisión actualizada CBR' },
  { tipo: 'aviso_sii_f2890', label: 'Aviso SII Formulario 2890', desc: 'Registro de transferencia en Impuestos Internos' },
  { tipo: 'liberacion_fondos', label: 'Comprobante de Liberación de Fondos', desc: 'Transferencia o vale vista conforme' },
  { tipo: 'acta_entrega', label: 'Acta de Entrega en Terreno', desc: 'Recepción conforme de estacado y caminos' },
];

export const PostventaTab: React.FC<PostventaTabProps> = ({
  proyectoId,
  token,
  lotes,
  onRefreshLotes,
}) => {
  const [expedientes, setExpedientes] = useState<VentasExpedienteRecord[]>([]);
  const [documentos, setDocumentos] = useState<VentasDocumentoRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedExp, setSelectedExp] = useState<VentasExpedienteRecord | null>(null);
  const [uploadingTipo, setUploadingTipo] = useState<PostventaDocTipo | null>(null);
  const [confirmingExpId, setConfirmingExpId] = useState<number | null>(null);
  const [confirmingDocId, setConfirmingDocId] = useState<number | null>(null);
  const [deletingDocId, setDeletingDocId] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const fetchExpedientes = async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await fetch('/api/admin/actualizar', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          tipo: 'postventa_list',
          proyecto_id: proyectoId,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.ok) {
        const nextExps: VentasExpedienteRecord[] = (Array.isArray(data?.expedientes) ? data.expedientes : [])
          .map((item: unknown) => safeNormalizeExpediente(item))
          .filter((item: VentasExpedienteRecord | null): item is VentasExpedienteRecord => Boolean(item));
        const nextDocs: VentasDocumentoRecord[] = Array.isArray(data?.documentos)
          ? data.documentos.filter((d: unknown): d is VentasDocumentoRecord => Boolean(d && typeof d === 'object'))
          : [];
        setExpedientes(nextExps);
        setDocumentos(nextDocs);
        if (selectedExp?.id !== undefined) {
          const updatedCurrent = nextExps.find((e) => e?.id === selectedExp?.id) || null;
          setSelectedExp(updatedCurrent);
        }
      } else {
        setErrorMsg(data.error || data.detail || 'Error al cargar expedientes de postventa.');
      }
    } catch (err: any) {
      console.error('Error fetching expedientes:', err);
      setErrorMsg(err?.message || 'Error de conexión al cargar expedientes.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchExpedientes();
  }, [proyectoId]);

  useEffect(() => {
    if (confirmingExpId !== null) {
      const timer = setTimeout(() => {
        setConfirmingExpId(null);
      }, 4000);
      return () => clearTimeout(timer);
    }
  }, [confirmingExpId]);

  useEffect(() => {
    if (confirmingDocId !== null) {
      const timer = setTimeout(() => {
        setConfirmingDocId(null);
      }, 4000);
      return () => clearTimeout(timer);
    }
  }, [confirmingDocId]);

  const handleToggleHito = async (
    exp: VentasExpedienteRecord | null | undefined,
    faseKey: 'fase1_notaria' | 'fase2_cbr' | 'fase3_sii' | 'fase4_entrega',
    index: number
  ) => {
    if (!exp || !Number.isFinite(Number(exp?.id))) return;
    const nextF1 = safeParseHitos(exp?.fase1_notaria, 3);
    const nextF2 = safeParseHitos(exp?.fase2_cbr, 3);
    const nextF3 = safeParseHitos(exp?.fase3_sii, 2);
    const nextF4 = safeParseHitos(exp?.fase4_entrega, 2);

    if (faseKey === 'fase1_notaria') nextF1[index] = !nextF1[index];
    if (faseKey === 'fase2_cbr') nextF2[index] = !nextF2[index];
    if (faseKey === 'fase3_sii') nextF3[index] = !nextF3[index];
    if (faseKey === 'fase4_entrega') nextF4[index] = !nextF4[index];

    const estadoActual = (exp?.estado_global ?? 'EN_NOTARIA') as EstadoGlobalVenta;
    setErrorMsg('');

    try {
      const res = await fetch('/api/admin/actualizar', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          tipo: 'postventa_update',
          proyecto_id: proyectoId,
          id: exp.id,
          numero_lote: String(exp?.numero_lote ?? '').trim(),
          estado_global: estadoActual,
          fase1_notaria: nextF1,
          fase2_cbr: nextF2,
          fase3_sii: nextF3,
          fase4_entrega: nextF4,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.ok && data?.expediente) {
        const persistedExp = safeNormalizeExpediente(data.expediente, exp);
        if (persistedExp) {
          setExpedientes((prev) =>
            (Array.isArray(prev) ? prev : []).map((e) => (e?.id === exp.id ? persistedExp : e))
          );
          setSelectedExp((prev) => (prev?.id === exp.id ? persistedExp : prev));
        }
        if (Array.isArray(data?.documentos)) {
          setDocumentos(
            data.documentos.filter((d: unknown): d is VentasDocumentoRecord => Boolean(d && typeof d === 'object'))
          );
        }
      } else {
        setErrorMsg(data?.error || data?.detail || 'Error al guardar hito en D1.');
      }
    } catch (err: any) {
      console.error('Error updating hito:', err);
      setErrorMsg(err?.message || 'Error de conexión al guardar hito.');
    }
  };

  const handleUpdateEstadoGlobal = async (
    exp: VentasExpedienteRecord | null | undefined,
    nuevoEstado: EstadoGlobalVenta
  ) => {
    if (!exp || !Number.isFinite(Number(exp?.id))) return;
    const currentF1 = safeParseHitos(exp?.fase1_notaria, 3);
    const currentF2 = safeParseHitos(exp?.fase2_cbr, 3);
    const currentF3 = safeParseHitos(exp?.fase3_sii, 2);
    const currentF4 = safeParseHitos(exp?.fase4_entrega, 2);
    setErrorMsg('');
    try {
      const res = await fetch('/api/admin/actualizar', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          tipo: 'postventa_update',
          proyecto_id: proyectoId,
          id: exp.id,
          numero_lote: String(exp?.numero_lote ?? '').trim(),
          estado_global: nuevoEstado,
          fase1_notaria: currentF1,
          fase2_cbr: currentF2,
          fase3_sii: currentF3,
          fase4_entrega: currentF4,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.ok && data?.expediente) {
        const persistedExp = safeNormalizeExpediente(data.expediente, exp);
        if (persistedExp) {
          setExpedientes((prev) =>
            (Array.isArray(prev) ? prev : []).map((e) => (e?.id === exp.id ? persistedExp : e))
          );
          setSelectedExp((prev) => (prev?.id === exp.id ? persistedExp : prev));
        }
        if (Array.isArray(data?.documentos)) {
          setDocumentos(
            data.documentos.filter((d: unknown): d is VentasDocumentoRecord => Boolean(d && typeof d === 'object'))
          );
        }
      } else {
        setErrorMsg(data?.error || data?.detail || 'Error al actualizar estado global en D1.');
      }
    } catch (err: any) {
      console.error('Error updating estado global:', err);
      setErrorMsg(err?.message || 'Error de conexión al actualizar estado.');
    }
  };

  const handleDeleteExpediente = async (expId: number) => {
    setErrorMsg('');
    setSuccessMsg('');
    try {
      const res = await fetch('/api/admin/actualizar', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          tipo: 'postventa_delete',
          id: expId,
          proyecto_id: proyectoId,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.ok) {
        const nextExps = (Array.isArray(data?.expedientes) ? data.expedientes : [])
          .map((item: unknown) => safeNormalizeExpediente(item))
          .filter((item: VentasExpedienteRecord | null): item is VentasExpedienteRecord => Boolean(item));
        const nextDocs = Array.isArray(data?.documentos)
          ? data.documentos.filter((d: unknown): d is VentasDocumentoRecord => Boolean(d && typeof d === 'object'))
          : [];
        setExpedientes(nextExps);
        setDocumentos(nextDocs);
        if (selectedExp?.id === expId) {
          setSelectedExp(null);
        }
        setConfirmingExpId(null);
        setSuccessMsg('Expediente eliminado correctamente.');
      } else {
        throw new Error(data.error || data.detail || 'Error al eliminar expediente.');
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Error de conexión.');
    }
  };

  const handleFileUpload = async (expId: number, tipoDoc: PostventaDocTipo, file: File) => {
    if (!file) return;
    setUploadingTipo(tipoDoc);
    setErrorMsg('');
    setSuccessMsg('');

    try {
      const reader = new FileReader();
      reader.onload = async () => {
        const base64 = (reader.result as string).split(',')[1];
        try {
          const res = await fetch('/api/admin/actualizar', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              tipo: 'postventa_doc_upload',
              proyecto_id: proyectoId,
              expediente_id: expId,
              tipo_documento: tipoDoc,
              filename: file.name,
              base64Data: base64,
            }),
          });
          const data = await res.json().catch(() => ({}));
          if (res.ok && data?.ok) {
            const nextDocs = Array.isArray(data?.documentos)
              ? data.documentos.filter((d: unknown): d is VentasDocumentoRecord => Boolean(d && typeof d === 'object'))
              : [];
            setDocumentos(nextDocs);
            setSuccessMsg(`Documento ${file.name} subido correctamente.`);
            fetchExpedientes();
          } else {
            throw new Error(data.error || data.detail || 'Error al subir documento.');
          }
        } catch (e: any) {
          setErrorMsg(e?.message || 'Error al subir documento.');
        } finally {
          setUploadingTipo(null);
        }
      };
      reader.readAsDataURL(file);
    } catch (e: any) {
      setErrorMsg(e?.message || 'Error al leer archivo.');
      setUploadingTipo(null);
    }
  };

  const handleDeleteDocument = async (expId: number, docId: number) => {
    setDeletingDocId(docId);
    setErrorMsg('');
    setSuccessMsg('');
    try {
      const res = await fetch('/api/admin/actualizar', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          tipo: 'postventa_doc_delete',
          proyecto_id: proyectoId,
          expediente_id: expId,
          doc_id: docId,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.ok) {
        const nextDocs = Array.isArray(data?.documentos)
          ? data.documentos.filter((d: unknown): d is VentasDocumentoRecord => Boolean(d && typeof d === 'object'))
          : [];
        setDocumentos(nextDocs);
        setConfirmingDocId(null);
        setSuccessMsg('Documento eliminado correctamente.');
      } else {
        throw new Error(data.error || data.detail || 'Error al eliminar documento.');
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Error de conexión al eliminar documento.');
    } finally {
      setDeletingDocId(null);
    }
  };

  const handlePrintItem = (title: string, contentHtml?: string) => {
    const printWindow = window.open('', '_blank');
    if (!printWindow) return;
    printWindow.document.write(`
      <html>
        <head>
          <title>${title} - Parcelas Amuley</title>
          <style>
            body { font-family: Arial, sans-serif; padding: 40px; color: #111; }
            h1 { color: #2D6A4F; font-size: 20px; border-bottom: 2px solid #2D6A4F; padding-bottom: 10px; }
            .meta { margin-bottom: 20px; font-size: 14px; color: #555; }
            .box { background: #f9f9f9; border: 1px solid #ddd; padding: 20px; border-radius: 8px; margin-top: 15px; }
          </style>
        </head>
        <body>
          <h1>Parcelas Amuley · Expediente de Postventa</h1>
          <div class="meta">Fecha de emisión: ${new Date().toLocaleDateString('es-CL')}</div>
          <div class="box">
            <h3>${title}</h3>
            ${contentHtml || '<p>Reporte oficial generado desde el Panel de Postventa y Escrituración.</p>'}
          </div>
        </body>
      </html>
    `);
    printWindow.document.close();
    printWindow.focus();
    setTimeout(() => printWindow.print(), 300);
  };

  const getStatusBadge = (estado: EstadoGlobalVenta) => {
    switch (estado) {
      case 'EN_NOTARIA':
        return <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">En Notaría</span>;
      case 'EN_CBR':
        return <span className="rounded-full bg-blue-100 px-3 py-1 text-xs font-semibold text-blue-800 dark:bg-blue-950/60 dark:text-blue-300">En CBR</span>;
      case 'INSCRITA_SII':
        return <span className="rounded-full bg-indigo-100 px-3 py-1 text-xs font-semibold text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300">Inscrita SII</span>;
      case 'ENTREGADA':
        return <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">Entregada</span>;
      case 'ARCHIVADA':
        return <span className="rounded-full bg-zinc-200 px-3 py-1 text-xs font-semibold text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">Archivada</span>;
      case 'REPARADA':
        return <span className="rounded-full bg-red-100 px-3 py-1 text-xs font-semibold text-red-800 dark:bg-red-950/60 dark:text-red-300">Reparo CBR</span>;
      default:
        return <span className="rounded-full bg-zinc-100 px-3 py-1 text-xs font-semibold text-zinc-700">{estado}</span>;
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-3xl bg-white p-6 shadow-sm border border-zinc-200 dark:bg-zinc-900 dark:border-zinc-800 md:p-8">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-zinc-900 dark:text-zinc-100">
              🗂️ Postventa, Check-in de Escrituración y Repositorio Digital
            </h2>
            <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1">
              Control integral de las 4 fases y 10 hitos legales desde la notaría hasta la entrega en terreno de cada expediente registrado.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <span className="rounded-xl bg-emerald-50 px-4 py-2 text-sm font-semibold text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
              {expedientes.length} Expedientes Registrados
            </span>
          </div>
        </div>
      </div>

      {errorMsg && !selectedExp && (
        <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-sm text-red-700 dark:bg-red-950/50 dark:border-red-900 dark:text-red-300">
          {errorMsg}
        </div>
      )}
      {successMsg && !selectedExp && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-sm text-emerald-700 dark:bg-emerald-950/50 dark:border-emerald-900 dark:text-emerald-300">
          {successMsg}
        </div>
      )}

      {loading ? (
        <div className="py-12 text-center text-zinc-500">Cargando expedientes de postventa...</div>
      ) : expedientes.length === 0 ? (
        <div className="rounded-3xl bg-white p-12 text-center shadow-sm border border-zinc-200 dark:bg-zinc-900 dark:border-zinc-800">
          <p className="text-zinc-500 dark:text-zinc-400">
            No hay expedientes de postventa registrados en este proyecto. Cambia el estado de un lote a "Vendido" para crear su expediente automáticamente.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6">
          {(Array.isArray(expedientes) ? expedientes : []).map((exp) => {
            if (!exp) return null;
            const safeLoteNum = String(exp?.numero_lote ?? '').trim();
            const safeLotes = Array.isArray(lotes) ? lotes : [];
            const lote = safeLotes.find(
              (l) => String(l?.numero_lote ?? '').trim().toLowerCase() === safeLoteNum.toLowerCase()
            );
            const isVendido = isLoteMarkedSold(lote?.estado);
            const f1 = safeParseHitos(exp?.fase1_notaria, 3);
            const f2 = safeParseHitos(exp?.fase2_cbr, 3);
            const f3 = safeParseHitos(exp?.fase3_sii, 2);
            const f4 = safeParseHitos(exp?.fase4_entrega, 2);
            const totalCompleted = [...f1, ...f2, ...f3, ...f4].filter(Boolean).length;
            const progressPct = Math.round((totalCompleted / 10) * 100);

            return (
              <div
                key={exp?.id}
                className="rounded-3xl bg-white p-6 shadow-sm border border-zinc-200 dark:bg-zinc-900 dark:border-zinc-800 md:p-8 transition-all hover:shadow-md"
              >
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-zinc-100 dark:border-zinc-800">
                  <div>
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="rounded-xl bg-emerald-600 px-3 py-1 text-sm font-bold text-white">
                        Parcela #{safeLoteNum || '—'}
                      </span>
                      {getStatusBadge((exp?.estado_global ?? 'EN_NOTARIA') as EstadoGlobalVenta)}
                      {!isVendido && (
                        <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                          ⚠️ Lote liberado (Venta caída / {lote?.estado || 'Disponible'})
                        </span>
                      )}
                    </div>
                    <div className="mt-3 text-sm text-zinc-700 dark:text-zinc-300">
                      <span className="font-semibold">{exp?.comprador_nombre || 'Sin nombre'}</span> {exp?.comprador_rut ? `(RUT: ${exp.comprador_rut})` : ''} ·{' '}
                      <span className="text-emerald-600 font-semibold">{exp?.precio_uf ?? 0} UF</span> ({exp?.modalidad_pago || 'Contado'})
                    </div>
                  </div>

                  <div className="flex items-center gap-3 flex-wrap">
                    <button
                      onClick={() => setSelectedExp(exp)}
                      className="rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700 transition-all cursor-pointer"
                    >
                      📂 Gestionar 10 Hitos & Docs ({totalCompleted}/10)
                    </button>
                    {confirmingExpId === exp.id ? (
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => handleDeleteExpediente(exp.id)}
                          className="rounded-xl bg-red-600 px-3 py-2 text-xs font-semibold text-white shadow-sm hover:bg-red-700 transition-all cursor-pointer animate-pulse"
                        >
                          ⚠️ ¿Confirmar borrado definitivo?
                        </button>
                        <button
                          onClick={() => setConfirmingExpId(null)}
                          className="rounded-xl bg-zinc-200 px-3 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-300 dark:bg-zinc-800 dark:text-zinc-300 cursor-pointer"
                        >
                          Cancelar
                        </button>
                      </div>
                    ) : (
                      <button
                        onClick={() => setConfirmingExpId(exp.id)}
                        className="rounded-xl bg-red-50 hover:bg-red-100 px-4 py-2.5 text-sm font-semibold text-red-700 dark:bg-red-950/50 dark:hover:bg-red-900/60 dark:text-red-300 transition-all cursor-pointer flex items-center gap-1.5"
                      >
                        🗑️ Eliminar Expediente
                      </button>
                    )}
                  </div>
                </div>

                {/* Progress bar */}
                <div className="mt-6">
                  <div className="flex justify-between text-xs font-semibold text-zinc-600 dark:text-zinc-400 mb-1.5">
                    <span>Progreso de Escrituración y Check-in</span>
                    <span>{totalCompleted} de 10 hitos ({progressPct}%)</span>
                  </div>
                  <div className="h-3 w-full rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
                    <div
                      className="h-full bg-emerald-600 transition-all duration-500 rounded-full"
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal / Drawer for selected expedition details & 10 hitos */}
      {selectedExp && (() => {
        const modalDocs = getSafeExpedienteDocumentos(selectedExp, documentos);
        const f1Flags = safeParseHitos(selectedExp?.fase1_notaria, 3);
        const f2Flags = safeParseHitos(selectedExp?.fase2_cbr, 3);
        const f3Flags = safeParseHitos(selectedExp?.fase3_sii, 2);
        const f4Flags = safeParseHitos(selectedExp?.fase4_entrega, 2);
        const safeNum = selectedExp?.numero_lote ?? '—';
        const safeNombre = selectedExp?.comprador_nombre ?? 'Sin nombre';
        const safeRut = selectedExp?.comprador_rut || 'Sin RUT';
        const safePrecio = selectedExp?.precio_uf ?? 0;
        const safeModalidad = selectedExp?.modalidad_pago ?? 'Contado';
        const safeEstadoGlobal = (selectedExp?.estado_global ?? 'EN_NOTARIA') as EstadoGlobalVenta;

        return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs overflow-y-auto">
          <div className="w-full max-w-4xl max-h-[90vh] overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl dark:bg-zinc-900 md:p-8 space-y-6">
            <div className="flex items-center justify-between pb-4 border-b border-zinc-200 dark:border-zinc-800">
              <div>
                <h3 className="text-xl font-bold text-zinc-900 dark:text-zinc-100">
                  Expediente de Postventa · Parcela #{safeNum}
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                  Comprador: <span className="font-semibold text-zinc-700 dark:text-zinc-300">{safeNombre}</span> ({safeRut}) · {safePrecio} UF ({safeModalidad})
                </p>
              </div>
              <div className="flex items-center gap-3">
                <button
                  onClick={() => handlePrintItem(`Expediente Parcela #${safeNum} - ${safeNombre}`, `<p><strong>Comprador:</strong> ${safeNombre} (${safeRut})</p><p><strong>Precio:</strong> ${safePrecio} UF</p><p><strong>Modalidad:</strong> ${safeModalidad}</p><p><strong>Estado Global:</strong> ${safeEstadoGlobal}</p>`)}
                  className="rounded-xl border border-zinc-300 px-3 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
                >
                  🖨️ Imprimir Expediente
                </button>
                {confirmingExpId === selectedExp?.id ? (
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => handleDeleteExpediente(selectedExp.id)}
                      className="rounded-xl bg-red-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-red-700 animate-pulse cursor-pointer"
                    >
                      ⚠️ ¿Confirmar borrado?
                    </button>
                    <button
                      onClick={() => setConfirmingExpId(null)}
                      className="rounded-xl bg-zinc-200 px-2.5 py-1.5 text-xs font-semibold text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300 cursor-pointer"
                    >
                      Cancelar
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={() => selectedExp?.id !== undefined && setConfirmingExpId(selectedExp.id)}
                    className="rounded-xl bg-red-50 hover:bg-red-100 px-3 py-1.5 text-xs font-semibold text-red-700 dark:bg-red-950/50 dark:text-red-300 cursor-pointer"
                  >
                    🗑️ Eliminar
                  </button>
                )}
                <button
                  onClick={() => setSelectedExp(null)}
                  className="rounded-full p-2 text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                >
                  ✕
                </button>
              </div>
            </div>

            {/* Estado Global Select */}
            <div className="rounded-2xl bg-zinc-50 p-4 border border-zinc-200 dark:bg-zinc-800/50 dark:border-zinc-700 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-600 dark:text-zinc-400 mb-1">
                  Estado Global del Trámite
                </label>
                <select
                  value={safeEstadoGlobal}
                  onChange={(e) => handleUpdateEstadoGlobal(selectedExp, e.target.value as EstadoGlobalVenta)}
                  className="rounded-xl border border-zinc-300 bg-white px-4 py-2 text-sm font-semibold text-zinc-900 dark:bg-zinc-800 dark:border-zinc-600 dark:text-zinc-100 focus:outline-hidden"
                >
                  <option value="EN_NOTARIA">1. En Notaría</option>
                  <option value="EN_CBR">2. En Conservador de Bienes Raíces (CBR)</option>
                  <option value="INSCRITA_SII">3. Inscrita en SII</option>
                  <option value="ENTREGADA">4. Entregada en Terreno</option>
                  <option value="ARCHIVADA">5. Archivada Conforme</option>
                  <option value="REPARADA">⚠️ Reparo en CBR</option>
                </select>
              </div>
              <div className="text-xs text-zinc-500 dark:text-zinc-400">
                Última actualización: {formatSafePostventaDate(selectedExp?.updated_at)}
              </div>
            </div>

            {/* 4 Phases Checklists */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Fase 1 */}
              <div className="rounded-2xl border border-zinc-200 p-5 dark:border-zinc-800 space-y-3">
                <h4 className="font-bold text-zinc-900 dark:text-zinc-100 text-sm flex items-center gap-2">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-emerald-100 text-xs font-bold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">1</span>
                  Fase Notaría (Hitos 1 a 3)
                </h4>
                <div className="space-y-2">
                  {FASE1_HITOS.map((hito, idx) => (
                    <label key={idx} className="flex items-start gap-3 cursor-pointer text-sm text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800/50 p-2 rounded-xl">
                      <input
                        type="checkbox"
                        checked={Boolean(f1Flags?.[idx] ?? false)}
                        onChange={() => handleToggleHito(selectedExp, 'fase1_notaria', idx)}
                        className="mt-0.5 h-4 w-4 rounded border-zinc-300 text-emerald-600 focus:ring-emerald-500"
                      />
                      <span className={f1Flags?.[idx] ? 'line-through text-zinc-400 dark:text-zinc-500' : ''}>{hito}</span>
                    </label>
                  ))}
                </div>
              </div>

              {/* Fase 2 */}
              <div className="rounded-2xl border border-zinc-200 p-5 dark:border-zinc-800 space-y-3">
                <h4 className="font-bold text-zinc-900 dark:text-zinc-100 text-sm flex items-center gap-2">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-blue-100 text-xs font-bold text-blue-800 dark:bg-blue-950 dark:text-blue-300">2</span>
                  Fase Conservador CBR (Hitos 4 a 6)
                </h4>
                <div className="space-y-2">
                  {FASE2_HITOS.map((hito, idx) => (
                    <label key={idx} className="flex items-start gap-3 cursor-pointer text-sm text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800/50 p-2 rounded-xl">
                      <input
                        type="checkbox"
                        checked={Boolean(f2Flags?.[idx] ?? false)}
                        onChange={() => handleToggleHito(selectedExp, 'fase2_cbr', idx)}
                        className="mt-0.5 h-4 w-4 rounded border-zinc-300 text-emerald-600 focus:ring-emerald-500"
                      />
                      <span className={f2Flags?.[idx] ? 'line-through text-zinc-400 dark:text-zinc-500' : ''}>{hito}</span>
                    </label>
                  ))}
                </div>
              </div>

              {/* Fase 3 */}
              <div className="rounded-2xl border border-zinc-200 p-5 dark:border-zinc-800 space-y-3">
                <h4 className="font-bold text-zinc-900 dark:text-zinc-100 text-sm flex items-center gap-2">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-indigo-100 text-xs font-bold text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300">3</span>
                  Fase SII y TGR (Hitos 7 y 8)
                </h4>
                <div className="space-y-2">
                  {FASE3_HITOS.map((hito, idx) => (
                    <label key={idx} className="flex items-start gap-3 cursor-pointer text-sm text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800/50 p-2 rounded-xl">
                      <input
                        type="checkbox"
                        checked={Boolean(f3Flags?.[idx] ?? false)}
                        onChange={() => handleToggleHito(selectedExp, 'fase3_sii', idx)}
                        className="mt-0.5 h-4 w-4 rounded border-zinc-300 text-emerald-600 focus:ring-emerald-500"
                      />
                      <span className={f3Flags?.[idx] ? 'line-through text-zinc-400 dark:text-zinc-500' : ''}>{hito}</span>
                    </label>
                  ))}
                </div>
              </div>

              {/* Fase 4 */}
              <div className="rounded-2xl border border-zinc-200 p-5 dark:border-zinc-800 space-y-3">
                <h4 className="font-bold text-zinc-900 dark:text-zinc-100 text-sm flex items-center gap-2">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-emerald-100 text-xs font-bold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">4</span>
                  Fase Entrega Terreno (Hitos 9 y 10)
                </h4>
                <div className="space-y-2">
                  {FASE4_HITOS.map((hito, idx) => (
                    <label key={idx} className="flex items-start gap-3 cursor-pointer text-sm text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800/50 p-2 rounded-xl">
                      <input
                        type="checkbox"
                        checked={Boolean(f4Flags?.[idx] ?? false)}
                        onChange={() => handleToggleHito(selectedExp, 'fase4_entrega', idx)}
                        className="mt-0.5 h-4 w-4 rounded border-zinc-300 text-emerald-600 focus:ring-emerald-500"
                      />
                      <span className={f4Flags?.[idx] ? 'line-through text-zinc-400 dark:text-zinc-500' : ''}>{hito}</span>
                    </label>
                  ))}
                </div>
              </div>
            </div>

            {/* Repositorio Digital de Documentos Privados R2 */}
            <div className="space-y-4 pt-4 border-t border-zinc-200 dark:border-zinc-800">
              <h4 className="font-bold text-zinc-900 dark:text-zinc-100">
                📁 Repositorio Digital Privado R2 (Documentos del Expediente)
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {DOC_SLOTS.map((slot) => {
                  const existingDoc = modalDocs.find(
                    (d) => d?.tipo_documento === slot.tipo
                  );
                  return (
                    <div key={slot.tipo} className="rounded-2xl border border-zinc-200 p-4 dark:border-zinc-800 flex items-center justify-between gap-4">
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-zinc-900 dark:text-zinc-100 truncate">{slot.label}</p>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">{slot.desc}</p>
                        {existingDoc?.archivo_url && (
                          <a
                            href={existingDoc.archivo_url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-block mt-1 text-xs font-semibold text-emerald-600 hover:underline"
                          >
                            📄 {existingDoc?.nombre_archivo || 'documento.pdf'} (Ver PDF)
                          </a>
                        )}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <label className="cursor-pointer rounded-xl bg-zinc-100 px-3 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700 transition-all">
                          {uploadingTipo === slot.tipo ? 'Subiendo...' : existingDoc ? 'Reemplazar' : 'Subir PDF'}
                          <input
                            type="file"
                            accept="application/pdf"
                            className="hidden"
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              if (f && selectedExp?.id !== undefined) {
                                handleFileUpload(selectedExp.id, slot.tipo, f);
                              }
                            }}
                          />
                        </label>
                        {existingDoc?.id !== undefined &&
                          (confirmingDocId === existingDoc.id ? (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                disabled={deletingDocId === existingDoc.id}
                                onClick={() => selectedExp?.id !== undefined && handleDeleteDocument(selectedExp.id, existingDoc.id)}
                                className="rounded-xl bg-red-600 px-2.5 py-2 text-xs font-semibold text-white hover:bg-red-700 cursor-pointer disabled:opacity-50"
                              >
                                {deletingDocId === existingDoc.id ? 'Borrando...' : '¿Confirmar?'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmingDocId(null)}
                                className="rounded-xl bg-zinc-200 px-2 py-2 text-xs font-semibold text-zinc-700 dark:bg-zinc-700 dark:text-zinc-200 cursor-pointer"
                              >
                                No
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmingDocId(existingDoc.id)}
                              className="rounded-xl bg-red-50 px-2.5 py-2 text-xs font-semibold text-red-700 hover:bg-red-100 dark:bg-red-950/50 dark:text-red-300 cursor-pointer"
                              title="Eliminar PDF"
                            >
                              🗑️
                            </button>
                          ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {errorMsg && <div className="rounded-xl bg-red-50 p-3 text-xs text-red-700">{errorMsg}</div>}
            {successMsg && <div className="rounded-xl bg-emerald-50 p-3 text-xs text-emerald-700">{successMsg}</div>}
          </div>
        </div>
        );
      })()}
    </div>
  );
};
