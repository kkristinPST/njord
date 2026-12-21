// energy-plant-mimic.jsx — faithful Energy Plant (Building 3 · DPT1) process mimic,
// rebuilt in the RAS-mimic P&ID style from the legacy SCADA capture. Glycol heat-pump
// plant: raw-water intake + expansion vessel → three plate heat exchangers (two top-
// exchanger glycol loops + one raw/effluent) → glycol circulation to the Refra heat
// pump → brine loop (Brinesløyfe). Reuses the shared ras-mimic symbols (window.*):
// Unit / BoxMarks / SymPump / RD / Tag2 / Eq / Flag. Loaded AFTER ras-mimic.jsx.

// plate heat exchanger — beige body with crossing-flow "X" cells
function PlateHX({ x, y, w, h, cells = 1 }) {
  const ch = h / cells;
  return (
    <g aria-hidden="true">
      <rect x={x} y={y} width={w} height={h} rx="3" fill="var(--sc-vessel)" stroke="var(--sc-edge)" strokeWidth="1.6" />
      {Array.from({ length: cells }).map((_, i) => {
        const cy = y + i * ch;
        return (
          <g key={i}>
            {i > 0 && <line x1={x} y1={cy} x2={x + w} y2={cy} stroke="var(--sc-edge)" strokeWidth="1.2" />}
            <line x1={x + 8} y1={cy + 8} x2={x + w - 8} y2={cy + ch - 8} stroke="var(--sc-edge)" strokeWidth="1.6" />
            <line x1={x + 8} y1={cy + ch - 8} x2={x + w - 8} y2={cy + 8} stroke="var(--sc-edge)" strokeWidth="1.6" />
          </g>
        );
      })}
    </g>
  );
}
// vertical expansion / degasser vessel (cylinder with a domed top + inlet nozzle)
function ExpVessel({ x, y, w = 78, h = 112 }) {
  const r = w / 2;
  return (
    <g aria-hidden="true">
      <rect x={x} y={y + r * 0.4} width={w} height={h - r * 0.9} fill="var(--sc-vessel)" stroke="var(--sc-edge)" strokeWidth="1.6" />
      <ellipse cx={x + r} cy={y + r * 0.4} rx={r} ry={r * 0.4} fill="var(--sc-fill-lite)" stroke="var(--sc-edge)" strokeWidth="1.6" />
      <path d={`M${x},${y + h - r * 0.5} a${r},${r * 0.55} 0 0 0 ${w},0`} fill="var(--sc-vessel)" stroke="var(--sc-edge)" strokeWidth="1.6" />
      <line x1={x + r} y1={y - 16} x2={x + r} y2={y + r * 0.4} stroke="var(--sc-line)" strokeWidth="2" />
      <rect x={x + r - 9} y={y - 24} width="18" height="10" rx="2" fill="var(--sc-node)" stroke="var(--sc-edge)" strokeWidth="1.2" />
    </g>
  );
}

// pipe network — each segment tagged by fluid for subtle colour coding:
//   w = raw / process water · d = effluent (drain) · g = glycol top-exchanger loop
//   b = glycol brine loop (Brinesløyfe)
// Grid: left flag column x 40–220 · exchangers x 320–425 · shunt valves x 560 · supply riser
// x 760 · return branch x 800 · circulation pump x 920 · Refra x 1420–1660 · brine column x 1700.
// Rows: raw water 130 · glycol supply 460 · glycol return 595 · HX3 glycol 865 / 975.
const EPM_PIPES = [
  // raw-water intake → pump → expansion vessel → top distribution trunk
  { k: "w", d: "M220,130 H459.5" },            // Raw water flag → pump
  { k: "w", d: "M500.5,130 H900" },            // pump → vessel (left wall)
  { k: "w", d: "M978,100 H1800" },             // vessel (right wall) → top trunk → Start-Feeding
  { k: "w", d: "M1760,100 V150 H1800" },       // → Flush water branch
  { k: "w", d: "M1540,100 V390" },             // → Refra top feed
  { k: "w", d: "M220,245 H320" },              // make-up water → HX1
  { k: "w", d: "M220,705 H320" },              // make-up water → HX3
  // effluent (drain)
  { k: "d", d: "M425,245 H480" },              // HX1 → Drain
  { k: "d", d: "M220,345 H320" },              // drain water → HX1
  { k: "d", d: "M425,705 H480" },              // HX3 → Drain
  { k: "d", d: "M220,815 H320" },              // drain water → HX3
  // glycol SUPPLY (exchangers → shunt valves → circulation pump → heat pump)
  { k: "g", d: "M220,460 H320" },              // top exchanger supply → HX2
  { k: "g", d: "M425,460 H544.2" },            // HX2 → shunt valve ENS1
  { k: "g", d: "M575.8,460 H899.5" },          // ENS1 → circulation pump
  { k: "g", d: "M940.5,460 H1420" },           // circulation pump → Refra (supply)
  { k: "g", d: "M220,865 H320" },              // top exchanger supply → HX3
  { k: "g", d: "M425,865 H544.2" },            // HX3 → shunt valve ENS2
  { k: "g", d: "M575.8,865 H760 V460" },       // ENS2 → riser to supply trunk
  // glycol RETURN (heat pump → return trunk → back to exchangers)
  { k: "g", d: "M1420,595 H425" },             // Refra → return trunk → HX2 retur
  { k: "g", d: "M800,595 V975 H425" },         // return → HX3 retur
  { k: "g", d: "M560,470.3 V595" },            // ENS1 3-way (bypass) port ← return
  { k: "g", d: "M560,875.3 V975" },            // ENS2 3-way (bypass) port ← return
  { k: "g", d: "M220,595 H320" },              // top exchanger return ← HX2
  { k: "g", d: "M220,975 H320" },              // top exchanger return ← HX3
  // brine loop (Refra ↔ circulation pump ↔ shunt valve ↔ Brinesløyfe)
  { k: "b", d: "M1460,620 V860" },             // Refra → Brinesløyfe (supply riser)
  { k: "b", d: "M1620,620 V700 H1679.5" },     // Refra → brine pump
  { k: "b", d: "M1720.5,700 H1780 V900 H1715.8" }, // brine pump → shunt valve
  { k: "b", d: "M1684.2,900 H1620" },          // shunt valve → Brinesløyfe (return)
];
// junction dots where two runs meet
const EPM_JOINTS = [
  { k: "g", x: 760, y: 460 }, { k: "g", x: 800, y: 595 }, { k: "g", x: 560, y: 595 }, { k: "g", x: 560, y: 975 },
  { k: "w", x: 1540, y: 100 }, { k: "w", x: 1760, y: 100 },
];

function EnergyPlantMimic() {
  const open = (t) => () => openEquipment(t);
  const pumpEq = (tag, name, hz) => open(njBuildEquip(tag, name, "pump", { primary: { l: "Speed", v: hz, u: "Hz" }, readouts: [{ l: "Pump speed", v: hz, u: "Hz", tag }] }));
  const valveEq = (tag, name, pct) => open(njBuildEquip(tag, name, "valve", { primary: { l: "Opening", v: pct, u: "%" }, readouts: [{ l: "Valve opening", v: pct, u: "%", tag }] }));
  const G = "Energy Plant";
  const FL = { x: 40, w: 180 };   // left flag column
  const FR = { x: 1800, w: 140 }; // right flag column
  const FD = { x: 480, w: 100 };  // exchanger drain outlets
  const REFRA = { x: 1420, y: 390, w: 240, h: 230 };
  return (
    <svg className="rasm" viewBox="0 0 1980 1040" role="group" aria-label="Energy plant glycol heat-pump process mimic" preserveAspectRatio="xMidYMid meet">
      {EPM_PIPES.map((p, i) => <path key={"ep" + i} d={p.d} className={"rasm-pipe epm-pipe epm-" + p.k} />)}
      {EPM_JOINTS.map((j, i) => <circle key={"ej" + i} cx={j.x} cy={j.y} r={4.2} className={"epm-joint epm-" + j.k} />)}

      {/* ───── off-page connectors ───── */}
      <Flag x={FL.x} w={FL.w} y={113} label="Raw water" />
      <Flag x={FL.x} w={FL.w} y={228} label="Make-up water" />
      <Flag x={FL.x} w={FL.w} y={328} label="Drain water" />
      <Flag x={FL.x} w={FL.w} y={443} label="Top exchanger supply" />
      <Flag x={FL.x} w={FL.w} y={578} label="Top exchanger return" />
      <Flag x={FL.x} w={FL.w} y={688} label="Make-up water" />
      <Flag x={FL.x} w={FL.w} y={798} label="Drain water" />
      <Flag x={FL.x} w={FL.w} y={848} label="Top exchanger supply" />
      <Flag x={FL.x} w={FL.w} y={958} label="Top exchanger return" />
      <Flag x={FD.x} w={FD.w} y={228} label="Drain" />
      <Flag x={FD.x} w={FD.w} y={688} label="Drain" />
      <Flag x={FR.x} w={FR.w} y={83} label="Start-Feeding" />
      <Flag x={FR.x} w={FR.w} y={133} label="Flush water" />

      {/* ───── raw-water intake ───── */}
      <Unit kind="pump" cx={480} cy={130} running={true} dir="r" tag="WIN0-PBS0-PU1" mode="A" name="Raw water pump" group={G} title="Raw water pump · WIN0-PBS0-PU1" onClick={pumpEq("WIN0-PBS0-PU1", "Raw water pump", "31")} />
      <Tag2 x={480} y={62} tag="WIN0-PBS0-PU1" desc={["Raw water pump"]} />
      <RD x={444} y={162} value="31" unit="Hz" tag="WIN0-PBS0-PU1" name="Raw water pump speed" group={G} />

      <Tag2 x={640} y={62} tag="WIN0-PBS0-TT1" desc={["Raw water temperature"]} />
      <RD x={604} y={86} value="9.2" unit="°C" tag="WIN0-PBS0-TT1" name="Raw water temperature" group={G} />
      <Tag2 x={780} y={62} tag="WIN0-PBS0-PT1" desc={["Raw water pressure"]} />
      <RD x={744} y={86} value="2.42" unit="bar" tag="WIN0-PBS0-PT1" name="Raw water pressure" group={G} />

      <ExpVessel x={900} y={66} />

      {/* ───── plate heat exchangers ───── */}
      <PlateHX x={320} y={220} w={105} h={150} />
      <PlateHX x={320} y={420} w={105} h={200} />
      <Tag2 x={130} y={505} tag="DPT1-SMP1-TT1" desc={["Pump sump temperature"]} />
      <RD x={94} y={527} value="14.4" unit="°C" tag="DPT1-SMP1-TT1" name="Pump sump temperature" group={G} />
      <PlateHX x={320} y={680} w={105} h={320} cells={2} />
      <Tag2 x={130} y={898} tag="DPT1-SMP2-TT1" desc={["Pump sump temperature"]} />
      <RD x={94} y={920} value="9.8" unit="°C" tag="DPT1-SMP2-TT1" name="Pump sump temperature" group={G} />

      {/* ───── top-exchanger shunt valves (3-way: bypass port drops to the return) ───── */}
      <Unit kind="valve" cx={560} cy={460} running={true} tag="DPT1-ENS1-RV1" mode="A" name="Shunt valve top exchanger" group={G} title="Shunt valve top exchanger · DPT1-ENS1-RV1" onClick={valveEq("DPT1-ENS1-RV1", "Shunt valve top exchanger", "100.4")} />
      <Tag2 x={560} y={372} tag="DPT1-ENS1-RV1" desc={["Shunt valve top exchanger"]} />
      <RD x={524} y={396} value="100.4" unit="%" tag="DPT1-ENS1-RV1" name="Shunt valve top exchanger" group={G} />

      <Unit kind="valve" cx={560} cy={865} running={true} tag="DPT1-ENS2-RV1" mode="A" name="Shunt valve top exchanger" group={G} title="Shunt valve top exchanger · DPT1-ENS2-RV1" onClick={valveEq("DPT1-ENS2-RV1", "Shunt valve top exchanger", "0.2")} />
      <Tag2 x={560} y={777} tag="DPT1-ENS2-RV1" desc={["Shunt valve top exchanger"]} />
      <RD x={524} y={801} value="0.2" unit="%" tag="DPT1-ENS2-RV1" name="Shunt valve top exchanger" group={G} />

      {/* ───── glycol circulation ───── */}
      <Unit kind="pump" cx={920} cy={460} running={true} dir="r" tag="DPT1-ENS0-PU1" mode="A" name="Circulation pump glycol heat pump" group={G} title="Circulation pump glycol · DPT1-ENS0-PU1" onClick={pumpEq("DPT1-ENS0-PU1", "Circulation pump glycol heat pump", "50")} />
      <Tag2 x={920} y={386} tag="DPT1-ENS0-PU1" desc={["Circulation pump", "glycol heat pump"]} />
      <RD x={884} y={492} value="50" unit="Hz" tag="DPT1-ENS0-PU1" name="Circulation pump speed" group={G} />

      <Tag2 x={1090} y={372} tag="DPT1-ENS0-PT2" desc={["Glycol pressure sensor", "top exchanger"]} />
      <RD x={1054} y={420} value="1.29" unit="bar" tag="DPT1-ENS0-PT2" name="Pressure glycol top exchanger" group={G} />
      <Tag2 x={1270} y={372} tag="DPT1-ENS0-TT4" desc={["Temperature sensor", "glycol top exchanger return"]} />
      <RD x={1234} y={420} value="5.2" unit="°C" tag="DPT1-ENS0-TT4" name="Temp glycol top exchanger return" group={G} />
      <Tag2 x={1270} y={624} tag="DPT1-ENS0-TT3" desc={["Temperature sensor", "glycol top exchanger supply"]} />
      <RD x={1234} y={662} value="5.2" unit="°C" tag="DPT1-ENS0-TT3" name="Temp glycol top exchanger supply" group={G} />

      {/* ───── Refra heat pump ───── */}
      <Eq tag="DPT1-ENS0" title="Refra heat pump · DPT1-ENS0" onClick={open("DPT1-ENS0")} mark={njBoxMark(REFRA.x, REFRA.y, REFRA.w, REFRA.h)}>
        <rect className="rasm-box" x={REFRA.x} y={REFRA.y} width={REFRA.w} height={REFRA.h} rx="4" />
      </Eq>
      <BoxMarks {...REFRA} tag="DPT1-ENS0" mode="A" name="Refra heat pump" group={G} running={true} trend={false} />
      <SymPump cx={1540} cy={462} running={true} />
      <text className="rasm-flag" x={1540} y={540} textAnchor="middle" style={{ fontWeight: 700, fontSize: "18px" }}>Refra Varmpeumpe</text>
      <circle cx={1540} cy={585} r={8} fill="var(--slate-400)" stroke="var(--sc-edge)" strokeWidth="1.2" />

      {/* ───── brine loop ───── */}
      <Tag2 x={1370} y={724} tag="DPT1-ENS0-TT1" desc={["Temperature sensor", "glycol brine loop supply"]} />
      <RD x={1334} y={762} value="14.0" unit="°C" tag="DPT1-ENS0-TT1" name="Temp glycol brine loop supply" group={G} />

      <Unit kind="pump" cx={1700} cy={700} running={true} dir="r" tag="DPT1-ENS0-PU2" mode="A" name="Circulation pump glycol brine loop" group={G} title="Circulation pump glycol brine loop · DPT1-ENS0-PU2" onClick={pumpEq("DPT1-ENS0-PU2", "Circulation pump glycol brine loop", "30")} />
      <Tag2 x={1700} y={746} tag="DPT1-ENS0-PU2" desc={["Circulation pump", "glycol brine loop"]} />
      <RD x={1664} y={784} value="30" unit="Hz" tag="DPT1-ENS0-PU2" name="Brine circulation pump speed" group={G} />

      <Tag2 x={1800} y={640} tag="DPT1-ENS0-PT1" desc={["Glycol pressure sensor", "brine loop"]} anchor="start" />
      <RD x={1800} y={678} value="2.14" unit="bar" tag="DPT1-ENS0-PT1" name="Pressure glycol brine loop" group={G} />
      <Tag2 x={1800} y={734} tag="DPT1-ENS0-TT2" desc={["Temperature sensor", "glycol brine loop return"]} anchor="start" />
      <RD x={1800} y={772} value="13.9" unit="°C" tag="DPT1-ENS0-TT2" name="Temp glycol brine loop return" group={G} />

      <Unit kind="valve" cx={1700} cy={900} running={true} tag="DPT1-ENS0-RV1" mode="A" name="Shunt valve brine loop" group={G} title="Shunt valve brine loop · DPT1-ENS0-RV1" onClick={valveEq("DPT1-ENS0-RV1", "Shunt valve brine loop", "5.2")} />
      <Tag2 x={1700} y={936} tag="DPT1-ENS0-RV1" desc={["Brine loop shunt valve"]} />
      <RD x={1664} y={958} value="5.2" unit="%" tag="DPT1-ENS0-RV1" name="Shunt valve brine loop" group={G} />

      <Eq title="Brine loop" onClick={open("DPT1-ENS0")}>
        <rect className="rasm-box" x={1420} y={860} width={200} height={80} rx="4" />
      </Eq>
      <text className="rasm-flag" x={1520} y={906} textAnchor="middle" style={{ fontWeight: 700, fontSize: "18px" }}>Brinesløyfe</text>
    </svg>
  );
}

// ── Building 3 · DPT2 Energy Plant (Therma heat pump + Kloven seawater exchanger) ──
// Drawn from the current Njord screen "DPT2 - Energy Plant". Three drain exchangers (one symbol,
// "x 3" as on that screen) and an unnamed loop exchanger feed the Therma heat pump; the Kloven
// seawater exchanger cools the glycol circuit to the heat pump. Tags only where the screen has
// them: the heat pump and the exchangers carry none there, so none are drawn here.
// Grid: left flags x 40–210 · exchangers x 400–500 · glycol junctions x 600 / 760 · shunt valve
// x 680 · glycol pump x 1330 · Therma x 1080–1290 · right flags x 1790.
// Rows: drain 90 · raw water 210 · Therma ports 340 / 430 · glycol 820 / 950.
const EP2_PIPES = [
  { k: "raw",    d: "M210,210 H400" },                    // Raw water → drain exchangers
  { k: "drain",  d: "M500,210 H580 V90 H210" },           // drain exchangers → Drain (left)
  { k: "proc",   d: "M500,340 H1080" },                   // drain exchangers → Therma
  { k: "proc",   d: "M400,340 H340 V610 H400" },          // drain exchangers ↔ loop exchanger
  { k: "proc",   d: "M400,480 H370 V430 H1080" },         // loop exchanger → Therma
  { k: "drain",  d: "M1290,340 H1790" },                  // Therma → Drain
  { k: "proc",   d: "M1290,430 H1790" },                  // Therma → Vacuum aerator
  { k: "glycol", d: "M500,480 H760 V820" },               // loop exchanger ↔ glycol line
  { k: "glycol", d: "M500,610 H600 V820" },               // loop exchanger ↔ glycol line
  { k: "glycol", d: "M500,820 H664.2" },                  // Kloven → shunt valve
  { k: "glycol", d: "M695.8,820 H1309.5" },               // shunt valve → glycol pump
  { k: "glycol", d: "M1350.5,820 H1790" },                // glycol pump ↔ Heat pump Kloven
  { k: "glycol", d: "M500,950 H1790" },                   // Kloven → Heat pump Kloven
  { k: "brine",  d: "M400,820 H210" },                    // Kloven → Seawater (out)
  { k: "brine",  d: "M210,950 H269.5" },                  // Seawater (in) → seawater pump
  { k: "brine",  d: "M310.5,950 H400" },                  // seawater pump → Kloven
];
function Dpt2EnergyPlantMimic() {
  const open = (t) => () => openEquipment(t);
  const pumpEq = (tag, name, hz) => open(njBuildEquip(tag, name, "pump", { primary: { l: "Speed", v: hz, u: "Hz" }, readouts: [{ l: "Pump speed", v: hz, u: "Hz", tag }] }));
  const valveEq = (tag, name, pct) => open(njBuildEquip(tag, name, "valve", { primary: { l: "Opening", v: pct, u: "%" }, readouts: [{ l: "Valve opening", v: pct, u: "%", tag }] }));
  const G = "Energy Plant";
  const FL = { x: 40, w: 170 }, FR = { x: 1790, w: 170 };
  const TH = { x: 1080, y: 300, w: 210, h: 180 };
  return (
    <svg className="rasm" viewBox="0 0 1980 1060" role="group" aria-label="DPT2 energy plant process mimic: Therma heat pump and Kloven seawater exchanger" preserveAspectRatio="xMidYMid meet">
      {EP2_PIPES.map((p, i) => <path key={"e2" + i} d={p.d} className={"rasm-pipe epm-pipe fl-" + p.k} />)}
      {[[600, 820], [760, 820]].map(([x, y]) => <circle key={x} cx={x} cy={y} r={4.2} className="epm-joint fl-glycol" />)}

      {/* ───── off-page connectors (placed as on the current screen) ───── */}
      <Flag x={FL.x} w={FL.w} y={73} label="Drain" />
      <Flag x={FL.x} w={FL.w} y={193} label="Raw water" />
      <Flag x={FL.x} w={FL.w} y={803} label="Seawater" dir="l" />
      <Flag x={FL.x} w={FL.w} y={933} label="Seawater" />
      <Flag x={FR.x} w={FR.w} y={323} label="Drain" />
      <Flag x={FR.x} w={FR.w} y={413} label="Vacuum aerator" />
      <Flag x={FR.x} w={FR.w} y={803} label="Heat pump Kloven" dir="l" />
      <Flag x={FR.x} w={FR.w} y={933} label="Heat pump Kloven" />

      {/* ───── raw water ───── */}
      <Tag2 x={300} y={140} tag="WIN0-PBS0-TT1" desc={["Raw water temperature"]} />
      <RD x={264} y={164} value="6.1" unit="°C" tag="WIN0-PBS0-TT1" name="Raw water temperature" group={G} />

      {/* ───── exchangers ───── */}
      <PlateHX x={400} y={180} w={100} h={190} />
      <text className="rasm-flag" x={450} y={394} textAnchor="middle" style={{ fontWeight: 700 }}>Drain exchangers × 3</text>
      <PlateHX x={400} y={450} w={100} h={190} />
      <PlateHX x={400} y={790} w={100} h={190} />
      <text className="rasm-flag" x={450} y={1004} textAnchor="middle" style={{ fontWeight: 700 }}>Seawater exchanger</text>
      <text className="rasm-flag" x={450} y={1022} textAnchor="middle" style={{ fontWeight: 700 }}>Kloven</text>

      {/* ───── Therma heat pump ───── */}
      <Eq title="Heat pump Therma"><rect className="rasm-box" x={TH.x} y={TH.y} width={TH.w} height={TH.h} rx="4" /></Eq>
      <text className="rasm-flag" x={TH.x + TH.w / 2} y={TH.y + TH.h / 2 + 6} textAnchor="middle" style={{ fontWeight: 700, fontSize: "18px" }}>Heat pump Therma</text>
      <Tag2 x={870} y={512} tag="DPT2-ENS0-TT2" desc={["Temperature water after", "glycol exchanger"]} />
      <RD x={834} y={460} value="8.0" unit="°C" tag="DPT2-ENS0-TT2" name="Temperature water after glycol exchanger" group={G} />

      {/* ───── glycol circuit to the heat pump ───── */}
      <Unit kind="valve" cx={680} cy={820} running={true} tag="DPT2-ENS0-RV1" mode="A" name="Glycol shunt valve from Kloven" group={G} title="Glycol shunt valve from Kloven · DPT2-ENS0-RV1" onClick={valveEq("DPT2-ENS0-RV1", "Glycol shunt valve from Kloven", "100.0")} />
      <Tag2 x={680} y={710} tag="DPT2-ENS0-RV1" desc={["Glycol shunt valve", "from Kloven"]} />
      <RD x={644} y={752} value="100.0" unit="%" tag="DPT2-ENS0-RV1" name="Glycol shunt valve from Kloven" group={G} />

      <Tag2 x={1000} y={710} tag="DPT2-ENS0-TT1" desc={["Temperature glycol", "from Kloven"]} />
      <RD x={964} y={752} value="4.6" unit="°C" tag="DPT2-ENS0-TT1" name="Temperature glycol from Kloven" group={G} />

      <Unit kind="pump" cx={1330} cy={820} running={true} dir="l" tag="DPT0-ENS0-PU2" mode="A" name="Glycol pump cooling circuit to heat pump" group={G} title="Glycol pump · DPT0-ENS0-PU2" onClick={pumpEq("DPT0-ENS0-PU2", "Glycol pump cooling circuit to heat pump", "44")} />
      <Tag2 x={1330} y={698} tag="DPT0-ENS0-PU2" desc={["Glycol pump cooling", "circuit to heat pump"]} />
      <RD x={1294} y={740} value="44" unit="Hz" tag="DPT0-ENS0-PU2" name="Glycol pump speed" group={G} />

      {/* ───── seawater ───── */}
      <Unit kind="pump" cx={290} cy={950} running={true} dir="r" tag="DPT0-ENS0-PU1" mode="A" name="Seawater pump to heat pump cooling circuit exchanger" group={G} title="Seawater pump · DPT0-ENS0-PU1" onClick={pumpEq("DPT0-ENS0-PU1", "Seawater pump to heat pump cooling circuit exchanger", "50")} />
      <RD x={254} y={868} value="50" unit="Hz" tag="DPT0-ENS0-PU1" name="Seawater pump speed" group={G} />
      <Tag2 x={250} y={994} tag="DPT0-ENS0-PU1" desc={["Seawater pump to exchanger,", "heat pump cooling circuit"]} />
    </svg>
  );
}

const EP_TABS2 = ["Heat pump", "Energy Plant", "Raw water"];
const EP_PARAMS2 = {
  // Varmepumpe — heat-pump control (DPT1-ENS0)
  "Heat pump": [
    { h: "Heat pump · DPT1-ENS0" },
    { l: "Pressure setpoint glycol pump, exchanger loop", v: "2.60 bar", tag: "DPT1-ENS0-PT2", edit: true },
    { l: "Glycol pump speed, with heat pump", v: "40.0 Hz", tag: "DPT1-ENS0-PU1", edit: true },
    { l: "Glycol pump speed, without heat pump", v: "30.0 Hz", tag: "DPT1-ENS0-PU1", edit: true },
    { l: "Heat pump mode", v: "Cooling", mode: "Cooling" },
    { l: "Temp setpoint glycol brine loop (cooling)", v: "18.0 °C", tag: "DPT1-ENS0-TT1", edit: true },
    { l: "Shunt valve opening (heating)", v: "100.0 %", tag: "DPT1-ENS0-RV1", edit: true },
    { h: "Controllers" },
    { l: "ENS0-PU1 · controller gain", v: "10", edit: true },
    { l: "ENS0-PU1 · integral time", v: "4.0 s", edit: true },
    { l: "ENS0-RV1 · controller gain", v: "3", edit: true },
    { l: "ENS0-RV1 · integral time", v: "90.0 s", edit: true },
  ],
  // Energianlegg — the two top-exchanger lines (ENS1, ENS2)
  "Energy Plant": [
    { h: "Line 1 · DPT1-ENS1" },
    { l: "Top-exchanger pump speed", v: "30.0 Hz", tag: "DPT1-ENS1-PU2", edit: true },
    { l: "Level sensor pump sump", v: "0.0 cm", tag: "DPT1-SMP1-LT1", trend: true },
    { l: "Desired level in pump sump", v: "48.0 cm", edit: true },
    { l: "Pump sump temperature sensor", v: "14.5 °C", tag: "DPT1-SMP1-TT1", trend: true },
    { l: "Desired temperature in hatchery", v: "10.0 °C", edit: true },
    { l: "ENS1-PU2 · controller gain", v: "9.5", edit: true },
    { l: "ENS1-PU2 · integral time", v: "15.0 s", edit: true },
    { l: "ENS1-RV1 · controller gain", v: "2.0", edit: true },
    { l: "ENS1-RV1 · integral time", v: "1500.0 s", edit: true },
    { h: "Line 2 · DPT1-ENS2" },
    { l: "Top-exchanger pump speed", v: "30.0 Hz", tag: "DPT1-ENS2-PU2", edit: true },
    { l: "Level sensor pump sump", v: "47.9 cm", tag: "DPT1-SMP2-LT1", trend: true },
    { l: "Desired level in pump sump", v: "48.0 cm", edit: true },
    { l: "Pump sump temperature sensor", v: "10.1 °C", tag: "DPT1-SMP2-TT1", trend: true },
    { l: "Desired temperature in hatchery", v: "10.0 °C", edit: true },
    { l: "ENS2-PU2 · controller gain", v: "9.5", edit: true },
    { l: "ENS2-PU2 · integral time", v: "15.0 s", edit: true },
    { l: "ENS2-RV1 · controller gain", v: "2.0", edit: true },
    { l: "ENS2-RV1 · integral time", v: "1500.0 s", edit: true },
  ],
  // Råvann — raw-water intake (WIN0-PBS0)
  "Raw water": [
    { h: "Raw-water intake · WIN0-PBS0" },
    { l: "Raw water pressure", v: "2.91 bar", tag: "WIN0-PBS0-PT1", trend: true },
    { l: "Vacuum-vent valve opening", v: "86.3 %", tag: "WIN0-PBS0-AV1", trend: true },
    { l: "Raw water pressure setpoint", v: "3.00 bar", edit: true },
    { h: "Vent-valve curve" },
    { l: "Valve opening at high pressure", v: "85 %", edit: true },
    { l: "Valve opening at low pressure", v: "50 %", edit: true },
    { l: "Low-pressure breakpoint", v: "2.00 bar", edit: true },
    { h: "Pump control" },
    { l: "Start hysteresis, raw-water pump", v: "0.40 bar", edit: true },
    { l: "PBS0-PU1 · controller gain", v: "7.0", edit: true },
    { l: "PBS0-PU1 · integral time", v: "15.0 s", edit: true },
  ],
};

function EnergyPlantScreen() {
  const ctx = window.useCtx ? useCtx() : null;
  const d = ctx && ctx.dept, b = ctx && ctx.building;
  // Building 3 · DPT2 has its own plant (Therma + Kloven); every other department shows the DPT1 Refra plant
  const isB3D2 = !!(d && (d.id === "b3-d2" || (d.name === "DPT2" && b && /3/.test(b.name || b.id || ""))));
  return (
    <SystemShell title="Energy Plant" active="Energy Plant" statusLevel="ok"
      metaIcon="zap" metaLabel="Glycol heat pump · live"
      mimicIcon="zap" mimicTitle={isB3D2 ? "Energy Plant · DPT2-ENS0" : "Energy Plant · DPT1-ENS0"} mimicCaption="Click equipment for controls · tap a value's trend icon to send it to Trends"
      mimic={isB3D2 ? <Dpt2EnergyPlantMimic /> : <EnergyPlantMimic />}
      legend={<div className="ras-legend">
        <span className="ci"><span className="statusdot" style={{ background: "var(--sc-run)" }} /> Running</span>
        <span className="ci"><span className="statusdot" style={{ background: "var(--sc-stop)" }} /> Stopped</span>
        <span className="ci"><span className="rasm-leg-chip">A</span> Auto</span>
        <span className="ci"><span className="rasm-leg-chip man">M</span> Manual</span>
        <span className="ras-leg-div" aria-hidden="true" />
        <FluidLegend of={isB3D2 ? ["raw", "proc", "drain", "glycol", "brine"] : ["raw", "drain", "glycol", "brine"]} />
      </div>}
      param={<ParamTabs tabs={EP_TABS2} params={EP_PARAMS2} title="Energy Plant · parameters" />} />
  );
}

window.__njSystemScreens = Object.assign(window.__njSystemScreens || {}, { "Energy Plant": EnergyPlantScreen });
Object.assign(window, { EnergyPlantMimic, Dpt2EnergyPlantMimic, EnergyPlantScreen });
