// fish-tank-dock.jsx — per-tank parameter dock for the Fish Tank screen.
// Same shell as the process-screen dock (RasDock): a left icon rail switching
// Parameters / Alarm limits / Trends, with a tank switcher in the header.
// Reuses shared primitives: ParamList (scada.jsx), LimitBlock + DockTrendChart
// (ras-dock.jsx), njEditParam + ConfirmDialog (dialogs.jsx).
// Loaded AFTER ras-dock.jsx so LimitBlock / DockTrendChart are in scope.

/* ── a state row whose value is a click-to-toggle chip (activate / pause) ── */
// gate: [module, permission, what] — checked BEFORE the confirmation opens
function DockToggleRow({ label, on, onLabel, offLabel, onConfirm, tank, gate }) {
  const target = !on;
  const click = () => (!gate || njGate(gate[0], gate[1], gate[2])) && openDialog(<ConfirmDialog
    title={target ? "Activate " + label.toLowerCase() + "?" : "Deactivate " + label.toLowerCase() + "?"}
    message={target
      ? "Returns Tank " + tank.n + " to automatic operation."
      : "Suspends automatic regulation on Tank " + tank.n + ": dosing and feeding stop."}
    detail={tank.tag}
    confirmLabel={target ? "Activate" : "Deactivate"}
    tone={target ? "primary" : "danger"}
    onConfirm={() => onConfirm(target)} />);
  return (
    <div className="param-row">
      <span className="pl">{label}</span>
      <button className={"ftd-toggle " + (on ? "on" : "off")} onClick={click} {...(gate ? njGateAttrs(gate[0], gate[1], gate[2]) : {})}>
        <span className={"st-mark" + (on ? " on" : "")} aria-hidden="true" /> {on ? onLabel : offLabel}
      </button>
    </div>
  );
}

/* ── a measured value with its send-to-Trends toggle ──
   Same affordance as the equipment popup's readouts: the pen is keyed by the sensor's own TAG,
   so O₂ sent from the tank card, from the O₂ equipment popup or from here is ONE pen, and the
   toggle reads "on" in all three places. (ParamRow keys its pens by tag + label, which would
   make a second, separate O₂ pen next to the card's.) */
const TANK_TREND_KEYS = ["QT1", "LT1", "CV1"];   // same pen (id and name) as the tank card: njTankTrendPen, tank.jsx
function FtdMeasRow({ label, value, unit, tag, tank, accent }) {
  return (
    <div className="param-row">
      <span className="pl">{label} <span className="tag ftd-meas-tag">{tag}</span></span>
      <span className="param-row-r">
        {(() => { const k = tag.slice(tank.tag.length + 1), pen = window.njTankTrendPen && TANK_TREND_KEYS.includes(k) ? njTankTrendPen(tank, k) : null;
          return pen ? <TrendBtn id={pen.id} tag={pen.tag} name={pen.name} unit={pen.unit} value={pen.value} group={pen.group} onOpen={() => njOpenTankTrends(tank)} />
            : <TrendBtn id={tag} tag={tag} name={label + " · Tank " + tank.n} unit={unit} value={String(value)} group={"Fish Tank " + tank.n} />; })()}
        <span className="pv" style={accent ? { color: accent } : null}>{value}{unit ? " " + unit : ""}</span>
      </span>
    </div>
  );
}

/* ── Parameters mode: Control / Fish / Feeding tabs ── */
function FtdControl({ tank }) {
  const [active, setActive] = React.useState(tank.active);
  const oxRows = [
    { h: "Oxygen dosing" },
    { l: "O₂ setpoint", v: tank.o2sp, unit: "%", edit: true, min: 80, max: 110, step: 0.5, tag: tank.tag + "-QT1", trend: true },
    { h: "Emergency oxygenation" },
    { l: "Emergency O₂ opening limit", v: tank.emgLimit, unit: "%", edit: true, min: 70, max: 100, step: 1, tag: tank.tag },
    { l: "Hysteresis before close", v: tank.hyst, unit: "%", edit: true, min: 0, max: 10, step: 0.1, tag: tank.tag },
    { l: "Open today", v: tank.openToday.toFixed(2), unit: "%" },
    { l: "Open yesterday", v: tank.openYest.toFixed(2), unit: "%" },
  ];
  return (
    <React.Fragment>
      <div className="param-group-h"><Icon name="power" size={14} /> Tank status</div>
      <DockToggleRow label="Fish tank" on={active} onLabel="Active" offLabel="Deactivated" tank={tank} gate={["NJORD", "Control Equipment", (active ? "deactivate" : "activate") + " Tank " + tank.n]}
        onConfirm={(v) => { setActive(v); njToast("Tank " + tank.n + (v ? " activated" : " deactivated"), "Maneuver history", () => window.__njNavigate && window.__njNavigate("maneuver")); }} />
      {/* the tank's live measurements, each trendable from here like in the equipment popup */}
      <div className="param-group-h"><Icon name="activity" size={14} /> Measured values</div>
      {/* deactivated: "—" for every live reading, as on the tank card and the vitals strip */}
      <FtdMeasRow label="O₂ saturation" value={tank.active ? tank.o2.toFixed(1) : "—"} unit={tank.active ? "%" : ""} tag={tank.tag + "-QT1"} tank={tank} accent={tank.active && window.o2Color ? o2Color(tank.o2, tank) : undefined} />
      <FtdMeasRow label="Water level" value={tank.active ? tank.level : "—"} unit={tank.active ? "cm" : ""} tag={tank.tag + "-LT1"} tank={tank} />
      <FtdMeasRow label="Control valve opening" value={tank.active ? tank.ctrl : "—"} unit={tank.active ? "%" : ""} tag={tank.tag + "-CV1"} tank={tank} />
      <ParamList rows={oxRows} tag={tank.tag} key={"ox" + tank.n} />
    </React.Fragment>
  );
}
function FtdFish({ tank }) {
  const dataRows = [
    { h: "Fish data" },
    // Biomass, average weight and population each share ONE pen with the same figure on the tank
    // card (njTankFishPen in tank.jsx), so the toggle reads "on" in both places.
    { l: "Biomass", v: tank.biomass, unit: "kg", tag: tank.tag, trend: true, ...njTankFishPen(tank, "bio") },
    { l: "Density", v: tank.density.toFixed(2), unit: "kg/m³", tag: tank.tag, trend: true },
    // shown grouped ("148 778"); ParamRow strips the group spaces, so the pen trends 148778
    { l: "Population", v: tank.population.toLocaleString("nb-NO"), unit: "", tag: tank.tag, trend: true, ...njTankFishPen(tank, "pop") },
    { l: "Volume", v: tank.volume, unit: "m³" },
    { l: "Average weight", v: tank.avgWt, unit: "g", edit: true, min: 0, max: 8000, step: 0.1, tag: tank.tag, trend: true, ...njTankFishPen(tank, "aw") },
  ];
  // Dead fish is NOT typed here: it is today's total of the tank's mortality registrations, so the
  // counter and the register can never disagree. Counting happens through "Register mortality".
  const mort = window.dfTankMortality ? dfTankMortality(useDfSaved(), tank) : { recs: [], today: 0 };
  const moveRows = [
    { h: "Fish movement · today" },
    { l: "Dead fish", v: mort.today.toLocaleString("nb-NO"), unit: "" },
    { l: "Fish extracted", v: 0, unit: "", edit: true, min: 0, max: 100000, step: 1, tag: tank.tag },
    { l: "Fish inserted", v: 0, unit: "", edit: true, min: 0, max: 100000, step: 1, tag: tank.tag },
  ];
  const resetTank = () => njGate("Fish Biology", "Manage Batches", "reset Tank " + tank.n) && openDialog(<ConfirmDialog
    title={"Reset Tank " + tank.n + "?"}
    message="Clears the fish register for this tank (population, biomass and movement counters set to zero). Use when re-stocking."
    detail={tank.tag} confirmLabel="Reset tank" tone="danger"
    onConfirm={() => njToast("Tank " + tank.n + " register reset", "Maneuver history", () => window.__njNavigate && window.__njNavigate("maneuver"))} />);
  return (
    <React.Fragment>
      <ParamList rows={dataRows} tag={tank.tag} key={"fd" + tank.n} />
      <ParamList rows={moveRows} tag={tank.tag} key={"fm" + tank.n} />
      <FtdRecentMortality tank={tank} recs={mort.recs} />
      <div className="ftd-actions">
        <button className="btn btn-secondary btn-sm" onClick={() => window.njOpenDeadfishRegistration && window.njOpenDeadfishRegistration(tank)} {...njGateAttrs("Fish Biology", "Register Mortality", "register mortality")}><Icon name="clipboard-list" size={14} /> Register mortality</button>
        <button className="btn btn-secondary btn-sm" onClick={resetTank} {...njGateAttrs("Fish Biology", "Manage Batches", "reset Tank " + tank.n)}><Icon name="rotate-ccw" size={14} /> Reset tank</button>
        <NjInfoTip className="ftd-tip" text="Register counts as they occur; totals roll into the daily maneuver log." />
      </div>
    </React.Fragment>
  );
}
/* ── the tank's latest mortality registrations (the register in Fish Biology → Mortality) ── */
function FtdRecentMortality({ tank, recs }) {
  const rows = recs.slice(0, 3);
  return (
    <React.Fragment>
      <div className="param-group-h ftd-mort-h">
        <span>Recent mortality</span>
        {window.njOpenMortality && <button className="linkbtn ftd-mort-open" onClick={njOpenMortality}>Open Mortality <Icon name="chevron-right" size={12} /></button>}
      </div>
      {rows.length === 0 && <div className="param-row ftd-mort-empty">No mortality registered on Tank {tank.n}</div>}
      {rows.map((r) => {
        const causes = r.lines.map((l) => l.sub || l.cause).join(", ");
        return (
          <div className="param-row ftd-mort-row" key={r.id} title={"Batch " + r.batch + " · " + r.lines.map((l) => dfCauseLabel(l) + " " + l.n).join(", ")}>
            <span className="ftd-mort-main">
              <span className="ftd-mort-cause">{causes}</span>
              <span className="ftd-mort-meta"><span className="data">{r.t}</span>{r.by ? " · " + r.by : ""}
                {(r.history || []).length > 0 && window.dfOpenHistory && <React.Fragment> · <button className="linkbtn ftd-mort-ed" onClick={() => dfOpenHistory(r.id)} title="Show what changed, who changed it and why">edited</button></React.Fragment>}</span>
            </span>
            <span className="pv data">{dfSum(r.lines).toLocaleString("nb-NO")}</span>
          </div>
        );
      })}
    </React.Fragment>
  );
}
function FtdFeeding({ tank }) {
  const [paused, setPaused] = React.useState(tank.paused);
  const [boost, setBoost] = React.useState(1);
  const rows = [
    { l: "Activity factor", v: tank.activity, unit: "%", edit: true, min: 0, max: 100, step: 1, tag: tank.tag },
    { l: "Today's target", v: tank.feedTarget, unit: "kg/d" },
  ];
  // feed data — the legacy panel's cycle / day / yesterday split, automatic vs hand feed
  const f = (x) => x.toFixed(1);
  const feedRows = [
    { h: "Feed data" },
    { l: "Feed current cycle", v: f(tank.feedTarget * 0.33), unit: "kg", tag: tank.tag, trend: true },
    { l: "Hand feed current cycle", v: f(tank.feedTarget * 0.02), unit: "kg" },
    { l: "Feed current day", v: f(tank.feedTarget * 0.37), unit: "kg", tag: tank.tag, trend: true },
    { l: "Hand feed current day", v: f(tank.feedTarget * 0.02), unit: "kg" },
    { l: "Feed yesterday", v: f(tank.feedTarget * 0.89), unit: "kg" },
    { l: "Hand feed yesterday", v: "0.0", unit: "kg" },
  ];
  const maneuver = (msg) => njToast(msg, "Maneuver history", () => window.__njNavigate && window.__njNavigate("maneuver"));
  const startBoost = () => njGate("Fish Feeding", "Adjust Feed Rate", "boost feed") && openDialog(<ConfirmDialog
    title={"Start a feed boost on Tank " + tank.n + "?"} icon="utensils"
    message={"The feed screw runs " + (boost === 1 ? "one extra minute" : boost + " extra minutes") + " of feed now, on top of the plan."}
    detail={tank.tag + " · logged to Maneuver history."}
    confirmLabel="Start boost"
    onConfirm={() => maneuver("Feed boost started · Tank " + tank.n + " · " + boost + " min")} />);
  const handFeed = () => window.ffRegisterHand ? window.ffRegisterHand(tank.n, tank.tag) : njEditParam({
    tag: tank.tag, label: "Hand feed · Tank " + tank.n, value: 0, unit: "kg", min: 0, max: 50, step: 0.1,
    group: "Feeding",
    onApply: (v) => maneuver("Hand feed registered · Tank " + tank.n + " · " + v + " kg"),
  });
  return (
    <React.Fragment>
      <div className="param-group-h"><Icon name="utensils" size={14} /> Feeding</div>
      <DockToggleRow label="Feeding" on={!paused} onLabel="Feeding" offLabel="Paused" tank={tank} gate={["Fish Feeding", "Pause / Resume Feeding", (paused ? "resume" : "pause") + " feeding"]}
        onConfirm={(v) => { setPaused(!v); njToast("Feeding " + (v ? "resumed" : "paused") + " · Tank " + tank.n); }} />
      <ParamList rows={rows} tag={tank.tag} key={"fe" + tank.n} />
      <div className="param-row">
        <span className="pl">Feed screw 1</span>
        <span className="param-row-r"><span className={"tstat-chip " + (tank.screw === "Running" ? "on" : "idle")}><span className={"st-mark" + (tank.screw === "Running" ? " on" : "")} aria-hidden="true" /> {tank.screw}</span></span>
      </div>
      <div className="param-row">
        <span className="pl">Boost feed</span>
        <span className="param-row-r ftd-boost">
          <span className="select ftd-boostsel">
            <select value={boost} onChange={(e) => setBoost(Number(e.target.value))} aria-label="Boost feed duration">
              {[1, 2, 5, 10, 15].map((n) => <option key={n} value={n}>{n} min</option>)}
            </select>
          </span>
          <button className="btn btn-secondary btn-sm" onClick={startBoost} disabled={paused} title={paused ? "Feeding is paused on Tank " + tank.n + ": resume it first" : undefined} {...njGateAttrs("Fish Feeding", "Adjust Feed Rate", "boost feed", paused)}><Icon name="zap" size={14} /> Start</button>
        </span>
      </div>
      <div className="param-row">
        <span className="pl">Hand feed</span>
        <span className="param-row-r"><button className="btn btn-secondary btn-sm" onClick={handFeed}><Icon name="plus" size={14} /> Register</button></span>
      </div>
      <ParamList rows={feedRows} tag={tank.tag} key={"fdt" + tank.n} />
      <div className="ftd-actions">
        <button className="btn btn-secondary btn-sm" onClick={() => window.__njNavigate && window.__njNavigate("feeding")}><Icon name="utensils" size={14} /> Open fish feeding</button>
      </div>
    </React.Fragment>
  );
}

/* ── dock shell ── */
const FTD_PARAM_TABS = ["Control", "Fish", "Feeding"];
const FTD_MODES = [
  { id: "params", icon: "sliders-horizontal", title: "Parameters", tabs: FTD_PARAM_TABS },
  { id: "limits", icon: "alarm-clock", title: "Alarm limits", tabs: null },
  { id: "trends", icon: "line-chart", title: "Trends", tabs: null },
];
function FishTankDock({ tank, tanks, onSwitch }) {
  const [mode, setMode] = React.useState("params");
  const [tabByMode, setTabByMode] = React.useState({ params: "Control" });
  const m = FTD_MODES.find((x) => x.id === mode);
  const tab = tabByMode[mode] || (m.tabs && m.tabs[0]);
  const setTab = (t) => setTabByMode((p) => Object.assign({}, p, { [mode]: t }));

  const limitBlocks = [
    { name: "O₂ in tank", tag: tank.tag + "-QT1", meas: tank.o2.toFixed(1), u: "%", hi: 120, lo: 77, lolo: 73, step: 0.5 },
    { name: "Water level", tag: tank.tag + "-LT1", meas: String(tank.level), u: "cm", hi: 215, lo: 185, lolo: 150 },
  ];
  const trendCharts = [
    { title: "Oxygen", min: 70, max: 130, series: [{ name: "O₂ tank " + tank.n, unit: "%", base: tank.o2, amp: 4, seed: tank.n + 0.5 }] },
    { title: "Level", min: 150, max: 250, series: [{ name: "Level tank " + tank.n, unit: "cm", base: tank.level, amp: 6, seed: tank.n + 1.2 }] },
  ];

  return (
    <div className="card dock">
      <div className="dock-rail">
        {FTD_MODES.map((x) => (
          <button key={x.id} className={"dock-rail-btn" + (x.id === mode ? " active" : "")} title={x.title} aria-label={x.title} aria-pressed={x.id === mode} onClick={() => setMode(x.id)}>
            <Icon name={x.icon} size={20} />
          </button>
        ))}
      </div>
      <div className="dock-main">
        <div className="card-head dock-head ftd-head">
          <div className="card-head-l"><Icon name={m.icon} size={16} color="var(--slate-600)" /><span className="card-title">{m.title}</span></div>
          <div className="ftd-tanksw">
            {tanks.map((t) => (
              <button key={t.n} className={"ftd-tank" + (t.n === tank.n ? " active" : "")} title={"Tank " + t.n} aria-label={"Tank " + t.n} aria-pressed={t.n === tank.n} onClick={() => onSwitch(t.n)}>{t.n}</button>
            ))}
          </div>
        </div>

        {m.tabs && (
          <div className="dock-tabs">
            <NjTabs fill className="dock-tabstrip" label={m.title + " sections"} items={m.tabs} value={tab} onChange={setTab} panelId="nj-ftd-panel" />
          </div>
        )}

        <div className="dock-body" {...(m.tabs ? njTabPanelProps("nj-ftd-panel", m.tabs, tab) : null)}>
          {mode === "params" && tab === "Control" && <FtdControl tank={tank} key={"c" + tank.n} />}
          {mode === "params" && tab === "Fish" && <FtdFish tank={tank} key={"f" + tank.n} />}
          {mode === "params" && tab === "Feeding" && <FtdFeeding tank={tank} key={"fe" + tank.n} />}
          {mode === "limits" && (
            <div className="lim-list">
              <div className="param-group-h"><Icon name="alarm-clock" size={14} /> Tank {tank.n} limits</div>
              {limitBlocks.map((b, i) => <LimitBlock key={tank.n + "-" + i} b={b} />)}
            </div>
          )}
          {mode === "trends" && (
            <div className="dock-trends">
              {trendCharts.map((c, i) => <DockTrendChart key={tank.n + "-" + i} chart={c} />)}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

Object.assign(window, { FishTankDock });
