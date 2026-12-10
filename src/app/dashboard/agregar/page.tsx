"use client";

import { useTireProCopy } from "@/shared/useTireProLocale";

import React, { useState, useRef } from "react";
import dynamic from "next/dynamic";
import { PlusCircle, Search, FilePlus, SwitchCameraIcon, Recycle, Calendar1 } from "lucide-react";
import AnaChatFab from "../components/AnaChatFab";

const CrearLlanta = dynamic(() => import("./CrearLlanta"));
const Inspeccion = dynamic(() => import("./Inspeccion"));
const CargaMasiva = dynamic(() => import("./CargaMasiva"));
const VidaPage = dynamic(() => import("./Vida"));
const Posicion = dynamic(() => import("./Posicion"));
const EventosPage = dynamic(() => import("./Other"));

type Option = "crear" | "inspeccion" | "evento" | "cargamasiva" | "vida" | "rotacion";

const OPTIONS: { key: Option; label: string; Icon: React.ComponentType<{ className?: string }> }[] = [
  { key: "crear",       label: "Crear Llanta",   Icon: PlusCircle },
  { key: "cargamasiva", label: "Carga Masiva",    Icon: FilePlus },
  { key: "inspeccion",  label: "Inspección",      Icon: Search },
  { key: "vida",        label: "Vida",            Icon: Recycle },
  { key: "rotacion",    label: "Rotación",        Icon: SwitchCameraIcon },
  { key: "evento",      label: "Evento",          Icon: Calendar1 },
];

export default function AgregarPage() {
  const tr = useTireProCopy();
  const tabLabel: Record<Option, string> = {
    crear: "Create tire", cargamasiva: "Bulk import", inspeccion: "Inspection",
    vida: "Lifecycle", rotacion: "Rotation", evento: "Event",
  };
  const [selected, setSelected] = useState<Option>("crear");
  const contentRef = useRef<HTMLDivElement>(null);

  return (
    <div className="min-h-screen">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-6 sm:py-8" ref={contentRef}>
        {/* Header */}
        <div className="mb-6">
          <h1 className="text-xl sm:text-2xl font-bold text-[#0A183A]">{tr("Agregar Información", "Add tire data")}</h1>
          <p className="text-sm text-[#348CCB] mt-1">{tr("Seleccione una opción para comenzar", "Choose an action to get started")}</p>
        </div>

        {/* Option pills */}
        <div className="flex gap-2 overflow-x-auto pb-2 mb-6 -mx-4 px-4 sm:mx-0 sm:px-0 sm:flex-wrap scrollbar-none">
          {OPTIONS.map(({ key, label, Icon }) => (
            <button
              key={key}
              onClick={() => setSelected(key)}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold whitespace-nowrap transition-all flex-shrink-0"
              style={{
                background: selected === key ? "#0A183A" : "white",
                color: selected === key ? "#fff" : "#173D68",
                border: selected === key ? "1px solid #0A183A" : "1px solid rgba(10,24,58,0.08)",
                boxShadow: selected === key ? "0 2px 8px rgba(10,24,58,0.15)" : "0 1px 4px rgba(10,24,58,0.04)",
              }}
            >
              <Icon className="w-4 h-4" />
              {tr(label, tabLabel[key] ?? label)}
            </button>
          ))}
        </div>

        {/* Content */}
        {selected === "crear" && <CrearLlanta />}
        {selected === "cargamasiva" && <CargaMasiva language="es" />}
        {selected === "inspeccion" && <Inspeccion language="es" />}
        {selected === "vida" && <VidaPage />}
        {selected === "rotacion" && <Posicion />}
        {selected === "evento" && <EventosPage />}
      </div>

      <AnaChatFab tab={selected} tabLabel={OPTIONS.find((o) => o.key === selected)?.label ?? selected} />
    </div>
  );
}
