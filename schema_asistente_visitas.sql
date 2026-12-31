-- Esquema D1: Asistente Virtual Híbrido Territorial y Agendamiento de Visitas a Terreno
-- Base de datos Cloudflare D1: env.DB (amuley-parcelas-db)

CREATE TABLE IF NOT EXISTS asistente_memoria (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  categoria TEXT NOT NULL DEFAULT 'general',
  pregunta_clave TEXT NOT NULL,
  variaciones TEXT NOT NULL DEFAULT '',
  respuesta_entrenada TEXT NOT NULL,
  aprobada INTEGER NOT NULL DEFAULT 1,
  valoracion INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS config_huincha (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  activo INTEGER NOT NULL DEFAULT 0,
  texto TEXT NOT NULL DEFAULT 'Próxima Jornada de Visitas a Terreno en Alto Ramírez — Cupos limitados',
  cta_texto TEXT NOT NULL DEFAULT 'Agendar visita',
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

INSERT OR IGNORE INTO config_huincha (id, activo, texto, cta_texto)
VALUES (1, 0, 'Próxima Jornada de Visitas a Terreno en Alto Ramírez — Cupos limitados', 'Agendar visita');

CREATE TABLE IF NOT EXISTS visitas_fechas (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  fecha_texto TEXT NOT NULL,
  cupos_max INTEGER NOT NULL DEFAULT 12,
  activa INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS visitas_inscritos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  fecha_id INTEGER NOT NULL DEFAULT 0,
  nombre TEXT NOT NULL,
  contacto TEXT NOT NULL,
  interes_superficie TEXT NOT NULL,
  asistio INTEGER NOT NULL DEFAULT 0,
  avisar_proximo_proyecto INTEGER NOT NULL DEFAULT 0,
  origen_contacto TEXT NOT NULL DEFAULT 'WEB_VISITA',
  presupuesto_o_zona TEXT NOT NULL DEFAULT '',
  notas TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_visitas_inscritos_fecha ON visitas_inscritos(fecha_id);
CREATE INDEX IF NOT EXISTS idx_visitas_inscritos_proximo ON visitas_inscritos(avisar_proximo_proyecto);
CREATE INDEX IF NOT EXISTS idx_asistente_memoria_aprobada ON asistente_memoria(aprobada);
