import { useState } from 'react';
import { Trees } from 'lucide-react';

export function LocationSection() {
  const [imageError, setImageError] = useState(false);

  return (
    <section id="entorno" className="py-14 lg:py-20 bg-white border-b border-zinc-200">
      <div className="max-w-7xl mx-auto px-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-stretch">
          <div className="lg:col-span-6">
            <div className="h-full min-h-[300px] lg:min-h-[380px] rounded-xl overflow-hidden border border-zinc-200 bg-zinc-100">
              {!imageError ? (
                <img
                  src="/src/assets/images/parcela_vista_mar_1797440652100.jpg"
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
              <p className="text-xs font-medium text-zinc-500">
                Conectividad y entorno · Comuna de Pichilemu
              </p>
              <h2 className="font-display text-2xl lg:text-3xl font-bold tracking-tight text-zinc-900 text-balance">
                Lomas costeras consolidadas a minutos de la costa
              </h2>
              <p className="text-base text-zinc-600 leading-relaxed">
                Cada parcela cuenta con estacado topográfico en terreno, servidumbre interior de 10
                metros compactada y documentación lista para escrituración inmediata.
              </p>
            </div>

            <div className="divide-y divide-zinc-200 border-t border-b border-zinc-200">
              <div className="py-4 flex items-baseline justify-between gap-4">
                <div>
                  <h3 className="font-display text-sm font-semibold text-zinc-900">
                    01. Centro de Pichilemu y servicios
                  </h3>
                  <p className="text-sm text-zinc-600 mt-0.5">
                    Supermercados, comercio local y playa principal La Puntilla.
                  </p>
                </div>
                <span className="font-mono-nums text-xs font-medium text-zinc-700 shrink-0">
                  8 min · 4,8 km
                </span>
              </div>

              <div className="py-4 flex items-baseline justify-between gap-4">
                <div>
                  <h3 className="font-display text-sm font-semibold text-zinc-900">
                    02. Punta de Lobos
                  </h3>
                  <p className="text-sm text-zinc-600 mt-0.5">
                    Santuario costero, miradores de acantilado y zona de surf.
                  </p>
                </div>
                <span className="font-mono-nums text-xs font-medium text-zinc-700 shrink-0">
                  11 min · 6,4 km
                </span>
              </div>

              <div className="py-4 flex items-baseline justify-between gap-4">
                <div>
                  <h3 className="font-display text-sm font-semibold text-zinc-900">
                    03. Laguna de Cáhuil y Barrancas
                  </h3>
                  <p className="text-sm text-zinc-600 mt-0.5">
                    Salinas artesanales, estero navegable y ruta costera hacia Bucalemu.
                  </p>
                </div>
                <span className="font-mono-nums text-xs font-medium text-zinc-700 shrink-0">
                  14 min · 9,2 km
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
