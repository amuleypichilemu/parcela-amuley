import { jsPDF } from 'jspdf';
import type { ProjectConfig } from '../types/parcela';
import { rasterizeAmuleyLogoDataUrl } from './herramientas';

export interface ManualSectionContent {
  id: string;
  code: string;
  title: string;
  summary: string;
  blocks: Array<{
    subtitle: string;
    bullets: string[];
  }>;
  tip: string;
}

export const MANUAL_OPERATIVO_SECTIONS: ManualSectionContent[] = [
  {
    id: 'acceso-roles',
    code: 'a',
    title: 'Acceso Oculto al Panel y Gestión de Roles del Equipo',
    summary:
      'Control de ingreso protegido mediante token HMAC-SHA256, clave maestra y cuentas individuales almacenadas en Cloudflare D1.',
    blocks: [
      {
        subtitle: 'Acceso oculto (Triple clic en Logo)',
        bullets: [
          'En la barra superior del sitio público, realiza triple clic consecutivo sobre el emblema circular de Amuley para abrir la ventana de autenticación administrativa.',
          'Si ya iniciaste sesión durante tu navegación actual, el triple clic te llevará directamente al Panel de Equipo sin volver a solicitar contraseña.',
          'La sesión se mantiene únicamente en memoria (no se almacena en localStorage) y expira automáticamente tras 12 horas por seguridad.',
        ],
      },
      {
        subtitle: 'Roles y creación de vendedores en Cloudflare D1',
        bullets: [
          'Primer acceso: cuando la tabla usuarios está vacía y no existe ADMIN_PASSCODE, el sistema habilita el formulario para crear al primer Administrador.',
          'Rol Administrador (admin): acceso total a edición de lotes, planos CAD/GeoJSON, carpeta legal R2, cotas DEM, avances de obra, configuración de marca y creación de usuarios.',
          'Rol Vendedor (vendedor): orientado a gestión comercial, seguimiento de leads, emisión de brochure/cotizaciones PDF y generación de enlaces de referido.',
          'Para sumar integrantes, abre "Leads y Referidos" -> "Equipo y Links de Referido (?ref=)" y registra nombre, correo, rol y contraseña (mínimo 6 caracteres).',
        ],
      },
    ],
    tip: 'Recomendación de seguridad: utiliza cuentas individuales por vendedor en D1 en lugar de compartir una única contraseña global, así cada lead queda correctamente atribuido.',
  },
  {
    id: 'cad-editor-multipolygon',
    code: 'b',
    title: 'Importación CAD (.DXF), Editor Manual y Lotes Divididos (MultiPolygon)',
    summary:
      'Flujo completo para cargar planos topográficos georreferenciados, corregir vértices y unificar parcelas separadas por servidumbres.',
    blocks: [
      {
        subtitle: 'Importación de planos CAD (.DXF)',
        bullets: [
          'En la pestaña "Importar Plano CAD (.DXF)", selecciona el archivo .dxf exportado desde AutoCAD o Civil 3D junto con su sistema de coordenadas (UTM Zona 19S EPSG:32719, UTM Zona 18S EPSG:32718 o WGS84).',
          'El analizador detecta automáticamente polilíneas cerradas y textos internos para asociar cada polígono con su número de lote y calcular su superficie geodésica.',
          'Revisa la vista previa satelital y la tabla editable antes de presionar "Publicar Plano en Portal". El sistema subirá el GeoJSON limpio a R2 (amuley-parcelas-media) y creará las fichas faltantes en D1.',
        ],
      },
      {
        subtitle: 'Unificación automática en MultiPolygon',
        bullets: [
          'Tanto en la tabla previa del importador CAD como en "Editor Manual de Plano", puedes asignar el mismo Número de Lote a dos o más polígonos (por ejemplo, cuando una parcela queda dividida por un camino o servidumbre).',
          'El servidor agrupa automáticamente todos los polígonos con igual numero_lote en un único GeoJSON MultiPolygon apuntando a una sola fila en D1 (sin errores UNIQUE).',
          'Al hacer clic sobre cualquiera de las fracciones en el Masterplan público 2D o 3D, se resalta e inspecciona la parcela completa de forma unificada.',
        ],
      },
      {
        subtitle: 'Editor Manual de Plano y Auto-encuadre (fitBounds)',
        bullets: [
          'Usa "Editor Manual de Plano" para arrastrar vértices con precisión satelital, dibujar nuevas parcelas o ajustar deslindes sin volver a exportar el CAD completo.',
          'Al publicar o guardar un plano, el backend actualiza automáticamente centro_lat y centro_lng en D1 y el visor MapLibre GL JS ejecuta fitBounds dinámico con turf.bbox(geojson).',
        ],
      },
    ],
    tip: 'Antes de marcar "Eliminar de D1 lotes que no vengan en este plano", verifica en la vista previa que ningún lote vigente haya quedado con su polilínea abierta en el DXF.',
  },
  {
    id: 'superficies-rol-uf',
    code: 'c',
    title: 'Cuadro de Superficies PDF, Tarifas UF/m² y Roles SII Correlativos',
    summary:
      'Herramientas masivas en "Lotes y Precios" para evitar digitación manual, mantener coherencia legal y valorizar con indicadores del día.',
    blocks: [
      {
        subtitle: 'Importador Universal de Cuadro de Superficies (PDF)',
        bullets: [
          'En "Lotes y Precios", abre "Importar Cuadro de Superficies (PDF)" y carga el plano o anexo PDF oficial del loteo.',
          'El lector pdfjs-dist agrupa textos por fila (tolerancia ±5 pt) y eje X, limpiando prefijos ("LOTE 1" -> "1"), leyendo decimales chilenos ("5.144,25") y descartando totales.',
          'Ajusta los selectores de columna (N° Lote, Sup. Total, Sup. Servidumbre y Sup. Útil o cálculo automático) y confirma. No sobrescribe precios, estados ni roles SII.',
        ],
      },
      {
        subtitle: 'Tarifas proporcionales UF/m² con UF y Dólar del día',
        bullets: [
          'Junto al campo Precio UF, presiona "Aplicar tarifa UF/m² a todas las parcelas" para calcular el valor unitario de referencia (precio_uf / superficie_m2).',
          'En el modal de vista previa elige aplicar la tarifa solo a parcelas Disponibles o a todo el stock, visualizando la conversión instantánea a CLP y USD según /api/indicadores.',
        ],
      },
      {
        subtitle: 'Roles SII correlativos automáticos',
        bullets: [
          'Ingresa el Rol SII inicial de la parcela actual (ejemplo: 1140-367) y presiona "Autocompletar roles correlativos siguientes".',
          'El sistema conserva el prefijo antes del guion e incrementa en +1 el correlativo para todas las parcelas siguientes ordenadas numéricamente, sincronizando D1 en un lote.',
        ],
      },
    ],
    tip: 'Mantén "Maestro UF" activo por lote para que el valor en pesos se reajuste automáticamente según la UF vigente del día sin editar manualmente.',
  },
  {
    id: 'dem-entornos-parametros',
    code: 'd',
    title: 'Cotas Satelitales DEM, Auto-Clasificación de Entornos y Parámetros Técnicos',
    summary:
      'Automatización satelital de elevaciones, categorización dinámica de entornos ("Elige tu entorno") y parámetros de ingeniería.',
    blocks: [
      {
        subtitle: 'Cálculo masivo de cotas satelitales DEM y napa freática',
        bullets: [
          'En "Lotes y Precios", presiona "🛰️ Calcular Cotas y Estimar Napas (DEM Satelital)" para consultar Open-Meteo Elevation con los centroides reales de cada polígono y guardar cota_min_m / cota_max_m en D1.',
          'El sistema recalcula al instante el diferencial respecto a la cota mínima del predio para estimar la profundidad sugerida de pozo profundo en cada ficha pública.',
        ],
      },
      {
        subtitle: 'Auto-clasificación de entornos y selector editable',
        bullets: [
          'Presiona "🏷️ Auto-clasificar entornos según topografía y cota" para etiquetar automáticamente las parcelas según su elevación m.s.n.m. y pendiente (%) en categorías como "Loma Alta · Vista Despejada", "Planicie · Loma Suave", "Loma Media · Pendiente Moderada" o "Bosque / Quebrada Nativa".',
          'En "Editar Parcela", el campo "Topografía / Categoría de Entorno" ofrece un selector con categorías existentes + campo de texto libre. Las tarjetas públicas "Elige tu entorno" se generan 100% desde estos valores en D1.',
        ],
      },
      {
        subtitle: 'Configuración de Pozo, Cerco por metro y Puntos de Interés',
        bullets: [
          'En "Marca y Llave en Mano", edita la Profundidad Base de Napa (m), el Factor de Gradiente Freático, el Costo por Metro de Perforación (CLP/m) y el Costo por Metro Lineal de Cerco Perimetral (CLP/m).',
          'Administra la lista dinámica de Puntos de Interés (nombre, km, minutos y descripción) que alimenta tanto la sección de entorno como el Brochure PDF.',
        ],
      },
    ],
    tip: 'Ejecuta primero el cálculo DEM satelital y luego "Auto-clasificar entornos" cada vez que subas un proyecto nuevo para poblar al instante filtros y factibilidad hídrica.',
  },
  {
    id: 'carpeta-legal-r2',
    code: 'e',
    title: 'Carpeta Legal R2 de 7 Ranuras (Validación PDF y Alertas de Vigencia)',
    summary:
      'Resguardo documental bajo Decreto Ley 3.516 en Cloudflare R2 y tabla documentos_legales con detección inteligente.',
    blocks: [
      {
        subtitle: '7 ranuras independientes en Cloudflare R2 y D1',
        bullets: [
          'La pestaña "⚖️ Carpeta Legal (R2)" administra 7 documentos clave: (1) Dominio Vigente CBR, (2) Hipotecas y Gravámenes CBR, (3) Plano Subdivisión SAG/CBR, (4) Roles SII, (5) Contribuciones TGR, (6) No Expropiación Municipal/SERVIU y (7) Escritura Servidumbre de Tránsito.',
          'Cada PDF se almacena en R2 (amuley-parcelas-media) y queda visible públicamente en "Carpeta Legal y Respaldo Jurídico" para descarga directa de compradores y notarías.',
        ],
      },
      {
        subtitle: 'Auto-detección de fecha, palabras clave y alertas a 7 días',
        bullets: [
          'Al seleccionar un PDF antes de subirlo, pdfjs-dist escanea el texto interno buscando palabras clave del trámite (ej. "dominio vigente", "hipotecas", "subdivisión", "tesorería") y sugiere automáticamente la fecha de emisión encontrada en el certificado.',
          'Para certificados CBR con vigencia de 90 días (Dominio e Hipotecas/Gravámenes), el panel calcula la fecha de caducidad y muestra una alerta preventiva amarilla cuando faltan 7 días o menos para vencer.',
        ],
      },
    ],
    tip: 'Si un certificado escaneado viene como imagen sin capa de texto OCR, podrás confirmar igualmente la carga indicando manualmente la fecha de emisión del timbre CBR.',
  },
  {
    id: 'reservas-referidos-multidominio',
    code: 'f',
    title: 'Reservas 72h, Links de Vendedor (?ref=), Brochure PDF y Multi-Dominio',
    summary:
      'Control comercial de stock, atribución de comisiones, generación de dossiers PDF y replicación multi-proyecto.',
    blocks: [
      {
        subtitle: 'Reservas 72h, Referidos (?ref=) y Exportación Excel',
        bullets: [
          'Al pasar un lote a "Reservado", se registra fecha_reserva. Cumplidas 72 horas sin cierre, aparece la alerta "⚠️ Reserva Vencida (+72h)" con botón de liberación inmediata a "Disponible".',
          'Cada vendedor tiene su enlace único (?ref=correo@dominio.cl) en "Leads y Referidos" para atribuir automáticamente consultas web, WhatsApp y descargas de Cotización PDF.',
          'Usa "📊 Exportar Sábana Excel (.CSV)" y "📕 Descargar Brochure del Proyecto (PDF)" para emitir reportería financiera y dossier comercial PropTech con métricas vivas.',
        ],
      },
      {
        subtitle: 'Arquitectura Multi-Dominio en Cloudflare Pages',
        bullets: [
          'Para desplegar un nuevo loteo bajo otro dominio propio: crea una nueva base D1, ejecuta database/schema.sql y crea un bucket R2 exclusivo manteniendo el binding DB y MEDIA_BUCKET en wrangler.toml.',
          'Configura SESSION_SECRET y ADMIN_PASSCODE en Cloudflare Pages, personaliza portada, cinta móvil (marquee_text), puntos de interés y publica el .DXF: el mapa ejecutará fitBounds automático sobre los nuevos polígonos.',
        ],
      },
    ],
    tip: 'El backend normaliza automáticamente estados ("DISPONIBLE" -> "Disponible") y tolera columnas opcionales, asegurando despliegues limpios entre proyectos.',
  },
];

export async function descargarManualOperativoPDF(config: ProjectConfig): Promise<void> {
  const sanitizePdfText = (raw: string): string =>
    String(raw ?? '')
      .replace(/[’‘]/g, "'")
      .replace(/[“”]/g, '"')
      .replace(/→/g, '->')
      .replace(/↔/g, '<->')
      .replace(/[^\x20-\x7E\xA0-\xFF\u2022\n]/g, '')
      .replace(/\s{2,}/g, ' ')
      .trim();

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const logoPng = await rasterizeAmuleyLogoDataUrl();
  const brandName = config.brand_name || 'Parcelas Amuley';
  const brandSubtitle = config.brand_subtitle || 'Alto Ramírez, Pichilemu · Rol Propio';
  const todayStr = new Date().toLocaleDateString('es-CL', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });

  // =========================================================
  // PÁGINA 1: PORTADA INSTITUCIONAL
  // =========================================================
  doc.setFillColor(27, 67, 50);
  doc.rect(0, 0, 210, 62, 'F');

  doc.setFillColor(45, 106, 79);
  doc.rect(0, 62, 210, 6, 'F');

  if (logoPng) {
    doc.setFillColor(255, 255, 255);
    doc.circle(105, 62, 23, 'F');
    doc.addImage(logoPng, 'PNG', 84, 41, 42, 42);
  }

  doc.setTextColor(212, 240, 224);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('DOCUMENTACIÓN OFICIAL DE EQUIPO', 105, 22, { align: 'center' });

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(18);
  doc.text(brandName.toUpperCase(), 105, 32, { align: 'center' });

  doc.setTextColor(24, 24, 27);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(22);
  doc.text('MANUAL OPERATIVO AVANZADO', 105, 108, { align: 'center' });
  doc.text('ADMINISTRACIÓN, PROPTECH Y VENTAS', 105, 118, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10.5);
  doc.setTextColor(82, 82, 91);
  doc.text(
    'Guía integral para operación del Masterplan 2D/3D, CAD/PDF, DEM satelital, entornos dinámicos,',
    105,
    130,
    { align: 'center' }
  );
  doc.text(
    'Carpeta Legal R2 (7 ranuras), reservas 72h, referidos y arquitectura multi-dominio D1.',
    105,
    136,
    { align: 'center' }
  );

  // Tarjeta resumen en portada
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(212, 212, 216);
  doc.roundedRect(24, 154, 162, 70, 3, 3, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(45, 106, 79);
  doc.text('FICHA DE EDICIÓN DEL MANUAL', 32, 165);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(39, 39, 42);
  const coverMeta: Array<[string, string]> = [
    ['Proyecto activo:', brandName],
    ['Ubicación / Subtítulo:', brandSubtitle],
    ['Fecha de emisión:', todayStr],
    ['Base de datos y media:', 'Cloudflare D1 (SQLite) + Cloudflare R2'],
    ['Motor cartográfico:', 'MapLibre GL JS (2D Plano y 3D Relieve + fitBounds)'],
    ['Módulos documentados:', 'CAD/MultiPolygon, PDF, DEM, Entornos, R2 Legal, Brochure'],
  ];
  let metaY = 174;
  for (const [label, val] of coverMeta) {
    doc.setFont('helvetica', 'bold');
    doc.text(label, 32, metaY);
    doc.setFont('helvetica', 'normal');
    doc.text(val, 78, metaY);
    metaY += 7.5;
  }

  doc.setFontSize(8.5);
  doc.setTextColor(113, 113, 122);
  doc.text(
    `Documento de uso interno para el equipo comercial y administrativo de ${brandName}.`,
    105,
    275,
    { align: 'center' }
  );

  // =========================================================
  // PÁGINA 2: ÍNDICE (se completan los números de página al final)
  // =========================================================
  doc.addPage();
  const tocPageNumber = 2;

  // =========================================================
  // PÁGINAS 3+: DESARROLLO DE SECCIONES (a) .. (f)
  // =========================================================
  const sectionPages: Array<{
    code: string;
    title: string;
    summary: string;
    page: number;
  }> = [];

  const MARGIN_X = 16;
  const CONTENT_W = 178;
  const PAGE_TOP = 24;
  const PAGE_BOTTOM = 276;

  let cursorY = PAGE_TOP;

  const ensureSpace = (neededMm: number) => {
    if (cursorY + neededMm > PAGE_BOTTOM) {
      doc.addPage();
      cursorY = PAGE_TOP;
    }
  };

  for (let sIdx = 0; sIdx < MANUAL_OPERATIVO_SECTIONS.length; sIdx++) {
    const sec = MANUAL_OPERATIVO_SECTIONS[sIdx];
    if (sIdx > 0 && cursorY > 205) {
      doc.addPage();
      cursorY = PAGE_TOP;
    } else if (sIdx === 0) {
      doc.addPage();
      cursorY = PAGE_TOP;
    } else {
      cursorY += 6;
    }

    const secStartPage = doc.getNumberOfPages();
    sectionPages.push({
      code: sec.code,
      title: sec.title,
      summary: sec.summary,
      page: secStartPage,
    });

    ensureSpace(24);
    doc.setFillColor(45, 106, 79);
    doc.roundedRect(MARGIN_X, cursorY, CONTENT_W, 11, 2, 2, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.text(
      sanitizePdfText(`(${sec.code.toUpperCase()}) ${sec.title}`),
      MARGIN_X + 4,
      cursorY + 7.2
    );
    cursorY += 15;

    doc.setFont('helvetica', 'italic');
    doc.setFontSize(9.5);
    doc.setTextColor(63, 63, 70);
    const summaryLines = doc.splitTextToSize(sanitizePdfText(sec.summary), CONTENT_W);
    ensureSpace(summaryLines.length * 4.5 + 3);
    doc.text(summaryLines, MARGIN_X, cursorY);
    cursorY += summaryLines.length * 4.5 + 4;

    for (const block of sec.blocks) {
      ensureSpace(14);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.setTextColor(27, 67, 50);
      doc.text(sanitizePdfText(block.subtitle), MARGIN_X, cursorY);
      cursorY += 5.5;

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.2);
      doc.setTextColor(39, 39, 42);

      for (const bullet of block.bullets) {
        const lines = doc.splitTextToSize(sanitizePdfText(bullet), CONTENT_W - 6);
        ensureSpace(lines.length * 4.4 + 2);
        doc.setFillColor(45, 106, 79);
        doc.circle(MARGIN_X + 1.8, cursorY - 1.1, 0.9, 'F');
        doc.text(lines, MARGIN_X + 5.5, cursorY);
        cursorY += lines.length * 4.4 + 2;
      }
      cursorY += 2;
    }

    const tipLines = doc.splitTextToSize(
      sanitizePdfText(`Tip operativo: ${sec.tip}`),
      CONTENT_W - 8
    );
    const boxH = tipLines.length * 4.4 + 6;
    ensureSpace(boxH + 4);
    doc.setFillColor(236, 253, 245);
    doc.setDrawColor(167, 243, 208);
    doc.roundedRect(MARGIN_X, cursorY, CONTENT_W, boxH, 2, 2, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.8);
    doc.setTextColor(20, 83, 45);
    doc.text(tipLines, MARGIN_X + 4, cursorY + 5);
    cursorY += boxH + 6;
  }

  // =========================================================
  // RENDERIZAR ÍNDICE REAL EN PÁGINA 2 CON NÚMEROS DE PÁGINA EXACTOS
  // =========================================================
  doc.setPage(tocPageNumber);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.setTextColor(27, 67, 50);
  doc.text('Índice General de Contenidos', MARGIN_X, 30);

  doc.setDrawColor(212, 212, 216);
  doc.line(MARGIN_X, 34, MARGIN_X + CONTENT_W, 34);

  let tocY = 44;
  for (const item of sectionPages) {
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(228, 228, 231);
    doc.roundedRect(MARGIN_X, tocY - 4, CONTENT_W, 21, 2, 2, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(24, 24, 27);
    doc.text(`Sección (${item.code.toUpperCase()}) · ${item.title}`, MARGIN_X + 4, tocY + 2.5);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(45, 106, 79);
    doc.text(`Pág. ${item.page}`, MARGIN_X + CONTENT_W - 4, tocY + 2.5, { align: 'right' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.2);
    doc.setTextColor(82, 82, 91);
    const descLines = doc.splitTextToSize(item.summary, CONTENT_W - 22);
    doc.text(descLines.slice(0, 2), MARGIN_X + 4, tocY + 8.5);

    tocY += 24.5;
  }

  // =========================================================
  // ENCABEZADOS Y PIES DE PÁGINA EN PÁGINAS 2..N
  // =========================================================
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
    doc.text(`${brandName} · Manual Operativo Avanzado`, MARGIN_X, 9);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(113, 113, 122);
    doc.text(`Emisión ${todayStr}`, MARGIN_X + CONTENT_W, 9, { align: 'right' });

    doc.setDrawColor(228, 228, 231);
    doc.line(MARGIN_X, 283, MARGIN_X + CONTENT_W, 283);
    doc.setFontSize(8);
    doc.setTextColor(113, 113, 122);
    doc.text('Uso interno equipo administrativo y comercial', MARGIN_X, 289);
    doc.text(`Página ${p} de ${totalPages}`, MARGIN_X + CONTENT_W, 289, { align: 'right' });
  }

  const safeSlug = brandName.replace(/[^a-zA-Z0-9]+/g, '_');
  doc.save(`${safeSlug}_Manual_Operativo_Admin.pdf`);
}
