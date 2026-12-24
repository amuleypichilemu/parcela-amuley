import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildProjectR2Key,
  canCreateProjectsForRole,
  isValidDomainHostOrEmpty,
  normalizeDomainHost,
  resolveProjectOfflineCacheKey,
  shouldShowPublicProjectSwitcher,
  slugifyProjectName,
  validateProjectSlug,
} from './multiProyecto.ts';

test('slugifyProjectName normalizes accents and spaces into URL-safe slugs', () => {
  assert.equal(slugifyProjectName('Parcelas Amuley II · Cáhuil'), 'parcelas-amuley-ii-cahuil');
  assert.equal(slugifyProjectName('  amuley-2  '), 'amuley-2');
  assert.equal(validateProjectSlug('amuley-2'), true);
  assert.equal(validateProjectSlug('a'), false);
  assert.equal(validateProjectSlug('Amuley 2'), false);
  assert.equal(validateProjectSlug('../amuley'), false);
});

test('normalizeDomainHost sanitizes protocol, paths, and validates hostnames', () => {
  assert.equal(
    normalizeDomainHost('https://Etapa2.ParcelasAmuley.cl:8080/plano?a=1'),
    'etapa2.parcelasamuley.cl'
  );
  assert.equal(normalizeDomainHost(''), '');
  assert.equal(normalizeDomainHost('not-a-domain'), '');
  assert.equal(isValidDomainHostOrEmpty(''), true);
  assert.equal(isValidDomainHostOrEmpty('etapa2.parcelasamuley.cl'), true);
  assert.equal(isValidDomainHostOrEmpty('http://bad_host'), false);
});

test('buildProjectR2Key isolates GeoJSON, legales, avances, and IA assets per proyecto_id', () => {
  assert.equal(buildProjectR2Key(1, 'plano'), 'proyectos/1/plano.geojson');
  assert.equal(buildProjectR2Key(4, 'plano'), 'proyectos/4/plano.geojson');
  assert.equal(
    buildProjectR2Key(4, 'legales', 'dominio_vigente_../secret.pdf'),
    'proyectos/4/legales/secret.pdf'
  );
  assert.equal(
    buildProjectR2Key(2, 'avances', 'camino nuevo.jpg'),
    'proyectos/2/media/avances/camino_nuevo.jpg'
  );
  assert.equal(
    buildProjectR2Key(3, 'ia', 'portada_123.jpg'),
    'proyectos/3/media/ia/portada_123.jpg'
  );
  assert.equal(buildProjectR2Key(-5, 'plano'), 'proyectos/1/plano.geojson');
});

test('resolveProjectOfflineCacheKey keeps offline snapshots isolated per project', () => {
  assert.equal(resolveProjectOfflineCacheKey(1), 'amuley_offline_cache_1');
  assert.equal(resolveProjectOfflineCacheKey(2), 'amuley_offline_cache_2');
  assert.equal(resolveProjectOfflineCacheKey(undefined), 'amuley_offline_cache_1');
});

test('shouldShowPublicProjectSwitcher returns true only when >1 active project exist', () => {
  assert.equal(shouldShowPublicProjectSwitcher([]), false);
  assert.equal(
    shouldShowPublicProjectSwitcher([
      { id: 1, slug: 'amuley', brand_name: 'Amuley', brand_subtitle: 'Sub', brand_color: '#2D6A4F', activo: true },
    ]),
    false
  );
  assert.equal(
    shouldShowPublicProjectSwitcher([
      { id: 1, slug: 'amuley', brand_name: 'Amuley', brand_subtitle: 'Sub', brand_color: '#2D6A4F', activo: true },
      { id: 2, slug: 'amuley-2', brand_name: 'Amuley II', brand_subtitle: 'Sub', brand_color: '#2D6A4F', activo: false },
    ]),
    false
  );
  assert.equal(
    shouldShowPublicProjectSwitcher([
      { id: 1, slug: 'amuley', brand_name: 'Amuley', brand_subtitle: 'Sub', brand_color: '#2D6A4F', activo: true },
      { id: 2, slug: 'amuley-2', brand_name: 'Amuley II', brand_subtitle: 'Sub', brand_color: '#2D6A4F', activo: true },
    ]),
    true
  );
});

test('canCreateProjectsForRole permits only ADMIN role', () => {
  assert.equal(canCreateProjectsForRole('admin'), true);
  assert.equal(canCreateProjectsForRole('ADMIN'), true);
  assert.equal(canCreateProjectsForRole('vendedor'), false);
  assert.equal(canCreateProjectsForRole(''), false);
  assert.equal(canCreateProjectsForRole(null), false);
});

test('listAllProyectoSummaries filters out NULL/empty/invalid project IDs and normalizeProyectoId guards empty values', async () => {
  const { listAllProyectoSummaries, normalizeProyectoId } = await import('../../functions/_utils/proyectos.js');

  assert.equal(normalizeProyectoId(null, 1), 1);
  assert.equal(normalizeProyectoId('', 1), 1);
  assert.equal(normalizeProyectoId('   ', 1), 1);
  assert.equal(normalizeProyectoId('1', 1), 1);
  assert.equal(normalizeProyectoId(2, 1), 2);
  assert.equal(normalizeProyectoId('0', 1), 1);

  const capturedQueries: string[] = [];
  const mockDb = {
    prepare(sql: string) {
      capturedQueries.push(sql);
      return {
        bind() {
          return this;
        },
        async all() {
          return {
            results: [
              { id: null, slug: 'ghost-null', brand_name: 'Fantasma NULL', activo: 1 },
              { id: '', slug: 'ghost-empty', brand_name: 'Fantasma Vacío', activo: 1 },
              { id: '   ', slug: 'ghost-ws', brand_name: 'Fantasma Espacio', activo: 1 },
              { id: '1', slug: '', brand_name: 'Parcelas Amuley', activo: 1 },
              { id: 2, slug: 'amuley-2', brand_name: 'Parcelas Amuley II', activo: 1 },
            ],
          };
        },
      };
    },
  };

  const list = await listAllProyectoSummaries(mockDb, { onlyActive: true });
  assert.equal(list.length, 2);
  assert.equal(list[0].id, 1);
  assert.equal(list[0].slug, 'amuley');
  assert.equal(list[1].id, 2);
  assert.equal(list[1].slug, 'amuley-2');
  assert.match(capturedQueries[0], /id IS NOT NULL/i);
  assert.match(capturedQueries[0], /CAST\(id AS TEXT\)\)\s*!=\s*''/i);
});

test('ensureMultiProyectoSchema ensures primary project has id = 1 and slug = amuley', async () => {
  const { ensureMultiProyectoSchema } = await import('../../functions/_utils/proyectos.js');

  const queriesRun: string[] = [];
  let mainRow = { id: 1, slug: 'amuley-pichilemu' };

  const mockDb = {
    prepare(sql: string) {
      queriesRun.push(sql);
      return {
        bind() {
          return this;
        },
        async first() {
          if (/SELECT id, slug FROM proyectos WHERE CAST\(id AS TEXT\) = '1'/i.test(sql)) {
            return mainRow;
          }
          if (/SELECT id FROM proyectos WHERE LOWER\(slug\) = 'amuley'/i.test(sql)) {
            return null;
          }
          return null;
        },
        async all() {
          return { results: [] };
        },
        async run() {
          if (/UPDATE proyectos SET slug = 'amuley'/i.test(sql)) {
            mainRow = { ...mainRow, slug: 'amuley' };
          }
          return { success: true };
        },
      };
    },
  };

  await ensureMultiProyectoSchema(mockDb);
  assert.equal(mainRow.id, 1);
  assert.equal(mainRow.slug, 'amuley');
  assert.ok(queriesRun.some((q) => /UPDATE proyectos SET slug = 'amuley'/i.test(q)));
});

test('GET /api/proyecto uses CAST(proyecto_id AS TEXT) = CAST(? AS TEXT) and falls back to SELECT * FROM parcelas for proyecto_id=1', async () => {
  const { onRequestGet } = await import('../../functions/api/proyecto.js');

  const sqlCalls: string[] = [];
  const mockDb = {
    prepare(sql: string) {
      sqlCalls.push(sql);
      return {
        bind() {
          return this;
        },
        async first() {
          if (/FROM proyectos/i.test(sql)) {
            return {
              id: 1,
              slug: 'amuley',
              brand_name: 'Parcelas Amuley',
              brand_subtitle: 'Alto Ramírez',
              brand_color: '#2D6A4F',
              whatsapp_number: '56987654321',
              activo: 1,
            };
          }
          return null;
        },
        async all() {
          if (/FROM parcelas/i.test(sql) && /WHERE CAST\(proyecto_id AS TEXT\) = CAST\(\? AS TEXT\)/i.test(sql)) {
            // Simulate mismatched legacy proyecto_id returning empty on filtered query
            return { results: [] };
          }
          if (/SELECT \*\s+FROM parcelas/i.test(sql) && !/WHERE/i.test(sql)) {
            return {
              results: [
                {
                  proyecto_id: null,
                  numero_lote: '45',
                  estado: 'Disponible',
                  precio_clp: 29900000,
                  precio_uf: 750,
                  superficie_m2: 5000,
                  updated_at: '2026-12-23T00:00:00Z',
                },
              ],
            };
          }
          if (/FROM proyectos/i.test(sql)) {
            return {
              results: [
                {
                  id: 1,
                  slug: 'amuley',
                  brand_name: 'Parcelas Amuley',
                  activo: 1,
                },
              ],
            };
          }
          return { results: [] };
        },
        async run() {
          return { success: true };
        },
      };
    },
  };

  const res = await onRequestGet({
    request: new Request('https://parcelasamuley.cl/api/proyecto?proyecto_id=1'),
    env: { DB: mockDb },
    data: {},
  });
  assert.equal(res.status, 200);
  const json = (await res.json()) as {
    proyecto_id: number;
    lotes: Array<{ numero_lote: string }>;
  };
  assert.equal(json.proyecto_id, 1);
  assert.equal(json.lotes.length, 1);
  assert.equal(json.lotes[0].numero_lote, '45');
  assert.ok(sqlCalls.some((q) => /FROM parcelas[\s\S]*WHERE CAST\(proyecto_id AS TEXT\) = CAST\(\? AS TEXT\)/i.test(q)));
  assert.ok(sqlCalls.some((q) => /FROM avances_obra[\s\S]*WHERE CAST\(proyecto_id AS TEXT\) = CAST\(\? AS TEXT\)/i.test(q)));
  assert.ok(sqlCalls.some((q) => /FROM documentos_legales[\s\S]*WHERE CAST\(proyecto_id AS TEXT\) = CAST\(\? AS TEXT\)/i.test(q)));
});

test('POST /api/admin/actualizar resolves TEXT id, slug in proyecto_id, and falls back to SELECT * FROM proyectos LIMIT 1', async () => {
  const { onRequestPost } = await import('../../functions/api/admin/actualizar.js');

  const sqlCalls: string[] = [];
  const makeMockDb = (mode: 'text-id' | 'slug' | 'fallback-empty-id') => ({
    prepare(sql: string) {
      sqlCalls.push(sql);
      return {
        bind(...args: unknown[]) {
          return {
            async first() {
              if (/FROM proyectos WHERE CAST\(id AS TEXT\) = CAST\(\? AS TEXT\) OR LOWER\(slug\) = LOWER\(\?\)/i.test(sql)) {
                const target = String(args[0] ?? '').toLowerCase();
                if (mode === 'text-id' && target === '1') {
                  return { id: '1', slug: 'amuley', brand_name: 'Amuley TEXT', brand_subtitle: 'Sub', brand_color: '#2D6A4F', whatsapp_number: '56987654321' };
                }
                if (mode === 'slug' && target === 'amuley-2') {
                  return { id: '2', slug: 'amuley-2', brand_name: 'Amuley II', brand_subtitle: 'Sub', brand_color: '#2D6A4F', whatsapp_number: '56987654321' };
                }
                return null;
              }
              if (/FROM proyectos WHERE CAST\(id AS TEXT\) = CAST\(\? AS TEXT\) LIMIT 1/i.test(sql)) {
                const target = String(args[0] ?? '');
                if (target === '1') return { id: '1', slug: 'amuley', brand_name: 'Amuley TEXT', brand_subtitle: 'Sub', brand_color: '#2D6A4F', whatsapp_number: '56987654321' };
                if (target === '2') return { id: '2', slug: 'amuley-2', brand_name: 'Amuley II', brand_subtitle: 'Sub', brand_color: '#2D6A4F', whatsapp_number: '56987654321' };
              }
              return null;
            },
            async all() {
              return { results: [] };
            },
            async run() {
              return { success: true };
            },
          };
        },
        async first() {
          if (mode === 'fallback-empty-id' && /SELECT \* FROM proyectos LIMIT 1/i.test(sql)) {
            return { id: '1', slug: 'amuley', brand_name: 'Amuley Fallback', brand_subtitle: 'Sub', brand_color: '#2D6A4F', whatsapp_number: '56987654321' };
          }
          return null;
        },
        async all() {
          return { results: [] };
        },
        async run() {
          return { success: true };
        },
      };
    },
  });

  const makeReq = (body: Record<string, unknown>) =>
    new Request('https://parcelasamuley.cl/api/admin/actualizar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

  // 1) TEXT id '1'
  const r1 = await onRequestPost({
    request: makeReq({ tipo: 'proyecto', proyecto_id: '1', brand_name: 'Amuley OK' }),
    env: { DB: makeMockDb('text-id') },
    data: { user: { email: 'admin@amuley.cl', rol: 'admin' } },
  });
  assert.equal(r1.status, 200);
  const j1 = (await r1.json()) as { ok: boolean; proyecto_id: number };
  assert.equal(j1.ok, true);
  assert.equal(j1.proyecto_id, 1);

  // 2) Slug received inside proyecto_id
  const r2 = await onRequestPost({
    request: makeReq({ tipo: 'proyecto', proyecto_id: 'amuley-2', brand_name: 'Amuley II OK' }),
    env: { DB: makeMockDb('slug') },
    data: { user: { email: 'admin@amuley.cl', rol: 'admin' } },
  });
  assert.equal(r2.status, 200);
  const j2 = (await r2.json()) as { ok: boolean; proyecto_id: number };
  assert.equal(j2.ok, true);
  assert.equal(j2.proyecto_id, 2);

  // 3) Empty proyecto_id falls back to SELECT * FROM proyectos LIMIT 1
  const r3 = await onRequestPost({
    request: makeReq({ tipo: 'proyecto', proyecto_id: '', brand_name: 'Amuley FB' }),
    env: { DB: makeMockDb('fallback-empty-id') },
    data: { user: { email: 'admin@amuley.cl', rol: 'admin' } },
  });
  assert.equal(r3.status, 200);
  const j3 = (await r3.json()) as { ok: boolean; proyecto_id: number };
  assert.equal(j3.ok, true);
  assert.equal(j3.proyecto_id, 1);

  assert.ok(sqlCalls.some((q) => /SELECT \* FROM proyectos LIMIT 1/i.test(q)));
});

test('SQL files in functions/ never use un-cast WHERE proyecto_id = ? or proyectos WHERE id = ? filters and wrangler.toml stays intact', async () => {
  const { readFileSync } = await import('node:fs');
  for (const filePath of [
    'functions/api/proyecto.js',
    'functions/api/admin/actualizar.js',
    'functions/api/admin/proyectos.js',
    'functions/api/leads.js',
    'functions/api/admin/generar-imagen.js',
  ]) {
    const content = readFileSync(filePath, 'utf8');
    assert.doesNotMatch(
      content,
      /WHERE[^`]*\bproyecto_id\s*=\s*\?/i,
      `${filePath} must use CAST(proyecto_id AS TEXT) = CAST(? AS TEXT)`
    );
    assert.doesNotMatch(
      content,
      /proyectos[\s\S]{0,160}WHERE[^`]*\bid\s*(!?=)\s*\?/i,
      `${filePath} must use CAST(id AS TEXT) = CAST(? AS TEXT) on proyectos`
    );
  }
  const wrangler = readFileSync('wrangler.toml', 'utf8');
  assert.match(wrangler, /binding\s*=\s*"AI"/);
  assert.match(wrangler, /bf1e9d2d-a616-4c34-9077-b86f07590be3/);
  assert.match(wrangler, /amuley-parcelas-media/);
});


