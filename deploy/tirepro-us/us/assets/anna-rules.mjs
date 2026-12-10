const dayMs=86_400_000;
const day=d=>d.toISOString().slice(0,10);
const source=r=>({inspectionId:r.id,unit:r.unit,position:r.position,inspectionDate:r.date,state:r.state});
const byOldest=(a,b)=>a.date.localeCompare(b.date)||a.id-b.id;

export function buildAnnaBrief(records,now=new Date()){
  const asOf=now.toISOString(), end=day(now);
  const start=day(new Date(Date.parse(end+'T00:00:00Z')-6*dayMs));
  const known=records.filter(r=>r.date<=end);
  const weekly=known.filter(r=>r.date>=start);
  const completed=known.filter(r=>r.state==='closed'&&r.closedAt&&r.closedAt.slice(0,10)>=start&&Date.parse(r.closedAt)<=+now);
  const open=known.filter(r=>r.state==='open');
  const assigned=known.filter(r=>r.state==='assigned');
  const priorityLimit=8;
  const priorities=[...open.sort(byOldest),...assigned.sort(byOldest)].slice(0,priorityLimit).map(r=>({
    ...source(r),
    reason:r.state==='open'?'flagged_without_assignment':'assigned_without_recorded_closure',
    nextStep:r.state==='open'?'Review the recorded finding and assign an owner.':'Ask the owner for an update and verify the outcome before closing.'
  }));
  return {
    schemaVersion:1,
    mode:'rule-based-read-only',
    asOf,
    window:{startDate:start,endDate:end,timezone:'UTC',inclusive:true},
    facts:{
      inspectionsRecorded:weekly.length,
      distinctUnitsInRecords:new Set(weekly.map(r=>r.unit)).size,
      findingsFlagged:weekly.filter(r=>r.outcome==='review').length,
      closuresRecorded:completed.length,
      openBacklog:open.length,
      assignedBacklog:assigned.length,
      carryoverBacklog:[...open,...assigned].filter(r=>r.date<start).length
    },
    dataGaps:{
      inspectionDenominator:weekly.length,
      pressureNotRecorded:weekly.filter(r=>r.psi==null).length,
      observedCostPerMileUnavailable:weekly.filter(r=>r.costCents==null||r.miles==null||r.miles<=0).length,
      futureDatedExcluded:records.length-known.length
    },
    priorities,
    remainingPriorities:open.length+assigned.length-priorities.length,
    sources:{kind:'local-inspection-records',weeklyInspectionIds:weekly.map(r=>r.id),weeklyClosureInspectionIds:completed.map(r=>r.id)},
    limitations:['Uses recorded items only; there is no expected-inspection or complete fleet inventory denominator.',
      'Unassigned findings come first, then assigned findings, oldest first within each group. This is workflow order, not a safety or severity ranking.',
      'No roadworthiness decisions, predictive measurements, or automatic actions.']
  };
}

const r=(id,unit,position,date,outcome,state,tread,psi,costCents,miles,closedAt=null)=>({id,unit,position,date,outcome,state,tread,psi,costCents,miles,closedAt});
const common=[
 r(101,'TRK-008','Right drive','2026-11-30','review','assigned',8,95,null,null),
 r(102,'TRK-014','Left steer','2026-12-01','review','open',9,null,null,null),
 r(103,'TRL-021','Left trailer','2026-12-02','monitor','monitor',10,98,38500,42000),
 r(104,'TRK-017','Right drive','2026-11-24','review','closed',10,96,null,null,'2026-12-02T14:30:00Z')
];
export const weeks={
 earlier:{now:'2026-12-03T23:00:00Z',rows:common},
 current:{now:'2026-12-10T23:00:00Z',rows:[...common,
  r(105,'TRK-022','Right steer','2026-12-05','review','open',8,null,null,null),
  r(106,'TRK-014','Left steer','2026-12-09','monitor','monitor',9,97,52500,52900),
  r(107,'TRL-029','Left trailer','2026-12-07','review','closed',9,98,null,null,'2026-12-08T15:10:00Z'),
  r(108,'TRK-009','Left drive','2026-12-08','review','assigned',10,98,null,null)]}
};
