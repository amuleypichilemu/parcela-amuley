import { jsPDF } from 'jspdf';
import { DEFAULT_PUNTOS_INTERES } from '../data/fallbackProyecto';
import type {
  DocumentoLegalRecord,
  LegalDocSlotId,
  LoteRecord,
  ProjectConfig,
} from '../types/parcela';
import {
  formatCLP,
  formatSquareMeters,
  formatUF,
  formatUSD,
  roundTo2Decimals,
} from './formatters';
import { rasterizeAmuleyLogoDataUrl } from './herramientas';
import {
  LEGAL_DOC_SLOTS,
  formatYmdSpanish,
  getLegalDocValidityStatus,
} from './legalDocs';
import { extractDynamicEntornos } from './parcelFilters';

export interface BrochurePdfParams {
  config: ProjectConfig;
  lotes: LoteRecord[];
  documentosLegales: DocumentoLegalRecord[];
  ufRate: number;
  dolarRate: number;
}

function sanitizePdfText(raw: string): string {
  return String(raw ?? '')
    .replace(/[’‘]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/→/g, '->')
    .replace(/↔/g, '<->')
    .replace(/[^\x20-\x7E\xA0-\xFF\u2022\n]/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export async function descargarBrochureProyectoPDF({
  config,
  lotes,
  documentosLegales,
  ufRate,
  dolarRate,
}: BrochurePdfParams): Promise<void> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const slug = (config.slug || '').trim().toLowerCase();
  const isDefaultAmuley = slug === 'amuley' || (config.id === 1 && !slug);
  const logoUrl = (config.logo_url || '').trim() || (config.logo_data_url || '').trim();
  const logoPng = await rasterizeAmuleyLogoDataUrl(logoUrl, {
    allowDefaultSvg: isDefaultAmuley,
  });

  const locParts = [(config.sector || '').trim(), (config.comuna || '').trim()].filter(Boolean);
  const brandName = sanitizePdfText(config.brand_name || 'Tu Proyecto Inmobiliario');
  const brandSubtitle = sanitizePdfText(
    config.brand_subtitle ||
      (locParts.length > 0 ? `${locParts.join(', ')} · Rol Propio` : 'Parcelas con Rol Propio Individual')
  );
  const activeUf = ufRate > 0 ? ufRate : 39850;
  const activeDolar = dolarRate > 0 ? dolarRate : 965;

  const todayStr = new Date().toLocaleDateString('es-CL', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });

  // 100% Datos vivos en tiempo real desde la lista actual de parcelas cargada en memoria
  const sortedLotes = [...lotes].sort((a, b) =>
    a.numero_lote.localeCompare(b.numero_lote, 'es', { numeric: true })
  );

  const totalLots = sortedLotes.length;
  const availableLots = sortedLotes.filter((l) => l.estado === 'Disponible');
  const reservedLots = sortedLotes.filter((l) => l.estado === 'Reservado');
  const soldLots = sortedLotes.filter((l) => l.estado === 'Vendido');

  const pricedPool =
    availableLots.filter((l) => Number(l.precio_uf) > 0).length > 0
      ? availableLots.filter((l) => Number(l.precio_uf) > 0)
      : sortedLotes.filter((l) => Number(l.precio_uf) > 0);

  const minUf =
    pricedPool.length > 0
      ? Math.min(...pricedPool.map((l) => Number(l.precio_uf)))
      : 0;
  const minClp = Math.round(minUf * activeUf);
  const minUsd = Math.round(minClp / activeDolar);

  const surfaces = sortedLotes
    .map((l) => Number(l.superficie_m2))
    .filter((n) => Number.isFinite(n) && n > 0);
  const minM2 = surfaces.length > 0 ? Math.min(...surfaces) : 0;
  const avgM2 =
    surfaces.length > 0
      ? Math.round(surfaces.reduce((acc, s) => acc + s, 0) / surfaces.length)
      : 0;

  const cotaValsMin = sortedLotes
    .map((l) => Number(l.cota_min_m))
    .filter((n) => Number.isFinite(n) && n > 0);
  const cotaValsMax = sortedLotes
    .map((l) => Number(l.cota_max_m))
    .filter((n) => Number.isFinite(n) && n > 0);
  const allValidCotas = [...cotaValsMin, ...cotaValsMax];
  const minCotaPredio = allValidCotas.length > 0 ? Math.min(...allValidCotas) : null;
  const maxCotaPredio = allValidCotas.length > 0 ? Math.max(...allValidCotas) : null;

  const entornos = extractDynamicEntornos(sortedLotes).filter((e) => e.id !== 'Todas');
  const puntosInteres =
    config.puntos_interes && config.puntos_interes.length > 0
      ? config.puntos_interes
      : DEFAULT_PUNTOS_INTERES;

  const docsBySlot = new Map<LegalDocSlotId, DocumentoLegalRecord>(
    documentosLegales.map((d) => [d.tipo_doc, d])
  );
  const loadedDocsCount = LEGAL_DOC_SLOTS.filter((s) =>
    Boolean(docsBySlot.get(s.id)?.archivo_url)
  ).length;

  const MARGIN_X = 16;
  const CONTENT_W = 178;
  const PAGE_TOP = 22;
  const PAGE_BOTTOM = 272;

  // =========================================================================
  // PÁGINA 1: PORTADA EJECUTIVA, MÉTRICAS CLAVE & MODALIDADES COMERCIALES
  // =========================================================================
  doc.setFillColor(20, 48, 35);
  doc.rect(0, 0, 210, 74, 'F');

  doc.setFillColor(45, 106, 79);
  doc.rect(0, 74, 210, 6, 'F');

  if (logoPng) {
    doc.setFillColor(255, 255, 255);
    doc.circle(105, 74, 22, 'F');
    doc.addImage(logoPng, 'PNG', 85, 54, 40, 40);
  }

  doc.setTextColor(187, 247, 208);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text('BROCHURE COMERCIAL & DOSSIER PROPTECH', 105, 19, { align: 'center' });

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(22);
  doc.text(brandName.toUpperCase(), 105, 31, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10.5);
  doc.setTextColor(226, 232, 240);
  doc.text("Alto Ramírez, Pichilemu · Región de O'Higgins, Chile", 105, 40, {
    align: 'center',
  });

  // Título central portada
  doc.setTextColor(24, 24, 27);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text(
    minM2 > 0
      ? `Parcelas desde ${formatSquareMeters(minM2)} con Rol Propio Individual`
      : 'Parcelas con Rol Propio Individual DL 3.516',
    105,
    111,
    { align: 'center' }
  );

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(63, 63, 70);
  const introText = sanitizePdfText(
    `${brandSubtitle}. ${
      config.project_desc ||
      'Proyecto de loteo costero con bosque nativo, lomas suaves, trazado georreferenciado, factibilidad hídrica/solar y resguardo jurídico DL 3.516.'
    }`
  );
  const introLines = doc.splitTextToSize(introText, CONTENT_W - 8);
  doc.text(introLines.slice(0, 3), 105, 119, { align: 'center', maxWidth: CONTENT_W - 8 });

  // Cuadrícula 4 Métricas Clave Vivas (D1)
  const kpiY = 140;
  const cardW = (CONTENT_W - 6) / 2;
  const cardH = 26;

  const kpis = [
    {
      kicker: 'INVENTARIO EN VIVO (D1)',
      value: `${totalLots} ${totalLots === 1 ? 'Parcela Total' : 'Parcelas Totales'}`,
      detail: `${availableLots.length} disp. · ${reservedLots.length} res. · ${soldLots.length} vend.`,
    },
    {
      kicker: 'VALOR DESDE (UF HOY)',
      value: minUf > 0 ? formatUF(minUf) : 'Consultar',
      detail:
        minUf > 0
          ? `Equiv. ${formatCLP(minClp)} · USD ${formatUSD(minUsd)} (UF ${formatCLP(activeUf)})`
          : `UF referencia hoy: ${formatCLP(activeUf)}`,
    },
    {
      kicker: 'SUPERFICIE DESDE',
      value: minM2 > 0 ? formatSquareMeters(minM2) : '5.000 m²',
      detail:
        avgM2 > 0
          ? `Promedio loteo: ${formatSquareMeters(avgM2)} · Rol SII propio`
          : 'Subdivisión agrícola · Rol SII propio',
    },
    {
      kicker: 'RELIEVE Y RESGUARDO LEGAL',
      value:
        minCotaPredio !== null && maxCotaPredio !== null
          ? `${Math.round(minCotaPredio)} a ${Math.round(maxCotaPredio)} m.s.n.m.`
          : 'Topografía DEM Satelital',
      detail: `DL 3.516 · ${loadedDocsCount} de ${LEGAL_DOC_SLOTS.length} antecedentes verificados`,
    },
  ];

  kpis.forEach((kpi, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const x = MARGIN_X + col * (cardW + 6);
    const y = kpiY + row * (cardH + 5);

    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(212, 212, 216);
    doc.roundedRect(x, y, cardW, cardH, 2.5, 2.5, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(45, 106, 79);
    doc.text(kpi.kicker, x + 5, y + 7);

    doc.setFontSize(13);
    doc.setTextColor(24, 24, 27);
    doc.text(kpi.value, x + 5, y + 15.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(82, 82, 91);
    doc.text(kpi.detail, x + 5, y + 21.5, { maxWidth: cardW - 10 });
  });

  // Modalidades Comerciales Transparentes
  const commY = 205;
  doc.setFillColor(236, 253, 245);
  doc.setDrawColor(167, 243, 208);
  doc.roundedRect(MARGIN_X, commY, CONTENT_W, 46, 2.5, 2.5, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(20, 83, 45);
  doc.text('CONDICIONES COMERCIALES TRANSPARENTES Y SIN COMISIONES', MARGIN_X + 6, commY + 9);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.8);
  doc.setTextColor(39, 39, 42);
  const commBullets = [
    `• Regla Oficial UF y Garantía 14 Días Contado: Precios expresados en UF vigentes al día de escritura. Al cotizar en el portal se congela el valor en CLP por 14 días corridos pagando al contado.`,
    `• Financiamiento Directo Flexible: Opción de pie desde el 40% al firmar promesa y saldo en cuotas fijas en UF de hasta 36 meses, sin evaluación bancaria.`,
    `• Reserva Formal con $500.000 (descontables del valor final) y firma directa en Notaría de Pichilemu o Santiago (${sanitizePdfText(
      config.project_legal || 'Rol propio individual'
    )}).`,
  ];
  let cy = commY + 16;
  for (const line of commBullets) {
    const wrapped = doc.splitTextToSize(line, CONTENT_W - 12);
    doc.text(wrapped, MARGIN_X + 6, cy);
    cy += wrapped.length * 4.2 + 1.8;
  }

  // Pie de portada
  doc.setDrawColor(228, 228, 231);
  doc.line(MARGIN_X, 266, MARGIN_X + CONTENT_W, 266);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(45, 106, 79);
  doc.text(`Contacto Directo Ventas: WhatsApp +${config.whatsapp_number}`, MARGIN_X, 274);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(113, 113, 122);
  doc.text(`Emisión en línea: ${todayStr}`, MARGIN_X + CONTENT_W, 274, { align: 'right' });

  // =========================================================================
  // PÁGINA 2+: ENTORNOS REALES, DISTANCIAS E INVENTARIO COMPLETO PAGINADO
  // =========================================================================
  doc.addPage();
  let y = PAGE_TOP;

  const ensurePageSpace = (neededMm: number) => {
    if (y + neededMm > PAGE_BOTTOM) {
      doc.addPage();
      y = PAGE_TOP;
    }
  };

  doc.setFillColor(45, 106, 79);
  doc.roundedRect(MARGIN_X, y, CONTENT_W, 10, 2, 2, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(255, 255, 255);
  doc.text('1. ENTORNOS DEL PROYECTO Y CONECTIVIDAD COSTERA', MARGIN_X + 5, y + 6.8);
  y += 15;

  // Entornos dinámicos desde D1 con altura adaptable y cero superposición
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(27, 67, 50);
  doc.text(`Entornos y Topografías Activas en el Loteo (${entornos.length})`, MARGIN_X, y);
  y += 5;

  if (entornos.length > 0) {
    const eW = (CONTENT_W - 5) / 2;
    for (let i = 0; i < entornos.length; i += 2) {
      const pair = entornos.slice(i, i + 2);
      const prepared = pair.map((env) => {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.5);
        const labelText = sanitizePdfText(env.label);
        const labelLines = doc.splitTextToSize(labelText, eW - 34).slice(0, 2);

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.6);
        const subText = sanitizePdfText(env.sublabel);
        const subLines = doc.splitTextToSize(subText, eW - 8).slice(0, 2);

        const titleBlockH = labelLines.length * 3.9;
        const subBlockH = subLines.length * 3.5;
        const height = 5 + titleBlockH + 2.2 + subBlockH + 3.5;
        return { env, labelLines, subLines, titleBlockH, height };
      });

      const rowHeight = Math.max(...prepared.map((p) => p.height));
      ensurePageSpace(rowHeight + 3);

      prepared.forEach((item, colIdx) => {
        const ex = MARGIN_X + colIdx * (eW + 5);
        const ey = y;

        doc.setFillColor(248, 250, 252);
        doc.setDrawColor(228, 228, 231);
        doc.roundedRect(ex, ey, eW, rowHeight, 2, 2, 'FD');

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.5);
        doc.setTextColor(24, 24, 27);
        item.labelLines.forEach((line: string, lineIdx: number) => {
          doc.text(line, ex + 4, ey + 5.2 + lineIdx * 3.9);
        });

        doc.setFontSize(8);
        doc.setTextColor(45, 106, 79);
        doc.text(
          `${item.env.disponibles}/${item.env.total} disp.`,
          ex + eW - 4,
          ey + 5.2,
          { align: 'right' }
        );

        const subStartY = ey + 5.2 + item.titleBlockH + 1.8;
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.6);
        doc.setTextColor(82, 82, 91);
        item.subLines.forEach((sLine: string, sIdx: number) => {
          doc.text(sLine, ex + 4, subStartY + sIdx * 3.5);
        });
      });

      y += rowHeight + 3;
    }
    y += 3;
  }

  // Distancias reales a Puntos de Interés
  ensurePageSpace(25);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(27, 67, 50);
  doc.text('Distancias Reales a Puntos de Interés · Alto Ramírez, Pichilemu', MARGIN_X, y);
  y += 5;

  const poiList = puntosInteres;
  for (const poi of poiList) {
    const descLines = doc
      .splitTextToSize(sanitizePdfText(poi.descripcion || ''), CONTENT_W - 8)
      .slice(0, 2);
    const poiH = 8.5 + descLines.length * 3.6 + 2.5;
    ensurePageSpace(poiH + 2.5);

    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(228, 228, 231);
    doc.roundedRect(MARGIN_X, y, CONTENT_W, poiH, 1.8, 1.8, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.8);
    doc.setTextColor(24, 24, 27);
    doc.text(sanitizePdfText(poi.nombre), MARGIN_X + 4, y + 5.4, {
      maxWidth: CONTENT_W - 55,
    });

    doc.setTextColor(45, 106, 79);
    doc.text(
      `${poi.distancia_km.toLocaleString('es-CL')} km · ${poi.tiempo_min} min en vehículo`,
      MARGIN_X + CONTENT_W - 4,
      y + 5.4,
      { align: 'right' }
    );

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(82, 82, 91);
    descLines.forEach((dLine: string, idx: number) => {
      doc.text(dLine, MARGIN_X + 4, y + 10.2 + idx * 3.6);
    });
    y += poiH + 2.2;
  }

  y += 4;

  // =========================================================================
  // TABLA INVENTARIO COMPLETO DE PARCELAS (ORDENADAS POR N°, CON SALTO > 18 FILAS)
  // =========================================================================
  const drawInventoryTableHeader = (isContinuation: boolean) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(27, 67, 50);
    doc.text(
      isContinuation
        ? `Listado Completo de Parcelas (continuación · ${totalLots} lotes)`
        : `Valores y Superficies Vigentes (${totalLots} parcelas ordenadas por N° de Lote)`,
      MARGIN_X,
      y
    );
    y += 4;

    doc.setFillColor(244, 244, 245);
    doc.setDrawColor(212, 212, 216);
    doc.rect(MARGIN_X, y, CONTENT_W, 7.5, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(63, 63, 70);
    doc.text('Lote', MARGIN_X + 2, y + 5);
    doc.text('Rol SII', MARGIN_X + 15, y + 5);
    doc.text('Sup. Total', MARGIN_X + 35, y + 5);
    doc.text('Sup. Útil', MARGIN_X + 55, y + 5);
    doc.text('Entorno / Topografía', MARGIN_X + 75, y + 5);
    doc.text('Estado', MARGIN_X + 122, y + 5);
    doc.text('Valor UF', MARGIN_X + 156, y + 5, { align: 'right' });
    doc.text('Equiv. CLP', MARGIN_X + CONTENT_W - 2, y + 5, { align: 'right' });
    y += 7.5;
  };

  ensurePageSpace(24);
  drawInventoryTableHeader(false);

  let rowsOnPage = 0;

  for (const l of sortedLotes) {
    const utilM2 = Number.isFinite(Number(l.superficie_util_m2))
      ? Number(l.superficie_util_m2)
      : Math.max(0, Number(l.superficie_m2) - Number(l.superficie_servidumbre_m2 ?? 0));
    const effClp =
      l.precio_modo_master === 'clp'
        ? Math.round(l.precio_clp)
        : Math.round(l.precio_uf * activeUf);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.4);
    const topoClean = sanitizePdfText(String(l.topografia || '-'));
    const topoLines = doc.splitTextToSize(topoClean, 43).slice(0, 2);
    const rowH = topoLines.length > 1 ? 10.2 : 7.2;

    if (rowsOnPage >= 18 || y + rowH > PAGE_BOTTOM) {
      doc.addPage();
      y = PAGE_TOP;
      rowsOnPage = 0;
      drawInventoryTableHeader(true);
    }

    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(228, 228, 231);
    doc.rect(MARGIN_X, y, CONTENT_W, rowH, 'FD');

    const textY = y + 4.7;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(24, 24, 27);
    doc.text(`#${l.numero_lote}`, MARGIN_X + 2, textY);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.4);
    doc.setTextColor(63, 63, 70);
    doc.text(sanitizePdfText(String(l.rol_sii || '-')).slice(0, 11), MARGIN_X + 15, textY);
    doc.text(formatSquareMeters(l.superficie_m2), MARGIN_X + 35, textY);
    doc.text(formatSquareMeters(roundTo2Decimals(utilM2)), MARGIN_X + 55, textY);

    // Entorno / Topografía estrictamente contenido en [MARGIN_X + 75 .. MARGIN_X + 118]
    topoLines.forEach((tLine: string, tIdx: number) => {
      doc.text(tLine, MARGIN_X + 75, textY + tIdx * 3.6);
    });

    // Columna Estado independiente [MARGIN_X + 122 .. MARGIN_X + 139]
    if (l.estado === 'Disponible') {
      doc.setTextColor(21, 128, 61);
    } else if (l.estado === 'Reservado') {
      doc.setTextColor(180, 83, 9);
    } else {
      doc.setTextColor(185, 28, 28);
    }
    doc.setFont('helvetica', 'bold');
    doc.text(l.estado, MARGIN_X + 122, textY);

    // Columna Valor UF independiente alineada a la derecha [MARGIN_X + 156]
    doc.setTextColor(45, 106, 79);
    doc.text(formatUF(l.precio_uf), MARGIN_X + 156, textY, { align: 'right' });

    // Columna Equiv. CLP independiente alineada a la derecha [MARGIN_X + 176]
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(39, 39, 42);
    doc.text(formatCLP(effClp), MARGIN_X + CONTENT_W - 2, textY, { align: 'right' });

    y += rowH;
    rowsOnPage += 1;
  }

  // =========================================================================
  // CAPÍTULO FINAL: INNOVACIÓN PROPTECH & TRANSPARENCIA JURÍDICA DL 3.516
  // =========================================================================
  doc.addPage();
  let yTech = PAGE_TOP;

  const ensureTechSpace = (neededMm: number) => {
    if (yTech + neededMm > PAGE_BOTTOM) {
      doc.addPage();
      yTech = PAGE_TOP;
    }
  };

  doc.setFillColor(27, 67, 50);
  doc.roundedRect(MARGIN_X, yTech, CONTENT_W, 11, 2, 2, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(255, 255, 255);
  doc.text(
    '2. INNOVACIÓN INMOBILIARIA (PROPTECH) Y TRANSPARENCIA JURÍDICA DL 3.516',
    MARGIN_X + 5,
    yTech + 7.2
  );
  yTech += 16;

  const techPillars = [
    {
      title: 'Experiencia Digital en Terreno: Masterplan 2D / 3D a Ancho Completo',
      desc:
        'Cartografía interactiva MapLibre GL JS con relieve tridimensional Terrarium DEM, imágenes satelitales Esri World Imagery con zoom seguro calibrado (17.2), selector translúcido de lotes con efecto cristal y filtros dinámicos generados desde los atributos reales de cada parcela.',
    },
    {
      title: 'Modo Terreno Offline (PWA + GPS Satelital sin Cobertura Móvil)',
      desc:
        'Tecnología de caché geográfico en el dispositivo que pre-descarga teselas satelitales (zooms 14 al 17) y polígonos vectoriales en Cache API y localStorage. Permite a clientes y vendedores recorrer el predio y verificar vértices en terreno con GPS en vivo sin señal de internet.',
    },
    {
      title: 'Estudio Visual Dual: Fotografía Real de Alta Resolución y Cloudflare Workers AI',
      desc:
        'Visualización inmersiva que combina registros fotográficos reales del predio (JPG/PNG/WebP) en Cloudflare R2 con renderizado contextual georreferenciado mediante Cloudflare Workers AI (modelo flux-1-schnell), reflejando la vegetación nativa costera y topografía de Pichilemu.',
    },
    {
      title: 'Ingeniería Preliminar por Parcela: Solar 620W, Napa Satelital DEM y Cierre',
      desc:
        `Cada parcela incorpora simulador fotovoltaico con paneles bifaciales de 620W + inversor de 12.000W orientados al Norte Geográfico, estimación satelital de profundidad de pozo según elevación m.s.n.m. (base ${
          config.pozo_profundidad_base_m ?? 25
        } m · ${formatCLP(config.pozo_costo_metro_clp ?? 120000)}/m) y cubicación por metro lineal de cerco perimetral (${formatCLP(
          config.cierre_costo_metro_clp ?? 12000
        )}/m).`,
    },
    {
      title: 'Cotización Formal Instantánea con Regla UF y Garantía 14 Días Contado',
      desc:
        'Cualquier comprador puede comparar hasta 6 parcelas en paralelo y emitir su Cotización Formal PDF georreferenciada con croquis vectorial, desglose de superficies útil y servidumbre, y precio fijo en pesos chilenos garantizado por 14 días corridos pagando al contado.',
    },
    {
      title: 'Carpeta Legal DL 3.516 Auditada con Captura Obligatoria de Leads',
      desc:
        'Custodia documental de 7 ranuras oficiales en Cloudflare R2 con monitoreo de vigencia de 90 días en certificados CBR y captura previa obligatoria de datos de contacto (Nombre, Email, WhatsApp) antes de la descarga, asegurando trazabilidad por vendedor.',
    },
    {
      title: 'Portal Multi-Parcelación (➕ Nueva Parcelación) sobre D1 y R2 Aislados',
      desc:
        'Gestión centralizada de múltiples loteos desde una sola plataforma: el botón "➕ Nueva Parcelación" crea proyectos independientes con aislamiento estricto por proyecto_id en Cloudflare D1 y rutas R2 separadas, habilitando selector público automático cuando hay 2 o más proyectos activos.',
    },
    {
      title: 'Videos Promocionales Adaptativos (YouTube 16:9 y Shorts 9:16)',
      desc:
        'Galería audiovisual inteligente con incrustación privada (youtube-nocookie.com) y detección automática de Shorts verticales 9:16. Ajusta dinámicamente su distribución según la cantidad de videos activos (0 oculto, 1 protagonista, 2 simétrico, 3 asimétrico y 4+ con galería de miniaturas).',
    },
    {
      title: 'Postventa y Check-in de Escrituración (4 Fases / 10 Hitos + R2 Privado)',
      desc:
        'Al marcar una parcela como vendida se abre automáticamente su expediente digital para controlar 10 hitos legales (Notaría, Carátula e Inscripción CBR, Aviso SII F2890 y Entrega Material) con 8 ranuras privadas de respaldos PDF resguardadas en Cloudflare R2.',
    },
  ];

  for (const pillar of techPillars) {
    const descLines = doc.splitTextToSize(pillar.desc, CONTENT_W - 10);
    const boxH = 10 + descLines.length * 3.9;
    ensureTechSpace(boxH + 3.5);

    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(212, 212, 216);
    doc.roundedRect(MARGIN_X, yTech, CONTENT_W, boxH, 2.2, 2.2, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.2);
    doc.setTextColor(45, 106, 79);
    doc.text(pillar.title, MARGIN_X + 5, yTech + 6);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(63, 63, 70);
    doc.text(descLines, MARGIN_X + 5, yTech + 10.5);
    yTech += boxH + 3.5;
  }

  yTech += 2;
  ensureTechSpace(22);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(27, 67, 50);
  doc.text(
    `Carpeta Legal Digital Auditada · Decreto Ley 3.516 (${loadedDocsCount} de ${LEGAL_DOC_SLOTS.length} en línea)`,
    MARGIN_X,
    yTech
  );
  yTech += 5;

  for (const slot of LEGAL_DOC_SLOTS) {
    const existing = docsBySlot.get(slot.id);
    const validity = getLegalDocValidityStatus(existing, slot);
    const hasFile = Boolean(existing?.archivo_url);

    let statusText = slot.optional ? 'Opcional (crédito)' : 'Disponible a solicitud';
    if (hasFile) {
      statusText =
        validity.state === 'valid' || validity.state === 'expiring_soon'
          ? `Verificado en línea (${validity.badgeLabel})`
          : validity.state === 'expired'
            ? 'En renovación CBR'
            : `Verificado en línea (${slot.validityLabel})`;
      if (existing?.fecha_emision) {
        statusText += ` · Emisión ${formatYmdSpanish(existing.fecha_emision)}`;
      }
    }

    ensureTechSpace(13.5);
    doc.setFillColor(hasFile ? 236 : 250, hasFile ? 253 : 250, hasFile ? 245 : 250);
    doc.setDrawColor(hasFile ? 167 : 228, hasFile ? 243 : 228, hasFile ? 208 : 231);
    doc.roundedRect(MARGIN_X, yTech, CONTENT_W, 11.5, 1.8, 1.8, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.3);
    doc.setTextColor(24, 24, 27);
    doc.text(`0${slot.order}. ${slot.title}`, MARGIN_X + 4, yTech + 4.8);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.6);
    doc.setTextColor(82, 82, 91);
    doc.text(slot.authority, MARGIN_X + 4, yTech + 9.2);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.6);
    doc.setTextColor(hasFile ? 20 : 113, hasFile ? 83 : 113, hasFile ? 45 : 122);
    doc.text(sanitizePdfText(statusText), MARGIN_X + CONTENT_W - 4, yTech + 6.8, {
      align: 'right',
    });

    yTech += 13;
  }

  // Running headers & footers en todas las páginas interiores (2..N)
  const totalPages = doc.getNumberOfPages();
  for (let p = 2; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFillColor(248, 250, 252);
    doc.rect(0, 0, 210, 14, 'F');
    doc.setDrawColor(228, 228, 231);
    doc.line(MARGIN_X, 14, MARGIN_X + CONTENT_W, 14);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(45, 106, 79);
    doc.text(`${brandName} · Brochure Comercial e Innovación PropTech`, MARGIN_X, 9);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(113, 113, 122);
    doc.text(`UF ref.: ${formatCLP(activeUf)} · ${todayStr}`, MARGIN_X + CONTENT_W, 9, {
      align: 'right',
    });

    doc.setDrawColor(228, 228, 231);
    doc.line(MARGIN_X, 283, MARGIN_X + CONTENT_W, 283);
    doc.setFontSize(8);
    doc.setTextColor(113, 113, 122);
    doc.text(
      `Consultas y visitas a terreno: WhatsApp +${config.whatsapp_number}`,
      MARGIN_X,
      289
    );
    doc.text(`Página ${p} de ${totalPages}`, MARGIN_X + CONTENT_W, 289, { align: 'right' });
  }

  const safeSlug = brandName.replace(/[^a-zA-Z0-9]+/g, '_');
  doc.save(`${safeSlug}_Brochure_Comercial_PropTech.pdf`);
}
