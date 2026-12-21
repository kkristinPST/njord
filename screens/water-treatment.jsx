// water-treatment.jsx — faithful Building 1 Water Treatment process mimic, rebuilt from the
// legacy SCADA capture in the NJORD DS language. Mirrors the RAS mimic approach:
//   • equipment (pumps / valves / exchanger / chiller / filter skid / UV) → click for popup
//   • every value readout shows an ALWAYS-ON trend icon to the right (RD from ras-mimic.jsx)
//   • consistent status coloring — green body = running/open, dark body = stopped/closed
//     (SymPump / SymValve reused so a pump and a valve read identically)
// Reuses globals from ras-mimic.jsx: SymPump, SymValve, RD, Tag2, ModeChip, Eq, Flag.

/* ───────────── water-treatment-specific symbols ───────────── */
// counter-flow heat exchanger — square with an internal X
function WtHeatExchanger({ x, y, s = 58 }) {
  return (
    <g aria-hidden="true">
      <rect x={x} y={y} width={s} height={s} rx="5" fill="var(--sc-node)" stroke="var(--sc-edge)" strokeWidth="1.6" />
      <path d={`M${x + 6},${y + 6} L${x + s - 6},${y + s - 6} M${x + s - 6},${y + 6} L${x + 6},${y + s - 6}`} stroke="var(--sc-edge)" strokeWidth="1.6" strokeLinecap="round" />
    </g>
  );
}
// inlet UV reactor — horizontal tube with three lamp dots
function WtUvReactor({ x, y, w = 120, h = 40, value, unit }) {
  return (
    <g aria-hidden="true">
      <rect x={x} y={y} width={w} height={h} rx="7" fill="var(--sc-fill-lite)" stroke="var(--sc-line)" strokeWidth="1.5" />
      <rect x={x + 8} y={y + h - 11} width={w - 16} height={5} rx="2.5" fill="var(--sc-fill-lite)" />
      {[0.26, 0.5, 0.74].map((f, i) => (
        <circle key={i} cx={x + w * f} cy={y + 14} r="4.6" fill="var(--sc-node)" stroke="var(--sc-line)" strokeWidth="1.4" />
      ))}
    </g>
  );
}
// vertical pressure filter vessel (one of the two in the filter skid)
function WtFilterVessel({ cx, top, w = 40, h = 150 }) {
  const x = cx - w / 2, r = w / 2;
  return (
    <g aria-hidden="true">
      <path d={`M${x},${top + r} a${r},${r} 0 0 1 ${w},0 V${top + h - r} a${r},${r} 0 0 1 ${-w},0 Z`} fill="var(--sc-vessel)" stroke="var(--sc-edge)" strokeWidth="1.4" />
      <rect x={x + 5} y={top + h * 0.34} width={w - 10} height={h * 0.6} rx="3" style={{ fill: "color-mix(in srgb, var(--sc-water) 50%, var(--sc-vessel))" }} />
    </g>
  );
}
// chiller / heat-pump cabinet — dark enclosure with a compressor glyph
function WtChiller({ x, y, w = 132, h = 84, onClick }) {
  return (
    <Eq onClick={onClick} title={onClick ? "Chiller / heat pump" : undefined}>
      <rect className="wtm-chbox" x={x} y={y} width={w} height={h} rx="4" />
      <circle cx={x + 30} cy={y + h / 2 + 6} r="15" fill="var(--sc-edge)" stroke="var(--sc-line)" strokeWidth="1.4" />
      <path d={`M${x + 30},${y + h / 2 - 9} V${y + h / 2 + 21} M${x + 18},${y + h / 2 + 6} h24`} stroke="var(--sc-line)" strokeWidth="2.4" strokeLinecap="round" />
      <text className="wtm-chttl" x={x + 54} y={y + 30} >Chiller /</text>
      <text className="wtm-chttl" x={x + 54} y={y + 46} >heat pump</text>
    </Eq>
  );
}
// plain process box (heat pump / fish barrier destination block)
function WtBlock({ x, y, w, h, label, onClick }) {
  return (
    <Eq onClick={onClick} title={onClick ? label : undefined}>
      <rect className="rasm-box" x={x} y={y} width={w} height={h} rx="4" />
      <text className="wtm-blk" x={x + w / 2} y={y + h / 2 + 5} textAnchor="middle">{label}</text>
    </Eq>
  );
}

/* ───────────── layout grid ───────────── */
// main raw-water line runs at y = main: intake → pump → filter skid → UV → heat exchanger.
// The exchanger's raw side leaves through its top (make-up water), its drain side enters at the
// bottom (from the growth drain pump) and leaves right through the booster to the Fish Barrier.
const WT = {
  main: 380, flagL: 40, flagR: 1296, flagW: 120,
  pump: 230,                                   // column of the intake + loop pumps
  skid: { x: 430, y: 290, w: 96, h: 180 },
  uv: { x: 580, w: 120, h: 40 },
  hx: { x: 870, s: 58 },                       // centre x = 899
  booster: 1030,
  mk: { x: 960, rows: [170, 270], valve: 1130 },
  rows: { a: 560, b: 700, c: 840 },
  hp: { x: 1000, y: 655, w: 150, h: 230 },
  ch: { x: 930, y: 440, w: 132, h: 84 },
  // chiller glycol loop: chiller → 3-way shunt valve → chiller exchanger → back to the chiller's
  // left wall; the valve's bypass port drops onto the return. The exchanger's process side is a
  // side-stream of the growth loop: in from row b ahead of the heat pump, out to row b after it.
  chx: { x: 931, y: 596, s: 58 },              // centre (960, 625)
  gly: { sup: 960, feed: 1040, valve: 560, ret: 915, retIn: 482, out: 1165 },
};
const WT_HXC = WT.hx.x + WT.hx.s / 2;

/* ───────────── pipe network (gray hairlines, status carries color) ───────────── */
// fluid-tagged pipe network (NJ_FLUIDS): raw = intake / make-up water, proc = treated water
// to the departments, drain = drain water through the exchanger to the fish barrier,
// glycol = heat-control loops.
const WTM_PIPES = (() => {
  const fl = WT.flagL + WT.flagW, hxTop = WT.main - WT.hx.s / 2, hxBot = WT.main + WT.hx.s / 2;
  const chBot = WT.ch.y + WT.ch.h, cxTop = WT.chx.y, cxC = WT.chx.y + WT.chx.s / 2;
  return [
    // intake → pump → filter skid → UV → heat exchanger (one straight run; symbols drawn over it)
    { k: "raw", d: `M${fl},${WT.main} H${WT.hx.x}` },
    // heat exchanger top → make-up header → DPT1 / DPT2 valves → flags
    { k: "proc", d: `M${WT_HXC},${hxTop} V${WT.mk.rows[0]} H${WT.flagR}` },
    { k: "proc", d: `M${WT.mk.x},${WT.mk.rows[0]} V${WT.mk.rows[1]} H${WT.flagR}` },
    // drain pump (growth) → exchanger bottom; exchanger → drain booster pump → Fish Barrier
    { k: "drain", d: `M${fl},${WT.rows.a} H${WT_HXC} V${hxBot}` },
    { k: "drain", d: `M${WT.hx.x + WT.hx.s},${WT.main} H${WT.flagR}` },
    // energy-system circulation loops through the heat pump, back to the RAS
    { k: "glycol", d: `M${fl},${WT.rows.b} H${WT.flagR}` },
    { k: "glycol", d: `M${fl},${WT.rows.c} H${WT.flagR}` },
    // chiller glycol: supply out of the chiller's bottom → right port of the horizontal 3-way
    // shunt valve; bypass from the return → left port; mixed glycol leaves the bottom port into
    // the chiller exchanger's top, out of its left side and back up into the chiller
    { k: "glycol", d: `M${WT.gly.feed},${chBot} V${WT.gly.valve} H${WT.gly.sup + 15.8}` },
    { k: "glycol", d: `M${WT.gly.sup},${WT.gly.valve + 10.3} V${cxTop}` },
    { k: "glycol", d: `M${WT.chx.x},${cxC} H${WT.gly.ret} V${WT.gly.retIn} H${WT.ch.x}` },
    { k: "glycol", d: `M${WT.gly.sup - 15.8},${WT.gly.valve} H${WT.gly.ret}` },
    // growth loop side-stream through the chiller exchanger: row b (before the heat pump) →
    // exchanger bottom; exchanger right → row b after the heat pump (on to RAS DPT2)
    { k: "glycol", d: `M${WT.gly.sup},${WT.rows.b} V${cxTop + WT.chx.s}` },
    { k: "glycol", d: `M${WT.chx.x + WT.chx.s},${cxC} H${WT.gly.out} V${WT.rows.b}` },
  ];
})();

function WaterTreatmentMimic() {
  const open = (t) => () => openEquipment(t);
  const fy = (cy) => cy - 17, M = WT.main, R = WT.rows;
  const sum = [
    { x: 40, y: 40, desc: ["Total flow: plant"], v: "65.6", u: "m³/h", tag: "WIN0-FT-PLANT", n: "Total flow: plant" },
    { x: 40, y: 104, desc: ["Total flow: Building 1"], v: "14.0", u: "m³/h", tag: "WIN0-FT-B1", n: "Total flow Building 1" },
    { x: 40, y: 168, desc: ["Total flow: Building 2"], v: "51.6", u: "m³/h", tag: "WIN0-FT-B2", n: "Total flow Building 2" },
    { x: 200, y: 40, t: "UTE0-TT1", desc: ["Outdoor temperature"], v: "15.0", u: "°C", tag: "UTE0-TT1", n: "Outdoor temperature" },
    { x: 200, y: 104, t: "HTL0-JK1", desc: ["Compressor air pressure"], v: "5.2", u: "bar", tag: "HTL0-JK1", n: "Compressor air pressure" },
    { x: 200, y: 168, t: "DPT1-WIN0-TT1", desc: ["Intake water temperature"], v: "6.2", u: "°C", tag: "DPT1-WIN0-TT1", n: "Intake water temperature" },
  ];
  const chList = [
    { v: "7.5", tag: "DPT2-ENS1-TT3", d: "Glycol temp: chiller", n: "Glycol temperature: chiller" },
    { v: "8.6", tag: "DPT2-ENS1-TT1", d: "Glycol temp: chiller return", n: "Glycol temperature: chiller return" },
    { v: "9.2", tag: "DPT2-ENS1-TT2", d: "Process water supply: chiller", n: "Process water temperature supply: chiller" },
    { v: "7.8", tag: "DPT2-ENS1-TT4", d: "Process water after chiller", n: "Process water temperature after chiller" },
  ];
  return (
    <svg className="rasm" viewBox="0 0 1456 950" role="group" aria-label="Water treatment process mimic" preserveAspectRatio="xMidYMid meet">
      {WTM_PIPES.map((p, i) => <path key={"p" + i} d={p.d} className={"rasm-pipe fl-" + p.k} />)}

      {/* ───── summary readouts (top-left) ───── */}
      {sum.map((s) => (
        <g key={s.tag}>
          <Tag2 x={s.x} y={s.y} anchor="start" tag={s.t} desc={s.desc} />
          <RD x={s.x} y={s.y + 20} value={s.v} unit={s.u} tag={s.tag} name={s.n} group="Water Treatment" />
        </g>
      ))}

      {/* ───── off-page connectors: inputs left, outputs right ───── */}
      <Flag x={WT.flagL} y={fy(M)} w={WT.flagW} label="Intake water" />
      <Flag x={WT.flagL} y={fy(R.a)} w={WT.flagW} label="RAS DPT2" />
      <Flag x={WT.flagL} y={fy(R.b)} w={WT.flagW} label="RAS DPT2" />
      <Flag x={WT.flagL} y={fy(R.c)} w={WT.flagW} label="RAS DPT1" />
      <Flag x={WT.flagR} y={fy(WT.mk.rows[0])} w={WT.flagW} label="Make-up DPT1" />
      <Flag x={WT.flagR} y={fy(WT.mk.rows[1])} w={WT.flagW} label="Make-up DPT2" />
      <Flag x={WT.flagR} y={fy(M)} w={WT.flagW} label="Fish Barrier" />
      <Flag x={WT.flagR} y={fy(R.b)} w={WT.flagW} label="RAS DPT2" />
      <Flag x={WT.flagR} y={fy(R.c)} w={WT.flagW} label="RAS DPT1" />

      {/* ───── intake pump ───── */}
      <RD x={WT.pump - 36} y={M - 56} value="0" unit="Hz" tag="WIN0-PBS0-PU1" name="Intake pump speed" group="Water Treatment" />
      <Unit kind="pump" cx={WT.pump} cy={M} running={false} dir="r" tag="WIN0-PBS0-PU1" mode="M" name="Intake pump to plant" group="Water Treatment" onClick={open("WIN0-PBS0-PU1")} />
      <Tag2 x={WT.pump} y={M + 36} tag="WIN0-PBS0-PU1" desc={["Intake pump to plant"]} />
      <Tag2 x={300} y={M - 62} anchor="start" tag="DPT0-WIN0-PT1" desc={["Pressure before", "filter skid"]} />
      <RD x={300} y={M - 29} value="1.8" unit="bar" tag="DPT0-WIN0-PT1" name="Pressure before filter skid" group="Filter Skid" />

      {/* ───── filter skid ───── */}
      <Tag2 x={442} y={218} anchor="start" tag="DPT0-WIN0-PT3" desc={["Differential pressure", "across skid"]} />
      <RD x={442} y={255} value="0.03" unit="bar" tag="DPT0-WIN0-PT3" name="Differential pressure across filter skid" group="Filter Skid" />
      <Eq tag="WIN0-FIL0" title="Filter skid" onClick={open(njBuildEquip("WIN0-FIL0", "Filter skid", "drumfilter", { primary: { l: "ΔP", v: "0.03", u: "bar" }, readouts: [{ l: "Differential pressure", v: "0.03", u: "bar", tag: "DPT0-WIN0-PT3" }] }))}>
        <rect className="wtm-skid" x={WT.skid.x} y={WT.skid.y} width={WT.skid.w} height={WT.skid.h} rx="4" />
        <WtFilterVessel cx={WT.skid.x + 26} top={WT.skid.y + 14} h={WT.skid.h - 28} />
        <WtFilterVessel cx={WT.skid.x + 70} top={WT.skid.y + 14} h={WT.skid.h - 28} />
      </Eq>
      <Tag2 x={WT.skid.x + WT.skid.w / 2} y={WT.skid.y + WT.skid.h + 20} tag="WIN0-FIL0" desc={["Filter skid"]} />

      {/* ───── inlet UV ───── */}
      <Tag2 x={WT.uv.x + WT.uv.w / 2} y={M - 62} tag="WIN0-UV1" desc={["Inlet UV", "Stopped by warning"]} />
      <Eq tag="WIN0-UV1" title="Inlet UV reactor" onClick={open(njBuildEquip("WIN0-UV1", "Inlet UV reactor", "drumfilter", { primary: { l: "Dose", v: "0.0", u: "mj/cm²" }, readouts: [{ l: "UV dose", v: "0.0", u: "mj/cm²", tag: "WIN0-UV1-QT1" }] }))}>
        <WtUvReactor x={WT.uv.x} y={M - WT.uv.h / 2} w={WT.uv.w} h={WT.uv.h} />
      </Eq>
      <RD x={WT.uv.x + 10} y={M + 30} value="0.0" unit="mj/cm²" tag="WIN0-UV1-QT1" name="Inlet UV dose" group="Filter Skid" />

      <Tag2 x={725} y={M - 62} anchor="start" tag="DPT0-WIN0-PT2" desc={["Pressure after", "filter skid"]} />
      <RD x={725} y={M - 29} value="1.8" unit="bar" tag="DPT0-WIN0-PT2" name="Pressure after filter skid" group="Filter Skid" />

      {/* ───── heat exchanger ───── */}
      <Eq tag="WIN0-HEX0" title="Heat exchanger" onClick={open(njBuildEquip("WIN0-HEX0", "Heat exchanger", "drumfilter", { primary: { l: "Temp out", v: "7.2", u: "°C" }, readouts: [{ l: "Make-up water temp after exchanger", v: "7.2", u: "°C", tag: "DPT1-WIN0-TT2" }] }))}>
        <WtHeatExchanger x={WT.hx.x} y={M - WT.hx.s / 2} s={WT.hx.s} />
      </Eq>
      <Tag2 x={WT.hx.x - 8} y={M + 46} anchor="end" tag="WIN0-HEX0" desc={["Heat exchanger"]} />
      <Tag2 x={800} y={228} anchor="start" tag="DPT1-WIN0-TT2" desc={["Make-up temp", "after exchanger"]} />
      <RD x={800} y={262} value="7.2" unit="°C" tag="DPT1-WIN0-TT2" name="Make-up water temp after exchanger" group="Heat Control" />

      {/* ───── drain booster pump → fish barrier ───── */}
      <Unit kind="pump" cx={WT.booster} cy={M} running={false} dir="r" tag="DPT0-ENS0-PU1" mode="M" name="Drain water booster pump" group="Heat Control" onClick={open("DPT0-ENS0-PU1")} />
      <RD x={WT.booster + 50} y={M - 30} value="0" unit="Hz" tag="DPT0-ENS0-PU1" name="Drain water booster pump speed" group="Heat Control" />
      <Tag2 x={WT.booster + 26} y={M + 16} anchor="start" tag="DPT0-ENS0-PU1" desc={["Drain water booster pump"]} />

      {/* ───── make-up water DPT1 / DPT2 ───── */}
      {[
        { y: WT.mk.rows[0], ft: "DPT1-ENS0-FT3", fv: "4.6", rv: "DPT1-ENS0-RV1", op: "23", d: "start feeding", short: "DPT1" },
        { y: WT.mk.rows[1], ft: "DPT2-ENS0-FT3", fv: "9.4", rv: "DPT2-ENS0-RV1", op: "32", d: "growth", short: "DPT2" },
      ].map((r) => (
        <g key={r.rv}>
          <Tag2 x={975} y={r.y - 62} anchor="start" tag={r.ft} desc={["Make-up flow", r.d]} />
          <RD x={975} y={r.y - 29} value={r.fv} unit="m³/h" tag={r.ft} name={"Make-up water flow: " + r.d} group="Heat Control" />
          <Unit kind="valve" cx={WT.mk.valve} cy={r.y} running={true} tag={r.rv} mode="M" name={"Make-up water valve: " + r.d} title={"Make-up valve " + r.short}
            onClick={open(njBuildEquip(r.rv, "Make-up water valve: " + r.d, "valve", { primary: { l: "Opening", v: r.op, u: "%" }, readouts: [{ l: "Valve opening", v: r.op, u: "%", tag: r.rv }] }))} />
          <Tag2 x={1160} y={r.y - 62} anchor="start" tag={r.rv} desc={["Make-up valve", r.d]} />
          <RD x={1160} y={r.y - 29} value={r.op} unit="%" tag={r.rv} name={"Make-up water valve: " + r.d} group="Heat Control" />
        </g>
      ))}

      {/* ───── chiller / heat pump + glycol to the heat pump ───── */}
      <WtChiller x={WT.ch.x} y={WT.ch.y} w={WT.ch.w} h={WT.ch.h} onClick={open(njBuildEquip("DPT2-ENS1", "Chiller / heat pump", "drumfilter", { primary: { l: "Glycol temp", v: "7.5", u: "°C" }, readouts: [{ l: "Glycol temperature, chiller", v: "7.5", u: "°C", tag: "DPT2-ENS1-TT3" }] }))} />
      {chList.map((s, i) => (
        <g key={s.tag}>
          <RD x={1160} y={440 + i * 40} value={s.v} unit="°C" tag={s.tag} name={s.n} group="Heat Control" />
          <Tag2 x={1258} y={448 + i * 40} anchor="start" tag={s.tag} desc={[s.d]} />
        </g>
      ))}
      <Eq tag="DPT2-ENS1-HEX1" title="Chiller exchanger" onClick={open(njBuildEquip("DPT2-ENS1-HEX1", "Chiller exchanger", "drumfilter", { primary: { l: "Process water after chiller", v: "7.8", u: "°C" }, readouts: [{ l: "Process water temperature supply: chiller", v: "9.2", u: "°C", tag: "DPT2-ENS1-TT2" }, { l: "Process water temperature after chiller", v: "7.8", u: "°C", tag: "DPT2-ENS1-TT4" }] }))}>
        <WtHeatExchanger x={WT.chx.x} y={WT.chx.y} s={WT.chx.s} />
      </Eq>
      <Unit kind="valve" cx={WT.gly.sup} cy={WT.gly.valve} running={true} tag="DPT2-ENS1-MV1" name="Chiller shunt valve"
        onClick={open(njBuildEquip("DPT2-ENS1-MV1", "Chiller shunt valve", "valve", { primary: { l: "Opening", v: "0", u: "%" }, readouts: [{ l: "Valve opening", v: "0", u: "%", tag: "DPT2-ENS1-MV1" }] }))} />
      <Tag2 x={1050} y={542} anchor="start" tag="DPT2-ENS1-MV1" desc={["Chiller shunt valve"]} />
      <RD x={1050} y={562} value="0" unit="%" tag="DPT2-ENS1-MV1" name="Chiller shunt valve opening" group="Heat Control" />

      {/* ───── heat-control rows ───── */}
      {[
        { y: R.a, pu: "DPT2-ENS0-PU2", hz: "0", run: false, pn: "Drain pump: growth", pd: ["Drain pump: growth"], pt: "Drain pump speed: growth",
          ft: "DPT2-ENS0-FT2", fv: "0.0", fd: ["Drain water flow to", "exchanger: growth"], fn: "Drain water flow to exchanger: growth" },
        { y: R.b, pu: "DPT2-ENS0-PU1", hz: "60", run: true, pn: "Energy system circulation pump: growth", pd: ["Energy system circ", "pump: growth"], pt: "Energy circ pump speed: growth",
          ft: "DPT2-ENS0-FT1", fv: "16.8", fd: ["Circulated flow to", "heat pump: growth"], fn: "Circulated flow to heat pump: growth",
          ts: "DPT2-SMP0-TT1", tv: "11.6", tn: "Temperature pump sump: DPT2", to: "DPT2-ENS0-TT1", tov: "15.2", tod: ["Temperature to growth", "after heat pump"], ton: "Temperature to growth after heat pump" },
        { y: R.c, pu: "DPT1-ENS0-PU1", hz: "50", run: true, pn: "Energy system circulation pump: start feeding", pd: ["Energy system circ", "pump: start feeding"], pt: "Energy circ pump speed: start feeding",
          ft: "DPT1-ENS0-FT1", fv: "17.5", fd: ["Circulated flow to", "heat pump: start feeding"], fn: "Circulated flow to heat pump: start feeding",
          ts: "DPT1-SMP0-TT1", tv: "12.2", tn: "Temperature pump sump: DPT1", to: "DPT1-ENS0-TT1", tov: "14.8", tod: ["Temperature to", "start feeding"], ton: "Temperature to start feeding" },
      ].map((r) => (
        <g key={r.pu}>
          <RD x={WT.pump - 36} y={r.y - 56} value={r.hz} unit="Hz" tag={r.pu} name={r.pt} group="Heat Control" />
          <Unit kind="pump" cx={WT.pump} cy={r.y} running={r.run} dir="r" tag={r.pu} mode="M" name={r.pn} group="Heat Control" onClick={open(r.pu)} />
          <Tag2 x={WT.pump} y={r.y + 36} tag={r.pu} desc={r.pd} />
          <Tag2 x={330} y={r.y - 62} anchor="start" tag={r.ft} desc={r.fd} />
          <RD x={330} y={r.y - 29} value={r.fv} unit="m³/h" tag={r.ft} name={r.fn} group="Heat Control" />
          {r.ts && <Tag2 x={520} y={r.y - 62} anchor="start" tag={r.ts} desc={["Temperature", "pump sump"]} />}
          {r.ts && <RD x={520} y={r.y - 29} value={r.tv} unit="°C" tag={r.ts} name={r.tn} group="Heat Control" />}
          {r.to && <Tag2 x={1180} y={r.y - 62} anchor="start" tag={r.to} desc={r.tod} />}
          {r.to && <RD x={1180} y={r.y - 29} value={r.tov} unit="°C" tag={r.to} name={r.ton} group="Heat Control" />}
        </g>
      ))}

      {/* heat pump: both circulation loops pass through it */}
      <WtBlock x={WT.hp.x} y={WT.hp.y} w={WT.hp.w} h={WT.hp.h} label="Heat pump" onClick={open(njBuildEquip("DPT0-ENS0-HP1", "Heat pump", "drumfilter", { primary: { l: "Temp to growth", v: "15.2", u: "°C" }, readouts: [{ l: "Temperature to growth after heat pump", v: "15.2", u: "°C", tag: "DPT2-ENS0-TT1" }] }))} />
    </svg>
  );
}

/* ───────────── parameter dock content (reused in the drawer) ───────────── */
const WT_TABS = ["General", "Heat control RAS", "Make-up water"];
const WT_PARAMS = {
  "General": [
    { h: "Intake pressure booster · WIN0-PBS0" },
    { l: "Intake water pressure after exchanger", v: "0.3 bar" },
    { l: "Intake water pressure setpoint", v: "2.5 bar", edit: true, min: 0, max: 6, step: 0.1, trend: true, trendTag: "WIN0-PBS0-PT1" },
    { l: "Intake pump start hysteresis", v: "0.40 bar", edit: true, min: 0, max: 2, step: 0.05 },
    { h: "Filter skid · WIN0-FIL0" },
    { l: "Differential pressure across filter skid", v: "0.03 bar", trend: true, trendTag: "DPT0-WIN0-PT3" },
    { l: "Backwash trigger ΔP setpoint", v: "0.45 bar", edit: true, min: 0.1, max: 1, step: 0.01 },
    { h: "Inlet UV · WIN0-UV1" },
    { l: "UV dose", v: "0.0 mj/cm²", trend: true, trendTag: "WIN0-UV1-QT1" },
    { l: "UV intensity setpoint", v: "85 %", edit: true, min: 0, max: 100, step: 1 },
  ],
  "Heat control RAS": [
    { h: "Heating water" },
    { l: "Circulated flow to heat pump, Start feeding", v: "17.5 m³/h", trend: true, trendTag: "DPT1-ENS0-FT1" },
    { l: "Flow setpoint over top exchanger, Start feeding", v: "25.0 m³/h", edit: true, min: 0, max: 50, step: 0.5 },
    { l: "Circulated flow to heat pump, Growth", v: "16.8 m³/h", trend: true, trendTag: "DPT2-ENS0-FT1" },
    { l: "Flow setpoint over top exchanger, Growth", v: "22.0 m³/h", edit: true, min: 0, max: 50, step: 0.5 },
    { h: "Chiller · DPT2-ENS1" },
    { l: "Chiller mode", mode: "Cooling" },
    { l: "Chiller setpoint", v: "12.0 °C", edit: true, min: 4, max: 20, step: 0.5 },
    { l: "Max shunt valve opening", v: "90.0 %", edit: true, min: 0, max: 100, step: 1 },
    { l: "Process water temp after chiller", v: "7.8 °C", trend: true, trendTag: "DPT2-ENS1-TT4" },
  ],
  "Make-up water": [
    { h: "Make-up DPT1, Start feeding" },
    { l: "Make-up water flow", v: "4.6 m³/h", trend: true, trendTag: "DPT1-ENS0-FT3" },
    { l: "Water exchange setpoint", v: "2.0 m³/h", edit: true, min: 0, max: 10, step: 0.1 },
    { l: "Make-up valve opening", v: "23 %", trend: true, trendTag: "DPT1-ENS0-RV1" },
    { h: "Make-up DPT2, Growth" },
    { l: "Make-up water flow", v: "9.4 m³/h", trend: true, trendTag: "DPT2-ENS0-FT3" },
    { l: "Water exchange setpoint", v: "5.0 m³/h", edit: true, min: 0, max: 10, step: 0.1 },
    { l: "Make-up valve opening", v: "32 %", trend: true, trendTag: "DPT2-ENS0-RV1" },
    { l: "Max water exchange adjustment", v: "0.0 m³/h", edit: true, min: 0, max: 5, step: 0.1 },
  ],
};

function WaterTreatmentScreen() {
  const [dock, setDock] = React.useState(false);
  const [full, setFull] = React.useState(false);
  React.useEffect(() => {
    if (!full) return;
    const onKey = (e) => { if (e.key === "Escape") setFull(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [full]);
  return (
    <AppShell active="navigation" title="Water Treatment" statusLevel="ok">
      <div className="pagehead">
        <div className="pagehead-row">
          <div>
            <p className="pagehead-sub">Intake · heat control · live</p>
          </div>
          <div className="pagehead-right"><DeptTabs active="Water Treatment" /></div>
        </div>
      </div>
      <div className="tank-toolbar">
        <button className={"btn btn-secondary" + (dock ? " btn-active" : "")} onClick={() => setDock((d) => !d)}><Icon name="sliders-horizontal" size={16} /> Parameters</button>
        <button className="btn btn-secondary" onClick={() => window.openTrendWindow && window.openTrendWindow()}><Icon name="line-chart" size={16} /> Trends</button>
        <button className="btn btn-secondary" onClick={() => setFull(true)}><Icon name="maximize-2" size={16} /> SCADA view</button>
      </div>

      <div className="card rasm-card">
        <div className="card-head">
          <div className="card-head-l"><Icon name="droplets" size={16} color="var(--slate-600)" /><span className="card-title">Water Treatment · WIN0 · Plant intake</span></div>
          <span className="caption">Click equipment for controls · tap a value's trend icon to send it to Trends</span>
        </div>
        <div className="card-body rasm-body"><WaterTreatmentMimic /></div>
        <div className="ras-legend">
          <span className="ci"><span className="statusdot" style={{ background: "var(--sc-run)" }} /> Running / open</span>
          <span className="ci"><span className="statusdot" style={{ background: "var(--sc-stop)" }} /> Stopped / closed</span>
          <span className="ci"><span className="rasm-leg-chip">A</span> Auto</span>
          <span className="ci"><span className="rasm-leg-chip man">M</span> Manual</span>
          <span className="ras-leg-div" aria-hidden="true" />
          <FluidLegend of={["raw", "proc", "drain", "glycol"]} />
          <span className="ci" style={{ marginLeft: "auto", color: "var(--slate-500)" }}><Icon name="line-chart" size={14} /> Tap a value's trend icon → send to Trends</span>
        </div>
      </div>

      {dock && <div className="dock-drawer-scrim" onClick={() => setDock(false)} />}
      <div className={"dock-drawer" + (dock ? " open" : "")} aria-hidden={!dock}>
        <button className="dock-drawer-x" title="Close" onClick={() => setDock(false)}><Icon name="x" size={20} /></button>
        <ParamTabs dock tabs={WT_TABS} params={WT_PARAMS} title="Water Treatment · parameters" />
      </div>

      {full && (
        <div className="rasm-full" role="dialog" aria-label="SCADA view">
          <div className="rasm-full-bar">
            <span className="rasm-full-title"><Icon name="droplets" size={16} /> Water Treatment · WIN0 · SCADA view</span>
            <div className="rasm-full-bar-r">
              <button className="btn btn-secondary btn-sm" onClick={() => window.openTrendWindow && window.openTrendWindow()}><Icon name="line-chart" size={14} /> Trends</button>
              <button className="rasm-full-x" title="Close (Esc)" onClick={() => setFull(false)}><Icon name="x" size={20} /></button>
            </div>
          </div>
          <div className="rasm-full-inner"><ScadaZoom><WaterTreatmentMimic /></ScadaZoom></div>
        </div>
      )}
    </AppShell>
  );
}

window.__njSystemScreens = Object.assign(window.__njSystemScreens || {}, {
  "Water Treatment": WaterTreatmentScreen,
});
Object.assign(window, { WaterTreatmentMimic, WaterTreatmentScreen });
