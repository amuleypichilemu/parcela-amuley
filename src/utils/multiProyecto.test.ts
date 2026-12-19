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
