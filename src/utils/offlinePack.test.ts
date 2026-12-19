import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeEsriTileUrlsForBbox,
  computeGeoJsonBboxWithPadding,
  getProjectAccessCoordinates,
  lngLatToTileXY,
  OFFLINE_CACHE_KEY,
  readOfflineProyectoCache,
  saveOfflineProyectoCache,
} from './offlinePack.ts';
import type { ParcelaFeatureCollection } from '../types/parcela.ts';

const SAMPLE_GEOJSON: ParcelaFeatureCollection = {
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
  ],
};

test('lngLatToTileXY converts Pichilemu coordinates cleanly into Web Mercator tile indices', () => {
  const tile = lngLatToTileXY(-71.9857, -34.415, 15);
  assert.equal(tile.x, 9831);
  assert.equal(tile.y, 19723);
});

test('computeEsriTileUrlsForBbox generates Esri World Imagery URLs across zooms 14..17', () => {
  const bbox = computeGeoJsonBboxWithPadding(SAMPLE_GEOJSON, {}, 0.004);
  const tiles = computeEsriTileUrlsForBbox(bbox, [14, 15, 16, 17], 200);
  assert.ok(tiles.length >= 4);
  assert.ok(tiles.some((t) => t.z === 14));
  assert.ok(tiles.some((t) => t.z === 17));
  assert.match(
    tiles[0].url,
    /^https:\/\/server\.arcgisonline\.com\/ArcGIS\/rest\/services\/World_Imagery\/MapServer\/tile\/\d+\/\d+\/\d+$/
  );
});

test('saveOfflineProyectoCache and readOfflineProyectoCache round-trip project snapshot safely', () => {
  const mem = new Map<string, string>();
  const mockStorage = {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => {
      mem.set(k, v);
    },
  };

  const saved = saveOfflineProyectoCache(
    {
      proyecto: {
        config: {
          brand_name: 'Parcelas Amuley',
          brand_subtitle: 'Alto Ramírez, Pichilemu',
          brand_color: '#2D6A4F',
          whatsapp_number: '56987654321',
          project_desc: 'Desc',
          project_legal: 'Legal',
          cost_escritura: 690000,
          cost_agua: 3500000,
          cost_fosa: 1800000,
          cost_cerco: 3480000,
          centro_lat: -34.415,
          centro_lng: -71.9857,
        },
        lotes: [],
        avances: [],
        documentos_legales: [],
        geojson: SAMPLE_GEOJSON,
      },
      indicadores: {
        uf: { valor: 41566.06, fecha: '2026-12-17' },
        dolar: { valor: 1009.79, fecha: '2026-12-17' },
        fuente: 'mindicador.cl',
      },
    },
    mockStorage
  );

  assert.ok(saved);
  assert.ok(mem.has(`${OFFLINE_CACHE_KEY}_1`));
  const restored = readOfflineProyectoCache(mockStorage, 1);
  assert.equal(restored?.proyecto.config.brand_name, 'Parcelas Amuley');
  assert.equal(restored?.indicadores?.uf.valor, 41566.06);
  assert.equal(restored?.proyecto.geojson.features.length, 1);
  assert.equal(readOfflineProyectoCache(mockStorage, 2), null);
});

test('getProjectAccessCoordinates produces copyable coordinates and Google Maps / Waze URLs', () => {
  const coords = getProjectAccessCoordinates(SAMPLE_GEOJSON, {
    centro_lat: -34.415,
    centro_lng: -71.9857,
  });
  assert.equal(coords.formatted, '-34.41500, -71.98570');
  assert.ok(coords.googleMapsUrl.includes('-34.415,-71.9857'));
  assert.ok(coords.wazeUrl.includes('-34.415,-71.9857'));
});
