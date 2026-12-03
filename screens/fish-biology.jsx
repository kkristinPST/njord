// fish-biology.jsx — Fish Biology / Fish Welfare (Fish Biology sidebar item)
// Structure: Overview · Mortality (summary → report / new registration) · Welfare (see fish-welfare.jsx).
// NOTE: welfare bands / derived "welfare score" verdicts were removed — the platform records
// 0–3 indicator scores per fish and nothing else. Do not reintroduce them.

function BioTabs({ active, onChange }) {
  const tabs = ["Overview", "Mortality", "Welfare"];
  return (
    <div className="segmented">
      {tabs.map((t) => <button key={t} className={"seg" + (t === active ? " active" : "")} onClick={() => onChange(t)}>{t}</button>)}
    </div>
  );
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

const DEADFISH = [
  { t: "05/03 07:48", loc: "Building 3 · Tank 4", n: 426 },
  { t: "04/03 07:48", loc: "Building 3 · Tank 4", n: 300 },
  { t: "03/03 09:44", loc: "Building 3 · Tank 5", n: 503 },
  { t: "03/03 09:41", loc: "DPT2 · Tank 3", n: 219 },
  { t: "02/03 09:32", loc: "DPT2 · Tank 2", n: 126 },
  { t: "02/03 08:43", loc: "DPT2 · Tank 1", n: 175 },
  { t: "01/03 10:56", loc: "Building 3 · Tank 1", n: 1091 },
  { t: "01/03 10:37", loc: "Building 3 · Tank 5", n: 858 },
];
function RegistrationsCard({ rows, action }) {
  return (
    <div className="card">
      <div className="card-head">
        <div className="card-head-l"><Icon name="list" size={16} color="var(--slate-600)" /><span className="card-title">Recent Registrations</span></div>
        {action}
      </div>
      <table className="tbl">
        <thead><tr><th>Time</th><th>Location</th><th className="num" style={{ textAlign: "right" }}>Fish</th></tr></thead>
        <tbody>
          {(rows || DEADFISH).map((d, i) => (
            <tr key={i}>
              <td><span className="data td-strong">{d.t}</span></td>
              <td>{d.loc}</td>
              <td className="num" style={{ textAlign: "right" }}><span className="data td-strong">{d.n.toLocaleString("nb-NO")}</span></td>
            </tr>
          ))}
        </tbody>
      </table>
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
  return { pct, txt: (r > 0 ? "▲ " : "▼ ") + Math.abs(r) + " %", dir: r > 0 ? "down" : "up" };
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
  const per = mrPeriod(mode);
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
          <span className="select">Group by tank <Icon name="chevron-down" size={14} color="var(--slate-400)" /></span>
          <ExportMenu describe={(fmt) => "Download started: mortality report will download as " + (fmt === "csv" ? "CSV (.csv)." : "Excel (.xlsx).")} />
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
const DF_TANKS = njAllTanks().map((t) => ({ id: t.tag, label: t.bld + " · " + t.dept.split(" · ")[0] + " · Tank " + t.n, deptId: t.deptId, n: t.n, bld: t.bld, dept: t.dept.split(" · ")[0] }));
// Cause of death is a two-level register (cause → subcause): several countries report at the
// subcause level, so the list grows past what a <select> can serve. Hence a searchable picker
// — typing filters causes AND subcauses; a cause can still be logged on its own.
// DF_CAUSE_TREE + dfCauseLabel now live in lib/mortality-causes.jsx (shared with mobile).

// Fixed-position popover under (or above) a trigger, clamped to the viewport. The registration
// lines live in a clipped, scrolling card, so an absolutely positioned list would be cut off.
function useDfPopover(minW) {
  const [open, setOpen] = React.useState(false);
  const [pos, setPos] = React.useState(null);
  const ref = React.useRef(null), btnRef = React.useRef(null);
  const place = () => {
    const r = btnRef.current && btnRef.current.getBoundingClientRect();
    if (!r) return;
    const w = Math.max(minW, r.width), M = 12;
    const below = window.innerHeight - r.bottom - M, above = r.top - M;
    const drop = below >= 240 || below >= above;
    const avail = Math.max(180, (drop ? below : above) - 56);
    setPos({ left: Math.max(M, Math.min(r.left, window.innerWidth - w - M)), width: w, maxList: Math.min(320, avail),
      top: drop ? Math.min(r.bottom + 4, window.innerHeight - M - 120) : null,
      bottom: drop ? null : Math.min(window.innerHeight - r.top + 4, window.innerHeight - M - 120) });
  };
  const close = (refocus) => { setOpen(false); if (refocus && btnRef.current) btnRef.current.focus(); };
  React.useEffect(() => {
    if (!open) return;
    const away = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === "Escape") { e.stopPropagation(); close(true); } };
    document.addEventListener("mousedown", away); document.addEventListener("keydown", esc, true);
    window.addEventListener("resize", place); window.addEventListener("scroll", place, true);
    return () => {
      document.removeEventListener("mousedown", away); document.removeEventListener("keydown", esc, true);
      window.removeEventListener("resize", place); window.removeEventListener("scroll", place, true);
    };
  }, [open]);
  return { open, pos, ref, btnRef, toggle: () => (open ? setOpen(false) : (place(), setOpen(true))), close,
    style: pos ? { left: pos.left, width: pos.width, top: pos.top == null ? "auto" : pos.top, bottom: pos.bottom == null ? "auto" : pos.bottom } : null };
}

// ---- location: building → department → tank, instead of one long "Building · DPT · Tank" list ----
// The select truncated the label to "Building 2 · DPT4 · Tank…" so the tank number — the one
// thing that tells two lines apart — was cut off. The button now leads with the tank, and the
// picker narrows by building and department chips (as Analytics does) before showing tanks.
function DfLocPicker({ id, value, options, line, onPick }) {
  const pop = useDfPopover(340);
  const cur = options.find((t) => t.label === value) || null;
  const blds = [...new Set(options.map((t) => t.bld))];
  const [bld, setBld] = React.useState(cur ? cur.bld : "");
  const [dept, setDept] = React.useState(cur ? cur.deptId : "");
  const [q, setQ] = React.useState("");
  React.useEffect(() => { if (pop.open) { setBld(cur ? cur.bld : ""); setDept(cur ? cur.deptId : ""); setQ(""); } }, [pop.open]);
  const depts = []; options.filter((t) => !bld || t.bld === bld).forEach((t) => { if (!depts.some((d) => d.id === t.deptId)) depts.push({ id: t.deptId, name: t.dept, bld: t.bld }); });
  const tanks = options.filter((t) => (!bld || t.bld === bld) && (!dept || t.deptId === dept) && (!q.trim() || String(t.n).startsWith(q.trim())));
  const groups = []; tanks.forEach((t) => { let g = groups.find((x) => x.id === t.deptId); if (!g) groups.push(g = { id: t.deptId, name: t.bld + " · " + t.dept, list: [] }); g.list.push(t); });
  const pick = (t) => { onPick(t.label); pop.close(true); };
  return (
    <div className="dfx-cp-wrap" ref={pop.ref}>
      <button type="button" id={id} ref={pop.btnRef} className={"form-input sel dfx-causebtn dfx-locbtn" + (cur ? "" : " dfx-ph")} aria-haspopup="listbox" aria-expanded={pop.open}
        aria-label={"Location, line " + line + (cur ? ": " + cur.label : "")} title={cur ? cur.label : "Select location"} onClick={pop.toggle}>
        <span className="dfx-causetxt">{cur ? <React.Fragment><span className="dfx-cause-1">Tank {cur.n}</span><span className="dfx-cause-2">{cur.bld} · {cur.dept}</span></React.Fragment> : "Select tank…"}</span>
        <Icon name="chevron-down" size={14} color="var(--slate-400)" />
      </button>
      {pop.open && pop.pos && (
        <div className="dfx-cp dfx-lp" role="dialog" aria-label="Pick a tank" style={pop.style}>
          <div className="dfx-lp-row">
            <div className="segmented dfx-lp-seg" role="group" aria-label="Building">
              <button type="button" className={"seg" + (!bld ? " active" : "")} onClick={() => { setBld(""); setDept(""); }}>All</button>
              {blds.map((b) => <button type="button" key={b} className={"seg" + (bld === b ? " active" : "")} onClick={() => { setBld(b); setDept(""); }}>{b.replace("Building ", "B")}</button>)}
            </div>
            <div className="field dfx-lp-q"><Icon name="search" size={14} color="var(--slate-400)" />
              <input value={q} onChange={(e) => setQ(e.target.value.replace(/\D/g, ""))} placeholder="Tank no." aria-label="Tank number" inputMode="numeric" autoFocus /></div>
          </div>
          <div className="dfx-lp-depts" role="group" aria-label="Department">
            <button type="button" className={"oc-area" + (!dept ? " sel" : "")} onClick={() => setDept("")}>All departments</button>
            {depts.map((d) => <button type="button" key={d.id} className={"oc-area" + (dept === d.id ? " sel" : "")} onClick={() => setDept(d.id)}>{d.name}{!bld && <span className="dfx-lp-b">{d.bld.replace("Building ", "B")}</span>}</button>)}
          </div>
          <div className="dfx-cp-list dfx-lp-list" style={{ maxHeight: pop.pos.maxList }}>
            {groups.length === 0 && <NjInline icon="search-x">No tank {q.trim()} here</NjInline>}
            {groups.map((g) => (
              <div className="dfx-lp-grp" key={g.id}>
                <span className="dfx-lp-gh">{g.name}</span>
                <div className="dfx-lp-tanks">
                  {g.list.map((t) => <button type="button" key={t.id} className={"dfx-lp-tank" + (cur && cur.id === t.id ? " on" : "")} onClick={() => pick(t)} aria-label={t.label}>{t.n}</button>)}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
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

function DfCausePicker({ row, line, onPick }) {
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
      <button type="button" ref={btnRef} className={"form-input sel dfx-causebtn" + (label ? "" : " dfx-ph")} aria-haspopup="listbox" aria-expanded={open}
        aria-label={`Cause of death, line ${line}`} title={label || "Select cause"} onClick={() => (open ? setOpen(false) : openNow())}>
        <span className="dfx-causetxt">{row.cause ? <React.Fragment><span className="dfx-cause-1">{row.cause}</span>{row.sub && <span className="dfx-cause-2">{row.sub}</span>}</React.Fragment> : "Select cause…"}</span>
        <Icon name="chevron-down" size={14} color="var(--slate-400)" />
      </button>
      {open && pos && (
        <div className="dfx-cp" role="listbox" aria-label="Cause of death"
          style={{ left: pos.left, width: pos.width, top: pos.top == null ? "auto" : pos.top, bottom: pos.bottom == null ? "auto" : pos.bottom }}>
          <div className="dfx-cp-search field">
            <Icon name="search" size={14} color="var(--slate-400)" />
            <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search cause or subcause…" aria-label="Search causes" />
          </div>
          <div className="dfx-cp-list" style={{ maxHeight: pos.maxList }}>
            {!ql && quick.length > 0 && (
              <div className="dfx-cp-grp dfx-cp-quick">
                <div className="dfx-cp-cause dfx-cp-qh">{recent.length ? "Recently & most used" : "Most used"}<span className="dfx-cp-n">{quick.length}</span></div>
                {quick.map((c) => (
                  <button type="button" key={"q" + c.cause + c.sub} className={"dfx-cp-sub" + (row.cause === c.cause && row.sub === c.sub ? " on" : "")} onClick={() => pick(c.cause, c.sub)}>
                    {c.sub || c.cause}{c.sub && <span className="dfx-cp-qc"> · {c.cause}</span>}
                  </button>
                ))}
              </div>
            )}
            {groups.length === 0 && <NjInline icon="search-x">No cause matches “{q.trim()}”</NjInline>}
            {groups.map((g) => (
              <div className="dfx-cp-grp" key={g.cause}>
                <button type="button" className={"dfx-cp-cause" + (row.cause === g.cause && !row.sub ? " on" : "")} onClick={() => pick(g.cause, "")}>
                  {g.cause}<span className="dfx-cp-n">{g.subs.length ? g.subs.length : "—"}</span>
                </button>
                {g.subs.map((s) => (
                  <button type="button" key={s} className={"dfx-cp-sub" + (row.cause === g.cause && row.sub === s ? " on" : "")} onClick={() => pick(g.cause, s)}>{s}</button>
                ))}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
// Batch is typed, not picked: batches are not tracked automatically yet, so there is no list to
// offer. The operator writes the batch id as it is on the tank card (e.g. 21-2-11-0-26-26).

// shared row state for a deadfish registration form (used by both the full page and the
// Fish Tank dock's quick-register modal)
function useDeadfishRows(initialLoc) {
  let seq = React.useRef(0);
  const newRow = (loc) => ({ key: ++seq.current, loc: loc || "", batch: "", cause: "", sub: "", n: "", comment: "" });
  const [rows, setRows] = React.useState(() => initialLoc ? [newRow(initialLoc)] : [newRow(), newRow(), newRow()]);
  const upd = (key, patch) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const addRow = () => setRows((rs) => [...rs, newRow(initialLoc)]);
  const removeRow = (key) => setRows((rs) => (rs.length > 1 ? rs.filter((r) => r.key !== key) : [newRow(initialLoc)]));
  const rowN = (r) => parseInt(r.n, 10) || 0;
  // A line is incomplete if it carries a count but is missing an identifying field — it will NOT
  // be registered, so it must never be inside the headline total (that total is a claim about
  // what was written to the mortality register).
  const rowReady = (r) => !!(r.loc && r.batch.trim() && r.cause && rowN(r) > 0);
  const rowIncomplete = (r) => rowN(r) > 0 && !rowReady(r);
  const valid = rows.filter(rowReady);
  const total = valid.reduce((a, r) => a + rowN(r), 0);
  const dropped = rows.filter(rowIncomplete).reduce((a, r) => a + rowN(r), 0);
  const locCount = new Set(valid.map((r) => r.loc)).size;
  return { rows, upd, addRow, removeRow, rowN, rowReady, rowIncomplete, total, dropped, valid, locCount };
}

// One registration line = one card of labelled fields (the app's standard .form-row /
// .form-input pattern), NOT a 7-column table: at ~400px the table clipped every control to
// its first letter and scrolled sideways. The grid reflows to one column instead.
function DeadfishTable({ rows, upd, addRow, removeRow, rowN, rowReady, rowIncomplete, locOptions, lockedLoc }) {
  const last = rows.length === 1;
  const missing = (r) => [!r.loc && !lockedLoc && "location", !r.batch.trim() && "batch", !r.cause && "cause of death"].filter(Boolean).join(", ");
  return (
    <div className="dfl">
      {rows.map((r, i) => (
        <div className={"dfl-line" + (rowReady(r) ? " on" : "") + (rowIncomplete(r) ? " warn" : "")} key={r.key}>
          <div className="dfl-head">
            <span className="dfl-n">Line <span className="data">{i + 1}</span></span>
            {lockedLoc && <span className="dfl-loc" title="Registering to the tank you opened this from"><Icon name="lock" size={12} color="var(--slate-400)" />{lockedLoc}</span>}
            {rowIncomplete(r) && <span className="dfl-warn"><Icon name="alert-triangle" size={12} /> <span>Not registered · add {missing(r)}</span></span>}
            <button className="dfx-x" title={last ? "Clear line" : "Remove line"} aria-label={last ? `Clear line ${i + 1}` : `Remove line ${i + 1}`} onClick={() => removeRow(r.key)}><Icon name="trash-2" size={16} /></button>
          </div>
          <div className={"dfl-grid" + (lockedLoc ? "" : " withloc")}>
            {!lockedLoc && (
              <div className="form-row">
                <label htmlFor={`dfl-loc-${r.key}`}>Location</label>
                <DfLocPicker id={`dfl-loc-${r.key}`} value={r.loc} options={locOptions} line={i + 1} onPick={(v) => upd(r.key, { loc: v })} />
              </div>
            )}
            <div className="form-row">
              <label htmlFor={`dfl-batch-${r.key}`}>Batch</label>
              <input id={`dfl-batch-${r.key}`} className="form-input dfx-mono" type="text" autoComplete="off" spellCheck={false}
                value={r.batch} placeholder="e.g. 21-2-11-0-26-26" onChange={(ev) => upd(r.key, { batch: ev.target.value })} />
            </div>
            <div className="form-row dfl-cause">
              <label id={`dfl-cause-${r.key}`}>Cause of death</label>
              <DfCausePicker row={r} line={i + 1} onPick={(v) => upd(r.key, v)} />
            </div>
            <div className="form-row dfl-count">
              <label htmlFor={`dfl-n-${r.key}`}>Count</label>
              <input id={`dfl-n-${r.key}`} className="form-input dfx-count data" type="number" min="0" placeholder="0" value={r.n} onChange={(ev) => upd(r.key, { n: ev.target.value })} />
            </div>
            <div className="form-row dfl-comment">
              <label htmlFor={`dfl-c-${r.key}`}>Comment</label>
              <input id={`dfl-c-${r.key}`} className="form-input" type="text" placeholder="Optional note…" value={r.comment} onChange={(ev) => upd(r.key, { comment: ev.target.value })} />
            </div>
          </div>
        </div>
      ))}
      <div className="dfl-foot">
        <button className="df-add dfx-add" onClick={addRow}><Icon name="plus" size={16} /> Add line</button>
        <span className="dfx-add-hint">{lockedLoc ? "Add a line per cause of death · all lines register to " + lockedLoc : "A location can appear on several lines for multiple causes"}</span>
      </div>
    </div>
  );
}

function DeadfishForm({ onBack }) {
  const { rows, upd, addRow, removeRow, rowN, rowReady, rowIncomplete, total, dropped, valid, locCount } = useDeadfishRows();
  const register = () => {
    njToast(`Registered ${total} mortalities across ${locCount} location${locCount === 1 ? "" : "s"} · ${valid.length} entr${valid.length === 1 ? "y" : "ies"}.`, "Mortality", onBack);
    onBack && onBack();
  };

  return (
    <React.Fragment>
      <button className="bio-back" onClick={onBack}><Icon name="arrow-left" size={16} /> Back to Mortality</button>
      <div className="bio-actionbar">
        <div className="bio-actionbar-l">
          <span className="ttl">Mortality Registration</span>
          <span className="sub">Log mortality by location and cause: a location can have several causes</span>
        </div>
        <div className="bio-actions">
          <label className="dfx-time">
            <span className="dfx-time-l">Registered</span>
            <span className="dfx-time-v"><Icon name="calendar" size={14} color="var(--slate-400)" /> 05 Mar 2026 · 13:21</span>
          </label>
        </div>
      </div>

      <div className="card dfx-card">
        <DeadfishTable rows={rows} upd={upd} addRow={addRow} removeRow={removeRow} rowN={rowN} rowReady={rowReady} rowIncomplete={rowIncomplete} locOptions={DF_TANKS} />
      </div>

      <div className="dfx-foot">
        <div className="dfx-summary" role="status" aria-live="polite">
          <span className="dfx-tot-wrap"><span className="dfx-tot data">{total.toLocaleString("nb-NO")}</span><span className="dfx-tot-l">total mortalities</span></span>
          <span className="dfx-foot-sep" aria-hidden="true">·</span>
          <span className="dfx-foot-meta">{valid.length} valid entr{valid.length === 1 ? "y" : "ies"} across {locCount} location{locCount === 1 ? "" : "s"}</span>
          {dropped > 0 && <span className="dfx-foot-warn"><Icon name="alert-triangle" size={14} /> <span>{dropped} on incomplete lines will not be registered</span></span>}
        </div>
        <div className="dfx-foot-r">
          <button className="btn btn-secondary" onClick={onBack}>Cancel</button>
          <button className="btn btn-primary" disabled={valid.length === 0} onClick={register}><Icon name="check" size={16} /> Register</button>
        </div>
      </div>
    </React.Fragment>
  );
}

// quick-register modal: same table/logic as the full page, opened from the Fish Tank dock
// without leaving the tank — prefilled to this tank's location, single row by default.
function DeadfishRegisterDialog({ tank }) {
  const hit = DF_TANKS.find((t) => t.n === tank.n);
  const initialLoc = hit ? hit.label : "";
  const { rows, upd, addRow, removeRow, rowN, rowReady, rowIncomplete, total, dropped, valid } = useDeadfishRows(initialLoc);
  const register = () => {
    closeDialog();
    njToast(`Registered ${total} mortalities · Tank ${tank.n} · ${valid.length} entr${valid.length === 1 ? "y" : "ies"}.`, "Mortality", () => window.__njNavigate && window.__njNavigate("biology"));
  };
  return (
    <Dialog width={860}>
      <DlgHeader icon="clipboard-list" name="Mortality Registration" tag={"Tank " + tank.n} onClose={closeDialog} />
      <div className="dlg-body dfx-dlg-body">
        <p className="caption" style={{ margin: "0 0 12px" }}>Log mortality for {initialLoc || "Tank " + tank.n} by cause, one line per cause. Registered 05 Mar 2026 · 13:21.</p>
        <div className="card dfx-card">
          <DeadfishTable rows={rows} upd={upd} addRow={addRow} removeRow={removeRow} rowN={rowN} rowReady={rowReady} rowIncomplete={rowIncomplete} locOptions={DF_TANKS} lockedLoc={initialLoc} />
        </div>
      </div>
      <div className="dlg-foot dlg-foot-split">
        <span className="dfx-summary" role="status" aria-live="polite">
          <span className="dfx-tot-wrap"><span className="dfx-tot data">{total.toLocaleString("nb-NO")}</span><span className="dfx-tot-l">total mortalities</span></span>
          <span className="dfx-foot-sep" aria-hidden="true">·</span>
          {dropped > 0 && <span className="dfx-foot-warn"><Icon name="alert-triangle" size={14} /> <span>{dropped} on incomplete lines will not be registered</span></span>}
          <button className="linkbtn" onClick={() => { closeDialog(); window.__njDeadfishPending = true; window.__njNavigate && window.__njNavigate("biology"); }}>Register several locations <Icon name="arrow-up-right" size={14} /></button>
        </span>
        <span style={{ display: "flex", gap: 10 }}>
          <button className="btn btn-secondary" onClick={closeDialog}>Cancel</button>
          <button className="btn btn-primary" disabled={valid.length === 0} onClick={register}><Icon name="check" size={16} /> Register</button>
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
        <CauseCard action={<button className="linkbtn" onClick={() => setView("report")}>Full report <Icon name="arrow-up-right" size={14} /></button>} />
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
        <KpiCard label="Mortality · 30d" value="22.6" unit="k" delta="11.77 % of stock" deltaDir="down" icon="fish" />
        <KpiCard label="Open Registrations" value={String(openReg.length)} delta={openReg.length ? openReg[0].loc + " · " + openReg[0].done + "/" + openReg[0].fish : "none in progress"} deltaDir="flat" icon="clipboard-list" onClick={() => onGoto("Welfare")} />
        <KpiCard label="Fish Scored · 30d" value={scored.toLocaleString("nb-NO")} delta={regs.length + " registrations logged"} deltaDir="flat" icon="clipboard-check" onClick={() => onGoto("Welfare")} />
      </div>
      <div style={{ marginBottom: 16 }}>
        <CauseCard action={<button className="linkbtn" onClick={() => onGoto("Mortality")}>Mortality <Icon name="arrow-up-right" size={14} /></button>} />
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
  const [tab, setTab] = React.useState(window.__njDeadfishPending ? "Mortality" : "Overview");
  const subs = { Overview: "Welfare & mortality at a glance", Mortality: "Mortality registration & cause analysis", Welfare: "Registrations, per-fish scoring (0–3) & indicator reports" };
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

// entry point used by the Fish Tank dock: register mortality without leaving the tank
function njOpenDeadfishRegistration(tank) {
  if (tank) { openDialog(<DeadfishRegisterDialog tank={tank} />); return; }
  window.__njDeadfishPending = true;
  if (window.__njNavigate) window.__njNavigate("biology");
}

Object.assign(window, { FishBiologyScreen, njOpenDeadfishRegistration, DeadfishRegisterDialog });
