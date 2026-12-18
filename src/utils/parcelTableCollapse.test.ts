import test from 'node:test';
import assert from 'node:assert/strict';
import type { LoteRecord } from '../types/parcela';
import {
  DEFAULT_COLLAPSED_LOTE_LIMIT,
  getComparePopupButtonText,
  getVisibleTableLotes,
  shouldAutoExpandTable,
} from './parcelTableCollapse';

function makeDummyLotes(count: number): LoteRecord[] {
  return Array.from({ length: count }, (_, idx) => ({
    numero_lote: String(idx + 1),
    rol_sii: `1234-${idx + 1}`,
    estado: 'Disponible',
    precio_clp: 25000000,
    precio_uf: 650,
    superficie_m2: 5000,
    superficie_util_m2: 5000,
    superficie_servidumbre_m2: 0,
    orientacion: 'Norte',
    topografia: 'Planicie suave',
    cota_min_m: 140,
    cota_max_m: 145,
    pendiente_pct: 4.0,
    rol_propio: true,
    vista_360_url: '',
    notas: '',
    updated_at: '2026-12-17T00:00:00.000Z',
  }));
}

test('getVisibleTableLotes collapses lists over 6 rows when not expanded', () => {
  const lots = makeDummyLotes(14);
  const collapsed = getVisibleTableLotes(lots, false);
  assert.equal(collapsed.isCollapsible, true);
  assert.equal(collapsed.visibleLotes.length, DEFAULT_COLLAPSED_LOTE_LIMIT);
  assert.equal(collapsed.hiddenCount, 8);

  const expanded = getVisibleTableLotes(lots, true);
  assert.equal(expanded.isCollapsible, true);
  assert.equal(expanded.visibleLotes.length, 14);
  assert.equal(expanded.hiddenCount, 0);
});

test('getVisibleTableLotes does not mark <= 6 rows as collapsible', () => {
  const lots = makeDummyLotes(6);
  const res = getVisibleTableLotes(lots, false);
  assert.equal(res.isCollapsible, false);
  assert.equal(res.visibleLotes.length, 6);
  assert.equal(res.hiddenCount, 0);
});

test('shouldAutoExpandTable detects search query or non-default filters', () => {
  assert.equal(
    shouldAutoExpandTable({ query: '', estadoFilter: 'Todos', tipoFilter: 'Todas' }),
    false
  );
  assert.equal(
    shouldAutoExpandTable({ query: '   ', estadoFilter: 'Todos', tipoFilter: 'Todas' }),
    false
  );
  assert.equal(
    shouldAutoExpandTable({ query: '12', estadoFilter: 'Todos', tipoFilter: 'Todas' }),
    true
  );
  assert.equal(
    shouldAutoExpandTable({ query: '', estadoFilter: 'Disponible', tipoFilter: 'Todas' }),
    true
  );
  assert.equal(
    shouldAutoExpandTable({ query: '', estadoFilter: 'Todos', tipoFilter: 'Bosque Nativo' }),
    true
  );
});

test('getComparePopupButtonText returns exact required labels', () => {
  assert.equal(getComparePopupButtonText(false, 0), '⚖️ Agregar a Comparativa');
  assert.equal(getComparePopupButtonText(false, 3), '⚖️ Agregar a Comparativa');
  assert.equal(getComparePopupButtonText(true, 1), '✓ En Comparativa (1/6)');
  assert.equal(getComparePopupButtonText(true, 6), '✓ En Comparativa (6/6)');
});
