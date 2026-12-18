import { useState } from 'react';
import { Trees } from 'lucide-react';
import type { LoteRecord, ProjectConfig } from '../types/parcela';
import { formatCLP, formatUF } from '../utils/formatters';
import { isAiGeneratedMediaUrl } from '../utils/herramientas';
import { AmuleyLogo } from './AmuleyLogo';

interface HeroSectionProps {
  config: ProjectConfig;
  lotes: LoteRecord[];
  ufRate: number;
  onScrollToMasterplan: () => void;
  onOpenWhatsApp: () => void;
}

const DEFAULT_HERO_IMAGE = '/src/assets/images/hero_pichilemu_coast_1797440650210.jpg';

export function HeroSection({
  config,
  lotes,
  ufRate,
  onScrollToMasterplan,
  onOpenWhatsApp,
}: HeroSectionProps) {
  const [imgError, setImgError] = useState(false);

  const heroImageUrl =
    (config.hero_image_url && config.hero_image_url.trim()) || DEFAULT_HERO_IMAGE;

  const availableWithPrice = lotes.filter(
    (l) => l.estado === 'Disponible' && Number(l.precio_uf) > 0
  );
  const poolForMin =
    availableWithPrice.length > 0
      ? availableWithPrice
      : lotes.filter((l) => Number(l.precio_uf) > 0);
  const minUf =
    poolForMin.length > 0 ? Math.min(...poolForMin.map((l) => Number(l.precio_uf))) : 645;
  const activeUf = ufRate > 0 ? ufRate : 38500;
  const minClp = Math.round(minUf * activeUf);

  return (
    <section
      aria-label="Portada del proyecto"
      className="relative min-h-[600px] lg:min-h-[calc(100vh-96px)] flex flex-col justify-between overflow-hidden bg-[#14281D] text-white border-b border-zinc-200"
    >
      {!imgError ? (
        <img
          src={heroImageUrl}
          alt="Vista aérea de bosque nativo y lomas costeras en Alto Ramírez, Pichilemu"
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className="absolute inset-0 w-full h-full object-cover object-center"
        />
      ) : (
        <div
          className="absolute inset-0 bg-gradient-to-br from-[#1B4332] via-[#2D6A4F] to-[#0F2419] flex items-center justify-center"
          aria-hidden="true"
        >
          <Trees className="w-24 h-24 text-white/15" />
        </div>
      )}

      <div
        className="absolute inset-0 bg-gradient-to-b from-black/60 via-black/45 to-black/85"
        aria-hidden="true"
      />

      {isAiGeneratedMediaUrl(heroImageUrl) && (
        <span className="absolute top-3 right-4 z-20 px-2.5 py-1 rounded-md bg-black/55 backdrop-blur-xs border border-white/15 text-[11px] font-medium text-white/90">
          Visualización referencial del entorno (IA)
        </span>
      )}

      <div className="relative z-10 flex-1 flex items-center">
        <div className="max-w-5xl mx-auto px-6 py-16 sm:py-20 w-full text-center flex flex-col items-center gap-6">
          <p className="text-xs sm:text-sm font-medium tracking-wide text-emerald-200">
            {config.contenido_web?.hero?.badge || 'Pichilemu · Sector Alto Ramírez · Chile'}
          </p>

          <div className="flex flex-col items-center gap-4">
            <AmuleyLogo
              className="w-16 h-16 sm:w-20 sm:h-20 drop-shadow-lg shrink-0"
              alt={config.brand_name}
            />
            <h1 className="font-display font-bold tracking-tight text-white text-balance text-[clamp(2.25rem,4.5vw,3.85rem)] leading-[1.08] max-w-3xl">
              {config.contenido_web?.hero?.title || config.brand_name}
            </h1>
          </div>

          <p className="max-w-2xl text-base sm:text-lg text-white/90 leading-relaxed">
            {config.contenido_web?.hero?.description ||
              `${config.brand_subtitle} · Parcelas desde 5.000 m² rodeadas de bosque nativo y lomas costeras con vista abierta, acceso estabilizado y factibilidad real para tu proyecto en la costa de O’Higgins.`}
          </p>

          <div className="flex flex-wrap items-center justify-center gap-3.5 pt-2">
            <button
              type="button"
              onClick={onScrollToMasterplan}
              className="inline-flex items-center justify-center gap-2 px-6 py-3.5 text-sm font-semibold text-white bg-[#2D6A4F] hover:bg-[#1B4332] rounded-xl shadow-md transition-all duration-200 hover:scale-[1.03] active:scale-[0.96] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>🗺️ Ver Masterplan Interactivo</span>
            </button>

            <button
              type="button"
              onClick={onOpenWhatsApp}
              className="inline-flex items-center justify-center gap-2 px-6 py-3.5 text-sm font-semibold text-white bg-white/15 hover:bg-white/25 backdrop-blur-md border border-white/30 rounded-xl transition-all duration-200 hover:scale-[1.03] active:scale-[0.96] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>💬 Conversemos por WhatsApp</span>
            </button>
          </div>
        </div>
      </div>

      <div className="relative z-10 border-t border-white/15 bg-black/55 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-6 grid grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 lg:divide-x divide-white/15">
          <div className="py-4 px-3 sm:px-5">
            <p className="text-xs text-white/70">Desde</p>
            <p className="font-display text-lg sm:text-xl font-bold font-mono-nums text-white mt-0.5">
              {formatUF(minUf)}
            </p>
            <p className="text-[11px] font-mono-nums text-emerald-200/90 mt-0.5">
              ≈ {formatCLP(minClp)} · {availableWithPrice.length > 0 ? 'Disponible' : 'Referencial'}
            </p>
          </div>

          <div className="py-4 px-3 sm:px-5">
            <p className="text-xs text-white/70">Superficie</p>
            <p className="font-display text-lg sm:text-xl font-bold font-mono-nums text-white mt-0.5">
              5.000 m² promedio
            </p>
            <p className="text-[11px] text-white/75 mt-0.5">Lomas suaves y terrazas amplias</p>
          </div>

          <div className="py-4 px-3 sm:px-5">
            <p className="text-xs text-white/70">Situación Legal</p>
            <p className="font-display text-lg sm:text-xl font-bold text-white mt-0.5">
              Rol Propio SII
            </p>
            <p className="text-[11px] text-white/75 mt-0.5">Listas para escriturar</p>
          </div>

          <div className="py-4 px-3 sm:px-5">
            <p className="text-xs text-white/70">Entorno</p>
            <p className="font-display text-lg sm:text-xl font-bold text-white mt-0.5">
              Bosque Nativo
            </p>
            <p className="text-[11px] text-white/75 mt-0.5">Lomas costeras · Pichilemu</p>
          </div>
        </div>
      </div>
    </section>
  );
}
