// tank-vitals.jsx — comparative "tank vitals" rail: every tank in a department on ONE shared
// scale per parameter, so the outlier is found by shape, not by reading six cards.
// Mirrors what the legacy DPT screen did with its Oxygen / Level gauge banks (and the pump-sump
// column beside them), rebuilt in the NJORD language: hairline tracks, alarm band as a tint,
// setpoint as a tick, value in mono, colour only when a value leaves its band.
// Used by the Dashboard (department picker) and by the Fish Tank screen (current department).

const TV_O2 = { min: 74, max: 100, unit: "%" };
const TV_LVL = { min: 180, max: 220, unit: "cm" };
const TV_SUMP = { min: 150, max: 230, unit: "cm" };

function tvSeed(s) { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 9973; return h; }
function tvTankCount(dept) { return { "Grow-out": 6, "Start-Feeding": 6 }[dept && dept.sub] || 4; }

// DPT1 reads the real panel data (single source of truth with the Fish Tank screen); every
// other department gets a deterministic set so the rail is honest about scope.
function njVitalTanks(buildingId, deptId) {
  const bld = FACILITY.find((b) => b.id === buildingId) || FACILITY[0] || NJ_NO_BUILDING;
  const dept = bld.depts.find((d) => d.id === deptId) || bld.depts[0] || NJ_NO_DEPT;
  if (deptId === "b1-d1" && window.TANK_PANELS) {
    return window.TANK_PANELS.map((t) => ({
      n: t.n, tag: t.tag, o2: t.o2, level: t.level, active: t.active, feeding: t.feeding,
      sp: t.o2sp, emg: t.emgLimit, hyst: t.hyst, lvlLo: 185, lvlHi: 215,
    }));
  }
  const base = tvSeed(bld.id + deptId);
  return Array.from({ length: tvTankCount(dept) }, (_, i) => {
    const h = (base + i * 137) % 997;
    const o2 = +(84 + (h % 13) * 0.62 - (i === (h % 5) ? 4.4 : 0)).toFixed(1);
    return {
      n: i + 1, tag: dept.name + "-FTA" + (i + 1), o2,
      level: 196 + (h % 17), active: !((h + i) % 11 === 0), feeding: (h + i) % 7 !== 0,
      sp: 90, emg: 82, hyst: 2.5, lvlLo: 185, lvlHi: 215,
    };
  });
}
function njSumpVital(buildingId, deptId) {
  const bld = FACILITY.find((b) => b.id === buildingId) || FACILITY[0] || NJ_NO_BUILDING;
  const dept = bld.depts.find((d) => d.id === deptId) || bld.depts[0] || NJ_NO_DEPT;
  if (deptId === "b1-d1") return { tag: "DPT1-SMP0-LT1", level: 193, pumpTag: "DPT1-FTA0-PU1", hz: 0, running: false };
  const h = tvSeed(bld.id + deptId + "sump");
  return { tag: dept.name + "-SMP0-LT1", level: 172 + (h % 42), pumpTag: dept.name + "-FTA0-PU1", hz: h % 3 === 0 ? 0 : 28 + (h % 14), running: h % 3 !== 0 };
}

// colour ONLY from a standing alarm on the tag (njTagLevel), never from the value against the
// limits: those still draw the band and setpoint tick on the gauge, but raise no colour alone
// O₂ below the tank's emergency O₂ limit is abnormal even without an alarm: High colour (same rule
// as the Fish tank card, o2Status in tank.jsx)
function tvO2State(t, v) {
  if (!t.active) return "off";
  const al = window.njTagLevel ? njTagLevel(t.tag + "-QT1") : "ok";
  return al !== "ok" ? al : t.emg && v < t.emg ? "high" : "ok";
}
function tvLvlState(t, v) { return !t.active ? "off" : window.njTagLevel ? njTagLevel(t.tag + "-LT1") : "ok"; }
function tvPct(v, sc) { return Math.max(0, Math.min(100, ((v - sc.min) / (sc.max - sc.min)) * 100)); }

// One vertical gauge: alarm band as a tint on the track, setpoint as a tick, fill to value.
function TvGauge({ value, scale, state, band, sp, title }) {
  return (
    <div className={"tv-gauge tv-" + state} title={title}>
      {band && <span className="tv-band" style={{ height: tvPct(band, scale) + "%" }} />}
      <span className="tv-fill" style={{ height: tvPct(value, scale) + "%" }} />
      {sp != null && <span className="tv-sp" style={{ bottom: tvPct(sp, scale) + "%" }} />}
      <span className="tv-mark" style={{ bottom: tvPct(value, scale) + "%" }} />
    </div>
  );
}

// slow live tick — values wander a little so the rail reads as instrumentation, not a static png
function useVitalsTick() {
  const [k, f] = React.useReducer((x) => x + 1, 0);
  React.useEffect(() => { const id = setInterval(f, 5000); return () => clearInterval(id); }, []);
  return k;
}
function tvWander(v, seed, k, amp) { return +(v + Math.sin((seed + k) * 1.7) * amp).toFixed(1); }

function njGoTankScreen(buildingId, deptId) {
  setCtx(buildingId, deptId);
  window.__njNavSub = "Fish Tank";
  if (window.__njDeptTab) window.__njDeptTab("Fish Tank");
  if (window.__njNavigate) window.__njNavigate("navigation");
}

// ---- every level sensor, per department (support systems included) ----
// Which level transmitters a SYSTEM carries, as its process mimic draws them. RAS / MBBR /
// Energy Plant / Overview sensors are department-scoped (tag prefix = department), the shared
// support systems carry fixed plant tags. The pump sump is NOT listed: the rail already draws it.
// `v` is the value the mimic shows; other departments get a deterministic spread inside the band.
const TV_LEVEL_DEFS = {
  "RAS":  [{ k: "FIL0-LT1", name: "Before filter", v: 55, u: "cm", lo: 15, hi: 78, min: 0, max: 100 },
           { k: "AEB0-LT1", name: "Bioreactor", v: 250, u: "cm", lo: 210, hi: 295, min: 180, max: 320 }],
  "MBBR": [{ k: "AEB0-LT1", name: "Bioreactor", v: 256, u: "cm", lo: 210, hi: 295, min: 180, max: 320 }],
  "Energy Plant": [{ k: "STR1-LT1", name: "Vacuum degasser 1", v: 58, u: "cm", lo: 20, hi: 90, min: 0, max: 120 },
                   { k: "STR2-LT1", name: "Vacuum degasser 2", v: 61, u: "cm", lo: 20, hi: 90, min: 0, max: 120 },
                   { k: "SMP2-LT1", name: "Energy plant sump", v: 48, u: "cm", lo: 15, hi: 100, min: 0, max: 120 }],
  "Overview": [{ k: "STR0-LT1", name: "CO₂ degasser", v: 89.8, u: "cm", lo: 60, hi: 110, min: 40, max: 130 },
               { k: "SMP1-LT1", name: "Sump pre-filter", v: 52.8, u: "cm", lo: 20, hi: 100, min: 0, max: 120 },
               { k: "SMP2-LT1", name: "Sump post-filter", v: 42.4, u: "cm", lo: 20, hi: 100, min: 0, max: 120 }],
  "Sludge Treatment": [{ tag: "WWT0-INN0-LT1", name: "Sludge drain sump", v: 42, u: "cm", lo: 10, hi: 100, min: 0, max: 120 },
                       { tag: "DPT1-EFL0-LT1", name: "Fish barrier sump RAS 1", v: 12, u: "cm", lo: 5, hi: 40, min: 0, max: 60 },
                       { tag: "DPT2-EFL0-LT1", name: "Fish barrier sump RAS 2", v: 12, u: "cm", lo: 5, hi: 40, min: 0, max: 60 }],
  "Lye Dosing": [{ tag: "CHM0-DNA0-LT1", name: "Lye tank", v: 65.8, u: "%", lo: 20, hi: 95, min: 0, max: 100 }],
  "Fish Barrier": [{ tag: "OTL0-LEV0-LT1", name: "Delivery room weir", v: 48, u: "cm", lo: 20, hi: 70, min: 0, max: 90 },
                   { tag: "OTL0-FHA0-LT1", name: "Fish barrier sump", v: 21, u: "cm", lo: 10, hi: 60, min: 0, max: 80 },
                   { tag: "OTL2-FHA1-LT1", name: "Return sump DPT3", v: 140, u: "cm", lo: 40, hi: 180, min: 0, max: 200 },
                   { tag: "OTL2-FHA2-LT1", name: "Return sump DPT4", v: 187, u: "cm", lo: 40, hi: 180, min: 0, max: 200 }],
  "Technical": [{ tag: "WIN0-EFL0-LT1", name: "Fish barrier sump", v: 9.1, u: "cm", lo: 3, hi: 40, min: 0, max: 60 }],
  "Hatchery": [{ tag: "HAT0-VAC2-LT2", name: "Vacuum aerator 2", v: 34, u: "cm", lo: 15, hi: 55, min: 0, max: 70, only: "b3-d1" }],
};
// HyFlow feed hoppers (one level transmitter per line) come from the HyFlow register itself
function tvHyflowLevels() {
  return (window.HF_LINES || (typeof HF_LINES !== "undefined" ? HF_LINES : [])).map((L) => ({
    tag: L.tag + "-LT1", name: "Feed hopper · Tank " + L.n, v: +L.cm, u: "cm", lo: 10, hi: 45, min: 0, max: 60, sys: "HyFlow Feeding" }));
}
function njDeptLevels(b, d) {
  const out = [];
  d.systems.forEach((sys) => {
    const defs = sys.label === "HyFlow Feeding" ? tvHyflowLevels() : (TV_LEVEL_DEFS[sys.label] || []);
    defs.forEach((x, i) => {
      if (x.only && x.only !== d.id) return;
      const tag = x.tag || d.name + "-" + x.k;
      if (out.some((o) => o.tag === tag)) return;           // MBBR + RAS share the bioreactor
      // the mimic's own value for the department it was drawn from; a spread elsewhere
      const own = x.tag || d.id === "b1-d1" || (sys.label === "Overview");
      const h = tvSeed(b.id + d.id + tag);
      const v = own ? x.v : +(x.lo + (x.hi - x.lo) * (0.25 + (h % 50) / 100)).toFixed(x.v % 1 ? 1 : 0);
      // the alarm register is the source of truth: where it measures this tag, use its value and
      // its limit, so the dashboard, the process screen and the alarm list tell the same story
      const reg = (window.alarmHub ? alarmHub.rows : []).find((a) => a.tag === tag && a.meas);
      const thr = reg && reg.meas.thr;
      out.push({ ...x, tag, sys: x.sys || sys.label, seed: h + i,
        v: reg ? reg.meas.base : v,
        hi: thr && /hi/.test(thr.kind) ? thr.value : x.hi, lo: thr && /lo/.test(thr.kind) ? thr.value : x.lo });
    });
  });
  return out;
}
// Colour comes ONLY from a standing alarm on the tag (njTagAlarm, the same lookup the process
// mimics use). An estimated band used to tint Return sump DPT4 orange while the alarm list and its
// screen showed nothing; the band is still drawn on the gauge, but it never raises a colour alone.
function TvLevelGauge({ s, k, b, d }) {
  const v = +(s.v + Math.sin((s.seed + k) * 1.3) * (s.max - s.min) * 0.004).toFixed(s.v % 1 ? 1 : 0);
  const al = window.njTagAlarm ? njTagAlarm(s.tag) : null;
  const lvl = al ? (al.level === "critical" ? "critical" : "high") : null;
  const out = !!lvl;
  const go = () => (window.njGoSystem ? njGoSystem(b.id, d.id, s.sys) : null);
  return (
    <div className={"tv-sump tv-lvl" + (lvl ? " tv-w-" + lvl : "")} role="button" onClick={go} {...njActivate(go)}
      title={s.name + " · " + v + " " + s.u + (al ? " · " + al.alarm : "") + " · open " + s.sys}
      aria-label={s.name + ": " + v + " " + s.u + (al ? ", " + al.level + " alarm: " + al.alarm : "")}>
      <div className="tv-gauges">
        <div className="tv-g">
          <TvGauge value={v} scale={{ min: s.min, max: s.max }} state={lvl || "ok"} band={s.lo} />
          <span className={"tv-val data" + (lvl ? " tv-" + lvl : "")}>{v}</span>
          <span className="tv-cap">{s.u}</span>
        </div>
      </div>
      <span className="tv-tname tv-lname">{s.name}</span>
      <span className="tag tv-tag">{s.tag}</span>
    </div>
  );
}
function TvLevels({ b, d }) {
  const k = useVitalsTick();
  if (window.useAlarmHub) window.useAlarmHub();   // re-colour the moment an alarm stands or clears
  const lv = njDeptLevels(b, d);
  if (!lv.length) return null;
  return <div className="tv-levels">{lv.map((s) => <TvLevelGauge key={s.tag} s={s} k={k} b={b} d={d} />)}</div>;
}

function TankVitalsRail({ buildingId, deptId, onOpen, withLevels }) {
  const k = useVitalsTick();
  const tanks = njVitalTanks(buildingId, deptId);
  const sump = njSumpVital(buildingId, deptId);
  const open = onOpen || (() => njGoTankScreen(buildingId, deptId));
  const sumpLvl = Math.round(sump.level + Math.sin((sump.level + k) * 0.9) * 2);
  const sumpAl = window.njTagAlarm ? njTagAlarm(sump.tag) : null;
  const sumpSt = sumpAl ? (sumpAl.level === "critical" ? "critical" : "high") : "ok";
  return (
    <div className="tv-rail">
      <div className="tv-tanks">
        {tanks.map((t) => {
          const o2 = t.active ? tvWander(t.o2, t.n, k, 0.35) : 0;
          const lvl = t.active ? Math.round(t.level + Math.sin((t.n + k) * 1.1) * 1.5) : 0;
          const so2 = tvO2State(t, o2), sl = tvLvlState(t, lvl);
          const worst = so2 === "critical" ? "critical" : (so2 === "high" || sl === "high") ? "high" : so2 === "off" ? "off" : "ok";
          return (
            <div key={t.n} className={"tv-tank tv-w-" + worst} role="button" onClick={() => open(t)} {...njActivate(() => open(t))}
              >
              {/* named by its own text: the gauges are hidden from assistive tech and read out in words
                  (sr-only, last), so the visible name and state lead the accessible name */}
              <div className="tv-gauges" aria-hidden="true">
                <div className="tv-g">
                  <TvGauge value={t.active ? o2 : TV_O2.min} scale={TV_O2} state={so2} band={t.emg} sp={t.sp} title={t.active ? "O₂ " + o2 + " % · setpoint " + t.sp + " % · emergency " + t.emg + " %" : "Deactivated"} />
                  <span className={"tv-val data tv-" + so2}>{t.active ? o2.toFixed(1) : "—"}</span>
                  <span className="tv-cap">O₂ %</span>
                </div>
                <div className="tv-g">
                  <TvGauge value={t.active ? lvl : TV_LVL.min} scale={TV_LVL} state={sl} title={t.active ? "Level " + lvl + " cm · band " + t.lvlLo + "–" + t.lvlHi + " cm" : "Deactivated"} />
                  <span className={"tv-val data tv-" + sl}>{t.active ? lvl : "—"}</span>
                  <span className="tv-cap">cm</span>
                </div>
              </div>
              <span className="tv-tname">{(worst === "critical" || worst === "high") && <NjPrioMark level={worst} size={12} />}Tank {t.n}</span>
              <span className="tv-tstate">{!t.active ? "Deactivated" : t.feeding ? "Feeding" : "Paused"}</span>
              {t.active && <span className="sr-only">{": " + (worst === "critical" || worst === "high" ? worst + ", " : "") + "O₂ " + o2 + " percent, level " + lvl + " centimetres"}</span>}
            </div>
          );
        })}
      </div>
      <div className="tv-sump">
        <div className="tv-gauges">
          <div className="tv-g">
            <TvGauge value={sumpLvl} scale={TV_SUMP} state={sumpSt} title={"Pump sump level " + sumpLvl + " cm" + (sumpAl ? " · " + sumpAl.alarm : "")} />
            <span className={"tv-val data" + (sumpAl ? " tv-" + sumpSt : "")}>{sumpLvl}</span>
            <span className="tv-cap">cm</span>
          </div>
        </div>
        <span className="tv-tname">Pump Sump</span>
        <span className="tag tv-tag">{sump.tag}</span>
        <span className={"tv-pump" + (sump.running ? " on" : "")}>
          <Dot level={sump.running ? "ok" : "low"} size={6} /> <span className="data">{sump.hz}</span> <span className="u">Hz</span>
        </span>
      </div>
      {withLevels && (() => { const b = FACILITY.find((x) => x.id === buildingId), d = b && b.depts.find((x) => x.id === deptId); return b && d ? <TvLevels b={b} d={d} /> : null; })()}
    </div>
  );
}

// ---- Dashboard card: EVERY tank-bearing department, one rail per row ----
// The picker is gone: a dashboard that shows one department of six is a dashboard that hides
// five. Departments sit INLINE and wrap — as many per line as fit, identical layout open or
// closed; collapsed simply clips to the first line. Collapsed, a CRITICAL department is ordered
// to the front so the fold can never push an alarm out of view.
//
// The card ALSO owns the combined process sheet: clicking a department's name opens its
// Overview as a popup preview (it used to open as a drawer under the rail, which pushed the
// rest of the dashboard down). That is why there is no department dropdown anywhere on the
// Dashboard — the rail the operator is already scanning IS the selector. Clicking a stage in
// the preview closes it and opens that system.
//
// Every level sensor is on the card too: next to each department's pump sump, and as a row of
// its own for support systems, the hatchery and common technical (TV_LEVEL_DEFS).
const TV_EXP_LS = "nj_dash_vitals_open_v1";

// Departments with no tanks and no level sensors still have a process sheet worth reading; they
// get a chip row under the rail rather than being unreachable.
function tvSheetOpts() {
  const out = [];
  FACILITY.forEach((b) => b.depts.forEach((d) => { if (d.systems.length > 1) out.push({ b, d }); }));
  return out;
}
function tvDeptOpts() {
  const out = [];
  FACILITY.forEach((b) => b.depts.forEach((d) => { if (d.systems.some((s) => s.label === "Fish Tank")) out.push({ b, d }); }));
  return out;
}
// Only a CRITICAL department is promoted to the front of the collapsed line. A tank sitting
// below setpoint minus hysteresis is normal operation — the dosing loop is about to open a
// valve, not an alarm — and every seeded department has one. Computed from the BASE values (not
// the wandering tick) so the order cannot reshuffle itself every 5 s.
function tvDeptCritical(o) {
  return njVitalTanks(o.b.id, o.d.id).some((t) => t.active && tvO2State(t, t.o2) === "critical");
}
function DashTankVitals() {
  const opts = tvDeptOpts();
  const [open, setOpen] = React.useState(() => { try { return localStorage.getItem(TV_EXP_LS) === "1"; } catch (e) { return false; } });
  const toggle = () => { const v = !open; setOpen(v); try { localStorage.setItem(TV_EXP_LS, v ? "1" : "0"); } catch (e) {} };
  // departments WITHOUT tanks but with level sensors (support systems, hatchery, common) get a
  // row of their own after the tank departments
  const lvlOnly = [];
  FACILITY.forEach((b) => b.depts.forEach((d) => { if (!opts.some((o) => o.d.id === d.id) && njDeptLevels(b, d).length) lvlOnly.push({ b, d, levelsOnly: true }); }));
  const sheetOpts = tvSheetOpts();
  const noTank = sheetOpts.filter((o) => !o.d.systems.some((s) => s.label === "Fish Tank") && !lvlOnly.some((x) => x.d.id === o.d.id));
  // the simplified process sheet opens as a popup preview: the rail stays where it was
  const openSheet = (o) => openDialog(<Dialog width={1240} className="tv-sheet-dlg"><TvSheet o={o} onClose={closeDialog} /></Dialog>);
  const hasSheet = (o) => sheetOpts.some((x) => x.d.id === o.d.id);
  const crit = new Map(opts.map((o) => [o.d.id, tvDeptCritical(o)]));
  const shown = opts.slice().sort((a, b) => (crit.get(b.d.id) ? 1 : 0) - (crit.get(a.d.id) ? 1 : 0)).concat(lvlOnly);
  // The groups always wrap the same way, open or closed — as many departments per line as fit.
  // Collapsed just CLIPS to the first line's height, so nothing reflows on toggle and no
  // horizontal scroller appears. Measured from the live layout (every group stays laid out, the
  // clip is overflow only) and re-measured on resize.
  const flowRef = React.useRef(null);
  const [fold, setFold] = React.useState({ h: 0, below: [] });
  React.useEffect(() => {
    const el = flowRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const measure = () => {
      const gs = Array.from(el.querySelectorAll(".tv-grp"));
      if (!gs.length) return;
      const top = Math.min.apply(null, gs.map((g) => g.offsetTop));
      const first = gs.filter((g) => g.offsetTop < top + 4);
      const h = Math.round(Math.max.apply(null, first.map((g) => g.offsetTop + g.offsetHeight)) - top);
      const below = gs.filter((g) => g.offsetTop >= top + 4).map((g) => g.dataset.dept);
      setFold((p) => (p.h === h && p.below.join() === below.join() ? p : { h, below }));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [opts.length]);
  const clipped = !open && fold.below.length > 0 && fold.h > 0;
  // A clipped group is not just invisible — it is out of reach. Left interactive, Tab would land
  // on a gauge the operator cannot see and the browser would scroll the overflow:hidden flow to
  // reveal it, stranding the card on a mid-department slice with no way to scroll back.
  React.useEffect(() => { if (clipped && flowRef.current) flowRef.current.scrollTop = 0; }, [clipped]);
  const hiddenSet = clipped ? new Set(fold.below) : null;
  return (
    <div className="card dash-vitals">
      <div className="card-head">
        <div className="card-head-l">
          <Icon name="gauge" size={16} color="var(--slate-600)" />
          <span className="card-title">Tank vitals &amp; levels</span>
          <span className="caption">Every department and support system · O₂ saturation · tank level · every level sensor</span>
        </div>
      </div>
      <div className="card-body tv-body">
        <div ref={flowRef} className={"tv-flow" + (clipped ? " tv-clip" : "")} style={clipped ? { maxHeight: fold.h } : null}>
          {shown.map((o) => {
            const off = hiddenSet && hiddenSet.has(o.d.id);
            return (
            <div key={o.d.id} data-dept={o.d.id} className="tv-grp" inert={off ? "" : undefined} aria-hidden={off ? "true" : undefined}>
              <div className="tv-grp-head">
                {hasSheet(o) ? (
                  <button className="tv-grp-pick" aria-haspopup="dialog" onClick={() => openSheet(o)}
                    title={"Preview every process in " + o.d.name + " on one sheet"}>
                    <Icon name="workflow" size={14} />
                    <span className="tv-grp-name">{o.d.name}</span>
                    <span className="tv-grp-do">Overview</span>
                  </button>
                ) : <span className="tv-grp-pick tv-grp-static"><span className="tv-grp-name">{o.d.name}</span></span>}
                <span className="tv-grp-sub">{o.b.name} · {o.d.sub}</span>
                {crit.get(o.d.id) && <Badge level="critical">O₂ CRITICAL</Badge>}
                {!o.levelsOnly && <button className="linkbtn tv-grp-link" onClick={() => njGoTankScreen(o.b.id, o.d.id)}
                  title={"Open the Fish Tank screen for " + o.d.name}>Fish Tank <Icon name="chevron-right" size={14} /></button>}
              </div>
              {o.levelsOnly ? <div className="tv-rail"><TvLevels b={o.b} d={o.d} /></div> : <TankVitalsRail buildingId={o.b.id} deptId={o.d.id} withLevels />}
            </div>
            );
          })}
        </div>
        {fold.below.length > 0 && (
          <button className="tv-more" onClick={toggle} aria-expanded={open}>
            <Icon name={open ? "chevron-up" : "chevron-down"} size={14} />
            {open ? "Show less" : "Show " + fold.below.length + " more department" + (fold.below.length === 1 ? "" : "s")}
          </button>
        )}
        {/* Departments with neither tanks nor level sensors (none on this site today; other plants
            have them). Same head as every department above, so "Overview" looks and works the same. */}
        {noTank.map((o) => (
          <div key={o.d.id} className="tv-grp tv-grp-bare">
            <div className="tv-grp-head">
              <button className="tv-grp-pick" aria-haspopup="dialog" onClick={() => openSheet(o)}
                title={"Preview every process in " + o.d.name + " on one sheet"}>
                <Icon name="workflow" size={14} />
                <span className="tv-grp-name">{o.d.name}</span>
                <span className="tv-grp-do">Overview</span>
              </button>
              <span className="tv-grp-sub">{o.b.name} · {o.d.sub} · no tanks or level sensors</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ---- the process sheet (shown as a popup preview from the dashboard) ----
// No SCADA/fullscreen affordance here, unlike the process screens: their mimics are dense and
// genuinely need zoom, this sheet is deliberately low-density and readable whole at card size.
// Clicking a stage opens that system's real diagram — that is the drill-down.
//
// It ALWAYS draws the composed DeptOverviewMimic, including for Building 3 · DPT2, which owns
// a hand-drawn combined mimic (window.OvMimic). That sheet is a full P&ID at a fixed 1500-unit
// viewBox: squeezed into a dashboard card it scales to ~0.5 and renders its tags at 5px. It
// stays where it is readable — its own Overview tab, which has the width and the SCADA zoom —
// and the drawer links to it rather than shrinking it.
// Standing alarms of the department, by priority, as ONE link to the alarm list (those rows
// highlighted). Each priority carries the same shape the mimic badges use — triangle critical,
// circle high, diamond medium/low — so the summary reads as the badges on the sheet below.
// Counts the register only (it is the list the link opens); none standing → nothing rendered.
const TVA_LEVELS = [["critical", "Critical"], ["high", "High"], ["medium", "Medium"], ["low", "Low"]];
function TvaShape({ level }) {
  const f = level === "critical" ? "var(--critical-solid)" : level === "high" ? "var(--sev-high)" : level === "medium" ? "var(--sev-med)" : "var(--sc-alarm-lo)";
  return (
    <svg width="12" height="12" viewBox="-6 -6 12 12" aria-hidden="true">
      {level === "critical" ? <path d="M0 -5.6 L5.8 4.6 L-5.8 4.6 Z" fill={f} />
        : level === "high" ? <circle r="5" fill={f} />
        : <rect x="-3.8" y="-3.8" width="7.6" height="7.6" transform="rotate(45)" fill={f} stroke={level === "medium" ? "none" : "var(--sc-alarm-lo-edge)"} strokeWidth="1" />}
    </svg>
  );
}
function TvSheetAlarms({ dept }) {
  if (window.useAlarmHub) window.useAlarmHub();
  const seen = new Set(), list = [];
  dept.systems.forEach((s) => (window.njSystemAlarms ? njSystemAlarms(dept.id, s.label) : []).forEach((a) => { if (!seen.has(a.id)) { seen.add(a.id); list.push(a); } }));
  if (!list.length) return null;
  const parts = TVA_LEVELS.map(([k, l]) => ({ k, l, n: list.filter((a) => a.level === k).length })).filter((p) => p.n);
  return (
    <button className="linkbtn tva" onClick={() => njGoAlarmRows(list)}
      title={"Open these " + list.length + " standing alarms in the alarm list"}>
      {parts.map((p, i) => (
        <span key={p.k} className="tva-part">{i > 0 && <span className="tva-sep" aria-hidden="true">·</span>}<TvaShape level={p.k} /><span className="data">{p.n}</span> {p.l}</span>
      ))}
      <Icon name="chevron-right" size={14} />
    </button>
  );
}

function TvSheet({ o, onClose }) {
  const { b: building, d: dept } = o;
  const detailed = dept.systems.some((s) => s.label === "Overview");
  // the department's full process: its combined Overview diagram where it has one, else the main
  // process screen (RAS / MBBR), else its first system (support departments)
  const main = ["Overview", "RAS", "MBBR"].find((l) => dept.systems.some((s) => s.label === l)) || (dept.systems.find((s) => s.label !== "Fish Tank" && s.label !== "Feeding") || dept.systems[0] || {}).label;
  return (
    <div className="tv-sheet">
      <div className="tv-sheet-head">
        <Icon name="workflow" size={16} color="var(--slate-600)" />
        <span className="tv-sheet-t">{dept.name} · every process on one sheet</span>
        <span className="tv-sheet-sub">{building.name}{dept.sub ? " · " + dept.sub : ""}</span>
        <TvSheetAlarms dept={dept} />
        {main && (
          <button className="btn btn-secondary btn-sm tv-sheet-full" style={{ marginLeft: "auto" }} onClick={() => doOpenStage(building, dept, main)}
            title={detailed ? "Open this department's detailed combined diagram" : "Open the " + main + " process screen for " + dept.name}>
            <Icon name="workflow" size={14} /> Full process{main !== "Overview" ? " · " + main : ""} <Icon name="chevron-right" size={14} /></button>
        )}
        <button className="dlg-x tv-sheet-x tv-sheet-x2" onClick={onClose} title="Close" aria-label="Close process sheet"><Icon name="x" size={20} /></button>
      </div>
      <div className="rasm-body tv-sheet-body"><DeptOverviewMimic building={building} dept={dept} /></div>
      <div className="ras-legend">
        <span className="ci"><span className="statusdot" style={{ background: "var(--success-solid)" }} /> Running</span>
        <span className="ci"><span className="statusdot" style={{ background: "var(--sc-stop)", boxShadow: "inset 0 0 0 1px var(--sc-edge)" }} /> In service, stopped</span>
        <span className="ci"><span className="statusdot" style={{ background: "transparent", boxShadow: "inset 0 0 0 1.5px var(--sc-stop)" }} /> Out of service</span>
        <span className="ci"><span className="rasm-leg-chip man">M</span> Manual</span>
        <span className="ras-leg-div" aria-hidden="true" />
        <FluidLegend of={["proc", "drain"]} />
        <span className="ci" style={{ marginLeft: "auto", color: "var(--slate-500)" }}>One symbol per process, one dot per unit · click a stage to open it</span>
      </div>
    </div>
  );
}

Object.assign(window, { TankVitalsRail, DashTankVitals, TvSheet, TvLevels, njDeptLevels, njVitalTanks, njSumpVital, njGoTankScreen, tvDeptOpts, tvO2State });
