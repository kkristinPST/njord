// ras-dpt2-mimic.jsx — DPT2 RAS process mimic (Sørebøhallen · DPT2 · RAS).
// Follows the DPT2 P&ID: fish-tank inlet → 2 drum filters (each with a backwash pump) → UV plant →
// MBBR bioreactor (2 blowers) → CO₂ stripper (2 fans) → pump sump (2 lift pumps + sensor list) →
// SIX oxygenation columns (kar 7–12): pump → O₂ cone, the cone dosed from the oxygen header through
// its own base + extra dose valves in parallel (as every oxygen cone in the reference is) → fish tanks. Lye dosing joins the filter outlet ahead of the bioreactor.
// Symbols, indicator placement (Unit / njMarks / BoxMarks) and readouts come from ras-mimic.jsx.

function d2Eq(tag, name, kind, extra) { return () => openEquipment(njBuildEquip(tag, name, kind, extra)); }

// the six oxygenation columns, one per fish-tank kar. Column grid: 225 u apart.
const D2_OX = [
  { cx: 600,  n: 1, kar: 7,  hz: 41, bar: 1.9, open: true },
  { cx: 825,  n: 2, kar: 8,  hz: 41, bar: 1.8, open: false },
  { cx: 1050, n: 3, kar: 9,  hz: 36, bar: 1.5, open: true },
  { cx: 1275, n: 4, kar: 10, hz: 25, bar: 0.8, open: false },
  { cx: 1500, n: 5, kar: 11, hz: 26, bar: 1.0, open: true },
  { cx: 1725, n: 6, kar: 12, hz: 29, bar: 1.1, open: false },
];
// rows of the oxygenation section
const D2_Y = { feed: 640, pump: 700, cone: 850, coll: 930, o2: 1000 };
const D2_CONE_S = 1, D2_CONE_TOP = D2_Y.cone - 22.6 * D2_CONE_S, D2_CONE_BOT = D2_Y.cone + 22.5 * D2_CONE_S;
const D2_VALVE_DX = 60, D2_O2_DX = 105;   // dose valves and O₂ branch riser, right of the cone
const D2_EXTRA_Y = D2_Y.cone + 45, D2_MERGE_DX = 18;   // extra dose valve row; its branch rejoins the base branch

// drum filter box (64×58, motor inside) with its indicators placed by the shared rule
function D2Drum({ x, y, tag, name, onClick, dir }) {
  const w = 64, h = 58, cx = x + w / 2, cy = y + h / 2, m = njMarks(cx, cy, w / 2, h / 2);
  return (
    <g className="rasm-unit">
      <Eq tag={tag} title={name} mark={m.mark} onClick={onClick}>
        <rect className="rasm-box" x={x} y={y} width={w} height={h} rx="4" />
        <SymMotor cx={cx} cy={cy} s={0.7} running={false} dir={dir} />
      </Eq>
      <ModeChip tag={tag} x={m.chip[0]} y={m.chip[1]} mode="A" />
      <SymTrend cx={m.trend[0]} cy={m.trend[1]} tag={tag} name={name} group="Filter" running={false} />
    </g>
  );
}

// blower cabinet (fan on top, speed readout in the cabinet face), indicators via BoxMarks
function D2Blower({ cx, n, temp, hz, running, dir }) {
  const x = cx - 33, y = 150, w = 66, h = 86, tag = "DPT2-AEB0-BM" + n, name = "Blower " + n + " MBBR";
  return (
    <React.Fragment>
      <Tag2 x={cx} y={70} tag={tag + "-TT1"} desc={["Blower cabinet", "temperature " + n]} />
      <RD x={cx - 36} y={108} value={temp} unit="°C" tag={tag + "-TT1"} name={"Blower cabinet temp " + n} group="MBBR" />
      <Eq tag={tag} title={name} mark={njBoxMark(x, y, w, h)} onClick={() => openEquipment("DPT2-AEB0-BL1")}>
        <rect className="rasm-cab" x={x} y={y} width={w} height={h} rx="4" />
        <SymFan cx={cx} cy={178} running={running} dir={dir} />
      </Eq>
      <RD x={cx - 26} y={206} w={52} h={24} value={hz} unit="Hz" tag={tag} name={name + " speed"} group="MBBR" />
      <BoxMarks x={x} y={y} w={w} h={h} tag={tag} mode="A" name={name} group="MBBR" running={running} />
      <Tag2 x={cx + 10} y={270} anchor="start" tag={tag} desc={[name]} />
    </React.Fragment>
  );
}

function D2OxCol({ cx, n, kar, hz, bar, open }) {
  const tag = "DPT2-DOX" + n, vx = cx + D2_VALVE_DX;
  const pname = "Oxygenation pump tank " + kar;
  return (
    <g>
      {/* pump, in line on the drop from the feed header; label + speed to its right */}
      <Unit kind="pump" cx={cx} cy={D2_Y.pump} running dir="d" tag={tag + "-PU1"} mode="A" name={pname} group="Oxygenation"
        onClick={d2Eq(tag + "-PU1", pname, "pump", { primary: { l: "Speed", v: String(hz), u: "Hz" },
          readouts: [{ l: "Speed", v: String(hz), u: "Hz", tag: tag + "-PU1" }], setpoints: [{ key: "s", l: "Speed setpoint", v: hz, u: "Hz", step: 0.5, min: 0, max: 60 }],
          trend: { label: "Pump speed", base: hz, amp: 3, seed: n + 0.5, unit: "Hz", hi: 60 } })} />
      <Tag2 x={cx + 50} y={D2_Y.pump - 10} anchor="start" tag={tag + "-PU1"} desc={["Oxygenation pump", "tank " + kar]} />
      <RD x={cx + 50} y={D2_Y.pump + 24} value={String(hz)} unit="Hz" tag={tag + "-PU1"} name={pname + " speed"} group="Oxygenation" />

      {/* O₂ cone; pressure readout to its left */}
      <Eq tag={tag + "-PT1"} title={"O₂ cone tank " + kar} mark={[cx - 14, D2_Y.cone + 20]} onClick={d2Eq(tag + "-PT1", "O₂ cone tank " + kar, "vessel", { primary: { l: "Cone pressure", v: bar.toFixed(1), u: "bar" }, canStartStop: false, noMode: true,
        trend: { label: "Cone pressure", base: bar, amp: 0.15, seed: n + 1.2, unit: "bar", hi: 6 },
        limits: [{ l: "Cone pressure · DOX" + n + "-PT1", v: "3.0", u: "bar", hi: 3, lo: 0, step: 0.1 }] })}>
        <SymCone cx={cx} cy={D2_Y.cone} s={D2_CONE_S} />
      </Eq>
      <Tag2 x={cx - 76} y={D2_Y.cone - 60} tag={tag + "-PT1"} desc={["Pressure in", "O₂ cone " + kar]} />
      <RD x={cx - 112} y={D2_Y.cone - 12} value={bar.toFixed(1)} unit="bar" tag={tag + "-PT1"} name={"Cone pressure tank " + kar} group="Oxygenation" />

      {/* base + extra dose valves in parallel on horizontal O₂ branches into the cone's shoulder */}
      <Tag2 x={vx} y={D2_Y.cone - 50} desc={["Base / extra", "dose valves"]} />
      <Unit kind="valve" cx={vx} cy={D2_Y.cone} running={open} tag={tag + "-SV1"} mode="A" name={"Base dose valve tank " + kar}
        onClick={d2Eq(tag + "-SV1", "Base dose valve tank " + kar, "valve", { primary: { l: "Opening", v: open ? "100" : "0", u: "%" }, readouts: [{ l: "Valve opening", v: open ? "100" : "0", u: "%", tag: tag + "-SV1" }] })} />
      <Unit kind="valve" cx={vx} cy={D2_EXTRA_Y} running={false} tag={tag + "-SV2"} mode="A" name={"Extra dose valve tank " + kar}
        onClick={d2Eq(tag + "-SV2", "Extra dose valve tank " + kar, "valve", { primary: { l: "Opening", v: "0", u: "%" }, status: "low", readouts: [{ l: "Valve opening", v: "0", u: "%", tag: tag + "-SV2" }] })} />
    </g>
  );
}

const D2_SUMP_LIST = [
  { v: "2.4", u: "mVs", tag: "DPT2-SMP-PT1", d: "Fish tank pressure" },
  { v: "11.6", u: "°C", tag: "DPT2-SMP0-TT1", d: "Pump sump temperature" },
  { v: "5", u: "mg/L", tag: "DPT2-SMP0-QT1", d: "CO₂ in pump sump" },
  { v: "97.0", u: "%", tag: "DPT2-SMP0-OT1", d: "O₂ in pump sump" },
  { v: "7.4", u: "pH", tag: "DPT2-SMP0-QT3", d: "pH 1 in pump sump" },
  { v: "7.4", u: "pH", tag: "DPT2-SMP0-QT4", d: "pH 2 in pump sump" },
  { v: "302", u: "cm", tag: "DPT2-SMP0-LT1", d: "Level in pump sump" },
];

function Dpt2RasMimic() {
  const open = (t) => () => openEquipment(t);
  const Y = D2_Y, last = D2_OX[D2_OX.length - 1].cx;
  const colPipes = D2_OX.map((c) => [
    { k: "proc", d: `M${c.cx},${Y.feed} V${D2_CONE_TOP + 1}` },                       // feed header → pump → cone top
    { k: "proc", d: `M${c.cx},${D2_CONE_BOT - 1} V${Y.coll}` },                       // cone outlet → collector
    { k: "o2",   d: `M${c.cx + D2_O2_DX},${Y.o2} V${Y.cone} H${c.cx + 6}` },           // O₂ header → base dose valve → cone shoulder
    { k: "o2",   d: `M${c.cx + D2_O2_DX},${D2_EXTRA_Y} H${c.cx + D2_MERGE_DX} V${Y.cone}` }, // extra dose valve, in parallel
  ]).flat();
  return (
    <svg className="rasm" viewBox="0 0 2000 1060" role="group" aria-label="DPT2 RAS process mimic" preserveAspectRatio="xMidYMid meet">
      {/* pipes */}
      {[
        // fish-tank inlet → feed riser between the two drum filters (enters each from the middle)
        { k: "proc",  d: "M150,420 H332" }, { k: "proc", d: "M332,329 V511" },
        // backwash pumps → their drum filter's spray line (suction off-sheet)
        { k: "drain", d: "M200,300 H300" }, { k: "drain", d: "M200,540 H300" },
        // drum filter outlets → collector → UV plant → bioreactor
        { k: "proc",  d: "M364,300 H420 V540 H364" }, { k: "proc", d: "M420,420 H930" },
        // lye: supply → pump 1 → filter outlet line; pump 2 in parallel
        { k: "chem",  d: "M150,750 H450 V420" }, { k: "chem", d: "M158,750 V850 H450 V750" },
        // blowers → bioreactor (process air)
        { k: "gas",   d: "M990,236 V330" }, { k: "gas", d: "M1150,236 V330" },
        // bioreactor → stripper → pump sump
        { k: "proc",  d: "M1230,420 H1260" }, { k: "proc", d: "M1420,420 H1460" },
        // CO₂ fans ← stripper (off-gas)
        { k: "gas",   d: "M1280,250 V365" }, { k: "gas", d: "M1400,250 V365" },
        // pump sump → fish tanks (top right)
        { k: "proc",  d: "M1580,360 V307 H1850" },
        // pump sump → oxygenation feed header
        { k: "proc",  d: `M1580,480 V${Y.feed}` }, { k: "proc", d: `M${D2_OX[0].cx},${Y.feed} H${last}` },
        // cone collector → fish tanks (bottom right)
        { k: "proc",  d: `M${D2_OX[0].cx},${Y.coll} H1850` },
        // oxygen supply header under the columns
        { k: "o2",    d: `M150,${Y.o2} H${last + D2_O2_DX}` },
      ].concat(colPipes).map((p, i) => <path key={"p" + i} d={p.d} className={"rasm-pipe fl-" + p.k} />)}

      {/* ───── inlets (left edge) ───── */}
      <Flag x={40} y={403} w={110} label="Fish tanks" dir="r" />
      <Flag x={40} y={733} w={110} label="Lye" dir="r" />
      <Flag x={40} y={Y.o2 - 17} w={110} label="Oxygen" dir="r" />

      {/* ───── FILTER / BACKWASH ───── */}
      <Tag2 x={236} y={350} tag="DPT2-FIL0-LT1" desc={["Level before filter"]} />
      <RD x={200} y={382} value="59" unit="cm" tag="DPT2-FIL0-LT1" name="Level before filter" group="Filter" />

      <Tag2 x={200} y={214} tag="DPT2-FIL0-PU1" desc={["Backwash pump filter 1"]} />
      <RD x={164} y={244} value="0" unit="Hz" tag="DPT2-FIL0-PU1" name="Backwash pump filter 1 speed" group="Filter" />
      <Unit kind="pump" cx={200} cy={300} running={false} dir="r" tag="DPT2-FIL0-PU1" mode="A" name="Backwash pump filter 1" group="Filter"
        onClick={d2Eq("DPT2-FIL0-PU1", "Backwash pump filter 1", "pump", { primary: { l: "Speed", v: "0", u: "Hz" }, status: "low", readouts: [{ l: "Speed", v: "0", u: "Hz", tag: "DPT2-FIL0-PU1" }] })} />

      <Unit kind="pump" cx={200} cy={540} running={false} dir="r" tag="DPT2-FIL0-PU2" mode="A" name="Backwash pump filter 2" group="Filter"
        onClick={d2Eq("DPT2-FIL0-PU2", "Backwash pump filter 2", "pump", { primary: { l: "Speed", v: "0", u: "Hz" }, status: "low", readouts: [{ l: "Speed", v: "0", u: "Hz", tag: "DPT2-FIL0-PU2" }] })} />
      <RD x={164} y={575} value="0" unit="Hz" tag="DPT2-FIL0-PU2" name="Backwash pump filter 2 speed" group="Filter" />
      <Tag2 x={200} y={620} tag="DPT2-FIL0-PU2" desc={["Backwash pump filter 2"]} />

      <Tag2 x={332} y={206} tag="DPT2-FIL1-FE1" desc={["Drum filter 1"]} />
      <RD x={296} y={236} value="0" unit="Hz" tag="DPT2-FIL1-FE1" name="Drum filter 1 speed" group="Filter" />
      <D2Drum x={300} y={271} tag="DPT2-FIL1-FE1" name="Drum filter 1" dir="r" onClick={open("DPT2-FIL0")} />

      <D2Drum x={300} y={511} tag="DPT2-FIL2-FE1" name="Drum filter 2" dir="r" onClick={open("DPT2-FIL0")} />
      <RD x={296} y={585} value="0" unit="Hz" tag="DPT2-FIL2-FE1" name="Drum filter 2 speed" group="Filter" />
      <Tag2 x={332} y={625} tag="DPT2-FIL2-FE1" desc={["Drum filter 2"]} />

      {/* ───── drum filter outlet → UV plant → bioreactor ───── */}
      <Tag2 x={500} y={338} tag="DPT2-FIL0-QT1" desc={["Outlet turbidity"]} />
      <RD x={464} y={368} value="0.45" unit="NTU" tag="DPT2-FIL0-QT1" name="Outlet turbidity" group="Filter" />
      <Tag2 x={660} y={338} tag="DPT2-UVA0-RT1" desc={["UV plant · lamp 3 runtime"]} />
      <RD x={624} y={368} value="8 760" unit="h" tag="DPT2-UVA0-RT1" name="UV lamp 3 runtime" group="UV plant" />
      <Eq tag="DPT2-UVA0" title="UV plant" onClick={d2Eq("DPT2-UVA0", "UV plant", "drumfilter", { primary: { l: "Flow", v: "82", u: "L/s" }, readouts: [{ l: "Flow through UV", v: "82", u: "L/s", tag: "DPT2-UVA0-FT1" }, { l: "Lamp 3 runtime", v: "8 760", u: "h", tag: "DPT2-UVA0-RT1" }] })}>
        <WtUvReactor x={600} y={400} />
      </Eq>
      <RD x={624} y={456} value="82" unit="L/s" tag="DPT2-UVA0-FT1" name="Flow through UV" group="UV plant" />
      <Tag2 x={660} y={500} tag="DPT2-UVA0-FT1" desc={["Flow through UV"]} />

      {/* ───── LYE DOSING ───── */}
      <Tag2 x={215} y={670} tag="DPT2-DNA0-PU1" desc={["Lye pump 1"]} />
      <RD x={179} y={697} value="4.4" unit="l/h" tag="DPT2-DNA0-PU1" name="Lye pump 1 rate" group="Lye Dosing" />
      <Unit kind="pump" cx={215} cy={750} running dir="r" tag="DPT2-DNA0-PU1" mode="M" name="Lye pump 1" group="Lye Dosing"
        onClick={d2Eq("DPT2-DNA0-PU1", "Lye pump 1", "pump", { primary: { l: "Rate", v: "4.4", u: "l/h" }, readouts: [{ l: "Dosing rate", v: "4.4", u: "l/h", tag: "DPT2-DNA0-PU1" }], setpoints: [{ key: "r", l: "Dosing rate setpoint", v: 4.4, u: "l/h", step: 0.1, min: 0, max: 60 }], trend: { label: "Dosing rate", base: 4.4, amp: 0.5, seed: 2.1, unit: "l/h", hi: 60 } })} />
      <Unit kind="pump" cx={215} cy={850} running={false} dir="r" tag="DPT2-DNA0-PU2" mode="M" name="Lye pump 2" group="Lye Dosing"
        onClick={d2Eq("DPT2-DNA0-PU2", "Lye pump 2", "pump", { primary: { l: "Rate", v: "0.0", u: "l/h" }, status: "low", readouts: [{ l: "Dosing rate", v: "0.0", u: "l/h", tag: "DPT2-DNA0-PU2" }] })} />
      <RD x={179} y={880} value="0.0" unit="l/h" tag="DPT2-DNA0-PU2" name="Lye pump 2 rate" group="Lye Dosing" />
      <Tag2 x={215} y={925} tag="DPT2-DNA0-PU2" desc={["Lye pump 2"]} />

      {/* ───── MBBR / BIOREACTOR ───── */}
      <D2Blower cx={990} n={1} temp="24.8" hz="45" running dir="d" />
      <D2Blower cx={1150} n={2} temp="19.9" hz="0" running={false} dir="d" />
      <Eq tag="DPT2-AEB0-BL1" title="Bioreactor (MBBR)" onClick={open("DPT2-AEB0-BL1")}><Bioreactor x={930} y={330} w={300} h={180} /></Eq>
      <RD x={1044} y={356} value="261" unit="cm" tag="DPT2-AEB0-LT1" name="Level in bioreactor" group="MBBR" />
      <Tag2 x={1080} y={400} tag="DPT2-AEB0-LT1" desc={["Level in bioreactor"]} />

      {/* ───── CO₂ STRIPPER ───── */}
      <Tag2 x={1280} y={130} tag="DPT2-STR0-AV1" desc={["CO₂-fan 1"]} />
      <RD x={1244} y={160} value="50" unit="Hz" tag="DPT2-STR0-AV1" name="CO₂-fan 1 speed" group="CO₂ Stripper" />
      <Unit kind="fan" cx={1280} cy={230} running dir="u" tag="DPT2-STR0-AV1" mode="A" name="CO₂-fan 1" group="CO₂ Stripper" onClick={open("DPT2-STR0-FAN")} />
      <Tag2 x={1400} y={130} tag="DPT2-STR0-AV2" desc={["CO₂-fan 2"]} />
      <RD x={1364} y={160} value="50" unit="Hz" tag="DPT2-STR0-AV2" name="CO₂-fan 2 speed" group="CO₂ Stripper" />
      <Unit kind="fan" cx={1400} cy={230} running dir="u" tag="DPT2-STR0-AV2" mode="A" name="CO₂-fan 2" group="CO₂ Stripper" onClick={open("DPT2-STR0-FAN")} />

      <Eq tag="DPT2-STR0-FAN" title="CO₂ stripper" onClick={open("DPT2-STR0-FAN")}><StripperColumn x={1260} y={365} w={160} h={110} /></Eq>
      <RD x={1296} y={490} value="−24.6" unit="mbar" tag="DPT2-STR1-PT1" name="Vacuum in CO₂ stripping" group="CO₂ Stripper" />
      <Tag2 x={1340} y={535} tag="DPT2-STR1-PT1" desc={["Vacuum in CO₂ stripping"]} />

      {/* ───── PUMP SUMP ───── */}
      <Eq title="Pump sump" onClick={open("DPT2-SMP0")}><SumpBasin x={1460} y={360} w={240} h={120} /></Eq>
      <RD x={1484} y={367} value="0" unit="Hz" tag="DPT2-SMP0-PU1" name="Lift pump 1 speed" group="Pump Sump" />
      <Unit kind="pump" cx={1520} cy={430} running={false} dir="u" tag="DPT2-SMP0-PU1" mode="A" name="Lift pump 1" group="Pump Sump"
        onClick={d2Eq("DPT2-SMP0-PU1", "Lift pump 1", "pump", { primary: { l: "Speed", v: "0", u: "Hz" }, status: "low", readouts: [{ l: "Speed", v: "0", u: "Hz", tag: "DPT2-SMP0-PU1" }] })} />
      <Tag2 x={1520} y={497} tag="DPT2-SMP0-PU1" desc={["Lift pump 1"]} />
      <RD x={1604} y={367} value="36" unit="Hz" tag="DPT2-SMP0-PU2" name="Lift pump 2 speed" group="Pump Sump" />
      <Unit kind="pump" cx={1640} cy={430} running dir="u" tag="DPT2-SMP0-PU2" mode="A" name="Lift pump 2" group="Pump Sump"
        onClick={d2Eq("DPT2-SMP0-PU2", "Lift pump 2", "pump", { primary: { l: "Speed", v: "36", u: "Hz" }, readouts: [{ l: "Speed", v: "36", u: "Hz", tag: "DPT2-SMP0-PU2" }], setpoints: [{ key: "s", l: "Speed setpoint", v: 36, u: "Hz", step: 0.5, min: 0, max: 60 }], trend: { label: "Pump speed", base: 36, amp: 4, seed: 1.7, unit: "Hz", hi: 60 } })} />
      <Tag2 x={1640} y={497} tag="DPT2-SMP0-PU2" desc={["Lift pump 2"]} />

      {/* pump sump sensors: one list right of the sump */}
      {D2_SUMP_LIST.map((s, i) => {
        const y = 340 + i * 38;
        return (
          <g key={s.tag}>
            <RD x={1725} y={y} value={s.v} unit={s.u} tag={s.tag} name={s.d} group="Pump Sump" />
            <Tag2 x={1830} y={y + 10} anchor="start" tag={s.tag} desc={[s.d]} />
          </g>
        );
      })}

      {/* ───── outlets (right edge) ───── */}
      <Flag x={1850} y={290} w={110} label="Fish tanks" dir="r" />
      <Flag x={1850} y={Y.coll - 17} w={110} label="Fish tanks" dir="r" />

      {/* ───── OXYGENATION (kar 7–12) ───── */}
      {D2_OX.map((c) => <D2OxCol key={c.n} {...c} />)}
    </svg>
  );
}

window.Dpt2RasMimic = Dpt2RasMimic;

Object.assign(window, { Dpt2RasMimic });
