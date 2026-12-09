// systems-b.jsx — Batch 2 SCADA system screens: Sorting, Hatchery
// (Sludge Treatment moved to its own faithful mimic: screens/sludge-treatment.jsx)

/* ───────────────────────── SORTING (Building 1) ───────────────────────── */
function SortingMimic() {
  const open = (t) => () => openEquipment(t);
  const pumpEq = (tag, name) => njBuildEquip(tag, name, "pump", {
    primary: { l: "Speed", v: "0", u: "Hz" }, running: false,
    readouts: [{ l: "Speed", v: "0", u: "Hz", tag }],
  });
  const ROWS = [
    { cy: 120, inlet: "Fish Tank DPT1", outlet: "RAS DPT1", tag: "DPT1-FTA0-PU1", name: "Drain pump DPT1", mode: "A" },
    { cy: 310, inlet: "Fish Tank DPT2", outlet: "RAS DPT2", tag: "DPT2-FTA0-PU1", name: "Drain pump DPT2", mode: "A" },
    { cy: 500, inlet: "RAS DPT2", outlet: "Sorting", tag: "DPT2-FHA0-PU1", name: "Sorting water pump", mode: "M" },
  ];
  // one pump per row, inline on its run: tag + name above, speed readout below
  const PX = 440, FL = 40, FR = 1040, WL = 150, WR = 120;
  return (
    <svg className="rasm" viewBox="0 0 1200 610" role="img" aria-label="Sorting process mimic" preserveAspectRatio="xMidYMid meet">
      {ROWS.map((r) => <path key={"p" + r.tag} d={`M${FL + WL},${r.cy} H${FR}`} className="rasm-pipe fl-proc" />)}

      {ROWS.map((r) => (
        <React.Fragment key={r.tag}>
          <Flag x={FL} y={r.cy - 17} w={WL} label={r.inlet} dir="r" />
          <Flag x={FR} y={r.cy - 17} w={WR} label={r.outlet} dir="r" />
          <Tag2 x={PX} y={r.cy - 56} tag={r.tag} desc={[r.name]} />
          <Unit kind="pump" cx={PX} cy={r.cy} running={false} tag={r.tag} mode={r.mode} name={r.name} group="Sorting" onClick={open(pumpEq(r.tag, r.name))} />
          <RD x={PX - 36} y={r.cy + 32} value="0" unit="Hz" tag={r.tag} name={r.name + " speed"} group="Sorting" />
        </React.Fragment>
      ))}

      {/* sorting water pressure — on the sorting-water run, downstream of the pump */}
      <Tag2 x={780} y={426} tag="DPT2-FHA0-PT1" desc={["Sorting water pressure"]} />
      <RD x={744} y={452} value="0.3" unit="bar" tag="DPT2-FHA0-PT1" name="Sorting water pressure" group="Sorting" />
    </svg>
  );
}
const SO_TABS = ["Start Feeding", "Growth", "Sorting water"];
const SO_PARAMS = {
  "Start Feeding": [
    { l: "Tank selection", v: "None selected" },
    { l: "Level in tank", v: "3200 cm" },
    { l: "Level setpoint", v: "0 cm", box: true },
    { l: "Max speed", v: "45.0 Hz", box: true },
    { l: "Start draining", v: "Off" },
  ],
  "Growth": [
    { l: "Tank selection", v: "Fish Tank 10" },
    { l: "Level in tank", v: "21 cm" },
    { l: "Level setpoint", v: "50 cm", box: true },
    { l: "Max speed", v: "35.0 Hz", box: true },
    { l: "Start draining", v: "Off" },
  ],
  "Sorting water": [
    { l: "Sorting water pressure", v: "0.3 bar" },
    { l: "Sorting water pressure setpoint", v: "2.0 bar", box: true },
    { l: "Start vaccination delivery pump", v: "Off" },
  ],
};
function SortingScreen() {
  return (
    <SystemShell title="Sorting" active="Sorting" statusLevel="ok"
      metaIcon="filter" metaLabel="Grading + drain · live"
      mimicIcon="filter" mimicTitle="Sorting · DPT-FHA0 · Building 1"
      mimicCaption="Click equipment for controls · tap a value's trend icon to send it to Trends"
      mimic={<SortingMimic />}
      legend={<ScadaLegend fluids={["proc"]} />}
      param={<ParamTabs tabs={SO_TABS} params={SO_PARAMS} title="Sorting · parameters" />} />
  );
}

/* ───────────────────────── HATCHERY (Building 1) ───────────────────────── */
// Faithful P&ID rebuilt in the RAS-mimic style (shared symbols from ras-mimic.jsx).
// Two symmetric vacuum-degasser / incubation loops (ENS1 top, ENS2 bottom) feeding a
// shared bank of 4 incubation cabinets. Reuses the exact SymPump / SymValve / SymMotor /
// RD / Tag2 / Eq / Flag / SumpBasin / StripperColumn / ModeChip primitives.

/// solid directional check valve (▶) — sits beside the emergency bowtie valve
function HxCheck({ cx, cy, s = 1 }) {
  return <path d={`M${cx - 9 * s},${cy - 9 * s} L${cx + 9 * s},${cy} L${cx - 9 * s},${cy + 9 * s} Z`} fill="#2b3647" />;
}
// small rotameter / flow sight glass (float in line colour: red is for alarms) — on the flush-water inlet
function HxRota({ cx, cy }) {
  return (
    <g aria-hidden="true">
      <circle cx={cx} cy={cy} r={16} fill="var(--sc-fill-lite)" stroke="var(--sc-edge)" strokeWidth="1.6" />
      <circle cx={cx} cy={cy} r={4.5} fill="var(--sc-edge)" />
    </g>
  );
}
// UV-filter body — horizontal lamp chamber, inline on the circulation run, irradiance readout
// inside its frame; mode chip + alarm badge by the shared box rule
function HxUv({ x, y, tag, name, value, mode }) {
  const w = 128, h = 54;
  return (
    <g>
      <Eq tag={tag} title={name} mark={njBoxMark(x, y, w, h)} onClick={() => openEquipment(njBuildEquip(tag, name, "sensor", { primary: { l: "Irradiance", v: value, u: "W/m²" }, readouts: [{ l: "UV irradiance", v: value, u: "W/m²", tag }] }))}>
        <rect className="rasm-box" x={x} y={y} width={w} height={h} rx="6" />
        <line x1={x + 10} y1={y + 8} x2={x + 118} y2={y + 8} stroke="var(--sc-line)" strokeWidth="2" />
        <line x1={x + 10} y1={y + 46} x2={x + 118} y2={y + 46} stroke="var(--sc-line)" strokeWidth="2" />
      </Eq>
      <RD x={x + 8} y={y + 15} w={88} value={value} unit="W/m²" tag={tag} name={name} group="Hatchery" />
      <BoxMarks x={x} y={y} w={w} h={h} tag={tag} mode={mode} name={name} group="Hatchery" trend={false} />
    </g>
  );
}
// incubation cabinet rack — stacked trays with a central spine (the egg cabinets)
function HxCabinet({ x, y, w, h }) {
  const rows = 9, ih = h - 16, gap = ih / rows;
  return (
    <g aria-hidden="true">
      <rect x={x} y={y} width={w} height={h} rx="4" fill="var(--sc-node)" stroke="var(--sc-edge)" strokeWidth="1.6" />
      <rect x={x + 6} y={y + 8} width={w - 12} height={ih} fill="var(--sc-vessel)" stroke="var(--sc-line)" strokeWidth="1" />
      {Array.from({ length: rows }).map((_, i) => (
        <line key={i} x1={x + 6} y1={y + 8 + i * gap} x2={x + w - 6} y2={y + 8 + i * gap} stroke="var(--sc-line)" strokeWidth="1.3" />
      ))}
      <line x1={x + w / 2} y1={y + 8} x2={x + w / 2} y2={y + 8 + ih} stroke="var(--sc-edge)" strokeWidth="3" />
    </g>
  );
}

// Shared grid of the Hatchery sheet. Inlets on the left edge, the two exchanger returns on the
// right edge; each loop's sump feeds a suction header (HX_COL.hdr) that branches to three
// inline pumps (HX_COL.pump). Loop 2 is loop 1 mirrored about the cabinet bank, so both
// degassers sit next to the manifold they feed.
const HX_COL = { fl: 40, fw: 150, rota: 245, sx: 300, sw: 230, sh: 150, agit: 350, hdr: 570, pump: 640, ft: 760, uv: 900, dx: 1100, dw: 94, riser: 1250, fr: 1640 };
// one degasser loop. `r` = the loop's row y's, `c` = per-loop live values.
//   A top-exchanger pump row · B drain-exchanger pump row · C circulation row · D make-up row
function HxLoop({ r, c }) {
  const run = c.running, mode = run ? "A" : "M";
  const open = (t) => () => openEquipment(t);
  const X = HX_COL, sR = X.sx + X.sw, dR = X.dx + X.dw, dcx = X.dx + X.dw / 2;
  const pipes = [
    { k: "raw",   d: `M${X.fl + X.fw},${r.D} H${X.dx}` },                         // make-up → emergency valve → degasser
    { k: "proc",  d: `M${X.fl + X.fw},${r.top} H${X.sx}` },                       // top exchanger → sump
    { k: "raw",   d: `M${X.fl + X.fw},${r.flush} H${X.rota - 16}` },              // flush water → rotameter
    { k: "raw",   d: `M${X.rota + 16},${r.flush} H${X.sx}` },                     //   rotameter → sump
    { k: "proc",  d: `M${sR},${r.B} H${X.hdr}` },                                 // sump → suction header
    { k: "proc",  d: `M${X.hdr},${Math.min(r.A, r.C)} V${Math.max(r.A, r.C)}` },  // suction header
    { k: "proc",  d: `M${X.hdr},${r.C} H${X.dx}` },                               // circ pump → flowmeter → UV → degasser
    { k: "proc",  d: `M${X.hdr},${r.A} H${X.fr}` },                               // top exchanger pump → top exchanger
    { k: "drain", d: `M${X.hdr},${r.B} H${X.fr}` },                               // drain exchanger pump → drain exchanger
    { k: "proc",  d: `M${dR},${r.out} H${X.riser} V${r.bus}` },                   // degasser → cabinet manifold
  ];
  const degRdY = r.down ? r.degY + r.degH + 8 : r.degY - 33;
  return (
    <g>
      {pipes.map((p, i) => <path key={"hp" + r.D + i} d={p.d} className={"rasm-pipe fl-" + p.k} />)}

      {/* inlets (left edge, one column) */}
      <Flag x={X.fl} y={r.D - 17} w={X.fw} label="Make-up water" dir="r" />
      <Flag x={X.fl} y={r.top - 17} w={X.fw} label="Top exchanger" dir="r" />
      <Flag x={X.fl} y={r.flush - 17} w={X.fw} label="Flush water" dir="r" />
      <HxRota cx={X.rota} cy={r.flush} />

      {/* emergency water valve + check valve on the make-up run */}
      <Tag2 x={420} y={r.D - 46} tag={`DPT1-ENS${c.n}-V1`} desc={["Emergency water valve"]} />
      <Unit kind="valve" cx={420} cy={r.D} running={false} tag={`DPT1-ENS${c.n}-V1`} mode="M" name="Emergency water valve"
        title={`Emergency water valve · DPT1-ENS${c.n}-V1`} onClick={open(njBuildEquip(`DPT1-ENS${c.n}-V1`, "Emergency water valve", "valve", { primary: { l: "State", v: "Closed", u: "" } }))} />
      <HxCheck cx={462} cy={r.D} />

      {/* pump sump + agitator (agitator motor sits on the sump lid) */}
      <Eq tag={`DPT1-SMP${c.n}`} title={`Pump sump · DPT1-SMP${c.n}`} onClick={open(`DPT1-SMP${c.n}`)}><SumpBasin x={X.sx} y={r.sumpY} w={X.sw} h={X.sh} /></Eq>
      <Unit kind="motor" cx={X.agit} cy={r.sumpY} running={run} title="Agitator" onClick={open(njBuildEquip(`DPT1-SMP${c.n}-AG1`, "Sump agitator", "motor"))} />
      <RD x={420} y={r.sumpY + 55} value={c.smpLt} unit="cm" tag={`DPT1-SMP${c.n}-LT1`} name="Level pump sump" group="Hatchery" />
      <RD x={420} y={r.sumpY + 95} value={c.smpTt} unit="°C" tag={`DPT1-SMP${c.n}-TT1`} name="Pump sump temperature" group="Hatchery" />
      <Tag2 x={X.sx + X.sw / 2} y={r.sumpY + X.sh + 22} tag={`DPT1-SMP${c.n}`} desc={["Pump sump · level, temperature"]} />

      {/* circulation pump */}
      <RD x={X.pump - 36} y={r.C - 55} value={c.circHz} unit="Hz" tag={`DPT1-SMP${c.n}-PU1`} name="Circulation pump speed" group="Hatchery" />
      <Unit kind="pump" cx={X.pump} cy={r.C} running={run} tag={`DPT1-SMP${c.n}-PU1`} mode={mode} name="Circulation pump" group="Hatchery"
        title={`Circulation pump · DPT1-SMP${c.n}-PU1`} onClick={open(`DPT1-SMP${c.n}-PU1`)} />
      <Tag2 x={X.pump} y={r.C + 38} tag={`DPT1-SMP${c.n}-PU1`} desc={["Circulation pump"]} />

      {/* flow meter (beside the run, not on it) */}
      <Tag2 x={X.ft + 36} y={r.C - 72} tag={`DPT1-SMP${c.n}-FT1`} desc={["Flowmeter sirkulasjon"]} />
      <RD x={X.ft} y={r.C - 40} value={c.flow} unit="l/m" tag={`DPT1-SMP${c.n}-FT1`} name="Circulation flow" group="Hatchery" />

      {/* UV filter */}
      <Tag2 x={X.uv + 64} y={r.C - 50} tag={`DPT1-DUV${c.n}-UV1`} desc={["UV-filter"]} />
      <HxUv x={X.uv} y={r.C - 27} tag={`DPT1-DUV${c.n}-UV1`} name="UV-filter" value={c.uv} mode={mode} />

      {/* vacuum degasser */}
      <Eq tag={`DPT1-STR${c.n}`} title={`Vacuum degasser · DPT1-STR${c.n}`} onClick={open(`DPT1-STR${c.n}`)}><StripperColumn x={X.dx} y={r.degY} w={X.dw} h={r.degH} /></Eq>
      <RD x={dcx - 36} y={degRdY} value={c.str} unit="cm" tag={`DPT1-STR${c.n}-LT1`} name="Level vacuum degasser" group="Hatchery" />
      <Tag2 x={X.dx - 10} y={degRdY + 10} anchor="end" tag={`DPT1-STR${c.n}-LT1`} desc={["Level vacuum degasser"]} />

      {/* heat-exchanger circulation pumps → off-page returns (right edge) */}
      <RD x={X.pump - 36} y={r.A - 55} value={c.topHz} unit="Hz" tag={`DPT1-ENS${c.n}-PU1`} name="Top exchanger pump speed" group="Hatchery" />
      <Unit kind="pump" cx={X.pump} cy={r.A} running={run} tag={`DPT1-ENS${c.n}-PU1`} mode={mode} name="Top exchanger pump" group="Hatchery"
        title={`Top exchanger pump · DPT1-ENS${c.n}-PU1`} onClick={open(`DPT1-ENS${c.n}-PU1`)} />
      <Tag2 x={X.pump} y={r.A + 38} tag={`DPT1-ENS${c.n}-PU1`} desc={["Top exchanger pump"]} />
      <Flag x={X.fr} y={r.A - 17} w={X.fw} label="Top exchanger" dir="r" />

      <RD x={X.pump - 36} y={r.B - 55} value={c.avlHz} unit="Hz" tag={`DPT1-ENS${c.n}-PU2`} name="Drain exchanger pump speed" group="Hatchery" />
      <Unit kind="pump" cx={X.pump} cy={r.B} running={run} tag={`DPT1-ENS${c.n}-PU2`} mode={mode} name="Drain exchanger pump" group="Hatchery"
        title={`Drain exchanger pump · DPT1-ENS${c.n}-PU2`} onClick={open(`DPT1-ENS${c.n}-PU2`)} />
      <Tag2 x={X.pump} y={r.B + 38} tag={`DPT1-ENS${c.n}-PU2`} desc={["Drain exchanger pump"]} />
      <Flag x={X.fr} y={r.B - 17} w={X.fw} label="Drain exchanger" dir="r" />
    </g>
  );
}

function HatcheryMimic() {
  const loop1 = { n: 1, running: false, circHz: "0", flow: "0", uv: "0.1", str: "3.8", smpLt: "0.0", smpTt: "14.4", topHz: "0", avlHz: "0" };
  const loop2 = { n: 2, running: true, circHz: "30", flow: "126", uv: "34.3", str: "60.8", smpLt: "48.0", smpTt: "9.9", topHz: "30", avlHz: "26" };
  // loop rows; loop 2 mirrors loop 1 about y = 520 (the middle of the cabinet bank)
  const R1 = { A: 100, B: 220, C: 340, D: 460, top: 200, flush: 260, sumpY: 150, degY: 290, degH: 190, out: 470, bus: 310, down: true };
  const R2 = { A: 940, B: 820, C: 700, D: 580, top: 780, flush: 840, sumpY: 740, degY: 560, degH: 190, out: 570, bus: 730, down: false };
  // shared cabinet bank: loop 1 feeds the top manifold, loop 2 the bottom one; each drop carries
  // its two isolation valves in series
  const cabX = [1308, 1384, 1460, 1536], cabW = 64, cabY = 420, cabH = 200;
  const last = cabX[cabX.length - 1] + cabW / 2;
  return (
    <svg className="rasm" viewBox="0 0 1830 1040" role="img" aria-label="Hatchery vacuum-degasser process mimic" preserveAspectRatio="xMidYMid meet">
      <path d={`M${HX_COL.riser},${R1.bus} H${last}`} className="rasm-pipe fl-proc" />
      <path d={`M${HX_COL.riser},${R2.bus} H${last}`} className="rasm-pipe fl-proc" />
      <HxLoop r={R1} c={loop1} />
      <HxLoop r={R2} c={loop2} />

      {/* shared incubation cabinet bank */}
      {cabX.map((x, i) => {
        const cx = x + cabW / 2;
        return (
          <g key={"cab" + i}>
            <path d={`M${cx},${R1.bus} V${cabY}`} className="rasm-pipe fl-proc" />
            <path d={`M${cx},${cabY + cabH} V${R2.bus}`} className="rasm-pipe fl-proc" />
            <SymValve cx={cx} cy={R1.bus + 35} vertical running={false} />
            <SymValve cx={cx} cy={R1.bus + 75} vertical running={false} />
            <HxCabinet x={x} y={cabY} w={cabW} h={cabH} />
            <SymValve cx={cx} cy={R2.bus - 75} vertical running={false} />
            <SymValve cx={cx} cy={R2.bus - 35} vertical running={false} />
          </g>
        );
      })}
      <text className="rasm-flag" x={(cabX[0] + last + cabW / 2) / 2} y={R1.bus - 18} textAnchor="middle" style={{ fontWeight: 700 }}>Incubation cabinets</text>
    </svg>
  );
}
const HX_TABS = ["Loop 1", "Loop 2"];
const HX_PARAMS = {
  "Loop 1": [
    { h: "Vacuum degasser · STR1" },
    { l: "Level vacuum degasser", v: "3.8 cm", tag: "DPT1-STR1-LT1", trend: true },
    { l: "High alarm", v: "60.0 cm", box: true }, { l: "Low alarm", v: "2.0 cm", box: true },
    { h: "Pump sump · SMP1" },
    { l: "Level pump sump", v: "0.0 cm", tag: "DPT1-SMP1-LT1", trend: true },
    { l: "Temperature", v: "14.4 °C", tag: "DPT1-SMP1-TT1", trend: true },
    { h: "Circulation" },
    { l: "Circulation pump speed", v: "0 Hz", tag: "DPT1-SMP1-PU1" },
    { l: "Flow", v: "0 l/m", tag: "DPT1-SMP1-FT1", trend: true },
    { l: "UV irradiance", v: "0.1 W/m²", tag: "DPT1-DUV1-UV1", trend: true },
  ],
  "Loop 2": [
    { h: "Vacuum degasser · STR2" },
    { l: "Level vacuum degasser", v: "60.8 cm", tag: "DPT1-STR2-LT1", trend: true },
    { l: "High alarm", v: "60.0 cm", box: true }, { l: "Low alarm", v: "2.0 cm", box: true },
    { h: "Pump sump · SMP2" },
    { l: "Level pump sump", v: "48.0 cm", tag: "DPT1-SMP2-LT1", trend: true },
    { l: "Temperature", v: "9.9 °C", tag: "DPT1-SMP2-TT1", trend: true },
    { h: "Circulation" },
    { l: "Circulation pump speed", v: "30 Hz", tag: "DPT1-SMP2-PU1" },
    { l: "Flow", v: "126 l/m", tag: "DPT1-SMP2-FT1", trend: true },
    { l: "UV irradiance", v: "34.3 W/m²", tag: "DPT1-DUV2-UV1", trend: true },
  ],
};
function HatcheryScreen() {
  return (
    <SystemShell title="Hatchery" active="Hatchery" statusLevel="ok"
      metaIcon="egg" metaLabel="Vacuum degasser loops · live"
      mimicIcon="egg" mimicTitle="Hatchery · DPT1" mimicCaption="Click equipment for controls · tap a value's trend icon to send it to Trends"
      mimic={<HatcheryMimic />}
      legend={<ScadaLegend fluids={["raw", "proc", "drain"]} />}
      param={<ParamTabs tabs={HX_TABS} params={HX_PARAMS} title="Hatchery · parameters" />} />
  );
}

window.__njSystemScreens = Object.assign(window.__njSystemScreens || {}, {
  "Sorting": SortingScreen,
  "Hatchery": HatcheryScreen,
});
Object.assign(window, { SortingScreen, HatcheryScreen, SortingMimic, HatcheryMimic });
