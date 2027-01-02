import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildParcelasLabelPoints,
  buildRadarConePath,
  buildVisionConeGeoJson,
  clampPitchDeg,
  computeCompassHeading,
  computeParcelasBounds,
  computeTarget360Dimensions,
  getCardinalLabel,
  getLote360Photos,
  isSafe360MediaUrl,
  normalizeRecorridos360,
  normalizeYawDeg,
  projectHotspotToScreen,
  sanitize360Filename,
  screenToYawPitch,
  sortTourScenes,
  validateHotspotTargetInTour,
} from './tour360.ts';

test('computeTarget360Dimensions caps 8K equirectangular at 4096x2048 preserving 2:1', () => {
  const res = computeTarget360Dimensions(8192, 4096);
  assert.deepEqual(res, { width: 4096, height: 2048, resized: true });
});

test('computeTarget360Dimensions respects tall aspect ratio within bounds', () => {
  const res = computeTarget360Dimensions(6000, 4000);
  assert.equal(res.resized, true);
  assert.ok(res.width <= 4096);
  assert.ok(res.height <= 2048);
  assert.equal(res.width, 3072);
  assert.equal(res.height, 2048);
});

test('computeTarget360Dimensions never upscales smaller panoramas', () => {
  const res = computeTarget360Dimensions(2048, 1024);
  assert.deepEqual(res, { width: 2048, height: 1024, resized: false });
});

test('yaw normalization, pitch clamping, and compass heading with north_offset', () => {
  assert.equal(normalizeYawDeg(-30), 330);
  assert.equal(normalizeYawDeg(725), 5);
  assert.equal(clampPitchDeg(120), 82);
  assert.equal(clampPitchDeg(-95), -82);
  assert.equal(computeCompassHeading(350, 25), 15);
  assert.equal(getCardinalLabel(0), 'N');
  assert.equal(getCardinalLabel(90), 'E');
  assert.equal(getCardinalLabel(180), 'S');
  assert.equal(getCardinalLabel(270), 'O');
});

test('projectHotspotToScreen centers a hotspot straight ahead and hides behind camera', () => {
  const center = projectHotspotToScreen({
    hotspotYaw: 120,
    hotspotPitch: 0,
    cameraYaw: 120,
    cameraPitch: 0,
    fovDeg: 75,
    width: 1000,
    height: 600,
  });
  assert.equal(center.visible, true);
  assert.ok(Math.abs(center.x - 500) < 0.5);
  assert.ok(Math.abs(center.y - 300) < 0.5);

  const behind = projectHotspotToScreen({
    hotspotYaw: 300,
    hotspotPitch: 0,
    cameraYaw: 120,
    cameraPitch: 0,
    fovDeg: 75,
    width: 1000,
    height: 600,
  });
  assert.equal(behind.visible, false);
});

test('screenToYawPitch round-trips with projectHotspotToScreen', () => {
  const yaw = 42.5;
  const pitch = -11.2;
  const pt = projectHotspotToScreen({
    hotspotYaw: yaw,
    hotspotPitch: pitch,
    cameraYaw: 35,
    cameraPitch: -5,
    fovDeg: 75,
    width: 1200,
    height: 800,
  });
  assert.equal(pt.visible, true);
  const back = screenToYawPitch({
    x: pt.x,
    y: pt.y,
    cameraYaw: 35,
    cameraPitch: -5,
    fovDeg: 75,
    width: 1200,
    height: 800,
  });
  assert.ok(Math.abs(back.yaw - yaw) < 0.3);
  assert.ok(Math.abs(back.pitch - pitch) < 0.3);
});

test('buildRadarConePath and buildVisionConeGeoJson return valid shapes', () => {
  const svgPath = buildRadarConePath(50, 50, 35, 90, 60);
  assert.ok(svgPath.startsWith('M 50.00 50.00'));
  assert.ok(svgPath.endsWith('Z'));

  const feature = buildVisionConeGeoJson(-72.01, -34.39, 180, 70, 120);
  assert.equal(feature.type, 'Feature');
  assert.equal(feature.geometry.type, 'Polygon');
  const ring = feature.geometry.coordinates[0];
  assert.deepEqual(ring[0], ring[ring.length - 1]);
  assert.ok(ring.length >= 10);
});

test('isSafe360MediaUrl allows safe URLs and rejects javascript/data/protocol-relative', () => {
  assert.equal(isSafe360MediaUrl('/api/proyecto?media=proyectos%2F1%2Ftour360%2Fa.webp'), true);
  assert.equal(isSafe360MediaUrl('https://example.com/pano.jpg'), true);
  assert.equal(isSafe360MediaUrl('javascript:alert(1)'), false);
  assert.equal(isSafe360MediaUrl('//evil.com/x.jpg'), false);
  assert.equal(isSafe360MediaUrl(''), false);
});

test('sanitize360Filename strips traversal and accents and outputs .webp', () => {
  assert.equal(sanitize360Filename('../../Mirador Ñuble!.JPG'), 'Mirador_Nuble.webp');
  assert.equal(sanitize360Filename('   '), 'panorama_360.webp');
});

test('normalizeRecorridos360 enforces same-tour hotspots and sorts scenes', () => {
  const tours = normalizeRecorridos360([
    {
      id: 'tour_a',
      titulo: 'Entorno Costero',
      categoria: 'Entorno',
      descripcion: 'Puntos cercanos',
      escenas: [
        {
          id: 's2',
          orden: 2,
          titulo: 'Escena 2',
          descripcion_escena: '',
          url_360: '/a.webp',
          north_offset: 370,
          hotspots: [
            { id: 'h1', yaw: 10, pitch: 0, target_scene_id: 's1', label: 'Volver' },
            { id: 'h2', yaw: 20, pitch: 0, target_scene_id: 'otra_coleccion', label: 'Bloqueado' },
            { id: 'h3', yaw: 30, pitch: 0, target_scene_id: 's2', label: 'Self' },
          ],
        },
        {
          id: 's1',
          orden: 1,
          titulo: 'Escena 1',
          descripcion_escena: 'Inicio',
          url_360: '/b.webp',
          north_offset: -15,
          hotspots: [],
        },
      ],
    },
  ]);

  assert.equal(tours.length, 1);
  assert.deepEqual(
    sortTourScenes(tours[0].escenas).map((s) => s.id),
    ['s1', 's2']
  );
  assert.equal(tours[0].escenas[0].north_offset, 345);
  assert.equal(tours[0].escenas[1].north_offset, 10);
  assert.deepEqual(
    tours[0].escenas[1].hotspots.map((h) => h.target_scene_id),
    ['s1']
  );
  assert.equal(validateHotspotTargetInTour(tours[0], 's1', 's2'), true);
  assert.equal(validateHotspotTargetInTour(tours[0], 's1', 's1'), false);
  assert.equal(validateHotspotTargetInTour(tours[0], 's1', 'otra_coleccion'), false);
});

test('getLote360Photos prefers vista_360_fotos and falls back to vista_360_url', () => {
  const multi = getLote360Photos({
    numero_lote: '7',
    vista_360_url: '/legacy.jpg',
    vista_360_fotos: [
      { id: 'p1', titulo: 'Acceso', url_360: '/p1.webp', north_offset: 30 },
      { id: 'p2', titulo: 'Mirador', url_360: 'javascript:bad()', north_offset: 0 },
    ],
  });
  assert.equal(multi.length, 1);
  assert.equal(multi[0].url_360, '/p1.webp');

  const legacy = getLote360Photos({
    numero_lote: '7',
    vista_360_url: '/legacy.jpg',
  });
  assert.equal(legacy.length, 1);
  assert.equal(legacy[0].url_360, '/legacy.jpg');
});

test('computeParcelasBounds and buildParcelasLabelPoints handle Polygon, MultiPolygon and empty input', () => {
  assert.equal(computeParcelasBounds(null), null);
  assert.equal(computeParcelasBounds({ type: 'FeatureCollection', features: [] }), null);
  assert.deepEqual(buildParcelasLabelPoints(null).features, []);

  const fc = {
    type: 'FeatureCollection' as const,
    features: [
      {
        type: 'Feature' as const,
        properties: { numero_lote: ' 12 ' },
        geometry: {
          type: 'Polygon' as const,
          coordinates: [
            [
              [-71.99, -34.42],
              [-71.98, -34.42],
              [-71.98, -34.41],
              [-71.99, -34.41],
              [-71.99, -34.42],
            ],
          ],
        },
      },
      {
        type: 'Feature' as const,
        properties: { numero_lote: '15' },
        geometry: {
          type: 'MultiPolygon' as const,
          coordinates: [
            [
              [
                [-71.975, -34.405],
                [-71.97, -34.405],
                [-71.97, -34.4],
                [-71.975, -34.4],
                [-71.975, -34.405],
              ],
            ],
          ],
        },
      },
    ],
  };

  assert.deepEqual(computeParcelasBounds(fc), [
    [-71.99, -34.42],
    [-71.97, -34.4],
  ]);

  const labels = buildParcelasLabelPoints(fc);
  assert.equal(labels.features.length, 2);
  assert.equal(labels.features[0].properties.numero_lote, '12');
  assert.equal(labels.features[0].properties.labelIcon, 'admin-lot-label-12');
  assert.ok(Math.abs(labels.features[0].geometry.coordinates[0] - -71.985) < 1e-6);
  assert.ok(Math.abs(labels.features[0].geometry.coordinates[1] - -34.415) < 1e-6);
  assert.equal(labels.features[1].properties.numero_lote, '15');
  assert.ok(Math.abs(labels.features[1].geometry.coordinates[0] - -71.9725) < 1e-6);
  assert.ok(Math.abs(labels.features[1].geometry.coordinates[1] - -34.4025) < 1e-6);
});

