-- =====================================================================
-- SCRIPT SQL MAESTRO DEFINITIVO · CLOUDFLARE D1 (SQLite Edge)
-- Plataforma PropTech Multi-Parcelación y Postventa · Parcelas Amuley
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
  logo_url TEXT NOT NULL DEFAULT '',
  whatsapp_number TEXT NOT NULL,
  contact_email TEXT NOT NULL DEFAULT 'amuleypichilemu@gmail.com',
  project_desc TEXT NOT NULL,
  project_sector TEXT NOT NULL DEFAULT 'Alto Ramírez, Pichilemu',
  project_legal TEXT NOT NULL,
  project_location TEXT NOT NULL DEFAULT 'Pichilemu, Región de O''Higgins, Chile',
  marquee_text TEXT NOT NULL DEFAULT 'Preventa Exclusiva · Parcelas desde 5.000 m² · Rol Propio Individual · Alto Ramírez, Pichilemu',
  hero_image_url TEXT NOT NULL DEFAULT '/src/assets/images/hero_pichilemu_coast_1797440650210.jpg',
  hero_video_url TEXT NOT NULL DEFAULT '',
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
  theme_colors_json TEXT NOT NULL DEFAULT '',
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
  vista_360_fotos_json TEXT NOT NULL DEFAULT '[]',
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

-- Índices únicos y de optimización multi-proyecto para consultas frecuentes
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
  1,
  'Parcelas Amuley SpA',
  '77.000.000-0',
  'amuley',
  'amuleypichilemu@gmail.com',
  '56987654321',
  'enterprise',
  1,
  datetime('now'),
  datetime('now')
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
  (3, 1, 'Portón de acceso', 'Octubre 2026', 'Instalación de pilares de piedra, portón metálico y madera para acceso controlado de propietarios.', '/src/assets/images/avance_porton_acceso_1797446043227.jpg', 3, datetime('now'));

-- Tabla de temas visuales (predefinidos con es_personalizado = 0 y personalizados con es_personalizado = 1)
CREATE TABLE IF NOT EXISTS temas (
  id TEXT PRIMARY KEY,
  nombre TEXT NOT NULL UNIQUE COLLATE NOCASE,
  descripcion TEXT NOT NULL DEFAULT '',
  es_personalizado INTEGER NOT NULL DEFAULT 1 CHECK (es_personalizado IN (0, 1)),
  config_json TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_temas_nombre ON temas(nombre COLLATE NOCASE);
CREATE INDEX IF NOT EXISTS idx_temas_personalizado ON temas(es_personalizado, created_at);

INSERT OR IGNORE INTO temas (
  id, nombre, descripcion, es_personalizado, config_json, created_at, updated_at
) VALUES
  ('bosque_costero', 'Bosque Costero', 'Verde bosque clásico con acento ámbar dorado', 0, '{"brand_primary":"#2D6A4F","brand_accent":"#D97706","brand_bg":"#FAFAF9","brand_surface":"#FFFFFF","brand_text":"#18181B","brand_btn_text":"#FFFFFF","header_bg":"#FFFFFF","marquee_bg":"#18181B","marquee_text":"#FFFFFF","huincha_bg":"#2D6A4F","huincha_text":"#FFFFFF","huincha_btn_bg":"#FBBF24","huincha_btn_text":"#18181B","chat_header_bg":"#2D6A4F","visitas_btn_bg":"#FFFFFF","visitas_btn_text":"#2D6A4F","color_disponible":"#22C55E","color_reservada":"#EAB308","color_vendida":"#EF4444"}', datetime('now'), datetime('now')),
  ('pacifico_azul', 'Pacífico Azul', 'Azul marino costero y detalles arena cálida', 0, '{"brand_primary":"#0F4C5C","brand_accent":"#E07A5F","brand_bg":"#F8FAFC","brand_surface":"#FFFFFF","brand_text":"#0F172A","brand_btn_text":"#FFFFFF","header_bg":"#FFFFFF","marquee_bg":"#0B2E38","marquee_text":"#F8FAFC","huincha_bg":"#0F4C5C","huincha_text":"#FFFFFF","huincha_btn_bg":"#F4A261","huincha_btn_text":"#0F172A","chat_header_bg":"#0F4C5C","visitas_btn_bg":"#FFFFFF","visitas_btn_text":"#0F4C5C","color_disponible":"#16A34A","color_reservada":"#F59E0B","color_vendida":"#DC2626"}', datetime('now'), datetime('now')),
  ('terracota_secano', 'Terracota Secano', 'Tonos tierra y greda inspirados en Pañul', 0, '{"brand_primary":"#9A3412","brand_accent":"#CA8A04","brand_bg":"#FAF7F2","brand_surface":"#FFFFFF","brand_text":"#292524","brand_btn_text":"#FFFFFF","header_bg":"#FFFDF9","marquee_bg":"#292524","marquee_text":"#FEF3C7","huincha_bg":"#7C2D12","huincha_text":"#FFFFFF","huincha_btn_bg":"#FACC15","huincha_btn_text":"#1C1917","chat_header_bg":"#9A3412","visitas_btn_bg":"#FFFBEB","visitas_btn_text":"#7C2D12","color_disponible":"#22C55E","color_reservada":"#EAB308","color_vendida":"#EF4444"}', datetime('now'), datetime('now')),
  ('grafito_editorial', 'Grafito Editorial', 'Estilo sobrio oscuro con acentos bronce', 0, '{"brand_primary":"#18181B","brand_accent":"#B45309","brand_bg":"#F4F4F5","brand_surface":"#FFFFFF","brand_text":"#09090B","brand_btn_text":"#FFFFFF","header_bg":"#FAFAFA","marquee_bg":"#09090B","marquee_text":"#F4F4F5","huincha_bg":"#27272A","huincha_text":"#FFFFFF","huincha_btn_bg":"#F59E0B","huincha_btn_text":"#09090B","chat_header_bg":"#18181B","visitas_btn_bg":"#FFFFFF","visitas_btn_text":"#18181B","color_disponible":"#10B981","color_reservada":"#F59E0B","color_vendida":"#E11D48"}', datetime('now'), datetime('now'));
