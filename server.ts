import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import path from 'path';
import type {
  AvanceObraRecord,
  CompraTranquilidadConfig,
  ConsultaRecord,
  DocumentoLegalRecord,
  EstadoLote,
  LegalDocSlotId,
  LoteRecord,
  ParcelaFeature,
  ParcelaFeatureCollection,
  ProjectConfig,
  ProjectSummary,
  PuntoInteresRecord,
  WebContentConfig,
  VentasExpedienteRecord,
  VentasDocumentoRecord,
  PostventaDocTipo,
} from './src/types/parcela.ts';
import {
  normalizeDomainHost,
  slugifyProjectName,
  validateProjectSlug,
} from './src/utils/multiProyecto.ts';

const PORT = Number(process.env.PORT) || 3000;
const ROOT_DIR = process.cwd();
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');
const LEGACY_GEOJSON_PATH = path.join(PUBLIC_DIR, 'data', 'amuley_parcelas.geojson');
const DATA_DIR = path.join(ROOT_DIR, 'data');
const PROYECTOS_INDEX_PATH = path.join(DATA_DIR, 'proyectos.json');
const PROYECTOS_DIR = path.join(DATA_DIR, 'proyectos');
const USUARIOS_DB_PATH = path.join(DATA_DIR, 'usuarios.json');

const VALID_ESTADOS: readonly EstadoLote[] = ['Disponible', 'Reservado', 'Vendido'];
const DEFAULT_360_IMAGE = '/src/assets/images/drone_panorama_pichilemu_1797440865592.jpg';
const DEFAULT_HERO_IMAGE = '/src/assets/images/hero_pichilemu_coast_1797440650210.jpg';
const DEFAULT_CONECTIVIDAD_IMAGE = '/src/assets/images/parcela_vista_mar_1797440652100.jpg';
const RUNTIME_SIGNING_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim().length >= 16
    ? process.env.SESSION_SECRET.trim()
    : crypto.randomBytes(32).toString('hex');

interface StoredUser {
  email: string;
  nombre: string;
  rol: string;
  password_hash: string;
  created_at: string;
}

interface SessionUser {
  email: string;
  nombre: string;
  rol: string;
  exp: number;
}

const DEFAULT_PUNTOS_INTERES: PuntoInteresRecord[] = [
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

const DEFAULT_COMPRA_TRANQUILIDAD: CompraTranquilidadConfig = {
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

const DEFAULT_CONFIG: ProjectConfig = {
  id: 1,
  slug: 'amuley-pichilemu',
  dominio_personalizado: '',
  comuna: 'Pichilemu',
  region: "O'Higgins",
  sector: 'Alto Ramírez',
  activo: true,
  brand_name: 'Parcelas Amuley',
  brand_subtitle: 'Alto Ramírez, Pichilemu · Rol Propio',
  brand_color: '#2D6A4F',
  whatsapp_number: '56987654321',
  project_desc:
    'Selecciona cualquier parcela en el mapa satelital para ver su precio en tiempo real, topografía, recorrido 360°, trayectoria solar y costos llave en mano.',
  project_legal: 'Rol propio individual, listas para escriturar.',
  marquee_text:
    'Preventa Exclusiva · Parcelas desde 5.000 m² · Rol Propio Individual · Alto Ramírez, Pichilemu',
  hero_image_url: DEFAULT_HERO_IMAGE,
  hero_video_url: '',
  conectividad_image_url: DEFAULT_CONECTIVIDAD_IMAGE,
  centro_lat: -34.415,
  centro_lng: -71.9857,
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
    recorridos_360: [
      {
        id: 'recorrido_predio_aereo',
        titulo: 'Vistas Aéreas del Predio',
        categoria: 'Predio',
        descripcion: 'Panorámicas aéreas de las lomas costeras, orientación solar y accesos interiores.',
        portada_url: DEFAULT_360_IMAGE,
        escenas: [
          {
            id: 'esc_predio_1',
            orden: 1,
            titulo: 'Mirador Principal 360°',
            descripcion_escena: 'Vista abierta hacia las lomas y la costa desde la zona alta del loteo.',
            url_360: DEFAULT_360_IMAGE,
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
            url_360: DEFAULT_CONECTIVIDAD_IMAGE,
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
        portada_url: DEFAULT_HERO_IMAGE,
        escenas: [
          {
            id: 'esc_entorno_1',
            orden: 1,
            titulo: 'Costa y Horizonte',
            descripcion_escena: 'Entorno natural a minutos del acceso principal.',
            url_360: DEFAULT_HERO_IMAGE,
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
            url_360: DEFAULT_360_IMAGE,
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
        url_360: DEFAULT_360_IMAGE,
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
        url_360: DEFAULT_CONECTIVIDAD_IMAGE,
        north_offset: 340,
        recorrido_id: 'recorrido_predio_aereo',
        escena_id: 'esc_predio_2',
      },
    ],
  },
};

const DEFAULT_LOTES: Record<string, Omit<LoteRecord, 'numero_lote' | 'updated_at'>> = {
  '1': {
    rol_sii: '1234-1',
    estado: 'Disponible',
    precio_clp: 24900000,
    precio_uf: 645,
    superficie_m2: 5000,
    superficie_util_m2: 5000,
    superficie_servidumbre_m2: 0,
    orientacion: 'Norte · Vista al mar',
    topografia: 'Planicie suave',
    cota_min_m: 142,
    cota_max_m: 148,
    pendiente_pct: 4.2,
    rol_propio: true,
    vista_360_url: DEFAULT_360_IMAGE,
    notas: 'Acceso directo por camino interior estabilizado, estacado certificado y factibilidad de empalme.',
  },
  '2': {
    rol_sii: '1234-2',
    estado: 'Reservado',
    precio_clp: 27500000,
    precio_uf: 712,
    superficie_m2: 5050,
    superficie_util_m2: 5050,
    superficie_servidumbre_m2: 0,
    orientacion: 'Norponiente',
    topografia: 'Loma suave con boldos',
    cota_min_m: 146,
    cota_max_m: 155,
    pendiente_pct: 5.8,
    rol_propio: true,
    vista_360_url: DEFAULT_360_IMAGE,
    notas: 'Reserva vigente por 72 horas. Terreno despejado con vista amplia al valle costero.',
  },
  '3': {
    rol_sii: '1234-3',
    estado: 'Vendido',
    precio_clp: 23900000,
    precio_uf: 619,
    superficie_m2: 5120,
    superficie_util_m2: 5120,
    superficie_servidumbre_m2: 0,
    orientacion: 'Poniente',
    topografia: 'Terraza alta semiplana',
    cota_min_m: 138,
    cota_max_m: 143,
    pendiente_pct: 3.4,
    rol_propio: true,
    vista_360_url: DEFAULT_360_IMAGE,
    notas: 'Parcela escriturada e inscrita en el Conservador de Bienes Raíces de Pichilemu.',
  },
};

const DEFAULT_AVANCES: AvanceObraRecord[] = [
  {
    id: '1',
    titulo: 'Estacado topográfico de deslindes',
    fecha: 'Diciembre 2026',
    descripcion:
      'Marcación perimetral georreferenciada con estacas visibles en vértices de las primeras etapas.',
    imagen_url: '/src/assets/images/avance_estacado_topografico_1797446044111.jpg',
    orden: 1,
    updated_at: '2026-12-16T00:00:00.000Z',
  },
  {
    id: '2',
    titulo: 'Compactación de servidumbre interior de 10 m',
    fecha: 'Noviembre 2026',
    descripcion:
      'Perfilado, estabilización con maicillo compactado y cunetas de evacuación pluvial en ruta central.',
    imagen_url: '/src/assets/images/avance_camino_servidumbre_1797446043159.jpg',
    orden: 2,
    updated_at: '2026-11-20T00:00:00.000Z',
  },
  {
    id: '3',
    titulo: 'Portón de acceso',
    fecha: 'Octubre 2026',
    descripcion:
      'Instalación de pilares de piedra, portón metálico y madera para acceso controlado de propietarios.',
    imagen_url: '/src/assets/images/avance_porton_acceso_1797446043227.jpg',
    orden: 3,
    updated_at: '2026-10-15T00:00:00.000Z',
  },
];

function getProjectDir(proyectoId: number): string {
  const safeId = Number.isInteger(proyectoId) && proyectoId > 0 ? proyectoId : 1;
  return path.join(PROYECTOS_DIR, String(safeId));
}

function getProjectPaths(proyectoId: number) {
  const safeId = Number.isInteger(proyectoId) && proyectoId > 0 ? proyectoId : 1;
  const dir = getProjectDir(safeId);
  const uploadBase = path.join(PUBLIC_DIR, 'uploads', 'proyectos', String(safeId));
  return {
    dir,
    configPath: path.join(dir, 'config.json'),
    lotesPath: path.join(dir, 'lotes.json'),
    leadsPath: path.join(dir, 'leads.json'),
    avancesPath: path.join(dir, 'avances.json'),
    legalDocsPath: path.join(dir, 'documentos_legales.json'),
    expedientesPath: path.join(dir, 'expedientes.json'),
    ventasDocsPath: path.join(dir, 'ventas_documentos.json'),
    geojsonPath: path.join(dir, 'plano.geojson'),
    uploadsAvancesDir: path.join(uploadBase, 'avances'),
    uploadsLegalDir: path.join(uploadBase, 'legales'),
    uploadsIaDir: path.join(uploadBase, 'ia'),
    uploadsMediaDir: path.join(uploadBase, 'media'),
    uploadsPostventaDir: path.join(uploadBase, 'postventa'),
  };
}

function buildSummaryFromConfig(cfg: ProjectConfig): ProjectSummary {
  return {
    id: Number(cfg.id ?? 1),
    slug: String(cfg.slug || `proyecto-${cfg.id ?? 1}`),
    brand_name: String(cfg.brand_name || 'Parcelas Amuley'),
    brand_subtitle: String(cfg.brand_subtitle || ''),
    brand_color: String(cfg.brand_color || '#2D6A4F'),
    dominio_personalizado: String(cfg.dominio_personalizado || ''),
    comuna: String(cfg.comuna || 'Pichilemu'),
    region: String(cfg.region || "O'Higgins"),
    sector: String(cfg.sector || 'Alto Ramírez'),
    activo: cfg.activo !== false,
  };
}

let storageInitialized = false;

function ensureStorage(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(PROYECTOS_DIR)) {
    fs.mkdirSync(PROYECTOS_DIR, { recursive: true });
  }
  if (!fs.existsSync(USUARIOS_DB_PATH)) {
    fs.writeFileSync(USUARIOS_DB_PATH, JSON.stringify([], null, 2), 'utf-8');
  }

  if (storageInitialized && fs.existsSync(PROYECTOS_INDEX_PATH)) {
    return;
  }

  const p1Paths = getProjectPaths(1);
  if (!fs.existsSync(p1Paths.dir)) {
    fs.mkdirSync(p1Paths.dir, { recursive: true });
  }

  if (!fs.existsSync(p1Paths.configPath)) {
    const legacyConfigPath = path.join(DATA_DIR, 'config.json');
    let baseCfg: ProjectConfig = { ...DEFAULT_CONFIG };
    if (fs.existsSync(legacyConfigPath)) {
      try {
        baseCfg = {
          ...DEFAULT_CONFIG,
          ...(JSON.parse(fs.readFileSync(legacyConfigPath, 'utf-8')) as Partial<ProjectConfig>),
          id: 1,
        };
        if (!baseCfg.slug) baseCfg.slug = 'amuley-pichilemu';
      } catch {
        baseCfg = { ...DEFAULT_CONFIG };
      }
    }
    fs.writeFileSync(p1Paths.configPath, JSON.stringify(baseCfg, null, 2), 'utf-8');
  }

  if (!fs.existsSync(p1Paths.lotesPath)) {
    const legacyLotesPath = path.join(DATA_DIR, 'lotes.json');
    if (fs.existsSync(legacyLotesPath)) {
      fs.copyFileSync(legacyLotesPath, p1Paths.lotesPath);
    } else {
      const now = new Date().toISOString();
      const initial: LoteRecord[] = Object.entries(DEFAULT_LOTES).map(([numero_lote, info]) => ({
        numero_lote,
        ...info,
        updated_at: now,
      }));
      fs.writeFileSync(p1Paths.lotesPath, JSON.stringify(initial, null, 2), 'utf-8');
    }
  }

  if (!fs.existsSync(p1Paths.leadsPath)) {
    const legacyLeads = path.join(DATA_DIR, 'leads.json');
    const legacyConsultas = path.join(DATA_DIR, 'consultas.json');
    if (fs.existsSync(legacyLeads)) {
      fs.copyFileSync(legacyLeads, p1Paths.leadsPath);
    } else if (fs.existsSync(legacyConsultas)) {
      fs.copyFileSync(legacyConsultas, p1Paths.leadsPath);
    } else {
      fs.writeFileSync(p1Paths.leadsPath, JSON.stringify([], null, 2), 'utf-8');
    }
  }

  if (!fs.existsSync(p1Paths.avancesPath)) {
    const legacyAvances = path.join(DATA_DIR, 'avances.json');
    if (fs.existsSync(legacyAvances)) {
      fs.copyFileSync(legacyAvances, p1Paths.avancesPath);
    } else {
      fs.writeFileSync(p1Paths.avancesPath, JSON.stringify(DEFAULT_AVANCES, null, 2), 'utf-8');
    }
  }

  if (!fs.existsSync(p1Paths.legalDocsPath)) {
    const legacyDocs = path.join(DATA_DIR, 'documentos_legales.json');
    if (fs.existsSync(legacyDocs)) {
      fs.copyFileSync(legacyDocs, p1Paths.legalDocsPath);
    } else {
      fs.writeFileSync(p1Paths.legalDocsPath, JSON.stringify([], null, 2), 'utf-8');
    }
  }

  if (!fs.existsSync(p1Paths.geojsonPath)) {
    if (fs.existsSync(LEGACY_GEOJSON_PATH)) {
      fs.copyFileSync(LEGACY_GEOJSON_PATH, p1Paths.geojsonPath);
    } else {
      fs.writeFileSync(
        p1Paths.geojsonPath,
        JSON.stringify({ type: 'FeatureCollection', features: [] }, null, 2),
        'utf-8'
      );
    }
  }

  if (!fs.existsSync(PROYECTOS_INDEX_PATH)) {
    const p1Config = JSON.parse(fs.readFileSync(p1Paths.configPath, 'utf-8')) as ProjectConfig;
    const summaries: ProjectSummary[] = [buildSummaryFromConfig({ ...DEFAULT_CONFIG, ...p1Config, id: 1 })];
    fs.writeFileSync(PROYECTOS_INDEX_PATH, JSON.stringify(summaries, null, 2), 'utf-8');
  }

  storageInitialized = true;
}

function readProyectoSummaries(options?: { onlyActive?: boolean }): ProjectSummary[] {
  ensureStorage();
  try {
    const list = JSON.parse(fs.readFileSync(PROYECTOS_INDEX_PATH, 'utf-8')) as ProjectSummary[];
    const sorted = [...list].sort((a, b) => a.id - b.id);
    if (options?.onlyActive) {
      return sorted.filter((p) => p.activo !== false);
    }
    return sorted;
  } catch {
    return [buildSummaryFromConfig(DEFAULT_CONFIG)];
  }
}

function writeProyectoSummaries(list: ProjectSummary[]): void {
  ensureStorage();
  fs.writeFileSync(PROYECTOS_INDEX_PATH, JSON.stringify(list, null, 2), 'utf-8');
}

function syncProjectSummaryFromConfig(cfg: ProjectConfig): void {
  const list = readProyectoSummaries();
  const nextSummary = buildSummaryFromConfig(cfg);
  const idx = list.findIndex((p) => p.id === nextSummary.id);
  if (idx === -1) {
    list.push(nextSummary);
  } else {
    list[idx] = nextSummary;
  }
  writeProyectoSummaries(list);
}

function extractExpressHost(req: express.Request): string {
  const raw = String(req.headers['x-forwarded-host'] || req.headers.host || '');
  return raw.split(',')[0].trim().toLowerCase().replace(/:\d+$/, '');
}

function resolveExpressProyecto(
  req: express.Request,
  options?: { includeInactive?: boolean; strictExplicit?: boolean }
): { summary: ProjectSummary; matchedCustomDomain: boolean } | null {
  const summaries = readProyectoSummaries({ onlyActive: !options?.includeInactive });
  const bodyObj = (req.body || {}) as Record<string, unknown>;

  const explicitIdRaw = bodyObj.proyecto_id ?? req.query.proyecto_id;
  if (explicitIdRaw !== undefined && explicitIdRaw !== null && String(explicitIdRaw).trim() !== '') {
    const idNum = Number(explicitIdRaw);
    const match = summaries.find((p) => p.id === idNum);
    if (match) return { summary: match, matchedCustomDomain: false };
    if (options?.strictExplicit) return null;
  }

  const explicitParam = bodyObj.proyecto ?? req.query.proyecto;
  if (explicitParam !== undefined && explicitParam !== null && String(explicitParam).trim() !== '') {
    const rawStr = String(explicitParam).trim().toLowerCase();
    const match = summaries.find(
      (p) => String(p.id) === rawStr || p.slug.toLowerCase() === rawStr
    );
    if (match) return { summary: match, matchedCustomDomain: false };
    if (options?.strictExplicit) return null;
  }

  const reqHost = extractExpressHost(req);
  if (reqHost) {
    const byHost = summaries.find(
      (p) => (p.dominio_personalizado || '').trim().toLowerCase() === reqHost
    );
    if (byHost) return { summary: byHost, matchedCustomDomain: true };
  }

  const fallback = summaries[0] || readProyectoSummaries()[0];
  return fallback ? { summary: fallback, matchedCustomDomain: false } : null;
}

function hashPasswordNode(password: string): string {
  const salt = crypto.randomBytes(16).toString('base64url');
  const derived = crypto.scryptSync(password, salt, 32).toString('base64url');
  return `${salt}:${derived}`;
}

function verifyPasswordNode(password: string, stored: string): boolean {
  const [salt, expectedHex] = stored.split(':');
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(password, salt, 32);
  const expected = Buffer.from(expectedHex, 'base64url');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function signTokenNode(payload: Omit<SessionUser, 'exp'>): string {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const body = Buffer.from(
    JSON.stringify({ ...payload, exp: Math.floor(Date.now() / 1000) + 60 * 60 * 12 })
  ).toString('base64url');
  const data = `${header}.${body}`;
  const sig = crypto
    .createHmac('sha256', RUNTIME_SIGNING_SECRET)
    .update(data)
    .digest('base64url');
  return `${data}.${sig}`;
}

function verifyTokenNode(token: string | null): SessionUser | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [header, body, sig] = parts;
  const data = `${header}.${body}`;
  const expected = crypto
    .createHmac('sha256', RUNTIME_SIGNING_SECRET)
    .update(data)
    .digest();
  const provided = Buffer.from(sig, 'base64url');
  if (expected.length !== provided.length || !crypto.timingSafeEqual(expected, provided)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf-8')) as SessionUser;
    if (!parsed.exp || parsed.exp < Math.floor(Date.now() / 1000)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function getBearerUser(req: express.Request): SessionUser | null {
  const auth = req.headers.authorization || '';
  if (!auth.startsWith('Bearer ')) return null;
  return verifyTokenNode(auth.slice(7).trim() || null);
}

function readGeoJson(proyectoId: number): ParcelaFeatureCollection {
  ensureStorage();
  const { geojsonPath } = getProjectPaths(proyectoId);
  if (fs.existsSync(geojsonPath)) {
    try {
      return JSON.parse(fs.readFileSync(geojsonPath, 'utf-8')) as ParcelaFeatureCollection;
    } catch {
      return { type: 'FeatureCollection', features: [] };
    }
  }
  if (proyectoId === 1 && fs.existsSync(LEGACY_GEOJSON_PATH)) {
    return JSON.parse(fs.readFileSync(LEGACY_GEOJSON_PATH, 'utf-8')) as ParcelaFeatureCollection;
  }
  return { type: 'FeatureCollection', features: [] };
}

function writeGeoJson(proyectoId: number, geojson: ParcelaFeatureCollection): void {
  ensureStorage();
  const { dir, geojsonPath } = getProjectPaths(proyectoId);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(geojsonPath, JSON.stringify(geojson, null, 2), 'utf-8');
  if (proyectoId === 1) {
    const legacyDir = path.dirname(LEGACY_GEOJSON_PATH);
    if (!fs.existsSync(legacyDir)) fs.mkdirSync(legacyDir, { recursive: true });
    fs.writeFileSync(LEGACY_GEOJSON_PATH, JSON.stringify(geojson, null, 2), 'utf-8');
  }
}

function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function parseSurfaceDecimal(raw: unknown): number {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? round2(raw) : NaN;
  }
  if (typeof raw !== 'string') return NaN;
  let cleaned = raw.trim().replace(/\s+/g, '');
  if (!cleaned) return NaN;

  const hasComma = cleaned.includes(',');
  const hasDot = cleaned.includes('.');
  if (hasComma && hasDot) {
    if (cleaned.lastIndexOf(',') > cleaned.lastIndexOf('.')) {
      cleaned = cleaned.replace(/\./g, '').replace(/,/g, '.');
    } else {
      cleaned = cleaned.replace(/,/g, '');
    }
  } else if (hasComma) {
    cleaned = cleaned.replace(/,/g, '.');
  }

  const parsed = parseFloat(cleaned);
  return Number.isFinite(parsed) ? round2(parsed) : NaN;
}

function normalizeEstadoLote(raw: unknown): EstadoLote {
  const s = String(raw ?? '').trim().toLowerCase();
  if (s.startsWith('reserv')) return 'Reservado';
  if (s.startsWith('vend')) return 'Vendido';
  return 'Disponible';
}

function normalizeNumeroLote(raw: unknown): string {
  const stripped = String(raw ?? '')
    .replace(/^(?:lote|lotes|parcela|parcelas|hijuela|sitio|unidad|nro\.?|n[°ºo.]?|#)\s*/i, '')
    .trim();
  if (!stripped) return '';
  if (/^0+\d+$/.test(stripped)) {
    return String(parseInt(stripped, 10));
  }
  return stripped.slice(0, 32);
}

function computeGeoJsonCentroid(geojson: ParcelaFeatureCollection): {
  centroLat: number;
  centroLng: number;
} {
  let minLng = Infinity;
  let minLat = Infinity;
  let maxLng = -Infinity;
  let maxLat = -Infinity;

  const visit = (coords: unknown) => {
    if (!Array.isArray(coords) || coords.length === 0) return;
    if (typeof coords[0] === 'number' && typeof coords[1] === 'number') {
      const lng = coords[0];
      const lat = coords[1];
      if (Number.isFinite(lng) && Number.isFinite(lat)) {
        if (lng < minLng) minLng = lng;
        if (lng > maxLng) maxLng = lng;
        if (lat < minLat) minLat = lat;
        if (lat > maxLat) maxLat = lat;
      }
      return;
    }
    for (const item of coords) {
      visit(item);
    }
  };

  for (const feat of geojson.features || []) {
    if (feat.geometry?.coordinates) {
      visit(feat.geometry.coordinates);
    }
  }

  if (
    !Number.isFinite(minLng) ||
    !Number.isFinite(maxLng) ||
    !Number.isFinite(minLat) ||
    !Number.isFinite(maxLat)
  ) {
    return { centroLat: -34.415, centroLng: -71.9857 };
  }

  return {
    centroLat: Math.round(((minLat + maxLat) / 2) * 1e6) / 1e6,
    centroLng: Math.round(((minLng + maxLng) / 2) * 1e6) / 1e6,
  };
}

function normalizeLote(
  raw: Partial<LoteRecord> & { numero_lote: string },
  proyectoId: number
): {
  lote: LoteRecord;
  changed: boolean;
} {
  const num = normalizeNumeroLote(raw.numero_lote) || String(raw.numero_lote ?? '').trim();
  const fallback = proyectoId === 1 ? DEFAULT_LOTES[num] : undefined;
  let changed = num !== raw.numero_lote;

  const ensureField = <K extends keyof LoteRecord>(
    key: K,
    defaultVal: LoteRecord[K]
  ): LoteRecord[K] => {
    if (raw[key] === undefined || raw[key] === null || raw[key] === '') {
      changed = true;
      return defaultVal;
    }
    return raw[key] as LoteRecord[K];
  };

  const totalSuperficie = round2(
    Number(ensureField('superficie_m2', fallback?.superficie_m2 ?? 5000))
  );
  const servidumbreSuperficie = Math.max(
    0,
    round2(Number(ensureField('superficie_servidumbre_m2', fallback?.superficie_servidumbre_m2 ?? 0)))
  );
  const utilSuperficie = Math.max(
    0,
    round2(
      Number(
        ensureField(
          'superficie_util_m2',
          Math.max(0, round2(totalSuperficie - servidumbreSuperficie))
        )
      )
    )
  );

  const lote: LoteRecord = {
    numero_lote: num,
    rol_sii: ensureField('rol_sii', fallback?.rol_sii ?? `1234-${num}`),
    estado: normalizeEstadoLote(ensureField('estado', fallback?.estado ?? 'Disponible')),
    precio_clp: ensureField('precio_clp', fallback?.precio_clp ?? 25900000),
    precio_uf: ensureField('precio_uf', fallback?.precio_uf ?? 670),
    superficie_m2: totalSuperficie,
    superficie_util_m2: utilSuperficie,
    superficie_servidumbre_m2: servidumbreSuperficie,
    orientacion: ensureField('orientacion', fallback?.orientacion ?? 'Norte'),
    topografia: ensureField('topografia', fallback?.topografia ?? 'Planicie suave'),
    cota_min_m: ensureField('cota_min_m', fallback?.cota_min_m ?? 140),
    cota_max_m: ensureField('cota_max_m', fallback?.cota_max_m ?? 147),
    pendiente_pct: ensureField('pendiente_pct', fallback?.pendiente_pct ?? 4.5),
    rol_propio:
      typeof raw.rol_propio === 'boolean' ? raw.rol_propio : fallback?.rol_propio ?? true,
    vista_360_url: ensureField(
      'vista_360_url',
      fallback?.vista_360_url ?? (proyectoId === 1 ? DEFAULT_360_IMAGE : '')
    ),
    precio_modo_master: ensureField('precio_modo_master', 'uf'),
    fecha_reserva:
      (raw.estado ?? fallback?.estado) === 'Reservado'
        ? (raw.fecha_reserva as string) ||
          fallback?.fecha_reserva ||
          (raw.updated_at as string) ||
          new Date().toISOString()
        : null,
    notas: ensureField(
      'notas',
      fallback?.notas ?? 'Parcela sincronizada desde polígono GeoJSON.'
    ),
    updated_at: ensureField('updated_at', new Date().toISOString()),
  };

  return { lote, changed };
}

function readLotes(proyectoId: number): LoteRecord[] {
  ensureStorage();
  const { dir, lotesPath } = getProjectPaths(proyectoId);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  if (!fs.existsSync(lotesPath)) {
    fs.writeFileSync(lotesPath, JSON.stringify([], null, 2), 'utf-8');
  }
  const parsed = JSON.parse(fs.readFileSync(lotesPath, 'utf-8')) as Array<
    Partial<LoteRecord> & { numero_lote: string }
  >;
  let modified = false;

  const lotes: LoteRecord[] = parsed.map((item) => {
    const { lote, changed } = normalizeLote(item, proyectoId);
    if (changed) modified = true;
    return lote;
  });

  const geo = readGeoJson(proyectoId);
  const now = new Date().toISOString();

  for (const feature of geo.features) {
    const num = String(feature.properties?.numero_lote ?? '').trim();
    if (!num) continue;
    if (!lotes.some((l) => l.numero_lote === num)) {
      const { lote } = normalizeLote({ numero_lote: num, updated_at: now }, proyectoId);
      lotes.push(lote);
      modified = true;
    }
  }

  if (modified) {
    writeLotes(proyectoId, lotes);
  }

  return lotes.sort((a, b) =>
    a.numero_lote.localeCompare(b.numero_lote, 'es', { numeric: true })
  );
}

function writeLotes(proyectoId: number, lotes: LoteRecord[]): void {
  ensureStorage();
  const { dir, lotesPath } = getProjectPaths(proyectoId);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(lotesPath, JSON.stringify(lotes, null, 2), 'utf-8');
}

function readConfig(proyectoId: number): ProjectConfig {
  ensureStorage();
  const { configPath } = getProjectPaths(proyectoId);
  if (!fs.existsSync(configPath)) {
    return { ...DEFAULT_CONFIG, id: proyectoId };
  }
  const loaded = JSON.parse(fs.readFileSync(configPath, 'utf-8')) as Partial<ProjectConfig>;
  const loadedWeb = loaded.contenido_web || {};
  const defaultWeb = DEFAULT_CONFIG.contenido_web || {};
  return {
    ...DEFAULT_CONFIG,
    ...loaded,
    contenido_web: {
      ...defaultWeb,
      ...loadedWeb,
      recorridos_360:
        loadedWeb.recorridos_360 !== undefined
          ? loadedWeb.recorridos_360
          : defaultWeb.recorridos_360,
      puntos_mapa_360:
        loadedWeb.puntos_mapa_360 !== undefined
          ? loadedWeb.puntos_mapa_360
          : defaultWeb.puntos_mapa_360,
    },
    id: Number(loaded.id ?? proyectoId),
  };
}

function writeConfig(proyectoId: number, config: ProjectConfig): void {
  ensureStorage();
  const { dir, configPath } = getProjectPaths(proyectoId);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  const toSave: ProjectConfig = { ...config, id: proyectoId };
  fs.writeFileSync(configPath, JSON.stringify(toSave, null, 2), 'utf-8');
  syncProjectSummaryFromConfig(toSave);
}

function readLeads(proyectoId: number): ConsultaRecord[] {
  ensureStorage();
  const { leadsPath } = getProjectPaths(proyectoId);
  if (!fs.existsSync(leadsPath)) return [];
  return JSON.parse(fs.readFileSync(leadsPath, 'utf-8')) as ConsultaRecord[];
}

function writeLeads(proyectoId: number, leads: ConsultaRecord[]): void {
  ensureStorage();
  const { dir, leadsPath } = getProjectPaths(proyectoId);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(leadsPath, JSON.stringify(leads, null, 2), 'utf-8');
}

function readUsers(): StoredUser[] {
  ensureStorage();
  return JSON.parse(fs.readFileSync(USUARIOS_DB_PATH, 'utf-8')) as StoredUser[];
}

function writeUsers(users: StoredUser[]): void {
  ensureStorage();
  fs.writeFileSync(USUARIOS_DB_PATH, JSON.stringify(users, null, 2), 'utf-8');
}

function readAvances(proyectoId: number): AvanceObraRecord[] {
  ensureStorage();
  const { avancesPath } = getProjectPaths(proyectoId);
  if (!fs.existsSync(avancesPath)) return [];
  const list = JSON.parse(fs.readFileSync(avancesPath, 'utf-8')) as AvanceObraRecord[];
  return list.sort((a, b) => a.orden - b.orden);
}

function writeAvances(proyectoId: number, avances: AvanceObraRecord[]): void {
  ensureStorage();
  const { dir, avancesPath } = getProjectPaths(proyectoId);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(avancesPath, JSON.stringify(avances, null, 2), 'utf-8');
}

function readLegalDocs(proyectoId: number): DocumentoLegalRecord[] {
  ensureStorage();
  const { legalDocsPath } = getProjectPaths(proyectoId);
  if (!fs.existsSync(legalDocsPath)) return [];
  try {
    return JSON.parse(fs.readFileSync(legalDocsPath, 'utf-8')) as DocumentoLegalRecord[];
  } catch {
    return [];
  }
}

function writeLegalDocs(proyectoId: number, docs: DocumentoLegalRecord[]): void {
  ensureStorage();
  const { dir, legalDocsPath } = getProjectPaths(proyectoId);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(legalDocsPath, JSON.stringify(docs, null, 2), 'utf-8');
}

function readExpedientes(proyectoId: number): VentasExpedienteRecord[] {
  ensureStorage();
  const { expedientesPath } = getProjectPaths(proyectoId);
  if (!fs.existsSync(expedientesPath)) return [];
  try {
    return JSON.parse(fs.readFileSync(expedientesPath, 'utf-8')) as VentasExpedienteRecord[];
  } catch {
    return [];
  }
}

function writeExpedientes(proyectoId: number, records: VentasExpedienteRecord[]): void {
  ensureStorage();
  const { dir, expedientesPath } = getProjectPaths(proyectoId);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(expedientesPath, JSON.stringify(records, null, 2), 'utf-8');
}

function readVentasDocs(proyectoId: number): VentasDocumentoRecord[] {
  ensureStorage();
  const { ventasDocsPath } = getProjectPaths(proyectoId);
  if (!fs.existsSync(ventasDocsPath)) return [];
  try {
    return JSON.parse(fs.readFileSync(ventasDocsPath, 'utf-8')) as VentasDocumentoRecord[];
  } catch {
    return [];
  }
}

function writeVentasDocs(proyectoId: number, records: VentasDocumentoRecord[]): void {
  ensureStorage();
  const { dir, ventasDocsPath } = getProjectPaths(proyectoId);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(ventasDocsPath, JSON.stringify(records, null, 2), 'utf-8');
}

async function startServer() {
  ensureStorage();
  const app = express();
  app.use(
    '/api/admin/actualizar',
    express.raw({ type: 'multipart/form-data', limit: '16mb' })
  );
  app.use(express.json({ limit: '16mb' }));

  // Listado y creación de parcelaciones (/api/admin/proyectos)
  app.get('/api/admin/proyectos', (req, res) => {
    const user = getBearerUser(req);
    if (!user) {
      res.status(401).json({ error: 'Sesión administrativa requerida.' });
      return;
    }
    res.json({ proyectos: readProyectoSummaries({ onlyActive: false }) });
  });

  app.post('/api/admin/proyectos', (req, res) => {
    const user = getBearerUser(req);
    if (!user) {
      res.status(401).json({ error: 'Sesión administrativa requerida.' });
      return;
    }
    if (String(user.rol || '').trim().toLowerCase() !== 'admin') {
      res
        .status(403)
        .json({ error: 'Solo los usuarios con rol ADMIN pueden crear nuevas parcelaciones.' });
      return;
    }

    const body = (req.body || {}) as Record<string, unknown>;
    const brandName = String(body.brand_name || '').trim().slice(0, 80);
    if (brandName.length < 2) {
      res
        .status(400)
        .json({ error: 'Ingresa un nombre válido para el loteo (mínimo 2 caracteres).' });
      return;
    }

    const rawSlug = String(body.slug || brandName).trim();
    const slug = slugifyProjectName(rawSlug);
    if (!validateProjectSlug(slug)) {
      res.status(400).json({
        error:
          'El identificador URL (slug) debe usar solo minúsculas, números y guiones (ej. amuley-2).',
      });
      return;
    }

    const rawDominio = String(body.dominio_personalizado || '').trim();
    const dominioPersonalizado = rawDominio ? normalizeDomainHost(rawDominio) : '';
    if (rawDominio && !dominioPersonalizado) {
      res.status(400).json({
        error:
          'El dominio personalizado ingresado no es válido (ej. etapa2.parcelasamuley.cl).',
      });
      return;
    }

    const currentList = readProyectoSummaries();
    if (currentList.some((p) => p.slug.toLowerCase() === slug.toLowerCase())) {
      res.status(409).json({
        error: `Ya existe una parcelación registrada con el identificador URL "${slug}".`,
      });
      return;
    }

    if (
      dominioPersonalizado &&
      currentList.some(
        (p) => (p.dominio_personalizado || '').trim().toLowerCase() === dominioPersonalizado
      )
    ) {
      res.status(409).json({
        error: `El dominio "${dominioPersonalizado}" ya está asignado a otro proyecto.`,
      });
      return;
    }

    const comuna = String(body.comuna || '').trim().slice(0, 80) || 'Pichilemu';
    const region = String(body.region || '').trim().slice(0, 80) || "O'Higgins";
    const sector = String(body.sector || '').trim().slice(0, 80) || 'Sector Rural';
    const brandColor =
      typeof body.brand_color === 'string' && /^#[0-9A-Fa-f]{6}$/.test(body.brand_color.trim())
        ? body.brand_color.trim()
        : '#2D6A4F';
    const whatsappNumber =
      String(body.whatsapp_number || '')
        .replace(/[^\d]/g, '')
        .slice(0, 18) || '56987654321';

    const newId = currentList.reduce((maxId, p) => Math.max(maxId, p.id), 0) + 1;
    const brandSubtitle = `${sector ? `${sector}, ` : ''}${comuna} · Rol Propio`.slice(0, 120);
    const marqueeText = `Preventa Exclusiva · ${brandName} · Parcelas desde 5.000 m² · Rol Propio Individual · ${sector}, ${comuna}`.slice(
      0,
      240
    );
    const projectDesc = `Explora en nuestro masterplan satelital 2D/3D cada parcela de ${brandName} en ${sector}, ${comuna} (${region}): valores en tiempo real, topografía, simulación solar, profundidad de napa y costos llave en mano.`;
    const projectLegal = `Subdivisión predial aprobada DL 3.516 en ${comuna}, ${region}. Rol propio individual.`;

    const newConfig: ProjectConfig = {
      ...DEFAULT_CONFIG,
      id: newId,
      slug,
      dominio_personalizado: dominioPersonalizado,
      comuna,
      region,
      sector,
      activo: true,
      brand_name: brandName,
      brand_subtitle: brandSubtitle,
      brand_color: brandColor,
      whatsapp_number: whatsappNumber,
      project_desc: projectDesc,
      project_legal: projectLegal,
      marquee_text: marqueeText,
      hero_image_url: DEFAULT_HERO_IMAGE,
      hero_video_url: '',
      conectividad_image_url: DEFAULT_CONECTIVIDAD_IMAGE,
      centro_lat: -34.415,
      centro_lng: -71.9857,
      puntos_interes: [
        {
          id: 'poi_1',
          nombre: `Centro urbano de ${comuna}`,
          distancia_km: 12.0,
          tiempo_min: 15,
          descripcion: `Servicios principales, comercio local y conectividad comunal en ${comuna}.`,
        },
        {
          id: 'poi_2',
          nombre: `Sector ${sector}`,
          distancia_km: 2.5,
          tiempo_min: 5,
          descripcion: `Entorno inmediato del proyecto en la Región de ${region}.`,
        },
      ],
      compra_tranquilidad: DEFAULT_COMPRA_TRANQUILIDAD,
      contenido_web: {
        hero: {
          badge: `${comuna} · Sector ${sector} · Chile`,
          title: brandName,
          subtitle: brandSubtitle,
          description: projectDesc,
        },
        conectividad: {
          tag: `Conectividad y entorno · Sector ${sector}, ${comuna}`,
          title: `Entorno natural privilegiado en ${comuna}`,
          description: `Acceso expedito en ${sector}, comuna de ${comuna}, ${region}, con emplazamiento privado y conectividad comunal.`,
          imagen_url: DEFAULT_CONECTIVIDAD_IMAGE,
        },
        compra: {
          titulo: 'Compra con tranquilidad',
          subtitulo: 'Respaldo legal y modalidades comerciales',
        },
        contacto: {
          titulo: 'Agenda una visita o solicita carpeta legal',
          descripcion: `Escríbenos para visitar ${brandName} en ${sector}, ${comuna} o recibir la carpeta legal completa DL 3.516.`,
          email: 'contacto@amuley.cl',
          pie_legal: projectLegal,
        },
      },
      videos_promocionales: [],
    };

    writeConfig(newId, newConfig);
    writeLotes(newId, []);
    writeAvances(newId, []);
    writeLeads(newId, []);
    writeLegalDocs(newId, []);
    writeExpedientes(newId, []);
    writeVentasDocs(newId, []);
    writeGeoJson(newId, { type: 'FeatureCollection', features: [] });

    const proyectos = readProyectoSummaries({ onlyActive: false });
    res.status(201).json({
      ok: true,
      proyecto: newConfig,
      config: newConfig,
      proyectos,
    });
  });

  // Módulo de Postventa y Escrituración (/api/admin/postventa/...)
  app.get('/api/admin/postventa/expedientes', (req, res) => {
    const user = getBearerUser(req);
    if (!user) {
      res.status(401).json({ error: 'Sesión administrativa requerida.' });
      return;
    }
    const resolved = resolveExpressProyecto(req, { includeInactive: true });
    if (!resolved) {
      res.status(404).json({ error: 'Proyecto no encontrado.' });
      return;
    }
    const proyectoId = resolved.summary.id;
    const expedientes = readExpedientes(proyectoId);
    const documentos = readVentasDocs(proyectoId);
    res.json({ ok: true, proyecto_id: proyectoId, expedientes, documentos });
  });

  app.post('/api/admin/postventa/expediente', (req, res) => {
    const user = getBearerUser(req);
    if (!user) {
      res.status(401).json({ error: 'Sesión administrativa requerida.' });
      return;
    }
    const resolved = resolveExpressProyecto(req, { includeInactive: true });
    if (!resolved) {
      res.status(404).json({ error: 'Proyecto no encontrado.' });
      return;
    }
    const proyectoId = resolved.summary.id;
    const body = (req.body || {}) as Record<string, unknown>;

    if (body.action === 'delete' || body.delete === true) {
      const expId = Number(body.id || body.expediente_id);
      if (!Number.isFinite(expId)) {
        res.status(400).json({ error: 'ID de expediente inválido para eliminar.' });
        return;
      }
      const expedientes = readExpedientes(proyectoId);
      const filteredExp = expedientes.filter((e) => e.id !== expId);
      writeExpedientes(proyectoId, filteredExp);

      const documentos = readVentasDocs(proyectoId);
      const filteredDocs = documentos.filter((d) => d.expediente_id !== expId);
      writeVentasDocs(proyectoId, filteredDocs);

      res.json({ ok: true, proyecto_id: proyectoId, expedientes: filteredExp, documentos: filteredDocs });
      return;
    }

    const numeroLote = String(body.numero_lote || '').trim();
    if (!numeroLote) {
      res.status(400).json({ error: 'Número de lote obligatorio.' });
      return;
    }

    const compradorNombre = String(body.comprador_nombre || '').trim().slice(0, 120);
    const compradorRut = String(body.comprador_rut || '').trim().slice(0, 30);
    const compradorEmail = String(body.comprador_email || '').trim().slice(0, 140);
    const compradorTelefono = String(body.comprador_telefono || '').trim().slice(0, 40);
    const precioUf = Number(body.precio_uf) > 0 ? Number(body.precio_uf) : 0;
    const modalidadPago = ['Contado', 'Instrucciones Notariales', 'Crédito Directo'].includes(String(body.modalidad_pago))
      ? (body.modalidad_pago as any)
      : 'Contado';
    const estadoGlobal = ['EN_NOTARIA', 'EN_CBR', 'INSCRITA_SII', 'ENTREGADA', 'ARCHIVADA', 'REPARADA'].includes(String(body.estado_global))
      ? (body.estado_global as any)
      : 'EN_NOTARIA';

    if (!compradorNombre) {
      res.status(400).json({ error: 'Nombre del comprador obligatorio.' });
      return;
    }

    const lotes = readLotes(proyectoId);
    const loteIdx = lotes.findIndex((l) => l.numero_lote.toLowerCase() === numeroLote.toLowerCase());
    if (loteIdx !== -1) {
      lotes[loteIdx] = {
        ...lotes[loteIdx],
        estado: 'Vendido',
        updated_at: new Date().toISOString(),
      };
      writeLotes(proyectoId, lotes);
    }

    const expedientes = readExpedientes(proyectoId);
    const existingIdx = expedientes.findIndex((e) => e.numero_lote.toLowerCase() === numeroLote.toLowerCase());
    const nowIso = new Date().toISOString();

    let record: VentasExpedienteRecord;
    if (existingIdx !== -1) {
      record = {
        ...expedientes[existingIdx],
        comprador_nombre: compradorNombre || expedientes[existingIdx].comprador_nombre,
        comprador_rut: compradorRut || expedientes[existingIdx].comprador_rut,
        comprador_email: compradorEmail || expedientes[existingIdx].comprador_email,
        comprador_telefono: compradorTelefono || expedientes[existingIdx].comprador_telefono,
        precio_uf: precioUf > 0 ? precioUf : expedientes[existingIdx].precio_uf,
        modalidad_pago: modalidadPago,
        estado_global: estadoGlobal,
        updated_at: nowIso,
      };
      expedientes[existingIdx] = record;
    } else {
      const newId = expedientes.reduce((max, e) => Math.max(max, e.id), 0) + 1;
      record = {
        id: newId,
        proyecto_id: proyectoId,
        numero_lote: numeroLote,
        comprador_nombre: compradorNombre,
        comprador_rut: compradorRut,
        comprador_email: compradorEmail,
        comprador_telefono: compradorTelefono,
        precio_uf: precioUf,
        modalidad_pago: modalidadPago,
        estado_global: estadoGlobal,
        fase1_notaria: JSON.stringify([false, false, false]),
        fase2_cbr: JSON.stringify([false, false, false]),
        fase3_sii: JSON.stringify([false, false]),
        fase4_entrega: JSON.stringify([false, false]),
        created_at: nowIso,
        updated_at: nowIso,
      };
      expedientes.push(record);
    }

    writeExpedientes(proyectoId, expedientes);
    res.json({ ok: true, proyecto_id: proyectoId, expediente: record, expedientes });
  });

  app.patch('/api/admin/postventa/expedientes/:id/hitos', (req, res) => {
    const user = getBearerUser(req);
    if (!user) {
      res.status(401).json({ error: 'Sesión administrativa requerida.' });
      return;
    }
    const resolved = resolveExpressProyecto(req, { includeInactive: true });
    if (!resolved) {
      res.status(404).json({ error: 'Proyecto no encontrado.' });
      return;
    }
    const proyectoId = resolved.summary.id;
    const expId = Number(req.params.id);
    const body = (req.body || {}) as Record<string, unknown>;

    const expedientes = readExpedientes(proyectoId);
    const idx = expedientes.findIndex((e) => e.id === expId);
    if (idx === -1) {
      res.status(404).json({ error: 'Expediente no encontrado.' });
      return;
    }

    const cur = expedientes[idx];
    if (body.fase1_notaria !== undefined) cur.fase1_notaria = JSON.stringify(body.fase1_notaria);
    if (body.fase2_cbr !== undefined) cur.fase2_cbr = JSON.stringify(body.fase2_cbr);
    if (body.fase3_sii !== undefined) cur.fase3_sii = JSON.stringify(body.fase3_sii);
    if (body.fase4_entrega !== undefined) cur.fase4_entrega = JSON.stringify(body.fase4_entrega);
    if (body.estado_global !== undefined) {
      const eg = String(body.estado_global);
      if (['EN_NOTARIA', 'EN_CBR', 'INSCRITA_SII', 'ENTREGADA', 'ARCHIVADA', 'REPARADA'].includes(eg)) {
        cur.estado_global = eg as any;
      }
    }
    cur.updated_at = new Date().toISOString();
    expedientes[idx] = cur;
    writeExpedientes(proyectoId, expedientes);
    res.json({ ok: true, proyecto_id: proyectoId, expediente: cur });
  });

  app.post('/api/admin/postventa/expedientes/:id/documentos', (req, res) => {
    const user = getBearerUser(req);
    if (!user) {
      res.status(401).json({ error: 'Sesión administrativa requerida.' });
      return;
    }
    const resolved = resolveExpressProyecto(req, { includeInactive: true });
    if (!resolved) {
      res.status(404).json({ error: 'Proyecto no encontrado.' });
      return;
    }
    const proyectoId = resolved.summary.id;
    const expId = Number(req.params.id);
    const body = (req.body || {}) as Record<string, unknown>;

    const expedientes = readExpedientes(proyectoId);
    const exp = expedientes.find((e) => e.id === expId);
    if (!exp) {
      res.status(404).json({ error: 'Expediente no encontrado.' });
      return;
    }

    const tipoDoc = String(body.tipo_documento || '') as PostventaDocTipo;
    const validTipos: Record<PostventaDocTipo, string> = {
      escritura_fea: 'Escritura Pública con Firma Electrónica Avanzada',
      instrucciones_notariales: 'Instrucciones Notariales de Pago',
      caratula_cbr: 'Carátula de Ingreso Conservador de Bienes Raíces',
      inscripcion_vigencia_cbr: 'Inscripción de Dominio y Certificado de Vigencia CBR',
      certificado_gp: 'Certificado de Gravámenes y Prohibiciones',
      aviso_sii_f2890: 'Aviso de Transferencia SII / Formulario 2890',
      liberacion_fondos: 'Comprobante de Liberación de Fondos / Saldo Precio',
      acta_entrega: 'Acta de Entrega Conforme y Recepción en Terreno',
    };

    if (!validTipos[tipoDoc]) {
      res.status(400).json({ error: 'Tipo de documento de postventa no válido.' });
      return;
    }

    const rawName = String(body.filename || `${tipoDoc}.pdf`).replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120);
    const filename = rawName.toLowerCase().endsWith('.pdf') ? rawName : `${rawName}.pdf`;
    const base64Data = String(body.base64Data || '');
    if (!base64Data || base64Data.length > 15_000_000) {
      res.status(400).json({ error: 'Archivo PDF vacío o excede 10 MB.' });
      return;
    }

    const { uploadsPostventaDir } = getProjectPaths(proyectoId);
    const expUploadDir = path.join(uploadsPostventaDir, String(expId));
    if (!fs.existsSync(expUploadDir)) {
      fs.mkdirSync(expUploadDir, { recursive: true });
    }

    const safeFilename = `${tipoDoc}_${Date.now()}_${filename}`;
    const resolvedPath = path.resolve(expUploadDir, safeFilename);
    if (!resolvedPath.startsWith(expUploadDir + path.sep)) {
      res.status(400).json({ error: 'Ruta de archivo inválida.' });
      return;
    }

    fs.writeFileSync(resolvedPath, Buffer.from(base64Data, 'base64'));
    const archivoUrl = `/uploads/proyectos/${proyectoId}/postventa/${expId}/${safeFilename}`;
    const r2Key = `proyectos/${proyectoId}/postventa/${expId}/${safeFilename}`;

    const documentos = readVentasDocs(proyectoId);
    const newDocId = documentos.reduce((max, d) => Math.max(max, d.id), 0) + 1;
    const newDoc: VentasDocumentoRecord = {
      id: newDocId,
      proyecto_id: proyectoId,
      expediente_id: expId,
      tipo_documento: tipoDoc,
      titulo: validTipos[tipoDoc],
      archivo_url: archivoUrl,
      r2_key: r2Key,
      nombre_archivo: filename,
      subido_por: user.email,
      updated_at: new Date().toISOString(),
    };

    const nextDocs = [
      ...documentos.filter((d) => !(d.expediente_id === expId && d.tipo_documento === tipoDoc)),
      newDoc,
    ];
    writeVentasDocs(proyectoId, nextDocs);
    res.json({ ok: true, proyecto_id: proyectoId, documentos: nextDocs });
  });

  app.delete('/api/admin/postventa/expedientes/:id/documentos/:doc_id', (req, res) => {
    const user = getBearerUser(req);
    if (!user) {
      res.status(401).json({ error: 'Sesión administrativa requerida.' });
      return;
    }
    const resolved = resolveExpressProyecto(req, { includeInactive: true });
    if (!resolved) {
      res.status(404).json({ error: 'Proyecto no encontrado.' });
      return;
    }
    const proyectoId = resolved.summary.id;
    const expId = Number(req.params.id);
    const docId = Number(req.params.doc_id);

    const documentos = readVentasDocs(proyectoId);
    const filtered = documentos.filter((d) => !(d.expediente_id === expId && d.id === docId));
    writeVentasDocs(proyectoId, filtered);
    res.json({ ok: true, proyecto_id: proyectoId, documentos: filtered });
  });

  app.delete('/api/admin/postventa/expedientes/:id', (req, res) => {
    const user = getBearerUser(req);
    if (!user) {
      res.status(401).json({ error: 'Sesión administrativa requerida.' });
      return;
    }
    const resolved = resolveExpressProyecto(req, { includeInactive: true });
    if (!resolved) {
      res.status(404).json({ error: 'Proyecto no encontrado.' });
      return;
    }
    const proyectoId = resolved.summary.id;
    const expId = Number(req.params.id);

    const expedientes = readExpedientes(proyectoId);
    const filteredExp = expedientes.filter((e) => e.id !== expId);
    writeExpedientes(proyectoId, filteredExp);

    const documentos = readVentasDocs(proyectoId);
    const filteredDocs = documentos.filter((d) => d.expediente_id !== expId);
    writeVentasDocs(proyectoId, filteredDocs);

    res.json({ ok: true, proyecto_id: proyectoId, expedientes: filteredExp, documentos: filteredDocs });
  });

  // Endpoint principal compatible con Cloudflare Pages Functions (/api/proyecto)
  app.get('/api/proyecto', (req, res) => {
    try {
      const mediaKey = typeof req.query.media === 'string' ? req.query.media.trim() : '';
      if (mediaKey) {
        if (
          mediaKey.startsWith('/') ||
          mediaKey.includes('..') ||
          (!mediaKey.startsWith('proyectos/') && !mediaKey.startsWith('media/'))
        ) {
          res.status(404).json({ error: 'Recurso no disponible.' });
          return;
        }
        const mediaRoot = path.resolve(DATA_DIR, 'r2');
        const resolvedPath = path.resolve(mediaRoot, mediaKey);
        if (!resolvedPath.startsWith(mediaRoot + path.sep) || !fs.existsSync(resolvedPath)) {
          res.status(404).json({ error: 'Objeto no encontrado.' });
          return;
        }
        const stat = fs.statSync(resolvedPath);
        const totalSize = stat.size;
        const lowerKey = mediaKey.toLowerCase();
        const contentType = lowerKey.endsWith('.mp4')
          ? 'video/mp4'
          : lowerKey.endsWith('.webm')
          ? 'video/webm'
          : lowerKey.endsWith('.webp')
          ? 'image/webp'
          : lowerKey.endsWith('.jpg') || lowerKey.endsWith('.jpeg')
          ? 'image/jpeg'
          : lowerKey.endsWith('.pdf')
          ? 'application/pdf'
          : 'application/octet-stream';
        const isVideo = lowerKey.endsWith('.mp4') || lowerKey.endsWith('.webm');
        const isImage =
          lowerKey.endsWith('.webp') || lowerKey.endsWith('.jpg') || lowerKey.endsWith('.jpeg');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Content-Type', contentType);
        if (isImage) {
          res.setHeader('Cache-Control', 'public, max-age=86400');
          res.setHeader('Content-Length', String(totalSize));
        }

        if (isVideo) {
          res.setHeader('Accept-Ranges', 'bytes');
          res.setHeader('Cache-Control', 'public, max-age=86400');
          const rangeHeader = req.headers.range;
          if (rangeHeader) {
            const match = /^bytes=(\d*)-(\d*)$/i.exec(rangeHeader.trim());
            if (!match || (match[1] === '' && match[2] === '')) {
              res.status(416).setHeader('Content-Range', `bytes */${totalSize}`).end();
              return;
            }
            const start =
              match[1] === ''
                ? Math.max(0, totalSize - Number(match[2]))
                : Number(match[1]);
            const end =
              match[1] === ''
                ? totalSize - 1
                : match[2] === ''
                ? totalSize - 1
                : Math.min(Number(match[2]), totalSize - 1);
            if (
              !Number.isInteger(start) ||
              !Number.isInteger(end) ||
              start < 0 ||
              start >= totalSize ||
              end < start
            ) {
              res.status(416).setHeader('Content-Range', `bytes */${totalSize}`).end();
              return;
            }
            res.status(206);
            res.setHeader('Content-Range', `bytes ${start}-${end}/${totalSize}`);
            res.setHeader('Content-Length', String(end - start + 1));
            fs.createReadStream(resolvedPath, { start, end }).pipe(res);
            return;
          }
          res.setHeader('Content-Length', String(totalSize));
        }
        fs.createReadStream(resolvedPath).pipe(res);
        return;
      }

      res.setHeader('Cache-Control', 'no-store');
      const authUser = getBearerUser(req);
      const resolved = resolveExpressProyecto(req, { includeInactive: Boolean(authUser) });
      if (!resolved) {
        res.status(404).json({ error: 'Proyecto no encontrado.' });
        return;
      }

      const proyectoId = resolved.summary.id;
      const reqHost = extractExpressHost(req);
      let lotes = readLotes(proyectoId);
      if (req.query.auto_release === '1') {
        const cutoffMs = Date.now() - 72 * 60 * 60 * 1000;
        const nowIso = new Date().toISOString();
        let changed = false;
        lotes = lotes.map((l) => {
          if (l.estado === 'Reservado') {
            const ts = Date.parse(l.fecha_reserva || l.updated_at);
            if (Number.isFinite(ts) && ts < cutoffMs) {
              changed = true;
              return {
                ...l,
                estado: 'Disponible' as EstadoLote,
                fecha_reserva: null,
                updated_at: nowIso,
              };
            }
          }
          return l;
        });
        if (changed) writeLotes(proyectoId, lotes);
      }

      const activeProyectos = readProyectoSummaries({ onlyActive: true });
      const domainProyectos = resolved.matchedCustomDomain
        ? activeProyectos.filter(
            (p) => (p.dominio_personalizado || '').trim().toLowerCase() === reqHost
          )
        : activeProyectos;

      res.json({
        config: readConfig(proyectoId),
        proyecto_id: proyectoId,
        proyectos: domainProyectos,
        lotes,
        avances: readAvances(proyectoId),
        documentos_legales: readLegalDocs(proyectoId),
        geojson: readGeoJson(proyectoId),
        source: 'local-express',
      });
    } catch (error) {
      console.error('Error reading /api/proyecto:', error);
      res.status(500).json({ error: 'No se pudo cargar el proyecto.' });
    }
  });

  // Endpoints de Leads (/api/leads)
  app.get('/api/leads', (req, res) => {
    const user = getBearerUser(req);
    if (!user) {
      res.status(401).json({ error: 'Acceso autorizado requerido para consultar leads.' });
      return;
    }
    const resolved = resolveExpressProyecto(req, { includeInactive: true, strictExplicit: true });
    if (!resolved) {
      res.status(404).json({ error: 'Proyecto no encontrado.' });
      return;
    }
    res.json({ proyecto_id: resolved.summary.id, leads: readLeads(resolved.summary.id) });
  });

  app.post('/api/leads', (req, res) => {
    try {
      const resolved = resolveExpressProyecto(req, { includeInactive: true, strictExplicit: true });
      if (!resolved) {
        res.status(404).json({ error: 'Parcelación / proyecto no encontrado.' });
        return;
      }
      const proyectoId = resolved.summary.id;

      const body = req.body as Partial<ConsultaRecord> & { origen?: string };
      const nombre = String(body.nombre || '').trim();
      const email = String(body.email || '').trim();
      const telefono = String(body.telefono || '').trim();
      const numero_lote = String(body.numero_lote || 'General').trim() || 'General';
      const mensaje = String(body.mensaje || '').trim();
      const accion_origen =
        String(body.accion_origen || body.origen || 'WEB').trim().toUpperCase().slice(0, 40) ||
        'WEB';
      const vendedor_referido_email = String(body.vendedor_referido_email || '')
        .trim()
        .toLowerCase()
        .slice(0, 140);

      if (!nombre || nombre.length < 2) {
        res.status(400).json({ error: 'Por favor ingresa tu nombre completo.' });
        return;
      }
      if (!telefono || telefono.length < 7) {
        res.status(400).json({ error: 'Ingresa un número de teléfono o WhatsApp válido.' });
        return;
      }
      const noEmailActions = new Set(['WHATSAPP', 'COTIZACION_PDF', 'KIT_TECNICO']);
      if (!noEmailActions.has(accion_origen)) {
        if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          res.status(400).json({ error: 'Ingresa un correo electrónico válido.' });
          return;
        }
      } else if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        res.status(400).json({ error: 'Ingresa un correo electrónico válido.' });
        return;
      }

      const lead: ConsultaRecord = {
        id: `lead_${Date.now()}`,
        nombre: nombre.slice(0, 120),
        email: email.slice(0, 140),
        telefono: telefono.slice(0, 40),
        numero_lote: numero_lote.slice(0, 20),
        mensaje: mensaje.slice(0, 600),
        accion_origen,
        vendedor_referido_email,
        created_at: new Date().toISOString(),
      };

      const leads = readLeads(proyectoId);
      leads.unshift(lead);
      writeLeads(proyectoId, leads.slice(0, 200));

      res.status(201).json({ ok: true, proyecto_id: proyectoId, lead });
    } catch (error) {
      console.error('Error saving lead:', error);
      res.status(500).json({ error: 'Error al registrar tu solicitud.' });
    }
  });

  app.get('/api/indicadores', async (_req, res) => {
    const DEFAULT_UF = 39850;
    const DEFAULT_DOLAR = 965;
    const headers = {
      Accept: 'application/json',
      'User-Agent': 'Mozilla/5.0 (compatible; ParcelasAmuley/1.0)',
    };
    const isFresh = (fechaRaw?: string) => {
      if (!fechaRaw) return false;
      const ts = Date.parse(fechaRaw);
      if (!Number.isFinite(ts)) return false;
      const ageDays = (Date.now() - ts) / 86_400_000;
      return ageDays <= 4 && ageDays >= -2;
    };

    let uf: { valor: number; fecha: string; stale?: boolean } | null = null;
    let dolar: { valor: number; fecha: string; stale?: boolean } | null = null;
    const sources: string[] = [];

    try {
      const response = await fetch('https://mindicador.cl/api', { headers, cache: 'no-store' });
      if (response.ok) {
        const data = (await response.json()) as {
          uf?: { valor?: number; fecha?: string };
          dolar?: { valor?: number; fecha?: string };
        };
        const ufVal = Number(data?.uf?.valor);
        const ufFecha = data?.uf?.fecha ? String(data.uf.fecha) : '';
        if (Number.isFinite(ufVal) && ufVal > 100) {
          uf = { valor: ufVal, fecha: ufFecha || new Date().toISOString(), stale: !isFresh(ufFecha) };
          if (!uf.stale) sources.push('mindicador.cl');
        }
        const dolVal = Number(data?.dolar?.valor);
        const dolFecha = data?.dolar?.fecha ? String(data.dolar.fecha) : '';
        if (Number.isFinite(dolVal) && dolVal > 100) {
          dolar = {
            valor: dolVal,
            fecha: dolFecha || new Date().toISOString(),
            stale: !isFresh(dolFecha),
          };
          if (!dolar.stale && !sources.includes('mindicador.cl')) sources.push('mindicador.cl');
        }
      }
    } catch {
      // Continuar con respaldos
    }

    if (!uf || uf.stale || !dolar || dolar.stale) {
      try {
        const bRes = await fetch('https://api.boostr.cl/economy/indicators.json', {
          headers,
          cache: 'no-store',
        });
        if (bRes.ok) {
          const json = (await bRes.json()) as {
            data?: {
              uf?: { value?: number; valor?: number; date?: string; fecha?: string };
              dolar?: { value?: number; valor?: number; date?: string; fecha?: string };
            };
          };
          const root = json?.data ?? (json as Record<string, any>);
          const bUfVal = Number(root?.uf?.value ?? root?.uf?.valor);
          const bUfFecha = String(root?.uf?.date ?? root?.uf?.fecha ?? new Date().toISOString());
          if ((!uf || uf.stale) && Number.isFinite(bUfVal) && bUfVal > 100) {
            uf = { valor: bUfVal, fecha: bUfFecha };
            sources.push('boostr.cl');
          }
          const bDolVal = Number(root?.dolar?.value ?? root?.dolar?.valor);
          const bDolFecha = String(
            root?.dolar?.date ?? root?.dolar?.fecha ?? new Date().toISOString()
          );
          if ((!dolar || dolar.stale) && Number.isFinite(bDolVal) && bDolVal > 100) {
            dolar = { valor: bDolVal, fecha: bDolFecha };
            if (!sources.includes('boostr.cl')) sources.push('boostr.cl');
          }
        }
      } catch {
        // Continuar
      }
    }

    if (!dolar || dolar.stale) {
      try {
        const erRes = await fetch('https://open.er-api.com/v6/latest/USD', {
          headers,
          cache: 'no-store',
        });
        if (erRes.ok) {
          const erData = (await erRes.json()) as {
            rates?: { CLP?: number };
            time_last_update_utc?: string;
          };
          const clp = Number(erData?.rates?.CLP);
          if (Number.isFinite(clp) && clp > 100) {
            dolar = {
              valor: Math.round(clp * 100) / 100,
              fecha: erData.time_last_update_utc
                ? new Date(erData.time_last_update_utc).toISOString()
                : new Date().toISOString(),
            };
            sources.push('open.er-api.com');
          }
        }
      } catch {
        // Continuar
      }
    }

    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.json({
      ok: true,
      uf: uf ? { valor: uf.valor, fecha: uf.fecha } : { valor: DEFAULT_UF, fecha: new Date().toISOString() },
      dolar: dolar
        ? { valor: dolar.valor, fecha: dolar.fecha }
        : { valor: DEFAULT_DOLAR, fecha: new Date().toISOString() },
      cached: false,
      fallback: !uf || !dolar,
      fuente: sources.length > 0 ? sources.join(' + ') : 'respaldo-local',
    });
  });

  // Autenticación equipo (/api/admin/me)
  app.get('/api/admin/me', (req, res) => {
    const user = getBearerUser(req);
    const users = readUsers();
    const hasEnvPasscode = Boolean(
      process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim()
    );
    const needsSetup = users.length === 0 && !hasEnvPasscode;

    const publicUsers = user
      ? (() => {
          const list = users.map((u) => ({ email: u.email, nombre: u.nombre, rol: u.rol }));
          if (!list.some((u) => u.email.toLowerCase() === user.email.toLowerCase())) {
            list.unshift({ email: user.email, nombre: user.nombre, rol: user.rol });
          }
          return list;
        })()
      : [];

    res.json({
      authenticated: Boolean(user),
      needsSetup,
      user: user ? { email: user.email, nombre: user.nombre, rol: user.rol } : null,
      users: publicUsers,
    });
  });

  app.post('/api/admin/me', (req, res) => {
    const body = req.body as {
      action?: string;
      email?: string;
      nombre?: string;
      password?: string;
      rol?: string;
    };
    const action = String(body.action || 'login');

    if (action === 'logout') {
      res.json({ authenticated: false, user: null });
      return;
    }

    const users = readUsers();

    if (action === 'create_user') {
      const activeUser = getBearerUser(req);
      if (!activeUser) {
        res.status(401).json({ error: 'Sesión administrativa requerida.' });
        return;
      }
      const email = String(body.email || '').trim().toLowerCase();
      const nombre = String(body.nombre || '').trim();
      const password = String(body.password || '');
      const rol = body.rol === 'admin' ? 'admin' : 'vendedor';

      if (!nombre || nombre.length < 2) {
        res.status(400).json({ error: 'Ingresa el nombre del vendedor.' });
        return;
      }
      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        res.status(400).json({ error: 'Ingresa un correo electrónico válido.' });
        return;
      }
      if (password.length < 6) {
        res.status(400).json({ error: 'La contraseña debe tener al menos 6 caracteres.' });
        return;
      }
      if (users.some((u) => u.email.toLowerCase() === email)) {
        res.status(409).json({ error: 'Ya existe un usuario con ese correo.' });
        return;
      }

      const newUser: StoredUser = {
        email: email.slice(0, 140),
        nombre: nombre.slice(0, 100),
        rol,
        password_hash: hashPasswordNode(password),
        created_at: new Date().toISOString(),
      };
      users.push(newUser);
      writeUsers(users);

      res.status(201).json({
        ok: true,
        users: users.map((u) => ({ email: u.email, nombre: u.nombre, rol: u.rol })),
      });
      return;
    }

    const envPasscode = process.env.ADMIN_PASSCODE ? process.env.ADMIN_PASSCODE.trim() : '';

    if (action === 'setup') {
      if (users.length > 0 || envPasscode) {
        res.status(403).json({ error: 'La cuenta administrativa ya fue configurada.' });
        return;
      }
      const email = String(body.email || '').trim().toLowerCase();
      const nombre = String(body.nombre || 'Administrador').trim();
      const password = String(body.password || '');

      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        res.status(400).json({ error: 'Ingresa un correo válido para el administrador.' });
        return;
      }
      if (password.length < 8) {
        res.status(400).json({ error: 'La contraseña debe tener al menos 8 caracteres.' });
        return;
      }

      const newUser: StoredUser = {
        email: email.slice(0, 140),
        nombre: nombre.slice(0, 100),
        rol: 'admin',
        password_hash: hashPasswordNode(password),
        created_at: new Date().toISOString(),
      };
      users.push(newUser);
      writeUsers(users);

      const userPayload = { email: newUser.email, nombre: newUser.nombre, rol: newUser.rol };
      const token = signTokenNode(userPayload);
      res.status(201).json({ authenticated: true, token, user: userPayload });
      return;
    }

    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');

    if (!password) {
      res.status(400).json({ error: 'Ingresa tus credenciales.' });
      return;
    }

    if (envPasscode && password.length === envPasscode.length) {
      const match = crypto.timingSafeEqual(
        Buffer.from(password, 'utf-8'),
        Buffer.from(envPasscode, 'utf-8')
      );
      if (match) {
        const userPayload = {
          email: email || 'equipo@amuley.cl',
          nombre: 'Equipo Amuley',
          rol: 'admin',
        };
        res.json({ authenticated: true, token: signTokenNode(userPayload), user: userPayload });
        return;
      }
    }

    const found = users.find((u) => u.email.toLowerCase() === email);
    if (!found || !verifyPasswordNode(password, found.password_hash)) {
      res.status(401).json({ error: 'Correo o contraseña incorrectos.' });
      return;
    }

    const userPayload = { email: found.email, nombre: found.nombre, rol: found.rol };
    res.json({ authenticated: true, token: signTokenNode(userPayload), user: userPayload });
  });

  // Actualización administrativa unificada (/api/admin/actualizar)
  app.post('/api/admin/actualizar', async (req, res) => {
    const user = getBearerUser(req);
    if (!user) {
      res.status(401).json({ error: 'Sesión administrativa requerida.' });
      return;
    }

    const rawCt = String(req.headers['content-type'] || '').toLowerCase();
    let body: Record<string, unknown> = {};
    let uploadedVideoFile: File | null = null;
    if (rawCt.includes('multipart/form-data') && Buffer.isBuffer(req.body)) {
      try {
        const fd = await new Response(new Uint8Array(req.body), {
          headers: { 'content-type': String(req.headers['content-type']) },
        }).formData();
        body = {
          tipo: typeof fd.get('tipo') === 'string' ? fd.get('tipo') : 'hero_upload_video',
          ...(typeof fd.get('proyecto_id') === 'string' ? { proyecto_id: fd.get('proyecto_id') } : {}),
          ...(typeof fd.get('proyecto') === 'string' ? { proyecto: fd.get('proyecto') } : {}),
        };
        const candidate = fd.get('file') || fd.get('video');
        if (candidate && typeof candidate === 'object' && 'arrayBuffer' in candidate) {
          uploadedVideoFile = candidate as File;
        }
      } catch {
        res.status(400).json({ error: 'Formulario multipart inválido.' });
        return;
      }
      if (body.proyecto_id && !req.query.proyecto_id) {
        req.query.proyecto_id = String(body.proyecto_id);
      }
    } else if (req.body && typeof req.body === 'object') {
      body = req.body as Record<string, unknown>;
    }

    const resolved = resolveExpressProyecto(req, { includeInactive: true, strictExplicit: true });
    if (!resolved) {
      res.status(404).json({ error: 'Parcelación / proyecto no encontrado.' });
      return;
    }
    const proyectoId = resolved.summary.id;
    const projectPaths = getProjectPaths(proyectoId);

    try {
      const tipo = String(body.tipo || 'lote');

      if (tipo === 'hero_upload_video') {
        const MAX_VIDEO_BYTES = 15 * 1024 * 1024;
        let bytes: Uint8Array;
        if (uploadedVideoFile) {
          const ft = String(uploadedVideoFile.type || '').toLowerCase();
          const fn = String(uploadedVideoFile.name || '').toLowerCase();
          if (ft && ft !== 'video/mp4' && ft !== 'application/octet-stream') {
            res.status(400).json({ error: 'Formato de video no soportado. Sube un archivo .mp4 (H.264).' });
            return;
          }
          if (fn && !fn.endsWith('.mp4')) {
            res.status(400).json({ error: 'El video de portada debe tener extensión .mp4 (H.264).' });
            return;
          }
          if (uploadedVideoFile.size > MAX_VIDEO_BYTES) {
            res.status(413).json({ error: 'El video supera el tamaño máximo permitido de 15 MB.' });
            return;
          }
          bytes = new Uint8Array(await uploadedVideoFile.arrayBuffer());
        } else {
          const b64 = String(body.base64Data || '').trim();
          if (!b64) {
            res.status(400).json({ error: 'Debes seleccionar un archivo .mp4 válido.' });
            return;
          }
          bytes = new Uint8Array(Buffer.from(b64, 'base64'));
        }
        if (bytes.byteLength === 0) {
          res.status(400).json({ error: 'El archivo de video está vacío.' });
          return;
        }
        if (bytes.byteLength > MAX_VIDEO_BYTES) {
          res.status(413).json({ error: 'El video supera el tamaño máximo permitido de 15 MB.' });
          return;
        }
        if (
          bytes.byteLength < 12 ||
          bytes[4] !== 0x66 ||
          bytes[5] !== 0x74 ||
          bytes[6] !== 0x79 ||
          bytes[7] !== 0x70
        ) {
          res.status(400).json({
            error: 'El archivo no parece ser un video MP4 válido (se requiere MP4 H.264).',
          });
          return;
        }

        const r2Key = `proyectos/${proyectoId}/hero_video_${Date.now()}.mp4`;
        const mediaRoot = path.resolve(DATA_DIR, 'r2');
        const targetPath = path.resolve(mediaRoot, r2Key);
        if (!targetPath.startsWith(mediaRoot + path.sep)) {
          res.status(400).json({ error: 'Ruta de destino inválida.' });
          return;
        }
        fs.mkdirSync(path.dirname(targetPath), { recursive: true });
        fs.writeFileSync(targetPath, bytes);

        const currentCfg = readConfig(proyectoId);
        if (currentCfg.hero_video_url) {
          try {
            const parsed = new URL(currentCfg.hero_video_url, 'http://localhost');
            const prevKey = parsed.searchParams.get('media');
            if (prevKey && prevKey.startsWith(`proyectos/${proyectoId}/hero_video_`) && !prevKey.includes('..')) {
              const prevPath = path.resolve(mediaRoot, prevKey);
              if (prevPath.startsWith(mediaRoot + path.sep) && prevPath !== targetPath && fs.existsSync(prevPath)) {
                fs.unlinkSync(prevPath);
              }
            }
          } catch {
            // ignorar
          }
        }

        const heroVideoUrl = `/api/proyecto?media=${encodeURIComponent(r2Key)}`;
        const nextCfg: ProjectConfig = { ...currentCfg, hero_video_url: heroVideoUrl };
        writeConfig(proyectoId, nextCfg);
        res.json({
          ok: true,
          proyecto_id: proyectoId,
          r2_key: r2Key,
          hero_video_url: heroVideoUrl,
          size: bytes.byteLength,
          config: nextCfg,
        });
        return;
      }

      if (tipo === 'tour360_upload_media') {
        const MAX_IMG_BYTES = 15 * 1024 * 1024;
        let imgBytes: Uint8Array;
        let rawName = 'panorama_360.webp';

        if (uploadedVideoFile) {
          rawName = String(uploadedVideoFile.name || 'panorama_360.webp');
          const ft = String(uploadedVideoFile.type || '').toLowerCase();
          if (
            ft &&
            ft !== 'image/webp' &&
            ft !== 'image/jpeg' &&
            ft !== 'image/jpg' &&
            ft !== 'application/octet-stream'
          ) {
            res.status(400).json({ error: 'Formato no permitido. Sube una imagen .webp o .jpg.' });
            return;
          }
          if (uploadedVideoFile.size > MAX_IMG_BYTES) {
            res.status(413).json({ error: 'La imagen supera el máximo de 15 MB.' });
            return;
          }
          imgBytes = new Uint8Array(await uploadedVideoFile.arrayBuffer());
        } else {
          rawName = String(body.filename || 'panorama_360.webp');
          const b64 = String(body.base64Data || '').trim();
          const ft = String(body.contentType || 'image/webp').toLowerCase();
          if (ft !== 'image/webp' && ft !== 'image/jpeg' && ft !== 'image/jpg') {
            res.status(400).json({ error: 'Formato no permitido. Sube una imagen .webp o .jpg.' });
            return;
          }
          if (!b64) {
            res.status(400).json({ error: 'Debes seleccionar una fotografía 360° válida.' });
            return;
          }
          imgBytes = new Uint8Array(Buffer.from(b64, 'base64'));
        }

        if (imgBytes.byteLength === 0 || imgBytes.byteLength > MAX_IMG_BYTES) {
          res.status(imgBytes.byteLength === 0 ? 400 : 413).json({
            error: imgBytes.byteLength === 0 ? 'Archivo vacío.' : 'La imagen supera el máximo de 15 MB.',
          });
          return;
        }

        const isJpeg =
          imgBytes.byteLength >= 3 &&
          imgBytes[0] === 0xff &&
          imgBytes[1] === 0xd8 &&
          imgBytes[2] === 0xff;
        const isWebp =
          imgBytes.byteLength >= 12 &&
          imgBytes[0] === 0x52 &&
          imgBytes[1] === 0x49 &&
          imgBytes[2] === 0x46 &&
          imgBytes[3] === 0x46 &&
          imgBytes[8] === 0x57 &&
          imgBytes[9] === 0x45 &&
          imgBytes[10] === 0x42 &&
          imgBytes[11] === 0x50;

        if (!isJpeg && !isWebp) {
          res.status(400).json({ error: 'El archivo no es una imagen JPEG o WebP válida.' });
          return;
        }

        const ext = isWebp ? 'webp' : 'jpg';
        const ct = isWebp ? 'image/webp' : 'image/jpeg';
        const safeBase =
          (rawName.split(/[\\/]/).pop() || 'panorama_360')
            .replace(/\.[^.]+$/, '')
            .replace(/[^a-zA-Z0-9_-]+/g, '_')
            .replace(/^_+|_+$/g, '')
            .slice(0, 72) || 'panorama_360';
        const r2Key = `proyectos/${proyectoId}/tour360/${Date.now()}_${safeBase}.${ext}`;
        const mediaRoot = path.resolve(DATA_DIR, 'r2');
        const targetPath = path.resolve(mediaRoot, r2Key);
        if (!targetPath.startsWith(mediaRoot + path.sep)) {
          res.status(400).json({ error: 'Ruta de destino inválida.' });
          return;
        }
        fs.mkdirSync(path.dirname(targetPath), { recursive: true });
        fs.writeFileSync(targetPath, imgBytes);

        res.json({
          ok: true,
          proyecto_id: proyectoId,
          r2_key: r2Key,
          url: `/api/proyecto?media=${encodeURIComponent(r2Key)}`,
          content_type: ct,
          size: imgBytes.byteLength,
        });
        return;
      }

      if (tipo === 'lote') {
        const numeroLote = String(body.numero_lote || '').trim();
        const lotes = readLotes(proyectoId);
        const idx = lotes.findIndex((l) => l.numero_lote === numeroLote);
        if (idx === -1) {
          res.status(404).json({ error: `Parcela #${numeroLote} no encontrada.` });
          return;
        }

        const current = lotes[idx];
        const nextEstado =
          body.estado !== undefined ? (String(body.estado) as EstadoLote) : current.estado;
        if (!VALID_ESTADOS.includes(nextEstado)) {
          res.status(400).json({ error: 'Estado inválido.' });
          return;
        }

        const nextPrecioModoMaster =
          body.precio_modo_master === 'clp' || body.precio_modo_master === 'uf'
            ? body.precio_modo_master
            : current.precio_modo_master || 'uf';

        const nextPrecioClp =
          body.precio_clp !== undefined ? Number(body.precio_clp) : current.precio_clp;
        const nextPrecioUf =
          body.precio_uf !== undefined ? Number(body.precio_uf) : current.precio_uf;
        const nextSuperficie =
          body.superficie_m2 !== undefined
            ? parseSurfaceDecimal(body.superficie_m2)
            : parseSurfaceDecimal(current.superficie_m2);
        const nextServidumbre =
          body.superficie_servidumbre_m2 !== undefined
            ? parseSurfaceDecimal(body.superficie_servidumbre_m2)
            : parseSurfaceDecimal(current.superficie_servidumbre_m2 ?? 0);
        const nextUtil =
          body.superficie_util_m2 !== undefined
            ? parseSurfaceDecimal(body.superficie_util_m2)
            : Math.max(0, round2(nextSuperficie - nextServidumbre));
        const nextCotaMin =
          body.cota_min_m !== undefined ? Number(body.cota_min_m) : current.cota_min_m;
        const nextCotaMax =
          body.cota_max_m !== undefined ? Number(body.cota_max_m) : current.cota_max_m;
        const nextPendiente =
          body.pendiente_pct !== undefined ? Number(body.pendiente_pct) : current.pendiente_pct;

        if (
          !Number.isFinite(nextPrecioClp) ||
          nextPrecioClp < 0 ||
          !Number.isFinite(nextPrecioUf) ||
          nextPrecioUf < 0 ||
          !Number.isFinite(nextSuperficie) ||
          nextSuperficie <= 0 ||
          !Number.isFinite(nextServidumbre) ||
          nextServidumbre < 0 ||
          !Number.isFinite(nextUtil) ||
          nextUtil < 0
        ) {
          res.status(400).json({ error: 'Valores numéricos inválidos.' });
          return;
        }

        const nowIso = new Date().toISOString();
        let nextFechaReserva: string | null = null;
        if (nextEstado === 'Reservado') {
          if (typeof body.fecha_reserva === 'string' && body.fecha_reserva.trim()) {
            nextFechaReserva = body.fecha_reserva.trim();
          } else if (current.estado !== 'Reservado') {
            nextFechaReserva = nowIso;
          } else {
            nextFechaReserva = current.fecha_reserva || nowIso;
          }
        }

        const updated: LoteRecord = {
          ...current,
          rol_sii:
            typeof body.rol_sii === 'string' && body.rol_sii.trim()
              ? body.rol_sii.trim().slice(0, 40)
              : current.rol_sii,
          estado: nextEstado,
          precio_clp: Math.round(nextPrecioClp),
          precio_uf: Math.round(nextPrecioUf * 100) / 100,
          precio_modo_master: nextPrecioModoMaster,
          superficie_m2: round2(nextSuperficie),
          superficie_servidumbre_m2: Math.max(0, round2(nextServidumbre)),
          superficie_util_m2: Math.max(0, round2(nextUtil)),
          cota_min_m: Math.round(nextCotaMin),
          cota_max_m: Math.round(nextCotaMax),
          pendiente_pct: Math.round(nextPendiente * 10) / 10,
          orientacion:
            typeof body.orientacion === 'string' && body.orientacion.trim()
              ? body.orientacion.trim().slice(0, 120)
              : current.orientacion,
          topografia:
            typeof body.topografia === 'string' && body.topografia.trim()
              ? body.topografia.trim().slice(0, 120)
              : current.topografia,
          vista_360_url:
            typeof body.vista_360_url === 'string'
              ? body.vista_360_url.trim().slice(0, 400)
              : Array.isArray(body.vista_360_fotos)
                ? String((body.vista_360_fotos[0] as { url_360?: string } | undefined)?.url_360 || '')
                    .trim()
                    .slice(0, 400)
                : current.vista_360_url,
          vista_360_fotos: Array.isArray(body.vista_360_fotos)
            ? body.vista_360_fotos
                .filter(
                  (f): f is { id?: string; titulo?: string; url_360?: string; north_offset?: number; created_at?: string } =>
                    Boolean(f) &&
                    typeof f === 'object' &&
                    typeof (f as { url_360?: unknown }).url_360 === 'string'
                )
                .map((f, i) => ({
                  id: String(f.id || `lote360_${Date.now()}_${i}`).slice(0, 80),
                  titulo: String(f.titulo || `Vista 360° #${i + 1}`).slice(0, 120),
                  url_360: String(f.url_360).trim().slice(0, 400),
                  north_offset: Number.isFinite(Number(f.north_offset))
                    ? ((Number(f.north_offset) % 360) + 360) % 360
                    : 0,
                  created_at: f.created_at ? String(f.created_at).slice(0, 40) : nowIso,
                }))
                .filter(
                  (f) =>
                    (f.url_360.startsWith('/') && !f.url_360.startsWith('//')) ||
                    /^https?:\/\//i.test(f.url_360)
                )
            : current.vista_360_fotos,
          notas:
            typeof body.notas === 'string' ? body.notas.trim().slice(0, 500) : current.notas,
          fecha_reserva: nextFechaReserva,
          updated_at: nowIso,
        };

        lotes[idx] = updated;
        writeLotes(proyectoId, lotes);
        res.json({ ok: true, proyecto_id: proyectoId, lote: updated });
        return;
      }

      if (tipo === 'lotes_batch') {
        const updates = Array.isArray(body.updates)
          ? (body.updates as Array<{ numero_lote: string; patch: Partial<LoteRecord> }>)
          : [];
        if (updates.length === 0) {
          res.status(400).json({ error: 'Lista de actualizaciones vacía.' });
          return;
        }
        const lotes = readLotes(proyectoId);
        const now = new Date().toISOString();
        let updatedCount = 0;

        for (const item of updates) {
          const num = String(item.numero_lote || '').trim();
          const idx = lotes.findIndex(
            (l) => l.numero_lote.toLowerCase() === num.toLowerCase()
          );
          if (idx === -1) continue;

          const cur = lotes[idx];
          const patch = item.patch || {};
          const next = { ...cur };
          let touched = false;

          if (patch.rol_sii !== undefined && String(patch.rol_sii).trim()) {
            next.rol_sii = String(patch.rol_sii).trim().slice(0, 40);
            touched = true;
          }

          if (patch.superficie_m2 !== undefined) {
            const val = parseSurfaceDecimal(patch.superficie_m2);
            if (!Number.isFinite(val) || val <= 0) {
              res.status(400).json({
                error: `Superficie total inválida para Parcela #${cur.numero_lote}.`,
              });
              return;
            }
            next.superficie_m2 = round2(val);
            touched = true;
          }

          if (patch.superficie_util_m2 !== undefined) {
            const val = parseSurfaceDecimal(patch.superficie_util_m2);
            if (!Number.isFinite(val) || val < 0) {
              res.status(400).json({
                error: `Superficie útil inválida para Parcela #${cur.numero_lote}.`,
              });
              return;
            }
            next.superficie_util_m2 = Math.max(0, round2(val));
            touched = true;
          }

          if (patch.superficie_servidumbre_m2 !== undefined) {
            const val = parseSurfaceDecimal(patch.superficie_servidumbre_m2);
            if (!Number.isFinite(val) || val < 0) {
              res.status(400).json({
                error: `Superficie de servidumbre inválida para Parcela #${cur.numero_lote}.`,
              });
              return;
            }
            next.superficie_servidumbre_m2 = Math.max(0, round2(val));
            touched = true;
          }

          if (patch.precio_clp !== undefined) {
            const val = Number(patch.precio_clp);
            if (!Number.isFinite(val) || val < 0) {
              res.status(400).json({
                error: `Precio CLP inválido para Parcela #${cur.numero_lote}.`,
              });
              return;
            }
            next.precio_clp = Math.round(val);
            touched = true;
          }

          if (patch.precio_uf !== undefined) {
            const val = Number(patch.precio_uf);
            if (!Number.isFinite(val) || val < 0) {
              res.status(400).json({
                error: `Precio UF inválido para Parcela #${cur.numero_lote}.`,
              });
              return;
            }
            next.precio_uf = round2(val);
            touched = true;
          }

          if (patch.precio_modo_master === 'uf' || patch.precio_modo_master === 'clp') {
            next.precio_modo_master = patch.precio_modo_master;
            touched = true;
          }

          if (patch.cota_min_m !== undefined) {
            const val = Number(patch.cota_min_m);
            if (!Number.isFinite(val)) {
              res.status(400).json({
                error: `Cota mínima inválida para Parcela #${cur.numero_lote}.`,
              });
              return;
            }
            next.cota_min_m = Math.round(val);
            touched = true;
          }

          if (patch.cota_max_m !== undefined) {
            const val = Number(patch.cota_max_m);
            if (!Number.isFinite(val)) {
              res.status(400).json({
                error: `Cota máxima inválida para Parcela #${cur.numero_lote}.`,
              });
              return;
            }
            next.cota_max_m = Math.round(val);
            touched = true;
          }

          if (patch.pendiente_pct !== undefined) {
            const val = Number(patch.pendiente_pct);
            if (!Number.isFinite(val) || val < 0) {
              res.status(400).json({
                error: `Pendiente inválida para Parcela #${cur.numero_lote}.`,
              });
              return;
            }
            next.pendiente_pct = Math.round(val * 10) / 10;
            touched = true;
          }

          if (patch.topografia !== undefined) {
            const nextTopo = String(patch.topografia).trim().slice(0, 120);
            if (nextTopo) {
              next.topografia = nextTopo;
              touched = true;
            }
          }

          if (patch.orientacion !== undefined) {
            const nextOrient = String(patch.orientacion).trim().slice(0, 120);
            if (nextOrient) {
              next.orientacion = nextOrient;
              touched = true;
            }
          }

          if (touched) {
            next.updated_at = now;
            lotes[idx] = next;
            updatedCount += 1;
          }
        }

        const sorted = lotes.sort((a, b) =>
          a.numero_lote.localeCompare(b.numero_lote, 'es', { numeric: true })
        );
        writeLotes(proyectoId, sorted);
        res.json({ ok: true, proyecto_id: proyectoId, updatedCount, lotes: sorted });
        return;
      }

      if (tipo === 'proyecto') {
        const current = readConfig(proyectoId);
        const heroUrlCandidate =
          typeof body.hero_image_url === 'string'
            ? body.hero_image_url.trim().slice(0, 400) || DEFAULT_CONFIG.hero_image_url!
            : current.hero_image_url || DEFAULT_CONFIG.hero_image_url!;
        if (
          heroUrlCandidate &&
          !heroUrlCandidate.startsWith('/') &&
          !heroUrlCandidate.startsWith('https://') &&
          !heroUrlCandidate.startsWith('http://')
        ) {
          res.status(400).json({ error: 'URL de fotografía de portada inválida.' });
          return;
        }

        const heroVideoCandidate =
          typeof body.hero_video_url === 'string'
            ? body.hero_video_url.trim().slice(0, 400)
            : String(current.hero_video_url || '').trim();
        if (
          heroVideoCandidate &&
          !(heroVideoCandidate.startsWith('/') && !heroVideoCandidate.startsWith('//')) &&
          !heroVideoCandidate.startsWith('https://') &&
          !heroVideoCandidate.startsWith('http://')
        ) {
          res.status(400).json({ error: 'URL de video de portada inválida.' });
          return;
        }

        const conectUrlCandidate =
          typeof body.conectividad_image_url === 'string'
            ? body.conectividad_image_url.trim().slice(0, 400) || DEFAULT_CONECTIVIDAD_IMAGE
            : current.conectividad_image_url || DEFAULT_CONECTIVIDAD_IMAGE;
        if (
          conectUrlCandidate &&
          !conectUrlCandidate.startsWith('/') &&
          !conectUrlCandidate.startsWith('https://') &&
          !conectUrlCandidate.startsWith('http://')
        ) {
          res.status(400).json({ error: 'URL de fotografía de conectividad inválida.' });
          return;
        }

        let dominioPersonalizado = current.dominio_personalizado || '';
        if (body.dominio_personalizado !== undefined) {
          const rawDom = String(body.dominio_personalizado || '').trim();
          if (!rawDom) {
            dominioPersonalizado = '';
          } else {
            const cleanDom = normalizeDomainHost(rawDom);
            if (!cleanDom) {
              res.status(400).json({ error: 'Dominio personalizado inválido.' });
              return;
            }
            const dup = readProyectoSummaries().find(
              (p) =>
                p.id !== proyectoId &&
                (p.dominio_personalizado || '').trim().toLowerCase() === cleanDom
            );
            if (dup) {
              res.status(409).json({
                error: `El dominio "${cleanDom}" ya está asignado a otro proyecto.`,
              });
              return;
            }
            dominioPersonalizado = cleanDom;
          }
        }

        const updated: ProjectConfig = {
          ...current,
          id: proyectoId,
          slug: current.slug || resolved.summary.slug,
          dominio_personalizado: dominioPersonalizado,
          comuna:
            typeof body.comuna === 'string' && body.comuna.trim()
              ? body.comuna.trim().slice(0, 80)
              : current.comuna || 'Pichilemu',
          region:
            typeof body.region === 'string' && body.region.trim()
              ? body.region.trim().slice(0, 80)
              : current.region || "O'Higgins",
          sector:
            typeof body.sector === 'string' && body.sector.trim()
              ? body.sector.trim().slice(0, 80)
              : current.sector || 'Alto Ramírez',
          activo: typeof body.activo === 'boolean' ? body.activo : current.activo !== false,
          brand_name:
            typeof body.brand_name === 'string' && body.brand_name.trim()
              ? body.brand_name.trim().slice(0, 80)
              : current.brand_name,
          brand_subtitle:
            typeof body.brand_subtitle === 'string' && body.brand_subtitle.trim()
              ? body.brand_subtitle.trim().slice(0, 120)
              : current.brand_subtitle,
          brand_color:
            typeof body.brand_color === 'string' && /^#[0-9A-Fa-f]{6}$/.test(body.brand_color)
              ? body.brand_color
              : current.brand_color,
          whatsapp_number:
            typeof body.whatsapp_number === 'string' && body.whatsapp_number.trim()
              ? body.whatsapp_number.replace(/[^\d]/g, '').slice(0, 18) ||
                current.whatsapp_number
              : current.whatsapp_number,
          project_desc:
            typeof body.project_desc === 'string' && body.project_desc.trim()
              ? body.project_desc.trim().slice(0, 400)
              : current.project_desc,
          project_legal:
            typeof body.project_legal === 'string' && body.project_legal.trim()
              ? body.project_legal.trim().slice(0, 200)
              : current.project_legal,
          marquee_text:
            typeof body.marquee_text === 'string'
              ? body.marquee_text.trim().slice(0, 240) || DEFAULT_CONFIG.marquee_text
              : current.marquee_text || DEFAULT_CONFIG.marquee_text,
          hero_image_url: heroUrlCandidate,
          hero_video_url: heroVideoCandidate,
          conectividad_image_url: conectUrlCandidate,
          cost_escritura:
            body.cost_escritura !== undefined && Number.isFinite(Number(body.cost_escritura))
              ? Math.max(0, Math.round(Number(body.cost_escritura)))
              : current.cost_escritura,
          cost_agua:
            body.cost_agua !== undefined && Number.isFinite(Number(body.cost_agua))
              ? Math.max(0, Math.round(Number(body.cost_agua)))
              : current.cost_agua,
          cost_fosa:
            body.cost_fosa !== undefined && Number.isFinite(Number(body.cost_fosa))
              ? Math.max(0, Math.round(Number(body.cost_fosa)))
              : current.cost_fosa,
          cost_cerco:
            body.cost_cerco !== undefined && Number.isFinite(Number(body.cost_cerco))
              ? Math.max(0, Math.round(Number(body.cost_cerco)))
              : current.cost_cerco,
          pozo_profundidad_base_m:
            body.pozo_profundidad_base_m !== undefined &&
            Number.isFinite(Number(body.pozo_profundidad_base_m))
              ? Math.max(1, round2(Number(body.pozo_profundidad_base_m)))
              : current.pozo_profundidad_base_m ?? 25,
          pozo_factor_gradiente:
            body.pozo_factor_gradiente !== undefined &&
            Number.isFinite(Number(body.pozo_factor_gradiente))
              ? Math.max(0, round2(Number(body.pozo_factor_gradiente)))
              : current.pozo_factor_gradiente ?? 0.75,
          pozo_costo_metro_clp:
            body.pozo_costo_metro_clp !== undefined &&
            Number.isFinite(Number(body.pozo_costo_metro_clp))
              ? Math.max(0, Math.round(Number(body.pozo_costo_metro_clp)))
              : current.pozo_costo_metro_clp ?? 120000,
          cierre_costo_metro_clp:
            body.cierre_costo_metro_clp !== undefined &&
            Number.isFinite(Number(body.cierre_costo_metro_clp))
              ? Math.max(0, Math.round(Number(body.cierre_costo_metro_clp)))
              : current.cierre_costo_metro_clp ?? 12000,
          puntos_interes: Array.isArray(body.puntos_interes)
            ? (body.puntos_interes as Array<Record<string, unknown>>)
                .slice(0, 12)
                .map((item, idx) => ({
                  id: String(item?.id || `poi_${idx + 1}`).slice(0, 40),
                  nombre: String(item?.nombre || '').trim().slice(0, 120),
                  distancia_km: Number.isFinite(Number(item?.distancia_km))
                    ? Math.max(0, round2(Number(item.distancia_km)))
                    : 0,
                  tiempo_min: Number.isFinite(Number(item?.tiempo_min))
                    ? Math.max(0, Math.round(Number(item.tiempo_min)))
                    : 0,
                  descripcion: String(item?.descripcion || '').trim().slice(0, 220),
                }))
                .filter((item) => item.nombre.length > 0)
            : current.puntos_interes ?? DEFAULT_PUNTOS_INTERES,
          compra_tranquilidad:
            body.compra_tranquilidad && typeof body.compra_tranquilidad === 'object'
              ? (body.compra_tranquilidad as CompraTranquilidadConfig)
              : current.compra_tranquilidad ?? DEFAULT_COMPRA_TRANQUILIDAD,
          contenido_web:
            body.contenido_web && typeof body.contenido_web === 'object'
              ? (body.contenido_web as WebContentConfig)
              : current.contenido_web,
          videos_promocionales: Array.isArray(body.videos_promocionales)
            ? (body.videos_promocionales as ProjectConfig['videos_promocionales'])
            : current.videos_promocionales ?? [],
        };
        writeConfig(proyectoId, updated);
        res.json({ ok: true, proyecto_id: proyectoId, config: updated });
        return;
      }

      if (tipo === 'geojson') {
        const payload = body.geojson as Partial<ParcelaFeatureCollection> | undefined;
        if (
          !payload ||
          payload.type !== 'FeatureCollection' ||
          !Array.isArray(payload.features) ||
          payload.features.length === 0
        ) {
          res.status(400).json({
            error: 'El archivo debe ser un GeoJSON FeatureCollection válido.',
          });
          return;
        }

        const syncSuperficie = body.sync_superficie === true;
        const pruneMissing = body.prune_missing === true;
        const lotes = readLotes(proyectoId);
        const lotesByNum = new Map<string, LoteRecord>(lotes.map((l) => [l.numero_lote, l]));
        const now = new Date().toISOString();

        interface GroupedGeoLot {
          numeroLote: string;
          baseProps: Record<string, unknown>;
          polygons: number[][][][];
          superficieSum: number;
          hasValidSuperficie: boolean;
          servidumbreSum: number;
          hasExplicitServidumbre: boolean;
        }

        const groupedByLot = new Map<string, GroupedGeoLot>();
        for (let i = 0; i < payload.features.length; i++) {
          const feat = payload.features[i];
          if (
            !feat ||
            feat.type !== 'Feature' ||
            !feat.geometry ||
            (feat.geometry.type !== 'Polygon' && feat.geometry.type !== 'MultiPolygon')
          ) {
            continue;
          }
          const props = feat.properties || {};
          const rawNumber =
            props.numero_lote ??
            props.Name ??
            props.name ??
            props.lote ??
            String(groupedByLot.size + 1);
          const numeroLote = normalizeNumeroLote(rawNumber) || String(i + 1);
          const lotKey = numeroLote.toLowerCase();

          const polyParts: number[][][][] =
            feat.geometry.type === 'Polygon'
              ? [feat.geometry.coordinates as number[][][]]
              : (feat.geometry.coordinates as number[][][][]);

          const superficieFromProps = parseSurfaceDecimal(props.superficie_m2);
          const hasValidSuperficie =
            Number.isFinite(superficieFromProps) && superficieFromProps > 0;

          const servidumbreParsed = parseSurfaceDecimal(props.superficie_servidumbre_m2);
          const hasExplicitServidumbre =
            props.superficie_servidumbre_m2 !== undefined &&
            props.superficie_servidumbre_m2 !== null &&
            Number.isFinite(servidumbreParsed) &&
            servidumbreParsed >= 0;

          const existingGroup = groupedByLot.get(lotKey);
          if (!existingGroup) {
            groupedByLot.set(lotKey, {
              numeroLote,
              baseProps: { ...props },
              polygons: [...polyParts],
              superficieSum: hasValidSuperficie ? round2(superficieFromProps) : 0,
              hasValidSuperficie,
              servidumbreSum: hasExplicitServidumbre ? round2(servidumbreParsed) : 0,
              hasExplicitServidumbre,
            });
          } else {
            existingGroup.polygons.push(...polyParts);
            if (hasValidSuperficie) {
              existingGroup.superficieSum = round2(
                existingGroup.superficieSum + round2(superficieFromProps)
              );
              existingGroup.hasValidSuperficie = true;
            }
            if (hasExplicitServidumbre) {
              existingGroup.servidumbreSum = round2(
                existingGroup.servidumbreSum + round2(servidumbreParsed)
              );
              existingGroup.hasExplicitServidumbre = true;
            }
          }
        }

        const normalizedFeatures: ParcelaFeature[] = [];
        const activeLotNumbers = new Set<string>();

        for (const group of groupedByLot.values()) {
          if (group.polygons.length === 0) continue;
          const numeroLote = group.numeroLote;
          activeLotNumbers.add(numeroLote);

          const validSuperficie = group.hasValidSuperficie
            ? round2(group.superficieSum)
            : null;
          const explicitServidumbre = group.hasExplicitServidumbre
            ? round2(group.servidumbreSum)
            : 0;

          const nextProps: ParcelaFeature['properties'] = {
            ...group.baseProps,
            numero_lote: numeroLote,
          };
          if (validSuperficie !== null) {
            nextProps.superficie_m2 = validSuperficie;
            nextProps.superficie_util_m2 = Math.max(
              0,
              round2(validSuperficie - explicitServidumbre)
            );
          }
          if (group.hasExplicitServidumbre) {
            nextProps.superficie_servidumbre_m2 = explicitServidumbre;
          }

          normalizedFeatures.push({
            type: 'Feature',
            properties: nextProps,
            geometry:
              group.polygons.length === 1
                ? { type: 'Polygon', coordinates: group.polygons[0] }
                : { type: 'MultiPolygon', coordinates: group.polygons },
          });

          const existing = lotesByNum.get(numeroLote);
          if (!existing) {
            const total = validSuperficie ?? 5000;
            lotesByNum.set(
              numeroLote,
              normalizeLote(
                {
                  numero_lote: numeroLote,
                  superficie_m2: total,
                  superficie_servidumbre_m2: explicitServidumbre,
                  superficie_util_m2: Math.max(0, round2(total - explicitServidumbre)),
                  notas: 'Parcela sincronizada desde plano georreferenciado.',
                  updated_at: now,
                },
                proyectoId
              ).lote
            );
          } else if (syncSuperficie && validSuperficie !== null) {
            const nextServ = group.hasExplicitServidumbre
              ? explicitServidumbre
              : round2(existing.superficie_servidumbre_m2 ?? 0);
            lotesByNum.set(numeroLote, {
              ...existing,
              superficie_m2: validSuperficie,
              superficie_servidumbre_m2: nextServ,
              superficie_util_m2: Math.max(0, round2(validSuperficie - nextServ)),
              updated_at: now,
            });
          }
        }

        if (normalizedFeatures.length === 0) {
          res.status(400).json({ error: 'No se encontraron polígonos válidos en el GeoJSON.' });
          return;
        }

        const cleanGeoJson: ParcelaFeatureCollection = {
          type: 'FeatureCollection',
          features: normalizedFeatures,
        };
        const { centroLat, centroLng } = computeGeoJsonCentroid(cleanGeoJson);

        writeGeoJson(proyectoId, cleanGeoJson);

        const currentCfg = readConfig(proyectoId);
        writeConfig(proyectoId, {
          ...currentCfg,
          centro_lat: centroLat,
          centro_lng: centroLng,
        });

        const updatedLotes = Array.from(lotesByNum.values())
          .filter((l) => !pruneMissing || activeLotNumbers.has(l.numero_lote))
          .sort((a, b) =>
            a.numero_lote.localeCompare(b.numero_lote, 'es', { numeric: true })
          );
        writeLotes(proyectoId, updatedLotes);

        res.json({
          ok: true,
          proyecto_id: proyectoId,
          count: normalizedFeatures.length,
          centro_lat: centroLat,
          centro_lng: centroLng,
          geojson: cleanGeoJson,
          lotes: updatedLotes,
        });
        return;
      }

      if (tipo === 'avance_upload_media' || tipo === 'upload_media') {
        const rawName = String(
          body.filename || (tipo === 'avance_upload_media' ? 'avance.jpg' : 'media.jpg')
        ).replace(/[^a-zA-Z0-9._-]/g, '_');
        const contentType = String(body.contentType || 'image/jpeg');
        const base64Data = String(body.base64Data || '');

        if (!['image/jpeg', 'image/png', 'image/webp'].includes(contentType)) {
          res.status(400).json({ error: 'Formato de imagen no soportado (JPG, PNG o WebP).' });
          return;
        }
        if (!base64Data || base64Data.length > 12_000_000) {
          res.status(400).json({ error: 'Imagen vacía o demasiado pesada (máximo 8 MB).' });
          return;
        }

        const targetDir =
          tipo === 'avance_upload_media'
            ? projectPaths.uploadsAvancesDir
            : projectPaths.uploadsMediaDir;
        const folderSegment = tipo === 'avance_upload_media' ? 'avances' : 'media';

        if (!fs.existsSync(targetDir)) {
          fs.mkdirSync(targetDir, { recursive: true });
        }
        const safeFilename = `${Date.now()}_${rawName}`;
        const resolvedPath = path.resolve(targetDir, safeFilename);
        if (!resolvedPath.startsWith(targetDir + path.sep)) {
          res.status(400).json({ error: 'Nombre de archivo inválido.' });
          return;
        }
        fs.writeFileSync(resolvedPath, Buffer.from(base64Data, 'base64'));
        res.json({
          ok: true,
          proyecto_id: proyectoId,
          url: `/uploads/proyectos/${proyectoId}/${folderSegment}/${safeFilename}`,
        });
        return;
      }

      if (tipo === 'avance_upsert') {
        const titulo = String(body.titulo || '').trim().slice(0, 120);
        const fecha = String(body.fecha || '').trim().slice(0, 60);
        const descripcion = String(body.descripcion || '').trim().slice(0, 400);
        const imagenUrl = String(body.imagen_url || '').trim().slice(0, 400);
        const orden = Number.isFinite(Number(body.orden))
          ? Math.max(1, Math.round(Number(body.orden)))
          : 1;

        if (!titulo || !fecha) {
          res.status(400).json({ error: 'El título y la fecha del hito son obligatorios.' });
          return;
        }
        if (
          imagenUrl &&
          !imagenUrl.startsWith('/') &&
          !imagenUrl.startsWith('https://') &&
          !imagenUrl.startsWith('http://')
        ) {
          res.status(400).json({ error: 'URL de fotografía inválida.' });
          return;
        }

        const avances = readAvances(proyectoId);
        const idParam = body.id ? String(body.id).trim() : '';
        const now = new Date().toISOString();

        if (idParam) {
          const idx = avances.findIndex((a) => a.id === idParam);
          if (idx !== -1) {
            avances[idx] = {
              ...avances[idx],
              titulo,
              fecha,
              descripcion,
              imagen_url: imagenUrl,
              orden,
              updated_at: now,
            };
          } else {
            avances.push({
              id: idParam,
              titulo,
              fecha,
              descripcion,
              imagen_url: imagenUrl,
              orden,
              updated_at: now,
            });
          }
        } else {
          avances.push({
            id: String(Date.now()),
            titulo,
            fecha,
            descripcion,
            imagen_url: imagenUrl,
            orden,
            updated_at: now,
          });
        }

        writeAvances(proyectoId, avances);
        res.json({ ok: true, proyecto_id: proyectoId, avances: readAvances(proyectoId) });
        return;
      }

      if (tipo === 'avance_delete') {
        const idParam = String(body.id || '').trim();
        const avances = readAvances(proyectoId).filter((a) => a.id !== idParam);
        writeAvances(proyectoId, avances);
        res.json({ ok: true, proyecto_id: proyectoId, avances: readAvances(proyectoId) });
        return;
      }

      if (tipo === 'legal_doc_upload' || tipo === 'legal_doc_delete') {
        const VALID_LEGAL_SLOTS: Record<
          LegalDocSlotId,
          { titulo: string; vigencia_dias: number | null }
        > = {
          dominio_vigente: {
            titulo: 'Certificado de Dominio Vigente (CBR)',
            vigencia_dias: 90,
          },
          hipotecas_gravamenes: {
            titulo: 'Certificado de Hipotecas, Gravámenes y Prohibiciones (CBR)',
            vigencia_dias: 90,
          },
          plano_sag_cbr: {
            titulo: 'Plano de Subdivisión Timbrado SAG y Agregado en CBR',
            vigencia_dias: null,
          },
          roles_sii: {
            titulo: 'Certificado de Asignación de Roles Individuales (SII)',
            vigencia_dias: null,
          },
          contribuciones_tgr: {
            titulo: 'Certificado de Deuda de Contribuciones (TGR)',
            vigencia_dias: null,
          },
          no_expropiacion: {
            titulo: 'Certificado de No Expropiación (Municipal / SERVIU)',
            vigencia_dias: null,
          },
          escritura_servidumbre: {
            titulo: 'Escritura de Constitución de Servidumbres de Tránsito',
            vigencia_dias: null,
          },
        };

        const tipoDoc = String(body.tipo_doc || '').trim() as LegalDocSlotId;
        const slotMeta = VALID_LEGAL_SLOTS[tipoDoc];
        if (!slotMeta) {
          res.status(400).json({ error: 'Tipo de documento legal no válido.' });
          return;
        }

        const currentDocs = readLegalDocs(proyectoId);

        if (tipo === 'legal_doc_delete') {
          const filtered = currentDocs.filter((d) => d.tipo_doc !== tipoDoc);
          writeLegalDocs(proyectoId, filtered);
          res.json({ ok: true, proyecto_id: proyectoId, documentos_legales: filtered });
          return;
        }

        const rawName = String(body.filename || `${tipoDoc}.pdf`)
          .replace(/[^a-zA-Z0-9._-]/g, '_')
          .slice(0, 120);
        const filename = rawName.toLowerCase().endsWith('.pdf') ? rawName : `${rawName}.pdf`;
        const base64Data = String(body.base64Data || '');

        if (!base64Data || base64Data.length > 14_500_000) {
          res.status(400).json({
            error: 'El archivo PDF está vacío o supera el límite permitido (máx. 10 MB).',
          });
          return;
        }

        if (!fs.existsSync(projectPaths.uploadsLegalDir)) {
          fs.mkdirSync(projectPaths.uploadsLegalDir, { recursive: true });
        }

        const safeFilename = `${tipoDoc}_${Date.now()}_${filename}`;
        const resolvedFile = path.resolve(projectPaths.uploadsLegalDir, safeFilename);
        if (!resolvedFile.startsWith(projectPaths.uploadsLegalDir + path.sep)) {
          res.status(400).json({ error: 'Nombre de archivo inválido.' });
          return;
        }

        fs.writeFileSync(resolvedFile, Buffer.from(base64Data, 'base64'));

        const fechaEmisionRaw = String(body.fecha_emision || '').trim();
        const fechaEmision = /^\d{4}-\d{2}-\d{2}$/.test(fechaEmisionRaw) ? fechaEmisionRaw : null;
        let fechaVencimiento: string | null = null;
        if (slotMeta.vigencia_dias && fechaEmision) {
          const [y, m, d] = fechaEmision.split('-').map(Number);
          const dt = new Date(Date.UTC(y, m - 1, d));
          dt.setUTCDate(dt.getUTCDate() + slotMeta.vigencia_dias);
          fechaVencimiento = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(
            2,
            '0'
          )}-${String(dt.getUTCDate()).padStart(2, '0')}`;
        }

        const r2Key = `proyectos/${proyectoId}/legales/${safeFilename}`;
        const newRecord: DocumentoLegalRecord = {
          tipo_doc: tipoDoc,
          titulo: slotMeta.titulo,
          archivo_url: `/uploads/proyectos/${proyectoId}/legales/${safeFilename}`,
          r2_key: r2Key,
          nombre_archivo: filename,
          fecha_emision: fechaEmision,
          fecha_vencimiento: fechaVencimiento,
          vigencia_dias: slotMeta.vigencia_dias,
          subido_por: user.email,
          updated_at: new Date().toISOString(),
        };

        const nextDocs = [
          ...currentDocs.filter((d) => d.tipo_doc !== tipoDoc),
          newRecord,
        ];
        writeLegalDocs(proyectoId, nextDocs);
        res.json({ ok: true, proyecto_id: proyectoId, documentos_legales: nextDocs });
        return;
      }

      if (tipo === 'postventa_list') {
        const expedientes = readExpedientes(proyectoId);
        const documentos = readVentasDocs(proyectoId);
        res.json({ ok: true, proyecto_id: proyectoId, expedientes, documentos });
        return;
      }

      if (tipo === 'postventa_create') {
        const numeroLote = String(body.numero_lote || '').trim();
        if (!numeroLote) {
          res.status(400).json({ error: 'Número de lote obligatorio.' });
          return;
        }
        const compradorNombre = String(body.comprador_nombre || '').trim().slice(0, 120);
        if (!compradorNombre) {
          res.status(400).json({ error: 'Nombre del comprador obligatorio.' });
          return;
        }
        const compradorRut = String(body.comprador_rut || '').trim().slice(0, 30);
        const compradorEmail = String(body.comprador_email || '').trim().slice(0, 140);
        const compradorTelefono = String(body.comprador_telefono || '').trim().slice(0, 40);
        const precioUf = Number(body.precio_uf) > 0 ? Number(body.precio_uf) : 0;
        const modalidadPago = ['Contado', 'Instrucciones Notariales', 'Crédito Directo'].includes(String(body.modalidad_pago))
          ? (body.modalidad_pago as any)
          : 'Contado';
        const estadoGlobal = ['EN_NOTARIA', 'EN_CBR', 'INSCRITA_SII', 'ENTREGADA', 'ARCHIVADA', 'REPARADA'].includes(String(body.estado_global))
          ? (body.estado_global as any)
          : 'EN_NOTARIA';

        const nowIso = new Date().toISOString();
        const parcelaIdRaw = String(body.parcela_id ?? body.lote_id ?? '').trim();
        const lotes = readLotes(proyectoId);
        const loteIdx = lotes.findIndex(
          (l) =>
            (parcelaIdRaw && String((l as any).id ?? '') === parcelaIdRaw) ||
            l.numero_lote.toLowerCase() === numeroLote.toLowerCase()
        );
        if (loteIdx !== -1) {
          lotes[loteIdx] = {
            ...lotes[loteIdx],
            estado: 'Vendido',
            fecha_reserva: null,
            fecha_venta: nowIso,
            updated_at: nowIso,
          };
          writeLotes(proyectoId, lotes);
        }

        const expedientes = readExpedientes(proyectoId);
        const existingIdx = expedientes.findIndex((e) => e.numero_lote.toLowerCase() === numeroLote.toLowerCase());
        let record: VentasExpedienteRecord;
        if (existingIdx !== -1) {
          record = {
            ...expedientes[existingIdx],
            comprador_nombre: compradorNombre || expedientes[existingIdx].comprador_nombre,
            comprador_rut: compradorRut || expedientes[existingIdx].comprador_rut,
            comprador_email: compradorEmail || expedientes[existingIdx].comprador_email,
            comprador_telefono: compradorTelefono || expedientes[existingIdx].comprador_telefono,
            precio_uf: precioUf > 0 ? precioUf : expedientes[existingIdx].precio_uf,
            modalidad_pago: modalidadPago,
            estado_global: estadoGlobal,
            updated_at: nowIso,
          };
          expedientes[existingIdx] = record;
        } else {
          const newId = expedientes.reduce((max, e) => Math.max(max, e.id), 0) + 1;
          record = {
            id: newId,
            proyecto_id: proyectoId,
            numero_lote: numeroLote,
            comprador_nombre: compradorNombre,
            comprador_rut: compradorRut,
            comprador_email: compradorEmail,
            comprador_telefono: compradorTelefono,
            precio_uf: precioUf,
            modalidad_pago: modalidadPago,
            estado_global: estadoGlobal,
            fase1_notaria: JSON.stringify([false, false, false]),
            fase2_cbr: JSON.stringify([false, false, false]),
            fase3_sii: JSON.stringify([false, false]),
            fase4_entrega: JSON.stringify([false, false]),
            created_at: nowIso,
            updated_at: nowIso,
          };
          expedientes.push(record);
        }

        writeExpedientes(proyectoId, expedientes);
        const documentos = readVentasDocs(proyectoId);
        const expDocs = documentos.filter((d) => d.expediente_id === record.id);
        res.json({
          ok: true,
          proyecto_id: proyectoId,
          expediente: { ...record, documentos: expDocs },
          expedientes,
          documentos,
          lotes,
        });
        return;
      }

      if (tipo === 'postventa_update') {
        const expId = Number(body.id ?? body.expediente_id);
        const expedientes = readExpedientes(proyectoId);
        const idx = expedientes.findIndex((e) => e.id === expId);
        if (idx === -1) {
          res.status(404).json({ error: 'Expediente no encontrado.' });
          return;
        }
        const cur: VentasExpedienteRecord = { ...expedientes[idx] };
        const normalizeArr = (raw: unknown, count: number) => {
          if (Array.isArray(raw)) {
            return JSON.stringify(Array.from({ length: count }, (_, i) => Boolean(raw[i])));
          }
          if (typeof raw === 'string' && raw.trim() !== '') {
            try {
              const parsed = JSON.parse(raw);
              if (Array.isArray(parsed)) {
                return JSON.stringify(Array.from({ length: count }, (_, i) => Boolean(parsed[i])));
              }
            } catch {
              // ignore
            }
          }
          return JSON.stringify(Array.from({ length: count }, () => false));
        };
        if (body.fase1_notaria !== undefined) cur.fase1_notaria = normalizeArr(body.fase1_notaria, 3);
        if (body.fase2_cbr !== undefined) cur.fase2_cbr = normalizeArr(body.fase2_cbr, 3);
        if (body.fase3_sii !== undefined) cur.fase3_sii = normalizeArr(body.fase3_sii, 2);
        if (body.fase4_entrega !== undefined) cur.fase4_entrega = normalizeArr(body.fase4_entrega, 2);
        if (body.estado_global !== undefined) {
          const eg = String(body.estado_global);
          if (['EN_NOTARIA', 'EN_CBR', 'INSCRITA_SII', 'ENTREGADA', 'ARCHIVADA', 'REPARADA'].includes(eg)) {
            cur.estado_global = eg as any;
          }
        }
        cur.updated_at = new Date().toISOString();
        expedientes[idx] = cur;
        writeExpedientes(proyectoId, expedientes);
        const documentos = readVentasDocs(proyectoId);
        const expDocs = documentos.filter((d) => d.expediente_id === cur.id);
        res.json({
          ok: true,
          proyecto_id: proyectoId,
          expediente: { ...cur, documentos: expDocs },
          documentos,
        });
        return;
      }

      if (tipo === 'postventa_delete') {
        const expId = Number(body.id ?? body.expediente_id);
        if (!Number.isFinite(expId)) {
          res.status(400).json({ error: 'ID de expediente inválido para eliminar.' });
          return;
        }
        const filteredExp = readExpedientes(proyectoId).filter((e) => e.id !== expId);
        writeExpedientes(proyectoId, filteredExp);
        const filteredDocs = readVentasDocs(proyectoId).filter((d) => d.expediente_id !== expId);
        writeVentasDocs(proyectoId, filteredDocs);
        res.json({ ok: true, proyecto_id: proyectoId, expedientes: filteredExp, documentos: filteredDocs });
        return;
      }

      if (tipo === 'postventa_doc_upload') {
        const expId = Number(body.expediente_id ?? body.id);
        const exp = readExpedientes(proyectoId).find((e) => e.id === expId);
        if (!exp) {
          res.status(404).json({ error: 'Expediente no encontrado.' });
          return;
        }
        const tipoDoc = String(body.tipo_documento || '') as PostventaDocTipo;
        const validTipos: Record<PostventaDocTipo, string> = {
          escritura_fea: 'Escritura Pública con Firma Electrónica Avanzada',
          instrucciones_notariales: 'Instrucciones Notariales de Pago',
          caratula_cbr: 'Carátula de Ingreso Conservador de Bienes Raíces',
          inscripcion_vigencia_cbr: 'Inscripción de Dominio y Certificado de Vigencia CBR',
          certificado_gp: 'Certificado de Gravámenes y Prohibiciones',
          aviso_sii_f2890: 'Aviso de Transferencia SII / Formulario 2890',
          liberacion_fondos: 'Comprobante de Liberación de Fondos / Saldo Precio',
          acta_entrega: 'Acta de Entrega Conforme y Recepción en Terreno',
        };
        if (!validTipos[tipoDoc]) {
          res.status(400).json({ error: 'Tipo de documento de postventa no válido.' });
          return;
        }
        const rawName = String(body.filename || `${tipoDoc}.pdf`).replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120);
        const filename = rawName.toLowerCase().endsWith('.pdf') ? rawName : `${rawName}.pdf`;
        const base64Data = String(body.base64Data || '');
        if (!base64Data || base64Data.length > 15_000_000) {
          res.status(400).json({ error: 'Archivo PDF vacío o excede 10 MB.' });
          return;
        }
        const { uploadsPostventaDir } = getProjectPaths(proyectoId);
        const expUploadDir = path.join(uploadsPostventaDir, String(expId));
        if (!fs.existsSync(expUploadDir)) fs.mkdirSync(expUploadDir, { recursive: true });
        const safeFilename = `${tipoDoc}_${Date.now()}_${filename}`;
        const resolvedPath = path.resolve(expUploadDir, safeFilename);
        if (!resolvedPath.startsWith(expUploadDir + path.sep)) {
          res.status(400).json({ error: 'Ruta de archivo inválida.' });
          return;
        }
        fs.writeFileSync(resolvedPath, Buffer.from(base64Data, 'base64'));
        const archivoUrl = `/uploads/proyectos/${proyectoId}/postventa/${expId}/${safeFilename}`;
        const r2Key = `proyectos/${proyectoId}/postventa/${expId}/${safeFilename}`;
        const documentos = readVentasDocs(proyectoId);
        const newDocId = documentos.reduce((max, d) => Math.max(max, d.id), 0) + 1;
        const newDoc: VentasDocumentoRecord = {
          id: newDocId,
          proyecto_id: proyectoId,
          expediente_id: expId,
          tipo_documento: tipoDoc,
          titulo: validTipos[tipoDoc],
          archivo_url: archivoUrl,
          r2_key: r2Key,
          nombre_archivo: filename,
          subido_por: user.email,
          updated_at: new Date().toISOString(),
        };
        const nextDocs = [
          ...documentos.filter((d) => !(d.expediente_id === expId && d.tipo_documento === tipoDoc)),
          newDoc,
        ];
        writeVentasDocs(proyectoId, nextDocs);
        res.json({ ok: true, proyecto_id: proyectoId, documentos: nextDocs });
        return;
      }

      if (tipo === 'postventa_doc_delete') {
        const expId = Number(body.expediente_id);
        const docId = Number(body.doc_id ?? body.id);
        const filtered = readVentasDocs(proyectoId).filter((d) =>
          Number.isFinite(expId) && expId > 0 ? !(d.expediente_id === expId && d.id === docId) : d.id !== docId
        );
        writeVentasDocs(proyectoId, filtered);
        res.json({ ok: true, proyecto_id: proyectoId, documentos: filtered });
        return;
      }

      res.status(400).json({ error: 'Tipo de actualización no soportado.' });
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      console.error('Error in /api/admin/actualizar:', error);
      res.status(500).json({ error: detail, detail });
    }
  });

  // Estudio Visual IA (/api/admin/generar-imagen)
  app.post('/api/admin/generar-imagen', async (req, res) => {
    const user = getBearerUser(req);
    if (!user) {
      res.status(401).json({ error: 'Sesión administrativa requerida.' });
      return;
    }

    const resolvedProyecto = resolveExpressProyecto(req, {
      includeInactive: true,
      strictExplicit: true,
    });
    if (!resolvedProyecto) {
      res.status(404).json({ error: 'Parcelación / proyecto no encontrado.' });
      return;
    }
    const proyectoId = resolvedProyecto.summary.id;
    const projectPaths = getProjectPaths(proyectoId);

    const SCENE_DESCRIPTIONS: Record<string, string> = {
      'Vista Aérea Panorámica':
        'Elevated high-angle drone aerial photography capturing rolling coastal hills, native Chilean forest patches (boldos, quillayes, peumos, coastal espino), natural compacted gravel access roads, clear rural boundaries without invasive fences, and distant Pacific Ocean horizon on the western skyline under crisp afternoon coastal sunlight.',
      'Terreno Natural y Flora Nativa':
        'Eye-level landscape architectural photograph standing directly on the parcel terrain, showcasing untouched native central-south Chilean coastal flora (boldos, quillayes, peumos, wild coastal grasses), rich loam soil contours matching the real ground slope, expansive open horizon view, and soft natural daylight.',
      'Casa Sustentable con Paneles Solares':
        'Architectural photorealistic exterior view of a contemporary low-impact Chilean timber-and-dark-steel country home harmoniously nestled into the natural terrain contour, featuring sleek rooftop monocrystalline solar panels angled toward the northern sun, natural wood terrace deck overlooking the coastal valley, native drought-tolerant garden, and subtle off-grid sustainability.',
      'Luz de Atardecer y Vista':
        'Golden hour sunset coastal photograph bathed in warm amber and rose-gold Chilean Pacific light casting long soft shadows across gentle coastal hills, native evergreen trees, tall coastal grasses, and an unobstructed panoramic view toward the ocean and valley.',
    };

    const clampStr = (v: unknown, maxLen: number, fb = '') => {
      const s = String(v ?? fb).trim().replace(/\s+/g, ' ');
      return s ? s.slice(0, maxLen) : fb;
    };
    const clampNum = (v: unknown, fb: number, min: number, max: number) => {
      const n = Number(v);
      return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fb;
    };

    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const action = String(body.action || 'generate').trim();

      if (action === 'save_r2') {
        const target = body.target === 'parcela' ? 'parcela' : 'portada';
        const numeroLote = clampStr(body.numero_lote, 32, '');
        const mimeType = String(body.mimeType || 'image/png').trim().toLowerCase();
        const imageBase64 = String(body.imageBase64 || '').trim();

        if (!['image/png', 'image/jpeg', 'image/webp'].includes(mimeType)) {
          res.status(400).json({ error: 'Tipo de imagen no soportado (PNG, JPEG o WebP).' });
          return;
        }
        if (!imageBase64 || imageBase64.length > 12_000_000) {
          res.status(400).json({ error: 'Imagen vacía o excede el tamaño máximo permitido.' });
          return;
        }
        if (target === 'parcela' && !numeroLote) {
          res.status(400).json({ error: 'Debes especificar el número de parcela destino.' });
          return;
        }

        if (!fs.existsSync(projectPaths.uploadsIaDir)) {
          fs.mkdirSync(projectPaths.uploadsIaDir, { recursive: true });
        }

        const ext = mimeType === 'image/jpeg' ? 'jpg' : mimeType === 'image/webp' ? 'webp' : 'png';
        const safeSlug =
          target === 'portada'
            ? 'portada'
            : `lote_${numeroLote.replace(/[^a-zA-Z0-9_-]/g, '_')}`;
        const safeFilename = `${safeSlug}_${Date.now()}.${ext}`;
        const resolvedFile = path.resolve(projectPaths.uploadsIaDir, safeFilename);
        if (!resolvedFile.startsWith(projectPaths.uploadsIaDir + path.sep)) {
          res.status(400).json({ error: 'Nombre de archivo inválido.' });
          return;
        }

        fs.writeFileSync(resolvedFile, Buffer.from(imageBase64, 'base64'));
        const publicUrl = `/uploads/proyectos/${proyectoId}/ia/${safeFilename}`;
        const r2Key = `proyectos/${proyectoId}/media/ia/${safeFilename}`;

        if (target === 'portada') {
          const currentConfig = readConfig(proyectoId);
          const updatedConfig = {
            ...currentConfig,
            hero_image_url: publicUrl,
          };
          writeConfig(proyectoId, updatedConfig);
          res.json({
            ok: true,
            proyecto_id: proyectoId,
            target: 'portada',
            r2_key: r2Key,
            url: publicUrl,
            hero_image_url: publicUrl,
          });
          return;
        }

        const lotes = readLotes(proyectoId);
        const idx = lotes.findIndex((l) => l.numero_lote === numeroLote);
        if (idx === -1) {
          res.status(404).json({ error: `Parcela #${numeroLote} no encontrada.` });
          return;
        }
        const updatedLote: LoteRecord = {
          ...lotes[idx],
          vista_360_url: publicUrl,
          updated_at: new Date().toISOString(),
        };
        lotes[idx] = updatedLote;
        writeLotes(proyectoId, lotes);
        res.json({
          ok: true,
          proyecto_id: proyectoId,
          target: 'parcela',
          r2_key: r2Key,
          url: publicUrl,
          lote: updatedLote,
        });
        return;
      }

      const comuna = clampStr(body.comuna, 80, resolvedProyecto.summary.comuna || 'Pichilemu');
      const region = clampStr(body.region, 80, resolvedProyecto.summary.region || "Región de O'Higgins");
      const sector = clampStr(body.sector, 80, resolvedProyecto.summary.sector || 'Alto Ramírez');
      const lat = clampNum(body.lat, -34.415, -56, -17);
      const lng = clampNum(body.lng, -71.9857, -76, -66);
      const cotaM = Math.round(clampNum(body.cota_m, 145, 0, 5000));
      const pendientePct = Math.round(clampNum(body.pendiente_pct, 5, 0, 90) * 10) / 10;
      const orientacion = clampStr(body.orientacion, 100, 'Norte · Vista abierta');
      const entornoTopografia = clampStr(
        body.entorno_topografia,
        120,
        'Lomas costeras suaves y bosque nativo'
      );
      const rawScene = String(body.estilo_escena || 'Vista Aérea Panorámica');
      const sceneDirective =
        SCENE_DESCRIPTIONS[rawScene] || SCENE_DESCRIPTIONS['Vista Aérea Panorámica'];
      const objetivo = body.objetivo === 'parcela' ? 'parcela' : 'portada';
      const numeroLote = clampStr(body.numero_lote, 24, '');
      const instruccionExtra = clampStr(body.instruccion_extra, 360, '');

      const subjectLine =
        objetivo === 'parcela' && numeroLote
          ? `Rural 5,000 m² countryside land parcel #${numeroLote} visualization in Sector ${sector}, Comuna of ${comuna}, ${region}, Chile.`
          : `Panoramic real-estate hero landscape of countryside land subdivision in Sector ${sector}, Comuna of ${comuna}, ${region}, Chile.`;

      const extraSection = instruccionExtra
        ? ` Specific visual direction: ${instruccionExtra}.`
        : '';

      const prompt =
        [
          subjectLine,
          sceneDirective,
          `Exact geographic and topographic context (coordinates ${lat.toFixed(5)}, ${lng.toFixed(
            5
          )}): elevation approximately ${cotaM} meters above sea level (m.s.n.m.), natural terrain slope around ${pendientePct}%, topography "${entornoTopografia}", solar exposure & orientation "${orientacion}".`,
          'Authentic central-southern Chilean coastal flora, realistic coastal light, natural earthy tones, 35mm full-frame DSLR real-estate photography, sharp focus, high dynamic range, ultra-realistic textures.',
          'Strict rule: no text overlays, no watermarks, no property boundary lines, no labels, no logos, no UI elements.',
        ].join(' ') + extraSection;

      const seed = Math.floor(Math.random() * 1000000);
      const pollinationsUrl = `https://pollinations.ai/prompt/${encodeURIComponent(prompt)}?width=1280&height=720&nologo=true&seed=${seed}`;

      const imgRes = await fetch(pollinationsUrl, {
        headers: { 'User-Agent': 'AmuleyPichilemuApp/2.5' },
      });

      if (!imgRes.ok) {
        throw new Error(`Pollinations.ai error HTTP ${imgRes.status}`);
      }

      const arrayBuffer = await imgRes.arrayBuffer();
      const mimeType = imgRes.headers.get('content-type') || 'image/jpeg';
      const uint8Array = new Uint8Array(arrayBuffer);

      let binary = '';
      const chunkSize = 8192;
      for (let i = 0; i < uint8Array.length; i += chunkSize) {
        const chunk = uint8Array.subarray(i, i + chunkSize);
        binary += String.fromCharCode.apply(null, Array.from(chunk) as number[]);
      }
      const base64 = btoa(binary);

      res.json({
        ok: true,
        proyecto_id: proyectoId,
        mimeType,
        imageBase64: base64,
        dataUrl: `data:${mimeType};base64,${base64}`,
        prompt,
        pollinationsUrl,
      });
    } catch (error: any) {
      console.error('Error in /api/admin/generar-imagen:', error);
      const status = Number(error?.status || error?.statusCode || 502);
      res.status(status >= 400 && status < 600 ? status : 502).json({
        error:
          error?.message || 'Error al generar visualización con Pollinations.ai.',
      });
    }
  });

  // Gestión de temas predefinidos y personalizados (/api/admin/temas) - espejo local de D1
  const TEMAS_DB_PATH = path.join(DATA_DIR, 'temas.json');
  const LOCAL_HEX_RE = /^#[0-9A-Fa-f]{6}$/;
  const LOCAL_DEFAULT_COLORS: Record<string, string> = {
    brand_primary: '#2D6A4F',
    brand_accent: '#D97706',
    brand_bg: '#FAFAF9',
    brand_surface: '#FFFFFF',
    brand_text: '#18181B',
    brand_btn_text: '#FFFFFF',
    header_bg: '#FFFFFF',
    marquee_bg: '#18181B',
    marquee_text: '#FFFFFF',
    huincha_bg: '#2D6A4F',
    huincha_text: '#FFFFFF',
    huincha_btn_bg: '#FBBF24',
    huincha_btn_text: '#18181B',
    chat_header_bg: '#2D6A4F',
    visitas_btn_bg: '#FFFFFF',
    visitas_btn_text: '#2D6A4F',
    color_disponible: '#22C55E',
    color_reservada: '#EAB308',
    color_vendida: '#EF4444',
  };
  const LOCAL_PRESET_TEMAS = [
    {
      id: 'bosque_costero',
      nombre: 'Bosque Costero',
      descripcion: 'Verde bosque clásico con acento ámbar dorado',
      es_personalizado: false,
      config: { ...LOCAL_DEFAULT_COLORS },
    },
    {
      id: 'pacifico_azul',
      nombre: 'Pacífico Azul',
      descripcion: 'Azul marino costero y detalles arena cálida',
      es_personalizado: false,
      config: {
        brand_primary: '#0F4C5C',
        brand_accent: '#E07A5F',
        brand_bg: '#F8FAFC',
        brand_surface: '#FFFFFF',
        brand_text: '#0F172A',
        brand_btn_text: '#FFFFFF',
        header_bg: '#FFFFFF',
        marquee_bg: '#0B2E38',
        marquee_text: '#F8FAFC',
        huincha_bg: '#0F4C5C',
        huincha_text: '#FFFFFF',
        huincha_btn_bg: '#F4A261',
        huincha_btn_text: '#0F172A',
        chat_header_bg: '#0F4C5C',
        visitas_btn_bg: '#FFFFFF',
        visitas_btn_text: '#0F4C5C',
        color_disponible: '#16A34A',
        color_reservada: '#F59E0B',
        color_vendida: '#DC2626',
      },
    },
    {
      id: 'terracota_secano',
      nombre: 'Terracota Secano',
      descripcion: 'Tonos tierra y greda inspirados en Pañul',
      es_personalizado: false,
      config: {
        brand_primary: '#9A3412',
        brand_accent: '#CA8A04',
        brand_bg: '#FAF7F2',
        brand_surface: '#FFFFFF',
        brand_text: '#292524',
        brand_btn_text: '#FFFFFF',
        header_bg: '#FFFDF9',
        marquee_bg: '#292524',
        marquee_text: '#FEF3C7',
        huincha_bg: '#7C2D12',
        huincha_text: '#FFFFFF',
        huincha_btn_bg: '#FACC15',
        huincha_btn_text: '#1C1917',
        chat_header_bg: '#9A3412',
        visitas_btn_bg: '#FFFBEB',
        visitas_btn_text: '#7C2D12',
        color_disponible: '#22C55E',
        color_reservada: '#EAB308',
        color_vendida: '#EF4444',
      },
    },
    {
      id: 'grafito_editorial',
      nombre: 'Grafito Editorial',
      descripcion: 'Estilo sobrio oscuro con acentos bronce',
      es_personalizado: false,
      config: {
        brand_primary: '#18181B',
        brand_accent: '#B45309',
        brand_bg: '#F4F4F5',
        brand_surface: '#FFFFFF',
        brand_text: '#09090B',
        brand_btn_text: '#FFFFFF',
        header_bg: '#FAFAFA',
        marquee_bg: '#09090B',
        marquee_text: '#F4F4F5',
        huincha_bg: '#27272A',
        huincha_text: '#FFFFFF',
        huincha_btn_bg: '#F59E0B',
        huincha_btn_text: '#09090B',
        chat_header_bg: '#18181B',
        visitas_btn_bg: '#FFFFFF',
        visitas_btn_text: '#18181B',
        color_disponible: '#10B981',
        color_reservada: '#F59E0B',
        color_vendida: '#E11D48',
      },
    },
  ];

  const sanitizeLocalTemaConfig = (raw: Record<string, unknown>) => {
    const out: Record<string, string> = {};
    for (const key of Object.keys(LOCAL_DEFAULT_COLORS)) {
      const val = raw[key];
      out[key] =
        typeof val === 'string' && LOCAL_HEX_RE.test(val.trim())
          ? val.trim().toUpperCase()
          : LOCAL_DEFAULT_COLORS[key];
    }
    const rawImg = raw.imagen_fondo_url ?? raw.hero_image_url;
    if (typeof rawImg === 'string') {
      const t = rawImg.trim().slice(0, 500);
      if (t.startsWith('/') && !t.startsWith('//')) {
        out.imagen_fondo_url = t;
      } else {
        try {
          const u = new URL(t);
          if (u.protocol === 'https:' || u.protocol === 'http:') out.imagen_fondo_url = u.toString();
        } catch {
          // ignorar URL inválida
        }
      }
    }
    if (typeof raw.texto_marquee === 'string' && raw.texto_marquee.trim()) {
      out.texto_marquee = raw.texto_marquee.trim().slice(0, 240);
    }
    return out;
  };

  const readLocalTemas = () => {
    ensureStorage();
    if (!fs.existsSync(TEMAS_DB_PATH)) {
      const now = new Date().toISOString();
      const seeded = LOCAL_PRESET_TEMAS.map((p) => ({ ...p, created_at: now, updated_at: now }));
      fs.writeFileSync(TEMAS_DB_PATH, JSON.stringify(seeded, null, 2), 'utf-8');
      return seeded;
    }
    try {
      const parsed = JSON.parse(fs.readFileSync(TEMAS_DB_PATH, 'utf-8')) as Array<Record<string, unknown>>;
      const custom = parsed.filter((t) => Boolean(t.es_personalizado));
      const now = new Date().toISOString();
      return [
        ...LOCAL_PRESET_TEMAS.map((p) => ({ ...p, created_at: now, updated_at: now })),
        ...custom,
      ];
    } catch {
      const now = new Date().toISOString();
      return LOCAL_PRESET_TEMAS.map((p) => ({ ...p, created_at: now, updated_at: now }));
    }
  };

  app.get('/api/admin/temas', (req, res) => {
    const user = getBearerUser(req);
    if (!user) {
      res.status(401).json({ error: 'Sesión administrativa requerida.' });
      return;
    }
    res.json({ ok: true, temas: readLocalTemas() });
  });

  app.post('/api/admin/temas', (req, res) => {
    const user = getBearerUser(req);
    if (!user) {
      res.status(401).json({ error: 'Sesión administrativa requerida.' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const nombre = String(body.nombre || '').trim().slice(0, 60);
    if (nombre.length < 2) {
      res.status(400).json({ error: 'Ingresa un nombre válido para el nuevo tema (mínimo 2 caracteres).' });
      return;
    }
    const descripcion = String(body.descripcion || '').trim().slice(0, 140);
    const rawConfig = body.config ?? body.config_json ?? body.colores ?? body.theme;
    if (!rawConfig || typeof rawConfig !== 'object' || Array.isArray(rawConfig)) {
      res.status(400).json({ error: 'La configuración de colores del tema es obligatoria.' });
      return;
    }
    const temas = readLocalTemas();
    if (temas.some((t) => String(t.nombre || '').trim().toLowerCase() === nombre.toLowerCase())) {
      res.status(409).json({ error: `Ya existe un tema registrado con el nombre "${nombre}".` });
      return;
    }
    const slug =
      nombre
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 32) || 'tema';
    const newId = `custom_${slug}_${crypto.randomBytes(4).toString('hex')}`;
    const now = new Date().toISOString();
    const newTema = {
      id: newId,
      nombre,
      descripcion,
      es_personalizado: true,
      config: sanitizeLocalTemaConfig(rawConfig as Record<string, unknown>),
      created_at: now,
      updated_at: now,
    };
    const nextList = [...temas, newTema];
    fs.writeFileSync(TEMAS_DB_PATH, JSON.stringify(nextList, null, 2), 'utf-8');
    res.status(201).json({ ok: true, tema: newTema });
  });

  app.put('/api/admin/temas', (req, res) => {
    const user = getBearerUser(req);
    if (!user) {
      res.status(401).json({ error: 'Sesión administrativa requerida.' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const targetId = String(body.id || '').trim();
    if (!targetId) {
      res.status(400).json({ error: 'Especifica el identificador del tema a editar.' });
      return;
    }
    const nombre = String(body.nombre || '').trim().slice(0, 60);
    if (nombre.length < 2) {
      res.status(400).json({ error: 'Ingresa un nombre válido para el tema (mínimo 2 caracteres).' });
      return;
    }
    const descripcion = String(body.descripcion || '').trim().slice(0, 140);
    const rawConfig = body.config ?? body.config_json ?? body.colores ?? body.theme;
    if (!rawConfig || typeof rawConfig !== 'object' || Array.isArray(rawConfig)) {
      res.status(400).json({ error: 'La configuración de colores del tema es obligatoria.' });
      return;
    }
    const temas = readLocalTemas();
    const idx = temas.findIndex((t) => String(t.id) === targetId);
    if (idx === -1) {
      res.status(404).json({ error: 'Tema no encontrado.' });
      return;
    }
    if (!temas[idx].es_personalizado) {
      res.status(403).json({
        error:
          'Los temas predefinidos del sistema están protegidos y no se pueden editar. Usa "Guardar como tema nuevo".',
      });
      return;
    }
    if (
      temas.some(
        (t) =>
          String(t.id) !== targetId &&
          String(t.nombre || '').trim().toLowerCase() === nombre.toLowerCase()
      )
    ) {
      res.status(409).json({ error: `Ya existe otro tema registrado con el nombre "${nombre}".` });
      return;
    }
    const updatedTema = {
      ...temas[idx],
      nombre,
      descripcion,
      config: sanitizeLocalTemaConfig(rawConfig as Record<string, unknown>),
      updated_at: new Date().toISOString(),
    };
    const nextList = [...temas];
    nextList[idx] = updatedTema;
    fs.writeFileSync(TEMAS_DB_PATH, JSON.stringify(nextList, null, 2), 'utf-8');
    res.json({ ok: true, tema: updatedTema });
  });

  app.delete('/api/admin/temas', (req, res) => {
    const user = getBearerUser(req);
    if (!user) {
      res.status(401).json({ error: 'Sesión administrativa requerida.' });
      return;
    }
    const targetId = String(req.query.id ?? (req.body as Record<string, unknown>)?.id ?? '').trim();
    if (!targetId) {
      res.status(400).json({ error: 'Especifica el identificador del tema a eliminar.' });
      return;
    }
    const temas = readLocalTemas();
    const found = temas.find((t) => String(t.id) === targetId);
    if (!found) {
      res.status(404).json({ error: 'Tema no encontrado.' });
      return;
    }
    if (!found.es_personalizado) {
      res.status(403).json({
        error: 'Los temas predefinidos del sistema están protegidos y no se pueden eliminar.',
      });
      return;
    }
    const nextList = temas.filter((t) => String(t.id) !== targetId);
    fs.writeFileSync(TEMAS_DB_PATH, JSON.stringify(nextList, null, 2), 'utf-8');
    res.json({ ok: true, deleted_id: targetId });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(PUBLIC_DIR));
    const distDir = path.join(ROOT_DIR, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Parcelas Amuley server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
