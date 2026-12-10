'use client';

import { ArrowRight, Bolt, Plus, Trash2 } from 'lucide-react';
import { useTireProLocale } from '@/shared/useTireProLocale';
import { FLOW_TEMPLATES, HIDDEN_ACTION_TYPES } from './constants';
import { actionLabel, triggerLabel, displayTemplate } from './copy';
import { TEMPLATE_ICON_MAP, GearIcon } from './icons';
import type { ApiFlow, FlowTemplate } from './types';

type Props = {
  flows: ApiFlow[];
  loading: boolean;
  failed?: boolean;
  onRetry?: () => void;
  onOpenFlow: (id: string) => void;
  onNewFlow: () => void;
  onNewFromTemplate: (t: FlowTemplate) => void;
  onToggle: (id: string) => void;
  onDelete: (id: string) => void;
};

export default function FlowListView({ flows, loading, failed, onRetry, onOpenFlow, onNewFlow, onNewFromTemplate, onToggle, onDelete }: Props) {
  const en = useTireProLocale() === 'en';
  const copy = (es: string, english: string) => en ? english : es;
  const relative = new Intl.RelativeTimeFormat(en ? 'en-US' : 'es-CO', { numeric: 'auto' });
  function timeAgo(iso?: string | null) {
    if (!iso || !Number.isFinite(Date.parse(iso))) return copy('Nunca', 'Never');
    const mins = Math.max(0, Math.floor((Date.now() - Date.parse(iso)) / 60_000));
    return mins < 60 ? relative.format(-mins, 'minute') : mins < 1440 ? relative.format(-Math.floor(mins / 60), 'hour') : relative.format(-Math.floor(mins / 1440), 'day');
  }

  return (
    <div className="min-h-0 flex-1 overflow-y-auto pb-12">
      <div className="mx-auto max-w-5xl px-4 py-7 sm:px-7">
        {flows.length < 5 && !failed && (
          <section aria-labelledby="workflow-starters" className="mb-7">
            <h2 id="workflow-starters" className="mb-2 text-sm font-semibold text-slate-800">{copy('Plantillas', 'Templates')}</h2>
            <div className="grid gap-2.5 min-[540px]:grid-cols-3">
              {FLOW_TEMPLATES.filter(t => !HIDDEN_ACTION_TYPES.has(t.actionType)).map(original => {
                const t = displayTemplate(original, en);
                const Icon = TEMPLATE_ICON_MAP[t.icon] ?? GearIcon;
                return <button key={t.id} type="button" onClick={() => onNewFromTemplate(t)}
                  className="min-w-0 rounded-xl border border-[#dce5f5] bg-white p-3.5 text-left transition hover:border-[#a4ace9] hover:bg-[#f9faff]">
                  <Icon className="mb-2 h-5 w-5 text-[#5048ac]" />
                  <strong className="block text-sm font-semibold text-[#0a183a]">{t.name}</strong>
                  <span className="mt-1 block text-sm leading-snug text-slate-600">{t.description}</span>
                </button>;
              })}
            </div>
          </section>
        )}
        {loading && <p role="status" className="rounded-xl border border-[#dce5f5] bg-white p-6 text-slate-600">{copy('Cargando flujos…', 'Loading workflows…')}</p>}
        {!loading && failed && <div role="alert" className="rounded-xl border border-[#dce5f5] bg-white p-6">
          <p>{copy('No pudimos cargar los flujos.', 'Could not load workflows.')}</p>
          <button type="button" onClick={onRetry} className="mt-2 min-h-11 rounded-lg border border-[#dce5f5] px-3 text-sm font-semibold text-[#5048ac]">{copy('Reintentar', 'Try again')}</button>
        </div>}
        {!loading && !failed && flows.length === 0 && (
          <section className="rounded-xl border border-dashed border-[#cbd7ee] bg-white px-4 py-8 text-center">
            <Bolt aria-hidden className="mx-auto h-6 w-6 text-[#5048ac]" />
            <h2 className="mt-3 font-semibold text-[#0a183a]">{copy('Aún no hay flujos', 'No workflows yet')}</h2>
            <p className="mt-1 text-sm text-slate-600">{copy('Empieza con una plantilla o crea un flujo desde cero.', 'Start with a template or create a workflow from scratch.')}</p>
            <button type="button" onClick={onNewFlow} className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-lg bg-[#5048ac] px-4 text-sm font-semibold text-white"><Plus size={17} aria-hidden />{copy('Crear flujo', 'Create workflow')}</button>
          </section>
        )}
        {!loading && !failed && flows.length > 0 && (
          <section aria-labelledby="workflow-list">
            <h2 id="workflow-list" className="mb-2 text-sm font-semibold text-slate-800">{copy('Tus flujos', 'Your workflows')} <span className="pl-1 text-slate-500">({flows.length})</span></h2>
            <ul className="divide-y divide-[#e6edf7] rounded-xl border border-[#dce5f5] bg-white">
              {flows.map(flow => (
                <li key={flow.id} className="grid min-w-0 grid-cols-[minmax(0,1fr)] items-center gap-2 p-3.5 min-[610px]:grid-cols-[minmax(0,1fr)_auto]">
                  <button type="button" onClick={() => onOpenFlow(flow.id)} className="flex min-h-11 min-w-0 items-center justify-between gap-2 rounded-lg px-1 text-left hover:bg-[#f7f8fd]">
                    <span className="min-w-0 [overflow-wrap:anywhere]">
                      <strong className="block text-sm font-semibold text-[#0a183a]">{flow.name}</strong>
                      <span className="block text-sm text-slate-600">{triggerLabel(flow.triggerType, en)} → {actionLabel(flow.actionType, en)}</span>
                      <span className="block text-xs text-slate-600">{flow.runCount} {flow.runCount === 1 ? copy('ejecución','run') : copy('ejecuciones','runs')} · {timeAgo(flow.lastRunAt)}</span>
                    </span>
                    <ArrowRight aria-hidden size={16} className="shrink-0 text-[#5048ac]" />
                  </button>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`rounded-full px-2 py-1 text-xs font-semibold ${flow.status === 'active' ? 'bg-emerald-50 text-emerald-800' : flow.status === 'error' ? 'bg-red-50 text-red-800' : 'bg-slate-100 text-slate-700'}`}>
                      {flow.status === 'active' ? copy('Activo', 'Active') : flow.status === 'paused' ? copy('Pausado', 'Paused') : flow.status === 'error' ? 'Error' : copy('Borrador', 'Draft')}
                    </span>
                    <button type="button" aria-label={`${flow.status === 'active' ? copy('Pausar','Pause') : copy('Activar','Activate')} ${flow.name}`} onClick={() => onToggle(flow.id)} className="min-h-11 rounded-lg border border-[#dce5f5] px-3 text-sm font-semibold text-[#5048ac] hover:bg-[#f5f4ff]">
                      {flow.status === 'active' ? copy('Pausar', 'Pause') : copy('Activar', 'Activate')}
                    </button>
                    <button type="button" aria-label={`${copy('Eliminar','Delete')} ${flow.name}`} onClick={() => onDelete(flow.id)} className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg text-slate-600 hover:bg-red-50 hover:text-red-800"><Trash2 size={17} aria-hidden /></button>
                  </div>
                  {flow.status === 'error' && flow.lastError && <p className="text-sm text-red-800 [overflow-wrap:anywhere] min-[610px]:col-span-2">{flow.lastError}</p>}
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}
