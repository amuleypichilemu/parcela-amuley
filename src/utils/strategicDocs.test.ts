import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  PITCH_AUDIENCE_ORDER,
  PITCH_AUDIENCE_PROFILES,
  PORTAL_COMPARISON_MATRIX,
  computePitchProjectMetrics,
} from './dossierPitchPdf';
import {
  MASTER_SQL_SCRIPT,
  TECHNICAL_DEPLOYMENT_STEPS,
  WRANGLER_TOML_TEMPLATE,
  canAccessTechnicalManual,
} from './manualTecnicoPdf';
import { FALLBACK_CONFIG } from '../data/fallbackProyecto';

test('PITCH_AUDIENCE_PROFILES defines all 4 requested target audiences', () => {
  assert.deepEqual(PITCH_AUDIENCE_ORDER, ['comercial', 'corfo', 'municipal', 'franquicia']);

  const com = PITCH_AUDIENCE_PROFILES.comercial;
  assert.match(com.title, /Comercial/i);
  assert.match(com.pillars.map((p) => `${p.title} ${p.detail}`).join(' '), /DL 3\.516/i);
  assert.match(com.pillars.map((p) => `${p.title} ${p.detail}`).join(' '), /14 días/i);
  assert.match(com.pillars.map((p) => `${p.title} ${p.detail}`).join(' '), /\?ref=/i);

  const corfo = PITCH_AUDIENCE_PROFILES.corfo;
  assert.match(corfo.title, /CORFO|Innovación/i);
  const corfoText = corfo.pillars.map((p) => `${p.title} ${p.detail}`).join(' ');
  assert.match(corfoText, /MapLibre GL JS/i);
  assert.match(corfoText, /Offline/i);
  assert.match(corfoText, /DEM/i);
  assert.match(corfoText, /620W/i);
  assert.match(corfoText, /Workers AI/i);

  const mun = PITCH_AUDIENCE_PROFILES.municipal;
  assert.match(mun.title, /Municipalidades/i);
  assert.match(mun.pillars.map((p) => `${p.title} ${p.detail}`).join(' '), /Roles SII|DL 3\.516/i);

  const fran = PITCH_AUDIENCE_PROFILES.franquicia;
  assert.match(fran.title, /Franquicia SaaS/i);
  assert.match(fran.pillars.map((p) => `${p.title} ${p.detail}`).join(' '), /Multi-Dominio|marca blanca/i);
});

test('PORTAL_COMPARISON_MATRIX contrasts traditional portals vs PropTech Edge across key axes', () => {
  assert.ok(PORTAL_COMPARISON_MATRIX.length >= 6);
  const serialized = PORTAL_COMPARISON_MATRIX.map((r) => r.propTechPlatform).join(' ');
  assert.match(serialized, /Modo Terreno Offline/i);
  assert.match(serialized, /Carpeta Legal R2/i);
  assert.match(serialized, /Workers AI/i);
});

test('computePitchProjectMetrics calculates accurate inventory, prices, DEM range, legal docs, and active videos', () => {
  const metrics = computePitchProjectMetrics({
    config: {
      ...FALLBACK_CONFIG,
      videos_promocionales: [
        {
          id: 'v1',
          titulo: 'Recorrido 1',
          youtube_url: 'https://youtu.be/abc12345678',
          video_id: 'abc12345678',
          is_short: false,
          activo: true,
          orden: 1,
        },
        {
          id: 'v2',
          titulo: 'Oculto',
          youtube_url: 'https://youtu.be/xyz98765432',
          video_id: 'xyz98765432',
          is_short: true,
          activo: false,
          orden: 2,
        },
      ],
    },
    lotes: [
      {
        numero_lote: '1',
        rol_sii: '1140-1',
        estado: 'Disponible',
        precio_clp: 25000000,
        precio_uf: 630,
        precio_modo_master: 'uf',
        superficie_m2: 5000,
        superficie_util_m2: 5000,
        superficie_servidumbre_m2: 0,
        orientacion: 'Norte',
        topografia: 'Planicie',
        cota_min_m: 130,
        cota_max_m: 140,
        pendiente_pct: 4,
        rol_propio: true,
        vista_360_url: '',
        notas: '',
        updated_at: '2026-12-18T00:00:00Z',
      },
      {
        numero_lote: '2',
        rol_sii: '1140-2',
        estado: 'Vendido',
        precio_clp: 22000000,
        precio_uf: 550,
        precio_modo_master: 'uf',
        superficie_m2: 5400,
        superficie_util_m2: 5400,
        superficie_servidumbre_m2: 0,
        orientacion: 'Poniente',
        topografia: 'Loma',
        cota_min_m: 145,
        cota_max_m: 162,
        pendiente_pct: 7,
        rol_propio: true,
        vista_360_url: '',
        notas: '',
        updated_at: '2026-12-18T00:00:00Z',
      },
    ],
    documentosLegales: [
      {
        tipo_doc: 'dominio_vigente',
        titulo: 'Dominio Vigente',
        archivo_url: '/api/proyecto?media=legal/dominio.pdf',
        nombre_archivo: 'dominio.pdf',
        fecha_emision: '2026-12-01',
        fecha_vencimiento: '2027-03-01',
        vigencia_dias: 90,
        updated_at: '2026-12-18T00:00:00Z',
      },
      {
        tipo_doc: 'plano_sag_cbr',
        titulo: 'Plano SAG',
        archivo_url: '/api/proyecto?media=legal/plano.pdf',
        nombre_archivo: 'plano.pdf',
        fecha_emision: '2026-12-01',
        fecha_vencimiento: null,
        vigencia_dias: null,
        updated_at: '2026-12-18T00:00:00Z',
      },
    ],
    ufRate: 40000,
    dolarRate: 1000,
  });

  assert.equal(metrics.totalLots, 2);
  assert.equal(metrics.availableLots, 1);
  assert.equal(metrics.soldLots, 1);
  assert.equal(metrics.minUf, 630);
  assert.equal(metrics.minClp, 25200000);
  assert.equal(metrics.minUsd, 25200);
  assert.equal(metrics.avgM2, 5200);
  assert.equal(metrics.minCotaM, 130);
  assert.equal(metrics.maxCotaM, 162);
  assert.equal(metrics.loadedLegalDocs, 2);
  assert.equal(metrics.activeVideosCount, 1);
});

test('canAccessTechnicalManual strictly restricts technical manual to rol admin', () => {
  assert.equal(canAccessTechnicalManual({ rol: 'admin' }), true);
  assert.equal(canAccessTechnicalManual({ rol: 'ADMIN' }), true);
  assert.equal(canAccessTechnicalManual({ rol: 'vendedor' }), false);
  assert.equal(canAccessTechnicalManual({ rol: 'colaborador' }), false);
  assert.equal(canAccessTechnicalManual({ rol: '' }), false);
  assert.equal(canAccessTechnicalManual(null), false);
  assert.equal(canAccessTechnicalManual(undefined), false);
});

test('MASTER_SQL_SCRIPT and WRANGLER_TOML_TEMPLATE align with database/schema.sql and wrangler.toml bindings', () => {
  const tables = [
    'empresas',
    'usuarios',
    'proyectos',
    'parcelas',
    'avances_obra',
    'leads',
    'documentos_legales',
    'ventas_expedientes',
    'ventas_documentos',
  ];
  const schemaActual = readFileSync('database/schema.sql', 'utf8');

  for (const sqlText of [MASTER_SQL_SCRIPT, schemaActual]) {
    for (const tbl of tables) {
      assert.match(sqlText, new RegExp(`CREATE TABLE IF NOT EXISTS ${tbl}`, 'i'), `Missing table ${tbl}`);
    }
    const requiredCols = [
      'contact_email',
      'project_sector',
      'project_location',
      'cost_empalme',
      'cost_cerco_ml',
      'costo_pozo_metro_clp',
      'costo_cerco_metro_clp',
      'videos_promocionales_json',
      'compra_tranquilidad_json',
      'contenido_web_json',
      'puntos_interes_json',
      'superficie_util_m2',
      'superficie_servidumbre_m2',
      'precio_uf',
      'precio_modo_master',
      'imagen_ia_url',
      'galeria_fotos_json',
      'slot_id',
    ];
    for (const col of requiredCols) {
      assert.match(sqlText, new RegExp(`\\b${col}\\b`), `Missing column ${col}`);
    }
    assert.match(sqlText, /UNIQUE\s*\(\s*proyecto_id\s*,\s*numero_lote\s*\)/i);
    assert.match(sqlText, /UNIQUE\s*\(\s*proyecto_id\s*,\s*slot_id\s*\)/i);
    assert.match(sqlText, /CREATE UNIQUE INDEX/i);
    assert.match(sqlText, /INSERT OR IGNORE INTO proyectos/i);
  }

  assert.ok(TECHNICAL_DEPLOYMENT_STEPS.length >= 4);
  const stepsJoined = TECHNICAL_DEPLOYMENT_STEPS.flatMap((s) => s.commandsOrNotes).join(' ');
  assert.match(stepsJoined, /ADMIN_PASSCODE/);
  assert.match(stepsJoined, /SESSION_SECRET/);

  const wranglerActual = readFileSync('wrangler.toml', 'utf8');
  assert.match(wranglerActual, /binding\s*=\s*"AI"/);
  assert.match(wranglerActual, /bf1e9d2d-a616-4c34-9077-b86f07590be3/);
  assert.match(wranglerActual, /amuley-parcelas-media/);
  assert.match(WRANGLER_TOML_TEMPLATE, /binding = "AI"/);
  assert.match(WRANGLER_TOML_TEMPLATE, /bf1e9d2d-a616-4c34-9077-b86f07590be3/);
  assert.match(WRANGLER_TOML_TEMPLATE, /amuley-parcelas-media/);
});
