import { useEffect, useRef, useState } from 'react';
import {
  BookmarkPlus,
  CalendarCheck,
  CheckCircle2,
  Lock,
  MessageCircle,
  Pencil,
  Send,
  Sparkles,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';

export interface AsistenteParcelasProps {
  onOpenVisitasModal: () => void;
  brandName?: string;
  brandColor?: string;
  proyectoId?: number;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  isInstant?: boolean;
  capa?: 1 | 2 | 3;
}

interface MemoriaItem {
  id: number;
  categoria: string;
  pregunta_clave: string;
  variaciones: string;
  respuesta_entrenada: string;
  aprobada: number;
  valoracion: number;
  created_at: string;
}

const MEMORIA_CATEGORIAS = [
  { value: 'general', label: 'General' },
  { value: 'agua_pozo', label: 'Agua y Pozo' },
  { value: 'energia_solar', label: 'Energía y Solar' },
  { value: 'caminos', label: 'Caminos y Accesos' },
  { value: 'legal_rol', label: 'Legal y Rol Propio' },
  { value: 'precios_financiamiento', label: 'Precios y Financiamiento' },
  { value: 'ubicacion_entorno', label: 'Ubicación y Entorno' },
  { value: 'visitas', label: 'Visitas a Terreno' },
];

const QUICK_REPLIES: Array<{ label: string; answer?: string; opensVisitas?: boolean }> = [
  {
    label: 'Ubicación y cómo llegar',
    answer:
      '**Ubicación en Alto Ramírez, Pichilemu (Secano Costero)**\n- Nos encontramos en el sector rural de **Alto Ramírez**, comuna de Pichilemu, Región de O\'Higgins.\n- Cercano a **Pañul** (ruta tradicional de alfarería) y con acceso rápido hacia las **playas y servicios de Pichilemu**.\n- Puedes revisar el trazado exacto y las coordenadas en el **Plano Satelital** interactivo de esta página o usar la guía **Cómo Llegar** para abrir Google Maps o Waze.\n- ¿Te gustaría conocerlo en persona? Pulsa **Agendar visita** para ver las próximas jornadas.',
  },
  {
    label: 'Superficies (5.000 m² y 1 ha)',
    answer:
      '**Distribución de las 44 parcelas con Rol Propio**\n- El proyecto contempla **44 parcelas totales** con subdivisión aprobada por el **SAG**.\n- **19 parcelas de 5.000 m²** ideales para primera o segunda vivienda costera.\n- **25 parcelas de 1 hectárea (10.000 m²)** para quienes buscan mayor privacidad, huerta o proyecto de mayor escala.\n- El entorno integra un **humedal / acumulación natural de agua** en la parte alta y un **área de reserva natural protegida**.\n- Revisa qué unidades están disponibles directamente en el mapa interactivo.',
  },
  {
    label: 'Caminos, agua y luz',
    answer:
      '**Infraestructura y factibilidades**\n- **Caminos interiores:** Caminos interiores estabilizados con productos que no contaminan el medio ambiente, de alta durabilidad y baja emisión de polvo.\n- **Agua:** Factibilidad mediante **pozo profundo** o sistemas de acumulación domiciliaria.\n- **Electricidad:** Factibilidad eléctrica y excelente radiación para **soluciones solares autónomas** (off-grid).\n- En la ficha de cada lote del mapa puedes simular la profundidad estimada de napa y el dimensionamiento solar.',
  },
  {
    label: 'Documentación y valores',
    answer:
      '**Respaldo legal y valores**\n- Cada parcela cuenta con **Rol Propio individual** y subdivisión aprobada por el **SAG**.\n- La venta se realiza mediante **escritura pública** e inscripción en el **Conservador de Bienes Raíces (CBR) de Pichilemu**.\n- Los antecedentes legales vigentes están disponibles en la sección **Carpeta Legal** de este portal.\n- Los valores actualizados en **UF, CLP y USD** se consultan al instante en el **Plano Satelital** y puedes descargar una cotización PDF formal en segundos.',
  },
  {
    label: 'Agendar visita',
    opensVisitas: true,
    answer:
      '**Visitas a terreno en Alto Ramírez**\n- Abrí el formulario de **Visitas a Terreno** para que elijas la jornada con cupos disponibles.\n- Si no ves una fecha publicada hoy, escríbenos tu consulta aquí o en la sección **Contacto** y coordinamos un recorrido personalizado.',
  },
];

function renderBoldSegments(text: string, keyPrefix: string) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={`${keyPrefix}-b-${idx}`} className="font-semibold text-stone-900">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <span key={`${keyPrefix}-t-${idx}`}>{part}</span>;
  });
}

function SafeFormattedText({ content, isUser }: { content: string; isUser: boolean }) {
  if (isUser) {
    return <p className="whitespace-pre-wrap leading-relaxed">{content}</p>;
  }

  const lines = content.split(/\r?\n/);
  return (
    <div className="space-y-1.5 leading-relaxed">
      {lines.map((rawLine, idx) => {
        const line = rawLine.trim();
        if (!line) return <div key={`sp-${idx}`} className="h-1" />;
        if (line.startsWith('- ') || line.startsWith('• ')) {
          const itemText = line.slice(2).trim();
          return (
            <div key={`li-${idx}`} className="flex items-start gap-2 pl-0.5">
              <span
                className="mt-1.5 w-1.5 h-1.5 rounded-full shrink-0"
                style={{ backgroundColor: 'var(--brand-primary, #2D6A4F)' }}
                aria-hidden="true"
              />
              <span className="flex-1">{renderBoldSegments(itemText, `li-${idx}`)}</span>
            </div>
          );
        }
        return <p key={`p-${idx}`}>{renderBoldSegments(line, `p-${idx}`)}</p>;
      })}
    </div>
  );
}

export function AsistenteParcelas({
  onOpenVisitasModal,
  brandName = 'Parcelas Alto Ramírez',
  brandColor = '#2D6A4F',
  proyectoId,
}: AsistenteParcelasProps) {
  const safeColor = /^#[0-9A-Fa-f]{6}$/.test(brandColor) ? brandColor : '#2D6A4F';

  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      isInstant: true,
      content: `Hola, soy el asistente virtual de **${brandName}** en **Alto Ramírez, Pichilemu**.\n- Elige una pregunta rápida para obtener respuesta al instante.\n- O escribe cualquier duda sobre lotes, factibilidades, legalidad o visitas.`,
    },
  ]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);

  // Modo entrenamiento admin (clave solo en memoria React)
  const [trainModeOpen, setTrainModeOpen] = useState(false);
  const [adminKeyInput, setAdminKeyInput] = useState('');
  const [verifiedAdminKey, setVerifiedAdminKey] = useState<string | null>(null);
  const [verifyingKey, setVerifyingKey] = useState(false);
  const [trainCategoria, setTrainCategoria] = useState('general');
  const [trainTopic, setTrainTopic] = useState('');
  const [trainVariaciones, setTrainVariaciones] = useState('');
  const [trainAnswer, setTrainAnswer] = useState('');
  const [editingMemoriaId, setEditingMemoriaId] = useState<number | null>(null);
  const [memoriaItems, setMemoriaItems] = useState<MemoriaItem[]>([]);
  const [loadingMemoria, setLoadingMemoria] = useState(false);
  const [savingTrain, setSavingTrain] = useState(false);
  const [trainFeedback, setTrainFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );

  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (open && !trainModeOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, open, sending, trainModeOpen]);

  const handleQuickReply = (item: (typeof QUICK_REPLIES)[number]) => {
    if (item.opensVisitas) {
      onOpenVisitasModal();
    }
    const nowId = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const nextMsgs: ChatMessage[] = [
      { id: `u-${nowId}`, role: 'user', content: item.label, isInstant: true },
    ];
    if (item.answer) {
      nextMsgs.push({
        id: `a-${nowId}`,
        role: 'assistant',
        content: item.answer,
        isInstant: true,
      });
    }
    setMessages((prev) => [...prev, ...nextMsgs]);
  };

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || sending) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: trimmed,
    };
    const historySnapshot = messages
      .filter((m) => m.id !== 'welcome')
      .slice(-6)
      .map((m) => ({ role: m.role, content: m.content }));

    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setSending(true);

    try {
      const res = await fetch('/api/asistente', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'chat',
          message: trimmed,
          history: historySnapshot,
          ...(proyectoId ? { proyecto_id: proyectoId } : {}),
        }),
      });
      const data = (await res.json()) as { reply?: string; capa?: 2 | 3; error?: string };
      if (!res.ok || !data.reply) {
        setMessages((prev) => [
          ...prev,
          {
            id: `err-${Date.now()}`,
            role: 'assistant',
            content:
              data.error ||
              'No pude conectarme con el asistente en este momento. Puedes usar los botones rápidos o escribirnos en la sección Contacto.',
          },
        ]);
      } else {
        setMessages((prev) => [
          ...prev,
          {
            id: `a-${Date.now()}`,
            role: 'assistant',
            content: data.reply || '',
            capa: data.capa,
          },
        ]);
      }
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'assistant',
          content:
            'Parece que hay problemas de conexión. Mientras tanto, los **5 botones rápidos** funcionan al instante sin internet.',
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  const handleVerifyAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    const key = adminKeyInput.trim();
    if (!key) return;
    setVerifyingKey(true);
    setTrainFeedback(null);
    try {
      const res = await fetch('/api/asistente', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-key': key,
        },
        body: JSON.stringify({ action: 'verify_admin' }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setVerifiedAdminKey(null);
        setTrainFeedback({ type: 'err', text: data.error || 'Clave administrativa incorrecta.' });
      } else {
        setVerifiedAdminKey(key);
        setAdminKeyInput('');
        setTrainFeedback({
          type: 'ok',
          text: 'Modo Entrenamiento desbloqueado. Guarda, edita o valida respuestas oficiales en D1.',
        });
        void fetchMemoriaList(key);
      }
    } catch {
      setTrainFeedback({ type: 'err', text: 'Error de red validando la clave.' });
    } finally {
      setVerifyingKey(false);
    }
  };

  const fetchMemoriaList = async (keyToUse: string) => {
    setLoadingMemoria(true);
    try {
      const res = await fetch('/api/asistente', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-key': keyToUse,
        },
        body: JSON.stringify({ action: 'list_memoria' }),
      });
      const data = (await res.json()) as { ok?: boolean; items?: MemoriaItem[] };
      if (res.ok && data.ok && Array.isArray(data.items)) {
        setMemoriaItems(data.items);
      }
    } catch {
      // Silencioso
    } finally {
      setLoadingMemoria(false);
    }
  };

  const handleSaveTraining = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!verifiedAdminKey) return;
    const topic = trainTopic.trim();
    const answer = trainAnswer.trim();
    if (topic.length < 3 || answer.length < 5) {
      setTrainFeedback({
        type: 'err',
        text: 'Ingresa palabras clave y una respuesta oficial completa.',
      });
      return;
    }

    setSavingTrain(true);
    setTrainFeedback(null);
    try {
      const res = await fetch('/api/asistente', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-key': verifiedAdminKey,
        },
        body: JSON.stringify({
          action: 'train',
          ...(editingMemoriaId ? { id: editingMemoriaId, aprobada: 1 } : {}),
          categoria: trainCategoria.trim() || 'general',
          pregunta_clave: topic,
          variaciones: trainVariaciones.trim(),
          respuesta_entrenada: answer,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setTrainFeedback({ type: 'err', text: data.error || 'No se pudo guardar en D1.' });
      } else {
        const wasEdit = Boolean(editingMemoriaId);
        setEditingMemoriaId(null);
        setTrainCategoria('general');
        setTrainTopic('');
        setTrainVariaciones('');
        setTrainAnswer('');
        setTrainFeedback({
          type: 'ok',
          text: wasEdit
            ? 'Registro actualizado y validado en asistente_memoria.'
            : 'Respuesta oficial guardada en asistente_memoria y activa para futuras consultas.',
        });
        await fetchMemoriaList(verifiedAdminKey);
      }
    } catch {
      setTrainFeedback({ type: 'err', text: 'Error de conexión al guardar entrenamiento.' });
    } finally {
      setSavingTrain(false);
    }
  };

  const handleToggleMemoriaAprobada = async (item: MemoriaItem) => {
    if (!verifiedAdminKey) return;
    const nextAprobada = item.aprobada === 1 ? 0 : 1;
    try {
      const res = await fetch('/api/asistente', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-key': verifiedAdminKey,
        },
        body: JSON.stringify({
          action: 'train',
          id: item.id,
          categoria: item.categoria || 'general',
          pregunta_clave: item.pregunta_clave,
          variaciones: item.variaciones || '',
          respuesta_entrenada: item.respuesta_entrenada,
          aprobada: nextAprobada,
        }),
      });
      if (res.ok) {
        setMemoriaItems((prev) =>
          prev.map((m) => (m.id === item.id ? { ...m, aprobada: nextAprobada } : m))
        );
      }
    } catch {
      setTrainFeedback({ type: 'err', text: 'No se pudo actualizar el estado de validación.' });
    }
  };

  const handleDeleteMemoria = async (id: number) => {
    if (!verifiedAdminKey) return;
    try {
      const res = await fetch('/api/asistente', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-key': verifiedAdminKey,
        },
        body: JSON.stringify({ action: 'delete_memoria', id }),
      });
      if (res.ok) {
        setMemoriaItems((prev) => prev.filter((m) => m.id !== id));
        if (editingMemoriaId === id) {
          setEditingMemoriaId(null);
          setTrainCategoria('general');
          setTrainTopic('');
          setTrainVariaciones('');
          setTrainAnswer('');
        }
        setTrainFeedback({ type: 'ok', text: 'Registro eliminado de asistente_memoria.' });
      }
    } catch {
      setTrainFeedback({ type: 'err', text: 'No se pudo eliminar el registro.' });
    }
  };

  const handlePromoteChatReplyToTraining = (msgIndex: number) => {
    const assistantMsg = messages[msgIndex];
    if (!assistantMsg || assistantMsg.role !== 'assistant') return;
    const prevUserMsg = [...messages.slice(0, msgIndex)]
      .reverse()
      .find((m) => m.role === 'user');
    setEditingMemoriaId(null);
    setTrainCategoria('general');
    setTrainTopic(prevUserMsg ? prevUserMsg.content : '');
    setTrainVariaciones('');
    setTrainAnswer(assistantMsg.content);
    setTrainFeedback(null);
    setTrainModeOpen(true);
  };

  return (
    <>
      {open && (
        <section
          aria-label="Asistente Virtual de Parcelas"
          className="fixed right-4 bottom-[148px] md:bottom-[84px] z-50 w-[calc(100vw-2rem)] sm:w-[390px] max-h-[72vh] flex flex-col rounded-2xl border border-stone-200 bg-white shadow-2xl overflow-hidden"
        >
          {/* Cabecera */}
          <div
            style={{
              backgroundColor: `var(--chat-header-bg, ${safeColor})`,
              color: 'var(--brand-btn-text, #FFFFFF)',
            }}
            className="px-4 py-3 flex items-center justify-between gap-2 shrink-0 transition-colors"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-8 h-8 rounded-full bg-white/15 flex items-center justify-center shrink-0">
                <Sparkles className="w-4 h-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="font-display text-sm font-bold leading-tight truncate">
                  Asistente Virtual
                </p>
                <p className="text-[11px] text-white/85 truncate">
                  Alto Ramírez · Respuesta inmediata e IA
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setTrainModeOpen((v) => !v);
                  setTrainFeedback(null);
                }}
                title="Modo Entrenamiento Admin"
                aria-label="Modo Entrenamiento Admin"
                className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                  trainModeOpen ? 'bg-white text-stone-900' : 'text-white/90 hover:bg-white/15'
                }`}
              >
                {verifiedAdminKey ? (
                  <Unlock className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <Lock className="w-4 h-4" aria-hidden="true" />
                )}
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Cerrar asistente"
                className="p-1.5 rounded-lg text-white/90 hover:bg-white/15 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          {trainModeOpen ? (
            <div className="p-4 space-y-3.5 overflow-y-auto bg-stone-50 flex-1 text-xs">
              <div className="flex items-center justify-between gap-2">
                <p className="font-display font-bold text-stone-900 text-sm">
                  Modo Entrenamiento Admin
                </p>
                {verifiedAdminKey && (
                  <button
                    type="button"
                    onClick={() => {
                      setVerifiedAdminKey(null);
                      setTrainFeedback(null);
                    }}
                    className="text-[11px] font-semibold text-stone-500 hover:text-stone-900 underline cursor-pointer"
                  >
                    Bloquear
                  </button>
                )}
              </div>

              {!verifiedAdminKey ? (
                <form onSubmit={(e) => void handleVerifyAdmin(e)} className="space-y-3">
                  <p className="text-stone-600 leading-relaxed">
                    Ingresa la clave administrativa para agregar temas y respuestas oficiales que el
                    asistente memorizará en Cloudflare D1.
                  </p>
                  <input
                    type="password"
                    value={adminKeyInput}
                    onChange={(e) => setAdminKeyInput(e.target.value)}
                    placeholder="Clave administrativa"
                    className="w-full px-3 py-2 rounded-lg border border-stone-300 bg-white text-stone-900 text-xs focus:outline-none focus:ring-2 focus:ring-[#2D6A4F]/40"
                    required
                  />
                  <button
                    type="submit"
                    disabled={verifyingKey}
                    style={{
                      backgroundColor: `var(--chat-header-bg, ${safeColor})`,
                      color: 'var(--brand-btn-text, #FFFFFF)',
                    }}
                    className="w-full py-2 rounded-lg font-semibold hover:opacity-95 disabled:opacity-60 cursor-pointer"
                  >
                    {verifyingKey ? 'Validando...' : 'Desbloquear entrenamiento'}
                  </button>
                </form>
              ) : (
                <div className="space-y-4">
                  <form onSubmit={(e) => void handleSaveTraining(e)} className="space-y-3">
                    {editingMemoriaId && (
                      <div className="flex items-center justify-between text-[11px] bg-amber-50 border border-amber-200 text-amber-900 rounded-lg px-2.5 py-1.5">
                        <span>Editando registro #{editingMemoriaId}</span>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingMemoriaId(null);
                            setTrainCategoria('general');
                            setTrainTopic('');
                            setTrainVariaciones('');
                            setTrainAnswer('');
                          }}
                          className="font-semibold underline cursor-pointer"
                        >
                          Cancelar
                        </button>
                      </div>
                    )}
                    <div>
                      <label className="block font-semibold text-stone-700 mb-1">
                        Categoría
                      </label>
                      <select
                        value={trainCategoria}
                        onChange={(e) => setTrainCategoria(e.target.value)}
                        aria-label="Categoría de memoria"
                        className="w-full px-3 py-2 rounded-lg border border-stone-300 bg-white text-stone-900 text-xs focus:outline-none focus:ring-2 focus:ring-[#2D6A4F]/40"
                      >
                        {MEMORIA_CATEGORIAS.map((cat) => (
                          <option key={cat.value} value={cat.value}>
                            {cat.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold text-stone-700 mb-1">
                        Palabras o frases clave (separadas por coma)
                      </label>
                      <input
                        type="text"
                        value={trainTopic}
                        onChange={(e) => setTrainTopic(e.target.value)}
                        placeholder="Ej. pie minimo, financiamiento directo, cuotas"
                        className="w-full px-3 py-2 rounded-lg border border-stone-300 bg-white text-stone-900 text-xs focus:outline-none focus:ring-2 focus:ring-[#2D6A4F]/40"
                        required
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-stone-700 mb-1">
                        Variaciones / sinónimos (separados por coma)
                      </label>
                      <input
                        type="text"
                        value={trainVariaciones}
                        onChange={(e) => setTrainVariaciones(e.target.value)}
                        placeholder="Ej. napa, sondaje, noria, perforacion"
                        className="w-full px-3 py-2 rounded-lg border border-stone-300 bg-white text-stone-900 text-xs focus:outline-none focus:ring-2 focus:ring-[#2D6A4F]/40"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-stone-700 mb-1">
                        Respuesta oficial
                      </label>
                      <textarea
                        value={trainAnswer}
                        onChange={(e) => setTrainAnswer(e.target.value)}
                        rows={4}
                        placeholder="Escribe la respuesta exacta que debe usar el asistente..."
                        className="w-full px-3 py-2 rounded-lg border border-stone-300 bg-white text-stone-900 text-xs focus:outline-none focus:ring-2 focus:ring-[#2D6A4F]/40 resize-y"
                        required
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={savingTrain}
                      style={{
                        backgroundColor: `var(--chat-header-bg, ${safeColor})`,
                        color: 'var(--brand-btn-text, #FFFFFF)',
                      }}
                      className="w-full py-2 rounded-lg font-semibold hover:opacity-95 disabled:opacity-60 cursor-pointer"
                    >
                      {savingTrain
                        ? 'Guardando en D1...'
                        : editingMemoriaId
                        ? 'Actualizar respuesta oficial'
                        : 'Guardar respuesta oficial'}
                    </button>
                  </form>

                  <div className="pt-2 border-t border-stone-200 space-y-2">
                    <div className="flex items-center justify-between">
                      <p className="text-[11px] font-bold text-stone-700">
                        Memoria oficial ({memoriaItems.length})
                      </p>
                      <button
                        type="button"
                        onClick={() => void fetchMemoriaList(verifiedAdminKey)}
                        className="text-[10px] font-semibold text-[#2D6A4F] hover:underline cursor-pointer"
                      >
                        {loadingMemoria ? 'Actualizando...' : 'Refrescar'}
                      </button>
                    </div>
                    {memoriaItems.length === 0 ? (
                      <p className="text-[11px] text-stone-500">
                        Sin entradas registradas aún.
                      </p>
                    ) : (
                      <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                        {memoriaItems.map((item) => (
                          <div
                            key={item.id}
                            className="rounded-lg border border-stone-200 bg-white p-2.5 space-y-1.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[10px] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded bg-stone-100 text-stone-600 border border-stone-200">
                                {MEMORIA_CATEGORIAS.find((c) => c.value === item.categoria)?.label ||
                                  item.categoria ||
                                  'General'}
                              </span>
                            </div>
                            <p className="font-semibold text-stone-800 line-clamp-1">
                              {item.pregunta_clave}
                            </p>
                            {item.variaciones && (
                              <p className="text-[10px] text-stone-500 line-clamp-1">
                                Sinónimos: {item.variaciones}
                              </p>
                            )}
                            <p className="text-[11px] text-stone-600 line-clamp-2">
                              {item.respuesta_entrenada}
                            </p>
                            <div className="flex items-center justify-between gap-2 pt-1">
                              <button
                                type="button"
                                onClick={() => void handleToggleMemoriaAprobada(item)}
                                className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border cursor-pointer ${
                                  item.aprobada === 1
                                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                    : 'bg-amber-50 border-amber-200 text-amber-800'
                                }`}
                              >
                                {item.aprobada === 1 ? 'Aprobada' : 'Pendiente'}
                              </button>
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingMemoriaId(item.id);
                                    setTrainCategoria(item.categoria || 'general');
                                    setTrainTopic(item.pregunta_clave);
                                    setTrainVariaciones(item.variaciones || '');
                                    setTrainAnswer(item.respuesta_entrenada);
                                    setTrainFeedback(null);
                                  }}
                                  aria-label={`Editar memoria ${item.id}`}
                                  className="p-1 rounded text-stone-500 hover:text-stone-900 hover:bg-stone-100 cursor-pointer"
                                >
                                  <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteMemoria(item.id)}
                                  aria-label={`Eliminar memoria ${item.id}`}
                                  className="p-1 rounded text-rose-500 hover:text-rose-700 hover:bg-rose-50 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                </button>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {trainFeedback && (
                <div
                  className={`rounded-lg px-3 py-2 flex items-start gap-2 border ${
                    trainFeedback.type === 'ok'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : 'bg-rose-50 border-rose-200 text-rose-900'
                  }`}
                >
                  {trainFeedback.type === 'ok' && (
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-700" />
                  )}
                  <span>{trainFeedback.text}</span>
                </div>
              )}
            </div>
          ) : (
            <>
              {/* Área de mensajes + botones rápidos Nivel 1 */}
              <div className="flex-1 overflow-y-auto px-3.5 py-3 space-y-3 bg-stone-50 text-xs">
                {messages.map((msg, msgIdx) => {
                  const layerLabel =
                    msg.role === 'assistant' && msg.id !== 'welcome'
                      ? msg.capa === 2
                        ? 'Memoria oficial'
                        : msg.capa === 3
                        ? 'Asesor IA'
                        : msg.isInstant
                        ? 'Respuesta instantánea'
                        : null
                      : null;

                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${
                        msg.role === 'user' ? 'items-end' : 'items-start'
                      } gap-1`}
                    >
                      <div
                        style={
                          msg.role === 'user'
                            ? {
                                backgroundColor: `var(--chat-header-bg, ${safeColor})`,
                                color: 'var(--brand-btn-text, #FFFFFF)',
                              }
                            : undefined
                        }
                        className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 shadow-xs ${
                          msg.role === 'user'
                            ? 'rounded-br-sm'
                            : 'bg-white border border-stone-200 text-stone-700 rounded-bl-sm'
                        }`}
                      >
                        <SafeFormattedText content={msg.content} isUser={msg.role === 'user'} />
                      </div>
                      {(layerLabel || (verifiedAdminKey && msg.role === 'assistant' && msg.capa === 3)) && (
                        <div className="flex items-center gap-2 px-1.5 text-[10px] text-stone-400">
                          {layerLabel && <span>{layerLabel}</span>}
                          {verifiedAdminKey && msg.role === 'assistant' && msg.capa === 3 && (
                            <button
                              type="button"
                              onClick={() => handlePromoteChatReplyToTraining(msgIdx)}
                              className="inline-flex items-center gap-1 font-semibold hover:underline cursor-pointer"
                              style={{ color: 'var(--brand-primary, #2D6A4F)' }}
                            >
                              <BookmarkPlus className="w-3 h-3" aria-hidden="true" />
                              <span>Guardar en memoria</span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}

                {/* 5 botones rápidos (Nivel 1: 0 ms sin fetch) */}
                <div className="pt-1 space-y-1.5">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-stone-400 px-1">
                    Consultas rápidas (instantáneas)
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {QUICK_REPLIES.map((item) => (
                      <button
                        key={item.label}
                        type="button"
                        onClick={() => handleQuickReply(item)}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full border text-[11px] font-semibold transition-colors cursor-pointer ${
                          item.opensVisitas
                            ? 'bg-emerald-50 border-emerald-300 text-[#1B4332] hover:bg-emerald-100'
                            : 'bg-white border-stone-200 text-stone-700 hover:border-[#2D6A4F] hover:text-[#1B4332]'
                        }`}
                      >
                        {item.opensVisitas && (
                          <CalendarCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        )}
                        <span>{item.label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {sending && (
                  <div className="flex justify-start">
                    <div className="bg-white border border-stone-200 rounded-2xl rounded-bl-sm px-3.5 py-2 text-stone-500 text-[11px] animate-pulse">
                      Consultando información del proyecto...
                    </div>
                  </div>
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* Input Nivel 2 (IA) */}
              <form
                onSubmit={(e) => void handleSendChat(e)}
                className="p-2.5 border-t border-stone-200 bg-white flex items-center gap-2 shrink-0"
              >
                <input
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder="Escribe tu pregunta..."
                  className="flex-1 min-w-0 px-3 py-2 rounded-full border border-stone-300 bg-stone-50 text-xs text-stone-900 focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#2D6A4F]/35"
                  maxLength={1000}
                />
                <button
                  type="submit"
                  disabled={sending || !input.trim()}
                  aria-label="Enviar mensaje"
                  style={{
                    backgroundColor: `var(--chat-header-bg, ${safeColor})`,
                    color: 'var(--brand-btn-text, #FFFFFF)',
                  }}
                  className="w-9 h-9 rounded-full flex items-center justify-center shrink-0 hover:opacity-95 disabled:opacity-45 transition-opacity cursor-pointer"
                >
                  <Send className="w-4 h-4" aria-hidden="true" />
                </button>
              </form>
            </>
          )}
        </section>
      )}

      {/* Botón flotante esquina inferior derecha */}
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={open ? 'Cerrar asistente virtual' : 'Abrir asistente virtual'}
        style={{
          backgroundColor: `var(--chat-header-bg, ${safeColor})`,
          color: 'var(--brand-btn-text, #FFFFFF)',
        }}
        className="fixed right-4 bottom-[84px] md:bottom-[20px] z-50 inline-flex items-center gap-2 px-4 py-3 rounded-full text-xs sm:text-sm font-semibold shadow-xl border border-white/25 hover:opacity-95 active:scale-[0.98] transition-all cursor-pointer"
      >
        {open ? (
          <X className="w-4 h-4 shrink-0" aria-hidden="true" />
        ) : (
          <MessageCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
        )}
        <span>{open ? 'Cerrar chat' : 'Asistente'}</span>
      </button>
    </>
  );
}
