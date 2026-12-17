export type EstadoLote = 'Disponible' | 'Reservado' | 'Vendido';

export type TipoParcelaFilter =
  | 'Todas'
  | 'Vista al mar'
  | 'Loma suave'
  | 'Bosque / Quebrada nativa';

export interface LoteRecord {
  numero_lote: string;
  rol_sii: string;
  estado: EstadoLote;
  precio_clp: number;
  precio_uf: number;
  superficie_m2: number;
  superficie_util_m2: number;
  superficie_servidumbre_m2: number;
  orientacion: string;
  topografia: string;
  cota_min_m: number;
  cota_max_m: number;
  pendiente_pct: number;
  rol_propio: boolean;
  vista_360_url: string;
  notas: string;
  precio_modo_master?: 'uf' | 'clp';
  fecha_reserva?: string | null;
  updated_at: string;
}

export interface AvanceObraRecord {
  id: string;
  titulo: string;
  fecha: string;
  descripcion: string;
  imagen_url: string;
  orden: number;
  updated_at: string;
}

export interface ProjectConfig {
  brand_name: string;
  brand_subtitle: string;
  brand_color: string;
  whatsapp_number: string;
  project_desc: string;
  project_legal: string;
  marquee_text?: string;
  hero_image_url?: string;
  cost_escritura: number;
  cost_agua: number;
  cost_fosa: number;
  cost_cerco: number;
}

export interface ParcelaFeatureProperties {
  numero_lote: string;
  [key: string]: unknown;
}

export interface GeoJsonPolygonGeometry {
  type: 'Polygon' | 'MultiPolygon';
  coordinates: number[][][] | number[][][][];
}

export interface ParcelaFeature {
  type: 'Feature';
  properties: ParcelaFeatureProperties;
  geometry: GeoJsonPolygonGeometry;
}

export interface ParcelaFeatureCollection {
  type: 'FeatureCollection';
  features: ParcelaFeature[];
}

export interface ConsultaRecord {
  id: string;
  nombre: string;
  email: string;
  telefono: string;
  numero_lote: string;
  mensaje: string;
  accion_origen?: string;
  vendedor_referido_email?: string;
  created_at: string;
}
