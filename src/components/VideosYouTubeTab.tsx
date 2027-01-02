import { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  Film,
  Plus,
  RefreshCw,
  Save,
  Sparkles,
  Trash2,
  Tv,
  Youtube,
} from 'lucide-react';
import type { ProjectConfig, VideoPromocional } from '../types/parcela';
import {
  YOUTUBE_IFRAME_ALLOW,
  extractYouTubeVideoId,
  getYouTubeEmbedUrl,
  getYouTubeThumbnailUrl,
  getYouTubeWatchUrl,
  sortVideos,
} from '../utils/youtube';

interface VideosYouTubeTabProps {
  config: ProjectConfig;
  onSaveConfig: (patch: Partial<ProjectConfig>) => Promise<void>;
}

export function VideosYouTubeTab({ config, onSaveConfig }: VideosYouTubeTabProps) {
  const [videos, setVideos] = useState<VideoPromocional[]>(() =>
    sortVideos(config.videos_promocionales ?? [])
  );

  useEffect(() => {
    setVideos(sortVideos(config.videos_promocionales ?? []));
  }, [config.videos_promocionales]);

  // Formulario nuevo video
  const [newUrl, setNewUrl] = useState('');
  const [newTitulo, setNewTitulo] = useState('');
  const [newDescripcion, setNewDescripcion] = useState('');
  const [newIsShort, setNewIsShort] = useState(false);
  const [newEs360, setNewEs360] = useState(false);
  const [newActivo, setNewActivo] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);

  // Preview dinámico del nuevo video al escribir la URL
  const { videoId: previewVideoId, isShort: previewIsShort } = extractYouTubeVideoId(newUrl);

  const handleUrlChange = (val: string) => {
    setNewUrl(val);
    setFormError(null);
    const parsed = extractYouTubeVideoId(val);
    if (parsed.isShort) {
      setNewIsShort(true);
    }
  };

  // Estado de guardado general
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [statusIsError, setStatusIsError] = useState(false);

  // Edición inline de video existente
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitulo, setEditTitulo] = useState('');
  const [editDescripcion, setEditDescripcion] = useState('');
  const [editUrl, setEditUrl] = useState('');
  const [editIsShort, setEditIsShort] = useState(false);
  const [editEs360, setEditEs360] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const startEdit = (vid: VideoPromocional) => {
    setEditingId(vid.id);
    setEditTitulo(vid.titulo);
    setEditDescripcion(vid.descripcion ?? '');
    setEditUrl(vid.youtube_url);
    setEditIsShort(Boolean(vid.is_short));
    setEditEs360(Boolean(vid.es_360));
    setEditError(null);
    setConfirmDeleteId(null);
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditError(null);
  };

  const saveEdit = (id: string) => {
    const parsed = extractYouTubeVideoId(editUrl);
    if (!parsed.videoId) {
      setEditError('La URL o código <iframe> ingresado no corresponde a un video válido de YouTube.');
      return;
    }
    if (!editTitulo.trim()) {
      setEditError('Por favor ingresa un título para el video.');
      return;
    }

    const nextIsShort = editIsShort || parsed.isShort;
    const cleanUrl = /<iframe\b/i.test(editUrl)
      ? getYouTubeWatchUrl(parsed.videoId, nextIsShort)
      : editUrl.trim();

    setVideos((prev) =>
      prev.map((v) =>
        v.id === id
          ? {
              ...v,
              youtube_url: cleanUrl,
              video_id: parsed.videoId!,
              titulo: editTitulo.trim(),
              descripcion: editDescripcion.trim(),
              is_short: nextIsShort,
              es_360: editEs360,
            }
          : v
      )
    );
    setEditError(null);
    setEditingId(null);
  };

  const handleAddVideo = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const parsed = extractYouTubeVideoId(newUrl);
    if (!parsed.videoId) {
      setFormError(
        'Enlace no válido. Puedes pegar enlaces de YouTube (watch, youtu.be, shorts, embed, 360°), un código <iframe> completo o el ID de 11 caracteres.'
      );
      return;
    }

    if (!newTitulo.trim()) {
      setFormError('Por favor asigna un título para identificar el video.');
      return;
    }

    const nextIsShort = newIsShort || parsed.isShort;
    const cleanUrl = /<iframe\b/i.test(newUrl)
      ? getYouTubeWatchUrl(parsed.videoId, nextIsShort)
      : newUrl.trim();

    const newVideoItem: VideoPromocional = {
      id: `vid_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      youtube_url: cleanUrl,
      video_id: parsed.videoId,
      titulo: newTitulo.trim(),
      descripcion: newDescripcion.trim(),
      is_short: nextIsShort,
      es_360: newEs360,
      activo: newActivo,
      orden: videos.length + 1,
    };

    setVideos((prev) => [...prev, newVideoItem]);
    setNewUrl('');
    setNewTitulo('');
    setNewDescripcion('');
    setNewIsShort(false);
    setNewEs360(false);
    setNewActivo(true);
    setStatusMsg('Video agregado a la lista. Recuerda presionar "Guardar Cambios" para sincronizar D1.');
    setStatusIsError(false);
  };

  const handleMove = (index: number, direction: 'up' | 'down') => {
    const targetIdx = direction === 'up' ? index - 1 : index + 1;
    if (targetIdx < 0 || targetIdx >= videos.length) return;

    const copy = [...videos];
    const [moved] = copy.splice(index, 1);
    copy.splice(targetIdx, 0, moved);

    // Reasignar orden numérico correlativo
    const reordered = copy.map((v, i) => ({ ...v, orden: i + 1 }));
    setVideos(reordered);
  };

  const handleToggleActivo = (id: string) => {
    setVideos((prev) =>
      prev.map((v) => (v.id === id ? { ...v, activo: !v.activo } : v))
    );
  };

  const handleConfirmDelete = (id: string) => {
    setVideos((prev) => prev.filter((v) => v.id !== id));
    if (editingId === id) setEditingId(null);
    setConfirmDeleteId(null);
  };

  const handleSaveToDatabase = async () => {
    setSaving(true);
    setStatusMsg(null);
    setStatusIsError(false);

    try {
      await onSaveConfig({
        videos_promocionales: videos,
      });
      setStatusMsg('✓ Videos promocionales guardados correctamente en Cloudflare D1.');
      setStatusIsError(false);
    } catch (err) {
      console.error('Error al guardar videos en D1:', err);
      setStatusMsg(err instanceof Error ? err.message : 'Error al guardar los videos.');
      setStatusIsError(true);
    } finally {
      setSaving(false);
    }
  };

  const activeCount = videos.filter((v) => v.activo).length;

  return (
    <div className="space-y-6">
      {/* Cabecera de la Pestaña */}
      <div className="rounded-2xl border border-stone-200 bg-white p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 shadow-xs">
        <div className="space-y-1.5 max-w-2xl">
          <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#2D6A4F]">
            <Youtube className="w-4 h-4 text-red-600" aria-hidden="true" />
            <span>Galería Multimedia · Videos YouTube y Recorridos</span>
          </div>
          <h2 className="font-display text-xl font-bold text-zinc-900">
            Gestor de Videos Promocionales y Recorridos
          </h2>
          <p className="text-xs text-zinc-600 leading-relaxed">
            Administra los videos de YouTube que se mostrarán en la página pública. El sistema detecta
            automáticamente el ID de video y si corresponde a un formato vertical (Short), adaptando
            inteligentemente el diseño de la web según haya 0, 1, 2, 3 o 4+ videos activos.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
          <div className="px-3.5 py-2 rounded-xl bg-stone-100 border border-stone-200 text-center sm:text-left">
            <p className="text-[10px] uppercase font-bold text-stone-500">Estado de Visibilidad</p>
            <p className="text-sm font-bold text-stone-900">
              <span className={activeCount > 0 ? 'text-emerald-700' : 'text-stone-500'}>
                {activeCount} activos
              </span>{' '}
              <span className="text-stone-400 font-normal">/ {videos.length} en total</span>
            </p>
          </div>

          <button
            type="button"
            onClick={() => void handleSaveToDatabase()}
            disabled={saving}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-bold text-white bg-[#2D6A4F] hover:bg-[#1B4332] disabled:opacity-60 rounded-xl shadow-xs transition-colors cursor-pointer"
          >
            {saving ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" aria-hidden="true" />
                <span>Guardando en D1...</span>
              </>
            ) : (
              <>
                <Save className="w-4 h-4" aria-hidden="true" />
                <span>Guardar Cambios</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Alerta de Estado */}
      {statusMsg && (
        <div
          className={`p-4 rounded-xl border text-xs font-semibold flex items-center gap-2.5 ${
            statusIsError
              ? 'bg-rose-50 border-rose-200 text-rose-800'
              : 'bg-emerald-50 border-emerald-200 text-emerald-900'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{statusMsg}</span>
        </div>
      )}

      {/* Explicación de la Distribución Adaptativa */}
      <div className="rounded-xl border border-stone-200/80 bg-stone-50/70 p-4 text-xs text-stone-700 space-y-2">
        <div className="flex items-center gap-2 font-bold text-stone-900 uppercase tracking-wide text-[11px]">
          <Sparkles className="w-4 h-4 text-amber-600" aria-hidden="true" />
          <span>Comportamiento de la Distribución Inteligente en la Web:</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 pt-1">
          <div className="p-2.5 bg-white rounded-lg border border-stone-200/60">
            <span className="font-bold text-stone-900">0 videos:</span>
            <p className="text-stone-500 text-[11px] mt-0.5">Sección 100% oculta sin dejar espacios vacíos.</p>
          </div>
          <div className="p-2.5 bg-white rounded-lg border border-stone-200/60">
            <span className="font-bold text-stone-900">1 video:</span>
            <p className="text-stone-500 text-[11px] mt-0.5">Layout protagonista centrado (16:9) con título abajo.</p>
          </div>
          <div className="p-2.5 bg-white rounded-lg border border-stone-200/60">
            <span className="font-bold text-stone-900">2 videos:</span>
            <p className="text-stone-500 text-[11px] mt-0.5">Grilla simétrica de 2 columnas lado a lado.</p>
          </div>
          <div className="p-2.5 bg-white rounded-lg border border-stone-200/60">
            <span className="font-bold text-stone-900">3 o 4+ videos:</span>
            <p className="text-stone-500 text-[11px] mt-0.5">Layout asimétrico (3) o reproductor + galería interactiva (4+).</p>
          </div>
        </div>
      </div>

      {/* Formulario Agregar Nuevo Video */}
      <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-xs">
        <h3 className="font-display text-base font-bold text-stone-900 flex items-center gap-2 mb-4">
          <Plus className="w-4 h-4 text-[#2D6A4F]" aria-hidden="true" />
          <span>Agregar Nuevo Video de YouTube</span>
        </h3>

        <form onSubmit={handleAddVideo} className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Campos de texto */}
            <div className="lg:col-span-8 space-y-4">
              <div>
                <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1">
                  Enlace, código &lt;iframe&gt; o ID de YouTube <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <input
                    type="text"
                    value={newUrl}
                    onChange={(e) => handleUrlChange(e.target.value)}
                    placeholder="Ej. https://youtu.be/..., youtube.com/watch?v=..., o código <iframe ...></iframe>"
                    className="w-full px-3.5 py-2.5 pr-28 text-xs rounded-xl border border-stone-300 focus:border-[#2D6A4F] focus:ring-1 focus:ring-[#2D6A4F] outline-hidden"
                  />
                  {previewVideoId && (
                    <span className="absolute right-3 top-2.5 text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800">
                      ID: {previewVideoId}
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-stone-500 mt-1">
                  Acepta enlaces completos, móviles, acortados (youtu.be), videos 360°, Shorts, código &lt;iframe&gt; completo o ID directo de 11 caracteres.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1">
                    Título del Video <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={newTitulo}
                    onChange={(e) => setNewTitulo(e.target.value)}
                    placeholder="Ej. Recorrido Aéreo Dron · Lomas y Bosque Nativo"
                    className="w-full px-3.5 py-2 text-xs rounded-xl border border-stone-300 focus:border-[#2D6A4F] focus:ring-1 focus:ring-[#2D6A4F] outline-hidden"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1">
                    Descripción Breve (Opcional)
                  </label>
                  <input
                    type="text"
                    value={newDescripcion}
                    onChange={(e) => setNewDescripcion(e.target.value)}
                    placeholder="Ej. Vista panorámica al atardecer costero"
                    className="w-full px-3.5 py-2 text-xs rounded-xl border border-stone-300 focus:border-[#2D6A4F] focus:ring-1 focus:ring-[#2D6A4F] outline-hidden"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-6 pt-1">
                <label className="inline-flex items-center gap-2 cursor-pointer text-xs text-stone-700">
                  <input
                    type="checkbox"
                    checked={newIsShort}
                    onChange={(e) => setNewIsShort(e.target.checked)}
                    className="rounded text-[#2D6A4F] focus:ring-[#2D6A4F]"
                  />
                  <span>Formato Vertical / Short (9:16)</span>
                </label>

                <label className="inline-flex items-center gap-2 cursor-pointer text-xs text-stone-700">
                  <input
                    type="checkbox"
                    checked={newEs360}
                    onChange={(e) => setNewEs360(e.target.checked)}
                    className="rounded text-[#2D6A4F] focus:ring-[#2D6A4F]"
                  />
                  <span>Es Video 360° (muestra enlace interactivo a YouTube)</span>
                </label>

                <label className="inline-flex items-center gap-2 cursor-pointer text-xs text-stone-700">
                  <input
                    type="checkbox"
                    checked={newActivo}
                    onChange={(e) => setNewActivo(e.target.checked)}
                    className="rounded text-[#2D6A4F] focus:ring-[#2D6A4F]"
                  />
                  <span>Visible al público de inmediato</span>
                </label>
              </div>
            </div>

            {/* Vista Previa en Vivo */}
            <div className="lg:col-span-4 bg-stone-50 rounded-2xl p-4 border border-stone-200/80 flex flex-col justify-between">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-stone-500 mb-2">
                  Vista Previa del Reproductor
                </p>
                {previewVideoId ? (
                  <div
                    className={`relative overflow-hidden rounded-xl border border-stone-300 bg-stone-900 ${
                      newIsShort || previewIsShort ? 'aspect-[9/16] max-w-[160px] mx-auto' : 'aspect-video w-full'
                    }`}
                  >
                    <iframe
                      src={getYouTubeEmbedUrl(previewVideoId)}
                      title="Preview"
                      className="w-full h-full border-0"
                      allow={YOUTUBE_IFRAME_ALLOW}
                      referrerPolicy="strict-origin-when-cross-origin"
                      allowFullScreen
                    />
                  </div>
                ) : (
                  <div className="aspect-video w-full rounded-xl border-2 border-dashed border-stone-300 flex flex-col items-center justify-center text-center p-4 text-stone-400">
                    <Tv className="w-8 h-8 mb-1.5 opacity-60" aria-hidden="true" />
                    <span className="text-xs">Ingresa una URL para previsualizar</span>
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={!previewVideoId || !newTitulo.trim()}
                className="mt-4 w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-bold text-white bg-stone-900 hover:bg-stone-800 disabled:opacity-40 rounded-xl transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>Agregar Video a la Galería</span>
              </button>
            </div>
          </div>

          {formError && (
            <p className="text-xs text-red-600 font-semibold">{formError}</p>
          )}
        </form>
      </div>

      {/* Listado de Videos Configurados */}
      <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-xs space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-base font-bold text-stone-900 flex items-center gap-2">
            <Film className="w-4 h-4 text-[#2D6A4F]" aria-hidden="true" />
            <span>Videos en Galería ({videos.length})</span>
          </h3>
          <span className="text-xs text-stone-500">Usa las flechas para ordenar la jerarquía</span>
        </div>

        {videos.length === 0 ? (
          <div className="text-center py-12 px-4 border border-dashed border-stone-200 rounded-xl bg-stone-50/50">
            <Youtube className="w-10 h-10 text-stone-300 mx-auto mb-2" aria-hidden="true" />
            <p className="text-sm font-semibold text-stone-700">Aún no hay videos en la galería</p>
            <p className="text-xs text-stone-500 mt-1 max-w-sm mx-auto">
              Agrega tu primer enlace de YouTube arriba. Si no hay videos activos, la sección pública permanecerá oculta.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {videos.map((vid, idx) => {
              const isEditing = editingId === vid.id;
              const thumbUrl = getYouTubeThumbnailUrl(vid.video_id);

              if (isEditing) {
                return (
                  <div
                    key={vid.id}
                    className="p-4 rounded-xl border border-emerald-300 bg-emerald-50/40 space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-emerald-900">
                        Editando Video #{idx + 1} ({vid.video_id})
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => saveEdit(vid.id)}
                          className="px-3 py-1 bg-[#2D6A4F] text-white rounded-lg text-xs font-bold hover:bg-[#1B4332]"
                        >
                          Guardar Edición
                        </button>
                        <button
                          type="button"
                          onClick={cancelEdit}
                          className="px-3 py-1 bg-stone-200 text-stone-700 rounded-lg text-xs font-semibold hover:bg-stone-300"
                        >
                          Cancelar
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-[11px] font-bold text-stone-600 mb-1">
                          URL, &lt;iframe&gt; o ID
                        </label>
                        <div className="relative">
                          <input
                            type="text"
                            value={editUrl}
                            onChange={(e) => {
                              setEditUrl(e.target.value);
                              setEditError(null);
                            }}
                            className="w-full px-3 py-1.5 pr-24 text-xs rounded-lg border border-stone-300 bg-white"
                          />
                          {(() => {
                            const editParsed = extractYouTubeVideoId(editUrl);
                            return editParsed.videoId ? (
                              <span className="absolute right-2 top-1.5 text-[9px] font-bold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800">
                                ID: {editParsed.videoId}
                              </span>
                            ) : null;
                          })()}
                        </div>
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-stone-600 mb-1">Título</label>
                        <input
                          type="text"
                          value={editTitulo}
                          onChange={(e) => setEditTitulo(e.target.value)}
                          className="w-full px-3 py-1.5 text-xs rounded-lg border border-stone-300 bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-stone-600 mb-1">Descripción</label>
                        <input
                          type="text"
                          value={editDescripcion}
                          onChange={(e) => setEditDescripcion(e.target.value)}
                          className="w-full px-3 py-1.5 text-xs rounded-lg border border-stone-300 bg-white"
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-5">
                      <label className="inline-flex items-center gap-2 text-xs text-stone-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={editIsShort}
                          onChange={(e) => setEditIsShort(e.target.checked)}
                          className="rounded text-[#2D6A4F]"
                        />
                        <span>Formato Short / Vertical (9:16)</span>
                      </label>
                      <label className="inline-flex items-center gap-2 text-xs text-stone-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={editEs360}
                          onChange={(e) => setEditEs360(e.target.checked)}
                          className="rounded text-[#2D6A4F]"
                        />
                        <span>Es Video 360°</span>
                      </label>
                    </div>

                    {editError && (
                      <p className="text-xs text-red-600 font-semibold">{editError}</p>
                    )}
                  </div>
                );
              }

              return (
                <div
                  key={vid.id}
                  className={`p-3 sm:p-4 rounded-xl border transition-all flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 ${
                    vid.activo ? 'bg-white border-stone-200/90 shadow-xs' : 'bg-stone-50 border-stone-200 opacity-60'
                  }`}
                >
                  {/* Thumbnail y Datos */}
                  <div className="flex items-center gap-3.5 min-w-0 flex-1">
                    {/* Botones de Reordenar */}
                    <div className="flex flex-col gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleMove(idx, 'up')}
                        disabled={idx === 0}
                        title="Subir posición"
                        className="p-1 rounded bg-stone-100 hover:bg-stone-200 disabled:opacity-20 text-stone-700 cursor-pointer"
                      >
                        <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleMove(idx, 'down')}
                        disabled={idx === videos.length - 1}
                        title="Bajar posición"
                        className="p-1 rounded bg-stone-100 hover:bg-stone-200 disabled:opacity-20 text-stone-700 cursor-pointer"
                      >
                        <ArrowDown className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>

                    {/* Miniatura */}
                    <div className="relative w-24 sm:w-28 aspect-video rounded-lg overflow-hidden bg-stone-900 border border-stone-200 shrink-0">
                      <img
                        src={thumbUrl}
                        alt={vid.titulo}
                        className="w-full h-full object-cover"
                        loading="lazy"
                      />
                      {vid.is_short && (
                        <span className="absolute bottom-1 right-1 text-[8px] font-bold uppercase bg-rose-600 text-white px-1 rounded">
                          Short
                        </span>
                      )}
                    </div>

                    {/* Textos */}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 mb-0.5">
                        <span className="text-[10px] font-mono-nums font-bold px-1.5 py-0.2 rounded bg-stone-100 text-stone-600">
                          #{idx + 1}
                        </span>
                        <span
                          className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${
                            vid.activo
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-stone-200 text-stone-600'
                          }`}
                        >
                          {vid.activo ? 'Visible' : 'Oculto'}
                        </span>
                        {vid.is_short && (
                          <span className="text-[10px] font-bold text-rose-600 uppercase">
                            Vertical 9:16
                          </span>
                        )}
                        {vid.es_360 && (
                          <span className="text-[10px] font-bold text-emerald-700 uppercase">
                            Video 360°
                          </span>
                        )}
                      </div>

                      <h4 className="text-xs sm:text-sm font-bold text-stone-900 truncate">
                        {vid.titulo}
                      </h4>
                      {vid.descripcion && (
                        <p className="text-[11px] text-stone-500 truncate mt-0.5">
                          {vid.descripcion}
                        </p>
                      )}
                      <p className="text-[10px] font-mono text-stone-400 truncate mt-0.5">
                        ID: {vid.video_id}
                      </p>
                    </div>
                  </div>

                  {/* Acciones */}
                  <div className="flex items-center gap-1.5 self-end sm:self-center shrink-0">
                    <a
                      href={getYouTubeWatchUrl(vid.video_id, vid.is_short)}
                      target="_blank"
                      rel="noopener noreferrer"
                      title="Abrir en YouTube"
                      className="p-2 rounded-lg border border-stone-200 bg-stone-50 hover:bg-stone-100 text-stone-600 transition-colors"
                    >
                      <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                    </a>

                    <button
                      type="button"
                      onClick={() => handleToggleActivo(vid.id)}
                      title={vid.activo ? 'Ocultar video' : 'Mostrar video'}
                      className={`p-2 rounded-lg border transition-colors cursor-pointer ${
                        vid.activo
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                          : 'border-stone-200 bg-stone-100 text-stone-600 hover:bg-stone-200'
                      }`}
                    >
                      {vid.activo ? (
                        <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                      ) : (
                        <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => startEdit(vid)}
                      title="Editar video"
                      className="px-2.5 py-1.5 rounded-lg border border-stone-200 bg-white hover:bg-stone-50 text-xs font-semibold text-stone-700 cursor-pointer"
                    >
                      Editar
                    </button>

                    {confirmDeleteId === vid.id ? (
                      <div className="inline-flex items-center gap-1 rounded-lg border border-rose-300 bg-rose-50 px-2 py-1">
                        <span className="text-[11px] font-semibold text-rose-800">¿Eliminar?</span>
                        <button
                          type="button"
                          onClick={() => handleConfirmDelete(vid.id)}
                          className="px-2 py-0.5 rounded bg-rose-600 text-white text-[11px] font-bold hover:bg-rose-700 cursor-pointer"
                        >
                          Sí
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2 py-0.5 rounded bg-white border border-stone-200 text-stone-700 text-[11px] font-semibold hover:bg-stone-100 cursor-pointer"
                        >
                          No
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(vid.id)}
                        title="Eliminar video"
                        className="p-2 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
