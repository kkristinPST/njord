// fish-biology.jsx — Fish Biology / Fish Welfare (Fish Biology sidebar item)
// Structure: Overview · Mortality (summary → report / new registration) · Welfare (see fish-welfare.jsx).
// NOTE: welfare bands / derived "welfare score" verdicts were removed — the platform records
// 0–3 indicator scores per fish and nothing else. Do not reintroduce them.

function BioTabs({ active, onChange }) {
  const tabs = ["Overview", "Mortality", "Welfare"];
  return <NjTabs variant="page" label="Fish Biology sections" items={tabs} value={active} onChange={onChange} />;
}

// ───────────────────────── shared data ─────────────────────────
// ───────────────────────── mortality ─────────────────────────
const CAUSES = [
  { label: "Unknown (F→C)", value: 63.5, color: "var(--primary)" },
  { label: "Handling", value: 28.0, color: "#7DD3FC" },
  { label: "Infectious (TAN / DPN)", value: 6.5, color: "var(--warning)" },
  { label: "Other", value: 2.0, color: "var(--slate-300)" },
];
const MORT_TOTAL = 22637;
function CauseDonut() {
  const size = 176, sw = 26, r = (size - sw) / 2 - 1, cx = size / 2, c = 2 * Math.PI * r;
  let acc = 0;
  return (
    <div className="donut" style={{ width: size, height: size }}>
      <svg viewBox={`0 0 ${size} ${size}`} style={{ width: size, height: size }}>
        {CAUSES.map((s, i) => {
          const len = (s.value / 100) * c;
          const el = <circle key={i} cx={cx} cy={cx} r={r} fill="none" stroke={s.color} strokeWidth={sw} strokeDasharray={`${len} ${c - len}`} strokeDashoffset={-acc} />;
          acc += len; return el;
        })}
      </svg>
      <div className="donut-center"><span className="lbl">Dead</span><span className="val" style={{ fontSize: 24 }}>{(MORT_TOTAL / 1000).toFixed(1)}k</span></div>
    </div>
  );
}
function CauseCard({ action }) {
  return (
    <div className="card">
      <div className="card-head">
        <div className="card-head-l"><Icon name="chart-pie" size={16} color="var(--slate-600)" /><span className="card-title">Cause of Death</span></div>
        {action}
      </div>
      <div className="card-body">
        <div className="donut-wrap">
          <CauseDonut />
          <div className="donut-legend">
            {CAUSES.map((c) => (
              <div className="legend-row" key={c.label}>
                <span className="legend-dot" style={{ background: c.color }} />
                <span className="legend-name">{c.label}</span>
                <span className="legend-pct">{c.value.toFixed(1)} %</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

// A registration is ONE tank + ONE batch at one time, holding one or more cause lines. Operators
// asked for this shape: a tank rarely dies of a single cause, and re-picking the tank and re-typing
// the batch for every cause was the slowest part of the old one-line-per-cause form.
// The seed history lives in lib/mortality-causes.jsx (DF_HISTORY, by department + tank number) so
// the batch list (dfBatchList) is the same on mobile; here each record gets the desktop's tank label.
const dfLoc = (deptId, n) => { const t = njDeptTanks(deptId).find((x) => x.n === n); return t ? t.bld + " · " + t.dept.split(" · ")[0] + " · Tank " + n : "Tank " + n; };
const DEADFISH = DF_HISTORY.map((d) => ({ ...d, loc: dfLoc(d.deptId, d.n) }));
const dfSum = (lines) => lines.reduce((a, l) => a + (l.n || 0), 0);
// Same cause + subcause on two lines is one fact said twice: fold it into one line (counts added,
// notes kept) rather than writing two register rows the cause report would double-list.
function dfMergeLines(lines) {
  const out = [];
  lines.forEach((l) => {
    const hit = out.find((o) => o.cause === l.cause && o.sub === l.sub);
    if (hit) { hit.n += l.n; if (l.comment) hit.comment = hit.comment ? hit.comment + "; " + l.comment : l.comment; }
    else out.push({ cause: l.cause, sub: l.sub || "", n: l.n, comment: l.comment || "" });
  });
  return out;
}
// registrations of this session, newest first (seeded with the demo history), shared by the
// Mortality summary and the Fish Tank dock's dialog so a save shows up in the list at once
let dfSeq = 0;
const dfSaved = { list: DEADFISH.map((d) => ({ ...d, id: "df" + ++dfSeq })), subs: new Set() };
function useDfSaved() {
  const [, tick] = React.useReducer((x) => x + 1, 0);
  React.useEffect(() => { dfSaved.subs.add(tick); return () => { dfSaved.subs.delete(tick); }; }, []);
  return dfSaved.list;
}
// write lines to a registration: into an existing one (id given: "add another cause") or a new one
function dfSave({ id, t, loc, batch, lines }) {
  const tk = DF_TANKS.find((x) => x.label === loc) || {}; // deptId + n: what the batch pickers read
  let rec = id && dfSaved.list.find((r) => r.id === id);
  if (rec) {
    rec = { ...rec, lines: dfMergeLines(rec.lines.concat(lines)) };
    dfSaved.list = dfSaved.list.map((r) => (r.id === id ? rec : r));
  } else {
    rec = { id: "df" + ++dfSeq, t, loc, deptId: tk.deptId, n: tk.n, batch, by: window.njSessionUser ? njSessionUser() : "", lines: dfMergeLines(lines), fresh: true };
    dfSaved.list = [rec].concat(dfSaved.list);
  }
  dfSaved.subs.forEach((f) => f());
  return rec;
}
function dfShortTs(ms) { const d = new Date(ms), p = (n) => String(n).padStart(2, "0"); return p(d.getDate()) + "/" + p(d.getMonth() + 1) + " " + p(d.getHours()) + ":" + p(d.getMinutes()); }
// One tank's registrations (newest first) and today's total, for the Fish Tank dock: its
// "Dead fish · today" is DERIVED from the register, so a registration made anywhere (the dock's
// dialog, the full form, "+ Cause") shows up there at once. `list` is useDfSaved()'s list.
function dfTankMortality(list, tank) {
  const tk = DF_TANKS.find((t) => t.id === tank.tag) || DF_TANKS.find((t) => t.n === tank.n);
  const recs = tk ? list.filter((r) => r.deptId === tk.deptId && r.n === tk.n) : [];
  const day = dfShortTs(window.njClockNow ? njClockNow() : Date.now()).split(" ")[0];
  const today = recs.filter((r) => r.t.split(" ")[0] === day).reduce((a, r) => a + dfSum(r.lines), 0);
  return { recs, today };
}

function RegistrationsCard({ action, limit = 8 }) {
  const rows = useDfSaved().slice(0, limit);
  return (
    <div className="card">
      <div className="card-head">
        <div className="card-head-l"><Icon name="list" size={16} color="var(--slate-600)" /><span className="card-title">Recent Registrations</span></div>
        {action}
      </div>
      {/* scrolls sideways rather than spilling past the card at large text sizes */}
      <div className="dfr-scroll">
      <table className="tbl dfr-tbl">
        <thead><tr><th>Time</th><th>Tank · batch · causes</th><th className="num" style={{ textAlign: "right" }}>Fish</th><th><span className="sr-only">Actions</span></th></tr></thead>
        <tbody>
          {rows.map((d) => {
            const all = d.lines.map((l) => dfCauseLabel(l) + " " + l.n.toLocaleString("nb-NO")).join("\n");
            return (
              <tr key={d.id} className={d.fresh ? "dfr-fresh" : undefined}>
                <td><span className="data td-strong">{d.t}</span></td>
                {/* causes sit under the tank and batch, not in a column of their own: the card is half the
                    page wide and a fifth column pushed Fish and "+ Cause" out of it */}
                <td title={all}>
                  <span className="dfr-loc">{d.loc}</span><span className="dfr-batch data">{d.batch}</span>
                  <span className="dfr-cause">{d.lines[0].sub || d.lines[0].cause}{d.lines.length > 1 && <span className="dfr-more"> +{d.lines.length - 1} more</span>}</span>
                </td>
                <td className="num" style={{ textAlign: "right" }}><span className="data td-strong">{dfSum(d.lines).toLocaleString("nb-NO")}</span></td>
                <td className="dfr-act">
                  <button className="linkbtn dfr-add" title={`Add another cause to ${d.loc} · batch ${d.batch}`} aria-label={`Add another cause to ${d.loc}, batch ${d.batch}, registered ${d.t}`}
                    onClick={() => njOpenDeadfishRegistration(null, { record: d })}><Icon name="plus" size={14} /> Cause</button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      </div>
    </div>
  );
}

// daily mortality timeline (2 series)
const DAYS14 = Array.from({ length: 14 }, (_, i) => `${17 + i > 28 ? 17 + i - 28 : 17 + i}`);
const MORT_A = [310, 280, 350, 540, 420, 380, 460, 700, 520, 480, 600, 858, 1091, 754];
const MORT_B = [180, 210, 160, 240, 300, 280, 220, 360, 410, 300, 280, 200, 320, 260];
// ---- the report's period and what it is compared with ----
// Daily = the last 14 days against the 14 before them; Weekly = the last 8 weeks against the 8
// before them. The previous period is drawn dashed in the same colour, and every figure says
// whether mortality went up or down — on the Dashboard only the 7-day KPI did that.
const MR_END = new Date(2026, 2, 2);                        // report end: 02 Mar 2026
function mrRand(seed) { let x = seed; return () => { x = (x * 9301 + 49297) % 233280; return x / 233280; }; }
function mrHistory(cur, seed, n) {
  const r = mrRand(seed), base = cur.slice(0, 7).reduce((a, v) => a + v, 0) / 7;
  return Array.from({ length: n }, (_, i) => Math.round(base * (0.82 + 0.22 * Math.sin(i / 9)) * (0.75 + 0.5 * r())));
}
const MR_SERIES = [
  { name: "Building 3", color: "var(--critical)", daily: mrHistory(MORT_A, 11, 98).concat(MORT_A) },
  { name: "DPT2", color: "var(--primary)", daily: mrHistory(MORT_B, 23, 98).concat(MORT_B) },
];
const MR_N = MR_SERIES[0].daily.length;                     // 112 days
function mrDate(i) { const d = new Date(MR_END); d.setDate(d.getDate() - (MR_N - 1 - i)); return d; }
const mrFmt = (d) => d.getDate() + " " + ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][d.getMonth()];
function mrPeriod(mode) {
  const days = mode === "weekly" ? 56 : 14, step = mode === "weekly" ? 7 : 1, n = days / step;
  const curFrom = MR_N - days, prevFrom = MR_N - 2 * days;
  const bucket = (arr, from) => Array.from({ length: n }, (_, i) => arr.slice(from + i * step, from + (i + 1) * step).reduce((a, v) => a + v, 0));
  return {
    mode, days, n, unitLbl: mode === "weekly" ? "8 weeks" : "14 days",
    labels: Array.from({ length: n }, (_, i) => mrFmt(mrDate(curFrom + i * step))),
    curRange: mrFmt(mrDate(curFrom)) + " – " + mrFmt(mrDate(MR_N - 1)) + " 2026",
    prevRange: mrFmt(mrDate(prevFrom)) + " – " + mrFmt(mrDate(curFrom - 1)),
    series: MR_SERIES.map((sr) => ({ ...sr, cur: bucket(sr.daily, curFrom), prev: bucket(sr.daily, prevFrom) })),
    peakOf: (i) => mrDate(curFrom + i * step),
  };
}
const mrSum = (a) => a.reduce((x, v) => x + v, 0);
// change against the previous period: more dead fish is worse, so ▲ is red and ▼ is green
function mrDelta(cur, prev) {
  if (!prev) return { pct: null, txt: "no previous data", dir: "flat" };
  const pct = (cur - prev) / prev * 100, r = Math.round(pct);
  if (r === 0) return { pct, txt: "same as previous", dir: "flat" };
  return { pct, txt: (r > 0 ? "▲ " : "▼ ") + Math.abs(r) + " %", dir: "flat" };   // the arrow carries the direction; colour is for alarms
}
function MrChange({ cur, prev, vs }) {
  const d = mrDelta(cur, prev);
  return <span className={"mr-chg " + (d.dir === "down" ? "worse" : d.dir === "up" ? "better" : "same")} title={"Previous: " + prev.toLocaleString("nb-NO") + (vs ? " · " + vs : "")}>{d.txt}</span>;
}

function MortalityTimeline({ per, showPrev }) {
  const W = 720, H = 210;
  const all = per.series.flatMap((s) => s.cur.concat(showPrev ? s.prev : []));
  const top = Math.max(1, ...all), step = Math.pow(10, Math.floor(Math.log10(top))) / 2;
  const max = Math.ceil(top * 1.08 / step) * step;
  const ticks = [1, 0.75, 0.5, 0.25, 0].map((f) => Math.round(max * f));
  const xs = (i) => (per.n > 1 ? (i / (per.n - 1)) * W : W / 2);
  const ys = (v) => H - (v / max) * H;
  const path = (arr) => arr.map((v, i) => `${i === 0 ? "M" : "L"}${xs(i).toFixed(1)},${ys(v).toFixed(1)}`).join(" ");
  const every = per.n > 10 ? 2 : 1;
  return (
    <div className="lc">
      <div className="lc-plot">
        {ticks.map((t) => <div className="lc-grid" key={t} style={{ bottom: (t / max) * 100 + "%" }}><span className="gl">{t.toLocaleString("nb-NO")}</span></div>)}
        <svg className="lc-svg" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none">
          {showPrev && per.series.map((s) => <path key={"p" + s.name} d={path(s.prev)} fill="none" stroke={s.color} strokeWidth="1.5" strokeDasharray="4 4" opacity=".55" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />)}
          {per.series.map((s) => <path key={s.name} d={path(s.cur)} fill="none" stroke={s.color} strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />)}
        </svg>
      </div>
      <div className="lc-x">{per.labels.map((d, i) => <span key={i}>{i % every === 0 ? d : ""}</span>)}</div>
      <div className="chart-legend mr-legend" style={{ marginTop: 10 }}>
        {per.series.map((s) => (
          <span className="ci" key={s.name}><span className="legend-dot" style={{ background: s.color }} /> {s.name}
            <span className="data mr-leg-n">{mrSum(s.cur).toLocaleString("nb-NO")}</span>
            <MrChange cur={mrSum(s.cur)} prev={mrSum(s.prev)} vs={"previous " + per.unitLbl} /></span>
        ))}
        {showPrev && <span className="ci mr-leg-prev"><span className="mr-dash" /> Previous {per.unitLbl} ({per.prevRange})</span>}
      </div>
    </div>
  );
}
function MortalityReport({ onBack }) {
  const [mode, setMode] = React.useState("daily");
  const [showPrev, setShowPrev] = React.useState(true);
  const [grp, setGrp] = React.useState("area");      // "area": one line per area · "total": one line
  const per0 = mrPeriod(mode);
  // "All areas" adds the areas into one line (current and previous period alike)
  const per = grp === "total" ? { ...per0, series: [{ name: "All areas", color: "var(--primary)",
    cur: per0.series[0].cur.map((_, i) => per0.series.reduce((a, x) => a + x.cur[i], 0)),
    prev: per0.series[0].prev.map((_, i) => per0.series.reduce((a, x) => a + x.prev[i], 0)) }] } : per0;
  const tot = mrSum(per.series.map((s) => mrSum(s.cur))), ptot = mrSum(per.series.map((s) => mrSum(s.prev)));
  const dT = mrDelta(tot, ptot);
  const sumBy = (k) => per.series[0][k].map((_, i) => per.series.reduce((a, s) => a + s[k][i], 0));
  const curTot = sumBy("cur"), prevTot = sumBy("prev");
  const pi = curTot.indexOf(Math.max(...curTot)), pk = Math.max(...curTot), ppk = Math.max(...prevTot);
  const peakSeries = per.series.reduce((m, s) => (s.cur[pi] > m.cur[pi] ? s : m), per.series[0]);
  const vs = " vs previous " + per.unitLbl;
  return (
    <React.Fragment>
      <button className="bio-back" onClick={onBack}><Icon name="arrow-left" size={16} /> Back to Mortality</button>
      <div className="bio-actionbar">
        <div className="bio-actionbar-l">
          <span className="ttl">Mortality Report</span>
          <span className="sub">{per.curRange} · compared with {per.prevRange}</span>
        </div>
        <div className="bio-actions">
          <div className="segmented" role="group" aria-label="Period">
            <button className={"seg" + (mode === "daily" ? " active" : "")} onClick={() => setMode("daily")}>Days · 14</button>
            <button className={"seg" + (mode === "weekly" ? " active" : "")} onClick={() => setMode("weekly")}>Weeks · 8</button>
          </div>
          <div className="segmented" role="group" aria-label="Lines on the chart">
            <button className={"seg" + (grp === "area" ? " active" : "")} onClick={() => setGrp("area")}>By area</button>
            <button className={"seg" + (grp === "total" ? " active" : "")} onClick={() => setGrp("total")}>All areas</button>
          </div>
          <ExportMenu name={"mortality report " + (mode === "weekly" ? "weekly" : "daily")} data={() => ({
            cols: [mode === "weekly" ? "Week from" : "Date"].concat(per.series.map((x) => x.name), per.series.map((x) => x.name + " · previous period")),
            rows: per.labels.map((d, i) => [d].concat(per.series.map((x) => x.cur[i]), per.series.map((x) => x.prev[i]))) })} />
        </div>
      </div>
      <div className="kpi-row" style={{ marginBottom: 16 }}>
        <KpiCard label={"Total Dead · " + per.unitLbl} value={tot.toLocaleString("nb-NO")} delta={dT.txt + vs} deltaDir={dT.dir} icon="fish" />
        <KpiCard label="Avg Daily" value={Math.round(tot / per.days).toLocaleString("nb-NO")} delta={mrDelta(tot / per.days, ptot / per.days).txt + " · was " + Math.round(ptot / per.days)} deltaDir={dT.dir} icon="trending-down" />
        <KpiCard label={mode === "weekly" ? "Peak Week" : "Peak Day"} value={pk.toLocaleString("nb-NO")} delta={(mode === "weekly" ? "w/c " : "") + mrFmt(per.peakOf(pi)) + " · " + peakSeries.name + " · previous peak " + ppk.toLocaleString("nb-NO")} deltaDir={mrDelta(pk, ppk).dir} icon="calendar" />
        <KpiCard label="Dominant Cause" value="63.5" unit="%" delta="Unknown (F→C)" deltaDir="flat" icon="chart-pie" />
      </div>
      <div className="bio-grid2">
        <div className="card">
          <div className="card-head">
            <div className="card-head-l"><Icon name="activity" size={16} color="var(--slate-600)" /><span className="card-title">Mortality Timeline · {mode === "weekly" ? "weekly" : "daily"}</span></div>
            <label className="mr-prev-t"><input type="checkbox" checked={showPrev} onChange={(e) => setShowPrev(e.target.checked)} /> Show previous {per.unitLbl}</label>
          </div>
          <div className="card-body"><MortalityTimeline per={per} showPrev={showPrev} /></div>
        </div>
        <CauseCard />
      </div>
    </React.Fragment>
  );
}

// ---- multi-location deadfish registration (register several tanks in one pass) ----
// Locations come from the shared tank register (lib/facility.jsx): a hand-written list drifted
// into claiming DPT2 owned Tank 3, so the same tank number named a different department here
// than in the welfare register. **Never re-type a tank list.**
const DF_TANKS = njAllTanks().map((t) => ({ id: t.tag, label: dfLoc(t.deptId, t.n), deptId: t.deptId, n: t.n, bld: t.bld, dept: t.dept.split(" · ")[0] }));
// Cause of death is a two-level register (cause → subcause): several countries report at the
// subcause level, so the list grows past what a <select> can serve. Hence a searchable picker
// — typing filters causes AND subcauses; a cause can still be logged on its own.
// DF_CAUSE_TREE + dfCauseLabel now live in lib/mortality-causes.jsx (shared with mobile).

// ---- location scope: Building / Department filter chips at the top of the registration ----
// A location is picked from a plain select on each line; the chips above narrow what that select
// offers. (A dropdown that opened into a building/department/tank panel was tried and dropped: a
// select should select, and filtering belongs where every line can see it.)
function DfScopeBar({ scope, setScope, options }) {
  const blds = [...new Set(options.map((t) => t.bld))];
  const depts = []; options.filter((t) => !scope.bld || t.bld === scope.bld).forEach((t) => { if (!depts.some((d) => d.id === t.deptId)) depts.push({ id: t.deptId, name: t.dept, bld: t.bld }); });
  const n = options.filter((t) => (!scope.bld || t.bld === scope.bld) && (!scope.dept || t.deptId === scope.dept)).length;
  const Chip = ({ on, onClick, children }) => <button type="button" role="radio" aria-checked={on} className={"nj-fchip" + (on ? " on" : "")} onClick={onClick}>{children}</button>;
  return (
    <div className="dfx-scope">
      <div className="dfx-scope-g" role="radiogroup" aria-label="Building">
        <span className="dfx-scope-l">Building</span>
        <Chip on={!scope.bld} onClick={() => setScope({ bld: "", dept: "" })}>All</Chip>
        {blds.map((b) => <Chip key={b} on={scope.bld === b} onClick={() => setScope({ bld: b, dept: "" })}>{b}</Chip>)}
      </div>
      <div className="dfx-scope-g" role="radiogroup" aria-label="Department">
        <span className="dfx-scope-l">Department</span>
        <Chip on={!scope.dept} onClick={() => setScope((s) => ({ ...s, dept: "" }))}>All</Chip>
        {depts.map((d) => <Chip key={d.id} on={scope.dept === d.id} onClick={() => setScope((s) => ({ ...s, dept: d.id }))}>{d.name}{!scope.bld && <span className="nj-fchip-sub">{d.bld.replace("Building ", "B")}</span>}</Chip>)}
      </div>
      <span className="dfx-scope-n caption">{n} tank{n === 1 ? "" : "s"} in the location list</span>
    </div>
  );
}

// ---- recently used causes, per user; a short "most used" set until there are any ----
const DF_RECENT_LS = "nj_df_cause_recent_v1";
const DF_MOST_USED = [{ cause: "Unknown", sub: "" }, { cause: "Mechanical damage", sub: "Handling injury" }, { cause: "Runt / poor growth", sub: "Non-feeder" }, { cause: "Handling / grading", sub: "Grading" }];
function dfRecentLoad() { try { const v = JSON.parse(localStorage.getItem(njUserKey(DF_RECENT_LS))); return Array.isArray(v) ? v : []; } catch (e) { return []; } }
function dfRecentPush(c) {
  const list = [c].concat(dfRecentLoad().filter((x) => !(x.cause === c.cause && x.sub === c.sub))).slice(0, 5);
  try { localStorage.setItem(njUserKey(DF_RECENT_LS), JSON.stringify(list)); } catch (e) {}
}

function DfCausePicker({ row, line, onPick, invalid }) {
  const [open, setOpen] = React.useState(false);
  const [q, setQ] = React.useState("");
  const [pos, setPos] = React.useState(null);
  const ref = React.useRef(null);
  const btnRef = React.useRef(null);
  // the row lives in a clipped, horizontally scrolling table — a fixed-position popover keeps
  // the list whole instead of being cut off by .dfx-card's overflow.
  const place = () => {
    const r = btnRef.current && btnRef.current.getBoundingClientRect();
    if (!r) return;
    const w = Math.max(300, r.width);
    const M = 12; // viewport margin
    const below = window.innerHeight - r.bottom - M, above = r.top - M;
    const drop = below >= 240 || below >= above; // prefer below unless clearly more room above
    // Clamp to the viewport: an un-clamped flip put the list at top:-119 in a short window,
    // making the first causes unreachable. The list height follows the space that exists.
    const avail = Math.max(180, (drop ? below : above) - 56);
    setPos({ left: Math.max(M, Math.min(r.left, window.innerWidth - w - M)), width: w, maxList: Math.min(264, avail),
      top: drop ? Math.min(r.bottom + 4, window.innerHeight - M - 120) : null,
      bottom: drop ? null : Math.min(window.innerHeight - r.top + 4, window.innerHeight - M - 120) });
  };
  const openNow = () => { place(); setOpen(true); };
  const close = (refocus) => { setOpen(false); setQ(""); if (refocus && btnRef.current) btnRef.current.focus(); };
  React.useEffect(() => {
    if (!open) return;
    const away = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    // capture + stopPropagation: Esc must dismiss the picker only — it was bubbling to the
    // dialog and closing the whole registration modal, losing every row the operator typed.
    const esc = (e) => { if (e.key === "Escape") { e.stopPropagation(); close(true); } };
    document.addEventListener("mousedown", away); document.addEventListener("keydown", esc, true);
    window.addEventListener("resize", place); window.addEventListener("scroll", place, true);
    return () => {
      document.removeEventListener("mousedown", away); document.removeEventListener("keydown", esc, true);
      window.removeEventListener("resize", place); window.removeEventListener("scroll", place, true);
    };
  }, [open]);
  const ql = q.trim().toLowerCase();
  const groups = DF_CAUSE_TREE.map((g) => {
    const hit = g.cause.toLowerCase().includes(ql);
    const subs = (g.subs || []).filter((s) => !ql || hit || s.toLowerCase().includes(ql));
    return (!ql || hit || subs.length) ? { cause: g.cause, subs } : null;
  }).filter(Boolean);
  const pick = (cause, sub) => { dfRecentPush({ cause, sub: sub || "" }); onPick({ cause, sub: sub || "" }); close(true); };
  const label = dfCauseLabel(row);
  const recent = dfRecentLoad();
  // your recent picks first, topped up with the most-used set so the shortcut list is never thin
  const quick = recent.concat(DF_MOST_USED.filter((m) => !recent.some((r) => r.cause === m.cause && r.sub === m.sub)))
    .filter((c) => DF_CAUSE_TREE.some((g) => g.cause === c.cause && (!c.sub || (g.subs || []).includes(c.sub)))).slice(0, Math.max(4, recent.length));
  return (
    <div className="dfx-cp-wrap" ref={ref}>
      <button type="button" ref={btnRef} className={"form-input sel dfx-causebtn" + (label ? "" : " dfx-ph") + (invalid ? " dfx-bad" : "")} aria-haspopup="listbox" aria-expanded={open} aria-invalid={invalid || undefined}
        aria-label={`Cause of death, line ${line}${label ? ": " + label : ""}`} aria-required="true" title={label || "Select cause"} onClick={() => (open ? setOpen(false) : openNow())}>
        <span className="dfx-causetxt">{row.cause ? <React.Fragment><span className="dfx-cause-1">{row.cause}</span>{row.sub && <span className="dfx-cause-2">{row.sub}</span>}</React.Fragment> : "Select cause…"}</span>
        <Icon name="chevron-down" size={14} color="var(--slate-400)" />
      </button>
      {open && pos && (
        <div className="dfx-cp" role="dialog" aria-label="Pick cause of death"
          style={{ left: pos.left, width: pos.width, top: pos.top == null ? "auto" : pos.top, bottom: pos.bottom == null ? "auto" : pos.bottom }}
          onKeyDown={(e) => {
            if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
            const opts = [...e.currentTarget.querySelectorAll('[role="option"]')];
            if (!opts.length) return;
            e.preventDefault();
            const i = opts.indexOf(document.activeElement);
            const n = i < 0 ? (e.key === "ArrowDown" ? 0 : opts.length - 1) : Math.max(0, Math.min(opts.length - 1, i + (e.key === "ArrowDown" ? 1 : -1)));
            opts[n].focus();
          }}>
          <div className="dfx-cp-search field">
            <Icon name="search" size={14} color="var(--slate-400)" />
            <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search cause or subcause…" aria-label="Search causes · arrow down to the list" />
          </div>
          <div className="dfx-cp-list" role="listbox" aria-label="Causes of death" style={{ maxHeight: pos.maxList }}>
            {!ql && quick.length > 0 && (
              <div className="dfx-cp-grp dfx-cp-quick">
                <div className="dfx-cp-cause dfx-cp-qh" role="presentation">{recent.length ? "Recently & most used" : "Most used"}<span className="dfx-cp-n">{quick.length}</span></div>
                {quick.map((c) => (
                  <button type="button" role="option" aria-selected={row.cause === c.cause && row.sub === c.sub} key={"q" + c.cause + c.sub} className={"dfx-cp-sub" + (row.cause === c.cause && row.sub === c.sub ? " on" : "")} onClick={() => pick(c.cause, c.sub)}>
                    {c.sub || c.cause}{c.sub && <span className="dfx-cp-qc"> · {c.cause}</span>}
                  </button>
                ))}
              </div>
            )}
            {groups.length === 0 && <NjInline icon="search-x">No cause matches “{q.trim()}”</NjInline>}
            {groups.map((g) => (
              <div className="dfx-cp-grp" key={g.cause}>
                <button type="button" role="option" aria-selected={row.cause === g.cause && !row.sub} className={"dfx-cp-cause" + (row.cause === g.cause && !row.sub ? " on" : "")} onClick={() => pick(g.cause, "")}>
                  {g.cause}<span className="dfx-cp-n">{g.subs.length ? g.subs.length : "—"}</span>
                </button>
                {g.subs.map((s) => (
                  <button type="button" role="option" aria-selected={row.cause === g.cause && row.sub === s} key={s} className={"dfx-cp-sub" + (row.cause === g.cause && row.sub === s ? " on" : "")} onClick={() => pick(g.cause, s)}>{s}</button>
                ))}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
// Batch is PICKED from the system's batch list (dfBatchList, lib/mortality-causes.jsx): typing
// 21-2-11-0-26-26 on every registration was slow and the one field that got typos. The system does
// not know which batch is in which tank, so the list is plain batch numbers, starts empty and does
// not wait for the tank. No "Other batch…": a batch that is not on the list is added to the batch
// register (Manage Batches), not typed into one registration. Also used by the welfare form.
function DfBatchSelect({ id, value, onChange, invalid, className }) {
  const list = dfBatchList();
  return (
    <select id={id} className={"form-input dfx-mono" + (value ? "" : " dfx-ph") + (invalid ? " dfx-bad" : "") + (className ? " " + className : "")}
      value={value} aria-invalid={invalid || undefined} onChange={(ev) => onChange(ev.target.value)}>
      <option value="">Select batch…</option>
      {list.map((b) => <option key={b} value={b}>{b}</option>)}
      {value && !list.includes(value) && <option value={value}>{value}</option>}
    </select>
  );
}
function DfBatchPick({ e, api, invalid }) {
  const id = `dfe-batch-${e.key}`;
  return (
    <React.Fragment>
      <label htmlFor={id}>Batch <span className="req">required</span></label>
      <DfBatchSelect id={id} value={e.batch} invalid={invalid} onChange={(v) => api.updEntry(e.key, { batch: v })} />
    </React.Fragment>
  );
}

// Count with − / + beside it, the parameter dialog's "New value" stepper (pe-step) in a form-row
// size. Arrow Up / Down step by 1 (Shift: 10); the count never steps below 1 — 0 dead fish is
// not a cause line. Typing stays the fast path for a count of 403.
function DfCount({ id, value, onChange, label, invalid }) {
  const n = parseInt(value, 10) || 0;
  const step = (d) => onChange(String(Math.max(1, n + d)));
  return (
    <div className={"dfx-stepper" + (invalid ? " bad" : "")}>
      <button type="button" className="pe-step" tabIndex={-1} aria-label={"Decrease " + label.toLowerCase()} disabled={n <= 1} onClick={() => step(-1)}><Icon name="minus" size={16} /></button>
      <input id={id} className="dfx-count data" type="text" inputMode="numeric" autoComplete="off" placeholder="0" aria-label={label} aria-invalid={invalid || undefined}
        value={value} onChange={(ev) => onChange(ev.target.value.replace(/[^0-9]/g, ""))}
        onKeyDown={(ev) => { if (ev.key === "ArrowUp" || ev.key === "ArrowDown") { ev.preventDefault(); step((ev.key === "ArrowUp" ? 1 : -1) * (ev.shiftKey ? 10 : 1)); } }} />
      <button type="button" className="pe-step" tabIndex={-1} aria-label={"Increase " + label.toLowerCase()} onClick={() => step(1)}><Icon name="plus" size={16} /></button>
    </div>
  );
}

// ---- registration form state ----
// Entries are tank + batch, each holding cause lines (cause + count + note). The tank and batch
// are entered ONCE per entry; "Add another cause" appends a line under them. Shared by the full
// page (several tanks in one pass) and the Fish Tank dock's dialog (one tank, locked).
// `init` pre-fills the first entry: { loc } from the dock, { loc, batch } when adding to a registration.
//
// Validation waits for Register. Operators often type the count FIRST and pick the tank, batch and
// cause after; warning "not registered · pick a cause" the moment a count was typed told them off
// for filling the form in their own order. So nothing is flagged while filling in. Register checks
// everything, and only then are the missing fields marked (kept live until fixed). Register writes
// all or nothing: a line with a count but no cause is a mistake to fix, not something to drop.
const dfN = (l) => parseInt(l.n, 10) || 0;
const dfLineReady = (e, l) => !!(e.loc && e.batch.trim() && l.cause && dfN(l) > 0);
const dfLineBlank = (l) => !l.cause && l.n === "" && !(l.comment || "").trim();
const dfSameCause = (a, b) => !!a.cause && a.cause === b.cause && (a.sub || "") === (b.sub || "");
// Has the operator put anything into this entry? (a tank prefilled by the dialog does not count)
const dfEntryUsed = (e, prefilled) => (!prefilled && !!e.loc) || !!e.batch.trim() || e.lines.some((l) => !dfLineBlank(l));
// What blocks Register for one entry: { needs: ["tank", "batch"], lines: { lineKey: { t, cause, count } }, n }.
// `required`: the entry must be complete even when nothing is in it (the dialog's, or an empty form).
function dfEntryIssues(e, required) {
  const out = { needs: [], lines: {}, n: 0 };
  if (!required && !dfEntryUsed(e, false)) return out; // an untouched extra tank is ignored
  out.needs = [!e.loc && "tank", !e.batch.trim() && "batch"].filter(Boolean);
  const filled = e.lines.filter((l) => !dfLineBlank(l));
  (filled.length ? filled : e.lines.slice(0, 1)).forEach((l) => {
    const noCause = !l.cause, noCount = dfN(l) <= 0;
    const t = noCause && noCount ? "Pick a cause and enter a count" : noCause ? "Pick a cause" : l.n === "" ? "Enter a count" : noCount ? "Count must be more than 0" : null;
    if (t) out.lines[l.key] = { t, cause: noCause, count: noCount };
  });
  out.n = out.needs.length + Object.keys(out.lines).length;
  return out;
}
function useDeadfishEntries(init) {
  const seq = React.useRef(0);
  const newLine = () => ({ key: ++seq.current, cause: "", sub: "", n: "", comment: "" });
  const newEntry = (loc, batch) => ({ key: ++seq.current, loc: loc || "", batch: batch || "", lines: [newLine()] });
  const [entries, setEntries] = React.useState(() => [newEntry(init && init.loc, init && init.batch)]);
  const [tried, setTried] = React.useState(false); // Register was pressed: show what is missing
  const mapE = (ek, f) => setEntries((es) => es.map((e) => (e.key === ek ? f(e) : e)));
  // a new line's cause picker takes focus, so "Add another cause" → pick → count is one motion
  const focusLine = (lk) => setTimeout(() => { const b = document.querySelector(`[data-dfl="${lk}"] .dfx-causebtn`); if (b) b.focus(); }, 30);
  const api = {
    updEntry: (ek, patch) => mapE(ek, (e) => ({ ...e, ...patch })),
    updLine: (ek, lk, patch) => mapE(ek, (e) => ({ ...e, lines: e.lines.map((l) => (l.key === lk ? { ...l, ...patch } : l)) })),
    addLine: (ek) => { const l = newLine(); mapE(ek, (e) => ({ ...e, lines: [...e.lines, l] })); focusLine(l.key); },
    removeLine: (ek, lk) => { const fresh = newLine(); mapE(ek, (e) => ({ ...e, lines: e.lines.length > 1 ? e.lines.filter((l) => l.key !== lk) : [fresh] })); },
    addEntry: () => { const e = newEntry(); setEntries((es) => [...es, e]); setTimeout(() => { const s = document.getElementById(`dfe-loc-${e.key}`); if (s) s.focus(); }, 30); },
    removeEntry: (ek) => { const fresh = newEntry(); setEntries((es) => (es.length > 1 ? es.filter((e) => e.key !== ek) : [fresh])); },
    // after a save in the dialog: the same tank and batch, one empty cause line
    restart: (loc, batch) => { const e = newEntry(loc, batch); setEntries([e]); setTried(false); focusLine(e.lines[0].key); },
  };
  // the first entry is required when no entry holds anything, so an empty Register says what to fill
  const anyUsed = entries.some((e) => dfEntryUsed(e, !!init));
  const issues = {};
  entries.forEach((e, i) => { issues[e.key] = dfEntryIssues(e, !!init || (!anyUsed && i === 0)); });
  const problems = entries.reduce((a, e) => a + issues[e.key].n, 0);
  const readyLines = entries.flatMap((e) => e.lines.filter((l) => dfLineReady(e, l)).map((l) => ({ e, l })));
  // the headline total is every count typed: nothing is silently left out any more (Register
  // refuses an incomplete form instead of writing part of it)
  const total = entries.reduce((a, e) => a + e.lines.reduce((s, l) => s + dfN(l), 0), 0);
  // the footer's "N cause lines across M tanks" follows what is typed, like the total
  const typedLines = entries.flatMap((e) => e.lines.filter((l) => !dfLineBlank(l)).map((l) => ({ e, l })));
  const locCount = new Set(typedLines.filter((x) => x.e.loc).map((x) => x.e.loc)).size;
  // Register pressed: true when the form can be written; otherwise mark what is missing and put
  // the focus on the first of it
  const check = () => {
    if (problems === 0 && readyLines.length > 0) return true;
    setTried(true);
    setTimeout(() => { const el = document.querySelector('.dfe [aria-invalid="true"]'); if (el) el.focus(); }, 30);
    return false;
  };
  // what Register writes: one registration per tank + batch (two entries naming the same pair are
  // one registration), duplicate cause lines folded together
  const payload = () => {
    const gs = [];
    readyLines.forEach(({ e, l }) => {
      const batch = e.batch.trim();
      let g = gs.find((x) => x.loc === e.loc && x.batch === batch);
      if (!g) gs.push(g = { loc: e.loc, batch, lines: [] });
      g.lines.push({ cause: l.cause, sub: l.sub, n: dfN(l), comment: (l.comment || "").trim() });
    });
    return gs.map((g) => ({ ...g, lines: dfMergeLines(g.lines) }));
  };
  const typed = entries.some((e) => (!init && (e.loc || e.batch.trim())) || e.lines.some((l) => l.cause || l.n !== "" || (l.comment || "").trim()));
  return { entries, api, total, locCount, lineCount: typedLines.length, payload, typed, check, problems: tried ? problems : 0, issues: tried ? issues : null };
}

// One entry: tank + batch once, then its cause lines. The cause lines are a compact row each
// (cause · count · note · remove) that wraps on a narrow card; labels sit on the first line only —
// repeating "Cause of death / Count / Comment" on every line was the visual noise operators skipped.
// `iss`: this entry's issues once Register was pressed (null before: nothing is flagged while filling in).
function DfEntry({ e, idx, many, api, locOptions, lockedLoc, lockedBatch, existing, sameAs, iss }) {
  const needs = iss ? iss.needs : [];
  const sub = e.lines.filter((l) => !dfLineBlank(l));
  const subN = sub.reduce((a, l) => a + dfN(l), 0);
  const ord = many ? ` ${idx + 1}` : "";
  const lineNote = (l, i) => {
    const bad = iss && iss.lines[l.key];
    if (bad) return { warn: true, t: bad.t };
    const j = e.lines.findIndex((o, k) => k < i && dfSameCause(o, l));
    if (j >= 0) return { t: `Same cause as line ${j + 1} · the counts will be added together` };
    const ex = existing && existing.find((o) => dfSameCause(o, l));
    if (ex) return { t: `Already registered with ${ex.n.toLocaleString("nb-NO")} · this count will be added to it` };
    return null;
  };
  return (
    <section className={"dfe" + (iss && iss.n ? " warn" : "")} aria-label={lockedLoc ? "Mortality for " + lockedLoc : "Tank" + ord}>
      <div className="dfe-head">
        <div className="dfe-fields">
          <div className="form-row dfe-loc">
            {lockedLoc
              ? <React.Fragment><span className="dfe-lab">Tank</span><span className="dfe-locked" title="Registering to the tank you opened this from"><Icon name="lock" size={12} color="var(--slate-400)" />{lockedLoc}</span></React.Fragment>
              : <React.Fragment>
                  <label htmlFor={`dfe-loc-${e.key}`}>Tank{ord} <span className="req">required</span></label>
                  <select id={`dfe-loc-${e.key}`} className={"form-input" + (e.loc ? "" : " dfx-ph") + (needs.includes("tank") ? " dfx-bad" : "")} aria-invalid={needs.includes("tank") || undefined} value={e.loc} onChange={(ev) => api.updEntry(e.key, { loc: ev.target.value })}>
                    <option value="">Select tank…</option>
                    {(() => {
                      const opts = locOptions.filter((t) => t.inScope || t.label === e.loc);
                      const one = new Set(opts.map((t) => t.deptId)).size === 1;
                      if (one) return opts.map((t) => <option key={t.id} value={t.label}>Tank {t.n}</option>);
                      const gs = []; opts.forEach((t) => { let g = gs.find((x) => x.id === t.deptId); if (!g) gs.push(g = { id: t.deptId, name: t.bld + " · " + t.dept, list: [] }); g.list.push(t); });
                      return gs.map((g) => <optgroup key={g.id} label={g.name}>{g.list.map((t) => <option key={t.id} value={t.label}>Tank {t.n} · {t.dept}</option>)}</optgroup>);
                    })()}
                  </select>
                </React.Fragment>}
          </div>
          <div className="form-row dfe-batch">
            {lockedBatch
              ? <React.Fragment><span className="dfe-lab">Batch</span><span className="dfe-locked data"><Icon name="lock" size={12} color="var(--slate-400)" />{e.batch}</span></React.Fragment>
              : <React.Fragment>
                  <DfBatchPick e={e} api={api} invalid={needs.includes("batch")} />
                </React.Fragment>}
          </div>
        </div>
        {many && <button className="dfx-x" title="Remove this tank" aria-label={`Remove tank${ord}`} onClick={() => api.removeEntry(e.key)}><Icon name="trash-2" size={16} /></button>}
      </div>
      {needs.length > 0 && <div className="dfl-warn dfe-warn"><Icon name="alert-triangle" size={12} /> <span>Select the {needs.join(" and ")}</span></div>}
      {sameAs >= 0 && <div className="dfe-note"><Icon name="info" size={12} /> Same tank and batch as tank {sameAs + 1} · registered together as one registration</div>}

      <div className="dfe-lines" role="group" aria-label={"Causes of death" + (lockedLoc ? "" : ", tank" + ord)}>
        {e.lines.map((l, i) => {
          const note = lineNote(l, i);
          return (
            <div className={"dfl-row" + (dfLineReady(e, l) ? " on" : "") + (note && note.warn ? " warn" : "")} data-dfl={l.key} key={l.key}>
              <span className="dfl-idx data" aria-hidden="true">{i + 1}</span>
              <div className="dfl-f dfl-f-cause">
                {i === 0 && <span className="dfl-lab">Cause of death</span>}
                <DfCausePicker row={l} line={i + 1} invalid={!!(iss && iss.lines[l.key] && iss.lines[l.key].cause)} onPick={(v) => api.updLine(e.key, l.key, v)} />
              </div>
              <div className="dfl-f dfl-f-n">
                {i === 0 && <label className="dfl-lab" htmlFor={`dfl-n-${l.key}`}>Count</label>}
                <DfCount id={`dfl-n-${l.key}`} label={`Count, cause line ${i + 1}`} invalid={!!(iss && iss.lines[l.key] && iss.lines[l.key].count)}
                  value={l.n} onChange={(v) => api.updLine(e.key, l.key, { n: v })} />
              </div>
              <div className="dfl-f dfl-f-c">
                {i === 0 && <label className="dfl-lab" htmlFor={`dfl-c-${l.key}`}>Comment</label>}
                <input maxLength={NJ_MAX.reason} id={`dfl-c-${l.key}`} className="form-input" type="text" placeholder="Optional note…" aria-label={`Comment, cause line ${i + 1}`}
                  value={l.comment} onChange={(ev) => api.updLine(e.key, l.key, { comment: ev.target.value })} />
              </div>
              <button className="dfx-x" title={e.lines.length === 1 ? "Clear line" : "Remove cause"} aria-label={(e.lines.length === 1 ? "Clear" : "Remove") + ` cause line ${i + 1}`} onClick={() => api.removeLine(e.key, l.key)}><Icon name="trash-2" size={16} /></button>
              {note && <div className={"dfl-note" + (note.warn ? " warn" : "")}><Icon name={note.warn ? "alert-triangle" : "info"} size={12} /> <span>{note.t}</span></div>}
            </div>
          );
        })}
      </div>
      <div className="dfe-foot">
        <button className="df-add dfx-add" onClick={() => api.addLine(e.key)}><Icon name="plus" size={16} /> Add another cause</button>
        <span className="dfe-sub"><span className="data">{subN.toLocaleString("nb-NO")}</span> fish · {sub.length} cause line{sub.length === 1 ? "" : "s"}</span>
      </div>
    </section>
  );
}

// "Tank N" in a toast or button: the dock passes the tank; a registration only has its label
const dfTankName = (loc) => { const m = /Tank \d+$/.exec(loc || ""); return m ? m[0] : loc; };

function DeadfishForm({ onBack }) {
  const f = useDeadfishEntries();
  const [scope, setScope] = React.useState({ bld: "", dept: "" });
  const leave = () => njLeaveGuard(f.typed, onBack, "This registration");
  const locs = DF_TANKS.map((t) => ({ ...t, inScope: (!scope.bld || t.bld === scope.bld) && (!scope.dept || t.deptId === scope.dept) }));
  const nowMs = window.njClockNow ? njClockNow() : Date.now();
  const [at, setAt] = React.useState(() => njIsoLocal(nowMs, true));
  const atMs = new Date(at).getTime(), future = atMs > nowMs + 60000;
  const atLabel = isNaN(atMs) ? "now" : (window.njFmtTs ? njFmtTs(atMs) : at);
  const many = f.entries.length > 1;
  const register = () => {
    if (future || !f.check()) return;
    const gs = f.payload();
    gs.forEach((g) => dfSave({ ...g, t: dfShortTs(isNaN(atMs) ? nowMs : atMs) }));
    njToast(`Registered ${f.total} mortalities across ${gs.length} tank${gs.length === 1 ? "" : "s"} · ${f.lineCount} cause line${f.lineCount === 1 ? "" : "s"} · ${atLabel}.`, "Mortality", onBack);
    onBack && onBack();
  };

  return (
    <React.Fragment>
      <button className="bio-back" onClick={leave}><Icon name="arrow-left" size={16} /> Back to Mortality</button>
      <div className="bio-actionbar">
        <div className="bio-actionbar-l">
          <span className="ttl">Mortality Registration</span>
          <span className="sub">Pick a tank and batch once, then add a line per cause of death</span>
        </div>
        <div className="bio-actions">
          <label className="dfx-time">
            <span className="dfx-time-l">Registered at</span>
            <input type="datetime-local" className="form-input dfx-time-in data" value={at} max={njIsoLocal(nowMs, true)} onChange={(e) => setAt(e.target.value)} aria-invalid={future || undefined} />
            {future && <span className="dfx-time-err">Cannot be in the future</span>}
          </label>
        </div>
      </div>

      <div className="card dfx-card">
        <DfScopeBar scope={scope} setScope={setScope} options={DF_TANKS} />
        {f.entries.map((e, i) => {
          const sameAs = e.loc && e.batch.trim() ? f.entries.findIndex((o, k) => k < i && o.loc === e.loc && o.batch.trim() === e.batch.trim()) : -1;
          return <DfEntry key={e.key} e={e} idx={i} many={many} api={f.api} locOptions={locs} sameAs={sameAs} iss={f.issues && f.issues[e.key]} />;
        })}
        <div className="dfl-foot">
          <button className="btn btn-secondary btn-sm" onClick={f.api.addEntry}><Icon name="plus" size={14} /> Add another tank</button>
          <span className="dfx-add-hint">Each tank keeps its own batch and cause lines</span>
        </div>
      </div>

      <div className="dfx-foot">
        <div className="dfx-summary" role="status" aria-live="polite">
          <span className="dfx-tot-wrap"><span className="dfx-tot data">{f.total.toLocaleString("nb-NO")}</span><span className="dfx-tot-l">total mortalities</span></span>
          <span className="dfx-foot-sep" aria-hidden="true">·</span>
          <span className="dfx-foot-meta">{f.lineCount} cause line{f.lineCount === 1 ? "" : "s"}{f.locCount > 0 && <React.Fragment> across {f.locCount} tank{f.locCount === 1 ? "" : "s"}</React.Fragment>}</span>
          {f.problems > 0 && <span className="dfx-foot-warn"><Icon name="alert-triangle" size={14} /> <span>Complete the marked fields to register</span></span>}
        </div>
        <div className="dfx-foot-r">
          <button className="btn btn-secondary" onClick={leave}>Cancel</button>
          <button className="btn btn-primary" disabled={future} title={future ? "The registration time is in the future" : undefined} onClick={register}><Icon name="check" size={16} /> Register</button>
        </div>
      </div>
    </React.Fragment>
  );
}

// Quick-register dialog, opened from the Fish Tank dock (tank given) or from a row of Recent
// Registrations (record given: add another cause to it — tank and batch are already known).
// After Register the dialog stays open on a receipt with "Register another cause for Tank N",
// which keeps the tank AND the batch and adds to the same registration — the operator never
// re-picks either just because a second cause turned up.
function DeadfishRegisterDialog({ tank, record }) {
  const hit = record ? DF_TANKS.find((t) => t.label === record.loc) : (DF_TANKS.find((t) => t.id === tank.tag) || DF_TANKS.find((t) => t.n === tank.n));
  const loc = record ? record.loc : (hit ? hit.label : "Tank " + tank.n);
  const name = hit ? "Tank " + hit.n : dfTankName(loc);
  const [attach, setAttach] = React.useState(record || null); // the registration being added to
  const [done, setDone] = React.useState(null);               // { rec, added } after a save
  const f = useDeadfishEntries({ loc, batch: record ? record.batch : "" });
  const e = f.entries[0];
  const nowMs = window.njClockNow ? njClockNow() : Date.now();
  const register = () => {
    if (!f.check()) return;
    const g = f.payload()[0];
    if (!g) return;
    const rec = dfSave({ id: attach && attach.batch === g.batch ? attach.id : null, t: dfShortTs(nowMs), loc, batch: g.batch, lines: g.lines });
    const n = dfSum(g.lines);
    njToast(`Registered ${n} mortalities · ${name} · batch ${g.batch} · ${g.lines.length} cause${g.lines.length === 1 ? "" : "s"}.`, "Mortality", () => window.__njNavigate && window.__njNavigate("biology"));
    njDialogDirty(false);
    setAttach(rec); setDone({ rec, added: g.lines });
  };
  const another = () => { f.api.restart(loc, done.rec.batch); setDone(null); };

  if (done) {
    const { rec, added } = done;
    const addedN = dfSum(added);
    return (
      <Dialog width={640}>
        <DlgHeader icon="clipboard-list" name="Mortality Registration" tag={name} onClose={closeDialog} />
        <div className="dlg-body dfd">
          <div className="dfd-head">
            <span className="dfd-ok"><Icon name="check" size={18} /></span>
            <div>
              <div className="dfd-ttl">Registered {addedN.toLocaleString("nb-NO")} mortalit{addedN === 1 ? "y" : "ies"}</div>
              <div className="caption">{loc} · batch <span className="data">{rec.batch}</span> · {rec.t}</div>
            </div>
          </div>
          <table className="tbl dfd-tbl">
            <caption className="sr-only">Causes on this registration</caption>
            <thead><tr><th>Cause of death</th><th className="num" style={{ textAlign: "right" }}>Fish</th></tr></thead>
            <tbody>
              {rec.lines.map((l) => {
                const isNew = added.some((a) => dfSameCause(a, l));
                return (
                  <tr key={l.cause + l.sub} className={isNew ? "dfd-new" : undefined}>
                    <td>{dfCauseLabel(l)}{isNew && <span className="dfd-tag">{added.find((a) => dfSameCause(a, l)).n === l.n ? "new" : "added to"}</span>}</td>
                    <td className="num" style={{ textAlign: "right" }}><span className="data td-strong">{l.n.toLocaleString("nb-NO")}</span></td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot><tr><td>Registration total</td><td className="num" style={{ textAlign: "right" }}><span className="data td-strong">{dfSum(rec.lines).toLocaleString("nb-NO")}</span></td></tr></tfoot>
          </table>
        </div>
        <div className="dlg-foot dlg-foot-split">
          <button className="btn btn-secondary" onClick={closeDialog}>Done</button>
          <button className="btn btn-primary" onClick={another}><Icon name="plus" size={16} /> Register another cause for {name}</button>
        </div>
      </Dialog>
    );
  }

  return (
    <Dialog width={860}>
      <DlgHeader icon="clipboard-list" name="Mortality Registration" tag={name} onClose={closeDialog} />
      <div className="dlg-body dfx-dlg-body">
        <p className="caption" style={{ margin: "0 0 12px" }}>
          {attach ? <React.Fragment>Adding causes to the registration of {attach.t}. Tank and batch stay as they are.</React.Fragment>
            : <React.Fragment>Select the batch once, then a line per cause of death. Registered {window.njFmtTs ? njFmtTs(nowMs) : "now"}.</React.Fragment>}
        </p>
        {attach && (
          <div className="dfd-prev">
            <span className="dfd-prev-l">Already registered</span>
            {attach.lines.map((l) => <span className="dfd-chip" key={l.cause + l.sub}>{l.sub || l.cause} <span className="data">{l.n.toLocaleString("nb-NO")}</span></span>)}
            <span className="dfd-prev-t data">= {dfSum(attach.lines).toLocaleString("nb-NO")}</span>
          </div>
        )}
        <div className="card dfx-card">
          <DfEntry e={e} idx={0} api={f.api} locOptions={DF_TANKS} lockedLoc={loc} lockedBatch={!!attach} existing={attach && attach.lines} sameAs={-1} iss={f.issues && f.issues[e.key]} />
        </div>
      </div>
      <div className="dlg-foot dlg-foot-split">
        <span className="dfx-summary" role="status" aria-live="polite">
          <span className="dfx-tot-wrap"><span className="dfx-tot data">{f.total.toLocaleString("nb-NO")}</span><span className="dfx-tot-l">{attach ? "to add" : "total mortalities"}</span></span>
          {f.problems > 0 && <span className="dfx-foot-warn"><Icon name="alert-triangle" size={14} /> <span>Complete the marked fields</span></span>}
          {!attach && <button className="linkbtn" onClick={() => { closeDialog(); window.__njDeadfishPending = true; window.__njNavigate && window.__njNavigate("biology"); }}>Register several tanks <Icon name="chevron-right" size={14} /></button>}
        </span>
        <span style={{ display: "flex", gap: 10 }}>
          <button className="btn btn-secondary" onClick={closeDialog}>Cancel</button>
          <button className="btn btn-primary" onClick={register}><Icon name="check" size={16} /> Register</button>
        </span>
      </div>
    </Dialog>
  );
}

function MortalitySection() {
  // deep-link: the tank dock's "Register mortality" lands straight on the registration form
  const [view, setView] = React.useState(() => {
    if (window.__njDeadfishPending) { window.__njDeadfishPending = false; return "new"; }
    return "summary";
  }); // summary | report | new
  if (view === "report") return <MortalityReport onBack={() => setView("summary")} />;
  if (view === "new") return <DeadfishForm onBack={() => setView("summary")} />;
  return (
    <React.Fragment>
      <div className="bio-actionbar">
        <div className="bio-actionbar-l">
          <span className="ttl">Mortality</span>
          <span className="sub">22.6k dead · 30 days</span>
        </div>
        <div className="bio-actions">
          <button className="btn btn-secondary" onClick={() => setView("report")}><Icon name="bar-chart-2" size={16} /> Mortality report</button>
          <button className="btn btn-primary" onClick={() => setView("new")}><Icon name="plus" size={16} /> New registration</button>
        </div>
      </div>
      <div className="bio-grid2">
        <CauseCard action={<button className="linkbtn" onClick={() => setView("report")}>Full report <Icon name="chevron-right" size={14} /></button>} />
        <RegistrationsCard action={<button className="linkbtn" onClick={() => setView("new")}><Icon name="plus" size={14} /> Register</button>} />
      </div>
    </React.Fragment>
  );
}

// ───────────────────────── overview ─────────────────────────
function OverviewTab({ onGoto }) {
  const regs = window.WF_REGS || [];
  const openReg = regs.filter((r) => r.state === "ongoing");
  const scored = regs.filter((r) => /Feb 2026|Mar 2026/.test(r.period)).reduce((s, r) => s + (r.state === "ongoing" ? r.done : r.fish), 0);
  const latest = regs.find((r) => r.state === "complete");
  return (
    <React.Fragment>
      <div className="kpi-row" style={{ marginBottom: 16 }}>
        <KpiCard label="Mortality · 30d" value="22.6" unit="k" delta="11.77 % of stock" deltaDir="flat" icon="fish" />
        <KpiCard label="Open Registrations" value={String(openReg.length)} delta={openReg.length ? openReg[0].loc + " · " + openReg[0].done + "/" + openReg[0].fish : "none in progress"} deltaDir="flat" icon="clipboard-list" onClick={() => onGoto("Welfare")} />
        <KpiCard label="Fish Scored · 30d" value={scored.toLocaleString("nb-NO")} delta={regs.length + " registrations logged"} deltaDir="flat" icon="clipboard-check" onClick={() => onGoto("Welfare")} />
      </div>
      <div style={{ marginBottom: 16 }}>
        <CauseCard action={<button className="linkbtn" onClick={() => onGoto("Mortality")}>Mortality <Icon name="chevron-right" size={14} /></button>} />
      </div>
      <div style={{ marginBottom: 16 }}>
        <window.WfRegistrationsCard limit={4} onOpen={() => onGoto("Welfare")} />
      </div>
      {latest && <window.WfDistributionCard reg={latest} />}
    </React.Fragment>
  );
}

function FishBiologyScreen() {
  if (njNoSite()) return <NjNoSitePage active="biology" title="Fish Biology" icon="fish" what="No fish registered" body="Welfare, mortality and batch data appear here once tanks are commissioned and stocked." />;
  // __njBioTab: a link from elsewhere (the Fish Tank dock's "Open Mortality") picks the tab
  const [tab, setTab] = React.useState(() => { const t = window.__njBioTab; window.__njBioTab = null; return window.__njDeadfishPending ? "Mortality" : (t || "Overview"); });
  const subs = { Overview: "Welfare and mortality at a glance", Mortality: "Mortality registrations and their causes", Welfare: "Welfare registrations, fish scoring and indicator reports" };
  return (
    <AppShell active="biology" title="Fish Biology" crumbs={[tab]} statusLevel="ok" scope="facility">
      <div className="pagehead">
        <div className="pagehead-row">
          <div>
            <p className="pagehead-sub">{subs[tab]}</p>
          </div>
          <div className="pagehead-right"><BioTabs active={tab} onChange={setTab} /></div>
        </div>
      </div>
      {tab === "Overview" && <OverviewTab onGoto={setTab} />}
      {tab === "Mortality" && <MortalitySection />}
      {tab === "Welfare" && <window.WelfareSection />}
    </AppShell>
  );
}

// entry point used by the Fish Tank dock: register mortality without leaving the tank.
// opts.record: add another cause to that registration (Recent Registrations' "+ Cause").
function njOpenDeadfishRegistration(tank, opts) {
  if (opts && opts.record) { openDialog(<DeadfishRegisterDialog record={opts.record} />); return; }
  if (tank) { openDialog(<DeadfishRegisterDialog tank={tank} />); return; }
  window.__njDeadfishPending = true;
  if (window.__njNavigate) window.__njNavigate("biology");
}

function njOpenMortality() { window.__njBioTab = "Mortality"; if (window.__njNavigate) window.__njNavigate("biology"); }

Object.assign(window, { FishBiologyScreen, njOpenDeadfishRegistration, njOpenMortality, DeadfishRegisterDialog, DfBatchSelect, useDfSaved, dfTankMortality, dfSum });
