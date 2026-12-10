import { request } from "./client";
import type { LaboratoryConfig } from "./laboratories";
import type { PageParams, ReferencePage } from "./referenceLabs";

/** Backend status codes of a seguimiento against the current history. */
export type SeguimientoStatus =
  | "esperando_primer_sorteo"
  | "en_curso"
  | "historial_sin_inicio"
  | "historial_cambio"
  | "historial_no_disponible";

/** What is frozen when a seguimiento is created; only `name` can change afterwards. */
export interface Seguimiento {
  id: string;
  name: string;
  list_id: string;
  config: LaboratoryConfig;
  created_at: string;
  start_after_label: string;
  history_sha256: string;
}
/** A list item: the frozen record plus how it stands against the current history. */
export interface SeguimientoSummary extends Seguimiento {
  status: SeguimientoStatus;
  message: string;
  new_draws: number | null;
  last_label: string | null;
}
export interface SeguimientoMonth {
  month: string;
  net: number;
  goals: number;
  ruins: number;
  timeouts: number;
  sessions_closed: number;
}
export interface SeguimientoResults {
  draws: number;
  sessions: number;
  closed: number;
  open: number;
  goals: number;
  ruins: number;
  timeouts: number;
  total_net: number;
  total_wagered: number;
  total_paid: number;
  avg_draws_per_goal: number | null;
  net_by_month: SeguimientoMonth[];
}
export interface SeguimientoToday {
  picks: number[];
  stake_per_number: number;
  stake_total: number;
  session: {
    number: number;
    draws: number;
    balance: number;
    capital: number;
    goal: number;
    max_session_draws?: number | null;
  };
}
/** Percentile of the net against random-pick control strategies; optional on older servers. */
export interface SeguimientoControl {
  n: number;
  percentile: number;
  control_median_net: number;
  control_p5_net: number;
  control_p95_net: number;
  seed_base: number;
}
export interface SeguimientoDetail extends SeguimientoSummary {
  results: SeguimientoResults | null;
  today: SeguimientoToday | null;
  control?: SeguimientoControl | null;
}
export interface SeguimientoDeleted {
  id: string;
  deleted: true;
}

const base = (id: string) => `/seguimientos/${encodeURIComponent(id)}`;

export function listSeguimientos(params: PageParams = {}, options?: RequestInit): Promise<ReferencePage<SeguimientoSummary>> {
  const { offset = 0, limit = 20 } = params;
  return request(`/seguimientos?offset=${offset}&limit=${limit}`, options);
}
/** Freezes today: the laboratory's config is copied and only later draws are measured. */
export function createSeguimiento(name: string, laboratoryId: string, options?: RequestInit): Promise<Seguimiento> {
  return request("/seguimientos", { ...options, method: "POST", body: JSON.stringify({ name, laboratory_id: laboratoryId }) });
}
export function getSeguimiento(id: string, options?: RequestInit): Promise<SeguimientoDetail> {
  return request(base(id), options);
}
export function renameSeguimiento(id: string, name: string, options?: RequestInit): Promise<Seguimiento> {
  return request(base(id), { ...options, method: "PATCH", body: JSON.stringify({ name }) });
}
export function deleteSeguimiento(id: string, options?: RequestInit): Promise<SeguimientoDeleted> {
  return request(base(id), { ...options, method: "DELETE" });
}
