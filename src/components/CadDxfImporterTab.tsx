import { useMemo, useRef, useState } from 'react';
import { AlertTriangle, Check, FileCode2, Layers, Upload } from 'lucide-react';
import type { ParcelaFeatureCollection } from '../types/parcela';
import {
  buildGeoJsonFromCadRows,
  DEFAULT_MAX_PARCELA_M2,
  DEFAULT_MIN_PARCELA_M2,
  DEFAULT_SNAP_TOLERANCE_M,
  extractCadParcelsFromDxf,
  parseDxfFileContent,
  type CadExtractResult,
  type CadParsedLotRow,
  type DxfParseOverview,
} from '../utils/dxfImporter';
import {
  formatDecimalForInput,
  formatSquareMeters,
  formatSurfaceNumber,
  parseSurfaceDecimal,
  roundTo2Decimals,
} from '../utils/formatters';

interface CadDxfImporterTabProps {
  onPublishGeoJson: (
    payload: ParcelaFeatureCollection,
    options?: { syncSuperficie?: boolean }
  ) => Promise<number>;
}

export function CadDxfImporterTab({ onPublishGeoJson }: CadDxfImporterTabProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [overview, setOverview] = useState<DxfParseOverview | null>(null);
  const [selectedPolygonLayers, setSelectedPolygonLayers] = useState<string[]>([]);
  const [selectedTextLayers, setSelectedTextLayers] = useState<string[]>([]);
  const [autoFallbackAllTextLayers, setAutoFallbackAllTextLayers] = useState(true);
  const [minAreaM2, setMinAreaM2] = useState(String(DEFAULT_MIN_PARCELA_M2));
  const [maxAreaM2, setMaxAreaM2] = useState(String(DEFAULT_MAX_PARCELA_M2));
  const [snapToleranceM, setSnapToleranceM] = useState(String(DEFAULT_SNAP_TOLERANCE_M));
  const [customLotNumbers, setCustomLotNumbers] = useState<Record<string, string>>({});
  const [customServidumbres, setCustomServidumbres] = useState<Record<string, string>>({});
  const [parseError, setParseError] = useState<string | null>(null);
  const [publishing, setPublishing] = useState(false);
  const [publishMessage, setPublishMessage] = useState<string | null>(null);
  const [publishError, setPublishError] = useState<string | null>(null);

  const extraction: CadExtractResult | null = useMemo(() => {
    if (!overview || selectedPolygonLayers.length === 0) return null;
    const parsedMin = parseSurfaceDecimal(minAreaM2);
    const parsedMax = parseSurfaceDecimal(maxAreaM2);
    const parsedSnap = parseSurfaceDecimal(snapToleranceM);
    const minVal =
      Number.isFinite(parsedMin) && parsedMin >= 0 ? parsedMin : DEFAULT_MIN_PARCELA_M2;
    const maxVal =
      Number.isFinite(parsedMax) && parsedMax > minVal
        ? parsedMax
        : Math.max(minVal + 1, DEFAULT_MAX_PARCELA_M2);
    const snapVal =
      Number.isFinite(parsedSnap) && parsedSnap >= 0.005
        ? parsedSnap
        : DEFAULT_SNAP_TOLERANCE_M;

    const result = extractCadParcelsFromDxf(
      overview.dxf,
      selectedPolygonLayers,
      selectedTextLayers,
      minVal,
      maxVal,
      snapVal,
      autoFallbackAllTextLayers
    );
    return {
      ...result,
      rows: result.rows.map((row) => {
        const rawServ =
          customServidumbres[row.tempId] !== undefined
            ? parseSurfaceDecimal(customServidumbres[row.tempId])
            : row.superficie_servidumbre_m2;
        const servidumbre =
          Number.isFinite(rawServ) && rawServ >= 0 ? roundTo2Decimals(rawServ) : 0;
        const util = Math.max(0, roundTo2Decimals(row.superficie_m2 - servidumbre));
        return {
          ...row,
          numero_lote:
            customLotNumbers[row.tempId] !== undefined
              ? customLotNumbers[row.tempId]
              : row.numero_lote,
          superficie_servidumbre_m2: servidumbre,
          superficie_util_m2: util,
        };
      }),
    };
  }, [
    overview,
    selectedPolygonLayers,
    selectedTextLayers,
    autoFallbackAllTextLayers,
    minAreaM2,
    maxAreaM2,
    snapToleranceM,
    customLotNumbers,
    customServidumbres,
  ]);

  const parsedRows: CadParsedLotRow[] = extraction?.rows ?? [];
  const stats = extraction?.stats ?? null;

  const textLayerOptions = useMemo(() => {
    if (!overview) return [];
    const withText = overview.layers.filter((l) => l.textCount > 0);
    return withText.length > 0 ? withText : overview.layers;
  }, [overview]);

  const unmatchedCount = useMemo(
    () => parsedRows.filter((r) => !r.matchedText).length,
    [parsedRows]
  );

  const sharedLotGroups = useMemo(() => {
    const map = new Map<string, { numero: string; count: number; totalArea: number }>();
    for (const row of parsedRows) {
      const num = row.numero_lote.trim();
      if (!num) continue;
      const key = num.toLowerCase();
      const prev = map.get(key);
      if (!prev) {
        map.set(key, { numero: num, count: 1, totalArea: row.superficie_m2 });
      } else {
        prev.count += 1;
        prev.totalArea = roundTo2Decimals(prev.totalArea + row.superficie_m2);
      }
    }
    return map;
  }, [parsedRows]);

  const multiPartLots = useMemo(
    () => Array.from(sharedLotGroups.values()).filter((g) => g.count > 1),
    [sharedLotGroups]
  );

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setParseError(null);
    setPublishMessage(null);
    setPublishError(null);
    setCustomLotNumbers({});
    setCustomServidumbres({});

    try {
      const content = await file.text();
      const result = parseDxfFileContent(content);
      setFileName(file.name);
      setOverview(result);
      setSelectedPolygonLayers(result.defaultPolygonLayers);
      setSelectedTextLayers(result.defaultTextLayers);
    } catch (err) {
      setOverview(null);
      setFileName(null);
      setSelectedPolygonLayers([]);
      setSelectedTextLayers([]);
      setParseError(
        err instanceof Error ? err.message : 'No se pudo interpretar el archivo .DXF.'
      );
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const togglePolygonLayer = (layerName: string) => {
    setCustomLotNumbers({});
    setSelectedPolygonLayers((prev) =>
      prev.includes(layerName)
        ? prev.filter((l) => l !== layerName)
        : [...prev, layerName]
    );
  };

  const handleSelectGeometryLayers = () => {
    if (!overview) return;
    setCustomLotNumbers({});
    setSelectedPolygonLayers(
      overview.layers.filter((l) => l.geometryTotal > 0).map((l) => l.name)
    );
  };

  const handleClearLayers = () => {
    setCustomLotNumbers({});
    setSelectedPolygonLayers([]);
  };

  const toggleTextLayer = (layerName: string) => {
    setCustomLotNumbers({});
    setSelectedTextLayers((prev) =>
      prev.includes(layerName)
        ? prev.filter((l) => l !== layerName)
        : [...prev, layerName]
    );
  };

  const handleSelectAllTextLayers = () => {
    setCustomLotNumbers({});
    setSelectedTextLayers(textLayerOptions.map((l) => l.name));
  };

  const handleClearTextLayers = () => {
    setCustomLotNumbers({});
    setSelectedTextLayers([]);
  };

  const handlePublish = async () => {
    if (parsedRows.length === 0) return;

    const emptyRow = parsedRows.find((r) => !r.numero_lote.trim());
    if (emptyRow) {
      setPublishError('Todos los polígonos deben tener un número de lote asignado.');
      return;
    }

    setPublishing(true);
    setPublishError(null);
    setPublishMessage(null);

    try {
      const geojson = buildGeoJsonFromCadRows(parsedRows);
      const count = await onPublishGeoJson(geojson, { syncSuperficie: true });
      const multiNote =
        multiPartLots.length > 0
          ? ` (${multiPartLots.map((g) => `#${g.numero} unificada como MultiPolygon de ${g.count} partes`).join(', ')})`
          : '';
      setPublishMessage(
        `Plano publicado sin errores: ${count} parcelas reconstruidas a WGS84, guardadas en D1 y R2 con sus superficies exactas${multiNote}.`
      );
    } catch (err) {
      setPublishError(
        err instanceof Error ? err.message : 'Error al publicar el plano CAD en el mapa y D1.'
      );
    } finally {
      setPublishing(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-zinc-200 bg-white p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#2D6A4F]">
              <FileCode2 className="w-4 h-4" aria-hidden="true" />
              <span>Reproyección EPSG:32719 (UTM 19S Chile) → EPSG:4326 (WGS84)</span>
            </div>
            <h2 className="font-display text-lg font-bold text-zinc-900">
              Importar Plano CAD (.DXF)
            </h2>
            <p className="text-sm text-zinc-600 max-w-2xl">
              Marca todas las capas que conforman deslindes y ejes (ej.{' '}
              <code className="font-mono-nums text-zinc-900">T-EJES SITIOS</code> +{' '}
              <code className="font-mono-nums text-zinc-900">T-CERCOS</code> +{' '}
              <code className="font-mono-nums text-zinc-900">T-SERVIDUMBRE</code>). Las unimos con
              tolerancia snap de <span className="font-mono-nums">0.05 m</span> antes de ejecutar{' '}
              <code className="font-mono-nums text-zinc-900">turf.polygonize()</code>.
            </p>
          </div>

          <div className="shrink-0">
            <input
              ref={fileInputRef}
              type="file"
              accept=".dxf,application/dxf,text/plain"
              onChange={handleFileSelected}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#2D6A4F] hover:bg-[#1B4332] rounded-lg cursor-pointer"
            >
              <Upload className="w-4 h-4" aria-hidden="true" />
              <span>{fileName ? 'Cargar otro .DXF' : 'Seleccionar archivo .DXF'}</span>
            </button>
          </div>
        </div>

        {fileName && (
          <p className="text-xs font-medium text-zinc-700 bg-zinc-50 border border-zinc-200 rounded-lg px-3 py-2">
            Archivo cargado: <span className="font-mono-nums text-zinc-900">{fileName}</span> ·{' '}
            {overview?.layers.length ?? 0} capas detectadas
            {stats
              ? ` · ${stats.layerCount} capa(s) activas · ${stats.rawSegments} trazos → ${stats.totalPolygonized} caras poligonizadas (${stats.discardedOutOfRange} descartadas fuera de rango)`
              : ''}
          </p>
        )}

        {parseError && (
          <p className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">
            {parseError}
          </p>
        )}

        {overview && (
          <div className="space-y-5 pt-3 border-t border-zinc-200">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <label className="flex items-center gap-1.5 text-xs font-medium text-zinc-700">
                  <Layers className="w-3.5 h-3.5 text-[#2D6A4F]" aria-hidden="true" />
                  <span>
                    Capas de deslindes a combinar ({selectedPolygonLayers.length} seleccionadas)
                  </span>
                </label>
                <div className="flex items-center gap-3 text-xs">
                  <button
                    type="button"
                    onClick={handleSelectGeometryLayers}
                    className="font-medium text-[#2D6A4F] hover:underline cursor-pointer"
                  >
                    Marcar todas con líneas
                  </button>
                  <button
                    type="button"
                    onClick={handleClearLayers}
                    className="text-zinc-600 hover:underline cursor-pointer"
                  >
                    Limpiar
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-56 overflow-y-auto p-3 rounded-lg border border-zinc-200 bg-zinc-50/70">
                {overview.layers.map((layer) => {
                  const checked = selectedPolygonLayers.includes(layer.name);
                  return (
                    <label
                      key={`poly-chk-${layer.name}`}
                      className={`flex items-start gap-2.5 px-3 py-2 rounded-lg border text-xs cursor-pointer transition-colors ${
                        checked
                          ? 'bg-emerald-50 border-[#2D6A4F] text-zinc-900'
                          : 'bg-white border-zinc-200 text-zinc-700 hover:border-zinc-300'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => togglePolygonLayer(layer.name)}
                        className="mt-0.5 accent-[#2D6A4F] rounded"
                      />
                      <span className="min-w-0">
                        <span className="block font-semibold truncate">{layer.name}</span>
                        <span className="block text-[11px] font-mono-nums text-zinc-500">
                          {layer.lineCount} LINE · {layer.polylineCount} POLY
                        </span>
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <label className="flex items-center gap-1.5 text-xs font-medium text-zinc-700">
                  <Layers className="w-3.5 h-3.5 text-[#2D6A4F]" aria-hidden="true" />
                  <span>
                    Capas de texto con números de lote ({selectedTextLayers.length} seleccionadas)
                  </span>
                </label>
                <div className="flex items-center gap-3 text-xs">
                  <button
                    type="button"
                    onClick={handleSelectAllTextLayers}
                    className="font-medium text-[#2D6A4F] hover:underline cursor-pointer"
                  >
                    Marcar todas con textos
                  </button>
                  <button
                    type="button"
                    onClick={handleClearTextLayers}
                    className="text-zinc-600 hover:underline cursor-pointer"
                  >
                    Limpiar
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-44 overflow-y-auto p-3 rounded-lg border border-zinc-200 bg-zinc-50/70">
                {textLayerOptions.map((layer) => {
                  const checked = selectedTextLayers.includes(layer.name);
                  return (
                    <label
                      key={`txt-chk-${layer.name}`}
                      className={`flex items-start gap-2.5 px-3 py-2 rounded-lg border text-xs cursor-pointer transition-colors ${
                        checked
                          ? 'bg-emerald-50 border-[#2D6A4F] text-zinc-900'
                          : 'bg-white border-zinc-200 text-zinc-700 hover:border-zinc-300'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleTextLayer(layer.name)}
                        className="mt-0.5 accent-[#2D6A4F] rounded"
                      />
                      <span className="min-w-0">
                        <span className="block font-semibold truncate">{layer.name}</span>
                        <span className="block text-[11px] font-mono-nums text-zinc-500">
                          {layer.textCount} textos / MTEXT / bloques
                        </span>
                      </span>
                    </label>
                  );
                })}
              </div>

              <label className="mt-2.5 inline-flex items-center gap-2 text-xs text-zinc-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoFallbackAllTextLayers}
                  onChange={(e) => {
                    setAutoFallbackAllTextLayers(e.target.checked);
                    setCustomLotNumbers({});
                  }}
                  className="accent-[#2D6A4F] rounded"
                />
                <span>
                  Buscar automáticamente en todas las capas de texto del .DXF si un polígono no
                  tiene coincidencia en las capas marcadas
                </span>
              </label>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1.5">
                  Snap tolerancia UTM (m)
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={snapToleranceM}
                  onChange={(e) => setSnapToleranceM(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono-nums border border-zinc-300 rounded-lg bg-white"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1.5">
                  Superficie mínima (m²)
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={minAreaM2}
                  onChange={(e) => setMinAreaM2(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono-nums border border-zinc-300 rounded-lg bg-white"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1.5">
                  Superficie máxima (m²)
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={maxAreaM2}
                  onChange={(e) => setMaxAreaM2(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono-nums border border-zinc-300 rounded-lg bg-white"
                />
              </div>
            </div>
          </div>
        )}
      </div>

      {overview && (
        <div className="rounded-xl border border-zinc-200 bg-white overflow-hidden">
          <div className="px-5 py-4 border-b border-zinc-200 bg-zinc-50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-sm font-bold text-zinc-900">
                Vista Previa de Parcelas Poligonizadas ({parsedRows.length})
              </h3>
              <p className="text-xs text-zinc-600 mt-0.5">
                Snap <span className="font-mono-nums">{snapToleranceM} m</span> · Extracción{' '}
                <code className="font-mono-nums">LOTE X</code> en MTEXT multilínea · Rango{' '}
                <span className="font-mono-nums">
                  {formatSurfaceNumber(
                    Number.isFinite(parseSurfaceDecimal(minAreaM2))
                      ? parseSurfaceDecimal(minAreaM2)
                      : DEFAULT_MIN_PARCELA_M2
                  )}
                </span>
                –
                <span className="font-mono-nums">
                  {formatSurfaceNumber(
                    Number.isFinite(parseSurfaceDecimal(maxAreaM2))
                      ? parseSurfaceDecimal(maxAreaM2)
                      : DEFAULT_MAX_PARCELA_M2
                  )}
                </span>{' '}
                m²
                {stats && stats.matchedFallbackCount > 0
                  ? ` · ${stats.matchedFallbackCount} asignada(s) desde otra capa de texto`
                  : ''}
                .
              </p>
            </div>

            <button
              type="button"
              onClick={handlePublish}
              disabled={publishing || parsedRows.length === 0}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#2D6A4F] hover:bg-[#1B4332] disabled:opacity-60 rounded-lg cursor-pointer shrink-0"
            >
              <Check className="w-4 h-4" aria-hidden="true" />
              <span>
                {publishing ? 'Publicando plano...' : 'Publicar en Mapa y Base de Datos'}
              </span>
            </button>
          </div>

          {unmatchedCount > 0 && (
            <div className="px-5 py-2.5 bg-amber-50 border-b border-amber-200 flex items-center gap-2 text-xs text-amber-900">
              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" aria-hidden="true" />
              <span>
                {unmatchedCount} polígono(s) no tuvieron etiqueta válida en su interior. Puedes
                editar su número de lote directamente en la tabla.
              </span>
            </div>
          )}

          {multiPartLots.length > 0 && (
            <div className="px-5 py-2.5 bg-emerald-50 border-b border-emerald-200 flex items-start gap-2 text-xs text-emerald-950">
              <Layers className="w-4 h-4 text-[#2D6A4F] shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                <strong>Parcelas divididas detectadas (MultiPolygon):</strong>{' '}
                {multiPartLots
                  .map(
                    (g) =>
                      `#${g.numero} (${g.count} partes · ${formatSquareMeters(g.totalArea)} combinados)`
                  )
                  .join(' · ')}
                . Al publicar se unificarán automáticamente en una única ficha de base de datos.
              </span>
            </div>
          )}

          {publishMessage && (
            <p className="px-5 py-3 text-xs font-medium text-emerald-900 bg-emerald-50 border-b border-emerald-200">
              {publishMessage}
            </p>
          )}
          {publishError && (
            <p className="px-5 py-3 text-xs font-medium text-red-800 bg-red-50 border-b border-red-200">
              {publishError}
            </p>
          )}

          {selectedPolygonLayers.length === 0 ? (
            <p className="p-8 text-center text-sm text-zinc-500">
              Marca al menos una capa de deslindes arriba (por ejemplo{' '}
              <code className="font-mono-nums">T-CERCOS</code> o{' '}
              <code className="font-mono-nums">T-EJES</code>) para generar las parcelas.
            </p>
          ) : parsedRows.length === 0 ? (
            <p className="p-8 text-center text-sm text-zinc-500">
              No se reconstuyeron parcelas dentro del rango ({minAreaM2}–{maxAreaM2} m²) con las
              capas seleccionadas. Prueba combinando otras capas de deslindes o ajustando el rango.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-zinc-200 bg-white text-xs font-medium text-zinc-500">
                    <th className="py-3 px-4">N° Lote</th>
                    <th className="py-3 px-4">Texto CAD asignado</th>
                    <th className="py-3 px-4 text-right">Sup. Total (m²)</th>
                    <th className="py-3 px-4 text-right">Servidumbre (m²)</th>
                    <th className="py-3 px-4 text-right">Sup. Útil (m²)</th>
                    <th className="py-3 px-4 text-right">Perímetro (m)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200 text-sm">
                  {parsedRows.map((row) => {
                    const groupInfo = sharedLotGroups.get(row.numero_lote.trim().toLowerCase());
                    const isMultiPart = Boolean(groupInfo && groupInfo.count > 1);
                    return (
                    <tr key={row.tempId} className="hover:bg-zinc-50/70">
                      <td className="py-2.5 px-4">
                        <div className="flex flex-col gap-1">
                          <input
                            type="text"
                            value={row.numero_lote}
                            onChange={(e) =>
                              setCustomLotNumbers((prev) => ({
                                ...prev,
                                [row.tempId]: e.target.value,
                              }))
                            }
                            aria-label={`Número de lote para ${row.tempId}`}
                            className={`w-28 px-2.5 py-1 text-sm font-mono-nums font-semibold border rounded-md ${
                              isMultiPart
                                ? 'border-[#2D6A4F] bg-emerald-50/60 text-[#1B4332]'
                                : row.matchedText
                                ? 'border-zinc-300 bg-white text-zinc-900'
                                : 'border-amber-400 bg-amber-50 text-amber-950'
                            }`}
                          />
                          {isMultiPart && groupInfo && (
                            <span className="text-[10px] font-semibold text-[#2D6A4F]">
                              {groupInfo.count} partes → MultiPolygon
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-2.5 px-4 text-xs text-zinc-600">
                        {row.matchedText ? (
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span>«{row.rawText}»</span>
                            {row.textLayerMatched && (
                              <span className="text-[11px] font-mono-nums text-zinc-400">
                                ({row.textLayerMatched}
                                {row.matchedViaFallback ? ' · auto' : ''})
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-amber-700 font-medium">Sin etiqueta válida</span>
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono-nums text-zinc-900">
                        {formatSquareMeters(row.superficie_m2)}
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        <input
                          type="text"
                          inputMode="decimal"
                          placeholder="0 o 642,2"
                          value={
                            customServidumbres[row.tempId] !== undefined
                              ? customServidumbres[row.tempId]
                              : formatDecimalForInput(row.superficie_servidumbre_m2)
                          }
                          onChange={(e) =>
                            setCustomServidumbres((prev) => ({
                              ...prev,
                              [row.tempId]: e.target.value,
                            }))
                          }
                          aria-label={`Servidumbre m² para ${row.numero_lote}`}
                          className="w-24 px-2 py-1 text-right text-sm font-mono-nums border border-zinc-300 rounded-md bg-white"
                        />
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono-nums font-semibold text-[#2D6A4F]">
                        {formatSquareMeters(row.superficie_util_m2)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono-nums text-zinc-700">
                        {row.perimetro_metros.toLocaleString('es-CL', {
                          minimumFractionDigits: 1,
                          maximumFractionDigits: 1,
                        })}{' '}
                        m
                      </td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
