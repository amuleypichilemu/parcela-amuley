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
    'functions/_utils/postventa.js',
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

test('Consolidated Postventa actions in actualizar.js handle PRAGMA migration, CRUD, simultaneous lot update, R2 docs, and SQL errors', async () => {
  const { onRequestPost } = await import('../../functions/api/admin/actualizar.js');

  const expedientes: Array<Record<string, unknown>> = [];
  const documentos: Array<Record<string, unknown>> = [];
  const parcelas: Array<Record<string, unknown>> = [
    {
      id: 1,
      proyecto_id: '1',
      numero_lote: '7',
      estado: 'Reservado',
      fecha_reserva: '2026-12-20T00:00:00Z',
      precio_uf: 720,
      superficie_m2: 5000,
    },
  ];
  const r2Store = new Map<string, Uint8Array>();
  const alteredCols: string[] = [];
  const executedSqls: string[] = [];
  let forceSqlError = '';

  const mockBucket = {
    async put(key: string, data: Uint8Array) {
      r2Store.set(key, data);
    },
    async delete(key: string) {
      r2Store.delete(key);
    },
  };

  const mockDb = {
    async batch(stmts: Array<{ run: () => Promise<unknown> }>) {
      const results = [];
      for (const s of stmts) {
        results.push(await s.run());
      }
      return results;
    },
    prepare(sql: string) {
      const exec = (args: unknown[]) => ({
        async first() {
          executedSqls.push(sql);
          if (forceSqlError && /ventas_expedientes/i.test(sql) && /SELECT \*/i.test(sql)) {
            throw new Error(forceSqlError);
          }
          if (/FROM proyectos/i.test(sql)) {
            return { id: '1', slug: 'amuley', brand_name: 'Amuley', activo: 1 };
          }
          if (/SELECT \* FROM ventas_expedientes[\s\S]*LOWER\(numero_lote\)/i.test(sql)) {
            const matches = expedientes.filter(
              (e) =>
                String(e.proyecto_id) === String(args[0]) &&
                String(e.numero_lote).trim().toLowerCase() === String(args[1]).trim().toLowerCase()
            );
            matches.sort((a, b) => Number(b.id) - Number(a.id));
            return matches[0] || null;
          }
          if (/SELECT (id|\*) FROM ventas_expedientes[\s\S]*CAST\(id AS TEXT\)/i.test(sql)) {
            if (args.length === 1) {
              return expedientes.find((e) => String(e.id) === String(args[0])) || null;
            }
            return (
              expedientes.find(
                (e) =>
                  String(e.id) === String(args[0]) &&
                  String(e.proyecto_id) === String(args[1])
              ) || null
            );
          }
          if (/SELECT id, r2_key FROM ventas_documentos/i.test(sql)) {
            if (args.length === 3 && /tipo_documento/i.test(sql)) {
              return (
                documentos.find(
                  (d) =>
                    String(d.proyecto_id) === String(args[0]) &&
                    String(d.expediente_id) === String(args[1]) &&
                    String(d.tipo_documento) === String(args[2])
                ) || null
              );
            }
            if (args.length === 3) {
              return (
                documentos.find(
                  (d) =>
                    String(d.proyecto_id) === String(args[0]) &&
                    String(d.expediente_id) === String(args[1]) &&
                    String(d.id) === String(args[2])
                ) || null
              );
            }
            return documentos[0] || null;
          }
          return null;
        },
        async all() {
          executedSqls.push(sql);
          if (/PRAGMA table_info\(ventas_expedientes\)/i.test(sql)) {
            // Simulate legacy table missing fase4_entrega and comprador_email
            return {
              results: [
                { name: 'id' },
                { name: 'proyecto_id' },
                { name: 'numero_lote' },
                { name: 'comprador_nombre' },
                { name: 'comprador_rut' },
                { name: 'comprador_telefono' },
                { name: 'precio_uf' },
                { name: 'modalidad_pago' },
                { name: 'estado_global' },
                { name: 'fase1_notaria' },
                { name: 'fase2_cbr' },
                { name: 'fase3_sii' },
                { name: 'created_at' },
                { name: 'updated_at' },
              ],
            };
          }
          if (/PRAGMA table_info\(ventas_documentos\)/i.test(sql)) {
            return {
              results: [
                { name: 'id' },
                { name: 'proyecto_id' },
                { name: 'expediente_id' },
                { name: 'tipo_documento' },
                { name: 'titulo' },
                { name: 'archivo_url' },
                { name: 'r2_key' },
                { name: 'nombre_archivo' },
                { name: 'subido_por' },
                { name: 'updated_at' },
              ],
            };
          }
          if (/SELECT \* FROM ventas_expedientes/i.test(sql)) {
            return {
              results: expedientes.filter((e) => String(e.proyecto_id) === String(args[0])),
            };
          }
          if (/SELECT \* FROM ventas_documentos/i.test(sql)) {
            return {
              results: documentos.filter((d) => String(d.proyecto_id) === String(args[0])),
            };
          }
          if (/SELECT r2_key FROM ventas_documentos/i.test(sql)) {
            return {
              results: documentos.filter((d) => String(d.expediente_id) === String(args[1])),
            };
          }
          if (/SELECT \* FROM parcelas/i.test(sql)) {
            return { results: parcelas };
          }
          if (/PRAGMA table_info\(parcelas\)/i.test(sql)) {
            const cols = [
              { name: 'id' },
              { name: 'proyecto_id' },
              { name: 'numero_lote' },
              { name: 'estado' },
            ];
            if (alteredCols.some((q) => /ALTER TABLE parcelas ADD COLUMN fecha_venta/i.test(q))) {
              cols.push({ name: 'fecha_venta' });
            }
            return { results: cols };
          }
          return { results: [] };
        },
        async run() {
          executedSqls.push(sql);
          if (/ALTER TABLE (ventas_expedientes|parcelas) ADD COLUMN/i.test(sql)) {
            alteredCols.push(sql);
          } else if (/UPDATE parcelas[\s\S]*SET estado = 'Vendido'/i.test(sql)) {
            let changes = 0;
            if (/fecha_venta/i.test(sql)) {
              const fechaVenta = args[0];
              const proyArg = args[2];
              const numArg = args[3];
              const target = parcelas.find(
                (p) =>
                  String(p.proyecto_id) === String(proyArg) &&
                  String(p.numero_lote).trim().toLowerCase() === String(numArg).trim().toLowerCase()
              );
              if (target) {
                target.estado = 'Vendido';
                target.fecha_venta = fechaVenta;
                target.fecha_reserva = null;
                changes = 1;
              }
            } else {
              const proyArg = /CAST\(id AS TEXT\)/i.test(sql) ? args[2] : args[1];
              const numOrIdArg = /CAST\(id AS TEXT\)/i.test(sql) ? args[1] : args[2];
              const target = parcelas.find(
                (p) =>
                  String(p.proyecto_id) === String(proyArg) &&
                  (/CAST\(id AS TEXT\)/i.test(sql)
                    ? String(p.id) === String(numOrIdArg)
                    : String(p.numero_lote).trim().toLowerCase() === String(numOrIdArg).trim().toLowerCase())
              );
              if (target) {
                target.estado = 'Vendido';
                if (/fecha_reserva = NULL/i.test(sql)) target.fecha_reserva = null;
                changes = 1;
              }
            }
            return { success: true, meta: { changes } };
          } else if (/INSERT INTO ventas_expedientes/i.test(sql)) {
            const newId = 100 + expedientes.length + 1;
            expedientes.push({
              id: newId,
              proyecto_id: args[0],
              numero_lote: args[1],
              comprador_nombre: args[2],
              comprador_rut: args[3],
              comprador_email: args[4],
              comprador_telefono: args[5],
              precio_uf: args[6],
              modalidad_pago: args[7],
              estado_global: args[8],
              fase1_notaria: args[9],
              fase2_cbr: args[10],
              fase3_sii: args[11],
              fase4_entrega: args[12],
              created_at: args[13],
              updated_at: args[14],
            });
            return { success: true, meta: { last_row_id: 0, changes: 1 } };
          } else if (/UPDATE ventas_expedientes[\s\S]*fase1_notaria/i.test(sql)) {
            const target = expedientes.find((e) => String(e.id) === String(args[6]));
            if (target) {
              target.fase1_notaria = args[0];
              target.fase2_cbr = args[1];
              target.fase3_sii = args[2];
              target.fase4_entrega = args[3];
              target.estado_global = args[4];
              target.updated_at = args[5];
              return { success: true, meta: { changes: 1 } };
            }
            return { success: true, meta: { changes: 0 } };
          } else if (/INSERT INTO ventas_documentos/i.test(sql)) {
            assert.doesNotMatch(sql, /ON CONFLICT/i, 'ventas_documentos insert must not rely on ON CONFLICT');
            documentos.push({
              id: documentos.length + 1,
              proyecto_id: args[0],
              expediente_id: args[1],
              tipo_documento: args[2],
              titulo: args[3],
              archivo_url: args[4],
              r2_key: args[5],
              nombre_archivo: args[6],
              subido_por: args[7],
              updated_at: args[8],
            });
          } else if (/UPDATE ventas_documentos/i.test(sql)) {
            const target = documentos.find((d) => String(d.id) === String(args[6]));
            if (target) {
              target.titulo = args[0];
              target.archivo_url = args[1];
              target.r2_key = args[2];
              target.nombre_archivo = args[3];
              target.subido_por = args[4];
              target.updated_at = args[5];
            }
          } else if (/DELETE FROM ventas_documentos/i.test(sql) && args.length === 3) {
            const idx = documentos.findIndex((d) => String(d.id) === String(args[2]));
            if (idx !== -1) documentos.splice(idx, 1);
          } else if (/DELETE FROM ventas_documentos[\s\S]*expediente_id/i.test(sql) && args.length === 2) {
            for (let i = documentos.length - 1; i >= 0; i--) {
              if (String(documentos[i].expediente_id) === String(args[1])) {
                documentos.splice(i, 1);
              }
            }
          } else if (/DELETE FROM ventas_expedientes/i.test(sql)) {
            const idx = expedientes.findIndex((e) => String(e.id) === String(args[0]));
            if (idx !== -1) expedientes.splice(idx, 1);
          }
          return { success: true };
        },
      });
      return {
        bind: (...args: unknown[]) => exec(args),
        ...exec([]),
      };
    },
  };

  const user = { email: 'admin@amuley.cl', rol: 'admin' };
  const env = { DB: mockDb, MEDIA_BUCKET: mockBucket };
  const callActualizar = (payload: Record<string, unknown>) =>
    onRequestPost({
      request: new Request('https://parcelasamuley.cl/api/admin/actualizar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }),
      env,
      data: { user },
    });

  // 1) Create expediente + auto-migrate missing columns (incl. parcelas.fecha_venta) + mark parcel 'Vendido'
  const createRes = await callActualizar({
    tipo: 'postventa_create',
    proyecto_id: '1',
    parcela_id: 1,
    numero_lote: '7',
    comprador_nombre: 'Ana Soto',
    precio_uf: 720,
    modalidad_pago: 'Contado',
  });
  assert.equal(createRes.status, 200);
  const created = (await createRes.json()) as {
    ok: boolean;
    expediente: { id: number; numero_lote: string; documentos?: unknown[] };
    lotes: Array<{ numero_lote: string; estado: string; fecha_venta?: string | null }>;
  };
  assert.equal(created.ok, true);
  assert.equal(created.expediente.id, 101);
  assert.equal(created.expediente.numero_lote, '7');
  assert.equal(Array.isArray(created.expediente.documentos), true);
  assert.equal(parcelas[0].estado, 'Vendido');
  assert.equal(parcelas[0].fecha_reserva, null);
  assert.ok(parcelas[0].fecha_venta);
  assert.equal(created.lotes[0].estado, 'Vendido');
  assert.ok(executedSqls.some((q) => /ORDER BY id DESC[\s\S]*LIMIT 1/i.test(q)));
  assert.ok(executedSqls.some((q) => /fecha_reserva = NULL/i.test(q)));
  assert.ok(alteredCols.some((q) => /comprador_email/i.test(q)));
  assert.ok(alteredCols.some((q) => /fase4_entrega/i.test(q)));
  assert.ok(alteredCols.some((q) => /fecha_venta/i.test(q)));

  // 2) List expedientes
  const listRes = await callActualizar({ tipo: 'postventa_list', proyecto_id: '1' });
  assert.equal(listRes.status, 200);
  const listed = (await listRes.json()) as { ok: boolean; expedientes: unknown[] };
  assert.equal(listed.expedientes.length, 1);

  // 3) Update all 10 hitos + estado_global (re-reads fresh row from D1)
  const updRes = await callActualizar({
    tipo: 'postventa_update',
    proyecto_id: '1',
    id: created.expediente.id,
    fase1_notaria: [true, true, false],
    fase2_cbr: [true, false, false],
    fase3_sii: [false, true],
    fase4_entrega: [false, false],
    estado_global: 'EN_CBR',
  });
  assert.equal(updRes.status, 200);
  const updated = (await updRes.json()) as {
    ok: boolean;
    expediente: {
      id: number;
      numero_lote: string;
      estado_global: string;
      fase1_notaria: string;
      fase2_cbr: string;
      fase3_sii: string;
      fase4_entrega: string;
      documentos?: unknown[];
    };
    documentos?: unknown[];
  };
  assert.equal(updated.expediente.id, 101);
  assert.equal(updated.expediente.numero_lote, '7');
  assert.equal(updated.expediente.estado_global, 'EN_CBR');
  assert.equal(updated.expediente.fase1_notaria, '[true,true,false]');
  assert.equal(updated.expediente.fase2_cbr, '[true,false,false]');
  assert.equal(updated.expediente.fase3_sii, '[false,true]');
  assert.equal(updated.expediente.fase4_entrega, '[false,false]');
  assert.equal(Array.isArray(updated.expediente.documentos), true);
  assert.equal(Array.isArray(updated.documentos), true);

  // Confirm reload (postventa_list) retains all marked hitos
  const reloadRes = await callActualizar({ tipo: 'postventa_list', proyecto_id: '1' });
  const reloaded = (await reloadRes.json()) as {
    ok: boolean;
    expedientes: Array<{ fase1_notaria: string; fase2_cbr: string; fase3_sii: string }>;
  };
  assert.equal(reloaded.expedientes[0].fase1_notaria, '[true,true,false]');
  assert.equal(reloaded.expedientes[0].fase2_cbr, '[true,false,false]');
  assert.equal(reloaded.expedientes[0].fase3_sii, '[false,true]');

  // 3b) Fallback lookup by (proyecto_id, numero_lote) when id does not match
  const fallbackUpdRes = await callActualizar({
    tipo: 'postventa_update',
    proyecto_id: '1',
    id: 99999,
    numero_lote: ' 7 ',
    fase1_notaria: [true, true, true],
    fase2_cbr: [true, false, false],
    fase3_sii: [false, true],
    fase4_entrega: [false, false],
    estado_global: 'EN_CBR',
  });
  assert.equal(fallbackUpdRes.status, 200);
  const fallbackUpdated = (await fallbackUpdRes.json()) as {
    ok: boolean;
    expediente: { id: number; fase1_notaria: string };
  };
  assert.equal(fallbackUpdated.ok, true);
  assert.equal(fallbackUpdated.expediente.id, 101);
  assert.equal(fallbackUpdated.expediente.fase1_notaria, '[true,true,true]');

  // 4) Upload PDF (no ON CONFLICT)
  const docRes = await callActualizar({
    tipo: 'postventa_doc_upload',
    proyecto_id: '1',
    expediente_id: created.expediente.id,
    tipo_documento: 'escritura_fea',
    filename: 'escritura.pdf',
    base64Data: btoa('%PDF-1.4 fake'),
  });
  assert.equal(docRes.status, 200);
  const uploaded = (await docRes.json()) as { ok: boolean; documentos: Array<{ id: number }> };
  assert.equal(uploaded.documentos.length, 1);
  assert.equal(r2Store.size, 1);

  // 5) Delete PDF
  const delDocRes = await callActualizar({
    tipo: 'postventa_doc_delete',
    proyecto_id: '1',
    expediente_id: created.expediente.id,
    doc_id: uploaded.documentos[0].id,
  });
  assert.equal(delDocRes.status, 200);
  const afterDelDoc = (await delDocRes.json()) as { ok: boolean; documentos: unknown[] };
  assert.equal(afterDelDoc.documentos.length, 0);
  assert.equal(r2Store.size, 0);

  // 6) Re-upload then delete whole expediente (cleans R2 + D1)
  await callActualizar({
    tipo: 'postventa_doc_upload',
    proyecto_id: '1',
    expediente_id: created.expediente.id,
    tipo_documento: 'escritura_fea',
    filename: 'escritura2.pdf',
    base64Data: btoa('%PDF-1.4 fake2'),
  });
  assert.equal(r2Store.size, 1);

  const delRes = await callActualizar({
    tipo: 'postventa_delete',
    proyecto_id: '1',
    id: created.expediente.id,
  });
  assert.equal(delRes.status, 200);
  const deleted = (await delRes.json()) as { ok: boolean; expedientes: unknown[]; documentos: unknown[] };
  assert.equal(deleted.expedientes.length, 0);
  assert.equal(deleted.documentos.length, 0);
  assert.equal(r2Store.size, 0);

  // 7) Exact SQL error surfaced in { error: detail }
  forceSqlError = 'D1_ERROR: no such column: comprador_rut';
  const errRes = await callActualizar({
    tipo: 'postventa_create',
    proyecto_id: '1',
    numero_lote: '8',
    comprador_nombre: 'Error Test',
  });
  assert.equal(errRes.status, 500);
  const errJson = (await errRes.json()) as { error: string; detail: string };
  assert.match(errJson.error, /no such column: comprador_rut/);
  assert.equal(errJson.error, errJson.detail);
});




