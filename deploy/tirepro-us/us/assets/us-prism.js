'use strict';
const toggle=document.querySelector('.menu-toggle');
const navigation=document.getElementById('main-nav');
const smallNav=matchMedia('(max-width:800px)');
function closeNav(){toggle.setAttribute('aria-expanded','false');}
toggle.hidden=false;
toggle.addEventListener('click',()=>toggle.setAttribute('aria-expanded',String(toggle.getAttribute('aria-expanded')!=='true')));
navigation.addEventListener('click',event=>{
 if(smallNav.matches&&event.target.closest('a'))closeNav();
});
document.addEventListener('keydown',event=>{
 if(event.key==='Escape'&&toggle.getAttribute('aria-expanded')==='true'){closeNav();toggle.focus();}
});
smallNav.addEventListener('change',closeNav);
