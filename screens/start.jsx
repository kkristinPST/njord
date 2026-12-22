// start.jsx — Facility Dashboard. Operations-first landing page: KPIs, a live active-alarm
// feed (each area links straight to its process screen), a compact per-building health rollup,
// and recent maneuvers. The full clickable facility navigator lives on the Navigation page.
// The page is customisable: screens/dash-layout.jsx owns order, visibility, width and edit mode
// (per user), plus the dashboard-only widgets (Recently deactivated, On-call). This file builds
// each widget's content.

const SEV_ORDER = { critical: 0, high: 1, medium: 2, low: 3, diagnostic: 4 };

function dashAgo(h) {
  if (h == null) return "—";
  if (h < 1) return Math.max(1, Math.round(h * 60)) + "m";
  return Math.round(h) + "h";
}

// FACILITY status (ok/warning/critical) → severity level for dots/rails
function facSev(s) { return s === "critical" ? "critical" : s === "warning" ? "high" : "ok"; }
function deptWorst(dept) {
  let w = "ok";
  dept.systems.forEach((s) => { const v = facSev(s.status); if (v === "critical") w = "critical"; else if (v === "high" && w !== "critical") w = "high"; });
  return w;
}
function bldWorst(b) {
  let w = "ok";
  b.depts.forEach((d) => { const v = deptWorst(d); if (v === "critical") w = "critical"; else if (v === "high" && w !== "critical") w = "high"; });
  return w;
}

// ---- active-alarm feed row (whole row → Active list; area → process screen) ----
function DashAlarmRow({ a }) {
  const sev = SEV[a.level] || SEV.ok;
  return (
    // Opens THIS alarm, highlighted in its list (it used to open the whole list). The row is not a
    // button that holds buttons: the alarm text is the button; area and Trend are their own.
    <div className="dash-al" onClick={() => njGoAlarm(a)} title="Open this alarm in the list">
      <span className="dash-al-rail" style={{ background: sev.dot }} />
      <div className="dash-al-main">
        <div className="dash-al-top">
          <span className="dash-al-lvl" data-lvl={a.level}>{a.level}</span>
          <AreaLink area={a.area} tag={a.tag} strong />
          {isStale(a) && <span className="dash-al-stale" title={`Standing ${Math.round(a.since)}h`}><Icon name="clock" size={12} /> stale</span>}
          <span className="dash-al-time data">{dashAgo(a.since)}</span>
        </div>
        <button type="button" className="dash-al-txt dash-al-open" onClick={(e) => { e.stopPropagation(); njGoAlarm(a); }}>{a.alarm} <span className="tag">· {a.tag}</span></button>
      </div>
      <button className="dash-al-inv" title="Investigate: open the trend at this alarm"
        onClick={(e) => { e.stopPropagation(); njInvestigateAlarm(a); }}><Icon name="line-chart" size={14} /></button>
      <StateTag state={a.state} />
    </div>
  );
}

// ---- compact per-building health rollup (status only — not the full navigator) ----
function DashBuilding({ b }) {
  const worst = bldWorst(b);
  const sys = b.depts.reduce((n, d) => n + d.systems.length, 0);
  const openBld = () => { setCtx(b.id, b.depts[0].id); window.__njGoPlan ? window.__njGoPlan() : window.__njNavigate && window.__njNavigate("navigation"); };
  return (
    <div className="dash-bld" onClick={openBld}
      role="button" {...njActivate(openBld)} title={"Open " + b.name + " on the site plan"}>
      <div className="dash-bld-top">
        <span className="dash-bld-name"><Icon name="building-2" size={16} color="var(--slate-500)" /> {b.name}</span>
        <span className="dash-bld-st" data-st={worst}><Dot level={worst} size={7} /> {worst === "ok" ? "Nominal" : worst === "high" ? "High" : "Critical"}</span>
      </div>
      <div className="dash-bld-depts">
        {b.depts.map((d) => (
          <span key={d.id} className="dash-dept"><Dot level={deptWorst(d)} size={6} /> {d.name}</span>
        ))}
        <span className="dash-bld-n data">{sys} systems</span>
      </div>
    </div>
  );
}

const MANEUVERS = [
  { t: "04 Mar 2026 · 13:52", area: "DPT1 Fish Tank 2", sig: "O₂ saturation setpoint", from: "92.0 %", to: "94.0 %", type: "setpoint", op: "E. Sørensen" },
  { t: "04 Mar 2026 · 13:48", area: "DPT1 Fish Tank 2", sig: "Control valve mode", from: "Auto", to: "Manual", type: "mode", op: "E. Sørensen" },
  { t: "04 Mar 2026 · 13:42", area: "DPT2 MBBR", sig: "Biofilter recirculation pump", from: "Stopped", to: "Running", type: "state", op: "A. Birkeland" },
  { t: "04 Mar 2026 · 13:30", area: "DPT1 Drum filter", sig: "Backwash interval", from: "18 min", to: "12 min", type: "setpoint", op: "M. Haugen" },
  { t: "04 Mar 2026 · 13:23", area: "DPT2 CO₂-stripper", sig: "Stripper fan 2 override", from: "Auto 60 %", to: "Manual 85 %", type: "override", op: "M. Haugen" },
  { t: "04 Mar 2026 · 13:05", area: "DPT1 Fish Tank 3", sig: "Water level setpoint", from: "204 cm", to: "210 cm", type: "setpoint", op: "E. Sørensen" },
];

function StartScreen() {
  if (njNoSite()) return <NjNoSitePage active="start" title="Dashboard" icon="layout-dashboard" what="No buildings yet" body="Facility status, tank vitals, alarms and recent maneuvers appear here once the site is commissioned." />;
  const hub = useAlarmHub();
  const ac = alarmCounts();
  const active = hub.rows.filter(isActiveAlarm)
    .sort((x, y) => (SEV_ORDER[x.level] - SEV_ORDER[y.level]) || (x.since - y.since));
  const feed = active.slice(0, 6);

  // ── exception-based process/fish metrics (worst-first, from real tank data) ──
  const tanks = window.TANK_PANELS || [];
  const o2s = window.o2Status;
  const activeTanks = tanks.filter((t) => t.active);
  // facility-wide tank register (see the KPI below) — TANK_PANELS is DPT1 only
  const regTanks = (window.njAllTanks ? window.njAllTanks().length : 0) || tanks.length;
  const deactTanks = tanks.length - activeTanks.length;
  const outBand = o2s ? activeTanks.filter((t) => o2s(t.o2, t) !== "ok") : [];
  const worstO2 = outBand.length ? outBand.reduce((m, t) => (t.o2 < m.o2 ? t : m)) : null;
  const overCap = activeTanks.filter((t) => t.maxBiomass && t.biomass > t.maxBiomass);
  const worstCap = overCap.length ? overCap.reduce((m, t) => (t.biomass / t.maxBiomass > m.biomass / m.maxBiomass ? t : m)) : null;
  const goFishTank = () => { setCtx("b1", "b1-d1"); if (window.__njDeptTab) window.__njDeptTab("Fish Tank"); else if (window.__njNavigate) window.__njNavigate("navigation"); };

  // ── facility water-chemistry vitals (worst-case, from real tank data + the alarm register) ──
  const o2MinTank = activeTanks.length ? activeTanks.reduce((m, t) => (t.o2 < m.o2 ? t : m)) : null;
  const measByName = (kw) => { const rows = window.alarmHub ? window.alarmHub.rows : []; const r = rows.find((x) => x.meas && new RegExp(kw, "i").test(x.meas.name)); return r ? r.meas : null; };
  const tan = measByName("TAN");
  const turb = measByName("turbid");
  const o2St = o2s && o2MinTank ? o2s(o2MinTank.o2, o2MinTank) : "ok";

  // ── notes: recent active notes + "new since last login" ──
  window.useNotes && window.useNotes();
  const notesStore = window.notesStore;
  const newNoteIds = notesStore ? notesStore.newIds() : [];
  const newNoteSet = new Set(newNoteIds);
  const recentNotes = notesStore ? notesStore.rows.filter((n) => !n.archived).slice(0, 2) : [];

  // ── start-of-shift check: what is NEW since your last login. Fixed, and said in the tile
  //    ("new since 06:45"). The 12 h / 24 h switch on Recently deactivated controls THAT block
  //    only: a switch on one block must never silently change the numbers in another. ──
  const [edit, setEdit] = React.useState(false);
  const since = dashCutoff("login");
  const newActive = njNewActive(hub.rows, since.cut).length;
  const recentDeact = njRecentDeactivations(hub.rows, since.cut).length;

  return (
    <AppShell active="start" title="Dashboard" crumbs={["Facility overview"]} statusLevel={ac.critical ? "critical" : ac.high ? "warning" : "ok"} scope="facility">
      <div className="pagehead">
        <div className="pagehead-row">
          <div>
            <p className="pagehead-sub">Land-based RAS facility · 3 buildings · 9 departments · {window.njFmtTs ? window.njFmtTs(window.njClockNow()) : ""}</p>
          </div>
          <div className="pagehead-right">
            <button className="btn btn-secondary" onClick={() => window.__njNavigate && window.__njNavigate("maneuver")}><Icon name="history" size={16} /> Maneuver History</button>
            <button className="btn btn-secondary" onClick={() => window.__njGoPlan ? window.__njGoPlan() : window.__njNavigate && window.__njNavigate("navigation")}><Icon name="map" size={16} /> Site Plan</button>
            {/* stays in place while customizing (pressed, inactive); Done in the edit bar ends it */}
            <button className="btn btn-secondary" disabled={edit} aria-pressed={edit} onClick={() => njGate("Analytics", "Configure Dashboards", "customize the dashboard") && setEdit(true)}
              title={edit ? "Customizing: press Done to finish" : "Choose, reorder and resize the dashboard blocks"} {...njGateAttrs("Analytics", "Configure Dashboards", "customize the dashboard", edit)}><Icon name="layout-dashboard" size={16} /> Customize</button>
          </div>
        </div>
      </div>

      {edit && <DashEditBar onDone={() => setEdit(false)} />}
      <DashGrid edit={edit} content={{
        // The two KPI blocks hand over their tiles by id (ids and default order: DASH_WIDGETS in
        // dash-layout.jsx), so the operator can reorder the tiles inside the block; `wrap` is the frame.
        "vitals-kpi": {
          // Primary glance layer: live facility water-chemistry vitals (worst-case per tank/loop)
          wrap: (cards) => (
            <React.Fragment>
              <div className="kpi-eyebrow">Water chemistry · live</div>
              <div className="kpi-row kpi-vitals">{cards}</div>
            </React.Fragment>
          ),
          cards: {
            o2: <KpiCard label="Min O₂ sat" value={o2MinTank ? o2MinTank.o2.toFixed(1) : "—"} unit="%"
                delta={o2MinTank ? `Tank ${o2MinTank.n} · emergency O₂ limit ${o2MinTank.emgLimit} %` : "no active tanks"}
                deltaDir={o2St === "critical" ? "alarm" : o2St === "high" ? "warn" : "flat"} icon="droplet" onClick={goFishTank} />,
            // Facility-scoped page: the TOTAL comes from the tank REGISTER (26 tanks across five
            // departments), never from TANK_PANELS — that is the DPT1 instrumented fixture, and
            // reading it here reported "3 of 4" on a page headed Facility overview. Deactivation is
            // only known for instrumented tanks, so it is subtracted from the register total.
            tanks: <KpiCard label="Tanks in operation" value={String(regTanks - deactTanks)} unit={"of " + regTanks}
                delta={deactTanks ? deactTanks + " deactivated" : "all tanks active"}
                deltaDir="flat" icon="waves" onClick={goFishTank} />,
            tan: <KpiCard label="Max TAN" value={tan ? tan.base.toFixed(2) : "0.62"} unit="mg/L"
                delta={`Biofilter · alarm limit ${tan ? tan.thr.value.toFixed(2) : "1.50"} mg/L`}
                deltaDir={tan && tan.base > tan.thr.value ? "alarm" : "flat"} icon="flask-conical" onClick={() => { setCtx("b1", "b1-d1"); window.__njDeptTab ? window.__njDeptTab("RAS") : window.__njNavigate && window.__njNavigate("navigation"); }} />,
            turb: <KpiCard label="Max turbidity" value={turb ? turb.base.toFixed(2) : "0.45"} unit="NTU"
                delta={`Drum filter out · alarm limit ${turb ? turb.thr.value.toFixed(1) : "1.0"} NTU`}
                deltaDir={turb && turb.base > turb.thr.value ? "alarm" : "flat"} icon="waves" onClick={() => { setCtx("b1", "b1-d1"); window.__njDeptTab ? window.__njDeptTab("Water Treatment") : window.__njNavigate && window.__njNavigate("navigation"); }} />,
          },
        },
        "ops-kpi": {
          // Secondary: operational / administrative counts
          wrap: (cards) => (
            <React.Fragment>
              <div className="kpi-eyebrow">Operations</div>
              <div className="kpi-row">{cards}</div>
            </React.Fragment>
          ),
          cards: {
            alarms: <KpiCard label="Active alarms" value={String(ac.total)} delta={`${ac.critical} critical · ${ac.high} high · ${newActive} new ${since.chip}`} deltaDir={ac.critical ? "alarm" : ac.high ? "warn" : "flat"} icon="bell-ring" onClick={() => window.__njGoAlarms ? window.__njGoAlarms("Active", null) : window.__njNavigate && window.__njNavigate("alarms")} />,
            overcap: <KpiCard label="Over capacity" value={String(overCap.length)}
                delta={overCap.length ? `Tank ${worstCap.n} · ${Math.round(worstCap.biomass / worstCap.maxBiomass * 100)} % of max` : "all within limits"}
                deltaDir={overCap.length ? "warn" : "flat"} icon="gauge" onClick={goFishTank} />,
            mortality: <KpiCard label="Mortality · 7 d" value="5.0" unit="k" delta="1.9 % of stock · ↓ vs prev week" deltaDir="flat" icon="fish" onClick={() => window.__njNavigate && window.__njNavigate("biology")} />,
            deact: <KpiCard label="Deactivated" value={String(ac.deactivated)}
                delta={`${recentDeact} new ${since.chip} · ${ac.blocked} blocked · ${ac.oos} out of service`}
                deltaDir="flat" icon="bell-off" onClick={() => window.__njGoAlarms && window.__njGoAlarms("Deactivated", null)} />,
          },
        },
        "alarms": (
          <div className="card dash-alarms">
            <div className="card-head">
              <div className="card-head-l">
                <Icon name="bell-ring" size={16} color="var(--slate-600)" />
                <span className="card-title">Active alarms</span>
                <span className={"dash-al-count w-" + (ac.worst || "none")}>{ac.total}</span>
              </div>
              <div className="dash-al-legend">
                <span className="dal-k"><Dot level="critical" size={7} /> <span className="data">{ac.critical}</span> critical</span>
                <span className="dal-k"><Dot level="high" size={7} /> <span className="data">{ac.high}</span> high</span>
                <span className="dal-k dal-new" title={"Raised " + since.text}><Icon name="sparkles" size={12} /> <span className="data">{newActive}</span> new · {since.chip}</span>
                {ac.stale > 0 && <span className="dal-k dal-stale"><Icon name="clock" size={12} /> <span className="data">{ac.stale}</span> stale</span>}
              </div>
            </div>
            <div className="dash-al-list">
              {feed.length ? feed.map((a) => <DashAlarmRow key={a.id} a={a} />)
                : <NjEmpty size="row" reason="resolved" title="No active alarms, all systems nominal." />}
            </div>
            <div className="tbl-foot" style={{ justifyContent: "space-between" }}>
              <span className="caption">Tip: click an area to jump to its process screen</span>
              <button className="linkbtn" onClick={() => window.__njGoAlarms && window.__njGoAlarms("Active", null)}>View all active <Icon name="chevron-right" size={14} /></button>
            </div>
          </div>
        ),
        "facility": (
          <div className="card dash-facility">
            <div className="card-head">
              <div className="card-head-l"><Icon name="map" size={16} color="var(--slate-600)" /><span className="card-title">Facility status</span></div>
              <button className="linkbtn" onClick={() => window.__njGoPlan && window.__njGoPlan()}>Site Plan <Icon name="chevron-right" size={14} /></button>
            </div>
            <div className="dash-bld-list">
              {FACILITY.map((b) => <DashBuilding key={b.id} b={b} />)}
            </div>
          </div>
        ),
        "deact": <DashRecentDeact />,
        "oncall": <DashOnCall />,
        "notes": (
          <div className="card dash-notes">
            <div className="card-head">
              <div className="card-head-l"><Icon name="sticky-note" size={16} color="var(--slate-600)" /><span className="card-title">Notes</span>
                {newNoteIds.length > 0 && <span className="dash-al-count">{newNoteIds.length} new</span>}</div>
              <button className="linkbtn" onClick={() => window.openNotes && window.openNotes()}>All notes <Icon name="chevron-right" size={14} /></button>
            </div>
            <div className="dnote-list">
              {recentNotes.length ? recentNotes.map((n) => (
                <button key={n.id} className="dnote" onClick={() => window.openNotes && window.openNotes()} title="Open in Notes">
                  {newNoteSet.has(n.id) && <div className="dnote-top"><span className="dnote-new">NEW</span></div>}
                  {n.header && <div className="dnote-hd">{n.header}</div>}
                  <div className="dnote-txt">{n.text}</div>
                  <div className="dnote-meta">{n.tag ? <span className="tag">{n.tag}</span> : <span className="dnote-scope">{n.area}</span>}<span className="dnote-by">{n.by} · {n.ts}</span></div>
                </button>
              )) : <NjEmpty size="row" reason="resolved" tone="neutral" icon="notebook-pen" title="No active notes." />}
            </div>
          </div>
        ),
        // comparative tank vitals for every department, and the process sheet drawer that a
        // department's name opens (screens/dept-overview.jsx draws the sheet)
        "tank-vitals": window.DashTankVitals ? <DashTankVitals /> : null,
        // input consumption glance → Consumption Overview
        "consumption": window.DashConsumption ? <DashConsumption /> : null,
        // recent maneuvers (table, consistent with Maneuver History). No source marker: the
        // platform cannot tell operator from automatic changes, so Operator is shown as logged.
        "maneuver": (
          <div className="card maneuver-panel dash-maneuver">
            <div className="card-head">
              <div className="card-head-l"><Icon name="history" size={16} color="var(--slate-600)" /><span className="card-title">Maneuver History</span></div>
              <button className="linkbtn" onClick={() => window.__njNavigate && window.__njNavigate("maneuver")}>View all <Icon name="chevron-right" size={14} /></button>
            </div>
            <table className="tbl dash-mvr-tbl">
              <thead>
                <tr><th>Date / time</th><th>Area</th><th>Maneuver</th><th>Change</th><th>User</th></tr>
              </thead>
              <tbody>
                {MANEUVERS.map((m, i) => (
                  <tr key={i}>
                    <td><span className="data td-strong">{m.t}</span></td>
                    <td>{m.area}</td>
                    <td className="td-strong">{m.sig}</td>
                    <td><span className="mvr-arrow"><span className="mvr-chip">{m.from}</span><Icon name="arrow-right" size={12} color="var(--slate-400)" /><span className="mvr-chip strong">{m.to}</span></span></td>
                    <td><span className="small td-strong">{m.op}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ),
      }} />
    </AppShell>
  );
}

window.StartScreen = StartScreen;
