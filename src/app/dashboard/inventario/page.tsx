"use client";

import { useTireProCopy } from "@/shared/useTireProLocale";

import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { useRouter } from "next/navigation";
import {
  Package, Plus, Pencil, Trash2, Loader2, X,
  Check, Layers, ChevronDown, Search, Truck,
  ArrowRight, RotateCcw, AlertTriangle, CheckCircle2,
} from "lucide-react";

// =============================================================================
// Constants & auth
// =============================================================================

const API_BASE = process.env.NEXT_PUBLIC_API_URL
  ? `${process.env.NEXT_PUBLIC_API_URL}/api`
  : "https://api.tirepro.com.co/api";

function authFetch(url: string, init: RequestInit = {}): Promise<Response> {
  const token =
    typeof window !== "undefined" ? (localStorage.getItem("token") ?? "") : "";
  return fetch(url, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(init.headers ?? {}),
    },
  });
}

const BUCKET_COLORS = [
  "#1E76B6", "#173D68", "#0A183A", "#348CCB",
  "#E67E22", "#27AE60", "#8E44AD", "#C0392B", "#16A085", "#D35400",
];
const BUCKET_ICONS = ["📦", "🔧", "🔄", "⚠️", "🏭", "🛠️", "🚛", "⏳", "✅", "🔩"];

// =============================================================================
// Types
// =============================================================================

interface InventoryBucket {
  id: string;
  nombre: string;
  color: string;
  icono: string;
  // System-managed buckets carry tipo. Only "reencauche" is system-special
  // today; everything else is user-created and tipo is null.
  tipo?: string | null;
  excluirDeFlota: boolean;
  orden: number;
  tireCount: number;
}

interface VehicleOption {
  id: string;
  placa: string;
  tipovhc?: string | null;
  tireCount?: number;
}

interface OccupiedTire {
  id: string;
  posicion: number;
  marca?: string;
  diseno?: string;
  // Used to compute the next reencauche cycle when the user picks the
  // "Reencauchar" blocker action. Falls back to "nueva" when the API
  // omits it so the advance still works.
  vidaActual?: string;
}

interface InventoryTire {
  id: string;
  placa: string;
  marca: string;
  diseno: string;
  dimension?: string;
  vidaActual?: string;
  currentProfundidad?: number | null;
  alertLevel?: string;
  inventoryBucketId: string | null;
  lastVehicleId: string | null;
  lastVehiclePlaca: string | null;
  lastPosicion: number | null;
  inventoryEnteredAt: string | null;
  // Set by the desmount flow when the technician skipped the km prompt.
  // The inventory UI surfaces it as a "Datos faltantes" badge with a
  // click-to-fill action; clearing happens server-side once the data is
  // filled in (POST /tires/:id/desmount-data).
  desmountDataPending?: boolean;
}

// =============================================================================
// Helpers
// =============================================================================

const fmtDate = (d: string | null) => {
  if (!d) return "—";
  return new Date(d).toLocaleDateString("es-CO", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
};

const VIDA_SHORT: Record<string, string> = {
  nueva: "Nueva", reencauche1: "R1", reencauche2: "R2", reencauche3: "R3", fin: "Fin",
};

// =============================================================================
// Bucket modal (create/edit)
// =============================================================================

function BucketModal({
  initial, companyId, onSave, onClose,
}: {
  initial?: InventoryBucket | null;
  companyId: string;
  onSave: () => void;
  onClose: () => void;
}) {
  const tr = useTireProCopy();
  const [nombre, setNombre] = useState(initial?.nombre ?? "");
  const [color, setColor] = useState(initial?.color ?? BUCKET_COLORS[0]);
  const [icono, setIcono] = useState(initial?.icono ?? BUCKET_ICONS[0]);
  const [excluir, setExcluir] = useState(initial?.excluirDeFlota ?? false);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => { setTimeout(() => inputRef.current?.focus(), 80); }, []);

  async function save() {
    if (!nombre.trim()) { setErr(tr("El nombre es obligatorio", "Enter a name.")); return; }
    setSaving(true);
    setErr("");
    try {
      const url = initial
        ? `${API_BASE}/inventory-buckets/${initial.id}?companyId=${companyId}`
        : `${API_BASE}/inventory-buckets`;
      const res = await authFetch(url, {
        method: initial ? "PATCH" : "POST",
        body: JSON.stringify({
          companyId, nombre: nombre.trim(), color, icono, excluirDeFlota: excluir,
        }),
      });
      if (!res.ok) {
        const b = await res.json().catch(() => ({}));
        throw new Error(b?.message ?? tr("Error al guardar", "Couldn’t save changes."));
      }
      onSave();
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: "rgba(10,24,58,0.6)", backdropFilter: "blur(6px)" }}
    >
      <div
        className="bg-white rounded-2xl w-full max-w-sm overflow-hidden"
        style={{ border: "1px solid rgba(10,24,58,0.08)", boxShadow: "0 24px 60px rgba(10,24,58,0.25)" }}
      >
        <div
          className="px-5 py-4 flex justify-between items-center bg-white"
          style={{ borderBottom: "1px solid rgba(10,24,58,0.06)" }}
        >
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-[#1E76B6]" />
            <span className="font-black text-[#0A183A] text-sm tracking-tight">
              {initial ? tr("Editar grupo", "Edit group") : tr("Nuevo grupo", "New group")}
            </span>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg text-[#173D68]/50 hover:bg-[#0A183A]/[0.04] hover:text-[#173D68] transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {err && (
            <p className="text-xs font-semibold text-red-500 px-3 py-2 rounded-xl bg-red-50">
              {err}
            </p>
          )}

          <div>
            <label className="text-[10px] font-black uppercase tracking-[0.15em] text-[#173D68] block mb-1.5">
              {tr("Nombre del grupo", "Group name")}
            </label>
            <input
              ref={inputRef}
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && save()}
              placeholder={tr("Ej: En Reencauche, Reparación…", "e.g. Retreading, Repair…")}
              className="w-full px-3 py-2.5 rounded-xl text-sm text-[#0A183A] bg-[#F0F7FF] placeholder-[#93b8d4] focus:outline-none focus:ring-2 focus:ring-[#1E76B6]/25 transition-all"
              style={{ border: "1px solid rgba(52,140,203,0.25)" }}
            />
          </div>

          <div>
            <label className="text-[10px] font-black uppercase tracking-[0.15em] text-[#173D68] block mb-1.5">
              {tr("Ícono", "Icon")}
            </label>
            <div className="flex flex-wrap gap-2">
              {BUCKET_ICONS.map((ic) => (
                <button
                  key={ic}
                  onClick={() => setIcono(ic)}
                  className="w-9 h-9 rounded-xl text-lg flex items-center justify-center transition-all"
                  style={{
                    background: icono === ic ? "rgba(30,118,182,0.12)" : "rgba(52,140,203,0.05)",
                    border: icono === ic ? "2px solid #1E76B6" : "2px solid transparent",
                  }}
                >
                  {ic}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="text-[10px] font-black uppercase tracking-[0.15em] text-[#173D68] block mb-1.5">
              Color
            </label>
            <div className="flex flex-wrap gap-2">
              {BUCKET_COLORS.map((c) => (
                <button
                  key={c}
                  onClick={() => setColor(c)}
                  className="w-7 h-7 rounded-full transition-all"
                  style={{
                    background: c,
                    boxShadow: color === c ? `0 0 0 2px white, 0 0 0 4px ${c}` : "none",
                  }}
                />
              ))}
            </div>
          </div>

          <button
            onClick={() => setExcluir(!excluir)}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm text-left transition-all"
            style={{
              background: excluir ? "rgba(30,118,182,0.06)" : "rgba(52,140,203,0.03)",
              border: excluir ? "1px solid rgba(30,118,182,0.25)" : "1px solid rgba(52,140,203,0.12)",
            }}
          >
            <div
              className="w-4 h-4 rounded flex items-center justify-center flex-shrink-0 transition-all"
              style={{
                background: excluir ? "#1E76B6" : "transparent",
                border: excluir ? "none" : "1.5px solid #348CCB",
              }}
            >
              {excluir && <Check className="w-2.5 h-2.5 text-white" strokeWidth={3} />}
            </div>
            <div>
              <p className="font-bold text-[#0A183A] text-xs">{tr("Excluir de analytics de flota", "Exclude from fleet analytics")}</p>
              <p className="text-[10px] text-[#348CCB]/60 mt-0.5">
                {tr("Las llantas aquí no afectarán CPK ni salud promedio", "These tires won’t affect cost per km or average health.")}
              </p>
            </div>
          </button>

          <div className="flex items-center gap-2">
            <span className="text-[10px] text-[#348CCB]/60 font-medium">{tr("Vista previa:", "Preview:")}</span>
            <span
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black text-white"
              style={{ background: color }}
            >
              {icono} {nombre || "Nombre"}
            </span>
          </div>

          <div className="flex gap-3 pt-1">
            <button
              onClick={onClose}
              className="flex-1 py-2.5 rounded-xl text-sm font-semibold text-[#1E76B6] transition-colors hover:bg-[#F0F7FF]"
              style={{ border: "1px solid rgba(52,140,203,0.25)" }}
            >
              {tr("Cancelar", "Cancel")}
            </button>
            <button
              onClick={save}
              disabled={saving || !nombre.trim()}
              className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-black text-white transition-all hover:opacity-90 disabled:opacity-40"
              style={{ background: "linear-gradient(135deg, #1E76B6, #0A183A)" }}
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
              {tr("Guardar", "Save")}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// =============================================================================
// Delete confirmation
// =============================================================================

function DeleteModal({
  bucket, onConfirm, onCancel, loading,
}: {
  bucket: InventoryBucket;
  onConfirm: () => void;
  onCancel: () => void;
  loading: boolean;
}) {
  const tr = useTireProCopy();
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: "rgba(10,24,58,0.6)", backdropFilter: "blur(6px)" }}
    >
      <div
        className="bg-white rounded-2xl w-full max-w-sm p-6"
        style={{ border: "1px solid rgba(10,24,58,0.08)", boxShadow: "0 24px 60px rgba(10,24,58,0.25)" }}
      >
        <div className="flex items-center gap-3 mb-4">
          <div className="p-2 rounded-xl bg-red-50">
            <Trash2 className="w-5 h-5 text-red-500" />
          </div>
          <div>
            <p className="font-black text-[#0A183A] text-sm">
              {tr("Eliminar", "Delete")} {bucket.icono} {bucket.nombre}
            </p>
            <p className="text-[10px] text-[#348CCB]/60 mt-0.5">
              {tr("Esta acción no se puede deshacer", "This cannot be undone.")}
            </p>
          </div>
        </div>
        <p className="text-sm text-[#173D68] mb-5">
          {tr("Las", "The")} <strong>{bucket.tireCount}</strong> {tr("llantas serán movidas a", "tires will move to")}{" "}
          <strong>{tr("Disponible", "Available")}</strong>.
        </p>
        <div className="flex gap-3">
          <button
            onClick={onCancel}
            className="flex-1 py-2.5 rounded-xl text-sm font-semibold text-[#1E76B6] transition-colors hover:bg-[#F0F7FF]"
            style={{ border: "1px solid rgba(52,140,203,0.25)" }}
          >
            {tr("Cancelar", "Cancel")}
          </button>
          <button
            onClick={onConfirm}
            disabled={loading}
            className="flex-1 py-2.5 rounded-xl text-sm font-black text-white transition-all hover:opacity-90 disabled:opacity-50"
            style={{ background: "#ef4444" }}
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin mx-auto" /> : tr("Eliminar", "Delete")}
          </button>
        </div>
      </div>
    </div>
  );
}

// =============================================================================
// Page
// =============================================================================

// =============================================================================
// Assign-to-vehicle modal
// -----------------------------------------------------------------------------
// Two-step flow:
//   1. User picks a vehicle (placa search) and a position number.
//   2. We fetch the vehicle's current tires; if the position is occupied
//      we surface a "blocker" panel with three resolutions for the
//      displaced tire — move to a regular bucket, send to reencauche
//      (advances vida → reencauche bucket), or mark fin de vida (with
//      causales + mm desechados, mirroring the /agregar Vida tab).
//
// Single-tire focused on purpose: per-tire vehicle/position pairs make
// multi-select awkward and the bulk bucket flow already covers the rest.
// =============================================================================

function AssignToVehicleModal({
  tire, buckets, companyId, onClose, onDone,
}: {
  tire: InventoryTire;
  buckets: InventoryBucket[];
  companyId: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const tr = useTireProCopy();
  const [vehicleQuery, setVehicleQuery] = useState(tire.lastVehiclePlaca ?? "");
  const [vehicleResults, setVehicleResults] = useState<VehicleOption[]>([]);
  const [vehicleId, setVehicleId] = useState<string | null>(tire.lastVehicleId);
  const [vehiclePlaca, setVehiclePlaca] = useState<string>(tire.lastVehiclePlaca ?? "");
  const [posicion, setPosicion] = useState<string>(tire.lastPosicion ? String(tire.lastPosicion) : "");
  const [searching, setSearching] = useState(false);
  const [checking, setChecking] = useState(false);
  const [blocker, setBlocker] = useState<OccupiedTire | null>(null);
  const [step, setStep] = useState<"pick" | "blocker">("pick");
  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState("");

  type BlockerAction = "move_bucket" | "reencauche" | "fin";
  const [blockerAction, setBlockerAction] = useState<BlockerAction>("move_bucket");
  const [blockerBucketId, setBlockerBucketId] = useState<string>("__disponible__");
  const [finCausales, setFinCausales] = useState("");
  const [finMm, setFinMm] = useState("");

  // Reencauche-cycle inputs. Mirror the /agregar Vida tab's reencauche
  // payload — banda + bandaMarca + proveedor (typeahead over real
  // distribuidores) + profundidad + costo — so the data the operations
  // team relies on lands in the same shape regardless of the surface.
  const [reBanda, setReBanda] = useState("");
  const [reBandaMarca, setReBandaMarca] = useState("");
  const [reProfundidad, setReProfundidad] = useState("");
  const [reCosto, setReCosto] = useState("");
  // Proveedor typeahead — searches /companies/search/by-name with
  // distributorsOnly=true. Allows a free-text fallback when the
  // distribuidor isn't registered in TirePro yet.
  const [proveedorQuery, setProveedorQuery] = useState("");
  const [proveedorResults, setProveedorResults] = useState<Array<{ id: string | null; name: string }>>([]);
  const [proveedorLoading, setProveedorLoading] = useState(false);
  const [showProveedorDropdown, setShowProveedorDropdown] = useState(false);
  const [selectedProveedor, setSelectedProveedor] = useState<{ id: string | null; name: string } | null>(null);
  const [successMsg, setSuccessMsg] = useState("");

  // Debounced distribuidor search.
  useEffect(() => {
    const q = proveedorQuery.trim();
    if (!q || selectedProveedor?.name === q) { setProveedorResults([]); return; }
    let cancelled = false;
    setProveedorLoading(true);
    const t = setTimeout(async () => {
      try {
        const res = await authFetch(
          `${API_BASE}/companies/search/by-name?q=${encodeURIComponent(q)}&distributorsOnly=true${companyId ? `&exclude=${companyId}` : ""}`,
        );
        if (!res.ok) throw new Error();
        const data: Array<{ id: string; name: string }> = await res.json();
        if (!cancelled) {
          setProveedorResults(data);
          setShowProveedorDropdown(true);
        }
      } catch {
        if (!cancelled) {
          setProveedorResults([]);
          setShowProveedorDropdown(true);
        }
      } finally {
        if (!cancelled) setProveedorLoading(false);
      }
    }, 220);
    return () => { cancelled = true; clearTimeout(t); };
  }, [proveedorQuery, companyId, selectedProveedor]);

  // Reencauche bucket (system-managed). Identified by tipo first, then by
  // name — both fall back to null when no such bucket exists.
  const reencaucheBucket = useMemo(
    () =>
      buckets.find((b) => (b.tipo ?? "").toLowerCase() === "reencauche") ??
      buckets.find((b) => b.nombre.trim().toLowerCase() === "reencauche") ??
      null,
    [buckets],
  );

  // Move-bucket dropdown excludes the reencauche bucket per spec — that
  // path is the dedicated "Reencauchear" action.
  const moveBuckets = useMemo(
    () => buckets.filter((b) => b.id !== reencaucheBucket?.id),
    [buckets, reencaucheBucket],
  );

  // Debounced vehicle search by placa.
  useEffect(() => {
    if (!companyId) return;
    const q = vehicleQuery.trim();
    if (!q) { setVehicleResults([]); return; }
    let cancelled = false;
    const t = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await authFetch(`${API_BASE}/vehicles?companyId=${companyId}`);
        if (!res.ok) return;
        const all: any[] = await res.json();
        const lc = q.toLowerCase();
        const matches = (Array.isArray(all) ? all : [])
          .filter((v) => v.placa && v.placa.toLowerCase().includes(lc))
          .slice(0, 8)
          .map((v) => ({ id: v.id, placa: v.placa, tipovhc: v.tipovhc, tireCount: v.tireCount }));
        if (!cancelled) setVehicleResults(matches);
      } catch { /* */ }
      finally { if (!cancelled) setSearching(false); }
    }, 200);
    return () => { cancelled = true; clearTimeout(t); };
  }, [vehicleQuery, companyId]);

  function pickVehicle(v: VehicleOption) {
    setVehicleId(v.id);
    setVehiclePlaca(v.placa);
    setVehicleQuery(v.placa);
    setVehicleResults([]);
  }

  // Check if the chosen position is already occupied. Drives whether we
  // continue to a direct submit or branch into the blocker panel.
  async function verifyPosition() {
    setErr("");
    if (!vehicleId) { setErr(tr("Selecciona un vehículo", "Select a vehicle.")); return; }
    const pos = parseInt(posicion, 10);
    if (!Number.isFinite(pos) || pos < 1) { setErr(tr("Posición inválida", "Invalid position.")); return; }
    setChecking(true);
    try {
      const res = await authFetch(`${API_BASE}/tires/vehicle?vehicleId=${vehicleId}`);
      if (!res.ok) { setErr(tr("No se pudieron leer las llantas del vehículo", "Couldn’t load the vehicle’s tires.")); return; }
      const occupied: any[] = await res.json();
      // The same tire is allowed to keep its own slot (no-op assignment).
      const blockerHit = (Array.isArray(occupied) ? occupied : [])
        .map((t) => ({
          id: t.id,
          posicion: Number(t.posicion),
          marca: t.marca,
          diseno: t.diseno,
          // Capture vida so the Reencauche path can advance to the
          // correct next cycle for THIS tire (not the assignee).
          vidaActual: typeof t.vidaActual === "string" ? t.vidaActual : undefined,
        }))
        .find((t) => t.posicion === pos && t.id !== tire.id);
      if (blockerHit) {
        setBlocker(blockerHit);
        // Pre-fill the reencauche form with the blocker's current diseño
        // as banda — most users keep the same banda; they can override.
        if (blockerHit.diseno) setReBanda(blockerHit.diseno);
        setStep("blocker");
      } else {
        await submit(null);
      }
    } catch {
      setErr(tr("Error al verificar la posición", "Couldn’t verify the position."));
    } finally {
      setChecking(false);
    }
  }

  // Final submit. Runs blocker resolution first (in the right order) then
  // assigns the current tire via batch-return.
  async function submit(activeBlocker: OccupiedTire | null) {
    setErr("");
    if (!vehicleId) { setErr(tr("Selecciona un vehículo", "Select a vehicle.")); return; }
    const pos = parseInt(posicion, 10);
    if (!Number.isFinite(pos) || pos < 1) { setErr(tr("Posición inválida", "Invalid position.")); return; }

    if (activeBlocker) {
      if (blockerAction === "fin") {
        if (!finCausales.trim()) { setErr(tr("Ingresa la causa del fin de vida", "Enter a reason for retiring this tire.")); return; }
        if (!finMm.trim() || isNaN(parseFloat(finMm))) { setErr(tr("Ingresa los milímetros desechados", "Enter remaining tread in millimeters.")); return; }
      } else if (blockerAction === "reencauche") {
        if (!reencaucheBucket) {
          setErr(tr("No hay un bucket de Reencauche configurado en tu empresa", "Your company doesn’t have a retreading group."));
          return;
        }
        if (!reBanda.trim()) { setErr(tr("Ingresa el diseño de la nueva banda", "Enter the new tread pattern.")); return; }
        if (!selectedProveedor) { setErr(tr("Selecciona el proveedor del reencauche", "Select a retread provider.")); return; }
        if (!reProfundidad.trim() || isNaN(parseFloat(reProfundidad)) || parseFloat(reProfundidad) <= 0) {
          setErr(tr("Ingresa la profundidad inicial (mm) del reencauche", "Enter initial tread depth in millimeters."));
          return;
        }
        if (!reCosto.trim() || isNaN(parseFloat(reCosto)) || parseFloat(reCosto) <= 0) {
          setErr(tr("Ingresa el costo del reencauche", "Enter the retread cost."));
          return;
        }
        // Reencauche only makes sense if the tire still has a viable next
        // cycle. Block users from sending a tire on its 4th life back to
        // reencauche — the backend would reject anyway, fail-fast here.
        const VIDA_ORDER = ["nueva", "reencauche1", "reencauche2", "reencauche3"];
        const cur = (activeBlocker.vidaActual ?? "nueva").toLowerCase();
        const idx = VIDA_ORDER.indexOf(cur);
        if (idx >= VIDA_ORDER.length - 1) {
          setErr(tr("Esta llanta ya completó sus reencauches disponibles", "This tire has reached its retread limit."));
          return;
        }
      }
    }

    setSubmitting(true);
    try {
      // 1. Resolve blocker (if any) BEFORE assigning so the position is
      //    physically free in the backend when batch-return runs.
      if (activeBlocker) {
        if (blockerAction === "fin") {
          const r = await authFetch(`${API_BASE}/tires/${activeBlocker.id}/vida`, {
            method: "PATCH",
            body: JSON.stringify({
              valor: "fin",
              desechoData: {
                causales: finCausales.trim(),
                milimetrosDesechados: parseFloat(finMm),
              },
            }),
          });
          if (!r.ok) {
            const body = await r.json().catch(() => ({}));
            throw new Error(body?.message ?? tr("Error al marcar fin de vida", "Couldn’t retire the tire."));
          }
        } else {
          // Both "move_bucket" and "reencauche" need the blocker off the
          // vehicle first.
          await authFetch(`${API_BASE}/tires/unassign-vehicle`, {
            method: "POST",
            body: JSON.stringify({ tireIds: [activeBlocker.id] }),
          });

          if (blockerAction === "reencauche") {
            // Advance the BLOCKER's vida (not the assignee's) to the next
            // reencauche cycle and persist the full reencauche payload —
            // banda, proveedor, profundidad inicial and (optional) costo.
            // Mirrors the /agregar Vida tab so downstream analytics see
            // the same shape regardless of where the action came from.
            const VIDA_ORDER = ["nueva", "reencauche1", "reencauche2", "reencauche3"];
            const cur = (activeBlocker.vidaActual ?? "nueva").toLowerCase();
            const idx = VIDA_ORDER.indexOf(cur);
            const nextVida = idx >= 0 && idx < VIDA_ORDER.length - 1 ? VIDA_ORDER[idx + 1] : "reencauche1";
            const r = await authFetch(`${API_BASE}/tires/${activeBlocker.id}/vida`, {
              method: "PATCH",
              body: JSON.stringify({
                valor:              nextVida,
                banda:              reBanda.trim(),
                // Only send bandaMarca when filled — backend treats omission
                // as "keep using banda as the brand" (mirrors Vida tab).
                ...(reBandaMarca.trim() ? { bandaMarca: reBandaMarca.trim() } : {}),
                proveedor:          selectedProveedor!.name,
                profundidadInicial: parseFloat(reProfundidad),
                costo:              parseFloat(reCosto),
              }),
            });
            if (!r.ok) {
              const body = await r.json().catch(() => ({}));
              throw new Error(body?.message ?? tr("Error al avanzar reencauche", "Couldn’t record the retread."));
            }
            // /move expects { tireId } (singular) — the bulk endpoint is
            // /bulk-move, which we explicitly don't want here.
            await authFetch(`${API_BASE}/inventory-buckets/move`, {
              method: "POST",
              body: JSON.stringify({
                tireId: activeBlocker.id,
                bucketId: reencaucheBucket!.id,
                companyId,
              }),
            });
          } else if (blockerAction === "move_bucket" && blockerBucketId !== "__disponible__") {
            await authFetch(`${API_BASE}/inventory-buckets/move`, {
              method: "POST",
              body: JSON.stringify({
                tireId: activeBlocker.id,
                bucketId: blockerBucketId,
                companyId,
              }),
            });
          }
          // "move_bucket" + "__disponible__" needs no extra step — the
          // unassign above leaves the tire bucket-less, which IS Disponible.
        }
      }

      // 2. Assign current tire to the position.
      const r2 = await authFetch(`${API_BASE}/inventory-buckets/batch-return`, {
        method: "POST",
        body: JSON.stringify({
          returns: [{ tireId: tire.id, vehicleId, posicion: pos }],
          fallbackTireIds: [],
          companyId,
        }),
      });
      if (!r2.ok) {
        const body = await r2.json().catch(() => ({}));
        throw new Error(body?.message ?? tr("Error al asignar la llanta", "Couldn’t assign the tire."));
      }

      // Build a precise success line so the user sees what actually
      // happened to the displaced tire.
      const blockerName = activeBlocker
        ? `${activeBlocker.marca ?? tr("La llanta anterior", "The previous tire")}${activeBlocker.diseno ? ` ${activeBlocker.diseno}` : ""}`
        : null;
      let msg = tr(`Llanta asignada a ${vehiclePlaca} P${pos}.`, `Tire assigned to ${vehiclePlaca} P${pos}.`);
      if (blockerName) {
        if (blockerAction === "reencauche") {
          msg += tr(` ${blockerName} enviada al bucket de Reencauche con su nueva banda.`, ` ${blockerName} moved to Retreading with its new tread pattern.`);
        } else if (blockerAction === "fin") {
          msg += ` ${blockerName} marcada como fin de vida.`;
        } else if (blockerBucketId === "__disponible__") {
          msg += ` ${blockerName} movida a Disponible.`;
        } else {
          const bName = buckets.find((b) => b.id === blockerBucketId)?.nombre ?? "inventario";
          msg += ` ${blockerName} movida a "${bName}".`;
        }
      }
      setSuccessMsg(msg);
      // Hold the modal open briefly so the user can read the
      // confirmation, then close + refresh the parent.
      setTimeout(() => onDone(), 1800);
    } catch (e: any) {
      setErr(e?.message ?? tr("Error inesperado", "Something went wrong. Try again."));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/50">
      <div className="bg-white rounded-2xl w-full max-w-md max-h-[90vh] overflow-y-auto shadow-2xl">
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
          <div>
            <p className="text-[10px] font-black uppercase tracking-widest text-[#1E76B6]">{tr("Mover a vehículo", "Move to vehicle")}</p>
            <p className="text-sm font-black text-[#0A183A] mt-0.5 truncate max-w-[260px]">
              {tire.placa} — {tire.marca} {tire.diseno}
            </p>
          </div>
          <button onClick={onClose} aria-label={tr("Cerrar", "Close")}
            className="w-8 h-8 rounded-lg hover:bg-gray-100 flex items-center justify-center">
            <X className="w-4 h-4 text-gray-500" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Persistent success banner — surfaces what happened to BOTH
              the assignee tire and the displaced blocker. Closes on its
              own via the setTimeout in submit(). */}
          {successMsg && (
            <div className="flex items-start gap-2 p-3 rounded-lg bg-emerald-50 border border-emerald-200">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0 mt-0.5" />
              <p className="text-[12px] text-emerald-900 leading-snug font-medium">{successMsg}</p>
            </div>
          )}

          {!successMsg && step === "pick" && (
            <>
              {/* Vehicle picker */}
              <div className="relative">
                <label className="block text-[11px] font-bold text-[#0A183A] mb-1.5">
                  {tr("Placa del vehículo", "Vehicle plate")}
                </label>
                <div className="flex items-center gap-2 px-3 py-2 rounded-lg border border-gray-200 focus-within:border-[#1E76B6] focus-within:ring-2 focus-within:ring-[#1E76B6]/15 bg-white">
                  <Search className="w-4 h-4 text-gray-400 flex-shrink-0" />
                  <input
                    autoFocus
                    type="text"
                    value={vehicleQuery}
                    onChange={(e) => { setVehicleQuery(e.target.value); setVehicleId(null); }}
                    placeholder={tr("Ej. ABC-123", "e.g. ABC-123")}
                    className="flex-1 outline-none bg-transparent text-sm text-[#0A183A] placeholder-gray-400"
                  />
                  {searching && <Loader2 className="w-4 h-4 animate-spin text-[#1E76B6]" />}
                </div>
                {vehicleResults.length > 0 && !vehicleId && (
                  <div className="absolute z-10 mt-1 w-full bg-white rounded-lg border border-gray-200 shadow-lg overflow-hidden">
                    {vehicleResults.map((v) => (
                      <button
                        key={v.id}
                        onClick={() => pickVehicle(v)}
                        className="w-full text-left px-3 py-2 hover:bg-[#F0F7FF] transition-colors flex items-center gap-2"
                      >
                        <Truck className="w-3.5 h-3.5 text-[#1E76B6]" />
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-bold text-[#0A183A]">{v.placa}</p>
                          {v.tipovhc && <p className="text-[10px] text-gray-500">{v.tipovhc}</p>}
                        </div>
                      </button>
                    ))}
                  </div>
                )}
                {vehicleId && (
                  <div className="mt-1 inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold text-[#1E76B6] bg-[#1E76B6]/10">
                    <CheckCircle2 className="w-3 h-3" />
                    {vehiclePlaca}
                  </div>
                )}
              </div>

              {/* Posición */}
              <div>
                <label className="block text-[11px] font-bold text-[#0A183A] mb-1.5">
                  {tr("Posición en el vehículo", "Wheel position")}
                </label>
                <input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  value={posicion}
                  onChange={(e) => setPosicion(e.target.value)}
                  placeholder="1, 2, 3..."
                  className="w-full px-3 py-2 rounded-lg border border-gray-200 focus:border-[#1E76B6] focus:ring-2 focus:ring-[#1E76B6]/15 outline-none text-sm font-bold text-[#0A183A]"
                />
                <p className="text-[10px] text-gray-400 mt-1">
                  {tr("P1 dirección izq · P2 dirección der · P3+ tracción / remolque", "P1 left steer · P2 right steer · P3+ drive or trailer")}
                </p>
              </div>

              {err && (
                <div className="text-[11px] text-red-600 bg-red-50 border border-red-100 px-3 py-2 rounded-lg">
                  {err}
                </div>
              )}

              <div className="flex gap-2 pt-1">
                <button onClick={onClose}
                  className="flex-1 px-4 py-2 rounded-lg text-xs font-bold text-gray-600 border border-gray-200 hover:bg-gray-50">
                  {tr("Cancelar", "Cancel")}
                </button>
                <button
                  onClick={verifyPosition}
                  disabled={!vehicleId || !posicion.trim() || checking}
                  className="flex-1 px-4 py-2 rounded-lg text-xs font-bold text-white transition-all disabled:opacity-50 inline-flex items-center justify-center gap-1.5"
                  style={{ background: "#0A183A" }}
                >
                  {checking ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ArrowRight className="w-3.5 h-3.5" />}
                  {checking ? tr("Verificando...", "Checking…") : tr("Verificar y asignar", "Check and assign")}
                </button>
              </div>
            </>
          )}

          {!successMsg && step === "blocker" && blocker && (
            <>
              <div className="flex items-start gap-2 p-3 rounded-lg bg-amber-50 border border-amber-200">
                <AlertTriangle className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
                <div>
                  <p className="text-[12px] font-black text-amber-900">{tr("Ya hay una llanta ahí", "Position already occupied")}</p>
                  <p className="text-[11px] text-amber-800 mt-0.5">
                    P{posicion} {tr("está ocupada por", "is occupied by")} <strong>{blocker.marca ?? tr("Otra llanta", "Another tire")}{blocker.diseno ? ` ${blocker.diseno}` : ""}</strong> en {vehiclePlaca}{tr(". ¿Qué quieres hacer con esa llanta?", ". What should happen to this tire?")}
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                {/* Option 1: Move to bucket */}
                <label
                  className={`block p-3 rounded-lg border cursor-pointer transition-all ${
                    blockerAction === "move_bucket"
                      ? "border-[#1E76B6] bg-[#F0F7FF]"
                      : "border-gray-200 hover:bg-gray-50"
                  }`}
                >
                  <div className="flex items-start gap-2">
                    <input type="radio" checked={blockerAction === "move_bucket"}
                      onChange={() => setBlockerAction("move_bucket")} className="mt-0.5" />
                    <div className="flex-1 min-w-0">
                      <p className="text-[12px] font-black text-[#0A183A]">{tr("Mover a inventario", "Move to inventory")}</p>
                      <p className="text-[10px] text-gray-500">{tr("A un bucket existente o a Disponible.", "Move to an existing group or to Available.")}</p>
                      {blockerAction === "move_bucket" && (
                        <select
                          value={blockerBucketId}
                          onChange={(e) => setBlockerBucketId(e.target.value)}
                          className="mt-2 w-full px-2 py-1.5 rounded-lg border border-gray-200 text-[11px] font-bold text-[#0A183A] bg-white focus:border-[#1E76B6] outline-none"
                        >
                          <option value="__disponible__">{tr("Disponible", "Available")}</option>
                          {moveBuckets.map((b) => (
                            <option key={b.id} value={b.id}>
                              {b.icono} {b.nombre}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>
                  </div>
                </label>

                {/* Option 2: Reencauchar */}
                <label
                  className={`block p-3 rounded-lg border transition-all ${
                    !reencaucheBucket
                      ? "border-gray-200 opacity-50 cursor-not-allowed"
                      : blockerAction === "reencauche"
                        ? "border-purple-400 bg-purple-50 cursor-pointer"
                        : "border-gray-200 hover:bg-gray-50 cursor-pointer"
                  }`}
                >
                  <div className="flex items-start gap-2">
                    <input type="radio" checked={blockerAction === "reencauche"}
                      onChange={() => setBlockerAction("reencauche")}
                      disabled={!reencaucheBucket}
                      className="mt-0.5" />
                    <div className="flex-1">
                      <p className="text-[12px] font-black text-[#0A183A] inline-flex items-center gap-1.5"><RotateCcw className="w-3.5 h-3.5 text-purple-500" />{tr("Reencauchar", "Retread")}</p>
                      <p className="text-[10px] text-gray-500">
                        {reencaucheBucket
                          ? tr("Avanza la vida y envía al bucket de Reencauche.", "Record a retread and move to the Retreading group.")
                          : tr("Tu empresa no tiene un bucket de Reencauche configurado.", "Your company doesn’t have a retreading group.")}
                      </p>
                      {blockerAction === "reencauche" && reencaucheBucket && (
                        <div className="mt-2 space-y-2">
                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <label className="block text-[10px] font-bold text-[#0A183A] mb-1">{tr("Marca de la banda", "Tread brand")}</label>
                              <input type="text" value={reBandaMarca} onChange={(e) => setReBandaMarca(e.target.value)}
                                placeholder={tr("Ej. Bandag", "e.g. Bandag")}
                                className="w-full px-2 py-1.5 rounded-lg border border-gray-200 text-[11px] text-[#0A183A] bg-white focus:border-purple-400 outline-none" />
                            </div>
                            <div>
                              <label className="block text-[10px] font-bold text-[#0A183A] mb-1">{tr("Banda / diseño", "Tread pattern")} <span className="text-purple-500">*</span></label>
                              <input type="text" value={reBanda} onChange={(e) => setReBanda(e.target.value)}
                                placeholder={tr("Ej. BDR HG", "e.g. BDR HG")}
                                className="w-full px-2 py-1.5 rounded-lg border border-gray-200 text-[11px] text-[#0A183A] bg-white focus:border-purple-400 outline-none" />
                            </div>
                          </div>

                          {/* Proveedor — typeahead over real distribuidores
                              registered in TirePro, plus a free-text fallback
                              for unregistered proveedores. Mirrors the
                              /agregar Vida tab UX exactly. */}
                          <div className="relative" data-proveedor-field>
                            <label className="block text-[10px] font-bold text-[#0A183A] mb-1">{tr("Proveedor del reencauche", "Retread provider")} <span className="text-purple-500">*</span></label>
                            <div className="relative">
                              <input
                                type="text"
                                value={proveedorQuery}
                                onChange={(e) => {
                                  setProveedorQuery(e.target.value);
                                  setSelectedProveedor(null);
                                }}
                                onFocus={() => proveedorQuery && setShowProveedorDropdown(true)}
                                placeholder={tr("Buscar distribuidor en TirePro o escribir nombre...", "Search TirePro dealers or enter a name…")}
                                autoComplete="off"
                                className="w-full px-2 py-1.5 rounded-lg border border-gray-200 text-[11px] text-[#0A183A] bg-white focus:border-purple-400 outline-none"
                              />
                              {proveedorLoading && (
                                <Loader2 className="absolute right-2 top-2 w-3.5 h-3.5 text-purple-500 animate-spin" />
                              )}
                            </div>

                            {selectedProveedor && (
                              <div className="mt-1 inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-100 text-purple-700">
                                <CheckCircle2 className="w-3 h-3" />
                                {selectedProveedor.name}{selectedProveedor.id === null ? tr(" (personalizado)", " (custom)") : ""}
                                <button type="button"
                                  onClick={(e) => { e.preventDefault(); setSelectedProveedor(null); setProveedorQuery(""); }}>
                                  <X className="w-2.5 h-2.5" />
                                </button>
                              </div>
                            )}

                            {showProveedorDropdown && !selectedProveedor && proveedorQuery.trim() && (
                              <div className="absolute z-50 w-full mt-1 rounded-lg overflow-hidden shadow-lg bg-white border border-purple-200">
                                {proveedorResults.map((r) => (
                                  <button
                                    key={r.id ?? r.name}
                                    type="button"
                                    className="w-full text-left px-3 py-2 text-[11px] text-[#0A183A] hover:bg-purple-50 transition-colors"
                                    onClick={(e) => {
                                      e.preventDefault();
                                      setSelectedProveedor({ id: r.id, name: r.name });
                                      setProveedorQuery(r.name);
                                      setShowProveedorDropdown(false);
                                    }}
                                  >
                                    {r.name}
                                  </button>
                                ))}
                                {/* Custom-name fallback — keeps the action
                                    available even when the distribuidor
                                    isn't in TirePro yet. */}
                                <button
                                  type="button"
                                  className="w-full text-left px-3 py-2 text-[11px] font-bold border-t border-purple-100 text-purple-700 hover:bg-purple-50 transition-colors"
                                  onClick={(e) => {
                                    e.preventDefault();
                                    setSelectedProveedor({ id: null, name: proveedorQuery.trim() });
                                    setShowProveedorDropdown(false);
                                  }}
                                >
                                  {tr("+ Usar &quot;", "+ Use “")}{proveedorQuery.trim()}{tr("&quot; como proveedor", "” as provider")}
                                </button>
                              </div>
                            )}
                          </div>

                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <label className="block text-[10px] font-bold text-[#0A183A] mb-1">{tr("Profundidad inicial (mm)", "Initial tread depth (mm)")} <span className="text-purple-500">*</span></label>
                              <input type="number" inputMode="decimal" step="0.1" min={0} value={reProfundidad}
                                onChange={(e) => setReProfundidad(e.target.value)} placeholder="Ej. 18"
                                className="w-full px-2 py-1.5 rounded-lg border border-gray-200 text-[11px] text-[#0A183A] bg-white focus:border-purple-400 outline-none" />
                            </div>
                            <div>
                              <label className="block text-[10px] font-bold text-[#0A183A] mb-1">{tr("Costo (COP)", "Cost (COP)")} <span className="text-purple-500">*</span></label>
                              <input type="number" inputMode="decimal" min={0} value={reCosto}
                                onChange={(e) => setReCosto(e.target.value)} placeholder={tr("Ej. 480000", "e.g. 480000")}
                                className="w-full px-2 py-1.5 rounded-lg border border-gray-200 text-[11px] text-[#0A183A] bg-white focus:border-purple-400 outline-none" />
                            </div>
                          </div>
                          {blocker?.vidaActual && (
                            <p className="text-[10px] text-gray-500">
                              {tr("Vida actual:", "Current lifecycle:")} <strong className="text-[#0A183A]">{blocker.vidaActual}</strong>{tr(". Pasará al siguiente ciclo de reencauche.", ". This will advance to the next retread cycle.")}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </label>

                {/* Option 3: Fin de vida */}
                <label
                  className={`block p-3 rounded-lg border cursor-pointer transition-all ${
                    blockerAction === "fin"
                      ? "border-red-400 bg-red-50"
                      : "border-gray-200 hover:bg-gray-50"
                  }`}
                >
                  <div className="flex items-start gap-2">
                    <input type="radio" checked={blockerAction === "fin"}
                      onChange={() => setBlockerAction("fin")} className="mt-0.5" />
                    <div className="flex-1">
                      <p className="text-[12px] font-black text-[#0A183A]">{tr("Fin de vida", "End of life")}</p>
                      <p className="text-[10px] text-gray-500">{tr("Marca la llanta como retirada.", "Mark the tire as retired.")}</p>
                      {blockerAction === "fin" && (
                        <div className="mt-2 space-y-2">
                          <div>
                            <label className="block text-[10px] font-bold text-[#0A183A] mb-1">{tr("Causa", "Reason")}</label>
                            <input type="text" value={finCausales} onChange={(e) => setFinCausales(e.target.value)}
                              placeholder={tr("Ej. desgaste irregular, falla estructural", "e.g. irregular wear, structural failure")}
                              className="w-full px-2 py-1.5 rounded-lg border border-gray-200 text-[11px] text-[#0A183A] bg-white focus:border-red-400 outline-none" />
                          </div>
                          <div>
                            <label className="block text-[10px] font-bold text-[#0A183A] mb-1">{tr("Milímetros restantes", "Remaining tread (mm)")}</label>
                            <input type="number" inputMode="decimal" step="0.1" min={0} value={finMm}
                              onChange={(e) => setFinMm(e.target.value)} placeholder={tr("Ej. 2.5", "e.g. 2.5")}
                              className="w-full px-2 py-1.5 rounded-lg border border-gray-200 text-[11px] text-[#0A183A] bg-white focus:border-red-400 outline-none" />
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </label>
              </div>

              {err && (
                <div className="text-[11px] text-red-600 bg-red-50 border border-red-100 px-3 py-2 rounded-lg">
                  {err}
                </div>
              )}

              <div className="flex gap-2 pt-1">
                <button onClick={() => { setStep("pick"); setBlocker(null); setErr(""); }}
                  className="flex-1 px-4 py-2 rounded-lg text-xs font-bold text-gray-600 border border-gray-200 hover:bg-gray-50">
                  {tr("← Volver", "← Back")}
                </button>
                <button
                  onClick={() => submit(blocker)}
                  disabled={submitting}
                  className="flex-1 px-4 py-2 rounded-lg text-xs font-bold text-white transition-all disabled:opacity-50 inline-flex items-center justify-center gap-1.5"
                  style={{ background: "#0A183A" }}
                >
                  {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                  {submitting ? tr("Procesando...", "Processing…") : tr("Confirmar", "Confirm")}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export default function InventarioPage() {
  const tr = useTireProCopy();
  const router = useRouter();
  const [companyId, setCompanyId] = useState("");
  const [loading, setLoading] = useState(true);

  // Data
  const [buckets, setBuckets] = useState<InventoryBucket[]>([]);
  const [disponibleCount, setDisponibleCount] = useState(0);
  const [tires, setTires] = useState<InventoryTire[]>([]);
  const [tiresLoading, setTiresLoading] = useState(false);

  // Selection state
  const [activeBucket, setActiveBucket] = useState<string | null>("disponible");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [search, setSearch] = useState("");

  // Modals
  const [showCreate, setShowCreate] = useState(false);
  const [editBucket, setEditBucket] = useState<InventoryBucket | null>(null);
  const [deleteBucket, setDeleteBucket] = useState<InventoryBucket | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);

  // Move dropdown
  const [showMoveMenu, setShowMoveMenu] = useState(false);
  const [moving, setMoving] = useState(false);

  // Assign-to-vehicle modal — only opens with exactly 1 selected tire.
  const [assignTire, setAssignTire] = useState<InventoryTire | null>(null);

  // Fill-in modal for tires flagged as desmountDataPending. Opens when
  // the user clicks the "Datos faltantes" badge on a row in the inventory
  // table; submitting POSTs to /tires/:id/desmount-data and refreshes.
  const [fillTire, setFillTire] = useState<InventoryTire | null>(null);
  const [fillVehicleKm, setFillVehicleKm] = useState("");
  const [fillTireKm, setFillTireKm] = useState("");
  const [fillSaving, setFillSaving] = useState(false);
  const [fillErr, setFillErr] = useState("");

  async function submitFillDesmountData() {
    if (!fillTire) return;
    setFillErr("");
    const body: { vehicleKmAtDesmount?: number; tireKm?: number } = {};
    const v = Number(fillVehicleKm);
    const t = Number(fillTireKm);
    if (isFinite(v) && v > 0) body.vehicleKmAtDesmount = v;
    if (isFinite(t) && t > 0) body.tireKm = t;
    if (body.vehicleKmAtDesmount === undefined && body.tireKm === undefined) {
      setFillErr(tr("Ingresa al menos uno de los kilometrajes", "Enter at least one distance reading."));
      return;
    }
    setFillSaving(true);
    try {
      const res = await authFetch(`${API_BASE}/tires/${fillTire.id}/desmount-data`, {
        method: "POST",
        body:   JSON.stringify(body),
      });
      if (!res.ok) throw new Error(tr("No se pudo guardar", "Couldn’t save changes."));
      setFillTire(null);
      setFillVehicleKm("");
      setFillTireKm("");
      fetchTires();
    } catch (e) {
      setFillErr(e instanceof Error ? e.message : tr("Error inesperado", "Something went wrong. Try again."));
    } finally {
      setFillSaving(false);
    }
  }

  // -- Auth --------------------------------------------------------------------

  useEffect(() => {
    const stored = localStorage.getItem("user");
    if (!stored) { router.push("/login"); return; }
    let user: { companyId?: string };
    try { user = JSON.parse(stored); } catch { router.push("/login"); return; }
    if (!user.companyId) return;
    setCompanyId(user.companyId);
  }, [router]);

  // -- Fetch buckets ----------------------------------------------------------

  const fetchBuckets = useCallback(async () => {
    if (!companyId) return;
    setLoading(true);
    try {
      const res = await authFetch(
        `${API_BASE}/inventory-buckets?companyId=${companyId}`,
      );
      if (res.ok) {
        const data = await res.json();
        setBuckets(data.buckets ?? []);
        setDisponibleCount(data.disponible ?? 0);
      }
    } catch { /* */ }
    setLoading(false);
  }, [companyId]);

  useEffect(() => { fetchBuckets(); }, [fetchBuckets]);

  // -- Fetch tires for selected bucket ----------------------------------------

  const fetchTires = useCallback(async () => {
    if (!companyId || !activeBucket) { setTires([]); return; }
    setTiresLoading(true);
    setSelectedIds(new Set());
    try {
      const url =
        activeBucket === "disponible"
          ? `${API_BASE}/inventory-buckets/disponible/tires?companyId=${companyId}`
          : `${API_BASE}/inventory-buckets/${activeBucket}/tires?companyId=${companyId}`;
      const res = await authFetch(url);
      if (res.ok) setTires(await res.json());
      else setTires([]);
    } catch {
      setTires([]);
    }
    setTiresLoading(false);
  }, [companyId, activeBucket]);

  useEffect(() => { fetchTires(); }, [fetchTires]);

  // -- Toggle selection -------------------------------------------------------

  const toggleSelect = useCallback((id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const toggleAll = useCallback(() => {
    const visible = filteredTires.map((t) => t.id);
    const allSelected = visible.every((id) => selectedIds.has(id));
    if (allSelected) setSelectedIds(new Set());
    else setSelectedIds(new Set(visible));
  }, [selectedIds]);

  // -- Filter tires -----------------------------------------------------------

  const filteredTires = useMemo(() => {
    if (!search.trim()) return tires;
    const q = search.toLowerCase();
    return tires.filter(
      (t) =>
        t.placa.toLowerCase().includes(q) ||
        t.marca.toLowerCase().includes(q) ||
        t.diseno.toLowerCase().includes(q) ||
        (t.lastVehiclePlaca ?? "").toLowerCase().includes(q),
    );
  }, [tires, search]);

  // -- Delete bucket ----------------------------------------------------------

  const handleDelete = useCallback(async () => {
    if (!deleteBucket) return;
    setDeleteLoading(true);
    try {
      await authFetch(
        `${API_BASE}/inventory-buckets/${deleteBucket.id}?companyId=${companyId}`,
        { method: "DELETE" },
      );
      setDeleteBucket(null);
      if (activeBucket === deleteBucket.id) setActiveBucket("disponible");
      fetchBuckets();
    } catch { /* */ }
    setDeleteLoading(false);
  }, [deleteBucket, companyId, activeBucket, fetchBuckets]);

  // -- Move tires -------------------------------------------------------------

  const handleMove = useCallback(
    async (targetBucketId: string | null) => {
      if (selectedIds.size === 0) return;
      setMoving(true);
      setShowMoveMenu(false);
      try {
        await authFetch(`${API_BASE}/inventory-buckets/bulk-move`, {
          method: "POST",
          body: JSON.stringify({
            tireIds: Array.from(selectedIds),
            bucketId: targetBucketId,
            companyId,
          }),
        });
        setSelectedIds(new Set());
        fetchBuckets();
        fetchTires();
      } catch { /* */ }
      setMoving(false);
    },
    [selectedIds, companyId, fetchBuckets, fetchTires],
  );

  // -- Batch return -----------------------------------------------------------

  const handleBatchReturn = useCallback(async () => {
    if (selectedIds.size === 0) return;
    const tiresWithVehicle = tires.filter(
      (t) => selectedIds.has(t.id) && t.lastVehicleId && t.lastPosicion,
    );
    if (tiresWithVehicle.length === 0) return;

    setMoving(true);
    try {
      await authFetch(`${API_BASE}/inventory-buckets/batch-return`, {
        method: "POST",
        body: JSON.stringify({
          returns: tiresWithVehicle.map((t) => ({
            tireId: t.id,
            vehicleId: t.lastVehicleId,
            posicion: t.lastPosicion,
          })),
          fallbackTireIds: [],
          companyId,
        }),
      });
      setSelectedIds(new Set());
      fetchBuckets();
      fetchTires();
    } catch { /* */ }
    setMoving(false);
  }, [selectedIds, tires, companyId, fetchBuckets, fetchTires]);

  // -- Derived ----------------------------------------------------------------

  const selectedWithVehicle = useMemo(
    () =>
      tires.filter((t) => selectedIds.has(t.id) && t.lastVehicleId && t.lastPosicion)
        .length,
    [tires, selectedIds],
  );

  const activeBucketName = useMemo(() => {
    if (activeBucket === "disponible") return tr("Disponible", "Available");
    return buckets.find((b) => b.id === activeBucket)?.nombre ?? "";
  }, [activeBucket, buckets]);

  // -- Render -----------------------------------------------------------------

  return (
    <div className="min-h-screen" style={{ background: "#F8FAFC" }}>
      {/* Header */}
      <div
        className="sticky top-0 z-40 px-4 sm:px-6 py-4"
        style={{
          background: "rgba(248,250,252,0.85)",
          backdropFilter: "saturate(180%) blur(14px)",
          WebkitBackdropFilter: "saturate(180%) blur(14px)",
          borderBottom: "1px solid rgba(10,24,58,0.06)",
        }}
      >
        <h1 className="font-black text-[#0A183A] text-lg leading-none tracking-tight">{tr("Inventario", "Inventory")}</h1>
        <p className="text-xs text-[#173D68]/50 mt-1">{tr("Grupos y disponibilidad de llantas", "Tire groups and availability")}</p>
      </div>

      <div className="max-w-7xl mx-auto px-3 sm:px-4 lg:px-6 py-4 sm:py-6 space-y-5">
        {loading ? (
          <div className="flex items-center justify-center gap-2 py-20 text-[#1E76B6]">
            <Loader2 className="w-5 h-5 animate-spin" />
            <span className="text-sm font-medium">{tr("Cargando inventario…", "Loading inventory…")}</span>
          </div>
        ) : (
          <>
            {/* -- Bucket cards ---------------------------------------- */}
            <div className="flex gap-3 overflow-x-auto pb-2 -mx-1 px-1">
              {/* Disponible */}
              <button
                onClick={() => setActiveBucket("disponible")}
                className="flex-shrink-0 rounded-2xl p-4 transition-all min-w-[140px]"
                style={{
                  background:
                    activeBucket === "disponible"
                      ? "rgba(30,118,182,0.08)"
                      : "white",
                  border:
                    activeBucket === "disponible"
                      ? "2px solid #1E76B6"
                      : "1px solid rgba(10,24,58,0.08)",
                  boxShadow: "0 2px 12px -4px rgba(10,24,58,0.08)",
                }}
              >
                <div className="flex items-center gap-2 mb-2">
                  <Package className="w-4 h-4 text-[#1E76B6]" />
                  <span className="text-xs font-black text-[#0A183A]">{tr("Disponible", "Available")}</span>
                </div>
                <p className="text-2xl font-black text-[#1E76B6]">{disponibleCount}</p>
              </button>

              {/* Custom buckets */}
              {buckets.map((b) => (
                <button
                  key={b.id}
                  onClick={() => setActiveBucket(b.id)}
                  className="flex-shrink-0 rounded-2xl p-4 transition-all min-w-[140px] relative group"
                  style={{
                    background:
                      activeBucket === b.id ? `${b.color}12` : "white",
                    border:
                      activeBucket === b.id
                        ? `2px solid ${b.color}`
                        : "1px solid rgba(10,24,58,0.08)",
                    boxShadow: "0 2px 12px -4px rgba(10,24,58,0.08)",
                  }}
                >
                  <div className="flex items-center gap-2 mb-2">
                    <span className="text-lg">{b.icono}</span>
                    <span className="text-xs font-black text-[#0A183A] truncate">
                      {b.nombre}
                    </span>
                  </div>
                  <p className="text-2xl font-black" style={{ color: b.color }}>
                    {b.tireCount}
                  </p>

                  {/* Edit/delete on hover — hidden on the system-managed
                      Reencauche bucket so users can't even attempt to
                      remove or rename it. The lock badge below substitutes
                      so the constraint is visible. */}
                  {b.tipo !== "reencauche" && (
                    <div className="absolute top-2 right-2 hidden group-hover:flex gap-1">
                      <button
                        onClick={(e) => { e.stopPropagation(); setEditBucket(b); }}
                        className="p-1 rounded-md bg-white shadow-sm hover:bg-gray-50"
                      >
                        <Pencil className="w-3 h-3 text-[#348CCB]" />
                      </button>
                      <button
                        onClick={(e) => { e.stopPropagation(); setDeleteBucket(b); }}
                        className="p-1 rounded-md bg-white shadow-sm hover:bg-red-50"
                      >
                        <Trash2 className="w-3 h-3 text-red-400" />
                      </button>
                    </div>
                  )}
                  {b.tipo === "reencauche" && (
                    <div className="absolute top-2 right-2 px-1.5 py-0.5 rounded-md text-[8px] font-black uppercase tracking-widest bg-[#0A183A]/5 text-[#0A183A]/60">
                      {tr("Sistema", "System")}
                    </div>
                  )}
                </button>
              ))}

              {/* Create new */}
              <button
                onClick={() => setShowCreate(true)}
                className="flex-shrink-0 rounded-2xl p-4 min-w-[140px] flex flex-col items-center justify-center gap-2 transition-all hover:bg-[#0A183A]/[0.02]"
                style={{
                  border: "2px dashed rgba(10,24,58,0.15)",
                }}
              >
                <Plus className="w-5 h-5 text-[#348CCB]" />
                <span className="text-xs font-bold text-[#348CCB]">{tr("Crear Grupo", "Create group")}</span>
              </button>
            </div>

            {/* -- Active bucket content ------------------------------- */}
            <div
              className="bg-white rounded-2xl overflow-hidden"
              style={{ border: "1px solid rgba(10,24,58,0.08)", boxShadow: "0 2px 12px -4px rgba(10,24,58,0.08)" }}
            >
              {/* Toolbar */}
              <div
                className="px-4 py-3 flex flex-wrap items-center gap-3"
                style={{ borderBottom: "1px solid rgba(10,24,58,0.06)" }}
              >
                <h2 className="text-sm font-black text-[#0A183A]">
                  {activeBucketName}
                </h2>

                <div className="flex-1 relative min-w-[200px]">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder={tr("Buscar placa, marca, diseño…", "Search by plate, brand, or pattern…")}
                    className="w-full pl-8 pr-3 py-1.5 rounded-lg text-xs bg-gray-50 border border-gray-200 focus:outline-none focus:border-[#348CCB]"
                  />
                </div>

                {selectedIds.size > 0 && (
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-[#1E76B6]">
                      {selectedIds.size} {tr("seleccionada", "selected")}{selectedIds.size !== 1 ? "s" : ""}
                    </span>

                    {/* Return to vehicle */}
                    {selectedWithVehicle > 0 && (
                      <button
                        onClick={handleBatchReturn}
                        disabled={moving}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-white transition-all disabled:opacity-50"
                        style={{ background: "#27AE60" }}
                      >
                        {moving ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <RotateCcw className="w-3 h-3" />
                        )}
                        {tr("Devolver (", "Return (")}{selectedWithVehicle})
                      </button>
                    )}

                    {/* Move to dropdown */}
                    <div className="relative">
                      <button
                        onClick={() => setShowMoveMenu(!showMoveMenu)}
                        disabled={moving}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-[#1E76B6] transition-all hover:bg-[#F0F7FF] disabled:opacity-50"
                        style={{ border: "1px solid rgba(30,118,182,0.25)" }}
                      >
                        <ArrowRight className="w-3 h-3" />
                        {tr("Mover a…", "Move to…")}
                        <ChevronDown className="w-3 h-3" />
                      </button>

                      {showMoveMenu && (
                        <div
                          className="absolute right-0 mt-1 w-56 rounded-xl py-1 z-20 shadow-sm"
                          style={{
                            background: "white",
                            border: "1px solid rgba(52,140,203,0.2)",
                          }}
                        >
                          {/* Move-to-vehicle option — only enabled when exactly
                              one tire is selected, since vehicle/position pairs
                              are inherently per-tire. */}
                          <button
                            onClick={() => {
                              if (selectedIds.size !== 1) return;
                              const id = Array.from(selectedIds)[0];
                              const t = tires.find((x) => x.id === id);
                              if (!t) return;
                              setShowMoveMenu(false);
                              setAssignTire(t);
                            }}
                            disabled={selectedIds.size !== 1}
                            title={selectedIds.size !== 1 ? tr("Selecciona una sola llanta", "Select one tire") : ""}
                            className="w-full text-left px-4 py-2 text-xs font-bold hover:bg-[#F0F7FF] text-[#1E76B6] disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center gap-2"
                          >
                            <Truck className="w-3.5 h-3.5" />
                            {tr("A un vehículo", "To a vehicle")}
                            {selectedIds.size > 1 && (
                              <span className="ml-auto text-[9px] text-gray-400">{tr("una a la vez", "one at a time")}</span>
                            )}
                          </button>
                          <div className="my-1 h-px bg-gray-100" />
                          {activeBucket !== "disponible" && (
                            <button
                              onClick={() => handleMove(null)}
                              className="w-full text-left px-4 py-2 text-xs font-medium hover:bg-[#F0F7FF] text-[#0A183A] inline-flex items-center gap-2"
                            >
                              <Package className="w-3.5 h-3.5 text-[#1E76B6]" />
                              {tr("Disponible", "Available")}
                            </button>
                          )}
                          {buckets
                            .filter((b) => b.id !== activeBucket)
                            .map((b) => (
                              <button
                                key={b.id}
                                onClick={() => handleMove(b.id)}
                                className="w-full text-left px-4 py-2 text-xs font-medium hover:bg-[#F0F7FF] text-[#0A183A]"
                              >
                                {b.icono} {b.nombre}
                              </button>
                            ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Table */}
              {tiresLoading ? (
                <div className="flex items-center justify-center py-16 text-[#1E76B6]">
                  <Loader2 className="w-5 h-5 animate-spin" />
                </div>
              ) : filteredTires.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-16 text-gray-400">
                  <Package className="w-8 h-8 mb-2" />
                  <p className="text-sm font-medium">{tr("No hay llantas en este grupo", "No tires in this group")}</p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr
                        className="text-left text-[10px] font-black uppercase tracking-wider text-gray-400"
                        style={{ borderBottom: "1px solid rgba(52,140,203,0.08)" }}
                      >
                        <th className="pl-4 pr-2 py-3 w-10">
                          <button
                            onClick={toggleAll}
                            className="w-5 h-5 rounded flex items-center justify-center transition-all"
                            style={{
                              background:
                                filteredTires.length > 0 &&
                                filteredTires.every((t) => selectedIds.has(t.id))
                                  ? "#1E76B6"
                                  : "rgba(52,140,203,0.08)",
                              border:
                                filteredTires.length > 0 &&
                                filteredTires.every((t) => selectedIds.has(t.id))
                                  ? "none"
                                  : "1.5px solid rgba(52,140,203,0.3)",
                            }}
                          >
                            {filteredTires.length > 0 &&
                              filteredTires.every((t) => selectedIds.has(t.id)) && (
                                <Check className="w-3 h-3 text-white" strokeWidth={3} />
                              )}
                          </button>
                        </th>
                        <th className="px-2 py-3">{tr("Placa", "Plate")}</th>
                        <th className="px-2 py-3">{tr("Marca", "Brand")}</th>
                        <th className="px-2 py-3">{tr("Diseño", "Pattern")}</th>
                        <th className="px-2 py-3">{tr("Dimensión", "Size")}</th>
                        <th className="px-2 py-3">{tr("Prof. Actual", "Current tread")}</th>
                        <th className="px-2 py-3">{tr("Vida", "Lifecycle")}</th>
                        <th className="px-2 py-3">{tr("Vehículo Anterior", "Previous vehicle")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredTires.map((tire) => {
                        const sel = selectedIds.has(tire.id);
                        const vida = tire.vidaActual?.toLowerCase() ?? "nueva";
                        return (
                          <tr
                            key={tire.id}
                            onClick={() => toggleSelect(tire.id)}
                            className="cursor-pointer transition-colors hover:bg-gray-50/50"
                            style={{
                              background: sel ? "rgba(30,118,182,0.04)" : "transparent",
                              borderBottom: "1px solid rgba(52,140,203,0.06)",
                            }}
                          >
                            <td className="pl-4 pr-2 py-3">
                              <div
                                className="w-5 h-5 rounded flex items-center justify-center transition-all"
                                style={{
                                  background: sel ? "#1E76B6" : "rgba(52,140,203,0.08)",
                                  border: sel ? "none" : "1.5px solid rgba(52,140,203,0.3)",
                                }}
                              >
                                {sel && <Check className="w-3 h-3 text-white" strokeWidth={3} />}
                              </div>
                            </td>
                            <td className="px-2 py-3">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-mono font-black text-[#0A183A] text-xs">
                                  {tire.placa}
                                </span>
                                {tire.desmountDataPending && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setFillTire(tire);
                                      setFillVehicleKm("");
                                      setFillTireKm("");
                                      setFillErr("");
                                    }}
                                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider hover:opacity-90"
                                    style={{
                                      background: "rgba(247,167,52,0.12)",
                                      color: "#b45309",
                                      border: "1px solid rgba(247,167,52,0.45)",
                                    }}
                                    title={tr("La llanta fue desmontada sin registrar el kilometraje. Clic para completar.", "This tire was removed without a distance reading. Click to complete the record.")}
                                  >
                                    {tr("Datos faltantes", "Missing data")}
                                  </button>
                                )}
                              </div>
                            </td>
                            <td className="px-2 py-3 text-xs text-gray-600">
                              {tire.marca}
                            </td>
                            <td className="px-2 py-3 text-xs text-gray-600">
                              {tire.diseno}
                            </td>
                            <td className="px-2 py-3 text-xs text-gray-600">
                              {tire.dimension ?? "—"}
                            </td>
                            <td className="px-2 py-3">
                              <span
                                className="text-xs font-bold"
                                style={{
                                  color:
                                    tire.currentProfundidad == null
                                      ? "#94a3b8"
                                      : tire.currentProfundidad > 4
                                        ? "#27AE60"
                                        : tire.currentProfundidad > 2
                                          ? "#E67E22"
                                          : "#e53e3e",
                                }}
                              >
                                {tire.currentProfundidad != null
                                  ? `${tire.currentProfundidad.toFixed(1)} mm`
                                  : "—"}
                              </span>
                            </td>
                            <td className="px-2 py-3">
                              <span
                                className="text-[10px] font-bold px-2 py-0.5 rounded-md text-white"
                                style={{
                                  background:
                                    vida === "fin" ? "#64748B" :
                                    vida === "nueva" ? "#348CCB" :
                                    "#173D68",
                                }}
                              >
                                {VIDA_SHORT[vida] ?? vida}
                              </span>
                            </td>
                            <td className="px-2 py-3">
                              {tire.lastVehiclePlaca ? (
                                <div className="flex items-center gap-1">
                                  <Truck className="w-3 h-3 text-[#348CCB]" />
                                  <span className="text-xs font-mono font-bold text-[#0A183A]">
                                    {tire.lastVehiclePlaca}
                                  </span>
                                  {tire.lastPosicion != null && (
                                    <span className="text-[10px] text-[#348CCB]">
                                      P{tire.lastPosicion}
                                    </span>
                                  )}
                                </div>
                              ) : (
                                <span className="text-xs text-gray-400">—</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </>
        )}
      </div>

      {/* Modals */}
      {(showCreate || editBucket) && (
        <BucketModal
          initial={editBucket}
          companyId={companyId}
          onSave={() => {
            setShowCreate(false);
            setEditBucket(null);
            fetchBuckets();
          }}
          onClose={() => { setShowCreate(false); setEditBucket(null); }}
        />
      )}

      {deleteBucket && (
        <DeleteModal
          bucket={deleteBucket}
          loading={deleteLoading}
          onConfirm={handleDelete}
          onCancel={() => setDeleteBucket(null)}
        />
      )}

      {assignTire && (
        <AssignToVehicleModal
          tire={assignTire}
          buckets={buckets}
          companyId={companyId}
          onClose={() => setAssignTire(null)}
          onDone={() => {
            setAssignTire(null);
            setSelectedIds(new Set());
            fetchBuckets();
            fetchTires();
          }}
        />
      )}

      {fillTire && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ background: "rgba(10,24,58,0.55)" }}
          onClick={() => !fillSaving && setFillTire(null)}
        >
          <div
            className="bg-white rounded-2xl max-w-md w-full shadow-2xl"
            style={{ border: "1px solid rgba(52,140,203,0.2)" }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-[#348CCB]/15">
              <h3 className="text-sm font-bold text-[#0A183A]">
                {tr("Completar datos al desmonte", "Complete removal record")}
              </h3>
              <p className="text-[11px] text-gray-500 mt-1 leading-relaxed">
                {tr("Llanta", "Tire")} <span className="font-mono font-bold text-[#0A183A]">{fillTire.placa}</span>
                {fillTire.lastVehiclePlaca && (
                  <> {tr("— desmontada de", "— removed from")} <span className="font-mono font-bold text-[#0A183A]">{fillTire.lastVehiclePlaca}</span></>
                )}
                {tr(". Registra al menos uno de los dos kilometrajes.", ". Record at least one of the two distance readings.")}
              </p>
            </div>

            <div className="p-5 space-y-3">
              <div>
                <label className="text-[10px] font-bold text-[#1E76B6] uppercase tracking-wider">
                  {tr("Km del vehículo al desmonte", "Vehicle odometer at removal (km)")}
                </label>
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  value={fillVehicleKm}
                  onChange={(e) => setFillVehicleKm(e.target.value)}
                  placeholder={tr("ej. 123450", "e.g. 123450")}
                  className="w-full px-3 py-2.5 border border-[#348CCB]/30 rounded-xl text-sm text-[#0A183A] bg-[#F0F7FF] placeholder-[#93b8d4] focus:outline-none focus:border-[#1E76B6] focus:ring-2 focus:ring-[#1E76B6]/20 transition-all"
                />
              </div>
              <div>
                <label className="text-[10px] font-bold text-[#1E76B6] uppercase tracking-wider">
                  {tr("Km totales de la llanta (opcional)", "Total tire distance (km, optional)")}
                </label>
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  value={fillTireKm}
                  onChange={(e) => setFillTireKm(e.target.value)}
                  placeholder={tr("Sobrescribe el acumulado si lo conoces", "Override the total if you have the reading")}
                  className="w-full px-3 py-2.5 border border-[#348CCB]/30 rounded-xl text-sm text-[#0A183A] bg-[#F0F7FF] placeholder-[#93b8d4] focus:outline-none focus:border-[#1E76B6] focus:ring-2 focus:ring-[#1E76B6]/20 transition-all"
                />
              </div>
              {fillErr && (
                <p className="text-xs font-bold text-red-600">{fillErr}</p>
              )}
            </div>

            <div className="px-5 py-4 border-t border-[#348CCB]/15 flex gap-2">
              <button
                type="button"
                disabled={fillSaving}
                onClick={() => setFillTire(null)}
                className="flex-1 px-4 py-2.5 rounded-xl text-xs font-bold text-[#1E76B6] disabled:opacity-40 hover:bg-[#F0F7FF]"
                style={{ border: "1px solid rgba(30,118,182,0.3)" }}
              >
                {tr("Cancelar", "Cancel")}
              </button>
              <button
                type="button"
                disabled={fillSaving}
                onClick={submitFillDesmountData}
                className="flex-1 px-4 py-2.5 rounded-xl text-sm font-bold text-white disabled:opacity-40 hover:opacity-90"
                style={{ background: "linear-gradient(135deg,#1E76B6,#173D68)" }}
              >
                {fillSaving ? tr("Guardando…", "Saving…") : tr("Guardar", "Save")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
