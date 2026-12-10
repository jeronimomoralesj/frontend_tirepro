"use client";

import WorkspaceSummary from "../components/WorkspaceSummary";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, CircleAlert, RefreshCw } from "lucide-react";
import { useTireProLocale } from "@/shared/useTireProLocale";
import { groupRows, readAttention, verifyFleetSession } from "./model";
import type { AttentionRow, GroupMode } from "./model";
import styles from "./attention.module.css";

const API = process.env.NEXT_PUBLIC_API_URL
  ? `${process.env.NEXT_PUBLIC_API_URL.replace(/\/$/, "")}/api`
  : "https://api.tirepro.com.co/api";
const ASSIGNMENTS = process.env.NEXT_PUBLIC_FLEET_ASSIGNMENTS_ENABLED === "true";
const PAGE_SIZE = 50;

type State =
  | { type: "loading" }
  | { type: "denied" }
  | { type: "error"; partial: boolean }
  | { type: "ready"; rows: AttentionRow[]; canAssign: boolean };

export default function AttentionPage() {
  const locale = useTireProLocale();
  const tr = (es: string, en: string) => locale === "en" ? en : es;
  const [state, setState] = useState<State>({ type: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [group, setGroup] = useState<GroupMode>("priority");
  const [limit, setLimit] = useState(PAGE_SIZE);
  const groups = useMemo(() => state.type === "ready" ? groupRows(state.rows, group) : [], [state, group]);

  useEffect(() => {
    // All scope input comes from the token-authenticated server response, never
    // a cached user, plan, URL param or unverified browser role.
    const controller = new AbortController();
    let pages = 0;
    async function get(path: string, token: string): Promise<unknown> {
      const response = await fetch(`${API}${path}`, {
        headers: { Authorization: `Bearer ${token}` },
        signal: controller.signal,
        cache: "no-store",
      });
      if (!response.ok) throw new Error("Attention request failed");
      return response.json();
    }
    async function load() {
      try {
        const token = localStorage.getItem("token");
        if (!token) {
          setState({ type: "denied" });
          return;
        }
        const session = verifyFleetSession(await get("/users/me", token));
        if (controller.signal.aborted) return;
        if (!session) {
          setState({ type: "denied" });
          return;
        }
        const rows = await readAttention(session.companyId, (priority, offset) => {
          const query = new URLSearchParams({ companyId: session.companyId, alertLevel: priority, limit: "500", offset: String(offset) });
          return get(`/tires/list?${query}`, token);
        }, () => { pages++; });
        if (!controller.signal.aborted) setState({ type: "ready", rows, canAssign: ASSIGNMENTS && session.allowAssign });
      } catch {
        if (!controller.signal.aborted) {
          setState({ type: "error", partial: pages > 0 });
          controller.abort();
        }
      }
    }
    void load();
    return () => controller.abort();
  }, [attempt]);

  function refresh() {
    setState({ type: "loading" });
    setLimit(PAGE_SIZE);
    setAttempt((current) => current + 1);
  }
  const priorityName = (p: AttentionRow["priority"]) => p === "critical" ? tr("Crítica", "Critical") : tr("Advertencia", "Warning");
  const dateFormatter = new Intl.DateTimeFormat(locale === "en" ? "en-US" : "es-CO", { dateStyle: "medium", timeZone: "UTC" });
  let remaining = limit;

  return (
    <section className={styles.attention} aria-labelledby="attention-heading">
      <WorkspaceSummary title={tr("Requiere atención", "Needs attention")} titleId="attention-heading"
        description={tr("Alertas críticas y advertencias registradas en tus llantas montadas.", "Recorded critical and warning flags on your mounted tires.")}
        actions={
          <button className={styles.control} type="button" onClick={refresh} disabled={state.type === "loading"}>
            <RefreshCw size={17} aria-hidden /> {tr("Actualizar", "Refresh")}
          </button>
        }
      />

      {state.type === "loading" && <div className={styles.empty} role="status">{tr("Cargando alertas…", "Loading flags…")}</div>}
      {state.type === "denied" && <div className={styles.empty} role="status">{tr("No tienes acceso a las alertas de flota con esta cuenta.", "This account does not have access to fleet flags.")}</div>}
      {state.type === "error" && (
        <div className={styles.empty} role="alert">
          <CircleAlert size={20} aria-hidden />
          {state.partial
            ? tr("No se cargaron todas las alertas. No se muestran resultados parciales.", "Not all flags loaded. Partial results are hidden.")
            : tr("No pudimos cargar las alertas. Intenta actualizar.", "Could not load the flags. Try refreshing.")}
        </div>
      )}
      {state.type === "ready" && state.rows.length === 0 && (
        <div className={styles.empty} role="status">{tr("No hay alertas críticas ni advertencias registradas para llantas montadas.", "No critical or warning flags are recorded for mounted tires.")}</div>
      )}
      {state.type === "ready" && state.rows.length > 0 && (
        <>
          <div className={styles.toolbar}>
            <p>{state.rows.length} {state.rows.length === 1 ? tr("alerta", "flag") : tr("alertas", "flags")}</p>
            <label>
              {tr("Agrupar por", "Group by")}
              <select value={group} onChange={(event) => {
                setGroup(event.target.value === "vehicle" ? "vehicle" : "priority");
                setLimit(PAGE_SIZE);
              }}>
                <option value="priority">{tr("Prioridad", "Priority")}</option>
                <option value="vehicle">{tr("Vehículo", "Vehicle")}</option>
              </select>
            </label>
          </div>
          {!state.canAssign && <p className={styles.hint}>{tr("Las asignaciones no están disponibles para esta cuenta.", "Assignments are unavailable for this account.")}</p>}
          <div className={styles.groups}>
            {groups.map(({ key, first, rows }) => {
              if (remaining <= 0) return null;
              const visible = rows.slice(0, remaining);
              remaining -= visible.length;
              return (
                <section className={styles.group} key={key}>
                  <h2>{group === "priority" ? priorityName(first.priority) : first.plate || `${tr("Vehículo", "Vehicle")} · ${first.vehicleId.slice(-6)}`} <span>{rows.length}</span></h2>
                  <ul>
                    {visible.map((row) => (
                      <li className={styles.row} key={row.id}>
                        <div className={styles.summary}>
                          <strong>{row.serial || tr("Llanta sin número de serie", "Tire without serial number")}</strong>
                          <small>{[group === "priority" ? row.plate || tr("Placa no disponible", "Plate unavailable") : null,
                            row.position ? `${tr("Posición", "Position")} ${row.position}` : null,
                            row.date ? dateFormatter.format(new Date(row.date)) : tr("Sin fecha de inspección", "No inspection date"),
                          ].filter(Boolean).join(" · ")}</small>
                        </div>
                        <span className={styles.badge} data-priority={row.priority}>{priorityName(row.priority)}</span>
                        {state.canAssign && (row.inspectionId
                          ? <Link className={styles.assign} href={`/dashboard/assignments?${new URLSearchParams({ inspectionId: row.inspectionId, lang: locale })}`} prefetch={false}
                              aria-label={`${tr("Asignar", "Assign")} ${row.serial || tr("llanta", "tire")}`}>
                              {tr("Asignar", "Assign")} <ArrowRight size={16} aria-hidden />
                            </Link>
                          : <small className={styles.noAssignment}>{tr("No hay inspección vinculable", "No linkable inspection")}</small>)}
                      </li>
                    ))}
                  </ul>
                </section>
              );
            })}
          </div>
          {state.rows.length > limit && <button className={styles.control} type="button" onClick={() => setLimit((value) => value + PAGE_SIZE)}>{tr("Ver más", "Show more")}</button>}
        </>
      )}
    </section>
  );
}
