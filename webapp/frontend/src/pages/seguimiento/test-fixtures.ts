import { vi } from "vitest";
import type { LaboratoryListItem } from "../../api/laboratories";
import type { Seguimiento, SeguimientoDetail, SeguimientoSummary } from "../../api/seguimientos";

export const lab: LaboratoryListItem = {
  schema_version: 1, id: "lab-1", name: "Mi laboratorio", reference_id: null,
  config: { schema_version: 1, system: "freq_recent", coverage: 1, stake_style: "bold", capital: 2000, goal: 2100, prizes: [60, 8, 4], window_start: "2025-09-02 05:10", window_end: "2026-09-25 18:20" },
};

export const record: Seguimiento = {
  id: "seg-1", name: "Frío al azar", list_id: "leidsa_quiniela", config: lab.config,
  created_at: "2026-12-09T12:00:00Z", start_after_label: "2026-12-08 20:55", history_sha256: "a".repeat(64),
};
export const waiting: SeguimientoSummary = {
  ...record, status: "esperando_primer_sorteo", message: "Esperando el primer sorteo.", new_draws: 0, last_label: "2026-12-08 20:55",
};
export const waitingDetail: SeguimientoDetail = {
  ...waiting, results: {
    draws: 0, sessions: 0, closed: 0, open: 0, goals: 0, ruins: 0, timeouts: 0, total_net: 0, total_wagered: 0, total_paid: 0,
    avg_draws_per_goal: null, net_by_month: [],
  },
  today: { picks: [7], stake_per_number: 10, stake_total: 10, session: { number: 1, draws: 0, balance: 2000, capital: 2000, goal: 2100, max_session_draws: null } },
};
export const measuringDetail: SeguimientoDetail = {
  ...waiting, status: "en_curso", message: "En curso: se mide solo con sorteos posteriores al inicio.", new_draws: 9, last_label: "2026-12-17 20:55",
  results: {
    draws: 9, sessions: 3, closed: 2, open: 1, goals: 1, ruins: 1, timeouts: 0, total_net: -150, total_wagered: 300, total_paid: 150,
    avg_draws_per_goal: 4.5,
    net_by_month: [{ month: "2026-12", net: -150, goals: 1, ruins: 1, timeouts: 0, sessions_closed: 2 }, { month: "2027-01", net: 40, goals: 0, ruins: 0, timeouts: 0, sessions_closed: 0 }],
  },
  today: { picks: [12, 34], stake_per_number: 15, stake_total: 30, session: { number: 3, draws: 2, balance: 1900, capital: 2000, goal: 2100, max_session_draws: 30 } },
  control: { n: 100, percentile: 63.4, control_median_net: -400, control_p5_net: -1200, control_p95_net: 300, seed_base: 1 },
};

export interface MockCall { method: string; url: string; body: unknown }
type Handler = (call: MockCall) => { status?: number; body: unknown } | undefined;

/** Stubs fetch with the first handler that answers; unknown requests fail loudly. */
export function stubApi(...handlers: Handler[]) {
  const calls: MockCall[] = [];
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const call: MockCall = { method: init?.method ?? "GET", url: String(input), body: init?.body ? JSON.parse(String(init.body)) : undefined };
    calls.push(call);
    for (const handler of handlers) {
      const answer = handler(call);
      if (answer) return new Response(JSON.stringify(answer.body), { status: answer.status ?? 200, headers: { "Content-Type": "application/json" } });
    }
    throw new Error(`Unexpected request ${call.method} ${call.url}`);
  });
  vi.stubGlobal("fetch", fetchMock);
  return calls;
}
