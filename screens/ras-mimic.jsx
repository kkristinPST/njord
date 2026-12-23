// ras-mimic.jsx — faithful RAS process mimic (P&ID-style), rebuilt from the legacy
// SCADA capture. Symbols (pump / blower / motor / CO₂-fan / dose valve / O₂ cone /
// vessels) are recreated from the customer's own symbol set so the picture reads the
// way operators already know it. Two interaction layers:
//   • clicking a piece of EQUIPMENT (pump, blower, valve, cone, drum filter) → its popup
//   • hovering a VALUE readout reveals a small trend icon; clicking ONLY that icon
//     sends the parameter to the Trends register and surfaces a subtle toast (the
//     floating Trends window is opened separately, from the top-bar "Trends" button)
// Pure SVG (scales to its card); window.RasMimic replaces the old abstract mimic.

/* ───────────────────────── symbols ───────────────────────── */
// FLOW DIRECTION + STOPPED TURN (Njord convention, not in the written rules; Ignition's Motor
// template does the same): pumps, motors and blowers point ALONG their pipe flow (rules §4)
// and turn 90° when they are not running, so a stopped machine reads as "across the line".
// `dir` is the flow direction at the symbol: "r" | "l" | "u" | "d". Each glyph declares the
// direction it points when unrotated (pump ▲ = "u", blower narrow end ▼ = "d", motor bar = "u").
const NJ_DIR_DEG = { u: 0, r: 90, d: 180, l: 270 };
function njSymRot(dir, base, running) {
  if (!dir) return 0;
  return ((NJ_DIR_DEG[dir] || 0) - (NJ_DIR_DEG[base] || 0) + (running ? 0 : 90) + 360) % 360;
}
// centrifugal pump — light "windowed" disc; HP-HMI: solid neutral when running, light when stopped
function SymPump({ cx, cy, s = 1.25, running, dir }) {
  const body = running ? "var(--sc-run)" : "var(--sc-stop)";
  return (
    <g className={running ? "sc-on" : "sc-off"} transform={`translate(${cx},${cy}) rotate(${njSymRot(dir, "u", running)}) scale(${s}) translate(-17.32,-16.43)`}>
      <path d="M33.75 16.4297C33.75 7.3558 26.3942 0 17.3203 0C8.24645 0 0.890625 7.3558 0.890625 16.4297C0.890625 25.5035 8.24645 32.8594 17.3203 32.8594C26.3942 32.8594 33.75 25.5035 33.75 16.4297Z" fill="var(--sc-fill-lite)" />
      <path d="M17.2688 0.102936C8.22342 0.102936 0.890625 7.43573 0.890625 16.4812C0.890625 25.5267 8.22353 32.8594 17.2688 32.8594C26.3142 32.8594 33.6471 25.5266 33.6471 16.4812C33.6471 7.43562 26.3142 0.102936 17.2688 0.102936ZM17.013 2.66203L3.48148 17.2165C3.46834 16.9704 3.44972 16.73 3.44972 16.4807C3.44972 8.93509 9.50045 2.80004 17.013 2.66203ZM17.5247 2.66203C25.0374 2.80013 31.088 8.93565 31.088 16.4816C31.088 16.7309 31.0694 16.9713 31.0562 17.2174L17.5247 2.66203ZM4.44119 21.6318L30.0967 21.6318C28.0529 26.7094 23.0782 30.3007 17.2695 30.3007C11.4608 30.3007 6.48472 26.7094 4.44119 21.6318Z" className="sc-body" fill={body} />
    </g>
  );
}
// CO₂ stripping fan / blower — two-leaf rotor
function SymFan({ cx, cy, s = 1.25, running, dir }) {
  const body = running ? "var(--sc-run)" : "var(--sc-stop)";
  return (
    <g className={running ? "sc-on" : "sc-off"} transform={`translate(${cx},${cy}) rotate(${njSymRot(dir, "d", running)}) scale(${s}) translate(-17.32,-16.43)`}>
      <path d="M33.75 16.4297C33.75 7.3558 26.3942 0 17.3203 0C8.24645 0 0.890625 7.3558 0.890625 16.4297C0.890625 25.5035 8.24645 32.8594 17.3203 32.8594C26.3942 32.8594 33.75 25.5035 33.75 16.4297Z" fill="var(--sc-fill-lite)" />
      <path d="M0.890625 16.4324C0.890625 7.38686 8.21067 0.0664062 17.2567 0.0664062C26.3026 0.0664062 33.6227 7.38635 33.6227 16.4324C33.6227 25.4785 26.3026 32.7985 17.2567 32.7985C8.21067 32.7985 0.890625 25.4785 0.890625 16.4324ZM3.26523 16.4324C3.26523 22.1259 6.6631 27.0193 11.5443 29.2045L7.91822 6.06838C5.07763 8.62916 3.26523 12.3066 3.26523 16.4324ZM22.9685 29.2045C27.8497 27.0203 31.2476 22.1265 31.2476 16.4324C31.2476 12.3068 29.4353 8.62833 26.5947 6.06735L22.9685 29.2045Z" className="sc-body" fill={body} />
    </g>
  );
}
// motor — used inside drum filter & sump agitator. Same two-tone rule as pump/fan/valve: the ring + shaft
// are the BODY (run/stop fill), the ground is always --sc-fill-lite. It used to paint ring and shaft in
// --sc-edge in both states, so a stopped motor read almost as dark as a running one.
function SymMotor({ cx, cy, s = 1, running, dir }) {
  const body = running ? "var(--sc-run)" : "var(--sc-stop)";
  return (
    <g className={running ? "sc-on" : "sc-off"} transform={`translate(${cx},${cy}) rotate(${njSymRot(dir, "u", running)}) scale(${s}) translate(-21.08,-18.55)`}>
      <path d="M39.637 18.5555C39.637 8.30849 31.3302 0.00164795 21.0832 0.00164795C10.8361 0.00164795 2.5293 8.30849 2.5293 18.5555C2.5293 28.8025 10.8361 37.1094 21.0832 37.1094C31.3302 37.1094 39.637 28.8025 39.637 18.5555Z" className="sc-body" fill={body} />
      <path d="M36.7374 18.5561C36.7374 9.91019 29.7285 2.90129 21.0826 2.90129C12.4366 2.90129 5.42773 9.91019 5.42773 18.5561C5.42773 27.202 12.4366 34.2109 21.0826 34.2109C29.7285 34.2109 36.7374 27.202 36.7374 18.5561Z" fill="var(--sc-fill-lite)" />
      <path d="M15.2852 5.79898L15.2852 31.3105H26.8813V5.79898H15.2852Z" className="sc-body" fill={body} />
    </g>
  );
}
// drum filter — a box like the blower cabinets: its speed readout sits INSIDE at the top, the drum
// (motor glyph) below it. Same indicator rule as every machine (mode chip left, alarm badge, run/stop
// trend right, level with the drum) and the same stopped turn. Box: 84 × 70, centred on (cx, cy).
const NJ_DRUM = { w: 84, h: 70, glyph: 12 };
function SymDrum({ cx, cy, running, dir }) {
  const { w, h, glyph } = NJ_DRUM;
  return (
    <g>
      <rect className="rasm-cab" x={cx - w / 2} y={cy - h / 2} width={w} height={h} rx="4" />
      <SymMotor cx={cx} cy={cy + glyph} s={0.7} running={running} dir={dir} />
    </g>
  );
}
// dose / control valve — bowtie. The triangles point ALONG the pipe, so the valve's orientation
// must follow its run: horizontal by default (rules §4: valves are always horizontal, as the
// Ignition valve templates are); `vertical` only where a valve truly sits on a vertical run.
function SymValve({ cx, cy, s = 1.1, running, vertical }) {
  const body = running ? "var(--sc-run)" : "var(--sc-stop)";
  return (
    <g className={running ? "sc-on" : "sc-off"} transform={`translate(${cx},${cy})${vertical ? "" : " rotate(90)"} scale(${s}) translate(-10.32,-16.15)`}>
      <path fillRule="evenodd" clipRule="evenodd" d="M19.6426 1.79492L10.3217 15.7762L1.00081 1.79492L19.6426 1.79492Z" className="sc-body" fill={body} stroke="var(--sc-edge)" strokeWidth="0.926" />
      <path fillRule="evenodd" clipRule="evenodd" d="M19.6426 30.5008H1.00081L10.3217 16.5195L19.6426 30.5008Z" className="sc-body" fill={body} stroke="var(--sc-edge)" strokeWidth="0.926" />
    </g>
  );
}
// oxygenation cone (DOX) — static
function SymCone({ cx, cy, s = 1.05 }) {
  return (
    <g className="sc-cone" transform={`translate(${cx},${cy}) scale(${s}) translate(-14.18,-22.6)`}>
      <path fillRule="evenodd" clipRule="evenodd" d="M14.1813 0.0395715C12.079 0.0395715 10.3748 0.32475 10.3748 0.676527V1.18609C10.3748 1.36717 10.837 1.53962 11.6436 1.66033V3.7339L4.10116 41.5981C4.05696 41.7154 4.03337 41.8333 4.03077 41.9514C4.03077 41.9909 4.03727 42.0296 4.04572 42.0678C4.04572 42.0737 4.05221 42.0797 4.05221 42.0857C4.28151 43.7894 8.7468 45.1341 14.1814 45.1361C19.615 45.1342 24.0799 43.79 24.3106 42.0867C24.3106 42.0906 24.3041 42.0946 24.3041 42.0986C24.3197 42.0504 24.3301 42.0016 24.3301 41.9513C24.3236 41.8416 24.3047 41.732 24.2646 41.6229L22.9596 35.0721L22.0229 30.37L16.7171 3.73341V1.65932C17.5229 1.53873 17.9842 1.36648 17.9859 1.18559V0.676018C17.9859 0.324241 16.2817 0.0390625 14.1794 0.0390625L14.1813 0.0395715Z" fill="var(--sc-vessel)" stroke="var(--sc-edge)" strokeWidth="0.926" />
      <path d="M14 41.6453C16.5068 41.6453 18.539 39.5653 18.539 36.9994C18.539 34.4336 16.5068 32.3535 14 32.3535C11.4931 32.3535 9.46094 34.4336 9.46094 36.9994C9.46094 39.5653 11.4931 41.6453 14 41.6453Z" fill="var(--sc-line)" stroke="var(--sc-edge)" strokeWidth="0.69" />
      <path d="M14 27.6453C16.5068 27.6453 18.539 25.5653 18.539 22.9994C18.539 20.4336 16.5068 18.3535 14 18.3535C11.4931 18.3535 9.46094 20.4336 9.46094 22.9994C9.46094 25.5653 11.4931 27.6453 14 27.6453Z" fill="var(--sc-line)" stroke="var(--sc-edge)" strokeWidth="0.69" />
    </g>
  );
}
// auto / manual mode chip. Manual is drawn like Auto — outline + letter, no fill — with only
// the colour differing. A filled chip carried more weight than the alarm badges beside it,
// and the fill/glyph contrast pair it needed is what kept failing across the three themes.
// Outline and letter share ONE token, so there is no second colour to keep legible.
function ModeChip({ x, y, mode, tag }) {
  const man = mode === "M";
  if (tag && njEqOos(tag)) return (
    <g className="rasm-eqoos-chip">
      <title>Equipment out of service</title>
      <rect x={x} y={y} width="17" height="17" rx="3" />
      <g transform={`translate(${x + 3},${y + 3}) scale(0.46)`}><rect x="3" y="11" width="18" height="11" rx="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" /></g>
    </g>
  );
  return (
    <g>
      <title>{man ? "Manual mode" : "Automatic mode"}</title>
      <rect x={x} y={y} width="17" height="17" rx="3" fill="var(--sc-node)" stroke={man ? "var(--sc-manual)" : "var(--slate-300)"} strokeWidth="1.2" />
      <text className="rasm-mode" x={x + 8.5} y={y + 12.5} textAnchor="middle" fill={man ? "var(--sc-manual)" : "var(--slate-600)"}>{mode}</text>
    </g>
  );
}
// `GreenMark` is GONE. It came from the legacy sheet as a green square with a white X read as
// "signal online", but nothing in this product ever set or cleared it — a constant dressed as
// state, most likely a maintenance marker originally. If that meaning is wanted it should
// return as real state with a source behind it. The component and every call site (RAS,
// DPT2 RAS, Water Treatment dosing pumps) are removed.

/* ───────────── labelled bits ───────────── */
function Tag2({ x, y, tag, desc, anchor = "middle" }) {
  useMimicAlarms();
  const alarm = tag ? njTagAlarm(tag) : null;
  return (
    <g aria-hidden="true" className={alarm ? "abn " + njAlarmTone(alarm) : undefined}>
      {tag && <text className="rasm-tag" x={x} y={y} textAnchor={anchor}>{tag}</text>}
      {desc && desc.map((d, i) => <text key={i} className="rasm-desc" x={x} y={y + 13 + i * 12} textAnchor={anchor}>{d}</text>)}
    </g>
  );
}
const lcPath = "M3 3 L3 13 L15 13"; // y-axis + x-axis for the mini line-chart glyph
// value readout. The box itself is NOT clickable — hovering it reveals a small trend
// icon, and clicking ONLY that icon sends the parameter to the Trends register.
// active-state hook: is a pen for this tag currently on the Trends register?
// the pen a tag lands as: catalog tags resolve to their catalog pen id, so the "on" check and
// the remove must use THIS id — checking the raw tag never matched and every click re-sent
function rdPenId(tag) { const c = tag && window.TREND_BY_TAG && TREND_BY_TAG[tag]; return (c && c.tag) || tag; }
// one icon, two states (like TrendBtn): first click sends, next click takes it back out
function rdToggleTrend(tag, meta, active) {
  if (active) { trendStore.remove(rdPenId(tag)); njToast((meta.name || tag) + " removed from Trends"); }
  else njSendToTrend(tag, meta);
}
function useTrendActive(tag) {
  const [, f] = React.useReducer((x) => x + 1, 0);
  React.useEffect(() => { const s = window.trendStore; return s && s.sub ? s.sub(f) : undefined; }, []);
  const s = window.trendStore;
  const id = rdPenId(tag);
  return !!(tag && s && (s.pens || []).some((p) => p.id === id));
}
// Readouts come in TWO widths only (rules §7: one Sensor Box size), so value boxes line up and
// read as one family: 72 for ordinary values, 88 when the value + unit would not fit. `w` is
// for a box inside a fixed frame (a cabinet face) and nothing else.
function njRdWidth(value, unit) {
  const need = String(value == null ? "" : value).length * 8.4 + (unit ? (String(unit).length + 1) * 6 : 0) + 14;
  return need <= 72 ? 72 : 88;
}
function RD({ x, y, w: wIn, h = 25, value, unit, tag, name, group, accent, mono = true, trX }) {
  const w = wIn || njRdWidth(value, unit);
  const trendable = !!tag;
  const active = useTrendActive(tag);
  const quick = window.useQuickTrend ? window.useQuickTrend() : true;
  useMimicAlarms();
  // the readout carries the tag already, so every mimic in the facility gets alarm-aware
  // values from this one place — no per-screen wiring
  const alarm = tag ? njTagAlarm(tag) : null;
  const supp = tag && !alarm ? njTagSupp(tag) : null;
  const send = (e) => { e.stopPropagation(); e.preventDefault(); rdToggleTrend(tag, { name, unit, value: String(value), group }, active); };
  // clicking the value opens the SENSOR dialog (screens/sensor.jsx); the trend icon stays a
  // one-click shortcut while Quick trending is on (Preferences) and disappears when it is off
  const open = (e) => { e.stopPropagation(); e.preventDefault(); if (window.openSensor) openSensor({ tag, name: name || tag, unit, value, group }); };
  return (
    <g className={"rasm-rd" + (trendable ? " t" : "") + (alarm ? " abn " + njAlarmTone(alarm) : "") + (supp ? " sup" : "")}>
      <title>{[name || tag || "", alarm ? njAlarmTitle(alarm) : supp ? njSuppTitle(supp) : null].filter(Boolean).join(" · ")}</title>
      <g className="rasm-rd-hit" onClick={trendable ? open : undefined} role={trendable ? "button" : undefined} {...(trendable ? njActivate(open) : null)}
        aria-label={trendable ? [(name || tag) + " " + value + (unit ? " " + unit : ""), alarm ? njAlarmTitle(alarm) : supp ? njSuppTitle(supp) : null].filter(Boolean).join(", ") : undefined}>
        <rect className="rasm-rd-box" x={x} y={y} width={w} height={h} rx="4" />
        <text className={"rasm-rd-v" + (mono ? "" : " s")} x={x + w / 2} y={y + h / 2 + 5} textAnchor="middle" fill={accent}>{value}<tspan className="rasm-rd-u"> {unit}</tspan></text>
      </g>
      {trendable && quick && (
        <g className={"rasm-rd-tr" + (active ? " on" : "")} transform={`translate(${trX != null ? trX : x + w + 13},${y + h / 2})`} onClick={send} role="button" {...njActivate(send)}
          aria-label={(active ? "Remove from Trends: " : "Send to Trends: ") + (name || tag)}>
          <title>{(active ? "In Trends · click to remove · " : "Send to Trends · ") + (name || tag)}</title>
          {/* hit area ≥ 24 CSS px at the mimic's scale; it grows right and down/up, never over the value box */}
          <rect className="rasm-rd-trhit" x={-11} y={-15.5} width={31} height={31} />
          <rect className="rasm-rd-trbg" x={-9} y={-9} width={18} height={18} rx={4.5} />
          <g className="rasm-rd-trln" transform="translate(-6.3,-5.6) scale(0.7)"><path d={lcPath} /><path d="M6 10 L9 7 L11 9 L15 4" /></g>
        </g>
      )}
    </g>
  );
}
// equipment hit wrapper (click → popup). `tag` is optional and additive: give it one and the
// symbol body recolours when that tag has a standing alarm. `mark` is the symbol's own anchor
// point [x,y] for the priority badge — passed in, never measured: getBBox inside an effect
// never resolved in time here, so the badge rendered on nothing, and re-measuring on every
// render would have looped. A symbol already knows its cx/cy; the DOM did not.
// `mark` sits in the MODE-CHIP COLUMN, directly under the chip — each alarm-capable symbol's
// ModeChip moved up ~12u to make room. Not a flank and not inside the glyph: the RD box is
// above, Tag2 below, the trend affordance right, and the body is only outlined now.
// Without `mark`, the anchor is read from the first child's own geometry props (box: lower-right
// inside corner; round symbol: just below-right of centre). Props, not the DOM, for the reason above.
function eqAutoMark(children) {
  let at = null;
  React.Children.forEach(children, (c) => {
    if (at || !c || !c.props) return;
    const p = c.props, n = (v) => typeof v === "number";
    const w = n(p.width) ? p.width : p.w, h = n(p.height) ? p.height : p.h;
    if (n(p.x) && n(p.y) && n(w) && n(h)) at = [p.x + w - 9, p.y + h - 10];
    else if (n(p.cx) && n(p.cy)) at = [p.cx + 12, p.cy + 15];
  });
  return at;
}
function Eq({ onClick, title, children, tag, mark: markIn }) {
  useMimicAlarms();
  const mark = markIn || (tag ? eqAutoMark(children) : null);
  const alarm = tag ? njTagAlarm(tag) : null;
  const supp = tag && !alarm ? njTagSupp(tag) : null;
  const eqOos = njEqOos(tag);
  // the popup a symbol opens is often a SHARED spec (both CO₂ fans open DPT1-STR0-FAN), so the
  // clicked symbol's own tag is handed over — its alarms must appear in the popup it opens
  const click = onClick ? (e) => { window.__njEqClickTag = tag || null; try { onClick(e); } finally { window.__njEqClickTag = null; } } : null;
  return (
    <g className={(onClick ? "rasm-eq" : "") + (eqOos ? " eq-oos" : "") + (alarm ? " rasm-eq-abn " + njAlarmTone(alarm) + (alarm.state === "unack" ? " unack" : "") : "")}
      onClick={click} role={onClick ? "button" : undefined} {...(click ? njActivate(click) : null)}>
      {(title || alarm || supp || eqOos) && <title>{[title, eqOos ? "Equipment out of service" : null, alarm ? njAlarmTitle(alarm) : supp ? njSuppTitle(supp) : null].filter(Boolean).join(" · ")}</title>}
      {children}
      {alarm && mark && <AbnormalRing at={mark} tone={njAlarmTone(alarm)} unack={alarm.state === "unack"} level={alarm.level} />}
      {supp && mark && <SuppMark at={mark} supp={supp} />}
    </g>
  );
}
// run/stop (binary) trend affordance for an equipment symbol. Mirrors the RD trend
// button but sends the on/off running signal (tied to the symbol graphic) — as opposed
// to the analog value readout, which trends the measured value. Placed to the RIGHT of
// the symbol (same side as the value's trend icon) so it reads as "trend this symbol".
function SymTrend({ cx, cy, tag, name, group, running }) {
  const active = useTrendActive(tag + "-RUN");
  const send = (e) => { e.stopPropagation(); e.preventDefault(); rdToggleTrend(tag + "-RUN", { name: name + " · run/stop", unit: "on/off", value: running ? "1" : "0", group }, active); };
  return (
    <g className={"rasm-symtrend" + (active ? " on" : "")} transform={`translate(${cx},${cy})`} onClick={send} role="button" {...njActivate(send)}
      aria-label={(active ? "Remove run/stop from Trends: " : "Send run/stop to Trends: ") + name}>
      <title>{(active ? "In Trends · click to remove · " : "Send run/stop to Trends · ") + name}</title>
      <rect x={-11} y={-15.5} width={31} height={31} fill="transparent" />
      <rect className="rasm-symtrend-bg" x={-9} y={-9} width={18} height={18} rx={4.5} />
      <g className="rasm-symtrend-ln" transform="translate(-6.5,-5) scale(0.72)"><path d="M1 12 H4 V3 H8 V12 H11 V3 H15" /></g>
    </g>
  );
}
/* ───────────── one size, one indicator layout ───────────── */
// Every rotating machine is drawn at ONE size (Ø41, as the Ignition Motor template is one 75×75
// object for pump, fan, motor and filter) and every valve at one size. Half-extents per kind:
const NJ_UNIT = {
  pump:  { s: 1.25, hw: 20.5, hh: 20.5 },
  fan:   { s: 1.25, hw: 20.5, hh: 20.5 },
  motor: { s: 1.1,  hw: 20.4, hh: 20.4 },
  valve: { s: 1.1,  hw: 15.8, hh: 10.3 },   // horizontal; vertical swaps hw/hh
  drum:  { s: 1,    hw: 42,   hh: 35 },     // drum filter box (NJ_DRUM)
};
// ONE placement rule for a symbol's indicators, wherever it is drawn (rules §4: the A/M chip sits
// BESIDE the symbol). The status column hugs the symbol's LEFT side, 3 u away: mode chip above the
// centre line, alarm badge below it. The run/stop trend button mirrors the chip on the RIGHT.
// Nothing sits ON the centre line, which is where pipes enter and leave.
// hw / hh are the symbol's half-width / half-height; for a box pass w/2, h/2 and its centre.
function njMarks(cx, cy, hw, hh) {
  const gap = 3, chip = 17;
  return {
    chip: [cx - hw - gap - chip, cy - Math.max(hh, chip + 3)],
    mark: [cx - hw - gap - chip / 2, cy + 13],
    trend: [cx + hw + gap + 9, cy - Math.max(hh, chip + 3) + chip / 2],
  };
}
function njUnitHalf(kind, s, vertical) {
  const u = NJ_UNIT[kind] || NJ_UNIT.pump, k = (s || u.s) / u.s;
  return vertical && kind === "valve" ? [u.hh * k, u.hw * k] : [u.hw * k, u.hh * k];
}
// A machine or valve with its indicators, all placed by the rule above. Use this rather than
// hand-placing ModeChip / SymTrend / mark, so indicators can never drift away from their symbol.
function Unit({ kind = "pump", cx, cy, s, running, vertical, dir, tag, mode, name, group, title, onClick, trend = true, trendAt }) {
  const u = NJ_UNIT[kind] || NJ_UNIT.pump, sc = s || u.s;
  const [hw, hh] = njUnitHalf(kind, sc, vertical);
  const m = njMarks(cx, cy, hw, hh);
  if (trendAt) m.trend = trendAt;
  const Sym = kind === "fan" ? SymFan : kind === "motor" ? SymMotor : kind === "drum" ? SymDrum : kind === "valve" ? SymValve : SymPump;
  return (
    <g className="rasm-unit">
      <Eq title={title || name} tag={tag} mark={m.mark} onClick={onClick}><Sym cx={cx} cy={cy} s={sc} running={running} vertical={vertical} dir={kind === "valve" ? undefined : dir} /></Eq>
      {mode && <ModeChip x={m.chip[0]} y={m.chip[1]} mode={mode} tag={tag} />}
      {trend && tag && kind !== "valve" && <SymTrend cx={m.trend[0]} cy={m.trend[1]} tag={tag} name={name || title} group={group} running={running} />}
    </g>
  );
}
// the same indicators for a BOX symbol (drum filter, cabinet, UV, skid): x, y, w, h of the box
// (centre line = the box's own centre, where its pipes meet it)
function BoxMarks({ x, y, w, h, tag, mode, name, group, running, trend = true, trendAt }) {
  const m = njMarks(x + w / 2, y + h / 2, w / 2, h / 2);
  if (trendAt) m.trend = trendAt;   // e.g. level with the symbol inside a cabinet, outside the box
  return (
    <g className="rasm-boxmarks">
      {mode && <ModeChip x={m.chip[0]} y={m.chip[1]} mode={mode} tag={tag} />}
      {trend && tag && <SymTrend cx={m.trend[0]} cy={m.trend[1]} tag={tag} name={name} group={group} running={running} />}
    </g>
  );
}
function njBoxMark(x, y, w, h) { return njMarks(x + w / 2, y + h / 2, w / 2, h / 2).mark; }

// inlet/outlet flow flag
// Off-page connectors of one screen edge share ONE width (rules §5: each edge is one column of
// equal arrows) — pass the column's `w`; without it the flag sizes to its own label.
function Flag({ x, y, label, dir = "r", w: wIn }) {
  const tip = 14;
  const w = wIn || Math.max(96, Math.ceil((label || "").length * 7.1) + tip + 22), h = 34;
  const d = dir === "r"
    ? `M${x},${y} H${x + w - tip} L${x + w},${y + h / 2} L${x + w - tip},${y + h} H${x} Z`
    : `M${x + w},${y} H${x + tip} L${x},${y + h / 2} L${x + tip},${y + h} H${x + w} Z`;
  return (
    <g aria-hidden="true">
      <path d={d} fill="var(--sc-node)" stroke="var(--slate-400)" strokeWidth="1.4" />
      <text className="rasm-flag" x={x + w / 2 + (dir === "r" ? -4 : 4)} y={y + h / 2 + 4} textAnchor="middle">{label}</text>
    </g>
  );
}

/* ───────────── vessels ───────────── */
function Bioreactor({ x, y, w, h }) {
  return (
    <g aria-hidden="true">
      <rect x={x} y={y} width={w} height={h} rx="4" fill="var(--sc-vessel)" stroke="var(--sc-edge)" strokeWidth="1.4" />
      <rect x={x + 6} y={y + h * 0.42} width={w - 12} height={h * 0.58 - 6} style={{ fill: "color-mix(in srgb, var(--sc-water) 55%, var(--sc-vessel))" }} />
      {/* diffuser grid along the floor */}
      {Array.from({ length: 2 }).map((_, b) => (
        <g key={b}>
          {Array.from({ length: 7 }).map((_, i) => (
            <line key={i} x1={x + 18 + b * (w / 2 - 8) + i * 7} y1={y + h - 10} x2={x + 18 + b * (w / 2 - 8) + i * 7} y2={y + h - 26} stroke="var(--sc-line)" strokeWidth="1.3" />
          ))}
          <line x1={x + 16 + b * (w / 2 - 8)} y1={y + h - 10} x2={x + 16 + b * (w / 2 - 8) + 50} y2={y + h - 10} stroke="var(--sc-line)" strokeWidth="1.6" />
        </g>
      ))}
    </g>
  );
}
function StripperColumn({ x, y, w, h }) {
  return (
    <g aria-hidden="true">
      <rect x={x} y={y} width={w} height={h} rx="4" fill="var(--sc-vessel)" stroke="var(--sc-edge)" strokeWidth="1.4" />
      {/* packing media: stacked hatch */}
      <rect x={x + 7} y={y + 8} width={w - 14} height={h - 40} fill="var(--sc-node)" stroke="var(--sc-line)" strokeWidth="1" />
      {Array.from({ length: 9 }).map((_, i) => (
        <line key={i} x1={x + 7} y1={y + 16 + i * ((h - 56) / 9)} x2={x + w - 7} y2={y + 16 + i * ((h - 56) / 9)} stroke="var(--sc-line)" strokeWidth="1.2" />
      ))}
      <rect x={x + 7} y={y + h - 30} width={w - 14} height={22} style={{ fill: "color-mix(in srgb, var(--sc-water) 50%, var(--sc-vessel))" }} />
    </g>
  );
}
function SumpBasin({ x, y, w, h }) {
  return (
    <g aria-hidden="true">
      <rect x={x} y={y} width={w} height={h} rx="4" fill="var(--sc-vessel)" stroke="var(--sc-edge)" strokeWidth="1.4" />
      <rect x={x + 5} y={y + h * 0.34} width={w - 10} height={h * 0.66 - 5} style={{ fill: "color-mix(in srgb, var(--sc-water) 50%, var(--sc-vessel))" }} />
    </g>
  );
}

/* ───────────── pipe network ───────────── */
// Each run is tagged with the fluid it carries (see NJ_FLUIDS): proc = process water,
// drain = backwash/effluent, gas = air & CO₂ off-gas, o2 = oxygen, chem = lye dosing.
const RASM_PIPES = [
  // fish-tank return → level-before-filter → feed riser → each drum filter, entering on its
  // centre line (the backwash spray line comes in from above / below, so the two never share a side)
  { k: "proc",  d: "M150,424 H200" },
  { k: "proc",  d: "M200,319 V549" },
  { k: "proc",  d: "M200,319 H239" },
  { k: "proc",  d: "M200,549 H239" },
  { k: "drain", d: "M281,236 V284" },      // backwash pump 1 → drum filter 1 (from above)
  { k: "drain", d: "M281,584 V619" },      // backwash pump 2 → drum filter 2 (from below)
  // drum filters → shared collector → ONE run into the reactor's left wall
  { k: "proc", d: "M323,549 H392" },
  { k: "proc", d: "M323,319 H372 V549" },
  // blower cabinets → bioreactor (process air): out of the cabinet's left flank, straight down into the reactor top
  { k: "gas", d: "M448,294 H430 V470" },
  { k: "gas", d: "M580,294 H562 V470" },
  // bioreactor → CO₂ stripper
  { k: "proc", d: "M620,630 H700" },
  // CO₂ fans → stripper (off-gas extraction)
  { k: "gas", d: "M752,350 V556" }, { k: "gas", d: "M848,350 V556" },
  // stripper → pump sump
  { k: "proc", d: "M884,650 H904" },
  // pump sump → oxygenation pumps: riser up the left of the pump pair, into each pump's inlet
  { k: "proc", d: "M920,604 V150 H990" }, { k: "proc", d: "M920,250 H990" },
  // oxygenation pumps → common discharge header → cone inlet (top neck)
  { k: "proc", d: "M1030,150 H1180 V208" }, { k: "proc", d: "M1030,250 H1108 V150" },
  // oxygen supply: one header from the supply flag, the two dose valves in parallel on horizontal
  // runs (as every valve is drawn), joining the water line just above the cone: both inputs enter on top
  { k: "o2", d: "M1440,130 H1290 V180" }, { k: "o2", d: "M1420,130 V180 H1180" },
  // cone outlet (oxygenated water) leaves the lower right side → fish tanks
  { k: "proc", d: "M1190,250 H1440" }, { k: "proc", d: "M1290,250 V470 H1440" },
  // lye supply → BOTH lye pumps (duty / standby share the supply) → up into the bottom of the
  // bioreactor → CO₂ stripper junction (as the reference draws it)
  { k: "chem", d: "M150,790 H201" }, { k: "chem", d: "M165,790 V890 H201" },
  { k: "chem", d: "M243,790 H660 V630" }, { k: "chem", d: "M243,890 H300 V790" },
];

function RasMimic() {
  const open = (t) => () => openEquipment(t);
  const dose = (tag, name) => open(njBuildEquip(tag, name, "valve", { primary: { l: "Opening", v: "0", u: "%" }, readouts: [{ l: "Valve opening", v: "0", u: "%", tag }] }));
  return (
    <svg className="rasm" viewBox="0 0 1600 980" role="group" aria-label="RAS process mimic" preserveAspectRatio="xMidYMid meet">
      {/* pipes */}
      {RASM_PIPES.map((p, i) => <path key={"p" + i} d={p.d} className={"rasm-pipe fl-" + p.k} />)}

      {/* ───── inlet ───── */}
      <Flag x={40} y={407} w={110} label="Fish tanks" dir="r" />
      <RD x={58} y={448} value="16" unit="cm" tag="DPT1-FIL0-LT1" name="Level before filter" group="Filter" />
      <Tag2 x={94} y={490} tag="DPT1-FIL0-LT1" desc={["Level before filter"]} />

      {/* ───── FILTER / BACKWASH ───── */}
      <Tag2 x={281} y={130} tag="DPT1-FIL0-PU1" desc={["Backwash pump filter 1"]} />
      <Unit kind="pump" cx={281} cy={215} running={false} dir="d" tag="DPT1-FIL0-PU1" mode="A" name="Backwash pump filter 1" group="Filter" onClick={open("DPT1-SMP0-PU1")} />
      <RD x={245} y={160} value="0" unit="Hz" tag="DPT1-FIL0-PU1" name="Backwash pump 1 speed" group="Filter" />

      <Unit kind="drum" cx={281} cy={319} running={false} dir="r" tag="DPT1-FIL1-FE1" mode="A" name="Drum filter 1" group="Filter" onClick={open("DPT1-FIL0")} trendAt={[336, 331]} />
      <RD x={245} y={290} value="0" unit="Hz" tag="DPT1-FIL1-FE1" name="Drum filter 1 speed" group="Filter" trX={336} />
      <Tag2 x={281} y={372} tag="DPT1-FIL1-FE1" desc={["Drum filter 1"]} />

      {/* drum filter differential pressure: it raises an alarm, so it is drawn where the filters are */}
      <RD x={237} y={402} value="0.032" unit="bar" tag="DPT1-FIL0-PT1" name="Drum filter ΔP" group="Filter" />
      <Tag2 x={281} y={444} tag="DPT1-FIL0-PT1" desc={["Drum filter ΔP"]} />

      <Tag2 x={281} y={486} tag="DPT1-FIL2-FE1" desc={["Drum filter 2"]} />
      <Unit kind="drum" cx={281} cy={549} running={false} dir="r" tag="DPT1-FIL2-FE1" mode="A" name="Drum filter 2" group="Filter" onClick={open("DPT1-FIL0")} trendAt={[336, 561]} />
      <RD x={245} y={520} value="0" unit="Hz" tag="DPT1-FIL2-FE1" name="Drum filter 2 speed" group="Filter" trX={336} />

      <Unit kind="pump" cx={281} cy={640} running={false} dir="u" tag="DPT1-FIL0-PU2" mode="A" name="Backwash pump filter 2" group="Filter" onClick={open("DPT1-SMP0-PU1")} />
      <RD x={245} y={672} value="0" unit="Hz" tag="DPT1-FIL0-PU2" name="Backwash pump 2 speed" group="Filter" />
      <Tag2 x={281} y={712} tag="DPT1-FIL0-PU2" desc={["Backwash pump filter 2"]} />

      {/* ───── LYE DOSING ───── */}
      <Flag x={40} y={773} w={110} label="Lye" dir="r" />
      <RD x={186} y={738} value="0.0" unit="l/h" tag="DPT1-DNA0-PU1" name="Lye pump 1 rate" group="Lye Dosing" />
      <Unit kind="pump" cx={222} cy={790} running={false} dir="r" tag="DPT1-DNA0-PU1" mode="M" name="Lye pump 1" group="Lye Dosing" onClick={open("DPT1-DNA0-PU1")} />
      <Tag2 x={222} y={828} tag="DPT1-DNA0-PU1" desc={["Lye pump 1"]} />
      <Unit kind="pump" cx={222} cy={890} running={false} dir="r" tag="DPT1-DNA0-PU2" mode="M" name="Lye pump 2" group="Lye Dosing" onClick={open("DPT1-DNA0-PU2")} />
      <RD x={186} y={918} value="0.0" unit="l/h" tag="DPT1-DNA0-PU2" name="Lye pump 2 rate" group="Lye Dosing" />
      <Tag2 x={318} y={898} anchor="start" tag="DPT1-DNA0-PU2" desc={["Lye pump 2"]} />

      {/* ───── MBBR / BIOREACTOR ───── */}
      <Tag2 x={490} y={148} tag="DPT1-AEB0-BM1-TT1" desc={["Blower cabinet", "temperature 1"]} />
      <RD x={454} y={186} value="24.0" unit="°C" tag="DPT1-AEB0-BM1-TT1" name="Blower cabinet temp 1" group="MBBR" />
      <Eq title="Blower 1 MBBR" onClick={open("DPT1-AEB0-BL1")}>
        <rect className="rasm-cab" x={448} y={222} width={84} height={86} rx="4" />
        <SymFan cx={490} cy={282} s={0.82} running={true} dir="l" />
      </Eq>
      <BoxMarks x={448} y={222} w={84} h={86} tag="DPT1-AEB0-BM1" mode="A" name="Blower 1 MBBR" group="MBBR" running={true} trendAt={[544, 282]} />
      <RD x={454} y={230} value="42" unit="Hz" tag="DPT1-AEB0-BM1" name="Blower 1 MBBR speed" group="MBBR" trX={544} />
      <Tag2 x={490} y={326} tag="DPT1-AEB0-BM1" desc={["Blower 1 MBBR"]} />

      <Tag2 x={622} y={148} tag="DPT1-AEB0-BM2-TT1" desc={["Blower cabinet", "temperature 2"]} />
      <RD x={586} y={186} value="16.8" unit="°C" tag="DPT1-AEB0-BM2-TT1" name="Blower cabinet temp 2" group="MBBR" />
      <Eq title="Blower 2 MBBR" onClick={open("DPT1-AEB0-BL1")}>
        <rect className="rasm-cab" x={580} y={222} width={84} height={86} rx="4" />
        <SymFan cx={622} cy={282} s={0.82} running={false} dir="l" />
      </Eq>
      <BoxMarks x={580} y={222} w={84} h={86} tag="DPT1-AEB0-BM2" mode="A" name="Blower 2 MBBR" group="MBBR" running={false} trendAt={[676, 282]} />
      <RD x={586} y={230} value="0" unit="Hz" tag="DPT1-AEB0-BM2" name="Blower 2 MBBR speed" group="MBBR" trX={676} />
      <Tag2 x={622} y={326} tag="DPT1-AEB0-BM2" desc={["Blower 2 MBBR"]} />

      <Eq title="Bioreactor (MBBR)" onClick={open("DPT1-AEB0-BL1")}><Bioreactor x={392} y={470} w={228} h={180} /></Eq>
      <RD x={470} y={556} value="248" unit="cm" tag="DPT1-AEB0-LT1" name="Level in bioreactor" group="MBBR" />
      <Tag2 x={506} y={598} tag="DPT1-AEB0-LT1" desc={["Level in bioreactor"]} />

      {/* ───── CO₂ STRIPPER ───── */}
      <Tag2 x={752} y={246} tag="DPT1-STR0-AV1" desc={["CO₂-fan 1"]} />
      <RD x={716} y={278} value="0" unit="Hz" tag="DPT1-STR0-AV1" name="CO₂-fan 1 speed" group="CO₂ Stripper" />
      <Unit kind="fan" cx={752} cy={330} running={false} dir="d" tag="DPT1-STR0-AV1" mode="M" name="CO₂-fan 1" group="CO₂ Stripper" onClick={open("DPT1-STR0-FAN")} />

      <Tag2 x={848} y={246} tag="DPT1-STR0-AV2" desc={["CO₂-fan 2"]} />
      <RD x={812} y={278} value="0" unit="Hz" tag="DPT1-STR0-AV2" name="CO₂-fan 2 speed" group="CO₂ Stripper" />
      <Unit kind="fan" cx={848} cy={330} running={false} dir="d" tag="DPT1-STR0-AV2" mode="M" name="CO₂-fan 2" group="CO₂ Stripper" onClick={open("DPT1-STR0-FAN")} />

      <Eq title="CO₂ stripper column" tag="DPT1-STR1-PT1" onClick={open("DPT1-STR0-FAN")}><StripperColumn x={700} y={556} w={184} h={150} /></Eq>
      <RD x={748} y={742} value="−14.4" unit="mbar" tag="DPT1-STR1-PT1" name="Vacuum in CO₂ stripping" group="CO₂ Stripper" />
      <Tag2 x={792} y={788} tag="DPT1-STR1-PT1" desc={["Vacuum in CO₂ stripping"]} />

      {/* ───── PUMP SUMP ───── */}
      <Eq title="Pump sump" onClick={open("DPT1-SMP0")}><SumpBasin x={904} y={604} w={296} h={146} /></Eq>

      <RD x={958} y={616} value="37" unit="Hz" tag="DPT1-SMP0-PU1" name="Lift pump 1 speed" group="Pump Sump" />
      <Unit kind="pump" cx={994} cy={682} running={true} dir="u" tag="DPT1-SMP0-PU1" mode="A" name="Lift pump 1" group="Pump Sump" onClick={open("DPT1-SMP0-PU1")} />
      <Tag2 x={994} y={720} tag="DPT1-SMP0-PU1" desc={["Lift pump 1"]} />

      <RD x={1074} y={616} value="0" unit="Hz" tag="DPT1-SMP0-PU2" name="Lift pump 2 speed" group="Pump Sump" />
      <Unit kind="pump" cx={1110} cy={682} running={false} dir="u" tag="DPT1-SMP0-PU2" mode="A" name="Lift pump 2" group="Pump Sump" onClick={open("DPT1-SMP0-PU1")} />
      <Tag2 x={1110} y={720} tag="DPT1-SMP0-PU2" desc={["Lift pump 2"]} />

      <RD x={951} y={470} value="1.2" unit="mVs" tag="DPT1-SMP0-PT1" name="Fish tank pressure" group="Pump Sump" />
      <Tag2 x={987} y={516} tag="DPT1-SMP0-PT1" desc={["Fish tank pressure"]} />
      <RD x={1095} y={470} value="8.7" unit="°C" tag="DPT1-SMP0-TT1" name="Pump sump temperature" group="Pump Sump" />
      <Tag2 x={1131} y={516} tag="DPT1-SMP0-TT1" desc={["Pump sump temperature"]} />

      {/* analysers in the pump sump: more than two readouts on one host, so they are a list */}
      {[
        { v: "4", u: "mg/L", tag: "DPT1-SMP0-QT1", d: "DPT1-SMP0-QT1 · CO₂ in pump sump" },
        { v: "95.3", u: "%", tag: "DPT1-SMP0-QT2", d: "DPT1-SMP0-QT2 · O₂ in pump sump" },
        { v: "6.9", u: "pH", tag: "DPT1-SMP0-QT3", d: "DPT1-SMP0-QT3 · pH 1 in pump sump" },
        { v: "6.7", u: "pH", tag: "DPT1-SMP0-QT4", d: "DPT1-SMP0-QT4 · pH 2 in pump sump" },
        { v: "193", u: "cm", tag: "DPT1-SMP0-LT1", d: "DPT1-SMP0-LT1 · Level in pump sump" },
      ].map((s, i) => {
        const y = 606 + i * 33;
        return (
          <g key={i}>
            <RD x={1240} y={y - 4} value={s.v} unit={s.u} tag={s.tag} name={s.d.split(" · ")[1]} group="Pump Sump" accent={s.accent} />
            <text className="rasm-sensl" x={1342} y={y + 13}>{s.d}</text>
          </g>
        );
      })}

      {/* ───── OXYGENATION ───── */}
      <Tag2 x={1010} y={70} tag="DPT1-DOX0-PU1" desc={["Oxygenation pump 1"]} anchor="middle" />
      <RD x={974} y={97} value="0" unit="Hz" tag="DPT1-DOX0-PU1" name="Oxygenation pump 1 speed" group="Oxygenation" />
      <Unit kind="pump" cx={1010} cy={150} running={false} dir="r" tag="DPT1-DOX0-PU1" mode="M" name="Oxygenation pump 1" group="Oxygenation" onClick={open("DPT1-DOX0")} />

      <Unit kind="pump" cx={1010} cy={250} running={false} dir="r" tag="DPT1-DOX0-PU2" mode="M" name="Oxygenation pump 2" group="Oxygenation" onClick={open("DPT1-DOX0")} />
      <RD x={974} y={284} value="0" unit="Hz" tag="DPT1-DOX0-PU2" name="Oxygenation pump 2 speed" group="Oxygenation" />
      <Tag2 x={1010} y={326} tag="DPT1-DOX0-PU2" desc={["Oxygenation pump 2"]} />

      <Eq title="O₂ cone" onClick={open("DPT1-DOX0")}><SymCone cx={1180} cy={234} s={1.15} /></Eq>
      <RD x={1144} y={290} value="0.3" unit="bar" tag="DPT1-DOX1-PT1" name="Oxygen water pressure" group="Oxygenation" />
      <Tag2 x={1180} y={332} tag="DPT1-DOX1-PT1" desc={["Oxygen water pressure"]} />

      <Tag2 x={1366} y={84} tag="DPT1-DOX1-SV1" desc={["Base dose valve"]} />
      <Unit kind="valve" cx={1366} cy={130} running={false} tag="DPT1-DOX1-SV1" mode="M" name="Base dose valve" onClick={dose("DPT1-DOX1-SV1", "Base dose valve")} />
      <Unit kind="valve" cx={1366} cy={180} running={false} tag="DPT1-DOX1-SV2" mode="M" name="Extra dose valve" onClick={dose("DPT1-DOX1-SV2", "Extra dose valve")} />
      <Tag2 x={1366} y={214} tag="DPT1-DOX1-SV2" desc={["Extra dose valve"]} />

      {/* ───── right edge: one column of equal flags ───── */}
      <Flag x={1440} y={113} w={116} label="Oxygen" dir="l" />
      <Flag x={1440} y={233} w={116} label="Fish tanks" dir="r" />
      <Flag x={1440} y={453} w={116} label="Fish tanks" dir="r" />
    </svg>
  );
}

Object.assign(window, { RasMimic, SymPump, SymFan, SymMotor, SymValve, SymCone,
  NJ_UNIT, njMarks, njUnitHalf, Unit, BoxMarks, njBoxMark, njRdWidth,
  RD, Tag2, Eq, Flag, SumpBasin, StripperColumn, Bioreactor, ModeChip, SymTrend });
