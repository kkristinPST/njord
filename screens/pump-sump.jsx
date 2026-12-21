// pump-sump.jsx — faithful Building 2 · DPT3 Pump Sump process mimic, rebuilt from the legacy
// SCADA capture in the NJORD DS language. Same approach as RAS / Water Treatment / Sludge:
//   • equipment (pumps / cones / valves) → click for popup
//   • every value readout shows an ALWAYS-ON trend icon to its right (RD from ras-mimic.jsx)
//   • consistent status coloring — green body = running, dark = stopped (pumps + valves)
// Reuses globals: Unit, SymValve, SymCone, RD, Tag2, Eq, Flag (ras-mimic.jsx) + SlTank
// (sludge-treatment.jsx). Loaded AFTER systems-a.jsx so it overrides the old Pump Sump.

/* ───────────── pump-sump-specific helpers ───────────── */
// colored alarm/forced status square with an X glyph (analysis cabinet)
function PsStatusMark({ x, y, tag }) {
  // shown only while an alarm stands on the analyser; the SAME priority shapes as every mimic
  // (triangle critical, circle high, diamond medium/low). It was a red or amber square with an X.
  useMimicAlarms();
  const al = njTagAlarm(tag);
  if (!al) return null;
  return <AbnormalRing at={[x + 8.5, y + 8.5]} tone={njAlarmTone(al)} unack={al.state === "unack"} level={al.level} />;
}
// ── layout grid (one place, so pipes and symbols cannot drift apart) ──
// oxygenation: suction riser xs → pump xp → discharge riser xd, one row per pump; the middle
// row continues as the water header (y = hdr) to the five cones.
const PS_OX = { xs: 380, xp: 460, xd: 630, rows: [140, 240, 340], hdr: 240 };
// cones: O2 bus at y=bus; per cone a parallel pair of dose valves on horizontal branches (a
// ladder left of the cone) joined on the cone's centre line, which takes the water header and
// drops into the neck. Outlets drop from the cone foot to the collector at y=col.
const PS_CONE = { xs: [800, 905, 1010, 1115, 1220], cy: 290, s: 1.05, bus: 60, va: 150, vb: 190, ladder: 48, col: 360 };
// lift pumps: sump → manifold xm → valve xv → pump xp → collector xc → Fish Tanks
const PS_LIFT = { xm: 860, xv: 920, xp: 1000, xc: 1170, rows: [520, 590, 660, 730, 800], sort: 880 };
// off-page connector columns (left = inputs, right = outputs), one width
const PS_FLAG = { l: 40, r: 1296, w: 120 };
const PS_IN = [530, 600, 670, 740];

// oxygenation pump row: suction from the left, discharge to the right; kW + Hz as a list
// above the discharge run, label under the pump
function PsOxyPump({ cy, n, kw, hz, running, dir = "r" }) {
  const cx = PS_OX.xp, tag = "DPT3-DOX0-PU" + n;
  const open = () => openEquipment(njBuildEquip(tag, "Oxygenation pump " + n, "pump",
    { primary: { l: "Power", v: kw, u: "kW" }, running, readouts: [{ l: "Power", v: kw, u: "kW", tag }, { l: "Speed", v: hz, u: "Hz" }] }));
  return (
    <g>
      <RD x={cx + 52} y={cy - 58} value={kw} unit="kW" tag={tag + "-PWR"} name={"Oxygenation pump " + n + " power"} group="Oxygenation" />
      <RD x={cx + 52} y={cy - 30} value={hz} unit="Hz" tag={tag} name={"Oxygenation pump " + n + " speed"} group="Oxygenation" />
      <Unit kind="pump" cx={cx} cy={cy} running={running} dir={dir} tag={tag} mode="A" name={"Oxygenation pump " + n} group="Oxygenation" onClick={open} />
      <Tag2 x={cx} y={cy + 36} tag={tag} desc={["Oxygenation", "pump " + n]} />
    </g>
  );
}
// oxygen cone: the dose-valve pair on the ladder left of it, label to its right
function PsCone({ cx, n }) {
  const vx = cx - PS_CONE.ladder / 2;
  return (
    <g>
      <SymValve cx={vx} cy={PS_CONE.va} running={true} />
      <SymValve cx={vx} cy={PS_CONE.vb} running={true} />
      <Eq tag={"DPT3-DOX0-CN" + n} title={"O₂ cone " + n} onClick={() => openEquipment(njBuildEquip("DPT3-DOX0-CN" + n, "O₂ cone " + n, "vessel", { canStartStop: false, primary: { l: "Pressure", v: "2.0", u: "bar" }, readouts: [{ l: "Cone pressure", v: "2.0", u: "bar", tag: "DPT3-DOX0-PT1" }] }))}>
        <SymCone cx={cx} cy={PS_CONE.cy} s={PS_CONE.s} />
      </Eq>
      <text className="slm-cap" x={cx + 16} y={PS_CONE.cy + 5}>{"Cone " + n}</text>
    </g>
  );
}
// lift pump row (also the sorting water pump): inlet valve, pump, Hz above the discharge run,
// label below it
function PsLiftPump({ cy, tag, name, group, hz, running, dir = "r", mode = "A", onClick }) {
  const cx = PS_LIFT.xp;
  return (
    <g>
      <SymValve cx={PS_LIFT.xv} cy={cy} running={running} />
      <Unit kind="pump" cx={cx} cy={cy} running={running} dir={dir} tag={tag} mode={mode} name={name} group={group} onClick={onClick || (() => openEquipment(tag))} />
      <RD x={cx + 50} y={cy - 30} value={hz} unit="Hz" tag={tag} name={name + " speed"} group={group} />
      <Tag2 x={cx + 26} y={cy + 16} anchor="start" tag={tag} desc={[name]} />
    </g>
  );
}

/* ───────────── pipe network (gray hairlines) ───────────── */
// fluid-tagged pipe network (NJ_FLUIDS): returns/process water, oxygen gas to the cones.
const PSM_PIPES = (() => {
  const P = [], fl = PS_FLAG.l + PS_FLAG.w, C = PS_CONE, L = PS_LIFT, O = PS_OX;
  const last = C.xs[C.xs.length - 1];
  // left inputs → sump wall (returns from the loops)
  PS_IN.forEach((y) => P.push({ k: "proc", d: `M${fl},${y} H300` }));
  // sump → suction riser → oxygenation pumps → discharge riser; the middle row runs on as the water header
  P.push({ k: "proc", d: `M${O.xs},480 V${O.rows[0]}` });
  P.push({ k: "proc", d: `M${O.xd},${O.rows[0]} V${O.rows[2]}` });
  O.rows.forEach((y) => P.push({ k: "proc", d: `M${O.xs},${y} H${O.xd}` }));
  P.push({ k: "proc", d: `M${O.xd},${O.hdr} H${last}` });
  // oxygen bus from the Oxygen flag → per-cone ladder (two dose valves in parallel) → cone feed
  P.push({ k: "o2", d: `M${fl},${C.bus} H${last - C.ladder}` });
  C.xs.forEach((cx) => {
    const xl = cx - C.ladder, neck = Math.round(C.cy - 22.6 * C.s), foot = Math.round(C.cy + 22.5 * C.s);
    P.push({ k: "o2", d: `M${xl},${C.bus} V${C.vb} H${cx}` });
    P.push({ k: "o2", d: `M${xl},${C.va} H${cx}` });
    P.push({ k: "o2", d: `M${cx},${C.va} V${O.hdr}` });
    P.push({ k: "proc", d: `M${cx},${O.hdr} V${neck}` });
    P.push({ k: "proc", d: `M${cx},${foot} V${C.col}` });
  });
  // cone outlets → collector → Fish Tanks
  P.push({ k: "proc", d: `M${C.xs[0]},${C.col} H${PS_FLAG.r}` });
  // header box downpipe into the sump
  P.push({ k: "proc", d: "M473,470 V560" });
  // sump → analysis pump → analysis cabinet
  P.push({ k: "proc", d: "M600,480 V420 H760" });
  // sump → lift-pump manifold → each pump (through its inlet valve) → collector → Fish Tanks.
  // The middle row is the sump draw line itself and runs on to the flag.
  P.push({ k: "proc", d: `M620,${L.rows[2]} H${PS_FLAG.r}` });
  P.push({ k: "proc", d: `M${L.xm},${L.rows[0]} V${L.rows[4]}` });
  P.push({ k: "proc", d: `M${L.xc},${L.rows[0]} V${L.rows[4]}` });
  L.rows.forEach((y, i) => { if (i !== 2) P.push({ k: "proc", d: `M${L.xm},${y} H${L.xc}` }); });
  // sump floor → sorting water pump → Sorting
  P.push({ k: "proc", d: `M560,810 V${L.sort} H${PS_FLAG.r}` });
  return P;
})();

function PumpSumpMimic2() {
  const open = (t) => () => openEquipment(t);
  const F = PS_FLAG, fy = (cy) => cy - 17;
  const cab = [
    { v: "2", u: "mg/L", tag: "DPT3-SMP0-QT1", n: "CO₂ in pump sump" },
    { v: "99.0", u: "%", tag: "DPT3-SMP0-QT2", n: "O₂ saturation in pump sump" },
    { v: "7.4", u: "pH", tag: "DPT3-SMP0-QT3", n: "pH 1 in pump sump" },
    { v: "7.4", u: "pH", tag: "DPT3-SMP0-QT4", n: "pH 2 in pump sump" },
  ];
  return (
    <svg className="rasm" viewBox="0 0 1456 950" role="group" aria-label="Pump sump process mimic" preserveAspectRatio="xMidYMid meet">
      {PSM_PIPES.map((q, i) => <path key={"p" + i} d={q.d} className={"rasm-pipe fl-" + q.k} />)}

      {/* ───── off-page connectors: inputs left, outputs right ───── */}
      <Flag x={F.l} y={fy(PS_CONE.bus)} w={F.w} label="Oxygen" />
      <Flag x={F.l} y={fy(PS_IN[0])} w={F.w} label="Drain exchanger" />
      <Flag x={F.l} y={fy(PS_IN[1])} w={F.w} label="Top exchanger" />
      <Flag x={F.l} y={fy(PS_IN[2])} w={F.w} label="MBBR" />
      <Flag x={F.l} y={fy(PS_IN[3])} w={F.w} label="Lye" />
      <Flag x={F.r} y={fy(PS_CONE.col)} w={F.w} label="Fish Tanks" />
      <Flag x={F.r} y={fy(PS_LIFT.rows[2])} w={F.w} label="Fish Tanks" />
      <Flag x={F.r} y={fy(PS_LIFT.sort)} w={F.w} label="Sorting" />

      {/* ───── oxygenation pumps ───── */}
      <PsOxyPump cy={PS_OX.rows[0]} n={1} kw="0.0" hz="0" running={false} />
      <PsOxyPump cy={PS_OX.rows[1]} n={2} kw="17.4" hz="39" running={true} />
      <PsOxyPump cy={PS_OX.rows[2]} n={3} kw="0.0" hz="0" running={false} />

      {/* ───── cones ───── */}
      {PS_CONE.xs.map((cx, i) => <PsCone key={i} cx={cx} n={i + 1} />)}
      <RD x={650} y={252} value="2.0" unit="bar" tag="DPT3-DOX0-PT1" name="Oxygen cone pressure" group="Oxygenation" />
      <Tag2 x={650} y={296} anchor="start" tag="DPT3-DOX0-PT1" desc={["Oxygen cone pressure"]} />

      {/* ───── pump sump (tank) ───── */}
      <Eq tag="DPT3-SMP0-LT1" title="Pump sump" onClick={open(njBuildEquip("DPT3-SMP0-LT1", "Pump sump", "vessel", { canStartStop: false, primary: { l: "Level", v: "259", u: "cm" }, readouts: [{ l: "Level in pump sump", v: "259", u: "cm", tag: "DPT3-SMP0-LT1" }] }))}>
        <SlTank x={300} y={480} w={320} h={330} />
      </Eq>
      {/* level gauge inside */}
      <rect x={596} y={600} width={14} height={180} rx="2" fill="var(--sc-fill-lite)" stroke="var(--sc-line)" strokeWidth="1" />
      <path d="M598,636 l10,6 l-10,6 Z" fill="var(--ink)" />
      {/* header box above the sump, dropping into it */}
      <rect className="wtm-skid" x={450} y={420} width={46} height={50} rx="4" />

      {/* sump internal pumps */}
      <RD x={344} y={690} value="42" unit="Hz" tag="DPT3-ENS0-PU1" name="Top exchanger pump speed" group="Pump Sump" />
      <Unit kind="pump" cx={380} cy={740} running={true} dir="u" tag="DPT3-ENS0-PU1" mode="A" name="Top exchanger pump" group="Pump Sump" onClick={open("DPT3-ENS0-PU1")} />
      <Tag2 x={380} y={776} tag="DPT3-ENS0-PU1" desc={["Top exchanger pump"]} />
      <RD x={484} y={690} value="0" unit="Hz" tag="DPT3-ENS0-PU3" name="Drain pump speed" group="Pump Sump" />
      <Unit kind="pump" cx={520} cy={740} running={false} dir="u" tag="DPT3-ENS0-PU3" mode="M" name="Drain pump" group="Pump Sump" onClick={open("DPT3-ENS0-PU3")} />
      <Tag2 x={520} y={776} tag="DPT3-ENS0-PU3" desc={["Drain pump"]} />

      {/* sump measurements, beside the sump */}
      <Tag2 x={648} y={522} anchor="start" tag="DPT3-SMP0-LT1" desc={["Level in pump sump"]} />
      <RD x={648} y={544} value="259" unit="cm" tag="DPT3-SMP0-LT1" name="Level in pump sump" group="Pump Sump" />
      <Tag2 x={648} y={702} anchor="start" tag="DPT3-SMP0-TT1" desc={["Temperature in", "pump sump"]} />
      <RD x={648} y={736} value="12.6" unit="°C" tag="DPT3-SMP0-TT1" name="Temperature in pump sump" group="Pump Sump" />

      {/* ───── analysis pump → analysis cabinet ───── */}
      <Unit kind="pump" cx={680} cy={420} running={true} dir="r" tag="DPT3-SMP0-PU6" mode="A" name="Analysis pump" group="Pump Sump" onClick={open("DPT3-SMP0-PU6")} />
      <Tag2 x={680} y={456} tag="DPT3-SMP0-PU6" desc={["Analysis pump"]} />
      <rect className="rasm-box" x={760} y={388} width={270} height={76} rx="4" />
      {cab.map((s, i) => {
        const x = 772 + (i % 2) * 128, y = 398 + Math.floor(i / 2) * 31;
        return (
          <g key={s.tag}>
            <PsStatusMark x={x} y={y + 4} tag={s.tag} />
            <RD x={x + 22} y={y} value={s.v} unit={s.u} tag={s.tag} name={s.n} group="Analysis" />
          </g>
        );
      })}
      <Tag2 x={1044} y={418} anchor="start" desc={["Analysis cabinet"]} />

      {/* ───── lift pumps ───── */}
      {[["41", true], ["41", true], ["0", false], ["41", true], ["41", true]].map(([hz, run], i) => (
        <PsLiftPump key={i} cy={PS_LIFT.rows[i]} tag={"DPT3-SMP0-PU" + (i + 1)} name={"Lift pump " + (i + 1)} group="Pump Sump" hz={hz} running={run} />
      ))}
      {/* tank pressure, on the outlet to the fish tanks */}
      <Tag2 x={1190} y={598} anchor="start" tag="DPT3-SMP0-PT1" desc={["Tank pressure"]} />
      <RD x={1190} y={622} value="6.0" unit="mVs" tag="DPT3-SMP0-PT1" name="Tank pressure" group="Pump Sump" />

      {/* ───── sorting water pump ───── */}
      <PsLiftPump cy={PS_LIFT.sort} tag="DPT3-FHA0-PU1" name="Sorting water pump" group="Sorting" hz="35" running={true} mode="M"
        onClick={open(njBuildEquip("DPT3-FHA0-PU1", "Sorting water pump", "pump", { primary: { l: "Speed", v: "35", u: "Hz" }, running: true, readouts: [{ l: "Speed", v: "35", u: "Hz", tag: "DPT3-FHA0-PU1" }, { l: "Sorting water pressure", v: "1.3", u: "bar", tag: "DPT3-FHA0-PT1" }] }))} />
      <Tag2 x={1190} y={818} anchor="start" tag="DPT3-FHA0-PT1" desc={["Sorting water pressure"]} />
      <RD x={1190} y={842} value="1.3" unit="bar" tag="DPT3-FHA0-PT1" name="Sorting water pressure" group="Sorting" />
    </svg>
  );
}

/* ───────────── parameter dock content ───────────── */
const PS2_TABS = ["Lift pumps", "Oxygenation", "Sorting & analysis"];
const PS2_PARAMS = {
  "Lift pumps": [
    { h: "Pump Sump · DPT3-SMP0" },
    { l: "Level in pump sump", v: "259 cm", trend: true, trendTag: "DPT3-SMP0-LT1" },
    { l: "Level setpoint", v: "230 cm", edit: true, min: 0, max: 400, step: 1 },
    { l: "Tank pressure", v: "6.0 mVs", trend: true, trendTag: "DPT3-SMP0-PT1" },
    { l: "Pressure setpoint", v: "6.0 mVs", edit: true, min: 0, max: 12, step: 0.1 },
    { l: "Temperature in pump sump", v: "12.6 °C", trend: true, trendTag: "DPT3-SMP0-TT1" },
    { h: "Lift pumps · DPT3-SMP0-PU1…5" },
    { l: "Running pumps", v: "4 / 5" },
    { l: "Common speed", v: "41 Hz", trend: true, trendTag: "DPT3-SMP0-PU1" },
    { l: "Min speed", v: "30 Hz", edit: true, min: 0, max: 50, step: 1 },
    { l: "Max speed", v: "50 Hz", edit: true, min: 0, max: 50, step: 1 },
  ],
  "Oxygenation": [
    { h: "Oxygen cones · DPT3-DOX0" },
    { l: "Oxygen cone pressure", v: "2.0 bar", trend: true, trendTag: "DPT3-DOX0-PT1" },
    { l: "Pressure setpoint adjustment", mode: "Auto" },
    { l: "Oxygen cone pressure setpoint", v: "2.0 bar", edit: true, min: 0, max: 5, step: 0.1 },
    { l: "Max valve opening to tank", v: "33.4 %" },
    { l: "Max desired valve opening", v: "75 %", edit: true, min: 0, max: 100, step: 1 },
    { l: "Min desired valve opening", v: "15 %", edit: true, min: 0, max: 100, step: 1 },
    { h: "Oxygenation pumps · DPT3-DOX0-PU1…3" },
    { l: "Running pumps", v: "1 / 3" },
    { l: "Pump 2 power", v: "17.4 kW", trend: true, trendTag: "DPT3-DOX0-PU2-PWR" },
  ],
  "Sorting & analysis": [
    { h: "Sorting water · DPT3-FHA0" },
    { l: "Sorting water pressure", v: "1.3 bar", trend: true, trendTag: "DPT3-FHA0-PT1" },
    { l: "Sorting water pressure setpoint", v: "1.5 bar", edit: true, min: 0, max: 4, step: 0.1 },
    { l: "Sorting water pump speed", v: "35 Hz", trend: true, trendTag: "DPT3-FHA0-PU1" },
    { h: "Analysis cabinet · DPT3-SMP0 · QT/PT" },
    { l: "CO₂", v: "2 mg/L", trend: true, trendTag: "DPT3-SMP0-QT1" },
    { l: "O₂ saturation", v: "99.0 %", trend: true, trendTag: "DPT3-SMP0-QT2" },
    { l: "pH 1", v: "7.4 pH", trend: true, trendTag: "DPT3-SMP0-QT3" },
    { l: "pH 2", v: "7.4 pH", trend: true, trendTag: "DPT3-SMP0-QT4" },
  ],
};

function PumpSumpScreen2() {
  const [dock, setDock] = React.useState(false);
  const [full, setFull] = React.useState(false);
  return (
    <AppShell active="navigation" title="Pump Sump" systemLabel="Pump Sump">
      <div className="pagehead">
        <div className="pagehead-row">
          <div>
            <p className="pagehead-sub">Recirculation sump · live</p>
          </div>
          <div className="pagehead-right"><DeptTabs active="Pump Sump" /></div>
        </div>
      </div>
      <div className="tank-toolbar">
        <button className={"btn btn-secondary" + (dock ? " btn-active" : "")} onClick={() => setDock((d) => !d)}><Icon name="sliders-horizontal" size={16} /> Parameters</button>
        <button className="btn btn-secondary" onClick={() => window.openTrendWindow && window.openTrendWindow()}><Icon name="line-chart" size={16} /> Trends</button>
        <button className="btn btn-secondary" onClick={() => setFull(true)}><Icon name="maximize-2" size={16} /> SCADA view</button>
      </div>

      <div className="card rasm-card">
        <div className="card-head">
          <div className="card-head-l"><Icon name="arrow-down-to-line" size={16} color="var(--slate-600)" /><span className="card-title">Pump Sump · DPT3-SMP0 · Building 2</span></div>
          <span className="caption">Click equipment for controls · tap a value's trend icon to send it to Trends</span>
        </div>
        <div className="card-body rasm-body"><PumpSumpMimic2 /></div>
        <ScadaLegend fluids={["proc","o2"]} />
      </div>

      <ParamDrawer open={dock} onClose={() => setDock(false)}>
        <ParamTabs dock tabs={PS2_TABS} params={PS2_PARAMS} title="Pump Sump · parameters" />
      </ParamDrawer>

      <ScadaFull open={full} onClose={() => setFull(false)} icon="arrow-down-to-line" title="Pump Sump · DPT3-SMP0"><PumpSumpMimic2 /></ScadaFull>
    </AppShell>
  );
}

window.__njSystemScreens = Object.assign(window.__njSystemScreens || {}, {
  "Pump Sump": PumpSumpScreen2,
});
Object.assign(window, { PumpSumpMimic2, PumpSumpScreen2 });
