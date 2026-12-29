import { useEffect, useId, useState } from 'react';

interface AmuleyLogoProps {
  className?: string;
  alt?: string;
  logoUrl?: string | null;
  logoDataUrl?: string | null;
  brandName?: string;
  slug?: string;
  brandColor?: string;
}

function getBrandInitials(name: string): string {
  const words = name
    .trim()
    .split(/\s+/)
    .filter((w) => w.length > 0 && !['de', 'del', 'la', 'las', 'el', 'los', 'y'].includes(w.toLowerCase()));
  if (words.length === 0) return 'PR';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

export function AmuleyLogo({
  className = 'w-10 h-10',
  alt = 'Emblema del proyecto',
  logoUrl,
  logoDataUrl,
  brandName,
  slug,
  brandColor = '#2D6A4F',
}: AmuleyLogoProps) {
  const uid = useId().replace(/:/g, '');
  const clipId = `amuley-inner-circle-${uid}`;
  const skyGradId = `amuley-sky-grad-${uid}`;
  const [imgError, setImgError] = useState(false);

  const effectiveLogoUrl = (logoUrl || '').trim() || (logoDataUrl || '').trim();
  const normalizedSlug = (slug || '').trim().toLowerCase();
  const isAmuley = !normalizedSlug || normalizedSlug === 'amuley';

  useEffect(() => {
    setImgError(false);
  }, [effectiveLogoUrl]);

  // Prioridad absoluta: si existe logo personalizado (logo_url o logo_data_url), siempre mostrarlo incluso en 'amuley'.
  if (effectiveLogoUrl && !imgError) {
    return (
      <img
        key={effectiveLogoUrl}
        src={effectiveLogoUrl}
        alt={alt || brandName || 'Logo del proyecto'}
        referrerPolicy="no-referrer"
        onError={() => setImgError(true)}
        className={`${className} object-contain rounded-full bg-white/95 p-0.5 shadow-xs`}
      />
    );
  }

  if (!isAmuley) {
    const label = (brandName || alt || normalizedSlug).trim();
    const initials = getBrandInitials(label);
    const safeColor = /^#[0-9A-Fa-f]{6}$/.test(brandColor) ? brandColor : '#2D6A4F';

    return (
      <div
        role="img"
        aria-label={alt || label}
        title={label}
        style={{
          backgroundColor: `var(--brand-primary, ${safeColor})`,
          color: 'var(--brand-btn-text, #FFFFFF)',
        }}
        className={`${className} rounded-full flex items-center justify-center font-display font-bold tracking-tight border-2 border-white/80 shadow-md ring-1 ring-black/15 select-none overflow-hidden`}
      >
        <span className="text-[0.85em] leading-none scale-95">{initials}</span>
      </div>
    );
  }

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 500 500"
      role="img"
      aria-label={alt}
      className={className}
    >
      <defs>
        <clipPath id={clipId}>
          <circle cx="250" cy="242" r="184" />
        </clipPath>
        <linearGradient id={skyGradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#E59C3C" />
          <stop offset="65%" stopColor="#F1BC6A" />
          <stop offset="100%" stopColor="#F7DA9E" />
        </linearGradient>
      </defs>

      <circle cx="250" cy="242" r="234" fill="#18221D" />
      <circle cx="250" cy="242" r="225" fill="#F4EAD2" />
      <circle cx="250" cy="242" r="219" fill="#18221D" />
      <circle cx="250" cy="242" r="214" fill="#5A7757" />
      <circle cx="250" cy="242" r="201" fill="#18221D" />
      <circle cx="250" cy="242" r="196" fill="#C46A34" />
      <circle cx="250" cy="242" r="190" fill="#18221D" />

      <g clipPath={`url(#${clipId})`}>
        <rect x="60" y="55" width="380" height="375" fill={`url(#${skyGradId})`} />

        <g stroke="#FAF2DD" strokeWidth="3.5" strokeLinecap="round" opacity="0.9">
          <line x1="250" y1="126" x2="250" y2="92" />
          <line x1="228" y1="130" x2="218" y2="97" />
          <line x1="272" y1="130" x2="282" y2="97" />
          <line x1="208" y1="140" x2="188" y2="112" />
          <line x1="292" y1="140" x2="312" y2="112" />
          <line x1="191" y1="156" x2="164" y2="135" />
          <line x1="309" y1="156" x2="336" y2="135" />
          <line x1="179" y1="176" x2="147" y2="164" />
          <line x1="321" y1="176" x2="353" y2="164" />
          <line x1="173" y1="199" x2="139" y2="196" />
          <line x1="327" y1="199" x2="361" y2="196" />
        </g>
        <circle cx="250" cy="202" r="64" fill="#FAF2DD" />

        <g fill="#FAF2DD" stroke="#18221D" strokeWidth="3" strokeLinejoin="round">
          <path d="M84,158 H162 C162,148 153,144 146,147 C142,135 123,134 117,145 C109,141 98,146 97,153 C90,152 84,154 84,158 Z" />
          <path d="M342,175 H418 C418,166 410,162 403,165 C399,154 382,153 376,163 C368,160 358,164 357,170 C350,169 342,171 342,175 Z" />
        </g>

        <path
          d="M65,260 L145,175 L205,222 L272,188 L358,238 L405,182 L440,225 L440,310 L65,310 Z"
          fill="#A6987A"
          stroke="#18221D"
          strokeWidth="3.5"
          strokeLinejoin="round"
        />
        <polygon points="145,175 162,212 135,225 118,205" fill="#F4EAD2" />
        <polygon points="405,182 385,222 412,232 425,208" fill="#F4EAD2" />
        <path
          d="M165,248 L242,215 L325,255 L260,275 Z"
          fill="#8C7E62"
          stroke="#18221D"
          strokeWidth="3"
          strokeLinejoin="round"
        />

        <path
          d="M65,262 Q155,232 250,268 Q345,235 438,262 L438,335 L65,335 Z"
          fill="#C96D33"
          stroke="#18221D"
          strokeWidth="3.5"
        />

        <path
          d="M65,305 L82,272 L95,295 L112,265 L128,295 L145,268 L162,298 L180,275 L198,302 L215,280 L232,305 L250,285 L268,305 L285,278 L302,300 L320,270 L338,298 L355,266 L372,295 L390,268 L408,295 L425,272 L438,305 L438,395 L65,395 Z"
          fill="#5A7757"
          stroke="#18221D"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />

        <g fill="#263B2B" stroke="#18221D" strokeWidth="3" strokeLinejoin="round">
          <polygon points="95,182 68,242 84,242 62,288 80,288 58,342 132,342 110,288 128,288 106,242 122,242" />
          <polygon
            points="138,218 116,268 129,268 112,312 126,312 108,358 168,358 150,312 164,312 147,268 160,268"
            fill="#35523B"
          />
        </g>

        <g fill="#263B2B" stroke="#18221D" strokeWidth="3" strokeLinejoin="round">
          <polygon points="405,182 378,242 394,242 372,288 390,288 368,342 442,342 420,288 438,288 416,242 432,242" />
          <polygon
            points="362,218 340,268 353,268 336,312 350,312 332,358 392,358 374,312 388,312 371,268 384,268"
            fill="#35523B"
          />
        </g>

        <path
          d="M65,335 L135,342 L185,365 L315,365 L365,340 L438,332 L438,425 L65,425 Z"
          fill="#8C7B60"
          stroke="#18221D"
          strokeWidth="3.5"
          strokeLinejoin="round"
        />
        <path
          d="M125,368 Q250,352 375,368 L355,392 L145,392 Z"
          fill="#D5C4A1"
          stroke="#18221D"
          strokeWidth="3"
        />

        <g fill="#6E8B58" stroke="#18221D" strokeWidth="2.5">
          <ellipse cx="118" cy="366" rx="7" ry="18" transform="rotate(-35 118 366)" />
          <ellipse cx="134" cy="360" rx="6" ry="16" transform="rotate(-10 134 360)" />
          <ellipse cx="148" cy="368" rx="6" ry="15" transform="rotate(20 148 368)" />
          <ellipse cx="368" cy="362" rx="6" ry="17" transform="rotate(15 368 362)" />
          <ellipse cx="384" cy="366" rx="6" ry="18" transform="rotate(35 384 366)" />
        </g>
      </g>

      <g stroke="#18221D" strokeWidth="4" strokeLinejoin="round">
        <polygon points="62,402 108,392 108,448 56,458 74,428" fill="#D8C39E" />
        <polygon points="438,402 392,392 392,448 444,458 426,428" fill="#D8C39E" />
        <path d="M96,386 Q250,414 404,386 L396,446 Q250,474 104,446 Z" fill="#F6ECD5" />
      </g>

      <g fill="#5A7757">
        <circle cx="136" cy="422" r="4" />
        <ellipse cx="130" cy="414" rx="3" ry="6" transform="rotate(-30 130 414)" />
        <ellipse cx="142" cy="414" rx="3" ry="6" transform="rotate(30 142 414)" />

        <circle cx="364" cy="422" r="4" />
        <ellipse cx="358" cy="414" rx="3" ry="6" transform="rotate(-30 358 414)" />
        <ellipse cx="370" cy="414" rx="3" ry="6" transform="rotate(30 370 414)" />
      </g>

      <text
        x="250"
        y="438"
        textAnchor="middle"
        fontFamily="'Trebuchet MS', 'Segoe UI', sans-serif"
        fontWeight="900"
        fontSize="45"
        letterSpacing="4"
        fill="#18221D"
      >
        AMULEY
      </text>
    </svg>
  );
}
