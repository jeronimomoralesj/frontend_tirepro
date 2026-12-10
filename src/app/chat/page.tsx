'use client';

import { useRef, useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useTireProCopy } from '@/shared/useTireProLocale';
import { Sparkle, ArrowUp, Paperclip, Chart, Wrench, AlertTriangle } from '@/components/chat/icons';
import { useChatLayout } from '@/components/chat/ChatShell';
import styles from './ana-workspace.module.css';

const API_BASE = process.env.NEXT_PUBLIC_API_URL
  ? `${process.env.NEXT_PUBLIC_API_URL.replace(/\/$/, '')}/api`
  : 'https://api.tirepro.com.co/api';

function authHeaders(): Record<string, string> {
  const token = typeof window !== 'undefined' ? localStorage.getItem('token') ?? '' : '';
  return { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) };
}

const prompts = [
  { icon: AlertTriangle, title: ['Hallazgos pendientes', 'Open findings'], detail: ['Revisa qué requiere seguimiento.', 'See what needs follow-up.'], question: ['¿Qué hallazgos de inspección necesitan seguimiento?', 'Which inspection findings need follow-up?'] },
  { icon: Chart, title: ['Costo por marca', 'Cost by brand'], detail: ['Compara las marcas con datos disponibles.', 'Compare brands with recorded costs.'], question: ['¿Cuál es el costo promedio por distancia de mi flota por marca? Indica unidades, moneda y datos faltantes.', 'What is my fleet’s average tire cost per distance by brand? State the units, currency, and any missing data.'] },
  { icon: Wrench, title: ['Lecturas faltantes', 'Missing readings'], detail: ['Detecta los registros incompletos.', 'Find incomplete inspection records.'], question: ['¿Qué inspecciones tienen lecturas faltantes?', 'Which inspections are missing readings?'] },
  { icon: Sparkle, title: ['Resumen de flota', 'Fleet overview'], detail: ['Empieza con un panorama de tu operación.', 'Start with a summary of your fleet.'], question: ['Dame un resumen general de mi flota de llantas.', 'Give me an overview of my fleet’s tires.'] },
] as const;

export default function ChatWelcomePage() {
  const tr = useTireProCopy();
  const router = useRouter();
  const { refreshConversations, setPendingMessage } = useChatLayout();
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [failed, setFailed] = useState(false);
  const inFlight = useRef(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = '0px';
    el.style.height = Math.min(el.scrollHeight, 180) + 'px';
  }, [input]);

  const sendFirstMessage = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || inFlight.current) return;
    inFlight.current = true;
    setSending(true);
    setFailed(false);
    try {
      const convRes = await fetch(`${API_BASE}/ana/conversations`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ title: trimmed.length > 60 ? trimmed.slice(0, 60) + '…' : trimmed }),
      });
      if (!convRes.ok) throw new Error();
      const conv = await convRes.json();
      setPendingMessage(trimmed);
      refreshConversations();
      router.push(`/chat/${conv.id}`);
    } catch {
      inFlight.current = false;
      setSending(false);
      setFailed(true);
    }
  };

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    void sendFirstMessage(input);
  };

  return (
    <div className={styles.shell}>
      <div className={styles.welcomeScroll}>
        <div className={styles.welcome}>
          <section className={styles.hero} aria-labelledby="ana-title">
            <div className={styles.prism} aria-hidden="true"><i/><i/><i/></div>
            <div className={styles.heroCopy}>
              <p className={styles.eyebrow}><span><Sparkle aria-hidden="true"/></span>{tr('INTELIGENCIA DE FLOTA', 'FLEET INTELLIGENCE')}</p>
              <h1 id="ana-title">{tr('Habla con Ana.', 'Ask Ana.')}</h1>
              <p>{tr('Consulta inspecciones, costos y hallazgos de tu flota sin buscar en varias pantallas.', 'Understand your fleet’s inspections, tire costs, and open findings without digging through reports.')}</p>
            </div>
          </section>
          <section className={styles.promptSection} aria-labelledby="ana-prompts">
            <h2 id="ana-prompts">{tr('Preguntas para empezar', 'Questions to get started')}</h2>
            <div className={styles.prompts}>
              {prompts.map(({icon: Icon, title, detail, question}) => (
                <button key={title[1]} type="button" onClick={() => sendFirstMessage(tr(...question))} disabled={sending} className={styles.prompt}>
                  <span className={styles.promptIcon}><Icon aria-hidden="true"/></span>
                  <span><b>{tr(...title)}</b><small>{tr(...detail)}</small></span>
                  <span className={styles.chevron} aria-hidden="true">↗</span>
                </button>
              ))}
            </div>
          </section>
        </div>
      </div>
      <div className={styles.composerDock}>
        <div className={styles.composerInner}>
          <div className={styles.actions} aria-label={tr('Acciones de Ana', 'Ana actions')}>
            <button type="button" onClick={() => sendFirstMessage(tr('Registrar inspección', 'Log an inspection'))} disabled={sending}><Wrench aria-hidden="true"/>{tr('Inspección', 'Inspection')}</button>
            <button type="button" onClick={() => sendFirstMessage(tr('Subir datos de llantas', 'Upload tire data'))} disabled={sending}><Paperclip aria-hidden="true"/>{tr('Subir datos', 'Upload data')}</button>
          </div>
          {failed && <p role="alert" className={styles.error}>{tr('No se pudo iniciar el chat. Vuelve a intentarlo.', 'Couldn’t start the chat. Try again.')}</p>}
          <form onSubmit={handleSubmit} className={styles.composer}>
            <textarea ref={textareaRef} rows={1} aria-label={tr('Mensaje para Ana', 'Message Ana')} value={input} onChange={e => setInput(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) handleSubmit(e); }} placeholder={tr('Pregúntale algo a Ana', 'Ask Ana a question')} />
            <button type="submit" disabled={!input.trim() || sending} aria-label={tr('Enviar mensaje', 'Send message')} className={styles.send}><ArrowUp aria-hidden="true"/></button>
          </form>
          <p className={styles.note} role="status">{sending ? tr('Abriendo conversación…', 'Opening conversation…') : tr('Revisa los datos antes de tomar una decisión de mantenimiento.', 'Review the records before making a maintenance decision.')}</p>
        </div>
      </div>
    </div>
  );
}
