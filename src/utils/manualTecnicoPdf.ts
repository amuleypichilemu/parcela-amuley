import { jsPDF } from 'jspdf';
import type { ProjectConfig } from '../types/parcela';
import { rasterizeAmuleyLogoDataUrl } from './herramientas';

export interface DeploymentStepSection {
  step: string;
  title: string;
  summary: string;
  commandsOrNotes: string[];
}

export function canAccessTechnicalManual(user: { rol?: string | null } | null | undefined): boolean {
  return String(user?.rol ?? '').trim().toLowerCase() === 'admin';
}

export const WRANGLER_TOML_TEMPLATE = `name = "parcelas-amuley"
pages_build_output_dir = "dist"
compatibility_date = "2025-02-01"

[ai]
binding = "AI"

[[d1_databases]]
binding = "DB"
database_name = "amuley-db"
database_id = "bf1e9d2d-a616-4c34-9077-b86f07590be3"

[[r2_buckets]]
binding = "MEDIA_BUCKET"
bucket_name = "amuley-parcelas-media"`;

export const MASTER_SQL_SCRIPT = `-- =====================================================================
-- SCRIPT SQL MAESTRO DEFINITIVO · CLOUDFLARE D1 (SQLite Edge)
-- Despliegue limpio desde 0 para Plataforma PropTech Multi-Parcelación
-- Incluye: empresas, usuarios, proyectos, parcelas, documentos_legales,
-- ventas_expedientes, ventas_documentos, avances_obra, leads e índices.
-- =====================================================================

CREATE TABLE IF NOT EXISTS empresas (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nombre TEXT NOT NULL,
  rut TEXT NOT NULL DEFAULT '',
  slug TEXT NOT NULL UNIQUE,
  email_contacto TEXT NOT NULL DEFAULT '',
  telefono TEXT NOT NULL DEFAULT '',
  plan TEXT NOT NULL DEFAULT 'pro',
  activa INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS usuarios (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  empresa_id INTEGER NOT NULL DEFAULT 1,
  email TEXT NOT NULL UNIQUE,
  nombre TEXT NOT NULL,
  rol TEXT NOT NULL DEFAULT 'admin',
  password_hash TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (empresa_id) REFERENCES empresas(id)
);

CREATE TABLE IF NOT EXISTS proyectos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  empresa_id INTEGER NOT NULL DEFAULT 1,
  slug TEXT NOT NULL UNIQUE,
  dominio_personalizado TEXT NOT NULL DEFAULT '',
  comuna TEXT NOT NULL DEFAULT 'Pichilemu',
  region TEXT NOT NULL DEFAULT 'O''Higgins',
  sector TEXT NOT NULL DEFAULT 'Alto Ramírez',
  activo INTEGER NOT NULL DEFAULT 1,
  brand_name TEXT NOT NULL,
  brand_subtitle TEXT NOT NULL,
  brand_color TEXT NOT NULL DEFAULT '#2D6A4F',
  whatsapp_number TEXT NOT NULL,
  contact_email TEXT NOT NULL DEFAULT 'amuleypichilemu@gmail.com',
  project_desc TEXT NOT NULL,
  project_sector TEXT NOT NULL DEFAULT 'Alto Ramírez, Pichilemu',
  project_legal TEXT NOT NULL,
  project_location TEXT NOT NULL DEFAULT 'Pichilemu, Región de O''Higgins, Chile',
  marquee_text TEXT NOT NULL DEFAULT 'Preventa Exclusiva · Parcelas desde 5.000 m² · Rol Propio Individual',
  hero_image_url TEXT NOT NULL DEFAULT '/src/assets/images/hero_pichilemu_coast_1797440650210.jpg',
  conectividad_image_url TEXT NOT NULL DEFAULT '/src/assets/images/parcela_vista_mar_1797440652100.jpg',
  centro_lat REAL NOT NULL DEFAULT -34.415,
  centro_lng REAL NOT NULL DEFAULT -71.9857,
  cost_escritura INTEGER NOT NULL DEFAULT 690000,
  cost_empalme INTEGER NOT NULL DEFAULT 1850000,
  cost_agua INTEGER NOT NULL DEFAULT 3500000,
  cost_fosa INTEGER NOT NULL DEFAULT 1800000,
  cost_cerco INTEGER NOT NULL DEFAULT 3480000,
  cost_cerco_ml INTEGER NOT NULL DEFAULT 12000,
  pozo_profundidad_base_m REAL NOT NULL DEFAULT 25,
  pozo_factor_gradiente REAL NOT NULL DEFAULT 0.75,
  pozo_costo_metro_clp INTEGER NOT NULL DEFAULT 120000,
  costo_pozo_metro_clp INTEGER NOT NULL DEFAULT 120000,
  cierre_costo_metro_clp INTEGER NOT NULL DEFAULT 12000,
  costo_cerco_metro_clp INTEGER NOT NULL DEFAULT 12000,
  puntos_interes_json TEXT NOT NULL DEFAULT '',
  compra_tranquilidad_json TEXT NOT NULL DEFAULT '',
  contenido_web_json TEXT NOT NULL DEFAULT '',
  videos_promocionales_json TEXT NOT NULL DEFAULT '',
  geojson_key TEXT NOT NULL DEFAULT 'proyectos/1/plano.geojson',
  geojson_parcelas_url TEXT NOT NULL DEFAULT '/api/proyecto?media=proyectos%2F1%2Fplano.geojson',
  geojson_parcelas_json TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL,
  FOREIGN KEY (empresa_id) REFERENCES empresas(id)
);

CREATE TABLE IF NOT EXISTS parcelas (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  proyecto_id INTEGER NOT NULL DEFAULT 1,
  numero_lote TEXT NOT NULL,
  rol_sii TEXT NOT NULL DEFAULT '',
  estado TEXT NOT NULL DEFAULT 'Disponible' CHECK (estado IN ('Disponible', 'Reservado', 'Vendido')),
  precio_clp INTEGER NOT NULL DEFAULT 0,
  precio_uf REAL NOT NULL DEFAULT 0,
  precio_modo_master TEXT NOT NULL DEFAULT 'uf',
  superficie_m2 REAL NOT NULL DEFAULT 5000,
  superficie_util_m2 REAL NOT NULL DEFAULT 5000,
  superficie_servidumbre_m2 REAL NOT NULL DEFAULT 0,
  orientacion TEXT NOT NULL DEFAULT 'Norte',
  topografia TEXT NOT NULL DEFAULT 'Planicie suave',
  cota_min_m INTEGER NOT NULL DEFAULT 140,
  cota_max_m INTEGER NOT NULL DEFAULT 148,
  pendiente_pct REAL NOT NULL DEFAULT 4.5,
  rol_propio INTEGER NOT NULL DEFAULT 1,
  vista_360_url TEXT NOT NULL DEFAULT '',
  imagen_ia_url TEXT NOT NULL DEFAULT '',
  galeria_fotos_json TEXT NOT NULL DEFAULT '[]',
  r2_media_key TEXT NOT NULL DEFAULT '',
  notas TEXT NOT NULL DEFAULT '',
  fecha_reserva TEXT,
  updated_at TEXT NOT NULL,
  UNIQUE (proyecto_id, numero_lote),
  FOREIGN KEY (proyecto_id) REFERENCES proyectos(id)
);

CREATE TABLE IF NOT EXISTS avances_obra (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  proyecto_id INTEGER NOT NULL DEFAULT 1,
  titulo TEXT NOT NULL,
  fecha TEXT NOT NULL,
  descripcion TEXT NOT NULL DEFAULT '',
  imagen_url TEXT NOT NULL DEFAULT '',
  orden INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (proyecto_id) REFERENCES proyectos(id)
);

CREATE TABLE IF NOT EXISTS leads (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  proyecto_id INTEGER NOT NULL DEFAULT 1,
  nombre TEXT NOT NULL,
  email TEXT NOT NULL DEFAULT '',
  telefono TEXT NOT NULL,
  numero_lote TEXT NOT NULL DEFAULT 'General',
  mensaje TEXT NOT NULL DEFAULT '',
  origen TEXT NOT NULL DEFAULT 'web',
  accion_origen TEXT NOT NULL DEFAULT 'WEB',
  vendedor_referido_email TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  FOREIGN KEY (proyecto_id) REFERENCES proyectos(id)
);

CREATE TABLE IF NOT EXISTS documentos_legales (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  proyecto_id INTEGER NOT NULL DEFAULT 1,
  slot_id TEXT DEFAULT NULL,
  tipo_doc TEXT NOT NULL,
  titulo TEXT NOT NULL DEFAULT '',
  archivo_url TEXT NOT NULL,
  r2_key TEXT NOT NULL DEFAULT '',
  nombre_archivo TEXT NOT NULL DEFAULT '',
  fecha_emision TEXT DEFAULT '',
  fecha_vencimiento TEXT DEFAULT '',
  vigencia_dias INTEGER,
  subido_por TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL,
  UNIQUE (proyecto_id, tipo_doc),
  UNIQUE (proyecto_id, slot_id),
  FOREIGN KEY (proyecto_id) REFERENCES proyectos(id)
);

CREATE TABLE IF NOT EXISTS ventas_expedientes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  proyecto_id INTEGER NOT NULL DEFAULT 1,
  numero_lote TEXT NOT NULL,
  comprador_nombre TEXT NOT NULL,
  comprador_rut TEXT NOT NULL DEFAULT '',
  comprador_email TEXT NOT NULL DEFAULT '',
  comprador_telefono TEXT NOT NULL DEFAULT '',
  precio_uf REAL NOT NULL DEFAULT 0,
  modalidad_pago TEXT NOT NULL DEFAULT 'Contado' CHECK (modalidad_pago IN ('Contado', 'Instrucciones Notariales', 'Crédito Directo')),
  estado_global TEXT NOT NULL DEFAULT 'EN_NOTARIA' CHECK (estado_global IN ('EN_NOTARIA', 'EN_CBR', 'INSCRITA_SII', 'ENTREGADA', 'ARCHIVADA', 'REPARADA')),
  fase1_notaria TEXT NOT NULL DEFAULT '',
  fase2_cbr TEXT NOT NULL DEFAULT '',
  fase3_sii TEXT NOT NULL DEFAULT '',
  fase4_entrega TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (proyecto_id, numero_lote),
  FOREIGN KEY (proyecto_id) REFERENCES proyectos(id)
);

CREATE TABLE IF NOT EXISTS ventas_documentos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  proyecto_id INTEGER NOT NULL DEFAULT 1,
  expediente_id INTEGER NOT NULL,
  tipo_documento TEXT NOT NULL,
  titulo TEXT NOT NULL DEFAULT '',
  archivo_url TEXT NOT NULL,
  r2_key TEXT NOT NULL DEFAULT '',
  nombre_archivo TEXT NOT NULL DEFAULT '',
  subido_por TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL,
  UNIQUE (proyecto_id, expediente_id, tipo_documento),
  FOREIGN KEY (proyecto_id) REFERENCES proyectos(id),
  FOREIGN KEY (expediente_id) REFERENCES ventas_expedientes(id) ON DELETE CASCADE
);

-- Índices únicos compuestos y de optimización multi-proyecto
CREATE UNIQUE INDEX IF NOT EXISTS idx_empresas_slug ON empresas(slug);
CREATE UNIQUE INDEX IF NOT EXISTS idx_usuarios_email ON usuarios(email);
CREATE UNIQUE INDEX IF NOT EXISTS idx_proyectos_slug ON proyectos(slug);
CREATE UNIQUE INDEX IF NOT EXISTS idx_parcelas_proyecto_lote ON parcelas(proyecto_id, numero_lote);
CREATE UNIQUE INDEX IF NOT EXISTS idx_documentos_legales_proyecto_slot ON documentos_legales(proyecto_id, slot_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_documentos_legales_proyecto_tipo ON documentos_legales(proyecto_id, tipo_doc);
CREATE UNIQUE INDEX IF NOT EXISTS idx_ventas_expedientes_proyecto_lote ON ventas_expedientes(proyecto_id, numero_lote);
CREATE UNIQUE INDEX IF NOT EXISTS idx_ventas_documentos_proyecto_exp_tipo ON ventas_documentos(proyecto_id, expediente_id, tipo_documento);
CREATE INDEX IF NOT EXISTS idx_parcelas_proyecto_estado ON parcelas(proyecto_id, estado);
CREATE INDEX IF NOT EXISTS idx_avances_proyecto_orden ON avances_obra(proyecto_id, orden);
CREATE INDEX IF NOT EXISTS idx_leads_proyecto_created ON leads(proyecto_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_leads_vendedor ON leads(vendedor_referido_email);
CREATE INDEX IF NOT EXISTS idx_ventas_expedientes_estado ON ventas_expedientes(proyecto_id, estado_global);

-- Semilla inicial de empresa, proyecto, parcelas e hitos de avance
INSERT OR IGNORE INTO empresas (
  id, nombre, rut, slug, email_contacto, telefono, plan, activa, created_at, updated_at
) VALUES (
  1, 'Parcelas Amuley SpA', '77.000.000-0', 'amuley', 'amuleypichilemu@gmail.com', '56987654321', 'enterprise', 1, datetime('now'), datetime('now')
);

INSERT OR IGNORE INTO proyectos (
  id, empresa_id, slug, dominio_personalizado, comuna, region, sector, activo,
  brand_name, brand_subtitle, brand_color, whatsapp_number, contact_email,
  project_desc, project_sector, project_legal, project_location, marquee_text, hero_image_url,
  centro_lat, centro_lng,
  cost_escritura, cost_empalme, cost_agua, cost_fosa, cost_cerco, cost_cerco_ml,
  costo_pozo_metro_clp, pozo_profundidad_base_m, pozo_factor_gradiente, costo_cerco_metro_clp,
  geojson_key, geojson_parcelas_url, updated_at
) VALUES (
  1,
  1,
  'amuley-pichilemu',
  '',
  'Pichilemu',
  'O''Higgins',
  'Alto Ramírez',
  1,
  'Parcelas Amuley',
  'Alto Ramírez, Pichilemu · Rol Propio',
  '#2D6A4F',
  '56987654321',
  'amuleypichilemu@gmail.com',
  'Selecciona cualquier parcela en el mapa satelital para ver su precio en tiempo real, topografía, recorrido 360°, trayectoria solar y costos llave en mano.',
  'Alto Ramírez, Pichilemu',
  'Rol propio individual, listas para escriturar.',
  'Pichilemu, Región de O''Higgins, Chile',
  'Preventa Exclusiva · Parcelas desde 5.000 m² · Rol Propio Individual · Alto Ramírez, Pichilemu',
  '/src/assets/images/hero_pichilemu_coast_1797440650210.jpg',
  -34.415,
  -71.9857,
  690000,
  1850000,
  3500000,
  1800000,
  3480000,
  12000,
  120000,
  25,
  0.75,
  12000,
  'data/amuley_parcelas.geojson',
  '/api/proyecto?media=data%2Famuley_parcelas.geojson',
  datetime('now')
);

INSERT OR IGNORE INTO parcelas (
  proyecto_id, numero_lote, rol_sii, estado, precio_clp, precio_uf, precio_modo_master,
  superficie_m2, superficie_util_m2, superficie_servidumbre_m2,
  orientacion, topografia, cota_min_m, cota_max_m, pendiente_pct, rol_propio,
  vista_360_url, notas, fecha_reserva, updated_at
) VALUES
  (1, '1', '1234-1', 'Disponible', 24900000, 645, 'uf', 5000, 5000, 0, 'Norte · Vista al mar', 'Planicie suave', 142, 148, 4.2, 1, '', 'Acceso directo por camino interior estabilizado, estacado certificado y factibilidad de empalme.', NULL, datetime('now')),
  (1, '2', '1234-2', 'Reservado', 27500000, 712, 'uf', 5050, 5050, 0, 'Norponiente', 'Loma suave con boldos', 146, 155, 5.8, 1, '', 'Reserva vigente por 72 horas. Terreno despejado con vista amplia al valle costero.', datetime('now'), datetime('now')),
  (1, '3', '1234-3', 'Vendido', 23900000, 619, 'uf', 5120, 5120, 0, 'Poniente · Bosque nativo', 'Terraza alta semiplana', 138, 143, 3.4, 1, '', 'Parcela escriturada e inscrita en el Conservador de Bienes Raíces de Pichilemu.', NULL, datetime('now'));

INSERT OR IGNORE INTO avances_obra (
  id, proyecto_id, titulo, fecha, descripcion, imagen_url, orden, updated_at
) VALUES
  (1, 1, 'Estacado topográfico de deslindes', 'Diciembre 2026', 'Marcación perimetral georreferenciada con estacas visibles en vértices de las primeras etapas.', '/src/assets/images/avance_estacado_topografico_1797446044111.jpg', 1, datetime('now')),
  (2, 1, 'Compactación de servidumbre interior de 10 m', 'Noviembre 2026', 'Perfilado, estabilización con maicillo compactado y cunetas de evacuación pluvial en ruta central.', '/src/assets/images/avance_camino_servidumbre_1797446043159.jpg', 2, datetime('now')),
  (3, 1, 'Portón de acceso', 'Octubre 2026', 'Instalación de pilares de piedra, portón metálico y madera para acceso controlado de propietarios.', '/src/assets/images/avance_porton_acceso_1797446043227.jpg', 3, datetime('now'));`;

export const TECHNICAL_DEPLOYMENT_STEPS: DeploymentStepSection[] = [
  {
    step: 'FASE 01',
    title: 'Clonar Repositorio GitHub y Preparar Entorno Local',
    summary:
      'Obtención del código fuente, instalación de dependencias Node.js/TypeScript y verificación de compilación Vite.',
    commandsOrNotes: [
      'git clone https://github.com/<tu-organizacion>/<tu-repositorio>.git && cd <tu-repositorio>',
      'npm install (instala React, MapLibre GL JS, jsPDF, pdfjs-dist y Wrangler CLI).',
      'npm run build (valida compilación TypeScript y genera carpeta estática dist/).',
    ],
  },
  {
    step: 'FASE 02',
    title: 'Provisionar Base D1 (DB), Bucket R2 (MEDIA_BUCKET) y Workers AI (AI)',
    summary:
      'Creación de recursos en Cloudflare mediante Wrangler CLI y ejecución del Script SQL Maestro Definitivo.',
    commandsOrNotes: [
      'npx wrangler login (autenticar tu cuenta de Cloudflare con permisos de Pages, D1, R2 y AI).',
      'npx wrangler d1 create amuley-db -> copia el database_id asignado hacia wrangler.toml.',
      'npx wrangler r2 bucket create amuley-parcelas-media -> configura bucket_name = "amuley-parcelas-media" en wrangler.toml.',
      'Ejecutar Script SQL Maestro Definitivo (9 tablas): npx wrangler d1 execute amuley-db --remote --file=./database/schema.sql',
      'El binding [ai] binding = "AI" habilita Cloudflare Workers AI (@cf/black-forest-labs/flux-1-schnell) sin claves externas.',
    ],
  },
  {
    step: 'FASE 03',
    title: 'Desplegar en Cloudflare Pages y Configurar Variables Secretas Obligatorias',
    summary:
      'Conexión continua con GitHub Pages, declaración de bindings (DB, MEDIA_BUCKET, AI) y secretos obligatorios ADMIN_PASSCODE y SESSION_SECRET.',
    commandsOrNotes: [
      'En Cloudflare Dashboard -> Workers & Pages -> Create -> Connect to Git -> selecciona tu repositorio.',
      'Build command: npm run build | Build output directory: dist | Root directory: /',
      'Settings -> Functions -> Bindings: vincula D1 Database como DB, R2 Bucket como MEDIA_BUCKET y Workers AI como AI.',
      'Variables Secretas OBLIGATORIAS (Settings -> Environment Variables -> Encrypted, Production & Preview):',
      '  1) SESSION_SECRET: clave criptográfica aleatoria (>= 32 caracteres) para firmar y validar tokens HMAC-SHA256.',
      '  2) ADMIN_PASSCODE: contraseña maestra administrativa obligatoria de respaldo y recuperación de acceso.',
      'CLI alternativo: npx wrangler pages secret put SESSION_SECRET && npx wrangler pages secret put ADMIN_PASSCODE',
      'Custom Domains: conecta tu dominio principal o subdominios multi-parcelación para HTTPS y PWA Offline.',
    ],
  },
  {
    step: 'FASE 04',
    title: 'Inicialización de Administrador, Multi-Parcelación y Módulo Postventa',
    summary:
      'Primer ingreso seguro al Panel de Equipo, carga georreferenciada, carpetería R2 y puesta en marcha de Postventa.',
    commandsOrNotes: [
      'Abre el portal desplegado y realiza triple clic en el logotipo circular de la cabecera para autenticar con rol ADMIN.',
      'Si la tabla usuarios está vacía, crea al primer Administrador (rol: admin) o ingresa con ADMIN_PASSCODE.',
      'En la cabecera del Panel ADMIN puedes usar "➕ Nueva Parcelación" para operar múltiples loteos aislados por proyecto_id.',
      'Carga planos en "Importar Plano CAD (.DXF)", ejecuta "🛰️ Calcular Cotas DEM" + "🏷️ Auto-clasificar entornos", sube la Carpeta Legal R2 (7 ranuras) y administra escrituraciones en "🗂️ Postventa y Escrituras".',
    ],
  },
];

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

export async function descargarManualTecnicoDesplieguePDF(config: ProjectConfig): Promise<void> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const slug = (config.slug || '').trim().toLowerCase();
  const isDefaultAmuley = slug === 'amuley' || (config.id === 1 && !slug);
  const logoUrl = (config.logo_url || '').trim() || (config.logo_data_url || '').trim();
  const logoPng = await rasterizeAmuleyLogoDataUrl(logoUrl, {
    allowDefaultSvg: isDefaultAmuley,
  });
  const brandName = sanitizePdfText(config.brand_name || 'Tu Proyecto Inmobiliario');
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
  // PÁGINA 1: PORTADA CONFIDENCIAL ADMIN
  // =========================================================
  doc.setFillColor(24, 24, 27);
  doc.rect(0, 0, 210, 66, 'F');
  doc.setFillColor(180, 83, 9);
  doc.rect(0, 66, 210, 5, 'F');

  if (logoPng) {
    doc.setFillColor(255, 255, 255);
    doc.circle(105, 66, 20, 'F');
    doc.addImage(logoPng, 'PNG', 87, 48, 36, 36);
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(253, 230, 138);
  doc.text('DOCUMENTO TÉCNICO CONFIDENCIAL · EXCLUSIVO ROL ADMIN', 105, 20, { align: 'center' });

  doc.setFontSize(17);
  doc.setTextColor(255, 255, 255);
  doc.text(sanitizePdfText(brandName.toUpperCase()), 105, 31, { align: 'center' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(19);
  doc.setTextColor(24, 24, 27);
  doc.text('MANUAL TÉCNICO: LEVANTAR', 105, 106, { align: 'center' });
  doc.text('PLATAFORMA DESDE CERO (0 -> PRODUCCIÓN)', 105, 115, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(82, 82, 91);
  doc.text(
    'Guía de infraestructura Edge Serverless para clonar repositorio GitHub, aprovisionar',
    105,
    127,
    { align: 'center' }
  );
  doc.text(
    'Cloudflare Pages, D1 (DB), R2 (MEDIA_BUCKET), Workers AI (AI), secretos y Script SQL Maestro.',
    105,
    133,
    { align: 'center' }
  );

  // Caja advertencia seguridad
  doc.setFillColor(254, 243, 199);
  doc.setDrawColor(245, 158, 11);
  doc.roundedRect(MARGIN_X, 146, CONTENT_W, 24, 3, 3, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(146, 64, 14);
  doc.text('AVISO DE CONFIDENCIALIDAD Y CONTROL DE ACCESO', MARGIN_X + 5, 154);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(120, 53, 15);
  const warnLines = doc.splitTextToSize(
    'Este documento contiene arquitectura de infraestructura, esquemas completos de base de datos (multi-parcelación y postventa) y procedimientos de aprovisionamiento exclusivos para administradores de sistemas. No distribuir a vendedores ni terceros no autorizados.',
    CONTENT_W - 10
  );
  doc.text(warnLines, MARGIN_X + 5, 160);

  // Tabla arquitectura
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(212, 212, 216);
  doc.roundedRect(MARGIN_X, 178, CONTENT_W, 74, 3, 3, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(27, 67, 50);
  doc.text('STACK DE PRODUCCIÓN, BINDINGS Y SECRETOS OBLIGATORIOS', MARGIN_X + 6, 187);

  const stackRows: Array<[string, string]> = [
    ['Runtime Hosting & API:', 'Cloudflare Pages + Pages Functions (/functions/api/*)'],
    ['Base de Datos Edge:', 'Cloudflare D1 (amuley-db · 9 tablas) · Binding: DB'],
    ['Almacenamiento R2:', 'Cloudflare R2 (amuley-parcelas-media) · Binding: MEDIA_BUCKET'],
    ['IA Generativa Imágenes:', 'Cloudflare Workers AI (flux-1-schnell) · Binding: AI'],
    ['Secretos Obligatorios:', 'ADMIN_PASSCODE y SESSION_SECRET (HMAC-SHA256 >= 32 chars)'],
    ['Módulos Soportados:', 'Multi-Parcelación aislada + Postventa/Escrituras (D1 + R2)'],
    ['Fecha de emisión:', todayStr],
  ];
  let stackY = 196;
  doc.setFontSize(9);
  for (const [k, v] of stackRows) {
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(24, 24, 27);
    doc.text(k, MARGIN_X + 6, stackY);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(63, 63, 70);
    doc.text(sanitizePdfText(v), MARGIN_X + 56, stackY);
    stackY += 8;
  }

  // =========================================================
  // PÁGINA 2+: FASES DE DESPLIEGUE + WRANGLER.TOML
  // =========================================================
  doc.addPage();
  let cursorY = PAGE_TOP;

  const ensureSpace = (neededMm: number) => {
    if (cursorY + neededMm > PAGE_BOTTOM) {
      doc.addPage();
      cursorY = PAGE_TOP;
    }
  };

  for (const sec of TECHNICAL_DEPLOYMENT_STEPS) {
    ensureSpace(24);
    doc.setFillColor(27, 67, 50);
    doc.roundedRect(MARGIN_X, cursorY, CONTENT_W, 9.5, 2, 2, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(255, 255, 255);
    doc.text(sanitizePdfText(`${sec.step} · ${sec.title}`), MARGIN_X + 4, cursorY + 6.3);
    cursorY += 13;

    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8.8);
    doc.setTextColor(82, 82, 91);
    const sumLines = doc.splitTextToSize(sanitizePdfText(sec.summary), CONTENT_W);
    ensureSpace(sumLines.length * 4.2 + 3);
    doc.text(sumLines, MARGIN_X, cursorY);
    cursorY += sumLines.length * 4.2 + 3;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.6);
    doc.setTextColor(24, 24, 27);
    for (const item of sec.commandsOrNotes) {
      const lines = doc.splitTextToSize(sanitizePdfText(item), CONTENT_W - 7);
      ensureSpace(lines.length * 4.2 + 2);
      doc.setFillColor(180, 83, 9);
      doc.circle(MARGIN_X + 2, cursorY - 1, 0.9, 'F');
      doc.text(lines, MARGIN_X + 5.5, cursorY);
      cursorY += lines.length * 4.2 + 2;
    }
    cursorY += 4;
  }

  // Bloque wrangler.toml de referencia
  const wrLines = WRANGLER_TOML_TEMPLATE.split('\n');
  const wrH = wrLines.length * 4 + 12;
  ensureSpace(wrH + 8);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(27, 67, 50);
  doc.text('ARCHIVO DE CONFIGURACIÓN: wrangler.toml (BINDINGS EXACTOS)', MARGIN_X, cursorY);
  cursorY += 4;

  doc.setFillColor(24, 24, 27);
  doc.roundedRect(MARGIN_X, cursorY, CONTENT_W, wrH, 2.5, 2.5, 'F');
  doc.setFont('courier', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(212, 240, 224);
  let wrY = cursorY + 6;
  for (const line of wrLines) {
    doc.text(line, MARGIN_X + 4, wrY);
    wrY += 4;
  }
  cursorY += wrH + 6;

  // Bloque Variables Secretas Obligatorias
  ensureSpace(34);
  doc.setFillColor(254, 243, 199);
  doc.setDrawColor(245, 158, 11);
  doc.roundedRect(MARGIN_X, cursorY, CONTENT_W, 28, 2.5, 2.5, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(146, 64, 14);
  doc.text('VARIABLES SECRETAS OBLIGATORIAS EN CLOUDFLARE PAGES (ENV VARS)', MARGIN_X + 4, cursorY + 6);
  doc.setFont('courier', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(24, 24, 27);
  doc.text('SESSION_SECRET = "<cadena-aleatoria-criptografica-minimo-32-caracteres>"', MARGIN_X + 4, cursorY + 13);
  doc.text('ADMIN_PASSCODE = "<clave-maestra-administrativa-obligatoria>"', MARGIN_X + 4, cursorY + 19);
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(7.8);
  doc.setTextColor(120, 53, 15);
  doc.text('Definir ambas como Encrypted Secrets tanto en Production como en Preview.', MARGIN_X + 4, cursorY + 25);

  // =========================================================
  // PÁGINA SIGUIENTE+: SCRIPT SQL MAESTRO DEFINITIVO (ÍNTEGRO)
  // =========================================================
  doc.addPage();
  cursorY = PAGE_TOP;

  doc.setFillColor(24, 24, 27);
  doc.roundedRect(MARGIN_X, cursorY, CONTENT_W, 10, 2, 2, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(253, 230, 138);
  doc.text('SCRIPT SQL MAESTRO DEFINITIVO (database/schema.sql + 9 TABLAS E ÍNDICES)', MARGIN_X + 4, cursorY + 6.7);
  cursorY += 14;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(63, 63, 70);
  doc.text(
    'Ejecutar en D1 remoto con: npx wrangler d1 execute amuley-db --remote --file=./database/schema.sql',
    MARGIN_X,
    cursorY
  );
  cursorY += 6;

  doc.setFont('courier', 'normal');
  doc.setFontSize(7.1);
  const rawSqlLines = MASTER_SQL_SCRIPT.split('\n');
  const wrappedSqlLines: string[] = [];
  for (const sqlLine of rawSqlLines) {
    const clean = sqlLine
      .replace(/[’‘]/g, "'")
      .replace(/[“”]/g, '"')
      .replace(/[^\x20-\x7E\xA0-\xFF]/g, '');
    if (clean.trim().length === 0) {
      wrappedSqlLines.push('');
    } else {
      const split = doc.splitTextToSize(clean, CONTENT_W - 8) as string[];
      wrappedSqlLines.push(...split);
    }
  }

  // Renderizar líneas SQL dentro de bloques oscuros paginados
  let lineIdx = 0;
  while (lineIdx < wrappedSqlLines.length) {
    const availH = PAGE_BOTTOM - cursorY - 6;
    const lineStep = 3.5;
    const linesPerPage = Math.max(8, Math.floor(availH / lineStep));
    const slice = wrappedSqlLines.slice(lineIdx, lineIdx + linesPerPage);
    const boxH = slice.length * lineStep + 6;

    doc.setFillColor(24, 24, 27);
    doc.roundedRect(MARGIN_X, cursorY, CONTENT_W, boxH, 2, 2, 'F');

    let codeY = cursorY + 4.5;
    for (const ln of slice) {
      if (ln.trim().startsWith('--')) {
        doc.setTextColor(148, 163, 184);
      } else if (/^(CREATE|INSERT|VALUES|FOREIGN|PRIMARY|UNIQUE)/i.test(ln.trim())) {
        doc.setTextColor(110, 231, 183);
      } else {
        doc.setTextColor(244, 244, 245);
      }
      doc.text(ln, MARGIN_X + 4, codeY);
      codeY += lineStep;
    }

    lineIdx += slice.length;
    if (lineIdx < wrappedSqlLines.length) {
      doc.addPage();
      cursorY = PAGE_TOP;
    } else {
      cursorY += boxH + 4;
    }
  }

  // =========================================================
  // ENCABEZADOS Y PIES EN PÁGINAS 2..N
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
    doc.setTextColor(146, 64, 14);
    doc.text(sanitizePdfText(`CONFIDENCIAL ADMIN · ${brandName} · Despliegue desde Cero`), MARGIN_X, 9);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(113, 113, 122);
    doc.text(`Emisión ${todayStr}`, MARGIN_X + CONTENT_W, 9, { align: 'right' });

    doc.line(MARGIN_X, 283, MARGIN_X + CONTENT_W, 283);
    doc.setFontSize(8);
    doc.text('Uso exclusivo Administrador de Sistemas (rol: admin)', MARGIN_X, 289);
    doc.text(`Página ${p} de ${totalPages}`, MARGIN_X + CONTENT_W, 289, { align: 'right' });
  }

  const safeSlug = brandName.replace(/[^a-zA-Z0-9]+/g, '_');
  doc.save(`${safeSlug}_Manual_Tecnico_Despliegue_ADMIN.pdf`);
}
