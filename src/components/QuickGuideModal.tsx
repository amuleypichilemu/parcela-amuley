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
  logoUrl?: string | null;
  slug?: string;
  brandColor?: string;
  onClose: () => void;
  onGoToMap: () => void;
}

const GUIDE_STEPS = [
  {
    number: '01',
    title: 'Masterplan 2D / 3D Ampliable y Portal Multi-Parcelación',
    icon: Mountain,
    badge: 'Cartografía y relieve',
    description:
      'Explora cada loteo al 100% de pantalla con relieve real (DEM), botón “⛶ Ampliar Mapa”, filtros dinámicos en “Elige tu entorno” y barra lateral derecha translúcida (#1, #2...) con encuadre seguro (maxZoom: 17.2).',
    highlights: [
      'Alterna con un clic: 🏔️ Vista 3D Relieve ↔ 🗺️ Vista 2D Plano con doble contorno luminoso',
      'Barra lateral de cristal transparente con auto-scroll y estado en color (#22C55E / #EAB308 / #EF4444)',
      'Selector Multi-Parcelación automático cuando existen 2 o más loteos activos en el portal',
    ],
  },
  {
    number: '02',
    title: 'Modo Terreno Offline: Recorrido y GPS Satelital Sin Señal',
    icon: LocateFixed,
    badge: 'PWA sin internet',
    description:
      'Antes de viajar presiona “📥 Modo Terreno Offline” para precargar en tu teléfono teselas satelitales (zooms 14 a 17), polígonos y ruta de llegada. Recorre deslindes con GPS en tiempo real aun sin cobertura celular.',
    highlights: [
      'Descarga en 1 clic del paquete satelital del predio y polígonos en Cache API + localStorage',
      'Hoja de ruta paso a paso desde Pichilemu y acceso directo a Waze / Google Maps',
      'Indicador automático “📡 Modo Sin Señal” y detección en vivo del lote donde estás parado',
    ],
  },
  {
    number: '03',
    title: 'Videos YouTube Adaptativos, Estudio Visual Dual IA y Solar',
    icon: Sun,
    badge: 'Multimedia e IA',
    description:
      'Recorre el predio desde casa con Videos Promocionales adaptables (YouTube 16:9 y Shorts 9:16), el Estudio Visual Dual (Fotos Reales propias + visualizaciones Workers AI en R2), tour 360° y simulador solar.',
    highlights: [
      'Videos YouTube 16:9 y Shorts 9:16 con distribución inteligente según la cantidad activa',
      'Estudio Visual Dual que combina fotografía real de terreno con vistas generadas por Workers AI',
      'Simulador solar: de 2 a 24 paneles de 620W + inversor de 12.000W al Norte y cálculo kWh/día',
    ],
  },
  {
    number: '04',
    title: 'Factibilidad en Parcela: Napa Satelital y Cierre Perimetral',
    icon: Droplets,
    badge: 'Habilitación predial',
    description:
      'Calcula costos reales de urbanización según la geografía exacta de cada lote: elevación satelital (DEM) en m.s.n.m. para estimar profundidad de pozo profundo y cálculo geodésico por metro para cierres perimetrales.',
    highlights: [
      'Estimación de napa con cota DEM satelital, deslizador en metros y valor en CLP/UF',
      'Calculadora de cerco por metro lineal: 100% completo o 50% para deslindes compartidos',
      'Presupuesto llave en mano estimado: pozo + fosa séptica + cerco perimetral + escritura',
    ],
  },
  {
    number: '05',
    title: 'Comparador de hasta 6 Lotes y Cotización Formal PDF',
    icon: Scale,
    badge: 'Comparativa y cotización',
    description:
      'Agrega parcelas a tu comparativa lado a lado con “⚖️ Comparar Lote” para contrastar superficies, precios en UF/CLP/USD y valor por m². Emite tu “📄 Cotización Formal (PDF)” con croquis oficial del polígono al instante.',
    highlights: [
      'Regla oficial en UF (UF al día de escritura) con desglose de superficie útil y servidumbre',
      'Garantía de precio congelado en CLP por 14 días corridos pagando al contado',
      'Contacto directo a WhatsApp con datos pre-llenados de la parcela y trazabilidad de asesor',
    ],
  },
  {
    number: '06',
    title: 'Carpeta Legal DL 3.516 (7 Ranuras) y Postventa 10 Hitos',
    icon: ShieldCheck,
    badge: 'Respaldo y escritura',
    description:
      'Revisa y descarga los 7 antecedentes oficiales bajo Decreto Ley 3.516 con vigencia automática (90 días). Tras la compra, tu expediente se sigue paso a paso por 4 fases y 10 hitos legales con respaldo privado en R2.',
    highlights: [
      '7 documentos DL 3.516: Dominio Vigente, Hipotecas/Gravámenes, Plano SAG, Roles SII, TGR y más',
      'Seguimiento Postventa: Notaría, Carátula/Inscripción CBR, Aviso SII F2890 y Entrega Material',
      'Repositorio privado digital en Cloudflare R2 con actas y escrituras resguardadas por expediente',
    ],
  },
];

export function QuickGuideModal({
  open,
  brandName,
  logoUrl,
  slug,
  brandColor,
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
            <AmuleyLogo
              className="w-10 h-10 shrink-0 text-sm"
              alt={brandName}
              logoUrl={logoUrl}
              brandName={brandName}
              slug={slug}
              brandColor={brandColor}
            />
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
