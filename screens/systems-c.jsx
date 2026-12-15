// systems-c.jsx — three previously-placeholder Navigation systems (Building 2 · Support systems),
// rebuilt as faithful P&ID process mimics that REUSE the RAS symbol set + styling
// (SymPump / SymValve / RD readouts / ModeChip / SymTrend / Tag2 / Flag / SumpBasin, the
// `rasm` svg + `rasm-pipe` connectors, the gridded `rasm-body` card, the run/stop legend and
// the fullscreen SCADA view) — but each follows its OWN process. Symbols come from
// screens/ras-mimic.jsx (loaded first, exported on window); ScadaZoom from lib/scada.jsx.
// Each screen self-registers into window.__njSystemScreens under its FACILITY label.

function scEq(tag, name, kind, extra) { return () => openEquipment(njBuildEquip(tag, name, kind, extra)); }

/* ───────── local vessels (drawn in the RAS vessel language: sc-* tokens) ───────── */
// vertical storage tank with proportional water fill
function ScTank({ x, y, w, h, fill = 0.6 }) {
  const wh = Math.max(0, (h - 12) * fill);
  return (
    <g aria-hidden="true">
      <rect x={x} y={y} width={w} height={h} rx="8" fill="var(--sc-vessel)" stroke="var(--sc-edge)" strokeWidth="1.4" />
      <rect x={x + 6} y={y + h - 6 - wh} width={w - 12} height={wh} rx="3" fill="var(--sc-water)" opacity="0.55" />
      <line x1={x} y1={y + h - 6 - wh} x2={x + w} y2={y + h - 6 - wh} stroke="var(--sc-line)" strokeWidth="1.2" strokeDasharray="4 4" />
    </g>
  );
}
// shell-and-tube heat exchanger — shell with tube-bundle hatch + end nozzles
function ScHX({ x, y, w, h }) {
  return (
    <g aria-hidden="true">
      <rect x={x} y={y} width={w} height={h} rx="12" fill="var(--sc-vessel)" stroke="var(--sc-edge)" strokeWidth="1.4" />
      <rect x={x + 10} y={y + 14} width={w - 20} height={h - 28} rx="4" fill="var(--sc-node)" stroke="var(--sc-line)" strokeWidth="1" />
      {Array.from({ length: 6 }).map((_, i) => (
        <line key={i} x1={x + 14} y1={y + 24 + i * ((h - 48) / 5)} x2={x + w - 14} y2={y + 24 + i * ((h - 48) / 5)} stroke="var(--sc-line)" strokeWidth="1.3" />
      ))}
    </g>
  );
}
// small digital float / level-switch indicator (label + status dot)
function ScSwitch({ x, y, label, level = "ok", anchor = "start" }) {
  const dot = (SEV[level] || SEV.ok).dot;
  return (
    <g aria-hidden="true">
      <circle cx={x} cy={y} r="9" fill="var(--sc-node)" stroke="var(--slate-300)" strokeWidth="1.4" />
      <circle cx={x} cy={y} r="4.5" fill={dot} />
      <text className="rasm-desc" x={anchor === "end" ? x - 16 : x + 16} y={y + 4} textAnchor={anchor}>{label}</text>
    </g>
  );
}

/* ───────── shared pump block: the standard Unit (chip / badge / run-trend by the shared rule),
   its value readout above and tag + name below ───────── */
function ScPump({ cx, cy, tag, name, group, value, unit = "Hz", running, mode = "A", onClick }) {
  return (
    <g>
      <Unit kind="pump" cx={cx} cy={cy} running={running} tag={tag} mode={mode} name={name} group={group} onClick={onClick} />
      <RD x={cx - 36} y={cy - 55} value={value} unit={unit} tag={tag} name={name + " " + (unit === "l/h" ? "rate" : "speed")} group={group} />
      <Tag2 x={cx} y={cy + 38} tag={tag} desc={[name]} />
    </g>
  );
}

/* ───────────────────────── LYE DOSING ───────────────────────── */
// Lye inlet → lye tank (filled from the top) → outlet header, which splits into one sub-header per
// dosing skid → 2 metering pumps per skid → DPT3 / DPT4 pump sumps (topology as the reference).
const LYE_PIPES = [
  { k: "chem", d: "M136,230 H300 V280" },  // inlet → tank top
  { k: "chem", d: "M420,420 H600" },       // tank outlet → main header
  { k: "chem", d: "M600,260 V580" },       // main header
  { k: "chem", d: "M600,260 H740" },       //   → skid 1 sub-header
  { k: "chem", d: "M600,580 H740" },       //   → skid 2 sub-header
  { k: "chem", d: "M740,180 V340" },       // skid 1 sub-header
  { k: "chem", d: "M740,500 V660" },       // skid 2 sub-header
  { k: "chem", d: "M740,180 H1210" },      // skid 1 pump 1 → DPT3 sump
  { k: "chem", d: "M740,340 H1210" },      // skid 1 pump 2 → DPT3 sump
  { k: "chem", d: "M740,500 H1210" },      // skid 2 pump 1 → DPT4 sump
  { k: "chem", d: "M740,660 H1210" },      // skid 2 pump 2 → DPT4 sump
];
function LyeMimic() {
  return (
    <svg className="rasm" viewBox="0 0 1400 760" role="img" aria-label="Lye dosing process mimic" preserveAspectRatio="xMidYMid meet">
      {LYE_PIPES.map((p, i) => <path key={"p" + i} d={p.d} className={"rasm-pipe fl-" + p.k} />)}

      <Flag x={40} y={213} label="Lye" dir="r" />

      {/* lye tank */}
      <Eq tag="CHM0-DNA0-LT1" title="Lye tank" onClick={scEq("CHM0-DNA0-LT1", "Lye Tank", "vessel", { primary: { l: "Level", v: "65.8", u: "%" }, canStartStop: false, noMode: true,
        readouts: [{ l: "Volume", v: "9.6", u: "m³" }, { l: "Level", v: "118", u: "cm", tag: "CHM0-DNA0-LT1" }, { l: "Level", v: "65.8", u: "%" }],
        trend: { label: "Lye tank level", base: 66, amp: 8, seed: 1.6, unit: "%", hi: 95, lo: 10 },
        limits: [{ l: "Lye tank level · DNA0-LT1", v: "95.0", u: "%", hi: 95, lo: 10, step: 1 }] })}>
        <ScTank x={250} y={280} w={170} h={240} fill={0.658} />
      </Eq>
      <RD x={299} y={430} value="65.8" unit="%" tag="CHM0-DNA0-LT1" name="Lye tank level" group="Lye Dosing" />
      <Tag2 x={335} y={548} tag="CHM0-DNA0-LT1" desc={["Lye tank"]} />
      <ScSwitch x={444} y={300} label="High level · tank" />
      <ScSwitch x={444} y={500} label="High level · bund" />
      <ScSwitch x={258} y={620} label="Liquid in lye dosing cabinet" level="ok" />

      {/* lye-room temperature */}
      <Tag2 x={720} y={96} tag="CHM0-DNA0-TT1" desc={["Lye room temperature"]} />
      <RD x={684} y={120} value="13.9" unit="°C" tag="CHM0-DNA0-TT1" name="Lye room temperature" group="Lye Dosing" />

      {/* metering pumps → pump sumps */}
      <ScPump cx={880} cy={180} tag="CHM0-DNA1-PU1" name="Dosing pump 1-1" group="Lye Dosing" value="0.0" unit="l/h" running={false} mode="M"
        onClick={scEq("CHM0-DNA1-PU1", "Dosing Pump 1-1 · lye", "pump", { primary: { l: "Rate", v: "0.0", u: "l/h" }, status: "low",
          readouts: [{ l: "Dosing rate", v: "0.0", u: "l/h", tag: "CHM0-DNA1-PU1" }], setpoints: [{ key: "r", l: "Dosing rate setpoint", v: 0, u: "l/h", step: 0.1, min: 0, max: 60 }] })} />
      <ScPump cx={880} cy={340} tag="CHM0-DNA1-PU2" name="Dosing pump 1-2" group="Lye Dosing" value="6.2" unit="l/h" running mode="M"
        onClick={scEq("CHM0-DNA1-PU2", "Dosing Pump 1-2 · lye", "pump", { primary: { l: "Rate", v: "6.2", u: "l/h" },
          readouts: [{ l: "Dosing rate", v: "6.2", u: "l/h", tag: "CHM0-DNA1-PU2" }], setpoints: [{ key: "r", l: "Dosing rate setpoint", v: 6.2, u: "l/h", step: 0.1, min: 0, max: 60 }],
          trend: { label: "Dosing rate", base: 6.2, amp: 0.8, seed: 2.1, unit: "l/h", hi: 60 } })} />
      <ScPump cx={880} cy={500} tag="CHM0-DNA2-PU1" name="Dosing pump 2-1" group="Lye Dosing" value="5.6" unit="l/h" running mode="M"
        onClick={scEq("CHM0-DNA2-PU1", "Dosing Pump 2-1 · lye", "pump", { primary: { l: "Rate", v: "5.6", u: "l/h" },
          readouts: [{ l: "Dosing rate", v: "5.6", u: "l/h", tag: "CHM0-DNA2-PU1" }], setpoints: [{ key: "r", l: "Dosing rate setpoint", v: 5.6, u: "l/h", step: 0.1, min: 0, max: 60 }],
          trend: { label: "Dosing rate", base: 5.6, amp: 0.7, seed: 3.3, unit: "l/h", hi: 60 } })} />
      <ScPump cx={880} cy={660} tag="CHM0-DNA2-PU2" name="Dosing pump 2-2" group="Lye Dosing" value="0.0" unit="l/h" running={false} mode="M"
        onClick={scEq("CHM0-DNA2-PU2", "Dosing Pump 2-2 · lye", "pump", { primary: { l: "Rate", v: "0.0", u: "l/h" }, status: "low",
          readouts: [{ l: "Dosing rate", v: "0.0", u: "l/h", tag: "CHM0-DNA2-PU2" }], setpoints: [{ key: "r", l: "Dosing rate setpoint", v: 0, u: "l/h", step: 0.1, min: 0, max: 60 }] })} />

      <Flag x={1210} y={163} w={150} label="DPT3 pump sump" dir="r" />
      <Flag x={1210} y={323} w={150} label="DPT3 pump sump" dir="r" />
      <Flag x={1210} y={483} w={150} label="DPT4 pump sump" dir="r" />
      <Flag x={1210} y={643} w={150} label="DPT4 pump sump" dir="r" />
    </svg>
  );
}

/* ─────────────────────── SEAWATER EXCHANGE ─────────────────────── */
// Counter-flow exchanger. Inputs on the left edge (seawater in, glycol returns from the heat
// pumps), outputs on the right edge (glycol supply to the heat pumps, seawater back to sea).
// Seawater → seawater pump → exchanger → sea; glycol returns DPT3 + DPT4 merge → exchanger →
// glycol pump → split to heat pumps DPT3 / DPT4.
const SWE_PIPES = [
  { k: "brine",  d: "M190,200 H520" },             // seawater supply → pump → exchanger
  { k: "brine",  d: "M660,370 H1310" },            // exchanger → sea
  { k: "glycol", d: "M660,200 H1150" },            // exchanger → glycol pump → split
  { k: "glycol", d: "M1150,200 V140 H1310" },      //   → heat pump DPT3
  { k: "glycol", d: "M1150,200 V260 H1310" },      //   → heat pump DPT4
  { k: "glycol", d: "M190,370 H520" },             // glycol return DPT3 → exchanger
  { k: "glycol", d: "M190,430 H420 V370" },        // glycol return DPT4 → merges into DPT3 return
];
function SweMimic() {
  const FW = 150;
  return (
    <svg className="rasm" viewBox="0 0 1500 490" role="img" aria-label="Seawater exchange process mimic" preserveAspectRatio="xMidYMid meet">
      {SWE_PIPES.map((p, i) => <path key={"p" + i} d={p.d} className={"rasm-pipe fl-" + p.k} />)}

      {/* inputs — left edge */}
      <Flag x={40} y={183} w={FW} label="Seawater" dir="r" />
      <Flag x={40} y={353} w={FW} label="Heat pump DPT3" dir="r" />
      <Flag x={40} y={413} w={FW} label="Heat pump DPT4" dir="r" />

      {/* seawater pump */}
      <ScPump cx={300} cy={200} tag="DPT0-ENS0-PU1" name="Seawater pump" group="Seawater Exchange" value="45" unit="Hz" running
        onClick={scEq("DPT0-ENS0-PU1", "Seawater Pump · exchange to heat-pump cooling circuit", "pump", { primary: { l: "Speed", v: "45", u: "Hz" },
          readouts: [{ l: "Speed", v: "45", u: "Hz", tag: "DPT0-ENS0-PU1" }, { l: "Pressure before exch.", v: "0.9", u: "bar", tag: "DPT0-ENS0-PT1" }],
          setpoints: [{ key: "s", l: "Speed setpoint", v: 45, u: "Hz", step: 0.5, min: 0, max: 60 }],
          trend: { label: "Pump speed", base: 45, amp: 4, seed: 1.2, unit: "Hz", hi: 60 } })} />

      {/* seawater-side pressure sensors: before the exchanger on the supply, after it on the sea run */}
      <Tag2 x={440} y={110} tag="DPT0-ENS0-PT1" desc={["Pressure before exchanger"]} />
      <RD x={404} y={145} value="0.9" unit="bar" tag="DPT0-ENS0-PT1" name="Seawater pressure before exchanger" group="Seawater Exchange" />
      <RD x={720} y={386} value="0.0" unit="bar" tag="DPT0-ENS0-PT2" name="Seawater pressure after exchanger" group="Seawater Exchange" />
      <Tag2 x={756} y={434} tag="DPT0-ENS0-PT2" desc={["Pressure after exchanger"]} />

      {/* heat exchanger */}
      <Eq tag="DPT0-ENS0-HX1" title="Seawater / glycol heat exchanger" onClick={scEq("DPT0-ENS0-HX1", "Seawater / Glycol Heat Exchanger", "vessel", { primary: { l: "Glycol out", v: "2.5", u: "bar" }, canStartStop: false, noMode: true,
        readouts: [{ l: "Seawater in", v: "0.9", u: "bar", tag: "DPT0-ENS0-PT1" }, { l: "Seawater out", v: "0.0", u: "bar", tag: "DPT0-ENS0-PT2" }, { l: "Glycol circuit", v: "2.5", u: "bar", tag: "DPT0-ENS0-PT3" }] })}>
        <ScHX x={520} y={160} w={140} h={250} />
      </Eq>
      <Tag2 x={590} y={430} tag="DPT0-ENS0" desc={["Heat exchanger"]} />

      {/* glycol circuit pressure */}
      <Tag2 x={780} y={110} tag="DPT0-ENS0-PT3" desc={["Glycol circuit pressure"]} />
      <RD x={744} y={145} value="2.5" unit="bar" tag="DPT0-ENS0-PT3" name="Glycol circuit pressure" group="Seawater Exchange" />

      {/* glycol pump */}
      <ScPump cx={940} cy={200} tag="DPT0-ENS0-PU2" name="Glycol pump" group="Seawater Exchange" value="43" unit="Hz" running
        onClick={scEq("DPT0-ENS0-PU2", "Glycol Pump · cooling circuit to heat pump", "pump", { primary: { l: "Speed", v: "43", u: "Hz" },
          readouts: [{ l: "Speed", v: "43", u: "Hz", tag: "DPT0-ENS0-PU2" }, { l: "Glycol circuit pressure", v: "2.5", u: "bar", tag: "DPT0-ENS0-PT3" }],
          setpoints: [{ key: "s", l: "Speed setpoint", v: 43, u: "Hz", step: 0.5, min: 0, max: 60 }],
          trend: { label: "Pump speed", base: 43, amp: 3, seed: 2.6, unit: "Hz", hi: 60 } })} />

      {/* outputs — right edge */}
      <Flag x={1310} y={123} w={FW} label="Heat pump DPT3" dir="r" />
      <Flag x={1310} y={243} w={FW} label="Heat pump DPT4" dir="r" />
      <Flag x={1310} y={353} w={FW} label="Seawater" dir="r" />
    </svg>
  );
}

/* ───────────────────────── FISH BARRIER ───────────────────────── */
// Topology per the reference (Figma "Building 2 - Fish Barrier"): the fish-tank run passes the
// delivery-room weir (overflow → barrier sump); drain water enters the barrier sump; sorting
// water feeds BOTH return-water sumps. Each return pump lifts its sump straight to its own RAS
// (DPT3 / DPT4). The barrier sump overflows to sea through its side outlet, and drains from its
// bottom through two manual valves into the DPT4 and DPT3 RAS return lines.
const FB_PIPES = [
  { k: "proc",  d: "M190,120 H1310" },               // fish tank → weir → delivery room
  { k: "drain", d: "M990,190 V260" },                // weir overflow → barrier sump
  { k: "drain", d: "M190,300 H880" },                // drain water → barrier sump
  { k: "drain", d: "M190,530 H630 V560" },           // sorting water → return sump DPT4 (top)
  { k: "drain", d: "M290,530 V560" },                //   … and return sump DPT3 (top)
  { k: "proc",  d: "M360,620 H500 V720 H1310" },     // return sump DPT3 → pump → DPT3 RAS
  { k: "proc",  d: "M700,620 H1310" },               // return sump DPT4 → pump → DPT4 RAS
  { k: "drain", d: "M1100,400 H1310" },              // barrier sump side outlet → sea
  { k: "proc",  d: "M950,440 V620" },                // barrier sump bottom → manual valve → DPT4 RAS line
  { k: "proc",  d: "M1040,440 V720" },               // barrier sump bottom → manual valve → DPT3 RAS line
];
function FbMimic() {
  const FW = 150;
  return (
    <svg className="rasm" viewBox="0 0 1500 750" role="img" aria-label="Fish barrier process mimic" preserveAspectRatio="xMidYMid meet">
      {FB_PIPES.map((p, i) => <path key={"p" + i} d={p.d} className={"rasm-pipe fl-" + p.k} />)}

      {/* inputs — left edge */}
      <Flag x={40} y={103} w={FW} label="Fish tank" dir="r" />
      <Flag x={40} y={283} w={FW} label="Wastewater" dir="r" />
      <Flag x={40} y={513} w={FW} label="Sorting water" dir="r" />

      {/* delivery-room weir tank */}
      <Eq tag="OTL0-LEV0" title="Delivery room weir" onClick={scEq("OTL0-LEV0-LT1", "Delivery Room weir", "vessel", { primary: { l: "Overflow", v: "active" }, canStartStop: false, noMode: true,
        readouts: [{ l: "Weir level", v: "48", u: "cm", tag: "OTL0-LEV0-LT1" }] })}>
        <ScTank x={920} y={80} w={140} h={110} fill={0.5} />
      </Eq>
      <Tag2 x={1076} y={164} anchor="start" tag="OTL0-LEV0" desc={["Delivery room weir"]} />

      {/* main fish-barrier sump */}
      <Eq tag="OTL0-FHA0-LT1" title="Fish Barrier Sump" onClick={scEq("OTL0-FHA0-LT1", "Fish Barrier Sump", "vessel", { primary: { l: "Level", v: "21", u: "cm" }, canStartStop: false, noMode: true,
        readouts: [{ l: "Level", v: "21", u: "cm", tag: "OTL0-FHA0-LT1" }],
        trend: { label: "Barrier sump level", base: 21, amp: 6, seed: 1.9, unit: "cm", hi: 90, lo: 0 },
        limits: [{ l: "Barrier sump level · FHA0-LT1", v: "90.0", u: "cm", hi: 90, lo: 0, step: 1 }] })}>
        <SumpBasin x={880} y={260} w={220} h={180} />
      </Eq>
      <Tag2 x={990} y={290} tag="OTL0-FHA0-LT1" desc={["Fish barrier sump"]} />
      <RD x={954} y={340} value="21" unit="cm" tag="OTL0-FHA0-LT1" name="Barrier sump level" group="Fish Barrier" />

      {/* barrier sump bottom → manual valves → DPT4 / DPT3 RAS (no tag or feedback in the reference) */}
      <Eq title="Manual valve: barrier sump → DPT4 RAS"><SymValve cx={950} cy={520} vertical running /></Eq>
      <Eq title="Manual valve: barrier sump → DPT3 RAS"><SymValve cx={1040} cy={520} vertical running /></Eq>
      <Tag2 x={1056} y={516} anchor="start" desc={["Manual valves"]} />

      {/* return-water sumps + lift pumps */}
      <Eq tag="OTL2-FHA1-LT1" title="Return-water sump DPT3" onClick={scEq("OTL2-FHA1-LT1", "Return-water sump DPT3", "vessel", { primary: { l: "Level", v: "140", u: "cm" }, canStartStop: false, noMode: true,
        readouts: [{ l: "Level", v: "140", u: "cm", tag: "OTL2-FHA1-LT1" }], trend: { label: "Return sump level", base: 140, amp: 12, seed: 1.4, unit: "cm", hi: 200, lo: 0 } })}>
        <SumpBasin x={220} y={560} w={140} h={110} />
      </Eq>
      <RD x={232} y={612} value="140" unit="cm" tag="OTL2-FHA1-LT1" name="Return sump DPT3 level" group="Fish Barrier" />
      <Tag2 x={290} y={692} tag="OTL2-FHA1-LT1" desc={["Return sump DPT3"]} />
      <ScPump cx={420} cy={620} tag="OTL2-FHA1-PU1" name="Return pump DPT3" group="Fish Barrier" value="8" unit="Hz" running
        onClick={scEq("OTL2-FHA1-PU1", "Return-water Pump DPT3", "pump", { primary: { l: "Speed", v: "8", u: "Hz" },
          readouts: [{ l: "Speed", v: "8", u: "Hz", tag: "OTL2-FHA1-PU1" }], setpoints: [{ key: "s", l: "Speed setpoint", v: 8, u: "Hz", step: 0.5, min: 0, max: 60 }],
          trend: { label: "Pump speed", base: 8, amp: 2, seed: 2.2, unit: "Hz", hi: 60 } })} />

      {/* value and state follow the alarm register (AL19: measured ~122 cm, high-high at 180 cm,
          returned to normal). It was drawn at 187 cm in warning colour with no alarm standing. */}
      <Eq tag="OTL2-FHA2-LT1" title="Return-water sump DPT4" onClick={scEq("OTL2-FHA2-LT1", "Return-water sump DPT4", "vessel", { primary: { l: "Level", v: "122", u: "cm" }, canStartStop: false, noMode: true,
        readouts: [{ l: "Level", v: "122", u: "cm", tag: "OTL2-FHA2-LT1" }], trend: { label: "Return sump level", base: 122, amp: 8, seed: 3.1, unit: "cm", hi: 180, lo: 0 } })}>
        <SumpBasin x={560} y={560} w={140} h={110} />
      </Eq>
      <RD x={572} y={612} value="122" unit="cm" tag="OTL2-FHA2-LT1" name="Return sump DPT4 level" group="Fish Barrier" />
      <Tag2 x={630} y={692} tag="OTL2-FHA2-LT1" desc={["Return sump DPT4"]} />
      <ScPump cx={760} cy={620} tag="OTL2-FHA2-PU1" name="Return pump DPT4" group="Fish Barrier" value="0" unit="Hz" running={false}
        onClick={scEq("OTL2-FHA2-PU1", "Return-water Pump DPT4", "pump", { primary: { l: "Speed", v: "0", u: "Hz" }, status: "low",
          readouts: [{ l: "Speed", v: "0", u: "Hz", tag: "OTL2-FHA2-PU1" }], setpoints: [{ key: "s", l: "Speed setpoint", v: 0, u: "Hz", step: 0.5, min: 0, max: 60 }] })} />

      {/* outputs — right edge */}
      <Flag x={1310} y={103} w={FW} label="Delivery room" dir="r" />
      <Flag x={1310} y={383} w={FW} label="Sea" dir="r" />
      <Flag x={1310} y={603} w={FW} label="DPT4 RAS" dir="r" />
      <Flag x={1310} y={703} w={FW} label="DPT3 RAS" dir="r" />
    </svg>
  );
}

/* ── legend (matches the RAS mimic legend) ── */
function ScLegend({ fluids }) {
  return (
    <div className="ras-legend">
      <span className="ci"><span className="statusdot" style={{ background: "var(--sc-run)" }} /> Running</span>
      <span className="ci"><span className="statusdot" style={{ background: "var(--sc-stop)" }} /> Stopped</span>
      <span className="ci"><span className="rasm-leg-chip">A</span> Auto</span>
      <span className="ci"><span className="rasm-leg-chip man">M</span> Manual</span>
      {fluids && <span className="ras-leg-div" aria-hidden="true" />}
      <FluidLegend of={fluids} />
      <span className="ci" style={{ marginLeft: "auto", color: "var(--slate-500)" }}><Icon name="line-chart" size={14} /> Tap a value's trend icon → send to Trends</span>
    </div>
  );
}

/* ── screen wrapper (matches the RAS screen: gridded mimic card + legend + fullscreen SCADA) ── */
function ScSystemScreen({ label, icon, metaLabel, mimicTitle, Mimic, fluids }) {
  const { building, dept } = useCtx();
  const status = njSystemStatus(building.id, dept.id, label);
  const [full, setFull] = React.useState(false);
  React.useEffect(() => {
    if (!full) return;
    const onKey = (e) => { if (e.key === "Escape") setFull(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [full]);
  return (
    <AppShell active="navigation" title={label} statusLevel={njSev(status)}>
      <div className="pagehead">
        <div className="pagehead-row">
          <div>
            <p className="pagehead-sub">{building.name} · {metaLabel} · live</p>
          </div>
          <div className="pagehead-right"><DeptTabs active={label} /></div>
        </div>
      </div>
      <div className="tank-toolbar">
        <button className="btn btn-secondary" onClick={() => window.openTrendWindow && window.openTrendWindow()}><Icon name="line-chart" size={16} /> Trends</button>
        <button className="btn btn-secondary" onClick={() => setFull(true)}><Icon name="maximize-2" size={16} /> SCADA view</button>
      </div>

      <div className="card rasm-card">
        <div className="card-head">
          <div className="card-head-l"><Icon name={icon} size={16} color="var(--slate-600)" /><span className="card-title">{mimicTitle} · {building.name}</span></div>
          <span className="caption">Click equipment for controls · tap a value's trend icon to send it to Trends</span>
        </div>
        <div className="card-body rasm-body"><Mimic /></div>
        <ScLegend fluids={fluids} />
      </div>

      {full && (
        <div className="rasm-full" role="dialog" aria-label="SCADA view">
          <div className="rasm-full-bar">
            <span className="rasm-full-title"><Icon name={icon} size={16} /> {mimicTitle} · {building.name} · SCADA view</span>
            <div className="rasm-full-bar-r">
              <button className="btn btn-secondary btn-sm" onClick={() => window.openTrendWindow && window.openTrendWindow()}><Icon name="line-chart" size={14} /> Trends</button>
              <button className="rasm-full-x" title="Close (Esc)" onClick={() => setFull(false)}><Icon name="x" size={20} /></button>
            </div>
          </div>
          <div className="rasm-full-inner"><ScadaZoom><Mimic /></ScadaZoom></div>
        </div>
      )}
    </AppShell>
  );
}

function LyeDosingScreen() { return <ScSystemScreen label="Lye Dosing" icon="flask-conical" metaLabel="pH correction · lye dosing" mimicTitle="Lye Dosing" Mimic={LyeMimic} fluids={["chem"]} />; }
function SeawaterExchangeScreen() { return <ScSystemScreen label="Seawater Exchange" icon="waves" metaLabel="seawater / glycol heat exchange" mimicTitle="Seawater Exchange" Mimic={SweMimic} fluids={["brine", "glycol"]} />; }
function FishBarrierScreen() { return <ScSystemScreen label="Fish Barrier" icon="shield" metaLabel="escape barrier · return water" mimicTitle="Fish Barrier" Mimic={FbMimic} fluids={["proc", "drain"]} />; }

Object.assign(window, { LyeDosingScreen, SeawaterExchangeScreen, FishBarrierScreen, LyeMimic, SweMimic, FbMimic });
window.__njSystemScreens = Object.assign(window.__njSystemScreens || {}, {
  "Lye Dosing": LyeDosingScreen,
  "Seawater Exchange": SeawaterExchangeScreen,
  "Fish Barrier": FishBarrierScreen,
});
