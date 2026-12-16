import { useMemo, useRef, useState } from 'react';
import { AlertTriangle, Check, FileCode2, Layers, Upload } from 'lucide-react';
import type { ParcelaFeatureCollection } from '../types/parcela';
import {
  buildGeoJsonFromCadRows,
  extractCadParcelsFromDxf,
  parseDxfFileContent,
  type CadParsedLotRow,
  type DxfParseOverview,
} from '../utils/dxfImporter';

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
  const [polygonLayer, setPolygonLayer] = useState('');
  const [textLayer, setTextLayer] = useState('');
  const [customLotNumbers, setCustomLotNumbers] = useState<Record<string, string>>({});
  const [parseError, setParseError] = useState<string | null>(null);
  const [publishing, setPublishing] = useState(false);
  const [publishMessage, setPublishMessage] = useState<string | null>(null);
  const [publishError, setPublishError] = useState<string | null>(null);

  const parsedRows: CadParsedLotRow[] = useMemo(() => {
    if (!overview || !polygonLayer) return [];
    const base = extractCadParcelsFromDxf(overview.dxf, polygonLayer, textLayer);
    return base.map((row) => ({
      ...row,
      numero_lote:
        customLotNumbers[row.tempId] !== undefined
          ? customLotNumbers[row.tempId]
          : row.numero_lote,
    }));
  }, [overview, polygonLayer, textLayer, customLotNumbers]);

  const unmatchedCount = useMemo(
    () => parsedRows.filter((r) => !r.matchedText).length,
    [parsedRows]
  );

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setParseError(null);
    setPublishMessage(null);
    setPublishError(null);
    setCustomLotNumbers({});

    try {
      const content = await file.text();
      const result = parseDxfFileContent(content);
      setFileName(file.name);
      setOverview(result);
      setPolygonLayer(result.defaultPolygonLayer);
      setTextLayer(result.defaultTextLayer);
    } catch (err) {
      setOverview(null);
      setFileName(null);
      setParseError(
        err instanceof Error ? err.message : 'No se pudo interpretar el archivo .DXF.'
      );
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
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
      setPublishMessage(
        `Plano publicado: ${count} parcelas reproyectadas a WGS84, guardadas en R2 y sincronizadas en Cloudflare D1 con sus superficies exactas.`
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
      <div className="rounded-xl border border-zinc-200 bg-white p-6 space-y-4">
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
              Sube tu archivo AutoCAD <code className="font-mono-nums text-zinc-900">.dxf</code> en
              coordenadas UTM Zona 19S. El sistema extraerá polilíneas cerradas, las cruzará con los
              textos interiores y calculará superficie y perímetro exactos.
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
          </p>
        )}

        {parseError && (
          <p className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">
            {parseError}
          </p>
        )}

        {overview && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-zinc-200">
            <div>
              <label className="flex items-center gap-1.5 text-xs font-medium text-zinc-700 mb-1.5">
                <Layers className="w-3.5 h-3.5 text-[#2D6A4F]" aria-hidden="true" />
                <span>Capa con polígonos de parcelas (polilíneas cerradas)</span>
              </label>
              <select
                value={polygonLayer}
                onChange={(e) => {
                  setPolygonLayer(e.target.value);
                  setCustomLotNumbers({});
                }}
                className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg bg-white"
              >
                {overview.layers.map((layer) => (
                  <option key={`poly-${layer.name}`} value={layer.name}>
                    {layer.name} ({layer.closedPolygonCount} polilíneas cerradas)
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="flex items-center gap-1.5 text-xs font-medium text-zinc-700 mb-1.5">
                <Layers className="w-3.5 h-3.5 text-[#2D6A4F]" aria-hidden="true" />
                <span>Capa con textos / números de lote (TEXT / MTEXT)</span>
              </label>
              <select
                value={textLayer}
                onChange={(e) => {
                  setTextLayer(e.target.value);
                  setCustomLotNumbers({});
                }}
                className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg bg-white"
              >
                {overview.layers.map((layer) => (
                  <option key={`txt-${layer.name}`} value={layer.name}>
                    {layer.name} ({layer.textCount} textos)
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}
      </div>

      {overview && (
        <div className="rounded-xl border border-zinc-200 bg-white overflow-hidden">
          <div className="px-5 py-4 border-b border-zinc-200 bg-zinc-50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-sm font-bold text-zinc-900">
                Vista Previa de Parcelas Detectadas ({parsedRows.length})
              </h3>
              <p className="text-xs text-zinc-600 mt-0.5">
                Verifica los números de lote asignados por cruce espacial, superficie y perímetro antes de publicar.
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
                {unmatchedCount} polígono(s) no tuvieron un texto interior en la capa seleccionada. Puedes editar su número de lote directamente en la tabla.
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

          {parsedRows.length === 0 ? (
            <p className="p-8 text-center text-sm text-zinc-500">
              No se encontraron polilíneas cerradas válidas en la capa «{polygonLayer}». Selecciona otra capa arriba.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-zinc-200 bg-white text-xs font-medium text-zinc-500">
                    <th className="py-3 px-4">N° Lote</th>
                    <th className="py-3 px-4">Texto CAD detectado</th>
                    <th className="py-3 px-4 text-right">Superficie (m²)</th>
                    <th className="py-3 px-4 text-right">Perímetro (m)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200 text-sm">
                  {parsedRows.map((row) => (
                    <tr key={row.tempId} className="hover:bg-zinc-50/70">
                      <td className="py-2.5 px-4">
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
                            row.matchedText
                              ? 'border-zinc-300 bg-white text-zinc-900'
                              : 'border-amber-400 bg-amber-50 text-amber-950'
                          }`}
                        />
                      </td>
                      <td className="py-2.5 px-4 text-xs text-zinc-600">
                        {row.matchedText ? (
                          <span>«{row.rawText}»</span>
                        ) : (
                          <span className="text-amber-700 font-medium">Sin texto interior</span>
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono-nums text-zinc-900">
                        {row.superficie_m2.toLocaleString('es-CL')} m²
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono-nums text-zinc-700">
                        {row.perimetro_metros.toLocaleString('es-CL', {
                          minimumFractionDigits: 1,
                          maximumFractionDigits: 1,
                        })}{' '}
                        m
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
