export type GeoPositionSource = 'exif' | 'filename' | 'manual';

export interface DetectedGpsCoords {
  lat: number | null;
  lng: number | null;
  source: 'exif' | 'filename' | null;
  suggestedTitle: string;
}

const VALID_LAT = (v: number) => Number.isFinite(v) && v >= -90 && v <= 90;
const VALID_LNG = (v: number) => Number.isFinite(v) && v >= -180 && v <= 180;

function roundCoord(v: number): number {
  return Number(v.toFixed(6));
}

function readAscii(view: DataView, offset: number, length: number): string {
  if (offset < 0 || length <= 0 || offset + length > view.byteLength) return '';
  let out = '';
  for (let i = 0; i < length; i++) {
    const ch = view.getUint8(offset + i);
    if (ch === 0) break;
    out += String.fromCharCode(ch);
  }
  return out;
}

function readRational(
  view: DataView,
  offset: number,
  littleEndian: boolean
): number | null {
  if (offset < 0 || offset + 8 > view.byteLength) return null;
  const num = view.getUint32(offset, littleEndian);
  const den = view.getUint32(offset + 4, littleEndian);
  if (den === 0) return null;
  const val = num / den;
  return Number.isFinite(val) ? val : null;
}

function readDmsTriplet(
  view: DataView,
  offset: number,
  littleEndian: boolean
): number | null {
  const deg = readRational(view, offset, littleEndian);
  const min = readRational(view, offset + 8, littleEndian);
  const sec = readRational(view, offset + 16, littleEndian);
  if (deg === null || min === null || sec === null) return null;
  return deg + min / 60 + sec / 3600;
}

/**
 * Parse GPS coordinates from a TIFF payload (starting at "II" or "MM").
 * Strictly bounds-checks every DataView access so malformed files never throw.
 */
function parseTiffGps(
  buffer: ArrayBuffer,
  tiffStart: number,
  tiffLength: number
): { lat: number; lng: number } | null {
  if (tiffStart < 0 || tiffLength < 8 || tiffStart + tiffLength > buffer.byteLength) {
    return null;
  }

  const view = new DataView(buffer, tiffStart, tiffLength);
  const byteOrder = view.getUint16(0, false);
  const littleEndian = byteOrder === 0x4949;
  if (!littleEndian && byteOrder !== 0x4d4d) return null;

  const magic = view.getUint16(2, littleEndian);
  if (magic !== 0x002a) return null;

  const ifd0Offset = view.getUint32(4, littleEndian);
  if (ifd0Offset + 2 > view.byteLength) return null;

  const ifd0Count = view.getUint16(ifd0Offset, littleEndian);
  let gpsIfdOffset = 0;

  for (let i = 0; i < ifd0Count; i++) {
    const entryOffset = ifd0Offset + 2 + i * 12;
    if (entryOffset + 12 > view.byteLength) break;
    const tag = view.getUint16(entryOffset, littleEndian);
    if (tag === 0x8825) {
      gpsIfdOffset = view.getUint32(entryOffset + 8, littleEndian);
      break;
    }
  }

  if (gpsIfdOffset <= 0 || gpsIfdOffset + 2 > view.byteLength) return null;

  const gpsCount = view.getUint16(gpsIfdOffset, littleEndian);
  let latRef = '';
  let lngRef = '';
  let latVal: number | null = null;
  let lngVal: number | null = null;

  for (let i = 0; i < gpsCount; i++) {
    const entryOffset = gpsIfdOffset + 2 + i * 12;
    if (entryOffset + 12 > view.byteLength) break;
    const tag = view.getUint16(entryOffset, littleEndian);
    const type = view.getUint16(entryOffset + 2, littleEndian);
    const count = view.getUint32(entryOffset + 4, littleEndian);
    const valueFieldOffset = entryOffset + 8;

    if (tag === 0x0001 && type === 2 && count >= 1) {
      latRef = readAscii(view, valueFieldOffset, Math.min(count, 4)).trim().toUpperCase();
    } else if (tag === 0x0003 && type === 2 && count >= 1) {
      lngRef = readAscii(view, valueFieldOffset, Math.min(count, 4)).trim().toUpperCase();
    } else if (tag === 0x0002 && type === 5 && count >= 3) {
      const dataOffset = view.getUint32(valueFieldOffset, littleEndian);
      latVal = readDmsTriplet(view, dataOffset, littleEndian);
    } else if (tag === 0x0004 && type === 5 && count >= 3) {
      const dataOffset = view.getUint32(valueFieldOffset, littleEndian);
      lngVal = readDmsTriplet(view, dataOffset, littleEndian);
    }
  }

  if (latVal === null || lngVal === null) return null;

  if (latRef === 'S') latVal = -Math.abs(latVal);
  else if (latRef === 'N') latVal = Math.abs(latVal);

  if (lngRef === 'W') lngVal = -Math.abs(lngVal);
  else if (lngRef === 'E') lngVal = Math.abs(lngVal);

  if (!VALID_LAT(latVal) || !VALID_LNG(lngVal)) return null;
  if (Math.abs(latVal) < 0.0001 && Math.abs(lngVal) < 0.0001) return null;

  return { lat: roundCoord(latVal), lng: roundCoord(lngVal) };
}

function extractGpsFromJpeg(buffer: ArrayBuffer): { lat: number; lng: number } | null {
  const view = new DataView(buffer);
  if (view.byteLength < 4 || view.getUint16(0, false) !== 0xffd8) return null;

  let offset = 2;
  while (offset + 4 <= view.byteLength) {
    const marker = view.getUint16(offset, false);
    if ((marker & 0xff00) !== 0xff00) break;
    // Start of scan or End of image — stop scanning metadata segments
    if (marker === 0xffda || marker === 0xffd9) break;
    // Standalone markers without length
    if (marker === 0xff01 || (marker >= 0xffd0 && marker <= 0xffd7)) {
      offset += 2;
      continue;
    }

    const segmentLength = view.getUint16(offset + 2, false);
    if (segmentLength < 2 || offset + 2 + segmentLength > view.byteLength) break;

    if (marker === 0xffe1 && segmentLength >= 8) {
      const headerStart = offset + 4;
      const exifMagic = readAscii(view, headerStart, 6);
      if (exifMagic === 'Exif') {
        // Confirm exact "Exif\0\0" signature
        if (
          view.getUint8(headerStart + 4) === 0x00 &&
          view.getUint8(headerStart + 5) === 0x00
        ) {
          const tiffStart = headerStart + 6;
          const tiffLength = segmentLength - 8;
          const gps = parseTiffGps(buffer, tiffStart, tiffLength);
          if (gps) return gps;
        }
      }
    }

    offset += 2 + segmentLength;
  }

  return null;
}

function extractGpsFromWebp(buffer: ArrayBuffer): { lat: number; lng: number } | null {
  const view = new DataView(buffer);
  if (view.byteLength < 16) return null;
  if (readAscii(view, 0, 4) !== 'RIFF' || readAscii(view, 8, 4) !== 'WEBP') return null;

  let offset = 12;
  while (offset + 8 <= view.byteLength) {
    const chunkId = readAscii(view, offset, 4);
    const chunkSize = view.getUint32(offset + 4, true);
    const payloadStart = offset + 8;
    if (payloadStart + chunkSize > view.byteLength) break;

    if (chunkId === 'EXIF' && chunkSize >= 8) {
      const hasExifPrefix =
        readAscii(view, payloadStart, 4) === 'Exif' &&
        view.getUint8(payloadStart + 4) === 0x00 &&
        view.getUint8(payloadStart + 5) === 0x00;
      const tiffStart = hasExifPrefix ? payloadStart + 6 : payloadStart;
      const tiffLength = hasExifPrefix ? chunkSize - 6 : chunkSize;
      const gps = parseTiffGps(buffer, tiffStart, tiffLength);
      if (gps) return gps;
    }

    // RIFF chunks are padded to an even byte boundary
    offset = payloadStart + chunkSize + (chunkSize % 2);
  }

  return null;
}

/**
 * Extract GPS coordinates from binary EXIF metadata inside a JPEG or WebP buffer.
 */
export function extractExifGpsFromBuffer(
  buffer: ArrayBuffer
): { lat: number; lng: number } | null {
  if (!buffer || buffer.byteLength < 12) return null;
  return extractGpsFromJpeg(buffer) || extractGpsFromWebp(buffer);
}

/**
 * Clean a raw image filename into a human-friendly scene/pin title.
 */
export function cleanSuggestedTitle(rawFilename: string, matchedCoordText?: string): string {
  const base = String(rawFilename || '').split(/[\\/]/).pop() || '';
  let name = base.replace(/\.[^.]+$/, '');
  if (matchedCoordText) {
    name = name.replace(matchedCoordText, ' ');
  }
  name = name
    .replace(/\(\s*\)/g, ' ')
    .replace(/\[\s*\]/g, ' ')
    .replace(/[_\s]+/g, ' ')
    .replace(/^[\s\-.,;:()[\]]+|[\s\-.,;:()[\]]+$/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();

  if (!name) return '';
  return name.slice(0, 120);
}

const FILENAME_COORD_REGEX =
  /\(?\s*(-?\d{1,2}\.\d{2,10})\s*(?:,|;|_|\s)\s*(-?\d{1,3}\.\d{2,10})\s*\)?/;

/**
 * Extract decimal lat/lng coordinates embedded in a filename (e.g. edited in Photoshop).
 * Requires at least 2 decimal places per coordinate to avoid matching dates or resolutions.
 */
export function extractCoordsFromFilename(filename: string): {
  lat: number | null;
  lng: number | null;
  matchedText: string | null;
  suggestedTitle: string;
} {
  const base = String(filename || '').split(/[\\/]/).pop() || '';
  const withoutExt = base.replace(/\.[^.]+$/, '');
  const match = withoutExt.match(FILENAME_COORD_REGEX);

  if (!match) {
    return {
      lat: null,
      lng: null,
      matchedText: null,
      suggestedTitle: cleanSuggestedTitle(base),
    };
  }

  const lat = Number(match[1]);
  const lng = Number(match[2]);
  if (!VALID_LAT(lat) || !VALID_LNG(lng)) {
    return {
      lat: null,
      lng: null,
      matchedText: null,
      suggestedTitle: cleanSuggestedTitle(base),
    };
  }

  return {
    lat: roundCoord(lat),
    lng: roundCoord(lng),
    matchedText: match[0],
    suggestedTitle: cleanSuggestedTitle(base, match[0]),
  };
}

/**
 * Parse manually pasted coordinate pairs like "-34.48037, -71.95926" or "(-34.48037 -71.95926)".
 */
export function parseManualCoordsInput(raw: string): { lat: number; lng: number } | null {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return null;
  const cleaned = trimmed.replace(/^[()[\]\s]+|[()[\]\s]+$/g, '');
  const parts = cleaned.split(/[\s,;]+/).filter(Boolean);
  if (parts.length !== 2) return null;
  const lat = Number(parts[0]);
  const lng = Number(parts[1]);
  if (!VALID_LAT(lat) || !VALID_LNG(lng)) return null;
  return { lat: roundCoord(lat), lng: roundCoord(lng) };
}

/**
 * Full detection pipeline executed on the ORIGINAL File BEFORE <canvas> resizing:
 * 1) Binary EXIF GPS (JPEG / WebP)
 * 2) Filename decimal coordinates fallback
 */
export async function detect360ImageGps(file: File): Promise<DetectedGpsCoords> {
  const fromFilename = extractCoordsFromFilename(file.name);

  try {
    const buffer = await file.arrayBuffer();
    const exif = extractExifGpsFromBuffer(buffer);
    if (exif) {
      return {
        lat: exif.lat,
        lng: exif.lng,
        source: 'exif',
        suggestedTitle: fromFilename.suggestedTitle,
      };
    }
  } catch {
    // Ignore read errors and fall through to filename detection
  }

  if (fromFilename.lat !== null && fromFilename.lng !== null) {
    return {
      lat: fromFilename.lat,
      lng: fromFilename.lng,
      source: 'filename',
      suggestedTitle: fromFilename.suggestedTitle,
    };
  }

  return {
    lat: null,
    lng: null,
    source: null,
    suggestedTitle: fromFilename.suggestedTitle,
  };
}
