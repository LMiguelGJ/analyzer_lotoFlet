import { ApiError, NetworkError } from "../../api/client";
import type { SeguimientoStatus } from "../../api/seguimientos";
import { formatLongDate, formatNumber, formatSignedDOP } from "../../lib/format";

export const NOT_A_GUARANTEE = "Repasa el pasado, no garantiza el futuro";

const NO_CONNECTION = "No se pudo contactar al servidor local. Revisá la conexión e intentá de nuevo.";
/** The backend's Spanish message when it sent one; otherwise a plain fallback. */
export function failureText(error: unknown): string {
  if (error instanceof ApiError) return error.detail;
  if (error instanceof NetworkError) return NO_CONNECTION;
  return NO_CONNECTION;
}

const STATUS_LABELS: Record<SeguimientoStatus, string> = {
  esperando_primer_sorteo: "Esperando el primer sorteo",
  en_curso: "Midiendo",
  historial_sin_inicio: "Historial cambió",
  historial_cambio: "Historial cambió",
  historial_no_disponible: "Historial no disponible",
};
export function statusLabel(status: SeguimientoStatus): string {
  return STATUS_LABELS[status] ?? "Estado desconocido";
}
/** Only a seguimiento that is waiting or measuring is healthy. */
export function statusIsProblem(status: SeguimientoStatus): boolean {
  return status !== "esperando_primer_sorteo" && status !== "en_curso";
}

/** "2026-12-09 22:00" → "9 de diciembre de 2026". */
export function startLabel(label: string): string {
  return formatLongDate(label);
}

/** "2026-03" → "marzo de 2026". */
export function monthLabel(month: string): string {
  const long = formatLongDate(`${month}-01`);
  return long.replace(/^1 de /, "");
}

export function drawsLabel(count: number): string {
  return `${formatNumber(count)} ${count === 1 ? "sorteo" : "sorteos"}`;
}

/** A net amount that reads without color: arrow + sign + words for screen readers. */
export function SignedNet({ amount }: { amount: number }) {
  if (amount === 0) return <span className="seg-net"><span aria-hidden="true">■ </span>RD$0<span className="sr-only"> (sin ganancia ni pérdida)</span></span>;
  const gain = amount > 0;
  return <span className={`seg-net ${gain ? "is-gain" : "is-loss"}`}>
    <span aria-hidden="true">{gain ? "▲" : "▼"} </span>{formatSignedDOP(amount)}<span className="sr-only">{gain ? " (ganancia)" : " (pérdida)"}</span>
  </span>;
}
