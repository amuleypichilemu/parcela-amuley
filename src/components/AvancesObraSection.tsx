import { useState } from 'react';
import { HardHat } from 'lucide-react';
import type { AvanceObraRecord, ProjectConfig } from '../types/parcela';

interface AvancesObraSectionProps {
  avances: AvanceObraRecord[];
  config?: ProjectConfig;
}

function AvanceCard({ item }: { item: AvanceObraRecord }) {
  const [imgError, setImgError] = useState(false);

  return (
    <article className="snap-start shrink-0 w-[300px] sm:w-[340px] lg:w-auto rounded-2xl border border-stone-200/70 bg-white overflow-hidden flex flex-col shadow-[0_6px_24px_rgba(0,0,0,0.03)]">
      <div className="aspect-[4/3] w-full bg-stone-100 overflow-hidden border-b border-stone-200/70">
        {item.imagen_url && !imgError ? (
          <img
            src={item.imagen_url}
            alt={item.titulo}
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center p-6 text-stone-500 bg-stone-100">
            <HardHat className="w-7 h-7 mb-2 text-stone-600" aria-hidden="true" />
            <span className="text-xs font-medium text-stone-700 text-center">{item.titulo}</span>
          </div>
        )}
      </div>

      <div className="p-6 flex-1 flex flex-col justify-between gap-2">
        <div>
          <p className="text-[10px] uppercase tracking-wider font-medium text-stone-500">
            {item.fecha}
          </p>
          <h3 className="font-display text-base font-semibold text-stone-900 mt-1.5">
            {item.titulo}
          </h3>
          <p className="text-sm text-stone-600 leading-relaxed mt-2">{item.descripcion}</p>
        </div>
      </div>
    </article>
  );
}

export function AvancesObraSection({ avances, config }: AvancesObraSectionProps) {
  if (avances.length === 0) return null;

  const locationLabel = [
    config?.comuna?.trim(),
    config?.sector?.trim() ? `Sector ${config.sector.trim()}` : '',
    'Chile',
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <section id="avances" className="scroll-mt-16 py-20 lg:py-24 bg-white border-b border-stone-200/70">
      <div className="max-w-7xl mx-auto px-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
          <div className="space-y-1.5">
            <p className="text-[11px] uppercase tracking-wider font-medium text-stone-500">
              Bitácora visual en terreno{locationLabel ? ` · ${locationLabel}` : ''}
            </p>
            <h2 className="font-display text-2xl lg:text-3xl font-bold tracking-tight text-stone-900">
              Avance de Obra y Urbanización
            </h2>
          </div>
          <p className="text-xs text-stone-500 max-w-sm">
            Registro cronológico de trabajos ejecutados y verificables en cada visita a terreno.
          </p>
        </div>

        <div className="flex lg:grid lg:grid-cols-3 gap-7 overflow-x-auto lg:overflow-visible pb-3 lg:pb-0 snap-x snap-mandatory">
          {avances.map((item) => (
            <AvanceCard key={item.id} item={item} />
          ))}
        </div>
      </div>
    </section>
  );
}
