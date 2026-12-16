import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import path from 'path';
import type {
  AvanceObraRecord,
  ConsultaRecord,
  EstadoLote,
  LoteRecord,
  ParcelaFeature,
  ParcelaFeatureCollection,
  ProjectConfig,
} from './src/types/parcela.ts';

const PORT = Number(process.env.PORT) || 3000;
const ROOT_DIR = process.cwd();
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');
const UPLOADS_DIR = path.join(PUBLIC_DIR, 'uploads', 'avances');
const GEOJSON_PATH = path.join(PUBLIC_DIR, 'data', 'amuley_parcelas.geojson');
const DATA_DIR = path.join(ROOT_DIR, 'data');
const LOTES_DB_PATH = path.join(DATA_DIR, 'lotes.json');
const CONFIG_DB_PATH = path.join(DATA_DIR, 'config.json');
const LEADS_DB_PATH = path.join(DATA_DIR, 'leads.json');
const USUARIOS_DB_PATH = path.join(DATA_DIR, 'usuarios.json');
const AVANCES_DB_PATH = path.join(DATA_DIR, 'avances.json');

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

const DEFAULT_CONFIG: ProjectConfig = {
  brand_name: 'Parcelas Amuley',
  brand_subtitle: 'Alto Ramírez, Pichilemu · Rol Propio',
  brand_color: '#2D6A4F',
  whatsapp_number: '56987654321',
  project_desc:
    'Selecciona cualquier parcela en el mapa satelital para ver su precio en tiempo real, topografía, recorrido 360°, trayectoria solar y costos llave en mano.',
  project_legal: 'Rol propio individual, listas para escriturar.',
  cost_escritura: 690000,
  cost_agua: 3500000,
  cost_fosa: 1800000,
  cost_cerco: 3480000,
};

const DEFAULT_LOTES: Record<string, Omit<LoteRecord, 'numero_lote' | 'updated_at'>> = {
  '1': {
    rol_sii: '1234-1',
    estado: 'Disponible',
    precio_clp: 24900000,
    precio_uf: 645,
    superficie_m2: 5000,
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

function normalizeLote(raw: Partial<LoteRecord> & { numero_lote: string }): {
  lote: LoteRecord;
  changed: boolean;
} {
  const num = raw.numero_lote;
  const fallback = DEFAULT_LOTES[num];
  let changed = false;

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

  const lote: LoteRecord = {
    numero_lote: num,
    rol_sii: ensureField('rol_sii', fallback?.rol_sii ?? `1234-${num}`),
    estado: ensureField('estado', fallback?.estado ?? 'Disponible'),
    precio_clp: ensureField('precio_clp', fallback?.precio_clp ?? 25900000),
    precio_uf: ensureField('precio_uf', fallback?.precio_uf ?? 670),
    superficie_m2: ensureField('superficie_m2', fallback?.superficie_m2 ?? 5000),
    orientacion: ensureField('orientacion', fallback?.orientacion ?? 'Norte'),
    topografia: ensureField('topografia', fallback?.topografia ?? 'Planicie suave'),
    cota_min_m: ensureField('cota_min_m', fallback?.cota_min_m ?? 140),
    cota_max_m: ensureField('cota_max_m', fallback?.cota_max_m ?? 147),
    pendiente_pct: ensureField('pendiente_pct', fallback?.pendiente_pct ?? 4.5),
    rol_propio:
      typeof raw.rol_propio === 'boolean' ? raw.rol_propio : fallback?.rol_propio ?? true,
    vista_360_url: ensureField('vista_360_url', fallback?.vista_360_url ?? DEFAULT_360_IMAGE),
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

async function startServer() {
  ensureStorage();
  const app = express();
  app.use(express.json({ limit: '5mb' }));

  // Endpoint principal compatible con Cloudflare Pages Functions (/api/proyecto)
  app.get('/api/proyecto', (_req, res) => {
    try {
      res.setHeader('Cache-Control', 'no-store');
      res.json({
        config: readConfig(),
        lotes: readLotes(),
        avances: readAvances(),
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

      if (!nombre || nombre.length < 2) {
        res.status(400).json({ error: 'Por favor ingresa tu nombre completo.' });
        return;
      }
      if (!telefono || telefono.length < 7) {
        res.status(400).json({ error: 'Ingresa un número de teléfono o WhatsApp válido.' });
        return;
      }
      if (accion_origen !== 'WHATSAPP') {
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
        created_at: new Date().toISOString(),
      };

      const leads = readLeads();
      leads.unshift(lead);
      writeLeads(leads.slice(0, 100));

      res.status(201).json({ ok: true, lead });
    } catch (error) {
      console.error('Error saving lead:', error);
      res.status(500).json({ error: 'Error al registrar tu solicitud.' });
    }
  });

  // Autenticación equipo (/api/admin/me)
  app.get('/api/admin/me', (req, res) => {
    const user = getBearerUser(req);
    const users = readUsers();
    const hasEnvPasscode = Boolean(
      process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim()
    );
    const needsSetup = users.length === 0 && !hasEnvPasscode;

    res.json({
      authenticated: Boolean(user),
      needsSetup,
      user: user ? { email: user.email, nombre: user.nombre, rol: user.rol } : null,
    });
  });

  app.post('/api/admin/me', (req, res) => {
    const body = req.body as {
      action?: string;
      email?: string;
      nombre?: string;
      password?: string;
    };
    const action = String(body.action || 'login');

    if (action === 'logout') {
      res.json({ authenticated: false, user: null });
      return;
    }

    const users = readUsers();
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

        const nextPrecioClp =
          body.precio_clp !== undefined ? Number(body.precio_clp) : current.precio_clp;
        const nextPrecioUf =
          body.precio_uf !== undefined ? Number(body.precio_uf) : current.precio_uf;
        const nextSuperficie =
          body.superficie_m2 !== undefined ? Number(body.superficie_m2) : current.superficie_m2;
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
          nextSuperficie <= 0
        ) {
          res.status(400).json({ error: 'Valores numéricos inválidos.' });
          return;
        }

        const updated: LoteRecord = {
          ...current,
          rol_sii:
            typeof body.rol_sii === 'string' && body.rol_sii.trim()
              ? body.rol_sii.trim().slice(0, 40)
              : current.rol_sii,
          estado: nextEstado,
          precio_clp: Math.round(nextPrecioClp),
          precio_uf: Math.round(nextPrecioUf * 10) / 10,
          superficie_m2: Math.round(nextSuperficie),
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
          updated_at: new Date().toISOString(),
        };

        lotes[idx] = updated;
        writeLotes(lotes);
        res.json({ ok: true, lote: updated });
        return;
      }

      if (tipo === 'proyecto') {
        const current = readConfig();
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
        const lotes = readLotes();
        const lotesByNum = new Map<string, LoteRecord>(lotes.map((l) => [l.numero_lote, l]));
        const now = new Date().toISOString();

        const normalizedFeatures: ParcelaFeature[] = [];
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
            String(normalizedFeatures.length + 1);
          const numeroLote =
            String(rawNumber).replace(/^Lote\s*/i, '').trim() || String(i + 1);

          normalizedFeatures.push({
            type: 'Feature',
            properties: { ...props, numero_lote: numeroLote },
            geometry: feat.geometry,
          });

          const superficieFromProps = Number(props.superficie_m2);
          const validSuperficie =
            Number.isFinite(superficieFromProps) && superficieFromProps > 0
              ? Math.round(superficieFromProps)
              : null;

          const existing = lotesByNum.get(numeroLote);
          if (!existing) {
            lotesByNum.set(
              numeroLote,
              normalizeLote({
                numero_lote: numeroLote,
                superficie_m2: validSuperficie ?? 5000,
                notas: 'Parcela sincronizada desde plano georreferenciado.',
                updated_at: now,
              }).lote
            );
          } else if (syncSuperficie && validSuperficie !== null) {
            lotesByNum.set(numeroLote, {
              ...existing,
              superficie_m2: validSuperficie,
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

        const geoDir = path.dirname(GEOJSON_PATH);
        if (!fs.existsSync(geoDir)) {
          fs.mkdirSync(geoDir, { recursive: true });
        }
        fs.writeFileSync(GEOJSON_PATH, JSON.stringify(cleanGeoJson, null, 2), 'utf-8');

        const updatedLotes = Array.from(lotesByNum.values()).sort((a, b) =>
          a.numero_lote.localeCompare(b.numero_lote, 'es', { numeric: true })
        );
        writeLotes(updatedLotes);

        res.json({
          ok: true,
          count: normalizedFeatures.length,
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

      res.status(400).json({ error: 'Tipo de actualización no soportado.' });
    } catch (error) {
      console.error('Error in /api/admin/actualizar:', error);
      res.status(500).json({ error: 'Error al guardar actualización administrativa.' });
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
