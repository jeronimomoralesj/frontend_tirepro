"use strict";

const byId = (id) => document.getElementById(id);
const icon = (name) => '<svg aria-hidden="true"><use href="#i-' + name + '"/></svg>';
const integer = new Intl.NumberFormat("en-US");
const dollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const cpm = (c, m) => m > 0 ? "$" + (c / m).toFixed(3) : "—";
const yards = { north: "North Yard" };
const spendRows = [
  { date: "Nov 19", miles: 28900, spent: 712 },
  { date: "Nov 26", miles: 29800, spent: 649 },
  { date: "Dec 3", miles: 29500, spent: 655 },
  { date: "Dec 10", miles: 30000, spent: 600 },
];
const jobs = [
  { id:"j105", source:"#105", asset:"TRK-022", yard:"north", title:"Assign flagged steer inspection", spot:"Right steer", owner:"Unassigned", due:"Current week", kind:"high", earlier:false, recorded:"Dec 5", note:"The inspection was flagged and its pressure reading is missing. Assign an owner to review the record." },
  { id:"j108", source:"#108", asset:"TRK-009", yard:"north", title:"Check closure evidence", spot:"Left drive", owner:"Shop lead", due:"Current week", kind:"waiting", earlier:false, recorded:"Dec 8", note:"An owner was assigned, but there is no recorded closure for this finding." },
  { id:"j102", source:"#102", asset:"TRK-014", yard:"north", title:"Assign prior steer finding", spot:"Left steer", owner:"Unassigned", due:"Carryover", kind:"high", earlier:true, recorded:"Dec 1", note:"Earlier inspection is still unassigned and its pressure was not recorded. A later inspection is a separate record, not a closure." },
  { id:"j101", source:"#101", asset:"TRK-008", yard:"north", title:"Follow up on assigned finding", spot:"Right drive", owner:"Shop lead", due:"Carryover", kind:"waiting", earlier:true, recorded:"Nov 30", note:"This assigned finding is still missing recorded closure evidence." },
];
const inspections = {
 current:[
  { asset:"TRK-014", yard:"north", source:"#106", spot:"Left steer", date:"Dec 9", state:"Record only", tone:"done" },
  { asset:"TRK-009", yard:"north", source:"#108", spot:"Left drive", date:"Dec 8", state:"Flagged", tone:"review" },
  { asset:"TRL-029", yard:"north", source:"#107", spot:"Left trailer", date:"Dec 7", state:"Flagged", tone:"review" },
  { asset:"TRK-022", yard:"north", source:"#105", spot:"Right steer", date:"Dec 5", state:"Flagged", tone:"high" },
 ],
 earlier:[
  { asset:"TRL-021", yard:"north", source:"#103", spot:"Left trailer", date:"Dec 2", state:"Record only", tone:"done" },
  { asset:"TRK-014", yard:"north", source:"#102", spot:"Left steer", date:"Dec 1", state:"Flagged", tone:"high" },
  { asset:"TRK-008", yard:"north", source:"#101", spot:"Right drive", date:"Nov 30", state:"Flagged", tone:"review" },
 ],
};
const closures = { current:[{ asset:"TRL-029", source:"#107", date:"Dec 8" }], earlier:[{ asset:"TRK-017", source:"#104", date:"Dec 2" }] };
const views = {
  overview:["Overview","Fleet overview","See what needs attention, who owns it, and what your tires are costing you."],
  inspections:["Inspections","Inspection records","See what was submitted, which wheel positions are missing, and what was flagged."],
  queue:["Work queue","Work queue","Prioritize follow-up, check ownership, and mark a sample report reviewed."],
  cost:["Cost per mile","Cost per mile","Compare observed tire spend with recorded miles. Estimates stay out of the actuals."],
};
const displayKinds = { high:"Priority", review:"Review", waiting:"Waiting", done:"Reviewed" };
let currentView = "overview";
let filterState = "all";
let reviewed = new Set();
let activeItem = null;
let lastTrigger = null;
let detail = byId("detail");

function report() {
  const unit = byId("unit").value;
  const period = byId("range").value;
  const rows = spendRows;
  const totals = rows.reduce((s,r) => ({ miles:s.miles+r.miles, spent:s.spent+r.spent }), { miles:0,spent:0 });
  return { rows, totals, unit, period };
}
const matches = (x, unit) => unit === "all" || x.asset.startsWith(unit);
const kind = (job) => reviewed.has(job.id) ? "done" : job.kind;
const badge = (tone, label) => '<span class="status-pill ' + tone + '">' + label + '</span>';
const metric = (glyph,tone,hint,label,val,sub) => '<article class="metric"><div class="metric-top"><span class="metric-icon ' + tone + '">' + icon(glyph) + '</span><span>' + hint + '</span></div><p class="metric-label">' + label + '</p><div class="metric-val">' + val + '</div><p class="metric-sub">' + sub + '</p></article>';
function metrics(r) {
  const records = inspections[r.period].filter(i => matches(i,r.unit));
  const flagged = records.filter(i => i.state === "Flagged").length;
  const closed = closures[r.period].filter(i => matches(i,r.unit));
  const open = jobs.filter(j => matches(j,r.unit) && (r.period === "current" || j.earlier) && !reviewed.has(j.id)).length;
  return '<section class="metrics" aria-label="Fleet metrics">' +
    metric("clipboard","","Recorded","Inspections",records.length,"North Yard · selected period") +
    metric("list","orange","Recorded","Flagged findings",flagged,"Flagged in the inspection records") +
    metric("check","green","Recorded","Closures",closed.length,closed.length ? closed[0].source + " · recorded " + closed[0].date : "None in this selection") +
    metric("clock","purple","Sample","Unreviewed backlog",open,"Includes items from prior weeks") +
    "</section>";
}
function chart(rows) {
  const low=.015, high=.030, y = (val) => Math.round(160 - ((val-low)/(high-low)) * 128);
  const points = rows.map(({spent,miles},i) => [Math.round(55 + i * 428 / (rows.length-1)), y(spent / miles)]);
  const line = points.map(([x,y]) => x + "," + y).join(" ");
  const grid = [.030,.025,.020,.015].map(v => '<line class="gridline" x1="55" x2="483" y1="'+y(v)+'" y2="'+y(v)+'"/><text x="0" y="'+(y(v)+4)+'">$'+v.toFixed(3)+'</text>').join("");
  const xLabels = rows.map((r,i) => (rows.length < 5 || i%2===0) ? '<text x="'+points[i][0]+'" y="188" text-anchor="middle">'+r.date+'</text>' : '').join("");
  return '<svg class="chart-symbol" viewBox="0 0 520 201" role="img" aria-label="Observed cost per mile: ' + rows.map(r => r.date + " " + cpm(r.spent,r.miles)).join(", ") + '">' + grid +
    '<polygon class="fill" points="55,160 ' + line + ' 483,160"/><polyline class="line" points="' + line + '"/>' +
    points.map(([x,y]) => '<circle class="point" cx="'+x+'" cy="'+y+'" r="4.5"/>').join("") + xLabels + '</svg>';
}
const go = (to,label) => '<button type="button" class="action-link" data-go="'+to+'">'+label+icon("arrow")+'</button>';
function costPanel(r, full) {
  const latest = r.rows[r.rows.length-1];
  return '<section class="panel"><div class="panel-head"><div><h2>Observed tire cost per mile</h2><p>Separate cost example · recorded spend ÷ miles</p></div><span class="soft">USD / mi</span></div>' +
    '<div class="chart-summary"><strong>' + (latest.spent / latest.miles).toLocaleString("en-US",{style:"currency",currency:"USD",minimumFractionDigits:4,maximumFractionDigits:4}) + '</strong><span class="soft">Latest '+"week"+'</span></div>' +
    chart(r.rows) + '<div class="chart-foot"><span class="legend"><i></i> Observed USD per mile</span>' + (full ? '<span class="small-note">Synthetic spend and odometer data</span>' : go("cost","See cost breakdown")) + '</div></section>';
}
function workItem(j) {
  const state = kind(j);
  return '<button type="button" class="work-item" data-item="'+j.id+'"><span class="task-icon '+state+'">'+icon(state==="done"?"check":"clock")+'</span><span><strong>'+j.title+'</strong><small>'+j.asset+' · '+j.source+' · '+j.owner+'</small></span>'+badge(state,displayKinds[state])+'</button>';
}
function queuePanel(r, full) {
  let rows = jobs.filter(j => matches(j,r.unit) && (r.period === "current" || j.earlier));
  if (!full) rows = rows.filter(j => kind(j)!=="done").slice(0,4);
  if (full && filterState !== "all") rows = rows.filter(j => filterState==="open" ? kind(j)!=="done" : kind(j)==="done");
  const controls = full ? '<label class="queue-control">Status <select id="work-status"><option value="all">All statuses</option><option value="open">Open</option><option value="done">Reviewed</option></select></label>' : '<span class="soft">North Yard</span>';
  return '<section class="panel"><div class="panel-head"><div><h2>'+(full?"Follow-up list":"Needs attention")+'</h2><p>Assigned and unassigned sample findings</p></div>'+controls+'</div><div class="work-items">'+
    (rows.length ? rows.map(workItem).join("") : '<p class="empty">No items match these filters.</p>')+'</div>'+
    (!full ? '<div class="work-footer">'+go("queue","Open work queue")+'</div>' : '<p class="small-note">“Reviewed” acknowledges the sample item only. It is not a service decision.</p>')+'</section>';
}
function inspectionPanel(r,full) {
  const rows = inspections[r.period].filter(i => matches(i,r.unit)).slice(0, full ? inspections[r.period].length : 4);
  return '<section class="panel full"><div class="panel-head"><div><h2>'+(full?"Recent inspection records":"Recent inspections")+'</h2><p>From the same fictional North Yard records as the Ana demo.</p></div>'+(full ? '' : go("inspections","See inspections"))+'</div>'+
    '<div aria-hidden="true" class="record record-labels"><span>Asset</span><span>Yard</span><span>Submitted</span><span>Status</span></div><ul class="list">'+
    (rows.length ? rows.map(i => '<li class="record"><span><strong>'+i.asset+' · '+i.source+'</strong><small>'+i.spot+'</small></span><span>'+yards[i.yard]+'</span><time>'+i.date+'</time><span>'+badge(i.tone,i.state)+'</span></li>').join("") : '<li class="empty">No inspection records match these filters.</li>')+'</ul></section>';
}
function ledger(r) {
  return '<section class="panel"><div class="panel-head"><div><h2>Cost breakdown</h2><p>Independent fleet-wide example. Inspection filters do not change these amounts.</p></div></div>'+
    '<div aria-hidden="true" class="cost-record cost-labels"><span>Ending</span><span>Tire spend</span><span>Miles</span><span>USD / mi</span></div><ul class="list">'+
    r.rows.map(i => '<li class="cost-record numeric"><strong>'+i.date+'</strong><span>'+dollars.format(i.spent)+'</span><span>'+integer.format(i.miles)+'</span><span>'+cpm(i.spent,i.miles)+'</span></li>').join("")+'</ul>'+
    '<p class="notice">'+dollars.format(r.totals.spent)+' ÷ '+integer.format(r.totals.miles)+' miles = <strong>'+cpm(r.totals.spent,r.totals.miles)+' per mile</strong> for this period. Latest example: $400 new + $200 retreads on 30,000 mi = <strong>$0.0200/mi</strong>. No projections included.</p></section>';
}
function render() {
  const r = report();
  const content = byId("content");
  byId("filter-bar").hidden = currentView === "cost";
  byId("breadcrumb").textContent = views[currentView][0];
  byId("page-title").textContent = views[currentView][1];
  byId("page-subtitle").textContent = views[currentView][2];
  document.querySelectorAll("[data-view]").forEach(btn => {
    if (btn.dataset.view === currentView) btn.setAttribute("aria-current","page"); else btn.removeAttribute("aria-current");
  });
  if (currentView === "overview") content.innerHTML = metrics(r) + '<div class="overview-grid">'+costPanel(r,false)+queuePanel(r,false)+inspectionPanel(r,false)+'</div>';
  if (currentView === "inspections") content.innerHTML = metrics(r) + inspectionPanel(r,true);
  if (currentView === "queue") {
    content.innerHTML = queuePanel(r,true);
    byId("work-status").value = filterState;
    byId("work-status").addEventListener("change", (event) => {
      filterState = event.target.value;
      render();
      byId("work-status").focus();
      byId("status").textContent = 'Work queue filtered. ' + document.querySelectorAll("[data-item]").length + ' visible items.';
    });
  }
  if (currentView === "cost") content.innerHTML = '<div class="overview-grid">'+costPanel(r,true)+ledger(r)+'</div>';
}
function openView(view) {
  if (!Object.hasOwn(views,view)) return;
  currentView = view;
  render();
  byId("page-title").focus();
}
function openDetail(j, trigger) {
  activeItem = j;
  lastTrigger = trigger;
  byId("detail-title").textContent = j.title;
  byId("detail-body").innerHTML = '<dl class="detail-pairs"><div><dt>Asset</dt><dd>'+j.asset+' · '+yards[j.yard]+'</dd></div>'+
    '<div><dt>Position</dt><dd>'+j.spot+'</dd></div><div><dt>Assigned to</dt><dd>'+j.owner+'</dd></div><div><dt>Due</dt><dd>'+j.due+'</dd></div></dl>'+
    '<p>'+j.note+'</p><p class="notice">Logged '+j.recorded+'. This sample doesn’t make service decisions or change fleet records.</p>';
  byId("mark-reviewed").disabled = reviewed.has(j.id);
  byId("mark-reviewed").textContent = reviewed.has(j.id) ? "Already reviewed" : "Mark reviewed";
  detail.showModal();
  byId("close-detail").focus();
}
document.querySelector(".nav").addEventListener("click",(e)=>{
  const button=e.target.closest("[data-view]");
  if(button) openView(button.dataset.view);
});
byId("content").addEventListener("click",(e)=>{
  const g=e.target.closest("[data-go]");
  if(g) {openView(g.dataset.go);return;}
  const b=e.target.closest("[data-item]");
  if(b) {
    const item=jobs.find(j=>j.id===b.dataset.item);
    if(item) openDetail(item,b);
  }
});
for(const id of ["unit","range"]) byId(id).addEventListener("change",()=>{
  render();
  byId("status").textContent = "Showing "+byId("unit").selectedOptions[0].textContent+", "+byId("range").selectedOptions[0].textContent+".";
});
for (const id of ["close-detail","close-detail-secondary"]) byId(id).addEventListener("click",()=>detail.close());
detail.addEventListener("close",()=>{
  activeItem=null;
  if (lastTrigger?.isConnected) lastTrigger.focus();
  else byId("page-title").focus();
  lastTrigger=null;
});
byId("mark-reviewed").addEventListener("click",()=>{
  if (!activeItem) return;
  reviewed.add(activeItem.id);
  byId("status").textContent = activeItem.asset + " sample item marked reviewed.";
  detail.close();
  render();
});
function readViewLink(focus = false) {
 const view=location.hash.slice(1);
 if (Object.hasOwn(views,view)) {
   if (focus) openView(view);
   else currentView=view;
 }
}
readViewLink();
window.addEventListener("hashchange",()=>readViewLink(true));
render();
