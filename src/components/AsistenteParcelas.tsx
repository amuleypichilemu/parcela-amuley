import { useEffect, useRef, useState } from 'react';
import {
  CalendarCheck,
  CheckCircle2,
  Lock,
  MessageCircle,
  Send,
  Sparkles,
  Unlock,
  X,
} from 'lucide-react';

export interface AsistenteParcelasProps {
  onOpenVisitasModal: () => void;
  brandName?: string;
  brandColor?: string;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  isInstant?: boolean;
}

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
    label: 'Caminos (Ecoroad), agua y luz',
    answer:
      '**Infraestructura y factibilidades**\n- **Caminos interiores:** Trazado estabilizado ecológicamente con tecnología **Ecoroad**, respetando el suelo del Secano Costero.\n- **Agua:** Factibilidad mediante **pozo profundo** o sistemas de acumulación domiciliaria.\n- **Electricidad:** Factibilidad eléctrica y excelente radiación para **soluciones solares autónomas** (off-grid).\n- En la ficha de cada lote del mapa puedes simular la profundidad estimada de napa y el dimensionamiento solar.',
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
                className="mt-1.5 w-1.5 h-1.5 rounded-full bg-[#2D6A4F] shrink-0"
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
  const [trainTopic, setTrainTopic] = useState('');
  const [trainAnswer, setTrainAnswer] = useState('');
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
        }),
      });
      const data = (await res.json()) as { reply?: string; error?: string };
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
          text: 'Modo Entrenamiento desbloqueado. Guarda respuestas oficiales en D1.',
        });
      }
    } catch {
      setTrainFeedback({ type: 'err', text: 'Error de red validando la clave.' });
    } finally {
      setVerifyingKey(false);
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
        text: 'Ingresa un tema/pregunta clave y una respuesta oficial completa.',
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
          pregunta_clave: topic,
          respuesta_entrenada: answer,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setTrainFeedback({ type: 'err', text: data.error || 'No se pudo guardar en D1.' });
      } else {
        setTrainTopic('');
        setTrainAnswer('');
        setTrainFeedback({
          type: 'ok',
          text: 'Respuesta oficial guardada en asistente_memoria y activa para futuras consultas.',
        });
      }
    } catch {
      setTrainFeedback({ type: 'err', text: 'Error de conexión al guardar entrenamiento.' });
    } finally {
      setSavingTrain(false);
    }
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
            style={{ backgroundColor: safeColor }}
            className="px-4 py-3 text-white flex items-center justify-between gap-2 shrink-0"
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
                    style={{ backgroundColor: safeColor }}
                    className="w-full py-2 rounded-lg text-white font-semibold hover:opacity-95 disabled:opacity-60 cursor-pointer"
                  >
                    {verifyingKey ? 'Validando...' : 'Desbloquear entrenamiento'}
                  </button>
                </form>
              ) : (
                <form onSubmit={(e) => void handleSaveTraining(e)} className="space-y-3">
                  <div>
                    <label className="block font-semibold text-stone-700 mb-1">
                      Tema o pregunta clave
                    </label>
                    <input
                      type="text"
                      value={trainTopic}
                      onChange={(e) => setTrainTopic(e.target.value)}
                      placeholder="Ej. Financiamiento directo o pie mínimo"
                      className="w-full px-3 py-2 rounded-lg border border-stone-300 bg-white text-stone-900 text-xs focus:outline-none focus:ring-2 focus:ring-[#2D6A4F]/40"
                      required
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
                    style={{ backgroundColor: safeColor }}
                    className="w-full py-2 rounded-lg text-white font-semibold hover:opacity-95 disabled:opacity-60 cursor-pointer"
                  >
                    {savingTrain ? 'Guardando en D1...' : 'Guardar respuesta oficial'}
                  </button>
                </form>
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
                {messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                  >
                    <div
                      style={msg.role === 'user' ? { backgroundColor: safeColor } : undefined}
                      className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 shadow-xs ${
                        msg.role === 'user'
                          ? 'text-white rounded-br-sm'
                          : 'bg-white border border-stone-200 text-stone-700 rounded-bl-sm'
                      }`}
                    >
                      <SafeFormattedText content={msg.content} isUser={msg.role === 'user'} />
                    </div>
                  </div>
                ))}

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
                  style={{ backgroundColor: safeColor }}
                  className="w-9 h-9 rounded-full text-white flex items-center justify-center shrink-0 hover:opacity-95 disabled:opacity-45 transition-opacity cursor-pointer"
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
        style={{ backgroundColor: safeColor }}
        className="fixed right-4 bottom-[84px] md:bottom-[20px] z-50 inline-flex items-center gap-2 px-4 py-3 rounded-full text-white text-xs sm:text-sm font-semibold shadow-xl border border-white/25 hover:opacity-95 active:scale-[0.98] transition-all cursor-pointer"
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
