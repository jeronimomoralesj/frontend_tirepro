'use client';

import { useTireProLocale } from "@/shared/useTireProLocale";

import { useState, useRef, useEffect, useId } from 'react';
import { SlidersHorizontal, X, Search, ChevronDown, Plus, Trash2, Calendar } from 'lucide-react';
import {
  AdvancedCondition,
  FIELD_META,
  OP_LABELS,
  NumericField,
  Operator,
  newCondition,
} from '@/shared/advancedFilters';

/* -- Filter config ---------------------------------------------------------- */

export interface FilterOption {
  key: string;
  label: string;
  options: string[];
}

interface FilterFabProps {
  /** In the overview, join the page toolbar instead of covering the content. */
  placement?: "floating" | "toolbar";
  /** Named filter dropdowns (marca, eje, vida, etc.) */
  filters: FilterOption[];
  /** Current selected values — key: selected value */
  values: Record<string, string>;
  onChange: (key: string, value: string) => void;
  /** Optional search */
  search?: string;
  onSearchChange?: (v: string) => void;
  searchPlaceholder?: string;
  /** Optional advanced (numeric comparison) conditions */
  advancedConditions?: AdvancedCondition[];
  onAdvancedChange?: (next: AdvancedCondition[]) => void;
  /** Optional inspection-date filter (YYYY-MM-DD, "" = none) */
  date?: string;
  onDateChange?: (next: string) => void;
  dateLabel?: string;
  // Optional date-range filter. When `onDateRangeChange` is wired the
  // panel renders a Desde/Hasta pair instead of (or in addition to) the
  // single-date input. Either bound may be "" to mean "open-ended"; if
  // both are set the consumer should treat it as inclusive `[from, to]`.
  // Filter logic in the consumer page reduces each tire to its LATEST
  // inspection inside the range.
  dateFrom?: string;
  dateTo?: string;
  onDateRangeChange?: (from: string, to: string) => void;
  dateRangeLabel?: string;
}

const ALL = 'Todos';

export default function FilterFab({
  placement = "floating",
  filters,
  values,
  onChange,
  search,
  onSearchChange,
  searchPlaceholder = 'Buscar...',
  advancedConditions,
  onAdvancedChange,
  date,
  onDateChange,
  dateLabel = 'Fecha de inspección',
  dateFrom,
  dateTo,
  onDateRangeChange,
  dateRangeLabel = 'Rango de inspección',
}: FilterFabProps) {
  const en = useTireProLocale() === "en";
  const tr = (es: string, english: string) => en ? english : es;
  const [open, setOpen] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const advEnabled = Array.isArray(advancedConditions) && !!onAdvancedChange;
  const adv = advancedConditions ?? [];
  const dateEnabled  = !!onDateChange;
  const rangeEnabled = !!onDateRangeChange;
  const rangeActive  = !!(dateFrom || dateTo);

  const activeCount =
    Object.values(values).filter((v) => v && v !== ALL).length
    + (search?.trim() ? 1 : 0)
    + adv.length
    + (date ? 1 : 0)
    + (rangeActive ? 1 : 0);

  function updateAdv(next: AdvancedCondition[]) {
    onAdvancedChange?.(next);
  }
  function patchAdv(id: string, patch: Partial<AdvancedCondition>) {
    updateAdv(adv.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  }
  function removeAdv(id: string) {
    updateAdv(adv.filter((c) => c.id !== id));
  }
  function addAdv() {
    updateAdv([...adv, newCondition()]);
  }

  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    function handleOutside(e: MouseEvent) {
      const target = e.target as Node;
      if (panelRef.current && !panelRef.current.contains(target) && !triggerRef.current?.contains(target)) {
        setOpen(false);
      }
    }
    function handleKeyboard(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        setOpen(false);
        triggerRef.current?.focus({ preventScroll: true });
      }
    }
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleKeyboard);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleKeyboard);
    };
  }, [open]);

  function clearAll() {
    filters.forEach((f) => onChange(f.key, ALL));
    onSearchChange?.('');
    if (advEnabled) onAdvancedChange?.([]);
    if (dateEnabled) onDateChange?.('');
    if (rangeEnabled) onDateRangeChange?.('', '');
  }

  return (
    <>
      {/* FAB button */}
      <button
        type="button"
        ref={triggerRef}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen(!open)}
        className={placement === "toolbar" ? "tirepro-filter-trigger" : "fixed bottom-6 right-6 z-40 flex items-center gap-2 px-4 py-3 rounded-2xl text-sm font-bold text-white transition-all hover:scale-105 active:scale-95"}
        style={placement === "toolbar" ? undefined : {
          background: 'linear-gradient(135deg, #0A183A, #173D68)',
          boxShadow: '0 8px 32px -8px rgba(10,24,58,0.35)',
        }}
      >
        <SlidersHorizontal className="w-4 h-4" />
        {tr("Filtros", "Filters")}
        {activeCount > 0 && (
          <span
            className="ml-1 px-1.5 py-0.5 rounded-full text-[10px] font-black"
            style={{ background: 'rgba(255,255,255,0.25)' }}
          >
            {activeCount}
          </span>
        )}
      </button>

      {/* Active filter badges (shown when panel is closed and filters active) */}
      {placement === "floating" && !open && activeCount > 0 && (
        <div className="fixed bottom-20 right-6 z-40 flex flex-wrap gap-1.5 max-w-xs justify-end">
          {filters
            .filter((f) => values[f.key] && values[f.key] !== ALL)
            .map((f) => (
              <span
                key={f.key}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-bold text-white"
                style={{ background: 'rgba(30,118,182,0.9)', backdropFilter: 'blur(8px)' }}
              >
                {values[f.key]}
                <button
                  onClick={(e) => { e.stopPropagation(); onChange(f.key, ALL); }}
                  className="hover:opacity-70"
                >
                  <X className="w-2.5 h-2.5" />
                </button>
              </span>
            ))}
          {search?.trim() && (
            <span
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-bold text-white"
              style={{ background: 'rgba(30,118,182,0.9)', backdropFilter: 'blur(8px)' }}
            >
              &quot;{search}&quot;
              <button
                onClick={(e) => { e.stopPropagation(); onSearchChange?.(''); }}
                className="hover:opacity-70"
              >
                <X className="w-2.5 h-2.5" />
              </button>
            </span>
          )}
          {rangeActive && (
            <span
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-bold text-white"
              style={{ background: 'rgba(30,118,182,0.9)', backdropFilter: 'blur(8px)' }}
            >
              <Calendar className="w-2.5 h-2.5" />
              {dateFrom || '…'} → {dateTo || '…'}
              <button
                onClick={(e) => { e.stopPropagation(); onDateRangeChange?.('', ''); }}
                className="hover:opacity-70"
              >
                <X className="w-2.5 h-2.5" />
              </button>
            </span>
          )}
          {date && (
            <span
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-bold text-white"
              style={{ background: 'rgba(30,118,182,0.9)', backdropFilter: 'blur(8px)' }}
            >
              <Calendar className="w-2.5 h-2.5" />
              {date}
              <button
                onClick={(e) => { e.stopPropagation(); onDateChange?.(''); }}
                className="hover:opacity-70"
              >
                <X className="w-2.5 h-2.5" />
              </button>
            </span>
          )}
        </div>
      )}

      {/* Backdrop */}
      {open && (
        <div
          className="fixed inset-0 z-40 bg-black/20 backdrop-blur-sm"
          onClick={() => setOpen(false)}
        />
      )}

      {/* Filter panel */}
      {open && (
        <div
          ref={panelRef}
          id={panelId}
          aria-label={tr("Filtros", "Filters")}
          role="dialog"
          className={placement === "toolbar" ? "tirepro-filter-panel fixed z-50 rounded-2xl overflow-hidden flex flex-col" : "fixed bottom-6 right-6 z-50 w-[min(20rem,calc(100vw-3rem))] max-h-[70vh] rounded-2xl overflow-hidden flex flex-col"}
          style={{
            background: 'rgba(255,255,255,0.9)',
            backdropFilter: 'saturate(180%) blur(14px)',
            WebkitBackdropFilter: 'saturate(180%) blur(14px)',
            border: '1px solid rgba(10,24,58,0.08)',
            boxShadow: '0 12px 48px -12px rgba(10,24,58,0.2)',
          }}
        >
          {/* Header */}
          <div
            className="px-5 py-4 flex items-center justify-between flex-shrink-0"
            style={{ borderBottom: '1px solid rgba(10,24,58,0.06)' }}
          >
            <div className="flex items-center gap-2">
              <SlidersHorizontal className="w-4 h-4 text-[#1E76B6]" />
              <span className="text-sm font-black text-[#0A183A]">{tr("Filtros", "Filters")}</span>
              {activeCount > 0 && (
                <span
                  className="text-[10px] font-bold px-2 py-0.5 rounded-full"
                  style={{ background: 'rgba(30,118,182,0.1)', color: '#1E76B6' }}
                >
                  {activeCount} {en ? "active" : activeCount > 1 ? "activos" : "activo"}
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              {activeCount > 0 && (
                <button
                  onClick={clearAll}
                  className="text-[10px] font-semibold text-[#1E76B6] hover:opacity-70 transition-opacity"
                >
                  {tr("Limpiar", "Clear")}
                </button>
              )}
              <button
                type="button"
                ref={closeRef}
                aria-label={tr("Cerrar filtros", "Close filters")}
                onClick={() => { setOpen(false); triggerRef.current?.focus({ preventScroll: true }); }}
                className="min-h-11 min-w-11 grid place-items-center rounded-lg hover:bg-gray-100 transition-colors"
              >
                <X className="w-4 h-4 text-gray-400" />
              </button>
            </div>
          </div>

          {/* Content */}
          <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
            {/* Search */}
            {onSearchChange && (
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400" />
                <input
                  type="text"
                  value={search ?? ''}
                  onChange={(e) => onSearchChange(e.target.value)}
                  placeholder={searchPlaceholder}
                  className="w-full pl-8 pr-3 py-2 rounded-xl text-xs bg-gray-50 border border-gray-200 focus:outline-none focus:border-[#348CCB] focus:ring-1 focus:ring-[#348CCB]/30 transition-all"
                />
              </div>
            )}

            {/* Inspection date filter */}
            {dateEnabled && (
              <div>
                <label className="text-[10px] font-bold uppercase tracking-wider text-gray-400 mb-1.5 block">
                  {dateLabel}
                </label>
                <div className="relative">
                  <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400 pointer-events-none" />
                  <input
                    type="date"
                    value={date ?? ''}
                    onChange={(e) => onDateChange?.(e.target.value)}
                    className="w-full pl-8 pr-8 py-2 rounded-xl text-xs font-medium transition-all focus:outline-none focus:ring-1 focus:ring-[#348CCB]/30"
                    style={{
                      background: date ? 'rgba(30,118,182,0.06)' : '#f9fafb',
                      border: date
                        ? '1px solid rgba(30,118,182,0.3)'
                        : '1px solid #e5e7eb',
                      color: date ? '#1E76B6' : '#0A183A',
                    }}
                  />
                  {date && (
                    <button
                      onClick={() => onDateChange?.('')}
                      className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 rounded hover:bg-gray-100"
                      aria-label={tr("Limpiar fecha", "Clear date")}
                    >
                      <X className="w-3 h-3 text-gray-400" />
                    </button>
                  )}
                </div>
                {date && (
                  <p className="text-[10px] text-gray-400 mt-1">
                    {tr("Mostrando solo llantas inspeccionadas ese día con sus valores de ese día.", "Shows only tires inspected that day and their readings from that day.")}
                  </p>
                )}
              </div>
            )}

            {/* Inspection date-range filter — when both bounds are set we
                show every tire that has at least one inspection in the
                range, using its LATEST inspection within the window. A
                single bound is open-ended on the other side. */}
            {rangeEnabled && (
              <div>
                <label className="text-[10px] font-bold uppercase tracking-wider text-gray-400 mb-1.5 block">
                  {dateRangeLabel}
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <div className="relative">
                    <Calendar className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3 h-3 text-gray-400 pointer-events-none" />
                    <input
                      type="date"
                      value={dateFrom ?? ''}
                      max={dateTo || undefined}
                      onChange={(e) => onDateRangeChange?.(e.target.value, dateTo ?? '')}
                      placeholder={tr("Desde", "From")}
                      className="w-full pl-7 pr-2 py-2 rounded-xl text-[11px] font-medium transition-all focus:outline-none focus:ring-1 focus:ring-[#348CCB]/30"
                      style={{
                        background: dateFrom ? 'rgba(30,118,182,0.06)' : '#f9fafb',
                        border:     dateFrom ? '1px solid rgba(30,118,182,0.3)' : '1px solid #e5e7eb',
                        color:      dateFrom ? '#1E76B6' : '#0A183A',
                      }}
                    />
                  </div>
                  <div className="relative">
                    <Calendar className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3 h-3 text-gray-400 pointer-events-none" />
                    <input
                      type="date"
                      value={dateTo ?? ''}
                      min={dateFrom || undefined}
                      onChange={(e) => onDateRangeChange?.(dateFrom ?? '', e.target.value)}
                      placeholder={tr("Hasta", "To")}
                      className="w-full pl-7 pr-2 py-2 rounded-xl text-[11px] font-medium transition-all focus:outline-none focus:ring-1 focus:ring-[#348CCB]/30"
                      style={{
                        background: dateTo ? 'rgba(30,118,182,0.06)' : '#f9fafb',
                        border:     dateTo ? '1px solid rgba(30,118,182,0.3)' : '1px solid #e5e7eb',
                        color:      dateTo ? '#1E76B6' : '#0A183A',
                      }}
                    />
                  </div>
                </div>
                <div className="flex items-center justify-between mt-1">
                  <p className="text-[10px] text-gray-400">
                    {tr("Una inspección por llanta (la más reciente del rango).", "Shows the latest inspection per tire within the date range.")}
                  </p>
                  {rangeActive && (
                    <button
                      type="button"
                      onClick={() => onDateRangeChange?.('', '')}
                      className="text-[10px] font-semibold text-[#1E76B6] hover:opacity-70"
                    >
                      {tr("Limpiar", "Clear")}
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Filter dropdowns */}
            {filters.map((f) => {
              const current = values[f.key] || ALL;
              const isActive = current !== ALL;
              return (
                <div key={f.key}>
                  <label className="text-[10px] font-bold uppercase tracking-wider text-gray-400 mb-1.5 block">
                    {f.label}
                  </label>
                  <div className="relative">
                    <select
                      value={current}
                      onChange={(e) => onChange(f.key, e.target.value)}
                      className="w-full appearance-none px-3 py-2 pr-8 rounded-xl text-xs font-medium transition-all focus:outline-none focus:ring-1 focus:ring-[#348CCB]/30"
                      style={{
                        background: isActive ? 'rgba(30,118,182,0.06)' : '#f9fafb',
                        border: isActive
                          ? '1px solid rgba(30,118,182,0.3)'
                          : '1px solid #e5e7eb',
                        color: isActive ? '#1E76B6' : '#0A183A',
                      }}
                    >
                      {f.options.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="absolute right-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400 pointer-events-none" />
                  </div>
                </div>
              );
            })}

            {/* Advanced numeric conditions */}
            {advEnabled && (
              <div className="pt-3" style={{ borderTop: '1px solid rgba(52,140,203,0.1)' }}>
                <div className="flex items-center justify-between mb-2">
                  <label className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
                    Filtros avanzados
                    {adv.length > 0 && (
                      <span className="ml-1.5 text-[10px] px-1.5 py-0.5 rounded-full font-bold"
                            style={{ background: 'rgba(30,118,182,0.1)', color: '#1E76B6' }}>
                        {adv.length}
                      </span>
                    )}
                  </label>
                  <button
                    onClick={addAdv}
                    className="flex items-center gap-1 text-[10px] font-bold text-[#1E76B6] hover:opacity-70 transition-opacity"
                  >
                    <Plus className="w-3 h-3" />
                    Agregar
                  </button>
                </div>

                {adv.length === 0 ? (
                  <p className="text-[10px] text-gray-400 italic mb-1">
                    Ej. CPK menor que 50, Km mayor que 40 000…
                  </p>
                ) : (
                  <div className="space-y-2">
                    {adv.map((cond) => {
                      const meta = FIELD_META[cond.field];
                      return (
                        <div
                          key={cond.id}
                          className="p-2 rounded-xl"
                          style={{
                            background: 'rgba(30,118,182,0.04)',
                            border: '1px solid rgba(30,118,182,0.15)',
                          }}
                        >
                          {/* Row 1: field + operator + remove */}
                          <div className="flex items-center gap-1.5">
                            <div className="relative flex-1 min-w-0">
                              <select
                                value={cond.field}
                                onChange={(e) => patchAdv(cond.id, { field: e.target.value as NumericField })}
                                className="w-full appearance-none px-2 py-1.5 pr-7 rounded-lg text-[11px] font-semibold bg-white border border-gray-200 focus:outline-none focus:ring-1 focus:ring-[#348CCB]/30"
                                style={{ color: '#0A183A' }}
                              >
                                {(Object.keys(FIELD_META) as NumericField[]).map((f) => (
                                  <option key={f} value={f}>{FIELD_META[f].label}</option>
                                ))}
                              </select>
                              <ChevronDown className="absolute right-1.5 top-1/2 -translate-y-1/2 w-3 h-3 text-gray-400 pointer-events-none" />
                            </div>
                            <div className="relative w-24">
                              <select
                                value={cond.op}
                                onChange={(e) => patchAdv(cond.id, { op: e.target.value as Operator })}
                                className="w-full appearance-none px-2 py-1.5 pr-6 rounded-lg text-[11px] font-bold bg-white border border-gray-200 focus:outline-none focus:ring-1 focus:ring-[#348CCB]/30"
                                style={{ color: '#1E76B6' }}
                              >
                                {(Object.keys(OP_LABELS) as Operator[]).map((o) => (
                                  <option key={o} value={o}>
                                    {o === 'gt' ? '>' : o === 'lt' ? '<' : o === 'gte' ? '≥'
                                      : o === 'lte' ? '≤' : o === 'eq' ? '=' : 'entre'}
                                  </option>
                                ))}
                              </select>
                              <ChevronDown className="absolute right-1.5 top-1/2 -translate-y-1/2 w-3 h-3 text-gray-400 pointer-events-none" />
                            </div>
                            <button
                              onClick={() => removeAdv(cond.id)}
                              className="flex-shrink-0 p-1.5 rounded-lg hover:bg-red-50 transition-colors"
                              aria-label={tr("Eliminar condición", "Remove condition")}
                            >
                              <Trash2 className="w-3 h-3 text-red-400" />
                            </button>
                          </div>

                          {/* Row 2: value input(s) + unit */}
                          <div className="flex items-center gap-1.5 mt-1.5">
                            <div className="flex-1 relative">
                              <input
                                type="number"
                                value={cond.value}
                                onChange={(e) => patchAdv(cond.id, { value: parseFloat(e.target.value) || 0 })}
                                placeholder={meta.placeholder}
                                className="w-full px-2 py-1.5 rounded-lg text-[11px] font-semibold bg-white border border-gray-200 focus:outline-none focus:ring-1 focus:ring-[#348CCB]/30"
                                style={{ color: '#0A183A' }}
                              />
                            </div>
                            {cond.op === 'between' && (
                              <>
                                <span className="text-[10px] text-gray-400 font-bold">y</span>
                                <div className="flex-1 relative">
                                  <input
                                    type="number"
                                    value={cond.value2 ?? ''}
                                    onChange={(e) => patchAdv(cond.id, { value2: parseFloat(e.target.value) || 0 })}
                                    placeholder={meta.placeholder}
                                    className="w-full px-2 py-1.5 rounded-lg text-[11px] font-semibold bg-white border border-gray-200 focus:outline-none focus:ring-1 focus:ring-[#348CCB]/30"
                                    style={{ color: '#0A183A' }}
                                  />
                                </div>
                              </>
                            )}
                            {meta.unit && (
                              <span className="text-[10px] text-gray-400 font-bold w-10 text-right">
                                {meta.unit}
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
