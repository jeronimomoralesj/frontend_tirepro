'use strict';
const tabs=[...document.querySelectorAll('[role="tab"]')];
function selectTab(current,focus=false){
 for(const tab of tabs){
  const active=tab===current;
  tab.setAttribute('aria-selected',String(active));
  tab.tabIndex=active?0:-1;
  document.getElementById(tab.getAttribute('aria-controls')).hidden=!active;
 }
 if(focus)current.focus();
}
for(const [index,tab] of tabs.entries()){
 tab.addEventListener('click',()=>selectTab(tab));
 tab.addEventListener('keydown',event=>{
  const routes={ArrowLeft:(index+tabs.length-1)%tabs.length,ArrowRight:(index+1)%tabs.length,Home:0,End:tabs.length-1};
  if(!Object.hasOwn(routes,event.key))return;
  event.preventDefault();selectTab(tabs[routes[event.key]],true);
 });
}
for(const link of document.querySelectorAll('[data-select-tab]')){
 link.addEventListener('click',()=>selectTab(document.getElementById('tab-'+link.dataset.selectTab)));
}
