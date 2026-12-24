import assert from 'node:assert/strict';
import test from 'node:test';
import {
  formatSafePostventaDate,
  getSafeExpedienteDocumentos,
  isLoteMarkedSold,
  safeNormalizeExpediente,
  safeParseHitos,
  serializeSafeHitos,
} from './postventa';

test('safeParseHitos and serializeSafeHitos handle JSON strings, arrays, malformed strings, and null/undefined', () => {
  assert.deepEqual(safeParseHitos('[true,false,true]', 3), [true, false, true]);
  assert.deepEqual(safeParseHitos([true, 1], 3), [true, true, false]);
  assert.deepEqual(safeParseHitos('not-json', 2), [false, false]);
  assert.deepEqual(safeParseHitos(undefined, 2), [false, false]);
  assert.deepEqual(safeParseHitos(null, 3), [false, false, false]);
  assert.equal(serializeSafeHitos([true, false], 2), '[true,false]');
});

test('safeNormalizeExpediente merges partial server payloads with fallback snapshot without undefined crashes', () => {
  const fallback = {
    id: 42,
    proyecto_id: 1,
    numero_lote: '12',
    comprador_nombre: 'Juan Pérez',
    comprador_rut: '12.345.678-9',
    comprador_email: 'juan@ejemplo.cl',
    comprador_telefono: '+56911111111',
    precio_uf: 750,
    modalidad_pago: 'Contado' as const,
    estado_global: 'EN_NOTARIA' as const,
    fase1_notaria: '[true,false,false]',
    fase2_cbr: '[false,false,false]',
    fase3_sii: '[false,false]',
    fase4_entrega: '[false,false]',
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
  };

  // Server returned null/undefined expediente: fallback keeps UI intact
  const fromNull = safeNormalizeExpediente(null, fallback);
  assert.ok(fromNull);
  assert.equal(fromNull.id, 42);
  assert.equal(fromNull.numero_lote, '12');
  assert.equal(fromNull.fase1_notaria, '[true,false,false]');

  // Server returned partial payload with array hitos and malformed docs
  const partial = safeNormalizeExpediente(
    {
      id: 42,
      fase1_notaria: [true, true, false],
      documentos: [null, { id: 1, expediente_id: 42, tipo_documento: 'escritura_fea' }],
    },
    fallback
  );
  assert.ok(partial);
  assert.equal(partial.fase1_notaria, '[true,true,false]');
  assert.equal(partial.comprador_nombre, 'Juan Pérez');
  assert.equal(partial.documentos?.length, 1);

  // Completely invalid payloads return null cleanly
  assert.equal(safeNormalizeExpediente(null, null), null);
});

test('getSafeExpedienteDocumentos reads global or nested documentos safely without throwing', () => {
  const nestedDoc = {
    id: 9,
    proyecto_id: 1,
    expediente_id: 5,
    tipo_documento: 'caratula_cbr' as const,
    titulo: 'Carátula CBR',
    archivo_url: '/api/proyecto?media=x',
    nombre_archivo: 'caratula.pdf',
    updated_at: '2026-01-01T00:00:00.000Z',
  };
  assert.deepEqual(getSafeExpedienteDocumentos(null, undefined), []);
  assert.equal(
    getSafeExpedienteDocumentos({ id: 5, documentos: [nestedDoc] }, []).length,
    1
  );
  assert.equal(
    getSafeExpedienteDocumentos({ id: 5 }, [nestedDoc]).length,
    1
  );
});

test('isLoteMarkedSold accepts both Vendido and Vendida safely and formatSafePostventaDate guards invalid dates', () => {
  assert.equal(isLoteMarkedSold('Vendido'), true);
  assert.equal(isLoteMarkedSold('Vendida'), true);
  assert.equal(isLoteMarkedSold('Disponible'), false);
  assert.equal(isLoteMarkedSold(undefined), false);
  assert.equal(formatSafePostventaDate(undefined), 'Sin fecha');
  assert.equal(formatSafePostventaDate('invalid-date'), 'Sin fecha');
  assert.notEqual(formatSafePostventaDate('2026-05-10T12:00:00.000Z'), 'Sin fecha');
});
