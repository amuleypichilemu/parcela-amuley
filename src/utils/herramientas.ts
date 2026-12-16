import * as turf from '@turf/turf';
import { jsPDF } from 'jspdf';
import * as SunCalc from 'suncalc';
import type {
  LoteRecord,
  ParcelaFeature,
  ParcelaFeatureCollection,
  ProjectConfig,
} from '../types/parcela';
import { formatCLP, formatSquareMeters, formatUF } from './formatters';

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

function getExteriorRing(feature?: ParcelaFeature): number[][] {
  if (!feature?.geometry) return [];
  if (feature.geometry.type === 'Polygon') {
    const coords = feature.geometry.coordinates as number[][][];
    return coords[0] ?? [];
  }
  if (feature.geometry.type === 'MultiPolygon') {
    const coords = feature.geometry.coordinates as number[][][][];
    return coords[0]?.[0] ?? [];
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

  const specs: Array<[string, string]> = [
    ['Superficie Total', formatSquareMeters(lote.superficie_m2)],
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
  const ring = getExteriorRing(feature);
  const boxY = 140;
  doc.setDrawColor(212, 212, 216);
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(16, boxY, 178, 92, 3, 3, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(63, 63, 70);
  doc.text('Esquema Vectorial del Polígono (WGS84)', 22, boxY + 9);

  if (ring.length >= 3) {
    const lons = ring.map((c) => c[0]);
    const lats = ring.map((c) => c[1]);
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

    // Coordinates list on right side of diagram
    doc.setFont('courier', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(82, 82, 91);
    doc.text('Vértices (Lat, Lng):', 144, boxY + 20);
    ring.slice(0, 6).forEach(([lon, lat], idx) => {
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
  const ring = getExteriorRing(feature);
  const coordStr = ring
    .map(([lng, lat]) => `${lng},${lat},${lote.cota_min_m}`)
    .join(' ');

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
      <Polygon>
        <outerBoundaryIs>
          <LinearRing>
            <coordinates>${coordStr}</coordinates>
          </LinearRing>
        </outerBoundaryIs>
      </Polygon>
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
  const ring = getExteriorRing(feature);
  if (ring.length < 3) return;

  // Local tangent-plane projection in meters relative to first vertex
  const [lon0, lat0] = ring[0];
  const metersPerDegLat = 111132;
  const metersPerDegLon = 111320 * Math.cos((lat0 * Math.PI) / 180);

  const lats = ring.map((c) => c[1]);
  const minLat = Math.min(...lats);
  const maxLat = Math.max(...lats);
  const spanLat = Math.max(1e-7, maxLat - minLat);

  const verticesDxf = ring
    .map(([lon, lat]) => {
      const x = ((lon - lon0) * metersPerDegLon).toFixed(3);
      const y = ((lat - lat0) * metersPerDegLat).toFixed(3);
      // Interpolate elevation Z between cota_min_m and cota_max_m along north-south slope
      const t = (lat - minLat) / spanLat;
      const z = (lote.cota_min_m + t * (lote.cota_max_m - lote.cota_min_m)).toFixed(2);
      return `0\nVERTEX\n8\nPARCELA_${lote.numero_lote}\n70\n32\n10\n${x}\n20\n${y}\n30\n${z}`;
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
0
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
SEQEND
0
ENDSEC
0
EOF`;

  triggerDownload(`Amuley_Parcela_${lote.numero_lote}_3D.dxf`, dxf, 'application/dxf');
}
