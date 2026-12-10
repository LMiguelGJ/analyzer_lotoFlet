import { describe, expect, it } from "vitest";
import type { CategoryOption, LaboratoryOptions } from "../../api/laboratories";
import { DEFAULT_FORM, categoryDefaults, categoryText, formatNumbers, initialCategory, parseLaboratoryForm, systemChoices } from "./form-model";

const factoriales: CategoryOption = { id: "factoriales", label: "Factoriales", numbers: [1, 2, 6, 24], entry_after_default: 57 };
const pares: CategoryOption = { id: "pares", label: "Pares", numbers: Array.from({ length: 50 }, (_, index) => index * 2), entry_after_default: 4 };
const categories = [pares, factoriales];
const base = { ...DEFAULT_FORM, name: "Cat", system: "category", stake_style: "bold", ...categoryDefaults(factoriales) };

describe("«Categoría» in the laboratory form model", () => {
  it("fills the coverage and the suggested wait from the chosen category", () => {
    expect(categoryDefaults(factoriales)).toEqual({ category: "factoriales", coverage: "4", entry_after: "57" });
    expect(initialCategory(categories)).toBe(factoriales);
    expect(initialCategory([pares])).toBe(pares);
    expect(initialCategory([])).toBeUndefined();
  });

  it("sends the category and its streak, with the coverage taken from the category", () => {
    const result = parseLaboratoryForm({ ...base, coverage: "9" }, 5, "chance_express", categories);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.config).toMatchObject({ system: "category", category: "factoriales", entry_after: 57, coverage: 4 });
  });

  it.each(["", "0"])("plays every draw when the wait is %j: no entry_after is sent", (entry) => {
    const result = parseLaboratoryForm({ ...base, entry_after: entry }, 5, "chance_express", categories);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value.config).not.toHaveProperty("entry_after");
  });

  it.each(["-1", "1.5", "abc", "100001"])("refuses the wait %j in Spanish", (entry) => {
    const result = parseLaboratoryForm({ ...base, entry_after: entry }, 5, "chance_express", categories);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors.entry_after).toMatch(/entero entre 1 y 100000/);
  });

  it("asks for a category when none (or an unknown one) is chosen", () => {
    for (const category of ["", "nope"]) {
      const result = parseLaboratoryForm({ ...base, category }, 5, "chance_express", categories);
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.errors.category).toBe("Elegí una categoría.");
    }
  });

  it("keeps the 50-number bold rule honest for a category of 50 numbers", () => {
    const result = parseLaboratoryForm({ ...base, ...categoryDefaults(pares), prize_1: "40" }, 5, "chance_express", categories);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors.prize_1).toBe("El primer premio debe ser mayor que la cobertura.");
  });

  it("ignores the category fields for every other system", () => {
    const result = parseLaboratoryForm({ ...DEFAULT_FORM, name: "x", category: "factoriales", entry_after: "9" }, 5, "chance_express", categories);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value.config).not.toHaveProperty("category");
  });

  it("adds «Categoría» to Chance Express only when the server sends the catalog", () => {
    const chance: LaboratoryOptions = { list: { id: "chance_express", name: "Loteka Chance Express", positions: 5 }, systems: [], prizes: [80, 8, 4, 2, 1], window: { start: null, end: null }, history_sha256: "d".repeat(64) };
    expect(systemChoices(chance)).toHaveLength(6);
    const withCatalog = systemChoices({ ...chance, categories });
    expect(withCatalog).toHaveLength(7);
    expect(withCatalog[6]).toEqual({ value: "category", label: "Categoría", available: true });
  });

  it("describes the category in headers", () => {
    expect(formatNumbers([1, 2, 6, 24])).toBe("01, 02, 06, 24");
    const parsed = parseLaboratoryForm(base, 5, "chance_express", categories);
    if (!parsed.ok) throw new Error("the form must be valid");
    const config = parsed.value.config;
    expect(categoryText(config)).toBe(" · categoría factoriales · entra a los 57 sorteos sin salir");
    expect(categoryText({ ...config, entry_after: undefined })).toBe(" · categoría factoriales");
  });
});
