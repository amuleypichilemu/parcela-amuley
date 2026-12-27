import * as turf from '@turf/turf';
import { jsPDF } from 'jspdf';
import * as SunCalc from 'suncalc';
import type {
  LoteRecord,
  ParcelaFeature,
  ParcelaFeatureCollection,
  ProjectConfig,
} from '../types/parcela';
import { formatCLP, formatSquareMeters, formatUF, formatUSD, roundTo2Decimals } from './formatters';

export interface SolarSimulationResult {
  temporada: 'verano' | 'invierno';
  fechaLabel: string;
  amanecer: string;
  mediodia: string;
  atardecer: string;
  duracionLuz: string;
  alturaMaxGrados: number;
  azimutMediodiaGrados: number;
  recomendacion: string;
}

function formatHoraChile(date: Date | null | undefined): string {
  if (!date || Number.isNaN(date.getTime())) return '--:--';
  return date.toLocaleTimeString('es-CL', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

export function simularTrayectoriaSolar(
  lat: number,
  lng: number,
  temporada: 'verano' | 'invierno'
): SolarSimulationResult {
  const year = new Date().getFullYear();
  // Solsticio de verano austral: 21 de diciembre; invierno austral: 21 de junio
  const targetDate =
    temporada === 'verano'
      ? new Date(Date.UTC(year, 11, 21, 16, 0, 0))
      : new Date(Date.UTC(year, 5, 21, 16, 0, 0));

  const times = SunCalc.getTimes(targetDate, lat, lng);
  const noonPos = SunCalc.getPosition(times.solarNoon, lat, lng);

  const alturaMaxGrados = Math.round(((noonPos.altitude * 180) / Math.PI) * 10) / 10;
  // SunCalc azimuth is measured from South toward West; convert to compass degrees (0 = N)
  const azimutCompass = Math.round((((noonPos.azimuth * 180) / Math.PI + 180) % 360) * 10) / 10;

  const diffMs =
    times.sunset && times.sunrise
      ? Math.max(0, times.sunset.getTime() - times.sunrise.getTime())
      : 0;
  const totalMins = Math.round(diffMs / 60000);
  const hours = Math.floor(totalMins / 60);
  const mins = totalMins % 60;

  const recomendacion =
    temporada === 'verano'
      ? 'Sol alto sobre el horizonte norte. Aleros de 1,2 m en fachada norte protegen del sol directo al mediodía mientras mantienen vista poniente.'
      : 'Sol bajo desde el norte. Orientar ventanales principales hacia Norte-Norponiente maximiza la captación térmica pasiva en invierno.';

  return {
    temporada,
    fechaLabel: temporada === 'verano' ? '21 de Diciembre (Solsticio Verano)' : '21 de Junio (Solsticio Invierno)',
    amanecer: formatHoraChile(times.sunrise),
    mediodia: formatHoraChile(times.solarNoon),
    atardecer: formatHoraChile(times.sunset),
    duracionLuz: `${hours}h ${mins}m`,
    alturaMaxGrados,
    azimutMediodiaGrados: azimutCompass,
    recomendacion,
  };
}

export interface SimuladorSistemaSolarResult {
  panelCount: number;
  panelWatts: number;
  totalWatts: number;
  totalKwp: number;
  inverterWatts: number;
  inverterUsagePct: number;
  optimalTiltDeg: number;
  optimalAzimuthLabel: string;
  kwhVeranoDia: number;
  kwhInviernoDia: number;
  hspVerano: number;
  hspInvierno: number;
}

function estimatePeakSunHoursForDate(baseUtcDate: Date, lat: number, lng: number, clearness: number): number {
  let sumSin = 0;
  const stepHours = 0.5;
  for (let h = 0; h < 24; h += stepHours) {
    const dt = new Date(baseUtcDate.getTime() + h * 3600 * 1000);
    const pos = SunCalc.getPosition(dt, lat, lng);
    if (pos.altitude > 0) {
      sumSin += Math.sin(pos.altitude) * stepHours;
    }
  }
  return roundTo2Decimals(sumSin * clearness);
}

export function simularSistemaSolarParcela(
  lat: number,
  lng: number,
  panelCount: number
): SimuladorSistemaSolarResult {
  const clampedPanels = Math.max(2, Math.min(24, Math.round(panelCount || 10)));
  const panelWatts = 620;
  const inverterWatts = 12000;
  const totalWatts = clampedPanels * panelWatts;
  const totalKwp = roundTo2Decimals(totalWatts / 1000);
  const inverterUsagePct = Math.round((totalWatts / inverterWatts) * 100);

  const absLat = Math.abs(Number.isFinite(lat) ? lat : -34.415);
  const optimalTiltDeg = Math.max(15, Math.min(45, Math.round(absLat - 2)));
  const optimalAzimuthLabel = lat <= 0 ? 'Norte Geográfico (0°)' : 'Sur Geográfico (180°)';

  const year = new Date().getFullYear();
  const veranoStart = new Date(Date.UTC(year, 11, 21, 3, 0, 0));
  const inviernoStart = new Date(Date.UTC(year, 5, 21, 4, 0, 0));

  const hspVerano = estimatePeakSunHoursForDate(veranoStart, lat, lng, 1.12);
  const hspInvierno = estimatePeakSunHoursForDate(inviernoStart, lat, lng, 0.96);

  // Considerando rendimiento global FV (PR ~ 0.82 verano / 0.78 invierno) y recorte AC si excede 12 kW
  const effectiveAcFactor = totalWatts > inverterWatts ? (inverterWatts + (totalWatts - inverterWatts) * 0.35) / totalWatts : 1;
  const kwhVeranoDia = roundTo2Decimals(totalKwp * hspVerano * 0.82 * effectiveAcFactor);
  const kwhInviernoDia = roundTo2Decimals(totalKwp * hspInvierno * 0.78 * effectiveAcFactor);

  return {
    panelCount: clampedPanels,
    panelWatts,
    totalWatts,
    totalKwp,
    inverterWatts,
    inverterUsagePct,
    optimalTiltDeg,
    optimalAzimuthLabel,
    kwhVeranoDia,
    kwhInviernoDia,
    hspVerano,
    hspInvierno,
  };
}

export function calcularPerimetroMetros(feature: ParcelaFeature | undefined): number {
  if (!feature?.geometry) return 0;
  try {
    const turfFeature = feature as unknown as GeoJSON.Feature<GeoJSON.Polygon | GeoJSON.MultiPolygon>;
    const line = turf.polygonToLine(turfFeature);
    const km = turf.length(line as GeoJSON.Feature<GeoJSON.LineString | GeoJSON.MultiLineString> | GeoJSON.FeatureCollection, {
      units: 'kilometers',
    });
    const meters = Math.round(km * 1000);
    return Number.isFinite(meters) && meters > 0 ? meters : 0;
  } catch {
    return 0;
  }
}

export interface PozoEstimacionResult {
  cotaParcela: number;
  cotaMinimaPredio: number;
  diferenciaCota: number;
  profundidadMedia: number;
  profundidadMin: number;
  profundidadMax: number;
}

export function calcularEstimacionPozo(
  lote: LoteRecord,
  allLotes: LoteRecord[],
  config: ProjectConfig
): PozoEstimacionResult {
  const cotaMinLote = Number(lote.cota_min_m ?? 140);
  const cotaMaxLote = Number(lote.cota_max_m ?? cotaMinLote);
  const cotaParcela = Math.round((cotaMinLote + cotaMaxLote) / 2);

  const validCotas = allLotes
    .map((l) => {
      const minV = Number(l.cota_min_m);
      const maxV = Number(l.cota_max_m ?? minV);
      if (!Number.isFinite(minV) || minV <= 0) return NaN;
      return Math.round((minV + (Number.isFinite(maxV) && maxV > 0 ? maxV : minV)) / 2);
    })
    .filter((n) => Number.isFinite(n) && n > 0);

  const cotaMinimaPredio = validCotas.length > 0 ? Math.min(...validCotas) : cotaParcela;
  const diferenciaCota = Math.max(0, cotaParcela - cotaMinimaPredio);

  const profundidadBase = Number(config.pozo_profundidad_base_m ?? 25);
  const factorGradiente = Number(config.pozo_factor_gradiente ?? 0.75);
  const profundidadMedia = Math.max(
    6,
    Math.round(profundidadBase + diferenciaCota * factorGradiente)
  );
  const profundidadMin = Math.max(4, profundidadMedia - 3);
  const profundidadMax = Math.max(profundidadMin + 4, profundidadMedia + 4);

  return {
    cotaParcela,
    cotaMinimaPredio,
    diferenciaCota,
    profundidadMedia,
    profundidadMin,
    profundidadMax,
  };
}

export async function fetchOpenMeteoElevations(
  coords: Array<{ numeroLote: string; lat: number; lng: number }>
): Promise<Record<string, number>> {
  const result: Record<string, number> = {};
  if (coords.length === 0) return result;

  const chunkSize = 50;
  for (let i = 0; i < coords.length; i += chunkSize) {
    const chunk = coords.slice(i, i + chunkSize);
    const lats = chunk.map((c) => c.lat.toFixed(6)).join(',');
    const lngs = chunk.map((c) => c.lng.toFixed(6)).join(',');
    const url = `https://api.open-meteo.com/v1/elevation?latitude=${encodeURIComponent(
      lats
    )}&longitude=${encodeURIComponent(lngs)}`;

    const res = await fetch(url, { cache: 'no-store' });
    if (!res.ok) {
      throw new Error(`La API DEM satelital respondió HTTP ${res.status}.`);
    }
    const data = (await res.json()) as { elevation?: number[] };
    if (!Array.isArray(data?.elevation) || data.elevation.length !== chunk.length) {
      throw new Error('Respuesta inesperada de la API de elevación Open-Meteo.');
    }
    chunk.forEach((item, idx) => {
      const val = Number(data.elevation![idx]);
      if (Number.isFinite(val)) {
        result[item.numeroLote] = Math.round(val);
      }
    });
  }
  return result;
}

export interface GpsEvaluationResult {
  insideLote: string | null;
  nearestLote: string | null;
  distanceMeters: number | null;
  bearingDegrees: number | null;
  compassLabel: string;
}

function bearingToCompass(deg: number): string {
  const normalized = ((deg % 360) + 360) % 360;
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'];
  return dirs[Math.round(normalized / 45) % 8];
}

export function evaluarPosicionEnLoteo(
  lat: number,
  lng: number,
  geojson: ParcelaFeatureCollection | null,
  targetLoteNumber?: string | null
): GpsEvaluationResult {
  if (!geojson || geojson.features.length === 0) {
    return {
      insideLote: null,
      nearestLote: null,
      distanceMeters: null,
      bearingDegrees: null,
      compassLabel: 'N',
    };
  }

  const userPt = turf.point([lng, lat]);
  let insideLote: string | null = null;
  let nearestLote: string | null = null;
  let minDistanceM = Infinity;
  let bestBearing = 0;

  for (const feat of geojson.features) {
    const num = String(feat.properties?.numero_lote ?? '').trim();
    if (!num) continue;

    try {
      const turfFeature = feat as unknown as GeoJSON.Feature<GeoJSON.Polygon | GeoJSON.MultiPolygon>;
      if (turf.booleanPointInPolygon(userPt, turfFeature)) {
        insideLote = num;
      }
      const center = turf.centroid(turfFeature);
      const distKm = turf.distance(userPt, center, { units: 'kilometers' });
      const distM = Math.round(distKm * 1000);
      const bearing = turf.bearing(userPt, center);

      if (targetLoteNumber && num === targetLoteNumber) {
        nearestLote = num;
        minDistanceM = distM;
        bestBearing = bearing;
      } else if (!targetLoteNumber && distM < minDistanceM) {
        minDistanceM = distM;
        nearestLote = num;
        bestBearing = bearing;
      }
    } catch {
      // Skip malformed geometry
    }
  }

  return {
    insideLote,
    nearestLote,
    distanceMeters: Number.isFinite(minDistanceM) ? minDistanceM : null,
    bearingDegrees: Number.isFinite(minDistanceM) ? Math.round(bestBearing) : null,
    compassLabel: bearingToCompass(bestBearing),
  };
}

function getAllExteriorRings(feature?: ParcelaFeature): number[][][] {
  if (!feature?.geometry) return [];
  if (feature.geometry.type === 'Polygon') {
    const coords = feature.geometry.coordinates as number[][][];
    return coords[0] && coords[0].length >= 3 ? [coords[0]] : [];
  }
  if (feature.geometry.type === 'MultiPolygon') {
    const coords = feature.geometry.coordinates as number[][][][];
    return coords
      .map((poly) => poly[0] ?? [])
      .filter((ring) => ring.length >= 3);
  }
  return [];
}

function triggerDownload(filename: string, content: string | Blob, mime: string) {
  const blob = content instanceof Blob ? content : new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function descargarFichaPDF(
  lote: LoteRecord,
  feature: ParcelaFeature | undefined,
  config: ProjectConfig
): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

  // Brand header bar
  doc.setFillColor(45, 106, 79);
  doc.rect(0, 0, 210, 28, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text(config.brand_name, 16, 13);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(config.brand_subtitle, 16, 20);

  // Title + Status
  doc.setTextColor(24, 24, 27);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text(`Ficha Técnica · Parcela #${lote.numero_lote}`, 16, 42);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(82, 82, 91);
  doc.text(`Rol SII: ${lote.rol_sii}   |   Estado: ${lote.estado.toUpperCase()}`, 16, 49);

  // Price block
  doc.setTextColor(45, 106, 79);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text(`${formatCLP(lote.precio_clp)}  (${formatUF(lote.precio_uf)})`, 16, 59);

  // Specs table
  doc.setDrawColor(228, 228, 231);
  doc.line(16, 65, 194, 65);

  const servidumbreM2 = Math.max(0, Number(lote.superficie_servidumbre_m2 ?? 0));
  const utilM2 =
    Number.isFinite(Number(lote.superficie_util_m2))
      ? Math.max(0, Number(lote.superficie_util_m2))
      : Math.max(0, lote.superficie_m2 - servidumbreM2);

  const specs: Array<[string, string]> = [
    ['Superficie Total', formatSquareMeters(lote.superficie_m2)],
    ['Superficie Útil', formatSquareMeters(utilM2)],
    ['Superficie Servidumbre', formatSquareMeters(servidumbreM2)],
    ['Topografía', lote.topografia],
    ['Altitud / Pendiente', `${lote.cota_min_m}–${lote.cota_max_m} m s.n.m. · ${lote.pendiente_pct}%`],
    ['Orientación Solar', lote.orientacion],
    ['Situación Legal', lote.rol_propio ? 'Rol propio individual' : 'En subdivisión'],
  ];

  let y = 74;
  for (const [label, val] of specs) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(63, 63, 70);
    doc.text(label, 16, y);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(24, 24, 27);
    doc.text(val, 72, y);
    y += 8;
  }

  // Notes
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(63, 63, 70);
  doc.text('Observaciones:', 16, y + 4);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(39, 39, 42);
  const splitNotes = doc.splitTextToSize(lote.notas || '-', 176);
  doc.text(splitNotes, 16, y + 10);

  // Vector Polygon Preview
  const rings = getAllExteriorRings(feature);
  const boxY = 140;
  doc.setDrawColor(212, 212, 216);
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(16, boxY, 178, 92, 3, 3, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(63, 63, 70);
  doc.text('Esquema Vectorial del Polígono (WGS84)', 22, boxY + 9);

  if (rings.length > 0) {
    const allCoords = rings.flat();
    const lons = allCoords.map((c) => c[0]);
    const lats = allCoords.map((c) => c[1]);
    const minLon = Math.min(...lons);
    const maxLon = Math.max(...lons);
    const minLat = Math.min(...lats);
    const maxLat = Math.max(...lats);
    const spanLon = Math.max(1e-7, maxLon - minLon);
    const spanLat = Math.max(1e-7, maxLat - minLat);

    const drawW = 110;
    const drawH = 62;
    const scale = Math.min(drawW / spanLon, drawH / spanLat);
    const offsetX = 28 + (drawW - spanLon * scale) / 2;
    const offsetY = boxY + 18 + (drawH - spanLat * scale) / 2;

    for (const ring of rings) {
      const pts = ring.map(([lon, lat]) => [
        offsetX + (lon - minLon) * scale,
        offsetY + (maxLat - lat) * scale,
      ]);

      doc.setDrawColor(45, 106, 79);
      doc.setLineWidth(0.8);
      for (let i = 0; i < pts.length - 1; i++) {
        doc.line(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]);
      }
      doc.setFillColor(45, 106, 79);
      for (let i = 0; i < pts.length - 1; i++) {
        doc.circle(pts[i][0], pts[i][1], 1.1, 'F');
      }
    }

    // Coordinates list on right side of diagram
    doc.setFont('courier', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(82, 82, 91);
    doc.text('Vértices (Lat, Lng):', 144, boxY + 20);
    rings[0].slice(0, 6).forEach(([lon, lat], idx) => {
      doc.text(`V${idx + 1}: ${lat.toFixed(5)}, ${lon.toFixed(5)}`, 144, boxY + 27 + idx * 6);
    });
  }

  // Footer
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(113, 113, 122);
  doc.text(
    `Generado el ${new Date().toLocaleDateString('es-CL')} · Documento informativo preliminar sujeto a planos aprobados.`,
    16,
    280
  );

  doc.save(`Amuley_Parcela_${lote.numero_lote}_Ficha.pdf`);
}

export function descargarKML(lote: LoteRecord, feature: ParcelaFeature | undefined): void {
  const rings = getAllExteriorRings(feature);
  const polygonXml = rings
    .map((ring) => {
      const coordStr = ring
        .map(([lng, lat]) => `${lng},${lat},${lote.cota_min_m}`)
        .join(' ');
      return `      <Polygon>
        <outerBoundaryIs>
          <LinearRing>
            <coordinates>${coordStr}</coordinates>
          </LinearRing>
        </outerBoundaryIs>
      </Polygon>`;
    })
    .join('\n');

  const geometryXml =
    rings.length > 1
      ? `      <MultiGeometry>\n${polygonXml}\n      </MultiGeometry>`
      : polygonXml;

  const kml = `<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2">
  <Document>
    <name>Amuley Pichilemu - Parcela ${lote.numero_lote}</name>
    <Placemark>
      <name>Parcela #${lote.numero_lote} (${lote.estado})</name>
      <description><![CDATA[
        Rol SII: ${lote.rol_sii}<br/>
        Superficie: ${formatSquareMeters(lote.superficie_m2)}<br/>
        Precio: ${formatCLP(lote.precio_clp)} (${formatUF(lote.precio_uf)})<br/>
        Cotas: ${lote.cota_min_m}-${lote.cota_max_m} m · Pendiente: ${lote.pendiente_pct}%
      ]]></description>
      <Style>
        <LineStyle><color>ff4f6a2d</color><width>3</width></LineStyle>
        <PolyStyle><color>5522c55e</color></PolyStyle>
      </Style>
${geometryXml}
    </Placemark>
  </Document>
</kml>`;

  triggerDownload(
    `Amuley_Parcela_${lote.numero_lote}.kml`,
    kml,
    'application/vnd.google-earth.kml+xml'
  );
}

export function descargarDXF(lote: LoteRecord, feature: ParcelaFeature | undefined): void {
  const rings = getAllExteriorRings(feature);
  if (rings.length === 0) return;

  // Local tangent-plane projection in meters relative to first vertex of first ring
  const [lon0, lat0] = rings[0][0];
  const metersPerDegLat = 111132;
  const metersPerDegLon = 111320 * Math.cos((lat0 * Math.PI) / 180);

  const allLats = rings.flat().map((c) => c[1]);
  const minLat = Math.min(...allLats);
  const maxLat = Math.max(...allLats);
  const spanLat = Math.max(1e-7, maxLat - minLat);

  const polylinesDxf = rings
    .map((ring) => {
      const verticesDxf = ring
        .map(([lon, lat]) => {
          const x = ((lon - lon0) * metersPerDegLon).toFixed(3);
          const y = ((lat - lat0) * metersPerDegLat).toFixed(3);
          const t = (lat - minLat) / spanLat;
          const z = (lote.cota_min_m + t * (lote.cota_max_m - lote.cota_min_m)).toFixed(2);
          return `0\nVERTEX\n8\nPARCELA_${lote.numero_lote}\n70\n32\n10\n${x}\n20\n${y}\n30\n${z}`;
        })
        .join('\n');

      return `0
POLYLINE
8
PARCELA_${lote.numero_lote}
66
1
70
9
10
0.0
20
0.0
30
${lote.cota_min_m}
${verticesDxf}
0
SEQEND`;
    })
    .join('\n');

  const dxf = `0
SECTION
2
HEADER
9
$INSUNITS
70
6
0
ENDSEC
0
SECTION
2
ENTITIES
${polylinesDxf}
0
ENDSEC
0
EOF`;

  triggerDownload(`Amuley_Parcela_${lote.numero_lote}_3D.dxf`, dxf, 'application/dxf');
}

export async function rasterizeAmuleyLogoDataUrl(
  customLogoUrl?: string | null,
  options?: { allowDefaultSvg?: boolean }
): Promise<string | null> {
  const cleanCustomUrl = String(customLogoUrl ?? '').trim();

  const drawToPng = (sourceUrl: string, revokeOnDone: boolean): Promise<string | null> =>
    new Promise<string | null>((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          canvas.width = 240;
          canvas.height = 240;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            if (revokeOnDone) URL.revokeObjectURL(sourceUrl);
            resolve(null);
            return;
          }
          const natW = img.naturalWidth || 240;
          const natH = img.naturalHeight || 240;
          const scale = Math.min(220 / natW, 220 / natH);
          const drawW = Math.max(1, Math.round(natW * scale));
          const drawH = Math.max(1, Math.round(natH * scale));
          const offsetX = Math.round((240 - drawW) / 2);
          const offsetY = Math.round((240 - drawH) / 2);
          ctx.drawImage(img, offsetX, offsetY, drawW, drawH);
          const dataUrl = canvas.toDataURL('image/png');
          if (revokeOnDone) URL.revokeObjectURL(sourceUrl);
          resolve(dataUrl);
        } catch {
          if (revokeOnDone) URL.revokeObjectURL(sourceUrl);
          resolve(null);
        }
      };
      img.onerror = () => {
        if (revokeOnDone) URL.revokeObjectURL(sourceUrl);
        resolve(null);
      };
      img.src = sourceUrl;
    });

  if (cleanCustomUrl) {
    try {
      if (cleanCustomUrl.startsWith('data:image/')) {
        const png = await drawToPng(cleanCustomUrl, false);
        if (png) return png;
      } else {
        const res = await fetch(cleanCustomUrl, { cache: 'no-store' });
        if (res.ok) {
          const blob = await res.blob();
          const objUrl = URL.createObjectURL(blob);
          const png = await drawToPng(objUrl, true);
          if (png) return png;
        }
      }
    } catch {
      // Fallback below
    }
  }

  if (options?.allowDefaultSvg === false) {
    return null;
  }

  try {
    const res = await fetch('/amuley-logo.svg', { cache: 'force-cache' });
    if (!res.ok) return null;
    const svgText = await res.text();
    const svgBlob = new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);
    return await drawToPng(url, true);
  } catch {
    return null;
  }
}

export interface CotizacionPdfOptions {
  lote: LoteRecord;
  feature: ParcelaFeature | undefined;
  config: ProjectConfig;
  clienteNombre: string;
  clienteWhatsapp: string;
  ufRate: number;
  dolarRate: number;
  vendedorReferido?: string;
}

export async function descargarCotizacionFormalPDF({
  lote,
  feature,
  config,
  clienteNombre,
  clienteWhatsapp,
  ufRate,
  dolarRate,
  vendedorReferido,
}: CotizacionPdfOptions): Promise<void> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const logoPng = await rasterizeAmuleyLogoDataUrl();

  const activeUf = ufRate > 0 ? ufRate : 38500;
  const activeDolar = dolarRate > 0 ? dolarRate : 950;
  const isMasterClp = lote.precio_modo_master === 'clp';

  const effectiveClp = isMasterClp
    ? Math.round(Number(lote.precio_clp || 0))
    : Math.round(Number(lote.precio_uf || 0) * activeUf);
  const effectiveUf = isMasterClp
    ? roundTo2Decimals(effectiveClp / activeUf)
    : roundTo2Decimals(Number(lote.precio_uf || 0));
  const effectiveUsd = Math.round(effectiveClp / activeDolar);

  const issueDate = new Date();
  const expirationDate = new Date(issueDate.getTime() + 14 * 24 * 60 * 60 * 1000);
  const formatFechaLarga = (d: Date) =>
    d.toLocaleDateString('es-CL', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });

  // Encabezado Institucional
  doc.setFillColor(45, 106, 79);
  doc.rect(0, 0, 210, 34, 'F');

  if (logoPng) {
    doc.addImage(logoPng, 'PNG', 14, 4, 26, 26);
  }

  const textStartX = logoPng ? 45 : 16;
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text('COTIZACIÓN FORMAL DE PARCELA', textStartX, 13);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(`${config.brand_name} · ${config.brand_subtitle}`, textStartX, 20);
  doc.text(
    `Emisión: ${formatFechaLarga(issueDate)}   |   Válida precio contado hasta: ${formatFechaLarga(
      expirationDate
    )}`,
    textStartX,
    27
  );

  // Datos del Interesado y Lote
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(14, 40, 182, 26, 2.5, 2.5, 'FD');

  doc.setTextColor(24, 24, 27);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text(`Parcela #${lote.numero_lote}`, 19, 49);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(63, 63, 70);
  doc.text(`Rol SII: ${lote.rol_sii}   ·   Estado: ${lote.estado.toUpperCase()}`, 19, 55.5);
  doc.text(
    `Situación legal: ${lote.rol_propio ? 'Rol propio individual' : 'En subdivisión'}`,
    19,
    61.5
  );

  doc.setFont('helvetica', 'bold');
  doc.setTextColor(24, 24, 27);
  doc.text('Preparada para:', 114, 48.5);
  doc.setFont('helvetica', 'normal');
  doc.text(`${clienteNombre}`, 114, 54.5);
  doc.text(`WhatsApp: ${clienteWhatsapp}`, 114, 60.5);

  // Bloque de Valorización Oficial
  doc.setFillColor(236, 253, 245);
  doc.setDrawColor(167, 243, 208);
  doc.roundedRect(14, 71, 182, 22, 2.5, 2.5, 'FD');

  doc.setTextColor(20, 83, 45);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text('VALOR OFICIAL EN UF (ESCRITURACIÓN)', 19, 78);
  doc.setFontSize(15);
  doc.text(formatUF(effectiveUf), 19, 87);

  doc.setFontSize(9);
  doc.setTextColor(63, 63, 70);
  doc.text(`EQUIVALENTE CONTADO HOY (UF ${formatCLP(activeUf)})`, 102, 78);
  doc.setFontSize(13);
  doc.setTextColor(24, 24, 27);
  doc.text(`${formatCLP(effectiveClp)}`, 102, 86.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(82, 82, 91);
  doc.text(`≈ ${formatUSD(effectiveUsd)} USD`, 162, 86.5);

  // Cuadro Desglosado de Superficies
  const totalM2 = roundTo2Decimals(Number(lote.superficie_m2 ?? 0));
  const servM2 = Math.max(0, roundTo2Decimals(Number(lote.superficie_servidumbre_m2 ?? 0)));
  const utilM2 = Number.isFinite(Number(lote.superficie_util_m2))
    ? Math.max(0, roundTo2Decimals(Number(lote.superficie_util_m2)))
    : Math.max(0, roundTo2Decimals(totalM2 - servM2));

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(24, 24, 27);
  doc.text('Cuadro Desglosado de Superficies y Ficha Técnica', 14, 102);

  doc.setDrawColor(212, 212, 216);
  doc.setFillColor(244, 244, 245);
  doc.rect(14, 105, 182, 8, 'FD');

  doc.setFontSize(8.8);
  doc.setTextColor(63, 63, 70);
  doc.text('Superficie Útil', 18, 110.5);
  doc.text('Superficie de Servidumbre', 76, 110.5);
  doc.text('Superficie Total', 146, 110.5);

  doc.setFillColor(255, 255, 255);
  doc.rect(14, 113, 182, 10, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(45, 106, 79);
  doc.text(formatSquareMeters(utilM2), 18, 119.5);
  doc.setTextColor(63, 63, 70);
  doc.text(formatSquareMeters(servM2), 76, 119.5);
  doc.setTextColor(24, 24, 27);
  doc.text(formatSquareMeters(totalM2), 146, 119.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.8);
  doc.setTextColor(63, 63, 70);
  doc.text(
    `Topografía: ${lote.topografia}   |   Orientación: ${lote.orientacion}   |   Pendiente: ${lote.pendiente_pct}%`,
    14,
    130
  );

  // Croquis Vectorial del Polígono
  const rings = getAllExteriorRings(feature);
  const boxY = 135;
  doc.setDrawColor(212, 212, 216);
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(14, boxY, 182, 74, 2.5, 2.5, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(63, 63, 70);
  doc.text('Croquis Vectorial del Polígono Georreferenciado (WGS84)', 19, boxY + 8);

  if (rings.length > 0) {
    const allCoords = rings.flat();
    const lons = allCoords.map((c) => c[0]);
    const lats = allCoords.map((c) => c[1]);
    const minLon = Math.min(...lons);
    const maxLon = Math.max(...lons);
    const minLat = Math.min(...lats);
    const maxLat = Math.max(...lats);
    const spanLon = Math.max(1e-7, maxLon - minLon);
    const spanLat = Math.max(1e-7, maxLat - minLat);

    const drawW = 104;
    const drawH = 52;
    const scale = Math.min(drawW / spanLon, drawH / spanLat);
    const offsetX = 24 + (drawW - spanLon * scale) / 2;
    const offsetY = boxY + 14 + (drawH - spanLat * scale) / 2;

    for (const ring of rings) {
      const pts = ring.map(([lon, lat]) => [
        offsetX + (lon - minLon) * scale,
        offsetY + (maxLat - lat) * scale,
      ]);

      doc.setDrawColor(45, 106, 79);
      doc.setLineWidth(0.75);
      for (let i = 0; i < pts.length - 1; i++) {
        doc.line(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]);
      }
      doc.setFillColor(45, 106, 79);
      for (let i = 0; i < pts.length - 1; i++) {
        doc.circle(pts[i][0], pts[i][1], 1.0, 'F');
      }
    }

    doc.setFont('courier', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(82, 82, 91);
    doc.text('Vértices (Lat, Lng):', 138, boxY + 17);
    rings[0].slice(0, 7).forEach(([lon, lat], idx) => {
      doc.text(`V${idx + 1}: ${lat.toFixed(5)}, ${lon.toFixed(5)}`, 138, boxY + 23 + idx * 5.5);
    });
  } else {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(113, 113, 122);
    doc.text('Polígono disponible en plano interactivo.', 20, boxY + 38);
  }

  // Reglas Comerciales Obligatorias (UF y 14 días contado)
  const rulesY = 216;
  doc.setFillColor(255, 251, 235);
  doc.setDrawColor(252, 211, 77);
  doc.roundedRect(14, rulesY, 182, 48, 2.5, 2.5, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(146, 64, 14);
  doc.text('CONDICIONES COMERCIALES Y VIGENCIA DE LA COTIZACIÓN', 19, rulesY + 8);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.8);
  doc.setTextColor(63, 63, 70);
  const reglaA = doc.splitTextToSize(
    `a) Regla de Valor en UF: El precio oficial de la Parcela #${lote.numero_lote} está expresado en Unidades de Fomento (${formatUF(
      effectiveUf
    )}) y se pagará según el valor oficial de la UF vigente al día de la firma de la escritura de compraventa.`,
    172
  );
  doc.text(reglaA, 19, rulesY + 15);

  const reglaB = doc.splitTextToSize(
    `b) Congelamiento Contado (14 días corridos): Se respetará el precio fijo en pesos chilenos (${formatCLP(
      effectiveClp
    )}) calculado con la UF de hoy (${formatCLP(
      activeUf
    )}) únicamente si el comprador realiza las gestiones de compra al contado en un plazo máximo de 2 semanas / 14 días corridos desde la fecha de emisión. Fecha de vencimiento improrrogable: ${formatFechaLarga(
      expirationDate
    )}.`,
    172
  );
  doc.text(reglaB, 19, rulesY + 28);

  // Pie de página
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(113, 113, 122);
  doc.text(
    `${config.brand_name} · ${config.project_legal}${
      vendedorReferido ? ` · Ejecutivo: ${vendedorReferido}` : ''
    }`,
    14,
    276
  );
  doc.text(
    `Emitido el ${formatFechaLarga(issueDate)} · WhatsApp contacto: +${config.whatsapp_number}`,
    14,
    281
  );

  doc.save(`Amuley_Cotizacion_Parcela_${lote.numero_lote}.pdf`);
}

export const AI_SCENE_PRESETS = [
  {
    id: 'Vista Aérea Panorámica',
    label: 'Vista Aérea Panorámica',
    subtitle: 'Dron costero sobre lomas, accesos y horizonte oceánico',
  },
  {
    id: 'Terreno Natural y Flora Nativa',
    label: 'Terreno Natural y Flora Nativa',
    subtitle: 'Vista real a nivel de suelo con boldos, quillayes y relieve',
  },
  {
    id: 'Casa Sustentable con Paneles Solares',
    label: 'Casa Sustentable con Paneles Solares',
    subtitle: 'Vivienda en madera nativa, deck y kit fotovoltaico orientado al norte',
  },
  {
    id: 'Luz de Atardecer y Vista',
    label: 'Luz de Atardecer y Vista',
    subtitle: 'Golden hour costera proyectando sombras y vista poniente',
  },
] as const;

export type AiScenePresetId = (typeof AI_SCENE_PRESETS)[number]['id'];

export function isAiGeneratedMediaUrl(url?: string | null): boolean {
  if (!url || typeof url !== 'string') return false;
  const decoded = (() => {
    try {
      return decodeURIComponent(url).toLowerCase();
    } catch {
      return url.toLowerCase();
    }
  })();
  return (
    decoded.includes('media/ia/') ||
    decoded.includes('/uploads/ia/') ||
    decoded.includes('/ia_') ||
    decoded.includes('media=ia/')
  );
}

export function parseProjectLocationDefaults(config: ProjectConfig): {
  sector: string;
  comuna: string;
  region: string;
} {
  const subtitleClean = String(config.brand_subtitle || '')
    .split('·')[0]
    .trim();
  const parts = subtitleClean
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);

  return {
    sector: parts[0] || 'Alto Ramírez',
    comuna: parts[1] || 'Pichilemu',
    region: parts[2] || "Región de O'Higgins",
  };
}

