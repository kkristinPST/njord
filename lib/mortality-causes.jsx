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

// ---- which batch is in which tank (shared by the desktop form/dialog and the mobile sheet) ----
// Batches are not tracked per tank by the control system yet. What the facility register DOES
// know is each department's active stock (FACILITY_BATCHES, lib/facility.jsx), so a tank's
// current batch is its department's. Building 3 · DPT2 (Start-Feeding) has no batch on that
// register; its tanks get demo ids in the same format, one per tank (22-1-03-0-26-<tank>), so the
// picker offers something that reads like the real thing. Replace both with the per-tank register
// once batches are tracked; the pickers only call dfTankBatch / dfBatchOptions.
function dfTankBatch(deptId, n) {
  const b = (window.FACILITY_BATCHES || []).find((x) => x.deptId === deptId);
  if (b) return b.id;
  return deptId === "b3-d2" && n ? "22-1-03-0-26-" + String(n).padStart(2, "0") : "";
}
// The mortality register's seed history, by department + tank number (not by label, which each
// surface formats its own way). Newest first. Tank 1 in DPT1 was still on last year's batch
// (…-20) at the start of the month: that is what puts a second, recent batch in its picker.
const DF_HISTORY = [
  { t: "05/03 07:48", deptId: "b1-d1", n: 4, batch: "21-2-11-0-26-26", lines: [{ cause: "Mechanical damage", sub: "Handling injury", n: 300 }, { cause: "Unknown", sub: "", n: 126 }] },
  { t: "04/03 07:48", deptId: "b1-d1", n: 4, batch: "21-2-11-0-26-26", lines: [{ cause: "Unknown", sub: "", n: 300 }] },
  { t: "03/03 09:44", deptId: "b2-d3", n: 13, batch: "21-2-31-0-26-25", lines: [{ cause: "Runt / poor growth", sub: "Non-feeder", n: 403 }, { cause: "Deformity", sub: "Spinal deformity", n: 100 }] },
  { t: "03/03 09:41", deptId: "b3-d2", n: 23, batch: "22-1-03-0-26-23", lines: [{ cause: "Gill health", sub: "Gill inflammation", n: 219 }] },
  { t: "02/03 09:32", deptId: "b3-d2", n: 22, batch: "22-1-03-0-26-22", lines: [{ cause: "Unknown", sub: "", n: 126 }] },
  { t: "02/03 08:43", deptId: "b3-d2", n: 21, batch: "22-1-03-0-26-21", lines: [{ cause: "Handling / grading", sub: "Grading", n: 175 }] },
  { t: "01/03 10:56", deptId: "b1-d1", n: 1, batch: "21-2-11-0-26-20", lines: [{ cause: "Handling / grading", sub: "Vaccination", n: 891 }, { cause: "Unknown", sub: "", n: 200 }] },
  { t: "01/03 10:37", deptId: "b2-d3", n: 13, batch: "21-2-31-0-26-25", lines: [{ cause: "Unknown", sub: "", n: 858 }] },
];
njBlank(DF_HISTORY); // empty-site demo (lib/empty-site.js)
// What a batch picker offers for one tank: the tank's current batch first (preselected), then
// batches registered recently in the same department, newest first — a tank that was regraded
// or restocked last week is registered against the batch that was in it. `history` is the
// surface's live register (records carry deptId + n); the seed is used when none is given.
function dfBatchOptions(deptId, n, history) {
  const current = dfTankBatch(deptId, n);
  const inTank = [], recent = [];
  const seen = new Set();
  const add = (list, id, note) => { if (id && !seen.has(id)) { seen.add(id); list.push({ id, note }); } };
  add(inTank, current, "in tank now");
  (history || DF_HISTORY).filter((r) => r.deptId === deptId && r.batch).forEach((r) => {
    const day = String(r.t || "").split(" ")[0];
    add(r.n === n ? inTank : recent, r.batch, (r.n === n ? "this tank" : "Tank " + r.n) + (day ? " · " + day : ""));
  });
  // where the department's tanks hold different batches (Start-Feeding), the neighbours' too
  (window.njDeptTanks ? njDeptTanks(deptId) : []).forEach((t) => add(recent, dfTankBatch(deptId, t.n), "Tank " + t.n));
  return { current, inTank, recent };
}
Object.assign(window, { dfTankBatch, DF_HISTORY, dfBatchOptions });
