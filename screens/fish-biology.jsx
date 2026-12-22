// fish-biology.jsx — Fish Biology / Fish Welfare (Fish Biology sidebar item)
// Structure: Overview · Mortality (summary → report / new registration) · Welfare (see fish-welfare.jsx).
// NOTE: welfare bands / derived "welfare score" verdicts were removed — the platform records
// 0–3 indicator scores per fish and nothing else. Do not reintroduce them.

function BioTabs({ active, onChange }) {
  const tabs = ["Overview", "Mortality", "Welfare"];
  return <NjTabs variant="page" label="Fish Biology sections" items={tabs} value={active} onChange={onChange} />;
}

// ───────────────────────── shared data ─────────────────────────
// ───────────────────────── mortality ─────────────────────────
// ONE model behind every mortality figure on this screen (report chart and KPIs, the cause card,
// the summary and Overview totals): the session register (dfSaved, below) plus a synthesised
// background that stands for the registrations the prototype has no rows for. The background is a
// pure function of tank and day, so the same tank and day always give the same number whatever
// the scope or period asked for, and it stops before TODAY: today holds only real registrations,
// so a tank's point for today equals the Fish Tank dock's "Dead fish · today". A registration
// made, edited or deleted in the session moves every total at once.
const MR_DAY_MS = 864e5;
const MR_MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const mrFmt = (ms) => { const d = new Date(ms); return d.getDate() + " " + MR_MON[d.getMonth()]; };
const mrDay0 = (ms) => { const d = new Date(ms); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); };
// calendar arithmetic, not ms arithmetic: a day across a DST change is 23 or 25 hours
const mrAddDays = (ms, k) => { const d = new Date(ms); return new Date(d.getFullYear(), d.getMonth(), d.getDate() + k).getTime(); };
const mrKey = (ms) => { const d = new Date(ms); return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate(); };
const mrToday = () => mrDay0(window.njClockNow ? njClockNow() : Date.now());
const mrDaysIn = (from, to) => Math.round((to - from) / MR_DAY_MS) + 1;
const mrSum = (a) => a.reduce((x, v) => x + v, 0);
// "19 Feb – 4 Mar 2026"; both years when the range crosses New Year ("13 Nov 2025 – 7 Jan 2026")
function mrRange(a, b) { const ya = new Date(a).getFullYear(), yb = new Date(b).getFullYear(); return mrFmt(a) + (ya !== yb ? " " + ya : "") + " – " + mrFmt(b) + " " + yb; }
function mrRnd(a, b) { const x = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return x - Math.floor(x); }
// one tank's background dead fish on one day (tank index in the register order)
function mrSynthDay(ti, dayMs) {
  const dn = Math.round(dayMs / MR_DAY_MS);
  const base = 15 + ((ti * 37) % 29);                       // 15–43 a day: some tanks run worse
  let v = base * (0.8 + 0.25 * Math.sin(dn / 9 + ti)) * (0.6 + 0.8 * mrRnd(ti + 1, dn));
  if (mrRnd(dn, ti + 7) > 0.97) v *= 3.5;                    // the odd bad day (grading, handling)
  return Math.round(v);
}
// how the background splits by cause (top-level causes of DF_CAUSE_TREE, so it adds up with the
// register's own lines)
const MR_SYN_CAUSES = [["Unknown", 0.42], ["Mechanical damage", 0.19], ["Handling / grading", 0.14], ["Runt / poor growth", 0.1], ["Gill health", 0.07], ["Wound / ulcer", 0.04], ["Infectious", 0.03], ["Deformity", 0.01]];
// "dd/mm hh:mm" (the register's time) → ms; the year is the clock's, or last year's for a date ahead of it
function dfTsMs(t) {
  const m = /^(\d{2})\/(\d{2}) (\d{2}):(\d{2})/.exec(t || "");
  if (!m) return NaN;
  const now = window.njClockNow ? njClockNow() : Date.now(), y = new Date(now).getFullYear();
  const at = (yy) => new Date(yy, +m[2] - 1, +m[1], +m[3], +m[4]).getTime();
  return at(y) > now + MR_DAY_MS ? at(y - 1) : at(y);
}
// live registrations per tank and day
function mrRegsByDay(list) {
  const m = new Map();
  list.forEach((r) => { if (r.deleted) return; const k = r.deptId + "|" + r.n + "|" + mrKey(dfTsMs(r.t)); m.set(k, (m.get(k) || 0) + dfSum(r.lines)); });
  return m;
}
function mrTankDays(tk, from, days, byDay, today) {
  const ti = DF_TANKS.indexOf(tk);
  return Array.from({ length: days }, (_, i) => { const d = mrAddDays(from, i); return (d < today ? mrSynthDay(ti, d) : 0) + (byDay.get(tk.deptId + "|" + tk.n + "|" + mrKey(d)) || 0); });
}
// dead fish by cause for a set of tanks and days, biggest first
function mrCauses(tanks, from, to, list) {
  const today = mrToday(), by = new Map(), add = (c, n) => by.set(c, (by.get(c) || 0) + n);
  let syn = 0;
  tanks.forEach((t) => { const ti = DF_TANKS.indexOf(t); for (let d = from; d <= to && d < today; d = mrAddDays(d, 1)) syn += mrSynthDay(ti, d); });
  MR_SYN_CAUSES.forEach(([c, w]) => add(c, Math.round(syn * w)));
  list.forEach((r) => {
    if (r.deleted || !tanks.some((t) => t.deptId === r.deptId && t.n === r.n)) return;
    const d = mrDay0(dfTsMs(r.t)); if (d < from || d > to) return;
    r.lines.forEach((l) => add(l.cause, l.n));
  });
  const items = [...by].map(([cause, n]) => ({ cause, n })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n);
  return { total: mrSum(items.map((x) => x.n)), items };
}

// Cause of death donut: the four biggest causes and the rest as "Other"
const MR_CAUSE_COLORS = ["var(--primary)", "#7DD3FC", "var(--warning)", "#8B5CF6"];
function mrCauseSlices(c) {
  const top = c.items.slice(0, 4).map((x, i) => ({ label: x.cause, n: x.n, color: MR_CAUSE_COLORS[i] }));
  const rest = mrSum(c.items.slice(4).map((x) => x.n));
  if (rest > 0) top.push({ label: "Other", n: rest, color: "var(--slate-300)" });
  return top.map((s) => ({ ...s, value: c.total ? (s.n / c.total) * 100 : 0 }));
}
const mrK = (n) => (n >= 1000 ? (n / 1000).toFixed(1) + "k" : String(n));
function CauseDonut({ slices, total }) {
  const size = 176, sw = 26, r = (size - sw) / 2 - 1, cx = size / 2, c = 2 * Math.PI * r;
  let acc = 0;
  return (
    <div className="donut" style={{ width: size, height: size }}>
      <svg viewBox={`0 0 ${size} ${size}`} style={{ width: size, height: size }}>
        {total === 0 && <circle cx={cx} cy={cx} r={r} fill="none" stroke="var(--slate-200)" strokeWidth={sw} />}
        {slices.map((s, i) => {
          const len = (s.value / 100) * c;
          const el = <circle key={i} cx={cx} cy={cx} r={r} fill="none" stroke={s.color} strokeWidth={sw} strokeDasharray={`${len} ${c - len}`} strokeDashoffset={-acc} />;
          acc += len; return el;
        })}
      </svg>
      <div className="donut-center"><span className="lbl">Dead</span><span className="val" style={{ fontSize: 24 }}>{mrK(total)}</span></div>
    </div>
  );
}
// Without `causes` the card shows the whole facility over the last 30 days (summary, Overview);
// the report passes its own scope and period. The head says which, so the two never read as one.
function CauseCard({ action, causes, sub }) {
  const list = useDfSaved();
  const today = mrToday();
  const c = causes || mrCauses(DF_TANKS, mrAddDays(today, -29), today, list);
  const slices = mrCauseSlices(c);
  return (
    <div className="card">
      <div className="card-head">
        <div className="card-head-l mr-head-l"><Icon name="chart-pie" size={16} color="var(--slate-600)" />
          <span className="mr-head-txt"><span className="card-title">Cause of death</span><span className="mr-head-sub">{sub || "Whole facility · last 30 days"}</span></span>
        </div>
        {action}
      </div>
      <div className="card-body">
        <div className="donut-wrap">
          <CauseDonut slices={slices} total={c.total} />
          <div className="donut-legend">
            {slices.length === 0 && <span className="caption">No mortality registered</span>}
            {slices.map((s) => (
              <div className="legend-row" key={s.label} title={s.n.toLocaleString("nb-NO") + " fish"}>
                <span className="legend-dot" style={{ background: s.color }} />
                <span className="legend-name">{s.label}</span>
                <span className="legend-pct">{s.value.toFixed(1)} %</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

// A registration is ONE tank + ONE batch at one time, holding one or more cause lines. Operators
// asked for this shape: a tank rarely dies of a single cause, and re-picking the tank and re-typing
// the batch for every cause was the slowest part of the old one-line-per-cause form.
// The seed history lives in lib/mortality-causes.jsx (DF_HISTORY, by department + tank number) so
// the batch list (dfBatchList) is the same on mobile; here each record gets the desktop's tank label.
const dfLoc = (deptId, n) => { const t = njDeptTanks(deptId).find((x) => x.n === n); return t ? t.bld + " · " + t.dept.split(" · ")[0] + " · Tank " + n : "Tank " + n; };
const DEADFISH = DF_HISTORY.map((d) => ({ ...d, loc: dfLoc(d.deptId, d.n) }));
const dfSum = (lines) => lines.reduce((a, l) => a + (l.n || 0), 0);
// Same cause + subcause on two lines is one fact said twice: fold it into one line (counts added,
// notes kept) rather than writing two register rows the cause report would double-list.
function dfMergeLines(lines) {
  const out = [];
  lines.forEach((l) => {
    const hit = out.find((o) => o.cause === l.cause && o.sub === l.sub);
    if (hit) { hit.n += l.n; if (l.comment) hit.comment = hit.comment ? hit.comment + "; " + l.comment : l.comment; }
    else out.push({ cause: l.cause, sub: l.sub || "", n: l.n, comment: l.comment || "" });
  });
  return out;
}
// registrations of this session, newest first (seeded with the demo history), shared by the
// Mortality summary and the Fish Tank dock's dialog so a save shows up in the list at once.
// A deleted registration stays in the list with `deleted` set: it is gone from every total and
// from the Recent list, but its history (who, when, why) is still there in the change log.
let dfSeq = 0;
const dfSaved = { list: DEADFISH.map((d) => ({ ...d, id: "df" + ++dfSeq })), subs: new Set() };
function useDfSaved() {
  const [, tick] = React.useReducer((x) => x + 1, 0);
  React.useEffect(() => { dfSaved.subs.add(tick); return () => { dfSaved.subs.delete(tick); }; }, []);
  return dfSaved.list;
}
const dfNowMs = () => (window.njClockNow ? njClockNow() : Date.now());
const dfMe = () => (window.njSessionUser ? njSessionUser() : "");
const dfEmit = () => dfSaved.subs.forEach((f) => f());
// put a registration back as it was (the toast's Undo of an edit or delete). History included: an
// Undo within the toast's seconds means the correction never happened, so it leaves no entry.
function dfPut(rec) { dfSaved.list = dfSaved.list.map((r) => (r.id === rec.id ? rec : r)); dfEmit(); }
const dfLive = (list) => list.filter((r) => !r.deleted);
// write lines to a registration: into an existing one (id given: "add another cause") or a new one
function dfSave({ id, t, loc, batch, lines }) {
  const tk = DF_TANKS.find((x) => x.label === loc) || {}; // deptId + n: what the batch pickers read
  let rec = id && dfSaved.list.find((r) => r.id === id);
  if (rec) {
    const merged = dfMergeLines(rec.lines.concat(lines));
    // adding a cause later changes a registration too: it goes in the history like an edit
    rec = { ...rec, lines: merged, history: (rec.history || []).concat({ kind: "add", by: dfMe(), at: dfNowMs(), reason: "", changes: dfDiff(rec, { ...rec, lines: merged }) }) };
    dfSaved.list = dfSaved.list.map((r) => (r.id === id ? rec : r));
  } else {
    rec = { id: "df" + ++dfSeq, t, at: dfNowMs(), loc, deptId: tk.deptId, n: tk.n, batch, by: dfMe(), lines: dfMergeLines(lines), fresh: true };
    dfSaved.list = [rec].concat(dfSaved.list);
  }
  dfEmit();
  return rec;
}

// ---- correcting a registration: edit and delete, with a reason, kept in its history ----
// What changed between a registration and its edited version, as rows for the history:
// { what, from, to }. Counts and notes per cause line, plus tank, batch and the total.
const dfLineKey = (l) => l.cause + "|" + (l.sub || "");
function dfDiff(a, b) {
  const out = [];
  if (a.loc !== b.loc) out.push({ what: "Tank", from: a.loc, to: b.loc });
  if (a.batch !== b.batch) out.push({ what: "Batch", from: a.batch, to: b.batch });
  if (b.t && a.t !== b.t) out.push({ what: "Registered at", from: a.t, to: b.t });
  const bl = dfMergeLines(b.lines);
  a.lines.forEach((l) => {
    const m = bl.find((x) => dfLineKey(x) === dfLineKey(l));
    if (!m) { out.push({ what: dfCauseLabel(l), from: l.n, to: "removed" }); return; }
    if (m.n !== l.n) out.push({ what: dfCauseLabel(l), from: l.n, to: m.n });
    if ((m.comment || "") !== (l.comment || "")) out.push({ what: "Note · " + (l.sub || l.cause), from: l.comment || "none", to: m.comment || "none" });
  });
  bl.forEach((m) => { if (!a.lines.some((l) => dfLineKey(l) === dfLineKey(m))) out.push({ what: dfCauseLabel(m), from: "new", to: m.n }); });
  const ta = dfSum(a.lines), tb = dfSum(bl);
  if (out.length && ta !== tb) out.push({ what: "Total", from: ta, to: tb, total: true });
  return out;
}
const dfFmtV = (v) => (typeof v === "number" ? v.toLocaleString("nb-NO") : v);
function dfUpdate(id, next, reason) {
  const old = dfSaved.list.find((r) => r.id === id);
  if (!old) return null;
  const tk = DF_TANKS.find((x) => x.label === next.loc) || {};
  const rec = { ...old, t: next.t || old.t, loc: next.loc, deptId: tk.deptId, n: tk.n, batch: next.batch, lines: dfMergeLines(next.lines),
    history: (old.history || []).concat({ kind: "edit", by: dfMe(), at: dfNowMs(), reason, changes: dfDiff(old, next) }) };
  dfPut(rec);
  return { rec, old };
}
function dfRemove(id, reason) {
  const old = dfSaved.list.find((r) => r.id === id);
  if (!old) return null;
  const ev = { kind: "delete", by: dfMe(), at: dfNowMs(), reason, changes: [{ what: "Total", from: dfSum(old.lines), to: 0, total: true }] };
  dfPut({ ...old, deleted: { by: ev.by, at: ev.at, reason }, history: (old.history || []).concat(ev) });
  return { old };
}

// Who may correct a registration:
// · the Register Mortality permission is needed at all (Fish Biology module);
// · "Correct Mortality Registrations" (Settings · Roles; Supervisor by default) corrects any
//   registration, at any age;
// · anyone else may correct their OWN registrations for 24 hours after entering them, the window
//   in which "I typed the wrong tank" is still a typo and not a changed record.
// The age counts from when it was entered, not from its "Registered at" time, which can be backdated.
const DF_EDIT_WINDOW_MS = 24 * 3600e3;
function dfCanChange(rec) {
  if (window.njViewing && njViewing()) return { ok: false, why: "Sign in to change registrations." };
  if (window.njCan && !njCan("Fish Biology", "Register Mortality")) return { ok: false, why: "Needs the Register Mortality permission (Settings · Roles)." };
  if (window.njCan ? njCan("Fish Biology", "Correct Mortality Registrations") : (window.njSessionRoles ? njSessionRoles() : []).includes("Supervisor")) return { ok: true };
  if (rec.by && rec.by !== dfMe()) return { ok: false, why: "Registered by " + rec.by + ". Changing another person's registration needs the Correct Mortality Registrations permission." };
  if (dfNowMs() - (rec.at || dfTsMs(rec.t)) > DF_EDIT_WINDOW_MS) return { ok: false, why: "Your own registrations can be changed for 24 hours. After that, ask someone with the Correct Mortality Registrations permission." };
  return { ok: true };
}
const dfNoop = () => null;
function dfNotPermitted(why) {
  openDialog(<ConfirmDialog title="Not permitted" icon="lock" message={why} detail="Roles with Correct Mortality Registrations (Supervisor by default) can correct any registration. See Settings · Roles." confirmLabel="OK" />);
}
const dfFmtAt = (ms) => (window.njFmtTs ? njFmtTs(ms) : new Date(ms).toLocaleString());

// The reason box both dialogs end with: required, a short sentence for the audit trail
function DfReason({ value, onChange, bad, id, label = "Reason for the change" }) {
  return (
    <div className="form-row dfed-reason">
      <label htmlFor={id}>{label} <span className="req">required</span></label>
      <textarea id={id} maxLength={NJ_MAX.reason} rows={2} className={"form-input" + (bad ? " dfx-bad" : "")} aria-invalid={bad || undefined}
        placeholder="e.g. Wrong tank picked · counted twice" value={value} onChange={(e) => onChange(e.target.value)} />
      {bad && <div className="dfl-warn"><Icon name="alert-triangle" size={12} /> <span>Say why, for the history</span></div>}
    </div>
  );
}
function DfChangeList({ changes, empty }) {
  if (!changes.length) return <div className="dfed-none caption">{empty}</div>;
  return (
    <ul className="dfed-chg">
      {changes.map((c, i) => (
        <li key={i} className={c.total ? "tot" : undefined}>
          <span className="dfed-what">{c.what}</span>
          <span className="dfed-ft"><span className="dfed-from">{dfFmtV(c.from)}</span> <Icon name="arrow-right" size={12} /> <b>{dfFmtV(c.to)}</b></span>
        </li>
      ))}
    </ul>
  );
}

// Edit: the registration form again, filled in with the registration (tank, batch, cause lines
// with counts and notes) and its "Registered at" time. Save changes it IN PLACE: same registration,
// one more entry in its history. Validation is the registration form's own (waits for Save).
function DfEditDialog({ rec }) {
  const f = useDeadfishEntries({ loc: rec.loc, batch: rec.batch, lines: rec.lines });
  const e = f.entries[0];
  const [reason, setReason] = React.useState("");
  const [tried, setTried] = React.useState(false);
  // the time is correctable too (a count entered at the end of the shift for the morning round),
  // but never into the future
  const nowMs = dfNowMs();
  const [at, setAt] = React.useState(() => njIsoLocal(dfTsMs(rec.t), true));
  const atMs = new Date(at).getTime();
  const future = !isNaN(atMs) && atMs > nowMs;
  const next = { t: isNaN(atMs) ? rec.t : dfShortTs(atMs), loc: e.loc, batch: e.batch.trim(), lines: e.lines.filter((l) => l.cause && dfN(l) > 0).map((l) => ({ cause: l.cause, sub: l.sub || "", n: dfN(l), comment: (l.comment || "").trim() })) };
  const changes = dfDiff(rec, next);
  const noReason = !reason.trim();
  const locs = DF_TANKS.map((t) => ({ ...t, inScope: true }));
  const save = () => {
    setTried(true);
    if (future || !f.check() || !changes.length) return;
    if (noReason) { setTimeout(() => { const t = document.getElementById("dfed-why"); t && t.focus(); }, 30); return; }
    const g = f.payload()[0];
    const res = dfUpdate(rec.id, { t: next.t, loc: g.loc, batch: g.batch, lines: g.lines }, reason.trim());
    njDialogDirty(false); closeDialog();
    const a = dfSum(rec.lines), b = dfSum(res.rec.lines), k = changes.filter((c) => !c.total).length;
    njToast(`Registration corrected · ${dfTankName(res.rec.loc)} · ${k} change${k === 1 ? "" : "s"}${a !== b ? " · " + a.toLocaleString("nb-NO") + " → " + b.toLocaleString("nb-NO") + " fish" : ""}.`,
      "Undo", () => { dfPut(res.old); njToast("Correction undone · " + dfTankName(rec.loc) + " is back as it was."); });
  };
  return (
    <Dialog width={860}>
      <DlgHeader icon="pencil" name="Edit mortality registration" tag={dfTankName(rec.loc)} onClose={closeDialog} />
      <div className="dlg-body dfx-dlg-body">
        <div className="dfed-head">
          <p className="caption">Registered {rec.t}{rec.by ? " by " + rec.by : ""}. Saving corrects this registration; your name, the time, the reason and what changed are kept in its history.</p>
          <label className="dfx-time">
            <span className="dfx-time-l">Registered at</span>
            <input type="datetime-local" className="form-input dfx-time-in data" value={at} max={njIsoLocal(nowMs, true)} onChange={(ev) => setAt(ev.target.value)} aria-invalid={future || undefined} />
            {future && <span className="dfx-time-err">Cannot be in the future</span>}
          </label>
        </div>
        <div className="card dfx-card">
          <DfEntry e={e} idx={0} api={f.api} locOptions={locs} sameAs={-1} iss={f.issues && f.issues[e.key]} />
        </div>
        <div className="dfed-bottom">
          <div className="dfed-changes">
            <span className="dfed-l">What changes</span>
            <DfChangeList changes={changes} empty={tried ? "Nothing is changed yet: edit the time, tank, batch or a cause line first" : "No changes yet"} />
          </div>
          <DfReason id="dfed-why" value={reason} onChange={setReason} bad={tried && noReason} />
        </div>
      </div>
      <div className="dlg-foot dlg-foot-split">
        <span className="dfx-summary" role="status" aria-live="polite">
          <span className="dfx-tot-wrap"><span className="dfx-tot data">{f.total.toLocaleString("nb-NO")}</span><span className="dfx-tot-l">fish · was {dfSum(rec.lines).toLocaleString("nb-NO")}</span></span>
          {f.problems > 0 && <span className="dfx-foot-warn"><Icon name="alert-triangle" size={14} /> <span>Complete the marked fields</span></span>}
        </span>
        <span style={{ display: "flex", gap: 10 }}>
          <button className="btn btn-secondary" onClick={closeDialog}>Cancel</button>
          <button className="btn btn-primary" onClick={save}><Icon name="check" size={16} /> Save changes</button>
        </span>
      </div>
    </Dialog>
  );
}

// Delete: confirm with a reason. The fish come off every total; the registration's history stays.
function DfDeleteDialog({ rec }) {
  const [reason, setReason] = React.useState("");
  const [tried, setTried] = React.useState(false);
  const n = dfSum(rec.lines);
  const go = () => {
    setTried(true);
    if (!reason.trim()) { const t = document.getElementById("dfdel-why"); t && t.focus(); return; }
    const res = dfRemove(rec.id, reason.trim());
    njDialogDirty(false); closeDialog();
    njToast(`Registration deleted · ${dfTankName(rec.loc)} · ${n.toLocaleString("nb-NO")} fish taken off the totals.`, "Undo", () => { dfPut(res.old); njToast("Registration restored · " + dfTankName(rec.loc) + "."); });
  };
  return (
    <Dialog width={520}>
      <DlgHeader icon="trash-2" name="Delete mortality registration" tag={dfTankName(rec.loc)} onClose={closeDialog} />
      <div className="dlg-body">
        <div className="dfdel-rec">
          <div className="dfdel-top"><span>{rec.loc}</span><span className="data">{rec.t}</span></div>
          <div className="caption">Batch <span className="data">{rec.batch}</span>{rec.by ? " · registered by " + rec.by : ""}</div>
          <ul className="dfdel-lines">
            {rec.lines.map((l) => <li key={dfLineKey(l)}><span>{dfCauseLabel(l)}</span><span className="data">{l.n.toLocaleString("nb-NO")}</span></li>)}
            <li className="tot"><span>Total</span><span className="data">{n.toLocaleString("nb-NO")}</span></li>
          </ul>
        </div>
        <p className="dfdel-msg">The {n.toLocaleString("nb-NO")} fish come off every total: the tank's Dead fish counter, the mortality report and the cause of death. The registration and its history stay in the change log.</p>
        <DfReason id="dfdel-why" label="Reason for deleting" value={reason} onChange={setReason} bad={tried && !reason.trim()} />
      </div>
      <div className="dlg-foot">
        <button className="btn btn-secondary" onClick={closeDialog}>Cancel</button>
        <button className="btn btn-danger" onClick={go}><Icon name="trash-2" size={16} /> Delete registration</button>
      </div>
    </Dialog>
  );
}

// History of one registration (from its "Edited" marker), or of all of them (the card's change
// log, which is also where a deleted registration can still be found). Newest first.
const DF_EV = { edit: { icon: "pencil", t: "Corrected" }, delete: { icon: "trash-2", t: "Deleted" }, add: { icon: "plus", t: "Cause added" } };
function DfHistoryDialog({ id }) {
  const list = useDfSaved();
  const recs = id ? list.filter((r) => r.id === id) : list.filter((r) => (r.history || []).length);
  const evs = recs.flatMap((r) => (r.history || []).map((h) => ({ ...h, r }))).sort((a, b) => b.at - a.at);
  const one = id ? recs[0] : null;
  return (
    <Dialog width={600}>
      <DlgHeader icon="history" name={one ? "Registration history" : "Mortality change log"} tag={one ? dfTankName(one.loc) : undefined} onClose={closeDialog} />
      <div className="dlg-body dfh">
        {one && (
          <div className="dfh-rec">
            <span>{one.loc} · batch <span className="data">{one.batch}</span></span>
            <span className="caption">Registered {one.t}{one.by ? " by " + one.by : ""} · now <span className="data">{dfSum(one.lines).toLocaleString("nb-NO")}</span> fish{one.deleted ? " · deleted" : ""}</span>
          </div>
        )}
        {!one && <p className="caption" style={{ margin: "0 0 4px" }}>Every correction and deletion of a mortality registration, with who made it, when and why.</p>}
        {evs.length === 0 ? <NjEmpty size="compact" icon="history" title="No changes recorded" /> : (
          <ol className="dfh-list">
            {evs.map((h, i) => (
              <li key={i} className={"dfh-ev " + h.kind}>
                <span className="dfh-ic"><Icon name={DF_EV[h.kind].icon} size={14} /></span>
                <div className="dfh-body">
                  <div className="dfh-top"><b>{DF_EV[h.kind].t}</b>{!one && <span className="dfh-which"> · {h.r.loc} · {h.r.t}</span>}</div>
                  <div className="dfh-meta"><span>{h.by}</span> · <span className="data">{dfFmtAt(h.at)}</span></div>
                  {h.reason && <div className="dfh-why">“{h.reason}”</div>}
                  {h.changes && h.changes.length > 0 && <DfChangeList changes={h.changes} empty="" />}
                </div>
              </li>
            ))}
          </ol>
        )}
      </div>
      <div className="dlg-foot"><button className="btn btn-secondary" onClick={closeDialog}>Close</button></div>
    </Dialog>
  );
}
function dfOpenEdit(rec) { if (njAskSignIn("change a mortality registration")) return; const c = dfCanChange(rec); if (!c.ok) return dfNotPermitted(c.why); openDialog(<DfEditDialog rec={rec} />); }
function dfOpenDelete(rec) { if (njAskSignIn("delete a mortality registration")) return; const c = dfCanChange(rec); if (!c.ok) return dfNotPermitted(c.why); openDialog(<DfDeleteDialog rec={rec} />); }
function dfOpenHistory(id) { openDialog(<DfHistoryDialog id={id} />); }

function dfShortTs(ms) { const d = new Date(ms), p = (n) => String(n).padStart(2, "0"); return p(d.getDate()) + "/" + p(d.getMonth() + 1) + " " + p(d.getHours()) + ":" + p(d.getMinutes()); }
// One tank's registrations (newest first) and today's total, for the Fish Tank dock: its
// "Dead fish · today" is DERIVED from the register, so a registration made anywhere (the dock's
// dialog, the full form) shows up there at once, and a deleted one drops out of it.
// `list` is useDfSaved()'s list.
function dfTankMortality(list, tank) {
  const tk = DF_TANKS.find((t) => t.id === tank.tag) || DF_TANKS.find((t) => t.n === tank.n);
  const recs = tk ? dfLive(list).filter((r) => r.deptId === tk.deptId && r.n === tk.n) : [];
  const day = dfShortTs(window.njClockNow ? njClockNow() : Date.now()).split(" ")[0];
  const today = recs.filter((r) => r.t.split(" ")[0] === day).reduce((a, r) => a + dfSum(r.lines), 0);
  return { recs, today };
}

function RegistrationsCard({ action, limit = 8 }) {
  const list = useDfSaved();
  (window.usePerms || dfNoop)(); // a change of session role (Settings · Roles) re-checks who may edit
  const rows = dfLive(list).slice(0, limit);
  const logN = list.reduce((a, r) => a + (r.history || []).length, 0);
  return (
    <div className="card">
      <div className="card-head">
        <div className="card-head-l"><Icon name="list" size={16} color="var(--slate-600)" /><span className="card-title">Recent registrations</span></div>
        <span className="dfr-head-r">
          {logN > 0 && <button className="linkbtn" onClick={() => dfOpenHistory(null)} title="Every correction and deletion, with who, when and why"><Icon name="history" size={14} /> Change log <span className="dfr-logn data">{logN}</span></button>}
          {action}
        </span>
      </div>
      {/* scrolls sideways rather than spilling past the card at large text sizes */}
      <div className="dfr-scroll">
      <table className="tbl dfr-tbl">
        <thead><tr><th>Time</th><th>Tank · batch · causes</th><th className="num" style={{ textAlign: "right" }}>Fish</th><th><span className="sr-only">Actions</span></th></tr></thead>
        <tbody>
          {rows.map((d) => {
            const all = d.lines.map((l) => dfCauseLabel(l) + " " + l.n.toLocaleString("nb-NO")).join("\n");
            const can = dfCanChange(d);
            const edited = (d.history || []).length > 0;
            const lockT = (what) => (can.ok ? what : what + " · " + can.why);
            // signed in and not allowed: disabled, the reason on hover (a viewer's click asks to sign in)
            const off = !can.ok && !njViewing();
            return (
              <tr key={d.id} className={d.fresh ? "dfr-fresh" : undefined}>
                <td><span className="data td-strong">{d.t}</span></td>
                {/* causes sit under the tank and batch, not in a column of their own: the card is half the
                    page wide and a fifth column pushed Fish and the actions out of it */}
                <td title={all}>
                  <span className="dfr-loc">{d.loc}</span><span className="dfr-batch data">{d.batch}</span>
                  <span className="dfr-cause">{d.lines[0].sub || d.lines[0].cause}{d.lines.length > 1 && <span className="dfr-more"> +{d.lines.length - 1} more</span>}</span>
                  {edited && <button className="dfr-edited" onClick={() => dfOpenHistory(d.id)} title="Show what changed, who changed it and why" aria-label={`Edited · show the history of ${d.loc}, registered ${d.t}`}><Icon name="history" size={12} /> Edited</button>}
                </td>
                <td className="num" style={{ textAlign: "right" }}><span className="data td-strong">{dfSum(d.lines).toLocaleString("nb-NO")}</span></td>
                <td className="dfr-act">
                  {/* no permission looks the same everywhere: disabled, the reason as its tooltip */}
                  <button className={"dfr-ic" + (can.ok ? "" : " locked")} disabled={off} title={lockT("Edit registration")}
                    aria-label={`Edit registration ${d.loc}, ${d.t}` + (can.ok ? "" : ". " + can.why)} onClick={() => dfOpenEdit(d)}><Icon name={can.ok ? "pencil" : "lock"} size={16} /></button>
                  <button className={"dfr-ic dfr-del" + (can.ok ? "" : " locked")} disabled={off} title={lockT("Delete registration")}
                    aria-label={`Delete registration ${d.loc}, ${d.t}` + (can.ok ? "" : ". " + can.why)} onClick={() => dfOpenDelete(d)}><Icon name="trash-2" size={16} /></button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      </div>
    </div>
  );
}

// ---- the report: WHICH tanks, WHICH days, and what it is compared with ----
// Operators could not tell what "Days · 14 | Weeks · 8" and "By area | All areas" were showing:
// the tanks were implicit (two hard-coded areas) and the days were "the last 14" of a fixed date.
// Now the scope and the period are picked explicitly in a toolbar (the Reports screen's pattern:
// Area + Tank selects, a date range), and the chart's title says both in words.
// · Tanks: Area (whole facility / a building / a department) and Tank (all tanks in the area, or one).
// · Period: a date range ending at most today, with quick picks for the usual windows.
// · Show per day / per week: what one point on the chart is. A weekly range is stretched back to
//   whole weeks so no point is a part-week that looks like a drop.
// · Lines: "Total" or one line per building / department / tank, one level below the scope
//   ("By area" never said which areas). Hidden for a single tank.
// The previous period of the same length is drawn dashed, and every figure says if it went up or down.
const MR_LINE_COLORS = ["var(--primary)", "#8B5CF6", "#FBA100", "#00C483", "#F472B6", "#14B8A6"];
const MR_PRESETS = [{ k: "14d", label: "14 days", short: "14 d", days: 14, step: 1 }, { k: "30d", label: "30 days", short: "30 d", days: 30, step: 1 }, { k: "8w", label: "8 weeks", short: "8 wk", days: 56, step: 7 }];
const MR_MAX_DAILY = 92;                                    // more daily points than that is a smear
const MR_HIST_DAYS = 365;
// area: "" (facility) · "b:<building name>" · "d:<department id>"; tank: "" or a tank tag
function mrScopeTanks(sc) {
  return DF_TANKS.filter((t) => (sc.tank ? t.id === sc.tank
    : !sc.area || (sc.area.startsWith("b:") ? t.bld === sc.area.slice(2) : t.deptId === sc.area.slice(2))));
}
function mrDeptOf(id) { const x = njTankDepts().find((y) => y.d.id === id); return x ? { bld: x.b.name, name: x.d.name, sub: x.d.sub } : { bld: "", name: id, sub: "" }; }
// the scope in plain words, long (chart title, report subtitle) and short (a single line's legend)
function mrScopeWords(sc, tanks) {
  if (sc.tank) { const t = tanks[0]; return t ? { long: t.label, short: "Tank " + t.n } : { long: "", short: "" }; }
  const n = tanks.length + " tank" + (tanks.length === 1 ? "" : "s");
  if (!sc.area) return { long: "Whole facility · all " + n, short: "Whole facility" };
  if (sc.area.startsWith("b:")) return { long: sc.area.slice(2) + " · all " + n, short: sc.area.slice(2) };
  const d = mrDeptOf(sc.area.slice(2));
  return { long: d.bld + " · " + d.name + " " + d.sub + " · all " + n, short: d.bld.replace("Building ", "B") + " · " + d.name };
}
const mrSplitWord = (sc) => (!sc.area ? "building" : sc.area.startsWith("b:") ? "department" : "tank");
function mrGroups(sc, tanks, split, words) {
  if (sc.tank || !split) return [{ name: words.short, tanks }];
  const key = (t) => (!sc.area ? t.bld : sc.area.startsWith("b:") ? t.dept : "Tank " + t.n);
  const gs = [];
  tanks.forEach((t) => { let g = gs.find((x) => x.name === key(t)); if (!g) gs.push(g = { name: key(t), tanks: [] }); g.tanks.push(t); });
  return gs.length ? gs : [{ name: words.short, tanks }];
}
function mrBuild(sc, range, step, split, list) {
  const today = mrToday(), tanks = mrScopeTanks(sc), words = mrScopeWords(sc, tanks);
  const to = range.to;
  let from = range.from, days = mrDaysIn(from, to);
  if (step === 7) { const w = Math.max(1, Math.ceil(days / 7)); days = w * 7; from = mrAddDays(to, -(days - 1)); }
  const prevFrom = mrAddDays(from, -days), prevTo = mrAddDays(from, -1);
  const byDay = mrRegsByDay(list);
  const cur = new Map(), prev = new Map();
  tanks.forEach((t) => { cur.set(t.id, mrTankDays(t, from, days, byDay, today)); prev.set(t.id, mrTankDays(t, prevFrom, days, byDay, today)); });
  const n = days / step;
  const add = (m, ts) => Array.from({ length: days }, (_, i) => mrSum(ts.map((t) => m.get(t.id)[i])));
  const bucket = (arr) => Array.from({ length: n }, (_, i) => mrSum(arr.slice(i * step, (i + 1) * step)));
  const groups = mrGroups(sc, tanks, split, words);
  return {
    from, to, days, step, n, tanks, words, prevFrom, prevTo, today,
    unitLbl: step === 7 ? n + " week" + (n === 1 ? "" : "s") : days + " day" + (days === 1 ? "" : "s"),
    labels: Array.from({ length: n }, (_, i) => { const d = mrAddDays(from, i * step); return step === 1 && d === today ? "Today" : mrFmt(d); }),
    range: mrRange(from, to), prevRange: mrRange(prevFrom, prevTo),
    series: groups.map((g, gi) => ({ name: g.name, color: groups.length === 1 ? "var(--primary)" : MR_LINE_COLORS[gi % MR_LINE_COLORS.length], cur: bucket(add(cur, g.tanks)), prev: bucket(add(prev, g.tanks)) })),
    peakOf: (i) => mrAddDays(from, i * step),
    includesToday: to >= today,
  };
}
// change against the previous period: the arrow carries the direction; colour is for alarms
function mrDelta(cur, prev) {
  if (!prev) return { pct: null, txt: "no previous data", dir: "flat" };
  const pct = (cur - prev) / prev * 100, r = Math.round(pct);
  if (r === 0) return { pct, txt: "same as previous", dir: "flat" };
  return { pct, txt: (r > 0 ? "▲ " : "▼ ") + Math.abs(r) + " %", dir: "flat" };
}
function MrChange({ cur, prev, vs }) {
  const d = mrDelta(cur, prev);
  return <span className="mr-chg same" title={"Previous: " + prev.toLocaleString("nb-NO") + (vs ? " · " + vs : "")}>{d.txt}</span>;
}

function MortalityTimeline({ per, showPrev }) {
  const W = 720, H = 210;
  const all = per.series.flatMap((s) => s.cur.concat(showPrev ? s.prev : []));
  const top = Math.max(1, ...all), step = Math.max(1, Math.pow(10, Math.floor(Math.log10(top))) / 2);
  const max = Math.ceil(top * 1.08 / step) * step;
  const ticks = [1, 0.75, 0.5, 0.25, 0].map((f) => Math.round(max * f));
  const xs = (i) => (per.n > 1 ? (i / (per.n - 1)) * W : W / 2);
  const ys = (v) => H - (v / max) * H;
  const path = (arr) => arr.map((v, i) => `${i === 0 ? "M" : "L"}${xs(i).toFixed(1)},${ys(v).toFixed(1)}`).join(" ");
  // fewer date labels on a phone-width window, so they never run into each other
  const mobile = window.useMobile ? useMobile() : false;
  const every = Math.max(1, Math.ceil(per.n / (mobile ? 4 : 10)));
  return (
    <div className="lc mr-tl">
      <div className="lc-plot">
        {ticks.map((t, i) => <div className="lc-grid" key={i} style={{ bottom: (t / max) * 100 + "%" }}><span className="gl">{t.toLocaleString("nb-NO")}</span></div>)}
        <svg className="lc-svg" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={"Dead fish per " + (per.step === 7 ? "week" : "day") + ", " + per.words.long + ", " + per.range}>
          {showPrev && per.series.map((s) => <path key={"p" + s.name} d={path(s.prev)} fill="none" stroke={s.color} strokeWidth="1.5" strokeDasharray="4 4" opacity=".55" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />)}
          {per.series.map((s) => <path key={s.name} d={path(s.cur)} fill="none" stroke={s.color} strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />)}
          {per.n === 1 && per.series.map((s) => <circle key={"c" + s.name} cx={xs(0)} cy={ys(s.cur[0])} r="3" fill={s.color} />)}
        </svg>
      </div>
      <div className="lc-x">{per.labels.map((d, i) => <span key={i}>{i % every === 0 || i === per.n - 1 ? d : ""}</span>)}</div>
      <div className="chart-legend mr-legend" style={{ marginTop: 10 }}>
        {per.series.map((s) => (
          <span className="ci" key={s.name}><span className="legend-dot" style={{ background: s.color }} /> {s.name}
            <span className="data mr-leg-n">{mrSum(s.cur).toLocaleString("nb-NO")}</span>
            <MrChange cur={mrSum(s.cur)} prev={mrSum(s.prev)} vs={"previous " + per.unitLbl} /></span>
        ))}
        {showPrev && <span className="ci mr-leg-prev"><span className="mr-dash" /> Previous {per.unitLbl} ({per.prevRange})</span>}
      </div>
    </div>
  );
}
function MortalityReport({ onBack }) {
  const list = useDfSaved();
  const today = mrToday();
  const [sc, setSc] = React.useState({ area: "", tank: "" });
  const [range, setRange] = React.useState(() => ({ from: mrAddDays(today, -13), to: today }));
  const [step, setStep] = React.useState(1);
  const [split, setSplit] = React.useState(true);
  const [showPrev, setShowPrev] = React.useState(true);
  const days = mrDaysIn(range.from, range.to);
  // the date inputs: whole days, never after today, at most a year back
  const pickRange = (a, b) => {
    const lo = mrAddDays(today, -(MR_HIST_DAYS - 1));
    const to = Math.min(today, Math.max(lo, mrDay0(b))), from = Math.min(to, Math.max(lo, mrDay0(a)));
    setRange({ from, to });
    if (mrDaysIn(from, to) > MR_MAX_DAILY) setStep(7);
  };
  const preset = (p) => { setRange({ from: mrAddDays(today, -(p.days - 1)), to: today }); setStep(p.step); };
  const per = mrBuild(sc, range, step, split, list);
  const causes = mrCauses(per.tanks, per.from, per.to, list);
  const tot = mrSum(per.series.map((s) => mrSum(s.cur))), ptot = mrSum(per.series.map((s) => mrSum(s.prev)));
  const dT = mrDelta(tot, ptot);
  const sumBy = (k) => per.series[0][k].map((_, i) => per.series.reduce((a, s) => a + s[k][i], 0));
  const curTot = sumBy("cur"), prevTot = sumBy("prev");
  const pk = Math.max(...curTot), pi = curTot.indexOf(pk), ppk = Math.max(...prevTot);
  const peakSeries = per.series.reduce((m, s) => (s.cur[pi] > m.cur[pi] ? s : m), per.series[0]);
  const vs = " vs previous " + per.unitLbl;
  const top = causes.items[0];
  const perWord = step === 7 ? "week" : "day";
  // Area + Tank: the Reports screen's two selects. Tank lists the tanks of the chosen area.
  const areaOpts = []; njTankDepts().forEach((x) => { if (!(FACILITY_TANKS[x.d.id] || []).length) return; let b = areaOpts.find((o) => o.b === x.b.name); if (!b) areaOpts.push(b = { b: x.b.name, depts: [] }); b.depts.push(x.d); });
  const areaTanks = mrScopeTanks({ area: sc.area, tank: "" });
  const tankGroups = []; areaTanks.forEach((t) => { let g = tankGroups.find((x) => x.id === t.deptId); if (!g) tankGroups.push(g = { id: t.deptId, name: t.bld + " · " + t.dept, list: [] }); g.list.push(t); });
  const onPreset = MR_PRESETS.find((p) => range.to === today && days === p.days && step === p.step);
  return (
    <React.Fragment>
      <button className="bio-back" onClick={onBack}><Icon name="arrow-left" size={16} /> Back to Mortality</button>
      <div className="bio-actionbar">
        <div className="bio-actionbar-l">
          <span className="ttl">Mortality report</span>
          <span className="sub">{per.words.long} · {per.range}{showPrev ? " · compared with " + per.prevRange : ""}</span>
        </div>
        <div className="bio-actions">
          <ExportMenu name={"mortality report " + per.words.short + " " + per.range} data={() => ({
            cols: [step === 7 ? "Week from" : "Date"].concat(per.series.map((x) => x.name), per.series.map((x) => x.name + " · previous period")),
            rows: per.labels.map((d, i) => [step === 7 ? "w/c " + d : d].concat(per.series.map((x) => x.cur[i]), per.series.map((x) => x.prev[i]))) })} />
        </div>
      </div>
      <div className="card mr-bar">
        <div className="rep-toolbar">
          <div className="rep-field">
            <span className="rep-lbl" id="mr-area-l">Area</span>
            <select className="nj-select mr-area" aria-labelledby="mr-area-l" value={sc.area} onChange={(e) => setSc({ area: e.target.value, tank: "" })}>
              <option value="">Whole facility</option>
              {areaOpts.map((o) => (
                <optgroup key={o.b} label={o.b}>
                  <option value={"b:" + o.b}>{o.b} · all departments</option>
                  {o.depts.map((d) => <option key={d.id} value={"d:" + d.id}>{o.b} · {d.name} · {d.sub}</option>)}
                </optgroup>
              ))}
            </select>
          </div>
          <div className="rep-field">
            <span className="rep-lbl" id="mr-tank-l">Tank</span>
            <select className="nj-select mr-tank" aria-labelledby="mr-tank-l" value={sc.tank} onChange={(e) => setSc((s) => ({ ...s, tank: e.target.value }))}>
              <option value="">All {areaTanks.length} tanks</option>
              {tankGroups.length === 1
                ? tankGroups[0].list.map((t) => <option key={t.id} value={t.id}>Tank {t.n}</option>)
                : tankGroups.map((g) => <optgroup key={g.id} label={g.name}>{g.list.map((t) => <option key={t.id} value={t.id}>Tank {t.n} · {t.dept}</option>)}</optgroup>)}
            </select>
          </div>
          <div className="rep-sep" />
          <div className="rep-field">
            <span className="rep-lbl">Period</span>
            <span className="mr-period">
              <NjRange time={false} label="Report period" from={range.from} to={range.to} onChange={pickRange} />
              <span className="segmented" role="group" aria-label="Quick period, ending today">
                {MR_PRESETS.map((p) => <button key={p.k} className={"seg" + (onPreset === p ? " active" : "")} aria-pressed={onPreset === p} onClick={() => preset(p)} title={"The last " + p.label + ", up to today, per " + (p.step === 7 ? "week" : "day")}>{p.short}</button>)}
              </span>
            </span>
          </div>
        </div>
      </div>
      <div className="kpi-row" style={{ marginBottom: 16 }}>
        <KpiCard label={"Total dead · " + per.unitLbl} value={tot.toLocaleString("nb-NO")} delta={dT.txt + vs} deltaDir={dT.dir} icon="fish" />
        <KpiCard label="Avg daily" value={Math.round(tot / per.days).toLocaleString("nb-NO")} delta={mrDelta(tot / per.days, ptot / per.days).txt + " · was " + Math.round(ptot / per.days).toLocaleString("nb-NO")} deltaDir={dT.dir} icon="trending-down" />
        <KpiCard label={step === 7 ? "Peak week" : "Peak day"} value={pk.toLocaleString("nb-NO")} delta={(step === 7 ? "w/c " : "") + mrFmt(per.peakOf(pi)) + (per.series.length > 1 ? " · " + peakSeries.name : "") + " · previous peak " + ppk.toLocaleString("nb-NO")} deltaDir="flat" icon="calendar" />
        <KpiCard label="Dominant cause" value={top ? (top.n / causes.total * 100).toFixed(1) : "—"} unit={top ? "%" : undefined} delta={top ? top.cause : "no mortality in this period"} deltaDir="flat" icon="chart-pie" />
      </div>
      <div className="bio-grid2">
        <div className="card">
          <div className="card-head">
            <div className="card-head-l mr-head-l"><Icon name="activity" size={16} color="var(--slate-600)" />
              <span className="mr-head-txt">
                <span className="card-title">Dead fish per {perWord}</span>
                <span className="mr-head-sub">{per.words.long} · {per.range} ({per.days} days){per.includesToday ? " · today so far" : ""}</span>
              </span>
            </div>
          </div>
          {/* how the chart draws the data (the toolbar above says WHICH data: it also drives the KPIs and causes) */}
          <div className="mr-opts">
            <span className="segmented" role="group" aria-label="Each point on the chart is">
              <button className={"seg" + (step === 1 ? " active" : "")} aria-pressed={step === 1} disabled={days > MR_MAX_DAILY} title={days > MR_MAX_DAILY ? "Too many days to show one by one · shorten the period" : "Each point is one day"} onClick={() => setStep(1)}>Per day</button>
              <button className={"seg" + (step === 7 ? " active" : "")} aria-pressed={step === 7} title="Each point is one week" onClick={() => setStep(7)}>Per week</button>
            </span>
            {!sc.tank && (
              <span className="segmented" role="group" aria-label="Lines on the chart">
                <button className={"seg" + (!split ? " active" : "")} aria-pressed={!split} title="One line: every tank in the scope added together" onClick={() => setSplit(false)}>Total</button>
                <button className={"seg" + (split ? " active" : "")} aria-pressed={split} title={"One line per " + mrSplitWord(sc)} onClick={() => setSplit(true)}>By {mrSplitWord(sc)}</button>
              </span>
            )}
            <label className="mr-prev-t"><input type="checkbox" checked={showPrev} onChange={(e) => setShowPrev(e.target.checked)} /> Compare with previous {per.unitLbl}</label>
          </div>
          <div className="card-body"><MortalityTimeline per={per} showPrev={showPrev} /></div>
        </div>
        <CauseCard causes={causes} sub={per.words.short + " · " + per.range} />
      </div>
    </React.Fragment>
  );
}

// ---- multi-location deadfish registration (register several tanks in one pass) ----
// Locations come from the shared tank register (lib/facility.jsx): a hand-written list drifted
// into claiming DPT2 owned Tank 3, so the same tank number named a different department here
// than in the welfare register. **Never re-type a tank list.**
const DF_TANKS = njAllTanks().map((t) => ({ id: t.tag, label: dfLoc(t.deptId, t.n), deptId: t.deptId, n: t.n, bld: t.bld, dept: t.dept.split(" · ")[0] }));
// Cause of death is a two-level register (cause → subcause): several countries report at the
// subcause level, so the list grows past what a <select> can serve. Hence a searchable picker
// — typing filters causes AND subcauses; a cause can still be logged on its own.
// DF_CAUSE_TREE + dfCauseLabel now live in lib/mortality-causes.jsx (shared with mobile).

// ---- location scope: Building / Department filter chips at the top of the registration ----
// A location is picked from a plain select on each line; the chips above narrow what that select
// offers. (A dropdown that opened into a building/department/tank panel was tried and dropped: a
// select should select, and filtering belongs where every line can see it.)
function DfScopeBar({ scope, setScope, options }) {
  const blds = [...new Set(options.map((t) => t.bld))];
  const depts = []; options.filter((t) => !scope.bld || t.bld === scope.bld).forEach((t) => { if (!depts.some((d) => d.id === t.deptId)) depts.push({ id: t.deptId, name: t.dept, bld: t.bld }); });
  const n = options.filter((t) => (!scope.bld || t.bld === scope.bld) && (!scope.dept || t.deptId === scope.dept)).length;
  const Chip = ({ on, onClick, children }) => <button type="button" role="radio" aria-checked={on} className={"nj-fchip" + (on ? " on" : "")} onClick={onClick}>{children}</button>;
  return (
    <div className="dfx-scope">
      <div className="dfx-scope-g" role="radiogroup" aria-label="Building">
        <span className="dfx-scope-l">Building</span>
        <Chip on={!scope.bld} onClick={() => setScope({ bld: "", dept: "" })}>All</Chip>
        {blds.map((b) => <Chip key={b} on={scope.bld === b} onClick={() => setScope({ bld: b, dept: "" })}>{b}</Chip>)}
      </div>
      <div className="dfx-scope-g" role="radiogroup" aria-label="Department">
        <span className="dfx-scope-l">Department</span>
        <Chip on={!scope.dept} onClick={() => setScope((s) => ({ ...s, dept: "" }))}>All</Chip>
        {depts.map((d) => <Chip key={d.id} on={scope.dept === d.id} onClick={() => setScope((s) => ({ ...s, dept: d.id }))}>{d.name}{!scope.bld && <span className="nj-fchip-sub">{d.bld.replace("Building ", "B")}</span>}</Chip>)}
      </div>
      <span className="dfx-scope-n caption">{n} tank{n === 1 ? "" : "s"} in the location list</span>
    </div>
  );
}

// ---- recently used causes, per user; a short "most used" set until there are any ----
const DF_RECENT_LS = "nj_df_cause_recent_v1";
const DF_MOST_USED = [{ cause: "Unknown", sub: "" }, { cause: "Mechanical damage", sub: "Handling injury" }, { cause: "Runt / poor growth", sub: "Non-feeder" }, { cause: "Handling / grading", sub: "Grading" }];
function dfRecentLoad() { try { const v = JSON.parse(localStorage.getItem(njUserKey(DF_RECENT_LS))); return Array.isArray(v) ? v : []; } catch (e) { return []; } }
function dfRecentPush(c) {
  const list = [c].concat(dfRecentLoad().filter((x) => !(x.cause === c.cause && x.sub === c.sub))).slice(0, 5);
  try { localStorage.setItem(njUserKey(DF_RECENT_LS), JSON.stringify(list)); } catch (e) {}
}

function DfCausePicker({ row, line, onPick, invalid }) {
  const [open, setOpen] = React.useState(false);
  const [q, setQ] = React.useState("");
  const [pos, setPos] = React.useState(null);
  const ref = React.useRef(null);
  const btnRef = React.useRef(null);
  // the row lives in a clipped, horizontally scrolling table — a fixed-position popover keeps
  // the list whole instead of being cut off by .dfx-card's overflow.
  const place = () => {
    const r = btnRef.current && btnRef.current.getBoundingClientRect();
    if (!r) return;
    const w = Math.max(300, r.width);
    const M = 12; // viewport margin
    const below = window.innerHeight - r.bottom - M, above = r.top - M;
    const drop = below >= 240 || below >= above; // prefer below unless clearly more room above
    // Clamp to the viewport: an un-clamped flip put the list at top:-119 in a short window,
    // making the first causes unreachable. The list height follows the space that exists.
    const avail = Math.max(180, (drop ? below : above) - 56);
    setPos({ left: Math.max(M, Math.min(r.left, window.innerWidth - w - M)), width: w, maxList: Math.min(264, avail),
      top: drop ? Math.min(r.bottom + 4, window.innerHeight - M - 120) : null,
      bottom: drop ? null : Math.min(window.innerHeight - r.top + 4, window.innerHeight - M - 120) });
  };
  const openNow = () => { place(); setOpen(true); };
  const close = (refocus) => { setOpen(false); setQ(""); if (refocus && btnRef.current) btnRef.current.focus(); };
  React.useEffect(() => {
    if (!open) return;
    const away = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    // capture + stopPropagation: Esc must dismiss the picker only — it was bubbling to the
    // dialog and closing the whole registration modal, losing every row the operator typed.
    const esc = (e) => { if (e.key === "Escape") { e.stopPropagation(); close(true); } };
    document.addEventListener("mousedown", away); document.addEventListener("keydown", esc, true);
    window.addEventListener("resize", place); window.addEventListener("scroll", place, true);
    return () => {
      document.removeEventListener("mousedown", away); document.removeEventListener("keydown", esc, true);
      window.removeEventListener("resize", place); window.removeEventListener("scroll", place, true);
    };
  }, [open]);
  const ql = q.trim().toLowerCase();
  const groups = DF_CAUSE_TREE.map((g) => {
    const hit = g.cause.toLowerCase().includes(ql);
    const subs = (g.subs || []).filter((s) => !ql || hit || s.toLowerCase().includes(ql));
    return (!ql || hit || subs.length) ? { cause: g.cause, subs } : null;
  }).filter(Boolean);
  const pick = (cause, sub) => { dfRecentPush({ cause, sub: sub || "" }); onPick({ cause, sub: sub || "" }); close(true); };
  const label = dfCauseLabel(row);
  const recent = dfRecentLoad();
  // your recent picks first, topped up with the most-used set so the shortcut list is never thin
  const quick = recent.concat(DF_MOST_USED.filter((m) => !recent.some((r) => r.cause === m.cause && r.sub === m.sub)))
    .filter((c) => DF_CAUSE_TREE.some((g) => g.cause === c.cause && (!c.sub || (g.subs || []).includes(c.sub)))).slice(0, Math.max(4, recent.length));
  return (
    <div className="dfx-cp-wrap" ref={ref}>
      <button type="button" ref={btnRef} className={"form-input sel dfx-causebtn" + (label ? "" : " dfx-ph") + (invalid ? " dfx-bad" : "")} aria-haspopup="listbox" aria-expanded={open} aria-invalid={invalid || undefined}
        aria-label={`Cause of death, line ${line}${label ? ": " + label : ""}`} aria-required="true" title={label || "Select cause"} onClick={() => (open ? setOpen(false) : openNow())}>
        <span className="dfx-causetxt">{row.cause ? <React.Fragment><span className="dfx-cause-1">{row.cause}</span>{row.sub && <span className="dfx-cause-2">{row.sub}</span>}</React.Fragment> : "Select cause…"}</span>
        <Icon name="chevron-down" size={14} color="var(--slate-400)" />
      </button>
      {open && pos && (
        <div className="dfx-cp" role="dialog" aria-label="Pick cause of death"
          style={{ left: pos.left, width: pos.width, top: pos.top == null ? "auto" : pos.top, bottom: pos.bottom == null ? "auto" : pos.bottom }}
          onKeyDown={(e) => {
            if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
            const opts = [...e.currentTarget.querySelectorAll('[role="option"]')];
            if (!opts.length) return;
            e.preventDefault();
            const i = opts.indexOf(document.activeElement);
            const n = i < 0 ? (e.key === "ArrowDown" ? 0 : opts.length - 1) : Math.max(0, Math.min(opts.length - 1, i + (e.key === "ArrowDown" ? 1 : -1)));
            opts[n].focus();
          }}>
          <div className="dfx-cp-search field">
            <Icon name="search" size={14} color="var(--slate-400)" />
            <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search cause or subcause…" aria-label="Search causes · arrow down to the list" />
          </div>
          <div className="dfx-cp-list" role="listbox" aria-label="Causes of death" style={{ maxHeight: pos.maxList }}>
            {!ql && quick.length > 0 && (
              <div className="dfx-cp-grp dfx-cp-quick">
                <div className="dfx-cp-cause dfx-cp-qh" role="presentation">{recent.length ? "Recently & most used" : "Most used"}<span className="dfx-cp-n">{quick.length}</span></div>
                {quick.map((c) => (
                  <button type="button" role="option" aria-selected={row.cause === c.cause && row.sub === c.sub} key={"q" + c.cause + c.sub} className={"dfx-cp-sub" + (row.cause === c.cause && row.sub === c.sub ? " on" : "")} onClick={() => pick(c.cause, c.sub)}>
                    {c.sub || c.cause}{c.sub && <span className="dfx-cp-qc"> · {c.cause}</span>}
                  </button>
                ))}
              </div>
            )}
            {groups.length === 0 && <NjInline icon="search-x">No cause matches “{q.trim()}”</NjInline>}
            {groups.map((g) => (
              <div className="dfx-cp-grp" key={g.cause}>
                <button type="button" role="option" aria-selected={row.cause === g.cause && !row.sub} className={"dfx-cp-cause" + (row.cause === g.cause && !row.sub ? " on" : "")} onClick={() => pick(g.cause, "")}>
                  {g.cause}<span className="dfx-cp-n">{g.subs.length ? g.subs.length : "—"}</span>
                </button>
                {g.subs.map((s) => (
                  <button type="button" role="option" aria-selected={row.cause === g.cause && row.sub === s} key={s} className={"dfx-cp-sub" + (row.cause === g.cause && row.sub === s ? " on" : "")} onClick={() => pick(g.cause, s)}>{s}</button>
                ))}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
// Batch is PICKED from the system's batch list (dfBatchList, lib/mortality-causes.jsx): typing
// 21-2-11-0-26-26 on every registration was slow and the one field that got typos. The system does
// not know which batch is in which tank, so the list is plain batch numbers, starts empty and does
// not wait for the tank. No "Other batch…": a batch that is not on the list is added to the batch
// register (Manage Batches), not typed into one registration. Also used by the welfare form.
function DfBatchSelect({ id, value, onChange, invalid, className }) {
  const list = dfBatchList();
  return (
    <select id={id} className={"form-input dfx-mono" + (value ? "" : " dfx-ph") + (invalid ? " dfx-bad" : "") + (className ? " " + className : "")}
      value={value} aria-invalid={invalid || undefined} onChange={(ev) => onChange(ev.target.value)}>
      <option value="">Select batch…</option>
      {list.map((b) => <option key={b} value={b}>{b}</option>)}
      {value && !list.includes(value) && <option value={value}>{value}</option>}
    </select>
  );
}
function DfBatchPick({ e, api, invalid }) {
  const id = `dfe-batch-${e.key}`;
  return (
    <React.Fragment>
      <label htmlFor={id}>Batch <span className="req">required</span></label>
      <DfBatchSelect id={id} value={e.batch} invalid={invalid} onChange={(v) => api.updEntry(e.key, { batch: v })} />
    </React.Fragment>
  );
}

// Count with − / + beside it, the parameter dialog's "New value" stepper (pe-step) in a form-row
// size. Arrow Up / Down step by 1 (Shift: 10); the count never steps below 1 — 0 dead fish is
// not a cause line. Typing stays the fast path for a count of 403.
function DfCount({ id, value, onChange, label, invalid }) {
  const n = parseInt(value, 10) || 0;
  const step = (d) => onChange(String(Math.max(1, n + d)));
  return (
    <div className={"dfx-stepper" + (invalid ? " bad" : "")}>
      <button type="button" className="pe-step" tabIndex={-1} aria-label={"Decrease " + label.toLowerCase()} disabled={n <= 1} onClick={() => step(-1)}><Icon name="minus" size={16} /></button>
      <input id={id} className="dfx-count data" type="text" inputMode="numeric" autoComplete="off" placeholder="0" aria-label={label} aria-invalid={invalid || undefined}
        value={value} onChange={(ev) => onChange(ev.target.value.replace(/[^0-9]/g, ""))}
        onKeyDown={(ev) => { if (ev.key === "ArrowUp" || ev.key === "ArrowDown") { ev.preventDefault(); step((ev.key === "ArrowUp" ? 1 : -1) * (ev.shiftKey ? 10 : 1)); } }} />
      <button type="button" className="pe-step" tabIndex={-1} aria-label={"Increase " + label.toLowerCase()} onClick={() => step(1)}><Icon name="plus" size={16} /></button>
    </div>
  );
}

// ---- registration form state ----
// Entries are tank + batch, each holding cause lines (cause + count + note). The tank and batch
// are entered ONCE per entry; "Add another cause" appends a line under them. Shared by the full
// page (several tanks in one pass) and the Fish Tank dock's dialog (one tank, locked).
// `init` pre-fills the first entry: { loc } from the dock, { loc, batch } when adding to a registration.
//
// Validation waits for Register. Operators often type the count FIRST and pick the tank, batch and
// cause after; warning "not registered · pick a cause" the moment a count was typed told them off
// for filling the form in their own order. So nothing is flagged while filling in. Register checks
// everything, and only then are the missing fields marked (kept live until fixed). Register writes
// all or nothing: a line with a count but no cause is a mistake to fix, not something to drop.
const dfN = (l) => parseInt(l.n, 10) || 0;
const dfLineReady = (e, l) => !!(e.loc && e.batch.trim() && l.cause && dfN(l) > 0);
const dfLineBlank = (l) => !l.cause && l.n === "" && !(l.comment || "").trim();
const dfSameCause = (a, b) => !!a.cause && a.cause === b.cause && (a.sub || "") === (b.sub || "");
// Has the operator put anything into this entry? (a tank prefilled by the dialog does not count)
const dfEntryUsed = (e, prefilled) => (!prefilled && !!e.loc) || !!e.batch.trim() || e.lines.some((l) => !dfLineBlank(l));
// What blocks Register for one entry: { needs: ["tank", "batch"], lines: { lineKey: { t, cause, count } }, n }.
// `required`: the entry must be complete even when nothing is in it (the dialog's, or an empty form).
function dfEntryIssues(e, required) {
  const out = { needs: [], lines: {}, n: 0 };
  if (!required && !dfEntryUsed(e, false)) return out; // an untouched extra tank is ignored
  out.needs = [!e.loc && "tank", !e.batch.trim() && "batch"].filter(Boolean);
  const filled = e.lines.filter((l) => !dfLineBlank(l));
  (filled.length ? filled : e.lines.slice(0, 1)).forEach((l) => {
    const noCause = !l.cause, noCount = dfN(l) <= 0;
    const t = noCause && noCount ? "Pick a cause and enter a count" : noCause ? "Pick a cause" : l.n === "" ? "Enter a count" : noCount ? "Count must be more than 0" : null;
    if (t) out.lines[l.key] = { t, cause: noCause, count: noCount };
  });
  out.n = out.needs.length + Object.keys(out.lines).length;
  return out;
}
function useDeadfishEntries(init) {
  const seq = React.useRef(0);
  const newLine = () => ({ key: ++seq.current, cause: "", sub: "", n: "", comment: "" });
  // `lines`: an existing registration's cause lines, when the form edits it (DfEditDialog)
  const newEntry = (loc, batch, lines) => ({ key: ++seq.current, loc: loc || "", batch: batch || "",
    lines: lines && lines.length ? lines.map((l) => ({ ...newLine(), cause: l.cause, sub: l.sub || "", n: String(l.n), comment: l.comment || "" })) : [newLine()] });
  const [entries, setEntries] = React.useState(() => [newEntry(init && init.loc, init && init.batch, init && init.lines)]);
  const [tried, setTried] = React.useState(false); // Register was pressed: show what is missing
  const mapE = (ek, f) => setEntries((es) => es.map((e) => (e.key === ek ? f(e) : e)));
  // a new line's cause picker takes focus, so "Add another cause" → pick → count is one motion
  const focusLine = (lk) => setTimeout(() => { const b = document.querySelector(`[data-dfl="${lk}"] .dfx-causebtn`); if (b) b.focus(); }, 30);
  const api = {
    updEntry: (ek, patch) => mapE(ek, (e) => ({ ...e, ...patch })),
    updLine: (ek, lk, patch) => mapE(ek, (e) => ({ ...e, lines: e.lines.map((l) => (l.key === lk ? { ...l, ...patch } : l)) })),
    addLine: (ek) => { const l = newLine(); mapE(ek, (e) => ({ ...e, lines: [...e.lines, l] })); focusLine(l.key); },
    removeLine: (ek, lk) => { const fresh = newLine(); mapE(ek, (e) => ({ ...e, lines: e.lines.length > 1 ? e.lines.filter((l) => l.key !== lk) : [fresh] })); },
    addEntry: () => { const e = newEntry(); setEntries((es) => [...es, e]); setTimeout(() => { const s = document.getElementById(`dfe-loc-${e.key}`); if (s) s.focus(); }, 30); },
    removeEntry: (ek) => { const fresh = newEntry(); setEntries((es) => (es.length > 1 ? es.filter((e) => e.key !== ek) : [fresh])); },
    // after a save in the dialog: the same tank and batch, one empty cause line
    restart: (loc, batch) => { const e = newEntry(loc, batch); setEntries([e]); setTried(false); focusLine(e.lines[0].key); },
  };
  // the first entry is required when no entry holds anything, so an empty Register says what to fill
  const anyUsed = entries.some((e) => dfEntryUsed(e, !!init));
  const issues = {};
  entries.forEach((e, i) => { issues[e.key] = dfEntryIssues(e, !!init || (!anyUsed && i === 0)); });
  const problems = entries.reduce((a, e) => a + issues[e.key].n, 0);
  const readyLines = entries.flatMap((e) => e.lines.filter((l) => dfLineReady(e, l)).map((l) => ({ e, l })));
  // the headline total is every count typed: nothing is silently left out any more (Register
  // refuses an incomplete form instead of writing part of it)
  const total = entries.reduce((a, e) => a + e.lines.reduce((s, l) => s + dfN(l), 0), 0);
  // the footer's "N cause lines across M tanks" follows what is typed, like the total
  const typedLines = entries.flatMap((e) => e.lines.filter((l) => !dfLineBlank(l)).map((l) => ({ e, l })));
  const locCount = new Set(typedLines.filter((x) => x.e.loc).map((x) => x.e.loc)).size;
  // Register pressed: true when the form can be written; otherwise mark what is missing and put
  // the focus on the first of it
  const check = () => {
    if (problems === 0 && readyLines.length > 0) return true;
    setTried(true);
    setTimeout(() => { const el = document.querySelector('.dfe [aria-invalid="true"]'); if (el) el.focus(); }, 30);
    return false;
  };
  // what Register writes: one registration per tank + batch (two entries naming the same pair are
  // one registration), duplicate cause lines folded together
  const payload = () => {
    const gs = [];
    readyLines.forEach(({ e, l }) => {
      const batch = e.batch.trim();
      let g = gs.find((x) => x.loc === e.loc && x.batch === batch);
      if (!g) gs.push(g = { loc: e.loc, batch, lines: [] });
      g.lines.push({ cause: l.cause, sub: l.sub, n: dfN(l), comment: (l.comment || "").trim() });
    });
    return gs.map((g) => ({ ...g, lines: dfMergeLines(g.lines) }));
  };
  const typed = entries.some((e) => (!init && (e.loc || e.batch.trim())) || e.lines.some((l) => l.cause || l.n !== "" || (l.comment || "").trim()));
  return { entries, api, total, locCount, lineCount: typedLines.length, payload, typed, check, problems: tried ? problems : 0, issues: tried ? issues : null };
}

// One entry: tank + batch once, then its cause lines. The cause lines are a compact row each
// (cause · count · note · remove) that wraps on a narrow card; labels sit on the first line only —
// repeating "Cause of death / Count / Comment" on every line was the visual noise operators skipped.
// `iss`: this entry's issues once Register was pressed (null before: nothing is flagged while filling in).
function DfEntry({ e, idx, many, api, locOptions, lockedLoc, lockedBatch, existing, sameAs, iss }) {
  const needs = iss ? iss.needs : [];
  const sub = e.lines.filter((l) => !dfLineBlank(l));
  const subN = sub.reduce((a, l) => a + dfN(l), 0);
  const ord = many ? ` ${idx + 1}` : "";
  const lineNote = (l, i) => {
    const bad = iss && iss.lines[l.key];
    if (bad) return { warn: true, t: bad.t };
    const j = e.lines.findIndex((o, k) => k < i && dfSameCause(o, l));
    if (j >= 0) return { t: `Same cause as line ${j + 1} · the counts will be added together` };
    const ex = existing && existing.find((o) => dfSameCause(o, l));
    if (ex) return { t: `Already registered with ${ex.n.toLocaleString("nb-NO")} · this count will be added to it` };
    return null;
  };
  return (
    <section className={"dfe" + (iss && iss.n ? " warn" : "")} aria-label={lockedLoc ? "Mortality for " + lockedLoc : "Tank" + ord}>
      <div className="dfe-head">
        <div className="dfe-fields">
          <div className="form-row dfe-loc">
            {lockedLoc
              ? <React.Fragment><span className="dfe-lab">Tank</span><span className="dfe-locked" title="Registering to the tank you opened this from"><Icon name="lock" size={12} color="var(--slate-400)" />{lockedLoc}</span></React.Fragment>
              : <React.Fragment>
                  <label htmlFor={`dfe-loc-${e.key}`}>Tank{ord} <span className="req">required</span></label>
                  <select id={`dfe-loc-${e.key}`} className={"form-input" + (e.loc ? "" : " dfx-ph") + (needs.includes("tank") ? " dfx-bad" : "")} aria-invalid={needs.includes("tank") || undefined} value={e.loc} onChange={(ev) => api.updEntry(e.key, { loc: ev.target.value })}>
                    <option value="">Select tank…</option>
                    {(() => {
                      const opts = locOptions.filter((t) => t.inScope || t.label === e.loc);
                      const one = new Set(opts.map((t) => t.deptId)).size === 1;
                      if (one) return opts.map((t) => <option key={t.id} value={t.label}>Tank {t.n}</option>);
                      const gs = []; opts.forEach((t) => { let g = gs.find((x) => x.id === t.deptId); if (!g) gs.push(g = { id: t.deptId, name: t.bld + " · " + t.dept, list: [] }); g.list.push(t); });
                      return gs.map((g) => <optgroup key={g.id} label={g.name}>{g.list.map((t) => <option key={t.id} value={t.label}>Tank {t.n} · {t.dept}</option>)}</optgroup>);
                    })()}
                  </select>
                </React.Fragment>}
          </div>
          <div className="form-row dfe-batch">
            {lockedBatch
              ? <React.Fragment><span className="dfe-lab">Batch</span><span className="dfe-locked data"><Icon name="lock" size={12} color="var(--slate-400)" />{e.batch}</span></React.Fragment>
              : <React.Fragment>
                  <DfBatchPick e={e} api={api} invalid={needs.includes("batch")} />
                </React.Fragment>}
          </div>
        </div>
        {many && <button className="dfx-x" title="Remove this tank" aria-label={`Remove tank${ord}`} onClick={() => api.removeEntry(e.key)}><Icon name="trash-2" size={16} /></button>}
      </div>
      {needs.length > 0 && <div className="dfl-warn dfe-warn"><Icon name="alert-triangle" size={12} /> <span>Select the {needs.join(" and ")}</span></div>}
      {sameAs >= 0 && <div className="dfe-note"><Icon name="info" size={12} /> Same tank and batch as tank {sameAs + 1} · registered together as one registration</div>}

      <div className="dfe-lines" role="group" aria-label={"Causes of death" + (lockedLoc ? "" : ", tank" + ord)}>
        {e.lines.map((l, i) => {
          const note = lineNote(l, i);
          return (
            <div className={"dfl-row" + (dfLineReady(e, l) ? " on" : "") + (note && note.warn ? " warn" : "")} data-dfl={l.key} key={l.key}>
              <span className="dfl-idx data" aria-hidden="true">{i + 1}</span>
              <div className="dfl-f dfl-f-cause">
                {i === 0 && <span className="dfl-lab">Cause of death</span>}
                <DfCausePicker row={l} line={i + 1} invalid={!!(iss && iss.lines[l.key] && iss.lines[l.key].cause)} onPick={(v) => api.updLine(e.key, l.key, v)} />
              </div>
              <div className="dfl-f dfl-f-n">
                {i === 0 && <label className="dfl-lab" htmlFor={`dfl-n-${l.key}`}>Count</label>}
                <DfCount id={`dfl-n-${l.key}`} label={`Count, cause line ${i + 1}`} invalid={!!(iss && iss.lines[l.key] && iss.lines[l.key].count)}
                  value={l.n} onChange={(v) => api.updLine(e.key, l.key, { n: v })} />
              </div>
              <div className="dfl-f dfl-f-c">
                {i === 0 && <label className="dfl-lab" htmlFor={`dfl-c-${l.key}`}>Comment</label>}
                <input maxLength={NJ_MAX.reason} id={`dfl-c-${l.key}`} className="form-input" type="text" placeholder="Optional note…" aria-label={`Comment, cause line ${i + 1}`}
                  value={l.comment} onChange={(ev) => api.updLine(e.key, l.key, { comment: ev.target.value })} />
              </div>
              <button className="dfx-x" title={e.lines.length === 1 ? "Clear line" : "Remove cause"} aria-label={(e.lines.length === 1 ? "Clear" : "Remove") + ` cause line ${i + 1}`} onClick={() => api.removeLine(e.key, l.key)}><Icon name="trash-2" size={16} /></button>
              {note && <div className={"dfl-note" + (note.warn ? " warn" : "")}><Icon name={note.warn ? "alert-triangle" : "info"} size={12} /> <span>{note.t}</span></div>}
            </div>
          );
        })}
      </div>
      <div className="dfe-foot">
        <button className="df-add dfx-add" onClick={() => api.addLine(e.key)}><Icon name="plus" size={16} /> Add another cause</button>
        <span className="dfe-sub"><span className="data">{subN.toLocaleString("nb-NO")}</span> fish · {sub.length} cause line{sub.length === 1 ? "" : "s"}</span>
      </div>
    </section>
  );
}

// "Tank N" in a toast or button: the dock passes the tank; a registration only has its label
const dfTankName = (loc) => { const m = /Tank \d+$/.exec(loc || ""); return m ? m[0] : loc; };

function DeadfishForm({ onBack }) {
  const f = useDeadfishEntries();
  const [scope, setScope] = React.useState({ bld: "", dept: "" });
  const leave = () => njLeaveGuard(f.typed, onBack, "This registration");
  const locs = DF_TANKS.map((t) => ({ ...t, inScope: (!scope.bld || t.bld === scope.bld) && (!scope.dept || t.deptId === scope.dept) }));
  const nowMs = window.njClockNow ? njClockNow() : Date.now();
  const [at, setAt] = React.useState(() => njIsoLocal(nowMs, true));
  const atMs = new Date(at).getTime(), future = atMs > nowMs + 60000;
  const atLabel = isNaN(atMs) ? "now" : (window.njFmtTs ? njFmtTs(atMs) : at);
  const many = f.entries.length > 1;
  const register = () => {
    if (future || !f.check()) return;
    if (!njGate("Fish Biology", "Register Mortality", "register mortality")) return;
    const gs = f.payload();
    gs.forEach((g) => dfSave({ ...g, t: dfShortTs(isNaN(atMs) ? nowMs : atMs) }));
    njToast(`Registered ${f.total} mortalities across ${gs.length} tank${gs.length === 1 ? "" : "s"} · ${f.lineCount} cause line${f.lineCount === 1 ? "" : "s"} · ${atLabel}.`, "Mortality", onBack);
    onBack && onBack();
  };

  return (
    <React.Fragment>
      <button className="bio-back" onClick={leave}><Icon name="arrow-left" size={16} /> Back to Mortality</button>
      <div className="bio-actionbar">
        <div className="bio-actionbar-l">
          <span className="ttl">Mortality registration</span>
          <span className="sub">Pick a tank and batch once, then add a line per cause of death</span>
        </div>
        <div className="bio-actions">
          <label className="dfx-time">
            <span className="dfx-time-l">Registered at</span>
            <input type="datetime-local" className="form-input dfx-time-in data" value={at} max={njIsoLocal(nowMs, true)} onChange={(e) => setAt(e.target.value)} aria-invalid={future || undefined} />
            {future && <span className="dfx-time-err">Cannot be in the future</span>}
          </label>
        </div>
      </div>

      <div className="card dfx-card">
        <DfScopeBar scope={scope} setScope={setScope} options={DF_TANKS} />
        {f.entries.map((e, i) => {
          const sameAs = e.loc && e.batch.trim() ? f.entries.findIndex((o, k) => k < i && o.loc === e.loc && o.batch.trim() === e.batch.trim()) : -1;
          return <DfEntry key={e.key} e={e} idx={i} many={many} api={f.api} locOptions={locs} sameAs={sameAs} iss={f.issues && f.issues[e.key]} />;
        })}
        <div className="dfl-foot">
          <button className="btn btn-secondary btn-sm" onClick={f.api.addEntry}><Icon name="plus" size={14} /> Add another tank</button>
          <span className="dfx-add-hint">Each tank keeps its own batch and cause lines</span>
        </div>
      </div>

      <div className="dfx-foot">
        <div className="dfx-summary" role="status" aria-live="polite">
          <span className="dfx-tot-wrap"><span className="dfx-tot data">{f.total.toLocaleString("nb-NO")}</span><span className="dfx-tot-l">total mortalities</span></span>
          <span className="dfx-foot-sep" aria-hidden="true">·</span>
          <span className="dfx-foot-meta">{f.lineCount} cause line{f.lineCount === 1 ? "" : "s"}{f.locCount > 0 && <React.Fragment> across {f.locCount} tank{f.locCount === 1 ? "" : "s"}</React.Fragment>}</span>
          {f.problems > 0 && <span className="dfx-foot-warn"><Icon name="alert-triangle" size={14} /> <span>Complete the marked fields to register</span></span>}
        </div>
        <div className="dfx-foot-r">
          <button className="btn btn-secondary" onClick={leave}>Cancel</button>
          <button className="btn btn-primary" disabled={future} title={future ? "The registration time is in the future" : undefined} onClick={register} {...njGateAttrs("Fish Biology", "Register Mortality", "register mortality", future)}><Icon name="check" size={16} /> Register</button>
        </div>
      </div>
    </React.Fragment>
  );
}

// Quick-register dialog, opened from the Fish Tank dock (tank given) or from a row of Recent
// Registrations (record given: add another cause to it — tank and batch are already known).
// After Register the dialog stays open on a receipt with "Register another cause for Tank N",
// which keeps the tank AND the batch and adds to the same registration — the operator never
// re-picks either just because a second cause turned up.
function DeadfishRegisterDialog({ tank, record }) {
  const hit = record ? DF_TANKS.find((t) => t.label === record.loc) : (DF_TANKS.find((t) => t.id === tank.tag) || DF_TANKS.find((t) => t.n === tank.n));
  const loc = record ? record.loc : (hit ? hit.label : "Tank " + tank.n);
  const name = hit ? "Tank " + hit.n : dfTankName(loc);
  const [attach, setAttach] = React.useState(record || null); // the registration being added to
  const [done, setDone] = React.useState(null);               // { rec, added } after a save
  const f = useDeadfishEntries({ loc, batch: record ? record.batch : "" });
  const e = f.entries[0];
  const nowMs = window.njClockNow ? njClockNow() : Date.now();
  const register = () => {
    if (!f.check()) return;
    if (!njGate("Fish Biology", "Register Mortality", "register mortality")) return;
    const g = f.payload()[0];
    if (!g) return;
    const rec = dfSave({ id: attach && attach.batch === g.batch ? attach.id : null, t: dfShortTs(nowMs), loc, batch: g.batch, lines: g.lines });
    const n = dfSum(g.lines);
    njToast(`Registered ${n} mortalities · ${name} · batch ${g.batch} · ${g.lines.length} cause${g.lines.length === 1 ? "" : "s"}.`, "Mortality", () => window.__njNavigate && window.__njNavigate("biology"));
    njDialogDirty(false);
    setAttach(rec); setDone({ rec, added: g.lines });
  };
  const another = () => { f.api.restart(loc, done.rec.batch); setDone(null); };

  if (done) {
    const { rec, added } = done;
    const addedN = dfSum(added);
    return (
      <Dialog width={640}>
        <DlgHeader icon="clipboard-list" name="Mortality registration" tag={name} onClose={closeDialog} />
        <div className="dlg-body dfd">
          <div className="dfd-head">
            <span className="dfd-ok"><Icon name="check" size={18} /></span>
            <div>
              <div className="dfd-ttl">Registered {addedN.toLocaleString("nb-NO")} mortalit{addedN === 1 ? "y" : "ies"}</div>
              <div className="caption">{loc} · batch <span className="data">{rec.batch}</span> · {rec.t}</div>
            </div>
          </div>
          <table className="tbl dfd-tbl">
            <caption className="sr-only">Causes on this registration</caption>
            <thead><tr><th>Cause of death</th><th className="num" style={{ textAlign: "right" }}>Fish</th></tr></thead>
            <tbody>
              {rec.lines.map((l) => {
                const isNew = added.some((a) => dfSameCause(a, l));
                return (
                  <tr key={l.cause + l.sub} className={isNew ? "dfd-new" : undefined}>
                    <td>{dfCauseLabel(l)}{isNew && <span className="dfd-tag">{added.find((a) => dfSameCause(a, l)).n === l.n ? "new" : "added to"}</span>}</td>
                    <td className="num" style={{ textAlign: "right" }}><span className="data td-strong">{l.n.toLocaleString("nb-NO")}</span></td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot><tr><td>Registration total</td><td className="num" style={{ textAlign: "right" }}><span className="data td-strong">{dfSum(rec.lines).toLocaleString("nb-NO")}</span></td></tr></tfoot>
          </table>
        </div>
        <div className="dlg-foot dlg-foot-split">
          <button className="btn btn-secondary" onClick={closeDialog}>Done</button>
          <button className="btn btn-primary" onClick={another}><Icon name="plus" size={16} /> Register another cause for {name}</button>
        </div>
      </Dialog>
    );
  }

  return (
    <Dialog width={860}>
      <DlgHeader icon="clipboard-list" name="Mortality registration" tag={name} onClose={closeDialog} />
      <div className="dlg-body dfx-dlg-body">
        <p className="caption" style={{ margin: "0 0 12px" }}>
          {attach ? <React.Fragment>Adding causes to the registration of {attach.t}. Tank and batch stay as they are.</React.Fragment>
            : <React.Fragment>Select the batch once, then a line per cause of death. Registered {window.njFmtTs ? njFmtTs(nowMs) : "now"}.</React.Fragment>}
        </p>
        {attach && (
          <div className="dfd-prev">
            <span className="dfd-prev-l">Already registered</span>
            {attach.lines.map((l) => <span className="dfd-chip" key={l.cause + l.sub}>{l.sub || l.cause} <span className="data">{l.n.toLocaleString("nb-NO")}</span></span>)}
            <span className="dfd-prev-t data">= {dfSum(attach.lines).toLocaleString("nb-NO")}</span>
          </div>
        )}
        <div className="card dfx-card">
          <DfEntry e={e} idx={0} api={f.api} locOptions={DF_TANKS} lockedLoc={loc} lockedBatch={!!attach} existing={attach && attach.lines} sameAs={-1} iss={f.issues && f.issues[e.key]} />
        </div>
      </div>
      <div className="dlg-foot dlg-foot-split">
        <span className="dfx-summary" role="status" aria-live="polite">
          <span className="dfx-tot-wrap"><span className="dfx-tot data">{f.total.toLocaleString("nb-NO")}</span><span className="dfx-tot-l">{attach ? "to add" : "total mortalities"}</span></span>
          {f.problems > 0 && <span className="dfx-foot-warn"><Icon name="alert-triangle" size={14} /> <span>Complete the marked fields</span></span>}
          {!attach && <button className="linkbtn" onClick={() => { closeDialog(); window.__njDeadfishPending = true; window.__njNavigate && window.__njNavigate("biology"); }}>Register several tanks <Icon name="chevron-right" size={14} /></button>}
        </span>
        <span style={{ display: "flex", gap: 10 }}>
          <button className="btn btn-secondary" onClick={closeDialog}>Cancel</button>
          <button className="btn btn-primary" onClick={register} {...njGateAttrs("Fish Biology", "Register Mortality", "register mortality")}><Icon name="check" size={16} /> Register</button>
        </span>
      </div>
    </Dialog>
  );
}

function MortalitySection() {
  const list = useDfSaved();
  const today = mrToday();
  const dead30 = mrCauses(DF_TANKS, mrAddDays(today, -29), today, list).total;
  // deep-link: the tank dock's "Register mortality" lands straight on the registration form
  const [view, setView] = React.useState(() => {
    if (window.__njDeadfishPending) { window.__njDeadfishPending = false; return "new"; }
    return "summary";
  }); // summary | report | new
  const openNew = () => njGate("Fish Biology", "Register Mortality", "register mortality") && setView("new");
  if (view === "report") return <MortalityReport onBack={() => setView("summary")} />;
  if (view === "new") return <DeadfishForm onBack={() => setView("summary")} />;
  return (
    <React.Fragment>
      <div className="bio-actionbar">
        <div className="bio-actionbar-l">
          <span className="ttl">Mortality</span>
          <span className="sub">{mrK(dead30)} dead · whole facility · last 30 days</span>
        </div>
        <div className="bio-actions">
          <button className="btn btn-secondary" onClick={() => setView("report")}><Icon name="bar-chart-2" size={16} /> Mortality report</button>
          <button className="btn btn-primary" onClick={openNew} {...njGateAttrs("Fish Biology", "Register Mortality", "register mortality")}><Icon name="plus" size={16} /> New registration</button>
        </div>
      </div>
      <div className="bio-grid2">
        <CauseCard action={<button className="linkbtn" onClick={() => setView("report")}>Full report <Icon name="chevron-right" size={14} /></button>} />
        <RegistrationsCard action={<button className="linkbtn" onClick={openNew} {...njGateAttrs("Fish Biology", "Register Mortality", "register mortality")}><Icon name="plus" size={14} /> Register</button>} />
      </div>
    </React.Fragment>
  );
}

// ───────────────────────── overview ─────────────────────────
function OverviewTab({ onGoto }) {
  const regs = window.WF_REGS || [];
  const openReg = regs.filter((r) => r.state === "ongoing");
  const scored = regs.filter((r) => /Feb 2026|Mar 2026/.test(r.period)).reduce((s, r) => s + (r.state === "ongoing" ? r.done : r.fish), 0);
  const latest = regs.find((r) => r.state === "complete");
  const list = useDfSaved();
  const today = mrToday();
  const dead30 = mrCauses(DF_TANKS, mrAddDays(today, -29), today, list).total;
  return (
    <React.Fragment>
      <div className="kpi-row" style={{ marginBottom: 16 }}>
        <KpiCard label="Mortality · 30 d" value={dead30 >= 1000 ? (dead30 / 1000).toFixed(1) : String(dead30)} unit={dead30 >= 1000 ? "k" : undefined} delta="whole facility · from the register" deltaDir="flat" icon="fish" onClick={() => onGoto("Mortality")} />
        <KpiCard label="Open registrations" value={String(openReg.length)} delta={openReg.length ? openReg[0].loc + " · " + openReg[0].done + "/" + openReg[0].fish : "none in progress"} deltaDir="flat" icon="clipboard-list" onClick={() => onGoto("Welfare")} />
        <KpiCard label="Fish scored · 30 d" value={scored.toLocaleString("nb-NO")} delta={regs.length + " registrations logged"} deltaDir="flat" icon="clipboard-check" onClick={() => onGoto("Welfare")} />
      </div>
      <div style={{ marginBottom: 16 }}>
        <CauseCard action={<button className="linkbtn" onClick={() => onGoto("Mortality")}>Mortality <Icon name="chevron-right" size={14} /></button>} />
      </div>
      <div style={{ marginBottom: 16 }}>
        <window.WfRegistrationsCard limit={4} onOpen={() => onGoto("Welfare")} />
      </div>
      {latest && <window.WfDistributionCard reg={latest} />}
    </React.Fragment>
  );
}

function FishBiologyScreen() {
  if (njNoSite()) return <NjNoSitePage active="biology" title="Fish Biology" icon="fish" what="No fish registered" body="Welfare, mortality and batch data appear here once tanks are commissioned and stocked." />;
  // __njBioTab: a link from elsewhere (the Fish Tank dock's "Open Mortality") picks the tab
  const [tab, setTab] = React.useState(() => { const t = window.__njBioTab; window.__njBioTab = null; return window.__njDeadfishPending ? "Mortality" : (t || "Overview"); });
  const subs = { Overview: "Welfare and mortality at a glance", Mortality: "Mortality registrations and their causes", Welfare: "Welfare registrations, fish scoring and indicator reports" };
  return (
    <AppShell active="biology" title="Fish Biology" crumbs={[tab]} statusLevel="ok" scope="facility">
      <div className="pagehead">
        <div className="pagehead-row">
          <div>
            <p className="pagehead-sub">{subs[tab]}</p>
          </div>
          <div className="pagehead-right"><BioTabs active={tab} onChange={setTab} /></div>
        </div>
      </div>
      {tab === "Overview" && <OverviewTab onGoto={setTab} />}
      {tab === "Mortality" && <MortalitySection />}
      {tab === "Welfare" && <window.WelfareSection />}
    </AppShell>
  );
}

// entry point used by the Fish Tank dock: register mortality without leaving the tank.
// opts.record: add another cause to that registration (no longer offered in Recent Registrations: Edit adds causes there).
function njOpenDeadfishRegistration(tank, opts) {
  if (!njGate("Fish Biology", "Register Mortality", "register mortality")) return;
  if (opts && opts.record) { openDialog(<DeadfishRegisterDialog record={opts.record} />); return; }
  if (tank) { openDialog(<DeadfishRegisterDialog tank={tank} />); return; }
  window.__njDeadfishPending = true;
  if (window.__njNavigate) window.__njNavigate("biology");
}

function njOpenMortality() { window.__njBioTab = "Mortality"; if (window.__njNavigate) window.__njNavigate("biology"); }

Object.assign(window, { FishBiologyScreen, njOpenDeadfishRegistration, njOpenMortality, DeadfishRegisterDialog, DfBatchSelect, useDfSaved, dfTankMortality, dfSum, dfOpenHistory });
