import type {
  EstadoGlobalVenta,
  ModalidadPagoVenta,
  VentasDocumentoRecord,
  VentasExpedienteRecord,
} from '../types/parcela';
import { normalizeEstadoLote } from './formatters';

const VALID_MODALIDADES: readonly ModalidadPagoVenta[] = [
  'Contado',
  'Instrucciones Notariales',
  'Crédito Directo',
];

const VALID_ESTADOS_GLOBALES: readonly EstadoGlobalVenta[] = [
  'EN_NOTARIA',
  'EN_CBR',
  'INSCRITA_SII',
  'ENTREGADA',
  'ARCHIVADA',
  'REPARADA',
];

/**
 * Safely parses a phase hitos value (JSON string, array, null, or malformed)
 * into a fixed-length boolean array without ever throwing.
 */
export function safeParseHitos(raw: unknown, count: number): boolean[] {
  const safeCount = Math.max(0, Number.isFinite(count) ? Math.floor(count) : 0);
  if (Array.isArray(raw)) {
    return Array.from({ length: safeCount }, (_, i) => Boolean(raw[i]));
  }
  if (typeof raw === 'string' && raw.trim() !== '') {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return Array.from({ length: safeCount }, (_, i) => Boolean(parsed[i]));
      }
    } catch {
      // Fallback to all false when legacy or malformed string arrives
    }
  }
  return Array.from({ length: safeCount }, () => false);
}

/**
 * Serializes a phase hitos value safely as a JSON boolean array string.
 */
export function serializeSafeHitos(raw: unknown, count: number): string {
  return JSON.stringify(safeParseHitos(raw, count));
}

/**
 * Merges a server response expediente with an optional fallback snapshot,
 * ensuring every field exists with safe defaults so React never crashes on undefined.
 */
export function safeNormalizeExpediente(
  raw: unknown,
  fallback?: Partial<VentasExpedienteRecord> | null
): VentasExpedienteRecord | null {
  const src =
    raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : null;
  const fb =
    fallback && typeof fallback === 'object'
      ? (fallback as Record<string, unknown>)
      : null;

  if (!src && !fb) return null;

  const pick = (key: string) =>
    src && src[key] !== undefined && src[key] !== null ? src[key] : fb?.[key];

  const idNum = Number(pick('id'));
  if (!Number.isFinite(idNum)) return null;

  const proyectoIdNum = Number(pick('proyecto_id') ?? 1);
  const precioNum = Number(pick('precio_uf') ?? 0);
  const rawModalidad = String(pick('modalidad_pago') ?? 'Contado');
  const rawEstado = String(pick('estado_global') ?? 'EN_NOTARIA');
  const rawDocs = src?.documentos ?? fb?.documentos;
  const nowIso = new Date().toISOString();

  return {
    id: idNum,
    proyecto_id: Number.isFinite(proyectoIdNum) && proyectoIdNum > 0 ? proyectoIdNum : 1,
    numero_lote: String(pick('numero_lote') ?? '').trim(),
    comprador_nombre: String(pick('comprador_nombre') ?? '').trim(),
    comprador_rut: String(pick('comprador_rut') ?? '').trim(),
    comprador_email: String(pick('comprador_email') ?? '').trim(),
    comprador_telefono: String(pick('comprador_telefono') ?? '').trim(),
    precio_uf: Number.isFinite(precioNum) ? precioNum : 0,
    modalidad_pago: VALID_MODALIDADES.includes(rawModalidad as ModalidadPagoVenta)
      ? (rawModalidad as ModalidadPagoVenta)
      : 'Contado',
    estado_global: VALID_ESTADOS_GLOBALES.includes(rawEstado as EstadoGlobalVenta)
      ? (rawEstado as EstadoGlobalVenta)
      : 'EN_NOTARIA',
    fase1_notaria: serializeSafeHitos(pick('fase1_notaria'), 3),
    fase2_cbr: serializeSafeHitos(pick('fase2_cbr'), 3),
    fase3_sii: serializeSafeHitos(pick('fase3_sii'), 2),
    fase4_entrega: serializeSafeHitos(pick('fase4_entrega'), 2),
    created_at: String(pick('created_at') || nowIso),
    updated_at: String(pick('updated_at') || nowIso),
    ...(Array.isArray(rawDocs)
      ? { documentos: rawDocs.filter((d): d is VentasDocumentoRecord => Boolean(d && typeof d === 'object')) }
      : {}),
  };
}

/**
 * Returns the documents list for an expediente, checking both global documentos
 * and any nested expediente.documentos array safely.
 */
export function getSafeExpedienteDocumentos(
  expediente: Partial<VentasExpedienteRecord> | null | undefined,
  globalDocumentos: unknown
): VentasDocumentoRecord[] {
  const safeGlobal = Array.isArray(globalDocumentos)
    ? globalDocumentos.filter((d): d is VentasDocumentoRecord => Boolean(d && typeof d === 'object'))
    : [];
  const expId = Number(expediente?.id);
  const fromGlobal = Number.isFinite(expId)
    ? safeGlobal.filter((d) => Number(d?.expediente_id) === expId)
    : [];
  if (fromGlobal.length > 0) return fromGlobal;

  return Array.isArray(expediente?.documentos)
    ? expediente.documentos.filter((d): d is VentasDocumentoRecord => Boolean(d && typeof d === 'object'))
    : [];
}

/**
 * Checks whether a matching lote record is currently marked sold ('Vendido' or 'Vendida').
 */
export function isLoteMarkedSold(estado: unknown): boolean {
  if (typeof estado !== 'string' || estado.trim() === '') return false;
  return normalizeEstadoLote(estado) === 'Vendido';
}

/**
 * Formats an ISO timestamp safely for es-CL display without ever returning Invalid Date.
 */
export function formatSafePostventaDate(raw: unknown): string {
  if (typeof raw !== 'string' || raw.trim() === '') return 'Sin fecha';
  const dt = new Date(raw);
  if (Number.isNaN(dt.getTime())) return 'Sin fecha';
  return dt.toLocaleString('es-CL');
}
