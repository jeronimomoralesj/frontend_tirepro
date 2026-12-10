'use strict';
const tabs=[...document.querySelectorAll('[role="tab"]')];
const walkthrough=document.getElementById('walkthrough');
const status=document.getElementById('walkthrough-status');
const demo=document.getElementById('demo');
const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
let timer=null, playing=false;
function selectTab(current,focus=false){
 for(const tab of tabs){
  const active=tab===current;
  tab.setAttribute('aria-selected',String(active));
  tab.tabIndex=active?0:-1;
  document.getElementById(tab.getAttribute('aria-controls')).hidden=!active;
 }
 if(focus)current.focus();
}
function stop(message=''){
 if(timer!==null){clearTimeout(timer);timer=null;}
 playing=false;
 demo.classList.remove('walkthrough-playing');
 walkthrough.textContent=reduced.matches?'Next demo view':'Play walkthrough';
 status.textContent=message;
}
function showStep(index){
 selectTab(tabs[index]);
 status.textContent=`${index+1} of ${tabs.length}: ${tabs[index].textContent.trim()}`;
}
function play(index){
 showStep(index);
 timer=setTimeout(()=>{
  if(index+1<tabs.length)play(index+1);
  else stop('Walkthrough complete');
 },4000);
}
walkthrough.hidden=false;
stop();
walkthrough.addEventListener('click',()=>{
 if(playing){stop('Walkthrough stopped');return;}
 if(reduced.matches){
  const index=tabs.findIndex(tab=>tab.getAttribute('aria-selected')==='true');
  showStep((index+1)%tabs.length);
  return;
 }
 playing=true;
 walkthrough.textContent='Stop walkthrough';
 demo.classList.add('walkthrough-playing');
 play(0);
});
demo.addEventListener('focusin',event=>{
 if(playing&&event.target!==walkthrough)stop('Walkthrough stopped');
});
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
window.addEventListener('pagehide',()=>stop());
reduced.addEventListener('change',()=>stop());
for(const [index,tab] of tabs.entries()){
 tab.addEventListener('click',()=>{stop();selectTab(tab);});
 tab.addEventListener('keydown',event=>{
  const routes={ArrowLeft:(index+tabs.length-1)%tabs.length,ArrowRight:(index+1)%tabs.length,Home:0,End:tabs.length-1};
  if(!Object.hasOwn(routes,event.key))return;
  event.preventDefault();stop();selectTab(tabs[routes[event.key]],true);
 });
}
for(const link of document.querySelectorAll('[data-select-tab]')){
 link.addEventListener('click',()=>{stop();selectTab(document.getElementById('tab-'+link.dataset.selectTab));});
}
