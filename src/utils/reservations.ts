import type { LoteRecord } from '../types/parcela';

export const RESERVATION_DURATION_MS = 72 * 60 * 60 * 1000;

export interface ReservationStatus {
  isReserved: boolean;
  expired: boolean;
  remainingMs: number;
  remainingLabel: string;
  reservedAtMs: number | null;
  expiresAtMs: number | null;
}

export function getReservationStatus(
  lote: Pick<LoteRecord, 'estado' | 'fecha_reserva' | 'updated_at'>,
  nowMs: number = Date.now()
): ReservationStatus {
  if (lote.estado !== 'Reservado') {
    return {
      isReserved: false,
      expired: false,
      remainingMs: 0,
      remainingLabel: '',
      reservedAtMs: null,
      expiresAtMs: null,
    };
  }

  const rawTimestamp = lote.fecha_reserva || lote.updated_at;
  const parsed = rawTimestamp ? Date.parse(rawTimestamp) : NaN;
  const reservedAtMs = Number.isFinite(parsed) ? parsed : nowMs;
  const expiresAtMs = reservedAtMs + RESERVATION_DURATION_MS;
  const remainingMs = expiresAtMs - nowMs;

  if (remainingMs <= 0) {
    return {
      isReserved: true,
      expired: true,
      remainingMs: 0,
      remainingLabel: '⚠️ Reserva Vencida (+72h)',
      reservedAtMs,
      expiresAtMs,
    };
  }

  const totalMinutes = Math.floor(remainingMs / 60000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;

  return {
    isReserved: true,
    expired: false,
    remainingMs,
    remainingLabel: `Reserva vence en ${hours}h ${String(minutes).padStart(2, '0')}m`,
    reservedAtMs,
    expiresAtMs,
  };
}
