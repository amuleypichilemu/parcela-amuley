import assert from 'node:assert/strict';
import test from 'node:test';
import {
  cleanSuggestedTitle,
  detect360ImageGps,
  extractCoordsFromFilename,
  extractExifGpsFromBuffer,
  parseManualCoordsInput,
} from './gps360.ts';

function buildMinimalJpegWithGpsExif(
  latDeg: number,
  latMin: number,
  latSec: number,
  latRef: 'N' | 'S',
  lngDeg: number,
  lngMin: number,
  lngSec: number,
  lngRef: 'E' | 'W',
  littleEndian = true
): ArrayBuffer {
  // TIFF layout:
  // 0..7: header (II/MM, 0x002A, IFD0 offset = 8)
  // 8..25: IFD0 (1 entry = tag 0x8825 GPSInfo pointer -> offset 26)
  // 26..79: GPS IFD (4 entries: LatRef, Lat, LngRef, Lng; next IFD = 0)
  // 80..103: Lat rationals (3 x 8 bytes)
  // 104..127: Lng rationals (3 x 8 bytes)
  const tiffSize = 128;
  const app1PayloadSize = 6 + tiffSize; // "Exif\0\0" + TIFF
  const totalSize = 2 + 2 + 2 + app1PayloadSize + 2; // SOI + APP1 marker + len + payload + EOI
  const buf = new ArrayBuffer(totalSize);
  const view = new DataView(buf);
  const bytes = new Uint8Array(buf);

  // SOI
  view.setUint16(0, 0xffd8, false);
  // APP1
  view.setUint16(2, 0xffe1, false);
  view.setUint16(4, app1PayloadSize + 2, false);
  // "Exif\0\0"
  bytes.set([0x45, 0x78, 0x69, 0x66, 0x00, 0x00], 6);

  const t = 12; // TIFF start
  view.setUint16(t + 0, littleEndian ? 0x4949 : 0x4d4d, false);
  view.setUint16(t + 2, 0x002a, littleEndian);
  view.setUint32(t + 4, 8, littleEndian);

  // IFD0 at t+8
  view.setUint16(t + 8, 1, littleEndian);
  view.setUint16(t + 10, 0x8825, littleEndian); // GPSInfoIFDPointer
  view.setUint16(t + 12, 4, littleEndian); // LONG
  view.setUint32(t + 14, 1, littleEndian);
  view.setUint32(t + 18, 26, littleEndian); // GPS IFD offset
  view.setUint32(t + 22, 0, littleEndian); // Next IFD = 0

  // GPS IFD at t+26 (count=4 -> 2 + 4*12 + 4 = 54 bytes -> ends at 80)
  view.setUint16(t + 26, 4, littleEndian);

  // Entry 0: LatRef (0x0001, ASCII, 2)
  view.setUint16(t + 28, 0x0001, littleEndian);
  view.setUint16(t + 30, 2, littleEndian);
  view.setUint32(t + 32, 2, littleEndian);
  view.setUint8(t + 36, latRef.charCodeAt(0));
  view.setUint8(t + 37, 0);

  // Entry 1: Lat (0x0002, RATIONAL, 3 -> offset 80)
  view.setUint16(t + 40, 0x0002, littleEndian);
  view.setUint16(t + 42, 5, littleEndian);
  view.setUint32(t + 44, 3, littleEndian);
  view.setUint32(t + 48, 80, littleEndian);

  // Entry 2: LngRef (0x0003, ASCII, 2)
  view.setUint16(t + 52, 0x0003, littleEndian);
  view.setUint16(t + 54, 2, littleEndian);
  view.setUint32(t + 56, 2, littleEndian);
  view.setUint8(t + 60, lngRef.charCodeAt(0));
  view.setUint8(t + 61, 0);

  // Entry 3: Lng (0x0004, RATIONAL, 3 -> offset 104)
  view.setUint16(t + 64, 0x0004, littleEndian);
  view.setUint16(t + 66, 5, littleEndian);
  view.setUint32(t + 68, 3, littleEndian);
  view.setUint32(t + 72, 104, littleEndian);

  view.setUint32(t + 76, 0, littleEndian);

  const writeRat = (off: number, num: number, den: number) => {
    view.setUint32(t + off, num, littleEndian);
    view.setUint32(t + off + 4, den, littleEndian);
  };
  writeRat(80, latDeg, 1);
  writeRat(88, latMin, 1);
  writeRat(96, Math.round(latSec * 100), 100);
  writeRat(104, lngDeg, 1);
  writeRat(112, lngMin, 1);
  writeRat(120, Math.round(lngSec * 100), 100);

  // EOI
  view.setUint16(totalSize - 2, 0xffd9, false);
  return buf;
}

test('extractExifGpsFromBuffer reads JPEG GPS coordinates (little-endian and big-endian)', () => {
  const le = buildMinimalJpegWithGpsExif(34, 28, 49.33, 'S', 71, 57, 33.34, 'W', true);
  const resLe = extractExifGpsFromBuffer(le);
  assert.ok(resLe);
  assert.ok(Math.abs(resLe.lat - -34.480369) < 0.0001);
  assert.ok(Math.abs(resLe.lng - -71.959261) < 0.0001);

  const be = buildMinimalJpegWithGpsExif(34, 24, 53.28, 'S', 71, 59, 8.88, 'W', false);
  const resBe = extractExifGpsFromBuffer(be);
  assert.ok(resBe);
  assert.ok(Math.abs(resBe.lat - -34.4148) < 0.0001);
  assert.ok(Math.abs(resBe.lng - -71.9858) < 0.0001);
});

test('extractExifGpsFromBuffer safely handles WebP EXIF chunk and malformed buffers', () => {
  const jpeg = new Uint8Array(buildMinimalJpegWithGpsExif(34, 28, 49.33, 'S', 71, 57, 33.34, 'W', true));
  const tiff = jpeg.slice(12, 12 + 128);
  const webpSize = 12 + 8 + tiff.length;
  const webp = new ArrayBuffer(webpSize);
  const wView = new DataView(webp);
  const wBytes = new Uint8Array(webp);
  wBytes.set([0x52, 0x49, 0x46, 0x46], 0); // RIFF
  wView.setUint32(4, webpSize - 8, true);
  wBytes.set([0x57, 0x45, 0x42, 0x50], 8); // WEBP
  wBytes.set([0x45, 0x58, 0x49, 0x46], 12); // EXIF
  wView.setUint32(16, tiff.length, true);
  wBytes.set(tiff, 20);

  const res = extractExifGpsFromBuffer(webp);
  assert.ok(res);
  assert.ok(Math.abs(res.lat - -34.480369) < 0.0001);
  assert.ok(Math.abs(res.lng - -71.959261) < 0.0001);

  assert.equal(extractExifGpsFromBuffer(new ArrayBuffer(0)), null);
  assert.equal(extractExifGpsFromBuffer(new ArrayBuffer(32)), null);
});

test('extractCoordsFromFilename parses comma, underscore and parenthesized coords and cleans title', () => {
  const a = extractCoordsFromFilename('Mirador_Principal_-34.48037,-71.95926.jpg');
  assert.equal(a.lat, -34.48037);
  assert.equal(a.lng, -71.95926);
  assert.equal(a.suggestedTitle, 'Mirador Principal');

  const b = extractCoordsFromFilename('Camino_Acceso_-34.48037_-71.95926.webp');
  assert.equal(b.lat, -34.48037);
  assert.equal(b.lng, -71.95926);
  assert.equal(b.suggestedTitle, 'Camino Acceso');

  const c = extractCoordsFromFilename('Parroquia Ciruelos (-34.48037, -71.95926).jpg');
  assert.equal(c.lat, -34.48037);
  assert.equal(c.lng, -71.95926);
  assert.equal(c.suggestedTitle, 'Parroquia Ciruelos');

  const none = extractCoordsFromFilename('drone_4096_2048_2026.jpg');
  assert.equal(none.lat, null);
  assert.equal(none.lng, null);
  assert.equal(cleanSuggestedTitle('drone_4096_2048_2026.jpg'), 'drone 4096 2048 2026');
});

test('parseManualCoordsInput accepts common pasted lat, lng formats', () => {
  assert.deepEqual(parseManualCoordsInput('-34.48037, -71.95926'), {
    lat: -34.48037,
    lng: -71.95926,
  });
  assert.deepEqual(parseManualCoordsInput('(-34.48037 -71.95926)'), {
    lat: -34.48037,
    lng: -71.95926,
  });
  assert.equal(parseManualCoordsInput('99.1, -71.95'), null);
  assert.equal(parseManualCoordsInput('invalid'), null);
});

test('detect360ImageGps prioritizes EXIF over filename and falls back to filename', async () => {
  const jpegBuf = buildMinimalJpegWithGpsExif(34, 24, 53.28, 'S', 71, 59, 8.88, 'W', true);
  const fileWithExif = new File([jpegBuf], 'Vista_Alta_-34.99999,-72.99999.jpg', {
    type: 'image/jpeg',
  });
  const exifRes = await detect360ImageGps(fileWithExif);
  assert.equal(exifRes.source, 'exif');
  assert.ok(exifRes.lat !== null && Math.abs(exifRes.lat - -34.4148) < 0.0001);
  assert.equal(exifRes.suggestedTitle, 'Vista Alta');

  const fileWithoutExif = new File([new Uint8Array([1, 2, 3])], 'Loma_Sur_-34.48037_-71.95926.webp', {
    type: 'image/webp',
  });
  const nameRes = await detect360ImageGps(fileWithoutExif);
  assert.equal(nameRes.source, 'filename');
  assert.equal(nameRes.lat, -34.48037);
  assert.equal(nameRes.lng, -71.95926);
  assert.equal(nameRes.suggestedTitle, 'Loma Sur');
});
