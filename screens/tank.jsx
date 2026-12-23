// tank.jsx — Fish Tank screen: one consolidated data card per tank.
// Primary readouts (O₂, level, valve, feeding, key fish figures) live on the card.
// Secondary/editable detail (oxygen dosing, emergency O₂, fish data + movement,
// feeding parameters, alarm limits, trends) lives in a per-tank Parameters drawer
// (window.FishTankDock) — mirroring the process-screen dock (RasDock).
// Clicking the O₂ or Level value opens the standard equipment popup (openEquipment),
// exactly like a process sensor. Every editable value routes through njEditParam.

// O₂ status is derived from the tank's CONFIGURED limits — the O₂ dosing setpoint and the
// emergency-O₂ opening limit, both editable parameters in the tank dock. There is no
// "welfare band" in the system, so none is implied here.
function o2Limits(t) {
  const d = (window.TANK_PANELS || [])[0] || { o2sp: 90, emgLimit: 82, hyst: 2.5 };
  return { sp: (t && t.o2sp) || d.o2sp, emg: (t && t.emgLimit) || d.emgLimit, hyst: (t && t.hyst) || d.hyst || 0 };
}
// Colour comes ONLY from a standing alarm on the tank's O₂ tag (same rule as the mimics and the
// level gauges). It used to be computed from the limits here, so Tank 2 showed a red O₂ with no
// alarm in the list. The limits still drive the gauge band and the setpoint tick.
// Below the emergency O₂ limit is abnormal even without an O₂ alarm: it then takes the High colour.
// A standing alarm on the O₂ tag sets its own priority. A deactivated tank reads nothing.
function o2Status(o2, t) {
  if (t && t.active === false) return "ok";
  const al = t && t.tag && window.njTagLevel ? njTagLevel(t.tag + "-QT1") : "ok";
  if (al !== "ok") return al;
  const emg = o2Limits(t).emg;
  return o2 != null && emg && o2 < emg ? "high" : "ok";
}
function o2Color(o2, t) {
  const st = o2Status(o2, t);
  return st === "critical" ? "var(--critical-text)" : st === "high" ? "var(--warning-text)" : undefined;   // normal is not green
}

// ── sensor equipment specs (opened from the card's O₂ / Level readouts) ──
function tankO2Equip(t) {
  const st = o2Status(t.o2, t);
  return {
    tag: t.tag + "-QT1", name: "O₂ in Tank " + t.n, kind: "sensor", status: st,
    noMode: true, canStartStop: false, runLabel: "Measuring",
    primary: { l: "O₂ saturation", v: t.o2.toFixed(1), u: "%" },
    readouts: [
      { l: "O₂ saturation", v: t.o2.toFixed(1), u: "%", accent: o2Color(t.o2, t), tag: t.tag + "-QT1" },
      { l: "Dosing setpoint", v: t.o2sp.toFixed(1), u: "%" },
      { l: "Emergency O₂ open today", v: t.openToday.toFixed(2), u: "%" },
    ],
    trend: { label: "O₂ saturation", base: t.o2, amp: 4, seed: t.n + 0.5, unit: "%", color: "var(--chart-1)", hi: 120, lo: 77 },
    limits: [{ l: "O₂ saturation · QT1", v: t.o2.toFixed(1), u: "%", hi: 120, lo: 77, step: 0.5 }],
  };
}
function tankLevelEquip(t) {
  return {
    tag: t.tag + "-LT1", name: "Level in Tank " + t.n, kind: "sensor", status: "ok",
    noMode: true, canStartStop: false, runLabel: "Measuring",
    primary: { l: "Water level", v: String(t.level), u: "cm" },
    readouts: [{ l: "Water level", v: String(t.level), u: "cm", tag: t.tag + "-LT1" }],
    trend: { label: "Water level", base: t.level, amp: 6, seed: t.n + 1.2, unit: "cm", hi: 215, lo: 185 },
    limits: [{ l: "Water level · LT1", v: String(t.level), u: "cm", hi: 215, lo: 185, step: 1 }],
  };
}

// ── a tank's own trend pens: the tank in the name ("Tank 2 O₂ SAT"), same id and name from the
//    card, the Parameters drawer and the toolbar, so it is one pen everywhere ──
const TANK_TREND = { QT1: { l: "O₂ SAT", u: "%" }, LT1: { l: "level", u: "cm" }, CV1: { l: "control valve", u: "%" } };
function njTankTrendPen(t, k) {
  const d = TANK_TREND[k], v = k === "QT1" ? t.o2 : k === "LT1" ? t.level : t.ctrl;
  return { id: t.tag + "-" + k, tag: t.tag + "-" + k, name: "Tank " + t.n + " " + d.l, unit: d.u, value: String(v), group: "Fish Tank " + t.n };
}
// Trends opened from a tank: that tank's O₂ and level, each unit on its own axis, the rest of the
// working set hidden (one Undo brings it back)
function njOpenTankTrends(t) {
  if (!t || !window.trendStore) { if (window.openTrendWindow) openTrendWindow(); return; }
  trendStore.showSet(["QT1", "LT1"].map((k) => resolveTrendPen(njTankTrendPen(t, k).id, njTankTrendPen(t, k))), "Tank " + t.n + " signals");
  if (window.openTrendWindow) openTrendWindow();
}

// ── a clickable hero readout that opens the equipment popup (+ send-to-trends icon) ──
function ReadoutBtn({ label, value, unit, accent, tag, name, spec, pen, onTrends }) {
  return (
    // two SIBLING controls, never one inside the other: the value opens the equipment popup, the
    // trend button sends to Trends. (Enter on the nested trend button used to open the popup.)
    <div className="ro ro-hero ro-click">
      <button type="button" className="ro-openbtn" onClick={() => openEquipment(spec)} title={"Open " + name} aria-label={label + " " + value + (value === "—" ? "" : " " + unit) + ", open " + name}>
        <span className="ro-lbl">{label}</span>{" "}
        <span className="data ro-val" style={accent ? { color: accent } : null}>{value}{value === "—" ? null : <React.Fragment> <span className="u">{unit}</span></React.Fragment>}</span>
        <Icon name="maximize-2" size={14} color="var(--slate-300)" className="ro-open" />
      </button>
      <span className="ro-trendwrap">
        {pen ? <TrendBtn id={pen.id} tag={pen.tag} name={pen.name} unit={pen.unit} value={pen.value} group={pen.group} onOpen={onTrends} />
          : <TrendBtn id={tag} tag={tag} name={label} unit={unit} value={value} group={"Fish Tank " + name} />}
      </span>
    </div>
  );
}

// mass formatter — tonnes at scale, kg below 1 t (keeps small smolt readable)
function fmtMass(kg) {
  if (kg >= 1000) return (kg / 1000).toFixed(kg >= 10000 ? 0 : 1) + " t";
  return Math.round(kg) + " kg";
}

// ── capacity used: biomass against the tank's total capacity ──
function TankCapacity({ t }) {
  const max = t.maxBiomass || 0;
  const pct = max > 0 ? (t.biomass / max) * 100 : 0;
  const over = pct > 100;
  return (
    <div className="tank-cap">
      <div className="tank-cap-head">
        <span className="tstat-l">Used capacity</span>
        <span className="data tank-cap-pct" style={over ? { color: "var(--warning-text)" } : null}>{pct.toFixed(0)}<span className="u"> %</span></span>
      </div>
      <div className="tank-cap-bar">
        <span className={"tank-cap-fill" + (over ? " over" : "")} style={{ width: Math.min(100, pct) + "%" }} />
      </div>
      <div className="tank-cap-sub">{fmtMass(t.biomass)} of {fmtMass(max)} total capacity</div>
      {over && (
        <div className="tank-cap-note"><Icon name="info" size={12} /> Over total capacity: may add O₂ &amp; MBBR load.</div>
      )}
    </div>
  );
}

// ── one small labelled stat (control valve / emergency O₂ / feeding) ──
function TankStat({ label, children }) {
  return (
    <div className="tstat">
      <span className="tstat-l">{label}</span>
      <span className="tstat-v">{children}</span>
    </div>
  );
}

// Standing alarms on the tank's OWN equipment (feed screw, valves…): tags under the tank's prefix.
// O₂ and level are left out: their readouts above already carry the alarm colour.
function njTankEqAlarms(t) {
  if (!window.alarmHub || !t.tag) return [];
  const pre = t.tag + "-", skip = [t.tag + "-QT1", t.tag + "-LT1"];
  const rank = { critical: 4, high: 3, medium: 2, low: 1 };
  // every standing alarm, worst first: the card shows the alarm TEXT, so a fault and a missing
  // calibration on the same feed screw are two lines, not one
  return alarmHub.rows.filter((a) => a.tag && a.tag.startsWith(pre) && !skip.includes(a.tag) && window.isActiveAlarm(a))
    .sort((x, y) => (rank[y.level] || 0) - (rank[x.level] || 0));
}

// The tank's fish figures are trendable from the card AND from the Parameters drawer's Fish tab.
// Both send the same pen id and name, so it is one pen and the toggle reads "on" in both places.
// The id is the drawer row's own (tag + label), so pens sent before this keep working.
const TANK_FISH_PENS = { bio: "Biomass", aw: "Average weight", pop: "Population" };
function njTankFishPen(t, k) {
  const l = TANK_FISH_PENS[k];
  return { trendId: t.tag + "-" + l, trendName: l + " · Tank " + t.n, trendGroup: "Fish Tank " + t.n };
}
// one fish figure on the card: label + trend toggle on top, the value below
function TankFish({ t, k, label, value, unit, disp }) {
  const pen = njTankFishPen(t, k);
  return (
    <div className="tfish">
      <span className="tfish-h">
        <span className="tfish-l">{label}</span>
        <TrendBtn id={pen.trendId} tag={t.tag} name={pen.trendName} unit={unit} value={String(value)} group={pen.trendGroup} />
      </span>
      <span className="data tfish-v">{disp}{unit ? <span className="u"> {unit}</span> : null}</span>
    </div>
  );
}

// rowHasAlarms: whether ANY card in the same row has equipment alarms (see TankAlarmFoot)
function TankPanel({ t, onParams, rowHasAlarms = true }) {
  if (window.useMimicAlarms) useMimicAlarms();
  const o2col = o2Color(t.o2, t);
  const eqAl = njTankEqAlarms(t);
  // a standing feed-screw FAULT pauses feeding for the tank (the alarm text says so), so the
  // card must not say "On" next to it
  const feedFault = eqAl.find((a) => /-TB\d+$/.test(a.tag) && /fault|trip/i.test(a.alarm));
  // deactivated: no live readings anywhere on the card ("—"), same as the Tank vitals strip
  const on = t.active !== false;
  // feeding follows the feeding register, including a pause set on Fish feeding
  if (window.useFeed) window.useFeed();
  const feeding = on && !(window.feedGet ? window.feedGet(t.n, "paused", t.paused) : t.paused);
  return (
    <div className="card tank-panel" id={"tank-panel-" + t.n} tabIndex={-1} role="group" aria-label={"Tank " + t.n}>
      <div className="tank-head">
        <div className="tank-id">
          <span className="tank-title">Tank {t.n}</span>
          <span className="tag tank-tag">{t.tag}</span>
        </div>
        <span className={"tank-state " + (t.active ? "on" : "off")}>
          <span className={"st-mark" + (t.active ? " on" : "")} aria-hidden="true" /> {t.active ? "Active" : "Deactivated"}
        </span>
      </div>

      {/* Density is primary: operators read it against the licence limit, and it used to mean
          dividing biomass by volume in their heads. Calculated, not a sensor, so it is not a button. */}
      <div className="tank-readouts three">
        <ReadoutBtn label="O₂ SAT" value={on ? t.o2.toFixed(1) : "—"} unit="%" accent={on ? o2col : undefined} name={"O₂ in Tank " + t.n} tag={t.tag + "-QT1"} spec={tankO2Equip(t)} pen={njTankTrendPen(t, "QT1")} onTrends={() => njOpenTankTrends(t)} />
        <ReadoutBtn label="LEVEL" value={on ? String(t.level) : "—"} unit="cm" name={"Level in Tank " + t.n} tag={t.tag + "-LT1"} spec={tankLevelEquip(t)} pen={njTankTrendPen(t, "LT1")} onTrends={() => njOpenTankTrends(t)} />
        <div className="ro ro-hero" title={"Biomass " + t.biomass + " kg in " + t.volume + " m³"}>
          <span className="ro-lbl">Density</span>
          <span className="data ro-val">{on && t.density ? <React.Fragment>{t.density.toFixed(1)} <span className="u">kg/m³</span></React.Fragment> : "—"}</span>
        </div>
      </div>

      <div className="tank-stats">
        <TankStat label="Control valve">
          <span className="data tstat-num">{on ? t.ctrl : "—"}{on ? <span className="u"> %</span> : null}</span>
          <span className="tstat-bar"><span className="tstat-fill" style={{ width: (on ? t.ctrl : 0) + "%" }} /></span>
        </TankStat>
        <TankStat label="Emergency O₂">
          {/* neutral: the valve state is a fact, not an alarm (the O₂ value and its alarm carry the urgency) */}
          {on ? <span className="tstat-chip idle"><span className={"st-mark" + (t.emgO2 ? " on" : "")} aria-hidden="true" /> {t.emgO2 ? "Open" : "Closed"}</span>
            : <span className="data tstat-num">—</span>}
        </TankStat>
        <TankStat label="Feeding">
          {!on ? <span className="data tstat-num">—</span> : feedFault
            ? <span className="tstat-chip idle" title={feedFault.alarm + " · " + feedFault.tag}><span className="st-mark" aria-hidden="true" /> Paused</span>
            : <span className={"tstat-chip " + (feeding ? "on" : "idle")}><span className={"st-mark" + (feeding ? " on" : "")} aria-hidden="true" /> {feeding ? "On" : "Paused"}</span>}
        </TankStat>
      </div>

      <div className="tank-fish">
        <TankFish t={t} k="bio" label="Biomass" value={t.biomass} unit="kg" disp={t.biomass} />
        <TankFish t={t} k="aw" label="Avg weight" value={t.avgWt} unit="g" disp={t.avgWt.toFixed(1)} />
        <TankFish t={t} k="pop" label="Population" value={t.population} unit="" disp={t.population.toLocaleString("nb-NO")} />
      </div>

      <TankCapacity t={t} />

      <button className="btn btn-secondary tank-params-btn" onClick={() => onParams(t.n)}>
        <Icon name="sliders-horizontal" size={16} /> Parameters
      </button>

      <TankAlarmFoot alarms={eqAl} placeholder={rowHasAlarms} />
    </div>
  );
}

// Equipment alarms sit in a one-line FOOTER that every card has, alarms or not. A list in the
// middle of the card pushed the fish figures and the capacity bar down on the tanks that had
// alarms, so the same value sat at a different height on each card in the row. The footer shows
// the worst alarm (priority shape + text + tag) and "+N" for the rest; the full list is in the
// +N tooltip and one tap away in the alarm list, where all of them are highlighted.
// With no alarm the footer is EMPTY: "No equipment alarms" on every healthy card was noise. It
// keeps its height, so the cards in the row still line up, but only while some card in the row
// HAS a footer to line up with: when no tank has an alarm the empty band is just a gap at the
// bottom of every card, so the row passes placeholder={false} and there is no footer at all.
function TankAlarmFoot({ alarms, placeholder = true }) {
  if (!alarms.length) return placeholder ? <div className="tank-alfoot none" aria-hidden="true" /> : null;
  const a = alarms[0], more = alarms.length - 1;
  return (
    <div className={"tank-alfoot " + a.level}>
      <button type="button" className="tank-alfoot-top" onClick={() => njGoAlarm(a)} title={njAlarmTitle(a) + " · open in the alarm list"}>
        <NjPrioMark level={a.level} size={16} />
        <span className="tank-alarm-t">{a.alarm}</span>
        <span className="tag">{a.tag}</span>
      </button>
      {more > 0 && (
        <button type="button" className="tank-alfoot-more" onClick={() => njGoAlarmRows(alarms)}
          title={alarms.map((x) => x.level.toUpperCase() + " · " + x.alarm + " · " + x.tag).join("\n") + "\n\nOpen all " + alarms.length + " in the alarm list"}
          aria-label={more + " more equipment alarm" + (more === 1 ? "" : "s") + ": open all " + alarms.length + " in the alarm list"}>
          +{more}
        </button>
      )}
    </div>
  );
}

// ONE record per DPT1 tank. The fish figures (biomass, population, average weight) and the
// feeding / deactivated state come from the feeding register (FF_TANKS, screens/feeding.jsx, which
// loads first), so Fish tank, Fish feeding, Tank vitals and the Dashboard show the same 8 tanks with
// the same figures. This table holds only what the tank's instruments read. Density = biomass / volume.
const TANK_VOLUME = 54;   // m³, every DPT1 tank
const TANK_LIVE = [
  { n: 1, ctrl: 26, o2: 89.6, level: 199, emgO2: false, maxBiomass: 900, openToday: 0.0, openYest: 0.04 },
  { n: 2, ctrl: 47, o2: 80.7, level: 204, emgO2: true, maxBiomass: 700, openToday: 0.62, openYest: 0.18 },
  { n: 3, ctrl: 42, o2: 82.9, level: 207, emgO2: false, maxBiomass: 900, openToday: 0.11, openYest: 0.05 },
  { n: 4, ctrl: 0, o2: 88.3, level: 204, emgO2: false, maxBiomass: 900, openToday: 0.0, openYest: 0.0 },
  { n: 5, ctrl: 38, o2: 83.1, level: 201, emgO2: false, maxBiomass: 900, openToday: 0.08, openYest: 0.02 },
  { n: 6, ctrl: 22, o2: 90.2, level: 198, emgO2: false, maxBiomass: 900, openToday: 0.0, openYest: 0.0 },
  { n: 7, ctrl: 29, o2: 87.4, level: 203, emgO2: false, maxBiomass: 900, openToday: 0.0, openYest: 0.01 },
  { n: 8, ctrl: 35, o2: 86.6, level: 200, emgO2: false, maxBiomass: 900, openToday: 0.03, openYest: 0.0 },
];
const TANK_PANELS = TANK_LIVE.map((L) => {
  const f = (window.FF_TANKS || []).find((x) => x.n === L.n) || {};
  const active = f.active !== false, paused = !!f.paused || !active, biomass = f.bio || 0;
  return {
    n: L.n, tag: "DPT1-FTA" + L.n, ctrl: L.ctrl, o2: L.o2, level: L.level, emgO2: L.emgO2, active, paused,
    feeding: !paused, biomass, population: f.pop || 0, avgWt: f.aw || 0, volume: TANK_VOLUME,
    density: biomass / TANK_VOLUME, maxBiomass: L.maxBiomass, o2sp: 90, emgLimit: 82, hyst: 2.5,
    openToday: L.openToday, openYest: L.openYest, feedTarget: f.target || 0, activity: active ? f.af || 0 : 0,
    screw: paused ? "Stopped" : "Running",
  };
});
njBlank(TANK_PANELS); // empty-site demo (lib/empty-site.js)

function PumpStat({ tag, label, value, unit, glyph, alarm }) {
  return (
    <div className="pump-stat">
      <span className={"pump-glyph" + (alarm ? " alarm" : "")}><Icon name={glyph} size={24} /></span>
      <div className="pump-meta">
        <span className="tag">{tag}</span>
        <span className="caption">{label}</span>
        <span className="data pump-big">{value} <span className="u">{unit}</span></span>
      </div>
    </div>
  );
}

function TankScreen() {
  // re-render with the alarm list: whether the row needs footer placeholders depends on it
  if (window.useMimicAlarms) useMimicAlarms();
  const [dockTank, setDockTank] = React.useState(null);
  const rowHasAlarms = TANK_PANELS.some((t) => njTankEqAlarms(t).length > 0);
  const tank = TANK_PANELS.find((t) => t.n === dockTank);
  const Dock = window.FishTankDock;
  // arriving from a Dashboard tile that names a tank: bring that tank's card into view and focus it
  React.useEffect(() => {
    const n = window.__njFocusTank; window.__njFocusTank = null;
    if (!n) return;
    const id = setTimeout(() => { const el = document.getElementById("tank-panel-" + n); if (el) { el.scrollIntoView({ block: "center" }); el.focus({ preventScroll: true }); } }, 60);
    return () => clearTimeout(id);
  }, []);
  React.useEffect(() => {
    if (dockTank == null) return;
    const onKey = (e) => { if (e.key === "Escape") setDockTank(null); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [dockTank]);
  return (
    <AppShell active="navigation" title="Fish Tank" statusLevel="critical">
      <div className="pagehead">
        <div className="pagehead-row">
          <div>
            <p className="pagehead-sub">RAS-A · {TANK_PANELS.length} tanks</p>
          </div>
          <div className="pagehead-right"><DeptTabs active="Fish Tank" /></div>
        </div>
      </div>
      <div className="tank-toolbar">
        {/* with a tank's Parameters drawer open, Trends opens on that tank's signals */}
        <button className="btn btn-secondary" onClick={() => tank ? njOpenTankTrends(tank) : window.openTrendWindow && window.openTrendWindow()}><Icon name="line-chart" size={16} /> {tank ? "Tank " + tank.n + " trends" : "Trends"}</button>
      </div>

      <div className="tank-stack">
        <div className="card">
          <div className="card-head">
            <div className="card-head-l"><Icon name="gauge" size={16} color="var(--slate-600)" /><span className="card-title">Tank vitals</span>
              <span className="caption">All tanks on one scale · O₂ saturation, water level, pump sump</span></div>
          </div>
          <div className="card-body tv-body">
            {/* scoped to the same source as the cards below (TANK_PANELS = DPT1) so the rail and
                the cards can never disagree; the dashboard card is the one that re-scopes. */}
            {window.TankVitalsRail ? <TankVitalsRail buildingId="b1" deptId="b1-d1" onOpen={(t) => setDockTank(t.n)} /> : null}
          </div>
        </div>
        <div className="tank-row">
          {TANK_PANELS.map((t) => <TankPanel key={t.n} t={t} onParams={setDockTank} rowHasAlarms={rowHasAlarms} />)}
        </div>

        <div className="card pump-card">
          <div className="pump-head">
            <span className="eyebrow">Pump Sump · Fish Tank</span>
            <span className="tag" style={{ color: "var(--slate-400)" }}>DPT1-SMP0</span>
          </div>
          <div className="pump-strip">
            <PumpStat tag="DPT1-SMP0-LT1" label="Level in pump sump" value="193" unit="cm" glyph="waves" />
            <div className="pump-vdiv" />
            <PumpStat tag="DPT1-FTA0-PU1" label="Drain pump: stopped" value="0" unit="Hz" glyph="fan" alarm />
            <div className="pump-vdiv" />
            <PumpStat tag="DPT1-FTA0-FT1" label="Drain flow" value="0" unit="L/s" glyph="activity" />
            <div className="pump-vdiv" />
            <PumpStat tag="DPT1-FTA0-PT1" label="Sump pressure" value="0.4" unit="bar" glyph="gauge" />
          </div>
        </div>
      </div>

      {/* per-tank parameter drawer: same dock pattern as process screens */}
      <ParamDrawer open={dockTank != null} onClose={() => setDockTank(null)}>
        {tank && Dock && <Dock tank={tank} tanks={TANK_PANELS} onSwitch={setDockTank} />}
      </ParamDrawer>
    </AppShell>
  );
}

window.TankScreen = TankScreen;
Object.assign(window, { njTankTrendPen, njOpenTankTrends, o2Status, o2Color, o2Limits, tankO2Equip, tankLevelEquip, TANK_PANELS, fmtMass, njTankFishPen });
