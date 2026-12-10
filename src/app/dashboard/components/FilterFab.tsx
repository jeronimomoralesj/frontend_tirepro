'use client';

import { useTireProLocale } from "@/shared/useTireProLocale";

import { useState, useRef, useEffect, useId } from 'react';
import styles from './FilterFab.module.css';
import { SlidersHorizontal, X, Search, Plus, Trash2 } from 'lucide-react';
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

const EN_FIELD_LABEL: Record<NumericField, string> = {
  cpk: 'Cost per km', cpkProyectado: 'Projected cost per km',
  km: 'Distance traveled', kmProyectado: 'Projected distance', kmEstimados: 'Estimated distance',
  depthMin: 'Minimum tread depth', depthInicial: 'Initial tread depth', desgastePct: 'Wear',
  costoTotal: 'Total cost', diasEnUso: 'Days in use', diasSinInspeccion: 'Days since inspection',
  inspecciones: 'Inspections',
};
const OP_SYMBOL: Record<Operator, string> = { gt: '>', lt: '<', gte: '≥', lte: '≤', eq: '=', between: '↔' };

export default function FilterFab({
  placement = "floating", filters, values, onChange, search, onSearchChange, searchPlaceholder,
  advancedConditions, onAdvancedChange, date, onDateChange, dateLabel,
  dateFrom, dateTo, onDateRangeChange, dateRangeLabel,
}: FilterFabProps) {
  const en = useTireProLocale() === "en";
  const tr = (es: string, english: string) => en ? english : es;
  const [open, setOpen] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const advEnabled = Array.isArray(advancedConditions) && !!onAdvancedChange;
  const adv = advancedConditions ?? [];
  const rangeActive = !!(dateFrom || dateTo);
  const selected = filters.filter((f) => values[f.key] && values[f.key] !== ALL);
  const activeCount =
    Object.values(values).filter((v) => v && v !== ALL).length
    + (search?.trim() ? 1 : 0) + adv.length + (date ? 1 : 0) + (rangeActive ? 1 : 0);

  function patchAdv(id: string, patch: Partial<AdvancedCondition>) {
    onAdvancedChange?.(adv.map((c) => c.id === id ? { ...c, ...patch } : c));
  }
  function showFilters() {
    const panel = dialogRef.current;
    if (!panel) return;
    if (!panel.open) panel.showModal();
    setOpen(true);
    closeRef.current?.focus({ preventScroll: true });
  }
  function closeFilters() {
    dialogRef.current?.close();
  }
  function handleClose() {
    setOpen(false);
    triggerRef.current?.focus({ preventScroll: true });
  }

  useEffect(() => {
    if (!open) return;
    const html = document.documentElement;
    const previousOverflow = html.style.overflow;
    html.style.overflow = "hidden";
    return () => { html.style.overflow = previousOverflow; };
  }, [open]);

  function clearAll() {
    filters.forEach((f) => onChange(f.key, ALL));
    onSearchChange?.('');
    if (advEnabled) onAdvancedChange?.([]);
    onDateChange?.('');
    onDateRangeChange?.('', '');
  }

  const chip = (key: string, label: string, clear: () => void) => (
    <button key={key} type="button" className={styles.chip}
      aria-label={tr("Quitar filtro: ", "Remove filter: ") + label} onClick={clear}>
      <span>{label}</span><X size={14} aria-hidden="true" />
    </button>
  );

  return (
    <>
      <button
        type="button" ref={triggerRef} aria-haspopup="dialog" aria-expanded={open}
        aria-controls={panelId} onClick={showFilters}
        className={placement === "toolbar"
          ? styles.trigger + " tirepro-filter-trigger" : styles.trigger + " " + styles.floating}
      >
        <SlidersHorizontal size={17} aria-hidden="true" />
        {tr("Filtros", "Filters")}
        {activeCount > 0 && <span className={styles.count}>{activeCount}</span>}
      </button>

      {placement === "floating" && !open && activeCount > 0 && (
        <div className={styles.chips} aria-label={tr("Filtros activos", "Active filters")}>
          {selected.map((f) => chip(f.key, values[f.key], () => onChange(f.key, ALL)))}
          {!!search?.trim() && chip("search", search, () => onSearchChange?.(""))}
          {!!date && chip("date", date, () => onDateChange?.(""))}
          {rangeActive && chip("range", (dateFrom || "…") + " → " + (dateTo || "…"), () => onDateRangeChange?.("", ""))}
        </div>
      )}

      <dialog
        id={panelId} ref={dialogRef} aria-labelledby={panelId + "-title"}
        aria-describedby={panelId + "-description"}
        className={styles.dialog} onClose={handleClose}
        onClick={(e) => { if (e.currentTarget === e.target) closeFilters(); }}
      >
        <div className={styles.shell}>
          <header className={styles.header}>
            <span className={styles.headerIcon} aria-hidden="true"><SlidersHorizontal size={20} /></span>
            <div className={styles.heading}>
              <h2 id={panelId + "-title"}>{tr("Filtros", "Filters")}</h2>
              <p id={panelId + "-description"}>{tr("Los cambios se aplican al instante.", "Changes apply as you go.")}</p>
            </div>
            <button type="button" ref={closeRef} onClick={closeFilters}
              className={styles.iconButton} aria-label={tr("Cerrar filtros", "Close filters")}>
              <X size={19} aria-hidden="true" />
            </button>
          </header>

          <div className={styles.content}>
            {(onSearchChange || filters.length > 0) && (
              <fieldset className={styles.group}>
                <legend>{tr("Buscar y filtrar", "Search & filter")}</legend>
                <div className={styles.fieldGrid}>
                  {onSearchChange && (
                    <label className={styles.searchField}>
                      <span>{tr("Buscar", "Search")}</span>
                      <span className={styles.searchWrap}>
                        <Search size={16} aria-hidden="true" />
                        <input type="search" value={search ?? ''} onChange={(e) => onSearchChange(e.target.value)}
                          placeholder={searchPlaceholder ?? tr("Buscar...", "Search…")} />
                      </span>
                    </label>
                  )}
                  {filters.map((f) => {
                    const current = values[f.key] || ALL;
                    return (
                      <label key={f.key}>
                        <span>{f.label}</span>
                        <select value={current} data-active={current !== ALL} onChange={(e) => onChange(f.key, e.target.value)}>
                          {f.options.map((opt) => <option key={opt} value={opt}>{opt === ALL ? tr("Todos", "All") : opt}</option>)}
                        </select>
                      </label>
                    );
                  })}
                </div>
              </fieldset>
            )}

            {(onDateChange || onDateRangeChange) && (
              <fieldset className={styles.group}>
                <legend>{onDateRangeChange
                  ? dateRangeLabel ?? tr("Rango de inspección", "Inspection date range")
                  : dateLabel ?? tr("Fecha de inspección", "Inspection date")}</legend>
                <div className={styles.fieldGrid}>
                  {onDateChange && (
                    <label className={styles.searchField}>
                      <span>{dateLabel ?? tr("Fecha de inspección", "Inspection date")}</span>
                      <input type="date" value={date ?? ''} data-active={!!date} onChange={(e) => onDateChange(e.target.value)} />
                    </label>
                  )}
                  {!!date && onDateChange && (
                    <div className={styles.groupNote}>
                      <p>{tr("Mostrando solo llantas inspeccionadas ese día con sus valores de ese día.", "Shows only tires inspected that day and their readings from that day.")}</p>
                      <button type="button" className={styles.textButton} onClick={() => onDateChange('')}>
                        {tr("Limpiar fecha", "Clear date")}
                      </button>
                    </div>
                  )}
                  {onDateRangeChange && (
                    <>
                      <label>
                        <span>{tr("Desde", "From")}</span>
                        <input type="date" value={dateFrom ?? ''} max={dateTo || undefined} data-active={!!dateFrom}
                          onChange={(e) => onDateRangeChange(e.target.value, dateTo ?? '')} />
                      </label>
                      <label>
                        <span>{tr("Hasta", "To")}</span>
                        <input type="date" value={dateTo ?? ''} min={dateFrom || undefined} data-active={!!dateTo}
                          onChange={(e) => onDateRangeChange(dateFrom ?? '', e.target.value)} />
                      </label>
                      <div className={styles.groupNote}>
                        <p>{tr("Una inspección por llanta (la más reciente del rango).", "Shows the latest inspection per tire within the date range.")}</p>
                        {rangeActive && <button type="button" className={styles.textButton} onClick={() => onDateRangeChange('', '')}>
                          {tr("Limpiar rango", "Clear range")}
                        </button>}
                      </div>
                    </>
                  )}
                </div>
              </fieldset>
            )}

            {advEnabled && (
              <fieldset className={styles.group}>
                <legend>{tr("Filtros avanzados", "Advanced filters")}</legend>
                <div className={styles.conditions}>
                  {adv.length === 0 && <p className={styles.hint}>{tr("Ej. CPK menor que 50, km mayor que 40 000.", "For example: cost per km under 50 or distance over 40,000 km.")}</p>}
                  {adv.map((cond) => {
                    const meta = FIELD_META[cond.field];
                    return (
                      <div key={cond.id} className={styles.condition}>
                        <label className={styles.ruleField}>
                          <span>{tr("Métrica", "Metric")}</span>
                          <select value={cond.field} onChange={(e) => patchAdv(cond.id, { field: e.target.value as NumericField })}>
                            {(Object.keys(FIELD_META) as NumericField[]).map((f) => (
                              <option key={f} value={f}>{en ? EN_FIELD_LABEL[f] : FIELD_META[f].label}</option>
                            ))}
                          </select>
                        </label>
                        <label>
                          <span>{tr("Operador", "Operator")}</span>
                          <select value={cond.op} onChange={(e) => patchAdv(cond.id, { op: e.target.value as Operator })}>
                            {(Object.keys(OP_LABELS) as Operator[]).map((o) => (
                              <option key={o} value={o}>{o === 'between' ? tr("Entre", "Between") : OP_SYMBOL[o]}</option>
                            ))}
                          </select>
                        </label>
                        <button type="button" className={styles.remove}
                          onClick={() => onAdvancedChange?.(adv.filter((c) => c.id !== cond.id))}
                          aria-label={tr("Eliminar condición", "Remove condition")}>
                          <Trash2 size={17} aria-hidden="true" />
                        </button>
                        <div className={styles.ruleValues}>
                          <label>
                            <span>{cond.op === 'between' ? tr("Desde", "From") : tr("Valor", "Value")}</span>
                            <input type="number" value={cond.value} placeholder={meta.placeholder}
                              onChange={(e) => patchAdv(cond.id, { value: parseFloat(e.target.value) || 0 })} />
                          </label>
                          {cond.op === 'between' && (
                            <label>
                              <span>{tr("Hasta", "To")}</span>
                              <input type="number" value={cond.value2 ?? ''} placeholder={meta.placeholder}
                                onChange={(e) => patchAdv(cond.id, { value2: parseFloat(e.target.value) || 0 })} />
                            </label>
                          )}
                          {meta.unit && <span className={styles.unit}>{en && meta.unit === "días" ? "days" : meta.unit}</span>}
                        </div>
                      </div>
                    );
                  })}
                  <button type="button" className={styles.add} onClick={() => onAdvancedChange?.([...adv, newCondition()])}>
                    <Plus size={16} aria-hidden="true" />{tr("Agregar condición", "Add condition")}
                  </button>
                </div>
              </fieldset>
            )}
          </div>

          <footer className={styles.footer}>
            <div className={styles.footerSummary}>
              <span aria-live="polite">{activeCount === 0 ? tr("Sin filtros activos", "No active filters")
                : tr(activeCount + (activeCount === 1 ? " filtro activo" : " filtros activos"),
                    activeCount + (activeCount === 1 ? " active filter" : " active filters"))}</span>
              {activeCount > 0 && <button type="button" className={styles.textButton} onClick={clearAll}>{tr("Limpiar todo", "Clear all")}</button>}
            </div>
            <button type="button" className={styles.done} onClick={closeFilters}>{tr("Listo", "Done")}</button>
          </footer>
        </div>
      </dialog>
    </>
  );
}
