import { useState } from 'react';
import { HardHat } from 'lucide-react';
import type { AvanceObraRecord } from '../types/parcela';

interface AvancesObraSectionProps {
  avances: AvanceObraRecord[];
}

function AvanceCard({ item }: { item: AvanceObraRecord }) {
  const [imgError, setImgError] = useState(false);

  return (
    <article className="snap-start shrink-0 w-[300px] sm:w-[340px] lg:w-auto rounded-xl border border-zinc-200 bg-white overflow-hidden flex flex-col">
      <div className="aspect-[4/3] w-full bg-zinc-100 overflow-hidden border-b border-zinc-200">
        {item.imagen_url && !imgError ? (
          <img
            src={item.imagen_url}
            alt={item.titulo}
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center p-6 text-zinc-500 bg-zinc-100">
            <HardHat className="w-7 h-7 mb-2 text-[#2D6A4F]" aria-hidden="true" />
            <span className="text-xs font-medium text-zinc-700 text-center">{item.titulo}</span>
          </div>
        )}
      </div>

      <div className="p-5 flex-1 flex flex-col justify-between gap-2">
        <div>
          <p className="text-xs font-medium text-[#2D6A4F]">{item.fecha}</p>
          <h3 className="font-display text-base font-semibold text-zinc-900 mt-1">
            {item.titulo}
          </h3>
          <p className="text-sm text-zinc-600 leading-relaxed mt-2">{item.descripcion}</p>
        </div>
      </div>
    </article>
  );
}

export function AvancesObraSection({ avances }: AvancesObraSectionProps) {
  if (avances.length === 0) return null;

  return (
    <section id="avances" className="py-14 lg:py-20 bg-white border-b border-zinc-200">
      <div className="max-w-7xl mx-auto px-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-zinc-500">
              Bitácora visual en terreno · Sector Alto Ramírez
            </p>
            <h2 className="font-display text-2xl lg:text-3xl font-bold tracking-tight text-zinc-900">
              Avance de Obra y Urbanización
            </h2>
          </div>
          <p className="text-xs text-zinc-500 max-w-sm">
            Registro cronológico de trabajos ejecutados y verificables en cada visita a terreno.
          </p>
        </div>

        <div className="flex lg:grid lg:grid-cols-3 gap-6 overflow-x-auto lg:overflow-visible pb-3 lg:pb-0 snap-x snap-mandatory">
          {avances.map((item) => (
            <AvanceCard key={item.id} item={item} />
          ))}
        </div>
      </div>
    </section>
  );
}
