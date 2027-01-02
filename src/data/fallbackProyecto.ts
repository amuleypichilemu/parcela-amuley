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

export const DEFAULT_COMPRA_TRANQUILIDAD = {
  pilares: [
    {
      numero: '01.',
      titulo: 'Rol propio individual SII',
      detalle:
        'Cada parcela cuenta con su propio rol de avalúo asignado e inscripción independiente en el Conservador de Bienes Raíces de Pichilemu.',
    },
    {
      numero: '02.',
      titulo: 'Estacado topográfico en terreno',
      detalle:
        'Deslindes marcados físicamente con estacas visibles para verificar vértices exactos y polígono real durante tu recorrido.',
    },
    {
      numero: '03.',
      titulo: 'Documentación SAG al día',
      detalle:
        'Subdivisión predial aprobada, plano archivado y carpeta legal disponible para revisión previa de tu abogado o notaría.',
    },
    {
      numero: '04.',
      titulo: 'Atención directa sin comisiones',
      detalle:
        'Trato directo con el equipo del proyecto en Pichilemu, sin recargos de corretaje ni intermediarios.',
    },
  ],
  modalidad1: {
    titulo: 'Pago al Contado con descuento',
    subtitulo: 'Modalidad 01 · Escritura rápida',
    descripcion:
      'Accede a un descuento preferencial sobre el valor lista cerrando compra directa. Reserva tu parcela con $500.000 (descontables del precio total) y firma escritura en notaría de Pichilemu o Santiago.',
    tag_izq: 'Reserva: $500.000',
    tag_der: 'Plazo escritura: 15 a 30 días',
  },
  modalidad2: {
    titulo: 'Crédito Directo · Pie + Cuotas',
    subtitulo: 'Modalidad 02 · Financiamiento',
    descripcion:
      'Financiamiento directo con el proyecto sin evaluación bancaria. Pie desde el 40% al firmar promesa y saldo pactado en cuotas fijas en UF de hasta 36 meses.',
    tag_izq: 'Pie mínimo: 40%',
    tag_der: 'Cuotas directas: hasta 36 meses',
  },
};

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
  conectividad_image_url: '/src/assets/images/parcela_vista_mar_1797440652100.jpg',
  cost_escritura: 690000,
  cost_agua: 3500000,
  cost_fosa: 1800000,
  cost_cerco: 3480000,
  pozo_profundidad_base_m: 25,
  pozo_factor_gradiente: 0.75,
  pozo_costo_metro_clp: 120000,
  cierre_costo_metro_clp: 12000,
  puntos_interes: DEFAULT_PUNTOS_INTERES,
  compra_tranquilidad: DEFAULT_COMPRA_TRANQUILIDAD,
  videos_promocionales: [],
  contenido_web: {
    hero: {
      badge: 'Pichilemu · Sector Alto Ramírez · Chile',
      title: 'Parcelas Amuley',
      subtitle: 'Alto Ramírez, Pichilemu · Rol Propio',
      description: 'Parcelas desde 5.000 m² rodeadas de bosque nativo y lomas costeras con vista abierta, acceso estabilizado y factibilidad real para tu proyecto en la costa de O’Higgins.',
    },
    conectividad: {
      tag: 'Conectividad y entorno · Sector Alto Ramírez, Pichilemu',
      title: 'Lomas costeras consolidadas a minutos de la costa',
      description: 'Cada parcela cuenta con estacado topográfico en terreno, servidumbre interior de 10 metros compactada y documentación lista para escrituración inmediata.',
      imagen_url: '/src/assets/images/parcela_vista_mar_1797440652100.jpg',
    },
    compra: {
      titulo: 'Compra con tranquilidad',
      subtitulo: 'Respaldo legal y modalidades comerciales',
    },
    contacto: {
      titulo: 'Agenda una visita o solicita carpeta legal',
      descripcion: 'Coordinamos recorridos presenciales por los deslindes de cada lote y enviamos plano de subdivisión aprobado por el SAG, certificados de dominio y factibilidad de agua.',
      email: 'amuleypichilemu@gmail.com',
      pie_legal: 'Rol propio individual, listas para escriturar.',
    },
    recorridos_360: [
      {
        id: 'recorrido_predio_aereo',
        titulo: 'Vistas Aéreas del Predio',
        categoria: 'Predio',
        descripcion: 'Panorámicas aéreas de las lomas costeras, orientación solar y accesos interiores.',
        portada_url: '/src/assets/images/drone_panorama_pichilemu_1797440865592.jpg',
        escenas: [
          {
            id: 'esc_predio_1',
            orden: 1,
            titulo: 'Mirador Principal 360°',
            descripcion_escena: 'Vista abierta hacia las lomas y la costa desde la zona alta del loteo.',
            url_360: '/src/assets/images/drone_panorama_pichilemu_1797440865592.jpg',
            north_offset: 18,
            hotspots: [
              {
                id: 'hs_predio_1_2',
                yaw: 48,
                pitch: -6,
                target_scene_id: 'esc_predio_2',
                label: 'Ir a Camino y Vista Mar',
              },
            ],
          },
          {
            id: 'esc_predio_2',
            orden: 2,
            titulo: 'Camino y Vista Mar',
            descripcion_escena: 'Servidumbre interior compactada rodeada de vegetación nativa.',
            url_360: '/src/assets/images/parcela_vista_mar_1797440652100.jpg',
            north_offset: 340,
            hotspots: [
              {
                id: 'hs_predio_2_1',
                yaw: 215,
                pitch: 4,
                target_scene_id: 'esc_predio_1',
                label: 'Volver a Mirador Principal',
              },
            ],
          },
        ],
      },
      {
        id: 'recorrido_entorno_costero',
        titulo: 'Entorno Costero de Pichilemu',
        categoria: 'Entorno',
        descripcion: 'Cercanía real con acantilados, bordes costeros y paisaje rural del sector.',
        portada_url: '/src/assets/images/hero_pichilemu_coast_1797440650210.jpg',
        escenas: [
          {
            id: 'esc_entorno_1',
            orden: 1,
            titulo: 'Costa y Horizonte',
            descripcion_escena: 'Entorno natural a minutos del acceso principal.',
            url_360: '/src/assets/images/hero_pichilemu_coast_1797440650210.jpg',
            north_offset: 0,
            hotspots: [
              {
                id: 'hs_entorno_1_2',
                yaw: 95,
                pitch: -4,
                target_scene_id: 'esc_entorno_2',
                label: 'Ver Lomas Interiores',
              },
            ],
          },
          {
            id: 'esc_entorno_2',
            orden: 2,
            titulo: 'Lomas Interiores',
            descripcion_escena: 'Transición entre el sector costero y las parcelas con bosque nativo.',
            url_360: '/src/assets/images/drone_panorama_pichilemu_1797440865592.jpg',
            north_offset: 90,
            hotspots: [
              {
                id: 'hs_entorno_2_1',
                yaw: 270,
                pitch: 0,
                target_scene_id: 'esc_entorno_1',
                label: 'Volver a Costa y Horizonte',
              },
            ],
          },
        ],
      },
    ],
    puntos_mapa_360: [
      {
        id: 'pin360_mirador',
        titulo: 'Mirador Aéreo Central',
        descripcion: 'Panorámica principal desde la parte alta del predio.',
        lat: -34.4148,
        lng: -71.9858,
        url_360: '/src/assets/images/drone_panorama_pichilemu_1797440865592.jpg',
        north_offset: 18,
        recorrido_id: 'recorrido_predio_aereo',
        escena_id: 'esc_predio_1',
      },
      {
        id: 'pin360_acceso',
        titulo: 'Vista Camino Interior',
        descripcion: 'Acceso estabilizado y orientación norte-poniente.',
        lat: -34.4158,
        lng: -71.9869,
        url_360: '/src/assets/images/parcela_vista_mar_1797440652100.jpg',
        north_offset: 340,
        recorrido_id: 'recorrido_predio_aereo',
        escena_id: 'esc_predio_2',
      },
    ],
  },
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
