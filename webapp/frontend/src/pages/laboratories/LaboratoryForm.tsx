import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { ApiError, NetworkError } from "../../api/client";
import { createLaboratory, getLaboratoryOptions } from "../../api/laboratories";
import type { LaboratoryDefinition, LaboratoryOptions } from "../../api/laboratories";
import { Button, Disclosure, Field } from "../../components/ui/Controls";
import { ErrorBanner, Loading } from "../../components/ui/Feedback";
import { CATEGORY_SYSTEM, ENSEMBLE_COMPONENTS, HALF_LIFE_MAX, HALF_LIFE_MIN, PRIZE_FIELDS, RANKING_WINDOW_MAX, RANKING_WINDOW_MIN, buildDefaultForm, categoryDefaults, chosenComponents, formatNumbers, initialCategory, parseLaboratoryForm, prizeFieldsFor, rankingParamFields, stakeChoices, systemChoices } from "./form-model";
import type { FormErrors, FormField, FormValues } from "./form-model";
import { LaboratoryOptionHelp } from "./LaboratoryOptionHelp";
import type { HelpKind } from "./option-help";

function failureText(error: unknown): string {
  if (error instanceof ApiError) return error.detail;
  if (error instanceof NetworkError) return "No se pudo contactar al servidor local. Verificá la lista antes de intentar de nuevo.";
  return "No se pudo crear el laboratorio.";
}

function loadFailureText(error: unknown): string {
  if (error instanceof ApiError) return error.detail;
  if (error instanceof NetworkError) return "No se pudo contactar al servidor local.";
  return "No se pudieron leer las opciones de la lista activa.";
}

interface Props { onCreated: (definition: LaboratoryDefinition) => void }

const FIELD_LABELS: Record<FormField, string> = {
  name: "Nombre", system: "Sistema de selección", category: "Categoría", entry_after: "Entrar solo cuando esté atrasada", stake_style: "Estilo de apuesta",
  coverage: "Cobertura (números)", capital: "Capital inicial", goal: "Meta de saldo", max_session_draws: "Máximo de días por sesión",
  max_stake_per_number: "Apuesta máxima por número",
  rp_window: "Ventana (sorteos)", rp_half_life: "Vida media (sorteos)", rp_scope: "Mirar", rp_components: "Componentes del ensamble", rp_tie_break: "Desempate",
  prize_1: "Premio 1.º", prize_2: "Premio 2.º", prize_3: "Premio 3.º", prize_4: "Premio 4.º", prize_5: "Premio 5.º",
  window_start: "Ventana: inicio", window_end: "Ventana: fin",
};
const FIELD_ORDER: FormField[] = ["name", "system", "category", "entry_after", "stake_style", "coverage", "capital", "goal", "max_session_draws", "max_stake_per_number", ...PRIZE_FIELDS, "rp_window", "rp_half_life", "rp_scope", "rp_components", "rp_tie_break", "window_start", "window_end"];

function fieldId(field: FormField): string {
  if (field === "window_start") return "lab-window-start";
  if (field === "window_end") return "lab-window-end";
  if (field.startsWith("rp_")) return `lab-${field.replace("_", "-")}`;
  return `lab-${field}`;
}

/** Loads what the active list allows (prize count, defaults, window, systems) before showing the form. */
export function LaboratoryForm({ onCreated }: Props) {
  const [options, setOptions] = useState<LaboratoryOptions | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const retry = useCallback(() => setReload((value) => value + 1), []);
  useEffect(() => {
    const controller = new AbortController(); let current = true;
    setOptions(null); setLoadError(null);
    getLaboratoryOptions({ signal: controller.signal }).then((value) => { if (current) setOptions(value); })
      .catch((error: unknown) => { if (current && !(error instanceof Error && error.name === "AbortError")) setLoadError(loadFailureText(error)); });
    return () => { current = false; controller.abort(); };
  }, [reload]);
  if (loadError) return <ErrorBanner cause="No pudimos preparar el formulario." recovery={loadError} actionLabel="Reintentar" onAction={retry} />;
  if (!options) return <Loading label="Cargando opciones de la lista…" rows={4} />;
  return <LaboratoryFormBody key={options.list.id} options={options} onCreated={onCreated} />;
}

function LaboratoryFormBody({ options, onCreated }: Props & { options: LaboratoryOptions }) {
  const positions = options.list.positions;
  const prizeFields = prizeFieldsFor(positions);
  const choices = systemChoices(options);
  const systemIds = choices.filter((choice) => choice.available).map((choice) => choice.value);
  const [values, setValues] = useState<FormValues>(() => buildDefaultForm(options));
  const [errors, setErrors] = useState<FormErrors>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [help, setHelp] = useState<HelpKind | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const focusInvalid = useRef(false);

  useLayoutEffect(() => {
    if (!focusInvalid.current) return;
    focusInvalid.current = false;
    formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [errors]);

  const params = rankingParamFields(values.system, options.list.id);
  const anyParam = params.window || params.halfLife || params.scope || params.components || params.tieBreak;
  const components = chosenComponents(values.rp_components);
  const toggleComponent = (component: string, checked: boolean) => setValues((current) => {
    const now = chosenComponents(current.rp_components);
    const base = now.length === 0 ? [...ENSEMBLE_COMPONENTS] : now;
    const next = checked ? [...base, component] : base.filter((item) => item !== component);
    const ordered = ENSEMBLE_COMPONENTS.filter((item) => next.includes(item));
    return { ...current, rp_components: ordered.length === ENSEMBLE_COMPONENTS.length ? "" : ordered.join(",") };
  });
  const set = (field: FormField) => (value: string) => setValues((current) => ({ ...current, [field]: value }));
  const categories = options.categories ?? [];
  const isCategory = values.system === CATEGORY_SYSTEM;
  const chosenCategory = categories.find((item) => item.id === values.category);
  const pickCategory = (id: string) => setValues((current) => {
    const found = categories.find((item) => item.id === id);
    return found ? { ...current, ...categoryDefaults(found) } : { ...current, category: id };
  });
  const pickSystem = (system: string) => setValues((current) => {
    const first = system === CATEGORY_SYSTEM && !categories.some((item) => item.id === current.category) ? initialCategory(categories) : undefined;
    return { ...current, system, ...(first ? categoryDefaults(first) : {}) };
  });

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (saving) return;
    const parsed = parseLaboratoryForm(values, positions, options.list.id, categories);
    if (!parsed.ok) { focusInvalid.current = true; setErrors(parsed.errors); setFailure(null); return; }
    setErrors({}); setFailure(null); setSaving(true);
    try {
      onCreated(await createLaboratory(parsed.value.name, parsed.value.config));
    } catch (error) {
      setFailure(failureText(error));
    } finally { setSaving(false); }
  }

  return <form ref={formRef} className="lab-form" onSubmit={(event) => void submit(event)} noValidate aria-labelledby="lab-form-title">
    <header className="reference-heading"><div><h2 id="lab-form-title">Nuevo laboratorio</h2><p>{options.list.id === "chance_express" ? "Definí las reglas una vez; quedan fijas y cada ejecución las reproduce sobre la fuente histórica congelada." : `Definí las reglas una vez; quedan fijas y cada ejecución las reproduce sobre la lista «${options.list.name}».`}</p></div></header>
    {Object.keys(errors).length > 0 && <div className="reference-action-error lab-form-errors" role="alert">
      <p>Revisá los campos señalados.</p>
      <ul>{FIELD_ORDER.filter((field) => errors[field]).map((field) => <li key={field}>
        <a href={`#${fieldId(field)}`} onClick={(event) => { event.preventDefault(); formRef.current?.querySelector<HTMLElement>(`#${fieldId(field)}`)?.focus(); }}>{FIELD_LABELS[field]}</a>
      </li>)}</ul>
    </div>}
    <Field id="lab-name" label="Nombre" value={values.name} onChange={(event) => set("name")(event.target.value)} error={errors.name} hint="Un nombre que no uses en otro laboratorio." autoComplete="off" />
    <div className="lab-form-row">
      <div className="ledger-field"><div className="lab-field-label"><label className="ledger-label" htmlFor="lab-system">Sistema de selección</label>
        <LaboratoryOptionHelp kind="system" systemIds={systemIds} listId={options.list.id} value={values.system} open={help === "system"} onOpen={() => setHelp("system")} onClose={() => setHelp(null)} /></div>
        <select id="lab-system" className="ledger-control" value={values.system} onChange={(event) => pickSystem(event.target.value)}>{choices.map((system) => <option key={system.value} value={system.value} disabled={!system.available}>{system.available ? system.label : `${system.label} — ${system.reason ?? "No disponible para esta lista"}`}</option>)}</select></div>
      <div className="ledger-field"><div className="lab-field-label"><label className="ledger-label" htmlFor="lab-stake">Estilo de apuesta</label>
        <LaboratoryOptionHelp kind="stake_style" firstPrize={options.prizes[0]} value={values.stake_style} open={help === "stake_style"} onOpen={() => setHelp("stake_style")} onClose={() => setHelp(null)} /></div>
        <select id="lab-stake" className="ledger-control" value={values.stake_style} onChange={(event) => set("stake_style")(event.target.value)}>{stakeChoices(options).map((style) => <option key={style.value} value={style.value}>{style.label}</option>)}</select></div>
      <Field id="lab-coverage" label="Cobertura (números)" inputMode="numeric" value={values.coverage} onChange={(event) => set("coverage")(event.target.value)} error={errors.coverage} disabled={isCategory}
        hint={isCategory ? "Es la cantidad de números de la categoría." : "De 1 a 50."} />
    </div>
    {isCategory && <div className="lab-form-row lab-category">
      <div className="ledger-field"><label className="ledger-label" htmlFor="lab-category">Categoría</label>
        <select id="lab-category" className="ledger-control" value={values.category} aria-invalid={errors.category ? true : undefined} aria-describedby="lab-category-numbers" onChange={(event) => pickCategory(event.target.value)}>
          {categories.map((item) => <option key={item.id} value={item.id}>{item.label} ({item.numbers.length})</option>)}</select>
        <p id="lab-category-numbers" className="ledger-hint">{chosenCategory ? `Números (${chosenCategory.numbers.length}): ${formatNumbers(chosenCategory.numbers)}` : "Elegí una categoría para ver sus números."}</p>
        {errors.category && <p className="ledger-error">{errors.category}</p>}</div>
      <Field id="lab-entry_after" label="Entrar solo cuando esté atrasada (N sorteos)" inputMode="numeric" value={values.entry_after} onChange={(event) => set("entry_after")(event.target.value)} error={errors.entry_after} placeholder="Siempre"
        hint={`Espera sin apostar hasta que ningún número de la categoría salga primero N sorteos seguidos; juega una sesión y, al cerrarse, vuelve a esperar.${chosenCategory ? ` Sugerido: ${chosenCategory.entry_after_default}, la espera que se supera 1 de cada 10 veces.` : ""} Vacío apuesta en todos los sorteos.`} />
      <p className="ledger-hint lab-category-warning" role="note">Ojo: a la larga devuelve lo mismo que paga la lotería. Esperar a que la categoría esté atrasada no cambia ese promedio, solo reparte cuándo apostás.</p>
    </div>}
    <div className="lab-form-row">
      <Field id="lab-capital" label="Capital inicial" inputMode="numeric" value={values.capital} onChange={(event) => set("capital")(event.target.value)} error={errors.capital} />
      <Field id="lab-goal" label="Meta de saldo" inputMode="numeric" value={values.goal} onChange={(event) => set("goal")(event.target.value)} error={errors.goal} />
      <Field id="lab-max_session_draws" label="Máximo de días por sesión" inputMode="numeric" value={values.max_session_draws} onChange={(event) => set("max_session_draws")(event.target.value)} error={errors.max_session_draws} hint="Si una sesión no llega a la meta en esos sorteos, termina y empieza otra." placeholder="Sin límite" />
      <Field id="lab-max_stake_per_number" label="Apuesta máxima por número" inputMode="numeric" value={values.max_stake_per_number} onChange={(event) => set("max_stake_per_number")(event.target.value)} error={errors.max_stake_per_number} hint="Como el tope de la banca: ningún número recibe más que esto por sorteo." placeholder="Sin tope" />
    </div>
    <p className="ledger-hint lab-stake-rules-note">Reglas de apuesta corregidas (v2)</p>
    {anyParam && <Disclosure summary="Parámetros del sistema" className="lab-system-params">
      <p className="ledger-hint">Todo es opcional: vacío usa el valor por defecto (500 sorteos de ventana o vida media). Una ventana corta reacciona más rápido a los últimos sorteos.</p>
      <div className="lab-form-row">
        {params.window && <Field id="lab-rp-window" label="Ventana (sorteos)" inputMode="numeric" value={values.rp_window} onChange={(event) => set("rp_window")(event.target.value)} error={errors.rp_window} hint={`Entre ${RANKING_WINDOW_MIN} y ${RANKING_WINDOW_MAX}.`} placeholder={values.system === "freq_hist" ? "Todo el historial" : "500"} />}
        {params.halfLife && <Field id="lab-rp-half-life" label="Vida media (sorteos)" inputMode="numeric" value={values.rp_half_life} onChange={(event) => set("rp_half_life")(event.target.value)} error={errors.rp_half_life} hint={`Entre ${HALF_LIFE_MIN} y ${HALF_LIFE_MAX}: cada ese número de sorteos, una aparición pesa la mitad.`} placeholder="500" />}
        {params.scope && <div className="ledger-field"><div className="lab-field-label"><label className="ledger-label" htmlFor="lab-rp-scope">Mirar</label></div>
          <select id="lab-rp-scope" className="ledger-control" value={values.rp_scope} onChange={(event) => set("rp_scope")(event.target.value)}>
            <option value="">Por defecto (1.er lugar)</option><option value="position">1.er lugar</option><option value="any">Cualquier lugar</option></select>
          <p className="ledger-hint">Cualquier lugar cuenta también el 2.º y el 3.er premio.</p></div>}
        <div className="ledger-field"><div className="lab-field-label"><label className="ledger-label" htmlFor="lab-rp-tie-break">Desempate</label></div>
          <select id="lab-rp-tie-break" className="ledger-control" value={values.rp_tie_break} onChange={(event) => set("rp_tie_break")(event.target.value)}>
            <option value="">Por defecto (fijo)</option><option value="fixed">Fijo</option><option value="seeded">Variado</option></select>
          <p className="ledger-hint">Cuando varios números empatan: fijo siempre favorece los mismos; variado los alterna según el sorteo, sin usar datos futuros.</p></div>
      </div>
      {params.components && <fieldset className="lab-prizes" id="lab-rp-components" aria-invalid={errors.rp_components ? true : undefined}><legend className="ledger-label">Componentes del ensamble</legend>
        <p className="ledger-hint">Vacío usa los siete. Fríos y Ciclo vencido son casi iguales (se repiten): con ambos ese voto pesa doble. Fríos y Ciclo vencido votan al revés de Frecuencia reciente y Decaimiento: uno prefiere los que llevan más sin salir y el otro los que salieron hace poco, así que se anulan entre sí. Elegí al menos 2.</p>
        <div className="lab-form-row">{ENSEMBLE_COMPONENTS.map((component) => <Field key={component} id={`lab-rp-component-${component}`} type="checkbox" label={systemChoices(options).find((choice) => choice.value === component)?.label ?? component}
          checked={components.length === 0 || components.includes(component)} onChange={(event) => toggleComponent(component, event.target.checked)} />)}</div>
        {errors.rp_components && <p className="ledger-error">{errors.rp_components}</p>}
      </fieldset>}
    </Disclosure>}
    <fieldset className="lab-prizes"><legend className="ledger-label">Premios por posición</legend>
      <div className="lab-form-row lab-form-row-prizes" style={{ ["--prize-count" as string]: prizeFields.length }}>{prizeFields.map((field, index) => <Field key={field} id={`lab-${field}`} label={`${index + 1}.º`} inputMode="numeric" value={values[field]} onChange={(event) => set(field)(event.target.value)} error={errors[field]} />)}</div>
    </fieldset>
    <div className="lab-form-row">
      <Field id="lab-window-start" label="Ventana: inicio" value={values.window_start} onChange={(event) => set("window_start")(event.target.value)} error={errors.window_start} hint="AAAA-MM-DD HH:MM" />
      <Field id="lab-window-end" label="Ventana: fin" value={values.window_end} onChange={(event) => set("window_end")(event.target.value)} error={errors.window_end} hint="AAAA-MM-DD HH:MM" />
    </div>
    {failure && <div className="reference-action-error" role="alert"><p>{failure}</p></div>}
    <div className="reference-run-action"><Button type="submit" variant="primary" loading={saving}>Crear laboratorio</Button><span>No ejecuta nada: solo guarda las reglas.</span></div>
  </form>;
}
