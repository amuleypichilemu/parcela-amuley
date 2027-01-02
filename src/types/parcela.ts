export type EstadoLote = 'Disponible' | 'Reservado' | 'Vendido';

export type TipoParcelaFilter = string;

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
  vista_360_fotos?: LoteFoto360[];
  vista_360_fotos_json?: string;
  notas: string;
  precio_modo_master?: 'uf' | 'clp';
  fecha_reserva?: string | null;
  fecha_venta?: string | null;
  updated_at: string;
}

export interface LoteFoto360 {
  id: string;
  titulo: string;
  url_360: string;
  north_offset?: number;
  created_at?: string;
}

export interface Tour360Hotspot {
  id: string;
  pitch: number;
  yaw: number;
  target_scene_id: string;
  label?: string;
}

export interface Tour360Scene {
  id: string;
  orden: number;
  titulo: string;
  descripcion_escena: string;
  url_360: string;
  north_offset: number;
  hotspots: Tour360Hotspot[];
}

export type Tour360Categoria = 'Entorno' | 'Predio' | 'Accesos';

export interface Tour360Collection {
  id: string;
  titulo: string;
  categoria: Tour360Categoria | string;
  descripcion: string;
  portada_url: string;
  escenas: Tour360Scene[];
}

export interface PuntoMapa360 {
  id: string;
  titulo: string;
  descripcion?: string;
  lat: number;
  lng: number;
  url_360: string;
  north_offset: number;
  recorrido_id?: string;
  escena_id?: string;
  geo_source?: 'exif' | 'filename' | 'manual';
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

export interface PuntoInteresRecord {
  id: string;
  nombre: string;
  distancia_km: number;
  tiempo_min: number;
  descripcion: string;
}

export interface PilarConfianza {
  numero: string;
  titulo: string;
  detalle: string;
}

export interface ModalidadComercial {
  titulo: string;
  subtitulo: string;
  descripcion: string;
  tag_izq: string;
  tag_der: string;
}

export interface CompraTranquilidadConfig {
  pilares: PilarConfianza[];
  modalidad1: ModalidadComercial;
  modalidad2: ModalidadComercial;
}

export interface WebContentHeroHito {
  label: string;
  value: string;
  detail: string;
}

export interface WebContentConfig {
  hero?: {
    badge?: string;
    title?: string;
    subtitle?: string;
    description?: string;
    hitos?: WebContentHeroHito[];
  };
  conectividad?: {
    tag?: string;
    title?: string;
    description?: string;
    imagen_url?: string;
  };
  compra?: {
    titulo?: string;
    subtitulo?: string;
  };
  contacto?: {
    titulo?: string;
    descripcion?: string;
    email?: string;
    pie_legal?: string;
  };
  recorridos_360?: Tour360Collection[];
  puntos_mapa_360?: PuntoMapa360[];
  videos_titulo?: string;
  videos_bajada?: string;
  recorridos_360_titulo?: string;
  recorridos_360_bajada?: string;
}

export interface VideoPromocional {
  id: string;
  youtube_url: string;
  video_id: string;
  titulo: string;
  descripcion?: string;
  is_short?: boolean;
  es_360?: boolean;
  activo: boolean;
  orden?: number;
}

export interface ProjectSummary {
  id: number;
  slug: string;
  brand_name: string;
  brand_subtitle: string;
  brand_color: string;
  dominio_personalizado?: string;
  comuna?: string;
  region?: string;
  sector?: string;
  activo?: boolean;
  logo_url?: string;
  logo_data_url?: string;
}

export interface CreateProjectPayload {
  brand_name: string;
  slug: string;
  dominio_personalizado?: string;
  comuna: string;
  region: string;
  sector: string;
  brand_color: string;
  whatsapp_number?: string;
}

export interface BrandThemeConfig {
  brand_primary: string;
  brand_accent: string;
  brand_bg: string;
  brand_surface: string;
  brand_text: string;
  brand_btn_text?: string;
  header_bg?: string;
  marquee_bg: string;
  marquee_text: string;
  huincha_bg: string;
  huincha_text: string;
  huincha_btn_bg: string;
  huincha_btn_text: string;
  chat_header_bg: string;
  visitas_btn_bg: string;
  visitas_btn_text: string;
  color_disponible?: string;
  color_reservada?: string;
  color_vendida?: string;
}

export interface ProjectConfigJson {
  tema?: Partial<BrandThemeConfig>;
  [key: string]: unknown;
}

export interface ProjectConfig {
  id?: number;
  slug?: string;
  dominio_personalizado?: string;
  comuna?: string;
  region?: string;
  sector?: string;
  activo?: boolean;
  brand_name: string;
  brand_subtitle: string;
  brand_color: string;
  whatsapp_number: string;
  contact_email?: string;
  logo_url?: string;
  logo_data_url?: string;
  project_desc: string;
  project_legal: string;
  marquee_text?: string;
  hero_image_url?: string;
  hero_video_url?: string;
  conectividad_image_url?: string;
  centro_lat?: number;
  centro_lng?: number;
  cost_escritura: number;
  cost_agua: number;
  cost_fosa: number;
  cost_cerco: number;
  pozo_profundidad_base_m?: number;
  pozo_factor_gradiente?: number;
  pozo_costo_metro_clp?: number;
  cierre_costo_metro_clp?: number;
  puntos_interes?: PuntoInteresRecord[];
  compra_tranquilidad?: CompraTranquilidadConfig;
  contenido_web?: WebContentConfig;
  videos_promocionales?: VideoPromocional[];
  theme_colors_json?: string | Partial<BrandThemeConfig>;
  config_json?: ProjectConfigJson;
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

export type LegalDocSlotId =
  | 'dominio_vigente'
  | 'hipotecas_gravamenes'
  | 'plano_sag_cbr'
  | 'roles_sii'
  | 'contribuciones_tgr'
  | 'no_expropiacion'
  | 'escritura_servidumbre';

export interface DocumentoLegalRecord {
  tipo_doc: LegalDocSlotId;
  titulo: string;
  archivo_url: string;
  r2_key?: string;
  nombre_archivo: string;
  fecha_emision: string | null;
  fecha_vencimiento: string | null;
  vigencia_dias: number | null;
  subido_por?: string;
  updated_at: string;
}

export type EstadoGlobalVenta = 'EN_NOTARIA' | 'EN_CBR' | 'INSCRITA_SII' | 'ENTREGADA' | 'ARCHIVADA' | 'REPARADA';
export type ModalidadPagoVenta = 'Contado' | 'Instrucciones Notariales' | 'Crédito Directo';

export interface VentasExpedienteRecord {
  id: number;
  proyecto_id: number;
  numero_lote: string;
  comprador_nombre: string;
  comprador_rut: string;
  comprador_email: string;
  comprador_telefono: string;
  precio_uf: number;
  modalidad_pago: ModalidadPagoVenta;
  estado_global: EstadoGlobalVenta;
  fase1_notaria: string; // JSON array of booleans/notes for hitos 1-3
  fase2_cbr: string; // hitos 4-6
  fase3_sii: string; // hitos 7-8
  fase4_entrega: string; // hitos 9-10
  created_at: string;
  updated_at: string;
  documentos?: VentasDocumentoRecord[];
}

export type PostventaDocTipo =
  | 'escritura_fea'
  | 'instrucciones_notariales'
  | 'caratula_cbr'
  | 'inscripcion_vigencia_cbr'
  | 'certificado_gp'
  | 'aviso_sii_f2890'
  | 'liberacion_fondos'
  | 'acta_entrega';

export interface VentasDocumentoRecord {
  id: number;
  proyecto_id: number;
  expediente_id: number;
  tipo_documento: PostventaDocTipo;
  titulo: string;
  archivo_url: string;
  r2_key?: string;
  nombre_archivo: string;
  subido_por?: string;
  updated_at: string;
}

