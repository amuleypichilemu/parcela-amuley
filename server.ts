import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { GoogleGenAI } from '@google/genai';
import type {
  AvanceObraRecord,
  ConsultaRecord,
  DocumentoLegalRecord,
  EstadoLote,
  LegalDocSlotId,
  LoteRecord,
  ParcelaFeature,
  ParcelaFeatureCollection,
  ProjectConfig,
  PuntoInteresRecord,
} from './src/types/parcela.ts';

const PORT = Number(process.env.PORT) || 3000;
const ROOT_DIR = process.cwd();
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');
const UPLOADS_DIR = path.join(PUBLIC_DIR, 'uploads', 'avances');
const LEGAL_UPLOADS_DIR = path.join(PUBLIC_DIR, 'uploads', 'legal');
const IA_UPLOADS_DIR = path.join(PUBLIC_DIR, 'uploads', 'ia');
const GEOJSON_PATH = path.join(PUBLIC_DIR, 'data', 'amuley_parcelas.geojson');
const DATA_DIR = path.join(ROOT_DIR, 'data');
const LOTES_DB_PATH = path.join(DATA_DIR, 'lotes.json');
const CONFIG_DB_PATH = path.join(DATA_DIR, 'config.json');
const LEADS_DB_PATH = path.join(DATA_DIR, 'leads.json');
const USUARIOS_DB_PATH = path.join(DATA_DIR, 'usuarios.json');
const AVANCES_DB_PATH = path.join(DATA_DIR, 'avances.json');
const LEGAL_DOCS_DB_PATH = path.join(DATA_DIR, 'documentos_legales.json');

const VALID_ESTADOS: readonly EstadoLote[] = ['Disponible', 'Reservado', 'Vendido'];
const DEFAULT_360_IMAGE = '/src/assets/images/drone_panorama_pichilemu_1797440865592.jpg';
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

const DEFAULT_COMPRA_TRANQUILIDAD = {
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
  compra_tranquilidad: DEFAULT_COMPRA_TRANQUILIDAD,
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

function ensureStorage(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(LOTES_DB_PATH)) {
    const now = new Date().toISOString();
    const initial: LoteRecord[] = Object.entries(DEFAULT_LOTES).map(([numero_lote, info]) => ({
      numero_lote,
      ...info,
      updated_at: now,
    }));
    fs.writeFileSync(LOTES_DB_PATH, JSON.stringify(initial, null, 2), 'utf-8');
  }
  if (!fs.existsSync(CONFIG_DB_PATH)) {
    fs.writeFileSync(CONFIG_DB_PATH, JSON.stringify(DEFAULT_CONFIG, null, 2), 'utf-8');
  }
  if (!fs.existsSync(LEADS_DB_PATH)) {
    const legacyConsultas = path.join(DATA_DIR, 'consultas.json');
    if (fs.existsSync(legacyConsultas)) {
      fs.copyFileSync(legacyConsultas, LEADS_DB_PATH);
    } else {
      fs.writeFileSync(LEADS_DB_PATH, JSON.stringify([], null, 2), 'utf-8');
    }
  }
  if (!fs.existsSync(USUARIOS_DB_PATH)) {
    fs.writeFileSync(USUARIOS_DB_PATH, JSON.stringify([], null, 2), 'utf-8');
  }
  if (!fs.existsSync(AVANCES_DB_PATH)) {
    fs.writeFileSync(AVANCES_DB_PATH, JSON.stringify(DEFAULT_AVANCES, null, 2), 'utf-8');
  }
  if (!fs.existsSync(LEGAL_DOCS_DB_PATH)) {
    fs.writeFileSync(LEGAL_DOCS_DB_PATH, JSON.stringify([], null, 2), 'utf-8');
  }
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

function readGeoJson(): ParcelaFeatureCollection {
  if (!fs.existsSync(GEOJSON_PATH)) {
    return { type: 'FeatureCollection', features: [] };
  }
  return JSON.parse(fs.readFileSync(GEOJSON_PATH, 'utf-8')) as ParcelaFeatureCollection;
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

function normalizeLote(raw: Partial<LoteRecord> & { numero_lote: string }): {
  lote: LoteRecord;
  changed: boolean;
} {
  const num = normalizeNumeroLote(raw.numero_lote) || String(raw.numero_lote ?? '').trim();
  const fallback = DEFAULT_LOTES[num];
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
    vista_360_url: ensureField('vista_360_url', fallback?.vista_360_url ?? DEFAULT_360_IMAGE),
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

function readLotes(): LoteRecord[] {
  ensureStorage();
  const parsed = JSON.parse(fs.readFileSync(LOTES_DB_PATH, 'utf-8')) as Array<
    Partial<LoteRecord> & { numero_lote: string }
  >;
  let modified = false;

  const lotes: LoteRecord[] = parsed.map((item) => {
    const { lote, changed } = normalizeLote(item);
    if (changed) modified = true;
    return lote;
  });

  const geo = readGeoJson();
  const now = new Date().toISOString();

  for (const feature of geo.features) {
    const num = String(feature.properties?.numero_lote ?? '').trim();
    if (!num) continue;
    if (!lotes.some((l) => l.numero_lote === num)) {
      const { lote } = normalizeLote({ numero_lote: num, updated_at: now });
      lotes.push(lote);
      modified = true;
    }
  }

  if (modified) {
    writeLotes(lotes);
  }

  return lotes.sort((a, b) =>
    a.numero_lote.localeCompare(b.numero_lote, 'es', { numeric: true })
  );
}

function writeLotes(lotes: LoteRecord[]): void {
  ensureStorage();
  fs.writeFileSync(LOTES_DB_PATH, JSON.stringify(lotes, null, 2), 'utf-8');
}

function readConfig(): ProjectConfig {
  ensureStorage();
  return {
    ...DEFAULT_CONFIG,
    ...(JSON.parse(fs.readFileSync(CONFIG_DB_PATH, 'utf-8')) as Partial<ProjectConfig>),
  };
}

function writeConfig(config: ProjectConfig): void {
  ensureStorage();
  fs.writeFileSync(CONFIG_DB_PATH, JSON.stringify(config, null, 2), 'utf-8');
}

function readLeads(): ConsultaRecord[] {
  ensureStorage();
  return JSON.parse(fs.readFileSync(LEADS_DB_PATH, 'utf-8')) as ConsultaRecord[];
}

function writeLeads(leads: ConsultaRecord[]): void {
  ensureStorage();
  fs.writeFileSync(LEADS_DB_PATH, JSON.stringify(leads, null, 2), 'utf-8');
}

function readUsers(): StoredUser[] {
  ensureStorage();
  return JSON.parse(fs.readFileSync(USUARIOS_DB_PATH, 'utf-8')) as StoredUser[];
}

function writeUsers(users: StoredUser[]): void {
  ensureStorage();
  fs.writeFileSync(USUARIOS_DB_PATH, JSON.stringify(users, null, 2), 'utf-8');
}

function readAvances(): AvanceObraRecord[] {
  ensureStorage();
  const list = JSON.parse(fs.readFileSync(AVANCES_DB_PATH, 'utf-8')) as AvanceObraRecord[];
  return list.sort((a, b) => a.orden - b.orden);
}

function writeAvances(avances: AvanceObraRecord[]): void {
  ensureStorage();
  fs.writeFileSync(AVANCES_DB_PATH, JSON.stringify(avances, null, 2), 'utf-8');
}

function readLegalDocs(): DocumentoLegalRecord[] {
  ensureStorage();
  try {
    return JSON.parse(fs.readFileSync(LEGAL_DOCS_DB_PATH, 'utf-8')) as DocumentoLegalRecord[];
  } catch {
    return [];
  }
}

function writeLegalDocs(docs: DocumentoLegalRecord[]): void {
  ensureStorage();
  fs.writeFileSync(LEGAL_DOCS_DB_PATH, JSON.stringify(docs, null, 2), 'utf-8');
}

async function startServer() {
  ensureStorage();
  const app = express();
  app.use(express.json({ limit: '16mb' }));

  // Endpoint principal compatible con Cloudflare Pages Functions (/api/proyecto)
  app.get('/api/proyecto', (req, res) => {
    try {
      res.setHeader('Cache-Control', 'no-store');
      let lotes = readLotes();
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
        if (changed) writeLotes(lotes);
      }

      res.json({
        config: readConfig(),
        lotes,
        avances: readAvances(),
        documentos_legales: readLegalDocs(),
        geojson: readGeoJson(),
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
    res.json({ leads: readLeads() });
  });

  app.post('/api/leads', (req, res) => {
    try {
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

      const leads = readLeads();
      leads.unshift(lead);
      writeLeads(leads.slice(0, 200));

      res.status(201).json({ ok: true, lead });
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
  app.post('/api/admin/actualizar', (req, res) => {
    const user = getBearerUser(req);
    if (!user) {
      res.status(401).json({ error: 'Sesión administrativa requerida.' });
      return;
    }

    try {
      const body = req.body as Record<string, unknown>;
      const tipo = String(body.tipo || 'lote');

      if (tipo === 'lote') {
        const numeroLote = String(body.numero_lote || '').trim();
        const lotes = readLotes();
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
            typeof body.vista_360_url === 'string' && body.vista_360_url.trim()
              ? body.vista_360_url.trim().slice(0, 300)
              : current.vista_360_url,
          notas:
            typeof body.notas === 'string' ? body.notas.trim().slice(0, 500) : current.notas,
          fecha_reserva: nextFechaReserva,
          updated_at: nowIso,
        };

        lotes[idx] = updated;
        writeLotes(lotes);
        res.json({ ok: true, lote: updated });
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
        const lotes = readLotes();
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
        writeLotes(sorted);
        res.json({ ok: true, updatedCount, lotes: sorted });
        return;
      }

      if (tipo === 'proyecto') {
        const current = readConfig();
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

        const updated: ProjectConfig = {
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
        };
        writeConfig(updated);
        res.json({ ok: true, config: updated });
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
        const lotes = readLotes();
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
              normalizeLote({
                numero_lote: numeroLote,
                superficie_m2: total,
                superficie_servidumbre_m2: explicitServidumbre,
                superficie_util_m2: Math.max(0, round2(total - explicitServidumbre)),
                notas: 'Parcela sincronizada desde plano georreferenciado.',
                updated_at: now,
              }).lote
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

        const geoDir = path.dirname(GEOJSON_PATH);
        if (!fs.existsSync(geoDir)) {
          fs.mkdirSync(geoDir, { recursive: true });
        }
        fs.writeFileSync(GEOJSON_PATH, JSON.stringify(cleanGeoJson, null, 2), 'utf-8');

        const currentCfg = readConfig();
        writeConfig({
          ...currentCfg,
          centro_lat: centroLat,
          centro_lng: centroLng,
        });

        const updatedLotes = Array.from(lotesByNum.values())
          .filter((l) => !pruneMissing || activeLotNumbers.has(l.numero_lote))
          .sort((a, b) =>
            a.numero_lote.localeCompare(b.numero_lote, 'es', { numeric: true })
          );
        writeLotes(updatedLotes);

        res.json({
          ok: true,
          count: normalizedFeatures.length,
          centro_lat: centroLat,
          centro_lng: centroLng,
          geojson: cleanGeoJson,
          lotes: updatedLotes,
        });
        return;
      }

      if (tipo === 'avance_upload_media') {
        const rawName = String(body.filename || 'avance.jpg').replace(/[^a-zA-Z0-9._-]/g, '_');
        const contentType = String(body.contentType || 'image/jpeg');
        const base64Data = String(body.base64Data || '');

        if (!['image/jpeg', 'image/png', 'image/webp'].includes(contentType)) {
          res.status(400).json({ error: 'Formato de imagen no soportado (JPG, PNG o WebP).' });
          return;
        }
        if (!base64Data || base64Data.length > 4_500_000) {
          res.status(400).json({ error: 'Imagen vacía o demasiado pesada (máximo 3 MB).' });
          return;
        }

        if (!fs.existsSync(UPLOADS_DIR)) {
          fs.mkdirSync(UPLOADS_DIR, { recursive: true });
        }
        const safeFilename = `${Date.now()}_${rawName}`;
        const resolved = path.resolve(UPLOADS_DIR, safeFilename);
        if (!resolved.startsWith(UPLOADS_DIR + path.sep)) {
          res.status(400).json({ error: 'Nombre de archivo inválido.' });
          return;
        }
        fs.writeFileSync(resolved, Buffer.from(base64Data, 'base64'));
        res.json({ ok: true, url: `/uploads/avances/${safeFilename}` });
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

        const avances = readAvances();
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

        writeAvances(avances);
        res.json({ ok: true, avances: readAvances() });
        return;
      }

      if (tipo === 'avance_delete') {
        const idParam = String(body.id || '').trim();
        const avances = readAvances().filter((a) => a.id !== idParam);
        writeAvances(avances);
        res.json({ ok: true, avances: readAvances() });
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

        const currentDocs = readLegalDocs();

        if (tipo === 'legal_doc_delete') {
          const filtered = currentDocs.filter((d) => d.tipo_doc !== tipoDoc);
          writeLegalDocs(filtered);
          res.json({ ok: true, documentos_legales: filtered });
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

        if (!fs.existsSync(LEGAL_UPLOADS_DIR)) {
          fs.mkdirSync(LEGAL_UPLOADS_DIR, { recursive: true });
        }

        const safeFilename = `${tipoDoc}_${Date.now()}_${filename}`;
        const resolved = path.resolve(LEGAL_UPLOADS_DIR, safeFilename);
        if (!resolved.startsWith(LEGAL_UPLOADS_DIR + path.sep)) {
          res.status(400).json({ error: 'Nombre de archivo inválido.' });
          return;
        }

        fs.writeFileSync(resolved, Buffer.from(base64Data, 'base64'));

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

        const newRecord: DocumentoLegalRecord = {
          tipo_doc: tipoDoc,
          titulo: slotMeta.titulo,
          archivo_url: `/uploads/legal/${safeFilename}`,
          r2_key: `media/legal/${safeFilename}`,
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
        writeLegalDocs(nextDocs);
        res.json({ ok: true, documentos_legales: nextDocs });
        return;
      }

      res.status(400).json({ error: 'Tipo de actualización no soportado.' });
    } catch (error) {
      console.error('Error in /api/admin/actualizar:', error);
      res.status(500).json({ error: 'Error al guardar actualización administrativa.' });
    }
  });

  // Estudio Visual IA (/api/admin/generar-imagen)
  app.post('/api/admin/generar-imagen', async (req, res) => {
    const user = getBearerUser(req);
    if (!user) {
      res.status(401).json({ error: 'Sesión administrativa requerida.' });
      return;
    }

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

        if (!fs.existsSync(IA_UPLOADS_DIR)) {
          fs.mkdirSync(IA_UPLOADS_DIR, { recursive: true });
        }

        const ext = mimeType === 'image/jpeg' ? 'jpg' : mimeType === 'image/webp' ? 'webp' : 'png';
        const safeSlug =
          target === 'portada'
            ? 'portada'
            : `lote_${numeroLote.replace(/[^a-zA-Z0-9_-]/g, '_')}`;
        const safeFilename = `${safeSlug}_${Date.now()}.${ext}`;
        const resolved = path.resolve(IA_UPLOADS_DIR, safeFilename);
        if (!resolved.startsWith(IA_UPLOADS_DIR + path.sep)) {
          res.status(400).json({ error: 'Nombre de archivo inválido.' });
          return;
        }

        fs.writeFileSync(resolved, Buffer.from(imageBase64, 'base64'));
        const publicUrl = `/uploads/ia/${safeFilename}`;

        if (target === 'portada') {
          const currentConfig = readConfig();
          const updatedConfig = {
            ...currentConfig,
            hero_image_url: publicUrl,
          };
          writeConfig(updatedConfig);
          res.json({
            ok: true,
            target: 'portada',
            r2_key: `media/ia/${safeFilename}`,
            url: publicUrl,
            hero_image_url: publicUrl,
          });
          return;
        }

        const lotes = readLotes();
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
        writeLotes(lotes);
        res.json({
          ok: true,
          target: 'parcela',
          r2_key: `media/ia/${safeFilename}`,
          url: publicUrl,
          lote: updatedLote,
        });
        return;
      }

      const apiKey = typeof process.env.GEMINI_API_KEY === 'string'
        ? process.env.GEMINI_API_KEY.trim()
        : '';
      if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
        res.status(503).json({
          error: 'GEMINI_API_KEY no está configurada en el entorno del servidor.',
        });
        return;
      }

      const comuna = clampStr(body.comuna, 80, 'Pichilemu');
      const region = clampStr(body.region, 80, "Región de O'Higgins");
      const sector = clampStr(body.sector, 80, 'Alto Ramírez');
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

      const requestedModel = String(body.model || 'gemini-2.5-flash-image').trim();
      const model =
        requestedModel === 'imagen-3.0-generate-002'
          ? 'imagen-3.0-generate-002'
          : 'gemini-2.5-flash-image';

      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });

      let generated: { data: string; mimeType: string } | null = null;

      if (model === 'imagen-3.0-generate-002') {
        const imgRes = await ai.models.generateImages({
          model: 'imagen-3.0-generate-002',
          prompt,
          config: {
            numberOfImages: 1,
            aspectRatio: '16:9',
            outputMimeType: 'image/jpeg',
          },
        });
        const firstImg = imgRes?.generatedImages?.[0]?.image;
        if (firstImg?.imageBytes) {
          generated = {
            data: firstImg.imageBytes,
            mimeType: firstImg.mimeType || 'image/jpeg',
          };
        }
      } else {
        try {
          const interaction = (await ai.interactions.create({
            model: 'gemini-2.5-flash-image',
            input: prompt,
            response_format: {
              type: 'image',
              aspect_ratio: '16:9',
            } as any,
            store: false,
          })) as any;
          if (interaction?.output_image?.data) {
            generated = {
              data: interaction.output_image.data,
              mimeType: interaction.output_image.mime_type || 'image/png',
            };
          } else {
            for (const step of interaction?.steps ?? []) {
              if (step?.type === 'model_output' && Array.isArray(step.content)) {
                for (const block of step.content) {
                  if (block?.type === 'image' && block?.data) {
                    generated = {
                      data: block.data,
                      mimeType: block.mime_type || 'image/png',
                    };
                    break;
                  }
                }
              }
              if (generated) break;
            }
          }
        } catch (interactionErr: any) {
          const msg = String(interactionErr?.message || '');
          const code = Number(interactionErr?.status || 0);
          if (code === 400 || code === 404 || msg.toLowerCase().includes('not supported')) {
            const contentRes = await ai.models.generateContent({
              model: 'gemini-2.5-flash-image',
              contents: prompt,
              config: {
                imageConfig: {
                  aspectRatio: '16:9',
                },
              },
            });
            for (const cand of contentRes?.candidates ?? []) {
              for (const part of cand?.content?.parts ?? []) {
                if (part?.inlineData?.data) {
                  generated = {
                    data: part.inlineData.data,
                    mimeType: part.inlineData.mimeType || 'image/png',
                  };
                  break;
                }
              }
              if (generated) break;
            }
          } else {
            throw interactionErr;
          }
        }
      }

      if (!generated?.data) {
        res.status(502).json({
          error:
            'El modelo no devolvió una imagen válida para este prompt. Intenta ajustar la escena o instrucción.',
        });
        return;
      }

      res.json({
        ok: true,
        model,
        mimeType: generated.mimeType,
        imageBase64: generated.data,
        dataUrl: `data:${generated.mimeType};base64,${generated.data}`,
        prompt,
      });
    } catch (error: any) {
      console.error('Error in /api/admin/generar-imagen:', error);
      const status = Number(error?.status || error?.statusCode || 502);
      res.status(status >= 400 && status < 600 ? status : 502).json({
        error:
          error?.message || 'Error al generar visualización con el servicio Gemini.',
      });
    }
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
