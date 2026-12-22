// overview.jsx — DPT2 department-combined process Overview (Building 3 → DPT2 → Overview).
// Rebuilt in the RAS process-mimic language (faithful P&ID): the `.rasm` svg + `.rasm-pipe`
// connectors, the RAS symbol set (SymPump / SymFan / SymCone / RD readouts / ModeChip /
// SymTrend / Tag2 / Flag / SumpBasin), the gridded `.rasm-body` card, the run/stop legend and
// the fullscreen SCADA view — matching RAS, Water Treatment, Lye Dosing, etc. Reached via the
// NavigationView registry (DeptTabs "Overview"). Symbols come from ras-mimic.jsx (on window).

function ovEq(tag, name, kind, extra) { return () => openEquipment(njBuildEquip(tag, name, kind, extra)); }

// generic process vessel drawn in the RAS vessel language (sc-* tokens), proportional fill
function OvVessel({ x, y, w, h, fill = 0.55 }) {
  const wh = Math.max(0, (h - 12) * fill);
  return (
    <g aria-hidden="true">
      <rect x={x} y={y} width={w} height={h} rx="4" fill="var(--sc-vessel)" stroke="var(--sc-edge)" strokeWidth="1.4" />
      <rect x={x + 5} y={y + h - 6 - wh} width={w - 10} height={wh} rx="3" style={{ fill: "color-mix(in srgb, var(--sc-water) 50%, var(--sc-vessel))" }} />
    </g>
  );
}

// pump / fan with its indicators (shared Unit rule) and its speed readout + tag. `lab` says where the
// label block goes: "above" / "below" (pipe runs through horizontally) or "right" (pipe enters from below)
function OvPump({ cx, cy, tag, name, group, value, unit = "Hz", running, dir, mode = "A", fan, onClick, lab = "above" }) {
  const rdW = njRdWidth(value, unit);
  return (
    <g>
      <Unit kind={fan ? "fan" : "pump"} cx={cx} cy={cy} running={running} dir={dir} tag={tag} mode={mode} name={name} group={group} onClick={onClick} />
      {lab === "right" ? (
        <React.Fragment>
          <Tag2 x={cx + 50} y={cy - 5} anchor="start" tag={tag} desc={[name]} />
          <RD x={cx + 50} y={cy + 15} value={value} unit={unit} tag={tag} name={name + " speed"} group={group} />
        </React.Fragment>
      ) : lab === "below" ? (
        <React.Fragment>
          <RD x={cx - rdW / 2} y={cy + 35} value={value} unit={unit} tag={tag} name={name + " speed"} group={group} />
          <Tag2 x={cx} y={cy + 80} tag={tag} desc={[name]} />
        </React.Fragment>
      ) : (
        <React.Fragment>
          <Tag2 x={cx} y={cy - 82} tag={tag} desc={[name]} />
          <RD x={cx - rdW / 2} y={cy - 54} value={value} unit={unit} tag={tag} name={name + " speed"} group={group} />
        </React.Fragment>
      )}
    </g>
  );
}

// per-cell vertical bar-gauge cluster (Oxygen saturation / tank level)
function OvGauge({ x, y, title, items, max, dec = 1 }) {
  const bw = 15, gap = 12, barH = 92, top = y + 24, bot = top + barH;
  return (
    <g>
      <text className="ov-g-title" x={x} y={y}>{title}</text>
      {items.map((v, i) => {
        const bx = x + i * (bw + gap), cx = bx + bw / 2;
        const frac = Math.max(0.05, Math.min(1, v / max));
        const fh = frac * barH, fy = bot - fh;
        return (
          <g key={i}>
            <text className="ov-g-idx" x={cx} y={y + 16} textAnchor="middle">{i + 1}</text>
            <rect x={bx} y={top} width={bw} height={barH} rx="4" fill="var(--slate-100)" stroke="var(--slate-200)" strokeWidth="1" />
            <rect x={bx} y={fy} width={bw} height={fh} rx="4" fill="var(--primary)" opacity="0.82" />
            <text className="ov-g-val" x={cx} y={bot + 16} textAnchor="middle">{v.toFixed(dec)}</text>
          </g>
        );
      })}
    </g>
  );
}

// fluid-tagged pipe network (NJ_FLUIDS)
const OV_PIPES = [
  { k: "o2",    d: "M180,60 H780 V360 H709" },     // O₂ tank → cone shoulder
  { k: "raw",   d: "M180,300 H300" },              // raw water · EP → degasser valve → degasser
  { k: "gas",   d: "M385,200 V170" },              // degasser off-gas → extraction fan
  { k: "proc",  d: "M470,300 H700 V327" },         // degasser → oxygenation pump → cone inlet (top neck)
  { k: "proc",  d: "M385,400 V560 H1090" },        // degasser → main pump → header → fish tank
  { k: "proc",  d: "M700,393 V560" },              // cone outlet → header
  { k: "proc",  d: "M1230,630 V645 H510 V700" },   // fish tank → sump (pre-filter)
  { k: "proc",  d: "M580,760 H630" },              // sump pre → drum filter
  { k: "proc",  d: "M740,760 H790" },              // drum filter → sump (post-filter)
  { k: "drain", d: "M900,760 H1180" },             // sump post → drain pump → drain HX
  { k: "drain", d: "M900,810 H1180" },             // sump post → fish barrier (gravity)
  { k: "drain", d: "M940,810 V880 H1180", idle: true }, // sump post → slaughterhouse pump (idle)
];

function OvMimic() {
  return (
    <svg className="rasm ov-mimic" viewBox="0 0 1500 1010" role="group" aria-label="DPT2 process overview mimic" preserveAspectRatio="xMidYMid meet">
      {OV_PIPES.map((p, i) => <path key={"p" + i} d={p.d} className={"rasm-pipe fl-" + p.k + (p.idle ? " fl-idle" : "")} />)}

      {/* inlets (left edge) */}
      <Flag x={40} y={43} w={140} label="O₂ tank" dir="r" />
      <Flag x={40} y={283} w={140} label="Raw water · EP" dir="r" />

      {/* raw-water degasser valve */}
      <Tag2 x={240} y={236} tag="DPT2-STR0-RV1" desc={["Degasser valve"]} />
      <RD x={204} y={256} value="81.3" unit="%" tag="DPT2-STR0-RV1" name="Degasser valve" group="Overview" />
      <Unit kind="valve" cx={240} cy={300} running tag="DPT2-STR0-RV1" name="Degasser valve" />

      {/* CO₂ degasser + extraction fan */}
      <Eq tag="DPT2-STR0-LT1" title="CO₂ Degasser" onClick={ovEq("DPT2-STR0-LT1", "CO₂ Degasser", "vessel", { primary: { l: "Level", v: "89.8", u: "cm" }, canStartStop: false, noMode: true,
        readouts: [{ l: "Degasser level", v: "89.8", u: "cm", tag: "DPT2-STR0-LT1" }, { l: "Degasser valve", v: "81.3", u: "%", tag: "DPT2-STR0-RV1" }],
        trend: { label: "Degasser level", base: 90, amp: 6, seed: 2.2, unit: "cm", hi: 120, lo: 0 },
        limits: [{ l: "CO₂ degasser level · STR0-LT1", v: "120.0", u: "cm", hi: 120, lo: 0, step: 1 }] })}>
        <OvVessel x={300} y={200} w={170} h={200} fill={0.42} />
      </Eq>
      <Tag2 x={385} y={230} tag="DPT2-STR0" desc={["CO₂ degasser"]} />
      <RD x={349} y={262} value="89.8" unit="cm" tag="DPT2-STR0-LT1" name="Degasser level" group="Overview" />
      <OvPump cx={385} cy={150} dir="u" lab="right" tag="DPT2-STR0-AV1" name="Degasser fan" group="Overview" value="Run" unit="" running mode="A" fan
        onClick={ovEq("DPT2-STR0-AV1", "CO₂ Degasser Fan", "fan", { primary: { l: "Status", v: "Running" },
          readouts: [{ l: "Run command", v: "On" }, { l: "Degasser valve", v: "81.3", u: "%" }] })} />

      {/* pumps */}
      <OvPump cx={560} cy={300} dir="r" tag="DPT2-DOX0-PU1" name="Oxygenation pump" group="Overview" value="42" unit="Hz" running mode="A"
        onClick={ovEq("DPT2-DOX0-PU1", "Oxygenation Pump", "pump", { primary: { l: "Speed", v: "42", u: "Hz" },
          readouts: [{ l: "Speed", v: "42", u: "Hz", tag: "DPT2-DOX0-PU1" }, { l: "O₂ cone pressure", v: "2.67", u: "bar", tag: "DPT2-DOX0-PT1" }],
          setpoints: [{ key: "s", l: "Cone pressure setpoint", v: 2.7, u: "bar", step: 0.05, min: 0, max: 6 }],
          trend: { label: "Pump speed", base: 42, amp: 5, seed: 1.4, unit: "Hz", hi: 60 } })} />
      <OvPump cx={540} cy={560} dir="r" tag="DPT2-SMP0-PU1" name="Main pump" group="Overview" value="33" unit="Hz" running mode="A"
        onClick={ovEq("DPT2-SMP0-PU1", "Main Pump", "pump", { primary: { l: "Speed", v: "33", u: "Hz" },
          readouts: [{ l: "Speed", v: "33", u: "Hz", tag: "DPT2-SMP0-PU1" }, { l: "Header temperature", v: "11.6", u: "°C", tag: "DPT2-SMP0-TT1" }, { l: "Make-up water", v: "0.22", u: "bar", tag: "DPT2-SMP0-PT1" }],
          setpoints: [{ key: "f", l: "Flow setpoint", v: 33, u: "Hz", step: 0.5, min: 0, max: 60 }],
          trend: { label: "Pump speed", base: 33, amp: 4, seed: 3.1, unit: "Hz", hi: 60 } })} />

      {/* O₂ cone: water in at the top neck, oxygen into the shoulder, outlet at the bottom */}
      <Eq tag="DPT2-DOX0-PT1" title="O₂ Cone" onClick={ovEq("DPT2-DOX0-PT1", "Oxygen Cone", "vessel", { primary: { l: "Cone pressure", v: "2.67", u: "bar" }, canStartStop: false, noMode: true,
        trend: { label: "Cone pressure", base: 2.67, amp: 0.3, seed: 2.0, unit: "bar", hi: 6 },
        limits: [{ l: "O₂ cone pressure · DOX0-PT1", v: "5.00", u: "bar", hi: 5, lo: 0, step: 0.1 }] })}>
        <SymCone cx={700} cy={360} s={1.5} />
      </Eq>
      <RD x={588} y={348} value="2.67" unit="bar" tag="DPT2-DOX0-PT1" name="O₂ cone pressure" group="Overview" />
      <Tag2 x={624} y={396} tag="DPT2-DOX0" desc={["O₂ cone"]} />

      {/* header sensors */}
      <Tag2 x={846} y={490} tag="DPT2-SMP0" desc={["Header sensors"]} />
      <RD x={760} y={520} value="11.6" unit="°C" tag="DPT2-SMP0-TT1" name="Header temperature" group="Overview" />
      <RD x={860} y={520} value="0.22" unit="bar" tag="DPT2-SMP0-PT1" name="Make-up water pressure" group="Overview" />

      {/* fish tank + per-cell gauges */}
      <Tag2 x={1230} y={380} tag="DPT2-FTA0" desc={["Fish tank · 4 cells"]} />
      <Eq title="Fish Tank · DPT2" onClick={() => { setCtx("b3", "b3-d2"); window.__njNavSub = "Fish Tank"; if (window.__njDeptTab) window.__njDeptTab("Fish Tank"); }}>
        <OvVessel x={1090} y={400} w={280} h={230} fill={0.62} />
      </Eq>
      <OvGauge x={1108} y={436} title="OXYGEN · %sat" items={[90.4, 84.9, 81.6, 81.8]} max={110} dec={1} />
      <OvGauge x={1258} y={436} title="LEVEL · cm" items={[173, 170, 172, 176]} max={210} dec={0} />

      {/* drain / filter train */}
      <RD x={340} y={748} value="11.5" unit="°C" tag="DPT2-SMP1-TT1" name="Drain temperature" group="Overview" />
      <Tag2 x={376} y={795} tag="DPT2-SMP1-TT1" desc={["Drain temperature"]} />
      <Eq tag="DPT2-SMP1" title="Sump · pre-filter" onClick={ovEq("DPT2-SMP1-LT1", "Sump · pre-filter", "vessel", { primary: { l: "Level", v: "52.8", u: "cm" }, canStartStop: false, noMode: true,
        readouts: [{ l: "Level", v: "52.8", u: "cm", tag: "DPT2-SMP1-LT1" }], trend: { label: "Sump level", base: 53, amp: 8, seed: 1.1, unit: "cm", hi: 120, lo: 0 } })}>
        <SumpBasin x={440} y={700} w={140} h={120} />
      </Eq>
      <RD x={474} y={712} value="52.8" unit="cm" tag="DPT2-SMP1-LT1" name="Sump pre-filter level" group="Overview" />
      <Tag2 x={510} y={840} tag="DPT2-SMP1" desc={["Sump · pre-filter"]} />

      <Eq tag="DPT2-FIL0" title="Drum filter" onClick={ovEq("DPT2-FIL0", "Drum filter", "drumfilter", { primary: { l: "Differential", v: "10", u: "cm" },
        readouts: [{ l: "Level before", v: "52.8", u: "cm" }, { l: "Level after", v: "42.4", u: "cm" }] })}>
        <OvVessel x={630} y={700} w={110} h={120} fill={0.5} />
      </Eq>
      <Tag2 x={685} y={840} tag="DPT2-FIL0" desc={["Drum filter"]} />

      <Eq tag="DPT2-SMP2" title="Sump · post-filter" onClick={ovEq("DPT2-SMP2-LT1", "Sump · post-filter", "vessel", { primary: { l: "Level", v: "42.4", u: "cm" }, canStartStop: false, noMode: true,
        readouts: [{ l: "Level", v: "42.4", u: "cm", tag: "DPT2-SMP2-LT1" }], trend: { label: "Sump level", base: 42, amp: 6, seed: 2.7, unit: "cm", hi: 120, lo: 0 } })}>
        <SumpBasin x={790} y={700} w={110} h={120} />
      </Eq>
      <RD x={809} y={712} value="42.4" unit="cm" tag="DPT2-SMP2-LT1" name="Sump post-filter level" group="Overview" />
      <Tag2 x={845} y={840} tag="DPT2-SMP2" desc={["Sump · post-filter"]} />

      <OvPump cx={1008} cy={760} dir="r" tag="DPT2-ENS0-PU1" name="Drain pump" group="Overview" value="60" unit="Hz" running mode="A"
        onClick={ovEq("DPT2-ENS0-PU1", "Drain Pump", "pump", { primary: { l: "Speed", v: "60", u: "Hz" },
          readouts: [{ l: "Speed", v: "60", u: "Hz", tag: "DPT2-ENS0-PU1" }], setpoints: [{ key: "f", l: "Speed setpoint", v: 60, u: "Hz", step: 0.5, min: 0, max: 60 }],
          trend: { label: "Pump speed", base: 60, amp: 0, seed: 1, unit: "Hz", hi: 60 } })} />
      <OvPump cx={1008} cy={880} dir="r" lab="below" tag="DPT2-EFL0-PU1" name="Slaughterhouse pump" group="Overview" value="0" unit="Hz" running={false} mode="A"
        onClick={ovEq("DPT2-EFL0-PU1", "Slaughterhouse Pump", "pump", { primary: { l: "Speed", v: "0", u: "Hz" }, status: "low",
          readouts: [{ l: "Speed", v: "0", u: "Hz", tag: "DPT2-EFL0-PU1" }], setpoints: [{ key: "f", l: "Speed setpoint", v: 0, u: "Hz", step: 0.5, min: 0, max: 60 }] })} />

      {/* outlets (right edge) */}
      <Flag x={1180} y={743} w={140} label="Drain HX" dir="r" />
      <Flag x={1180} y={793} w={140} label="Fish barrier" dir="r" />
      <Flag x={1180} y={863} w={140} label="Slaughterhouse" dir="r" />
    </svg>
  );
}

function OverviewScreen() {
  const { building, dept } = useCtx();
  const status = njSystemStatus(building.id, dept.id, "Overview");
  const [full, setFull] = React.useState(false);
  React.useEffect(() => {
    if (!full) return;
    const onKey = (e) => { if (e.key === "Escape") setFull(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [full]);
  return (
    <AppShell active="navigation" title="Overview" statusLevel={njSev(status)}>
      <div className="pagehead">
        <div className="pagehead-row">
          <div>
            <p className="pagehead-sub">{building.name} · {dept.name} · process loop · live</p>
          </div>
          <div className="pagehead-right"><DeptTabs active="Overview" /></div>
        </div>
      </div>
      <div className="tank-toolbar">
        <button className="btn btn-secondary" onClick={() => window.openTrendWindow && window.openTrendWindow()}><Icon name="line-chart" size={16} /> Trends</button>
        <button className="btn btn-secondary" onClick={() => setFull(true)}><Icon name="maximize-2" size={16} /> SCADA view</button>
      </div>

      <div className="card rasm-card">
        <div className="card-head">
          <div className="card-head-l"><Icon name="workflow" size={16} color="var(--slate-600)" /><span className="card-title">Process overview · {dept.name} · {building.name}</span></div>
          <span className="caption">Click equipment for controls · tap a value's trend icon to send it to Trends</span>
        </div>
        <div className="card-body rasm-body"><OvMimic /></div>
        <div className="ras-legend">
          <span className="ci"><span className="statusdot" style={{ background: "var(--sc-run)" }} /> Running</span>
          <span className="ci"><span className="statusdot" style={{ background: "var(--sc-stop)" }} /> Stopped</span>
          <span className="ci"><span className="rasm-leg-chip">A</span> Auto</span>
          <span className="ci"><span className="rasm-leg-chip man">M</span> Manual</span>
          <span className="ras-leg-div" aria-hidden="true" />
          <FluidLegend of={["raw","proc","drain","o2"]} />
          <span className="ci" style={{ marginLeft: "auto", color: "var(--slate-500)" }}><Icon name="line-chart" size={14} /> Tap a value's trend icon → send to Trends</span>
        </div>
      </div>

      {full && (
        <div className="rasm-full" role="dialog" aria-label="SCADA view">
          <div className="rasm-full-bar">
            <span className="rasm-full-title"><Icon name="workflow" size={16} /> Process overview · {dept.name} · {building.name} · SCADA view</span>
            <div className="rasm-full-bar-r">
              <button className="btn btn-secondary btn-sm" onClick={() => window.openTrendWindow && window.openTrendWindow()}><Icon name="line-chart" size={14} /> Trends</button>
              <button className="rasm-full-x" title="Close (Esc)" onClick={() => setFull(false)}><Icon name="x" size={20} /></button>
            </div>
          </div>
          <div className="rasm-full-inner"><ScadaZoom><OvMimic /></ScadaZoom></div>
        </div>
      )}
    </AppShell>
  );
}

window.OverviewScreen = OverviewScreen;
window.__njSystemScreens = Object.assign(window.__njSystemScreens || {}, { "Overview": OverviewScreen });

Object.assign(window, { OvMimic });
