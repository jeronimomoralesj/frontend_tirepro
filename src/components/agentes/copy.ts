import { ACTION_LABELS, TRIGGER_LABELS } from './constants';
import type { FlowTemplate } from './types';

const triggers: Record<string, string> = {
  tire_alert_level: 'Tire alert', tire_depth_threshold: 'Tread depth', scheduled_cron: 'Schedule', tire_eol_approaching: 'End of life', inspection_completed: 'Inspection',
};
const actions: Record<string, string> = {
  send_email: 'Email', send_whatsapp: 'WhatsApp', create_calendar_event: 'Calendar event', make_phone_call: 'Phone call', create_notification: 'Notification',
};
export const triggerLabel = (id: string, en: boolean) => (en ? triggers : TRIGGER_LABELS)[id] ?? (en ? 'Trigger' : 'Disparador');
export const actionLabel = (id: string, en: boolean) => (en ? actions : ACTION_LABELS)[id] ?? (en ? 'Action' : 'Acción');

export function displayTemplate(t: FlowTemplate, en: boolean): FlowTemplate {
  if (!en) return t;
  if (t.id === 'weekly-email') return { ...t, name: 'Weekly fleet report', description: 'Email a weekly summary of fleet tire health.', actionConfig: { ...t.actionConfig, subject: 'TirePro weekly fleet report' } };
  if (t.id === 'eol-calendar') return { ...t, name: 'End-of-life reminder', description: 'Create a calendar event as a tire nears its end of life.', actionConfig: { ...t.actionConfig, summary: 'Tire nearing end of life' } };
  if (t.id === 'depth-email') return { ...t, name: 'Tread-depth alert', description: 'Send an email when tread falls below your threshold.', actionConfig: { ...t.actionConfig, subject: 'Tread-depth alert: {{tire.placa}}' } };
  return t;
}
