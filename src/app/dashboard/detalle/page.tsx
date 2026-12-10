"use client";

import { useTireProCopy, useTireProLocale } from "@/shared/useTireProLocale";

import { useState, useEffect, useMemo, useRef, useDeferredValue, startTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Calendar, Pencil, ChevronUp, ChevronDown, EyeOff, Eye, RotateCcw } from "lucide-react";
import FilterFab from "../components/FilterFab";
import type { FilterOption } from "../components/FilterFab";
import LazyMount from "@/shared/LazyMount";
import { AdvancedCondition, passAllAdvanced } from "@/shared/advancedFilters";

import SemaforoPie from "../cards/semaforoPie";
import SemaforoTabla from "../cards/semaforoTabla";
import TablaCpk from "../cards/tablaCpk";
import PorMarca from "../cards/porMarca";
import PorBanda from "../cards/porBanda";
import PorDimension from "../cards/porDimension";
import PorVida from "../cards/porVida";
import PromedioEje from "../cards/promedioEje";
import TipoVehiculo from "../cards/tipoVehiculo";
import HistoricChart from "../cards/historicChart";
import ReencaucheHistorico from "../cards/reencaucheHistorico";
import TanqueMilimetro from "../cards/tanqueMilimetro";
import ProyeccionVida from "../cards/ProyeccionVida";

/* -- API ------------------------------------------------------------------- */

const API_BASE = process.env.NEXT_PUBLIC_API_URL
  ? `${process.env.NEXT_PUBLIC_API_URL}/api`
  : "https://api.tirepro.com.co/api";

function authFetch(url: string, opts: RequestInit = {}): Promise<Response> {
  const token =
    typeof window !== "undefined" ? (localStorage.getItem("token") ?? "") : "";
  return fetch(url, {
    ...opts,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(opts.headers ?? {}),
    },
  });
}

/* -- Raw types (API shape) ------------------------------------------------- */

type RawCosto = { valor: number; fecha: string | Date };
type RawInspeccion = {
  id: string; tireId: string; fecha: string | Date;
  profundidadInt: number; profundidadCen: number; profundidadExt: number;
  cpk: number | null; cpkProyectado: number | null; cpt: number | null; cptProyectado: number | null;
  diasEnUso: number | null; mesesEnUso: number | null;
  kilometrosEstimados: number | null; kmActualVehiculo: number | null;
  kmEfectivos: number | null; kmProyectado: number | null;
  imageUrl: string | null;
};
type RawEvento = {
  id: string; tireId: string; tipo: string; fecha: string | Date;
  notas: string | null; metadata: Record<string, unknown> | null;
};

/* -- Normalized types (card-component shape) ------------------------------- */

type Tire = {
  id: string; marca: string; diseno: string; dimension: string; eje: string;
  posicion: number; vehicleId?: string | null; profundidadInicial: number;
  kilometrosRecorridos: number;
  costo: { valor: number; fecha: string }[];
  inspecciones: {
    cpk: number; cpkProyectado: number; cpt: number; cptProyectado: number;
    fecha: string; imageUrl: string; profundidadCen: number;
    profundidadExt: number; profundidadInt: number;
    kilometrosEstimados?: number; kmActualVehiculo?: number;
    kmEfectivos?: number; kmProyectado?: number; vidaAlMomento?: string;
  }[];
  vida: { valor: string; fecha: string }[];
  [key: string]: unknown;
};

type Vehicle = {
  id: string; placa: string; cliente?: string; tipovhc?: string;
  _count?: { tires: number };
};

/* -- Normalization helpers -------------------------------------------------- */

function toISO(d: string | Date | null | undefined): string {
  if (!d) return new Date().toISOString();
  return d instanceof Date ? d.toISOString() : new Date(d).toISOString();
}

const VIDA_VALUES = new Set(["nueva", "reencauche1", "reencauche2", "reencauche3", "fin"]);

function extractVida(eventos: RawEvento[]): { valor: string; fecha: string }[] {
  return eventos
    .filter((e) => e.notas && VIDA_VALUES.has(e.notas.toLowerCase()))
    .map((e) => ({ valor: e.notas!.toLowerCase(), fecha: toISO(e.fecha) }));
}

function normaliseTire(raw: any): Tire {
  // slim API delivers costos/inspecciones in fecha-desc order already; the UI
  // wants fecha-asc. .reverse() is O(n) vs .sort() O(n log n) — saves real
  // time across 10k tires.
  const srcCostos = (raw.costos ?? []) as any[];
  const costo = srcCostos.length
    ? srcCostos.map((c) => ({ valor: c.valor ?? 0, fecha: toISO(c.fecha) })).reverse()
    : [];

  const srcInsps = (raw.inspecciones ?? []) as any[];
  const inspecciones = srcInsps.length
    ? srcInsps.map((i) => ({
        fecha: toISO(i.fecha),
        profundidadInt: i.profundidadInt ?? 0,
        profundidadCen: i.profundidadCen ?? 0,
        profundidadExt: i.profundidadExt ?? 0,
        cpk: i.cpk ?? 0,
        cpkProyectado: i.cpkProyectado ?? 0,
        cpt: i.cpt ?? 0,
        cptProyectado: i.cptProyectado ?? 0,
        imageUrl: i.imageUrl ?? "",
        kilometrosEstimados: i.kilometrosEstimados,
        kmActualVehiculo: i.kmActualVehiculo,
        kmEfectivos: i.kmEfectivos,
        kmProyectado: i.kmProyectado,
      })).reverse()
    : [];

  const vida = extractVida(raw.eventos ?? []);
  return { ...raw, costo, inspecciones, vida } as unknown as Tire;
}

/* -- Alert classification -------------------------------------------------- */

type AlertKey = "ok" | "watch" | "warning" | "critical" | "none";

function classifyAlert(tire: Tire): AlertKey {
  if (!tire.inspecciones.length) return "none";
  const last = tire.inspecciones[tire.inspecciones.length - 1];
  const minDepth = Math.min(last.profundidadInt, last.profundidadCen, last.profundidadExt);
  // Thresholds must match SemaforoPie exactly
  if (minDepth > 7) return "ok";       // Óptimo
  if (minDepth > 6) return "watch";    // 60 Días
  if (minDepth > 3) return "warning";  // 30 Días
  return "critical";                    // Urgente
}

const ALERT_META: Record<
  string,
  { label: string; color: string; bg: string }
> = {
  ok: { label: "Optimo", color: "#22c55e", bg: "rgba(34,197,94,0.08)" },
  watch: { label: "60 Dias", color: "#eab308", bg: "rgba(234,179,8,0.08)" },
  warning: { label: "30 Dias", color: "#f97316", bg: "rgba(249,115,22,0.08)" },
  critical: { label: "Urgente", color: "#ef4444", bg: "rgba(239,68,68,0.08)" },
  none: { label: "Sin Inspeccion", color: "#64748b", bg: "rgba(100,116,139,0.08)" },
};

/* -- Streaming progress bar — sticky thin bar + numeric pill ----------------
 * Mirrors the resumen/distribuidor component so the UX is consistent across
 * the three dashboards.
 * ---------------------------------------------------------------------------- */

function LoadProgressBar({
  streaming, loaded, expected,
}: {
  streaming: boolean; loaded: number; expected: number;
}) {
  const tr = useTireProCopy();
  const [visible, setVisible] = useState(false);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (streaming) {
      setVisible(true);
      if (hideTimer.current) { clearTimeout(hideTimer.current); hideTimer.current = null; }
    } else if (visible) {
      hideTimer.current = setTimeout(() => setVisible(false), 800);
    }
    return () => { if (hideTimer.current) clearTimeout(hideTimer.current); };
  }, [streaming, visible]);

  if (!visible) return null;

  const hasExpected = expected > 0;
  const pct = hasExpected ? Math.min(100, Math.round((loaded / expected) * 100)) : 0;
  const isDone = !streaming && hasExpected;

  return (
    <>
      {/* Fixed strip at the very top of the viewport — z-50 keeps it above
          the sticky page header (z-40) which was painting over the 1px
          sticky-z-30 version and making it invisible. */}
      <div className="fixed top-0 left-0 right-0 z-50 h-[3px] bg-gray-100/80 overflow-hidden pointer-events-none">
        <div
          className={hasExpected ? "h-full transition-all duration-300" : "h-full animate-pulse"}
          style={{
            width: hasExpected ? `${isDone ? 100 : Math.max(pct, 3)}%` : "40%",
            background: "linear-gradient(90deg, #1E76B6 0%, #348CCB 50%, #7DC5F0 100%)",
            boxShadow: "0 0 12px rgba(52,140,203,0.55)",
            marginLeft: hasExpected ? "0" : "30%",
          }}
        />
      </div>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-3">
        <div
          className="flex items-center gap-3 px-3.5 py-2 rounded-xl text-[11px]"
          style={{
            background: "linear-gradient(135deg, rgba(30,118,182,0.06), rgba(52,140,203,0.04))",
            border: "1px solid rgba(52,140,203,0.2)",
          }}
        >
          <Loader2 className={`w-3.5 h-3.5 text-[#1E76B6] ${streaming ? "animate-spin" : ""}`} />
          <span className="font-bold text-[#0A183A]">
            {isDone
              ? tr("Listo", "Done")
              : hasExpected
                ? `Cargando ${loaded.toLocaleString("es-CO")} de ${expected.toLocaleString("es-CO")} llantas`
                : `Cargando ${loaded.toLocaleString("es-CO")} llantas…`}
          </span>
          {hasExpected && (
            <span className="ml-auto text-[#1E76B6] font-black tabular-nums">
              {isDone ? "100%" : `${pct}%`}
            </span>
          )}
        </div>
      </div>
    </>
  );
}

/* -- Section header -------------------------------------------------------- */

function SectionHeader({ title }: { title: string }) {
  return (
    <div className="flex items-center gap-3 mb-4">
      <h2 className="text-xs font-bold uppercase tracking-wider text-[#348CCB]">
        {title}
      </h2>
      <div className="flex-1 h-px bg-gray-200" />
    </div>
  );
}

/* =========================================================================== */
/* Page                                                                       */
/* =========================================================================== */

export default function DetallePage() {
  const tr = useTireProCopy();
  const locale = useTireProLocale();
  const router = useRouter();
  // `allTires` is the unthrottled accumulator; `tires` is a frozen snapshot
  // updated only on first chunk + stream completion so charts don't
  // re-render 8 times for 16k-tire clients. Same pattern as resumen.
  const [allTires, setAllTires]   = useState<Tire[]>([]);
  const [tires, setTires]         = useState<Tire[]>([]);
  const [vehicles, setVehicles]   = useState<Vehicle[]>([]);
  const [loading, setLoading]     = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [streaming, setStreaming] = useState(false);
  const [loadedTires, setLoadedTires]     = useState(0);
  const [expectedTires, setExpectedTires] = useState(0);
  const [filterValues, setFilterValues] = useState<Record<string, string>>({
    alert: "Todos", marca: "Todos", dimension: "Todos", eje: "Todos", vida: "Todos",
  });
  const [filterSearch, setFilterSearch] = useState("");
  const [advancedConditions, setAdvancedConditions] = useState<AdvancedCondition[]>([]);
  // Inspection date-range filter — see resumen/page.tsx for the same
  // mechanism. Filters tires to those with an inspection in the range
  // and replaces `inspecciones` with [latest-in-range].
  const [inspectionFrom, setInspectionFrom] = useState<string>("");
  const [inspectionTo,   setInspectionTo]   = useState<string>("");
  const [selectedEje, setSelectedEje] = useState("");

  /* -- Fetch --------------------------------------------------------------- */

  useEffect(() => {
    const stored = localStorage.getItem("user");
    if (!stored) { router.push("/login"); return; }
    let user: { companyId?: string };
    try { user = JSON.parse(stored); } catch { router.push("/login"); return; }
    if (!user.companyId) return;

    const controller = new AbortController();
    setLoadError(false);
    setLoading(true);
    setStreaming(true);
    setLoadedTires(0);

    // Expected tire count for the progress bar denominator. Uses the
    // shared cache so RouteGuard/sidebar/here all share one network call.
    import("@/shared/fetchCompany")
      .then(({ fetchCompany }) => fetchCompany(user.companyId!))
      .then((c) => {
        if (controller.signal.aborted) return;
        const total = c?._count?.tires ?? c?.stats?.tires ?? 0;
        if (typeof total === "number" && total > 0) setExpectedTires(total);
      })
      .catch(() => {});

    (async () => {
      try {
        const { fetchTiresProgressive } = await import('@/shared/fetchTiresPaged');
        // Kick off the vehicles fetch in parallel — it's small enough to be
        // fire-and-forget against the incoming tire stream.
        const vehiclesPromise = authFetch(`${API_BASE}/vehicles?companyId=${user.companyId}`)
          .then((r) => r.ok ? r.json() : [])
          .then((v) => { if (!controller.signal.aborted) setVehicles(v); })
          .catch(() => {});

        // Incremental normalisation: only normalise the NEW tires in each
        // chunk, not the full accumulator. Saves ~100ms per 1k tires.
        const normalisedAcc: Tire[] = [];
        let lastIdx = 0;

        await fetchTiresProgressive<any>(user.companyId!, {
          signal: controller.signal,
          // Unthrottled — keeps the progress bar smooth.
          onProgress: (loaded) => setLoadedTires(loaded),
          // Throttled (750ms default).
          onChunk: (soFar) => {
            if (controller.signal.aborted) return;
            const arr = soFar as any[];
            for (let i = lastIdx; i < arr.length; i++) {
              normalisedAcc.push(normaliseTire(arr[i]));
            }
            lastIdx = arr.length;
            const snapshot = normalisedAcc.slice();
            startTransition(() => {
              setAllTires(snapshot);
            });
            setLoading(false);
          },
        });
        await vehiclesPromise;
      } catch {
        if (controller.signal.aborted) return;
        setAllTires([]);
        setTires([]);
        setLoadError(true);
      }
      if (controller.signal.aborted) return;
      setLoading(false);
      setStreaming(false);
    })();
    return () => controller.abort();
  }, [router]);

  /* -- Chart data snapshot (first chunk + stream end only) ---------------- */
  useEffect(() => {
    if (allTires.length === 0) {
      if (tires.length !== 0) setTires([]);
      return;
    }
    if (tires.length === 0) {
      setTires(allTires);
      return;
    }
    if (!streaming && tires !== allTires) {
      setTires(allTires);
    }
  }, [allTires, streaming, tires]);

  /* -- Vehicle map --------------------------------------------------------- */

  const vehicleMap = useMemo(() => {
    const m: Record<string, string> = {};
    vehicles.forEach((v) => { m[v.id] = v.placa; });
    return m;
  }, [vehicles]);

  /* -- Filter options ------------------------------------------------------ */

  const ALERT_OPTIONS = ["Todos", "ok", "watch", "warning", "critical", "none"];

  const filterOptions: FilterOption[] = useMemo(() => [
    { key: "alert", label: tr("Estado", "Condition"), options: ALERT_OPTIONS.map((a) => a === "Todos" ? "Todos" : ALERT_META[a]?.label ?? a) },
    { key: "marca", label: tr("Marca", "Brand"), options: ["Todos", ...Array.from(new Set(tires.map((t) => t.marca))).sort()] },
    { key: "dimension", label: tr("Dimensión", "Size"), options: ["Todos", ...Array.from(new Set(tires.map((t) => t.dimension).filter(Boolean))).sort()] },
    { key: "eje", label: tr("Eje", "Axle"), options: ["Todos", ...Array.from(new Set(tires.map((t) => t.eje))).sort()] },
    { key: "vida", label: tr("Vida", "Lifecycle"), options: ["Todos", "nueva", "reencauche1", "reencauche2", "reencauche3", "fin"] },
  ], [tires]);

  /* -- Filtered tires ------------------------------------------------------ */

  // Defer filter values so the FilterFab pill updates instantly while the
  // heavy memo chain (alert classify + 4 filters + 6 downstream useMemos)
  // runs at idle priority. Toggling a filter off no longer freezes the UI.
  const deferredFilterValues = useDeferredValue(filterValues);
  const deferredFilterSearch = useDeferredValue(filterSearch);
  const deferredAdvanced     = useDeferredValue(advancedConditions);
  const deferredInspectionFrom = useDeferredValue(inspectionFrom);
  const deferredInspectionTo   = useDeferredValue(inspectionTo);
  const filterPending =
    filterValues       !== deferredFilterValues
    || filterSearch    !== deferredFilterSearch
    || advancedConditions !== deferredAdvanced
    || inspectionFrom  !== deferredInspectionFrom
    || inspectionTo    !== deferredInspectionTo;

  const filtered = useMemo(() => {
    let result = tires;

    // Date-range filter — applied FIRST so the alert classifier, vida
    // filter, and every downstream chart see the narrowed `inspecciones`
    // array (latest-in-range only). Open-ended on a missing bound.
    if (deferredInspectionFrom || deferredInspectionTo) {
      const from = deferredInspectionFrom || "0000-00-00";
      const to   = deferredInspectionTo   || "9999-12-31";
      const narrowed: typeof tires = [];
      for (const t of result) {
        let latest: typeof t.inspecciones[number] | null = null;
        let latestTs = -Infinity;
        for (const i of t.inspecciones) {
          const local = new Date(i.fecha).toLocaleDateString("en-CA");
          if (local < from || local > to) continue;
          const ts = new Date(i.fecha).getTime();
          if (ts > latestTs) { latestTs = ts; latest = i; }
        }
        if (!latest) continue;
        narrowed.push({ ...t, inspecciones: [latest] });
      }
      result = narrowed;
    }

    // Exclude fin de vida unless explicitly selected
    if (!deferredFilterValues.vida || deferredFilterValues.vida === "Todos")
      result = result.filter((t) => ((t as any).vidaActual ?? "nueva") !== "fin");
    else
      result = result.filter((t) => ((t as any).vidaActual ?? "nueva") === deferredFilterValues.vida);

    // Alert filter
    const alertVal = deferredFilterValues.alert;
    if (alertVal && alertVal !== "Todos") {
      const alertKey = Object.entries(ALERT_META).find(([, v]) => v.label === alertVal)?.[0];
      if (alertKey) result = result.filter((t) => classifyAlert(t) === alertKey);
    }

    if (deferredFilterValues.marca && deferredFilterValues.marca !== "Todos")
      result = result.filter((t) => t.marca === deferredFilterValues.marca);
    if (deferredFilterValues.dimension && deferredFilterValues.dimension !== "Todos")
      result = result.filter((t) => t.dimension === deferredFilterValues.dimension);
    if (deferredFilterValues.eje && deferredFilterValues.eje !== "Todos")
      result = result.filter((t) => t.eje === deferredFilterValues.eje);

    if (deferredFilterSearch.trim()) {
      const q = deferredFilterSearch.trim().toLowerCase();
      result = result.filter((t) => {
        const tirePlaca = ((t as any).placa ?? "").toLowerCase();
        const vPlaca = t.vehicleId ? (vehicleMap[t.vehicleId] ?? "").toLowerCase() : "";
        return tirePlaca.includes(q) || vPlaca.includes(q);
      });
    }

    // Advanced numeric conditions (CPK >, km <, depth between, etc.).
    if (deferredAdvanced.length > 0) {
      result = result.filter((t) => passAllAdvanced(t, deferredAdvanced));
    }

    return result;
  }, [tires, deferredFilterValues, deferredFilterSearch, deferredAdvanced, deferredInspectionFrom, deferredInspectionTo, vehicleMap]);

  /* -- Alert counts (same filtered set as all cards) --------------------- */

  const counts = useMemo(() => {
    const c: Record<AlertKey, number> = { ok: 0, watch: 0, warning: 0, critical: 0, none: 0 };
    filtered.forEach((t) => { c[classifyAlert(t)]++; });
    return c;
  }, [filtered]);

  /* -- Derived data for distribution cards --------------------------------- */

  const marcaData = useMemo(() => {
    const m: Record<string, number> = {};
    filtered.forEach((t) => { m[t.marca] = (m[t.marca] ?? 0) + 1; });
    return m;
  }, [filtered]);

  const bandaData = useMemo(() => {
    const m: Record<string, number> = {};
    filtered.forEach((t) => { m[t.diseno] = (m[t.diseno] ?? 0) + 1; });
    return m;
  }, [filtered]);

  const dimensionData = useMemo(() => {
    const m: Record<string, number> = {};
    filtered.forEach((t) => {
      const d = t.dimension?.trim();
      if (d) m[d] = (m[d] ?? 0) + 1;
    });
    return m;
  }, [filtered]);

  const vehiclesWithCount = useMemo(() => {
    // Count tires per vehicle from the FILTERED set, not the raw DB count
    const countByVehicle: Record<string, number> = {};
    filtered.forEach((t) => {
      if (t.vehicleId) countByVehicle[t.vehicleId] = (countByVehicle[t.vehicleId] ?? 0) + 1;
    });
    return vehicles
      .map((v) => ({ ...v, tireCount: countByVehicle[v.id] ?? 0 }))
      .filter((v) => v.tireCount > 0);
  }, [vehicles, filtered]);

  // ===========================================================================
  // Widget layout system — same pattern as resumen
  // ===========================================================================

  type WidgetDef = { id: string; label: string; fullWidth?: boolean };

  const ALL_WIDGETS: WidgetDef[] = [
    { id: "semaforo_pie",        label: tr("Semáforo", "Tire condition") },
    { id: "semaforo_tabla",      label: tr("Semáforo por Posición", "Tire condition by wheel position"), fullWidth: true },
    { id: "tabla_cpk",           label: tr("Ranking CPK", "Cost per kilometer ranking"),          fullWidth: true },
    { id: "por_marca",           label: tr("Llantas por Marca", "Tires by brand") },
    { id: "por_banda",           label: tr("Llantas por Banda", "Tires by tread pattern") },
    { id: "por_dimension",       label: tr("Llantas por Dimensión", "Tires by size") },
    { id: "por_vida",            label: tr("Llantas por Vida", "Tires by lifecycle") },
    { id: "promedio_eje",        label: tr("Profundidad por Eje", "Tread depth by axle") },
    { id: "tipo_vehiculo",       label: tr("Tipo de Vehículo", "Vehicle type") },
    { id: "historic_chart",      label: tr("Histórico Inspecciones", "Inspection history") },
    { id: "reencauche_hist",     label: tr("Reencauche Histórico", "Retread history") },
    { id: "tanque_milimetro",    label: tr("Tanque Milimétrico", "Remaining tread life") },
    { id: "proyeccion_vida",     label: tr("Proyección de Vida", "Tire life forecast") },
  ];

  const STORAGE_KEY = "tirepro_detalle_layout";
  type LayoutState = { order: string[]; hidden: string[] };
  const defaultLayout: LayoutState = { order: ALL_WIDGETS.map((w) => w.id), hidden: [] };

  function loadLayout(): LayoutState {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultLayout;
      const parsed = JSON.parse(raw) as Partial<LayoutState>;
      const allIds = new Set(ALL_WIDGETS.map((w) => w.id));
      const order = (parsed.order ?? []).filter((id: string) => allIds.has(id));
      ALL_WIDGETS.forEach((w) => { if (!order.includes(w.id)) order.push(w.id); });
      return { order, hidden: (parsed.hidden ?? []).filter((id: string) => allIds.has(id)) };
    } catch { return defaultLayout; }
  }

  const [layout, setLayout] = useState<LayoutState>(defaultLayout);
  const [editMode, setEditMode] = useState(false);
  useEffect(() => { setLayout(loadLayout()); }, []);

  function saveLayout(next: LayoutState) { setLayout(next); try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch {} }
  function moveWidget(id: string, dir: -1 | 1) { const idx = layout.order.indexOf(id); if (idx < 0) return; const t = idx + dir; if (t < 0 || t >= layout.order.length) return; const n = [...layout.order]; [n[idx], n[t]] = [n[t], n[idx]]; saveLayout({ ...layout, order: n }); }
  function toggleHidden(id: string) { const h = layout.hidden.includes(id); saveLayout({ ...layout, hidden: h ? layout.hidden.filter((x) => x !== id) : [...layout.hidden, id] }); }
  function resetLayout() { saveLayout(defaultLayout); }

  const visibleWidgets = layout.order.filter((id) => !layout.hidden.includes(id));
  const hiddenWidgets = layout.order.filter((id) => layout.hidden.includes(id));

  /* -- Render -------------------------------------------------------------- */

  return (
    <div className="min-h-screen" style={{ background: '#F8FAFC' }}>
      {/* -- Header ---------------------------------------------------------- */}
      <div
        className="sticky top-0 z-40 px-4 sm:px-6 py-4"
        style={{
          background: "rgba(248,250,252,0.85)",
          backdropFilter: "saturate(180%) blur(14px)",
          WebkitBackdropFilter: "saturate(180%) blur(14px)",
          borderBottom: "1px solid rgba(10,24,58,0.06)",
        }}
      >
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-3">
          <div>
            <h1 className="font-black text-[#0A183A] text-lg leading-none tracking-tight">{tr("Detalle", "Tire details")}</h1>
            <p className="text-xs text-[#173D68]/50 mt-0.5 flex items-center gap-1">
              <Calendar className="w-3 h-3" />
              {new Date().toLocaleDateString("es-CO")}
            </p>
          </div>
          <button
            onClick={() => setEditMode((v) => !v)}
            className={[
              "flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[13px] font-medium transition-colors",
              editMode ? "bg-[#0A183A] text-white" : "text-[#173D68]/60 hover:bg-[#0A183A]/[0.04] hover:text-[#173D68]",
            ].join(" ")}
          >
            <Pencil className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{editMode ? tr("Listo", "Done") : tr("Editar", "Edit")}</span>
          </button>
        </div>
      </div>

      {/* Streaming progress bar — sticky under the header while tires load */}
      <LoadProgressBar streaming={streaming} loaded={loadedTires} expected={expectedTires} />

      {/* -- Content --------------------------------------------------------- */}
      <div
        className="max-w-7xl mx-auto px-4 sm:px-6 py-6 transition-opacity duration-200"
        style={{
          opacity: filterPending ? 0.55 : 1,
          pointerEvents: filterPending ? "none" : "auto",
        }}
      >
        {/* Summary badges */}
        {!loading && !loadError && (
          <div className="mb-6">
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            {(["ok", "watch", "warning", "critical", "none"] as const).map((key) => {
              const m = ALERT_META[key];
              return (
                <div
                  key={key}
                  className="flex items-center gap-2 px-3 py-2 rounded-xl"
                  style={{ background: m.bg }}
                >
                  <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: m.color }} />
                  <span className="text-[10px] font-bold" style={{ color: m.color }}>
                    {m.label}
                  </span>
                  <span className="text-sm font-black ml-auto" style={{ color: m.color }}>
                    {counts[key]}
                  </span>
                </div>
              );
            })}
          </div>
          </div>
        )}
        {loading ? (
          // Progress-aware loading state — shows live tire count so the user
          // gets motion instead of a stuck spinner while the first chunk
          // arrives.
          <div className="flex flex-col items-center justify-center py-32 gap-3">
            <div className="relative w-10 h-10">
              <div className="absolute inset-0 rounded-full border-2 border-[#1E76B6]/15" />
              <div className="absolute inset-0 rounded-full border-2 border-transparent border-t-[#1E76B6] animate-spin" />
            </div>
            <div className="text-center">
              <p className="text-sm font-black text-[#0A183A]">
                {loadedTires > 0
                  ? `Cargando ${loadedTires.toLocaleString("es-CO")} llantas…`
                  : tr("Preparando el detalle…", "Loading tire details…")}
              </p>
              {expectedTires > 0 && (
                <p className="text-[11px] text-gray-500 mt-1 tabular-nums">
                  {Math.min(100, Math.round((loadedTires / expectedTires) * 100))}{tr("% de", "% of")} {expectedTires.toLocaleString("es-CO")}
                </p>
              )}
            </div>
          </div>
        ) : loadError ? (
          <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{tr("No se pudieron cargar todas las llantas. Recarga la página para ver los indicadores completos.", "Couldn’t load all tires. Refresh to see the complete dashboard.")}</div>
        ) : (
          <>
            {/* Hidden widgets restore panel */}
            {editMode && hiddenWidgets.length > 0 && (
              <div className="mb-5 rounded-2xl p-4" style={{ border: '1px dashed rgba(10,24,58,0.15)', background: 'rgba(10,24,58,0.02)' }}>
                <div className="flex items-center gap-2 mb-3">
                  <EyeOff className="w-3.5 h-3.5 text-[#173D68]/40" />
                  <p className="text-[11px] font-medium text-[#173D68]/50 uppercase tracking-wider">{tr("Widgets ocultos", "Hidden widgets")}</p>
                  <button onClick={resetLayout} className="ml-auto flex items-center gap-1 text-[11px] font-medium text-[#A374FF] hover:text-[#0A183A] transition-colors">
                    <RotateCcw className="w-3 h-3" /> {tr("Restablecer", "Reset")}
                  </button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {hiddenWidgets.map((id) => { const w = ALL_WIDGETS.find((w) => w.id === id); return w ? (
                    <button key={id} onClick={() => toggleHidden(id)} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[12px] font-medium text-[#173D68]/60 hover:text-[#0A183A] hover:bg-white transition-colors" style={{ border: '1px solid rgba(10,24,58,0.08)' }}>
                      <Eye className="w-3 h-3" /> {w.label}
                    </button>
                  ) : null; })}
                </div>
              </div>
            )}

            {/* Widget grid */}
            <div className={`grid grid-cols-1 lg:grid-cols-2 gap-5 ${editMode ? "pt-3" : ""}`} style={editMode ? { overflow: 'visible' } : undefined}>
              {visibleWidgets.map((id, idx) => {
                const def = ALL_WIDGETS.find((w) => w.id === id);
                if (!def) return null;
                const isFirst = idx === 0;
                const isLast = idx === visibleWidgets.length - 1;

                const widgetContent = (() => {
                  switch (id) {
                    case "semaforo_pie":     return <SemaforoPie tires={filtered} language={locale} />;
                    case "semaforo_tabla":   return <SemaforoTabla vehicles={vehicles} tires={filtered} />;
                    case "tabla_cpk":        return <TablaCpk tires={filtered as any} />;
                    case "por_marca":        return <PorMarca groupData={marcaData} />;
                    case "por_banda":        return <PorBanda groupData={bandaData} />;
                    case "por_dimension":    return <PorDimension groupData={dimensionData} />;
                    case "por_vida":         return <PorVida tires={filtered} />;
                    case "promedio_eje":     return <PromedioEje tires={filtered} onSelectEje={(eje: string | null) => setSelectedEje(eje ?? "")} selectedEje={selectedEje} />;
                    case "tipo_vehiculo":    return <TipoVehiculo vehicles={vehiclesWithCount as any} />;
                    case "historic_chart":   return <HistoricChart tires={filtered} language={locale} />;
                    case "reencauche_hist":  return <ReencaucheHistorico tires={filtered} language={locale} />;
                    case "tanque_milimetro": return <TanqueMilimetro tires={filtered} language={locale} />;
                    case "proyeccion_vida":  return <ProyeccionVida tires={filtered} />;
                    default: return null;
                  }
                })();
                if (!widgetContent) return null;

                return (
                  <div key={id} className={`${def.fullWidth ? "lg:col-span-2" : ""} ${editMode ? "relative z-0" : ""}`} style={editMode ? { overflow: 'visible' } : undefined}>
                    {editMode && (
                      <div className="absolute flex items-center gap-0.5 rounded-lg p-0.5" style={{ top: -10, right: -4, zIndex: 30, background: 'white', border: '1px solid rgba(10,24,58,0.1)', boxShadow: '0 4px 12px rgba(10,24,58,0.12)' }}>
                        <button onClick={() => moveWidget(id, -1)} disabled={isFirst} className="p-1.5 rounded-md hover:bg-[#F8FAFC] disabled:opacity-20 transition-colors" title={tr("Mover arriba", "Move up")}><ChevronUp className="w-3.5 h-3.5 text-[#0A183A]" /></button>
                        <button onClick={() => moveWidget(id, 1)} disabled={isLast} className="p-1.5 rounded-md hover:bg-[#F8FAFC] disabled:opacity-20 transition-colors" title={tr("Mover abajo", "Move down")}><ChevronDown className="w-3.5 h-3.5 text-[#0A183A]" /></button>
                        <div className="w-px h-4 bg-[#0A183A]/10 mx-0.5" />
                        <button onClick={() => toggleHidden(id)} className="p-1.5 rounded-md hover:bg-red-50 transition-colors" title={tr("Ocultar", "Hide")}><EyeOff className="w-3.5 h-3.5 text-red-400" /></button>
                      </div>
                    )}
                    {editMode && <div className="absolute inset-0 rounded-2xl pointer-events-none" style={{ border: '2px dashed rgba(163,116,255,0.3)', zIndex: 20 }} />}
                    {widgetContent}
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      {!loading && !loadError && (
        <FilterFab
          filters={filterOptions}
          values={filterValues}
          onChange={(key, value) => setFilterValues((prev) => ({ ...prev, [key]: value }))}
          search={filterSearch}
          onSearchChange={setFilterSearch}
          searchPlaceholder="Buscar por placa..."
          advancedConditions={advancedConditions}
          onAdvancedChange={setAdvancedConditions}
          dateFrom={inspectionFrom}
          dateTo={inspectionTo}
          onDateRangeChange={(from, to) => { setInspectionFrom(from); setInspectionTo(to); }}
          dateRangeLabel="Rango de inspecciones"
        />
      )}
    </div>
  );
}
