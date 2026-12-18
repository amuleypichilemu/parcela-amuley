import type { ProjectConfig } from '../types/parcela';
import { DEFAULT_COMPRA_TRANQUILIDAD } from '../data/fallbackProyecto';

interface ConfianzaPagoSectionProps {
  config?: ProjectConfig;
  onScheduleVisit: () => void;
}

export function ConfianzaPagoSection({ config, onScheduleVisit }: ConfianzaPagoSectionProps) {
  const data = config?.compra_tranquilidad || DEFAULT_COMPRA_TRANQUILIDAD;
  const pilares = data.pilares?.length ? data.pilares : DEFAULT_COMPRA_TRANQUILIDAD.pilares;
  const mod1 = data.modalidad1 || DEFAULT_COMPRA_TRANQUILIDAD.modalidad1;
  const mod2 = data.modalidad2 || DEFAULT_COMPRA_TRANQUILIDAD.modalidad2;

  return (
    <section id="confianza" className="py-14 lg:py-20 bg-[#F8F9FA] border-b border-zinc-200">
      <div className="max-w-7xl mx-auto px-6 space-y-12">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-zinc-500">
              {config?.contenido_web?.compra?.subtitulo || 'Respaldo legal y modalidades comerciales'}
            </p>
            <h2 className="font-display text-2xl lg:text-3xl font-bold tracking-tight text-zinc-900">
              {config?.contenido_web?.compra?.titulo || 'Compra con tranquilidad'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onScheduleVisit}
            className="text-sm font-semibold text-[#2D6A4F] hover:underline underline-offset-4 whitespace-nowrap self-start md:self-auto cursor-pointer"
          >
            Solicitar carpeta legal completa
          </button>
        </div>

        {/* 4 Pilares de Confianza */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {pilares.map((pilar, idx) => (
            <div
              key={pilar.numero || `pilar_${idx}`}
              className="rounded-xl border border-zinc-200 bg-white p-6 space-y-2.5"
            >
              <span className="font-mono-nums text-xs font-semibold text-[#2D6A4F]">
                {pilar.numero || `0${idx + 1}.`}
              </span>
              <h3 className="font-display text-base font-semibold text-zinc-900">
                {pilar.titulo}
              </h3>
              <p className="text-sm text-zinc-600 leading-relaxed">{pilar.detalle}</p>
            </div>
          ))}
        </div>

        {/* Modalidades de Pago */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="rounded-xl border border-zinc-200 bg-white p-6 lg:p-7 flex flex-col justify-between gap-4">
            <div className="space-y-2">
              <p className="text-xs font-medium text-[#2D6A4F]">{mod1.subtitulo}</p>
              <h3 className="font-display text-xl font-bold text-zinc-900">
                {mod1.titulo}
              </h3>
              <p className="text-sm text-zinc-600 leading-relaxed">{mod1.descripcion}</p>
            </div>
            <div className="pt-4 border-t border-zinc-100 flex items-center justify-between text-xs text-zinc-600">
              <span>{mod1.tag_izq}</span>
              <span>{mod1.tag_der}</span>
            </div>
          </div>

          <div className="rounded-xl border border-zinc-200 bg-white p-6 lg:p-7 flex flex-col justify-between gap-4">
            <div className="space-y-2">
              <p className="text-xs font-medium text-[#2D6A4F]">{mod2.subtitulo}</p>
              <h3 className="font-display text-xl font-bold text-zinc-900">
                {mod2.titulo}
              </h3>
              <p className="text-sm text-zinc-600 leading-relaxed">{mod2.descripcion}</p>
            </div>
            <div className="pt-4 border-t border-zinc-100 flex items-center justify-between text-xs text-zinc-600">
              <span>{mod2.tag_izq}</span>
              <span>{mod2.tag_der}</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
