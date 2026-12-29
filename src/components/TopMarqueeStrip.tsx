interface TopMarqueeStripProps {
  text?: string;
}

const DEFAULT_MARQUEE_TEXT =
  'Preventa Exclusiva · Parcelas desde 5.000 m² · Rol Propio Individual · Listas para Escriturar';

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
          <span
            aria-hidden="true"
            className="select-none"
            style={{ color: 'var(--marquee-text)', opacity: 0.45 }}
          >
            ·
          </span>
        </div>
      ))}
    </div>
  );

  return (
    <div
      className="amuley-marquee-wrapper w-full border-b border-black/15 h-8 flex items-center overflow-hidden select-none transition-colors"
      style={{
        backgroundColor: 'var(--marquee-bg, #18181B)',
        color: 'var(--marquee-text, #FFFFFF)',
      }}
      aria-label="Anuncio destacado del proyecto"
    >
      <div className="amuley-marquee-track flex w-max items-center text-xs font-medium tracking-wide whitespace-nowrap">
        {renderTrackItems(false)}
        {renderTrackItems(true)}
      </div>
    </div>
  );
}
