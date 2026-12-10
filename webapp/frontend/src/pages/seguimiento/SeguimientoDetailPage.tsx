import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { deleteSeguimiento, getSeguimiento, renameSeguimiento } from "../../api/seguimientos";
import type { SeguimientoControl, SeguimientoDetail } from "../../api/seguimientos";
import { ConfirmDialog } from "../../components/ConfirmDialog";
import { Button, Field } from "../../components/ui/Controls";
import { Chip } from "../../components/ui/Data";
import { ErrorBanner, Loading } from "../../components/ui/Feedback";
import { formatNumber, formatSignedDOP, formatTwoDigit } from "../../lib/format";
import { NOT_A_GUARANTEE, SignedNet, drawsLabel, failureText, monthLabel, startLabel, statusIsProblem, statusLabel } from "./seguimiento-model";
import "./seguimiento.css";

const NO_COMPARISON = "Todavía no hay sorteos para comparar.";
const absolute = (amount: number) => formatSignedDOP(amount).replace(/^\+/, "");

function ControlText({ control }: { control: SeguimientoControl | null | undefined }) {
  if (!control) return <p>{NO_COMPARISON}</p>;
  const better = Math.round(control.percentile);
  return <>
    <p><strong>Mejor que el {formatNumber(better)} % de {formatNumber(control.n)} estrategias al azar</strong></p>
    <p className="seg-note">Las estrategias al azar eligen números sin ningún criterio, con la misma apuesta, capital, meta y sorteos. Neto típico del azar: {formatSignedDOP(control.control_median_net)} (el 90 % de ellas quedó entre {formatSignedDOP(control.control_p5_net)} y {formatSignedDOP(control.control_p95_net)}). Con pocos sorteos, esta comparación dice poco.</p>
  </>;
}

export function SeguimientoDetailPage() {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const [detail, setDetail] = useState<SeguimientoDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [failure, setFailure] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);
  const [renamed, setRenamed] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    let current = true;
    setLoading(true); setFailure(null);
    getSeguimiento(id, { signal: controller.signal }).then((value) => {
      if (!current) return;
      setDetail(value); setName(value.name); setLoading(false);
    }, (error: unknown) => {
      if (!current || (error instanceof Error && error.name === "AbortError")) return;
      setFailure(failureText(error)); setLoading(false);
    });
    return () => { current = false; controller.abort(); };
  }, [id, reload]);
  const retry = useCallback(() => setReload((value) => value + 1), []);

  async function rename(event: FormEvent) {
    event.preventDefault();
    if (!detail || saving) return;
    setSaving(true); setActionError(null); setRenamed(false);
    try {
      const saved = await renameSeguimiento(detail.id, name);
      setDetail({ ...detail, name: saved.name }); setName(saved.name); setRenamed(true);
    } catch (error) {
      setActionError(failureText(error));
    } finally { setSaving(false); }
  }
  async function confirmDelete() {
    if (!detail || deleting) return;
    setDeleting(true); setActionError(null);
    try {
      await deleteSeguimiento(detail.id);
      navigate("/seguimiento");
    } catch (error) {
      setActionError(failureText(error)); setConfirming(false); setDeleting(false);
    }
  }

  if (loading) return <Loading label="Cargando seguimiento…" rows={4} />;
  if (failure || !detail) return <section className="seg-page">
    <ErrorBanner cause="No pudimos cargar el seguimiento." recovery={failure ?? ""} actionLabel="Reintentar" onAction={retry} />
    <Link className="link seg-back" to="/seguimiento">Volver a Seguimiento</Link>
  </section>;

  const { results, today, control } = detail;
  const problem = statusIsProblem(detail.status);
  const waiting = detail.status === "esperando_primer_sorteo";
  const stake = today && today.stake_total > 0
    ? `${absolute(today.stake_per_number)} por número (${absolute(today.stake_total)} en total)`
    : "Hoy no hay apuesta";
  return <section className="seg-page" aria-labelledby="seg-detail-title">
    <Link className="link seg-back" to="/seguimiento">← Volver a Seguimiento</Link>
    <header className="seg-heading">
      <h2 id="seg-detail-title">{detail.name}</h2>
      <p>Empezó después del sorteo del {startLabel(detail.start_after_label)}. Solo cuentan los sorteos que salgan desde entonces; la configuración quedó congelada.</p>
    </header>

    <section className={`seg-block ${problem ? "seg-status-problem" : ""}`} aria-labelledby="seg-status-title" role={problem ? "alert" : undefined}>
      <h3 id="seg-status-title">Estado</h3>
      <p><Chip variant={problem ? "danger" : "neutral"}>{statusLabel(detail.status)}</Chip></p>
      <p>{detail.message}</p>
      {!problem && <p>{waiting ? "Todavía no salió ningún sorteo después del inicio: los resultados están en cero." : `Sorteos medidos: ${drawsLabel(detail.new_draws ?? 0)}.`}</p>}
    </section>

    {today && <section className="seg-block" aria-labelledby="seg-today-title">
      <h3 id="seg-today-title">Hoy jugá</h3>
      <p>Para el próximo sorteo, calculado solo con sorteos anteriores:</p>
      <ul className="seg-picks" aria-label={today.picks.length === 1 ? "Número para jugar" : "Números para jugar"}>
        {today.picks.map((pick) => <li key={pick} className="seg-pick">{formatTwoDigit(pick)}</li>)}
      </ul>
      <p>Apuesta: {stake}.</p>
      <p>Sesión {formatNumber(today.session.number)}: {drawsLabel(today.session.draws)} jugados, saldo {absolute(today.session.balance)} de {absolute(today.session.capital)}, meta {absolute(today.session.goal)}.</p>
      <p className="seg-note">Es solo para anotar: no se juega plata real.</p>
    </section>}

    {results && <section className="seg-block" aria-labelledby="seg-results-title">
      <h3 id="seg-results-title">Resultados</h3>
      <dl className="seg-stats">
        <div><dt>Neto</dt><dd><SignedNet amount={results.total_net} /></dd></div>
        <div><dt>Metas</dt><dd>{formatNumber(results.goals)}</dd></div>
        <div><dt>Quiebras</dt><dd>{formatNumber(results.ruins)}</dd></div>
        <div><dt>Días promedio por meta</dt><dd>{results.avg_draws_per_goal === null ? "—" : formatNumber(results.avg_draws_per_goal)}</dd></div>
        <div><dt>Sorteos medidos</dt><dd>{formatNumber(results.draws)}</dd></div>
      </dl>
      {results.net_by_month.length ? <section className="seg-table-wrap" aria-label="Neto por mes" tabIndex={0}>
        <table className="seg-table">
          <caption>Neto por mes (cada sesión cuenta en el mes de su último sorteo)</caption>
          <thead><tr><th scope="col">Mes</th><th scope="col">Neto</th><th scope="col">Metas</th><th scope="col">Quiebras</th></tr></thead>
          <tbody>{results.net_by_month.map((row) => <tr key={row.month}>
            <th scope="row">{monthLabel(row.month)}</th>
            <td className="seg-num"><SignedNet amount={row.net} /></td>
            <td className="seg-num">{formatNumber(row.goals)}</td>
            <td className="seg-num">{formatNumber(row.ruins)}</td>
          </tr>)}</tbody>
        </table>
      </section> : <p>Todavía no hay resultados por mes.</p>}
    </section>}

    {!problem && <section className="seg-block" aria-labelledby="seg-control-title">
      <h3 id="seg-control-title">¿Mejor que el azar?</h3>
      <ControlText control={control} />
    </section>}

    <section className="seg-block" aria-labelledby="seg-manage-title">
      <h3 id="seg-manage-title">Nombre y borrado</h3>
      {actionError && <p role="alert" className="seg-error">{actionError}</p>}
      {renamed && <p role="status">Nombre cambiado.</p>}
      <form className="seg-actions" onSubmit={(event) => void rename(event)}>
        <Field id="seg-rename" label="Nombre del seguimiento" value={name} onChange={(event) => { setName(event.target.value); setRenamed(false); }} maxLength={120} required autoComplete="off" />
        <Button type="submit" loading={saving} disabled={!name || name === detail.name}>Cambiar nombre</Button>
      </form>
      <div className="seg-actions"><Button variant="ghost" disabled={deleting} onClick={() => { setActionError(null); setConfirming(true); }}>Borrar seguimiento</Button></div>
    </section>

    <p className="seg-note">{NOT_A_GUARANTEE}.</p>
    <ConfirmDialog open={confirming} title="Borrar este seguimiento" description={`Se borra “${detail.name}” con todo su historial de resultados. No se puede deshacer.`} confirmLabel={deleting ? "Borrando…" : "Borrar"} onCancel={() => { if (!deleting) setConfirming(false); }} onConfirm={() => void confirmDelete()} />
  </section>;
}
