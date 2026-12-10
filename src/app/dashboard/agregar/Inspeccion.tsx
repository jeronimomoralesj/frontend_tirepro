"use client";

import { useTireProCopy } from "@/shared/useTireProLocale";

import { useState, useEffect, useRef, useMemo } from "react";
import {
  Search,
  Clock,
  FileText,
  Camera,
  AlertCircle,
  Download,
  X,
  Link2,
  Truck,
  Gauge,
  Milestone,
  CheckCircle2,
  Loader2,
  ChevronRight,
  Circle,
  Wind,
  User,
  ChevronDown,
  ChevronUp,
  Zap,
} from "lucide-react";
// jsPDF is dynamic-imported inside generatePDF() — see below. Static import
// pulled the ~150 kB lib into the initial bundle even though only the
// "Generar PDF" button uses it.
import FastMode from "./FastMode";
import { AGENTS } from "../../../lib/agents";
import { useAuth } from "../../context/AuthProvider";
import TireInspectionModal, { type InspectionDraft } from "../../../components/TireInspectionModal";
import MoveFreeTireToVehicleModal from "@/shared/MoveFreeTireToVehicleModal";
import InspectionDatePicker from "@/shared/InspectionDatePicker";
import { fallbackAxleLayout } from "@/shared/axleLayoutFallback";

// =============================================================================
// Constants
// =============================================================================

const API_BASE = process.env.NEXT_PUBLIC_API_URL
  ? `${process.env.NEXT_PUBLIC_API_URL}/api`
  : "https://api.tirepro.com.co/api";

function authHeaders(): HeadersInit {
  let token: string | null = null;
  try {
    if (typeof window !== "undefined") token = localStorage.getItem("token");
  } catch { /* SSR / blocked storage */ }
  return {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

// Vehicle axle configuration presets (must match the values used in the
// vehicle dashboard so editing here is consistent with editing there).
const CONFIGURACIONES: Record<string, string> = {
  "2-2":   "2-2 (Camión sencillo)",
  "2-4":   "2-4 (Sencillo con duales)",
  "4-4":   "4-4 (Dobletroque)",
  "2-4-4": "2-4-4 (Tractomula 3 ejes)",
  "2-2-2": "2-2-2 (Bus 3 ejes)",
  "4-4-4": "4-4-4 (3 ejes con duales)",
};

function parseConfig(cfg: string): number[][] {
  const parts = cfg.split("-").map(Number).filter((n) => n > 0);
  const axles: number[][] = [];
  let pos = 1;
  for (const count of parts) {
    const a: number[] = [];
    for (let i = 0; i < count; i++) a.push(pos++);
    axles.push(a);
  }
  return axles;
}

// Compute every valid position the vehicle's grid currently shows. This is
// the same logic InspectionDiagram uses: start from configuracion (or a
// position-based fallback), then append extra slots so any tire whose
// position would otherwise be hidden is still visible. Used by the
// rotation pickers so empty slots are also offered as targets.
function computeAllPositions(
  tires: Array<{ posicion: number }>,
  configuracion?: string | null
): number[] {
  const maxPos = Math.max(0, ...tires.map((t) => t.posicion));
  let axles: number[][] = [];
  if (configuracion) axles = parseConfig(configuracion);
  if (axles.length === 0) axles = fallbackAxleLayout(maxPos);
  const covered = new Set<number>();
  axles.forEach((a) => a.forEach((p) => covered.add(p)));
  const leftover = tires
    .map((t) => t.posicion)
    .filter((p) => p > 0 && !covered.has(p))
    .sort((a, b) => a - b);
  for (let i = 0; i < leftover.length; i += 2) {
    const pair = leftover.slice(i, i + 2);
    pair.forEach((p) => covered.add(p));
  }
  return Array.from(covered).sort((a, b) => a - b);
}

// =============================================================================
// Types
// =============================================================================

type Vehicle = {
  id: string;
  placa: string;
  tipovhc: string;
  configuracion?: string | null; // e.g. "2-4", "2-4-4", "2-2-2"
  tireCount?: number;
  _count?: { tires: number };
  kilometrajeActual: number;
  union?: string[];
  companyId?: string;
};

type Inspeccion = {
  profundidadInt: number;
  profundidadCen: number;
  profundidadExt: number;
  imageUrl?: string;
  cpk?: number;
  cpkProyectado?: number;
  fecha: string;
};

type Costo = { valor: number; fecha: string };

type Tire = {
  id: string;
  placa: string;
  marca: string;
  posicion: number;
  profundidadInicial: number;
  kilometrosRecorridos: number;
  costo?: Costo[];
  costos?: Costo[];
  inspecciones?: Inspeccion[];
  vehicleId: string;
  // Optional metadata returned by the backend — used for hover details.
  diseno?: string;
  dimension?: string;
  eje?: string;
  diasAcumulados?: number;
  vida?: Array<{ valor: string; fecha: string }> | string[];
};

type TireUpdate = {
  profundidadInt:  number | "";
  profundidadCen:  number | "";
  profundidadExt:  number | "";
  presionPsi:      number | "";   // optional
  image:           File | null;
  imageUrls?:      string[];      // modal-captured photos (0–2)
};

type InspectionData = {
  vehicle: Vehicle;
  unionVehicle?: Vehicle;
  tires: Array<
    Tire & {
      updates: {
        profundidadInt:  number;
        profundidadCen:  number;
        profundidadExt:  number;
        presionPsi?:     number;
        image:           File | null;
      };
      avgDepth:      number;
      minDepth:      number;
      cpk:           string;
      cpkProyectado: string;
      projectedKm:   number;
    }
  >;
  date:           string;
  kmDiff:         number;
  inspectorName?: string;
};

// =============================================================================
// Helpers
// =============================================================================

function tireCount(v: Vehicle): number {
  return v._count?.tires ?? v.tireCount ?? 0;
}

function convertFileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload  = () => resolve(reader.result as string);
    reader.onerror = (e) => reject(e);
  });
}

// Mirror of backend calcCpkMetrics (tire.service.ts). Keep in sync —
// frontend preview must match what the backend will actually store, or
// users see one number on screen and a different one in the dashboard.
function calculateCpk(tire: Tire, minDepth: number, kmDiff: number) {
  const LIMITE_LEGAL_MM = 2;
  const EXPECTED_LIFETIME_KM = 80_000;
  const MIN_MEANINGFUL_KM = 5_000;

  const costoArr   = tire.costos ?? tire.costo ?? [];
  const totalCost  = costoArr.reduce((s, c) => s + (c.valor ?? 0), 0);
  const totalKm    = (tire.kilometrosRecorridos || 0) + kmDiff;

  const profInicial = tire.profundidadInicial || 8;
  const usableDepth = profInicial - LIMITE_LEGAL_MM;
  const mmWorn      = profInicial - minDepth;
  const mmLeft      = Math.max(minDepth - LIMITE_LEGAL_MM, 0);

  let projectedKm = 0;
  if (usableDepth > 0) {
    if (totalKm > 0) {
      const wearEstimate = mmWorn > 0 ? totalKm + (totalKm / mmWorn) * mmLeft : 0;
      const fallback     = totalKm + (mmLeft / usableDepth) * EXPECTED_LIFETIME_KM;
      if (mmWorn <= 0) {
        projectedKm = fallback;
      } else {
        const confidence = Math.min(mmWorn / usableDepth, 1);
        projectedKm = wearEstimate * confidence + fallback * (1 - confidence);
      }
    } else {
      projectedKm = EXPECTED_LIFETIME_KM;
    }
  }

  let cpk = 0;
  if (totalKm >= MIN_MEANINGFUL_KM) {
    cpk = totalCost / totalKm;
  } else if (projectedKm > 0 && totalCost > 0) {
    cpk = totalCost / projectedKm;
  }

  const cpkProyectado = projectedKm > 0 ? totalCost / projectedKm : 0;

  return {
    cpk:           cpk.toFixed(3),
    cpkProyectado: cpkProyectado.toFixed(3),
    projectedKm:   Math.round(projectedKm),
  };
}

// =============================================================================
// Shared design primitives  (unchanged from original)
// =============================================================================

const inputCls =
  "w-full px-3 py-2.5 border border-[#348CCB]/30 rounded-xl text-sm text-[#0A183A] bg-[#F0F7FF] placeholder-[#93b8d4] focus:outline-none focus:border-[#1E76B6] focus:ring-2 focus:ring-[#1E76B6]/20 transition-all";

function SectionDivider({ label }: { label: string }) {
  return (
    <div className="flex items-center gap-3 my-1">
      <div className="flex-1 h-px" style={{ background: "rgba(52,140,203,0.18)" }} />
      <span className="text-[10px] font-bold text-[#1E76B6] uppercase tracking-[0.15em] whitespace-nowrap">
        {label}
      </span>
      <div className="flex-1 h-px" style={{ background: "rgba(52,140,203,0.18)" }} />
    </div>
  );
}

function Card({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <div
      className={`rounded-2xl p-5 ${className}`}
      style={{
        background:  "white",
        border:      "1px solid rgba(52,140,203,0.18)",
        boxShadow:   "0 4px 24px rgba(10,24,58,0.05)",
      }}
    >
      {children}
    </div>
  );
}

function CardHeader({
  icon: Icon,
  title,
  subtitle,
  accent,
}: {
  icon:     React.ElementType;
  title:    string;
  subtitle?: string;
  accent?:  boolean;
}) {
  return (
    <div className="flex items-start gap-3 mb-4">
      <div
        className="p-2 rounded-xl flex-shrink-0"
        style={{
          background: accent ? "rgba(30,118,182,0.18)" : "rgba(30,118,182,0.10)",
        }}
      >
        <Icon className="w-4 h-4 text-[#1E76B6]" />
      </div>
      <div>
        <p className="text-sm font-bold text-[#0A183A] leading-none">{title}</p>
        {subtitle && <p className="text-xs text-[#348CCB] mt-0.5">{subtitle}</p>}
      </div>
    </div>
  );
}

function Toast({
  type,
  message,
  onDismiss,
}: {
  type:      "error" | "success";
  message:   string;
  onDismiss: () => void;
}) {
  return (
    <div
      className="flex items-start gap-3 px-4 py-3 rounded-xl text-sm font-medium"
      style={{
        background: type === "error" ? "rgba(10,24,58,0.06)" : "rgba(30,118,182,0.08)",
        border:     type === "error"
          ? "1px solid rgba(10,24,58,0.2)"
          : "1px solid rgba(30,118,182,0.3)",
      }}
    >
      {type === "error" ? (
        <AlertCircle className="w-4 h-4 text-[#173D68] flex-shrink-0 mt-0.5" />
      ) : (
        <CheckCircle2 className="w-4 h-4 text-[#1E76B6] flex-shrink-0 mt-0.5" />
      )}
      <span className="flex-1 text-[#0A183A]">{message}</span>
      <button onClick={onDismiss} className="text-[#348CCB] hover:text-[#0A183A] transition-colors ml-2">
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}

// =============================================================================
// Depth input trio
// =============================================================================

function DepthInputs({
  tireId,
  updates,
  onChange,
  lastInsp,
}: {
  tireId:   string;
  updates:  TireUpdate;
  onChange: (id: string, field: keyof TireUpdate, value: number | File | null) => void;
  lastInsp?: Inspeccion;
}) {
  const tr = useTireProCopy();
  const fields: { key: "profundidadInt" | "profundidadCen" | "profundidadExt"; label: string; last?: number }[] = [
    { key: "profundidadInt", label: tr("Interior", "Inner"), last: lastInsp?.profundidadInt },
    { key: "profundidadCen", label: tr("Central", "Center"),  last: lastInsp?.profundidadCen },
    { key: "profundidadExt", label: tr("Exterior", "Outer"), last: lastInsp?.profundidadExt },
  ];

  return (
    <div className="grid grid-cols-3 gap-2">
      {fields.map(({ key, label, last }) => (
        <div key={key}>
          <label className="block text-[10px] font-bold text-[#1E76B6] uppercase tracking-wider text-center mb-1">
            {label}
          </label>
          <input
            type="number"
            min={0}
            max={30}
            step={0.1}
            value={updates[key] === "" ? "" : updates[key]}
            onChange={(e) =>
              onChange(tireId, key, e.target.value === "" ? 0 : Number(e.target.value))
            }
            placeholder={last != null ? String(last) : "mm"}
            className={`${inputCls} text-center`}
          />
        </div>
      ))}
    </div>
  );
}

// =============================================================================
// Optional extras panel (pressure)
// =============================================================================

function ExtrasPanel({
  tireId,
  updates,
  onChange,
}: {
  tireId:   string;
  updates:  TireUpdate;
  onChange: (id: string, field: keyof TireUpdate, value: number | File | null) => void;
}) {
  const tr = useTireProCopy();
  const [open, setOpen] = useState(false);

  const hasPressure = updates.presionPsi !== "" && updates.presionPsi !== 0;

  return (
    <div
      className="rounded-xl overflow-hidden"
      style={{ border: "1px dashed rgba(52,140,203,0.35)" }}
    >
      {/* Toggle row */}
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="w-full flex items-center justify-between px-3 py-2.5 transition-colors"
        style={{
          background: open
            ? "rgba(30,118,182,0.07)"
            : hasPressure
            ? "rgba(30,118,182,0.05)"
            : "rgba(240,247,255,0.6)",
        }}
      >
        <div className="flex items-center gap-2">
          <Wind className="w-3.5 h-3.5 text-[#1E76B6]" />
          <span className="text-xs font-bold text-[#1E76B6] uppercase tracking-wider">
            {tr("Presión de neumático", "Tire pressure")}
          </span>
          {hasPressure && (
            <span
              className="text-[10px] font-bold px-1.5 py-0.5 rounded-md"
              style={{ background: "rgba(30,118,182,0.15)", color: "#1E76B6" }}
            >
              {updates.presionPsi} PSI
            </span>
          )}
        </div>
        <div className="flex items-center gap-1.5 text-[#348CCB]">
          <span className="text-[10px] font-medium">
            {open ? tr("Ocultar", "Hide") : tr("Opcional", "Optional")}
          </span>
          {open ? (
            <ChevronUp className="w-3.5 h-3.5" />
          ) : (
            <ChevronDown className="w-3.5 h-3.5" />
          )}
        </div>
      </button>

      {/* Expanded content */}
      {open && (
        <div className="px-3 py-3" style={{ background: "rgba(240,247,255,0.5)" }}>
          <label className="block text-[10px] font-bold text-[#1E76B6] uppercase tracking-wider mb-1.5">
            {tr("Presión medida (PSI)", "Measured pressure (PSI)")}
          </label>
          <div className="flex items-center gap-2">
            <input
              type="number"
              min={0}
              max={200}
              step={1}
              value={updates.presionPsi === "" ? "" : updates.presionPsi}
              onChange={(e) =>
                onChange(
                  tireId,
                  "presionPsi",
                  e.target.value === "" ? "" : Number(e.target.value)
                )
              }
              placeholder={tr("Ej: 110", "e.g. 110")}
              className={`${inputCls} max-w-[140px]`}
            />
            <span className="text-xs font-semibold text-[#348CCB]">PSI</span>
            {updates.presionPsi !== "" && (
              <button
                type="button"
                onClick={() => onChange(tireId, "presionPsi", "")}
                className="ml-auto text-[#348CCB]/60 hover:text-[#0A183A] transition-colors"
                title={tr("Limpiar", "Clear")}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <p className="text-[10px] text-[#93b8d4] mt-1.5 leading-snug">
            {tr("El sistema comparará con la presión recomendada para esta posición automáticamente.", "TirePro compares this reading with the recommended pressure for this position.")}
          </p>
        </div>
      )}
    </div>
  );
}

// =============================================================================
// Vehicle diagram for inspection — click a position to inspect that tire
// =============================================================================

function InspectionDiagram({
  tires,
  tireUpdates,
  selectedTireId,
  onSelect,
  configuracion,
}: {
  tires: Tire[];
  tireUpdates: Record<string, TireUpdate>;
  selectedTireId: string | null;
  onSelect: (id: string) => void;
  configuracion?: string | null;
}) {
  const tr = useTireProCopy();
  // Build axle layout from vehicle configuracion or fallback to position-based
  const { layout, tireMap } = useMemo(() => {
    const map: Record<number, Tire> = {};
    tires.forEach((t) => { if (t.posicion > 0) map[t.posicion] = t; });
    const maxPos = Math.max(0, ...tires.map((t) => t.posicion));

    let axles: number[][] = [];

    // Use configuracion if available (e.g. "2-4", "2-4-4", "2-2-2")
    if (configuracion) {
      const parts = configuracion.split("-").map(Number).filter((n) => n > 0);
      if (parts.length > 0) {
        let pos = 1;
        for (const count of parts) {
          const axle: number[] = [];
          for (let i = 0; i < count; i++) axle.push(pos++);
          axles.push(axle);
        }
      }
    }

    // Fallback if no config or parsing failed
    if (axles.length === 0) axles = fallbackAxleLayout(maxPos);

    // CRITICAL: ensure every real tire is shown. If the chosen layout (from
    // configuracion or fallback) doesn't cover a tire's position, append it
    // as an extra axle so nothing is hidden.
    const covered = new Set<number>();
    axles.forEach((a) => a.forEach((p) => covered.add(p)));
    const leftover = tires
      .map((t) => t.posicion)
      .filter((p) => p > 0 && !covered.has(p))
      .sort((a, b) => a - b);
    for (let i = 0; i < leftover.length; i += 2) {
      const pair = leftover.slice(i, i + 2);
      axles.push(pair);
    }

    return { layout: axles, tireMap: map };
  }, [tires, configuracion]);

  function tireStatus(pos: number): "done" | "partial" | "empty" | "none" {
    const tire = tireMap[pos];
    if (!tire) return "none";
    const u = tireUpdates[tire.id];
    if (!u) return "empty";
    if (u.profundidadInt !== "" && u.profundidadCen !== "" && u.profundidadExt !== "") return "done";
    if (u.profundidadInt !== "" || u.profundidadCen !== "" || u.profundidadExt !== "") return "partial";
    return "empty";
  }

  const statusColor: Record<string, string> = {
    done: "#22c55e",
    partial: "#f97316",
    empty: "rgba(52,140,203,0.3)",
    none: "rgba(10,24,58,0.08)",
  };

  return (
    <div className="flex flex-col items-center gap-3 py-2">
      {layout.map((axle, axleIdx) => {
        const mid = Math.ceil(axle.length / 2);
        const left = axle.slice(0, mid);
        const right = axle.slice(mid);
        return (
          <div key={axleIdx} className="flex items-center gap-0">
            {/* Left tires */}
            <div className="flex items-center gap-0.5">
              {left.map((pos) => {
                const tire = tireMap[pos];
                const status = tireStatus(pos);
                const isSelected = tire && tire.id === selectedTireId;
                return (
                  <button
                    key={pos}
                    type="button"
                    onClick={() => tire && onSelect(tire.id)}
                    disabled={!tire}
                    className="relative flex flex-col items-center justify-center rounded-xl transition-all duration-200 disabled:opacity-30"
                    style={{
                      width: 56, height: 56,
                      background: isSelected ? "rgba(30,118,182,0.15)" : "rgba(10,24,58,0.02)",
                      border: isSelected ? "2px solid #1E76B6" : `2px solid ${statusColor[status]}`,
                      boxShadow: isSelected ? "0 0 12px rgba(30,118,182,0.3)" : "none",
                    }}
                  >
                    <span className="text-[9px] font-black" style={{ color: isSelected ? "#1E76B6" : "#0A183A" }}>P{pos}</span>
                    {tire && <span className="text-[7px] font-bold truncate max-w-[44px]" style={{ color: "#348CCB" }}>{tire.marca}</span>}
                    {status === "done" && <div className="absolute -top-1 -right-1 w-3 h-3 rounded-full bg-green-500 border-2 border-white" />}
                    {status === "partial" && <div className="absolute -top-1 -right-1 w-3 h-3 rounded-full bg-orange-400 border-2 border-white" />}
                  </button>
                );
              })}
            </div>
            {/* Axle bar */}
            <div className="h-4 mx-1.5 rounded-full flex items-center justify-center" style={{ background: "#0A183A", minWidth: 40, width: 50 }}>
              <div className="h-1 w-8 rounded-full" style={{ background: "#1E76B6" }} />
            </div>
            {/* Right tires */}
            <div className="flex items-center gap-0.5">
              {right.map((pos) => {
                const tire = tireMap[pos];
                const status = tireStatus(pos);
                const isSelected = tire && tire.id === selectedTireId;
                return (
                  <button
                    key={pos}
                    type="button"
                    onClick={() => tire && onSelect(tire.id)}
                    disabled={!tire}
                    className="relative flex flex-col items-center justify-center rounded-xl transition-all duration-200 disabled:opacity-30"
                    style={{
                      width: 56, height: 56,
                      background: isSelected ? "rgba(30,118,182,0.15)" : "rgba(10,24,58,0.02)",
                      border: isSelected ? "2px solid #1E76B6" : `2px solid ${statusColor[status]}`,
                      boxShadow: isSelected ? "0 0 12px rgba(30,118,182,0.3)" : "none",
                    }}
                  >
                    <span className="text-[9px] font-black" style={{ color: isSelected ? "#1E76B6" : "#0A183A" }}>P{pos}</span>
                    {tire && <span className="text-[7px] font-bold truncate max-w-[44px]" style={{ color: "#348CCB" }}>{tire.marca}</span>}
                    {status === "done" && <div className="absolute -top-1 -right-1 w-3 h-3 rounded-full bg-green-500 border-2 border-white" />}
                    {status === "partial" && <div className="absolute -top-1 -right-1 w-3 h-3 rounded-full bg-orange-400 border-2 border-white" />}
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
      {/* Legend */}
      <div className="flex items-center gap-4 mt-1">
        <div className="flex items-center gap-1"><div className="w-2.5 h-2.5 rounded-full bg-green-500" /><span className="text-[9px] text-gray-400">{tr("Completa", "Complete")}</span></div>
        <div className="flex items-center gap-1"><div className="w-2.5 h-2.5 rounded-full bg-orange-400" /><span className="text-[9px] text-gray-400">{tr("Parcial", "Partial")}</span></div>
        <div className="flex items-center gap-1"><div className="w-2.5 h-2.5 rounded-full" style={{ background: "rgba(52,140,203,0.3)" }} /><span className="text-[9px] text-gray-400">{tr("Pendiente", "Pending")}</span></div>
      </div>
    </div>
  );
}

// =============================================================================
// Mini axle preview — used inside the structure-edit popup
// =============================================================================

function MiniAxleDiagram({ config }: { config: string }) {
  const layout = useMemo(() => parseConfig(config), [config]);
  return (
    <div className="flex flex-col items-center gap-1.5 py-1">
      {layout.map((axle, i) => {
        const mid = Math.ceil(axle.length / 2);
        const left = axle.slice(0, mid);
        const right = axle.slice(mid);
        const Tire = () => (
          <div
            className="rounded-md"
            style={{ width: 14, height: 14, background: "#1E76B6" }}
          />
        );
        return (
          <div key={i} className="flex items-center">
            <div className="flex items-center gap-0.5">
              {left.map((_, k) => <Tire key={`l${k}`} />)}
            </div>
            <div className="h-1 mx-1 rounded-full" style={{ background: "#0A183A", width: 28 }} />
            <div className="flex items-center gap-0.5">
              {right.map((_, k) => <Tire key={`r${k}`} />)}
            </div>
          </div>
        );
      })}
    </div>
  );
}

// =============================================================================
// Edit-structure popup
// =============================================================================

function EditStructureModal({
  current,
  onClose,
  onSelect,
  saving,
}: {
  current: string | null | undefined;
  onClose: () => void;
  onSelect: (cfg: string) => void;
  saving: boolean;
}) {
  const tr = useTireProCopy();
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: "rgba(10,24,58,0.55)" }}
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#348CCB]/15">
          <div>
            <h3 className="text-base font-bold text-[#0A183A]">{tr("Editar estructura del vehículo", "Edit vehicle layout")}</h3>
            <p className="text-[11px] text-[#93b8d4] mt-0.5">
              {tr("Elige la configuración de ejes que mejor represente este vehículo.", "Choose the axle configuration that matches this vehicle.")}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-[#F0F7FF] transition-colors"
          >
            <X className="w-4 h-4 text-[#1E76B6]" />
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 p-5">
          {Object.entries(CONFIGURACIONES).map(([key, label]) => {
            const isCurrent = current === key;
            return (
              <button
                key={key}
                type="button"
                disabled={saving}
                onClick={() => onSelect(key)}
                className="relative flex flex-col items-center justify-between rounded-xl p-3 transition-all hover:scale-[1.02] disabled:opacity-50"
                style={{
                  border: isCurrent ? "2px solid #1E76B6" : "1px solid rgba(52,140,203,0.25)",
                  background: isCurrent ? "rgba(30,118,182,0.08)" : "#fff",
                  boxShadow: isCurrent ? "0 4px 16px rgba(30,118,182,0.18)" : "0 1px 4px rgba(10,24,58,0.04)",
                  minHeight: 130,
                }}
              >
                {isCurrent && (
                  <span className="absolute top-1.5 right-1.5 text-[9px] font-bold text-white px-1.5 py-0.5 rounded-full" style={{ background: "#1E76B6" }}>
                    {tr("Actual", "Current")}
                  </span>
                )}
                <MiniAxleDiagram config={key} />
                <span className="text-[10px] font-semibold text-[#0A183A] text-center mt-2 leading-tight">
                  {label}
                </span>
              </button>
            );
          })}
        </div>

        {saving && (
          <div className="px-5 pb-4 flex items-center gap-2 text-[11px] text-[#1E76B6]">
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            {tr("Guardando…", "Saving…")}
          </div>
        )}
      </div>
    </div>
  );
}

// =============================================================================
// Tire inspection card
// =============================================================================

function TireInspectionCard({
  tire,
  updates,
  onChange,
  isUnion,
}: {
  tire:     Tire;
  updates:  TireUpdate;
  onChange: (id: string, field: keyof TireUpdate, value: number | File | null) => void;
  isUnion:  boolean;
}) {
  const tr = useTireProCopy();
  const lastInsp   = (tire.inspecciones ?? [])[0];
  const prevDepths = lastInsp
    ? `${lastInsp.profundidadInt} / ${lastInsp.profundidadCen} / ${lastInsp.profundidadExt} mm`
    : tr("Sin inspecciones previas", "No prior inspections");

  return (
    <div
      className="rounded-2xl overflow-hidden"
      style={{
        border:     isUnion
          ? "1px solid rgba(30,118,182,0.25)"
          : "1px solid rgba(52,140,203,0.18)",
        boxShadow: "0 2px 12px rgba(10,24,58,0.04)",
      }}
    >
      {/* Header strip */}
      <div
        className="px-4 py-3 flex items-center justify-between"
        style={{
          background: isUnion
            ? "linear-gradient(135deg, #1E76B6 0%, #173D68 100%)"
            : "linear-gradient(135deg, #0A183A 0%, #173D68 100%)",
        }}
      >
        <div className="flex items-center gap-2">
          <Circle className="w-3.5 h-3.5 text-white/70" />
          <span
            className="font-black tracking-widest text-white"
            style={{ fontFamily: "'DM Mono', monospace", fontSize: "15px" }}
          >
            {tire.placa.toUpperCase()}
          </span>
        </div>
        <div className="flex items-center gap-3">
          <span
            className="text-xs font-semibold px-2 py-0.5 rounded-lg"
            style={{ background: "rgba(255,255,255,0.15)", color: "white" }}
          >
            {tr("Pos.", "Position")} {tire.posicion}
          </span>
          <span className="text-xs font-medium text-white/70">{tire.marca}</span>
        </div>
      </div>

      {/* Body */}
      <div className="p-4 space-y-4" style={{ background: "white" }}>

        {/* Previous depth info */}
        {lastInsp && (
          <div
            className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs"
            style={{
              background: "rgba(52,140,203,0.06)",
              border:     "1px solid rgba(52,140,203,0.15)",
            }}
          >
            <Clock className="w-3.5 h-3.5 text-[#348CCB] flex-shrink-0" />
            <span className="text-[#348CCB] font-medium">{tr("Última inspección:", "Last inspection:")}</span>
            <span className="text-[#0A183A] font-semibold">{prevDepths}</span>
          </div>
        )}

        {/* Depth inputs */}
        <div>
          <p className="text-xs font-bold text-[#173D68] uppercase tracking-wider mb-2 flex items-center gap-1.5">
            <Gauge className="w-3.5 h-3.5 text-[#1E76B6]" />
            {tr("Profundidad (mm)", "Tread depth (mm)")}
          </p>
          <DepthInputs tireId={tire.id} updates={updates} onChange={onChange} lastInsp={lastInsp} />
        </div>

        {/* Optional: pressure */}
        <ExtrasPanel tireId={tire.id} updates={updates} onChange={onChange} />

        {/* Image upload */}
        <div>
          <p className="text-xs font-bold text-[#173D68] uppercase tracking-wider mb-2 flex items-center gap-1.5">
            <Camera className="w-3.5 h-3.5 text-[#1E76B6]" />
            {tr("Foto del Neumático", "Tire photo")}
          </p>
          <label
            className="flex items-center gap-2 px-3 py-2.5 rounded-xl cursor-pointer transition-all text-sm font-medium"
            style={{
              background: updates.image ? "rgba(30,118,182,0.08)" : "#F0F7FF",
              border:     "1px dashed rgba(52,140,203,0.4)",
              color:      "#1E76B6",
            }}
          >
            <Camera className="w-4 h-4 flex-shrink-0" />
            <span className="truncate">
              {updates.image ? updates.image.name : tr("Seleccionar imagen...", "Choose an image…")}
            </span>
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) =>
                onChange(tire.id, "image", e.target.files?.[0] ?? null)
              }
            />
          </label>
        </div>
      </div>
    </div>
  );
}

// =============================================================================
// Vehicle info banner
// =============================================================================

function VehicleBanner({
  vehicle,
  isUnion,
  tireCountNum,
}: {
  vehicle:      Vehicle;
  isUnion?:     boolean;
  tireCountNum: number;
}) {
  const tr = useTireProCopy();
  return (
    <div
      className="rounded-2xl px-5 py-4"
      style={{
        background: isUnion ? "rgba(30,118,182,0.06)" : "rgba(10,24,58,0.03)",
        border:     isUnion
          ? "1px solid rgba(30,118,182,0.2)"
          : "1px solid rgba(52,140,203,0.18)",
      }}
    >
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-center gap-3">
          {isUnion ? (
            <Link2 className="w-5 h-5 text-[#1E76B6]" />
          ) : (
            <Truck className="w-5 h-5 text-[#173D68]" />
          )}
          <div>
            <p
              className="font-black tracking-widest text-[#0A183A]"
              style={{ fontFamily: "'DM Mono', monospace", fontSize: "18px" }}
            >
              {vehicle.placa.toUpperCase()}
            </p>
            <p className="text-xs text-[#348CCB] mt-0.5">{vehicle.tipovhc}</p>
          </div>
        </div>
        <div className="text-right">
          <p className="text-xs font-semibold text-[#348CCB] uppercase tracking-wide">{tr("Llantas", "Tires")}</p>
          <p className="text-2xl font-black text-[#0A183A]">{tireCountNum}</p>
        </div>
      </div>
    </div>
  );
}

// =============================================================================
// Export modal
// =============================================================================

function ExportModal({
  onClose,
  onExport,
  loading,
}: {
  onClose:  () => void;
  onExport: () => void;
  loading:  boolean;
}) {
  const tr = useTireProCopy();
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: "rgba(10,24,58,0.55)", backdropFilter: "blur(4px)" }}
    >
      <div
        className="bg-white rounded-2xl shadow-2xl w-full max-w-sm overflow-hidden"
        style={{ border: "1px solid rgba(52,140,203,0.2)" }}
      >
        <div
          className="px-6 py-4 flex justify-between items-center"
          style={{ background: "linear-gradient(135deg, #1E76B6 0%, #173D68 100%)" }}
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-white" />
            <h3 className="font-semibold text-white text-sm tracking-wide uppercase">
              {tr("Inspección Guardada", "Inspection saved")}
            </h3>
          </div>
          <button onClick={onClose} className="text-white/70 hover:text-white transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          <p className="text-sm text-[#173D68] leading-relaxed">
            {tr("La inspección fue registrada exitosamente. Puede exportar un reporte en PDF con todos los datos, CPK y proyecciones.", "The inspection was saved. Download a PDF with readings, cost per km, and projections.")}
          </p>
          <button
            onClick={onExport}
            disabled={loading}
            className="w-full flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-bold text-white transition-all hover:opacity-90 disabled:opacity-50"
            style={{ background: "linear-gradient(135deg, #1E76B6, #173D68)" }}
          >
            {loading ? (
              <><Loader2 className="w-4 h-4 animate-spin" /> {tr("Generando PDF…", "Generating PDF…")}</>
            ) : (
              <><Download className="w-4 h-4" /> {tr("Exportar a PDF", "Export to PDF")}</>
            )}
          </button>
          <button
            onClick={onClose}
            className="w-full py-2.5 rounded-xl text-sm font-medium text-[#1E76B6] border border-[#348CCB]/30 hover:bg-[#F0F7FF] transition-colors"
          >
            {tr("Cerrar sin exportar", "Close without exporting")}
          </button>
        </div>
      </div>
    </div>
  );
}

// =============================================================================
// Page
// =============================================================================

export default function InspeccionPage({ language }: { language?: string }) {
  const tr = useTireProCopy();
  const { user } = useAuth();
  const [mode, setMode] = useState<"normal" | "fast">("normal");
  const [placaInput,      setPlacaInput]      = useState("");
  const [newKilometraje,  setNewKilometraje]  = useState(0);
  const [inspectorName,   setInspectorName]   = useState("");   // NEW
  const [inspectionDate,  setInspectionDate]  = useState(() => new Date().toISOString().split("T")[0]);

  // Pre-fill the inspector name with the logged-in user's name the first
  // time it becomes available. Only fills when still empty so we never
  // overwrite a manual edit.
  useEffect(() => {
    if (user?.name) {
      setInspectorName(prev => (prev === "" ? user.name : prev));
    }
  }, [user?.name]);

  const [vehicle,       setVehicle]       = useState<Vehicle | null>(null);
  const [unionVehicle,  setUnionVehicle]  = useState<Vehicle | null>(null);
  const [tires,         setTires]         = useState<Tire[]>([]);
  const [unionTires,    setUnionTires]    = useState<Tire[]>([]);
  const [tireUpdates,   setTireUpdates]   = useState<Record<string, TireUpdate>>({});

  const [loading,         setLoading]         = useState(false);
  const [submitting,      setSubmitting]       = useState(false);
  const [pdfLoading,      setPdfLoading]       = useState(false);
  const [error,           setError]           = useState("");
  const [success,         setSuccess]         = useState("");
  const [showExport,      setShowExport]      = useState(false);
  const [selectedTireId,  setSelectedTireId]  = useState<string | null>(null);
  const [modalTireId,     setModalTireId]     = useState<string | null>(null);
  const [inspectedIds,    setInspectedIds]    = useState<Set<string>>(new Set());
  const [inspectionData,  setInspectionData]  = useState<InspectionData | null>(null);
  const [showStructureModal, setShowStructureModal] = useState(false);
  const [savingStructure,    setSavingStructure]    = useState(false);

  // Position → tire lookup memoized once per `tires` change. The two
  // wheel-picker dialogs render `positions.map(...)` and previously called
  // `tires.find(t => t.posicion === p)` inside each iteration — that's
  // O(positions × tires) per re-render and re-fires whenever the parent
  // re-renders (e.g., on every keystroke in the inspector field).
  // A Map lookup makes each iteration O(1); the whole picker becomes
  // negligible cost on low-end phones.
  const tireByPosition = useMemo(() => {
    const m = new Map<number, Tire>();
    for (const t of tires) {
      if (t.posicion > 0) m.set(t.posicion, t);
    }
    return m;
  }, [tires]);

  // -- Position rotation / free-tire pool ------------------------------------
  // Track each tire's original position so we can persist the diff on submit.
  const originalPositions = useRef<Record<string, number>>({});
  const [freeTires,        setFreeTires]      = useState<Tire[]>([]);
  const [freeActionTireId, setFreeActionTireId] = useState<string | null>(null);
  // Pending bucket assignment — captures (tireId, bucketId) the moment the
  // technician picks an inventory destination so we can intercept with the
  // desmount-data prompt before the tire is actually unassigned from the
  // vehicle server-side. Null when no prompt is in flight.
  const [pendingBucket, setPendingBucket] = useState<{ tireId: string; bucketId: string | null } | null>(null);
  const [desmountVehicleKm, setDesmountVehicleKm] = useState<string>("");
  const [desmountTireKm, setDesmountTireKm] = useState<string>("");
  const [desmountSaving, setDesmountSaving] = useState(false);
  // Tire being moved to a different vehicle (via the new "Otro vehículo"
  // action in the free-tire picker). Null when no transfer is in flight.
  const [moveTireId, setMoveTireId] = useState<string | null>(null);
  const [bucketData,       setBucketData]     = useState<{ disponible: number; buckets: { id: string; nombre: string; color?: string; icono?: string; tireCount: number }[] }>({ disponible: 0, buckets: [] });

  // Move the currently-selected tire onto a different position. The tire
  // that previously occupied that slot becomes "free" (lands in the
  // Llantas libres pool above the diagram).
  function rotateSelectedToPosition(targetPos: number) {
    if (!selectedTireId) return;
    setTires((prev) => {
      const moving = prev.find((t) => t.id === selectedTireId);
      if (!moving || moving.posicion === targetPos) return prev;
      const occupant = prev.find((t) => t.posicion === targetPos);
      const next = prev.map((t) => {
        if (t.id === moving.id) return { ...t, posicion: targetPos };
        if (occupant && t.id === occupant.id) return { ...t, posicion: 0 };
        return t;
      });
      if (occupant) {
        // Remove occupant from `tires` and push to free pool — the diagram
        // hides position-0 tires anyway, but keeping it out of `tires`
        // makes the free-pool the single source of truth.
        const filtered = next.filter((t) => t.id !== occupant.id);
        setFreeTires((fp) =>
          fp.find((t) => t.id === occupant.id) ? fp : [...fp, { ...occupant, posicion: 0 }]
        );
        return filtered;
      }
      return next;
    });
  }

  // Desmount the currently-selected tire: pull it off the vehicle into the
  // free pool and immediately open the bucket picker so the inspector can
  // route it to an inventory bucket. Used when the physical tire on the
  // vehicle does not match any of the registered positions.
  function desmountSelected() {
    if (!selectedTireId) return;
    const sel = tires.find((t) => t.id === selectedTireId);
    if (!sel) return;
    setTires((prev) => prev.filter((t) => t.id !== sel.id));
    setFreeTires((fp) =>
      fp.find((t) => t.id === sel.id) ? fp : [...fp, { ...sel, posicion: 0 }]
    );
    setSelectedTireId(null);
    setFreeActionTireId(sel.id);
  }

  // Place a previously-freed tire onto a vehicle position. If that slot is
  // currently occupied the occupant becomes free in turn.
  function assignFreeTireToPosition(freeTireId: string, targetPos: number) {
    const free = freeTires.find((t) => t.id === freeTireId);
    if (!free) return;
    setTires((prev) => {
      const occupant = prev.find((t) => t.posicion === targetPos);
      const cleaned = occupant ? prev.filter((t) => t.id !== occupant.id) : prev;
      if (occupant) {
        setFreeTires((fp) =>
          fp.find((t) => t.id === occupant.id)
            ? fp
            : [...fp.filter((t) => t.id !== freeTireId), { ...occupant, posicion: 0 }]
        );
      } else {
        setFreeTires((fp) => fp.filter((t) => t.id !== freeTireId));
      }
      // Re-sort by position so a freed tire that gets re-mounted ends up
      // in the right slot of the rendered list — previously it was just
      // appended to the end, which is what produced the "12, 13, 14, 11"
      // ordering the user reported when they rotated P11 out and back in.
      return [...cleaned, { ...free, posicion: targetPos }].sort((a, b) => a.posicion - b.posicion);
    });
    // Make sure tireUpdates has an entry for the re-introduced tire.
    setTireUpdates((prev) =>
      prev[freeTireId]
        ? prev
        : { ...prev, [freeTireId]: { profundidadInt: "", profundidadCen: "", profundidadExt: "", presionPsi: "", image: null } }
    );
    setFreeActionTireId(null);
  }

  // Step 1 of the bucket-assignment flow: stash the destination and pop
  // the desmount-data prompt. The actual unassign/move call runs in
  // commitFreeTireToBucket once the technician submits (or skips) the
  // modal. We pre-fill the vehicle km from whatever they entered for the
  // inspection's "nuevo kilometraje" — most desmounts happen at the same
  // odometer reading as the inspection.
  function requestBucketAssignment(freeTireId: string, bucketId: string | null) {
    setPendingBucket({ tireId: freeTireId, bucketId });
    setDesmountVehicleKm(String(newKilometraje || vehicle?.kilometrajeActual || ""));
    setDesmountTireKm("");
    setFreeActionTireId(null);
  }

  // Step 2 of the bucket-assignment flow: persist the desmount data
  // (or flag it as pending), then perform the unassign + bucket move.
  // Skipping the data calls the same endpoint with an empty body so the
  // tire is marked desmountDataPending = true for the inventory UI.
  async function commitFreeTireToBucket(captureData: boolean) {
    if (!pendingBucket) return;
    const { tireId, bucketId } = pendingBucket;
    const cId = vehicle?.companyId;
    if (!cId) {
      setError(tr("No se pudo determinar la empresa del vehículo", "Couldn’t determine the vehicle’s company."));
      return;
    }
    setDesmountSaving(true);
    try {
      const body: { vehicleKmAtDesmount?: number; tireKm?: number } = {};
      if (captureData) {
        const v = Number(desmountVehicleKm);
        const t = Number(desmountTireKm);
        if (isFinite(v) && v > 0) body.vehicleKmAtDesmount = v;
        if (isFinite(t) && t > 0) body.tireKm = t;
      }
      await fetch(`${API_BASE}/tires/${tireId}/desmount-data`, {
        method:  "POST",
        headers: authHeaders(),
        body:    JSON.stringify(body),
      });
      await fetch(`${API_BASE}/tires/unassign-vehicle`, {
        method:  "POST",
        headers: authHeaders(),
        body:    JSON.stringify({ tireIds: [tireId] }),
      });
      await fetch(`${API_BASE}/inventory-buckets/move`, {
        method:  "POST",
        headers: authHeaders(),
        body:    JSON.stringify({ tireId, bucketId, companyId: cId }),
      });
      setFreeTires((fp) => fp.filter((t) => t.id !== tireId));
      // Drop any pending inspection update for it — it's gone from this
      // vehicle now and shouldn't block submit.
      setTireUpdates((prev) => {
        const next = { ...prev };
        delete next[tireId];
        return next;
      });
      try {
        const bRes = await fetch(`${API_BASE}/inventory-buckets?companyId=${cId}`, { headers: authHeaders() });
        if (bRes.ok) setBucketData(await bRes.json());
      } catch { /* ignore */ }
    } catch {
      setError(tr("No se pudo mover la llanta al grupo seleccionado", "Couldn’t move this tire to the selected group."));
    } finally {
      setDesmountSaving(false);
      setPendingBucket(null);
      setDesmountVehicleKm("");
      setDesmountTireKm("");
    }
  }

  async function handleUpdateStructure(cfg: string) {
    if (!vehicle) return;
    setSavingStructure(true);
    try {
      const res = await fetch(`${API_BASE}/vehicles/${vehicle.id}`, {
        method: "PATCH",
        headers: authHeaders(),
        body: JSON.stringify({ configuracion: cfg || null }),
      });
      if (!res.ok) throw new Error(tr("No se pudo actualizar la estructura", "Couldn’t update the layout."));
      const updated = await res.json();
      setVehicle((v) => v ? { ...v, configuracion: updated.configuracion ?? cfg } : v);
      setShowStructureModal(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : tr("Error al actualizar estructura", "Couldn’t update the layout."));
    } finally {
      setSavingStructure(false);
    }
  }

  // ===========================================================================
  // Search
  // ===========================================================================

  async function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setSuccess("");
    setVehicle(null);
    setUnionVehicle(null);
    setTires([]);
    setUnionTires([]);
    setTireUpdates({});

    const placa = placaInput.trim().toUpperCase();
    if (!placa) { setError(tr("Por favor ingrese la placa del vehículo", "Enter the vehicle plate.")); return; }

    setLoading(true);
    try {
      const vRes = await fetch(
        `${API_BASE}/vehicles/by-placa?placa=${encodeURIComponent(placa)}`,
        { headers: authHeaders() }
      );
      if (!vRes.ok) throw new Error(tr("Vehículo no encontrado", "Vehicle not found."));
      const vData: Vehicle = await vRes.json();
      setVehicle(vData);
      setNewKilometraje(vData.kilometrajeActual);

      const tRes = await fetch(`${API_BASE}/tires/vehicle?vehicleId=${vData.id}`, {
        headers: authHeaders(),
      });
      if (!tRes.ok) throw new Error(tr("Error al obtener las llantas", "Couldn’t load tires."));
      const tData: Tire[] = await tRes.json();
      tData.sort((a, b) => a.posicion - b.posicion);
      setTires(tData);

      // Snapshot original positions so we can persist any rotations on submit.
      const orig: Record<string, number> = {};
      tData.forEach((t) => { orig[t.id] = t.posicion; });
      originalPositions.current = orig;
      setFreeTires([]);

      // Load inventory buckets for the vehicle's company so the free-tire
      // pool can offer them as a destination.
      if (vData.companyId) {
        try {
          const bRes = await fetch(`${API_BASE}/inventory-buckets?companyId=${vData.companyId}`, { headers: authHeaders() });
          if (bRes.ok) setBucketData(await bRes.json());
        } catch { /* ignore */ }
      }

      const unionPlacas: string[] = Array.isArray(vData.union) ? vData.union : [];
      let uVehicle: Vehicle | null = null;
      let uTires:   Tire[]         = [];

      if (unionPlacas.length > 0) {
        try {
          const uRes = await fetch(
            `${API_BASE}/vehicles/by-placa?placa=${encodeURIComponent(unionPlacas[0])}`,
            { headers: authHeaders() }
          );
          if (uRes.ok) {
            uVehicle = await uRes.json();
            setUnionVehicle(uVehicle);
            const utRes = await fetch(`${API_BASE}/tires/vehicle?vehicleId=${uVehicle!.id}`, {
              headers: authHeaders(),
            });
            if (utRes.ok) {
              uTires = await utRes.json();
              uTires.sort((a, b) => a.posicion - b.posicion);
              setUnionTires(uTires);
            }
          }
        } catch { /* non-fatal */ }
      }

      const allTires = [...tData, ...uTires];
      const init: Record<string, TireUpdate> = {};
      allTires.forEach((t) => {
        init[t.id] = {
          profundidadInt: "",
          profundidadCen: "",
          profundidadExt: "",
          presionPsi:     "",
          image:          null,
        };
      });
      setTireUpdates(init);
      // Auto-select the first tire for diagram mode
      const firstTire = [...tData, ...uTires].find((t) => t.posicion > 0) ?? tData[0] ?? uTires[0];
      if (firstTire) setSelectedTireId(firstTire.id);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : tr("Error inesperado", "Something went wrong. Try again."));
    } finally {
      setLoading(false);
    }
  }

  // ===========================================================================
  // Update handler
  // ===========================================================================

  function handleInputChange(
    id:    string,
    field: keyof TireUpdate,
    value: number | "" | File | null
  ) {
    setTireUpdates((prev) => ({ ...prev, [id]: { ...prev[id], [field]: value } }));
  }

  // Optimistic per-tire save — fires as soon as the modal's "Guardar
  // inspección" button is clicked so the user isn't stuck at the end
  // waiting for a batch submit. Subsequent re-saves for the same tire
  // use the edit endpoint, which diffs old vs new photos on S3.
  async function submitSingleInspection(tireId: string, draft: InspectionDraft) {
    setTireUpdates((prev) => ({
      ...prev,
      [tireId]: {
        ...(prev[tireId] ?? {}),
        profundidadInt: Number(draft.profundidadInt),
        profundidadCen: Number(draft.profundidadCen),
        profundidadExt: Number(draft.profundidadExt),
        presionPsi:     draft.presionPsi === "" ? 0 : Number(draft.presionPsi),
        imageUrls:      draft.imageUrls.slice(0, 3),
        image:          null,
      } as TireUpdate,
    }));
    setInspectedIds((prev) => {
      const next = new Set(prev);
      next.add(tireId);
      return next;
    });
  }

  // ===========================================================================
  // Submit inspections
  // ===========================================================================

  async function handleSubmitInspections(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setSuccess("");

    const allTires = [...tires, ...unionTires];
    const emptyUpdate = { profundidadInt: "", profundidadCen: "", profundidadExt: "", presionPsi: "", image: null };
    const safeUpdate = (id: string) => tireUpdates[id] ?? emptyUpdate;
    // A tire is "inspeccionable" only when ALL three depth fields are filled.
    // Tires with partial fills are treated as not-inspecting-this-one and
    // are simply skipped on submit. Tires with no fills are also skipped.
    const isFull = (u: TireUpdate) =>
      u.profundidadInt !== "" && u.profundidadCen !== "" && u.profundidadExt !== "";
    const isPartial = (u: TireUpdate) =>
      !isFull(u) && (u.profundidadInt !== "" || u.profundidadCen !== "" || u.profundidadExt !== "");

    const partial = allTires.filter((t) => isPartial(safeUpdate(t.id)));
    if (partial.length > 0) {
      setError(tr(`Completa las 3 profundidades en P${partial[0].posicion} o déjalas todas vacías para no inspeccionarla`, `Enter all three tread readings for P${partial[0].posicion}, or leave them all empty to skip this tire.`));
      return;
    }

    const inspectionTires = allTires.filter(
      (t) => isFull(safeUpdate(t.id)),
    );

    // Detect whether the technician made a position change. Used together
    // with the inspection count to decide if there's anything to save.
    let positionsChanged = false;
    if (vehicle) {
      for (const t of tires) {
        if (originalPositions.current[t.id] !== t.posicion) { positionsChanged = true; break; }
      }
      if (!positionsChanged) {
        for (const id of Object.keys(originalPositions.current)) {
          if (freeTires.find((t) => t.id === id)) { positionsChanged = true; break; }
        }
      }
    }

    // Anything happened? The submit is valid when there's at least one
    // pending inspection to PATCH, at least one tire already saved via
    // the modal optimistic path (inspectedIds), or a position rotation.
    // Previously this only checked inspectionTires + positionsChanged,
    // which falsely tripped after a user inspected every tire through
    // the modal — the optimistic PATCH had already cleared each one
    // out of inspectionTires by the time they hit Guardar.
    if (inspectionTires.length === 0 && inspectedIds.size === 0 && !positionsChanged) {
      setError(tr("Ingresa al menos una inspección o haz un cambio de posición", "Enter an inspection or change a tire position first."));
      return;
    }

    const zeroCount = inspectionTires.reduce((n, t) => {
      const u = safeUpdate(t.id);
      return (
        n +
        (Number(u.profundidadInt) === 0 ? 1 : 0) +
        (Number(u.profundidadCen) === 0 ? 1 : 0) +
        (Number(u.profundidadExt) === 0 ? 1 : 0)
      );
    }, 0);
    if (
      zeroCount > 0 &&
      !window.confirm(tr(`${zeroCount} campo(s) tienen valor 0. ¿Desea continuar?`, `${zeroCount} field(s) contain zero. Continue?`))
    )
      return;

    // Depth-increase guard — tires wear down, so any new reading above
    // the previous inspection's value is almost always a typo or a
    // wrong-tire measurement. Flag every offending position and let the
    // technician confirm before we let the bad data skew CPK/projected
    // km downstream.
    const depthAnomalies: string[] = [];
    for (const t of inspectionTires) {
      const last = (t.inspecciones ?? [])[0];
      if (!last) continue;
      const u = safeUpdate(t.id);
      const issues: string[] = [];
      if (Number(u.profundidadInt) > last.profundidadInt) issues.push(`Int ${u.profundidadInt}>${last.profundidadInt}`);
      if (Number(u.profundidadCen) > last.profundidadCen) issues.push(`Cen ${u.profundidadCen}>${last.profundidadCen}`);
      if (Number(u.profundidadExt) > last.profundidadExt) issues.push(`Ext ${u.profundidadExt}>${last.profundidadExt}`);
      if (issues.length > 0) depthAnomalies.push(`P${t.posicion}: ${issues.join(", ")}`);
    }
    if (
      depthAnomalies.length > 0 &&
      !window.confirm(
        `La profundidad ingresada es mayor que la última registrada en ${depthAnomalies.length} llanta(s):\n\n${depthAnomalies.join("\n")}\n\nLas llantas se desgastan con el uso, verifique los valores. ¿Desea continuar?`,
      )
    )
      return;

    // Km-decrease guard — a kilometraje lower than the last reading
    // means we can't compute a real kmDelta for this inspection;
    // projections will fall back to an estimate. Warn so a typo gets
    // caught before the estimate cascades into the analytics.
    if (
      vehicle &&
      Number(newKilometraje) < vehicle.kilometrajeActual &&
      !window.confirm(
        `El kilometraje ingresado (${Number(newKilometraje).toLocaleString()} km) es menor al último registrado (${vehicle.kilometrajeActual.toLocaleString()} km). Al ser menor, los kilómetros recorridos se estimarán. ¿Desea continuar?`,
      )
    )
      return;

    setSubmitting(true);
    try {
      const kmDiff = vehicle ? Number(newKilometraje) - vehicle.kilometrajeActual : 0;

      // Persist any position rotations the technician made before recording
      // the inspections themselves. We only call the endpoint if something
      // actually changed compared to the snapshot taken on load.
      if (vehicle) {
        const updates: Record<string, string> = {};
        let changed = false;
        for (const t of tires) {
          if (t.posicion > 0) updates[String(t.posicion)] = t.id;
          if (originalPositions.current[t.id] !== t.posicion) changed = true;
        }
        // Tires that started on the vehicle but were freed and not placed
        // back also count as a change.
        for (const id of Object.keys(originalPositions.current)) {
          if (!tires.find((t) => t.id === id) && !freeTires.find((t) => t.id === id)) continue;
          if (freeTires.find((t) => t.id === id)) changed = true;
        }
        if (changed) {
          const res = await fetch(`${API_BASE}/tires/update-positions`, {
            method: "POST",
            headers: authHeaders(),
            body: JSON.stringify({ placa: vehicle.placa.toLowerCase(), updates }),
          });
          if (!res.ok) {
            const body = await res.json().catch(() => ({}));
            throw new Error(body.message ?? tr("Error al actualizar las posiciones", "Couldn’t update tire positions."));
          }
          // Update snapshot so subsequent submits don't re-send the same diff.
          const newOrig: Record<string, number> = {};
          tires.forEach((t) => { newOrig[t.id] = t.posicion; });
          originalPositions.current = newOrig;
        }
      }

      // Build payloads in parallel — image base64 encoding for N tires
      // serially in the old loop blocked the whole submit on slow phones,
      // and the per-tire PATCH was serial too (≈ N × network latency).
      // Both phases now fan out, then we await the lot.
      const inspectorNombre = inspectorName.trim();
      const inspectorIdMatch = !!(user?.id && inspectorNombre === (user.name ?? "").trim());
      const batchTodayStr = new Date().toISOString().split("T")[0];
      const payloads = await Promise.all(inspectionTires.map(async (tire) => {
        const upd      = safeUpdate(tire.id);
        const imageUrl = upd.image ? await convertFileToBase64(upd.image) : "";
        const payload: Record<string, unknown> = {
          profundidadInt: Number(upd.profundidadInt),
          profundidadCen: Number(upd.profundidadCen),
          profundidadExt: Number(upd.profundidadExt),
          newKilometraje: Number(newKilometraje),
          kmDelta:        kmDiff,
          imageUrl,
        };
        if (inspectionDate !== batchTodayStr) payload.fecha = inspectionDate;
        if (upd.presionPsi !== "" && upd.presionPsi !== 0) {
          payload.presionPsi = Number(upd.presionPsi);
        }
        if (inspectorNombre) payload.inspeccionadoPorNombre = inspectorNombre;
        if (inspectorIdMatch) payload.inspeccionadoPorId = user!.id;
        return { tire, payload };
      }));

      // Fan-out all PATCHes in parallel. Promise.all rejects on the first
      // failure (matching the prior sequential semantics — first error
      // surfaces, the rest still complete server-side).
      await Promise.all(payloads.map(async ({ tire, payload }) => {
        const res = await fetch(`${API_BASE}/tires/${tire.id}/inspection`, {
          method:  "PATCH",
          headers: authHeaders(),
          body:    JSON.stringify(payload),
        });
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          throw new Error(body.message ?? tr(`Error al actualizar llanta ${tire.placa}`, `Couldn’t update tire ${tire.placa}.`));
        }
      }));

      // Build PDF data
      const iData: InspectionData = {
        vehicle:       vehicle!,
        unionVehicle:  unionVehicle ?? undefined,
        inspectorName: inspectorName.trim() || undefined,
        // PDF only includes the tires that were actually inspected.
        tires: inspectionTires.map((tire) => {
          const upd      = safeUpdate(tire.id);
          const pInt     = Number(upd.profundidadInt);
          const pCen     = Number(upd.profundidadCen);
          const pExt     = Number(upd.profundidadExt);
          const avgDepth = (pInt + pCen + pExt) / 3;
          const minDepth = Math.min(pInt, pCen, pExt);
          const cpkData  = calculateCpk(tire, minDepth, kmDiff);
          return {
            ...tire,
            updates: {
              profundidadInt: pInt,
              profundidadCen: pCen,
              profundidadExt: pExt,
              presionPsi:     upd.presionPsi !== "" ? Number(upd.presionPsi) : undefined,
              image:          upd.image,
            },
            avgDepth,
            minDepth,
            ...cpkData,
          };
        }),
        date:   new Date().toISOString().split("T")[0],
        kmDiff,
      };

      setInspectionData(iData);
      setShowExport(true);
      setSuccess(tr("Inspecciones actualizadas exitosamente", "Inspections saved."));

      const reset: Record<string, TireUpdate> = {};
      allTires.forEach((t) => {
        reset[t.id] = {
          profundidadInt: "",
          profundidadCen: "",
          profundidadExt: "",
          presionPsi:     "",
          image:          null,
        };
      });
      setTireUpdates(reset);
      if (vehicle) setNewKilometraje(vehicle.kilometrajeActual);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : tr("Error inesperado", "Something went wrong. Try again."));
    } finally {
      setSubmitting(false);
    }
  }

  // ===========================================================================
  // PDF generation
  // ===========================================================================

  async function generatePDF() {
    if (!inspectionData || !vehicle) return;
    setPdfLoading(true);
    try {
      // Lazy-load jsPDF only when the user actually requests a PDF. The
      // first click pays the ~150 kB download once; subsequent clicks
      // reuse the cached module.
      const { default: jsPDF } = await import("jspdf");
      const doc  = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
      const navy = [10,  24,  58]  as [number, number, number];
      const blue = [30,  118, 182] as [number, number, number];
      const mid  = [23,  61,  104] as [number, number, number];
      const gray = [80,  80,  80]  as [number, number, number];

      const totalPages = Math.max(2, Math.ceil(inspectionData.tires.length / 4) + 1);
      let page         = 1;

      function addHeader() {
        doc.setFillColor(...navy);
        doc.rect(0, 0, 210, 22, "F");
        doc.setFillColor(...blue);
        doc.roundedRect(12, 4, 36, 14, 2, 2, "F");
        doc.setTextColor(255, 255, 255);
        doc.setFontSize(11);
        doc.setFont("helvetica", "bold");
        doc.text("TirePro", 30, 13, { align: "center" });
        doc.setFontSize(14);
        doc.text("Reporte de Inspección", 130, 13, { align: "center" });

        doc.setFillColor(240, 245, 255);
        doc.rect(0, 280, 210, 17, "F");
        doc.setTextColor(...gray);
        doc.setFontSize(9);
        doc.setFont("helvetica", "normal");
        doc.text(`Página ${page} de ${totalPages}`, 105, 289, { align: "center" });
        doc.text(`Fecha: ${inspectionData.date}`, 15, 289);
        return 30;
      }

      let y = addHeader();

      // Vehicle summary
      const veh = inspectionData.vehicle;
      doc.setFillColor(245, 248, 255);
      doc.roundedRect(12, y, 186, inspectionData.inspectorName ? 56 : 48, 3, 3, "F");
      doc.setFontSize(13);
      doc.setFont("helvetica", "bold");
      doc.setTextColor(...mid);
      doc.text("Vehículo Principal", 18, y + 9);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(10);
      doc.setTextColor(...gray);
      doc.text(`Placa: ${veh.placa.toUpperCase()}`,                                           18,  y + 18);
      doc.text(`Tipo: ${veh.tipovhc}`,                                                         18,  y + 26);
      doc.text(`Km anterior: ${veh.kilometrajeActual} km`,                                     18,  y + 34);
      doc.text(`Km actual: ${veh.kilometrajeActual + inspectionData.kmDiff} km`,               18,  y + 42);
      doc.text(`Distancia: +${inspectionData.kmDiff} km`,                                      110, y + 18);
      doc.text(`Llantas: ${tireCount(veh)}`,                                                   110, y + 26);
      if (inspectionData.inspectorName) {
        doc.text(`Inspector: ${inspectionData.inspectorName}`,                                 110, y + 34);
      }
      y += inspectionData.inspectorName ? 62 : 54;

      if (inspectionData.unionVehicle) {
        const uv = inspectionData.unionVehicle;
        doc.setFillColor(235, 245, 255);
        doc.roundedRect(12, y, 186, 40, 3, 3, "F");
        doc.setFont("helvetica", "bold");
        doc.setTextColor(...blue);
        doc.text("Vehículo en Unión", 18, y + 9);
        doc.setFont("helvetica", "normal");
        doc.setTextColor(...gray);
        doc.text(`Placa: ${uv.placa.toUpperCase()}`, 18,  y + 18);
        doc.text(`Tipo: ${uv.tipovhc}`,              18,  y + 26);
        doc.text(`Llantas: ${tireCount(uv)}`,        110, y + 18);
        y += 46;
      }

      doc.setFont("helvetica", "bold");
      doc.setFontSize(12);
      doc.setTextColor(...navy);
      doc.text("Inspección de Neumáticos", 15, y);
      y += 8;

      for (const tire of inspectionData.tires) {
        const hasPressure = tire.updates.presionPsi !== undefined;
        const boxH        = hasPressure ? 62 : 54;

        if (y + boxH > 272) {
          doc.addPage();
          page++;
          y = addHeader();
        }

        const isUnion = !!inspectionData.unionVehicle && tire.vehicleId === inspectionData.unionVehicle.id;
        const bg: [number, number, number] = isUnion ? [235, 245, 255] : [245, 248, 255];
        doc.setFillColor(...bg);
        doc.roundedRect(12, y, 186, boxH, 3, 3, "F");

        doc.setFillColor(...(isUnion ? blue : navy));
        doc.roundedRect(12, y, 44, 10, 2, 2, "F");
        doc.setTextColor(255, 255, 255);
        doc.setFontSize(9);
        doc.setFont("helvetica", "bold");
        doc.text(`POSICIÓN ${tire.posicion}`, 34, y + 7, { align: "center" });

        y += 14;
        doc.setTextColor(...navy);
        doc.setFontSize(11);
        doc.setFont("helvetica", "bold");
        doc.text(`${tire.marca}  —  ${tire.placa.toUpperCase()}`, 18, y);

        y += 8;
        doc.setTextColor(...gray);
        doc.setFontSize(9);
        doc.setFont("helvetica", "normal");
        doc.text(`Int: ${tire.updates.profundidadInt} mm`, 18,  y);
        doc.text(`Cen: ${tire.updates.profundidadCen} mm`, 58,  y);
        doc.text(`Ext: ${tire.updates.profundidadExt} mm`, 98,  y);
        doc.text(`Prom: ${tire.avgDepth.toFixed(2)} mm`,   138, y);

        y += 8;
        doc.text(`CPK: ${tire.cpk}`,           18,  y);
        doc.text(`CPK Proy.: ${tire.cpkProyectado}`, 58,  y);
        if (tire.projectedKm > 0) doc.text(tr(`Km totales proyectados: ${tire.projectedKm.toLocaleString()}`, `Projected total km: ${tire.projectedKm.toLocaleString("en-US")}`), 110, y);

        if (hasPressure) {
          y += 8;
          doc.setTextColor(...blue);
          doc.text(`Presión medida: ${tire.updates.presionPsi} PSI`, 18, y);
          doc.setTextColor(...gray);
        }

        if (tire.updates.image) {
          try {
            const imgData = await convertFileToBase64(tire.updates.image);
            y += 6;
            doc.addImage(imgData, "JPEG", 130, y, 60, 30);
          } catch { /* skip */ }
        }

        y += 20;
      }

      const filename = inspectionData.unionVehicle
        ? `inspeccion_${veh.placa}_${inspectionData.unionVehicle.placa}_${inspectionData.date}.pdf`
        : `inspeccion_${veh.placa}_${inspectionData.date}.pdf`;
      doc.save(filename);
    } catch (err) {
      console.error(err);
      setError(tr("Error al generar el PDF", "Couldn’t generate the PDF."));
    } finally {
      setPdfLoading(false);
    }
  }

  // ===========================================================================
  // JSX
  // ===========================================================================

  const allTires   = [...tires, ...unionTires];
  const hasVehicle = !!vehicle;
  const hasTires   = allTires.length > 0;
  const kmDiff     = vehicle ? Number(newKilometraje) - vehicle.kilometrajeActual : 0;

  return (
    <div style={{ background: "#ffffff" }}>
      <div className="max-w-3xl mx-auto space-y-4">

        {/* -- Mode toggle --------------------------------------------------- */}
        <div className="flex items-center gap-2">
          {(["normal", "fast"] as const).map((m) => {
            const isFast = m === "fast";
            const isActive = mode === m;
            return (
              <button
                key={m}
                onClick={() => setMode(m)}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-semibold transition-all"
                style={{
                  background: isActive
                    ? isFast ? `linear-gradient(135deg, ${AGENTS.campa.color}, #c2410c)` : "linear-gradient(135deg, #0A183A, #173D68)"
                    : "white",
                  color: isActive ? "#fff" : "#173D68",
                  border: isActive
                    ? isFast ? `1px solid ${AGENTS.campa.color}` : "1px solid #0A183A"
                    : "1px solid rgba(52,140,203,0.2)",
                }}
              >
                {isFast && <Zap className="w-3.5 h-3.5" />}
                {isFast ? tr("Modo Rápido", "Quick mode") : tr("Normal", "Standard")}
              </button>
            );
          })}
          {mode === "fast" && (
            <span className="text-[10px] font-bold ml-1" style={{ color: AGENTS.campa.color }}>
              {AGENTS.campa.role} {tr("&middot; Crea vehiculos y llantas sobre la marcha", "· Add vehicles and tires on the fly")}
            </span>
          )}
        </div>

        {mode === "fast" ? (
          <FastMode language={language ?? "es"} />
        ) : (
        <>

        {error   && <Toast type="error"   message={error}   onDismiss={() => setError("")}   />}
        {success && <Toast type="success" message={success} onDismiss={() => setSuccess("")} />}

        {/* -- Search ---------------------------------------------------------- */}
        <Card>
          <CardHeader icon={Search} title={tr("Buscar Vehículo", "Find a vehicle")} subtitle="Ingrese la placa para cargar sus neumáticos" />
          <form onSubmit={handleSearch} className="flex gap-3">
            <input
              type="text"
              value={placaInput}
              onChange={(e) => setPlacaInput(e.target.value.toUpperCase())}
              placeholder={tr("Ej: ABC123", "e.g. ABC123")}
              className={`${inputCls} flex-1`}
              style={{ textTransform: "uppercase" }}
            />
            <button
              type="submit"
              disabled={loading}
              className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold text-white transition-all hover:opacity-90 active:scale-95 disabled:opacity-50 flex-shrink-0"
              style={{ background: "linear-gradient(135deg, #1E76B6, #173D68)" }}
            >
              {loading ? (
                <><Loader2 className="w-4 h-4 animate-spin" /> {tr("Buscando…", "Searching…")}</>
              ) : (
                <><Search className="w-4 h-4" /> {tr("Buscar", "Search")}</>
              )}
            </button>
          </form>
        </Card>

        {/* -- Vehicle info ---------------------------------------------------- */}
        {hasVehicle && (
          <Card>
            <CardHeader
              icon={FileText}
              title={tr("Información del Vehículo", "Vehicle information")}
              subtitle="Datos cargados del sistema"
            />

            <div className="space-y-3">
              <VehicleBanner vehicle={vehicle!} tireCountNum={tireCount(vehicle!)} />
              {unionVehicle && (
                <VehicleBanner vehicle={unionVehicle} isUnion tireCountNum={tireCount(unionVehicle)} />
              )}
            </div>

            {/* Kilometraje */}
            <div className="mt-5">
              <SectionDivider label={tr("Actualizar Kilometraje", "Update odometer")} />
              <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-[#173D68] uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
                    <Milestone className="w-3.5 h-3.5 text-[#1E76B6]" />
                    {tr("Nuevo Kilometraje", "New odometer reading")}
                  </label>
                  <input
                    type="number"
                    value={newKilometraje}
                    onChange={(e) => setNewKilometraje(Number(e.target.value))}
                    min={vehicle?.kilometrajeActual}
                    className={inputCls}
                  />
                </div>
                <div
                  className="flex flex-col items-center justify-center rounded-2xl py-3 px-4"
                  style={{
                    background: kmDiff > 0 ? "rgba(30,118,182,0.08)" : "rgba(10,24,58,0.04)",
                    border:     "1px solid rgba(52,140,203,0.2)",
                  }}
                >
                  <span className="text-[10px] font-bold text-[#348CCB] uppercase tracking-wider">
                    {tr("Diferencia", "Distance since last reading")}
                  </span>
                  <span
                    className="text-2xl font-black mt-0.5"
                    style={{ color: kmDiff > 0 ? "#1E76B6" : "#0A183A" }}
                  >
                    +{kmDiff.toLocaleString()}
                  </span>
                  <span className="text-xs text-[#348CCB]">km</span>
                </div>
              </div>
            </div>

            {/* -- Inspector name — NEW ---------------------------------------- */}
            <div className="mt-5">
              <SectionDivider label={tr("Inspector (opcional)", "Inspector (optional)")} />
              <div className="mt-4">
                <label className="block text-xs font-bold text-[#173D68] uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5 text-[#1E76B6]" />
                  {tr("Nombre del inspector", "Inspector name")}
                </label>
                <input
                  type="text"
                  value={inspectorName}
                  onChange={(e) => setInspectorName(e.target.value)}
                  placeholder={tr("Nombre del inspector", "Inspector name")}
                  className={inputCls}
                />
                <p className="text-[10px] text-[#93b8d4] mt-1.5">
                  {tr("Se registrará en todas las inspecciones de esta sesión.", "Applied to all inspections in this session.")}
                </p>
              </div>
            </div>

            {/* -- Inspection date -------------------------------------------- */}
            <div className="mt-5">
              <SectionDivider label={tr("Fecha de inspección", "Inspection date")} />
              <div className="mt-4">
                <InspectionDatePicker value={inspectionDate} onChange={setInspectionDate} />
              </div>
            </div>
          </Card>
        )}

        {/* -- Tire forms ------------------------------------------------------ */}
        {hasTires && (
          <form onSubmit={handleSubmitInspections} className="space-y-4">

            {tires.length > 0 && (
              <Card>
                <CardHeader
                  icon={Truck}
                  title={tr("Neumáticos — Vehículo Principal", "Tires — primary vehicle")}
                  subtitle={`${vehicle!.placa.toUpperCase()} · ${tires.length} llantas`}
                />

                {/* Llantas libres pool — tires displaced by rotations.
                   Click one to choose a destination (position or bucket). */}
                {freeTires.length > 0 && (
                  <div
                    className="rounded-xl p-3 mb-3"
                    style={{ background: "rgba(247,167,52,0.08)", border: "1px dashed rgba(247,167,52,0.4)" }}
                  >
                    <div className="flex items-center gap-1.5 mb-2">
                      <Circle className="w-3 h-3 text-[#f59e0b]" />
                      <p className="text-[10px] font-bold text-[#92400e] uppercase tracking-wider">
                        {tr("Llantas libres (", "Unassigned tires (")}{freeTires.length})
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {freeTires.map((ft) => {
                        const vidaArr = ft.vida;
                        const vidaActual = Array.isArray(vidaArr) && vidaArr.length > 0
                          ? (typeof vidaArr[vidaArr.length - 1] === "string"
                              ? (vidaArr[vidaArr.length - 1] as string)
                              : (vidaArr[vidaArr.length - 1] as { valor: string }).valor)
                          : null;
                        return (
                          <div key={ft.id} className="relative group">
                            <button
                              type="button"
                              onClick={() => setFreeActionTireId(ft.id)}
                              className="flex flex-col items-center justify-center rounded-lg px-2.5 py-1.5 transition-all hover:scale-105"
                              style={{
                                background: "white",
                                border: "1.5px solid rgba(247,167,52,0.6)",
                                minWidth: 64,
                              }}
                            >
                              <span className="text-[9px] font-black text-[#0A183A]">{ft.marca}</span>
                              <span className="text-[8px] text-[#348CCB]">{tr("Sin pos", "Unassigned")}</span>
                            </button>
                            {/* Hover details popover */}
                            <div
                              className="pointer-events-none absolute z-30 left-1/2 -translate-x-1/2 top-full mt-1.5 w-56 rounded-xl p-2.5 opacity-0 translate-y-1 group-hover:opacity-100 group-hover:translate-y-0 transition-all duration-150"
                              style={{
                                background: "#0A183A",
                                color: "white",
                                boxShadow: "0 12px 32px rgba(10,24,58,0.35)",
                                border: "1px solid rgba(255,255,255,0.08)",
                              }}
                            >
                              <p className="text-[10px] font-black uppercase tracking-wider text-[#348CCB] mb-1.5">
                                {tr("Detalles llanta", "Tire details")}
                              </p>
                              <div className="space-y-0.5 text-[10px]">
                                <div className="flex justify-between gap-2">
                                  <span className="text-white/50">ID</span>
                                  <span className="font-mono truncate max-w-[140px]" title={ft.id}>{ft.id.slice(0, 10)}…</span>
                                </div>
                                <div className="flex justify-between gap-2">
                                  <span className="text-white/50">{tr("Marca", "Brand")}</span>
                                  <span className="font-bold truncate">{ft.marca || "—"}</span>
                                </div>
                                <div className="flex justify-between gap-2">
                                  <span className="text-white/50">{tr("Diseño", "Pattern")}</span>
                                  <span className="font-bold truncate">{ft.diseno || "—"}</span>
                                </div>
                                <div className="flex justify-between gap-2">
                                  <span className="text-white/50">{tr("Dimensión", "Size")}</span>
                                  <span className="font-bold truncate">{ft.dimension || "—"}</span>
                                </div>
                                <div className="flex justify-between gap-2">
                                  <span className="text-white/50">{tr("Eje", "Axle")}</span>
                                  <span className="font-bold truncate">{ft.eje || "—"}</span>
                                </div>
                                <div className="flex justify-between gap-2">
                                  <span className="text-white/50">{tr("Vida", "Lifecycle")}</span>
                                  <span className="font-bold truncate">{vidaActual || "—"}</span>
                                </div>
                                <div className="flex justify-between gap-2">
                                  <span className="text-white/50">{tr("Prof. inicial", "Initial tread")}</span>
                                  <span className="font-bold">{ft.profundidadInicial ?? "—"} mm</span>
                                </div>
                                <div className="flex justify-between gap-2">
                                  <span className="text-white/50">{tr("Km recorridos", "Distance traveled (km)")}</span>
                                  <span className="font-bold">{ft.kilometrosRecorridos?.toLocaleString() ?? "—"}</span>
                                </div>
                                {typeof ft.diasAcumulados === "number" && (
                                  <div className="flex justify-between gap-2">
                                    <span className="text-white/50">{tr("Días", "Days")}</span>
                                    <span className="font-bold">{ft.diasAcumulados}</span>
                                  </div>
                                )}
                              </div>
                              <p className="text-[9px] text-white/50 mt-1.5 pt-1.5 border-t border-white/10">
                                {tr("Click para asignar posición o inventario", "Click to assign a position or move to inventory")}
                              </p>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                    <p className="text-[9px] text-[#92400e]/70 mt-2">
                      {tr("Haz clic en una llanta libre para asignarla a una posición o moverla a inventario.", "Select an unassigned tire to position it or move it to inventory.")}
                    </p>
                  </div>
                )}

                {/* Vehicle diagram — click to select. The inspection
                    modal is opened via an explicit "Inspeccionar llanta"
                    button below so users can pick a tire without being
                    forced straight into a form. */}
                <InspectionDiagram
                  tires={tires}
                  tireUpdates={tireUpdates}
                  selectedTireId={selectedTireId}
                  onSelect={setSelectedTireId}
                  configuracion={vehicle?.configuracion}
                />

                <div className="flex justify-center mt-2">
                  <button
                    type="button"
                    onClick={() => setShowStructureModal(true)}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-semibold text-[#1E76B6] border border-[#348CCB]/40 hover:bg-[#F0F7FF] transition-colors"
                  >
                    <Truck className="w-3.5 h-3.5" />
                    {tr("Editar estructura del vehículo", "Edit vehicle layout")}
                  </button>
                </div>

                {/* Selected tire inspection form */}
                {selectedTireId && tires.find((t) => t.id === selectedTireId) && (
                  <div className="mt-4 space-y-3">
                    {/* Primary CTA — moved right under the diagram so a
                        technician who just tapped a tire sees the next
                        action without scrolling past the rotate/desmount
                        controls. Was previously at the bottom of the
                        selected-tire block, which made the "edit
                        inspection" entry point easy to miss on small
                        screens. */}
                    <button
                      type="button"
                      onClick={() => setModalTireId(selectedTireId)}
                      className="w-full flex items-center justify-center gap-2 px-5 py-4 rounded-2xl text-base font-black text-white uppercase tracking-wide transition-all hover:scale-[1.01] active:scale-[0.99]"
                      style={{
                        background: "linear-gradient(135deg,#1E76B6,#173D68)",
                        boxShadow: "0 8px 24px rgba(30,118,182,0.35)",
                        letterSpacing: "0.04em",
                      }}
                    >
                      <Gauge className="w-5 h-5" />
                      {inspectedIds.has(selectedTireId) ? tr("Editar inspección", "Edit inspection") : tr("Inspeccionar llanta", "Inspect tire")}
                    </button>
                    {inspectedIds.has(selectedTireId) && (
                      <p className="text-[11px] text-emerald-600 flex items-center gap-1.5 justify-center">
                        <CheckCircle2 className="w-3.5 h-3.5" /> {tr("Inspección guardada", "Inspection saved")}
                      </p>
                    )}

                    {/* Mover de posición */}
                    {(() => {
                      const sel = tires.find((t) => t.id === selectedTireId)!;
                      const allPositions = computeAllPositions(tires, vehicle?.configuracion);
                      const otherPositions = allPositions.filter((p) => p !== sel.posicion);
                      return (
                        <div className="rounded-xl p-3" style={{ background: "rgba(30,118,182,0.05)", border: "1px solid rgba(30,118,182,0.18)" }}>
                          <p className="text-[10px] font-bold text-[#1E76B6] uppercase tracking-wider mb-1">{tr("Mover de posición", "Move to another position")}</p>
                          <p className="text-[10px] text-[#173D68]/70 mb-2">
                            {tr("Selecciona una nueva posición o desmonta la llanta para enviarla al inventario.", "Choose a new position or remove the tire to send it to inventory.")}
                          </p>
                          <div className="flex flex-wrap gap-1.5">
                            {otherPositions.map((p) => {
                              const occupant = tireByPosition.get(p);
                              return (
                                <button
                                  key={p}
                                  type="button"
                                  onClick={() => rotateSelectedToPosition(p)}
                                  className="px-2.5 py-1 rounded-lg text-[10px] font-bold transition-all hover:opacity-80"
                                  style={{
                                    background: "white",
                                    border: "1px solid rgba(30,118,182,0.4)",
                                    color: "#1E76B6",
                                  }}
                                  title={occupant ? tr(`Actualmente: ${occupant.marca}`, `Currently: ${occupant.marca}`) : tr("Posición vacía", "Empty position")}
                                >
                                  P{p}
                                  {occupant && <span className="text-[8px] text-[#348CCB] ml-1">({occupant.marca})</span>}
                                </button>
                              );
                            })}
                            <button
                              type="button"
                              onClick={desmountSelected}
                              className="px-2.5 py-1 rounded-lg text-[10px] font-bold transition-all hover:opacity-90 flex items-center gap-1"
                              style={{
                                background: "linear-gradient(135deg,#dc2626,#b91c1c)",
                                color: "white",
                                border: "1px solid #b91c1c",
                              }}
                              title={tr("Desmontar la llanta y enviarla al inventario", "Remove tire and send to inventory")}
                            >
                              <X className="w-3 h-3" />
                              {tr("Desmontar", "Remove")}
                            </button>
                          </div>
                        </div>
                      );
                    })()}
                  </div>
                )}

                {/* Idle state: prompt the user to pick a tire so the
                    modal can open. The old inline per-tire form grid
                    was removed in favor of the click → modal UX. */}
                {!selectedTireId && (
                  <p className="text-[11px] text-[#93b8d4] text-center mt-3">
                    {tr("Haz clic en una llanta del croquis para abrir la inspección.", "Select a tire on the diagram to inspect it.")}
                  </p>
                )}
              </Card>
            )}

            {unionVehicle && unionTires.length > 0 && (
              <Card>
                <CardHeader
                  icon={Link2}
                  title="Vehículo en Unión"
                  subtitle={`${unionVehicle.placa.toUpperCase()} · ${unionTires.length} llantas · Mismo Δkm`}
                  accent
                />

                <VehicleBanner vehicle={unionVehicle} isUnion tireCountNum={unionTires.length} />

                <InspectionDiagram
                  tires={unionTires}
                  tireUpdates={tireUpdates}
                  selectedTireId={unionTires.find((t) => t.id === selectedTireId) ? selectedTireId : null}
                  onSelect={setSelectedTireId}
                  configuracion={unionVehicle.configuracion}
                />

                {/* Selected union tire — inspect button */}
                {selectedTireId && unionTires.find((t) => t.id === selectedTireId) && (
                  <div className="mt-3">
                    <button
                      type="button"
                      onClick={() => setModalTireId(selectedTireId)}
                      className="w-full flex items-center justify-center gap-2 px-5 py-3.5 rounded-2xl text-sm font-black text-white uppercase tracking-wide transition-all hover:scale-[1.01] active:scale-[0.99]"
                      style={{
                        background: "linear-gradient(135deg,#1E76B6,#173D68)",
                        boxShadow: "0 6px 20px rgba(30,118,182,0.3)",
                      }}
                    >
                      <Gauge className="w-4 h-4" />
                      {inspectedIds.has(selectedTireId) ? tr("Editar inspección", "Edit inspection") : tr("Inspeccionar llanta", "Inspect tire")}
                    </button>
                  </div>
                )}
              </Card>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full flex items-center justify-center gap-2 py-3.5 rounded-2xl text-sm font-bold text-white transition-all hover:opacity-90 active:scale-[0.99] disabled:opacity-50"
              style={{
                background: "linear-gradient(135deg, #1E76B6 0%, #173D68 100%)",
                boxShadow:  "0 4px 20px rgba(30,118,182,0.3)",
              }}
            >
              {submitting ? (
                <><Loader2 className="w-4 h-4 animate-spin" /> {tr("Guardando Inspecciones…", "Saving inspections…")}</>
              ) : (
                <><ChevronRight className="w-4 h-4" /> {tr("Guardar Inspecciones", "Save inspections")}</>
              )}
            </button>
          </form>
        )}

        {/* Empty state */}
        {hasVehicle && !hasTires && !loading && (
          <Card>
            <div className="flex flex-col items-center py-10 gap-3">
              <div className="p-5 rounded-3xl" style={{ background: "rgba(30,118,182,0.08)" }}>
                <Circle className="w-12 h-12 text-[#348CCB]/40" />
              </div>
              <p className="text-[#173D68] font-bold">{tr("Sin neumáticos registrados", "No tires registered")}</p>
              <p className="text-[#348CCB] text-sm text-center">
                {tr("Este vehículo no tiene llantas asignadas en el sistema", "No tires are assigned to this vehicle.")}
              </p>
            </div>
          </Card>
        )}

      {showExport && (
        <ExportModal
          onClose={()  => setShowExport(false)}
          onExport={generatePDF}
          loading={pdfLoading}
        />
      )}

      {showStructureModal && vehicle && (
        <EditStructureModal
          current={vehicle.configuracion}
          onClose={() => setShowStructureModal(false)}
          onSelect={handleUpdateStructure}
          saving={savingStructure}
        />
      )}

      {/* Per-tire inspection modal — primary capture path */}
      {modalTireId && (() => {
        const t = [...tires, ...unionTires].find((x) => x.id === modalTireId);
        if (!t) return null;
        const u = tireUpdates[modalTireId];
        return (
          <TireInspectionModal
            tire={{
              id:       t.id,
              placa:    t.placa,
              marca:    t.marca,
              diseno:   t.diseno,
              dimension: t.dimension,
              posicion:  t.posicion,
              eje:       t.eje,
              profundidadInicial: t.profundidadInicial,
              lastProfundidadInt: t.inspecciones?.[0]?.profundidadInt,
              lastProfundidadCen: t.inspecciones?.[0]?.profundidadCen,
              lastProfundidadExt: t.inspecciones?.[0]?.profundidadExt,
            }}
            initial={{
              profundidadInt: u?.profundidadInt !== undefined && u.profundidadInt !== "" ? String(u.profundidadInt) : "",
              profundidadCen: u?.profundidadCen !== undefined && u.profundidadCen !== "" ? String(u.profundidadCen) : "",
              profundidadExt: u?.profundidadExt !== undefined && u.profundidadExt !== "" ? String(u.profundidadExt) : "",
              presionPsi:     u?.presionPsi     !== undefined && u.presionPsi !== "" ? String(u.presionPsi) : "",
              imageUrls:      u?.imageUrls ?? [],
            }}
            onClose={() => setModalTireId(null)}
            onSave={async (draft) => { await submitSingleInspection(modalTireId, draft); }}
          />
        );
      })()}

      {/* Free-tire action picker — assign to position or to a bucket */}
      {freeActionTireId && (() => {
        const free = freeTires.find((t) => t.id === freeActionTireId);
        if (!free) return null;
        const occupiedPositions = new Set(tires.filter((t) => t.posicion > 0).map((t) => t.posicion));
        const allKnownPositions = computeAllPositions(tires, vehicle?.configuracion);
        return (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
            style={{ background: "rgba(10,24,58,0.55)" }}
            onClick={() => setFreeActionTireId(null)}
          >
            <div
              className="bg-white rounded-2xl max-w-md w-full max-h-[90vh] overflow-y-auto shadow-2xl"
              onClick={(e) => e.stopPropagation()}
              style={{ border: "1px solid rgba(52,140,203,0.2)" }}
            >
              <div className="flex items-center justify-between px-5 py-4 border-b border-[#348CCB]/15">
                <div>
                  <h3 className="text-sm font-bold text-[#0A183A]">{free.marca} {tr("— sin posición", "— unassigned")}</h3>
                  <p className="text-[11px] text-[#93b8d4] mt-0.5">{tr("Asígnale una nueva posición o muévela a inventario.", "Assign a position or move it to inventory.")}</p>
                </div>
                <button type="button" onClick={() => setFreeActionTireId(null)} className="p-1.5 rounded-lg hover:bg-[#F0F7FF] transition-colors">
                  <X className="w-4 h-4 text-[#1E76B6]" />
                </button>
              </div>

              <div className="p-5 space-y-4">
                <div>
                  <p className="text-[10px] font-bold text-[#1E76B6] uppercase tracking-wider mb-2">{tr("Posiciones", "Positions")}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {allKnownPositions.map((p) => {
                      const occupant = tireByPosition.get(p);
                      const isOcc = occupiedPositions.has(p);
                      return (
                        <button
                          key={p}
                          type="button"
                          onClick={() => assignFreeTireToPosition(free.id, p)}
                          className="px-2.5 py-1.5 rounded-lg text-[10px] font-bold transition-all hover:opacity-80"
                          style={{
                            background: isOcc ? "rgba(247,167,52,0.08)" : "white",
                            border: isOcc ? "1px solid rgba(247,167,52,0.5)" : "1px solid rgba(30,118,182,0.4)",
                            color: "#1E76B6",
                          }}
                          title={occupant ? tr(`Esta posición está ocupada por ${occupant.marca} — quedará libre`, `${occupant.marca} occupies this position and will become unassigned.`) : tr("Posición vacía", "Empty position")}
                        >
                          P{p}
                          {occupant && <span className="text-[8px] text-[#92400e] ml-1">({occupant.marca})</span>}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <p className="text-[10px] font-bold text-[#1E76B6] uppercase tracking-wider mb-2">{tr("Inventario", "Inventory")}</p>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => requestBucketAssignment(free.id, null)}
                      className="px-2.5 py-1.5 rounded-lg text-[10px] font-bold transition-all hover:opacity-80"
                      style={{ background: "white", border: "1px solid rgba(30,118,182,0.4)", color: "#1E76B6" }}
                    >
                      {tr("✅ Disponible", "Available")}
                    </button>
                    {bucketData.buckets.map((b) => (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => requestBucketAssignment(free.id, b.id)}
                        className="px-2.5 py-1.5 rounded-lg text-[10px] font-bold transition-all hover:opacity-80"
                        style={{ background: "white", border: `1px solid ${b.color || "rgba(30,118,182,0.4)"}`, color: b.color || "#1E76B6" }}
                      >
                        {b.icono ?? "📦"} {b.nombre}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Move-to-other-vehicle path. Opens a dedicated modal
                    (placa search → position pick → blocker resolution)
                    mirroring the /dashboard/inventario flow so the user
                    can transfer a tire between vehicles without leaving
                    the inspection screen. */}
                <div>
                  <p className="text-[10px] font-bold text-[#1E76B6] uppercase tracking-wider mb-2">{tr("Otro vehículo", "Another vehicle")}</p>
                  <button
                    type="button"
                    onClick={() => { setMoveTireId(free.id); setFreeActionTireId(null); }}
                    className="w-full px-3 py-2 rounded-lg text-[11px] font-bold transition-all hover:opacity-80 inline-flex items-center justify-center gap-2"
                    style={{ background: "white", border: "1px solid rgba(30,118,182,0.4)", color: "#1E76B6" }}
                  >
                    <Truck className="w-3.5 h-3.5" />
                    {tr("Asignar a otro vehículo…", "Assign to another vehicle…")}
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Move-to-other-vehicle modal — full placa search + position
          picker + blocker resolution. Refetches the inspection on done
          so the local "free pool" no longer shows the moved tire. */}
      {moveTireId && (() => {
        const free = freeTires.find((t) => t.id === moveTireId);
        if (!free || !vehicle) return null;
        return (
          <MoveFreeTireToVehicleModal
            freeTire={{ id: free.id, marca: free.marca, diseno: free.diseno ?? null, placa: free.placa }}
            sourceVehicle={{
              id:                vehicle.id,
              placa:             vehicle.placa,
              kilometrajeActual: vehicle.kilometrajeActual,
              companyId:         vehicle.companyId ?? null,
            }}
            inspectionKm={newKilometraje}
            buckets={bucketData.buckets}
            onClose={() => setMoveTireId(null)}
            onDone={() => {
              // Tire is gone from the source vehicle server-side — drop
              // it from the local free pool + any pending inspection
              // update so it doesn't block submit.
              setFreeTires((fp) => fp.filter((t) => t.id !== moveTireId));
              setTireUpdates((prev) => {
                const next = { ...prev };
                delete next[moveTireId];
                return next;
              });
              setMoveTireId(null);
            }}
          />
        );
      })()}

      {/* Desmount-data prompt — opens between picking an inventory
          destination and actually unassigning the tire. Capturing the
          vehicle km at desmount is what lets downstream projections
          (CPK, projected km) keep working. Skipping flags the tire as
          desmountDataPending so the inventory UI can chase the missing
          values later. */}
      {pendingBucket && (() => {
        const free = freeTires.find((t) => t.id === pendingBucket.tireId);
        return (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
            style={{ background: "rgba(10,24,58,0.55)" }}
          >
            <div
              className="bg-white rounded-2xl max-w-md w-full shadow-2xl"
              style={{ border: "1px solid rgba(52,140,203,0.2)" }}
            >
              <div className="px-5 py-4 border-b border-[#348CCB]/15">
                <h3 className="text-sm font-bold text-[#0A183A]">
                  {tr("Kilometraje al desmonte", "Odometer at removal")}
                  {free?.marca && <span className="text-[#93b8d4] font-normal"> — {free.marca}</span>}
                </h3>
                <p className="text-[11px] text-[#93b8d4] mt-1 leading-relaxed">
                  {tr("¿Cuántos kilómetros tenía el vehículo cuando bajaste esta llanta? Si no lo sabes, márcalo como datos faltantes — los podrás completar desde el inventario.", "Enter the vehicle’s odometer at removal. Leave it missing if unknown; you can add it in inventory later.")}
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
                    value={desmountVehicleKm}
                    onChange={(e) => setDesmountVehicleKm(e.target.value)}
                    placeholder={tr("ej. 123450", "e.g. 123450")}
                    className={inputCls}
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
                    value={desmountTireKm}
                    onChange={(e) => setDesmountTireKm(e.target.value)}
                    placeholder={tr("Sobrescribe el acumulado si lo conoces", "Override the total if you have the reading")}
                    className={inputCls}
                  />
                </div>
              </div>

              <div className="px-5 py-4 border-t border-[#348CCB]/15 flex flex-col gap-2">
                <button
                  type="button"
                  disabled={desmountSaving || Number(desmountVehicleKm) <= 0}
                  onClick={() => commitFreeTireToBucket(true)}
                  className="w-full px-4 py-2.5 rounded-xl text-sm font-bold text-white disabled:opacity-40 transition-all hover:opacity-90"
                  style={{ background: "linear-gradient(135deg,#1E76B6,#173D68)" }}
                >
                  {desmountSaving ? tr("Guardando…", "Saving…") : tr("Guardar y mover", "Save and move")}
                </button>
                <button
                  type="button"
                  disabled={desmountSaving}
                  onClick={() => {
                    if (window.confirm("Esta llanta se marcará como con datos faltantes. Podrás completarlos desde el inventario. ¿Continuar?")) {
                      commitFreeTireToBucket(false);
                    }
                  }}
                  className="w-full px-4 py-2.5 rounded-xl text-xs font-bold text-[#1E76B6] disabled:opacity-40 transition-all hover:bg-[#F0F7FF]"
                  style={{ border: "1px solid rgba(30,118,182,0.3)" }}
                >
                  {tr("Continuar sin datos", "Continue without readings")}
                </button>
                <button
                  type="button"
                  disabled={desmountSaving}
                  onClick={() => setPendingBucket(null)}
                  className="w-full px-4 py-2 text-[11px] text-[#93b8d4] hover:text-[#1E76B6] transition-colors"
                >
                  {tr("Cancelar", "Cancel")}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

        </>
        )}

      </div>
    </div>
  );
}