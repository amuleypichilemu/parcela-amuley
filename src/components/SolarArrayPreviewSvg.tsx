import * as turf from '@turf/turf';
import { useId, useMemo } from 'react';
import type { ParcelaFeature } from '../types/parcela';

interface SolarArrayPreviewSvgProps {
  feature: ParcelaFeature | undefined;
  panelCount: number;
  numeroLote: string;
}

export function SolarArrayPreviewSvg({
  feature,
  panelCount,
  numeroLote,
}: SolarArrayPreviewSvgProps) {
  const clipId = useId();

  const geometryData = useMemo(() => {
    if (!feature?.geometry) return null;

    const rings: number[][][] =
      feature.geometry.type === 'Polygon'
        ? [(feature.geometry.coordinates as number[][][])[0] || []]
        : (feature.geometry.coordinates as number[][][][]).map((p) => p[0] || []);

    const validRings = rings.filter((r) => r.length >= 3);
    if (validRings.length === 0) return null;

    const allPts = validRings.flat();
    const lons = allPts.map((c) => c[0]);
    const lats = allPts.map((c) => c[1]);
    const minLon = Math.min(...lons);
    const maxLon = Math.max(...lons);
    const minLat = Math.min(...lats);
    const maxLat = Math.max(...lats);
    const midLatRad = (((minLat + maxLat) / 2) * Math.PI) / 180;
    const cosLat = Math.max(0.25, Math.cos(midLatRad));

    // Proyección ortográfica local respetando Norte (0°) hacia arriba (-Y SVG)
    const spanX = Math.max(1e-7, (maxLon - minLon) * cosLat);
    const spanY = Math.max(1e-7, maxLat - minLat);

    const viewW = 280;
    const viewH = 168;
    const padX = 28;
    const padY = 20;
    const drawW = viewW - padX * 2;
    const drawH = viewH - padY * 2;
    const scale = Math.min(drawW / spanX, drawH / spanY);

    const offsetX = padX + (drawW - spanX * scale) / 2;
    const offsetY = padY + (drawH - spanY * scale) / 2;

    const project = ([lon, lat]: number[]): [number, number] => [
      offsetX + (lon - minLon) * cosLat * scale,
      offsetY + (maxLat - lat) * scale,
    ];

    const svgPaths = validRings.map((ring) => {
      const pts = ring.map(project);
      return (
        pts
          .map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`)
          .join(' ') + ' Z'
      );
    });

    let centerSvg: [number, number] = [viewW / 2, viewH / 2];
    try {
      const pt = turf.pointOnFeature(
        feature as unknown as GeoJSON.Feature<GeoJSON.Polygon | GeoJSON.MultiPolygon>
      );
      centerSvg = project(pt.geometry.coordinates);
    } catch {
      centerSvg = project([(minLon + maxLon) / 2, (minLat + maxLat) / 2]);
    }

    return {
      svgPaths,
      centerSvg,
    };
  }, [feature]);

  // Distribuir entre 2 y 24 paneles de 620W en grilla orientada 0° Norte
  const clampedCount = Math.max(2, Math.min(24, panelCount));
  const cols = clampedCount <= 4 ? clampedCount : clampedCount <= 12 ? 4 : 6;
  const rows = Math.ceil(clampedCount / cols);
  const cellW = 11;
  const cellH = 7;
  const gap = 2.5;
  const gridW = cols * cellW + (cols - 1) * gap;
  const gridH = rows * cellH + (rows - 1) * gap;
  const cx = geometryData ? geometryData.centerSvg[0] : 140;
  const cy = geometryData ? geometryData.centerSvg[1] : 84;
  const startX = cx - gridW / 2;
  const startY = cy - gridH / 2;

  return (
    <div className="rounded-lg border border-zinc-200 bg-white overflow-hidden">
      <div className="px-3 py-1.5 bg-zinc-50 border-b border-zinc-200 flex items-center justify-between text-[11px]">
        <span className="font-semibold text-zinc-800">
          Emplazamiento FV · Parcela #{numeroLote}
        </span>
        <span className="font-mono-nums text-[#2D6A4F] font-semibold">
          {clampedCount} × 620W · Azimut 0° N
        </span>
      </div>

      <svg
        viewBox="0 0 280 168"
        className="w-full h-auto block bg-[#F8FAFC]"
        role="img"
        aria-label={`Esquema de ${clampedCount} paneles solares orientados al Norte dentro del polígono de la Parcela ${numeroLote}`}
      >
        <defs>
          {geometryData && (
            <clipPath id={clipId}>
              {geometryData.svgPaths.map((d, idx) => (
                <path key={idx} d={d} />
              ))}
            </clipPath>
          )}
        </defs>

        {/* Polígono real de la parcela */}
        {geometryData ? (
          <g>
            {geometryData.svgPaths.map((d, idx) => (
              <path
                key={idx}
                d={d}
                fill="#ECFDF5"
                stroke="#2D6A4F"
                strokeWidth={1.75}
                strokeLinejoin="round"
              />
            ))}
          </g>
        ) : (
          <rect
            x={30}
            y={22}
            width={220}
            height={124}
            rx={6}
            fill="#ECFDF5"
            stroke="#2D6A4F"
            strokeWidth={1.5}
          />
        )}

        {/* Arreglo fotovoltaico recortado al interior del polígono y orientado al Norte (0°) */}
        <g clipPath={geometryData ? `url(#${clipId})` : undefined}>
          <rect
            x={startX - 4}
            y={startY - 4}
            width={gridW + 8}
            height={gridH + 8}
            rx={3}
            fill="#FFFFFF"
            fillOpacity={0.85}
            stroke="#CBD5E1"
            strokeWidth={0.8}
          />
          {Array.from({ length: clampedCount }).map((_, idx) => {
            const r = Math.floor(idx / cols);
            const c = idx % cols;
            const px = startX + c * (cellW + gap);
            const py = startY + r * (cellH + gap);
            return (
              <g key={idx}>
                <rect
                  x={px}
                  y={py}
                  width={cellW}
                  height={cellH}
                  rx={1}
                  fill="#1E3A8A"
                  stroke="#0F172A"
                  strokeWidth={0.6}
                />
                <line
                  x1={px + cellW / 2}
                  y1={py}
                  x2={px + cellW / 2}
                  y2={py + cellH}
                  stroke="#93C5FD"
                  strokeWidth={0.45}
                />
                <line
                  x1={px}
                  y1={py + cellH / 2}
                  x2={px + cellW}
                  y2={py + cellH / 2}
                  stroke="#93C5FD"
                  strokeWidth={0.45}
                />
              </g>
            );
          })}
        </g>

        {/* Indicador cardinal Norte (0°) */}
        <g transform="translate(252, 24)">
          <circle cx={0} cy={0} r={14} fill="#FFFFFF" stroke="#E2E8F0" strokeWidth={1} />
          <polygon points="0,-10 4,2 0,-1 -4,2" fill="#2D6A4F" />
          <text
            x={0}
            y={10}
            textAnchor="middle"
            fontSize={7.5}
            fontWeight="700"
            fill="#18181B"
          >
            N 0°
          </text>
        </g>
      </svg>
    </div>
  );
}
