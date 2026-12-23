// reports.jsx — Reporting: key-figures report tables (Reports sidebar item)

// ---- deterministic daily series over a date window ----
function repDates(n) {
  const out = [];
  const start = new Date(2026, 1, 6); // 06 Feb 2026
  for (let i = 0; i < n; i++) {
    const d = new Date(start.getTime() + i * 86400000);
    out.push(`${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`);
  }
  return out;
}
const N = 20;
const DATES = repDates(N);

// ---- the report period, shared by the page, the floating report window and print ----
// Start / End used to be static text styled as date pickers (and claimed 06 Feb – 06 Mar while
// the data runs 06 – 25 Feb). The period now filters the rows everywhere a report is shown.
const REP_FROM0 = njDmyToMs(DATES[0]), REP_TO0 = njDmyToMs(DATES[DATES.length - 1]) + 86399999;
const repPeriod = {
  from: REP_FROM0, to: REP_TO0, subs: new Set(),
  set(a, b) { this.from = a; this.to = b; this.subs.forEach((f) => f()); },
  sub(f) { this.subs.add(f); return () => this.subs.delete(f); },
};
function useRepPeriod() { const [, f] = React.useReducer((x) => x + 1, 0); React.useEffect(() => repPeriod.sub(f), []); return repPeriod; }
function repInPeriod(rows) { return rows.filter((r) => { const t = njDmyToMs(r.t); return isNaN(t) || (t >= repPeriod.from && t <= repPeriod.to); }); }
function repPeriodLabel() { return njRangeLabel(repPeriod.from, repPeriod.to, false); }

// growth model: biomass + avg weight rise, population gently declines
const SERIES = DATES.map((t, i) => {
  const biomass = Math.round(44 + i * i * 0.42 + i * 5.6);
  const avgW = +(0.27 + i * 0.052).toFixed(2);
  const pop = 150734 - i * 58 - (i % 3) * 12;
  const density = +(0.8 + i * 0.13).toFixed(1);
  const dead = 30 + (i % 5) * 22 + (i % 2) * 14;
  const feeding = +(2.2 + i * 0.12).toFixed(1);
  const temp = +(12.1 + (i % 4) * 0.15).toFixed(1);
  const ph = +(7.2 + (i % 3) * 0.05).toFixed(2);
  const co2 = +(9.4 + (i % 5) * 0.6).toFixed(1);
  const makeup = 52 + (i % 4);
  const vol = 52 + (i % 3);
  // every column the catalog can name must exist here too — mobile renders reports against
  // this base series, so a missing key is a crash, not a blank cell
  const o2 = +(93.4 + (i % 5) * 0.5).toFixed(1);
  const nh4 = +(0.18 + (i % 4) * 0.02).toFixed(2);
  const no2 = +(0.05 + (i % 5) * 0.01).toFixed(2);
  const turb = +(0.28 + (i % 6) * 0.04).toFixed(2);
  const alk = 86 + (i % 7);
  const kwh = Math.round(1180 + (i % 6) * 46 + i * 3);
  const water = 410 + (i % 5) * 12;
  const o2use = Math.round(96 + i * 1.4);
  const runh = +(21.4 + (i % 4) * 0.4).toFixed(1);
  const alarms = 3 + (i % 7);
  const sludge = +(1.8 + (i % 5) * 0.22).toFixed(1);
  return { t, biomass, avgW, pop, density, dead, feeding, temp, ph, co2, makeup, vol, o2, nh4, no2, turb, alk, kwh, water, o2use, runh, alarms, sludge };
});

// ---- report definitions: columns + accessor + numeric format ----
const fmt = {
  int: (v) => Math.round(v).toLocaleString("nb-NO"), // rounds so an Average of a whole-number column stays whole
  f1: (v) => v.toFixed(1),
  f2: (v) => v.toFixed(2),
};
// add: false = a level, average or concentration (biomass, density, pH…): adding days up means
// nothing, so its Sum row shows "—". Flows and counts (feed, dead fish, energy…) are summed.
// One column definition per data key. A report is a NAME + SCOPE LEVEL + a list of keys —
// which is why 500 customer reports stay manageable: they are combinations of the same
// measured columns, not 500 hand-built screens.
const COL = {
  biomass: { h: "Biomass (kg)", k: "biomass", f: fmt.int, add: false },
  density: { h: "Density (kg/m³)", k: "density", f: fmt.f1, add: false },
  avgW: { h: "Avg. weight (g)", k: "avgW", f: fmt.f2, add: false },
  pop: { h: "Population", k: "pop", f: fmt.int, add: false },
  dead: { h: "Dead fish", k: "dead", f: fmt.int },
  vol: { h: "Volume (m³)", k: "vol", f: fmt.int, add: false },
  feeding: { h: "Feeding (kg)", k: "feeding", f: fmt.f1 },
  temp: { h: "Temperature (°C)", k: "temp", f: fmt.f1, add: false },
  ph: { h: "pH", k: "ph", f: fmt.f2, add: false },
  co2: { h: "CO₂ (mg/L)", k: "co2", f: fmt.f1, add: false },
  makeup: { h: "Make-up water (m³)", k: "makeup", f: fmt.int },
  o2: { h: "O₂ sat. (%)", k: "o2", f: fmt.f1, add: false },
  nh4: { h: "TAN (mg/L)", k: "nh4", f: fmt.f2, add: false },
  no2: { h: "NO₂-N (mg/L)", k: "no2", f: fmt.f2, add: false },
  turb: { h: "Turbidity (NTU)", k: "turb", f: fmt.f2, add: false },
  alk: { h: "Alkalinity (mg/L)", k: "alk", f: fmt.int, add: false },
  kwh: { h: "Energy (kWh)", k: "kwh", f: fmt.int },
  water: { h: "Water intake (m³)", k: "water", f: fmt.int },
  o2use: { h: "O₂ used (kg)", k: "o2use", f: fmt.int },
  runh: { h: "Run hours (h)", k: "runh", f: fmt.f1 },
  alarms: { h: "Alarms", k: "alarms", f: fmt.int },
  sludge: { h: "Sludge (m³)", k: "sludge", f: fmt.f1 },
};
const cs = (s) => s.split(" ").map((k) => COL[k]);

// ---- the report catalog ----
// level: "tank" | "dept" | "facility" — declared by the report, ENFORCED by the toolbar, so a
// department report can never be asked for a single tank. Categories are a flat filter, not a
// folder tree: at this size search beats hierarchy.
const REP_CATALOG = [
  ...[["Fish calculation", "tank", "Daily biomass, density & population calculation", "biomass density avgW pop dead vol", "biomass density smb"],
  ["Fish summary", "dept", "Combined biology summary across the department", "biomass density avgW pop dead", "biology summary"],
  ["Growth & SGR", "tank", "Specific growth rate against the production plan", "avgW biomass pop density", "growth sgr plan"],
  ["Mortality log", "tank", "Daily mortality with running population balance", "dead pop biomass", "mortality dead"],
  ["Mortality summary", "dept", "Department mortality, total and per tank", "dead pop biomass", "mortality summary"],
  ["Stocking density", "tank", "Density against the licensed maximum", "density biomass vol pop", "density licence"],
  ["Biomass forecast", "dept", "Projected standing biomass over the window", "biomass avgW pop", "forecast plan"],
  ["Grading result", "tank", "Size distribution and CV after grading", "avgW pop biomass", "grading cv size"],
  ["Harvest register", "facility", "Harvested batches, weight and count", "biomass pop avgW", "harvest slaughter"],
  ["Fish movement log", "dept", "Transfers in and out, per tank", "pop biomass dead", "movement transfer"],
  ["Population balance", "facility", "Facility-wide population reconciliation", "pop dead biomass", "population balance"]].map((r) => ({ cat: "Production", name: r[0], level: r[1], sub: r[2], cols: cs(r[3]), tags: r[4] })),
  ...[["Feed report", "tank", "Daily feed delivered per tank", "biomass avgW pop feeding", "feed daily"],
  ["Feed consumption", "dept", "Feed delivered across the department", "feeding biomass pop", "feed consumption"],
  ["Feed conversion (FCR)", "tank", "Biological and economic feed conversion", "feeding biomass avgW", "fcr conversion"],
  ["Feed waste estimate", "tank", "Uneaten pellets estimated from the pellet sensor", "feeding biomass", "waste pellet"],
  ["Silo stock balance", "facility", "Feed received, dosed and remaining per silo", "feeding", "silo stock"],
  ["Feeding hours", "dept", "Active feeding time per feeding day", "feeding runh", "hours feeder"],
  ["Appetite index", "tank", "Delivered feed against the appetite curve", "feeding biomass avgW", "appetite curve"]].map((r) => ({ cat: "Feed", name: r[0], level: r[1], sub: r[2], cols: cs(r[3]), tags: r[4] })),
  ...[["Key numbers", "tank", "Daily water chemistry & operational key figures", "temp ph co2 makeup feeding pop biomass", "key figures chemistry"],
  ["Water chemistry daily", "dept", "Full chemistry round for every tank", "temp ph co2 o2 nh4 no2", "chemistry water"],
  ["Oxygen log", "tank", "Dissolved oxygen saturation and consumption", "o2 o2use temp", "oxygen o2"],
  ["CO₂ log", "tank", "Carbon dioxide against the degassing setpoint", "co2 temp ph", "co2 degasser"],
  ["pH & alkalinity", "tank", "pH with alkalinity and lye dosing", "ph alk co2", "ph lye alkalinity"],
  ["Temperature log", "tank", "Tank temperature over the window", "temp", "temperature"],
  ["Nitrogen compounds", "dept", "TAN, nitrite and biofilter conversion", "nh4 no2 temp ph", "tan nitrite mbbr"],
  ["Turbidity & solids", "dept", "Turbidity with drum filter and sludge output", "turb sludge water", "turbidity solids drum"],
  ["Water quality summary", "facility", "Facility chemistry roll-up for the period", "temp ph co2 o2 nh4", "summary chemistry"]].map((r) => ({ cat: "Water quality", name: r[0], level: r[1], sub: r[2], cols: cs(r[3]), tags: r[4] })),
  ...[["Energy consumption", "facility", "Facility energy use per day", "kwh runh", "energy kwh power"],
  ["Energy per department", "dept", "Department energy split by main consumer", "kwh runh", "energy department"],
  ["O₂ consumption", "dept", "Oxygen delivered against biomass", "o2use biomass o2", "oxygen consumption"],
  ["Water intake", "facility", "New water intake and make-up volume", "water makeup", "intake water"],
  ["Sludge production", "dept", "Sludge volume and dry matter", "sludge turb water", "sludge waste"],
  ["Heat pump performance", "facility", "Heat pump output, COP and run hours", "kwh temp runh", "heat pump cop"]].map((r) => ({ cat: "Utilities & energy", name: r[0], level: r[1], sub: r[2], cols: cs(r[3]), tags: r[4] })),
  ...[["Equipment run hours", "facility", "Run hours per equipment for the period", "runh kwh", "run hours equipment"],
  ["Pump performance", "dept", "Pump duty, flow and specific energy", "runh kwh water", "pump flow"],
  ["Alarm summary", "facility", "Alarm count per day and priority", "alarms", "alarms isa"],
  ["Filter backwash log", "dept", "Drum filter backwash cycles and water use", "turb water runh", "backwash filter"],
  ["Maintenance due", "facility", "Equipment approaching its service interval", "runh", "maintenance service"]].map((r) => ({ cat: "Equipment", name: r[0], level: r[1], sub: r[2], cols: cs(r[3]), tags: r[4] })),
  ...[["Welfare register", "dept", "Scored welfare indicators per registration", "dead pop biomass", "welfare scoring"],
  ["Mortality report (authority)", "facility", "Monthly mortality in the authority's format", "dead pop biomass", "authority mattilsynet"],
  ["Medicine & treatment log", "dept", "Treatments given, dose and withdrawal period", "biomass pop temp", "medicine treatment"],
  ["Discharge report", "facility", "Discharge volume and load against the permit", "water sludge nh4", "discharge permit"],
  ["Escape prevention (NS 9416)", "facility", "Barrier checks and fish-tight verification", "alarms runh", "ns9416 escape barrier"],
  ["Biosecurity log", "dept", "Zone entries, disinfection and screening", "alarms", "biosecurity hygiene"]].map((r) => ({ cat: "Regulatory", name: r[0], level: r[1], sub: r[2], cols: cs(r[3]), tags: r[4] })),
];
const REP_CATS = [...new Set(REP_CATALOG.map((r) => r.cat))];
const REP_LEVELS = { tank: { lbl: "Tank", icon: "container" }, dept: { lbl: "Department", icon: "layers" }, facility: { lbl: "Facility", icon: "building-2" } };
// name → definition. Mobile reads this, so the shape stays {sub, cols}.
const REPORTS = {};
REP_CATALOG.forEach((r) => { REPORTS[r.name] = r; });
// built-in names went sentence case (Dec 2026); stars, recents and custom "copied from" saved under the
// old Title Case names, and the mobile screens, still resolve through these hidden aliases
const REP_RENAMED = { "Fish Calculation": "Fish calculation", "Fish Summary": "Fish summary", "Mortality Log": "Mortality log", "Mortality Summary": "Mortality summary", "Stocking Density": "Stocking density", "Biomass Forecast": "Biomass forecast", "Grading Result": "Grading result", "Harvest Register": "Harvest register", "Fish Movement Log": "Fish movement log", "Population Balance": "Population balance", "Feed Report": "Feed report", "Feed Consumption": "Feed consumption", "Feed Conversion (FCR)": "Feed conversion (FCR)", "Feed Waste Estimate": "Feed waste estimate", "Silo Stock Balance": "Silo stock balance", "Feeding Hours": "Feeding hours", "Appetite Index": "Appetite index", "Key Numbers": "Key numbers", "Water Chemistry Daily": "Water chemistry daily", "Oxygen Log": "Oxygen log", "CO₂ Log": "CO₂ log", "pH & Alkalinity": "pH & alkalinity", "Temperature Log": "Temperature log", "Nitrogen Compounds": "Nitrogen compounds", "Turbidity & Solids": "Turbidity & solids", "Water Quality Summary": "Water quality summary", "Energy Consumption": "Energy consumption", "Energy per Department": "Energy per department", "O₂ Consumption": "O₂ consumption", "Water Intake": "Water intake", "Sludge Production": "Sludge production", "Heat Pump Performance": "Heat pump performance", "Equipment Run Hours": "Equipment run hours", "Pump Performance": "Pump performance", "Alarm Summary": "Alarm summary", "Filter Backwash Log": "Filter backwash log", "Maintenance Due": "Maintenance due", "Welfare Register": "Welfare register", "Mortality Report (authority)": "Mortality report (authority)", "Medicine & Treatment Log": "Medicine & treatment log", "Discharge Report": "Discharge report", "Escape Prevention (NS 9416)": "Escape prevention (NS 9416)", "Biosecurity Log": "Biosecurity log" };
Object.keys(REP_RENAMED).forEach((o) => { if (REPORTS[REP_RENAMED[o]]) Object.defineProperty(REPORTS, o, { value: REPORTS[REP_RENAMED[o]], enumerable: false, configurable: true }); });
function repCanon(n) { return REP_RENAMED[n] || n; }

// ---- pinned reports + recents (per user) ----
function repLS(k, dflt) { try { const v = JSON.parse(localStorage.getItem(k)); return Array.isArray(v) ? v.map(repCanon) : dflt; } catch (e) { return dflt; } }
// per-user key; the first time a user loads, their old per-device list is adopted
function repUserLS(k, dflt) { const u = njUserKey(k); try { if (localStorage.getItem(u) != null) return repLS(u, dflt); } catch (e) {} return repLS(k, dflt); }
const REP_PIN_DEFAULT = ["Fish calculation", "Feed report", "Fish summary", "Key numbers"];
const repPins = {
  pins: repUserLS("nj_rep_pins_v1", REP_PIN_DEFAULT).filter((n) => REPORTS[n]),
  recent: repUserLS("nj_rep_recent_v1", []).filter((n) => REPORTS[n]),
  subs: new Set(),
  sub(f) { this.subs.add(f); return () => this.subs.delete(f); },
  emit() { this.subs.forEach((f) => f()); },
  save() { try { localStorage.setItem(njUserKey("nj_rep_pins_v1"), JSON.stringify(this.pins)); localStorage.setItem(njUserKey("nj_rep_recent_v1"), JSON.stringify(this.recent)); } catch (e) {} this.emit(); },
  has(n) { return this.pins.includes(n); },
  toggle(n) { this.pins = this.has(n) ? this.pins.filter((x) => x !== n) : [...this.pins, n]; this.save(); },
  // re-star at a given position (undoing an unstar puts the tab back where it was)
  pinAt(n, i) { if (this.has(n)) return; const p = this.pins.slice(); p.splice(Math.max(0, Math.min(i, p.length)), 0, n); this.pins = p; this.save(); },
  touch(n) { this.recent = [n, ...this.recent.filter((x) => x !== n)].slice(0, 8); this.save(); },
};
function useRepPins() { const [, f] = React.useReducer((x) => x + 1, 0); React.useEffect(() => repPins.sub(f), []); return repPins; }

function calcStats(cols, rows) {
  const src = rows || SERIES;
  // a custom column can have days without a value (manual readings, a calc over one) — skip them
  const stat = (fn) => cols.map((c) => {
    const vals = src.map((r) => r[c.k]).filter((v) => v != null && isFinite(v));
    return vals.length ? c.f(fn(vals)) : "—";
  });
  const sum = (a) => a.reduce((s, v) => s + v, 0);
  return {
    Sum: stat((a) => sum(a)).map((v, i) => (cols[i] && cols[i].add === false ? "—" : v)),
    Average: stat((a) => sum(a) / a.length),
    Minimum: stat((a) => Math.min(...a)),
    Maximum: stat((a) => Math.max(...a)),
  };
}

// ---- report scope: building / department / tank ----
// Reports is a facility-wide register (the top bar carries no scope dropdowns), so the scope
// of a report is a FILTER on the table, exactly like the legacy Reports > DPT > report > Tank
// tree — flattened into two selects instead of four nav levels.
// departments + tanks come from the shared register (lib/facility.jsx) — tank numbers are
// facility-wide and non-contiguous, so never rebuild them from a count here. Resolved lazily:
// the mobile app loads this file BEFORE lib/facility.jsx.
function repDepts() { return njTankDepts(); }
function repTankCount(dept) { return njTankCount(dept); }
function repSeed(bId, dId, tank) {
  const s = bId + "|" + dId + "|" + tank;
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 9973;
  return h;
}
// Same growth model, scaled per scope so a tank's report is its own — switching the filter
// visibly changes the figures instead of re-labelling one dataset.
function repSeriesFor(bId, dId, tank) {
  if (bId == null) return SERIES;
  const h = repSeed(bId, dId, tank);
  const k = 0.86 + (h % 41) / 41 * 0.42;          // biomass / weight scale
  const pop0 = 128000 + (h % 73) * 640;
  const t0 = 11.6 + (h % 17) * 0.09;
  return DATES.map((t, i) => {
    const biomass = Math.round((44 + i * i * 0.42 + i * 5.6) * k);
    const avgW = +((0.27 + i * 0.052) * k).toFixed(2);
    const pop = pop0 - i * 58 - (i % 3) * 12;
    const density = +((0.8 + i * 0.13) * k).toFixed(1);
    const dead = Math.round((30 + (i % 5) * 22 + (i % 2) * 14) * k);
    const feeding = +((2.2 + i * 0.12) * k).toFixed(1);
    const temp = +(t0 + (i % 4) * 0.15).toFixed(1);
    const ph = +(7.15 + (h % 7) * 0.01 + (i % 3) * 0.05).toFixed(2);
    const co2 = +(8.9 + (h % 11) * 0.09 + (i % 5) * 0.6).toFixed(1);
    const makeup = Math.round((52 + (i % 4)) * k);
    const vol = 52 + (i % 3);
    const o2 = +(93.4 + (h % 9) * 0.4 + (i % 5) * 0.5).toFixed(1);
    const nh4 = +(0.18 + (h % 13) * 0.006 + (i % 4) * 0.02).toFixed(2);
    const no2 = +(0.05 + (h % 11) * 0.004 + (i % 5) * 0.01).toFixed(2);
    const turb = +(0.28 + (i % 6) * 0.04).toFixed(2);
    const alk = Math.round(86 + (h % 15) + (i % 7));
    const kwh = Math.round((1180 + (i % 6) * 46 + i * 3) * k);
    const water = Math.round((410 + (i % 5) * 12) * k);
    const o2use = Math.round((96 + i * 1.4) * k);
    const runh = +(21.4 + (i % 4) * 0.4).toFixed(1);
    const alarms = 3 + (i % 7) + (h % 4);
    const sludge = +(1.8 + (i % 5) * 0.22).toFixed(1);
    return { t, biomass, avgW, pop, density, dead, feeding, temp, ph, co2, makeup, vol, o2, nh4, no2, turb, alk, kwh, water, o2use, runh, alarms, sludge };
  });
}
function repScopeLabel(sc) {
  if (!sc) return "Building 1 · DPT1 · Tank 1";
  if (sc.lvl === "facility") return "Whole facility";
  const b = FACILITY.find((x) => x.id === sc.b);
  const d = b && b.depts.find((x) => x.id === sc.d);
  if (!b || !d) return "";
  return b.name + " · " + d.name + (sc.tank ? " · Tank " + sc.tank : " · all tanks");
}

function ReportTable({ report, def: defProp, showCalc, rows }) {
  const def = defProp || REPORTS[report];
  const src = rows || SERIES;
  const stats = calcStats(def.cols, src);
  const sums = def.summary || ["Sum", "Average", "Minimum", "Maximum"];
  const cell = (c, v) => (v == null ? "—" : c.f(v));
  return (
    <table className="tbl tbl-striped rep-tbl">
      <thead>
        <tr>
          <th>Date</th>
          {def.cols.map((c) => <th key={c.k} className="num" style={{ textAlign: "right" }}>{c.letter && <span className="rbd-th-l" title={"Column " + c.letter + ": use this letter in a calculated column"}>{c.letter}</span>}{c.h}</th>)}
        </tr>
      </thead>
      <tbody>
        {src.map((r) => (
          <tr key={r.t}>
            <td className="lbl td-strong">{r.t}</td>
            {def.cols.map((c) => <td key={c.k} className="num" style={{ textAlign: "right" }}>{cell(c, r[c.k])}</td>)}
          </tr>
        ))}
        {showCalc && sums.length > 0 && (
          <React.Fragment>
            <tr className="calc-head"><td>Calculations</td>{def.cols.map((c) => <td key={c.k} className="num" style={{ textAlign: "right" }}>{c.h}</td>)}</tr>
            {sums.map((label) => (
              <tr className="calc" key={label}>
                <td className="lbl">{label}</td>
                {stats[label].map((v, i) => <td key={i} className="num" style={{ textAlign: "right" }}>{v}</td>)}
              </tr>
            ))}
          </React.Fragment>
        )}
      </tbody>
    </table>
  );
}

// ---- floating report viewer window (like the Trends window: movable, resizable, ----
// ---- stays open while you navigate other pages; opened by "Open in report viewer") ----
const RWIN_LS = "nj_reportwin_v1";
function rwinLoad() { try { const r = JSON.parse(localStorage.getItem(RWIN_LS)); if (r && typeof r === "object") return r; } catch (e) {} return {}; }
const reportWin = {
  open: false, min: false, report: "Fish calculation", scope: null, pos: null, size: { w: 860, h: 620 }, subs: new Set(),
  init() { const s = rwinLoad(); if (s.pos) this.pos = s.pos; if (s.size) this.size = s.size; },
  sub(fn) { this.subs.add(fn); return () => this.subs.delete(fn); },
  emit() { this.subs.forEach((f) => f()); },
  persist() { try { localStorage.setItem(RWIN_LS, JSON.stringify({ pos: this.pos, size: this.size })); } catch (e) {} },
  show(report, scope) { if (report) this.report = report; if (scope) this.scope = scope; this.open = true; this.min = false; this.emit(); },
  close() { this.open = false; this.emit(); },
  toggleMin() { this.min = !this.min; this.emit(); },
};
reportWin.init();
function useReportWin() { const [, f] = React.useReducer((x) => x + 1, 0); React.useEffect(() => reportWin.sub(f), []); return reportWin; }
function openReportViewer(report, scope) { reportWin.show(report, scope); }

function rwinClampPos(p, size) {
  const W = window.innerWidth || 1280, H = window.innerHeight || 800;
  return { x: Math.min(Math.max(p.x, 8), W - 220), y: Math.min(Math.max(p.y, 8), H - 56) };
}
function rwinDefaultPos(size) {
  const W = window.innerWidth || 1280;
  return { x: Math.max(20, Math.round((W - size.w) / 2)), y: 82 };
}

function ReportSheet({ report, scope }) {
  const def = REPORTS[report];
  if (!def) return <NjEmpty size="card" icon="file-x" title="This report no longer exists" body="It was deleted by its owner." />;
  useRepPeriod();
  const rows = repInPeriod(def.rowsFor ? (scope ? def.rowsFor(scope.b, scope.d, scope.tank) : def.rowsFor(null)) : scope ? repSeriesFor(scope.b, scope.d, scope.tank) : SERIES);
  const bld = scope && FACILITY.find((x) => x.id === scope.b);
  const dpt = bld && bld.depts.find((x) => x.id === scope.d);
  return (
    <div className="rv-sheet" id="rv-print-sheet">
      <div className="rv-sheet-head">
        <div>
          <div className="rv-eyebrow">{def.custom ? "CUSTOM REPORT" : "KEY-FIGURES REPORT"}</div>
          <div className="rv-title">{report}</div>
          <div className="rv-sub">{def.sub}</div>
        </div>
        <div className="rv-brand">
          <div className="rv-brand-name">NJORD</div>
          <div className="rv-brand-sub">Osland · Pure Salmon Technology</div>
        </div>
      </div>
      <div className="rv-meta">
        <div className="rv-meta-i"><span className="rv-meta-l">Facility</span><span className="rv-meta-v">Osland · {bld ? bld.name : "Building 1"}</span></div>
        <div className="rv-meta-i"><span className="rv-meta-l">Scope</span><span className="rv-meta-v">{dpt ? dpt.name + (scope.tank ? " · Tank " + scope.tank : " · all tanks") : "DPT1 · Tank 1"}</span></div>
        <div className="rv-meta-i"><span className="rv-meta-l">Period</span><span className="rv-meta-v data">{repPeriodLabel()}</span></div>
        <div className="rv-meta-i"><span className="rv-meta-l">Generated</span><span className="rv-meta-v data">06 Mar 2026 · 14:22</span></div>
        <div className="rv-meta-i"><span className="rv-meta-l">Prepared by</span><span className="rv-meta-v">E. Sørensen</span></div>
      </div>
      <div className="rv-tbl-wrap">
        <ReportTable report={report} showCalc={true} rows={rows} />
      </div>
      <div className="rv-foot-note">{rows.length} days · Generated by NJORD Reporting · {def.custom ? "custom report by " + def.owner + "." : "per facility key-figures template."}</div>
    </div>
  );
}

function ReportWindow() {
  const win = useReportWin();
  const [pos, setPos] = React.useState(() => win.pos || rwinDefaultPos(win.size));
  const [size, setSize] = React.useState(() => win.size);
  const drag = React.useRef({});
  React.useEffect(() => { if (win.open) setPos((p) => rwinClampPos(win.pos || p, size)); }, [win.open]);
  // keep the window fully inside the viewport when it (or the browser) is resized
  const rwinSizeRef = React.useRef(size); rwinSizeRef.current = size;
  React.useEffect(() => {
    if (!win.open) return;
    const fit = () => {
      const W = window.innerWidth || 1280, H = window.innerHeight || 800;
      const s0 = rwinSizeRef.current;
      const w2 = Math.max(320, Math.min(s0.w, W - 16));
      const h2 = Math.max(300, Math.min(s0.h, H - 16));
      if (w2 !== s0.w || h2 !== s0.h) { rwinSizeRef.current = { w: w2, h: h2 }; setSize({ w: w2, h: h2 }); }
      setPos((p) => ({
        x: Math.min(Math.max(p.x, 8), Math.max(8, W - w2 - 8)),
        y: Math.min(Math.max(p.y, 8), Math.max(8, H - h2 - 8)),
      }));
    };
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, [win.open]);
  if (!win.open) return null;
  const report = win.report;
  const doPrint = () => { document.body.classList.add("rv-printing"); window.print(); setTimeout(() => document.body.classList.remove("rv-printing"), 600); };

  const startDrag = (e) => {
    if (e.target.closest("button, .exp-menu, .rwin-resize")) return;
    e.preventDefault();
    drag.current = { mx: e.clientX, my: e.clientY, px: pos.x, py: pos.y, last: pos };
    const mv = (ev) => { const c = rwinClampPos({ x: drag.current.px + (ev.clientX - drag.current.mx), y: drag.current.py + (ev.clientY - drag.current.my) }, size); drag.current.last = c; setPos(c); };
    const up = () => { document.removeEventListener("pointermove", mv); document.removeEventListener("pointerup", up); reportWin.pos = drag.current.last; reportWin.persist(); };
    document.addEventListener("pointermove", mv); document.addEventListener("pointerup", up);
  };
  const startResize = (e) => {
    e.preventDefault(); e.stopPropagation();
    drag.current = { mx: e.clientX, my: e.clientY, w: size.w, h: size.h, last: size };
    const mv = (ev) => {
      const w = Math.min(Math.max(drag.current.w + (ev.clientX - drag.current.mx), 480), (window.innerWidth || 1280) - pos.x - 12);
      const h = Math.min(Math.max(drag.current.h + (ev.clientY - drag.current.my), 340), (window.innerHeight || 800) - pos.y - 12);
      drag.current.last = { w, h }; setSize({ w, h });
    };
    const up = () => { document.removeEventListener("pointermove", mv); document.removeEventListener("pointerup", up); reportWin.size = drag.current.last; reportWin.persist(); };
    document.addEventListener("pointermove", mv); document.addEventListener("pointerup", up);
  };

  return (
    <div className={"rwin" + (win.min ? " min" : "")} style={{ left: pos.x, top: Math.max(pos.y, window.njFloatTop ? njFloatTop() : 8), width: size.w, height: win.min ? "auto" : size.h }} role="dialog" aria-label="Report viewer">
      <header className="rwin-bar" onPointerDown={startDrag}>
        <span className="rwin-title"><Icon name="file-text" size={16} /> {report} Report</span>
        <div className="rwin-bar-r">
          {!win.min && <button className="twin-ic" title="Print / save PDF" onClick={doPrint}><Icon name="printer" size={16} /></button>}
          <button className="twin-ic" title={win.min ? "Expand" : "Minimize"} onClick={() => win.toggleMin()}><Icon name={win.min ? "chevron-up" : "minus"} size={16} /></button>
          <button className="twin-ic" title="Close" onClick={() => win.close()}><Icon name="x" size={16} /></button>
        </div>
      </header>
      {!win.min && (
        <div className="rwin-body">
          <div className="rwin-toolbar">
            <span className="rwin-scope"><Icon name="calendar" size={14} color="var(--slate-400)" /> {repPeriodLabel()} · {repScopeLabel(win.scope)}</span>
            <div className="rwin-toolbar-r">
              <button className="btn btn-secondary btn-sm" onClick={doPrint}><Icon name="printer" size={14} /> Print / save PDF</button>
              <ExportMenu name={report + " report"} />
            </div>
          </div>
          <div className="rwin-scroll">
            <ReportSheet report={report} scope={win.scope} />
          </div>
          <div className="rwin-resize" onPointerDown={startResize} title="Resize"><Icon name="move-diagonal-2" size={14} /></div>
        </div>
      )}
    </div>
  );
}
Object.assign(window, { ReportWindow, openReportViewer, reportWin });

// ---- report tab strip overflow: starred reports that do not fit the strip's width ----
function RepTabMore({ items, current, onPick }) {
  const [open, setOpen] = React.useState(false);
  const on = items.includes(current);
  return (
    <span className="exp-menu rep-more">
      <button className="nj-tab rep-more-tab" aria-selected={on} onClick={() => setOpen((o) => !o)} aria-haspopup="true" aria-expanded={open}
        title={items.length + " more starred report" + (items.length === 1 ? "" : "s")}>
        <span className="nj-tab-t">{on ? current : "More"}</span> <span className="nj-tab-n">{items.length}</span> <Icon name="chevron-down" size={14} />
      </button>
      {open && (
        <React.Fragment>
          <div className="exp-scrim" onClick={() => setOpen(false)} />
          <div className="exp-pop" role="group" aria-label="More starred reports">
            <div className="exp-pop-h">More starred reports</div>
            {items.map((n) => (
              <button key={n} className={"exp-item" + (n === current ? " on" : "")} aria-current={n === current ? "page" : undefined} onClick={() => { setOpen(false); onPick(n); }}>
                <Icon name="star" size={16} color="var(--warning)" />
                <span className="exp-item-t">{n}{REPORTS[n] && REPORTS[n].sub ? <span className="exp-item-s">{REPORTS[n].sub}</span> : null}</span>
              </button>
            ))}
          </div>
        </React.Fragment>
      )}
    </span>
  );
}

// ---- Browse reports: one search over the whole catalog, grouped by category ----
// The legacy product reached a report through Reports › DPT › report › Tank — four nav levels,
// no search, and the report's own name buried under its scope. Here the catalog is a flat,
// searchable register and the scope is a filter, so it reads the same at 4 reports or 500.
function ReportBrowser({ current, onOpen, onBuild }) {
  const pins = useRepPins();
  if (window.useRepCustom) window.useRepCustom();
  const [q, setQ] = React.useState("");
  const [lvl, setLvl] = React.useState("all");
  const [mineOnly, setMineOnly] = React.useState(false);
  const rc = window.repCustom, canCreate = window.rbdCanCreate ? rbdCanCreate() : false;
  const [open, setOpen] = React.useState(() => new Set());
  const term = q.trim().toLowerCase();
  const hit = (r) => (lvl === "all" || r.level === lvl) && (!mineOnly || (r.custom && r.owner === rbdMe())) &&
    (!term || r.name.toLowerCase().includes(term) || r.cat.toLowerCase().includes(term) || r.sub.toLowerCase().includes(term) || r.tags.includes(term));
  const shown = REP_CATS.map((c) => ({ cat: c, items: REP_CATALOG.filter((r) => r.cat === c && hit(r)) })).filter((g) => g.items.length);
  const nMatch = shown.reduce((a, g) => a + g.items.length, 0);
  const isOpen = (c) => (term || lvl !== "all" || mineOnly ? true : !open.has(c));
  const toggleOpen = (c) => setOpen((s) => { const n = new Set(s); if (n.has(c)) n.delete(c); else n.add(c); return n; });
  const pick = (name) => { onOpen(name); closeDialog(); };
  const recents = pins.recent.filter((n) => n !== current).slice(0, 5);
  const Row = ({ r }) => (
    <div className={"rb-row" + (r.name === current ? " on" : "")}>
      <button className="rb-row-main" onClick={() => pick(r.name)}>
        <Icon name="file-text" size={16} color="var(--slate-400)" />
        <span className="rb-row-txt">
          <span className="rb-row-name">{r.name}</span>
          <span className="rb-row-sub">{r.sub}</span>
        </span>
        <span className={"rb-lvl lvl-" + r.level}><Icon name={REP_LEVELS[r.level].icon} size={12} /> {REP_LEVELS[r.level].lbl}</span>
        {r.custom && <span className="rb-own" title={"Custom report by " + r.owner}><Icon name="user" size={12} /> {r.owner === rbdMe() ? "You" : r.owner}</span>}
        {r.name === current && <span className="rb-open-chip">open</span>}
      </button>
      {r.custom && (
        <span className="rb-acts">
          {canCreate && r.owner === rbdMe() && <button className="rb-pin" title={"Edit " + r.name} aria-label={"Edit " + r.name} onClick={() => { closeDialog(); onBuild(rc.byName(r.name)); }}><Icon name="pencil" size={16} /></button>}
          {canCreate && <button className="rb-pin" title={"Duplicate " + r.name} aria-label={"Duplicate " + r.name} onClick={() => { closeDialog(); onBuild(rbdDraftFrom(r, r.name + " (copy)")); }}><Icon name="copy" size={16} /></button>}
          <button className="rb-pin" title="Change history" aria-label={"Change history of " + r.name} onClick={() => openRbdHistory(r.name)}><Icon name="history" size={16} /></button>
          {canCreate && r.owner === rbdMe() && <button className="rb-pin" title={"Delete " + r.name} aria-label={"Delete " + r.name} onClick={() => rbdConfirmDelete(r.name)} {...njGateAttrs("Reports", "Create & Edit Custom Reports", "delete custom reports")}><Icon name="trash-2" size={16} /></button>}
        </span>
      )}
      <button className={"rb-pin" + (pins.has(r.name) ? " on" : "")} onClick={() => pins.toggle(r.name)}
        aria-pressed={pins.has(r.name)} title={njFlag("reports_picker") ? (pins.has(r.name) ? "Remove from Starred" : "Add to Starred") : (pins.has(r.name) ? "Unpin " + r.name + " from the report tabs" : "Pin " + r.name + " to the report tabs")}>
        <Icon name="star" size={16} />
      </button>
    </div>
  );
  return (
    <Dialog width={760}>
      <DlgHeader icon="folder-search" name="Browse reports" tag={REP_CATALOG.length + " in catalog"} onClose={closeDialog} />
      <div className="tsp-bar rb-bar">
        <div className="field rb-search">
          <Icon name="search" size={16} color="var(--slate-400)" />
          <input autoFocus placeholder="Search report name, category or subject…" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <div className="segmented rb-lvlseg" role="group" aria-label="Report level">
          {[["all", "All"], ["facility", "Facility"], ["dept", "Department"], ["tank", "Tank"]].map(([v, l]) => (
            <button key={v} className={"seg" + (lvl === v ? " active" : "")} aria-pressed={lvl === v} onClick={() => setLvl(v)}>{l}</button>
          ))}
        </div>
        {rc && (
          <div className="segmented rb-mine" role="group" aria-label="Whose reports">
            <button className={"seg" + (!mineOnly ? " active" : "")} aria-pressed={!mineOnly} onClick={() => setMineOnly(false)}>All reports</button>
            <button className={"seg" + (mineOnly ? " active" : "")} aria-pressed={mineOnly} onClick={() => setMineOnly(true)}><Icon name="user" size={14} /> Mine</button>
          </div>
        )}
      </div>
      <div className="rb-list">
        {!term && lvl === "all" && !mineOnly && recents.length > 0 && (
          <div className="rb-group">
            <div className="rb-cat rb-cat-static"><Icon name="history" size={14} color="var(--slate-500)" /><span className="rb-cat-lbl">Recently opened</span></div>
            {recents.map((n) => <Row key={"rec-" + n} r={REPORTS[n]} />)}
          </div>
        )}
        {shown.length === 0 && (mineOnly && !term
          ? <NjEmpty size="compact" icon="file-plus" title="You have no custom reports yet" body={canCreate ? "Use New report on the Reports page to build one." : "Building reports needs the Create & Edit Custom Reports permission."} />
          : <NjEmpty size="compact" icon="search-x" title="No report matches this search" body="Try the subject (oxygen, feed, mortality) or clear the scope filter." />)}
        {shown.map((g) => (
          <div className="rb-group" key={g.cat}>
            <button className="rb-cat" onClick={() => toggleOpen(g.cat)} aria-expanded={isOpen(g.cat)}>
              <Icon name={isOpen(g.cat) ? "chevron-down" : "chevron-right"} size={14} />
              <span className="rb-cat-lbl">{g.cat}</span>
              <span className="rb-cat-n data">{g.items.length}</span>
            </button>
            {isOpen(g.cat) && g.items.map((r) => <Row key={r.name} r={r} />)}
          </div>
        ))}
      </div>
      <div className="dlg-foot tsp-foot">
        <span className="small">{term || lvl !== "all" || mineOnly ? nMatch + " of " + REP_CATALOG.length + " reports" : REP_CATALOG.length + " reports · " + pins.pins.length + " pinned"}</span>
        <div className="tsp-foot-r">
          <span className="small rb-hint"><Icon name="star" size={14} /> {njFlag("reports_picker") ? "Starred reports stay at the top of the report list" : "Starred reports are your tabs · what does not fit goes under More"}</span>
          <button className="btn btn-secondary" onClick={closeDialog}>Close</button>
        </div>
      </div>
    </Dialog>
  );
}
function openReportBrowser(current, onOpen, onBuild) { openDialog(<ReportBrowser current={current} onOpen={onOpen} onBuild={onBuild || (() => {})} />); }

// ---- Report picker (flag reports_picker; localStorage nj_flag_reports_picker = "0" brings the
// tab strip back) ----
// Reports are documents the user picks, names and stars: one or many, any length. Tabs suit a
// fixed set of short sections, so the open report is named by ONE button, like a file switcher.
// Its list: search over the whole catalog, Starred, Recently opened, then Browse all.
function RepPicker({ current, onOpen, onBrowse }) {
  const pins = useRepPins();
  if (window.useRepCustom) window.useRepCustom();
  const [open, setOpen] = React.useState(false);
  const [q, setQ] = React.useState("");
  const wrap = React.useRef(null), btn = React.useRef(null), list = React.useRef(null);
  const close = (refocus) => { setOpen(false); setQ(""); if (refocus && btn.current) btn.current.focus(); };
  React.useEffect(() => {
    if (!open) return;
    const away = (e) => { if (wrap.current && !wrap.current.contains(e.target)) close(false); };
    document.addEventListener("mousedown", away);
    return () => document.removeEventListener("mousedown", away);
  }, [open]);
  const term = q.trim().toLowerCase();
  const hits = term ? REP_CATALOG.filter((r) => r.name.toLowerCase().includes(term) || r.cat.toLowerCase().includes(term) || (r.sub || "").toLowerCase().includes(term) || (r.tags || "").includes(term)) : [];
  const starred = pins.pins.filter((n) => REPORTS[n]);
  const recents = pins.recent.filter((n) => REPORTS[n] && !pins.has(n)).slice(0, 5);
  const pick = (n) => { onOpen(n); close(true); };
  // arrow keys move through the rows (and back to the search box); Esc closes
  const keys = (e) => {
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(true); return; }
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    const items = [...(list.current ? list.current.querySelectorAll(".rpk-open, .rpk-browse") : [])];
    const search = wrap.current && wrap.current.querySelector(".rpk-search input");
    const i = items.indexOf(document.activeElement);
    e.preventDefault();
    if (e.key === "ArrowDown") (items[i + 1] || items[0]) && (items[i + 1] || items[0]).focus();
    else if (i <= 0) search && search.focus();
    else items[i - 1].focus();
  };
  const row = (n, k) => {
    const r = REPORTS[n]; if (!r) return null;
    const on = n === current, st = pins.has(n);
    return (
      <div key={k} className={"rpk-row" + (on ? " on" : "")}>
        <button type="button" className="rpk-open" aria-current={on ? "page" : undefined} onClick={() => pick(n)} title={n.length > 40 ? n : undefined}>
          <span className="rpk-check">{on && <Icon name="check" size={14} />}</span>
          <span className="rpk-txt">
            <span className="rpk-name">{n}</span>
            <span className="rpk-meta"><Icon name={REP_LEVELS[r.level].icon} size={12} /> {REP_LEVELS[r.level].lbl}{r.custom ? " · " + (r.owner === rbdMe() ? "Yours" : r.owner) : " · " + r.cat}</span>
          </span>
        </button>
        <button type="button" className={"rpk-star" + (st ? " on" : "")} aria-pressed={st} onClick={() => pins.toggle(n)}
          title={st ? "Remove from Starred" : "Add to Starred"} aria-label={st ? "Unstar " + n : "Star " + n} tabIndex={-1}>
          <Icon name="star" size={14} />
        </button>
      </div>
    );
  };
  return (
    <div className="rpk" ref={wrap} onKeyDown={open ? keys : undefined}>
      <button ref={btn} type="button" className="rpk-btn" aria-haspopup="dialog" aria-expanded={open} onClick={() => (open ? close(false) : setOpen(true))}
        title={current.length > 40 ? current + " · change report" : "Change report"}>
        <span className="rpk-cur">{current}</span>
        <Icon name="chevron-down" size={16} />
      </button>
      {open && (
        <div className="rpk-pop" role="dialog" aria-label="Choose a report">
          <div className="field rpk-search">
            <Icon name="search" size={16} color="var(--slate-400)" />
            <input autoFocus placeholder="Search all reports…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search all reports"
              onKeyDown={(e) => { if (e.key === "Enter" && hits[0]) pick(hits[0].name); }} />
          </div>
          <div className="rpk-list" ref={list}>
            {term ? (
              <div className="rpk-sec">
                <div className="rpk-sec-h">{hits.length} match{hits.length === 1 ? "" : "es"}</div>
                {hits.length ? hits.slice(0, 60).map((r) => row(r.name, "s-" + r.name))
                  : <p className="rpk-empty">No report matches. Try a subject: oxygen, feed, mortality.</p>}
              </div>
            ) : (
              <React.Fragment>
                <div className="rpk-sec">
                  <div className="rpk-sec-h">Starred</div>
                  {starred.length ? starred.map((n) => row(n, "p-" + n)) : <p className="rpk-empty">Star a report to keep it at the top of this list.</p>}
                </div>
                {recents.length > 0 && (
                  <div className="rpk-sec">
                    <div className="rpk-sec-h">Recently opened</div>
                    {recents.map((n) => row(n, "r-" + n))}
                  </div>
                )}
              </React.Fragment>
            )}
            <button type="button" className="rpk-browse" onClick={() => { close(false); onBrowse(); }}>
              <Icon name="folder-search" size={16} /> Browse all {REP_CATALOG.length} reports <Icon name="chevron-right" size={14} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function ReportsScreen() {
  if (njNoSite()) return <NjNoSitePage active="reports" title="Reports" icon="file-text" what="No reports available" body="Reports are generated per building, department or tank. They appear once the site is commissioned." />;
  const pins = useRepPins();
  if (window.useRepCustom) window.useRepCustom();
  if (window.usePerms) window.usePerms();
  const [building, setBuildingRaw] = React.useState(null);  // a custom-report draft open in the editor
  // opening the builder (new, edit, duplicate) is the write: a viewer is asked to sign in
  const setBuilding = (d) => { if (d == null || (window.rbdGate ? rbdGate("build custom reports") : true)) setBuildingRaw(d); };
  const [report, setReportRaw] = React.useState(() => repPins.pins[0] || "Fish calculation");
  const setReport = setReportRaw;
  const [showCalc, setShowCalc] = React.useState(true);
  const [ghost, setGhost] = React.useState(null);           // { name, i }: just unstarred while open
  React.useEffect(() => { if (ghost && ghost.name !== report) setGhost(null); }, [report]);
  const stripRef = React.useRef(null);
  const [fitTabs, setFitTabs] = React.useState(null);
  React.useLayoutEffect(() => {
    const el = stripRef.current; if (!el) return;
    const calc = () => {
      const m = el.querySelector(".rep-measure"); if (!m) return;
      // The More button can read "More 9" OR the open report's name (when that report is in the
      // overflow), so the wider of the two is reserved. Tab positions come from their real right
      // edges, which include the gaps and the strip's own padding: summing widths alone let the
      // last tabs spill under the left edge and More run into the star button.
      const kids = [...m.children], [moreShort, moreNamed] = kids.splice(-2).map((x) => x.offsetWidth);
      const cs = getComputedStyle(m), padR = parseFloat(cs.paddingRight) || 0, gap = parseFloat(cs.columnGap) || 0;
      const avail = el.clientWidth - 2;
      // a single tab must never be wider than the strip: cap labels to the room left after the
      // count badge and chevron (a 1 000-character name ran under the star / Browse buttons)
      el.style.setProperty("--rep-lab", Math.max(48, avail - 84) + "px");
      const right = (i) => kids[i].offsetLeft + kids[i].offsetWidth;
      const fit = (moreW) => { let k = 0; while (k < kids.length && right(k) + gap + moreW + padR <= avail) k++; return k; };
      let n = kids.length;
      if (n && right(n - 1) + padR > avail) {
        n = fit(moreShort);
        // the open report lands in the overflow: More shows its name, so make room for that label
        const at = kids.findIndex((x) => x.dataset.current === "1");
        if (at >= n) n = fit(Math.max(moreShort, moreNamed));
      }
      setFitTabs((v) => (v === n ? v : n));
    };
    calc();
    const ro = window.ResizeObserver ? new ResizeObserver(calc) : null;
    if (ro) ro.observe(el);
    return () => ro && ro.disconnect();
  });
  const ctx = useCtx();
  const opts = repDepts();
  const first = opts.find((o) => o.d.id === ctx.dept.id) || opts[0] || { b: NJ_NO_BUILDING, d: NJ_NO_DEPT };
  const [scope, setScope] = React.useState({ b: first.b.id, d: first.d.id, tank: 1 });
  const bld = FACILITY.find((x) => x.id === scope.b) || FACILITY[0] || NJ_NO_BUILDING;
  const dpt = bld.depts.find((x) => x.id === scope.d) || bld.depts[0] || NJ_NO_DEPT;
  const tankList = njDeptTanks(dpt.id);
  const tanks = tankList.length;
  const def = REPORTS[report] || REPORTS["Fish calculation"];
  React.useEffect(() => { if (!REPORTS[report]) setReportRaw(repPins.pins[0] || "Fish calculation"); }, [report, REP_CATALOG.length]);
  const level = def.level;
  const canCreate = window.rbdCanCreate ? rbdCanCreate() : false;
  const mine = def.custom && def.owner === rbdMe();
  // The report declares its scope level; the toolbar enforces it. A department report can never
  // be asked for one tank, a facility report is not scoped at all.
  const deptWide = level !== "tank";
  const facilityWide = level === "facility";
  const eff = facilityWide
    ? { b: "ALL", d: "ALL", tank: 0, lvl: level }
    : { b: scope.b, d: scope.d, tank: deptWide ? 0 : (tankList.some((t) => t.n === scope.tank) ? scope.tank : (tankList[0] || { n: 0 }).n), lvl: level };
  const period = useRepPeriod();
  const rows = React.useMemo(() => repInPeriod(def.rowsFor ? def.rowsFor(eff.b, eff.d, eff.tank) : repSeriesFor(eff.b, eff.d, eff.tank)), [def, eff.b, eff.d, eff.tank, period.from, period.to]);
  const loadingReport = useNjLoading([report, eff.b, eff.d, eff.tank]);
  React.useEffect(() => { if (REPORTS[report]) repPins.touch(report); }, [report]);
  // the table scrolls inside the card down to the window bottom, so the page itself never scrolls
  const repFitRef = React.useRef(null);
  const [repFit, setRepFit] = React.useState(null);
  React.useLayoutEffect(() => {
    const calc = () => {
      const el = repFitRef.current; if (!el) return;
      const sc = el.closest(".content"), card = el.closest(".card");
      const gap = (sc ? parseFloat(getComputedStyle(sc).paddingBottom) || 24 : 24) + 2;
      const chrome = card ? Math.max(0, card.getBoundingClientRect().bottom - el.getBoundingClientRect().bottom) : 0;
      const h = Math.max(320, Math.floor(window.innerHeight - el.getBoundingClientRect().top - gap - chrome));
      setRepFit((v) => (v === h ? v : h));
    };
    calc();
    window.addEventListener("resize", calc);
    const ro = window.ResizeObserver ? new ResizeObserver(calc) : null;
    if (ro) { ro.observe(document.body); repFitRef.current && repFitRef.current.closest(".card") && ro.observe(repFitRef.current.closest(".card")); }
    return () => { window.removeEventListener("resize", calc); ro && ro.disconnect(); };
  }, [loadingReport, report, showCalc, !!building]);
  const scopeFor = (lvl) => lvl === "facility" ? { b: "ALL", d: "ALL", tank: 0, lvl } : { b: scope.b, d: scope.d, tank: lvl === "tank" ? (tankList.some((t) => t.n === scope.tank) ? scope.tank : (tankList[0] || { n: 0 }).n) : 0, lvl };
  if (building && window.ReportBuilderPage) return <window.ReportBuilderPage key={building.id} initial={building} onCancel={() => setBuilding(null)}
    onSaved={(name) => { setBuilding(null); setReportRaw(name); }} />;
  const newReport = () => setBuilding(window.rbdBlank());
  const pickDept = (id) => {
    const o = opts.find((x) => x.d.id === id);
    if (o) { const L = njDeptTanks(o.d.id); setScope({ b: o.b.id, d: o.d.id, tank: (L[0] || { n: 0 }).n }); }
  };
  // The tab strip is the operator's starred set, not the catalog, on ONE line. As many tabs show
  // as fit the strip's width; the rest sit in a More menu at its end (starring is never capped).
  // A report that is open but not starred shows as an italic temporary tab: at the front when it
  // came from Browse, or IN PLACE when you just unstarred it — the strip does not reshuffle under
  // your pointer, and starring it again puts it back in the same position.
  const strip = (() => {
    const list = pins.pins.slice();
    if (!pins.has(report)) list.splice(ghost && ghost.name === report ? Math.min(ghost.i, list.length) : 0, 0, report);
    return list;
  })();
  const fitN = fitTabs == null ? strip.length : fitTabs;
  let shown = strip.slice(0, fitN), more = strip.slice(fitN);
  // the open report is always visible: if it would land under More, More shows its name
  const temp = (t) => t === report && !pins.has(report);
  const onStar = () => {
    if (pins.has(report)) { setGhost({ name: report, i: pins.pins.indexOf(report) }); pins.toggle(report); }
    else if (ghost && ghost.name === report) pins.pinAt(report, ghost.i);
    else pins.toggle(report);
  };
  const usePicker = njFlag("reports_picker");
  const reportCard = (
      <div className="card">
        <div className={"rep-card-head" + (usePicker ? " rep-card-head-pk" : "")}>
          {usePicker ? (
            <div className="rep-pkrow">
              <RepPicker current={report} onOpen={setReport} onBrowse={() => openReportBrowser(report, setReport, setBuilding)} />
              <button type="button" className={"rpk-star rep-card-star" + (pins.has(report) ? " on" : "")} aria-pressed={pins.has(report)}
                onClick={() => pins.toggle(report)} title={pins.has(report) ? "Remove from Starred" : "Add to Starred"} aria-label={pins.has(report) ? "Unstar " + report : "Star " + report}>
                <Icon name="star" size={16} />
              </button>
              <span className="rep-pkrow-r">
                <button className="btn btn-secondary btn-sm" onClick={() => openReportBrowser(report, setReport, setBuilding)}>
                  <Icon name="folder-search" size={16} /> Browse <span className="rep-browse-n data">{REP_CATALOG.length}</span>
                </button>
                {window.RbdNewDialog && <button className="btn btn-primary btn-sm" disabled={!canCreate} title={canCreate ? "Build your own report" : "Needs the Create & Edit Custom Reports permission (Settings · Roles)"} onClick={newReport}><Icon name="plus" size={16} /> New report</button>}
              </span>
            </div>
          ) : <span className="card-title rep-card-t" title={report.length > 60 ? report : undefined}>{report}</span>}
          <span className="rep-card-sub">{[def.sub, repScopeLabel(eff)].filter(Boolean).join(" · ")}{def.custom ? " · Custom report by " + (mine ? "you" : def.owner) : ""}</span>
        </div>
        <div className="rep-toolbar">
          <div className="rep-field">
            <span className="rep-lbl">Department</span>
            <select className="nj-select" value={facilityWide ? "" : scope.d} disabled={facilityWide}
              title={facilityWide ? def.name + " covers the whole facility" : undefined}
              onChange={(e) => pickDept(e.target.value)} aria-label="Department">
              {facilityWide
                ? <option value="">All departments · whole facility</option>
                : FACILITY.map((b) => {
                  const ds = opts.filter((o) => o.b.id === b.id);
                  if (!ds.length) return null;
                  return <optgroup key={b.id} label={b.name}>{ds.map((o) => <option key={o.d.id} value={o.d.id}>{o.d.name} · {o.d.sub}</option>)}</optgroup>;
                })}
            </select>
          </div>
          <div className="rep-field">
            <span className="rep-lbl">Tank</span>
            <select className="nj-select" value={eff.tank} disabled={deptWide}
              title={deptWide ? def.name + " combines every tank in scope" : undefined}
              onChange={(e) => setScope((s) => ({ ...s, tank: Number(e.target.value) }))} aria-label="Tank">
              {deptWide
                ? <option value={0}>{facilityWide ? "All tanks · facility" : "All tanks · " + dpt.name}</option>
                : tankList.map((t) => <option key={t.n} value={t.n}>{dpt.name} · {t.name}</option>)}
            </select>
          </div>
          <div className="rep-sep" />
          <div className="rep-field">
            <span className="rep-lbl">Period</span>
            <NjRange time={false} label="Report period" from={period.from} to={period.to} onChange={(x, y) => period.set(x, y)} />
          </div>
          {(period.from !== REP_FROM0 || period.to !== REP_TO0) && <button className="btn btn-ghost btn-sm" onClick={() => period.set(REP_FROM0, REP_TO0)} title="Back to all days with data">Reset period</button>}
          <div style={{ marginLeft: "auto", display: "flex", gap: 10 }}>
            {def.custom && <button className="btn btn-secondary" onClick={() => openRbdHistory(report)}><Icon name="history" size={16} /> History</button>}
            {def.custom && canCreate && (mine
              ? <button className="btn btn-secondary" onClick={() => setBuilding(repCustom.byName(report))} {...njGateAttrs("Reports", "Create & Edit Custom Reports", "build custom reports")}><Icon name="pencil" size={16} /> Edit</button>
              : <button className="btn btn-secondary" onClick={() => setBuilding(rbdDraftFrom(def, report + " (copy)"))} {...njGateAttrs("Reports", "Create & Edit Custom Reports", "build custom reports")}><Icon name="copy" size={16} /> Duplicate</button>)}
            {def.custom && canCreate && mine && <button className="btn btn-secondary" onClick={() => rbdConfirmDelete(report, null, (n) => setReportRaw(n))} {...njGateAttrs("Reports", "Create & Edit Custom Reports", "delete custom reports")}><Icon name="trash-2" size={16} /> Delete</button>}
            <ExportMenu name={report + " " + repScopeLabel(eff)} />
            <button className="an-cardic" onClick={() => openReportViewer(report, eff)} aria-label="Open in the floating report viewer" title="Open in a floating window that stays open on other screens"><Icon name="square-arrow-out-up-right" size={16} /></button>
          </div>
        </div>

        {loadingReport
          ? <div style={{ padding: "8px 20px 20px" }}><NjSkeleton variant="table" rows={8} cols={6} note={"Building " + report + " \u00b7 " + repScopeLabel(eff) + "\u2026"} /></div>
          : <div className="rep-fit" ref={repFitRef} tabIndex={0} role="region" aria-label={"Report table: " + def.name} style={repFit ? { maxHeight: repFit } : undefined}><ReportTable def={def} showCalc={showCalc} rows={rows} /></div>}

        {(!def.summary || def.summary.length > 0) && <button type="button" className="rep-calc-row" aria-expanded={showCalc} onClick={() => setShowCalc((s) => !s)}>
          <Icon name={showCalc ? "chevron-up" : "chevron-down"} size={16} color="var(--slate-500)" />
          {showCalc ? "Hide calculation" : "Show calculation"}
        </button>}
        <div className="tbl-foot">
          <span className="small rep-calc-foot">{rows.length} days · {report} · {repScopeLabel(eff)} · {repPeriodLabel()}</span>
        </div>
      </div>
  );
  return (
    <AppShell active="reports" title="Reports" crumbs={[report]} statusLevel="ok" scope="facility">
      {!usePicker && (
        <React.Fragment>
      <div className="pagehead">
        <div className="pagehead-row rep-headrow">
          <div className="rep-strip" ref={stripRef}>
            <div className="nj-tabs rep-seg" role="tablist" aria-label="Starred reports">
              {shown.map((t) => <button key={t} role="tab" aria-selected={t === report} tabIndex={t === report ? 0 : -1} className={"nj-tab" + (temp(t) ? " rep-seg-temp" : "")}
                title={temp(t) ? "Not starred · star it to keep it here" : undefined} onClick={() => setReport(t)}><span className="nj-tab-l" data-label={t}><span className="nj-tab-t" title={t.length > 32 ? t : undefined}>{t}</span></span></button>)}
              {more.length > 0 && <RepTabMore items={more} current={report} onPick={setReport} />}
            </div>
            {/* invisible copy of every tab, measured to decide how many fit */}
            <div className="nj-tabs rep-seg rep-measure" aria-hidden="true">
              {strip.map((t) => <span key={t} data-current={t === report ? "1" : undefined} className={"nj-tab" + (temp(t) ? " rep-seg-temp" : "")}><span className="nj-tab-l" data-label={t}><span className="nj-tab-t">{t}</span></span></span>)}
              <span className="nj-tab rep-measure-more">More <span className="nj-tab-n">99</span> <Icon name="chevron-down" size={14} /></span>
              <span className="nj-tab rep-measure-more"><span className="nj-tab-t">{report}</span> <span className="nj-tab-n">99</span> <Icon name="chevron-down" size={14} /></span>
            </div>
          </div>
          <div className="pagehead-right rep-tabs">
            <button className={"btn btn-secondary btn-sm rep-pinbtn" + (pins.has(report) ? " on" : "")} onClick={onStar}
              aria-pressed={pins.has(report)} title={pins.has(report) ? "Unpin " + report + " from the tabs" : "Pin " + report + " to the tabs"}>
              <Icon name="star" size={16} />
            </button>
            <button className="btn btn-secondary btn-sm" onClick={() => openReportBrowser(report, setReport, setBuilding)}>
              <Icon name="folder-search" size={16} /> Browse
              <span className="rep-browse-n data">{REP_CATALOG.length}</span>
            </button>
            {window.RbdNewDialog && <button className="btn btn-primary" disabled={!canCreate} title={canCreate ? "Build your own report" : "Needs the Create & Edit Custom Reports permission (Settings · Roles)"} onClick={newReport}><Icon name="plus" size={16} /> New report</button>}
          </div>
        </div>
      </div>
        </React.Fragment>
      )}

      {reportCard}
    </AppShell>
  );
}

window.ReportsScreen = ReportsScreen;
// data exported so the mobile app renders the SAME report definitions (desktop is the source
// of truth for report content; mobile only re-lays it out).
Object.assign(window, { repCanon, REP_COL: COL, repSeriesFor, repScopeLabel, repDepts, ReportTable, REPORTS, REP_CATALOG, REP_CATS, REP_LEVELS, repPins, openReportBrowser, REP_SERIES: SERIES, REP_DATES: DATES, repCalcStats: calcStats });
