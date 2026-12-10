const svgNS='http://www.w3.org/2000/svg';
const dom=(tag,text)=>{const n=document.createElement(tag);if(text)n.textContent=text;return n;};
const svg=(tag,props,caption)=>{const n=document.createElementNS(svgNS,tag);for(const [k,v] of Object.entries(props))n.setAttribute(k,String(v));if(caption)n.textContent=caption;return n;};
const short=key=>key==='earlier'?'Earlier':'Current';
const value=(v,money)=>money?'$'+v.toFixed(4):String(v);
export function buildChart(data,cfg,scope){
 const figure=dom('figure');figure.className='anna-chart';
 const money=Boolean(cfg.money), categories=cfg.categories, keys=[...new Set(data.map(r=>r.key))], both=scope==='both';
 const html=svg('svg',{viewBox:'0 0 390 210',role:'img','aria-label':categories.join(', ')+'. Exact values available below.'});
 const y0=160, x0=48, ht=130;
 const max=Math.max(...data.flatMap(r=>r.values),0);
 const top=money?(Math.ceil(max*1000)/1000||0.001):Math.max(4,Math.ceil(max/4)*4);
 for(let i=0;i<=4;i++){
  const y=y0-i*ht/4, tick=top*i/4;
  html.append(svg('line',{x1:x0,y1:y,x2:381,y2:y,class:'chart-grid'}));
  html.append(svg('text',{x:x0-6,y:y+4,'text-anchor':'end',class:'axis-number'},money?'$'+tick.toFixed(4):String(tick)));
 }
 const clusterCount=money?data.length:categories.length;
 const cluster=332/clusterCount;
 for(let j=0;j<clusterCount;j++){
  const left=x0+cluster*j;
  const rows=money?[data[j]]:data;
  const bw=Math.min(56,cluster/(rows.length+1.2)), padding=7;
  for(let i=0;i<rows.length;i++){
   const r=rows[i], v=money?r.values[0]:r.values[j], h=v/top*ht;
   const x=left+(cluster-(rows.length*bw+(rows.length-1)*padding))/2+i*(bw+padding);
   const colour=r.key==='earlier'&&both?'bar-b':'bar-a';
   html.append(svg('rect',{x,y:y0-Math.max(h,2),width:bw,height:Math.max(h,2),rx:4,class:colour}));
   html.append(svg('text',{x:x+bw/2,y:y0-Math.max(h,2)-7,'text-anchor':'middle',class:'bar-value'},value(v,money)));
  }
  const label=money?data[j].label:categories[j], x=left+cluster/2;
  const wrapped=label.length>15&&label.includes(' ');
  const words=wrapped?label.split(' '):[label], split=Math.ceil(words.length/2);
  html.append(svg('text',{x,y:y0+21,'text-anchor':'middle',class:'axis-label'},words.slice(0,split).join(' ')));
  if(wrapped)html.append(svg('text',{x,y:y0+35,'text-anchor':'middle',class:'axis-label'},words.slice(split).join(' ')));
  if(money&&both)html.append(svg('text',{x,y:y0+36,'text-anchor':'middle',class:'axis-label'},short(data[j].key)));
 }
 const cap=dom('figcaption',(both?'Earlier week (purple) · Current week (blue). ':'')+cfg.note);
 figure.append(html,cap);
 const details=dom('details');details.className='chart-data';
 details.append(dom('summary','View exact data'));
 const table=dom('table');table.className='chart-table';table.append(dom('caption',money?'Observed cost per mile in the sample':'Counts in the sample'));
 const thead=dom('thead'),header=dom('tr');
 for(const col of [...(money?['Unit','Week','Record']:['Week']),...categories]){const th=dom('th',col);th.scope='col';header.append(th);}
 thead.append(header);table.append(thead);
 const tbody=dom('tbody');
 for(const r of data){
  const tr=dom('tr');
  for(const txt of [...(money?[r.label,short(r.key),'#'+r.sourceId]:[short(r.key)]),...r.values.map(v=>value(v,money))])tr.append(dom('td',txt));
  tbody.append(tr);
 }
 table.append(tbody);details.append(table);figure.append(details);
 return figure;
}
