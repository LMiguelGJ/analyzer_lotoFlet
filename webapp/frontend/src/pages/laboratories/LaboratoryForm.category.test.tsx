import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "jest-axe";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as api from "../../api/laboratories";
import type { LaboratoryOptions } from "../../api/laboratories";
import { LaboratoryForm } from "./LaboratoryForm";

vi.mock("../../api/laboratories", () => ({ createLaboratory: vi.fn(), getLaboratoryOptions: vi.fn() }));
const optionsMock = vi.mocked(api.getLaboratoryOptions), createMock = vi.mocked(api.createLaboratory);

const categories = [
  { id: "pares", label: "Pares", numbers: Array.from({ length: 50 }, (_, index) => index * 2), entry_after_default: 4 },
  { id: "factoriales", label: "Factoriales", numbers: [1, 2, 6, 24], entry_after_default: 57 },
  { id: "potencias_de_10", label: "Potencias de 10", numbers: [1, 10], entry_after_default: 22 },
];
const leidsa: LaboratoryOptions = {
  list: { id: "leidsa_quiniela", name: "Quiniela Leidsa", positions: 3 },
  systems: [{ id: "cold", label: "Fríos", available: true }, { id: "category", label: "Categoría", available: true }],
  prizes: [60, 8, 4], window: { start: "2023-01-04 14:55", end: "2026-11-16 20:55" }, history_sha256: "e".repeat(64), categories,
};
const chance: LaboratoryOptions = {
  list: { id: "chance_express", name: "Loteka Chance Express", positions: 5 },
  systems: [], prizes: [80, 8, 4, 2, 1], window: { start: "2025-09-02 05:10", end: "2026-09-25 18:20" }, history_sha256: "d".repeat(64), categories,
};
beforeEach(() => { vi.clearAllMocks(); createMock.mockResolvedValue({ schema_version: 1, id: "x", name: "L", reference_id: null, config: {} as never }); });

describe("laboratory form: «Categoría»", () => {
  it("shows no category controls until the system is chosen", async () => {
    optionsMock.mockResolvedValue(leidsa);
    render(<LaboratoryForm onCreated={vi.fn()} />);
    await screen.findByLabelText("Nombre");
    expect(screen.queryByLabelText("Categoría")).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Entrar solo cuando esté atrasada/)).not.toBeInTheDocument();
  });

  it("picks Factoriales by default, shows its numbers, locks the coverage and suggests the wait", async () => {
    optionsMock.mockResolvedValue(leidsa);
    const user = userEvent.setup();
    render(<LaboratoryForm onCreated={vi.fn()} />);
    await user.selectOptions(await screen.findByLabelText("Sistema de selección"), "category");
    expect(screen.getByLabelText("Categoría")).toHaveValue("factoriales");
    expect(screen.getByText("Números (4): 01, 02, 06, 24")).toBeInTheDocument();
    expect(screen.getByLabelText("Cobertura (números)")).toBeDisabled();
    expect(screen.getByLabelText("Cobertura (números)")).toHaveValue("4");
    expect(screen.getByLabelText(/Entrar solo cuando esté atrasada/)).toHaveValue("57");
    expect(screen.getByRole("note")).toHaveTextContent("a la larga devuelve lo mismo que paga la lotería");
    await user.selectOptions(screen.getByLabelText("Categoría"), "potencias_de_10");
    expect(screen.getByText("Números (2): 01, 10")).toBeInTheDocument();
    expect(screen.getByLabelText("Cobertura (números)")).toHaveValue("2");
    expect(screen.getByLabelText(/Entrar solo cuando esté atrasada/)).toHaveValue("22");
  });

  it("creates the lab with the category, its coverage and the wait the user edited", async () => {
    optionsMock.mockResolvedValue(leidsa);
    const onCreated = vi.fn();
    const user = userEvent.setup();
    render(<LaboratoryForm onCreated={onCreated} />);
    await user.selectOptions(await screen.findByLabelText("Sistema de selección"), "category");
    await user.type(screen.getByLabelText("Nombre"), "Factoriales atrasada");
    await user.clear(screen.getByLabelText(/Entrar solo cuando esté atrasada/));
    await user.type(screen.getByLabelText(/Entrar solo cuando esté atrasada/), "30");
    await user.type(screen.getByLabelText("Máximo de días por sesión"), "10");
    await user.click(screen.getByRole("button", { name: "Crear laboratorio" }));
    await waitFor(() => expect(createMock).toHaveBeenCalledTimes(1));
    expect(createMock.mock.calls[0][1]).toMatchObject({ system: "category", category: "factoriales", coverage: 4, entry_after: 30, max_session_draws: 10, prizes: [60, 8, 4] });
    expect(onCreated).toHaveBeenCalled();
  });

  it("plays every draw when the wait is left empty", async () => {
    optionsMock.mockResolvedValue(leidsa);
    const user = userEvent.setup();
    render(<LaboratoryForm onCreated={vi.fn()} />);
    await user.selectOptions(await screen.findByLabelText("Sistema de selección"), "category");
    await user.type(screen.getByLabelText("Nombre"), "Siempre");
    await user.clear(screen.getByLabelText(/Entrar solo cuando esté atrasada/));
    await user.click(screen.getByRole("button", { name: "Crear laboratorio" }));
    await waitFor(() => expect(createMock).toHaveBeenCalledTimes(1));
    expect(createMock.mock.calls[0][1]).not.toHaveProperty("entry_after");
  });

  it("reports a bad wait without calling the server and passes axe", async () => {
    optionsMock.mockResolvedValue(leidsa);
    const user = userEvent.setup();
    const { container } = render(<LaboratoryForm onCreated={vi.fn()} />);
    await user.selectOptions(await screen.findByLabelText("Sistema de selección"), "category");
    await user.type(screen.getByLabelText("Nombre"), "Mala");
    await user.clear(screen.getByLabelText(/Entrar solo cuando esté atrasada/));
    await user.type(screen.getByLabelText(/Entrar solo cuando esté atrasada/), "-2");
    await user.click(screen.getByRole("button", { name: "Crear laboratorio" }));
    expect(await screen.findByText(/entero entre 1 y 100000/)).toBeInTheDocument();
    expect(createMock).not.toHaveBeenCalled();
    expect(await axe(container)).toHaveNoViolations();
  });

  it("offers «Categoría» on Chance Express next to its six archived systems", async () => {
    optionsMock.mockResolvedValue(chance);
    const user = userEvent.setup();
    render(<LaboratoryForm onCreated={vi.fn()} />);
    const select = await screen.findByLabelText("Sistema de selección");
    expect(within(select).getAllByRole("option")).toHaveLength(7);
    await user.selectOptions(select, "category");
    expect(screen.getByLabelText("Categoría")).toHaveValue("factoriales");
    await user.type(screen.getByLabelText("Nombre"), "Chance cat");
    await user.click(screen.getByRole("button", { name: "Crear laboratorio" }));
    await waitFor(() => expect(createMock).toHaveBeenCalledTimes(1));
    expect(createMock.mock.calls[0][1]).toMatchObject({ system: "category", category: "factoriales", coverage: 4, prizes: [80, 8, 4, 2, 1] });
  });

  it("explains the system in the help panel with the lottery warning", async () => {
    optionsMock.mockResolvedValue(leidsa);
    const user = userEvent.setup();
    render(<LaboratoryForm onCreated={vi.fn()} />);
    await user.selectOptions(await screen.findByLabelText("Sistema de selección"), "category");
    await user.click(screen.getByRole("button", { name: "Ayuda sobre sistema de selección" }));
    const panel = screen.getByRole("dialog", { name: "Categoría" });
    expect(within(panel).getByText(/devuelve lo mismo que paga la lotería/)).toBeVisible();
  });
});
