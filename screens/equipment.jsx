// equipment.jsx — equipment popup (Live / Trend / Alarm limits) + RAS-* equipment registry.
// Open from any mimic node via openEquipment(tag).

const EQ_KIND = {
  pump:       { icon: "fan",        word: "Pump" },
  blower:     { icon: "wind",       word: "Blower" },
  drumfilter: { icon: "filter",     word: "Drum filter" },
  cone:       { icon: "droplets",   word: "Oxygenation" },
  valve:      { icon: "git-commit-horizontal", word: "Control valve" },
  vessel:     { icon: "layers",     word: "Vessel" },
  sensor:     { icon: "gauge",      word: "Instrument" },
};

// demo "last change" time: always earlier than the facility clock (it was a fixed 13:48, later
// than the 13:02 clock)
function eqLastChange() {
  const d = new Date((window.njClockNow ? njClockNow() : Date.now()) - 47 * 60000);
  return String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
}

function EqModeToggle({ mode, onChange }) {
  return (
    <div className="segmented eq-mode">
      {["Auto", "Manual"].map((m) => (
        <button key={m} className={"seg" + (m === mode ? " active" : "")} onClick={() => onChange(m)}>
          {m === "Auto" && <Icon name="zap" size={12} />} {m}
        </button>
      ))}
    </div>
  );
}

function EquipmentDialog({ equip: equip0 }) {
  // Alarm state is read LIVE from the register, the same source the mimic badge and the Site
  // Plan use — never the fixture's `status`. The grinder pump showed a medium badge on the mimic
  // and "OK / No active alarms" in its own popup.
  if (window.useAlarmHub) window.useAlarmHub();
  const liveAlarms = njEquipAlarms(equip0.tag, equip0.alarmTags);
  const equip = window.alarmHub ? { ...equip0, status: liveAlarms.length ? njWorstLevel(liveAlarms) : "ok", liveAlarms } : equip0;
  const [tab, setTab] = React.useState("Overview");
  const [mode, setMode] = React.useState(equip.mode || "Auto");
  const [running, setRunning] = React.useState(equip.running !== false);
  const spInit = () => { const o = {}; (equip.setpoints || []).forEach((s) => { o[s.key] = s.v; }); return o; };
  const [spSaved, setSpSaved] = React.useState(spInit);
  const [sp, setSp] = React.useState(spInit);
  const limInit = () => { const o = {}; (equip.limits || []).forEach((l, i) => { o["hi" + i] = l.hi; o["lo" + i] = l.lo; }); return o; };
  const [limSaved, setLimSaved] = React.useState(limInit);
  const [lim, setLim] = React.useState(limInit);
  // setpoints and alarm limits are edited IN the dialog (no second popup) and committed together
  // with Save in the footer; Discard puts both back
  const spBad = (s) => sp[s.key] == null || (s.min != null && sp[s.key] < s.min) || (s.max != null && sp[s.key] > s.max);
  const nSp = Object.keys(sp).filter((k) => sp[k] !== spSaved[k]).length;
  const nLim = Object.keys(lim).filter((k) => lim[k] !== limSaved[k]).length;
  const dirty = nSp + nLim > 0;
  const spErr = (equip.setpoints || []).filter(spBad).map((s) => s.l + ": allowed " + s.min + "–" + s.max + " " + s.u + ".")[0] || null;
  const limErr = (equip.limits || []).map((l, i) => (lim["lo" + i] != null && lim["hi" + i] != null && !(lim["lo" + i] < lim["hi" + i]) ? l.l.split(" · ")[0] + ": LO must be below HI." : null)).find(Boolean) || null;
  const err = dirty ? spErr || limErr : null;
  // permissions, the same ones the sensor dialog checks
  const canSp = njCanDo("Change Parameters"), canLim = njCanDo("Change Alarm Limits"), canCtl = njCanDo("Control Equipment");
  const noPerm = (p) => "Needs the " + p + " permission (Settings · Roles)";
  React.useEffect(() => { if (window.njDialogDirty) njDialogDirty(dirty); }, [dirty]);
  // Save opens the shared write confirmation (old -> new, range, comment) before anything is written
  const saveAll = () => {
    if (err) return;
    const rows = [];
    (equip.setpoints || []).forEach((s) => { if (sp[s.key] !== spSaved[s.key]) rows.push({ label: s.l, from: spSaved[s.key], to: sp[s.key], unit: s.u, min: s.min, max: s.max }); });
    (equip.limits || []).forEach((l, i) => ["hi", "lo"].forEach((w) => { const k = w + i; if (lim[k] !== limSaved[k]) rows.push({ label: l.l.split(" · ")[0] + " · " + (w === "hi" ? "high" : "low") + " alarm", from: limSaved[k], to: lim[k], unit: l.u }); }));
    openDialog(<WriteConfirmDialog title={"Apply changes to " + equip.name + "?"} tag={equip.tag} rows={rows}
      onConfirm={(cm) => { setSpSaved(sp); setLimSaved(lim); njToast(rows.length + (rows.length === 1 ? " change" : " changes") + " applied · " + equip.tag + (cm ? " · comment saved" : ""), "Maneuver history", () => { closeAllDialogs(); window.__njNavigate && window.__njNavigate("maneuver"); }); }} />);
  };
  const editable = (equip.setpoints || []).length + (equip.limits || []).length > 0;
  const kind = EQ_KIND[equip.kind] || EQ_KIND.sensor;
  const tabDefs = [{ id: "Overview", icon: "monitor" }];
  if (equip.trend) tabDefs.push({ id: "Trend", icon: "activity" });
  tabDefs.push({ id: "Alarms", icon: "bell" }, { id: "Log", icon: "history" }, { id: "Notes", icon: "notebook-pen" });
  if (["pump", "blower", "drumfilter"].includes(equip.kind)) tabDefs.push({ id: "Maintenance", icon: "wrench" });
  tabDefs.push({ id: "Admin", icon: "shield" });

  const requestMode = (m) => {
    if (m === mode) return;
    openDialog(<ConfirmDialog
      title={"Switch to " + m + " mode?"}
      message={m === "Manual"
        ? "Hands " + equip.name + " to the operator. Automatic regulation stops until it is switched back."
        : "Automatic mode returns " + equip.name + " to setpoint-driven regulation."}
      detail={equip.tag}
      confirmLabel={"Switch to " + m}
      tone={m === "Manual" ? "danger" : "primary"}
      onConfirm={() => setMode(m)} />);
  };
  const requestStartStop = () => {
    const stopping = running;
    openDialog(<ConfirmDialog
      title={(stopping ? "Stop " : "Start ") + equip.name + "?"}
      message={stopping
        ? "Stops " + (kind.word || "the unit").toLowerCase() + " " + equip.tag + ". Downstream flow is affected."
        : "Starts " + equip.tag + " at the current setpoint."}
      confirmLabel={stopping ? "Stop unit" : "Start unit"}
      tone={stopping ? "danger" : "primary"}
      onConfirm={() => setRunning((r) => !r)} />);
  };
  const dec = (x) => (Math.abs(x) >= 100 || x % 1 === 0 ? x.toFixed(0) : x.toFixed(1));
  return (
    <Dialog width={628}>
      <DlgHeader icon={kind.icon} name={equip.name} tag={equip.tag} status={equip.status} onClose={closeDialog} />

      {/* control strip */}
      <div className="eq-control">
        <div className="eq-control-l">
          <span className={"eq-run" + (running ? " on" : "")}>
            <Dot level={running ? "ok" : "low"} size={8} /> {running ? (equip.runLabel || "In operation") : "Stopped"}
          </span>
          {equip.primary && <span className="eq-primary data">{equip.primary.v}<span className="u"> {equip.primary.u}</span></span>}
        </div>
        {!(equip.noMode && equip.canStartStop === false) && (
          <div className="eq-control-r">
            {!equip.noMode && (canCtl || njViewing() ? <EqModeToggle mode={mode} onChange={canCtl ? requestMode : () => njAskSignIn("control equipment")} /> : <span className="eq-mode-ro" title={noPerm("Control Equipment")}><Icon name="lock" size={12} /> {mode}</span>)}
            {equip.canStartStop !== false && (
              <button className={"btn " + (running ? "btn-secondary btn-stop" : "btn-primary")} {...njGateProps("NJORD", "Control Equipment", "control equipment", requestStartStop)}>
                <Icon name={running ? "square" : "play"} size={14} /> {running ? "Stop" : "Start"}
              </button>
            )}
          </div>
        )}
      </div>

      <div className="eq-tabs">
        <NjTabs fill className="eq-tabstrip" label="Equipment sections" value={tab} onChange={setTab}
          items={tabDefs.map((t) => ({ id: t.id, label: t.id, icon: t.icon, count: t.id === "Alarms" && equip.liveAlarms && equip.liveAlarms.length > 0 ? equip.liveAlarms.length : null }))} />
      </div>

      <div className="dlg-body eq-body">
        {tab === "Overview" && (
          <React.Fragment>
            {equip.readouts && (
              <div className="eq-readouts nj-fillgrid" style={{ "--cols": njFillCols(equip.readouts.length) }}>
                {equip.readouts.map((r, i) => (
                  <div className="eq-ro" key={i}>
                    <span className="eq-ro-lbl">{r.l}</span>
                    <span className="data eq-ro-val" style={r.accent ? { color: r.accent } : null}>{r.v}<span className="u"> {r.u}</span></span>
                    <TrendBtn id={r.tag || ((equip.tag || "EQ") + "-" + i)} tag={r.tag} name={r.l} unit={r.u} value={r.v} group={equip.name || equip.tag} />
                  </div>
                ))}
              </div>
            )}
            {equip.setpoints && equip.setpoints.length > 0 && (
              <div className="eq-section">
                <div className="eq-section-h">Setpoints</div>
                {equip.setpoints.map((s, i) => (
                  <div className="eq-sp-row" key={i}>
                    <span className="eq-sp-l">{s.l}{s.min != null && <span className="eq-sp-rng data">{s.min}–{s.max} {s.u}</span>}</span>
                    <span className="eq-sp-r">
                      {sp[s.key] !== spSaved[s.key] && <span className="eq-sp-was data">was {dec(spSaved[s.key])}</span>}
                      <span title={canSp || njViewing() ? undefined : noPerm("Change Parameters")}><NjNumIn value={sp[s.key]} unit={s.u} bad={spBad(s)} label={s.l} disabled={!canSp} viewAsk="change setpoints" onChange={(v) => setSp((p) => ({ ...p, [s.key]: v }))} /></span>
                    </span>
                  </div>
                ))}
              </div>
            )}
            <EqOverviewExtras equip={equip} />
          </React.Fragment>
        )}

        {tab === "Trend" && (
          <div className="eq-trend">
            <div className="eq-trend-head">
              <span className="eyebrow">{equip.trend.label || (equip.primary && equip.primary.l) || "Signal"} · last 6 h</span>
              <span className="eq-trend-now data">{equip.primary ? equip.primary.v + " " + equip.primary.u : ""}</span>
            </div>
            <TrendChart
              data={genTrend(equip.trend.seed || 1, equip.trend.base, equip.trend.amp)}
              unit={equip.trend.unit} color={equip.trend.color || "var(--primary)"} name={equip.trend.label || (equip.primary && equip.primary.l)}
              hi={equip.trend.hi} lo={equip.trend.lo} />
            <div className="eq-trend-legend">
              {equip.trend.hi != null && <span className="ci"><span className="dash warn" /> High alarm {equip.trend.hi} {equip.trend.unit}</span>}
              {equip.trend.lo != null && <span className="ci"><span className="dash crit" /> Low alarm {equip.trend.lo} {equip.trend.unit}</span>}
            </div>
          </div>
        )}

        {tab === "Alarms" && (
          <React.Fragment>
            <EqAlarmsTab equip={equip} />
            {equip.limits && equip.limits.length > 0 && (
              <div className="eqx-tab">
                <div className="eqx-h eqx-h2"><Icon name="sliders-horizontal" size={14} /> Alarm limits</div>
                <div className="eq-limits">
                  {equip.limits.map((l, i) => (
                    <div className="eq-lim-row" key={i}>
                      <div className="eq-lim-id">
                        <span className="eq-lim-l">{l.l}</span>
                        <span className="data eq-lim-meas">{l.v}<span className="u"> {l.u}</span></span>
                      </div>
                      <div className="eq-lim-chips">
                        {["hi", "lo"].map((w) => (
                          <label key={w} className="eq-lim-f">
                            <span className="sn-lim-k warn">{w === "hi" ? "H" : "L"}</span>
                            <span title={canLim || njViewing() ? undefined : noPerm("Change Alarm Limits")}><NjNumIn value={lim[w + i]} w={84} unit={l.u} allowEmpty disabled={!canLim} viewAsk="change alarm limits" label={l.l + " " + (w === "hi" ? "high" : "low") + " limit"} onChange={(v) => setLim((p) => ({ ...p, [w + i]: v }))} /></span>
                          </label>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </React.Fragment>
        )}
        {tab === "Log" && <EqLogTab equip={equip} />}
        {tab === "Notes" && <EqNotesTab equip={equip} />}
        {tab === "Maintenance" && <EqMaintTab equip={equip} />}
        {tab === "Admin" && <EqAdminTab equip={equip} />}
      </div>

      <div className="dlg-foot dlg-foot-split">
        <span className={"dlg-foot-meta" + (err ? " sn-err" : "")}>{dirty
          ? <React.Fragment><Icon name={err ? "alert-triangle" : "pencil"} size={14} /> {err || (nSp + nLim) + " unsaved " + (nSp + nLim === 1 ? "change" : "changes")}</React.Fragment>
          : <React.Fragment><Icon name="user" size={14} /> Last change · E. Sørensen · {eqLastChange()}</React.Fragment>}</span>
        {/* the footer is fixed per dialog, never per state: a unit with something to edit always
            shows Cancel + Apply (Apply disabled until a change); one with nothing to edit shows Close */}
        {editable ? (
          <div className="sn-foot-r">
            <button className="btn btn-secondary" onClick={requestCloseDialog}>Cancel</button>
            <button className="btn btn-primary" disabled={!dirty || !!err} title={!dirty ? "No changes to apply" : err || undefined} onClick={saveAll}>Apply…</button>
          </div>
        ) : <button className="btn btn-secondary" onClick={closeDialog}>Close</button>}
      </div>
    </Dialog>
  );
}

/* ── RAS-* equipment registry ── */
const EQUIP = {
  "DPT1-FIL0": {
    tag: "DPT1-FIL0", name: "Drum filter", kind: "drumfilter", status: "high",
    mode: "Auto", running: true, runLabel: "Backwashing",
    primary: { l: "Level before filter", v: "59", u: "cm" },
    readouts: [
      { l: "Level before filter", v: "59", u: "cm" },
      { l: "Differential ΔP", v: "0.03", u: "bar" },
      { l: "Rotation speed", v: "45", u: "Hz" },
      { l: "Backwash · last period", v: "20.1", u: "%" },
    ],
    setpoints: [
      { key: "bwlevel", l: "Start backwash level", v: 60, u: "cm", step: 1, min: 40, max: 80 },
      { key: "bwdur", l: "Backwash duration / filter", v: 45, u: "sec", step: 5, min: 10, max: 120 },
      { key: "maxpause", l: "Max pause between backwash", v: 3, u: "min", step: 1, min: 1, max: 30 },
    ],
    trend: { label: "Level before filter", base: 56, amp: 9, seed: 1.2, unit: "cm", hi: 70, lo: 25 },
    limits: [
      { l: "Level before filter · LT1", v: "59", u: "cm", hi: 70, lo: 25, step: 1 },
      { l: "Differential pressure · PT1", v: "0.03", u: "bar", hi: 0.5, lo: 0, step: 0.05 },
    ],
  },
  "DPT1-AEB0-BL1": {
    tag: "DPT1-AEB0-BL1", name: "MBBR Blower 1", kind: "blower", status: "ok",
    mode: "Auto", running: true,
    primary: { l: "Blower activity", v: "42", u: "Hz" },
    readouts: [
      { l: "Blower activity", v: "42", u: "Hz" },
      { l: "Level in bioreactor", v: "253", u: "cm" },
      { l: "Cabinet temp 1", v: "16.3", u: "°C" },
      { l: "Cabinet temp 2", v: "21.0", u: "°C" },
    ],
    setpoints: [
      { key: "freq", l: "Blower frequency", v: 42, u: "Hz", step: 1, min: 20, max: 60 },
      { key: "level", l: "Bioreactor level setpoint", v: 250, u: "cm", step: 5, min: 200, max: 300 },
    ],
    trend: { label: "Blower activity", base: 42, amp: 6, seed: 2.4, unit: "Hz", hi: 58 },
    limits: [
      { l: "Cabinet temp 1 · TT1", v: "16.3", u: "°C", hi: 45, lo: 5, step: 1 },
      { l: "Cabinet temp 2 · TT2", v: "21.0", u: "°C", hi: 45, lo: 5, step: 1 },
    ],
  },
  "DPT1-STR0-FAN": {
    tag: "DPT1-STR0-FAN", name: "CO₂ Stripper Fan", kind: "blower", status: "ok",
    mode: "Auto", running: true,
    primary: { l: "CO₂ fan activity", v: "49", u: "Hz" },
    readouts: [
      { l: "CO₂ fan activity", v: "49", u: "Hz" },
      { l: "Vacuum in stripping", v: "−44.4", u: "mbar" },
    ],
    setpoints: [
      { key: "fan", l: "CO₂ fan activity", v: 49, u: "Hz", step: 1, min: 20, max: 60 },
      { key: "vac", l: "Vacuum setpoint", v: -45, u: "mbar", step: 1, min: -80, max: 0 },
    ],
    trend: { label: "Vacuum in stripping", base: -44, amp: 5, seed: 3.7, unit: "mbar", lo: -70 },
  },
  "DPT1-DOX0": {
    tag: "DPT1-DOX0", name: "Oxygenation Cone", kind: "cone", status: "ok",
    mode: "Auto", running: true, canStartStop: false,
    primary: { l: "O₂ saturation", v: "87.9", u: "%" },
    readouts: [
      { l: "O₂ saturation", v: "87.9", u: "%" },
      { l: "Cone pressure", v: "2.0", u: "bar" },
      { l: "Valve opening to tank", v: "33.4", u: "%" },
      { l: "O₂ supply pressure", v: "4.8", u: "bar" },
    ],
    setpoints: [
      { key: "o2", l: "O₂ saturation setpoint", v: 90, u: "%", step: 0.5, min: 80, max: 110 },
      { key: "cone", l: "Cone pressure setpoint", v: 2.0, u: "bar", step: 0.1, min: 0, max: 4 },
      { key: "valvemax", l: "Max valve opening to tank", v: 75, u: "%", step: 1, min: 10, max: 100 },
    ],
    trend: { label: "O₂ saturation", base: 88, amp: 4, seed: 1.9, unit: "%", color: "var(--chart-1)", hi: 105, lo: 80 },
    limits: [
      { l: "O₂ saturation · QT1", v: "87.9", u: "%", hi: 105, lo: 80, step: 0.5 },
      { l: "Cone pressure · PT1", v: "2.0", u: "bar", hi: 3.5, lo: 0.5, step: 0.1 },
    ],
  },
  "DPT1-SMP0-PU1": {
    tag: "DPT1-SMP0-PU1", name: "Lift pump 1", kind: "pump", status: "ok",
    mode: "Auto", running: true,
    primary: { l: "Speed", v: "41", u: "Hz" },
    readouts: [
      { l: "Speed", v: "41", u: "Hz" },
      { l: "Current", v: "186.0", u: "A" },
      { l: "Power", v: "31.0", u: "kW" },
      { l: "Tank pressure", v: "6.02", u: "mVs" },
    ],
    setpoints: [
      { key: "press", l: "Pressure setpoint", v: 6.0, u: "mVs", step: 0.1, min: 4, max: 8 },
      { key: "minhz", l: "Min speed", v: 30, u: "Hz", step: 1, min: 20, max: 50 },
      { key: "maxhz", l: "Max speed", v: 50, u: "Hz", step: 1, min: 30, max: 60 },
    ],
    trend: { label: "Tank pressure", base: 6.0, amp: 0.4, seed: 4.5, unit: "mVs", hi: 7, lo: 4.5 },
    limits: [
      { l: "Tank pressure · PT1", v: "6.02", u: "mVs", hi: 7.0, lo: 4.5, step: 0.1 },
      { l: "Motor current · IT1", v: "186.0", u: "A", hi: 240, lo: 0, step: 5 },
    ],
  },
};

// fallback spec for any node without a full registry entry
function njBuildEquip(tag, name, kind, extra) {
  return Object.assign({
    tag, name: name || tag, kind: kind || "sensor", status: "ok",
    mode: "Auto", running: true, canStartStop: kind === "pump" || kind === "blower",
  }, extra || {});
}
// standing alarms on one equipment: its own tag and any sub-tag (DPT1-FIL0 → DPT1-FIL0-PT1),
// plus any extra tags — the clicked mimic symbol's tag when it opens a shared spec
function njEquipAlarms(tag, extra) {
  const rows = (window.alarmHub && window.alarmHub.rows) || [];
  const tags = [tag].concat(extra || []).filter(Boolean);
  if (!tags.length) return [];
  return rows.filter((a) => a.tag && tags.some((t) => a.tag === t || a.tag.indexOf(t + "-") === 0) && (!window.isActiveAlarm || window.isActiveAlarm(a)));
}
function njWorstLevel(list) {
  const rank = { critical: 4, high: 3, medium: 2, low: 1 };
  return list.reduce((w, a) => ((rank[a.level] || 0) > (rank[w] || 0) ? a.level : w), "low");
}
function openEquipment(tagOrSpec) {
  const spec = typeof tagOrSpec === "string"
    ? (EQUIP[tagOrSpec] || njBuildEquip(tagOrSpec))
    : tagOrSpec;
  const ct = window.__njEqClickTag;
  const withTag = ct && ct !== spec.tag ? { ...spec, alarmTags: [ct].concat(spec.alarmTags || []) } : spec;
  openDialog(<EquipmentDialog equip={withTag} />);
}

Object.assign(window, { EquipmentDialog, EQUIP, openEquipment, njBuildEquip, njEquipAlarms, njWorstLevel });
