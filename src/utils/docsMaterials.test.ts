import test from 'node:test';
import assert from 'node:assert/strict';
import { MANUAL_OPERATIVO_SECTIONS } from './manualOperativoPdf';

test('MANUAL_OPERATIVO_SECTIONS has all 10 sections covering all system modules', () => {
  assert.equal(MANUAL_OPERATIVO_SECTIONS.length, 10);
  const codes = MANUAL_OPERATIVO_SECTIONS.map((s) => s.code);
  assert.deepEqual(codes, ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j']);
});

test('Section b covers Mapa Ampliable con barra lateral translúcida', () => {
  const secB = MANUAL_OPERATIVO_SECTIONS.find((s) => s.code === 'b');
  assert.ok(secB);
  const mapBullet = secB.blocks.flatMap((b) => b.bullets).find((txt) => /Ampliar Mapa|barra lateral/i.test(txt));
  assert.ok(mapBullet, 'Section b must document expanded map with translucent sidebar');
});

test('Section e covers Carpeta Legal DL 3.516 with lead capture before public download', () => {
  const secE = MANUAL_OPERATIVO_SECTIONS.find((s) => s.code === 'e');
  assert.ok(secE);
  assert.match(secE.title, /Carpeta Legal Inteligente/i);
  const leadBullet = secE.blocks.flatMap((b) => b.bullets).find((txt) => /lead|prospecto|WhatsApp/i.test(txt));
  assert.ok(leadBullet, 'Section e must mention mandatory lead capture');
});

test('Section f covers Gestor de Contenido Total', () => {
  const secF = MANUAL_OPERATIVO_SECTIONS.find((s) => s.code === 'f');
  assert.ok(secF);
  assert.match(secF.title, /Gestor de Contenido Total/i);
  assert.match(secF.summary, /portada|conectividad|garantías|textos/i);
});

test('Section g covers Estudio Visual Dual (Fotos Reales + Workers AI)', () => {
  const secG = MANUAL_OPERATIVO_SECTIONS.find((s) => s.code === 'g');
  assert.ok(secG);
  assert.match(secG.title, /Estudio Visual Dual/i);
  const aiBullet = secG.blocks.flatMap((b) => b.bullets).find((txt) => /Workers AI|flux-1-schnell/i.test(txt));
  assert.ok(aiBullet, 'Section g must cover Cloudflare Workers AI flux-1-schnell');
});

test('Section h covers Modo Terreno Offline PWA and commercial operations', () => {
  const secH = MANUAL_OPERATIVO_SECTIONS.find((s) => s.code === 'h');
  assert.ok(secH);
  assert.match(secH.title, /Modo Terreno Offline|Operación Comercial/i);
  const offlineBullet = secH.blocks.flatMap((b) => b.bullets).find((txt) => /Modo Terreno Offline|GPS/i.test(txt));
  assert.ok(offlineBullet, 'Section h must document offline mode for field tours');
});

test('Section i covers Videos Promocionales Adaptativos (YouTube)', () => {
  const secI = MANUAL_OPERATIVO_SECTIONS.find((s) => s.code === 'i');
  assert.ok(secI);
  assert.match(secI.title, /Videos Promocionales/i);
  const ytBullets = secI.blocks.flatMap((b) => b.bullets).join(' ');
  assert.match(ytBullets, /youtube-nocookie\.com/i);
  assert.match(ytBullets, /9:16/);
  assert.match(ytBullets, /videos_promocionales_json/);
});

test('Section j covers Postventa y Escrituras (4 fases, 10 hitos, R2)', () => {
  const secJ = MANUAL_OPERATIVO_SECTIONS.find((s) => s.code === 'j');
  assert.ok(secJ);
  assert.match(secJ.title, /Postventa/i);
  const joined = secJ.blocks.flatMap((b) => b.bullets).join(' ');
  assert.match(joined, /Vendida/i);
  assert.match(joined, /10 Hitos|10 hitos/i);
  assert.match(joined, /F2890/);
  assert.match(joined, /ventas_expedientes/);
  assert.match(joined, /ventas_documentos/);
});
