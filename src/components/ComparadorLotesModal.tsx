import { useEffect } from 'react';
import { FileText, MessageCircle, Scale, Trash2, X } from 'lucide-react';
import type { LoteRecord } from '../types/parcela';
import {
  formatCLP,
  formatSquareMeters,
  formatUF,
  formatUSD,
  getEstadoColors,
  roundTo2Decimals,
} from '../utils/formatters';

interface ComparadorLotesModalProps {
  open: boolean;
  lotes: LoteRecord[];
  ufRate: number;
  dolarRate: number;
  onClose: () => void;
  onRemoveLote: (numeroLote: string) => void;
  onOpenWhatsAppForLote: (numeroLote: string) => void;
  onOpenCotizacionForLote: (numeroLote: string) => void;
}

export function ComparadorLotesModal({
  open,
  lotes,
  ufRate,
  dolarRate,
  onClose,
  onRemoveLote,
  onOpenWhatsAppForLote,
  onOpenCotizacionForLote,
}: ComparadorLotesModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const activeUf = ufRate > 0 ? ufRate : 38500;
  const activeDolar = dolarRate > 0 ? dolarRate : 950;

  const computedLotes = lotes.map((l) => {
    const totalM2 = roundTo2Decimals(Number(l.superficie_m2 ?? 0));
    const servM2 = Math.max(0, roundTo2Decimals(Number(l.superficie_servidumbre_m2 ?? 0)));
    const utilM2 = Number.isFinite(Number(l.superficie_util_m2))
      ? Math.max(0, roundTo2Decimals(Number(l.superficie_util_m2)))
      : Math.max(0, roundTo2Decimals(totalM2 - servM2));

    const isMasterClp = l.precio_modo_master === 'clp';
    const clp = isMasterClp
      ? Math.round(Number(l.precio_clp || 0))
      : Math.round(Number(l.precio_uf || 0) * activeUf);
    const uf = isMasterClp
      ? roundTo2Decimals(clp / activeUf)
      : roundTo2Decimals(Number(l.precio_uf || 0));
    const usd = Math.round(clp / activeDolar);
    const ufPorM2 = totalM2 > 0 ? uf / totalM2 : 0;

    return {
      lote: l,
      totalM2,
      utilM2,
      servM2,
      uf,
      clp,
      usd,
      ufPorM2,
    };
  });

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="comparador-modal-title"
      className="fixed inset-0 z-[2100] bg-black/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
      onClick={onClose}
    >
      <div
        className="animate-spring-pop w-full max-w-6xl rounded-2xl bg-white border border-zinc-200 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="px-6 py-4 flex items-center justify-between gap-4 shrink-0"
          style={{
            backgroundColor: 'var(--brand-primary, #2D6A4F)',
            color: 'var(--brand-btn-text, #FFFFFF)',
          }}
        >
          <div className="flex items-center gap-2.5">
            <Scale className="w-5 h-5 opacity-90" aria-hidden="true" />
            <div>
              <h3 id="comparador-modal-title" className="font-display text-base font-bold">
                Comparador de Parcelas Lado a Lado ({computedLotes.length}/6)
              </h3>
              <p className="text-xs opacity-80">
                UF referencial: {formatCLP(activeUf)} · Dólar: {formatCLP(activeDolar)}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar comparador"
            className="p-1.5 rounded-lg bg-white/15 hover:bg-white/25 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-auto flex-1">
          {computedLotes.length === 0 ? (
            <div className="py-12 text-center text-sm text-zinc-500">
              No hay parcelas seleccionadas para comparar. Selecciona lotes desde el mapa usando el
              botón &ldquo;⚖️ Comparar Lote&rdquo;.
            </div>
          ) : (
            <div className="overflow-x-auto border border-zinc-200 rounded-xl">
              <table className="w-full text-xs text-left border-collapse min-w-[680px]">
                <thead>
                  <tr className="bg-zinc-50 border-b border-zinc-200">
                    <th className="py-3.5 px-4 font-semibold text-zinc-600 w-44 sticky left-0 bg-zinc-50 z-10 border-r border-zinc-200">
                      Atributo
                    </th>
                    {computedLotes.map(({ lote }) => (
                      <th key={lote.numero_lote} className="py-3.5 px-4 min-w-[165px]">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-display text-sm font-bold text-zinc-900">
                            Parcela #{lote.numero_lote}
                          </span>
                          <button
                            type="button"
                            onClick={() => onRemoveLote(lote.numero_lote)}
                            title={`Quitar Parcela #${lote.numero_lote}`}
                            className="p-1 text-zinc-400 hover:text-red-600 rounded-md transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200">
                  <tr>
                    <td className="py-2.5 px-4 font-semibold text-zinc-700 sticky left-0 bg-white border-r border-zinc-200">
                      Estado
                    </td>
                    {computedLotes.map(({ lote }) => {
                      const colors = getEstadoColors(lote.estado);
                      return (
                        <td key={lote.numero_lote} className={`py-2.5 px-4 font-bold ${colors.textClass}`}>
                          {lote.estado}
                        </td>
                      );
                    })}
                  </tr>

                  <tr className="bg-zinc-50/50">
                    <td className="py-2.5 px-4 font-semibold text-zinc-700 sticky left-0 bg-zinc-50 border-r border-zinc-200">
                      Rol SII
                    </td>
                    {computedLotes.map(({ lote }) => (
                      <td key={lote.numero_lote} className="py-2.5 px-4 font-mono-nums text-zinc-800">
                        {lote.rol_sii}
                      </td>
                    ))}
                  </tr>

                  <tr>
                    <td className="py-2.5 px-4 font-semibold text-zinc-700 sticky left-0 bg-white border-r border-zinc-200">
                      Superficie Total
                    </td>
                    {computedLotes.map(({ lote, totalM2 }) => (
                      <td key={lote.numero_lote} className="py-2.5 px-4 font-mono-nums font-bold text-zinc-900">
                        {formatSquareMeters(totalM2)}
                      </td>
                    ))}
                  </tr>

                  <tr className="bg-zinc-50/50">
                    <td className="py-2.5 px-4 font-semibold text-zinc-700 sticky left-0 bg-zinc-50 border-r border-zinc-200">
                      Superficie Útil
                    </td>
                    {computedLotes.map(({ lote, utilM2 }) => (
                      <td key={lote.numero_lote} className="py-2.5 px-4 font-mono-nums font-semibold text-[#2D6A4F]">
                        {formatSquareMeters(utilM2)}
                      </td>
                    ))}
                  </tr>

                  <tr>
                    <td className="py-2.5 px-4 font-semibold text-zinc-700 sticky left-0 bg-white border-r border-zinc-200">
                      Superficie Servidumbre
                    </td>
                    {computedLotes.map(({ lote, servM2 }) => (
                      <td key={lote.numero_lote} className="py-2.5 px-4 font-mono-nums text-zinc-700">
                        {formatSquareMeters(servM2)}
                      </td>
                    ))}
                  </tr>

                  <tr className="bg-zinc-50/50">
                    <td className="py-2.5 px-4 font-semibold text-zinc-700 sticky left-0 bg-zinc-50 border-r border-zinc-200">
                      Pendiente (%)
                    </td>
                    {computedLotes.map(({ lote }) => (
                      <td key={lote.numero_lote} className="py-2.5 px-4 font-mono-nums text-zinc-800">
                        {lote.pendiente_pct}%
                      </td>
                    ))}
                  </tr>

                  <tr>
                    <td className="py-2.5 px-4 font-semibold text-zinc-700 sticky left-0 bg-white border-r border-zinc-200">
                      Orientación Solar
                    </td>
                    {computedLotes.map(({ lote }) => (
                      <td key={lote.numero_lote} className="py-2.5 px-4 text-zinc-800">
                        {lote.orientacion}
                      </td>
                    ))}
                  </tr>

                  <tr className="bg-emerald-50/40">
                    <td className="py-2.5 px-4 font-semibold text-zinc-900 sticky left-0 bg-emerald-50/80 border-r border-zinc-200">
                      Precio en UF
                    </td>
                    {computedLotes.map(({ lote, uf }) => (
                      <td
                        key={lote.numero_lote}
                        className={`py-2.5 px-4 text-sm ${
                          lote.estado === 'Vendido'
                            ? 'font-semibold text-zinc-500'
                            : 'font-mono-nums font-bold text-[#2D6A4F]'
                        }`}
                      >
                        {lote.estado === 'Vendido' ? 'Vendido' : formatUF(uf)}
                      </td>
                    ))}
                  </tr>

                  <tr>
                    <td className="py-2.5 px-4 font-semibold text-zinc-700 sticky left-0 bg-white border-r border-zinc-200">
                      Precio en CLP
                    </td>
                    {computedLotes.map(({ lote, clp }) => (
                      <td
                        key={lote.numero_lote}
                        className={`py-2.5 px-4 ${
                          lote.estado === 'Vendido'
                            ? 'font-semibold text-zinc-500'
                            : 'font-mono-nums font-semibold text-zinc-900'
                        }`}
                      >
                        {lote.estado === 'Vendido' ? 'Vendido' : formatCLP(clp)}
                      </td>
                    ))}
                  </tr>

                  <tr className="bg-zinc-50/50">
                    <td className="py-2.5 px-4 font-semibold text-zinc-700 sticky left-0 bg-zinc-50 border-r border-zinc-200">
                      Precio en USD
                    </td>
                    {computedLotes.map(({ lote, usd }) => (
                      <td
                        key={lote.numero_lote}
                        className={`py-2.5 px-4 ${
                          lote.estado === 'Vendido'
                            ? 'font-semibold text-zinc-500'
                            : 'font-mono-nums text-zinc-700'
                        }`}
                      >
                        {lote.estado === 'Vendido' ? 'Vendido' : formatUSD(usd)}
                      </td>
                    ))}
                  </tr>

                  <tr>
                    <td className="py-2.5 px-4 font-semibold text-zinc-700 sticky left-0 bg-white border-r border-zinc-200">
                      Valor unitario (UF/m²)
                    </td>
                    {computedLotes.map(({ lote, ufPorM2 }) => (
                      <td
                        key={lote.numero_lote}
                        className={`py-2.5 px-4 ${
                          lote.estado === 'Vendido'
                            ? 'font-semibold text-zinc-500'
                            : 'font-mono-nums text-zinc-800'
                        }`}
                      >
                        {lote.estado === 'Vendido'
                          ? 'Vendido'
                          : `${ufPorM2.toLocaleString('es-CL', {
                              minimumFractionDigits: 4,
                              maximumFractionDigits: 4,
                            })} UF/m²`}
                      </td>
                    ))}
                  </tr>

                  <tr className="bg-zinc-50">
                    <td className="py-3 px-4 font-semibold text-zinc-700 sticky left-0 bg-zinc-50 border-r border-zinc-200">
                      Acciones
                    </td>
                    {computedLotes.map(({ lote }) => (
                      <td key={lote.numero_lote} className="py-3 px-4">
                        <div className="flex flex-col gap-1.5">
                          <button
                            type="button"
                            onClick={() => onOpenWhatsAppForLote(lote.numero_lote)}
                            className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold text-white bg-[#25D366] hover:bg-[#1ebe5d] rounded-md transition-colors cursor-pointer"
                          >
                            <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>WhatsApp</span>
                          </button>
                          {lote.estado === 'Disponible' && (
                            <button
                              type="button"
                              onClick={() => onOpenCotizacionForLote(lote.numero_lote)}
                              className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold text-[#2D6A4F] bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-md transition-colors cursor-pointer"
                            >
                              <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Cotización PDF</span>
                            </button>
                          )}
                        </div>
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
