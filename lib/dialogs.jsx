// dialogs.jsx — modal/dialog layer: store + host + chrome, TrendChart, Setpoint & Confirm dialogs.
// Equipment popups (EquipmentDialog + EQUIP registry) live in screens/equipment.jsx.

/* ── dialog stack store (mirrors ctxStore pattern) ── */
const dlgStore = {
  state: { stack: [] },
  subs: new Set(),
  set(next) { dlgStore.state = next; dlgStore.subs.forEach((f) => f()); },
  subscribe(f) { dlgStore.subs.add(f); return () => dlgStore.subs.delete(f); },
  snapshot() { return dlgStore.state; },
};
// a dialog opened now goes on top of a Trends window that was raised above an earlier one
// The opener (the element that had focus) is saved per stack level BEFORE the dialog mounts:
// a field with autoFocus takes focus during the commit, so reading it later saved the field.
const dlgOpeners = [];
function dlgRestoreFocus(el) {
  setTimeout(() => {
    if (el && el.isConnected && el.focus) { el.focus(); return; }
    // the opener is gone (its row closed with the dialog): stay inside the dialog below, if any
    const hosts = document.querySelectorAll(".modal-host"), top = hosts[hosts.length - 1];
    if (top) top.focus();
  }, 0);
}
function openDialog(node) {
  if (window.trendWin) window.trendWin.lower();
  const i = dlgStore.state.stack.length, a = document.activeElement;
  dlgOpeners[i] = a && a !== document.body ? a : null;
  dlgDirty[i] = false; dlgStore.set({ stack: [...dlgStore.state.stack, node] });
}
function closeDialog() {
  const i = dlgStore.state.stack.length - 1; if (i < 0) return;
  const el = dlgOpeners[i]; dlgOpeners.length = i;
  dlgDirty.length = Math.min(dlgDirty.length, i); dlgStore.set({ stack: dlgStore.state.stack.slice(0, -1) });
  dlgRestoreFocus(el);
}
function closeAllDialogs() { const el = dlgOpeners[0]; const had = dlgStore.state.stack.length > 0; dlgOpeners.length = 0; dlgDirty.length = 0; dlgStore.set({ stack: [] }); if (had) dlgRestoreFocus(el); }

// ── unsaved-work guard ──
// A dialog counts as dirty once the user types or changes a value in it (search/filter fields
// excluded). Esc, a click on the scrim and the header × then ask before discarding; an explicit
// Cancel button still closes at once (that is a deliberate choice). Dialogs with custom editors
// (drag handles, grids) mark themselves with njDialogDirty(true/false).
const dlgDirty = [];
function njDialogDirty(v) { const i = dlgStore.state.stack.length - 1; if (i >= 0) dlgDirty[i] = !!v; }
function dlgIsWorkInput(el) {
  if (!el || !el.closest) return false;
  if (el.closest("[data-nodirty], .field, [role=search]")) return false;   // search & filter boxes
  if (el.type === "search") return false;
  return /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName);
}
// leaving a page-level form: go at once when nothing was entered, otherwise ask first
function njLeaveGuard(dirty, go, what) {
  if (!dirty) { go(); return; }
  openDialog(<ConfirmDialog title="Discard changes?" message={(what || "What you entered") + " has not been saved."} confirmLabel="Discard changes" tone="danger" onConfirm={() => setTimeout(go, 0)} />);
}
// leaving a PAGE (sidebar, a toast link, another Settings tab) while it holds unsaved work: a page
// registers a check with njUsePageGuard; the check returns null when clean, or
// { message, discard } — "Discard changes?" then asks before going, and Discard runs discard().
const njPageGuards = new Set();
let njLeaveBypass = false;
function njUsePageGuard(check) {
  const r = React.useRef(check); r.current = check;
  React.useEffect(() => { const f = () => r.current(); njPageGuards.add(f); return () => { njPageGuards.delete(f); }; }, []);
}
// returns true when it stopped to ask (the caller then does nothing; go() runs after Discard)
function njLeavePage(go) {
  if (njLeaveBypass) return false;
  let g = null; njPageGuards.forEach((f) => { if (!g) g = f(); });
  if (!g) return false;
  openDialog(<ConfirmDialog title="Discard changes?" message={g.message} confirmLabel="Discard changes" tone="danger"
    onConfirm={() => { if (g.discard) g.discard(); setTimeout(() => { njLeaveBypass = true; try { go(); } finally { njLeaveBypass = false; } }, 0); }} />);
  return true;
}
function requestCloseDialog() {
  const i = dlgStore.state.stack.length - 1;
  if (i < 0) return;
  if (!dlgDirty[i]) { closeDialog(); return; }
  openDialog(<ConfirmDialog title="Discard changes?" message="What you entered in this window has not been saved." confirmLabel="Discard changes" tone="danger" onConfirm={closeDialog} />);
}

function DialogHost() {
  const s = React.useSyncExternalStore(dlgStore.subscribe, dlgStore.snapshot);
  const hostRef = React.useRef(null);
  const n = s.stack.length;
  const focusables = () => {
    const hosts = hostRef.current && hostRef.current.querySelectorAll(".modal-host");
    const top = hosts && hosts[hosts.length - 1];
    if (!top) return [];
    return [...top.querySelectorAll('a[href],button,input,select,textarea,[tabindex]:not([tabindex="-1"])')].filter((el) => !el.disabled && el.offsetParent !== null);
  };
  React.useEffect(() => {
    if (!n) return;
    const onKey = (e) => {
      if (e.key === "Escape") { if (e.defaultPrevented) return; requestCloseDialog(); return; }
      if (e.key !== "Tab") return;
      const list = focusables();
      if (!list.length) return;
      const first = list[0], last = list[list.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [n]);
  const lastN = React.useRef(0);
  React.useEffect(() => {
    const grew = n > lastN.current; lastN.current = n;
    // a nested dialog closing hands focus back to its opener (closeDialog), not to the first field
    if (n && grew) {
      // name the dialog by its title, and put focus where the work is: the first field of a
      // form, Cancel on a confirmation (the safe default), otherwise the first control that is not
      // the header close button. Focus used to land on the close button in every dialog.
      const t = setTimeout(() => {
        const list = focusables(); const hosts = hostRef.current && hostRef.current.querySelectorAll(".modal-host"); const top = hosts && hosts[hosts.length - 1];
        if (!top) return;
        const dlg = top.querySelector(".dlg"), ttl = top.querySelector(".dlg-title, .dlg-confirm-title");
        if (dlg && ttl && !dlg.getAttribute("aria-labelledby")) { ttl.id = ttl.id || "dlg-t-" + n; dlg.setAttribute("aria-labelledby", ttl.id); }
        const field = list.find((el) => /^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName) && !el.readOnly && el.type !== "checkbox" && el.type !== "radio");
        const confirm = top.querySelector(".dlg-confirm") && [...top.querySelectorAll(".dlg-foot .btn")].find((b) => b.innerText.trim() === "Cancel");
        const first = top.querySelector("[data-autofocus]") || field || confirm || list.find((el) => !el.classList.contains("dlg-x")) || list[0] || top;
        first.focus && first.focus();
      }, 30);
      return () => clearTimeout(t);
    }
  }, [n]);
  // Click-away. The backdrop is the scrim AND the .modal-host box around the panel: responsive.css
  // stretches .modal-host to the full width, so a press beside the panel lands on the host, not the
  // scrim. Closing used to require target === scrim, so a click left or right of the panel (level
  // with it) did nothing while one above or below it closed — "sometimes closes, sometimes not".
  // It also fired on mousedown, so a press could not be taken back. Now a click closes only when
  // BOTH the press and the release are on the backdrop: a drag that starts inside the panel (a
  // slider, a text selection) and ends outside it never closes, and neither does the reverse.
  // Presses inside the panel still stop at the host, so document-level "click away" listeners
  // (menus in the shell behind the dialog) do not see them; a press on the host itself is backdrop.
  const pressOut = React.useRef(false), releaseOut = React.useRef(false);
  const onBackdrop = (e) => e.target.classList.contains("modal-scrim") || e.target.classList.contains("modal-host");
  return (
    <div ref={hostRef}>
      {s.stack.map((node, i) => (
        <div key={i} className="modal-scrim" style={{ zIndex: 2900 + i * 10 }}
          onMouseDown={(e) => { pressOut.current = onBackdrop(e); }}
          onMouseUp={(e) => { releaseOut.current = onBackdrop(e); }}
          onClick={(e) => { const go = pressOut.current && releaseOut.current && onBackdrop(e); pressOut.current = releaseOut.current = false; if (go && i === n - 1) requestCloseDialog(); }}>
          <div className="modal-host" tabIndex={-1}
            onMouseDown={(e) => { if (e.target !== e.currentTarget) { pressOut.current = false; e.stopPropagation(); } }}
            onInput={(e) => { if (dlgIsWorkInput(e.target)) dlgDirty[i] = true; }}
            onChange={(e) => { if (dlgIsWorkInput(e.target)) dlgDirty[i] = true; }}>{node}</div>
        </div>
      ))}
    </div>
  );
}

/* ── dialog panel chrome ── */
function Dialog({ width = 560, className = "", children, nodirty }) {
  return <div className={"dlg" + (className ? " " + className : "")} style={{ width }} role="dialog" aria-modal="true" {...(nodirty ? { "data-nodirty": "" } : {})}>{children}</div>;
}
function DlgHeader({ icon, name, tag, status, onClose }) {
  const sev = status ? (SEV[status] || SEV.ok) : null;
  return (
    <div className="dlg-head">
      <div className="dlg-head-l">
        {icon && <span className="dlg-icn"><Icon name={icon} size={20} color="var(--slate-600)" /></span>}
        <div className="dlg-titlewrap">
          <h2 className="dlg-title">{name}</h2>
          {tag && <span className="tag dlg-tag">{tag}</span>}
        </div>
      </div>
      <div className="dlg-head-r">
        {sev && <span className="badge" style={{ background: sev.bg, color: sev.text }}>{sev.label}</span>}
        <button className="dlg-x" onClick={onClose === closeDialog ? requestCloseDialog : onClose} aria-label="Close" title="Close"><Icon name="x" size={20} /></button>
      </div>
    </div>
  );
}

/* ── reusable trend chart (deterministic series) ── */
function genTrend(seed, base, amp, n) {
  n = n || 56;
  const out = [];
  let v = base;
  for (let i = 0; i < n; i++) {
    const wobble = Math.sin((i / n) * Math.PI * 2 + seed) * amp * 0.5;
    const noise = (Math.sin(i * 2.3 + seed * 3.1) + Math.cos(i * 0.7 + seed)) * amp * 0.16;
    v = base + wobble + noise;
    out.push(v);
  }
  return out;
}
function TrendChart({ data, unit, color = "var(--chart-1)", hi, lo, height = 188, name }) {
  const W = 580, H = height, padL = 46, padR = 16, padT = 16, padB = 28;
  const vals = data.slice();
  const lows = lo != null ? [lo] : [];
  const his = hi != null ? [hi] : [];
  let min = Math.min(...vals, ...lows), max = Math.max(...vals, ...his);
  if (min === max) { min -= 1; max += 1; }
  const span = max - min, pad = span * 0.12;
  min -= pad; max += pad;
  const x = (i) => padL + (i / (vals.length - 1)) * (W - padL - padR);
  const y = (v) => padT + (1 - (v - min) / (max - min)) * (H - padT - padB);
  const line = vals.map((v, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  const area = line + ` L${x(vals.length - 1).toFixed(1)},${H - padB} L${padL},${H - padB} Z`;
  const gid = "tg" + Math.round(min * 97 + max * 13);
  const yticks = [max, (max + min) / 2, min];
  const last = vals[vals.length - 1];
  const dec = Math.abs(max - min) < 10 ? 2 : 1;
  const svg = (
    <svg className="trend-chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Trend">
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.16" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      {yticks.map((t, i) => (
        <g key={i}>
          <line x1={padL} y1={y(t)} x2={W - padR} y2={y(t)} stroke="var(--slate-100)" strokeWidth="1" />
          <text className="tc-ylbl" x={padL - 8} y={y(t) + 3} textAnchor="end">{t.toFixed(0)}</text>
        </g>
      ))}
      {lo != null && <line x1={padL} y1={y(lo)} x2={W - padR} y2={y(lo)} stroke="var(--warning)" strokeWidth="1.25" strokeDasharray="5 4" opacity="0.8" />}
      {hi != null && <line x1={padL} y1={y(hi)} x2={W - padR} y2={y(hi)} stroke="var(--warning)" strokeWidth="1.25" strokeDasharray="5 4" opacity="0.8" />}
      <path d={area} fill={`url(#${gid})`} />
      <path d={line} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={x(vals.length - 1)} cy={y(last)} r="3.5" fill={color} />
      {["−6 h", "−4 h", "−2 h", "now"].map((t, i) => (
        <text key={i} className="tc-xlbl" x={padL + (i / 3) * (W - padL - padR)} y={H - 8} textAnchor={i === 0 ? "start" : i === 3 ? "end" : "middle"}>{t}</text>
      ))}
    </svg>
  );
  if (!window.NjChartHover) return svg;
  return <NjChartHover vbW={W} padL={padL} padR={padR} n={vals.length} label={(name || "Trend") + ", last 6 h"}
    at={(k) => ({ t: njAgoLabel(k, vals.length, 6), rows: [{ name: name || "Value", color, v: vals[k].toFixed(dec), u: unit }] })}>{svg}</NjChartHover>;
}

/* ── stepper used by setpoint + limit dialogs ── */
function Stepper({ value, step, unit, onChange, min, max }) {
  const clamp = (v) => Math.max(min != null ? min : -Infinity, Math.min(max != null ? max : Infinity, v));
  const dec = Math.max(0, (String(step).split(".")[1] || "").length);
  return (
    <div className="stepper">
      <button className="step-btn" onClick={() => onChange(clamp(+(value - step).toFixed(dec)))} aria-label="Decrease"><Icon name="minus" size={20} /></button>
      <div className="step-val"><span className="data">{value.toFixed(dec)}</span><span className="step-unit">{unit}</span></div>
      <button className="step-btn" onClick={() => onChange(clamp(+(value + step).toFixed(dec)))} aria-label="Increase"><Icon name="plus" size={20} /></button>
    </div>
  );
}

/* ── inline number field: the system's standard input (de-input) + unit. Commits on blur / Enter;
   an unparsable entry snaps back. Used wherever a value is edited IN the dialog it is shown in. ── */
// viewAsk (optional): what a viewer would do here ("change setpoints"). While viewing, a disabled
// field stays focusable and read-only, and clicking or typing in it asks to sign in.
function NjNumIn({ value, onChange, disabled, allowEmpty, unit, w = 120, bad, label, step = "any", min, max, viewAsk }) {
  const [txt, setTxt] = React.useState(value == null ? "" : String(value));
  React.useEffect(() => { setTxt(value == null ? "" : String(value)); }, [value]);
  const commit = (raw) => { const n = parseFloat(String(raw).replace(",", ".")); if (String(raw).trim() === "") { if (allowEmpty) onChange(null); else setTxt(value == null ? "" : String(value)); } else if (!isNaN(n)) { if (n !== value) onChange(n); } else setTxt(value == null ? "" : String(value)); };
  if (disabled && viewAsk && njViewing()) {
    const ask = (e) => { e.preventDefault(); njAskSignIn(viewAsk); };
    return (
      <span className="nj-num">
        <input type="number" readOnly className="de-input data nj-num-in" style={{ width: w }} value={txt} placeholder={allowEmpty ? "Off" : ""} aria-label={label} title={"Sign in to " + viewAsk}
          onMouseDown={ask} onKeyDown={(e) => { if (e.key !== "Tab") ask(e); }} />
        {unit ? <span className="nj-num-u">{unit}</span> : null}
      </span>
    );
  }
  return (
    <span className="nj-num">
      <input type="number" className={"de-input data nj-num-in" + (bad ? " de-bad" : "")} style={{ width: w }} value={txt} disabled={disabled} placeholder={allowEmpty ? "Off" : ""} aria-label={label} step={step} min={min} max={max}
        onChange={(e) => { setTxt(e.target.value); if (e.nativeEvent && e.nativeEvent.inputType == null) commit(e.target.value); }} onBlur={(e) => commit(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} />
      {unit ? <span className="nj-num-u">{unit}</span> : null}
    </span>
  );
}

/* ── date ranges ──
   One range control for logs and reports: two native date(-time) inputs that constrain each
   other. (Historical alarms, Maneuver History and Reports showed static text styled as pickers.) */
// the pure date helpers (njDmyToMs, njIsoLocal, njRangeLabel…) live in lib/facility.jsx: mobile needs them too
function NjRange({ from, to, onChange, time = true, label = "Time period" }) {
  const type = time ? "datetime-local" : "date";
  const parse = (v) => { const t = new Date(time ? v : v + "T00:00").getTime(); return isNaN(t) ? null : t; };
  return (
    <span className="fbar-pair" role="group" aria-label={label}>
      <span className="dateinput"><input type={type} aria-label={label + " from"} value={njIsoLocal(from, time)} max={njIsoLocal(to, time)}
        onChange={(e) => { const t = parse(e.target.value); if (t != null) onChange(Math.min(t, to), to); }} /></span>
      <Icon name="arrow-right" size={14} color="var(--slate-400)" />
      <span className="dateinput"><input type={type} aria-label={label + " to"} value={njIsoLocal(to, time)} min={njIsoLocal(from, time)}
        onChange={(e) => { const t = parse(e.target.value); if (t != null) onChange(from, Math.max(t, from) + (time ? 0 : 86399999)); }} /></span>
    </span>
  );
}

/* ── ONE confirmation for every write to the plant ──
   Setpoints, alarm limits and sensor configuration edited in a popup are committed through this:
   each change as "label: old → new unit" with its allowed range, an optional comment that goes to
   Maneuver History, and one Apply. (The equipment popup used to write on Save with no
   confirmation, the docks confirmed, the sensor dialog did neither: three rules for one action.) */
function njCanDo(perm) { return window.njCan ? njCan("NJORD", perm) : true; }
// VIEW ONLY: any change attempted while nobody is signed in lands here instead of a refusal.
// `what` finishes the sentence "Sign in to …". Returns true when it intercepted (caller stops).
function njViewing() { return !!(window.njViewOnly && njViewOnly()); }
function njAskSignIn(what) {
  if (!njViewing()) return false;
  const page = /^open /.test(what || "");
  openDialog(<ConfirmDialog title={page ? "Sign in to see this page" : "Sign in to make changes"} icon="log-in"
    message={"You're viewing NJORD without signing in. Sign in to " + (what || "make this change") + "."}
    detail={page ? "This page isn't shown to viewers. You'll come back to this screen." : "Every change is recorded under the name of the person who made it. You'll come back to this screen."}
    confirmLabel="Sign in" onConfirm={() => window.njOpenSignIn && njOpenSignIn()} />);
  return true;
}
// ONE gate for every action. `module`/`perm` name the role permission (Settings · Roles); pass
// perm = null for an action any signed-in user may take (Create ticket, feedback). `what` finishes
// "Sign in to …" / "… needs the X permission". Returns true when the caller may go ahead.
//   viewing            → the "Sign in to make changes" dialog, false
//   signed in, denied  → the "Not permitted" dialog naming the permission, false
function njPermitted(module, perm) { return !perm || !window.njCan || njCan(module, perm); }
function njNotPermitted(perm, what) {
  openDialog(<ConfirmDialog title="Not permitted" icon="lock" message={"To " + (what || "do this") + " you need the " + njPermLabel(perm) + " permission."} detail="Ask a supervisor, or see Settings · Roles." confirmLabel="OK" />);
}
function njGate(module, perm, what) {
  if (njViewing()) { njAskSignIn(what); return false; }
  if (njPermitted(module, perm)) return true;
  njNotPermitted(perm, what);
  return false;
}
// the same rule for a BUTTON: spread the result onto it ({...njGateProps(...)}) after its own
// title. Viewing: the button stays enabled and a click asks to sign in (title "Sign in to …").
// Signed in without the permission: disabled, title "Needs the X permission". Allowed: onClick
// as given, and no title, so the button keeps its own.
// NO PERMISSION LOOKS THE SAME EVERYWHERE: a write the role may not make is a disabled control
// with the reason as its tooltip, never an enabled one that refuses after the click (the
// njNotPermitted dialog is left for actions that cannot be checked beforehand). Chrome shows the
// title of a disabled button. Permission changes re-render the page (App uses usePerms).
// `own` = the button's own reason to be disabled (nothing selected, nothing changed…): it wins,
// and the button keeps its own title.
function njGateProps(module, perm, what, onClick, own) {
  if (own) return { onClick, disabled: true };
  if (njViewing()) return { onClick: (e) => { if (e && e.stopPropagation) e.stopPropagation(); njAskSignIn(what); }, disabled: false, title: "Sign in to " + (what || "make changes") };
  if (njPermitted(module, perm)) return { onClick };
  return { onClick, disabled: true, title: njDeniedTitle(perm) };
}
// the same, spread AFTER a button's own onClick / disabled / title (it keeps its onClick when
// allowed): {...njGateAttrs(module, perm, what, own)}
function njGateAttrs(module, perm, what, own) {
  const g = njGateProps(module, perm, what, undefined, own);
  if (g.onClick === undefined) delete g.onClick;
  return g;
}
// Permission and module KEYS stay Title Case (stored role settings, every njGate call); people
// see them in sentence case. All-caps words (NJORD) keep their case.
function njPermLabel(k) { return String(k || "").split(" ").map((w, i) => (i === 0 || /^[A-Z0-9]{2,}$/.test(w) ? w : w.toLowerCase())).join(" "); }
function njDeniedTitle(perm) { return "Needs the " + njPermLabel(perm) + " permission"; }
// signed in and the role lacks the permission (viewing is not "denied": a click asks to sign in)
function njDenied(module, perm) { return !njViewing() && !njPermitted(module, perm); }
function WriteConfirmDialog({ title, tag, rows, onConfirm, note }) {
  const [cm, setCm] = React.useState("");
  const fmt = (v) => (v == null || v === "" ? "Off" : String(v));
  return (
    <Dialog width={560}>
      <DlgHeader icon="shield-check" name={title || "Confirm changes"} tag={tag} onClose={closeDialog} />
      <div className="dlg-body">
        <p className="wc-lead">Check each change before it is written to the plant.</p>
        <table className="wc-tbl">
          <thead><tr><th>Setting</th><th>Change</th><th>Allowed</th></tr></thead>
          <tbody>{rows.map((r, i) => (
            <tr key={i}>
              <td>{r.label}</td>
              <td className="data wc-chg"><span className="wc-old">{fmt(r.from)}</span> <Icon name="arrow-right" size={12} /> <b>{fmt(r.to)}</b>{r.unit ? " " + r.unit : ""}</td>
              <td className="data wc-rng">{r.min != null && r.max != null ? r.min + "–" + r.max + (r.unit ? " " + r.unit : "") : "—"}</td>
            </tr>
          ))}</tbody>
        </table>
        {note && <p className="wc-note"><Icon name="alert-triangle" size={14} /> {note}</p>}
        <label className="de-field wc-cm"><span className="de-field-l">Comment <span className="note-opt">(optional, saved in Maneuver history)</span></span>
          <textarea maxLength={NJ_MAX.reason} className="oos-input" rows={2} value={cm} onChange={(e) => setCm(e.target.value)} placeholder="Why the change, for the next shift" /></label>
      </div>
      <div className="dlg-foot">
        <button className="btn btn-secondary" onClick={closeDialog}>Cancel</button>
        <button className="btn btn-primary" onClick={() => { closeDialog(); onConfirm && onConfirm(cm.trim()); }}><Icon name="check" size={16} /> Apply {rows.length === 1 ? "change" : rows.length + " changes"}</button>
      </div>
    </Dialog>
  );
}

/* ── setpoint adjust dialog ── */
function SetpointDialog({ title, tag, label, value, unit, step = 1, min, max, current, onApply }) {
  const [v, setV] = React.useState(value);
  const dec = Math.max(0, (String(step).split(".")[1] || "").length);
  const delta = +(v - (current != null ? current : value)).toFixed(dec);
  return (
    <Dialog width={420}>
      <DlgHeader icon="sliders-horizontal" name={title || "Adjust setpoint"} tag={tag} onClose={closeDialog} />
      <div className="dlg-body">
        <div className="sp-label">{label}</div>
        <Stepper value={v} step={step} unit={unit} onChange={setV} min={min} max={max} />
        <div className="sp-meta">
          <div className="sp-meta-row"><span>Current</span><span className="data">{(current != null ? current : value).toFixed(dec)} {unit}</span></div>
          <div className="sp-meta-row"><span>Change</span><span className="data" style={{ color: delta === 0 ? "var(--slate-500)" : "var(--fg)" }}>{delta > 0 ? "+" : ""}{delta.toFixed(dec)} {unit}</span></div>
        </div>
        {(min != null || max != null) && <div className="sp-range">Allowed range {min != null ? min : "—"} … {max != null ? max : "—"} {unit}</div>}
      </div>
      <div className="dlg-foot">
        <button className="btn btn-secondary" onClick={closeDialog}>Cancel</button>
        <button className="btn btn-primary" onClick={() => { onApply && onApply(v); closeDialog(); }}>Apply</button>
      </div>
    </Dialog>
  );
}

/* ── confirmation dialog (start/stop, mode change) ── */
// info: nothing to confirm (no onConfirm, or info set): ONE button. A Cancel next to an OK that does the
// same thing made the user wonder what Cancel would undo.
// children: an extra field the confirmation needs (e.g. a required reason), shown under the message.
// confirmCheck: runs before onConfirm; return false to keep the dialog open (it shows its own error).
function ConfirmDialog({ title, message, detail, confirmLabel = "Confirm", tone = "primary", danger: dangerProp, icon, onConfirm, info: infoProp, children, confirmCheck }) {
  const danger = tone === "danger" || !!dangerProp;
  const info = !!infoProp || !onConfirm;
  const glyph = icon || (info ? "info" : danger ? (/^(delete|remove)/i.test(confirmLabel) || /^(delete|remove)/i.test(title || "") ? "trash-2" : "alert-triangle") : "help-circle");
  return (
    <Dialog width={420}>
      <div className={"dlg-confirm" + (danger ? " danger" : "")}>
        <span className={"dlg-confirm-icn" + (danger ? " danger" : "")}>
          <Icon name={glyph} size={24} />
        </span>
        <h2 className="dlg-confirm-title">{title}</h2>
        <p className="dlg-confirm-msg">{message}</p>
        {/* a tag (no spaces) keeps the mono tag box; a sentence reads as body text */}
        {detail && <div className={typeof detail === "string" && /\s/.test(detail.trim()) ? "dlg-confirm-note" : "dlg-confirm-detail"}>{detail}</div>}
        {children && <div className="dlg-confirm-extra">{children}</div>}
      </div>
      <div className="dlg-foot">
        {!info && <button className="btn btn-secondary" onClick={closeDialog}>Cancel</button>}
        <button className={"btn " + (danger ? "btn-danger" : "btn-primary")} onClick={() => { if (confirmCheck && confirmCheck() === false) return; onConfirm && onConfirm(); closeDialog(); }}>{info && confirmLabel === "Confirm" ? "OK" : confirmLabel}</button>
      </div>
    </Dialog>
  );
}

/* ── Help dialog (opened from the top-bar help icon) ── */
function HelpDialog() {
  const links = [
    { icon: "book-open", label: "SCADA manual", sub: "Operating the process mimics & controls", onClick: () => openManual("scada") },
    { icon: "utensils", label: "Fish feeding manual", sub: "Feed maneuvers, dosing & schedules", onClick: () => openManual("feeding") },
    { icon: "life-buoy", label: "Create ticket", sub: "Raise a support request to PST", onClick: () => openCreateTicket() },
    { icon: "compass", label: "Discover NJORD", sub: "What your package includes & further modules", onClick: () => window.openDiscover && window.openDiscover() },
    { icon: "info", label: "About NJORD", sub: "Version, licence & release notes", onClick: () => openAbout() },
  ];
  return (
    <Dialog width={460}>
      <DlgHeader icon="help-circle" name="Help" onClose={closeDialog} />
      <div className="dlg-body help-body">
        {links.map((l) => (
          <button key={l.label} className="help-link" onClick={l.onClick || closeDialog}>
            <span className="help-link-icn"><Icon name={l.icon} size={20} /></span>
            <span className="help-link-txt">
              <span className="help-link-l">{l.label}</span>
              <span className="help-link-sub">{l.sub}</span>
            </span>
            <Icon name="chevron-right" size={16} color="var(--slate-400)" />
          </button>
        ))}
      </div>
      <div className="dlg-foot dlg-foot-split">
        <span className="help-powered">Powered by <strong>Ignition</strong></span>
        <button className="btn btn-secondary" onClick={closeDialog}>Close</button>
      </div>
    </Dialog>
  );
}
function openHelp() { openDialog(<HelpDialog />); }

/* ── Create ticket dialog (support request to Pure Salmon Technology) ── */
function TktField({ label, required, hint, children }) {
  return (
    <div className="tkt-field">
      <label className="tkt-label">{label}{required && <span className="tkt-req">*</span>}</label>
      {children}
      {hint && <div className="tkt-hint">{hint}</div>}
    </div>
  );
}
function CreateTicketDialog({ preset }) {
  const nowLocal = React.useMemo(() => {
    const d = new Date();
    const p = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
  }, []);
  const [f, setF] = React.useState({
    name: "E. Sørensen", email: "e.sorensen@osland.no", subject: "", facility: "Osland",
    reqType: "Bug fix", priority: "Medium", desc: "", device: "", techspec: "", conn: "", time: nowLocal, file: "",
    ...(preset || {}),
  });
  const set = (k) => (e) => setF((p) => ({ ...p, [k]: e.target.value }));
  const req = ["name", "email", "subject", "facility", "desc", "device", "time"];
  const missing = req.filter((k) => !String(f[k]).trim());
  const emailOk = /.+@.+\..+/.test(f.email);
  const canSubmit = missing.length === 0 && emailOk;
  const submit = () => {
    if (!canSubmit) return;
    closeDialog();
    const ref = "NJ-" + Math.floor(10000 + Math.random() * 89999);
    if (window.njToast) window.njToast(`Ticket ${ref} sent to Pure Salmon Technology · confirmation to ${f.email}`);
  };
  return (
    <Dialog width={630}>
      <DlgHeader icon="life-buoy" name="Create ticket" onClose={closeDialog} />
      <div className="dlg-body tkt-body">
        <div className="tkt-intro">
          <Icon name="info" size={16} color="var(--primary)" />
          <p>Goes to the <strong>Pure Salmon Technology</strong> development team. A request can be a <strong>bug fix</strong>, a <strong>new feature</strong> or <strong>training</strong>.</p>
        </div>

        <div className="tkt-grid2">
          <TktField label="Your name" required><input maxLength={NJ_MAX.person} className="oos-input" value={f.name} onChange={set("name")} placeholder="Full name" /></TktField>
          <TktField label="Your email" required hint={f.email && !emailOk ? <span className="tkt-err">Enter a valid email address</span> : null}><input maxLength={NJ_MAX.email} className="oos-input" type="email" value={f.email} onChange={set("email")} placeholder="name@company.com" /></TktField>
        </div>

        <TktField label="Subject" required><input maxLength={NJ_MAX.title} className="oos-input" value={f.subject} onChange={set("subject")} placeholder="Short summary of the request" /></TktField>

        <div className="tkt-grid2">
          <TktField label="Request type" required>
            <div className="segmented tkt-seg" role="group" aria-label="Request type">
              {["Bug fix", "New feature", "Training", "Other"].map((o) => <button key={o} className={"seg" + (f.reqType === o ? " active" : "")} aria-pressed={f.reqType === o} onClick={() => setF((p) => ({ ...p, reqType: o }))}>{o}</button>)}
            </div>
          </TktField>
          <TktField label="Priority" required>
            <div className="segmented tkt-seg" role="group" aria-label="Priority">
              {["Low", "Medium", "High"].map((o) => <button key={o} className={"seg" + (f.priority === o ? " active" : "")} aria-pressed={f.priority === o} onClick={() => setF((p) => ({ ...p, priority: o }))}>{o}</button>)}
            </div>
          </TktField>
        </div>

        <TktField label="Facility" required hint="Example: Osland · Building 1 · DPT1"><input maxLength={NJ_MAX.title} className="oos-input" value={f.facility} onChange={set("facility")} /></TktField>

        <TktField label="Detailed description of the issue" required hint="Example: A tank overview takes up to 8 s to load. Include relevant alarm names, tags and page names.">
          <textarea maxLength={NJ_MAX.long} className="oos-input tkt-ta" rows={4} value={f.desc} onChange={set("desc")} placeholder="Describe what happened, what you expected, and how to reproduce it" />
        </TktField>

        <div className="tkt-grid2">
          <TktField label="Type of device used" required hint="Example: Client PC in control room"><input maxLength={NJ_MAX.title} className="oos-input" value={f.device} onChange={set("device")} /></TktField>
          <TktField label="Connection type" hint="Example: Wired LAN / Wi-Fi / VPN"><input maxLength={NJ_MAX.title} className="oos-input" value={f.conn} onChange={set("conn")} /></TktField>
        </div>

        <TktField label="Technical specification of the device" hint="Example: Windows 11, 2.4 GHz CPU, 16 GB RAM"><input maxLength={NJ_MAX.title} className="oos-input" value={f.techspec} onChange={set("techspec")} /></TktField>

        <div className="tkt-grid2">
          <TktField label="Time of occurrence" required><input className="oos-input" type="datetime-local" value={f.time} onChange={set("time")} /></TktField>
          <TktField label="Attachment" hint="Screenshot or log (optional)"><input className="oos-input tkt-file" type="file" onChange={(e) => setF((p) => ({ ...p, file: e.target.value }))} /></TktField>
        </div>
      </div>
      <div className="dlg-foot dlg-foot-split">
        <span className="dlg-foot-meta"><Icon name="lock" size={14} /> Sent securely to PST support</span>
        <div style={{ display: "flex", gap: 10 }}>
          <button className="btn btn-secondary" onClick={closeDialog}>Cancel</button>
          <button className="btn btn-primary" disabled={!canSubmit} onClick={submit}><Icon name="send" size={16} /> Submit ticket</button>
        </div>
      </div>
    </Dialog>
  );
}
function openCreateTicket(preset) { if (!njGate(null, null, "create a support ticket")) return; openDialog(<CreateTicketDialog preset={preset} />); }

/* ── parameter change history (opened from the edit dialog's history icon) ── */
function genParamHistory(tag, label, value, unit) {
  let h = 0; const s = (tag || "") + "|" + (label || "");
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  const ops = ["E. Sørensen", "M. Haugen", "System", "A. Birkeland"];
  const days = ["01 Jun", "31 May", "29 May", "27 May", "24 May"];
  const base = Number.isFinite(value) ? value : 0;
  const dec = Number.isInteger(base) ? 0 : Math.min(2, (String(base).split(".")[1] || "").length || 1);
  const u = unit ? " " + unit : "";
  const rows = []; let cur = base;
  for (let i = 0; i < 5; i++) {
    h = (h * 1103515245 + 12345) >>> 0;
    const stepN = (((h >>> 5) % 7) - 3) * (dec ? 0.1 : 1);
    const prev = +(cur - stepN).toFixed(dec);
    const hh = 6 + ((h >>> 9) % 16), mm = (h >>> 3) % 60;
    rows.push({ t: days[i] + ", " + String(hh).padStart(2, "0") + ":" + String(mm).padStart(2, "0"),
      from: prev.toFixed(dec) + u, to: cur.toFixed(dec) + u, op: ops[(h >>> 17) % ops.length] });
    cur = prev;
  }
  return rows;
}
function ParamChangeHistoryDialog({ tag, label, value, unit }) {
  const v = typeof value === "number" ? value : parseFloat(value);
  const rows = genParamHistory(tag, label, v, unit);
  return (
    <Dialog width={470}>
      <DlgHeader icon="history" name="Change history" tag={tag} onClose={closeDialog} />
      <div className="pe-hist-sub">{label}</div>
      <div className="dlg-body pe-hist-body">
        <table className="pe-hist-tbl">
          <thead><tr><th>Time</th><th>Change</th><th>Operator</th></tr></thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i}>
                <td><span className="data">{r.t}</span></td>
                <td><span className="mvr-arrow"><span className="mvr-chip">{r.from}</span><Icon name="arrow-right" size={12} color="var(--slate-400)" /><span className="mvr-chip strong">{r.to}</span></span></td>
                <td>{r.op === "System"
                  ? <span className="evt returned"><Icon name="cpu" size={12} color="var(--slate-400)" /> System</span>
                  : <span className="small td-strong">{r.op}</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="dlg-foot dlg-foot-split">
        <button className="btn btn-ghost btn-sm" onClick={() => { closeAllDialogs(); window.__njNavigate && window.__njNavigate("maneuver"); }}><Icon name="history" size={14} /> Full maneuver history</button>
        <button className="btn btn-secondary" onClick={closeDialog}>Close</button>
      </div>
    </Dialog>
  );
}

/* ── parameter edit dialog (editable dock fields) — numeric or enum ── */
// Every applied change goes into the Maneuver history log (MVR_LOG, screens/maneuver.jsx) with
// the operator's comment, newest first, stamped with the facility clock and the session user.
function njLogManeuver(e) {
  if (typeof MVR_LOG === "undefined") return;
  const t = njFmtDateTime(window.njClockNow ? njClockNow() : Date.now(), true);
  MVR_LOG.unshift({ t, area: e.area || "", tag: e.tag || "", sig: e.sig || "", from: e.from, to: e.to, op: window.njSessionUser ? njSessionUser() : "", cm: e.cm || "" });
}
// the permission a parameter write needs: alarm limits have their own, every other value is Change Parameters
function njParamPerm(group) { return group === "alarm limit" ? "Change Alarm Limits" : "Change Parameters"; }
// spread on an "Edit value" button after its own title: disabled with "Needs the X permission"
// when the role may not write it, "Sign in to …" while viewing (the same rule as every other write)
function njParamGateAttrs(group, label) { return njGateAttrs("NJORD", njParamPerm(group), "change " + (label || "this value")); }
function ParamEditDialog({ tag, label, value, unit = "", min, max, step, options, group, area, onApply }) {
  const numeric = !options;
  const dstep = step || (numeric && Number.isInteger(value) ? 1 : 0.1);
  const dec = Math.max(0, (String(dstep).split(".")[1] || "").length);
  const fmt = (n) => (typeof n === "number" ? n.toFixed(dec) : n);
  const [raw, setRaw] = React.useState(numeric ? String(value) : value);
  const [comment, setComment] = React.useState("");
  const num = parseFloat(raw);
  const clamp = (x) => Math.max(min != null ? min : -Infinity, Math.min(max != null ? max : Infinity, x));
  const bump = (d) => setRaw(String(+clamp((isNaN(num) ? value : num) + d).toFixed(dec)));
  const inRange = numeric ? (!isNaN(num) && (min == null || num >= min) && (max == null || num <= max)) : true;
  const changed = numeric ? (!isNaN(num) && num !== value) : (raw !== value);
  const canConfirm = changed && inRange;
  const invalidMsg = numeric && raw !== "" && !inRange
    ? (isNaN(num) ? "Enter a valid number." : (min != null && num < min) ? `Below minimum: must be ≥ ${fmt(min)}${unit ? " " + unit : ""}.` : `Above maximum, must be ≤ ${fmt(max)}${unit ? " " + unit : ""}.`)
    : null;
  const delta = numeric && !isNaN(num) ? +(num - value).toFixed(dec) : 0;
  const u = unit ? " " + unit : "";
  const longOpts = !numeric && (options.length > 3 || options.some((o) => String(o).length > 10));
  const optRef = React.useRef(null);
  const moveOpt = (e) => {
    if (["ArrowDown", "ArrowUp", "ArrowRight", "ArrowLeft"].indexOf(e.key) < 0) return;
    e.preventDefault();
    const idx = Math.max(0, options.indexOf(raw));
    const dir = e.key === "ArrowDown" || e.key === "ArrowRight" ? 1 : -1;
    const ni = (idx + dir + options.length) % options.length;
    setRaw(options[ni]);
    const btns = optRef.current && optRef.current.querySelectorAll(".pe-opt");
    if (btns && btns[ni]) btns[ni].focus();
  };
  const openHist = () => openDialog(<ParamChangeHistoryDialog tag={tag} label={label} value={value} unit={unit} />);
  const confirm = () => {
    if (!canConfirm) return;
    const out = numeric ? +(+num).toFixed(dec) : raw;
    onApply && onApply(out, comment.trim());
    njLogManeuver({ area: area || group, tag, sig: label, from: fmt(value) + u, to: (numeric ? fmt(out) : out) + u, cm: comment.trim() });
    closeDialog();
    if (window.njToast) window.njToast(label + " set to " + (numeric ? fmt(out) : out) + u, "Maneuver history", () => window.__njNavigate && window.__njNavigate("maneuver"));
  };
  return (
    <Dialog width={444}>
      <DlgHeader icon="sliders-horizontal" name={label} tag={tag} onClose={closeDialog} />
      <div className="dlg-body pe-body">
        {group && <div className="pe-group">{group}</div>}
        <div className="pe-row">
          <span className="pe-lbl">Current value</span>
          <span className="pe-cur data">{fmt(value)}{unit && <span className="u"> {unit}</span>}</span>
        </div>
        {longOpts ? (
          <div className="pe-row pe-row-stack">
            <div className="pe-stack-head">
              <span className="pe-lbl">New value</span>
              <button className="pe-hist" title="View change history" onClick={openHist}><Icon name="history" size={16} /></button>
            </div>
            <div className="pe-optlist" ref={optRef} role="radiogroup" aria-label={label} onKeyDown={moveOpt}>
              {options.map((o) => (
                <button key={o} type="button" role="radio" aria-checked={o === raw} tabIndex={o === raw ? 0 : -1}
                  className={"pe-opt" + (o === raw ? " sel" : "")} onClick={() => setRaw(o)}>
                  <span className="pe-opt-mark" aria-hidden="true">{o === raw ? <Icon name="check" size={14} /> : null}</span>
                  <span className="pe-opt-lbl">{o}</span>
                </button>
              ))}
            </div>
          </div>
        ) : (
        <div className="pe-row">
          <span className="pe-lbl">New value</span>
          <div className="pe-field">
            <button className="pe-hist" title="View change history" onClick={openHist}><Icon name="history" size={16} /></button>
            {numeric ? (
              <div className="pe-input-wrap">
                <button className="pe-step" onClick={() => bump(-dstep)} aria-label="Decrease"><Icon name="minus" size={16} /></button>
                <input className="pe-input data" inputMode="decimal" value={raw} aria-label={"New value" + (unit ? " in " + unit : "")}
                  onFocus={(e) => e.target.select()} onChange={(e) => setRaw(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter" && canConfirm) { e.preventDefault(); confirm(); } }} />
                {unit && <span className="pe-unit">{unit}</span>}
                <button className="pe-step" onClick={() => bump(dstep)} aria-label="Increase"><Icon name="plus" size={16} /></button>
              </div>
            ) : (
              <div className="segmented pe-opts" role="group" aria-label={label}>
                {options.map((o) => <button key={o} className={"seg" + (o === raw ? " active" : "")} aria-pressed={o === raw} onClick={() => setRaw(o)}>{o}</button>)}
              </div>
            )}
          </div>
        </div>
        )}
        <div className="pe-meta">
          {numeric && (
            <React.Fragment>
              <div className="pe-meta-row"><span>Change</span><span className="data" style={{ color: delta === 0 ? "var(--slate-500)" : "var(--fg)" }}>{!isNaN(num) ? (delta > 0 ? "+" : "") + fmt(delta) + u : "—"}</span></div>
              <div className="pe-meta-row"><span>Max</span><span className="data">{max != null ? fmt(max) + u : "—"}</span></div>
              <div className="pe-meta-row"><span>Min</span><span className="data">{min != null ? fmt(min) + u : "—"}</span></div>
            </React.Fragment>
          )}
        </div>
        {invalidMsg && <div className="pe-warn"><Icon name="alert-triangle" size={14} /> <span>{invalidMsg}</span></div>}
        <div className="pe-comment">
          <label className="pe-comment-lbl" htmlFor="pe-comment">Comment</label>
          <input maxLength={NJ_MAX.reason} className="oos-input" id="pe-comment" placeholder="Add a note for the audit trail (optional)" value={comment} onChange={(e) => setComment(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && canConfirm) { e.preventDefault(); confirm(); } }} />
        </div>
      </div>
      <div className="dlg-foot">
        <button className="btn btn-secondary" onClick={closeDialog}>Cancel</button>
        <button className="btn btn-primary" disabled={!canConfirm} onClick={confirm}><Icon name="check" size={16} /> Apply</button>
      </div>
    </Dialog>
  );
}
// every write through the parameter editor is permission-checked here, whatever screen calls it:
// alarm limits need Change Alarm Limits, everything else Change Parameters
function njEditParam(spec) {
  const perm = njParamPerm(spec.group);
  if (!njCanDo(perm)) {
    if (njAskSignIn("change " + (spec.label || "this value"))) return;
    openDialog(<ConfirmDialog title="Not permitted" icon="lock" message={"Changing " + (spec.label || "this value") + " needs the " + njPermLabel(perm) + " permission."} detail="Ask a supervisor, or see Settings · Roles." confirmLabel="OK" />);
    return;
  }
  openDialog(<ParamEditDialog {...spec} />);
}

/* ── Profile & account ── */
function ProfileDialog() {
  const [f, setF] = React.useState(() => {
    let saved = {}; try { saved = JSON.parse(localStorage.getItem("nj_profile_v1")) || {}; } catch (e) {}
    return { email: saved.email || "e.sorensen@puresalmontech.com", phone: saved.phone || "47 918 24 550", cur: "", nw: "", conf: "" };
  });
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));
  const emailOk = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.email.trim());
  const wantsPw = f.cur || f.nw || f.conf;
  const pwOk = !wantsPw || (f.cur && f.nw.length >= 8 && f.nw === f.conf);
  const valid = emailOk && pwOk;
  const save = () => {
    try { localStorage.setItem("nj_profile_v1", JSON.stringify({ email: f.email.trim(), phone: f.phone.trim() })); } catch (e) {}
    closeDialog();
    if (window.njToast) window.njToast(wantsPw ? "Profile updated · password changed" : "Profile updated");
  };
  return (
    <Dialog width={540}>
      <DlgHeader icon="user" name="Profile & account" onClose={closeDialog} />
      <div className="dlg-body de-form">
        <div className="prof-id">
          <span className="prof-avatar" aria-hidden="true">{njSessionUser().split(/[\s.]+/).filter(Boolean).map((w) => w[0]).join("").slice(0, 2).toUpperCase()}</span>
          <div>
            <div className="prof-name">{njSessionUser()}</div>
            <div className="prof-sub">{njSessionRoleLabel()} · username <span className="tag">{(window.njLoginFind && (njLoginFind(njSessionUser()) || {}).u) || "esorensen"}</span></div>
          </div>
        </div>
        <div className="prof-sec">Contact</div>
        <div className="de-form-2col">
          <label className="de-field"><span className="de-field-l">Email</span><input maxLength={NJ_MAX.email} className="de-input" type="email" value={f.email} onChange={set("email")} /></label>
          <label className="de-field"><span className="de-field-l">Phone</span><input maxLength={NJ_MAX.phone} className="de-input" value={f.phone} onChange={set("phone")} /></label>
        </div>
        {!emailOk && <div className="de-field-hint" style={{ color: "var(--warning-text)" }}>Enter a valid email address.</div>}
        <div className="prof-sec">Change password <span className="prof-sec-opt">optional</span></div>
        <label className="de-field"><span className="de-field-l">Current password</span><input maxLength={NJ_MAX.pass} className="de-input" type="password" value={f.cur} onChange={set("cur")} placeholder="••••••••" /></label>
        <div className="de-form-2col">
          <label className="de-field"><span className="de-field-l">New password</span><input maxLength={NJ_MAX.pass} className="de-input" type="password" value={f.nw} onChange={set("nw")} placeholder="At least 8 characters" /></label>
          <label className="de-field"><span className="de-field-l">Confirm new</span><input maxLength={NJ_MAX.pass} className="de-input" type="password" value={f.conf} onChange={set("conf")} placeholder="Repeat new password" /></label>
        </div>
        {wantsPw && !pwOk && <div className="de-field-hint" style={{ color: "var(--warning-text)" }}>{!f.cur ? "Enter your current password." : f.nw.length < 8 ? "New password must be at least 8 characters." : "New passwords don't match."}</div>}
      </div>
      <div className="dlg-foot">
        <button className="btn btn-secondary" onClick={closeDialog}>Cancel</button>
        <button className="btn btn-primary" disabled={!valid} onClick={save}><Icon name="check" size={16} /> Save</button>
      </div>
    </Dialog>
  );
}
function openProfile() { openDialog(<ProfileDialog />); }

/* ── Preferences (theme · density · default screen · units) ── */
const PREF_SCREENS = [["start", "Dashboard"], ["navigation", "Site plan"], ["alarms", "Alarms"], ["feeding", "Fish feeding"], ["analytics", "Analytics"]];
function PrefSeg({ label, options, value, onChange }) {
  return (
    <div className="pref-row">
      <span className="pref-lbl">{label}</span>
      <div className="segmented pref-seg" role="group" aria-label={label}>
        {options.map(([v, l]) => <button key={v} className={"seg" + (v === value ? " active" : "")} aria-pressed={v === value} onClick={() => onChange(v)}>{l}</button>)}
      </div>
    </div>
  );
}
function PreferencesDialog() {
  const theme = (window.useTheme ? window.useTheme() : (window.themeStore && window.themeStore.v)) || "light";
  const compact = window.useDensity ? window.useDensity() : false;
  const tsize = window.useTextSize ? window.useTextSize() : "normal";
  const [scr, setScr] = React.useState(() => { try { return localStorage.getItem("nj_default_screen") || "start"; } catch (e) { return "start"; } });
  const [temp, setTemp] = React.useState(() => { try { return localStorage.getItem("nj_units_temp") || "C"; } catch (e) { return "C"; } });
  const [wt, setWt] = React.useState(() => { try { return localStorage.getItem("nj_units_weight") || "kg"; } catch (e) { return "kg"; } });
  const [lang, setLang] = React.useState(() => { try { return localStorage.getItem("nj_lang") || "en"; } catch (e) { return "en"; } });
  const [lbl, setLbl] = React.useState(() => { try { return localStorage.getItem("nj_equip_label") || "both"; } catch (e) { return "both"; } });
  const setLangV = (v) => { setLang(v); try { localStorage.setItem("nj_lang", v); } catch (e) {} };
  const setLblV = (v) => { setLbl(v); try { localStorage.setItem("nj_equip_label", v); } catch (e) {} };
  const setDefScreen = (v) => { setScr(v); try { localStorage.setItem("nj_default_screen", v); } catch (e) {} };
  const setTempU = (v) => { setTemp(v); try { localStorage.setItem("nj_units_temp", v); } catch (e) {} };
  const setWtU = (v) => { setWt(v); try { localStorage.setItem("nj_units_weight", v); } catch (e) {} };
  return (
    <Dialog nodirty width={600}>
      <DlgHeader icon="sliders-horizontal" name="Preferences" onClose={closeDialog} />
      <div className="dlg-body">
        <div className="pref-note"><Icon name="info" size={14} color="var(--slate-400)" /> <span>Applies to you on this device only. Language and default screen take effect at next sign-in, everything else at once.</span></div>
        <PrefSeg label="Theme" options={[["light", "Light"], ["dark", "Dark"], ["legacy", "Legacy"]]} value={theme} onChange={(v) => window.njSetTheme && window.njSetTheme(v)} />
        <PrefSeg label="Table density" options={[["comfortable", "Comfortable"], ["compact", "Compact"]]} value={compact ? "compact" : "comfortable"} onChange={(v) => window.densityStore && window.densityStore.set(v === "compact")} />
        <PrefSeg label="Text size" options={[["normal", "Normal"], ["large", "Large"], ["xlarge", "Extra large"]]} value={tsize} onChange={(v) => window.textSizeStore && window.textSizeStore.set(v)} />
        <div className="pref-row">
          <label className="pref-lbl" htmlFor="pref-lang">Interface language</label>
          <select id="pref-lang" className="de-input pref-select" value={lang} onChange={(e) => setLangV(e.target.value)}><option value="en">English</option><option value="nb">Norsk bokmål</option></select>
        </div>
        <div className="pref-row">
          <label className="pref-lbl" htmlFor="pref-lbls">Equipment labels</label>
          <select id="pref-lbls" className="de-input pref-select" value={lbl} onChange={(e) => setLblV(e.target.value)}><option value="both">Tag / description</option><option value="tag">Tag only</option><option value="desc">Description only</option></select>
        </div>
        {window.pipeColorStore && <PrefSeg label="Process pipes" options={[["mono", "One colour"], ["color", "Colour by fluid"]]} value={window.usePipeColor() ? "color" : "mono"} onChange={(v) => window.pipeColorStore.set(v === "color")} />}
        {window.quickTrendStore && <PrefSeg label="Quick trending" options={[["on", "On"], ["off", "Off"]]} value={window.useQuickTrend() ? "on" : "off"} onChange={(v) => window.quickTrendStore.set(v === "on")} />}
        <div className="pref-row">
          <label className="pref-lbl" htmlFor="pref-scr">Default screen</label>
          <select id="pref-scr" className="de-input pref-select" value={scr} onChange={(e) => setDefScreen(e.target.value)}>{PREF_SCREENS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
        </div>
        <div className="pref-divider" />
        <PrefSeg label="Temperature" options={[["C", "°C"], ["F", "°F"]]} value={temp} onChange={setTempU} />
        <PrefSeg label="Weight" options={[["kg", "kg"], ["lb", "lb"]]} value={wt} onChange={setWtU} />
      </div>
      <div className="dlg-foot">
        <button className="btn btn-secondary" onClick={closeDialog}>Done</button>
      </div>
    </Dialog>
  );
}
function openPreferences() { openDialog(<PreferencesDialog />); }

Object.assign(window, { njViewing, njAskSignIn, njGate, njGateProps, njPermitted, njNotPermitted });
Object.assign(window, { njPermLabel, njDeniedTitle, NjRange, requestCloseDialog, njDialogDirty, njLeaveGuard, njUsePageGuard, njLeavePage, njCanDo, WriteConfirmDialog,
  dlgStore, openDialog, closeDialog, closeAllDialogs, DialogHost,
  Dialog, DlgHeader, TrendChart, genTrend, Stepper, SetpointDialog, ConfirmDialog, HelpDialog, openHelp,
  CreateTicketDialog, openCreateTicket,
  ParamEditDialog, ParamChangeHistoryDialog, njEditParam, njLogManeuver, njParamPerm, njParamGateAttrs,
  ProfileDialog, openProfile, PreferencesDialog, openPreferences, NjNumIn,
});
