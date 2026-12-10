"use client";

import { useTireProLocale } from "@/shared/useTireProLocale";

import React, { useMemo, useState } from "react";
import {
  HelpCircle, ArrowDownUp, ArrowUpDown, ArrowUpAZ, Layers, ChevronDown,
} from "lucide-react";

type SortMode = "desc" | "asc" | "alpha";

const translations = {
  en: {
    title: "Tires by tread pattern",
    tooltip: "Tire distribution by tread pattern. Sort by count or name.",
    totalBands: "patterns",
    sortDesc: "Highest",
    sortAsc: "Lowest",
    sortAlpha: "A–Z",
    showAll: "Show all",
    showLess: "Show less",
    noData: "No tread pattern data"

  },
  es: {
    title:     "Llantas por Banda",
    tooltip:   "Distribución de tus llantas por diseño de banda. Ordena por cantidad o alfabéticamente.",
    totalBands: "bandas",
    sortDesc:  "Mayor",
    sortAsc:   "Menor",
    sortAlpha: "A-Z",
    showAll:   "Ver todas",
    showLess:  "Ver menos",
    noData:    "Sin datos de banda",
  },
};

interface PorBandaProps {
  groupData: { [diseno: string]: number };
}

const INITIAL_VISIBLE = 10;

const PorBanda: React.FC<PorBandaProps> = ({ groupData }) => {
  const [sortMode, setSortMode] = useState<SortMode>("desc");
  const [expanded, setExpanded] = useState(false);
  const lang = useTireProLocale();
  const t = translations[lang];

  const sorted = useMemo(() => {
    const entries = Object.entries(groupData);
    entries.sort(([aK, aV], [bK, bV]) => {
      if (sortMode === "desc") return bV - aV;
      if (sortMode === "asc")  return aV - bV;
      return aK.localeCompare(bK);
    });
    return entries;
  }, [groupData, sortMode]);

  const total = useMemo(
    () => sorted.reduce((s, [, v]) => s + v, 0),
    [sorted],
  );
  const max = sorted.length > 0 ? sorted[0][1] : 0;

  const canCollapse = sorted.length > INITIAL_VISIBLE;
  const visible = canCollapse && !expanded
    ? sorted.slice(0, INITIAL_VISIBLE)
    : sorted;

  const sortOptions: { mode: SortMode; label: string; icon: React.ReactNode }[] = [
    { mode: "desc",  label: t.sortDesc,  icon: <ArrowDownUp size={12} /> },
    { mode: "asc",   label: t.sortAsc,   icon: <ArrowUpDown size={12} /> },
    { mode: "alpha", label: t.sortAlpha, icon: <ArrowUpAZ   size={12} /> },
  ];

  return (
    <div
      className="bg-white rounded-2xl overflow-hidden w-full transition-all duration-200"
      style={{ border: '1px solid rgba(10,24,58,0.08)', boxShadow: '0 2px 12px -4px rgba(10,24,58,0.08)' }}
    >
      {/* Header */}
      <div className="px-4 sm:px-5 py-3.5 flex items-center justify-between gap-2" style={{ borderBottom: '1px solid rgba(10,24,58,0.06)' }}>
        <div className="flex items-center gap-2 min-w-0">
          <div className="p-1.5 rounded-lg flex-shrink-0" style={{ background: "rgba(163,116,255,0.08)" }}>
            <Layers size={14} className="text-[#A374FF]" />
          </div>
          <h2 className="text-sm font-bold text-[#0A183A] truncate">{t.title}</h2>
        </div>
        <div className="group relative cursor-pointer flex-shrink-0">
          <HelpCircle className="text-[#173D68]/40 hover:text-[#173D68] transition-colors" size={18} />
          <div className="absolute z-20 top-full mt-2 right-0 bg-[#0A183A] text-white text-xs p-3 rounded-xl opacity-0 group-hover:opacity-100 transition-opacity duration-300 w-56 pointer-events-none shadow-xl"
               style={{ border: '1px solid rgba(255,255,255,0.1)' }}>
            {t.tooltip}
          </div>
        </div>
      </div>

      {/* Controls */}
      <div className="px-3 sm:px-5 py-3 flex items-center gap-1.5" style={{ borderBottom: '1px solid rgba(10,24,58,0.06)' }}>
        <div className="flex gap-1 bg-gray-50/60 rounded-xl p-1 overflow-x-auto"
             style={{ border: "1px solid rgba(10,24,58,0.06)" }}>
          {sortOptions.map(({ mode, label, icon }) => {
            const active = sortMode === mode;
            return (
              <button
                key={mode}
                onClick={() => setSortMode(mode)}
                aria-pressed={active}
                className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] sm:text-xs font-bold transition-all whitespace-nowrap"
                style={{
                  background: active ? "linear-gradient(135deg, #0A183A, #173D68)" : "transparent",
                  color: active ? "white" : "#64748b",
                }}
              >
                {icon}
                {label}
              </button>
            );
          })}
        </div>
        <div className="ml-auto text-[11px] text-gray-500 font-semibold tabular-nums flex-shrink-0">
          {sorted.length} {t.totalBands}
        </div>
      </div>

      {/* Horizontal-bar list — container-relative widths, no fixed minWidth */}
      <div className="p-3 sm:p-4">
        {sorted.length === 0 ? (
          <div className="h-32 flex items-center justify-center text-gray-400 text-xs">
            {t.noData}
          </div>
        ) : (
          <>
            <ul className="space-y-2" role="list">
              {visible.map(([label, value], idx) => {
                const pct = total > 0 ? (value / total) * 100 : 0;
                const rel = max > 0   ? (value / max)   * 100 : 0;
                return (
                  <li key={label}>
                    <div className="flex items-baseline justify-between gap-2 mb-1">
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        <span className="text-[10px] font-black text-gray-400 tabular-nums w-5 flex-shrink-0">
                          {idx + 1}
                        </span>
                        <span className="text-xs sm:text-[13px] font-semibold text-[#0A183A] truncate">
                          {label}
                        </span>
                      </div>
                      <div className="flex items-baseline gap-2 flex-shrink-0 tabular-nums">
                        <span className="text-sm font-black text-[#173D68]">
                          {value.toLocaleString(lang === "en" ? "en-US" : "es-CO")}
                        </span>
                        <span className="text-[10px] text-gray-400 w-10 text-right">
                          {pct.toFixed(1)}%
                        </span>
                      </div>
                    </div>
                    <div
                      className="h-2 rounded-full overflow-hidden"
                      style={{ background: "rgba(10,24,58,0.05)" }}
                      role="progressbar"
                      aria-valuenow={value}
                      aria-valuemin={0}
                      aria-valuemax={total}
                      aria-label={`${label}: ${value} ${lang === "en" ? "tires" : "llantas"}`}
                    >
                      <div
                        className="h-full rounded-full transition-all duration-300 ease-out"
                        style={{
                          width: `${rel}%`,
                          background:
                            "linear-gradient(90deg, #0A183A 0%, #1E76B6 60%, #348CCB 100%)",
                        }}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>

            {canCollapse && (
              <button
                onClick={() => setExpanded((v) => !v)}
                className="mt-3 w-full flex items-center justify-center gap-1.5 py-2 rounded-xl text-[11px] font-black text-[#1E76B6] transition-all hover:bg-[rgba(30,118,182,0.06)]"
                style={{ border: "1px solid rgba(30,118,182,0.2)" }}
              >
                <ChevronDown
                  size={13}
                  className={expanded ? "rotate-180 transition-transform" : "transition-transform"}
                />
                {expanded ? t.showLess : `${t.showAll} (${sorted.length - INITIAL_VISIBLE} ${lang === "en" ? "more" : "más"})`}
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
};

export default PorBanda;
