-- Esquema D1: Temas Visuales (Predefinidos y Personalizados)
-- Base de datos Cloudflare D1: env.DB (amuley-db)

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

-- Temas predefinidos del sistema (es_personalizado = 0, protegidos contra eliminación)
INSERT OR IGNORE INTO temas (
  id, nombre, descripcion, es_personalizado, config_json, created_at, updated_at
) VALUES
  (
    'bosque_costero',
    'Bosque Costero',
    'Verde bosque clásico con acento ámbar dorado',
    0,
    '{"brand_primary":"#2D6A4F","brand_accent":"#D97706","brand_bg":"#FAFAF9","brand_surface":"#FFFFFF","brand_text":"#18181B","brand_btn_text":"#FFFFFF","header_bg":"#FFFFFF","marquee_bg":"#18181B","marquee_text":"#FFFFFF","huincha_bg":"#2D6A4F","huincha_text":"#FFFFFF","huincha_btn_bg":"#FBBF24","huincha_btn_text":"#18181B","chat_header_bg":"#2D6A4F","visitas_btn_bg":"#FFFFFF","visitas_btn_text":"#2D6A4F","color_disponible":"#22C55E","color_reservada":"#EAB308","color_vendida":"#EF4444"}',
    datetime('now'),
    datetime('now')
  ),
  (
    'pacifico_azul',
    'Pacífico Azul',
    'Azul marino costero y detalles arena cálida',
    0,
    '{"brand_primary":"#0F4C5C","brand_accent":"#E07A5F","brand_bg":"#F8FAFC","brand_surface":"#FFFFFF","brand_text":"#0F172A","brand_btn_text":"#FFFFFF","header_bg":"#FFFFFF","marquee_bg":"#0B2E38","marquee_text":"#F8FAFC","huincha_bg":"#0F4C5C","huincha_text":"#FFFFFF","huincha_btn_bg":"#F4A261","huincha_btn_text":"#0F172A","chat_header_bg":"#0F4C5C","visitas_btn_bg":"#FFFFFF","visitas_btn_text":"#0F4C5C","color_disponible":"#16A34A","color_reservada":"#F59E0B","color_vendida":"#DC2626"}',
    datetime('now'),
    datetime('now')
  ),
  (
    'terracota_secano',
    'Terracota Secano',
    'Tonos tierra y greda inspirados en Pañul',
    0,
    '{"brand_primary":"#9A3412","brand_accent":"#CA8A04","brand_bg":"#FAF7F2","brand_surface":"#FFFFFF","brand_text":"#292524","brand_btn_text":"#FFFFFF","header_bg":"#FFFDF9","marquee_bg":"#292524","marquee_text":"#FEF3C7","huincha_bg":"#7C2D12","huincha_text":"#FFFFFF","huincha_btn_bg":"#FACC15","huincha_btn_text":"#1C1917","chat_header_bg":"#9A3412","visitas_btn_bg":"#FFFBEB","visitas_btn_text":"#7C2D12","color_disponible":"#22C55E","color_reservada":"#EAB308","color_vendida":"#EF4444"}',
    datetime('now'),
    datetime('now')
  ),
  (
    'grafito_editorial',
    'Grafito Editorial',
    'Estilo sobrio oscuro con acentos bronce',
    0,
    '{"brand_primary":"#18181B","brand_accent":"#B45309","brand_bg":"#F4F4F5","brand_surface":"#FFFFFF","brand_text":"#09090B","brand_btn_text":"#FFFFFF","header_bg":"#FAFAFA","marquee_bg":"#09090B","marquee_text":"#F4F4F5","huincha_bg":"#27272A","huincha_text":"#FFFFFF","huincha_btn_bg":"#F59E0B","huincha_btn_text":"#09090B","chat_header_bg":"#18181B","visitas_btn_bg":"#FFFFFF","visitas_btn_text":"#18181B","color_disponible":"#10B981","color_reservada":"#F59E0B","color_vendida":"#E11D48"}',
    datetime('now'),
    datetime('now')
  );
