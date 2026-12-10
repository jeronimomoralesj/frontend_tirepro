'use strict';
const viewLabels = {overview: 'Fleet overview', inspections: 'Inspections', costs: 'Tire costs', reports: 'Weekly tire report'};
const heading = document.getElementById('demo-heading');
document.querySelectorAll('[data-view]').forEach(button => button.addEventListener('click', () => {
 const view = button.dataset.view;
 document.querySelectorAll('[data-view]').forEach(b => b.setAttribute('aria-pressed', String(b === button)));
 document.querySelectorAll('[data-panel]').forEach(panel => { panel.hidden = panel.id !== view; });
 heading.textContent = viewLabels[view];
}));
const form = document.getElementById('cpm');
if (form) {
 const usd = new Intl.NumberFormat('en-US', {style:'currency',currency:'USD'});
 const digits = new Intl.NumberFormat('en-US');
 const p = new Intl.NumberFormat('en-US', {minimumFractionDigits:4,maximumFractionDigits:8});
 form.addEventListener('submit', event => {
  event.preventDefault();
  if (!form.reportValidity()) return;
  const data = new FormData(form);
  const cost = Number(data.get('tire')) + Number(data.get('retread'));
  const miles = Number(data.get('miles'));
  if (!Number.isFinite(cost) || !Number.isFinite(miles) || miles < 1 || cost < 0) return;
  const per = cost / miles;
  document.getElementById('cpm-result').textContent = '$' + p.format(per);
  document.getElementById('cpm-detail').textContent = digits.format(per * 100) + '¢ per mile · ' + usd.format(cost) + ' over ' + digits.format(miles) + ' miles';
 });
}
