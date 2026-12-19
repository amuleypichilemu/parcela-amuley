import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeSelectedLoteCameraTarget,
  getLotStatusDotColor,
  getPolygonSelectionStyle,
  MAPLIBRE_3D_CAMERA_CONFIG,
  MAPLIBRE_PARCEL_FOCUS_FIT_OPTIONS,
  MAPLIBRE_SATELLITE_SOURCE_CONFIG,
  sortLotesNumerically,
} from './fullscreenLotRail.ts';
import type { LoteRecord, ParcelaFeatureCollection } from '../types/parcela.ts';

function makeLote(numero: string, estado: LoteRecord['estado']): LoteRecord {
  return {
    numero_lote: numero,
    rol_sii: '123-4',
    estado,
    precio_uf: 650,
    precio_clp: 25900000,
    precio_modo_master: 'uf',
    superficie_m2: 5000,
    superficie_util_m2: 4700,
    superficie_servidumbre_m2: 300,
    orientacion: 'Poniente',
    topografia: 'Loma suave',
    cota_min_m: 110,
    cota_max_m: 125,
    pendiente_pct: 6,
    rol_propio: true,
    vista_360_url: '',
    notas: '',
    updated_at: '2026-12-17T00:00:00.000Z',
  };
}

test('sortLotesNumerically sorts lot numbers in natural numerical order (#1, #2, ..., #10, #45)', () => {
  const input = [
    makeLote('10', 'Disponible'),
    makeLote('2', 'Reservado'),
    makeLote('45', 'Vendido'),
    makeLote('1', 'Disponible'),
    makeLote('11', 'Disponible'),
  ];
  const sorted = sortLotesNumerically(input);
  assert.deepEqual(
    sorted.map((l) => l.numero_lote),
    ['1', '2', '10', '11', '45']
  );
});

test('getLotStatusDotColor maps Disponible, Reservada, and Vendida to exact palette hex codes', () => {
  assert.equal(getLotStatusDotColor('Disponible'), '#22C55E');
  assert.equal(getLotStatusDotColor('Reservado'), '#EAB308');
  assert.equal(getLotStatusDotColor('Vendido'), '#EF4444');
});

test('computeSelectedLoteCameraTarget computes real polygon bounds and center for a selected lot', () => {
  const geojson: ParcelaFeatureCollection = {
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
              [-71.9855, -34.4153],
              [-71.9865, -34.4153],
              [-71.9865, -34.4145],
            ],
          ],
        },
      },
      {
        type: 'Feature',
        properties: { numero_lote: '12' },
        geometry: {
          type: 'Polygon',
          coordinates: [
            [
              [-71.984, -34.416],
              [-71.983, -34.416],
              [-71.983, -34.417],
              [-71.984, -34.417],
              [-71.984, -34.416],
            ],
          ],
        },
      },
    ],
  };

  const target = computeSelectedLoteCameraTarget(geojson, '12');
  assert.ok(target);
  assert.deepEqual(target.bounds, [
    [-71.984, -34.417],
    [-71.983, -34.416],
  ]);
  assert.ok(Math.abs(target.center[0] - -71.9835) < 1e-6);
  assert.ok(Math.abs(target.center[1] - -34.4165) < 1e-6);
  assert.equal(computeSelectedLoteCameraTarget(geojson, '999'), null);
});

test('getPolygonSelectionStyle boosts selected parcel and dims non-selected parcels', () => {
  const selected = getPolygonSelectionStyle(true, true, '#15803D');
  assert.equal(selected.isSelected, true);
  assert.equal(selected.isDimmed, false);
  assert.equal(selected.lineWidth, 4);
  assert.equal(selected.strokeColor, '#34D399');
  assert.ok(selected.fillOpacity > 0.5);

  const dimmed = getPolygonSelectionStyle(false, true, '#15803D');
  assert.equal(dimmed.isSelected, false);
  assert.equal(dimmed.isDimmed, true);
  assert.ok(dimmed.fillOpacity < 0.25);
  assert.ok(dimmed.lineOpacity < 0.6);

  const idle = getPolygonSelectionStyle(false, false, '#15803D');
  assert.equal(idle.isSelected, false);
  assert.equal(idle.isDimmed, false);
  assert.equal(idle.fillOpacity, 0.36);
});

test('MapLibre satellite source caps requests at maxzoom 17 with tileSize 256 and 3D pitch uses 65° / maxPitch 85°', () => {
  assert.equal(MAPLIBRE_SATELLITE_SOURCE_CONFIG.maxzoom, 17);
  assert.equal(MAPLIBRE_SATELLITE_SOURCE_CONFIG.tileSize, 256);
  assert.equal(MAPLIBRE_3D_CAMERA_CONFIG.pitch, 65);
  assert.equal(MAPLIBRE_3D_CAMERA_CONFIG.maxPitch, 85);
  assert.equal(MAPLIBRE_PARCEL_FOCUS_FIT_OPTIONS.maxZoom, 16.6);
  assert.equal(MAPLIBRE_PARCEL_FOCUS_FIT_OPTIONS.padding, 110);
});
