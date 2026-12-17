interface TopMarqueeStripProps {
  text?: string;
}

const DEFAULT_MARQUEE_TEXT =
  'Preventa Exclusiva · Parcelas desde 5.000 m² · Rol Propio Individual · Alto Ramírez, Pichilemu';

export function TopMarqueeStrip({ text }: TopMarqueeStripProps) {
  const displayText = (text && text.trim()) || DEFAULT_MARQUEE_TEXT;

  return (
    <div
      className="amuley-marquee-wrapper bg-[#1B4332] text-white/95 border-b border-white/10 h-8 flex items-center overflow-hidden select-none"
      aria-label="Anuncio destacado del proyecto"
    >
      <div className="amuley-marquee-track text-xs font-medium tracking-wide whitespace-nowrap">
        <div className="flex items-center gap-10 pr-10 shrink-0">
          <span>{displayText}</span>
          <span aria-hidden="true" className="text-emerald-300/70">
            ·
          </span>
          <span>{displayText}</span>
          <span aria-hidden="true" className="text-emerald-300/70">
            ·
          </span>
        </div>
        <div className="flex items-center gap-10 pr-10 shrink-0" aria-hidden="true">
          <span>{displayText}</span>
          <span className="text-emerald-300/70">·</span>
          <span>{displayText}</span>
          <span className="text-emerald-300/70">·</span>
        </div>
      </div>
    </div>
  );
}
