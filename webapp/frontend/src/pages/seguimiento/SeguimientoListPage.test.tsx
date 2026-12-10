import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SeguimientoListPage } from "./SeguimientoListPage";
import { lab, measuringDetail, record, stubApi, waiting } from "./test-fixtures";
import type { MockCall } from "./test-fixtures";

afterEach(() => vi.unstubAllGlobals());
const page = (items: unknown[]) => ({ total: items.length, offset: 0, limit: 20, items });
const labs = (call: MockCall) => call.url.startsWith("/api/v1/laboratories") ? { body: page([lab]) } : undefined;
function mount() {
  return render(<MemoryRouter initialEntries={["/seguimiento"]}><Routes>
    <Route path="/seguimiento" element={<SeguimientoListPage />} />
    <Route path="/seguimiento/:id" element={<p>Detalle abierto</p>} />
  </Routes></MemoryRouter>);
}

describe("seguimiento list", () => {
  it("lists name, start, measured draws, signed net and status", async () => {
    const measuring = { ...measuringDetail, id: "seg-2", name: "Segundo" };
    stubApi(labs,
      (call) => call.url.startsWith("/api/v1/seguimientos?") ? { body: page([waiting, measuring]) } : undefined,
      (call) => call.url === "/api/v1/seguimientos/seg-1" ? { body: { ...record, results: null } } : undefined,
      (call) => call.url === "/api/v1/seguimientos/seg-2" ? { body: measuring } : undefined);
    mount();
    const table = await screen.findByRole("table");
    const rows = within(table).getAllByRole("row");
    expect(within(rows[1]).getByRole("link", { name: "Frío al azar" })).toHaveAttribute("href", "/seguimiento/seg-1");
    expect(rows[1]).toHaveTextContent("Después del 8 de diciembre de 2026");
    expect(rows[1]).toHaveTextContent("Esperando el primer sorteo");
    expect(rows[2]).toHaveTextContent("Midiendo");
    await waitFor(() => expect(rows[2]).toHaveTextContent("▼ −RD$150 (pérdida)"));
    expect(rows[2].querySelectorAll("td")[1]).toHaveTextContent("9");
  });

  it("explains that the start is frozen and shows the empty state", async () => {
    stubApi(labs, (call) => call.url.startsWith("/api/v1/seguimientos?") ? { body: page([]) } : undefined);
    mount();
    expect(await screen.findByText("Todavía no hay seguimientos")).toBeInTheDocument();
    expect(screen.getByText(/solo cuenta los sorteos que vengan después/)).toBeInTheDocument();
    expect(screen.getByText(/la configuración no se puede editar nunca/)).toBeInTheDocument();
  });

  it("creates from an existing laboratory and opens the new seguimiento", async () => {
    const calls = stubApi(labs,
      (call) => call.method === "POST" ? { status: 201, body: record } : undefined,
      (call) => call.url.startsWith("/api/v1/seguimientos?") ? { body: page([]) } : undefined);
    mount();
    const create = await screen.findByRole("button", { name: "Crear seguimiento" });
    expect(create).toBeDisabled();
    await screen.findByRole("option", { name: "Mi laboratorio" });
    await userEvent.selectOptions(screen.getByLabelText("Laboratorio de origen"), "lab-1");
    await userEvent.type(screen.getByLabelText("Nombre del seguimiento"), "Frío al azar");
    await userEvent.click(create);
    expect(await screen.findByText("Detalle abierto")).toBeInTheDocument();
    expect(calls.find((call) => call.method === "POST")).toMatchObject({ url: "/api/v1/seguimientos", body: { name: "Frío al azar", laboratory_id: "lab-1" } });
  });

  it("shows the backend's Spanish message when creating fails", async () => {
    stubApi(labs,
      (call) => call.method === "POST" ? { status: 409, body: { detail: "Ya existe un seguimiento con ese nombre." } } : undefined,
      (call) => call.url.startsWith("/api/v1/seguimientos?") ? { body: page([]) } : undefined);
    mount();
    await screen.findByRole("option", { name: "Mi laboratorio" });
    await userEvent.selectOptions(screen.getByLabelText("Laboratorio de origen"), "lab-1");
    await userEvent.type(screen.getByLabelText("Nombre del seguimiento"), "Repetido");
    await userEvent.click(screen.getByRole("button", { name: "Crear seguimiento" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Ya existe un seguimiento con ese nombre.");
    expect(screen.queryByText("Detalle abierto")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Nombre del seguimiento")).toHaveValue("Repetido");
  });

  it("offers retry when the list cannot be loaded", async () => {
    let attempts = 0;
    stubApi(labs, (call) => {
      if (!call.url.startsWith("/api/v1/seguimientos?")) { return undefined; }
      attempts += 1;
      return attempts === 1 ? { status: 409, body: { detail: "Un seguimiento guardado está dañado y no se puede mostrar." } } : { body: page([]) };
    });
    mount();
    expect(await screen.findByText("Un seguimiento guardado está dañado y no se puede mostrar.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(await screen.findByText("Todavía no hay seguimientos")).toBeInTheDocument();
  });
});
