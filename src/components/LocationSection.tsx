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
  const tag = conectividadConfig?.tag || 'Conectividad y entorno · Sector Alto Ramírez, Pichilemu';
  const title = conectividadConfig?.title || 'Lomas costeras consolidadas a minutos de la costa';
  const description =
    conectividadConfig?.description ||
    'Cada parcela cuenta con estacado topográfico en terreno, servidumbre interior de 10 metros compactada y documentación lista para escrituración inmediata.';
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
    <section id="entorno" className="py-14 lg:py-20 bg-white border-b border-zinc-200">
      <div className="max-w-7xl mx-auto px-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-stretch">
          <div className="lg:col-span-6">
            <div className="h-full min-h-[300px] lg:min-h-[380px] rounded-xl overflow-hidden border border-zinc-200 bg-zinc-100">
              {!imageError ? (
                <img
                  src={imageUrl}
                  alt="Pradera costera con boldos nativos y estaca de deslinde frente al océano Pacífico en Pichilemu"
                  referrerPolicy="no-referrer"
                  onError={() => setImageError(true)}
                  className="w-full h-full lg:h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center p-8 bg-zinc-100 text-zinc-600">
                  <Trees className="w-9 h-9 mb-3 text-[#14532D]" aria-hidden="true" />
                  <p className="font-display font-semibold text-zinc-900">
                    Entorno Costero Amuley
                  </p>
                </div>
              )}
            </div>
          </div>

          <div className="lg:col-span-6 flex flex-col justify-between gap-8">
            <div className="space-y-4">
              <p className="text-xs font-medium text-zinc-500">{tag}</p>
              <h2 className="font-display text-2xl lg:text-3xl font-bold tracking-tight text-zinc-900 text-balance">
                {title}
              </h2>
              <p className="text-base text-zinc-600 leading-relaxed">{description}</p>
            </div>

            <div className="divide-y divide-zinc-200 border-t border-b border-zinc-200">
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
                      <h3 className="font-display text-sm font-semibold text-zinc-900">
                        {indexPrefix}. {item.nombre}
                      </h3>
                      {item.descripcion && (
                        <p className="text-sm text-zinc-600 mt-0.5">{item.descripcion}</p>
                      )}
                    </div>
                    <span className="font-mono-nums text-xs font-medium text-zinc-700 shrink-0">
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
