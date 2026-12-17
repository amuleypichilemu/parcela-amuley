interface TopMarqueeStripProps {
  text?: string;
}

const DEFAULT_MARQUEE_TEXT =
  'Preventa Exclusiva · Parcelas desde 5.000 m² · Rol Propio Individual · Alto Ramírez, Pichilemu';

const REPETITIONS_PER_TRACK = [0, 1, 2, 3, 4, 5] as const;

export function TopMarqueeStrip({ text }: TopMarqueeStripProps) {
  const displayText = (text && text.trim()) || DEFAULT_MARQUEE_TEXT;

  const renderTrackItems = (isDuplicate: boolean) => (
    <div
      className="flex items-center shrink-0 gap-8 pr-8"
      aria-hidden={isDuplicate ? 'true' : undefined}
    >
      {REPETITIONS_PER_TRACK.map((idx) => (
        <div key={idx} className="flex items-center shrink-0 gap-8">
          <span>{displayText}</span>
          <span aria-hidden="true" className="text-emerald-300/80 select-none">
            ·
          </span>
        </div>
      ))}
    </div>
  );

  return (
    <div
      className="amuley-marquee-wrapper w-full bg-[#1B4332] text-white/95 border-b border-white/10 h-8 flex items-center overflow-hidden select-none"
      aria-label="Anuncio destacado del proyecto"
    >
      <div className="amuley-marquee-track flex w-max items-center text-xs font-medium tracking-wide whitespace-nowrap">
        {renderTrackItems(false)}
        {renderTrackItems(true)}
      </div>
    </div>
  );
}
