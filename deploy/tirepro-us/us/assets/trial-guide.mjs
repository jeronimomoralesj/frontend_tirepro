const sizes = { small: '1–10 trucks', mid: '11–50 trucks', large: '51+ trucks' };
const records = {
  files: ['Spreadsheet or CSV', 'Start with a sample spreadsheet: truck ID, axle, tire position and inspection date.'],
  paper: ['Paper, photos or no records yet', 'Record a baseline inspection on a handful of trucks; no spreadsheet is needed to start.'],
  software: ['Fleet software or vendor reports', 'Start with a small export or vendor report. Keep your current fleet software in place.'],
};
const goals = {
  wear: ['Catch wear earlier', 'Track tread readings and make a weekly list of tires to recheck.'],
  cost: ['Measure tire cost per mile', 'Start with tires that have both mileage and cost records. Keep estimates separate from observed cost per mile.'],
  visibility: ['Know which tires need attention', 'Give each open issue an owner and check its status at the next weekly review.'],
};
const subject = 'TirePro US one-month trial request';
export function trialPlan({ size, records: source, goal }) {
  if (![size, source, goal].every(v => typeof v === 'string') ||
    !Object.hasOwn(sizes,size) || !Object.hasOwn(records,source) || !Object.hasOwn(goals,goal)) return null;
  const [recordLabel, recordStep] = records[source];
  const [goalLabel, goalStep] = goals[goal];
  return {
    steps: [
      size === 'small' ? 'Pick one yard and begin with the trucks you inspect most often.'
        : 'Pick one yard and a representative group of trucks for the first setup.',
      recordStep,
      goalStep,
    ],
    draft: ['Hi TirePro,', '', 'I’d like to request a free one-month trial for our U.S. fleet.', '',
      'First-yard fleet size: ' + sizes[size], 'Current records: ' + recordLabel, 'First goal: ' + goalLabel,
      '', 'Can you confirm how we can get started?', ''].join('\n'),
  };
}

export function initTrialGuide(section) {
  const q = sel => section.querySelector('[data-tp-trial' + sel + ']');
  const box = q(''), form = q('-form'), result = q('-result');
  if (!box || !form || !result) return;
  const pages = [...form.querySelectorAll('[data-tp-trial-page]')];
  const names = ['size', 'records', 'goal'];
  if (pages.length !== names.length) return;
  let page = 0;
  const draft = q('-draft'), status = q('-status'), next = q('-next');
  const hideError = () => { q('-error').hidden = true; };
  function showPage(focus) {
    result.hidden = true;
    form.hidden = false;
    hideError();
    pages.forEach((p, i) => { p.hidden = i !== page; });
    q('-step').textContent = 'Step ' + (page + 1) + ' of ' + pages.length;
    q('-back').hidden = page === 0;
    next.textContent = page === pages.length - 1 ? 'Get my plan' : 'Continue';
    if (focus) (pages[page].querySelector(':checked') || pages[page].querySelector('input')).focus();
  }
  function continueGuide() {
    if (!pages[page].querySelector(':checked')) {
      q('-error').hidden = false;
      pages[page].querySelector('input').focus();
      return;
    }
    if (page < pages.length - 1) { page += 1; showPage(true); return; }
    const plan = trialPlan(Object.fromEntries(new FormData(form)));
    if (!plan) { page = 0; showPage(true); return; }
    q('-plan').replaceChildren(...plan.steps.map(step => {
      const li = document.createElement('li'); li.textContent = step; return li;
    }));
    draft.value = plan.draft;
    q('-mail').href = 'mailto:info@tirepro.com.co?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(plan.draft);
    form.hidden = true;
    status.textContent = '';
    result.hidden = false;
    q('-result-heading').focus();
  }
  next.addEventListener('click', continueGuide);
  q('-back').addEventListener('click', () => { if (page > 0) { page -= 1; showPage(true); } });
  form.addEventListener('change', hideError);
  form.addEventListener('submit', e => { e.preventDefault(); continueGuide(); });
  q('-edit').addEventListener('click', () => { page = 0; showPage(true); });
  q('-copy').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(draft.value);
      status.textContent = 'Draft copied.';
    } catch {
      draft.focus(); draft.select();
      status.textContent = 'Copy the selected text to your clipboard.';
    }
  });
  showPage(false);
  box.hidden = false;
}
if (typeof document !== 'undefined') {
  const section = document.getElementById('trial-guide');
  if (section) initTrialGuide(section);
}
