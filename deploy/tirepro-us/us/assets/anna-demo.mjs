import {buildAnnaBrief} from './anna-rules.mjs';
import {interpretQuestion,topics} from './anna-intent.mjs';
import {buildChart} from './anna-chart.mjs';
const r=(id,unit,position,date,outcome,state,tread,psi,costCents,miles,closedAt=null)=>({id,unit,position,date,outcome,state,tread,psi,costCents,miles,closedAt});
const common=[
 r(101,'TRK-008','Right drive','2026-11-30','review','assigned',8,95,null,null),
 r(102,'TRK-014','Left steer','2026-12-01','review','open',9,null,null,null),
 r(103,'TRL-021','Left trailer','2026-12-02','monitor','monitor',10,98,38500,42000),
 r(104,'TRK-017','Right drive','2026-11-24','review','closed',10,96,null,null,'2026-12-02T14:30:00Z')
];
const weeks={
 earlier:{now:'2026-12-03T23:00:00Z',rows:common},
 current:{now:'2026-12-10T23:00:00Z',rows:[...common,
  r(105,'TRK-022','Right steer','2026-12-05','review','open',8,null,null,null),
  r(106,'TRK-014','Left steer','2026-12-09','monitor','monitor',9,97,52500,52900),
  r(107,'TRL-029','Left trailer','2026-12-07','review','closed',9,98,null,null,'2026-12-08T15:10:00Z'),
  r(108,'TRK-009','Left drive','2026-12-08','review','assigned',10,98,null,null)]}
};
const $=id=>document.getElementById(id);
const el=(tag,txt)=>{const e=document.createElement(tag);e.textContent=txt;return e;};
const state={open:'Needs assignment',assigned:'Assigned',closed:'Recorded closure',monitor:'Record only'};
let selected='current', lastAnswer=null;
function render(week){
 const {rows,now}=weeks[week],b=buildAnnaBrief(rows,new Date(now)), f=b.facts, g=b.dataGaps;
 $('period').textContent=`${b.window.startDate} through ${b.window.endDate} (UTC, inclusive)`;
 $('facts').replaceChildren(el('p',`${f.inspectionsRecorded} inspections across ${f.distinctUnitsInRecords} recorded units · ${f.findingsFlagged} flagged · ${f.closuresRecorded} recorded closures.`), el('p',`Backlog: ${f.openBacklog} unassigned, ${f.assignedBacklog} assigned, including ${f.carryoverBacklog} from earlier weeks.`));
 $('gaps').replaceChildren(el('p',`Pressure missing on ${g.pressureNotRecorded} of ${g.inspectionDenominator} inspection records.`),el('p',`Observed cost per mile unavailable on ${g.observedCostPerMileUnavailable} of ${g.inspectionDenominator} records.`));
 $('priorities').replaceChildren();
 for(const p of b.priorities){
  const item=el('li',''),link=el('a',`${p.unit} · ${p.position} · #${p.inspectionId}`);
  link.href='#inspection-'+p.inspectionId;
  link.addEventListener('click',()=>$('inspection-'+p.inspectionId)?.focus());
  item.append(link,el('p',p.nextStep));$('priorities').append(item);
 }
 const ids=new Set([...b.sources.weeklyInspectionIds,...b.sources.weeklyClosureInspectionIds,...b.priorities.map(p=>p.inspectionId)]);
 $('source').replaceChildren();
 for(const record of rows.filter(r=>ids.has(r.id))){
  const item=el('article','');item.id='inspection-'+record.id;item.tabIndex=-1;
  item.append(el('h3',`#${record.id} · ${record.unit} · ${record.position}`),el('p',`${record.date} · ${record.tread}/32 in · ${record.psi===null?'Pressure not recorded':record.psi+' PSI'} · ${state[record.state]}`));
  $('source').append(item);
 }
}
for(const button of document.querySelectorAll('[data-week]')){
 button.addEventListener('click',()=>{
  for(const other of document.querySelectorAll('[data-week]'))other.setAttribute('aria-pressed',String(button===other));
  selected=button.dataset.week;
  render(selected);
  if(lastAnswer){
   lastAnswer={...lastAnswer,scope:selected};
   showAnswer(lastAnswer);
  }
 });
}
const asBrief=key=>buildAnnaBrief(weeks[key].rows,new Date(weeks[key].now));
const weekName=k=>k==='current'?'Current sample week':'Earlier sample week';
const ordered=['earlier','current'];
const unique=(ids)=>[...new Set(ids)];
function chartData(topic,scope){
 const keys=scope==='both'?ordered:[scope], data=[], sources={};
 for(const key of keys){
  const week=weeks[key], b=asBrief(key),f=b.facts,g=b.dataGaps;
  if(topic==='activity'){
   data.push({key,label:weekName(key),values:[f.inspectionsRecorded,f.findingsFlagged,f.closuresRecorded]});
   sources[key]=unique([...b.sources.weeklyInspectionIds,...b.sources.weeklyClosureInspectionIds]);
  }else if(topic==='backlog'){
   data.push({key,label:weekName(key),values:[f.openBacklog,f.assignedBacklog]});
   sources[key]=b.priorities.map(p=>p.inspectionId);
  }else if(topic==='gaps'){
   data.push({key,label:weekName(key),values:[g.pressureNotRecorded,g.observedCostPerMileUnavailable],denominator:g.inspectionDenominator});
   sources[key]=b.sources.weeklyInspectionIds;
  }else if(topic==='cost'){
   const rows=week.rows.filter(r=>b.sources.weeklyInspectionIds.includes(r.id)&&r.costCents!=null&&r.miles>0);
   for(const r of rows)data.push({key,label:r.unit,values:[r.costCents/100/r.miles],sourceId:r.id});
   sources[key]=rows.map(r=>r.id);
  }
 }
 return {data,sources};
}
const configs={
 activity:{categories:['Inspections','Flagged','Closures'],note:'Closures use the recorded closure date, independent of the original inspection date.'},
 backlog:{categories:['Unassigned','Assigned'],note:'Counts include carryover. Assignment is not repair verification, and chart order does not indicate severity.'},
 gaps:{categories:['Missing pressure','Missing cost / mile'],note:'Counts are per recorded inspection. An inspection may count in both categories.'},
 cost:{categories:['Observed USD / mile'],note:'Each bar is one recorded cost-and-mile observation, not a fleet average or forecast. Unavailable readings are excluded.',money:true}
};
function addSourceLinks(holder,sources){
 const other=$('comparison-records');other.replaceChildren();
 $('comparison-sources').hidden=true;
 for(const [week,ids] of Object.entries(sources)){
  for(const id of ids){
   const record=weeks[week].rows.find(r=>r.id===id);
   if(!record)continue;
   const existing=week===selected&&$('inspection-'+id);
   const target=existing?'inspection-'+id:`comparison-${week}-${id}`;
   if(!existing){
    const item=el('article','');item.id=target;item.tabIndex=-1;
    item.append(el('h4',`#${id} · ${record.unit} · ${record.position}`),el('p',`${record.date} · ${record.tread}/32 in · ${record.psi===null?'Pressure not recorded':record.psi+' PSI'} · ${state[record.state]}`));
    other.append(item);$('comparison-sources').hidden=false;
   }
   const link=el('a',`#${id} · ${week==='current'?'current':'earlier'}`);link.href='#'+target;
   link.addEventListener('click',()=>$(target)?.focus());
   holder.append(link);
  }
 }
}
function showAnswer(answer){
 const {topic,scope}=answer;
 const {data,sources}=chartData(topic,scope);
 const cfg=configs[topic];
 const card=el('section','');card.className='anna-answer';card.setAttribute('aria-label','Anna’s answer');
 const badge=el('span','Anna · Read-only sample');badge.className='answer-chip';
 const title=el('h3',topics[topic]);
 const periods=(scope==='both'?ordered:[scope]).map(key=>{
  const window=asBrief(key).window;
  return `${weekName(key)}: ${window.startDate} through ${window.endDate}`;
 });
 card.append(badge,title,el('p',periods.join(' · ')+' (UTC).'));
 if(topic==='gaps')card.append(el('p',data.map(r=>`${r.label}: ${r.denominator} inspection records.`).join(' ')));
 if(data.length) card.append(buildChart(data,cfg,scope));
 else card.append(el('p','No complete cost-and-mile observations for the selected sample week.'));
 const list=el('div','');list.className='answer-sources';list.setAttribute('aria-label','Source inspections for this answer');
 addSourceLinks(list,sources);
 if(list.childElementCount)card.append(list);
 $('anna-answer').replaceChildren(card);
}
function ask(question){
 const result=interpretQuestion(question,lastAnswer);
 const feedback=$('anna-feedback');
 if(result.error){
  feedback.textContent=result.error;feedback.setAttribute('data-clarify','');
  $('anna-answer').replaceChildren();$('comparison-records').replaceChildren();$('comparison-sources').hidden=true;
  return;
 }
 feedback.textContent=`Showing ${topics[result.topic].toLowerCase()} from fictional records.`;feedback.removeAttribute('data-clarify');
 lastAnswer={...result,scope:result.scope||selected};
 showAnswer(lastAnswer);
}
$('anna-question').addEventListener('submit',e=>{e.preventDefault();ask($('question').value);});
for(const chip of document.querySelectorAll('[data-question]')){
 chip.addEventListener('click',()=>{
  $('question').value=chip.dataset.question;
  lastAnswer=null;
  ask(chip.dataset.question);
 });
}
render(selected);
lastAnswer={topic:'activity',scope:selected};
showAnswer(lastAnswer);
