// sensor.jsx — the SENSOR dialog (analog measurement), opened by clicking a value readout (RD) on
// any process page. Same shell as the equipment dialog, but a sensor has nothing to start, stop or
// put in Manual: Overview (value, limits, chart with Min/Max/Average) · Alarms · Notes · Log · Admin.
// Admin = tag path, unit, measuring range (scaling), the four limits with operator access
// (Edit / View / Hidden) and on/off delays. Admin is gated by NJORD · Configure Sensors
// (Supervisor by default); limits on the Overview by NJORD · Change Alarm Limits.
// Quick trending (Preferences, per device, default on) keeps the trend icon beside every readout;
// off, the icon is gone and Trend lives in this dialog only. The dialog always carries Trend.

const SN_KINDS = [["hihi", "High high", "HH"], ["hi", "High", "H"], ["lo", "Low", "L"], ["lolo", "Low low", "LL"]];
const SN_ACCESS = [["edit", "Edit"], ["view", "View"], ["hidden", "Hidden"]];
const SN_ME = "E. Sørensen";
function snNum(v) { if (v == null || v === "") return NaN; return parseFloat(String(v).replace("−", "-").replace(",", ".")); }
function snDec(v) { const m = String(v == null ? "" : v).match(/\.(\d+)/); return m ? Math.min(m[1].length, 3) : 0; }
function snNice(x) { if (!(x > 0)) return 10; const p = Math.pow(10, Math.floor(Math.log10(x))), f = x / p; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p; }
function snFmt(v, d) { if (v == null || isNaN(v)) return "—"; let x = +(+v).toFixed(d); if (x === 0) x = 0; return x.toFixed(d).replace("-", "−"); }
function snRange(unit, v) {
  const u = (unit || "").trim();
  if (u === "%") return [0, v > 100 ? 200 : 100];
  if (u === "pH") return [0, 14];
  if (u === "°C") return [0, 50];
  if (u === "Hz") return [0, 50];
  if (v === 0) return [0, 100];
  if (v < 0) return [-snNice(-v * 2), 0];
  return [0, snNice(Math.max(v, 0.1) * 2)];
}

/* ── quick trending (per device) ── */
const quickTrendStore = {
  on: (function () { try { return localStorage.getItem("nj_quick_trend") !== "off"; } catch (e) { return true; } })(),
  subs: new Set(),
  sub(fn) { this.subs.add(fn); return () => this.subs.delete(fn); },
  set(on) { this.on = !!on; try { localStorage.setItem("nj_quick_trend", on ? "on" : "off"); } catch (e) {} this.subs.forEach((f) => f()); },
};
function useQuickTrend() { const [, f] = React.useReducer((x) => x + 1, 0); React.useEffect(() => quickTrendStore.sub(f), []); return quickTrendStore.on; }

/* ── per-sensor configuration (facility-wide; the PLC owns it in production) ── */
const SN_LS = "nj_sensor_cfg_v1";
const sensorStore = {
  data: (function () { try { const d = JSON.parse(localStorage.getItem(SN_LS)); if (d && d.cfg) return d; } catch (e) {} return { cfg: {}, log: {} }; })(),
  subs: new Set(),
  sub(fn) { this.subs.add(fn); return () => this.subs.delete(fn); },
  emit() { try { localStorage.setItem(SN_LS, JSON.stringify(this.data)); } catch (e) {} this.subs.forEach((f) => f()); },
  cfg(tag, meta) { return this.data.cfg[tag] || snDefaults(tag, meta); },
  log(tag) { return this.data.log[tag] || []; },
  save(tag, next, prev) {
    const at = window.fmtFullTs ? fmtFullTs(window.NJ_NOW || Date.now()) : new Date().toLocaleString();
    const rows = snDiff(prev, next, next.unit).map((r) => ({ ...r, t: at, by: SN_ME }));
    this.data = { cfg: { ...this.data.cfg, [tag]: next }, log: { ...this.data.log, [tag]: rows.concat(this.log(tag)) } };
    this.emit();
    return rows.length;
  },
};
function useSensorStore() { const [, f] = React.useReducer((x) => x + 1, 0); React.useEffect(() => sensorStore.sub(f), []); return sensorStore; }
// defaults: the limit registry / alarm register where they know the tag. Elsewhere a demo pair
// (H/L ±20 % around the reading) so every sensor shows the full dialog — fixture, not a rule.
function snDefaults(tag, meta) {
  const v = snNum(meta && meta.value), d = snDec(meta && meta.value), unit = (meta && meta.unit) || "";
  const lim = { hihi: null, hi: null, lo: null, lolo: null };
  (window.njTagLimits ? njTagLimits(tag) : []).forEach((l) => { if (l.kind in lim) lim[l.kind] = l.value; });
  const [mn, mx] = snRange(unit, isNaN(v) ? 0 : v);
  // a zero reading (stopped pump, closed dosing) gives no band to centre on: leave limits Off
  if (Object.values(lim).every((x) => x == null) && !isNaN(v) && v !== 0) {
    const s = Math.abs(v) * 0.2, cl = (x) => Math.min(mx, Math.max(mn, x));
    lim.hi = +cl(v + s).toFixed(d); lim.lo = +cl(v - s).toFixed(d);
    if (lim.hi === lim.lo) { lim.hi = null; lim.lo = null; }
  }
  const limits = {};
  SN_KINDS.forEach(([k]) => { limits[k] = { v: lim[k], access: k === "hi" || k === "lo" ? "edit" : "view", on: 10, off: 5 }; });
  return { unit, min: mn, max: mx, limits };
}
function snDiff(a, b, unit) {
  const out = [], u = unit ? " " + unit : "", f = (x) => (x == null ? "Off" : String(x).replace("-", "−") + u);
  if (a.min !== b.min) out.push({ what: "Range min", from: f(a.min), to: f(b.min) });
  if (a.max !== b.max) out.push({ what: "Range max", from: f(a.max), to: f(b.max) });
  SN_KINDS.forEach(([k, name]) => {
    const x = a.limits[k], y = b.limits[k], acc = (s) => (SN_ACCESS.find((z) => z[0] === s) || [])[1];
    if (x.v !== y.v) out.push({ what: name + " limit", from: f(x.v), to: f(y.v) });
    if (x.access !== y.access) out.push({ what: name + " · operator access", from: acc(x.access), to: acc(y.access) });
    if (x.on !== y.on) out.push({ what: name + " · on delay", from: x.on + " s", to: y.on + " s" });
    if (x.off !== y.off) out.push({ what: name + " · off delay", from: x.off + " s", to: y.off + " s" });
  });
  return out;
}
// limits must stay in order LL < L < H < HH; range min below max
function snCheck(c) {
  if (!(c.min < c.max)) return "Range min must be below range max.";
  const set = SN_KINDS.slice().reverse().map(([k, , s]) => [s, c.limits[k].v]).filter((x) => x[1] != null);
  for (let i = 1; i < set.length; i++) if (!(set[i][1] > set[i - 1][1])) return set[i][0] + " must be above " + set[i - 1][0] + ".";
  return null;
}

/* ── chart: one period, limit lines, Min / Max / Average ── */
const SN_PERIODS = [["1h", "1 h", 1], ["8h", "8 h", 8], ["24h", "24 h", 24]];
function SnChart({ data, unit, limits, hours, d }) {
  const W = 580, H = 176, padL = 46, padR = 40, padT = 12, padB = 24;
  const lv = limits.map((l) => l.v);
  let min = Math.min(...data, ...lv), max = Math.max(...data, ...lv);
  if (min === max) { min -= 1; max += 1; }
  const pad = (max - min) * 0.1; min -= pad; max += pad;
  const x = (i) => padL + (i / (data.length - 1)) * (W - padL - padR);
  const y = (v) => padT + (1 - (v - min) / (max - min)) * (H - padT - padB);
  const line = data.map((v, i) => (i ? "L" : "M") + x(i).toFixed(1) + "," + y(v).toFixed(1)).join(" ");
  const ticks = [max, (max + min) / 2, min];
  const xl = [ "−" + hours + " h", "−" + hours / 2 + " h", "now"];
  const svg = (
    <svg className="trend-chart sn-chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={"Last " + hours + " h"}>
      {ticks.map((t, i) => <g key={i}><line x1={padL} y1={y(t)} x2={W - padR} y2={y(t)} stroke="var(--slate-100)" /><text className="tc-ylbl" x={padL - 8} y={y(t) + 3} textAnchor="end">{snFmt(t, d)}</text></g>)}
      {limits.map((l) => (
        <g key={l.k}>
          <line x1={padL} y1={y(l.v)} x2={W - padR} y2={y(l.v)} stroke={l.k === "hihi" || l.k === "lolo" ? "var(--critical)" : "var(--warning)"} strokeWidth="1.25" strokeDasharray="5 4" />
          <text className="tc-ylbl sn-chart-lim" x={W - padR + 6} y={y(l.v) + 3}>{l.s}</text>
        </g>
      ))}
      <path d={line} fill="none" stroke="var(--chart-1)" strokeWidth="2" strokeLinejoin="round" />
      <circle cx={x(data.length - 1)} cy={y(data[data.length - 1])} r="3.5" fill="var(--primary)" />
      {xl.map((t, i) => <text key={i} className="tc-xlbl" x={padL + (i / 2) * (W - padL - padR)} y={H - 6} textAnchor={i === 0 ? "start" : i === 2 ? "end" : "middle"}>{t}</text>)}
    </svg>
  );
  return <NjChartHover vbW={W} padL={padL} padR={padR} n={data.length} label={"Last " + hours + " h"}
    at={(k) => ({ t: njAgoLabel(k, data.length, hours), rows: [{ name: "Measured", color: "var(--chart-1)", v: snFmt(data[k], d), u: unit }] })}>{svg}</NjChartHover>;
}

function snPenId(tag) { const c = window.TREND_BY_TAG && TREND_BY_TAG[tag]; return (c && c.tag) || tag; }
function snTrendOn(tag) { const s = window.trendStore, id = snPenId(tag); return !!(tag && s && (s.pens || []).some((p) => p.id === id)); }

function SensorOverview({ s, cfg, draft, setDraft, alarm, supp, canLim }) {
  const [per, setPer] = React.useState("8h");
  const hours = SN_PERIODS.find((p) => p[0] === per)[2];
  const v = snNum(s.value), d = snDec(s.value);
  const data = React.useMemo(() => {
    if (isNaN(v)) return [];
    if (v === 0) return new Array(72).fill(0);   // stopped / not dosing reads a flat 0
    const amp = Math.max(Math.abs(v) * 0.035, (cfg.max - cfg.min) * 0.006);
    const out = genTrend((eqHash(s.tag) % 97) / 10 + hours, v, amp, 72).map((x) => Math.min(cfg.max, Math.max(cfg.min, x)));
    out[out.length - 1] = v;
    return out;
  }, [s.tag, hours, v, cfg.min, cfg.max]);
  const shown = SN_KINDS.filter(([k]) => cfg.limits[k].access !== "hidden");
  const lines = shown.filter(([k]) => draft.limits[k].v != null).map(([k, , sh]) => ({ k, s: sh, v: draft.limits[k].v }));
  const st = data.length ? { mn: Math.min(...data), mx: Math.max(...data), av: data.reduce((a, b) => a + b, 0) / data.length } : null;
  return (
    <React.Fragment>
      <div className="sn-now">
        <div className="sn-now-l">
          <span className="eyebrow">Measured value</span>
          <span className={"data sn-now-v" + (alarm ? " " + (alarm.level === "critical" || alarm.level === "high" ? "crit" : "warn") : "")}>{s.value}<span className="u"> {cfg.unit || s.unit}</span></span>
          <span className="sn-now-st">
            {alarm ? <React.Fragment><Dot level={alarm.level} size={8} /> {alarm.alarm}</React.Fragment>
              : supp ? <React.Fragment><Icon name={supp.kind === "oos" ? "wrench" : "ban"} size={14} /> {window.njSuppTitle ? njSuppTitle(supp) : "Alarms suppressed"}</React.Fragment>
              : <React.Fragment><Dot level="ok" size={8} /> Within limits</React.Fragment>}
          </span>
        </div>
      </div>
      {shown.length > 0 && (
        <div className="sn-limrow">
          {shown.map(([k, name, sh]) => {
            const l = draft.limits[k], open = cfg.limits[k].access === "edit" && cfg.limits[k].v != null, ed = open && canLim, ask = open && njViewing();
            const tone = k === "hihi" || k === "lolo" ? "crit" : "warn";
            return (
              <label key={k} className="de-field sn-limf" title={ed || ask ? undefined : open ? "Needs the Change alarm limits permission" : "View only"}>
                <span className="de-field-l"><span className={"sn-lim-k " + tone}>{sh}</span> {name}</span>
                {ed || ask
                  ? <NjNumIn value={l.v} unit={cfg.unit || s.unit} label={name + " limit"} disabled={!ed} viewAsk="change alarm limits" onChange={(v) => setDraft({ ...draft, limits: { ...draft.limits, [k]: { ...l, v } } })} />
                  : <span className="data sn-limf-v">{l.v == null ? "Off" : snFmt(l.v, Math.max(d, snDec(l.v)))}<span className="u"> {l.v == null ? "" : cfg.unit || s.unit}</span></span>}
              </label>);
          })}
        </div>
      )}
      {data.length > 0 && (
        <div className="sn-card">
          <div className="sn-card-h">
            <span className="eyebrow">Last {hours} h</span>
            <div className="segmented sn-per" role="group" aria-label="Period">{SN_PERIODS.map(([id, l]) => <button key={id} className={"seg" + (id === per ? " active" : "")} aria-pressed={id === per} onClick={() => setPer(id)}>{l}</button>)}</div>
          </div>
          <SnChart data={data} unit={cfg.unit} limits={lines} hours={hours} d={d} />
          <div className="sn-stats">
            {[["Min", st.mn], ["Max", st.mx], ["Average", st.av]].map(([l, x]) => (
              <div key={l} className="sn-stat"><span className="sn-stat-l">{l}</span><span className="data sn-stat-v">{snFmt(x, d)}<span className="u"> {cfg.unit || s.unit}</span></span></div>
            ))}
          </div>
        </div>
      )}
    </React.Fragment>
  );
}

function SensorLogTab({ tag, unit }) {
  useSensorStore();
  const rows = sensorStore.log(tag);
  return (
    <div className="eqx-tab">
      <div className="eqx-h"><Icon name="history" size={14} /> Configuration log</div>
      {rows.length === 0
        ? <NjInline align="left" icon="history">No configuration changes on this sensor.</NjInline>
        : <table className="eqx-tbl">
            <thead><tr><th>Time</th><th>Change</th><th>From</th><th></th><th>To</th><th>By</th></tr></thead>
            <tbody>{rows.map((r, i) => (
              <tr key={i}>
                <td><span className="data">{r.t}</span></td>
                <td className="td-strong">{r.what}</td>
                <td><span className="data">{r.from}</span></td>
                <td className="eqx-arrow"><Icon name="arrow-right" size={14} color="var(--slate-400)" /></td>
                <td><span className="data">{r.to}</span></td>
                <td>{r.by}</td>
              </tr>))}
            </tbody>
          </table>}
    </div>
  );
}

function SnNumIn(p) { return <NjNumIn {...p} />; }

function SensorAdminTab({ s, draft, setDraft, can }) {
  const u = draft.unit || s.unit || "";
  const setL = (k, patch) => setDraft({ ...draft, limits: { ...draft.limits, [k]: { ...draft.limits[k], ...patch } } });
  return (
    <div className="eqx-tab">
      <div className="eqx-h"><Icon name="shield" size={14} /> General</div>
      <div className="eqx-admin">
        <div className="eqx-admin-row"><span className="eqx-admin-l">Tagpath</span><span className="data eqx-admin-v">[User]User/{s.tag}</span></div>
        <div className="eqx-admin-row"><span className="eqx-admin-l">Unit</span><span className="data eqx-admin-v">{u || "—"}</span></div>
        <div className="eqx-admin-row"><span className="eqx-admin-l">Signal</span><span className="eqx-admin-v">4–20 mA <span className="eqx-muted">· from the PLC</span></span></div>
      </div>
      <div className="eqx-h eqx-h2"><Icon name="ruler" size={14} /> Measuring range</div>
      <div className="sn-range">
        <label className="de-field"><span className="de-field-l">4 mA reads</span><NjNumIn value={draft.min} unit={u} disabled={!can} viewAsk="configure sensors" label="Range at 4 mA" onChange={(v) => setDraft({ ...draft, min: v })} /></label>
        <label className="de-field"><span className="de-field-l">20 mA reads</span><NjNumIn value={draft.max} unit={u} disabled={!can} viewAsk="configure sensors" label="Range at 20 mA" onChange={(v) => setDraft({ ...draft, max: v })} /></label>
      </div>
      <p className="caption sn-cap">Every reading from this transmitter is scaled to this range. Match it to the instrument's own range.</p>
      <div className="eqx-h eqx-h2"><Icon name="sliders-horizontal" size={14} /> Alarm limits</div>
      <table className="eqx-tbl sn-adm">
        <thead><tr><th>Limit</th>
          <th>Value <NjInfoTip size={12} text="Leave empty to turn the limit off." /></th>
          <th>Operators <NjInfoTip size={12} text="Edit: operators see and change it. View: operators see it. Hidden: shown here only, still alarms." /></th>
          <th>On delay <NjInfoTip size={12} text="How long the value must stay past the limit before the alarm raises." /></th>
          <th>Off delay <NjInfoTip size={12} text="How long the value must stay back inside the limit before the alarm returns." /></th></tr></thead>
        <tbody>{SN_KINDS.map(([k, name, sh]) => {
          const l = draft.limits[k];
          return (
            <tr key={k}>
              <td className="td-strong"><span className={"sn-lim-k " + (k === "hihi" || k === "lolo" ? "crit" : "warn")}>{sh}</span> {name}</td>
              <td><NjNumIn value={l.v} unit={u} w={88} allowEmpty disabled={!can} viewAsk="configure sensors" label={name + " limit"} onChange={(v) => setL(k, { v })} /></td>
              <td><div className="segmented sn-acc" role="group" aria-label={"Operator access, " + name}>{SN_ACCESS.map(([id, lb]) => <button key={id} className={"seg" + (l.access === id ? " active" : "")} aria-pressed={l.access === id} {...njGateProps("NJORD", "Configure Sensors", "configure sensors", () => setL(k, { access: id }))}>{lb}</button>)}</div></td>
              <td><NjNumIn value={l.on} unit="s" w={64} disabled={!can || l.v == null} viewAsk={l.v == null ? null : "configure sensors"} label={name + " on delay"} onChange={(v) => setL(k, { on: Math.max(0, Math.round(v)) })} /></td>
              <td><NjNumIn value={l.off} unit="s" w={64} disabled={!can || l.v == null} viewAsk={l.v == null ? null : "configure sensors"} label={name + " off delay"} onChange={(v) => setL(k, { off: Math.max(0, Math.round(v)) })} /></td>
            </tr>);
        })}</tbody>
      </table>
      {!can && <p className="caption sn-cap">{njViewing() ? "Sign in to change the sensor configuration." : "Changing sensor configuration needs the Configure sensors permission (Settings · Roles)."}</p>}
    </div>
  );
}

function SensorDialog({ s }) {
  if (window.useAlarmHub) window.useAlarmHub();
  useSensorStore();
  if (window.usePerms) usePerms();
  const qt = useQuickTrend();
  const [, bump] = React.useReducer((x) => x + 1, 0);
  React.useEffect(() => { const t = window.trendStore; return t && t.sub ? t.sub(bump) : undefined; }, []);
  const cfg = sensorStore.cfg(s.tag, s);
  const live = njEquipAlarms(s.tag);
  const alarm = window.njTagAlarm ? njTagAlarm(s.tag) : (live[0] || null);
  const supp = !alarm && window.njTagSupp ? njTagSupp(s.tag) : null;
  const [tab, setTab] = React.useState("Overview");
  const [draft, setDraft] = React.useState(cfg);
  const dirty = JSON.stringify(draft) !== JSON.stringify(cfg);
  const err = dirty ? snCheck(draft) : null;
  const can = window.njCan ? njCan("NJORD", "Configure Sensors") : true;
  const canLim = window.njCan ? njCan("NJORD", "Change Alarm Limits") : true;
  const onT = snTrendOn(s.tag);
  // one button, two states — same as TrendBtn: a second click takes the pen back out, never stacks
  const trend = () => {
    if (onT) { trendStore.remove(snPenId(s.tag)); njToast((s.name || s.tag) + " removed from Trends"); }
    else njSendToTrend(s.tag, { name: s.name, unit: cfg.unit || s.unit, value: String(s.value), group: s.group });
  };
  const tabs = [["Overview", "monitor"], ["Alarms", "bell"], ["Notes", "notebook-pen"], ["Log", "history"], ["Admin", "shield"]];
  const d = snDec(s.value);
  // re-sync after a save (cfg object changes identity); keeps unsaved edits otherwise
  React.useEffect(() => { if (!dirty) setDraft(cfg); }, [JSON.stringify(cfg)]);
  const doSave = () => { const n = sensorStore.save(s.tag, draft, cfg); njToast(n + (n === 1 ? " change" : " changes") + " applied · " + s.tag); };
  // Save goes through the shared write confirmation; a range change is called out because it
  // rescales every reading of this sensor
  const save = () => {
    if (err) return;
    const rows = snDiff(cfg, draft, "").map((r) => ({ label: r.what, from: r.from, to: r.to, unit: (/limit|Range/.test(r.what) ? cfg.unit || s.unit || "" : "") }));
    openDialog(<WriteConfirmDialog title={"Apply changes to " + (s.name || s.tag) + "?"} tag={s.tag} rows={rows}
      note={draft.min !== cfg.min || draft.max !== cfg.max ? "Changing the measuring range rescales every reading of this sensor." : null}
      onConfirm={() => doSave()} />);
  };
  React.useEffect(() => { if (window.njDialogDirty) njDialogDirty(dirty); }, [dirty]);
  const rangeCh = draft.min !== cfg.min || draft.max !== cfg.max;
  // Cancel + Save only where this user can edit something on the open tab (Overview: limits open
  // to operators; Admin: sensor configuration), or while changes are pending; otherwise Close
  const limEdit = canLim && SN_KINDS.some(([k]) => cfg.limits[k].access === "edit" && cfg.limits[k].v != null);
  const editable = dirty || (tab === "Admin" ? can : tab === "Overview" ? limEdit : false);
  return (
    <Dialog width={680}>
      <DlgHeader icon="gauge" name={s.name || s.tag} tag={s.tag} status={live.length ? njWorstLevel(live) : "ok"} onClose={closeDialog} />
      <div className="eq-control">
        <div className="eq-control-l"><span className="eq-run sn-kind"><Icon name="gauge" size={14} /> Sensor{s.group ? " · " + s.group : ""}</span></div>
        <div className="eq-control-r">
          <button className={"btn btn-secondary" + (onT ? " sn-tr-on" : "")} onClick={trend} aria-pressed={onT} title={onT ? "In Trends · click to remove" : "Send to Trends"}><Icon name="line-chart" size={14} /> {onT ? "In Trends" : "Trend"}</button>
        </div>
      </div>
      <div className="eq-tabs">
        <NjTabs fill className="eq-tabstrip" label="Sensor sections" value={tab} onChange={setTab}
          items={tabs.map(([id, ic]) => ({ id, label: id, icon: ic, count: id === "Alarms" && live.length > 0 ? live.length : null }))} />
      </div>
      <div className="dlg-body eq-body">
        {tab === "Overview" && <SensorOverview s={s} cfg={cfg} draft={draft} setDraft={setDraft} alarm={alarm} supp={supp} canLim={canLim} />}
        {tab === "Alarms" && <EqAlarmsTab equip={{ tag: s.tag, name: s.name, liveAlarms: live, histNames: ["High", "Low", "High high"] }} />}
        {tab === "Notes" && <EqNotesTab equip={{ tag: s.tag, name: s.name, area: s.group || "" }} />}
        {tab === "Log" && <SensorLogTab tag={s.tag} unit={cfg.unit} />}
        {tab === "Admin" && <SensorAdminTab s={s} draft={draft} setDraft={setDraft} can={can} />}
      </div>
      <div className="dlg-foot dlg-foot-split">
        <span className={"dlg-foot-meta" + (err ? " sn-err" : "")}>{dirty
          ? <React.Fragment><Icon name={err ? "alert-triangle" : "pencil"} size={14} /> {err || (rangeCh ? "Range change rescales every reading from " + s.tag + ". Limits are not moved." : "Unsaved changes")}</React.Fragment>
          : (qt ? "Quick trending on · trend icon beside each value" : "Quick trending off · Trend is in this dialog")}</span>
        {editable ? (
          <div className="sn-foot-r">
            <button className="btn btn-secondary" onClick={requestCloseDialog}>Cancel</button>
            <button className="btn btn-primary" disabled={!dirty || !!err} title={!dirty ? "No changes to apply" : err || undefined} onClick={save}>Apply…</button>
          </div>
        ) : <button className="btn btn-secondary" onClick={closeDialog}>Close</button>}
      </div>
    </Dialog>
  );
}
function openSensor(s) { if (s && s.tag) openDialog(<SensorDialog s={s} />); }

Object.assign(window, { SnNumIn, snPenId, quickTrendStore, useQuickTrend, sensorStore, SensorDialog, openSensor });
