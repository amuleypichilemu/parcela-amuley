import { useState } from 'react';
import { Trees } from 'lucide-react';
import { DEFAULT_PUNTOS_INTERES } from '../data/fallbackProyecto';
import type { ProjectConfig, PuntoInteresRecord } from '../types/parcela';

interface LocationSectionProps {
  config?: ProjectConfig;
  puntosInteres?: PuntoInteresRecord[];
}

export function LocationSection({ config, puntosInteres }: LocationSectionProps) {
  const [imageError, setImageError] = useState(false);
  const conectividadConfig = config?.contenido_web?.conectividad;
  const locationLabel = [
    config?.comuna?.trim(),
    config?.sector?.trim() ? `Sector ${config.sector.trim()}` : '',
    'Chile',
  ]
    .filter(Boolean)
    .join(' · ');
  const tag =
    conectividadConfig?.tag ||
    (locationLabel ? `Conectividad y entorno · ${locationLabel}` : 'Conectividad y entorno');
  const title = conectividadConfig?.title || 'Entorno consolidado con excelente conectividad';
  const description =
    conectividadConfig?.description ||
    'Cada parcela cuenta con estacado topográfico en terreno, servidumbre interior estabilizada y documentación lista para escrituración inmediata.';
  const imageUrl =
    (config?.conectividad_image_url && config.conectividad_image_url.trim()) ||
    conectividadConfig?.imagen_url ||
    '/src/assets/images/parcela_vista_mar_1797440652100.jpg';

  const items =
    puntosInteres && puntosInteres.length > 0
      ? puntosInteres
      : config?.puntos_interes && config.puntos_interes.length > 0
      ? config.puntos_interes
      : DEFAULT_PUNTOS_INTERES;

  return (
    <section id="entorno" className="scroll-mt-16 py-20 lg:py-24 bg-white border-b border-stone-200/70">
      <div className="max-w-7xl mx-auto px-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-stretch">
          <div className="lg:col-span-6">
            <div className="h-full min-h-[320px] lg:min-h-[400px] rounded-2xl overflow-hidden border border-stone-200/70 bg-stone-100 shadow-[0_12px_36px_rgba(0,0,0,0.05)]">
              {!imageError ? (
                <img
                  src={imageUrl}
                  alt={`Entorno y paisaje de ${config?.brand_name || 'la parcelación'}${config?.comuna ? ` en ${config.comuna}` : ''}`}
                  referrerPolicy="no-referrer"
                  onError={() => setImageError(true)}
                  className="w-full h-full lg:h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center p-8 bg-stone-100 text-stone-600">
                  <Trees className="w-9 h-9 mb-3 text-stone-600" aria-hidden="true" />
                  <p className="font-display font-semibold text-stone-900">
                    {config?.brand_name || 'Entorno del Proyecto'}
                  </p>
                </div>
              )}
            </div>
          </div>

          <div className="lg:col-span-6 flex flex-col justify-between gap-8">
            <div className="space-y-4">
              <p className="text-[11px] uppercase tracking-wider font-medium text-stone-500">
                {tag}
              </p>
              <h2 className="font-display text-2xl lg:text-3xl font-bold tracking-tight text-stone-900 text-balance">
                {title}
              </h2>
              <p className="text-base text-stone-600 leading-relaxed">{description}</p>
            </div>

            <div className="divide-y divide-stone-200/70 border-t border-b border-stone-200/70">
              {items.map((item, idx) => {
                const kmLabel = item.distancia_km.toLocaleString('es-CL', {
                  minimumFractionDigits: item.distancia_km % 1 !== 0 ? 1 : 0,
                  maximumFractionDigits: 1,
                });
                const indexPrefix = String(idx + 1).padStart(2, '0');
                return (
                  <div
                    key={item.id || `${idx}_${item.nombre}`}
                    className="py-4 flex items-baseline justify-between gap-4"
                  >
                    <div>
                      <h3 className="font-display text-sm font-semibold text-stone-900">
                        {indexPrefix}. {item.nombre}
                      </h3>
                      {item.descripcion && (
                        <p className="text-sm text-stone-600 mt-0.5">{item.descripcion}</p>
                      )}
                    </div>
                    <span className="font-mono-nums tabular-nums text-xs font-medium text-stone-700 shrink-0">
                      ~{kmLabel} km · {item.tiempo_min} min
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
