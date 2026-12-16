-- Esquema Cloudflare D1 para Parcelas Amuley

CREATE TABLE IF NOT EXISTS proyectos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL UNIQUE,
  brand_name TEXT NOT NULL,
  brand_subtitle TEXT NOT NULL,
  brand_color TEXT NOT NULL DEFAULT '#2D6A4F',
  whatsapp_number TEXT NOT NULL,
  project_desc TEXT NOT NULL,
  project_legal TEXT NOT NULL,
  cost_escritura INTEGER NOT NULL DEFAULT 690000,
  cost_agua INTEGER NOT NULL DEFAULT 3500000,
  cost_fosa INTEGER NOT NULL DEFAULT 1800000,
  cost_cerco INTEGER NOT NULL DEFAULT 3480000,
  geojson_key TEXT NOT NULL DEFAULT 'data/amuley_parcelas.geojson',
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS parcelas (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  proyecto_id INTEGER NOT NULL DEFAULT 1,
  numero_lote TEXT NOT NULL UNIQUE,
  rol_sii TEXT NOT NULL,
  estado TEXT NOT NULL DEFAULT 'Disponible' CHECK (estado IN ('Disponible', 'Reservado', 'Vendido')),
  precio_clp INTEGER NOT NULL,
  precio_uf REAL NOT NULL,
  superficie_m2 INTEGER NOT NULL,
  orientacion TEXT NOT NULL,
  topografia TEXT NOT NULL,
  cota_min_m INTEGER NOT NULL DEFAULT 140,
  cota_max_m INTEGER NOT NULL DEFAULT 148,
  pendiente_pct REAL NOT NULL DEFAULT 4.5,
  rol_propio INTEGER NOT NULL DEFAULT 1,
  vista_360_url TEXT NOT NULL DEFAULT '',
  r2_media_key TEXT NOT NULL DEFAULT '',
  notas TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL,
  FOREIGN KEY (proyecto_id) REFERENCES proyectos(id)
);

CREATE TABLE IF NOT EXISTS usuarios (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL UNIQUE,
  nombre TEXT NOT NULL,
  rol TEXT NOT NULL DEFAULT 'admin',
  password_hash TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS leads (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  proyecto_id INTEGER NOT NULL DEFAULT 1,
  nombre TEXT NOT NULL,
  email TEXT NOT NULL,
  telefono TEXT NOT NULL,
  numero_lote TEXT NOT NULL DEFAULT 'General',
  mensaje TEXT NOT NULL DEFAULT '',
  origen TEXT NOT NULL DEFAULT 'web',
  created_at TEXT NOT NULL,
  FOREIGN KEY (proyecto_id) REFERENCES proyectos(id)
);

-- Semilla inicial del proyecto y parcelas de muestra
INSERT OR IGNORE INTO proyectos (
  id, slug, brand_name, brand_subtitle, brand_color, whatsapp_number,
  project_desc, project_legal, cost_escritura, cost_agua, cost_fosa, cost_cerco,
  geojson_key, updated_at
) VALUES (
  1,
  'amuley-pichilemu',
  'Parcelas Amuley',
  'Alto Ramírez, Pichilemu · Rol Propio',
  '#2D6A4F',
  '56987654321',
  'Selecciona cualquier parcela en el mapa satelital para ver su precio en tiempo real, topografía, recorrido 360°, trayectoria solar y costos llave en mano.',
  'Rol propio individual, listas para escriturar.',
  690000,
  3500000,
  1800000,
  3480000,
  'data/amuley_parcelas.geojson',
  datetime('now')
);

INSERT OR IGNORE INTO parcelas (
  proyecto_id, numero_lote, rol_sii, estado, precio_clp, precio_uf, superficie_m2,
  orientacion, topografia, cota_min_m, cota_max_m, pendiente_pct, rol_propio,
  vista_360_url, notas, updated_at
) VALUES
  (1, '1', '1234-1', 'Disponible', 24900000, 645, 5000, 'Norte · Vista al mar', 'Planicie suave', 142, 148, 4.2, 1, '', 'Acceso directo por camino interior estabilizado, estacado certificado y factibilidad de empalme.', datetime('now')),
  (1, '2', '1234-2', 'Reservado', 27500000, 712, 5050, 'Norponiente', 'Loma suave con boldos', 146, 155, 5.8, 1, '', 'Reserva vigente por 72 horas. Terreno despejado con vista amplia al valle costero.', datetime('now')),
  (1, '3', '1234-3', 'Vendido', 23900000, 619, 5120, 'Poniente', 'Terraza alta semiplana', 138, 143, 3.4, 1, '', 'Parcela escriturada e inscrita en el Conservador de Bienes Raíces de Pichilemu.', datetime('now'));
