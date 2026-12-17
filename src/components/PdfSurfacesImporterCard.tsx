import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronDown,
  ChevronUp,
  FileSpreadsheet,
  FileUp,
  Loader2,
  X,
} from 'lucide-react';
import type { LoteRecord } from '../types/parcela';
import { formatSquareMeters, roundTo2Decimals } from '../utils/formatters';
import {
  applyPdfColumnMapping,
  parsePdfSurfaceTable,
  type PdfColumnMapping,
  type PdfParsedTable,
  type PdfSurfaceRow,
} from '../utils/pdfSurfacesParser';

interface PdfSurfacesImporterCardProps {
  lotes: LoteRecord[];
  onBatchUpdateLotes?: (
    updates: Array<{ numero_lote: string; patch: Partial<LoteRecord> }>
  ) => Promise<number | void>;
  onSaveLote?: (numeroLote: string, patch: Partial<LoteRecord>) => Promise<void>;
}

interface MatchedPreviewRow {
  row: PdfSurfaceRow;
  matchedLote: LoteRecord | null;
  key: string;
}

const EMPTY_SURFACE_ROWS: PdfSurfaceRow[] = [];

export function PdfSurfacesImporterCard({
  lotes,
  onBatchUpdateLotes,
  onSaveLote,
}: PdfSurfacesImporterCardProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [parsing, setParsing] = useState(false);
  const [applying, setApplying] = useState(false);
  const [fileName, setFileName] = useState<string | null>(null);
  const [parsedTable, setParsedTable] = useState<PdfParsedTable | null>(null);
  const [mapping, setMapping] = useState<PdfColumnMapping>({
    lotCol: 0,
    totalCol: 1,
    servCol: 'none',
    utilCol: 'auto',
  });
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(new Set());
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const lotesByLower = useMemo(() => {
    const map = new Map<string, LoteRecord>();
    for (const l of lotes) {
      map.set(l.numero_lote.trim().toLowerCase(), l);
    }
    return map;
  }, [lotes]);

  const mappedResult = useMemo(() => {
    if (!parsedTable) return null;
    return applyPdfColumnMapping(parsedTable, mapping);
  }, [parsedTable, mapping]);

  const extractedRows = mappedResult?.rows ?? EMPTY_SURFACE_ROWS;

  const previewRows = useMemo<MatchedPreviewRow[]>(() => {
    return extractedRows.map((row) => {
      const key = row.numero_lote.trim().toLowerCase();
      return {
        row,
        matchedLote: lotesByLower.get(key) ?? null,
        key,
      };
    });
  }, [extractedRows, lotesByLower]);

  useEffect(() => {
    const initialSelected = new Set<string>();
    for (const item of previewRows) {
      if (item.matchedLote) {
        initialSelected.add(item.key);
      }
    }
    setSelectedKeys((prev) => {
      if (prev.size === initialSelected.size) {
        let identical = true;
        for (const k of initialSelected) {
          if (!prev.has(k)) {
            identical = false;
            break;
          }
        }
        if (identical) return prev;
      }
      return initialSelected;
    });
  }, [previewRows]);

  const matchedCount = useMemo(
    () => previewRows.filter((item) => item.matchedLote !== null).length,
    [previewRows]
  );

  const selectedMatchedRows = useMemo(
    () => previewRows.filter((item) => item.matchedLote !== null && selectedKeys.has(item.key)),
    [previewRows, selectedKeys]
  );

  const allMatchedSelected =
    matchedCount > 0 && selectedMatchedRows.length === matchedCount;

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setExpanded(true);
    setParsing(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    setFileName(file.name);

    try {
      const table = await parsePdfSurfaceTable(file);
      setParsedTable(table);
      setMapping(table.detectedMapping);

      if (table.rows.length === 0) {
        setErrorMsg(
          'No se detectaron filas tabulares legibles en el PDF. Verifica que el documento contenga texto seleccionable y no sea solo una imagen escaneada.'
        );
      }
    } catch (err) {
      setParsedTable(null);
      setSelectedKeys(new Set());
      setErrorMsg(
        err instanceof Error
          ? `No se pudo leer el archivo PDF: ${err.message}`
          : 'Error inesperado al procesar el archivo PDF.'
      );
    } finally {
      setParsing(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const toggleRowSelection = (key: string) => {
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  };

  const toggleAllMatched = () => {
    if (allMatchedSelected) {
      setSelectedKeys(new Set());
    } else {
      const all = new Set<string>();
      for (const item of previewRows) {
        if (item.matchedLote) {
          all.add(item.key);
        }
      }
      setSelectedKeys(all);
    }
  };

  const handleClearPreview = () => {
    setFileName(null);
    setParsedTable(null);
    setSelectedKeys(new Set());
    setErrorMsg(null);
    setSuccessMsg(null);
  };

  const handleApplyToDatabase = async () => {
    if (selectedMatchedRows.length === 0) return;

    setApplying(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    const updates = selectedMatchedRows.map(({ row, matchedLote }) => ({
      numero_lote: matchedLote!.numero_lote,
      patch: {
        superficie_m2: roundTo2Decimals(row.superficie_m2),
        superficie_servidumbre_m2: roundTo2Decimals(row.superficie_servidumbre_m2),
        superficie_util_m2: roundTo2Decimals(row.superficie_util_m2),
      },
    }));

    try {
      let updatedCount = updates.length;
      if (onBatchUpdateLotes) {
        const resultCount = await onBatchUpdateLotes(updates);
        if (typeof resultCount === 'number' && resultCount > 0) {
          updatedCount = resultCount;
        }
      } else if (onSaveLote) {
        for (const item of updates) {
          await onSaveLote(item.numero_lote, item.patch);
        }
      } else {
        throw new Error('No hay manejador configurado para actualizar lotes.');
      }

      setSuccessMsg(
        `Se actualizaron las superficies de ${updatedCount} ${
          updatedCount === 1 ? 'parcela' : 'parcelas'
        } en la base de datos. Precios, estados y roles SII se mantuvieron intactos.`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'No se pudieron actualizar las superficies en la base de datos.'
      );
    } finally {
      setApplying(false);
    }
  };

  const renderColOptionLabel = (col: { index: number; label: string; sampleValues: string[] }) => {
    const sample = col.sampleValues.length > 0 ? ` (ej: ${col.sampleValues[0]})` : '';
    return `Col ${col.index + 1}: ${col.label}${sample}`;
  };

  return (
    <div className="rounded-xl border border-zinc-200 bg-white overflow-hidden">
      <div className="px-5 py-3.5 bg-zinc-50 border-b border-zinc-200 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start sm:items-center gap-3 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-emerald-100 text-[#2D6A4F] flex items-center justify-center shrink-0">
            <FileSpreadsheet className="w-4 h-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h2 className="font-display text-sm font-bold text-zinc-900">
              Analizador Universal de Cuadro de Superficies (PDF)
            </h2>
            <p className="text-xs text-zinc-500">
              Reconstruye filas y columnas por posición (Y/X), detecta encabezados y permite mapear
              Lote, Total, Servidumbre y Útil en formato chileno.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,application/pdf"
            onChange={handleFileSelected}
            className="hidden"
          />
          <button
            type="button"
            disabled={parsing || applying}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#2D6A4F] hover:bg-[#1B4332] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
          >
            {parsing ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <FileUp className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span>{parsing ? 'Analizando PDF...' : 'Seleccionar PDF'}</span>
          </button>

          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-medium text-zinc-700 hover:text-zinc-900 bg-white border border-zinc-300 rounded-lg transition-colors cursor-pointer"
            aria-expanded={expanded}
          >
            <span>{expanded ? 'Ocultar' : 'Ver detalle'}</span>
            {expanded ? (
              <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {expanded && (
        <div className="p-5 space-y-4">
          {!fileName && !parsing && !errorMsg && (
            <div className="rounded-lg border border-dashed border-zinc-300 bg-zinc-50/70 px-4 py-5 text-center space-y-1.5">
              <p className="text-xs font-medium text-zinc-700">
                Sube cualquier cuadro de superficies en PDF para reconstruir sus filas y columnas
                directamente en el navegador.
              </p>
              <p className="text-[11px] text-zinc-500">
                Limpia prefijos como &ldquo;LOTE 1&rdquo; &rarr; &ldquo;1&rdquo;, interpreta decimales
                chilenos (10.674,72), descarta totales/hectáreas y permite asignar cada columna.
              </p>
            </div>
          )}

          {fileName && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-zinc-200 bg-zinc-50 px-4 py-2.5 text-xs">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-zinc-700">
                <span>
                  Archivo: <strong className="text-zinc-900">{fileName}</strong>
                </span>
                {parsedTable && (
                  <span className="text-zinc-500">
                    {parsedTable.pageCount}{' '}
                    {parsedTable.pageCount === 1 ? 'página' : 'páginas'} ·{' '}
                    {parsedTable.columns.length} columnas · {parsedTable.scannedLines} líneas
                  </span>
                )}
                {mappedResult && (
                  <span className="font-semibold text-[#2D6A4F]">
                    {extractedRows.length} lotes válidos · {matchedCount} coinciden en BD
                    {mappedResult.discardedSummaryCount > 0 &&
                      ` · ${mappedResult.discardedSummaryCount} resumen descartadas`}
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={handleClearPreview}
                disabled={applying || parsing}
                className="inline-flex items-center gap-1 text-xs font-medium text-zinc-500 hover:text-zinc-800 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Limpiar</span>
              </button>
            </div>
          )}

          {errorMsg && (
            <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" aria-hidden="true" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-900">
              <Check className="w-4 h-4 shrink-0 mt-0.5 text-[#2D6A4F]" aria-hidden="true" />
              <span>{successMsg}</span>
            </div>
          )}

          {parsedTable && parsedTable.columns.length > 0 && (
            <div className="rounded-lg border border-zinc-200 bg-zinc-50/80 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-zinc-800">
                  Mapeo de Columnas del PDF
                </p>
                <span className="text-[11px] text-zinc-500">
                  Ajusta los selectores si tu PDF usa un orden distinto
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-zinc-700 mb-1">
                    Columna N° Lote
                  </label>
                  <select
                    value={mapping.lotCol}
                    onChange={(e) => {
                      setSuccessMsg(null);
                      setMapping((prev) => ({ ...prev, lotCol: Number(e.target.value) }));
                    }}
                    className="w-full px-2.5 py-1.5 text-xs bg-white border border-zinc-300 rounded-lg text-zinc-900"
                  >
                    {parsedTable.columns.map((col) => (
                      <option key={col.index} value={col.index}>
                        {renderColOptionLabel(col)}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-zinc-700 mb-1">
                    Columna Sup. Total
                  </label>
                  <select
                    value={mapping.totalCol}
                    onChange={(e) => {
                      setSuccessMsg(null);
                      setMapping((prev) => ({ ...prev, totalCol: Number(e.target.value) }));
                    }}
                    className="w-full px-2.5 py-1.5 text-xs bg-white border border-zinc-300 rounded-lg text-zinc-900"
                  >
                    {parsedTable.columns.map((col) => (
                      <option key={col.index} value={col.index}>
                        {renderColOptionLabel(col)}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-zinc-700 mb-1">
                    Columna Sup. Servidumbre
                  </label>
                  <select
                    value={mapping.servCol === 'none' ? 'none' : String(mapping.servCol)}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSuccessMsg(null);
                      setMapping((prev) => ({
                        ...prev,
                        servCol: val === 'none' ? 'none' : Number(val),
                      }));
                    }}
                    className="w-full px-2.5 py-1.5 text-xs bg-white border border-zinc-300 rounded-lg text-zinc-900"
                  >
                    <option value="none">Sin columna (usar 0 m²)</option>
                    {parsedTable.columns.map((col) => (
                      <option key={col.index} value={col.index}>
                        {renderColOptionLabel(col)}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-zinc-700 mb-1">
                    Columna Sup. Útil
                  </label>
                  <select
                    value={mapping.utilCol === 'auto' ? 'auto' : String(mapping.utilCol)}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSuccessMsg(null);
                      setMapping((prev) => ({
                        ...prev,
                        utilCol: val === 'auto' ? 'auto' : Number(val),
                      }));
                    }}
                    className="w-full px-2.5 py-1.5 text-xs bg-white border border-zinc-300 rounded-lg text-zinc-900"
                  >
                    <option value="auto">
                      Calcular automáticamente: Total - Servidumbre
                    </option>
                    {parsedTable.columns.map((col) => (
                      <option key={col.index} value={col.index}>
                        {renderColOptionLabel(col)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          )}

          {parsedTable && previewRows.length === 0 && !errorMsg && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
              No se obtuvieron filas numéricas válidas con la combinación de columnas actual.
              Prueba cambiando los selectores de columna arriba.
            </div>
          )}

          {previewRows.length > 0 && (
            <>
              <div className="overflow-x-auto rounded-lg border border-zinc-200 max-h-96 overflow-y-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="sticky top-0 z-10">
                    <tr className="bg-zinc-50 border-b border-zinc-200 text-zinc-600 font-semibold">
                      <th className="px-3 py-2.5 w-10">
                        <input
                          type="checkbox"
                          checked={allMatchedSelected}
                          onChange={toggleAllMatched}
                          disabled={matchedCount === 0}
                          aria-label="Seleccionar todos los lotes coincidentes"
                          className="rounded border-zinc-300 text-[#2D6A4F] focus:ring-[#2D6A4F]"
                        />
                      </th>
                      <th className="px-3 py-2.5">Número de Lote</th>
                      <th className="px-3 py-2.5 text-right">Sup. Total (m²)</th>
                      <th className="px-3 py-2.5 text-right">Sup. Servidumbre (m²)</th>
                      <th className="px-3 py-2.5 text-right">
                        Sup. Útil (m²)
                        {mapping.utilCol === 'auto' && (
                          <span className="block text-[10px] font-normal text-[#2D6A4F]">
                            Total - Servidumbre
                          </span>
                        )}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-200">
                    {previewRows.map(({ row, matchedLote, key }) => {
                      const isMatched = matchedLote !== null;
                      const isChecked = isMatched && selectedKeys.has(key);
                      const prevTotal = matchedLote ? matchedLote.superficie_m2 : null;
                      const prevServ = matchedLote
                        ? matchedLote.superficie_servidumbre_m2 ?? 0
                        : null;
                      const prevUtil = matchedLote
                        ? Number.isFinite(matchedLote.superficie_util_m2)
                          ? matchedLote.superficie_util_m2
                          : Math.max(
                              0,
                              matchedLote.superficie_m2 - (matchedLote.superficie_servidumbre_m2 ?? 0)
                            )
                        : null;

                      return (
                        <tr
                          key={key}
                          className={
                            isMatched
                              ? isChecked
                                ? 'bg-emerald-50/35'
                                : 'bg-white'
                              : 'bg-zinc-50/70 text-zinc-500'
                          }
                        >
                          <td className="px-3 py-2.5 align-top">
                            <input
                              type="checkbox"
                              checked={isChecked}
                              disabled={!isMatched}
                              onChange={() => toggleRowSelection(key)}
                              aria-label={`Seleccionar Parcela ${row.numero_lote}`}
                              className="rounded border-zinc-300 text-[#2D6A4F] focus:ring-[#2D6A4F] disabled:opacity-40"
                            />
                          </td>
                          <td className="px-3 py-2.5 align-top">
                            <div className="font-semibold text-zinc-900">
                              Parcela #{row.numero_lote}
                            </div>
                            <div
                              className={`text-[11px] font-medium ${
                                isMatched ? 'text-emerald-700' : 'text-amber-700'
                              }`}
                            >
                              {isMatched
                                ? `Coincide · Rol ${matchedLote.rol_sii}`
                                : 'No encontrada en base de datos'}
                            </div>
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono-nums align-top">
                            <div className="font-semibold text-zinc-900">
                              {formatSquareMeters(row.superficie_m2)}
                            </div>
                            {prevTotal !== null && Math.abs(prevTotal - row.superficie_m2) > 0.009 && (
                              <div className="text-[11px] text-zinc-400">
                                Antes: {formatSquareMeters(prevTotal)}
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono-nums align-top">
                            <div className="font-semibold text-zinc-900">
                              {formatSquareMeters(row.superficie_servidumbre_m2)}
                            </div>
                            {prevServ !== null &&
                              Math.abs(prevServ - row.superficie_servidumbre_m2) > 0.009 && (
                                <div className="text-[11px] text-zinc-400">
                                  Antes: {formatSquareMeters(prevServ)}
                                </div>
                              )}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono-nums align-top">
                            <div className="font-semibold text-zinc-900">
                              {formatSquareMeters(row.superficie_util_m2)}
                            </div>
                            {prevUtil !== null && Math.abs(prevUtil - row.superficie_util_m2) > 0.009 && (
                              <div className="text-[11px] text-zinc-400">
                                Antes: {formatSquareMeters(prevUtil)}
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <p className="text-[11px] text-zinc-500">
                  Se actualizarán {selectedMatchedRows.length} de {matchedCount} lotes coincidentes
                  sin sobrescribir precios, estados ni roles SII.
                </p>

                <button
                  type="button"
                  disabled={applying || selectedMatchedRows.length === 0}
                  onClick={handleApplyToDatabase}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#2D6A4F] hover:bg-[#1B4332] disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
                >
                  {applying ? (
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Check className="w-4 h-4" aria-hidden="true" />
                  )}
                  <span>
                    {applying
                      ? 'Actualizando superficies...'
                      : 'Actualizar Superficies en Base de Datos'}
                  </span>
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
