// mortality-causes.jsx — the cause-of-death tree, shared by the desktop registration dialog
// (screens/fish-biology.jsx) and the mobile registration sheet. ONE list for both surfaces:
// a cause an operator can pick in the field must exist in the control room's report.
// "Destruction / culling" covers fish the farm unalives deliberately — it is not mortality by
// the same route as disease, but it must be registerable and reportable.
const DF_CAUSE_TREE = [
  { cause: "Mechanical damage", subs: ["Handling injury", "Pump or grader damage", "Screen abrasion", "Transport damage"] },
  { cause: "Runt / poor growth", subs: ["Non-feeder", "Emaciation", "Failed smoltification"] },
  { cause: "Maturation", subs: ["Early maturation", "Grilse"] },
  { cause: "Wound / ulcer", subs: ["Skin ulcer", "Winter ulcer", "Fin rot", "Snout wound"] },
  { cause: "Gill health", subs: ["Gill inflammation", "Amoebic gill disease", "Particle irritation"] },
  { cause: "Deformity", subs: ["Spinal deformity", "Jaw deformity", "Cataract"] },
  { cause: "Handling / grading", subs: ["Grading", "Vaccination", "Crowding", "Tank transfer"] },
  { cause: "CMS / cardiac", subs: ["CMS", "HSMI", "Cardiac rupture"] },
  { cause: "Infectious", subs: ["Bacterial · Yersinia", "Bacterial · Flavobacterium", "Fungal · Saprolegnia", "Viral · IPN", "Parasitic"] },
  { cause: "Environmental", subs: ["Low oxygen", "High CO₂", "Temperature shock", "Ammonia / nitrite", "Gas supersaturation"] },
  { cause: "Destruction / culling", subs: ["Welfare culling", "Veterinary order", "Disease control", "Deformity", "Runt / non-marketable", "Surplus stock"] },
  { cause: "Unknown", subs: [] },
];
function dfCauseLabel(r) { return r.cause ? (r.sub ? r.cause + " · " + r.sub : r.cause) : ""; }
Object.assign(window, { DF_CAUSE_TREE, dfCauseLabel });

// ---- the batch list (shared by every batch picker, desktop and mobile) ----
// The system keeps a list of batches but does NOT know which batch is in which tank, so a picker
// offers the batch numbers and nothing else: no preselection from the tank, no "in this tank"
// groups. Operators pick from the list instead of typing 21-2-11-0-26-26 (the one field that got
// typos). The list is the facility's active stock (FACILITY_BATCHES, lib/facility.jsx) plus the
// batches the mortality register already holds (DF_HISTORY below: last year's …-20 in DPT1 and
// the Start-Feeding batches, which are not on the active-stock list).
// The register's seed history, by department + tank number (not by label, which each surface
// formats its own way). Newest first; `by` is who registered it. Dated up to the facility clock's
// day (04/03, lib/alarmstore.jsx NJ_NOW) so the Fish Tank dock's "Dead fish · today" has data.
const DF_HISTORY = [
  { t: "04/03 07:48", deptId: "b1-d1", n: 4, batch: "21-2-11-0-26-26", by: "E. Sørensen", lines: [{ cause: "Mechanical damage", sub: "Handling injury", n: 300 }, { cause: "Unknown", sub: "", n: 126 }] },
  { t: "03/03 07:48", deptId: "b1-d1", n: 4, batch: "21-2-11-0-26-26", by: "E. Sørensen", lines: [{ cause: "Unknown", sub: "", n: 300 }] },
  { t: "02/03 09:44", deptId: "b2-d3", n: 13, batch: "21-2-31-0-26-25", by: "A. Birkeland", lines: [{ cause: "Runt / poor growth", sub: "Non-feeder", n: 403 }, { cause: "Deformity", sub: "Spinal deformity", n: 100 }] },
  { t: "02/03 09:41", deptId: "b3-d2", n: 23, batch: "22-1-03-0-26-23", by: "S. King", lines: [{ cause: "Gill health", sub: "Gill inflammation", n: 219 }] },
  { t: "01/03 09:32", deptId: "b3-d2", n: 22, batch: "22-1-03-0-26-22", by: "S. King", lines: [{ cause: "Unknown", sub: "", n: 126 }] },
  { t: "01/03 08:43", deptId: "b3-d2", n: 21, batch: "22-1-03-0-26-21", by: "M. Haugen", lines: [{ cause: "Handling / grading", sub: "Grading", n: 175 }] },
  { t: "28/02 10:56", deptId: "b1-d1", n: 1, batch: "21-2-11-0-26-20", by: "M. Haugen", lines: [{ cause: "Handling / grading", sub: "Vaccination", n: 891 }, { cause: "Unknown", sub: "", n: 200 }] },
  { t: "28/02 10:37", deptId: "b2-d3", n: 13, batch: "21-2-31-0-26-25", by: "A. Birkeland", lines: [{ cause: "Unknown", sub: "", n: 858 }] },
];
njBlank(DF_HISTORY); // empty-site demo (lib/empty-site.js)
// Every known batch number, sorted. A function, not a constant: the empty-site demo blanks the
// source lists after load, and the pickers must follow.
function dfBatchList() {
  const ids = (window.FACILITY_BATCHES || []).map((b) => b.id).concat(DF_HISTORY.map((r) => r.batch));
  return Array.from(new Set(ids.filter(Boolean))).sort();
}
Object.assign(window, { DF_HISTORY, dfBatchList });
