import { useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  Clock,
  Compass,
  FileDown,
  FileSpreadsheet,
  KeyRound,
  Layers,
  Lightbulb,
  Scale,
} from 'lucide-react';
import type { ProjectConfig } from '../types/parcela';
import {
  MANUAL_OPERATIVO_SECTIONS,
  descargarManualOperativoPDF,
} from '../utils/manualOperativoPdf';

interface ManualOperativoTabProps {
  config: ProjectConfig;
}

const SECTION_ICONS: Record<string, typeof BookOpen> = {
  a: KeyRound,
  b: Layers,
  c: FileSpreadsheet,
  d: Compass,
  e: Scale,
  f: Clock,
};

export function ManualOperativoTab({ config }: ManualOperativoTabProps) {
  const [generatingPdf, setGeneratingPdf] = useState(false);

  const handleDownloadPdf = async () => {
    setGeneratingPdf(true);
    try {
      await descargarManualOperativoPDF(config);
    } finally {
      setGeneratingPdf(false);
    }
  };

  const scrollToManualSection = (id: string) => {
    const el = document.getElementById(`manual-sec-${id}`);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-emerald-200 bg-white p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 shadow-xs">
        <div className="space-y-1.5 max-w-2xl">
          <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#2D6A4F]">
            <BookOpen className="w-4 h-4" aria-hidden="true" />
            <span>Documentación Interna · Equipo Administrativo y Comercial</span>
          </div>
          <h2 className="font-display text-xl font-bold text-zinc-900">
            Manual Operativo Avanzado del Portal · {config.brand_name}
          </h2>
          <p className="text-xs text-zinc-600 leading-relaxed">
            Guía paso a paso actualizada: acceso por triple clic y roles, CAD (.DXF) / MultiPolygon,
            importador de cuadro PDF, tarifas UF/m² y roles SII correlativos, cotas satelitales DEM y
            auto-clasificación de entornos, Carpeta Legal R2 de 7 ranuras con alertas, reservas 72h,
            referidos (?ref=) y despliegue multi-dominio.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void handleDownloadPdf()}
          disabled={generatingPdf}
          className="inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-bold text-white bg-[#2D6A4F] hover:bg-[#1B4332] disabled:opacity-60 rounded-xl shadow-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <FileDown className="w-4 h-4" aria-hidden="true" />
          <span>
            {generatingPdf
              ? 'Generando Manual PDF...'
              : '📄 Descargar Manual Completo en PDF'}
          </span>
        </button>
      </div>

      {/* Índice interactivo rápido */}
      <div className="rounded-xl border border-zinc-200 bg-white p-4">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 mb-3">
          Índice de Secciones ({MANUAL_OPERATIVO_SECTIONS.length})
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {MANUAL_OPERATIVO_SECTIONS.map((sec) => {
            const Icon = SECTION_ICONS[sec.code] ?? BookOpen;
            return (
              <button
                key={sec.id}
                type="button"
                onClick={() => scrollToManualSection(sec.id)}
                className="text-left p-3 rounded-lg border border-zinc-200 bg-zinc-50 hover:bg-emerald-50 hover:border-emerald-300 transition-colors cursor-pointer group"
              >
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <span className="inline-flex items-center justify-center w-6 h-6 rounded-md bg-[#2D6A4F] text-white text-xs font-bold">
                    {sec.code.toUpperCase()}
                  </span>
                  <Icon
                    className="w-4 h-4 text-zinc-400 group-hover:text-[#2D6A4F] transition-colors"
                    aria-hidden="true"
                  />
                </div>
                <p className="text-xs font-semibold text-zinc-900 leading-snug line-clamp-2">
                  {sec.title}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Secciones detalladas */}
      <div className="space-y-5">
        {MANUAL_OPERATIVO_SECTIONS.map((sec) => {
          const Icon = SECTION_ICONS[sec.code] ?? BookOpen;
          return (
            <section
              key={sec.id}
              id={`manual-sec-${sec.id}`}
              className="rounded-xl border border-zinc-200 bg-white overflow-hidden shadow-xs scroll-mt-20"
            >
              <div className="bg-zinc-50 border-b border-zinc-200 px-6 py-4 flex items-start justify-between gap-4">
                <div className="flex items-start gap-3">
                  <span className="w-8 h-8 rounded-lg bg-[#2D6A4F] text-white font-display text-sm font-bold flex items-center justify-center shrink-0 mt-0.5">
                    {sec.code.toUpperCase()}
                  </span>
                  <div>
                    <h3 className="font-display text-base font-bold text-zinc-900">
                      {sec.title}
                    </h3>
                    <p className="text-xs text-zinc-600 mt-0.5">{sec.summary}</p>
                  </div>
                </div>
                <div className="hidden sm:flex w-9 h-9 rounded-lg bg-white border border-zinc-200 text-[#2D6A4F] items-center justify-center shrink-0">
                  <Icon className="w-4 h-4" aria-hidden="true" />
                </div>
              </div>

              <div className="p-6 space-y-5">
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                  {sec.blocks.map((block) => (
                    <div
                      key={block.subtitle}
                      className="rounded-lg border border-zinc-200/80 bg-[#F8F9FA] p-4 space-y-2.5"
                    >
                      <h4 className="font-display text-xs font-bold uppercase tracking-wide text-[#1B4332]">
                        {block.subtitle}
                      </h4>
                      <ul className="space-y-2">
                        {block.bullets.map((bullet) => (
                          <li
                            key={bullet}
                            className="flex items-start gap-2 text-xs text-zinc-700 leading-relaxed"
                          >
                            <CheckCircle2
                              className="w-3.5 h-3.5 text-[#2D6A4F] shrink-0 mt-0.5"
                              aria-hidden="true"
                            />
                            <span>{bullet}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>

                <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 px-4 py-3 flex items-start gap-2.5 text-xs text-emerald-950">
                  <Lightbulb
                    className="w-4 h-4 text-[#2D6A4F] shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <p>
                    <strong className="font-semibold">Tip operativo:</strong> {sec.tip}
                  </p>
                </div>
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
