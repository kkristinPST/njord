// sludge-treatment.jsx — faithful Building 1 Sludge Treatment process mimic, rebuilt from the
// legacy SCADA capture in the NJORD DS language. Same approach as RAS / Water Treatment:
//   • equipment (intake pump) → click for popup
//   • every value readout shows an ALWAYS-ON trend icon to its right (RD from ras-mimic.jsx)
//   • consistent status coloring — green pump body = running, dark = stopped
// Reuses globals from ras-mimic.jsx: Unit, RD, Tag2, Flag, Eq.

/* ───────────── sludge-treatment symbols ───────────── */
// wide directional flow tag (handles the long edge labels: "Drain water DPT1" etc.)
function SlFlag({ x, y, w = 110, label, dir = "r" }) {
  const h = 34, tip = 14;
  const d = dir === "r"
    ? `M${x},${y} H${x + w} L${x + w + tip},${y + h / 2} L${x + w},${y + h} H${x} Z`
    : `M${x + w},${y} H${x + tip} L${x},${y + h / 2} L${x + tip},${y + h} H${x + w} Z`;
  return (
    <g aria-hidden="true">
      <path d={d} fill="var(--slate-50)" stroke="var(--slate-400)" strokeWidth="1.4" strokeLinejoin="round" />
      <text className="rasm-flag" x={x + w / 2 + (dir === "r" ? -4 : 4)} y={y + h / 2 + 4} textAnchor="middle">{label}</text>
    </g>
  );
}
// open-top basin / tank with a water fill band near the top (sludge drain sump + fish-barrier sumps)
function SlTank({ x, y, w, h, fill = "var(--sc-line)" }) {
  const wall = 3;
  return (
    <g aria-hidden="true">
      {/* water */}
      <rect x={x + wall} y={y + h * 0.18} width={w - wall * 2} height={h * 0.82 - wall} style={{ fill: "color-mix(in srgb, " + fill + " 55%, var(--sc-canvas))" }} />
      {/* U-shape walls (open top) */}
      <path d={`M${x},${y} V${y + h} H${x + w} V${y}`} fill="none" stroke="var(--sc-edge)" strokeWidth={wall} strokeLinejoin="round" />
    </g>
  );
}

/* ───────────── pipe network (gray hairlines) ───────────── */
// fluid-tagged pipe network (NJ_FLUIDS): sludge = thickened solids to the sludge building,
// drain = drain-water returns and discharge. Inlets come off the left-edge flags (one column,
// x 40–190) and drop through the open top of their basin INTO the water; outlets leave for the
// right-edge flags (x 1266).
const SLM_PIPES = [
  // RAS returns → sludge drain sump: each drops through the open top into the water
  { k: "sludge", d: "M190,60 H410 V190" },     // RAS DPT2
  { k: "sludge", d: "M190,110 H370 V190" },    // RAS DPT1
  // intake pump (submersible, in the sump) discharge → up out of the open top → sludge building
  { k: "sludge", d: "M470,229.5 V120 H1266" },
  // drain water returns → fish-barrier sumps (DPT2 drops into the left sump; DPT1 enters the right
  // sump through its side wall near the top)
  { k: "drain", d: "M190,310 H850 V400 H820" },   // DPT1 → through the DPT1 sump's right wall, near the top
  { k: "drain", d: "M190,350 H660 V420" },
  // both sumps overflow into the channel between them; the channel floor drains → drain water out
  { k: "drain", d: "M720,490 V525 H1266" },
];

function SludgeMimic() {
  const open = (t) => () => openEquipment(t);
  const FW = 150; // one width per flag column
  return (
    <svg className="rasm" viewBox="0 0 1456 580" role="group" aria-label="Sludge treatment process mimic" preserveAspectRatio="xMidYMid meet">
      {SLM_PIPES.map((p, i) => <path key={"p" + i} d={p.d} className={"rasm-pipe fl-" + p.k} />)}

      {/* ───── inlet / outlet flags ───── */}
      <Flag x={40} y={43} w={FW} label="RAS DPT2" />
      <Flag x={40} y={93} w={FW} label="RAS DPT1" />
      <Flag x={40} y={293} w={FW} label="Drain water DPT1" />
      <Flag x={40} y={333} w={FW} label="Drain water DPT2" />
      <Flag x={1266} y={103} w={FW} label="Sludge building" />
      <Flag x={1266} y={508} w={FW} label="Drain water" />

      {/* ───── sludge drain sump + intake pump ───── */}
      <Eq tag="WWT0-INN0-LT1" title="Sludge drain sump" onClick={open(njBuildEquip("WWT0-INN0-LT1", "Sludge drain sump", "vessel", { primary: { l: "Level", v: "42", u: "cm" }, readouts: [{ l: "Level in sludge drain sump", v: "42", u: "cm", tag: "WWT0-INN0-LT1" }] }))}>
        <SlTank x={330} y={150} w={200} h={150} />
      </Eq>
      {/* the pump's own riser stays visible through the water (the inlets end at the surface) */}
      <path d="M470,229.5 V177" className="rasm-pipe fl-sludge" />
      <Tag2 x={255} y={196} tag="WWT0-INN0-LT1" desc={["Level in sludge", "drain sump"]} />
      <RD x={219} y={232} value="42" unit="cm" tag="WWT0-INN0-LT1" name="Level in sludge drain sump" group="Sludge Treatment" />

      <Unit kind="pump" cx={470} cy={250} running={true} dir="u" tag="WWT0-INN0-PU1" mode="A" name="Sludge intake pump" group="Sludge Treatment" title="Sludge intake pump" onClick={open("WWT0-INN0-PU1")} />
      <Tag2 x={550} y={186} tag="WWT0-INN0-PU1" desc={["Sludge intake pump"]} anchor="start" />
      <RD x={550} y={208} value="50" unit="Hz" tag="WWT0-INN0-PU1" name="Sludge intake pump speed" group="Sludge Treatment" />

      {/* ───── fish barrier ───── */}
      <Eq tag="DPT2-EFL0-LT1" title="Fish barrier sump RAS 2" onClick={open(njBuildEquip("DPT2-EFL0-LT1", "Fish barrier sump RAS 2", "vessel", { primary: { l: "Level", v: "12", u: "cm" }, readouts: [{ l: "Fish barrier sump level RAS 2", v: "12", u: "cm", tag: "DPT2-EFL0-LT1" }] }))}>
        <SlTank x={620} y={390} w={80} h={100} />
      </Eq>
      <Eq tag="DPT1-EFL0-LT1" title="Fish barrier sump RAS 1" onClick={open(njBuildEquip("DPT1-EFL0-LT1", "Fish barrier sump RAS 1", "vessel", { primary: { l: "Level", v: "12", u: "cm" }, readouts: [{ l: "Fish barrier sump level RAS 1", v: "12", u: "cm", tag: "DPT1-EFL0-LT1" }] }))}>
        <SlTank x={740} y={390} w={80} h={100} />
      </Eq>
      {/* overflow channel between the two sumps (shared floor; drains from its bottom) */}
      <path d="M700,490 H740" fill="none" stroke="var(--sc-edge)" strokeWidth="3" />

      <Tag2 x={540} y={384} tag="DPT2-EFL0-LT1" desc={["Fish barrier sump level", "RAS 2"]} />
      <RD x={504} y={414} value="12" unit="cm" tag="DPT2-EFL0-LT1" name="Fish barrier sump level RAS 2" group="Sludge Treatment" />
      <Tag2 x={948} y={384} tag="DPT1-EFL0-LT1" desc={["Fish barrier sump level", "RAS 1"]} />
      <RD x={912} y={414} value="12" unit="cm" tag="DPT1-EFL0-LT1" name="Fish barrier sump level RAS 1" group="Sludge Treatment" />

      <text className="slm-cap" x={660} y={512} textAnchor="middle">DPT2</text>
      <text className="slm-cap" x={780} y={512} textAnchor="middle">DPT1</text>
      <text className="slm-cap slm-cap-strong" x={720} y={556} textAnchor="middle">Fish Barrier</text>
    </svg>
  );
}

/* ───────────── parameter dock content ───────────── */
const SL_TABS = ["Intake pump", "Alarm sumps"];
const SL_PARAMS = {
  "Intake pump": [
    { h: "Speed control · WWT0-INN0-PU1" },
    { l: "Start threshold", v: "30 cm", edit: true, min: 0, max: 80, step: 1 },
    { l: "Stop threshold", v: "20 cm", edit: true, min: 0, max: 80, step: 1 },
    { l: "Min speed", v: "30 Hz", edit: true, min: 0, max: 50, step: 1 },
    { l: "Max speed", v: "50 Hz", edit: true, min: 0, max: 50, step: 1 },
    { l: "Level min → max", v: "20 → 40 cm" },
    { h: "Status, WWT0-INN0-PU1" },
    { l: "Mode", mode: "Auto" },
    { l: "Runstate", v: "In operation" },
    { l: "Speed", v: "50 Hz", trend: true, trendTag: "WWT0-INN0-PU1" },
    { l: "Current", v: "223.0 A" },
    { l: "Power", v: "36.0 kW" },
  ],
  "Alarm sumps": [
    { h: "Sludge drain sump · WWT0-INN0-LT1" },
    { l: "Measured value", v: "42 cm", trend: true, trendTag: "WWT0-INN0-LT1" },
    { l: "High alarm", v: "61 cm", edit: true, min: 0, max: 100, step: 1 },
    { l: "Low alarm", v: "15 cm", edit: true, min: 0, max: 100, step: 1 },
    { h: "Fish barrier sump RAS 1 · DPT1-EFL0-LT1" },
    { l: "Measured value", v: "12 cm", trend: true, trendTag: "DPT1-EFL0-LT1" },
    { l: "High alarm", v: "60 cm", edit: true, min: 0, max: 100, step: 1 },
    { l: "Low alarm", v: "0 cm", edit: true, min: 0, max: 100, step: 1 },
    { h: "Fish barrier sump RAS 2 · DPT2-EFL0-LT1" },
    { l: "Measured value", v: "12 cm", trend: true, trendTag: "DPT2-EFL0-LT1" },
    { l: "High alarm", v: "60 cm", edit: true, min: 0, max: 100, step: 1 },
    { l: "Low alarm", v: "0 cm", edit: true, min: 0, max: 100, step: 1 },
  ],
};

function SludgeTreatmentScreen() {
  const [dock, setDock] = React.useState(false);
  const [full, setFull] = React.useState(false);
  return (
    <AppShell active="navigation" title="Sludge Treatment" statusLevel="ok">
      <div className="pagehead">
        <div className="pagehead-row">
          <div>
            <p className="pagehead-sub">Sludge + fish barrier · live</p>
          </div>
          <div className="pagehead-right"><DeptTabs active="Sludge Treatment" /></div>
        </div>
      </div>
      <div className="tank-toolbar">
        <button className={"btn btn-secondary" + (dock ? " btn-active" : "")} onClick={() => setDock((d) => !d)}><Icon name="sliders-horizontal" size={16} /> Parameters</button>
        <button className="btn btn-secondary" onClick={() => window.openTrendWindow && window.openTrendWindow()}><Icon name="line-chart" size={16} /> Trends</button>
        <button className="btn btn-secondary" onClick={() => setFull(true)}><Icon name="maximize-2" size={16} /> SCADA view</button>
      </div>

      <div className="card rasm-card">
        <div className="card-head">
          <div className="card-head-l"><Icon name="recycle" size={16} color="var(--slate-600)" /><span className="card-title">Sludge Treatment · WWT0 · Building 1</span></div>
          <span className="caption">Click equipment for controls · tap a value's trend icon to send it to Trends</span>
        </div>
        <div className="card-body rasm-body"><SludgeMimic /></div>
        <div className="ras-legend">
          <span className="ci"><span className="statusdot" style={{ background: "var(--sc-run)" }} /> Running</span>
          <span className="ci"><span className="statusdot" style={{ background: "var(--sc-stop)" }} /> Stopped</span>
          <span className="ci"><span className="rasm-leg-chip">A</span> Auto</span>
          <span className="ci"><span className="rasm-leg-chip man">M</span> Manual</span>
          <span className="ras-leg-div" aria-hidden="true" />
          <FluidLegend of={["sludge","drain"]} />
          <span className="ci" style={{ marginLeft: "auto", color: "var(--slate-500)" }}><Icon name="line-chart" size={14} /> Tap a value's trend icon → send to Trends</span>
        </div>
      </div>

      <ParamDrawer open={dock} onClose={() => setDock(false)}>
        <ParamTabs dock tabs={SL_TABS} params={SL_PARAMS} title="Sludge Treatment · parameters" />
      </ParamDrawer>

      <ScadaFull open={full} onClose={() => setFull(false)} icon="recycle" title="Sludge Treatment · WWT0"><SludgeMimic /></ScadaFull>
    </AppShell>
  );
}

window.__njSystemScreens = Object.assign(window.__njSystemScreens || {}, {
  "Sludge Treatment": SludgeTreatmentScreen,
});
Object.assign(window, { SludgeMimic, SludgeTreatmentScreen });
