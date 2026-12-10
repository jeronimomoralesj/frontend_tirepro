'use client';

import { useTireProLocale } from '@/shared/useTireProLocale';
import { displayTemplate } from './copy';
import { useRef, useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { FLOW_TEMPLATES, HIDDEN_ACTION_TYPES } from './constants';
import { TEMPLATE_ICON_MAP, GearIcon } from './icons';
import { askAiBuilder } from './api';
import type { FlowTemplate } from './types';

type AiMessage = { role: 'user' | 'ai'; text: string; type?: 'error' | 'clarification' };

type Props = {
  onPick: (template: FlowTemplate | null) => void;
  onClose: () => void;
};

export default function TemplatePicker({ onPick, onClose }: Props) {
  const en = useTireProLocale() === 'en';
  const dlg = useRef<HTMLDialogElement>(null);
  useEffect(() => { const el = dlg.current; if (el && !el.open) el.showModal(); }, []);
  const [aiInput, setAiInput] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiMessages, setAiMessages] = useState<AiMessage[]>([]);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => { const el = textareaRef.current; if (!el) return; el.style.height = '0px'; el.style.height = Math.min(el.scrollHeight, 80) + 'px'; }, [aiInput]);
  useEffect(() => { chatEndRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [aiMessages]);

  const handleAiSubmit = async () => {
    if (!aiInput.trim() || aiLoading) return;
    const userText = aiInput.trim();
    setAiMessages(prev => [...prev, { role: 'user', text: userText }]);
    setAiInput('');
    setAiLoading(true);

    const result = await askAiBuilder(userText).catch(() => null);
    setAiLoading(false);

    if (!result) {
      setAiMessages(prev => [...prev, { role: 'ai', text: en ? 'Could not process the request. Try again.' : 'No se pudo procesar la solicitud. Intenta de nuevo.', type: 'error' }]);
      return;
    }
    if ((result as any).impossible) {
      setAiMessages(prev => [...prev, { role: 'ai', text: (result as any).reason || (en ? 'This workflow is not supported.' : 'Esta automatización no está disponible.'), type: 'error' }]);
      return;
    }
    if ((result as any).clarification) {
      setAiMessages(prev => [...prev, { role: 'ai', text: (result as any).question || (en ? 'Can you add a few details?' : 'Necesito más detalles.'), type: 'clarification' }]);
      return;
    }

    setAiMessages(prev => [...prev, { role: 'ai', text: en ? `Draft ready: "${result.name}"` : `Borrador listo: "${result.name}"` }]);
    setTimeout(() => {
      onPick({
        id: 'ai-generated',
        name: result.name,
        description: '',
        icon: 'notification',
        triggerType: result.triggerType,
        triggerConfig: result.triggerConfig,
        actionType: result.actionType,
        actionConfig: result.actionConfig,
      });
    }, 600);
  };

  const showChat = aiMessages.length > 0;

  return (
    <dialog aria-labelledby="agent-picker-title" ref={dlg} onCancel={e => { e.preventDefault(); onClose(); }} className="m-auto w-[calc(100%-1.5rem)] max-w-lg overflow-visible rounded-2xl border border-[#dce5f5] bg-transparent p-0 backdrop:bg-[#0a183a]/30 [&_:focus-visible]:outline-2 [&_:focus-visible]:outline-[#5048ac]">
      <motion.div initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.95, opacity: 0 }}
        className="w-full max-w-lg rounded-2xl bg-white shadow-2xl max-h-[88dvh] flex flex-col">
        <div className="flex items-center justify-between border-b border-[#0A183A]/6 px-5 py-4 shrink-0">
          <div>
            <h2 className="text-[16px] font-bold text-[#0A183A]" id="agent-picker-title">{en ? "New workflow" : "Nuevo flujo"}</h2>
            <p className="text-[12px] text-slate-600 mt-0.5">{en ? "Describe a workflow or choose a template." : "Describe tu flujo o elige una plantilla."}</p>
          </div>
          <button type="button" onClick={onClose} aria-label={en ? "Close" : "Cerrar"} className="flex h-11 w-11 items-center justify-center rounded-lg text-[#0A183A]/30 hover:bg-[#F8FAFC]">
            <svg viewBox="0 0 24 24" fill="none" className="h-4 w-4"><path d="M18 6 6 18M6 6l12 12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto">
          {/* AI description section */}
          <div className="px-5 pt-5 pb-3">
            <div className="rounded-xl border border-[#6056bd]/20 bg-[#6056bd]/[0.03] p-4">
              <div className="flex items-center gap-2 mb-2.5">
                <div className="flex h-6 w-6 items-center justify-center rounded-md bg-gradient-to-br from-[#0A183A] to-[#6056bd]">
                  <svg viewBox="0 0 24 24" fill="none" className="h-3 w-3 text-white"><path d="M12 3v4M12 17v4M3 12h4M17 12h4M5.6 5.6l2.8 2.8M15.6 15.6l2.8 2.8M5.6 18.4l2.8-2.8M15.6 8.4l2.8-2.8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>
                </div>
                <span className="text-[12px] font-semibold text-[#0A183A]">{en ? "Describe your workflow" : "Describe tu flujo"}</span>
              </div>

              {/* Chat messages */}
              {showChat && (
                <div className="mb-3 max-h-[200px] overflow-y-auto space-y-2 rounded-lg bg-white/60 p-2.5">
                  {aiMessages.map((m, i) => (
                    <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                      <div className={`max-w-[85%] rounded-lg px-3 py-2 text-[12px] leading-relaxed ${
                        m.role === 'user'
                          ? 'bg-[#0A183A] text-white'
                          : m.type === 'error'
                            ? 'bg-red-50 text-red-700 border border-red-200'
                            : m.type === 'clarification'
                              ? 'bg-amber-50 text-amber-800 border border-amber-200'
                              : 'bg-[#F8FAFC] text-[#0A183A]'
                      }`}>
                        {m.type === 'error' && (
                          <div className="flex items-center gap-1.5 mb-1">
                            <svg viewBox="0 0 24 24" fill="none" className="h-3 w-3 shrink-0"><circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="1.5" /><path d="M12 8v4M12 16h.01" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>
                            <span className="text-[10px] font-semibold uppercase">{en ? "Unavailable" : "No disponible"}</span>
                          </div>
                        )}
                        {m.text}
                      </div>
                    </div>
                  ))}
                  {aiLoading && (
                    <div className="flex justify-start">
                      <div className="flex items-center gap-1.5 rounded-lg bg-[#F8FAFC] px-3 py-2">
                        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#6056bd]" />
                        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#6056bd]" style={{ animationDelay: '0.15s' }} />
                        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#6056bd]" style={{ animationDelay: '0.3s' }} />
                      </div>
                    </div>
                  )}
                  <div ref={chatEndRef} />
                </div>
              )}

              <div className="flex items-end gap-2">
                <textarea
                  ref={textareaRef}
                  value={aiInput}
                  onChange={e => setAiInput(e.target.value)}
                  onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleAiSubmit(); } }}
                  rows={1}
                  aria-label={en ? 'Workflow description' : 'Descripción del flujo'}
                  placeholder={showChat ? (en ? 'Reply or describe a different workflow…' : 'Responde o describe algo diferente…') : (en ? 'Example: Send a weekly fleet report by email…' : 'Ejemplo: Envía un reporte semanal por correo…')}
                  className="min-w-0 flex-1 resize-none rounded-lg border border-[#0A183A]/10 bg-white px-3 py-2 text-base text-[#0A183A] placeholder:text-[#0A183A]/25 focus:border-[#6056bd] focus:outline-none focus:ring-1 focus:ring-[#6056bd]/20"
                />
                <button type="button" onClick={handleAiSubmit} aria-label={en ? "Send to Ana" : "Enviar a Ana"} disabled={!aiInput.trim() || aiLoading}
                  className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-lg transition-colors ${aiInput.trim() && !aiLoading ? 'bg-[#0A183A] text-white hover:bg-[#173D68]' : 'bg-[#0A183A]/5 text-[#0A183A]/20'}`}>
                  {aiLoading ? (
                    <div className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                  ) : (
                    <svg viewBox="0 0 24 24" fill="none" className="h-3.5 w-3.5"><path d="M12 19V5M5 12l7-7 7 7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
                  )}
                </button>
              </div>
              {!showChat && (
                <div className="flex flex-wrap gap-1.5 mt-2.5">
                  {(en ? ['Email me when tread depth is low', 'Send a weekly email report'] : ['Avísame por correo cuando baje la profundidad', 'Envía un reporte semanal por correo']).map(s => (
                    <button key={s} type="button" onClick={() => setAiInput(s)}
                      className="rounded-full border border-[#0A183A]/6 px-2.5 py-1 text-[10px] font-medium text-slate-600 hover:border-[#6056bd]/30 hover:text-[#6056bd] transition-colors">{s}</button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Divider */}
          <div className="flex items-center gap-3 px-5 py-1">
            <div className="flex-1 h-px bg-[#0A183A]/6" />
            <span className="text-[10px] font-medium text-[#0A183A]/25 uppercase tracking-wider">{en ? "or choose a template" : "o elige plantilla"}</span>
            <div className="flex-1 h-px bg-[#0A183A]/6" />
          </div>

          {/* Templates */}
          <div className="grid grid-cols-1 gap-2.5 px-5 pb-3 sm:grid-cols-2">
            {FLOW_TEMPLATES.filter(t => !HIDDEN_ACTION_TYPES.has(t.actionType)).map(original => {
              const t = displayTemplate(original, en);
              const Icon = TEMPLATE_ICON_MAP[t.icon] ?? GearIcon;
              return (
                <button key={t.id} type="button" onClick={() => onPick(t)}
                  className="group flex items-start gap-3 rounded-xl border border-[#0A183A]/8 bg-white p-3.5 text-left transition-all hover:border-[#6056bd]/30 hover:shadow-md hover:-translate-y-0.5">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#F8FAFC] group-hover:bg-[#6056bd]/10">
                    <Icon className="h-4 w-4 text-slate-600 group-hover:text-[#6056bd]" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[13px] font-semibold text-[#0A183A] group-hover:text-[#6056bd]">{t.name}</div>
                    <div className="mt-0.5 text-[11px] text-slate-600 line-clamp-2">{t.description}</div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Blank */}
          <div className="border-t border-[#0A183A]/6 px-5 py-3.5">
            <button type="button" onClick={() => onPick(null)}
              className="w-full rounded-xl border-2 border-dashed border-[#0A183A]/10 py-3 text-[13px] font-medium text-slate-600 transition-all hover:border-[#6056bd]/30 hover:text-[#6056bd]">
              {en ? "Start from scratch" : "Empezar en blanco"}
            </button>
          </div>
        </div>
      </motion.div>
    </dialog>
  );
}
