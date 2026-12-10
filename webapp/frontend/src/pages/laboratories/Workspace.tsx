import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { MouseEvent } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { ApiError, NetworkError } from "../../api/client";
import { listLaboratories } from "../../api/laboratories";
import type { LaboratoryListItem } from "../../api/laboratories";
import type { ReferencePage } from "../../api/referenceLabs";
import { ErrorBanner, Loading } from "../../components/ui/Feedback";
import { count } from "./count";
import { stakeLabel, systemLabel } from "../reference-labs/lab-model";
import { categoryText, rankingParamsText } from "./form-model";
import { LaboratoryForm } from "./LaboratoryForm";
import { LaboratoryPanel } from "./LaboratoryPanel";
import { lastRunPresentation } from "./last-run";
import { formatAbsoluteDOP } from "./result-model";
import "../reference-labs/reference-labs.css";
import "./laboratories.css";

const PAGE = 200;
const CREATE_SEGMENT = "nuevo";

function failureText(error: unknown): string {
  if (error instanceof ApiError) return error.detail;
  if (error instanceof NetworkError) return "No se pudo contactar al servidor local. Revisá la conexión e intentá de nuevo.";
  return "No se pudo leer la lista de laboratorios.";
}
function summary(definition: LaboratoryListItem): string {
  const { config } = definition;
  const limit = config.max_session_draws === undefined ? "" : ` · máx ${config.max_session_draws} ${config.max_session_draws === 1 ? "día" : "días"}`;
  const cap = config.max_stake_per_number === undefined ? "" : ` · tope ${formatAbsoluteDOP(config.max_stake_per_number)}`;
  return `${systemLabel(config.system)} · ${config.coverage} ${config.coverage === 1 ? "número" : "números"} · ${stakeLabel(config.stake_style)}${rankingParamsText(config.ranking_params)}${categoryText(config)}${limit}${cap}`;
}

export function Workspace() {
  const { labId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const [compact, setCompact] = useState(() => typeof window.matchMedia === "function" && window.matchMedia("(max-width: 860px)").matches);
  const compactRef = useRef(compact);
  const stageRef = useRef<HTMLElement>(null);
  const restoreFocus = useRef<HTMLElement | null>(null);
  const focusOnNavigation = useRef(false);
  const [page, setPage] = useState<ReferencePage<LaboratoryListItem> | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [offset, setOffset] = useState(0);
  const [reload, setReload] = useState(0);
  const creating = labId === CREATE_SEGMENT;
  const refresh = useCallback(() => setReload((value) => value + 1), []);

  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const media = window.matchMedia("(max-width: 860px)");
    const update = () => {
      if (media.matches === compactRef.current) return;
      compactRef.current = media.matches;
      restoreFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      setCompact(media.matches);
    };
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  useLayoutEffect(() => {
    const element = restoreFocus.current;
    restoreFocus.current = null;
    if (element?.isConnected && document.activeElement !== element) element.focus({ preventScroll: true });
  }, [compact]);

  useLayoutEffect(() => {
    if (!focusOnNavigation.current) return;
    focusOnNavigation.current = false;
    stageRef.current?.focus({ preventScroll: true });
  }, [labId, location.key]);

  function requestPanelFocus(event: MouseEvent<HTMLAnchorElement>) {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    focusOnNavigation.current = true;
  }

  useEffect(() => {
    const controller = new AbortController(); let current = true;
    setFailure(null);
    listLaboratories({ offset, limit: PAGE }, { signal: controller.signal }).then((value) => {
      if (!current) return;
      if (offset > 0 && value.items.length === 0 && value.total > 0) { setOffset(Math.max(0, Math.ceil(value.total / PAGE - 1) * PAGE)); return; }
      setPage(value);
    }).catch((error: unknown) => { if (current && !(error instanceof Error && error.name === "AbortError")) setFailure(failureText(error)); });
    return () => { current = false; controller.abort(); };
  }, [offset, reload]);

  const sidebar = <aside key="sidebar" className="lab-sidebar" aria-label="Laboratorios guardados">
      <div className="lab-sidebar-head">
        <h2>Laboratorios</h2>
        <Link className="ledger-button ledger-button-secondary" to={`/laboratorios/${CREATE_SEGMENT}`} onClick={requestPanelFocus} aria-current={creating ? "page" : undefined}>Nuevo laboratorio</Link>
      </div>
      {failure ? <ErrorBanner cause="No pudimos cargar los laboratorios." recovery={failure} actionLabel="Reintentar" onAction={refresh} />
        : !page ? <Loading label="Cargando laboratorios…" rows={4} />
        : page.items.length === 0 ? <p className="reference-empty">No hay laboratorios guardados. Creá el primero con «Nuevo laboratorio».</p>
        : <>
          <ul className="lab-list">
            {page.items.map((definition) => {
              const result = lastRunPresentation(definition.last_run);
              return <li key={definition.id} data-result={result.state}>
                <Link to={`/laboratorios/${encodeURIComponent(definition.id)}`} onClick={requestPanelFocus} aria-current={labId === definition.id ? "page" : undefined}>
                  <span className="lab-list-name">{definition.name}</span>
                  <span className="lab-list-meta">{summary(definition)}</span>
                  <span className="lab-list-result" data-state={result.state}>
                    <span aria-hidden="true">{result.text}</span>
                    <span className="sr-only">{result.label}</span>
                  </span>
                </Link>
              </li>;
            })}
          </ul>
          <nav className="reference-pagination" aria-label="Paginación de laboratorios"><span>{count(page.total, "laboratorio", "laboratorios")}</span>
            <div><button type="button" className="ledger-button ledger-button-secondary" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - PAGE))}>Anterior</button>
              <button type="button" className="ledger-button ledger-button-secondary" disabled={offset + PAGE >= page.total} onClick={() => setOffset(offset + PAGE)}>Siguiente</button></div></nav>
        </>}
    </aside>;
  const stage = <section key="stage" className="lab-stage" ref={stageRef} tabIndex={-1} aria-label="Contenido del laboratorio">
      {creating ? <LaboratoryForm onCreated={(definition) => { setOffset(0); refresh(); navigate(`/laboratorios/${encodeURIComponent(definition.id)}`); }} />
        : labId ? <LaboratoryPanel key={labId} labId={labId} onRunsChanged={refresh} onDeleted={() => { refresh(); navigate("/laboratorios"); }} />
        : <section className="reference-page" aria-labelledby="lab-empty-title"><header className="reference-heading"><div><h2 id="lab-empty-title">Elegí un laboratorio</h2><p>Abrí uno de la lista para ejecutarlo y ver sus corridas, o definí uno nuevo con tus propias reglas. Describen el pasado; no predicen sorteos.</p></div></header></section>}
    </section>;

  return <div className="lab-workspace" data-selected={labId ? "true" : "false"}>
    {compact && labId ? [stage, sidebar] : [sidebar, stage]}
  </div>;
}
