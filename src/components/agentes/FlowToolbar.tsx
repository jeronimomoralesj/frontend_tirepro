'use client';

import { useTireProLocale } from "@/shared/useTireProLocale";
const cn = (...a: (string | boolean | undefined | null)[]) => a.filter(Boolean).join(' ');

type Props = {
  name: string;
  onNameChange: (name: string) => void;
  status: 'draft' | 'active' | 'paused' | 'error';
  dirty: boolean;
  saving: boolean;
  isNew: boolean;
  onBack: () => void;
  onSave: () => void;
  onToggle?: () => void;
  onDelete?: () => void;
};

export default function FlowToolbar({ name, onNameChange, status, dirty, saving, isNew, onBack, onSave, onToggle, onDelete }: Props) {
  const en = useTireProLocale() === 'en';
  const statusLabel = en ? ({draft:'Draft',active:'Active',paused:'Paused',error:'Error'}[status]) : status === 'draft' ? 'Borrador' : status === 'active' ? 'Activo' : status === 'paused' ? 'Pausado' : 'Error';
  const statusColor = status === 'active' ? 'bg-emerald-400' : status === 'error' ? 'bg-red-400' : status === 'draft' ? 'bg-amber-400' : 'bg-gray-300';

  return (
    <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[#dce5f5] bg-white px-3 py-2 sm:px-5">
      <div className="flex min-w-0 flex-[1_1_220px] items-center gap-2">
        <button type="button" onClick={onBack} aria-label={en ? "Back to workflows" : "Volver a flujos"} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-[#0A183A]/50 hover:bg-[#F8FAFC] hover:text-[#0A183A]">
          <svg viewBox="0 0 24 24" fill="none" className="h-4 w-4"><path d="M19 12H5M12 19l-7-7 7-7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>
        <input
          aria-label={en ? "Workflow name" : "Nombre del flujo"}
          value={name}
          onChange={e => onNameChange(e.target.value)}
          placeholder={en ? "Workflow name" : "Nombre del flujo"}
          className="min-w-0 flex-1 border-0 bg-transparent text-base font-semibold text-[#0A183A] placeholder:text-[#0A183A]/25 focus:outline-none"
        />
        <span className="flex shrink-0 items-center gap-1.5 rounded-full bg-[#F8FAFC] px-2.5 py-1 text-[10px] font-semibold text-[#0A183A]/50">
          <span className={cn('h-1.5 w-1.5 rounded-full', statusColor)} />
          {statusLabel}
        </span>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {!isNew && onToggle && (
          <button type="button" onClick={onToggle} aria-label={en ? "Workflow active" : "Flujo activo"} role="switch" aria-checked={status === "active"}
            className={cn('relative my-3 min-h-11 min-w-11 shrink-0 rounded-lg border border-[#dce5f5] transition-colors', status === 'active' ? 'bg-emerald-400' : 'bg-[#D1D5DB]')}>
            <span className={cn('absolute top-1/2 -translate-y-1/2 h-4 w-4 rounded-full bg-white shadow-sm transition-transform', status === 'active' ? 'left-[18px]' : 'left-0.5')} />
          </button>
        )}

        {!isNew && onDelete && (
          <button type="button" onClick={onDelete} aria-label={en ? "Delete workflow" : "Eliminar flujo"} className="flex h-11 w-11 items-center justify-center rounded-lg text-[#0A183A]/25 hover:bg-red-50 hover:text-red-500 transition-colors">
            <svg viewBox="0 0 24 24" fill="none" className="h-4 w-4"><path d="M3 6h18M8 6V4a2 2 0 012-2h4a2 2 0 012 2v2m3 0v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6h14z" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </button>
        )}

        <button type="button" onClick={onSave} disabled={saving || (!dirty && !isNew)}
          className={cn('flex h-11 items-center gap-1.5 rounded-lg px-4 text-[12px] font-semibold transition-all',
            (dirty || isNew) && !saving ? 'bg-[#5048ac] text-white hover:bg-[#413994]' : 'bg-[#0A183A]/5 text-[#0A183A]/25 cursor-not-allowed')}>
          {saving ? (
            <><div className="h-3 w-3 animate-spin rounded-full border-2 border-white/30 border-t-white" /> {en ? "Saving" : "Guardando"}</>
          ) : (
            <>{dirty || isNew ? (en ? 'Save' : 'Guardar') : <><svg viewBox="0 0 24 24" fill="none" className="h-3 w-3"><path d="M20 6 9 17l-5-5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg> {en ? "Saved" : "Guardado"}</>}</>
          )}
        </button>
      </div>
    </div>
  );
}
