import {buildAnnaBrief} from './anna-rules.mjs';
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
  render(button.dataset.week);
 });
}
render('current');
