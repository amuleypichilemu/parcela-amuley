import type {
  AvanceObraRecord,
  LoteRecord,
  ParcelaFeatureCollection,
  ProjectConfig,
  PuntoInteresRecord,
} from '../types/parcela';

export const DEFAULT_PUNTOS_INTERES: PuntoInteresRecord[] = [
  {
    id: 'poi_1',
    nombre: 'Centro de Pichilemu y servicios',
    distancia_km: 14.5,
    tiempo_min: 18,
    descripcion: 'Supermercados, comercio local y playa principal La Puntilla.',
  },
  {
    id: 'poi_2',
    nombre: 'Punta de Lobos',
    distancia_km: 17.2,
    tiempo_min: 22,
    descripcion: 'Santuario costero, miradores de acantilado y zona de surf.',
  },
  {
    id: 'poi_3',
    nombre: 'Laguna de Cáhuil y Barrancas',
    distancia_km: 15.8,
    tiempo_min: 20,
    descripcion: 'Salinas artesanales, estero navegable y ruta costera hacia Bucalemu.',
  },
];

export const FALLBACK_CONFIG: ProjectConfig = {
  brand_name: 'Parcelas Amuley',
  brand_subtitle: 'Alto Ramírez, Pichilemu · Rol Propio',
  brand_color: '#2D6A4F',
  whatsapp_number: '56987654321',
  project_desc:
    'Selecciona cualquier parcela en el mapa satelital para ver su precio en tiempo real, topografía, recorrido 360°, trayectoria solar y costos llave en mano.',
  project_legal: 'Rol propio individual, listas para escriturar.',
  marquee_text:
    'Preventa Exclusiva · Parcelas desde 5.000 m² · Rol Propio Individual · Alto Ramírez, Pichilemu',
  hero_image_url: '/src/assets/images/hero_pichilemu_coast_1797440650210.jpg',
  cost_escritura: 690000,
  cost_agua: 3500000,
  cost_fosa: 1800000,
  cost_cerco: 3480000,
  pozo_profundidad_base_m: 25,
  pozo_factor_gradiente: 0.75,
  pozo_costo_metro_clp: 120000,
  cierre_costo_metro_clp: 12000,
  puntos_interes: DEFAULT_PUNTOS_INTERES,
};

export const FALLBACK_LOTES: LoteRecord[] = [
  {
    numero_lote: '1',
    rol_sii: '1234-1',
    estado: 'Disponible',
    precio_clp: 24900000,
    precio_uf: 645,
    precio_modo_master: 'uf',
    superficie_m2: 5000,
    superficie_util_m2: 5000,
    superficie_servidumbre_m2: 0,
    orientacion: 'Norte · Vista al mar',
    topografia: 'Planicie suave',
    cota_min_m: 142,
    cota_max_m: 148,
    pendiente_pct: 4.2,
    rol_propio: true,
    vista_360_url: '/src/assets/images/drone_panorama_pichilemu_1797440865592.jpg',
    notas:
      'Acceso directo por camino interior estabilizado, estacado certificado y factibilidad de empalme.',
    updated_at: '2026-12-16T00:00:00.000Z',
  },
  {
    numero_lote: '2',
    rol_sii: '1234-2',
    estado: 'Reservado',
    precio_clp: 27500000,
    precio_uf: 712,
    precio_modo_master: 'uf',
    superficie_m2: 5050,
    superficie_util_m2: 5050,
    superficie_servidumbre_m2: 0,
    orientacion: 'Norponiente',
    topografia: 'Loma suave con boldos',
    cota_min_m: 146,
    cota_max_m: 155,
    pendiente_pct: 5.8,
    rol_propio: true,
    vista_360_url: '/src/assets/images/drone_panorama_pichilemu_1797440865592.jpg',
    notas: 'Reserva vigente por 72 horas. Terreno despejado con vista amplia al valle costero.',
    updated_at: '2026-12-16T00:00:00.000Z',
  },
  {
    numero_lote: '3',
    rol_sii: '1234-3',
    estado: 'Vendido',
    precio_clp: 23900000,
    precio_uf: 619,
    precio_modo_master: 'uf',
    superficie_m2: 5120,
    superficie_util_m2: 5120,
    superficie_servidumbre_m2: 0,
    orientacion: 'Poniente · Bosque nativo',
    topografia: 'Terraza alta semiplana',
    cota_min_m: 138,
    cota_max_m: 143,
    pendiente_pct: 3.4,
    rol_propio: true,
    vista_360_url: '/src/assets/images/drone_panorama_pichilemu_1797440865592.jpg',
    notas: 'Parcela escriturada e inscrita en el Conservador de Bienes Raíces de Pichilemu.',
    updated_at: '2026-12-16T00:00:00.000Z',
  },
];

export const FALLBACK_AVANCES: AvanceObraRecord[] = [
  {
    id: 'av_1',
    titulo: 'Estacado topográfico de deslindes',
    fecha: 'Diciembre 2026',
    descripcion:
      'Marcación perimetral georreferenciada con estacas visibles en vértices de las primeras etapas.',
    imagen_url: '/src/assets/images/avance_estacado_topografico_1797446044111.jpg',
    orden: 1,
    updated_at: '2026-12-16T00:00:00.000Z',
  },
  {
    id: 'av_2',
    titulo: 'Compactación de servidumbre interior de 10 m',
    fecha: 'Noviembre 2026',
    descripcion:
      'Perfilado, estabilización con maicillo compactado y cunetas de evacuación pluvial en ruta central.',
    imagen_url: '/src/assets/images/avance_camino_servidumbre_1797446043159.jpg',
    orden: 2,
    updated_at: '2026-11-20T00:00:00.000Z',
  },
  {
    id: 'av_3',
    titulo: 'Portón de acceso',
    fecha: 'Octubre 2026',
    descripcion:
      'Instalación de pilares de piedra, portón metálico y madera para acceso controlado de propietarios.',
    imagen_url: '/src/assets/images/avance_porton_acceso_1797446043227.jpg',
    orden: 3,
    updated_at: '2026-10-15T00:00:00.000Z',
  },
];

export const FALLBACK_GEOJSON: ParcelaFeatureCollection = {
  type: 'FeatureCollection',
  features: [
    {
      type: 'Feature',
      properties: { numero_lote: '1' },
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [-71.9865, -34.4145],
            [-71.9855, -34.4145],
            [-71.9855, -34.4152],
            [-71.9865, -34.4152],
            [-71.9865, -34.4145],
          ],
        ],
      },
    },
    {
      type: 'Feature',
      properties: { numero_lote: '2' },
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [-71.9855, -34.4145],
            [-71.9845, -34.4145],
            [-71.9845, -34.4152],
            [-71.9855, -34.4152],
            [-71.9855, -34.4145],
          ],
        ],
      },
    },
    {
      type: 'Feature',
      properties: { numero_lote: '3' },
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [-71.9865, -34.4152],
            [-71.9855, -34.4152],
            [-71.9855, -34.4159],
            [-71.9865, -34.4159],
            [-71.9865, -34.4152],
          ],
        ],
      },
    },
  ],
};
