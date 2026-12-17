import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { roundTo2Decimals } from './formatters';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export interface PdfSurfaceRow {
  numero_lote: string;
  superficie_util_m2: number;
  superficie_servidumbre_m2: number;
  superficie_m2: number;
  rawLine?: string;
}

export interface PdfDetectedColumn {
  index: number;
  label: string;
  sampleValues: string[];
}

export interface PdfRawTableRow {
  id: string;
  page: number;
  cells: string[];
  rawLine: string;
  isHeaderRow: boolean;
  isSummaryRow: boolean;
}

export interface PdfColumnMapping {
  lotCol: number;
  totalCol: number;
  servCol: number | 'none';
  utilCol: number | 'auto';
}

export interface PdfParsedTable {
  columns: PdfDetectedColumn[];
  rows: PdfRawTableRow[];
  detectedMapping: PdfColumnMapping;
  pageCount: number;
  scannedLines: number;
}

export interface PdfMappedResult {
  rows: PdfSurfaceRow[];
  discardedSummaryCount: number;
  discardedInvalidCount: number;
}

export interface PdfSurfaceExtractResult {
  rows: PdfSurfaceRow[];
  pageCount: number;
  scannedLines: number;
}

interface PositionedToken {
  text: string;
  x: number;
  endX: number;
  centerX: number;
  y: number;
  fontSize: number;
}

const SUMMARY_LOT_KEYWORDS = new Set([
  'TOTAL',
  'TOTALES',
  'SUBTOTAL',
  'SUBTOTALES',
  'SUMA',
  'RESUMEN',
  'PROMEDIO',
  'CUADRO',
  'SUPERFICIE',
  'SUPERFICIES',
  'HA',
  'HAS',
  'HECTAREA',
  'HECTAREAS',
  'CAMINO',
  'CAMINOS',
  'SERVIDUMBRE',
  'AREAVERDE',
  'AREA VERDE',
  'EQUIPAMIENTO',
  'RESTO',
]);

const HEADER_IGNORE_WORDS = new Set([
  'LOTE',
  'LOTES',
  'PARCELA',
  'PARCELAS',
  'HIJUELA',
  'HIJUELAS',
  'NUMERO',
  'NRO',
  'UTIL',
  'SERVIDUMBRE',
  'TOTAL',
  'SUPERFICIE',
  'PAGINA',
  'FECHA',
  'ESCALA',
  'PLANO',
  'PROYECTO',
]);

function normalizeText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

/**
 * Interpreta números en formato chileno (ej: "10.674,72" -> 10674.72, "642,2" -> 642.2, "5.000" -> 5000).
 * Descarta explícitamente montos expresados en hectáreas ("ha", "has", "hectáreas").
 */
export function parseChileanNumber(raw: string, allowDashAsZero = false): number {
  if (!raw) return NaN;
  const trimmedRaw = raw.trim().replace(/\u00A0/g, ' ');
  if (!trimmedRaw) return NaN;

  // Descartar valores expresados en hectáreas
  if (/\b(?:ha|has|hectareas?|hectáreas?)\b/i.test(trimmedRaw)) {
    return NaN;
  }

  let cleaned = trimmedRaw.replace(/\s*(?:m2|m²|mts2|m\^2)$/i, '').trim();
  if (!cleaned) return NaN;

  if (allowDashAsZero && /^[-—–]+$/.test(cleaned)) {
    return 0;
  }

  // Quitar espacios entre dígitos (ej. "10 674,72")
  cleaned = cleaned.replace(/\s+/g, '');

  if (!/^\d[\d.,]*$/.test(cleaned)) {
    return NaN;
  }

  const hasComma = cleaned.includes(',');
  const hasDot = cleaned.includes('.');

  if (hasComma && hasDot) {
    if (cleaned.lastIndexOf(',') > cleaned.lastIndexOf('.')) {
      // Formato chileno: 10.674,72
      cleaned = cleaned.replace(/\./g, '').replace(/,/g, '.');
    } else {
      // Respaldo anglosajón: 10,674.72
      cleaned = cleaned.replace(/,/g, '');
    }
  } else if (hasComma) {
    const commaParts = cleaned.split(',');
    if (commaParts.length === 2) {
      cleaned = `${commaParts[0]}.${commaParts[1]}`;
    } else {
      return NaN;
    }
  } else if (hasDot) {
    // Formato de miles chileno sin decimales (ej. 5.000 o 10.674)
    if (/^\d{1,3}(\.\d{3})+$/.test(cleaned)) {
      cleaned = cleaned.replace(/\./g, '');
    }
  }

  const parsed = Number(cleaned);
  return Number.isFinite(parsed) && parsed >= 0 ? roundTo2Decimals(parsed) : NaN;
}

/**
 * Limpia prefijos como "LOTE 1" -> "1", "Parcela 04" -> "4", "45-A" -> "45-A".
 * Rechaza palabras resumen (TOTAL, ha, etc.) y decimales con coma/miles.
 */
export function cleanLotNumber(raw: string): string | null {
  const cleaned = raw.trim().replace(/\s+/g, ' ');
  if (!cleaned) return null;

  // Descartar valores con coma decimal o miles (son superficies, no números de lote)
  if (cleaned.includes(',') || /^\d{1,3}\.\d{3}/.test(cleaned)) {
    return null;
  }

  const normUpper = normalizeText(cleaned).toUpperCase();
  if (SUMMARY_LOT_KEYWORDS.has(normUpper) || HEADER_IGNORE_WORDS.has(normUpper)) {
    return null;
  }
  if (/^(?:TOTAL|SUBTOTAL|SUMA|RESUMEN)\b/i.test(normUpper)) {
    return null;
  }
  if (/\b(?:HA|HAS|HECTAREA|HECTAREAS)\b/i.test(normUpper)) {
    return null;
  }

  const stripped = cleaned
    .replace(/^(?:lote|lotes|parcela|parcelas|hijuela|sitio|unidad|nro\.?|n[°ºo.]?|#)\s*/i, '')
    .trim();

  if (!stripped) return null;
  const strippedNorm = normalizeText(stripped).toUpperCase();
  if (SUMMARY_LOT_KEYWORDS.has(strippedNorm) || HEADER_IGNORE_WORDS.has(strippedNorm)) {
    return null;
  }

  // Quitar ceros a la izquierda en lotes puramente numéricos ("01" -> "1")
  if (/^\d{1,4}$/.test(stripped)) {
    return String(parseInt(stripped, 10));
  }

  // Aceptar códigos cortos tipo "45A", "45-A", "L12"
  if (/^[a-z]?\d{1,4}[a-z]?(?:-[a-z0-9]{1,3})?$/i.test(stripped)) {
    return stripped.toUpperCase();
  }

  return null;
}

function isSummaryOrUnitRowText(rowCells: string[], rawLine: string): boolean {
  const joinedNorm = normalizeText(rawLine);
  if (/^(?:total|totales|subtotal|suma|resumen|promedio|cuadro|superficie)\b/.test(joinedNorm)) {
    return true;
  }
  const firstNonEmpty = rowCells.find((c) => c.trim().length > 0) ?? '';
  const firstNorm = normalizeText(firstNonEmpty).toUpperCase();
  if (SUMMARY_LOT_KEYWORDS.has(firstNorm)) {
    return true;
  }
  if (/^(?:TOTAL|SUBTOTAL|SUMA|RESUMEN)\b/.test(firstNorm)) {
    return true;
  }
  return false;
}

/**
 * Agrupa los textContent items por su coordenada vertical Y (tolerancia ±5 pt)
 * y los ordena horizontalmente por eje X.
 */
function groupPageItemsByY(
  rawItems: Array<{ str: string; transform: number[]; width: number }>
): PositionedToken[][] {
  const tokens: PositionedToken[] = [];

  for (const item of rawItems) {
    const text = item.str ?? '';
    if (!text.trim()) continue;
    const x = Number(item.transform?.[4] ?? 0);
    const y = Number(item.transform?.[5] ?? 0);
    const fontSize = Math.abs(Number(item.transform?.[3] ?? item.transform?.[0] ?? 10)) || 10;
    const width = Math.max(0, Number(item.width ?? 0));
    tokens.push({
      text,
      x,
      endX: x + width,
      centerX: x + width / 2,
      y,
      fontSize,
    });
  }

  if (tokens.length === 0) return [];

  // Ordenar por Y descendente (arriba hacia abajo) y X ascendente
  tokens.sort((a, b) => b.y - a.y || a.x - b.x);

  const Y_TOLERANCE = 5;
  const rowBuckets: Array<{ y: number; items: PositionedToken[] }> = [];

  for (const tok of tokens) {
    const matchingRow = rowBuckets.find((r) => Math.abs(r.y - tok.y) <= Y_TOLERANCE);
    if (matchingRow) {
      matchingRow.items.push(tok);
    } else {
      rowBuckets.push({ y: tok.y, items: [tok] });
    }
  }

  return rowBuckets.map((bucket) => {
    const sorted = [...bucket.items].sort((a, b) => a.x - b.x);
    const merged: PositionedToken[] = [];

    for (const item of sorted) {
      const trimmed = item.text.trim();
      if (!trimmed) continue;

      const prev = merged[merged.length - 1];
      if (prev) {
        const gap = item.x - prev.endX;
        const mergeThreshold = Math.max(4, Math.min(prev.fontSize, item.fontSize) * 0.55);
        if (gap <= mergeThreshold) {
          const needsSpace = gap > Math.max(1.2, item.fontSize * 0.14);
          prev.text = `${prev.text.trim()}${needsSpace ? ' ' : ''}${trimmed}`;
          prev.endX = Math.max(prev.endX, item.endX);
          prev.centerX = (prev.x + prev.endX) / 2;
          continue;
        }
      }

      merged.push({
        text: trimmed,
        x: item.x,
        endX: item.endX,
        centerX: (item.x + item.endX) / 2,
        y: item.y,
        fontSize: item.fontSize,
      });
    }

    // Separar celdas con múltiples columnas separadas por 2+ espacios o tabulaciones
    const expanded: PositionedToken[] = [];
    for (const cell of merged) {
      const parts = cell.text.split(/\s{2,}|\t+/).filter(Boolean);
      if (parts.length > 1) {
        const step = Math.max(10, cell.endX - cell.x) / parts.length;
        parts.forEach((part, idx) => {
          const px = cell.x + idx * step;
          const pEnd = cell.x + (idx + 1) * step;
          expanded.push({
            text: part.trim(),
            x: px,
            endX: pEnd,
            centerX: (px + pEnd) / 2,
            y: cell.y,
            fontSize: cell.fontSize,
          });
        });
      } else {
        expanded.push(cell);
      }
    }

    return expanded;
  });
}

function classifyHeaderKeyword(text: string): 'lot' | 'total' | 'serv' | 'util' | null {
  const norm = normalizeText(text);
  if (!norm) return null;
  if (
    norm.includes('lote') ||
    norm.includes('parcela') ||
    norm.includes('hijuela') ||
    norm === 'n°' ||
    norm === 'nro' ||
    norm === 'numero' ||
    norm === 'n'
  ) {
    if (!norm.includes('superficie') && !norm.includes('sup')) {
      return 'lot';
    }
  }
  if (norm.includes('servidumbre') || norm.includes('serv.') || norm.includes('camino')) {
    return 'serv';
  }
  if (norm.includes('util') || norm.includes('neta') || norm.includes('libre')) {
    return 'util';
  }
  if (
    norm.includes('total') ||
    norm.includes('superficie lote') ||
    norm.includes('sup. lote') ||
    norm.includes('sup lote') ||
    norm.includes('bruta') ||
    (norm.includes('superficie') && !norm.includes('util') && !norm.includes('serv'))
  ) {
    return 'total';
  }
  return null;
}

function scoreHeaderRow(tokens: PositionedToken[]): number {
  if (tokens.length < 2) return 0;
  const matched = new Set<string>();
  let keywordHits = 0;

  for (const t of tokens) {
    const norm = normalizeText(t.text);
    const kind = classifyHeaderKeyword(norm);
    if (kind) {
      matched.add(kind);
      keywordHits += 1;
    } else if (
      norm.includes('lote') ||
      norm.includes('parcela') ||
      norm.includes('superficie') ||
      norm.includes('rol') ||
      norm.includes('m2') ||
      norm.includes('m²') ||
      norm.includes('ha')
    ) {
      keywordHits += 1;
    }
  }

  // Preferir filas que tengan al menos Lote/Parcela + otra columna de superficie
  if (matched.size >= 2) return matched.size * 10 + keywordHits;
  if (keywordHits >= 2 && tokens.every((t) => Number.isNaN(parseChileanNumber(t.text)))) {
    return keywordHits * 3;
  }
  return 0;
}

/**
 * Detecta si una página tiene un cuadro dividido en dos bloques horizontales lado a lado
 * (por ejemplo Lote|Total|Serv|Útil a la izquierda y Lote|Total|Serv|Útil a la derecha).
 */
function detectSplitXForTwinTables(rows: PositionedToken[][]): number | null {
  for (const row of rows) {
    if (row.length < 6) continue;
    const lotHeaders = row.filter((t) => classifyHeaderKeyword(t.text) === 'lot');
    if (lotHeaders.length === 2) {
      const secondHeaderX = lotHeaders[1].x;
      const prevTokens = row.filter((t) => t.endX < secondHeaderX);
      const lastLeftEndX =
        prevTokens.length > 0 ? prevTokens[prevTokens.length - 1].endX : secondHeaderX - 10;
      return (lastLeftEndX + secondHeaderX) / 2;
    }
  }
  return null;
}

function buildColumnAnchors(
  rows: PositionedToken[][],
  headerRowIdx: number
): number[] {
  // Si hay fila de encabezado detectada, usar sus posiciones X como anclas iniciales
  const anchors: Array<{ centerX: number; count: number }> = [];
  const CLUSTER_TOLERANCE = 26;

  const insertTokenCenter = (cx: number) => {
    let bestIdx = -1;
    let bestDist = Infinity;
    for (let i = 0; i < anchors.length; i++) {
      const dist = Math.abs(anchors[i].centerX - cx);
      if (dist <= CLUSTER_TOLERANCE && dist < bestDist) {
        bestDist = dist;
        bestIdx = i;
      }
    }
    if (bestIdx !== -1) {
      const a = anchors[bestIdx];
      a.centerX = (a.centerX * a.count + cx) / (a.count + 1);
      a.count += 1;
    } else {
      anchors.push({ centerX: cx, count: 1 });
    }
  };

  if (headerRowIdx >= 0 && rows[headerRowIdx]) {
    for (const tok of rows[headerRowIdx]) {
      anchors.push({ centerX: tok.centerX, count: 5 });
    }
  }

  for (let r = 0; r < rows.length; r++) {
    const row = rows[r];
    if (row.length < 2) continue;
    // Evitar que títulos de página (1 o 2 tokens sueltos arriba) contaminen las columnas si ya tenemos anclas
    if (headerRowIdx >= 0 && r < headerRowIdx) continue;
    const hasLotOrNum = row.some(
      (t) => cleanLotNumber(t.text) !== null || Number.isFinite(parseChileanNumber(t.text))
    );
    if (!hasLotOrNum && r !== headerRowIdx) continue;

    for (const tok of row) {
      insertTokenCenter(tok.centerX);
    }
  }

  if (anchors.length === 0) {
    for (const row of rows) {
      if (row.length >= 2) {
        for (const tok of row) insertTokenCenter(tok.centerX);
      }
    }
  }

  return anchors
    .filter((a) => a.count >= 2 || headerRowIdx >= 0)
    .map((a) => a.centerX)
    .sort((a, b) => a - b);
}

function mapRowTokensToColumns(
  row: PositionedToken[],
  columnCenters: number[]
): string[] {
  const buckets: string[][] = columnCenters.map(() => []);
  for (const tok of row) {
    let bestCol = 0;
    let bestDist = Infinity;
    for (let i = 0; i < columnCenters.length; i++) {
      const dist = Math.abs(tok.centerX - columnCenters[i]);
      if (dist < bestDist) {
        bestDist = dist;
        bestCol = i;
      }
    }
    buckets[bestCol].push(tok.text);
  }
  return buckets.map((b) => b.join(' ').trim());
}

function inferColumnMapping(
  columns: PdfDetectedColumn[],
  rows: PdfRawTableRow[]
): PdfColumnMapping {
  const headerMatches = columns.map((col) => classifyHeaderKeyword(col.label));

  let lotCol = headerMatches.findIndex((m) => m === 'lot');
  let totalCol = headerMatches.findIndex((m) => m === 'total');
  let servCol: number | 'none' = headerMatches.findIndex((m) => m === 'serv');
  let utilCol: number | 'auto' = headerMatches.findIndex((m) => m === 'util');

  // Analizar contenido numérico / de lotes por columna como respaldo
  const dataRows = rows.filter((r) => !r.isHeaderRow && !r.isSummaryRow);
  const colStats = columns.map((_, colIdx) => {
    let lotCount = 0;
    const nums: number[] = [];
    for (const r of dataRows) {
      const val = r.cells[colIdx] ?? '';
      if (!val) continue;
      if (cleanLotNumber(val) !== null) lotCount += 1;
      const n = parseChileanNumber(val);
      if (Number.isFinite(n)) nums.push(n);
    }
    const avg = nums.length > 0 ? nums.reduce((a, b) => a + b, 0) / nums.length : 0;
    return { colIdx, lotCount, numCount: nums.length, avg };
  });

  if (lotCol === -1) {
    const bestLot = [...colStats].sort((a, b) => b.lotCount - a.lotCount)[0];
    lotCol = bestLot && bestLot.lotCount > 0 ? bestLot.colIdx : 0;
  }

  const numericCols = colStats
    .filter((s) => s.colIdx !== lotCol && s.numCount > 0)
    .sort((a, b) => b.avg - a.avg);

  if (totalCol === -1) {
    // Elegir la columna numérica con mayor promedio (la superficie total siempre es >= útil y servidumbre)
    const candidate = numericCols.find((s) => s.colIdx !== servCol && s.colIdx !== utilCol);
    totalCol = candidate ? candidate.colIdx : Math.min(1, Math.max(0, columns.length - 1));
  }

  if (servCol === -1) {
    // Si no hubo encabezado explícito, buscar columna numérica pequeña distinta de lot/total/util
    const remaining = numericCols.filter(
      (s) => s.colIdx !== lotCol && s.colIdx !== totalCol && s.colIdx !== utilCol
    );
    if (remaining.length >= 1 && columns.length >= 4) {
      // La de menor promedio suele ser servidumbre
      servCol = remaining[remaining.length - 1].colIdx;
    } else {
      servCol = 'none';
    }
  }

  if (utilCol === -1) {
    // Si no se detectó columna "Útil" en encabezados, usar cálculo automático Total - Servidumbre
    utilCol = 'auto';
  }

  return { lotCol, totalCol, servCol, utilCol };
}

/**
 * Analiza un PDF completo reconstruyendo filas por eje Y (±5 pt) y columnas por eje X,
 * devolviendo todas las columnas detectadas, filas crudas y mapeo automático sugerido.
 */
export async function parsePdfSurfaceTable(file: File): Promise<PdfParsedTable> {
  const buffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(buffer) });
  const pdf = await loadingTask.promise;

  const allYRows: Array<{ page: number; tokens: PositionedToken[] }> = [];
  let scannedLines = 0;

  for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
    const page = await pdf.getPage(pageNum);
    const textContent = await page.getTextContent();
    const rawItems = textContent.items.filter(
      (item): item is { str: string; transform: number[]; width: number } & typeof item =>
        'str' in item && 'transform' in item
    );

    const groupedRows = groupPageItemsByY(rawItems);
    scannedLines += groupedRows.length;

    const splitX = detectSplitXForTwinTables(groupedRows);
    if (splitX !== null) {
      const leftRows: PositionedToken[][] = [];
      const rightRows: PositionedToken[][] = [];
      for (const row of groupedRows) {
        const left = row.filter((t) => t.centerX < splitX);
        const right = row.filter((t) => t.centerX >= splitX);
        if (left.length > 0) leftRows.push(left);
        if (right.length > 0) {
          // Normalizar X de la mitad derecha respecto al inicio de su bloque
          rightRows.push(
            right.map((t) => ({
              ...t,
              x: t.x - splitX,
              endX: t.endX - splitX,
              centerX: t.centerX - splitX,
            }))
          );
        }
      }
      for (const lr of leftRows) allYRows.push({ page: pageNum, tokens: lr });
      for (const rr of rightRows) allYRows.push({ page: pageNum, tokens: rr });
    } else {
      for (const row of groupedRows) {
        allYRows.push({ page: pageNum, tokens: row });
      }
    }
  }

  const tokenRows = allYRows.map((r) => r.tokens);

  // Detectar la mejor fila de encabezado
  let bestHeaderIdx = -1;
  let bestHeaderScore = 0;
  for (let i = 0; i < tokenRows.length; i++) {
    const score = scoreHeaderRow(tokenRows[i]);
    if (score > bestHeaderScore) {
      bestHeaderScore = score;
      bestHeaderIdx = i;
    }
  }

  const columnCenters = buildColumnAnchors(tokenRows, bestHeaderIdx);
  const colCount = Math.max(1, columnCenters.length);

  // Construir etiquetas de columna desde el encabezado o usar genéricas
  const headerCells =
    bestHeaderIdx >= 0
      ? mapRowTokensToColumns(tokenRows[bestHeaderIdx], columnCenters)
      : [];

  const rawRows: PdfRawTableRow[] = [];
  allYRows.forEach((entry, idx) => {
    const cells = mapRowTokensToColumns(entry.tokens, columnCenters);
    const nonEmptyCount = cells.filter((c) => c.length > 0).length;
    if (nonEmptyCount < 2) return;

    const rawLine = cells.filter(Boolean).join(' | ');
    const isHeaderRow =
      idx === bestHeaderIdx ||
      (scoreHeaderRow(entry.tokens) >= 15 &&
        entry.tokens.every((t) => Number.isNaN(parseChileanNumber(t.text))));
    const isSummaryRow = !isHeaderRow && isSummaryOrUnitRowText(cells, rawLine);

    rawRows.push({
      id: `row_${idx}`,
      page: entry.page,
      cells,
      rawLine,
      isHeaderRow,
      isSummaryRow,
    });
  });

  const columns: PdfDetectedColumn[] = Array.from({ length: colCount }, (_, colIdx) => {
    const headerLabel = headerCells[colIdx]?.trim();
    const samples: string[] = [];
    for (const r of rawRows) {
      if (r.isHeaderRow || r.isSummaryRow) continue;
      const cellVal = r.cells[colIdx]?.trim();
      if (cellVal && !samples.includes(cellVal)) {
        samples.push(cellVal);
      }
      if (samples.length >= 2) break;
    }
    return {
      index: colIdx,
      label: headerLabel || `Columna ${colIdx + 1}`,
      sampleValues: samples,
    };
  });

  const detectedMapping = inferColumnMapping(columns, rawRows);

  return {
    columns,
    rows: rawRows,
    detectedMapping,
    pageCount: pdf.numPages,
    scannedLines,
  };
}

/**
 * Aplica el mapeo de columnas elegido por el usuario sobre las filas reconstruidas del PDF.
 */
export function applyPdfColumnMapping(
  table: PdfParsedTable,
  mapping: PdfColumnMapping
): PdfMappedResult {
  const byLot = new Map<string, PdfSurfaceRow>();
  let discardedSummaryCount = 0;
  let discardedInvalidCount = 0;

  for (const row of table.rows) {
    if (row.isHeaderRow) continue;
    if (row.isSummaryRow) {
      discardedSummaryCount += 1;
      continue;
    }

    const rawLot = row.cells[mapping.lotCol] ?? '';
    const rawTotal = row.cells[mapping.totalCol] ?? '';
    const rawServ = mapping.servCol === 'none' ? '0' : row.cells[mapping.servCol] ?? '';
    const rawUtil = mapping.utilCol === 'auto' ? '' : row.cells[mapping.utilCol] ?? '';

    const lotNorm = normalizeText(rawLot).toUpperCase();
    if (
      SUMMARY_LOT_KEYWORDS.has(lotNorm) ||
      /^(?:TOTAL|SUBTOTAL|SUMA|RESUMEN)\b/.test(lotNorm) ||
      /\b(?:HA|HAS|HECTAREA|HECTAREAS)\b/i.test(rawTotal)
    ) {
      discardedSummaryCount += 1;
      continue;
    }

    const numeroLote = cleanLotNumber(rawLot);
    if (!numeroLote) {
      discardedInvalidCount += 1;
      continue;
    }

    const total = parseChileanNumber(rawTotal);
    const serv =
      mapping.servCol === 'none'
        ? 0
        : rawServ.trim() === ''
        ? 0
        : parseChileanNumber(rawServ, true);

    if (!Number.isFinite(total) || total <= 0 || !Number.isFinite(serv) || serv < 0) {
      discardedInvalidCount += 1;
      continue;
    }

    let util: number;
    if (mapping.utilCol === 'auto') {
      util = Math.max(0, roundTo2Decimals(total - serv));
    } else {
      const parsedUtil = parseChileanNumber(rawUtil, true);
      if (!Number.isFinite(parsedUtil) || parsedUtil < 0) {
        discardedInvalidCount += 1;
        continue;
      }
      util = parsedUtil;
    }

    byLot.set(numeroLote.toLowerCase(), {
      numero_lote: numeroLote,
      superficie_m2: roundTo2Decimals(total),
      superficie_servidumbre_m2: roundTo2Decimals(serv),
      superficie_util_m2: roundTo2Decimals(util),
      rawLine: row.rawLine,
    });
  }

  const rows = Array.from(byLot.values()).sort((a, b) =>
    a.numero_lote.localeCompare(b.numero_lote, 'es', { numeric: true })
  );

  return {
    rows,
    discardedSummaryCount,
    discardedInvalidCount,
  };
}

export async function extractSurfaceRowsFromPdf(file: File): Promise<PdfSurfaceExtractResult> {
  const table = await parsePdfSurfaceTable(file);
  const mapped = applyPdfColumnMapping(table, table.detectedMapping);
  return {
    rows: mapped.rows,
    pageCount: table.pageCount,
    scannedLines: table.scannedLines,
  };
}
