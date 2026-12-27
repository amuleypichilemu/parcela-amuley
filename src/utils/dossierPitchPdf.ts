import { jsPDF } from 'jspdf';
import type {
  DocumentoLegalRecord,
  LegalDocSlotId,
  LoteRecord,
  ProjectConfig,
} from '../types/parcela';
import { formatCLP, formatSquareMeters, formatUF, formatUSD } from './formatters';
import { rasterizeAmuleyLogoDataUrl } from './herramientas';

const LEGAL_DOC_SLOT_IDS: readonly LegalDocSlotId[] = [
  'dominio_vigente',
  'hipotecas_gravamenes',
  'plano_sag_cbr',
  'roles_sii',
  'contribuciones_tgr',
  'no_expropiacion',
  'escritura_servidumbre',
];

export type PitchAudienceId = 'comercial' | 'corfo' | 'municipal' | 'franquicia';

export interface PitchAudienceProfile {
  id: PitchAudienceId;
  shortLabel: string;
  badge: string;
  title: string;
  subtitle: string;
  executiveThesis: string;
  pillars: Array<{
    title: string;
    detail: string;
  }>;
  differentiators: string[];
  recommendedNextStep: string;
}

export interface PitchProjectMetrics {
  brandName: string;
  brandSubtitle: string;
  totalLots: number;
  availableLots: number;
  reservedLots: number;
  soldLots: number;
  minUf: number;
  minClp: number;
  minUsd: number;
  avgM2: number;
  minCotaM: number | null;
  maxCotaM: number | null;
  loadedLegalDocs: number;
  totalLegalSlots: number;
  activeVideosCount: number;
  ufRate: number;
  dolarRate: number;
}

export interface PortalComparisonRow {
  dimension: string;
  traditionalPortal: string;
  propTechPlatform: string;
}

export const PORTAL_COMPARISON_MATRIX: PortalComparisonRow[] = [
  {
    dimension: 'Exploración espacial del terreno',
    traditionalPortal: 'Fotos estáticas y mapa genérico con un solo pin aproximado.',
    propTechPlatform: 'Gemelo Digital 2D/3D (MapLibre GL JS) con polígonos reales, relieve DEM y modo ampliado.',
  },
  {
    dimension: 'Visita física sin cobertura móvil',
    traditionalPortal: 'La aplicación deja de cargar mapas al perder señal rural.',
    propTechPlatform: 'Modo Terreno Offline PWA + Cache API (teselas zooms 14-17) y GPS satelital sin señal.',
  },
  {
    dimension: 'Precios, UF y cierre comercial',
    traditionalPortal: 'Valores desactualizados en CLP y respuestas manuales tardías.',
    propTechPlatform: 'Indexación viva a UF/USD, garantía 14 días contado, cotización PDF formal y reservas 72h.',
  },
  {
    dimension: 'Factibilidad técnica en parcela',
    traditionalPortal: 'Sin datos de energía solar, agua subterránea ni costos de cierre.',
    propTechPlatform: 'Simulador solar (620W + inversor 12kW), estimación de napa por cota DEM y cerco por metro.',
  },
  {
    dimension: 'Respaldo legal DL 3.516',
    traditionalPortal: 'Envío informal de PDFs por correo o WhatsApp sin control.',
    propTechPlatform: 'Carpeta Legal R2 de 7 ranuras con OCR de fechas, alertas a 7 días y captura de leads.',
  },
  {
    dimension: 'Contenido visual y atribución',
    traditionalPortal: 'Dependencia de desarrolladores externos para cada cambio y cero tracking de vendedores.',
    propTechPlatform: 'CMS total sin código, Estudio Visual IA (Workers AI), galería, YouTube/360° y links ?ref=.',
  },
  {
    dimension: 'Cierre legal y multi-proyecto',
    traditionalPortal: 'Hojas de cálculo sueltas para escrituras y una web distinta por cada loteo.',
    propTechPlatform: 'Postventa y Escrituras (4 fases / 10 hitos + R2 privado) y consola Multi-Proyecto Marca Blanca (Activo/Borrador).',
  },
];

export const PITCH_AUDIENCE_PROFILES: Record<PitchAudienceId, PitchAudienceProfile> = {
  comercial: {
    id: 'comercial',
    shortLabel: 'Comercial e Inmobiliarias',
    badge: 'Velocidad de Cierre & Conversión',
    title: 'Pitch Comercial & Desarrolladores Inmobiliarios',
    subtitle: 'Infraestructura PropTech orientada a acelerar ventas, transparencia jurídica y trazabilidad comercial.',
    executiveThesis:
      'Convierte la exploración de parcelas rurales en una experiencia de compra instantánea, transparente y autoservicio que reduce la fricción de venta a distancia, protege márgenes con indexación UF y profesionaliza la fuerza de ventas.',
    pillars: [
      {
        title: 'Cotizaciones PDF Formales Indexadas a UF + Garantía 14 Días',
        detail:
          'Cada comprador genera su cotización PDF con croquis georreferenciado del polígono, valores en UF al día y regla de congelamiento en CLP por 14 días corridos al pagar al contado.',
      },
      {
        title: 'Reservas Controladas de 72 Horas y Stock en Vivo',
        detail:
          'Registro automático de fecha_reserva en Cloudflare D1 con alertas preventivas tras 72 horas sin cierre para liberar inventario oportunamente y evitar ventas cruzadas.',
      },
      {
        title: 'Transparencia DL 3.516 que Destraba Decisiones Legales',
        detail:
          'Carpeta Legal de 7 ranuras en Cloudflare R2 lista para abogados y notarías, exigiendo registro de Nombre, Correo y WhatsApp antes de la descarga para alimentar el pipeline comercial.',
      },
      {
        title: 'Trazabilidad y Comisiones por Vendedor (?ref=)',
        detail:
          'Cada ejecutivo comparte su enlace único (?ref=correo) que atribuye automáticamente consultas web, leads de Carpeta Legal y clics hacia WhatsApp para liquidar comisiones sin disputas.',
      },
    ],
    differentiators: [
      'Ahorro directo en comisiones de portales terceros e intermediarios externos.',
      'Videos promocionales adaptativos (YouTube + Shorts 9:16), comparador de hasta 6 lotes, galería por parcela y tours 360° que pre-califican compradores remotos.',
      '3 vías de carga (CAD .DXF con MultiPolygon, Editor Manual satelital y Cuadro de Superficies PDF) + módulo de Postventa y Escrituras (4 fases / 10 hitos con respaldos PDF en R2).',
    ],
    recommendedNextStep:
      'Activar la fuerza de ventas con enlaces personalizados (?ref=), cargar la Carpeta Legal DL 3.516 completa y difundir cotizaciones PDF en campañas de captación.',
  },
  corfo: {
    id: 'corfo',
    shortLabel: 'Innovación / CORFO',
    badge: 'PropTech & Deep Tech Rural',
    title: 'Pitch Innovación & Fondos Públicos (CORFO / Start-Up)',
    subtitle: 'Digitalización territorial sostenible de zonas rurales mediante Edge Computing, cartografía 3D e IA generativa.',
    executiveThesis:
      'Resuelve la brecha tecnológica y de conectividad del mercado de suelo rural combinando un Gemelo Digital 3D offline-first con modelamiento hidrogeológico/solar satelital y computación Edge Serverless de huella energética mínima.',
    pillars: [
      {
        title: 'Gemelo Digital 3D & Navegación Offline Sin Cobertura Celular',
        detail:
          'Motor vectorial MapLibre GL JS con relieve DEM, barra lateral de acceso por lote y empaquetamiento PWA + Cache API (teselas Esri zooms 14-17 + GeoJSON) para operar con GPS satelital en zonas sin señal.',
      },
      {
        title: 'Modelamiento Hidrogeológico Satelital (DEM) + Simulación Fotovoltaica',
        detail:
          'Integración con Open-Meteo Elevation sobre centroides reales de polígonos para estimar profundidad de napa freática y simulador solar calibrado por latitud/longitud (paneles 620W + inversor 12.000W) impulsando proyectos off-grid.',
      },
      {
        title: 'IA Generativa Contextual en el Borde (Cloudflare Workers AI)',
        detail:
          'Generación de visualizaciones arquitectónicas y paisajísticas contextualizadas a flora nativa y topografía local mediante flux-1-schnell ([ai] binding = "AI"), reduciendo traslados físicos exploratorios.',
      },
      {
        title: 'Arquitectura Edge Serverless de Baja Huella Ecológica',
        detail:
          'Despliegue distribuido sobre Cloudflare Pages Functions, D1 (SQLite en el borde) y R2 Storage sin servidores ociosos 24/7, logrando tiempos de respuesta sub-50ms y consumo energético mínimo.',
      },
    ],
    differentiators: [
      'Cero dependencia de hardware propietario o servidores dedicados pesados.',
      'Democratización de análisis técnico (elevaciones, pendientes, radiación solar y costos llave en mano) para compradores y pequeños desarrolladores rurales.',
      'Escalabilidad inmediata hacia monitoreo predial, inventario agrícola-ecológico y exportación de tecnología PropTech chilena a LATAM.',
    ],
    recommendedNextStep:
      'Presentar métricas de validación en terreno (recorridos offline, consultas DEM y cotizaciones generadas) como base empírica para escalamiento e I+D aplicado.',
  },
  municipal: {
    id: 'municipal',
    shortLabel: 'Municipalidades',
    badge: 'Ordenamiento Territorial',
    title: 'Pitch Municipalidades & Ordenamiento Territorial',
    subtitle: 'Trazabilidad normativa DL 3.516, certeza jurídica ciudadana y planificación rural sustentable.',
    executiveThesis:
      'Aporta transparencia verificable al desarrollo de subdivisiones rústicas bajo Decreto Ley 3.516, ordenando en un solo repositorio público la información predial SII/SAG/CBR y fomentando estándares constructivos autosustentables.',
    pillars: [
      {
        title: 'Certeza Jurídica DL 3.516 y Control Documental Trazable',
        detail:
          'Centraliza en línea los 7 antecedentes clave exigidos en transacciones prediales: Dominio Vigente CBR, Hipotecas y Gravámenes, Plano SAG timbrado y archivado, Roles SII, Contribuciones TGR, No Expropiación y Servidumbres.',
      },
      {
        title: 'Trazabilidad Exacta de Roles SII, Polígonos y Servidumbres',
        detail:
          'Cada unidad predial refleja su Rol de Avalúo individual, superficie útil versus superficie afecta a servidumbre de tránsito, deslindes estacados y geometrías reales exportadas desde topografía CAD (.DXF).',
      },
      {
        title: 'Transparencia Activa hacia la Ciudadanía y Compradores',
        detail:
          'Evita asimetrías de información, loteos irregulares sin roles ("cesiones de derechos") y promesas opacas al exhibir vigencia de certificados CBR con alertas automáticas cada 90 días.',
      },
      {
        title: 'Planificación Sustentable e Integración con Entorno Local',
        detail:
          'Promueve soluciones autónomas limpias (dimensionamiento fotovoltaico off-grid, cálculo responsable de captación hídrica y fosa séptica certificada) respetando pendientes, quebradas y bosque nativo.',
      },
    ],
    differentiators: [
      'Visor territorial público auditable que distingue servidumbres de tránsito respecto de lotes individuales.',
      'Bitácora fotográfica georreferenciada de avances de obra civil (caminos estabilizados, portón, estacado topográfico).',
      'Fácil adopción como portal estándar de transparencia predial y fomento productivo comunal.',
    ],
    recommendedNextStep:
      'Habilitar enlace institucional hacia la Carpeta Legal pública y compartir el visor cartográfico como estándar de buenas prácticas territoriales.',
  },
  franquicia: {
    id: 'franquicia',
    shortLabel: 'Franquicia SaaS',
    badge: 'Marca Blanca Multi-Dominio',
    title: 'Pitch Emprendedores & Franquicia SaaS Multi-Dominio',
    subtitle: 'Modelo de negocio replicable de marca blanca para operar múltiples loteos en dominios propios con costo marginal cercano a cero.',
    executiveThesis:
      'Transforma un desarrollo inmobiliario en un producto SaaS de marca blanca listo para franquiciar: cualquier emprendedor o corredora puede levantar su propio portal 2D/3D con IA y Modo Offline en minutos sobre infraestructura Serverless de bajísimo costo fijo.',
    pillars: [
      {
        title: 'Marca Blanca Instantánea y CMS Total Sin Código',
        detail:
          'Cada franquicia crea proyectos desde "+ Nueva Parcelación", alterna entre ellos con EDITANDO:, usa el modo Activo/Borrador y personaliza logo en R2, color corporativo, WhatsApp, costos llave en mano, textos web, videos YouTube y fotos IA.',
      },
      {
        title: 'Despliegue Multi-Dominio Sobre Infraestructura Edge de Bajo Costo',
        detail:
          'Cada cliente opera aislado en su propio dominio con Cloudflare Pages + base D1 + bucket R2 dedicado (sin VPS costosos), logrando costos operativos mínimos y márgenes SaaS superiores al 85%.',
      },
      {
        title: 'Onboarding Rápido: De Plano CAD (.DXF) a Portal Vivo en Minutos',
        detail:
          'Sube el archivo CAD (.DXF) del nuevo proyecto, importa el cuadro de superficies desde PDF, calcula elevaciones DEM con 1 clic y auto-clasifica entornos automáticamente.',
      },
      {
        title: 'Monetización Modular para Corredores y Gestores Inmobiliarios',
        detail:
          'Modelo escalable por setup inicial + suscripción mensual por proyecto activo o licencia por equipo comercial con cuentas de vendedores (?ref=) ilimitadas.',
      },
    ],
    differentiators: [
      'Stack estandarizado y portable: esquema SQL maestro único (database/schema.sql) + configuración declarativa (wrangler.toml).',
      'Diferenciación comercial abismal frente a sitios genéricos de WordPress o portales clasificados.',
      'Manual Técnico de despliegue incluido para habilitar nuevas instancias de forma repetible y auditable.',
    ],
    recommendedNextStep:
      'Empaquetar el onboarding (DXF + PDF Superficies + Script SQL Maestro) como kit de lanzamiento para nuevos proyectos asociados y licenciatarios.',
  },
};

export const PITCH_AUDIENCE_ORDER: PitchAudienceId[] = [
  'comercial',
  'corfo',
  'municipal',
  'franquicia',
];

export function computePitchProjectMetrics({
  config,
  lotes,
  documentosLegales,
  ufRate,
  dolarRate,
}: {
  config: ProjectConfig;
  lotes: LoteRecord[];
  documentosLegales: DocumentoLegalRecord[];
  ufRate: number;
  dolarRate: number;
}): PitchProjectMetrics {
  const safeUf = ufRate > 0 ? ufRate : 39850;
  const safeDolar = dolarRate > 0 ? dolarRate : 965;

  const totalLots = lotes.length;
  const availableLots = lotes.filter((l) => l.estado === 'Disponible').length;
  const reservedLots = lotes.filter((l) => l.estado === 'Reservado').length;
  const soldLots = lotes.filter((l) => l.estado === 'Vendido').length;

  const availPool = lotes.filter((l) => l.estado === 'Disponible' && Number(l.precio_uf) > 0);
  const pool =
    availPool.length > 0
      ? availPool
      : lotes.filter((l) => Number(l.precio_uf) > 0);

  const minUf = pool.length > 0 ? Math.min(...pool.map((l) => Number(l.precio_uf))) : 0;
  const minClp = Math.round(minUf * safeUf);
  const minUsd = safeDolar > 0 ? Math.round(minClp / safeDolar) : 0;

  const surfaces = lotes
    .map((l) => Number(l.superficie_m2))
    .filter((v) => Number.isFinite(v) && v > 0);
  const avgM2 =
    surfaces.length > 0
      ? Math.round(surfaces.reduce((acc, s) => acc + s, 0) / surfaces.length)
      : 0;

  const cotas = lotes
    .flatMap((l) => [Number(l.cota_min_m), Number(l.cota_max_m)])
    .filter((v) => Number.isFinite(v) && v > 0);
  const minCotaM = cotas.length > 0 ? Math.min(...cotas) : null;
  const maxCotaM = cotas.length > 0 ? Math.max(...cotas) : null;

  const loadedLegalDocs = LEGAL_DOC_SLOT_IDS.filter((slotId) =>
    documentosLegales.some((d) => d.tipo_doc === slotId && Boolean(d.archivo_url))
  ).length;

  const activeVideosCount = (config.videos_promocionales ?? []).filter((v) => v.activo).length;

  const locationParts = [(config.sector || '').trim(), (config.comuna || '').trim()].filter(Boolean);
  const dynamicSubtitle =
    (config.brand_subtitle || '').trim() ||
    (locationParts.length > 0 ? `${locationParts.join(', ')} · Rol Propio` : 'Parcelas con Rol Propio Individual');

  return {
    brandName: (config.brand_name || '').trim() || 'Tu Proyecto Inmobiliario',
    brandSubtitle: dynamicSubtitle,
    totalLots,
    availableLots,
    reservedLots,
    soldLots,
    minUf,
    minClp,
    minUsd,
    avgM2,
    minCotaM,
    maxCotaM,
    loadedLegalDocs,
    totalLegalSlots: LEGAL_DOC_SLOT_IDS.length,
    activeVideosCount,
    ufRate: safeUf,
    dolarRate: safeDolar,
  };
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

export interface DossierPitchPdfParams {
  audienceId: PitchAudienceId;
  config: ProjectConfig;
  lotes: LoteRecord[];
  documentosLegales: DocumentoLegalRecord[];
  ufRate: number;
  dolarRate: number;
}

export async function descargarDossierPitchDeckPDF({
  audienceId,
  config,
  lotes,
  documentosLegales,
  ufRate,
  dolarRate,
}: DossierPitchPdfParams): Promise<void> {
  const profile = PITCH_AUDIENCE_PROFILES[audienceId];
  const metrics = computePitchProjectMetrics({
    config,
    lotes,
    documentosLegales,
    ufRate,
    dolarRate,
  });

  const slug = (config.slug || '').trim().toLowerCase();
  const isDefaultAmuley = slug === 'amuley' || (config.id === 1 && !slug);
  const logoUrl = (config.logo_url || '').trim() || (config.logo_data_url || '').trim();
  const hexColor = String(config.brand_color ?? '').trim().replace(/^#/, '');
  const primaryRgb: [number, number, number] = /^[0-9a-fA-F]{6}$/.test(hexColor)
    ? [
        parseInt(hexColor.slice(0, 2), 16),
        parseInt(hexColor.slice(2, 4), 16),
        parseInt(hexColor.slice(4, 6), 16),
      ]
    : [45, 106, 79];
  const darkRgb: [number, number, number] = [
    Math.max(0, Math.round(primaryRgb[0] * 0.72)),
    Math.max(0, Math.round(primaryRgb[1] * 0.72)),
    Math.max(0, Math.round(primaryRgb[2] * 0.72)),
  ];

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const logoPng = await rasterizeAmuleyLogoDataUrl(logoUrl, {
    allowDefaultSvg: isDefaultAmuley,
  });
  const todayStr = new Date().toLocaleDateString('es-CL', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });

  const MARGIN_X = 16;
  const CONTENT_W = 178;
  const PAGE_TOP = 24;
  const PAGE_BOTTOM = 276;

  // =========================================================
  // PÁGINA 1: PORTADA EJECUTIVA + MÉTRICAS REALES DEL PROYECTO
  // =========================================================
  doc.setFillColor(...darkRgb);
  doc.rect(0, 0, 210, 68, 'F');
  doc.setFillColor(...primaryRgb);
  doc.rect(0, 68, 210, 6, 'F');

  doc.setFillColor(255, 255, 255);
  doc.circle(105, 68, 21, 'F');
  if (logoPng) {
    doc.addImage(logoPng, 'PNG', 86, 49, 38, 38);
  } else {
    const words = metrics.brandName
      .replace(/[^a-zA-Z0-9\sÁÉÍÓÚáéíóúÑñ]/g, ' ')
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    const initials =
      words.length >= 2
        ? `${words[0][0]}${words[1][0]}`.toUpperCase()
        : (words[0] || 'PR').slice(0, 2).toUpperCase();
    doc.setFillColor(...primaryRgb);
    doc.circle(105, 68, 18, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(16);
    doc.setTextColor(255, 255, 255);
    doc.text(initials, 105, 73, { align: 'center' });
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(183, 228, 199);
  doc.text('DOSSIER ESTRATÉGICO & PITCH DECK PROPTECH', 105, 20, { align: 'center' });

  doc.setFontSize(17);
  doc.setTextColor(255, 255, 255);
  doc.text(sanitizePdfText(metrics.brandName.toUpperCase()), 105, 31, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(216, 243, 220);
  doc.text(sanitizePdfText(metrics.brandSubtitle), 105, 39, { align: 'center' });

  // Badge audiencia
  doc.setFillColor(236, 253, 245);
  doc.setDrawColor(167, 243, 208);
  doc.roundedRect(52, 95, 106, 8, 4, 4, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(27, 67, 50);
  doc.text(sanitizePdfText(`AUDIENCIA: ${profile.badge.toUpperCase()}`), 105, 100.3, {
    align: 'center',
  });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.setTextColor(24, 24, 27);
  const titleLines = doc.splitTextToSize(sanitizePdfText(profile.title), 170);
  doc.text(titleLines, 105, 114, { align: 'center' });

  const subStartY = 114 + titleLines.length * 7.5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(82, 82, 91);
  const subLines = doc.splitTextToSize(sanitizePdfText(profile.subtitle), 165);
  doc.text(subLines, 105, subStartY, { align: 'center' });

  // Tesis ejecutiva
  const thesisY = subStartY + subLines.length * 5 + 6;
  const thesisLines = doc.splitTextToSize(sanitizePdfText(profile.executiveThesis), CONTENT_W - 12);
  const thesisH = thesisLines.length * 4.8 + 14;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(212, 212, 216);
  doc.roundedRect(MARGIN_X, thesisY, CONTENT_W, thesisH, 3, 3, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(45, 106, 79);
  doc.text('TESIS DE VALOR', MARGIN_X + 6, thesisY + 7);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(39, 39, 42);
  doc.text(thesisLines, MARGIN_X + 6, thesisY + 13);

  // Grilla de métricas reales del proyecto
  const kpiY = thesisY + thesisH + 8;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(27, 67, 50);
  doc.text('MÉTRICAS REALES DEL PROYECTO EN TIEMPO REAL', MARGIN_X, kpiY);

  const kpiCards: Array<{ label: string; value: string; hint: string }> = [
    {
      label: 'Inventario Total',
      value: `${metrics.totalLots} lotes`,
      hint: `${metrics.availableLots} disp. · ${metrics.reservedLots} res. · ${metrics.soldLots} vend.`,
    },
    {
      label: 'Valor Desde',
      value: metrics.minUf > 0 ? formatUF(metrics.minUf) : 'A consultar',
      hint:
        metrics.minClp > 0
          ? `${formatCLP(metrics.minClp)} (${formatUSD(metrics.minUsd)})`
          : `UF hoy: ${formatCLP(metrics.ufRate)}`,
    },
    {
      label: 'Superficie Promedio',
      value: metrics.avgM2 > 0 ? formatSquareMeters(metrics.avgM2) : '5.000 m²',
      hint:
        metrics.minCotaM && metrics.maxCotaM
          ? `Cotas DEM: ${metrics.minCotaM} a ${metrics.maxCotaM} m.s.n.m.`
          : 'Rol propio individual SII',
    },
    {
      label: 'Respaldo & Media',
      value: `${metrics.loadedLegalDocs}/${metrics.totalLegalSlots} docs`,
      hint: `${metrics.activeVideosCount} videos activos · R2 + D1 + AI`,
    },
  ];

  const cardW = (CONTENT_W - 6) / 2;
  const cardH = 22;
  kpiCards.forEach((card, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const x = MARGIN_X + col * (cardW + 6);
    const y = kpiY + 4 + row * (cardH + 4);
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(212, 212, 216);
    doc.roundedRect(x, y, cardW, cardH, 2.5, 2.5, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(113, 113, 122);
    doc.text(sanitizePdfText(card.label.toUpperCase()), x + 4, y + 6);

    doc.setFontSize(12);
    doc.setTextColor(27, 67, 50);
    doc.text(sanitizePdfText(card.value), x + 4, y + 13);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(82, 82, 91);
    doc.text(sanitizePdfText(card.hint), x + 4, y + 18.5);
  });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(113, 113, 122);
  doc.text(
    sanitizePdfText(`Generado el ${todayStr} · Referencia UF ${formatCLP(metrics.ufRate)} · USD ${formatCLP(metrics.dolarRate)}`),
    105,
    280,
    { align: 'center' }
  );

  // =========================================================
  // PÁGINA 2: PILARES ESTRATÉGICOS + DIFERENCIADORES
  // =========================================================
  doc.addPage();
  let cursorY = PAGE_TOP;

  const ensureSpace = (neededMm: number) => {
    if (cursorY + neededMm > PAGE_BOTTOM) {
      doc.addPage();
      cursorY = PAGE_TOP;
    }
  };

  doc.setFillColor(45, 106, 79);
  doc.roundedRect(MARGIN_X, cursorY, CONTENT_W, 10, 2, 2, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(255, 255, 255);
  doc.text('1. PILARES ESTRATÉGICOS Y PROPUESTA DE VALOR', MARGIN_X + 4, cursorY + 6.7);
  cursorY += 15;

  for (let i = 0; i < profile.pillars.length; i++) {
    const pillar = profile.pillars[i];
    const detailLines = doc.splitTextToSize(sanitizePdfText(pillar.detail), CONTENT_W - 14);
    const boxH = detailLines.length * 4.4 + 13;
    ensureSpace(boxH + 4);

    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(228, 228, 231);
    doc.roundedRect(MARGIN_X, cursorY, CONTENT_W, boxH, 2.5, 2.5, 'FD');

    doc.setFillColor(45, 106, 79);
    doc.roundedRect(MARGIN_X + 3.5, cursorY + 3.5, 7, 6, 1.5, 1.5, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(255, 255, 255);
    doc.text(`0${i + 1}`, MARGIN_X + 7, cursorY + 7.7, { align: 'center' });

    doc.setFontSize(10);
    doc.setTextColor(27, 67, 50);
    doc.text(sanitizePdfText(pillar.title), MARGIN_X + 13, cursorY + 7.7);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(39, 39, 42);
    doc.text(detailLines, MARGIN_X + 13, cursorY + 13.5);

    cursorY += boxH + 4;
  }

  ensureSpace(45);
  cursorY += 3;
  doc.setFillColor(45, 106, 79);
  doc.roundedRect(MARGIN_X, cursorY, CONTENT_W, 10, 2, 2, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(255, 255, 255);
  doc.text('2. DIFERENCIADORES TECNOLÓGICOS Y VENTAJAS COMPETITIVAS', MARGIN_X + 4, cursorY + 6.7);
  cursorY += 15;

  for (const diff of profile.differentiators) {
    const lines = doc.splitTextToSize(sanitizePdfText(diff), CONTENT_W - 8);
    ensureSpace(lines.length * 4.5 + 3);
    doc.setFillColor(45, 106, 79);
    doc.circle(MARGIN_X + 2, cursorY - 1.1, 1, 'F');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.2);
    doc.setTextColor(39, 39, 42);
    doc.text(lines, MARGIN_X + 6, cursorY);
    cursorY += lines.length * 4.5 + 2.5;
  }

  // =========================================================
  // PÁGINA 3: COMPARATIVA CONTRA PORTALES TRADICIONALES + SIGUIENTE PASO
  // =========================================================
  doc.addPage();
  cursorY = PAGE_TOP;

  doc.setFillColor(27, 67, 50);
  doc.roundedRect(MARGIN_X, cursorY, CONTENT_W, 10, 2, 2, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(255, 255, 255);
  doc.text('3. COMPARATIVA: PORTALES INMOBILIARIOS TRADICIONALES VS PROPTECH EDGE', MARGIN_X + 4, cursorY + 6.7);
  cursorY += 14;

  // Cabecera tabla comparativa
  const col1W = 42;
  const col2W = 64;
  const col3W = CONTENT_W - col1W - col2W;

  doc.setFillColor(244, 244, 245);
  doc.setDrawColor(212, 212, 216);
  doc.rect(MARGIN_X, cursorY, CONTENT_W, 9, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(39, 39, 42);
  doc.text('DIMENSIÓN', MARGIN_X + 2.5, cursorY + 6);
  doc.text('PORTALES TRADICIONALES', MARGIN_X + col1W + 2.5, cursorY + 6);
  doc.setTextColor(27, 67, 50);
  doc.text(`PLATAFORMA ${metrics.brandName.toUpperCase()}`, MARGIN_X + col1W + col2W + 2.5, cursorY + 6);
  cursorY += 9;

  for (let rIdx = 0; rIdx < PORTAL_COMPARISON_MATRIX.length; rIdx++) {
    const row = PORTAL_COMPARISON_MATRIX[rIdx];
    const c1 = doc.splitTextToSize(sanitizePdfText(row.dimension), col1W - 5);
    const c2 = doc.splitTextToSize(sanitizePdfText(row.traditionalPortal), col2W - 5);
    const c3 = doc.splitTextToSize(sanitizePdfText(row.propTechPlatform), col3W - 5);
    const maxLines = Math.max(c1.length, c2.length, c3.length);
    const rowH = maxLines * 4.2 + 6;
    ensureSpace(rowH + 2);

    if (rIdx % 2 === 1) {
      doc.setFillColor(250, 250, 250);
      doc.rect(MARGIN_X, cursorY, CONTENT_W, rowH, 'F');
    }
    doc.setDrawColor(228, 228, 231);
    doc.rect(MARGIN_X, cursorY, col1W, rowH, 'S');
    doc.rect(MARGIN_X + col1W, cursorY, col2W, rowH, 'S');
    doc.rect(MARGIN_X + col1W + col2W, cursorY, col3W, rowH, 'S');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(24, 24, 27);
    doc.text(c1, MARGIN_X + 2.5, cursorY + 5);

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100, 116, 139);
    doc.text(c2, MARGIN_X + col1W + 2.5, cursorY + 5);

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(20, 83, 45);
    doc.text(c3, MARGIN_X + col1W + col2W + 2.5, cursorY + 5);

    cursorY += rowH;
  }

  cursorY += 8;
  const nextLines = doc.splitTextToSize(
    sanitizePdfText(`Próximo paso sugerido: ${profile.recommendedNextStep}`),
    CONTENT_W - 10
  );
  const nextH = nextLines.length * 4.6 + 10;
  ensureSpace(nextH + 4);
  doc.setFillColor(236, 253, 245);
  doc.setDrawColor(167, 243, 208);
  doc.roundedRect(MARGIN_X, cursorY, CONTENT_W, nextH, 2.5, 2.5, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(20, 83, 45);
  doc.text(nextLines, MARGIN_X + 5, cursorY + 7);

  // =========================================================
  // ENCABEZADOS Y PIES EN PÁGINAS 2..N
  // =========================================================
  const contactEmail =
    (config.contact_email || '').trim() ||
    (config.contenido_web?.contacto?.email || '').trim() ||
    (slug ? `contacto@${slug}.cl` : 'contacto@tuproyecto.cl');
  const contactWa = config.whatsapp_number ? `+${config.whatsapp_number.replace(/^\+/, '')}` : '';
  const footerContact = contactWa
    ? `${metrics.brandName} · WhatsApp ${contactWa} · ${contactEmail}`
    : `${metrics.brandName} · ${metrics.brandSubtitle} · ${contactEmail}`;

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
    doc.text(sanitizePdfText(`${metrics.brandName} · ${profile.shortLabel}`), MARGIN_X, 9);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(113, 113, 122);
    doc.text(`Dossier PropTech · ${todayStr}`, MARGIN_X + CONTENT_W, 9, { align: 'right' });

    doc.line(MARGIN_X, 283, MARGIN_X + CONTENT_W, 283);
    doc.setFontSize(8);
    doc.text(sanitizePdfText(footerContact), MARGIN_X, 289);
    doc.text(`Página ${p} de ${totalPages}`, MARGIN_X + CONTENT_W, 289, { align: 'right' });
  }

  const safeBrand = metrics.brandName.replace(/[^a-zA-Z0-9]+/g, '_');
  const safeAud = profile.id.toUpperCase();
  doc.save(`${safeBrand}_Dossier_Pitch_${safeAud}.pdf`);
}
