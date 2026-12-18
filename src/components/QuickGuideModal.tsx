import { useEffect } from 'react';
import {
  Compass,
  Droplets,
  FileText,
  LocateFixed,
  Map as MapIcon,
  Mountain,
  Scale,
  ShieldCheck,
  Sun,
  X,
} from 'lucide-react';
import { AmuleyLogo } from './AmuleyLogo';

interface QuickGuideModalProps {
  open: boolean;
  brandName: string;
  onClose: () => void;
  onGoToMap: () => void;
}

const GUIDE_STEPS = [
  {
    number: '01',
    title: 'Navega el Masterplan 2D / 3D con Relieve y Entornos Dinámicos',
    icon: Mountain,
    badge: 'Mapa interactivo',
    description:
      'Alterna con un clic entre Vista 2D Plano y Vista 3D Relieve Real para apreciar lomas, quebradas y pendientes. Filtra al instante en “Elige tu entorno” por las categorías topográficas reales del proyecto o por disponibilidad.',
    highlights: [
      'Botón superior: 🏔️ Vista 3D Relieve ↔ 🗺️ Vista 2D Plano',
      'Filtros dinámicos por entorno real y estado (Disponible / Reservada / Vendida)',
      'Botón “Centrar” para reencuadrar automáticamente los polígonos filtrados',
    ],
  },
  {
    number: '02',
    title: 'Ficha Técnica, Superficies y Simulador Solar 620W',
    icon: Sun,
    badge: 'Ingeniería solar',
    description:
      'Haz clic sobre cualquier parcela para revisar Rol SII individual, recorrido 360°, superficies Útil / Servidumbre / Total y nuestro Simulador Solar con trayectoria estacional y arreglo fotovoltaico interactivo.',
    highlights: [
      'Dimensionamiento en vivo de 2 a 24 paneles de 620W + inversor 12.000W',
      'Producción diaria estimada (kWh) en verano/invierno y orientación Norte',
      'Descarga directa del polígono georreferenciado en KML y DXF (AutoCAD)',
    ],
  },
  {
    number: '03',
    title: 'Estimación Satelital de Napa y Cierre Perimetral Exacto',
    icon: Droplets,
    badge: 'Factibilidad en parcela',
    description:
      'Evalúa los costos reales de habilitación según la geografía exacta de tu lote: cota satelital en m.s.n.m. para estimar profundidad de pozo profundo y medición geodésica del perímetro para cercos.',
    highlights: [
      'Estimación de napa por cota satelital con deslizador manual de profundidad y costo CLP',
      'Botón directo para solicitar Estudio Hidrogeológico (SEV) en terreno',
      'Calculadora de cerco por metro lineal: perímetro 100% o 50% (deslindes compartidos)',
    ],
  },
  {
    number: '04',
    title: 'Compara hasta 6 Lotes y Emite tu Cotización Formal PDF',
    icon: Scale,
    badge: 'Comparación y cotización',
    description:
      'Selecciona hasta 6 parcelas con “⚖️ Comparar Lote” para contrastar valores en UF/CLP/USD y precio por m². Genera tu “📄 Cotización Formal (PDF)” con croquis vectorial del polígono al instante.',
    highlights: [
      'Regla oficial en UF vigente al día de escritura de compraventa',
      'Garantía de precio CLP congelado por 14 días corridos pagando al contado',
      'Incluye cuadro desglosado de superficies útil, servidumbre y total',
    ],
  },
  {
    number: '05',
    title: 'Carpeta Legal Verificada DL 3.516 en Línea',
    icon: ShieldCheck,
    badge: 'Respaldo jurídico',
    description:
      'Revisa o descarga para tu abogado o notaría los 7 antecedentes oficiales del loteo en la sección Carpeta Legal: certificados CBR vigentes, plano timbrado SAG, roles SII, contribuciones y servidumbres.',
    highlights: [
      'Control automático de vigencia (90 días CBR y documentos permanentes SAG/SII)',
      'Descarga directa de PDFs verificados y solicitud de antecedentes faltantes',
      'Compra directa sin comisiones de corretaje en notaría de Pichilemu o Santiago',
    ],
  },
  {
    number: '06',
    title: 'Recorrido GPS en Tiempo Real al Visitar el Terreno',
    icon: LocateFixed,
    badge: 'Visita en terreno',
    description:
      'Durante tu visita en terreno activa “📍 Mi GPS en terreno” en la barra superior para ver tu ubicación exacta dentro de los deslindes del proyecto y recibir orientación hasta cualquier parcela.',
    highlights: [
      'Identificación automática de la parcela en la que te encuentras parado',
      'Botón “🧭 Guiarme al Lote” con distancia en metros y rumbo en línea recta',
      'Contacto directo por WhatsApp con el ejecutivo asignado y distancias a puntos clave',
    ],
  },
] as const;

export function QuickGuideModal({
  open,
  brandName,
  onClose,
  onGoToMap,
}: QuickGuideModalProps) {
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[1300] bg-black/65 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-guide-title"
      onClick={onClose}
    >
      <div
        className="animate-spring-pop w-full max-w-5xl max-h-[90vh] bg-white rounded-2xl border border-zinc-200 shadow-2xl overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-[#2D6A4F] text-white px-6 py-4 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <AmuleyLogo className="w-10 h-10 shrink-0" alt={brandName} />
            <div className="min-w-0">
              <p className="text-[11px] uppercase tracking-wider font-semibold text-emerald-200">
                Guía Rápida para Visitantes y Compradores
              </p>
              <h2
                id="quick-guide-title"
                className="font-display text-lg font-bold text-white truncate"
              >
                Todas las herramientas del Portal Interactivo · {brandName}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar guía rápida"
            className="p-2 rounded-lg text-white/80 hover:text-white hover:bg-white/15 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-5 bg-[#F8F9FA]">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {GUIDE_STEPS.map((step) => {
              const Icon = step.icon;
              return (
                <article
                  key={step.number}
                  className="rounded-xl bg-white border border-zinc-200 p-5 flex flex-col justify-between gap-3 shadow-xs"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-3">
                      <div className="inline-flex items-center gap-2.5">
                        <span className="w-8 h-8 rounded-lg bg-[#2D6A4F] text-white font-mono-nums text-xs font-bold flex items-center justify-center shrink-0">
                          {step.number}
                        </span>
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-[#2D6A4F]">
                          {step.badge}
                        </span>
                      </div>
                      <div className="w-8 h-8 rounded-lg bg-emerald-50 border border-emerald-200 text-[#2D6A4F] flex items-center justify-center shrink-0">
                        <Icon className="w-4 h-4" aria-hidden="true" />
                      </div>
                    </div>

                    <h3 className="font-display text-sm font-bold text-zinc-900 leading-snug">
                      {step.title}
                    </h3>

                    <p className="text-xs text-zinc-600 leading-relaxed">{step.description}</p>
                  </div>

                  <ul className="pt-2 border-t border-zinc-100 space-y-1.5">
                    {step.highlights.map((item) => (
                      <li
                        key={item}
                        className="flex items-start gap-2 text-[11px] text-zinc-700 font-medium"
                      >
                        <span
                          className="w-1.5 h-1.5 rounded-full bg-[#2D6A4F] mt-1.5 shrink-0"
                          aria-hidden="true"
                        />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </article>
              );
            })}
          </div>

          <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-emerald-950">
            <div className="flex items-center gap-2.5">
              <FileText className="w-4 h-4 text-[#2D6A4F] shrink-0" aria-hidden="true" />
              <span>
                <strong>Regla Comercial Transparente:</strong> Valores oficiales en UF (UF al día de
                escritura) o precio fijo en CLP congelado por <strong>14 días corridos</strong>{' '}
                pagando al contado, con respaldo DL 3.516 verificable.
              </span>
            </div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#1B4332]">
              <Compass className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Indicadores UF/USD y cotizaciones actualizados en vivo</span>
            </div>
          </div>
        </div>

        <div className="px-6 py-3.5 bg-white border-t border-zinc-200 flex items-center justify-end gap-3 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-100 rounded-lg transition-colors cursor-pointer"
          >
            Cerrar
          </button>
          <button
            type="button"
            onClick={onGoToMap}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#2D6A4F] hover:bg-[#1B4332] rounded-lg transition-colors cursor-pointer"
          >
            <MapIcon className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Ir al Masterplan Interactivo</span>
          </button>
        </div>
      </div>
    </div>
  );
}
