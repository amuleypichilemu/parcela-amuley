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
        subtitle: 'Roles y creación de colaboradores en Cloudflare D1',
        bullets: [
          'Primer acceso: cuando la tabla usuarios está vacía y no existe ADMIN_PASSCODE, el sistema habilita el formulario para crear al primer Administrador.',
          'Rol Administrador (admin): acceso total a edición de lotes, planos CAD/GeoJSON, carpeta legal R2, cotas DEM, textos web, estudio visual IA y usuarios.',
          'Rol Vendedor (vendedor): orientado a gestión comercial, seguimiento de leads, emisión de brochure/cotizaciones PDF y generación de enlaces de referido (?ref=).',
          'Para sumar integrantes, abre "Leads y Referidos" -> "Equipo y Links de Referido (?ref=)" y registra nombre, correo, rol y contraseña (mínimo 6 caracteres).',
        ],
      },
    ],
    tip: 'Recomendación de seguridad: utiliza cuentas individuales por vendedor en D1 en lugar de compartir una única contraseña global, garantizando trazabilidad en cada lead y cotización emitida.',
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
        subtitle: 'Editor Manual, Mapa Ampliable con Barra Lateral Translúcida y fitBounds',
        bullets: [
          'Usa "Editor Manual de Plano" para arrastrar vértices con precisión satelital, dibujar nuevas parcelas o ajustar deslindes sin volver a exportar el CAD completo.',
          'En el portal público, el botón "⛶ Ampliar Mapa" activa el visor a pantalla completa junto con una barra lateral derecha translúcida (#1, #2, ...) para navegar parcela por parcela con doble contorno luminoso y animación elástica.',
          'Al publicar o guardar un plano, el backend actualiza automáticamente centro_lat y centro_lng en D1 y el visor MapLibre GL JS ejecuta fitBounds calibrado a zoom seguro (maxZoom: 17.2).',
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
    title: 'Carpeta Legal Inteligente DL 3.516 (7 Ranuras R2, OCR, Alertas y Captura de Leads)',
    summary:
      'Resguardo documental bajo Decreto Ley 3.516 en Cloudflare R2 con auto-detección inteligente, alertas a 7 días y captura obligatoria de prospectos.',
    blocks: [
      {
        subtitle: '7 ranuras independientes en Cloudflare R2 y D1',
        bullets: [
          'La pestaña "⚖️ Carpeta Legal (R2)" administra 7 documentos clave: (1) Dominio Vigente CBR, (2) Hipotecas y Gravámenes CBR, (3) Plano Subdivisión SAG/CBR, (4) Roles SII, (5) Contribuciones TGR, (6) No Expropiación Municipal/SERVIU y (7) Escritura Servidumbre de Tránsito.',
          'Cada PDF se almacena en R2 (amuley-parcelas-media) y queda visible públicamente en "Carpeta Legal y Respaldo Jurídico" para descarga verificada de compradores y notarías.',
        ],
      },
      {
        subtitle: 'Auto-detección de fecha, palabras clave por OCR y alertas a 7 días',
        bullets: [
          'Al seleccionar un PDF antes de subirlo, pdfjs-dist escanea el texto interno buscando palabras clave del trámite (ej. "dominio vigente", "hipotecas", "subdivisión", "tesorería") y sugiere automáticamente la fecha de emisión encontrada en el certificado.',
          'Para certificados CBR con vigencia de 90 días (Dominio e Hipotecas/Gravámenes), el panel calcula la fecha de caducidad y muestra una alerta preventiva amarilla cuando faltan 7 días o menos para vencer.',
        ],
      },
      {
        subtitle: 'Captura obligatoria de prospectos previa a descarga pública',
        bullets: [
          'Antes de que un comprador descargue cualquier antecedente oficial en el portal público, se solicita obligatoriamente Nombre, Email y WhatsApp.',
          'El prospecto queda registrado de inmediato en Cloudflare D1 como lead calificado, asignado al vendedor correspondiente según la cookie de referido (?ref=).',
        ],
      },
    ],
    tip: 'Si un certificado escaneado viene como imagen sin capa de texto OCR, puedes confirmar igualmente la carga indicando manualmente la fecha de emisión del timbre CBR.',
  },
  {
    id: 'contenido-editorial',
    code: 'f',
    title: 'Gestor de Contenido Total ("📝 Textos y Contenido Web")',
    summary:
      'Personalización integral sin código de todos los textos públicos de portada, cintas móviles, conectividad, garantías y pie de página.',
    blocks: [
      {
        subtitle: 'Portada Hero, subtítulo y cinta móvil dinámica (Marquee)',
        bullets: [
          'En "📝 Textos y Contenido Web", edita el titular de portada, subtítulo institucional, llamada a la acción principal y la cinta animada con indicadores en vivo.',
          'Permite destacar indicadores clave como UF del día, cantidad de parcelas disponibles, rol propio individual y entrega inmediata sin modificar código fuente.',
        ],
      },
      {
        subtitle: 'Conectividad costera y puntos de interés georreferenciados',
        bullets: [
          'Administra la lista de destinos estratégicos (playas, servicios, hospitales, colegios y comercio en Pichilemu y alrededores).',
          'Configura la distancia en kilómetros y el tiempo aproximado en minutos en vehículo, datos que se sincronizan en la web pública y en el Brochure PDF.',
        ],
      },
      {
        subtitle: 'Bloque "Compra con tranquilidad" y pilares de confianza',
        bullets: [
          'Personaliza los 4 pilares de seguridad jurídica y técnica, el porcentaje de pie inicial (desde 20% al 50%) y los plazos de cuotas directas.',
          'Edita la garantía de reserva, los sellos notariales y los textos de contacto del pie de página institucional.',
        ],
      },
    ],
    tip: 'Los cambios editoriales guardados en D1 se reflejan de forma inmediata en el portal público sin necesidad de recompilar la aplicación.',
  },
  {
    id: 'estudio-visual-ia-r2',
    code: 'g',
    title: 'Estudio Visual Dual (Fotos Reales Propias + Cloudflare Workers AI)',
    summary:
      'Gestión multimedia avanzada combinando fotografías reales de alta resolución y generación contextual con IA alojadas en Cloudflare R2.',
    blocks: [
      {
        subtitle: 'Carga directa de fotografías reales propias (JPG/PNG/WebP)',
        bullets: [
          'Sube fotografías de alta resolución tomadas en terreno, vistas aéreas de dron o imágenes de caminos y portón de acceso.',
          'Los archivos se optimizan y almacenan en Cloudflare R2 (amuley-parcelas-media), generando URLs públicas estables y con baja latencia.',
        ],
      },
      {
        subtitle: 'Generación contextual con Cloudflare Workers AI',
        bullets: [
          'Integra el modelo generativo de imagen nativo flux-1-schnell configurado mediante [ai] binding = "AI" en wrangler.toml.',
          'Permite generar visualizaciones hiperrealistas basadas en las coordenadas, flora esclerófila y topografía costera de Pichilemu directamente hacia R2.',
        ],
      },
      {
        subtitle: 'Asignación a portada, entornos y parcelas individuales',
        bullets: [
          'Vincula cualquier imagen del catálogo de medios a la imagen principal de portada, a las tarjetas de "Elige tu entorno" o a la galería de lotes específicos.',
          'Permite a compradores de otras regiones apreciar con precisión el paisaje real y el potencial constructivo del terreno.',
        ],
      },
    ],
    tip: 'Combina fotos reales del portón y caminos con visualizaciones de Workers AI para enriquecer las fichas de lotes que aún no cuentan con sesión fotográfica individual.',
  },
  {
    id: 'operacion-comercial-offline-multidominio',
    code: 'h',
    title: 'Operación Comercial, Modo Terreno Offline PWA, Reservas 72h y Portal Multi-Parcelación',
    summary:
      'Herramientas de venta en terreno sin internet, trazabilidad de comisiones, exportación financiera y gestión de múltiples loteos desde una sola instalación D1/R2.',
    blocks: [
      {
        subtitle: 'Modo Terreno Offline (PWA + GPS sin señal móvil)',
        bullets: [
          'El botón "📥 Modo Terreno Offline" permite pre-descargar teselas satelitales (Esri World Imagery zooms 14 al 17) y polígonos vectoriales en Cache API y localStorage.',
          'Los clientes y vendedores pueden recorrer el predio y ver su posición GPS satelital en tiempo real con indicador "📡 Modo Sin Señal" aun sin cobertura de datos.',
          'Incluye guía "Cómo Llegar" con coordenadas exactas, puntos de referencia desde Pichilemu y enlaces directos a Google Maps y Waze.',
        ],
      },
      {
        subtitle: 'Reservas 72h, Enlaces de Vendedor (?ref=) y Sábana Excel',
        bullets: [
          'Al pasar un lote a "Reservado", se registra fecha_reserva. Tras 72h sin cierre, aparece la alerta "⚠️ Reserva Vencida (+72h)" con liberación a Disponible.',
          'Cada vendedor cuenta con su enlace de referido (?ref=correo@dominio.cl) para atribuir automáticamente contactos web, WhatsApp y cotizaciones emitidas.',
          'Usa "📊 Exportar Sábana Excel (.CSV)" para descargar el inventario completo con superficies, valores UF/CLP, estados y roles SII.',
        ],
      },
      {
        subtitle: 'Portal Multi-Parcelación (➕ Nueva Parcelación) y Multi-Dominio',
        bullets: [
          'Los usuarios ADMIN pueden crear nuevos loteos al instante desde el selector superior del panel ("➕ Nueva Parcelación"), aislando parcelas, planos GeoJSON, carpeta legal DL 3.516, videos, fotos R2 y expedientes de Postventa por proyecto_id dentro de la misma base D1.',
          'Cuando existen 2 o más proyectos activos, el portal público habilita automáticamente el selector de parcelaciones y permite asignar un dominio propio opcional por proyecto.',
          'Para instalaciones completamente independientes bajo otros clientes, también puedes desplegar una nueva base D1 con database/schema.sql y un bucket R2 exclusivo usando el Manual Técnico.',
        ],
      },
    ],
    tip: 'Recomienda siempre a los vendedores abrir "📥 Modo Terreno Offline" y presionar "Descargar Paquete del Predio" antes de salir a mostrar parcelas en terreno.',
  },
  {
    id: 'videos-youtube-adaptativos',
    code: 'i',
    title: 'Videos Promocionales y Recorridos Adaptativos (YouTube 16:9 / Shorts 9:16)',
    summary:
      'Gestor audiovisual en "🎬 Videos YouTube" con distribución pública 100% adaptable según la cantidad de videos activos (0, 1, 2, 3 o 4+) y persistencia JSON en Cloudflare D1.',
    blocks: [
      {
        subtitle: 'Distribución visual inteligente en el sitio público (0 a N videos)',
        bullets: [
          '0 videos activos: la sección completa permanece oculta sin dejar espacios vacíos ni saltos visuales.',
          '1 video activo: reproductor centrado protagonista (16:9 o 9:16) con título editorial y descripción; 2 videos: grilla simétrica lado a lado en igual jerarquía.',
          '3 videos: layout asimétrico editorial (video principal grande + 2 tarjetas clicables a la derecha); 4 o más videos: reproductor destacado arriba y galería inferior de miniaturas.',
        ],
      },
      {
        subtitle: 'Gestor "🎬 Videos YouTube" y detección automática de Shorts',
        bullets: [
          'Acepta cualquier URL de YouTube (youtube.com/watch?v=..., youtu.be/... o youtube.com/shorts/...), extrae automáticamente el VIDEO_ID e incrusta con youtube-nocookie.com.',
          'Si el enlace corresponde a un YouTube Short, adapta automáticamente la proporción del marco a formato vertical 9:16 sin distorsiones.',
          'Permite agregar, reordenar (subir/bajar posición), activar/desactivar ("Visible al público") o eliminar recorridos al instante.',
        ],
      },
      {
        subtitle: 'Almacenamiento seguro en Cloudflare D1',
        bullets: [
          'La lista ordenada de videos se guarda en la columna videos_promocionales_json de la tabla proyectos en Cloudflare D1 sin consumir espacio adicional en R2.',
          'Las miniaturas oficiales de alta calidad se cargan directamente desde i.ytimg.com con carga diferida (lazy loading) para mantener máximo rendimiento móvil.',
        ],
      },
    ],
    tip: 'Combina un recorrido aéreo panorámico principal (16:9) con cápsulas verticales Short (9:16) mostrando caminos, playas cercanas y avances de obra para elevar la conversión remota.',
  },
  {
    id: 'postventa-escrituras-r2',
    code: 'j',
    title: 'Postventa, Check-in de Escrituración y Repositorio Digital (D1 + R2)',
    summary:
      'Control integral de parcelas vendidas en "🗂️ Postventa y Escrituras": creación automática de expedientes, seguimiento de 4 fases (10 hitos legales) y resguardo privado en R2.',
    blocks: [
      {
        subtitle: 'Creación automática al marcar como "Vendida" y gestión de expedientes',
        bullets: [
          'Al cambiar el estado de una parcela a "Vendida" (o "Vendido") en "Lotes y Precios", se abre automáticamente el formulario rápido para registrar al comprador (Nombre, RUT, Email, Teléfono, Precio UF y Modalidad: Contado, Instrucciones Notariales o Crédito Directo).',
          'Cada expediente queda almacenado en la tabla ventas_expedientes aislado por proyecto_id y visible en la pestaña "🗂️ Postventa y Escrituras" con su barra de progreso (X / 10 hitos) y semáforo de estado (EN_NOTARIA, EN_CBR, INSCRITA_SII, ENTREGADA, ARCHIVADA o REPARADA).',
          'Si un lote con expediente es devuelto posteriormente a Disponible o Reservado, permanece visible con la alerta "⚠️ Lote liberado (Venta caída)" y cuenta con confirmación inline "🗑️ Eliminar Expediente" para borrar registros y respaldos de prueba.',
        ],
      },
      {
        subtitle: 'Check-in de 4 Fases y 10 Hitos Legales',
        bullets: [
          'Fase 1 Notaría (Hitos 1-3): redacción de escritura, firma de partes ante notario y pago de gastos operacionales / instrucciones notariales.',
          'Fase 2 Conservador de Bienes Raíces CBR (Hitos 4-6): ingreso de carátula CBR, subsanación de reparos (con estado REPARADA si aplica) e inscripción de dominio final + certificado de vigencia.',
          'Fase 3 SII y TGR (Hitos 7-8) + Fase 4 Entrega Material (Hitos 9-10): aviso de transferencia SII Formulario 2890, actualización de rol propio, liberación de fondos y acta de entrega conforme en terreno.',
        ],
      },
      {
        subtitle: 'Carga privada de respaldos PDF en Cloudflare R2',
        bullets: [
          'Cada expediente dispone de 8 ranuras privadas en Cloudflare R2 (proyectos/{proyecto_id}/postventa/{expediente_id}/...): Escritura FEA, Instrucciones Notariales, Carátula CBR, Inscripción/Vigencia CBR, Certificado GP, Aviso SII F2890, Liberación de Fondos y Acta de Entrega.',
          'Todos los documentos de postventa y sus rutas en D1 (ventas_documentos) permanecen restringidos exclusivamente al panel administrativo protegido con token Bearer.',
        ],
      },
    ],
    tip: 'Completa los 10 hitos del check-in y sube cada PDF oficial en R2 a medida que avanza el trámite; además puedes imprimir la ficha resumida del expediente en formato oficial Amuley.',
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
    'Guía integral: Multi-Parcelación, Masterplan 2D/3D, Modo Terreno Offline, Videos YouTube,',
    105,
    130,
    { align: 'center' }
  );
  doc.text(
    'Estudio Dual IA, Carpeta Legal DL 3.516 (7 ranuras) y Postventa (10 hitos + R2 privado).',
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
    ['Motor cartográfico:', 'MapLibre GL JS (2D/3D, Ampliar Mapa + maxZoom 17.2)'],
    ['Módulos documentados:', 'CAD, DEM, Legal R2, CMS, IA, Offline, YouTube, Postventa'],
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

  let tocY = 38;
  for (const item of sectionPages) {
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(228, 228, 231);
    doc.roundedRect(MARGIN_X, tocY - 3, CONTENT_W, 17.5, 2, 2, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.8);
    doc.setTextColor(24, 24, 27);
    doc.text(
      sanitizePdfText(`Sección (${item.code.toUpperCase()}) · ${item.title}`),
      MARGIN_X + 4,
      tocY + 2
    );

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.6);
    doc.setTextColor(45, 106, 79);
    doc.text(`Pág. ${item.page}`, MARGIN_X + CONTENT_W - 4, tocY + 2, { align: 'right' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(82, 82, 91);
    const descLines = doc.splitTextToSize(sanitizePdfText(item.summary), CONTENT_W - 22);
    doc.text(descLines.slice(0, 2), MARGIN_X + 4, tocY + 6.5);

    tocY += 20.5;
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
