import React, { useState } from 'react';
import type { LoteRecord, ModalidadPagoVenta } from '../types/parcela';

interface VentaExpedienteModalProps {
  isOpen: boolean;
  onClose: () => void;
  lote: LoteRecord;
  proyectoId: number;
  token: string;
  onSuccess: (updatedLotes?: LoteRecord[], soldNumeroLote?: string) => void;
}

export const VentaExpedienteModal: React.FC<VentaExpedienteModalProps> = ({
  isOpen,
  onClose,
  lote,
  proyectoId,
  token,
  onSuccess,
}) => {
  const [compradorNombre, setCompradorNombre] = useState('');
  const [compradorRut, setCompradorRut] = useState('');
  const [compradorEmail, setCompradorEmail] = useState('');
  const [compradorTelefono, setCompradorTelefono] = useState('');
  const [precioUf, setPrecioUf] = useState<number>(lote.precio_uf || 650);
  const [modalidadPago, setModalidadPago] = useState<ModalidadPagoVenta>('Contado');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!compradorNombre.trim()) {
      setErrorMsg('El nombre del comprador es obligatorio.');
      return;
    }
    setSaving(true);
    setErrorMsg('');

    try {
      const parcelaId = (lote as LoteRecord & { id?: number | string })?.id;
      const res = await fetch('/api/admin/actualizar', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          tipo: 'postventa_create',
          proyecto_id: proyectoId,
          ...(parcelaId !== undefined && parcelaId !== null && String(parcelaId).trim() !== ''
            ? { parcela_id: parcelaId }
            : {}),
          numero_lote: lote.numero_lote,
          comprador_nombre: compradorNombre.trim(),
          comprador_rut: compradorRut.trim(),
          comprador_email: compradorEmail.trim(),
          comprador_telefono: compradorTelefono.trim(),
          precio_uf: Number(precioUf),
          modalidad_pago: modalidadPago,
          estado_global: 'EN_NOTARIA',
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        throw new Error(
          data.error || data.detail || 'Error al registrar expediente de venta.'
        );
      }

      onSuccess(Array.isArray(data.lotes) ? data.lotes : undefined, lote.numero_lote);
      onClose();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Error de conexión.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
      <div className="w-full max-w-lg rounded-3xl bg-white p-6 shadow-2xl transition-all dark:bg-zinc-900 md:p-8">
        <div className="flex items-center justify-between pb-4 border-b border-zinc-200 dark:border-zinc-800">
          <div>
            <h3 className="text-xl font-bold text-zinc-900 dark:text-zinc-100">
              Registrar Venta · Parcela #{lote.numero_lote}
            </h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              Activa el expediente digital de postventa, check-in y escrituración.
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-full p-2 text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            ✕
          </button>
        </div>

        {errorMsg && (
          <div className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950/50 dark:text-red-300">
            {errorMsg}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-600 dark:text-zinc-400 mb-1">
              Nombre Completo del Comprador *
            </label>
            <input
              type="text"
              required
              value={compradorNombre}
              onChange={(e) => setCompradorNombre(e.target.value)}
              placeholder="Ej. Juan Pérez Soto"
              className="w-full rounded-xl border border-zinc-300 bg-zinc-50 px-4 py-2.5 text-sm text-zinc-900 focus:border-emerald-600 focus:bg-white focus:outline-hidden dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-600 dark:text-zinc-400 mb-1">
                RUT / Cédula
              </label>
              <input
                type="text"
                value={compradorRut}
                onChange={(e) => setCompradorRut(e.target.value)}
                placeholder="12.345.678-9"
                className="w-full rounded-xl border border-zinc-300 bg-zinc-50 px-4 py-2.5 text-sm text-zinc-900 focus:border-emerald-600 focus:bg-white focus:outline-hidden dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-600 dark:text-zinc-400 mb-1">
                Teléfono / WhatsApp
              </label>
              <input
                type="text"
                value={compradorTelefono}
                onChange={(e) => setCompradorTelefono(e.target.value)}
                placeholder="+56 9 1234 5678"
                className="w-full rounded-xl border border-zinc-300 bg-zinc-50 px-4 py-2.5 text-sm text-zinc-900 focus:border-emerald-600 focus:bg-white focus:outline-hidden dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-600 dark:text-zinc-400 mb-1">
              Correo Electrónico
            </label>
            <input
              type="email"
              value={compradorEmail}
              onChange={(e) => setCompradorEmail(e.target.value)}
              placeholder="juan.perez@correo.cl"
              className="w-full rounded-xl border border-zinc-300 bg-zinc-50 px-4 py-2.5 text-sm text-zinc-900 focus:border-emerald-600 focus:bg-white focus:outline-hidden dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-600 dark:text-zinc-400 mb-1">
                Precio Final (UF)
              </label>
              <input
                type="number"
                step="0.1"
                value={precioUf}
                onChange={(e) => setPrecioUf(Number(e.target.value))}
                className="w-full rounded-xl border border-zinc-300 bg-zinc-50 px-4 py-2.5 text-sm text-zinc-900 focus:border-emerald-600 focus:bg-white focus:outline-hidden dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-600 dark:text-zinc-400 mb-1">
                Modalidad de Pago
              </label>
              <select
                value={modalidadPago}
                onChange={(e) => setModalidadPago(e.target.value as ModalidadPagoVenta)}
                className="w-full rounded-xl border border-zinc-300 bg-zinc-50 px-4 py-2.5 text-sm text-zinc-900 focus:border-emerald-600 focus:bg-white focus:outline-hidden dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
              >
                <option value="Contado">Contado</option>
                <option value="Instrucciones Notariales">Instrucciones Notariales</option>
                <option value="Crédito Directo">Crédito Directo</option>
              </select>
            </div>
          </div>

          <div className="mt-6 flex justify-end gap-3 pt-4 border-t border-zinc-200 dark:border-zinc-800">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl px-5 py-2.5 text-sm font-medium text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-emerald-600 px-6 py-2.5 text-sm font-semibold text-white shadow-md hover:bg-emerald-700 disabled:opacity-50"
            >
              {saving ? 'Registrando...' : 'Crear Expediente y Marcar Vendida'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
