import { useCallback, useEffect, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import { listLaboratories } from "../../api/laboratories";
import type { LaboratoryListItem } from "../../api/laboratories";
import { createSeguimiento, getSeguimiento, listSeguimientos } from "../../api/seguimientos";
import type { SeguimientoSummary } from "../../api/seguimientos";
import type { ReferencePage } from "../../api/referenceLabs";
import { Button, Field } from "../../components/ui/Controls";
import { Chip } from "../../components/ui/Data";
import { ErrorBanner, Loading } from "../../components/ui/Feedback";
import { formatNumber } from "../../lib/format";
import { NOT_A_GUARANTEE, SignedNet, failureText, startLabel, statusIsProblem, statusLabel } from "./seguimiento-model";
import "./seguimiento.css";

const PAGE_SIZE = 20;
const LABS_LIMIT = 200;

function NetCell({ net }: { net: number | null | undefined }) {
  if (net === undefined) return <span role="status" aria-label="Calculando">…</span>;
  if (net === null) return <span>—</span>;
  return <SignedNet amount={net} />;
}
function isAbort(error: unknown): boolean {
  return error instanceof Error && error.name === "AbortError";
}

export function SeguimientoListPage() {
  const navigate = useNavigate();
  const [offset, setOffset] = useState(0);
  const [page, setPage] = useState<ReferencePage<SeguimientoSummary> | null>(null);
  const [labs, setLabs] = useState<LaboratoryListItem[]>([]);
  const [labsFailure, setLabsFailure] = useState<string | null>(null);
  const [nets, setNets] = useState<Record<string, number | null>>({});
  const [loading, setLoading] = useState(true);
  const [failure, setFailure] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const [labId, setLabId] = useState("");
  const [name, setName] = useState("");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    let current = true;
    setLoading(true); setFailure(null);
    Promise.allSettled([
      listSeguimientos({ offset, limit: PAGE_SIZE }, { signal: controller.signal }),
      listLaboratories({ limit: LABS_LIMIT }, { signal: controller.signal }),
    ]).then(([pageResult, labsResult]) => {
      if (!current) return;
      if (pageResult.status === "rejected") {
        if (!isAbort(pageResult.reason)) setFailure(failureText(pageResult.reason));
      } else setPage(pageResult.value);
      if (labsResult.status === "fulfilled") { setLabs(labsResult.value.items); setLabsFailure(null); }
      else if (!isAbort(labsResult.reason)) setLabsFailure(failureText(labsResult.reason));
      setLoading(false);
      if (pageResult.status !== "fulfilled") return;
      // The list carries no results: each net comes from its own detail read.
      for (const item of pageResult.value.items) {
        getSeguimiento(item.id, { signal: controller.signal }).then(
          (detail) => { if (current) setNets((known) => ({ ...known, [item.id]: detail.results?.total_net ?? 0 })); },
          () => { if (current) setNets((known) => ({ ...known, [item.id]: null })); },
        );
      }
    });
    return () => { current = false; controller.abort(); };
  }, [offset, reload]);

  const retry = useCallback(() => setReload((value) => value + 1), []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (creating) return;
    setCreating(true); setCreateError(null);
    try {
      const created = await createSeguimiento(name, labId);
      navigate(`/seguimiento/${encodeURIComponent(created.id)}`);
    } catch (error) {
      setCreateError(failureText(error));
      setCreating(false);
    }
  }

  const items = page?.items ?? [];
  const total = page?.total ?? 0;
  let content: ReactNode;
  if (loading) content = <Loading label="Cargando seguimientos…" rows={3} />;
  else if (failure) content = <ErrorBanner cause="No pudimos cargar los seguimientos." recovery={failure} actionLabel="Reintentar" onAction={retry} />;
  else if (items.length) content = <>
      <section className="seg-table-wrap" aria-label="Lista de seguimientos" tabIndex={0}>
        <table className="seg-table">
          <thead><tr><th scope="col">Nombre</th><th scope="col">Inicio</th><th scope="col">Sorteos medidos</th><th scope="col">Neto</th><th scope="col">Estado</th></tr></thead>
          <tbody>{items.map((item) => <tr key={item.id}>
            <th scope="row"><Link className="link" to={`/seguimiento/${encodeURIComponent(item.id)}`}>{item.name}</Link></th>
            <td>Después del {startLabel(item.start_after_label)}</td>
            <td className="seg-num">{formatNumber(item.new_draws ?? 0)}</td>
            <td className="seg-num"><NetCell net={nets[item.id]} /></td>
            <td><Chip variant={statusIsProblem(item.status) ? "danger" : "neutral"}>{statusLabel(item.status)}</Chip></td>
          </tr>)}</tbody>
        </table>
      </section>
      <nav className="seg-pagination" aria-label="Paginación de seguimientos">
        <span>{formatNumber(total)} {total === 1 ? "seguimiento" : "seguimientos"} · {formatNumber(offset + 1)}–{formatNumber(Math.min(offset + PAGE_SIZE, total))}</span>
        <div>
          <Button disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - PAGE_SIZE))}>Anterior</Button>
          <Button disabled={offset + PAGE_SIZE >= total} onClick={() => setOffset(offset + PAGE_SIZE)}>Siguiente</Button>
        </div>
      </nav>
    </>;
  else content = <div className="seg-block"><h3>Todavía no hay seguimientos</h3><p>Creá el primero desde un laboratorio: empieza a medirse con el próximo sorteo.</p></div>;
  return <section className="seg-page" aria-labelledby="seg-title">
    <header className="seg-heading">
      <h2 id="seg-title">Seguimiento</h2>
      <p>Fijá hoy una estrategia y medila solo con los sorteos que salgan de acá en adelante, sin plata real. Así la suerte del pasado no te engaña. {NOT_A_GUARANTEE}.</p>
    </header>

    <form className="seg-block" aria-labelledby="seg-new-title" onSubmit={(event) => void submit(event)}>
      <h3 id="seg-new-title">Nuevo seguimiento</h3>
      <p>Se crea a partir de un laboratorio que ya tengas. Al crearlo se congela hoy: solo cuenta los sorteos que vengan después, y la configuración no se puede editar nunca (solo podés cambiarle el nombre o borrarlo).</p>
      {labsFailure && <p role="alert" className="seg-error">No pudimos leer los laboratorios. {labsFailure}</p>}
      <div className="seg-form">
        <div className="ledger-field">
          <label className="ledger-label" htmlFor="seg-lab">Laboratorio de origen</label>
          <select id="seg-lab" className="ledger-control" value={labId} onChange={(event) => setLabId(event.target.value)} required>
            <option value="">Elegí un laboratorio</option>
            {labs.map((lab) => <option key={lab.id} value={lab.id}>{lab.name}</option>)}
          </select>
        </div>
        <Field id="seg-name" label="Nombre del seguimiento" value={name} onChange={(event) => setName(event.target.value)} maxLength={120} required autoComplete="off" />
        {createError && <p role="alert" className="seg-error seg-form-error">{createError}</p>}
        <div className="seg-form-actions">
          <Button type="submit" variant="primary" loading={creating} disabled={!labId || !name}>{creating ? "Creando…" : "Crear seguimiento"}</Button>
        </div>
      </div>
    </form>

    {content}
  </section>;
}
