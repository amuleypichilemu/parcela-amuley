import { useState } from 'react';
import { CloudUpload, Sparkles, Upload, X } from 'lucide-react';

interface FotoRealOpcionIaModalProps {
  isOpen: boolean;
  targetTitle: string;
  currentUrl?: string;
  proyectoId?: number;
  georefParams: {
    lat: number;
    lng: number;
    cota_m: number;
    pendiente_pct: number;
    orientacion: string;
    entorno_topografia: string;
    sector?: string;
  };
  authToken: string | null;
  onClose: () => void;
  onSaveMedia: (newUrl: string) => void;
}

const SCENE_PRESETS = [
  { id: 'Vista Aérea Panorámica', label: 'Vista Aérea Panorámica' },
  { id: 'Terreno Natural y Flora Nativa', label: 'Terreno Natural y Flora Nativa' },
  { id: 'Casa Sustentable con Paneles Solares', label: 'Casa Sustentable con Paneles Solares' },
  { id: 'Luz de Atardecer y Vista', label: 'Luz de Atardecer y Vista' },
];

export function FotoRealOpcionIaModal({
  isOpen,
  targetTitle,
  currentUrl,
  proyectoId = 1,
  georefParams,
  authToken,
  onClose,
  onSaveMedia,
}: FotoRealOpcionIaModalProps) {
  const [activeMode, setActiveMode] = useState<'upload' | 'ai'>('upload');
  const [uploading, setUploading] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [savingR2, setSavingR2] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [estiloEscena, setEstiloEscena] = useState('Vista Aérea Panorámica');
  const [instruccionExtra] = useState('');
  const sectorStr = georefParams.sector || 'Alto Ramírez, Pichilemu';
  const initialPrompt = `Chilean rural land in ${sectorStr}, elevation ${georefParams.cota_m}m, slope ${georefParams.pendiente_pct}%, rolling coastal hills, native Chilean forest (boldos, quillayes), Pacific ocean horizon, sunny. Photorealistic, 8k, no text, no watermarks.`;
  const [customPrompt, setCustomPrompt] = useState(initialPrompt);

  const [previewDataUrl, setPreviewDataUrl] = useState<string | null>(null);
  const [previewBase64, setPreviewBase64] = useState<string | null>(null);
  const [previewMimeType, setPreviewMimeType] = useState<string>('image/jpeg');

  if (!isOpen) return null;

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setUploading(true);

    try {
      const reader = new FileReader();
      reader.onloadend = async () => {
        const base64Full = reader.result as string;
        const base64Data = base64Full.split(',')[1] || '';
        const res = await fetch('/api/admin/actualizar', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
          },
          body: JSON.stringify({
            tipo: 'upload_media',
            proyecto_id: proyectoId,
            filename: file.name,
            contentType: file.type || 'image/jpeg',
            base64Data,
          }),
        });
        const data = (await res.json()) as { ok?: boolean; url?: string; error?: string };
        if (!res.ok || !data.ok || !data.url) {
          throw new Error(data.error || 'Error al subir la imagen.');
        }
        setSuccessMsg('✓ Foto real subida a R2 correctamente.');
        onSaveMedia(data.url);
        setTimeout(onClose, 1000);
      };
      reader.readAsDataURL(file);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error al subir la imagen.');
      setUploading(false);
    }
  };

  const handleGenerateAi = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setGenerating(true);

    try {
      const res = await fetch('/api/admin/generar-imagen', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        },
        body: JSON.stringify({
          action: 'generate',
          proyecto_id: proyectoId,
          sector: sectorStr,
          cota_m: georefParams.cota_m,
          pendiente_pct: georefParams.pendiente_pct,
          estilo_escena: estiloEscena,
          instruccion_extra: instruccionExtra || customPrompt,
        }),
      });

      const data = (await res.json()) as {
        ok?: boolean;
        imageBase64?: string;
        mimeType?: string;
        dataUrl?: string;
        error?: string;
      };

      if (!res.ok || !data.imageBase64 || !data.dataUrl) {
        throw new Error(data.error || 'Error al generar imagen con Cloudflare Workers AI.');
      }

      setPreviewDataUrl(data.dataUrl);
      setPreviewBase64(data.imageBase64);
      setPreviewMimeType(data.mimeType || 'image/jpeg');
      setSuccessMsg('✓ Imagen generada con IA. Haz clic en "Subir a R2 y Asignar" para guardarla.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error al generar imagen con IA.');
    } finally {
      setGenerating(false);
    }
  };

  const handleSaveAiToR2 = async () => {
    if (!previewBase64) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setSavingR2(true);

    try {
      const res = await fetch('/api/admin/actualizar', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        },
        body: JSON.stringify({
          tipo: 'upload_media',
          proyecto_id: proyectoId,
          filename: `ia_render_${Date.now()}.jpg`,
          contentType: previewMimeType,
          base64Data: previewBase64,
        }),
      });

      const data = (await res.json()) as { ok?: boolean; url?: string; error?: string };
      if (!res.ok || !data.ok || !data.url) {
        throw new Error(data.error || 'Error al guardar la imagen generada en R2.');
      }

      setSuccessMsg('✓ Imagen IA subida a R2 y asignada correctamente.');
      onSaveMedia(data.url);
      setTimeout(onClose, 1000);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error al guardar en R2.');
    } finally {
      setSavingR2(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-zinc-200 shadow-2xl max-w-2xl w-full overflow-hidden flex flex-col max-h-[90vh]">
        <div className="px-6 py-4 border-b border-zinc-200 flex items-center justify-between bg-zinc-50">
          <div>
            <span className="text-[11px] font-semibold text-[#2D6A4F] uppercase tracking-wider">
              Gestión Fotográfica · Doble Modo
            </span>
            <h3 className="font-display font-bold text-zinc-900 text-base">{targetTitle}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 hover:bg-zinc-200 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-5">
          <div className="grid grid-cols-2 gap-2 p-1 bg-zinc-100 rounded-xl border border-zinc-200">
            <button
              type="button"
              onClick={() => setActiveMode('upload')}
              className={`py-2 px-4 rounded-lg text-xs font-semibold transition-colors inline-flex items-center justify-center gap-2 cursor-pointer ${
                activeMode === 'upload'
                  ? 'bg-white text-zinc-900 shadow-xs'
                  : 'text-zinc-600 hover:text-zinc-900'
              }`}
            >
              <Upload className="w-4 h-4 text-[#2D6A4F]" aria-hidden="true" />
              <span>📤 Subir Foto Real</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveMode('ai')}
              className={`py-2 px-4 rounded-lg text-xs font-semibold transition-colors inline-flex items-center justify-center gap-2 cursor-pointer ${
                activeMode === 'ai'
                  ? 'bg-[#2D6A4F] text-white shadow-xs'
                  : 'text-zinc-600 hover:text-zinc-900'
              }`}
            >
              <Sparkles className="w-4 h-4" aria-hidden="true" />
              <span>✨ Generar con IA Contextual</span>
            </button>
          </div>

          {activeMode === 'upload' ? (
            <div className="space-y-4">
              <div className="border-2 border-dashed border-zinc-300 rounded-xl p-8 text-center space-y-3 bg-zinc-50/50 hover:bg-zinc-50 transition-colors">
                <div className="w-12 h-12 rounded-full bg-emerald-50 text-[#2D6A4F] flex items-center justify-center mx-auto">
                  <Upload className="w-6 h-6" aria-hidden="true" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-zinc-900">
                    Sube una fotografía real (JPG, PNG o WebP)
                  </p>
                  <p className="text-xs text-zinc-500 mt-0.5">
                    Se subirá de forma directa y segura a Cloudflare R2 (MEDIA_BUCKET).
                  </p>
                </div>
                <label className="inline-flex items-center justify-center px-4 py-2.5 text-xs font-semibold text-white bg-[#2D6A4F] hover:bg-[#1B4332] rounded-lg shadow-xs cursor-pointer transition-colors">
                  <span>{uploading ? 'Subiendo a R2...' : 'Seleccionar Archivo'}</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    disabled={uploading}
                    onChange={handleFileUpload}
                    className="hidden"
                  />
                </label>
              </div>

              {currentUrl && (
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-zinc-700">Fotografía actual asignada:</p>
                  <div className="relative aspect-video rounded-xl overflow-hidden border border-zinc-200 bg-zinc-900">
                    <img
                      src={currentUrl}
                      alt="Actual"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1">
                    Estilo de Escena Rápido
                  </label>
                  <select
                    value={estiloEscena}
                    onChange={(e) => setEstiloEscena(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-medium border border-zinc-300 rounded-lg bg-white"
                  >
                    {SCENE_PRESETS.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1">
                    Prompt Fotorrealista Contextual (Editable)
                  </label>
                  <textarea
                    rows={4}
                    value={customPrompt}
                    onChange={(e) => setCustomPrompt(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono-nums border border-zinc-300 rounded-lg bg-white leading-relaxed"
                  />
                  <p className="text-[11px] text-zinc-500 mt-1">
                    Generado automáticamente por Cloudflare Workers AI (Flux 1 Schnell) basado en coordenadas ({georefParams.lat}, {georefParams.lng}), cota {georefParams.cota_m}m y pendiente {georefParams.pendiente_pct}%.
                  </p>
                </div>

                <button
                  type="button"
                  disabled={generating}
                  onClick={handleGenerateAi}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#2D6A4F] hover:bg-[#1B4332] disabled:opacity-60 rounded-lg shadow-xs transition-colors cursor-pointer"
                >
                  <Sparkles className="w-4 h-4" aria-hidden="true" />
                  <span>{generating ? 'Generando con Cloudflare Workers AI...' : '✨ Generar Imagen con Workers AI'}</span>
                </button>
              </div>

              {previewDataUrl && (
                <div className="space-y-3 pt-3 border-t border-zinc-200">
                  <div className="relative aspect-video rounded-xl overflow-hidden border border-zinc-200 bg-zinc-900">
                    <img
                      src={previewDataUrl}
                      alt="Generada con IA"
                      className="w-full h-full object-cover"
                    />
                  </div>

                  <button
                    type="button"
                    disabled={savingR2}
                    onClick={handleSaveAiToR2}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 text-xs font-semibold text-white bg-[#14532D] hover:bg-[#166534] disabled:opacity-60 rounded-lg shadow-xs transition-colors cursor-pointer"
                  >
                    <CloudUpload className="w-4 h-4" aria-hidden="true" />
                    <span>{savingR2 ? 'Subiendo a R2 y D1...' : '💾 Subir a R2 y Asignar'}</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {errorMsg && (
            <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800">
              {errorMsg}
            </div>
          )}

          {successMsg && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs font-medium text-emerald-900">
              {successMsg}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
