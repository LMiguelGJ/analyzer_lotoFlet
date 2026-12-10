import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SeguimientoDetailPage } from "./SeguimientoDetailPage";
import { measuringDetail, record, stubApi, waitingDetail } from "./test-fixtures";
import type { MockCall } from "./test-fixtures";

afterEach(() => vi.unstubAllGlobals());
const get = (body: unknown, status = 200) => (call: MockCall) => call.method === "GET" ? { status, body } : undefined;
function mount() {
  return render(<MemoryRouter initialEntries={["/seguimiento/seg-1"]}><Routes>
    <Route path="/seguimiento/:id" element={<SeguimientoDetailPage />} />
    <Route path="/seguimiento" element={<p>Lista abierta</p>} />
  </Routes></MemoryRouter>);
}

describe("seguimiento detail", () => {
  it("shows the waiting state with zero results, today's pick and no comparison yet", async () => {
    stubApi(get(waitingDetail));
    mount();
    expect(await screen.findByRole("heading", { name: "Frío al azar" })).toBeInTheDocument();
    expect(screen.getByText("Esperando el primer sorteo", { selector: "span" })).toBeInTheDocument();
    expect(screen.getByText(/los resultados están en cero/)).toBeInTheDocument();
    const today = screen.getByRole("region", { name: "Hoy jugá" });
    expect(within(today).getByRole("list", { name: "Número para jugar" })).toHaveTextContent("07");
    expect(today).toHaveTextContent("Apuesta: RD$10 por número (RD$10 en total)");
    expect(today).toHaveTextContent("Sesión 1: 0 sorteos jugados, saldo RD$2.000 de RD$2.000, meta RD$2.100");
    expect(screen.getByRole("region", { name: "¿Mejor que el azar?" })).toHaveTextContent("Todavía no hay sorteos para comparar.");
    expect(screen.getByText("Repasa el pasado, no garantiza el futuro.")).toBeInTheDocument();
  });

  it("shows totals, signed net by month and the comparison with chance", async () => {
    stubApi(get(measuringDetail));
    mount();
    const results = await screen.findByRole("region", { name: "Resultados" });
    const totals = within(results.querySelector("dl") as HTMLElement);
    expect(totals.getByText("Neto").nextSibling).toHaveTextContent("▼ −RD$150 (pérdida)");
    expect(totals.getByText("Metas").nextSibling).toHaveTextContent("1");
    expect(totals.getByText("Quiebras").nextSibling).toHaveTextContent("1");
    expect(totals.getByText("Días promedio por meta").nextSibling).toHaveTextContent("4,5");
    const rows = within(within(results).getByRole("table", { name: /Neto por mes/ })).getAllByRole("row");
    expect(rows[1]).toHaveTextContent("diciembre de 2026");
    expect(rows[1]).toHaveTextContent("▼ −RD$150");
    expect(rows[2]).toHaveTextContent("enero de 2027");
    expect(rows[2]).toHaveTextContent("▲ +RD$40 (ganancia)");
    const today = screen.getByRole("region", { name: "Hoy jugá" });
    expect(within(today).getByRole("list", { name: "Números para jugar" })).toHaveTextContent("1234");
    expect(screen.getByRole("region", { name: "¿Mejor que el azar?" })).toHaveTextContent("Mejor que el 63 % de 100 estrategias al azar");
    expect(screen.getByText("Midiendo", { selector: "span" })).toBeInTheDocument();
  });

  it("treats a missing or null control as not comparable yet", async () => {
    const { control: _control, ...withoutControl } = measuringDetail;
    stubApi(get(withoutControl));
    mount();
    expect(await screen.findByRole("region", { name: "¿Mejor que el azar?" })).toHaveTextContent("Todavía no hay sorteos para comparar.");
  });

  it("shows the backend message when the history changed and hides today's pick", async () => {
    const message = "El historial cambió: los sorteos anteriores o ya medidos ya no coinciden con los que se vieron antes. No se recalculó nada ni se movió el inicio: restaura el historial o borra el seguimiento.";
    stubApi(get({ ...record, status: "historial_cambio", message, new_draws: null, last_label: null, results: null, today: null }));
    mount();
    expect(await screen.findByRole("alert")).toHaveTextContent(message);
    expect(screen.getByText("Historial cambió", { selector: "span" })).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Hoy jugá" })).not.toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "¿Mejor que el azar?" })).not.toBeInTheDocument();
  });

  it("renames and shows the saved name", async () => {
    const calls = stubApi(get(waitingDetail), (call) => call.method === "PATCH" ? { body: { ...record, name: "Otro nombre" } } : undefined);
    mount();
    const input = await screen.findByLabelText("Nombre del seguimiento");
    const save = screen.getByRole("button", { name: "Cambiar nombre" });
    expect(save).toBeDisabled();
    await userEvent.clear(input);
    await userEvent.type(input, "Otro nombre");
    await userEvent.click(save);
    expect(await screen.findByRole("heading", { name: "Otro nombre" })).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Nombre cambiado.");
    expect(calls.find((call) => call.method === "PATCH")).toMatchObject({ url: "/api/v1/seguimientos/seg-1", body: { name: "Otro nombre" } });
  });

  it("shows the backend error when the new name is taken", async () => {
    stubApi(get(waitingDetail), (call) => call.method === "PATCH" ? { status: 409, body: { detail: "Ya existe un seguimiento con ese nombre." } } : undefined);
    mount();
    const input = await screen.findByLabelText("Nombre del seguimiento");
    await userEvent.type(input, " 2");
    await userEvent.click(screen.getByRole("button", { name: "Cambiar nombre" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Ya existe un seguimiento con ese nombre.");
    expect(screen.getByRole("heading", { name: "Frío al azar" })).toBeInTheDocument();
  });

  it("asks before deleting, can cancel, then deletes and returns to the list", async () => {
    const calls = stubApi(get(waitingDetail), (call) => call.method === "DELETE" ? { body: { id: "seg-1", deleted: true } } : undefined);
    mount();
    await userEvent.click(await screen.findByRole("button", { name: "Borrar seguimiento" }));
    let dialog = screen.getByRole("alertdialog", { name: "Borrar este seguimiento" });
    await userEvent.click(within(dialog).getByRole("button", { name: "Cancelar" }));
    expect(calls.some((call) => call.method === "DELETE")).toBe(false);
    await userEvent.click(screen.getByRole("button", { name: "Borrar seguimiento" }));
    dialog = screen.getByRole("alertdialog");
    await userEvent.click(within(dialog).getByRole("button", { name: "Borrar" }));
    expect(await screen.findByText("Lista abierta")).toBeInTheDocument();
    expect(calls.filter((call) => call.method === "DELETE")).toHaveLength(1);
  });

  it("shows the not-found message with a way back", async () => {
    stubApi(get({ detail: "El seguimiento no existe." }, 404));
    mount();
    expect(await screen.findByRole("alert")).toHaveTextContent("El seguimiento no existe.");
    expect(screen.getByRole("link", { name: "Volver a Seguimiento" })).toHaveAttribute("href", "/seguimiento");
  });

  it("has no axe violations", async () => {
    stubApi(get(measuringDetail));
    const { container } = mount();
    await screen.findByRole("region", { name: "Resultados" });
    const { axe } = await import("jest-axe");
    expect(await axe(container)).toHaveNoViolations();
  });
});
