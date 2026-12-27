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

function resolveProjectTextContext(config?: ProjectConfig) {
  const brandName = (config?.brand_name || '').trim() || 'Tu Proyecto Inmobiliario';
  const slug = (config?.slug || '').trim().toLowerCase();
  const sector = (config?.sector || '').trim();
  const comuna = (config?.comuna || '').trim();
  const locationParts = [sector, comuna].filter(Boolean);
  const locationLabel = locationParts.length > 0 ? locationParts.join(', ') : 'la zona del proyecto';
  const brandSubtitle =
    (config?.brand_subtitle || '').trim() ||
    (locationParts.length > 0 ? `${locationLabel} · Rol Propio` : 'Parcelas con Rol Propio Individual');
  const email =
    (config?.contact_email || '').trim() ||
    (config?.contenido_web?.contacto?.email || '').trim() ||
    (slug ? `contacto@${slug}.cl` : 'contacto@tuproyecto.cl');
  const isDefaultAmuley = slug === 'amuley' || (config?.id === 1 && !slug);
  return {
    brandName,
    brandSubtitle,
    slug,
    locationLabel,
    email,
    isDefaultAmuley,
  };
}

function hexToRgb(hex: string | undefined, fallback: [number, number, number]): [number, number, number] {
  const clean = String(hex ?? '').trim().replace(/^#/, '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return fallback;
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function darkenRgb([r, g, b]: [number, number, number], factor = 0.72): [number, number, number] {
  return [
    Math.max(0, Math.round(r * factor)),
    Math.max(0, Math.round(g * factor)),
    Math.max(0, Math.round(b * factor)),
  ];
}

function getInitials(name: string): string {
  const words = name
    .replace(/[^a-zA-Z0-9\sÁÉÍÓÚáéíóúÑñ]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return 'PR';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

export function buildManualOperativoSections(config?: ProjectConfig): ManualSectionContent[] {
  const ctx = resolveProjectTextContext(config);

  return [
    {
      id: 'acceso-multiproyecto',
      code: 'a',
      title: 'Acceso Oculto, Roles del Equipo y Gestión Multi-Proyecto (Marca Blanca)',
      summary:
        'Control de acceso seguro en Cloudflare D1, creación de nuevas parcelaciones, cambio rápido entre proyectos y personalización White-Label.',
      blocks: [
        {
          subtitle: 'Acceso oculto (Triple clic en Logo) y roles en D1',
          bullets: [
            `En la barra superior del sitio público de ${ctx.brandName}, realiza triple clic consecutivo sobre el logo o emblema circular para abrir el acceso administrativo.`,
            'La sesión usa token HMAC-SHA256 persistente por 30 días (estable ante reinicios del Worker) y se mantiene abierta hasta que presiones "Salir". Si ya estás autenticado, el triple clic te lleva directo al panel.',
            'Rol Administrador (admin): control total de proyectos, planos, lotes, Carpeta Legal R2, Estudio IA, Postventa y usuarios. Rol Vendedor (vendedor): gestión comercial, leads, cotizaciones PDF y enlaces ?ref=.',
            'Para crear cuentas de vendedores, entra a "Leads y Referidos" -> "Equipo y Links de Referido (?ref=)" y define nombre, correo, rol y contraseña (mínimo 6 caracteres).',
          ],
        },
        {
          subtitle: 'Crear y alternar proyectos (+ Nueva Parcelación / EDITANDO:)',
          bullets: [
            'En la barra superior del panel admin, pulsa "+ Nueva Parcelación" para crear un proyecto 100% independiente dentro de la misma base D1 y bucket R2.',
            'Usa el selector superior "EDITANDO:" para alternar en tiempo real entre tus proyectos activos sin cerrar sesión; cada módulo (lotes, planos, videos, legal y postventa) se aísla por proyecto_id.',
            'Activa el interruptor "Activo (Público) / Borrador (Oculto)" mientras cargas planos, precios o documentos de un loteo nuevo; así solo el equipo administrador podrá verlo antes de lanzar.',
          ],
        },
        {
          subtitle: 'Marca y Llave en Mano + eliminación de proyectos de prueba',
          bullets: [
            'En la pestaña "Marca y Llave en Mano", sube el logo propio del proyecto a R2 (proyectos/{id}/logo con parámetro anti-caché ?v=), define el color corporativo, WhatsApp, correo y ubicación.',
            'Configura los costos llave en mano del proyecto: pozo profundo (profundidad base, gradiente y costo/m), empalme eléctrico, cerco perimetral por metro lineal y gastos de escritura.',
            'Para borrar un proyecto secundario de prueba (solo rol admin y distinto del proyecto principal id=1), usa el botón rojo "Eliminar Parcelación" confirmando su slug exacto; se limpian todos sus registros asociados en D1 y R2.',
          ],
        },
      ],
      tip: 'Al lanzar un proyecto nuevo, déjalo en estado "Borrador (Oculto)" hasta subir logo, plano georreferenciado, precios UF y Carpeta Legal básica; luego pásalo a "Activo (Público)".',
    },
    {
      id: 'cad-editor-multipolygon',
      code: 'b',
      title: 'Carga de Planos (Vías 1 y 2): Importador CAD (.DXF), Editor Manual y MultiPolygon',
      summary:
        'Dos vías directas para georreferenciar polígonos sobre el satélite, unificar lotes divididos y operar el Masterplan 2D/3D ampliado.',
      blocks: [
        {
          subtitle: 'Vía 1: Importador CAD (.DXF) georreferenciado',
          bullets: [
            'En "Importar Plano CAD (.DXF)", carga el archivo .dxf exportado desde AutoCAD o Civil 3D indicando su sistema de coordenadas (UTM 19S EPSG:32719, UTM 18S EPSG:32718 o WGS84).',
            'El analizador detecta automáticamente polilíneas cerradas y textos internos para emparejar cada polígono con su número de lote y calcular su superficie geodésica real.',
            'Revisa la vista previa satelital antes de presionar "Publicar Plano en Portal". El GeoJSON limpio se guarda en Cloudflare R2 aislado por proyecto y se sincroniza con D1.',
          ],
        },
        {
          subtitle: 'Unificación automática en MultiPolygon',
          bullets: [
            'Si una parcela queda dividida por un camino interior o servidumbre, asigna el mismo Número de Lote a ambas fracciones en la tabla CAD o en el Editor Manual.',
            'El backend agrupa automáticamente los polígonos con igual numero_lote dentro de un único GeoJSON MultiPolygon vinculado a una sola fila en D1.',
            'Al seleccionar cualquiera de las fracciones en el mapa público 2D o 3D, se resalta e inspecciona la unidad completa como un solo lote.',
          ],
        },
        {
          subtitle: 'Vía 2: Editor Manual de Plano, Mapa Ampliable y fitBounds',
          bullets: [
            'En "Editor Manual de Plano", dibuja nuevas parcelas o arrastra vértices directamente sobre la imagen satelital para ajustar deslindes sin rehacer el archivo CAD.',
            'En el sitio público, el botón "Ampliar Mapa" abre el visor a pantalla completa junto con una barra lateral derecha translúcida (#1, #2, ...) para recorrer cada parcela con enfoque elástico.',
            'Cada publicación actualiza centro_lat y centro_lng en D1 y ejecuta fitBounds calibrado (maxZoom: 17.2) para encuadrar el loteo automáticamente.',
          ],
        },
      ],
      tip: 'Antes de activar "Eliminar de D1 lotes que no vengan en este plano", confirma en la vista previa satelital que ninguna parcela vigente tenga una polilínea abierta en el DXF.',
    },
    {
      id: 'superficies-rol-uf',
      code: 'c',
      title: 'Carga de Superficies (Vía 3): Cuadro PDF, Tarifas UF/m² y Roles SII',
      summary:
        'Tercera vía de carga masiva para importar superficies útiles, de servidumbre y totales desde PDF, valorizar en UF/m² y correlacionar Roles SII.',
      blocks: [
        {
          subtitle: 'Vía 3: Analizador Universal de Cuadro de Superficies (PDF)',
          bullets: [
            'En "Lotes y Precios", abre "Importar Cuadro de Superficies (PDF)" y selecciona el plano oficial o anexo de superficies aprobado.',
            'El lector pdfjs-dist agrupa textos por fila y eje X, limpia prefijos ("LOTE 1" -> "1"), interpreta decimales chilenos ("5.144,25") y descarta filas de totales.',
            'Asigna las columnas de N° Lote, Superficie Útil, Superficie de Servidumbre y Superficie Total (o cálculo automático) y aplica sin sobrescribir precios, estados ni roles SII.',
          ],
        },
        {
          subtitle: 'Tarifas proporcionales UF/m² con UF y Dólar en vivo',
          bullets: [
            'Junto al campo Precio UF, pulsa "Aplicar tarifa UF/m² a todas las parcelas" para recalcular proporcionalmente el valor de cada lote según su superficie total.',
            'En la vista previa puedes elegir aplicar la tarifa solo a lotes Disponibles o a todo el stock, viendo al instante la conversión a CLP y USD con /api/indicadores.',
          ],
        },
        {
          subtitle: 'Roles SII correlativos automáticos',
          bullets: [
            'Ingresa el Rol SII inicial de la parcela base (por ejemplo: 1140-367) y presiona "Autocompletar roles correlativos siguientes".',
            'El sistema conserva el prefijo antes del guion e incrementa en +1 el correlativo siguiendo el orden numérico de lotes, actualizando D1 en lote.',
          ],
        },
      ],
      tip: 'Usa siempre el flujo completo de 3 vías para un proyecto nuevo: (1) Plano CAD .DXF, (2) ajuste fino en Editor Manual y (3) Cuadro de Superficies PDF para exactitud útil/servidumbre/total.',
    },
    {
      id: 'dem-entornos-parametros',
      code: 'd',
      title: 'Cotas Satelitales DEM, Auto-Clasificación de Entornos y Parámetros Técnicos',
      summary:
        'Automatización de elevaciones topográficas, etiquetas dinámicas de entorno ("Elige tu entorno") y costos técnicos por proyecto.',
      blocks: [
        {
          subtitle: 'Cálculo masivo de cotas DEM y estimación de napa freática',
          bullets: [
            'En "Lotes y Precios", ejecuta "Calcular Cotas y Estimar Napas (DEM Satelital)" para consultar Open-Meteo Elevation sobre los centroides reales de cada polígono y guardar cota_min_m / cota_max_m en D1.',
            'La plataforma recalcula automáticamente la diferencia de altura respecto al punto más bajo del predio para estimar la profundidad sugerida de pozo en cada ficha.',
          ],
        },
        {
          subtitle: 'Auto-clasificación de entornos y selector editable',
          bullets: [
            'Usa "Auto-clasificar entornos según topografía y cota" para etiquetar lotes según elevación m.s.n.m. y pendiente (%) en categorías como "Loma Alta · Vista Despejada", "Planicie · Loma Suave" o "Bosque / Quebrada Nativa".',
            'Desde "Editar Parcela" puedes elegir o escribir categorías personalizadas en "Topografía / Categoría de Entorno"; las tarjetas públicas se construyen dinámicamente desde D1.',
          ],
        },
        {
          subtitle: 'Costos llave en mano y puntos de interés del sector',
          bullets: [
            `Desde "Marca y Llave en Mano", ajusta la profundidad base de napa (m), gradiente freático, costo por metro de pozo, empalme eléctrico, cerco perimetral por metro lineal y gastos de escritura de ${ctx.brandName}.`,
            `Mantén actualizada la lista de Puntos de Interés en ${ctx.locationLabel} (distancia en km, minutos en vehículo y descripción) que alimenta el sitio público y el Brochure PDF.`,
          ],
        },
      ],
      tip: 'Ejecuta primero el cálculo DEM satelital y enseguida la auto-clasificación de entornos para poblar filtros, napa estimada y tarjetas de entorno en un par de clics.',
    },
    {
      id: 'carpeta-legal-r2',
      code: 'e',
      title: 'Carpeta Legal Inteligente DL 3.516 (7 Ranuras R2, OCR, Alertas y Captura de Leads)',
      summary:
        'Resguardo documental bajo Decreto Ley 3.516 en Cloudflare R2 con control de vigencia de 90 días, alertas preventivas a 7 días y captura de prospectos.',
      blocks: [
        {
          subtitle: '7 ranuras independientes por proyecto en R2 y D1',
          bullets: [
            'La pestaña "Carpeta Legal (R2)" gestiona 7 documentos oficiales aislados por proyecto_id: (1) Dominio Vigente CBR, (2) Hipotecas y Gravámenes CBR, (3) Plano Subdivisión SAG/CBR, (4) Roles SII, (5) Contribuciones TGR, (6) No Expropiación y (7) Escritura Servidumbre.',
            'Cada PDF se almacena en Cloudflare R2 y se expone de forma verificada en el sitio público para revisión de compradores, bancos, abogados y notarías.',
          ],
        },
        {
          subtitle: 'Auto-detección de fechas por OCR, vigencia 90 días y alerta a 7 días',
          bullets: [
            'Al cargar un PDF, pdfjs-dist escanea el texto interno buscando palabras clave del trámite y propone automáticamente la fecha de emisión detectada en el certificado.',
            'Para certificados CBR sujetos a vigencia de 90 días (Dominio e Hipotecas/Gravámenes), el panel calcula la fecha de vencimiento y levanta alerta amarilla cuando restan 7 días o menos.',
          ],
        },
        {
          subtitle: 'Captura obligatoria de leads antes de la descarga pública',
          bullets: [
            'Antes de descargar cualquier antecedente oficial desde la web pública, el comprador completa Nombre, Correo y WhatsApp.',
            'El prospecto ingresa al instante en Cloudflare D1 como lead calificado, conservando la atribución al vendedor correspondiente según el parámetro de referido (?ref=).',
          ],
        },
      ],
      tip: 'Si un certificado escaneado viene sin capa de texto OCR, confirma igualmente la subida ingresando manualmente la fecha de emisión indicada en el timbre del CBR.',
    },
    {
      id: 'contenido-editorial',
      code: 'f',
      title: 'Gestor de Contenido Total (Textos Web, Portada, Conectividad y Garantías)',
      summary:
        'Edición sin código de portada, hitos, cinta animada, conectividad, garantías y textos institucionales aislados por proyecto en Cloudflare D1.',
      blocks: [
        {
          subtitle: 'Portada Hero, 4 Hitos de Portada y cinta dinámica (Marquee)',
          bullets: [
            'En "Textos y Contenido Web", modifica el titular principal, subtítulo, llamados a la acción y la cinta superior móvil que muestra indicadores en vivo (UF, stock, rol propio).',
            'Personaliza los 4 Hitos de Portada (contenido_web.hero.hitos) con etiquetas y valores específicos de cada parcelación sin depender de desarrolladores.',
          ],
        },
        {
          subtitle: 'Conectividad y puntos de interés georreferenciados',
          bullets: [
            `Administra destinos cercanos a ${ctx.locationLabel} (playas, rutas, salud, colegios, comercio y centros urbanos) con distancia en km y tiempo estimado de viaje.`,
            'Toda actualización se refleja automáticamente tanto en la sección pública de entorno como en los folletos y cotizaciones PDF.',
          ],
        },
        {
          subtitle: 'Bloque "Compra con tranquilidad" y pie institucional',
          bullets: [
            'Edita los pilares de seguridad jurídica, rangos de pie inicial, opciones de crédito directo, garantía de reserva y datos de contacto del pie de página.',
            `Todos los encabezados, correos (${ctx.email}) y derechos de autor toman automáticamente la identidad del proyecto activo.`,
          ],
        },
      ],
      tip: 'Cada cambio editorial guardado en D1 se publica de forma inmediata en el portal activo sin recompilar ni volver a desplegar el sitio.',
    },
    {
      id: 'estudio-visual-ia-r2',
      code: 'g',
      title: 'Estudio Visual Dual (Fotos Reales, Galería por Parcela y Workers AI)',
      summary:
        'Producción multimedia completa en Cloudflare R2 combinando fotografía real en terreno, galerías individuales y generación visual con IA.',
      blocks: [
        {
          subtitle: 'Fotografía real y galería por parcela (galeria_fotos_json)',
          bullets: [
            'Sube fotografías propias (JPG/PNG/WebP) de caminos, portón, vistas aéreas o deslindes directamente hacia Cloudflare R2 con URLs públicas estables.',
            'Cada lote dispone de su propia galería de fotos (galeria_fotos_json) para mostrar múltiples ángulos y vistas de entorno dentro del visor y el comparador de parcelas.',
          ],
        },
        {
          subtitle: 'Generación contextual con Cloudflare Workers AI',
          bullets: [
            'Integra el modelo generativo flux-1-schnell mediante el binding nativo [ai] binding = "AI" de wrangler.toml para crear imágenes referenciales acordes al paisaje real.',
            `Las prompts se calibran con la ubicación (${ctx.locationLabel}), topografía y flora del proyecto activo, guardando los activos directamente en R2.`,
          ],
        },
        {
          subtitle: 'Asignación a portada, entornos y lotes individuales',
          bullets: [
            'Vincula imágenes reales o generadas por IA a la portada principal, a las tarjetas de entorno o a parcelas que aún no cuentan con sesión fotográfica propia.',
            'Facilita que compradores de otras regiones comprendan con mayor claridad la escala, pendiente y potencial constructivo de cada terreno.',
          ],
        },
      ],
      tip: 'Prioriza fotografías reales en portada y accesos principales, y complementa con visualizaciones de Workers AI en lotes en preventa o etapa de caminos.',
    },
    {
      id: 'operacion-comercial-offline-multidominio',
      code: 'h',
      title: 'Operación Comercial y En Terreno (PWA, Modo Terreno Offline, GPS y Reservas 72h)',
      summary:
        'Guía práctica para vendedores en terreno sin señal móvil, control de reservas 72h, atribución por enlace (?ref=) y exportación Excel.',
      blocks: [
        {
          subtitle: 'Instalación PWA y preparación previa antes de salir a terreno',
          bullets: [
            'En Android (Chrome) pulsa "Instalar aplicación" / "Agregar a pantalla de inicio"; en iOS (Safari) usa el botón Compartir -> "Agregar a pantalla de inicio" para operar como app nativa.',
            'Antes de salir hacia zonas sin cobertura, abre "Modo Terreno Offline" con buena conexión Wi-Fi/4G y pulsa "Descargar Paquete del Predio" para almacenar teselas satelitales (zooms 14-17), polígonos GeoJSON y fichas en Cache API y localStorage.',
          ],
        },
        {
          subtitle: 'Uso de GPS en vivo sobre el masterplan sin señal',
          bullets: [
            'Ya en el terreno, activa la ubicación GPS en el mapa para seguir en tiempo real tu posición sobre los deslindes exactos de cada parcela, incluso bajo aviso "Modo Sin Señal".',
            `Incluye la guía "Cómo Llegar" con coordenadas exactas de ${ctx.locationLabel}, referencias de ruta y acceso directo a Google Maps y Waze.`,
          ],
        },
        {
          subtitle: 'Reservas 72h, Enlaces (?ref=), Sábana Excel y Multi-Dominio',
          bullets: [
            'Al marcar un lote como "Reservado", el sistema guarda fecha_reserva y activa una alerta de "Reserva Vencida (+72h)" si no se formaliza en plazo para liberar inventario.',
            'Comparte enlaces personalizados (?ref=correo@dominio.cl) para atribuir leads web, Legal R2 y clics a WhatsApp, y descarga el stock completo con "Exportar Sábana Excel (.CSV)".',
            'Desde la plataforma multi-proyecto puedes operar múltiples loteos en una sola base D1 o asignar un dominio propio opcional por proyecto.',
          ],
        },
      ],
      tip: 'Pide a todo el equipo comercial instalar la PWA y actualizar la descarga del "Modo Terreno Offline" cada vez que cambien precios o polígonos antes de una jornada de visitas.',
    },
    {
      id: 'videos-youtube-adaptativos',
      code: 'i',
      title: 'Videos Promocionales Adaptativos (YouTube 16:9 / Shorts 9:16) y Tours 360°',
      summary:
        'Administración audiovisual en "Videos YouTube" con grilla inteligente según cantidad de videos activos (0 a 4+) e integración de tours 360° por lote.',
      blocks: [
        {
          subtitle: 'Layout público adaptativo (0, 1, 2, 3 o 4+ videos)',
          bullets: [
            '0 videos activos: la sección se oculta automáticamente sin dejar huecos visuales.',
            '1 video: reproductor protagonista centrado; 2 videos: grilla simétrica lado a lado; 3 videos: formato editorial (1 principal + 2 laterales); 4+: destacado superior y galería inferior de miniaturas.',
          ],
        },
        {
          subtitle: 'Gestor YouTube, detección automática de Shorts y privacidad',
          bullets: [
            'Pega cualquier URL (youtube.com/watch?v=..., youtu.be/... o youtube.com/shorts/...): el sistema extrae el VIDEO_ID, incrusta con youtube-nocookie.com y adapta automáticamente la proporción vertical 9:16 para Shorts.',
            'Permite reordenar, activar/desactivar ("Visible al público") o eliminar videos con guardado inmediato en la columna videos_promocionales_json de Cloudflare D1.',
          ],
        },
        {
          subtitle: 'Tours 360° y vistas panorámicas por parcela',
          bullets: [
            'En "Editar Parcela", añade el enlace del recorrido panorámico en vista_360_url para habilitar el visor 360° interactivo desde la ficha pública del lote.',
            'Combina videos de YouTube, Shorts de terreno, galería fotográfica y tours 360° para acelerar decisiones de compra a distancia.',
          ],
        },
      ],
      tip: 'Usa un video principal horizontal (16:9) del acceso y vistas aéreas acompañado de Shorts verticales (9:16) para mostrar caminos, servicios y cercanías en celulares.',
    },
    {
      id: 'postventa-escrituras-r2',
      code: 'j',
      title: 'Postventa y Escrituras (4 Fases, 10 Hitos Legales y Respaldos Privados R2)',
      summary:
        'Seguimiento completo del cierre de venta en "Postventa y Escrituras": creación automática del expediente, control de 4 fases (10 hitos) y bóveda PDF privada en R2.',
      blocks: [
        {
          subtitle: 'Creación automática de expediente al marcar parcela como "Vendida"',
          bullets: [
            'Al cambiar un lote a "Vendida" en "Lotes y Precios", se abre el formulario para crear el expediente con datos del comprador (Nombre, RUT, Email, Teléfono, Precio UF y modalidad de pago).',
            'El expediente se guarda en la tabla ventas_expedientes aislado por proyecto_id y actualiza de inmediato el estado del lote en el listado y en el mapa.',
            'Cada ficha muestra su progreso (X / 10 hitos) y estado global (EN_NOTARIA, EN_CBR, INSCRITA_SII, ENTREGADA, ARCHIVADA o REPARADA). Si una venta se cae y el lote vuelve a Disponible, muestra alerta con opción de eliminación inline para pruebas.',
          ],
        },
        {
          subtitle: 'Seguimiento de las 4 Fases y 10 Hitos Legales',
          bullets: [
            'Fase 1: Notaría y firma (hitos 1 a 3) — redacción de escritura pública, firma de partes ante notario y pago de gastos / instrucciones notariales.',
            'Fase 2: Inscripción en CBR (hitos 4 a 6) — ingreso de carátula en Conservador de Bienes Raíces, subsanación de reparos si corresponde e inscripción de dominio final con certificado de vigencia.',
            'Fase 3: Asignación de Rol y F2890 en SII (hitos 7 a 8) — aviso de transferencia F2890 y actualización de Rol propio. Fase 4: Entrega material y llaves (hitos 9 a 10) — liberación de fondos y acta de entrega firmada.',
          ],
        },
        {
          subtitle: 'Respaldos privados PDF por etapa en Cloudflare R2 (ventas_documentos)',
          bullets: [
            'Cada expediente incluye ranuras privadas en R2 (proyectos/{proyecto_id}/postventa/{expediente_id}/...) para Escritura FEA, Instrucciones Notariales, Carátula CBR, Inscripción/Vigencia CBR, Certificado GP, Aviso SII F2890, Liberación de Fondos y Acta de Entrega.',
            'Los respaldos registrados en ventas_documentos solo son accesibles desde el panel autenticado con token Bearer y pueden imprimirse en ficha resumida oficial del proyecto.',
          ],
        },
      ],
      tip: `Actualiza los 10 hitos y adjunta cada PDF oficial en R2 apenas avance el trámite; así el equipo de ${ctx.brandName} y el comprador tendrán trazabilidad exacta desde la firma hasta la entrega de llaves.`,
    },
  ];
}

export const MANUAL_OPERATIVO_SECTIONS: ManualSectionContent[] = buildManualOperativoSections();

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

  const ctx = resolveProjectTextContext(config);
  const sections = buildManualOperativoSections(config);
  const primaryRgb = hexToRgb(config.brand_color, [45, 106, 79]);
  const darkRgb = darkenRgb(primaryRgb, 0.72);
  const logoUrl = (config.logo_url || '').trim() || (config.logo_data_url || '').trim();

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const logoPng = await rasterizeAmuleyLogoDataUrl(logoUrl, {
    allowDefaultSvg: ctx.isDefaultAmuley,
  });

  const todayStr = new Date().toLocaleDateString('es-CL', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });

  // =========================================================
  // PÁGINA 1: PORTADA INSTITUCIONAL DINÁMICA
  // =========================================================
  doc.setFillColor(...darkRgb);
  doc.rect(0, 0, 210, 62, 'F');

  doc.setFillColor(...primaryRgb);
  doc.rect(0, 62, 210, 6, 'F');

  doc.setFillColor(255, 255, 255);
  doc.circle(105, 62, 23, 'F');
  if (logoPng) {
    doc.addImage(logoPng, 'PNG', 85, 42, 40, 40);
  } else {
    doc.setFillColor(...primaryRgb);
    doc.circle(105, 62, 20, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(18);
    doc.text(getInitials(ctx.brandName), 105, 67.5, { align: 'center' });
  }

  doc.setTextColor(228, 240, 234);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('DOCUMENTACIÓN OFICIAL DE EQUIPO', 105, 22, { align: 'center' });

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(18);
  doc.text(sanitizePdfText(ctx.brandName.toUpperCase()), 105, 32, { align: 'center' });

  doc.setTextColor(24, 24, 27);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(21);
  doc.text('MANUAL OPERATIVO MULTI-PROYECTO', 105, 108, { align: 'center' });
  doc.text('ADMINISTRACIÓN, TERRENO Y POSTVENTA', 105, 118, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10.2);
  doc.setTextColor(82, 82, 91);
  doc.text(
    'Guía integral: Marca Blanca, 3 vías de planos y superficies, Estudio IA, Galería, YouTube/360°,',
    105,
    130,
    { align: 'center' }
  );
  doc.text(
    'Carpeta Legal DL 3.516 (R2), Postventa y Escrituras (4 fases / 10 hitos) y PWA Offline + GPS.',
    105,
    136,
    { align: 'center' }
  );

  // Tarjeta resumen en portada
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(212, 212, 216);
  doc.roundedRect(24, 154, 162, 76, 3, 3, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(...primaryRgb);
  doc.text('FICHA DE EDICIÓN DEL MANUAL', 32, 165);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(39, 39, 42);
  const coverMeta: Array<[string, string]> = [
    ['Proyecto activo:', ctx.brandName],
    ['Ubicación / Subtítulo:', ctx.brandSubtitle],
    ['Correo institucional:', ctx.email],
    ['Fecha de emisión:', todayStr],
    ['Arquitectura:', 'Cloudflare D1 + R2 + Workers AI (Multi-Proyecto)'],
    ['Motor cartográfico:', 'MapLibre GL JS (2D/3D, Ampliar Mapa, Offline GPS)'],
    ['Módulos cubiertos:', 'Marca Blanca, CAD/PDF, Legal, IA, Postventa, PWA'],
  ];
  let metaY = 174;
  for (const [label, val] of coverMeta) {
    doc.setFont('helvetica', 'bold');
    doc.text(label, 32, metaY);
    doc.setFont('helvetica', 'normal');
    doc.text(sanitizePdfText(val), 78, metaY);
    metaY += 7.5;
  }

  doc.setFontSize(8.5);
  doc.setTextColor(113, 113, 122);
  doc.text(
    sanitizePdfText(`Documento de uso interno para el equipo comercial y administrativo de ${ctx.brandName}.`),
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
  // PÁGINAS 3+: DESARROLLO DE SECCIONES (a) .. (j)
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

  for (let sIdx = 0; sIdx < sections.length; sIdx++) {
    const sec = sections[sIdx];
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
    doc.setFillColor(...primaryRgb);
    doc.roundedRect(MARGIN_X, cursorY, CONTENT_W, 11, 2, 2, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.text(
      sanitizePdfText(`(${sec.code.toUpperCase()}) ${sec.title}`),
      MARGIN_X + 4,
      cursorY + 7.2
    );
    cursorY += 15;

    doc.setFont('helvetica', 'italic');
    doc.setFontSize(9.2);
    doc.setTextColor(63, 63, 70);
    const summaryLines = doc.splitTextToSize(sanitizePdfText(sec.summary), CONTENT_W);
    ensureSpace(summaryLines.length * 4.5 + 3);
    doc.text(summaryLines, MARGIN_X, cursorY);
    cursorY += summaryLines.length * 4.5 + 4;

    for (const block of sec.blocks) {
      ensureSpace(14);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.8);
      doc.setTextColor(...darkRgb);
      doc.text(sanitizePdfText(block.subtitle), MARGIN_X, cursorY);
      cursorY += 5.5;

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(39, 39, 42);

      for (const bullet of block.bullets) {
        const lines = doc.splitTextToSize(sanitizePdfText(bullet), CONTENT_W - 6);
        ensureSpace(lines.length * 4.3 + 2);
        doc.setFillColor(...primaryRgb);
        doc.circle(MARGIN_X + 1.8, cursorY - 1.1, 0.9, 'F');
        doc.text(lines, MARGIN_X + 5.5, cursorY);
        cursorY += lines.length * 4.3 + 2;
      }
      cursorY += 2;
    }

    const tipLines = doc.splitTextToSize(
      sanitizePdfText(`Tip operativo: ${sec.tip}`),
      CONTENT_W - 8
    );
    const boxH = tipLines.length * 4.3 + 6;
    ensureSpace(boxH + 4);
    doc.setFillColor(236, 253, 245);
    doc.setDrawColor(167, 243, 208);
    doc.roundedRect(MARGIN_X, cursorY, CONTENT_W, boxH, 2, 2, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.6);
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
  doc.setTextColor(...darkRgb);
  doc.text('Índice General de Contenidos', MARGIN_X, 30);

  doc.setDrawColor(212, 212, 216);
  doc.line(MARGIN_X, 34, MARGIN_X + CONTENT_W, 34);

  let tocY = 39;
  for (const item of sectionPages) {
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(228, 228, 231);
    doc.roundedRect(MARGIN_X, tocY - 3, CONTENT_W, 17, 2, 2, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.6);
    doc.setTextColor(24, 24, 27);
    doc.text(
      sanitizePdfText(`Sección (${item.code.toUpperCase()}) · ${item.title}`),
      MARGIN_X + 4,
      tocY + 2
    );

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.4);
    doc.setTextColor(...primaryRgb);
    doc.text(`Pág. ${item.page}`, MARGIN_X + CONTENT_W - 4, tocY + 2, { align: 'right' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.1);
    doc.setTextColor(82, 82, 91);
    const descLines = doc.splitTextToSize(sanitizePdfText(item.summary), CONTENT_W - 22);
    doc.text(descLines.slice(0, 2), MARGIN_X + 4, tocY + 6.4);

    tocY += 20;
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
    doc.setTextColor(...primaryRgb);
    doc.text(sanitizePdfText(`${ctx.brandName} · Manual Operativo Multi-Proyecto`), MARGIN_X, 9);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(113, 113, 122);
    doc.text(`Emisión ${todayStr}`, MARGIN_X + CONTENT_W, 9, { align: 'right' });

    doc.setDrawColor(228, 228, 231);
    doc.line(MARGIN_X, 283, MARGIN_X + CONTENT_W, 283);
    doc.setFontSize(8);
    doc.setTextColor(113, 113, 122);
    doc.text(sanitizePdfText(`Uso interno · ${ctx.email}`), MARGIN_X, 289);
    doc.text(`Página ${p} de ${totalPages}`, MARGIN_X + CONTENT_W, 289, { align: 'right' });
  }

  const safeSlug = ctx.brandName.replace(/[^a-zA-Z0-9]+/g, '_');
  doc.save(`${safeSlug}_Manual_Operativo_Admin.pdf`);
}
