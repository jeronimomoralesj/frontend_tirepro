export const topics={activity:'Inspection activity',backlog:'Unresolved findings',gaps:'Missing data',cost:'Observed cost per mile'};
const back=/\b(backlog|unresolved|open (?:items|findings|issues|alerts)|open|follow up|followup|pending|handoffs?|assign(?:ed|ments?)?|unassigned|(?:who|what) needs attention|pendientes?|sin asignar|seguimiento)\b/;
const gap=/\b(missing|gaps?|coverage|completeness|incomplete|faltan?|faltantes?|datos incompletos)\b/;
const cost=/\b(cost|costs|cpm|spend|spent|costos?|gasto|per mile|por milla)\b/;
const activity=/\b(activity|inspections?|closures?|closed|completed|flagged|briefing|actividad|inspecciones?|cierres?)\b/;
const text=q=>q.normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase().replace(/[^a-z0-9\s]/g,' ').replace(/\s+/g,' ').trim();
export function interpretQuestion(q,last=null){
 const t=text(String(q||'').slice(0,160));
 if(!t)return {error:'Ask about inspections, unresolved findings, missing data, or observed cost per mile.'};
 const blocked=/\b(safe to drive|safe to run|safe|unsafe|roadworth\w*|compliance|legal|dot limit|recommended psi|inflate|deflate|minimum depth|replacement threshold|should i replace|should we replace|must i replace|give me a safety|seguro|seguridad|legalidad)\b/;
 if(blocked.test(t))return {error:'This demo does not assess safety, tire condition, or compliance. Have a qualified person verify the source inspection and your fleet policy.'};
 if(/^(?:please )?(?:send|email|assign|close|delete|remove|edit|upload|log|create|export|enviar|asigna|cierra|borra|sube)\b/.test(t))return {error:'The sample is read-only. Ask what’s unassigned or already recorded; Anna cannot make changes or send messages.'};
 if(/\b(?:q[1-4]|month|year|ytd|tomorrow|yesterday|daily|today|quarter|\d{4} \d{2} \d{2}|january|february|march|april|june|july|august|september|october|november|december|enero|junio|mes|ano|ayer|manana|last 30|last 90)\b/.test(t))return {error:'This demo has two fixed sample weeks only. Ask about the current sample week, the earlier sample week, or both.'};
 const earlier=/\b(earlier|previous|prior|last week|week before|older|pasada|anterior)\b/.test(t);
 const current=/\b(current|this week|latest|esta semana|actual)\b/.test(t);
 const compare=/\b(compare|comparison|versus|vs|both weeks|difference|comparemos|compara|ambas semanas|ambas|cambio)\b/.test(t)||(earlier&&current);
 // An explicit completeness request takes priority over the field it mentions.
 const picked=gap.test(t)?['gaps']:[
  ...(cost.test(t)?['cost']:[]),...(back.test(t)?['backlog']:[]),...(activity.test(t)?['activity']:[])
 ];
 if(picked.length>1)return {error:'That mentions more than one topic. Pick one below, or ask for one topic across both weeks.'};
 const topical=picked[0]||((earlier||current||compare||/\b(same|again|the other|and now|chart|graph|grafica|igual|otra)\b/.test(t))?last?.topic:null);
 if(!topical)return {error:'I couldn’t match that to the sample. Try inspections, unresolved findings, missing data, or observed cost per mile.'};
 const unitMatch=t.match(/\b((?:trk|trl) \d{3})\b/);
 // No per-vehicle report: the sample is intentionally aggregate and bounded.
 if(unitMatch)return {error:'This demo reports by sample week, not by a selected vehicle. You can open individual inspections below.'};
 return {topic:topical,scope:compare?'both':earlier?'earlier':current?'current':last?.scope||null};
}
