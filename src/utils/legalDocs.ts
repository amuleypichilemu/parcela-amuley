import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { DocumentoLegalRecord, LegalDocSlotId } from '../types/parcela';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export interface LegalDocSlotConfig {
  id: LegalDocSlotId;
  order: number;
  title: string;
  shortTitle: string;
  authority: string;
  validityLabel: string;
  expiryDays: number | null;
  optional?: boolean;
  description: string;
  keywords: string[];
  displayKeywords: string[];
}

export const LEGAL_DOC_SLOTS: readonly LegalDocSlotConfig[] = [
  {
    id: 'dominio_vigente',
    order: 1,
    title: 'Certificado de Dominio Vigente (CBR)',
    shortTitle: 'Dominio Vigente (CBR)',
    authority: 'Conservador de Bienes Raíces',
    validityLabel: 'Vigencia 90 días',
    expiryDays: 90,
    description:
      'Acredita que el titular actual mantiene la inscripción de dominio vigente y sin transferencias pendientes.',
    keywords: ['dominio vigente', 'vigencia'],
    displayKeywords: ['dominio vigente', 'vigencia'],
  },
  {
    id: 'hipotecas_gravamenes',
    order: 2,
    title: 'Certificado de Hipotecas, Gravámenes y Prohibiciones (CBR)',
    shortTitle: 'Hipotecas, Gravámenes y Prohibiciones',
    authority: 'Conservador de Bienes Raíces',
    validityLabel: 'Vigencia 90 días',
    expiryDays: 90,
    description:
      'Certifica la ausencia de hipotecas, embargos, prohibiciones de enajenar o interdicciones sobre el predio.',
    keywords: ['hipotecas', 'gravamenes', 'prohibiciones'],
    displayKeywords: ['hipotecas', 'gravámenes', 'prohibiciones'],
  },
  {
    id: 'plano_sag_cbr',
    order: 3,
    title: 'Plano de Subdivisión Timbrado SAG y Agregado en CBR',
    shortTitle: 'Plano Subdivisión SAG / CBR',
    authority: 'SAG & Conservador de Bienes Raíces',
    validityLabel: 'Permanente (No caduca)',
    expiryDays: null,
    description:
      'Plano oficial de subdivisión predial certificado conforme al DL 3.516 y archivado en el CBR.',
    keywords: ['subdivision', 'sag', 'servicio agricola'],
    displayKeywords: ['subdivisión', 'sag', 'servicio agrícola'],
  },
  {
    id: 'roles_sii',
    order: 4,
    title: 'Certificado de Asignación de Roles Individuales (SII)',
    shortTitle: 'Asignación de Roles (SII)',
    authority: 'Servicio de Impuestos Internos',
    validityLabel: 'Permanente (No caduca)',
    expiryDays: null,
    description:
      'Resolución y certificado SII que asigna el Rol de Avalúo Fiscal individual a cada parcela del loteo.',
    keywords: ['impuestos internos', 'roles', 'sii'],
    displayKeywords: ['impuestos internos', 'roles', 'sii'],
  },
  {
    id: 'contribuciones_tgr',
    order: 5,
    title: 'Certificado de Deuda de Contribuciones (TGR)',
    shortTitle: 'Deuda de Contribuciones (TGR)',
    authority: 'Tesorería General de la República',
    validityLabel: 'Presentación al escriturar',
    expiryDays: null,
    description:
      'Acredita que el impuesto territorial se encuentra al día y sin morosidad previa a la firma de escritura.',
    keywords: ['tesoreria', 'contribuciones', 'impuesto territorial'],
    displayKeywords: ['tesorería', 'contribuciones', 'impuesto territorial'],
  },
  {
    id: 'no_expropiacion',
    order: 6,
    title: 'Certificado de No Expropiación (Municipal / SERVIU)',
    shortTitle: 'No Expropiación (Municipal / SERVIU)',
    authority: 'Municipalidad / SERVIU',
    validityLabel: 'Opcional (solo crédito hipotecario)',
    expiryDays: null,
    optional: true,
    description:
      'Certifica que el predio no está afecto a declaratoria de utilidad pública o expropiación.',
    keywords: ['expropiacion', 'serviu'],
    displayKeywords: ['expropiación', 'serviu'],
  },
  {
    id: 'escritura_servidumbre',
    order: 7,
    title: 'Escritura de Constitución de Servidumbres de Tránsito',
    shortTitle: 'Escritura Servidumbres de Tránsito',
    authority: 'Notaría & CBR',
    validityLabel: 'Permanente (DL 3.516, sin reglamento de copropiedad)',
    expiryDays: null,
    description:
      'Asegura legalmente el derecho de paso perpetuo por los caminos interiores bajo normativa DL 3.516.',
    keywords: ['servidumbre', 'escritura'],
    displayKeywords: ['servidumbre', 'escritura'],
  },
];

export const LEGAL_DOC_SLOT_MAP: Record<LegalDocSlotId, LegalDocSlotConfig> = LEGAL_DOC_SLOTS.reduce(
  (acc, slot) => {
    acc[slot.id] = slot;
    return acc;
  },
  {} as Record<LegalDocSlotId, LegalDocSlotConfig>
);

const SPANISH_MONTHS: Record<string, number> = {
  enero: 1,
  febrero: 2,
  marzo: 3,
  abril: 4,
  mayo: 5,
  junio: 6,
  julio: 7,
  agosto: 8,
  septiembre: 9,
  setiembre: 9,
  octubre: 10,
  noviembre: 11,
  diciembre: 12,
};

export function normalizeForSearch(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function formatIsoDateYmd(year: number, month: number, day: number): string | null {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return null;
  if (year < 2000 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) return null;
  const dt = new Date(Date.UTC(year, month - 1, day));
  if (
    dt.getUTCFullYear() !== year ||
    dt.getUTCMonth() + 1 !== month ||
    dt.getUTCDate() !== day
  ) {
    return null;
  }
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

export function addDaysToYmd(ymd: string, days: number): string | null {
  const m = ymd.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const dt = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  dt.setUTCDate(dt.getUTCDate() + days);
  return `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`;
}

export function getTodayChileYmd(): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Santiago',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
    if (/^\d{4}-\d{2}-\d{2}$/.test(parts)) {
      return parts;
    }
  } catch {
    // fallback below
  }
  const now = new Date();
  return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
}

export function diffDaysYmd(fromYmd: string, toYmd: string): number | null {
  const m1 = fromYmd.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const m2 = toYmd.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m1 || !m2) return null;
  const t1 = Date.UTC(Number(m1[1]), Number(m1[2]) - 1, Number(m1[3]));
  const t2 = Date.UTC(Number(m2[1]), Number(m2[2]) - 1, Number(m2[3]));
  return Math.round((t2 - t1) / 86_400_000);
}

export function formatYmdSpanish(ymd: string | null | undefined): string {
  if (!ymd) return '—';
  const m = ymd.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return ymd;
  return `${m[3]}/${m[2]}/${m[1]}`;
}

export function extractIssueDateFromText(rawText: string): string | null {
  const norm = normalizeForSearch(rawText);
  if (!norm) return null;

  interface Candidate {
    ymd: string;
    score: number;
  }

  const candidates: Candidate[] = [];
  const today = getTodayChileYmd();

  const scoreContext = (idx: number): number => {
    const window = norm.slice(Math.max(0, idx - 65), Math.min(norm.length, idx + 45));
    let score = 0;
    if (/(emision|emitido|fecha|otorgado|expedido|certifico|pichilemu|santiago|hoy)/.test(window)) {
      score += 4;
    }
    if (/(inscripcion|fs\.|fojas|ano|anio|nacimiento|constitucion)/.test(window)) {
      score -= 1;
    }
    return score;
  };

  // 1) "15 de diciembre de 2026" o "15 de diciembre del 2026"
  const textMonthRegex =
    /\b(\d{1,2})\s+de\s+(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre)\s+(?:de|del)\s+(20\d{2})\b/g;
  let match: RegExpExecArray | null;
  while ((match = textMonthRegex.exec(norm)) !== null) {
    const day = Number(match[1]);
    const month = SPANISH_MONTHS[match[2]];
    const year = Number(match[3]);
    const ymd = formatIsoDateYmd(year, month, day);
    if (ymd) {
      const diffFromToday = diffDaysYmd(ymd, today) ?? 0;
      const recencyBonus = diffFromToday >= -2 && diffFromToday <= 400 ? 3 : 0;
      candidates.push({
        ymd,
        score: scoreContext(match.index) + 3 + recencyBonus,
      });
    }
  }

  // 2) "15/12/2026" o "15-12-2026" o "15.12.2026"
  const numericDmyRegex = /\b(\d{1,2})[\/.-](\d{1,2})[\/.-](20\d{2})\b/g;
  while ((match = numericDmyRegex.exec(norm)) !== null) {
    const day = Number(match[1]);
    const month = Number(match[2]);
    const year = Number(match[3]);
    const ymd = formatIsoDateYmd(year, month, day);
    if (ymd) {
      const diffFromToday = diffDaysYmd(ymd, today) ?? 0;
      const recencyBonus = diffFromToday >= -2 && diffFromToday <= 400 ? 3 : 0;
      candidates.push({
        ymd,
        score: scoreContext(match.index) + 2 + recencyBonus,
      });
    }
  }

  // 3) "2026-12-15"
  const isoRegex = /\b(20\d{2})-(\d{2})-(\d{2})\b/g;
  while ((match = isoRegex.exec(norm)) !== null) {
    const ymd = formatIsoDateYmd(Number(match[1]), Number(match[2]), Number(match[3]));
    if (ymd) {
      const diffFromToday = diffDaysYmd(ymd, today) ?? 0;
      const recencyBonus = diffFromToday >= -2 && diffFromToday <= 400 ? 3 : 0;
      candidates.push({
        ymd,
        score: scoreContext(match.index) + 2 + recencyBonus,
      });
    }
  }

  if (candidates.length === 0) return null;

  // Descartar fechas claramente futuras (> 7 días en el futuro) si existen candidatas válidas pasadas/recientes
  const plausible = candidates.filter((c) => (diffDaysYmd(c.ymd, today) ?? 0) >= -7);
  const pool = plausible.length > 0 ? plausible : candidates;

  pool.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return b.ymd.localeCompare(a.ymd);
  });

  return pool[0]?.ymd ?? null;
}

export interface LegalPdfAnalysisResult {
  slot: LegalDocSlotConfig;
  rawTextLength: number;
  isScannedOrEmpty: boolean;
  matchedKeywords: string[];
  keywordMismatch: boolean;
  detectedIssueDate: string | null;
  calculatedExpiryDate: string | null;
  daysElapsed: number | null;
  daysRemaining: number | null;
  isExpired: boolean;
  isExpiringSoon: boolean;
  textExcerpt: string;
}

export async function analyzeLegalPdf(
  file: File,
  slotId: LegalDocSlotId
): Promise<LegalPdfAnalysisResult> {
  const slot = LEGAL_DOC_SLOT_MAP[slotId];
  const buffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(buffer) });
  const pdfDoc = await loadingTask.promise;

  const maxPages = Math.min(pdfDoc.numPages, 6);
  const textParts: string[] = [];

  for (let p = 1; p <= maxPages; p++) {
    const page = await pdfDoc.getPage(p);
    const content = await page.getTextContent();
    const pageStrings = content.items
      .map((item) => ('str' in item && typeof item.str === 'string' ? item.str : ''))
      .filter(Boolean);
    textParts.push(pageStrings.join(' '));
  }

  const rawText = textParts.join('\n').trim();
  const compactLength = rawText.replace(/\s+/g, '').length;
  const isScannedOrEmpty = compactLength < 25;
  const normalizedText = normalizeForSearch(rawText);

  const matchedKeywords: string[] = [];
  for (let i = 0; i < slot.keywords.length; i++) {
    const kw = slot.keywords[i];
    if (normalizedText.includes(kw)) {
      matchedKeywords.push(slot.displayKeywords[i] ?? kw);
    }
  }

  const keywordMismatch = !isScannedOrEmpty && matchedKeywords.length === 0;
  const detectedIssueDate = !isScannedOrEmpty ? extractIssueDateFromText(rawText) : null;

  let calculatedExpiryDate: string | null = null;
  let daysElapsed: number | null = null;
  let daysRemaining: number | null = null;
  let isExpired = false;
  let isExpiringSoon = false;

  if (slot.expiryDays && detectedIssueDate) {
    calculatedExpiryDate = addDaysToYmd(detectedIssueDate, slot.expiryDays);
    const elapsed = diffDaysYmd(detectedIssueDate, getTodayChileYmd());
    if (elapsed !== null) {
      daysElapsed = elapsed;
      daysRemaining = slot.expiryDays - elapsed;
      isExpired = daysRemaining < 0;
      isExpiringSoon = daysRemaining <= 7;
    }
  }

  return {
    slot,
    rawTextLength: compactLength,
    isScannedOrEmpty,
    matchedKeywords,
    keywordMismatch,
    detectedIssueDate,
    calculatedExpiryDate,
    daysElapsed,
    daysRemaining,
    isExpired,
    isExpiringSoon,
    textExcerpt: rawText.slice(0, 260),
  };
}

export interface LegalDocValidityStatus {
  state: 'missing' | 'valid' | 'expiring_soon' | 'expired' | 'permanent' | 'optional_missing';
  badgeLabel: string;
  daysElapsed: number | null;
  daysRemaining: number | null;
  fechaEmision: string | null;
  fechaVencimiento: string | null;
}

export function getLegalDocValidityStatus(
  doc: DocumentoLegalRecord | undefined,
  slot: LegalDocSlotConfig
): LegalDocValidityStatus {
  if (!doc || !doc.archivo_url) {
    return {
      state: slot.optional ? 'optional_missing' : 'missing',
      badgeLabel: slot.optional ? 'Opcional · Sin cargar' : 'Pendiente de carga',
      daysElapsed: null,
      daysRemaining: null,
      fechaEmision: null,
      fechaVencimiento: null,
    };
  }

  if (!slot.expiryDays) {
    return {
      state: 'permanent',
      badgeLabel: slot.validityLabel,
      daysElapsed: null,
      daysRemaining: null,
      fechaEmision: doc.fecha_emision || null,
      fechaVencimiento: null,
    };
  }

  const issueDate = doc.fecha_emision || null;
  if (!issueDate) {
    return {
      state: 'valid',
      badgeLabel: 'Cargado (sin fecha de emisión registrada)',
      daysElapsed: null,
      daysRemaining: null,
      fechaEmision: null,
      fechaVencimiento: doc.fecha_vencimiento || null,
    };
  }

  const today = getTodayChileYmd();
  const elapsed = diffDaysYmd(issueDate, today);
  const expiryDate = doc.fecha_vencimiento || addDaysToYmd(issueDate, slot.expiryDays);

  if (elapsed === null) {
    return {
      state: 'valid',
      badgeLabel: slot.validityLabel,
      daysElapsed: null,
      daysRemaining: null,
      fechaEmision: issueDate,
      fechaVencimiento: expiryDate,
    };
  }

  const remaining = slot.expiryDays - elapsed;

  if (remaining < 0) {
    return {
      state: 'expired',
      badgeLabel: `Vencido hace ${Math.abs(remaining)} ${Math.abs(remaining) === 1 ? 'día' : 'días'} (+${slot.expiryDays}d)`,
      daysElapsed: elapsed,
      daysRemaining: remaining,
      fechaEmision: issueDate,
      fechaVencimiento: expiryDate,
    };
  }

  if (remaining <= 7) {
    return {
      state: 'expiring_soon',
      badgeLabel:
        remaining === 0
          ? 'Vence hoy · Renovar en CBR'
          : `Por vencer en ${remaining} ${remaining === 1 ? 'día' : 'días'}`,
      daysElapsed: elapsed,
      daysRemaining: remaining,
      fechaEmision: issueDate,
      fechaVencimiento: expiryDate,
    };
  }

  return {
    state: 'valid',
    badgeLabel: `Vigente (${remaining} días restantes)`,
    daysElapsed: elapsed,
    daysRemaining: remaining,
    fechaEmision: issueDate,
    fechaVencimiento: expiryDate,
  };
}

export interface ExpiringLegalDocAlert {
  slot: LegalDocSlotConfig;
  doc: DocumentoLegalRecord;
  status: LegalDocValidityStatus;
}

export function getExpiringLegalDocAlerts(
  docs: DocumentoLegalRecord[]
): ExpiringLegalDocAlert[] {
  const alerts: ExpiringLegalDocAlert[] = [];
  for (const slot of LEGAL_DOC_SLOTS) {
    if (!slot.expiryDays) continue;
    const doc = docs.find((d) => d.tipo_doc === slot.id);
    if (!doc) continue;
    const status = getLegalDocValidityStatus(doc, slot);
    if (status.state === 'expiring_soon' || status.state === 'expired') {
      alerts.push({ slot, doc, status });
    }
  }
  return alerts;
}
