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

const $=id=>document.getElementById(id);
const make=(tag,value,cls)=>{
 const el=document.createElement(tag);
 if(value!=null)el.textContent=value;
 if(cls)el.className=cls;
 return el;
};
const keys=['earlier','current'];
const brief=Object.fromEntries(keys.map(key=>[key,buildAnnaBrief(weeks[key].rows,new Date(weeks[key].now))]));
const current=brief.current;
const all=weeks.current.rows;
const byId=id=>all.find(row=>row.id===Number(id));
const fmt=date=>new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',timeZone:'UTC'}).format(new Date(date+'T00:00:00Z'));
const owner=r=>({assigned:'Shop lead',open:'Unassigned',closed:'Recorded closure',monitor:'No work item'})[r.state];
const cfg={
 activity:{categories:['Inspections','Flagged','Closures'],note:'Closures use the recorded closure date.'},
 backlog:{categories:['Unassigned','Assigned'],note:'Includes findings still open from previous weeks.'},
 gaps:{categories:['Missing pressure','Missing cost / mile'],note:'An inspection may count in both categories.'},
 cost:{categories:['Observed USD / mile'],money:true,note:'Recorded cost divided by observed miles, not a forecast or a fleet average.'}
};
function makeChart(topic,scope){
 const selected=scope==='both'?keys:[scope], data=[];
 for(const key of selected){
  const {facts:f,dataGaps:g}=brief[key];
  if(topic==='cost'){
    for(const r of weeks[key].rows.filter(row=>brief[key].sources.weeklyInspectionIds.includes(row.id)&&row.costCents!=null&&row.miles>0))data.push({key,sourceId:r.id,label:r.unit,values:[r.costCents/100/r.miles]});
  }else data.push({key,values:{
   activity:[f.inspectionsRecorded,f.findingsFlagged,f.closuresRecorded],
   backlog:[f.openBacklog,f.assignedBacklog],
   gaps:[g.pressureNotRecorded,g.observedCostPerMileUnavailable]
  }[topic]});
 }
 return data.length?buildChart(data,cfg[topic],scope):make('p','No complete cost-and-mile records for this week.');
}
function tile(label,value){
 const box=make('div',null,'fleet-metric');box.append(make('span',label),make('strong',value));return box;
}
function record(row){
 const item=make('details',null,'inline-record');item.id='sample-record-'+row.id;
 const label=make('summary');
 const itemName=make('span');
 itemName.append(make('strong',row.unit),make('small',row.position+' · '+fmt(row.date)));
 label.append(itemName,make('span',owner(row),'record-owner'));
 item.append(label);
 const body=make('p',`Tread: ${row.tread}/32 in. Pressure: ${row.psi==null?'not recorded':row.psi+' PSI'}.`);
 const context=make('p',row.state==='open'?'Review the finding and assign an owner.':row.state==='assigned'?'Assigned to the shop lead; no closure recorded.':row.state==='closed'?'Closure date: '+fmt(row.closedAt.slice(0,10))+'.':'Inspection record only.');
 item.append(body,context);return item;
}
function list(rows){
 const panel=make('div',null,'inline-records');
 for(const row of rows)panel.append(record(row));
 return panel;
}
const fleetButtons=document.querySelectorAll('[data-fleet-view]');
function renderFleet(view,source){
 const frame=$('fleet-panel');frame.replaceChildren();
 for(const button of fleetButtons)button.setAttribute('aria-pressed',String(button.dataset.fleetView===view));
 if(view==='overview'){
  const f=current.facts, cards=make('div',null,'fleet-metrics');
  cards.append(tile('Inspections',f.inspectionsRecorded),tile('Flagged',f.findingsFlagged),tile('Unassigned',f.openBacklog),tile('Recorded closures',f.closuresRecorded));
  const cols=make('div',null,'fleet-columns'), activity=make('div'), findings=make('div');
  activity.append(make('h3','Inspection activity'),makeChart('activity','both'));
  findings.append(make('h3','Needs attention'),list(current.priorities.map(x=>byId(x.inspectionId))));
  cols.append(activity,findings);frame.append(cards,cols);
 }else if(view==='inspections'){
  frame.append(make('h3',source?'Source inspections':'Inspection records'),list(source?all:current.sources.weeklyInspectionIds.map(byId)));
 }else if(view==='queue'){
  frame.append(make('h3','Open tire work'),list(current.priorities.map(x=>byId(x.inspectionId))));
 }else if(view==='cost'){
  const chart=make('div',null,'inline-cost-chart');
  chart.append(make('h3','Observed tire cost per mile'),makeChart('cost','both'));frame.append(chart);
 }
}
for(const b of fleetButtons)b.addEventListener('click',()=>renderFleet(b.dataset.fleetView));
renderFleet('overview');

const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const rail=$('fleet-tour'),cards=[...rail.querySelectorAll('.fleet-scene')],back=$('tour-back'),next=$('tour-next');
const stops=()=>cards.map(c=>Math.min(c.offsetLeft-cards[0].offsetLeft,rail.scrollWidth-rail.clientWidth));
let tourIndex=0;
function detectSlide(){
 const pos=rail.scrollLeft,start=stops();
 const best=start.reduce((index,x,i)=>Math.abs(x-pos)<Math.abs(start[index]-pos)+.02?i:index,0);
 tourIndex=best;
 $('tour-status').textContent=String(1+best).padStart(2,'0');
 back.disabled=pos<=2;next.disabled=pos>=rail.scrollWidth-rail.clientWidth-2;
 cards.forEach((card,i)=>card.classList.toggle('scene-active',i===best));
}
function move(step){
 const index=Math.max(0,Math.min(cards.length-1,tourIndex+step));
 rail.scrollTo({left:stops()[index],behavior:reduced.matches?'instant':'smooth'});
}
for(const button of rail.querySelectorAll('[data-story-step]')) button.addEventListener('click',()=>{
 const index=Number(button.dataset.storyStep);
 rail.scrollTo({left:stops()[index],behavior:reduced.matches?'instant':'smooth'});
 cards[index].querySelector('h3').setAttribute('tabindex','-1');
 cards[index].querySelector('h3').focus({preventScroll:true});
});
back.addEventListener('click',()=>move(-1));next.addEventListener('click',()=>move(1));
rail.addEventListener('scroll',detectSlide,{passive:true});
rail.addEventListener('keydown',event=>{
 if((event.target===rail||event.target.tagName==='H3')&&(event.key==='ArrowLeft'||event.key==='ArrowRight')){event.preventDefault();move(event.key==='ArrowLeft'?-1:1);}
});
window.addEventListener('resize',detectSlide);
detectSlide();

// One landing-level motion control; each section runs only while visible.
const motionControl=$('landing-motion');
let landingPaused=false;
let resumeMap=false;
const zoneUpdates=[];
for(const zone of document.querySelectorAll('[data-motion-zone]')){
 let visible=false;
 const update=()=>zone.toggleAttribute('data-running',visible&&!landingPaused&&!reduced.matches&&!document.hidden);
 const watch=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;update();},{threshold:.12});
 watch.observe(zone);
 zoneUpdates.push(update);
}
function updateLandingMotion(){
 document.documentElement.toggleAttribute('data-motion-paused',landingPaused||reduced.matches);
 motionControl.hidden=reduced.matches;
 motionControl.setAttribute('aria-pressed',String(landingPaused));
 motionControl.textContent=landingPaused?'Resume animations':'Pause animations';
 zoneUpdates.forEach(update=>update());
}
motionControl.addEventListener('click',()=>{
 landingPaused=!landingPaused;
 const map=document.querySelector('[data-fleet-live-map]');
 const mapButton=map?.querySelector('.tp-map-motion');
 if(landingPaused){
  resumeMap=map?.dataset.playing==='true';
  if(resumeMap)mapButton?.click();
 }else if(resumeMap&&map?.dataset.playing!=='true'){
  mapButton?.click();resumeMap=false;
 }
 updateLandingMotion();
});
reduced.addEventListener('change',updateLandingMotion);
document.addEventListener('visibilitychange',updateLandingMotion);
updateLandingMotion();
