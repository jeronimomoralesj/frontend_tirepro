import {buildChart} from './anna-chart.mjs';
import {buildAnnaBrief,weeks} from './anna-rules.mjs';
const toggle=document.querySelector('.menu-toggle');
const navigation=document.getElementById('main-nav');
const smallNav=matchMedia('(max-width:940px)');
const belowNav=[document.querySelector('main'),document.querySelector('footer')];
function navOpen(open){
 toggle.setAttribute('aria-expanded',String(open));
 document.body.classList.toggle('nav-open',open);
 for(const area of belowNav)area.inert=open;
}
toggle.hidden=false;
toggle.addEventListener('click',()=>navOpen(toggle.getAttribute('aria-expanded')!=='true'));
navigation.addEventListener('click',event=>{
 if(!smallNav.matches)return;
 const link=event.target.closest('a');
 if(!link)return;
 navOpen(false);
 if(link.hash && link.pathname===location.pathname) {
   const section=document.getElementById(link.hash.slice(1));
   if(section){section.tabIndex=-1;section.focus({preventScroll:true});}
 }
});
document.addEventListener('keydown',event=>{
 if(event.key==='Escape'&&toggle.getAttribute('aria-expanded')==='true'){navOpen(false);toggle.focus();}
});
smallNav.addEventListener('change',()=>navOpen(false));

const brief={};
for(const key of ['earlier','current']){
 const {rows,now}=weeks[key];brief[key]=buildAnnaBrief(rows,new Date(now));
}
const f=brief.current.facts,p=brief.earlier.facts;
const records=weeks.current.rows.filter(r=>brief.current.sources.weeklyInspectionIds.includes(r.id)&&r.costCents!=null&&r.miles>0);
const sections={
 activity:{
  question:'How did inspections change?',
  reply:`${f.inspectionsRecorded} inspections were recorded this week, compared with ${p.inspectionsRecorded} last week.`,
  data:[{key:'earlier',values:[p.inspectionsRecorded,p.findingsFlagged,p.closuresRecorded]},{key:'current',values:[f.inspectionsRecorded,f.findingsFlagged,f.closuresRecorded]}],
  cfg:{categories:['Inspections','Flagged','Closures'],note:'Closures are counted by their recorded closure date.'},scope:'both'},
 work:{
  question:'Which findings need an owner?',
  reply:`${f.openBacklog} findings are unassigned, and ${f.assignedBacklog} already have an owner. An assignment is not a repair.`,
  data:[{key:'current',values:[f.openBacklog,f.assignedBacklog]}],
  cfg:{categories:['Unassigned','Assigned'],note:'Includes findings still open from previous weeks.'},scope:'current'},
 cost:{
  question:'What did this tire cost per mile?',
  reply:`The ${records[0].unit} record logs $${records[0].costCents/100} over ${records[0].miles.toLocaleString('en-US')} miles.`,
  data:records.map(r=>({key:'current',sourceId:r.id,label:r.unit,values:[r.costCents/100/r.miles]})),
  cfg:{categories:['Observed USD / mile'],note:'A recorded observation, not a fleet average or forecast.',money:true},scope:'current'}
};
const buttons=document.querySelectorAll('[data-preview]');
function show(key){
 const {question,reply,data,cfg,scope}=sections[key];
 const target=document.getElementById('ana-reply');
 const heading=document.createElement('h3');heading.textContent=question;
 const answer=document.createElement('p');answer.textContent=reply;
 heading.classList.add('ana-reveal');answer.classList.add('ana-reveal');
 target.replaceChildren(heading,answer);
 document.getElementById('ana-graph').replaceChildren(buildChart(data,cfg,scope));
 for(const button of buttons)button.setAttribute('aria-pressed',String(button.dataset.preview===key));
}
for(const button of buttons)button.addEventListener('click',()=>show(button.dataset.preview));
show('activity');
