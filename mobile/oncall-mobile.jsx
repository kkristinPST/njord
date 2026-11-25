// oncall-mobile.jsx — On call on the phone, read from the SAME model as the control room
// (oncallStore + shiftStore + njOcLog). Never fork a list.
//
// Parity with the desktop duty list (screens/oncall-dutylist.jsx):
// - the all-alarms round-the-clock check is the FIRST thing on the screen (njAllAlarmsCover)
// - Duty list: every group × Priority 1/2/3 + Around the clock, with Add / Remove, each asking
//   When: Now | Later. Later writes oncallStore.plan(); the same required-level rules apply
//   (last name on a required level is locked unless a replacement is lined up)
// - Priority 3 is Supervisor-only (ocCanEdit), cancels included
// - personal shifts are OPTIONAL (policy.personalShifts): the Shifts segment exists only when on
// - planned changes list + cancel (with the dependents confirm), change log sheet
// Configuring groups, windows, channels, required levels and pausing stays in the control room.

function mOcDigits(p) { return String(p || "").replace(/[^\d+]/g, ""); }
function mOcCallable(p) { return mOcDigits(p).replace(/\D/g, "").length >= 6; }
function mOcPhone(id) { const u = (typeof USERS !== "undefined" ? USERS : []).find((x) => x.u === id); return u && u.phone && u.phone !== "—" ? u.phone : null; }
const M_OCL_TIERS = ["p1", "p2", "p3", "b247"];
function mOcTierShort(t) { return t === "b247" ? "24/7" : "P" + t.slice(1); }

// the planned-change clock: desktop runs it from oncall-dutylist.jsx, which the phone does not load
function mOclNow() { return window.oclNow ? window.oclNow() : Date.now(); }
if (!window.OcDutyListWindow) {
  const tick = () => { if (window.oncallStore) window.oncallStore.applyDue(mOclNow()); };
  setTimeout(tick, 0); setInterval(tick, 30000);
}
function mOclNextMonday() {
  const d = new Date(mOclNow()); const add = ((8 - d.getDay()) % 7) || 7;
  d.setDate(d.getDate() + add);
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}
// last "Later" remembered for the session, same as desktop: a Monday swap is several changes
const mOclWhenMemo = { mode: "now", date: null, time: "07:00" };
function mOclAt(w) { if (w.mode === "now") return null; const t = new Date(w.date + "T" + (w.time || "00:00")).getTime(); return isNaN(t) ? NaN : t; }
function mOclAtBad(w) { const t = mOclAt(w); return w.mode === "later" && (!t || isNaN(t) || t <= mOclNow()); }
function useMOclWhen() {
  const [w, set] = React.useState(() => Object.assign({}, mOclWhenMemo, { date: mOclWhenMemo.date || mOclNextMonday() }));
  const setW = (p) => set((s) => { const n = Object.assign({}, s, p); Object.assign(mOclWhenMemo, n); return n; });
  return [w, setW];
}
function mOcMinOfWeek(ms) { const d = new Date(ms); return ((d.getDay() + 6) % 7) * 1440 + d.getHours() * 60 + d.getMinutes(); }
function mOcIn(ivs, t) { return (ivs || []).some((x) => x[0] <= t && t < x[1]); }
function mOcActiveNow(g) { return g.enabled && mOcIn(wkGroup(g), mOcMinOfWeek(mOclNow())); }
// with personal shifts on, a name is reachable only where their shift overlaps; off, always
function mOcReachNow(id) {
  if (!njOcShiftsOn()) return true;
  const s = shiftStore.shiftOf(id);
  return !!s && mOcIn(wkShift(s), mOcMinOfWeek(mOclNow()));
}

function MOclWhen({ w, setW }) {
  const bad = mOclAtBad(w);
  return (
    <div className="moc-when">
      <div className="m-note-field-l">When</div>
      <div className="m-seg">
        <button className={w.mode === "now" ? "on" : ""} onClick={() => setW({ mode: "now" })}>Now</button>
        <button className={w.mode === "later" ? "on" : ""} onClick={() => setW({ mode: "later" })}>Later</button>
      </div>
      {w.mode === "later" && (
        <div className="mde-2col" style={{ marginTop: 8 }}>
          <input type="date" className="m-input" value={w.date} onChange={(e) => setW({ date: e.target.value })} aria-label="Date the change takes effect" />
          <input type="time" className="m-input" value={w.time} onChange={(e) => setW({ time: e.target.value })} aria-label="Time the change takes effect" />
        </div>
      )}
      {w.mode === "later" && bad && <div className="moc-bad"><MIcon name="triangle-alert" size={13} /> Pick a time in the future</div>}
    </div>
  );
}

function MOclSheetShell({ title, sub, children, foot }) {
  return (
    <div className="m-sheet-scrim" onClick={mCloseSheet}>
      <div className="m-sheet" onClick={(e) => e.stopPropagation()} style={{ padding: 16, maxHeight: "92%", display: "flex", flexDirection: "column" }}>
        <div className="m-sheet-grip" />
        <div className="m-confirm-t" style={{ marginBottom: 2 }}>{title}</div>
        {sub && <div className="m-lrow-s" style={{ marginBottom: 12 }}>{sub}</div>}
        <div className="moc-sheet-body">{children}</div>
        {foot}
      </div>
    </div>
  );
}

function MOclAddSheet({ gid, tier }) {
  const store = useOncall();
  const g = store.groups.find((x) => x.id === gid);
  const [w, setW] = useMOclWhen();
  const [q, setQ] = React.useState("");
  if (!g) return null;
  const ids = (g.tiers && g.tiers[tier]) || [];
  const adds = store.pending.filter((x) => x.gid === g.id && x.op === "add");
  // same exclusion as the desktop cell: one escalation level per person per group
  const used = tier === "b247" ? ids.concat(adds.filter((x) => x.tier === "b247").map((x) => x.mid)) : ocEscIds(g).concat(adds.filter((x) => x.tier !== "b247").map((x) => x.mid));
  const ql = q.trim().toLowerCase();
  const avail = ocRoster().filter((m) => !used.includes(m.id) && (!ql || m.name.toLowerCase().includes(ql)));
  const bad = mOclAtBad(w);
  const pick = (m) => {
    const at = mOclAt(w);
    if (at) store.plan({ gid: g.id, tier: tier, mid: m.id, op: "add", at: at });
    else store.addMember(g.id, tier, m.id);
    mCloseSheet();
    mToast(at ? m.name + " joins " + njOcFmtAt(at) : m.name + " added to " + g.name, at ? "calendar-clock" : "check");
  };
  const row = (m) => {
    const also = njOcAlsoOn(m.id, g, tier);
    return (
      <button key={m.id} className="m-lrow" disabled={bad} onClick={() => pick(m)}>
        <span className="m-lrow-ic"><MIcon name={m.kind === "phone" ? "smartphone" : "user"} size={18} /></span>
        <div className="m-lrow-main">
          <div className="m-lrow-t">{m.name}</div>
          {also.length > 0
            ? <div className="moc-also"><MIcon name="triangle-alert" size={12} /> Also {also.map((x) => ocTierLabel(x.tier) + " · " + x.g.name).join(", ")}</div>
            : m.role && <div className="m-lrow-s">{m.role}</div>}
        </div>
        <MIcon name="plus" size={18} />
      </button>
    );
  };
  const phones = avail.filter((m) => m.kind === "phone"), people = avail.filter((m) => m.kind !== "phone");
  return (
    <MOclSheetShell title={"Add to " + ocTierLabel(tier)} sub={g.name}
      foot={<div className="m-actions"><button className="m-btn m-btn-secondary" onClick={mCloseSheet}>Cancel</button></div>}>
      <MOclWhen w={w} setW={setW} />
      <div className="m-searchbar" style={{ margin: "12px 0 8px" }}>
        <MIcon name="search" size={20} color="var(--slate-400)" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search recipients…" aria-label="Search recipients" />
      </div>
      {phones.length > 0 && <div className="m-eyebrow">Duty phones</div>}
      {phones.length > 0 && <div className="m-list">{phones.map(row)}</div>}
      {people.length > 0 && <div className="m-eyebrow">People</div>}
      {people.length > 0 && <div className="m-list">{people.map(row)}</div>}
      {!avail.length && <div className="m-inline-msg">{ql ? "No one matches “" + q.trim() + "”." : "Everyone is already on this group."}</div>}
    </MOclSheetShell>
  );
}

function mOclCounts(store, g, tier) {
  const ids = (g.tiers && g.tiers[tier]) || [];
  const pend = store.pending.filter((x) => x.gid === g.id && x.tier === tier);
  const adds = pend.filter((x) => x.op === "add"), outs = pend.filter((x) => x.op === "remove");
  return {
    ids, pend, adds, outs,
    now: ids.length - 1,
    by: (at) => ids.length - 1 - outs.filter((x) => x.at <= at).length + adds.filter((x) => x.at <= at).length,
  };
}

function MOclRemoveSheet({ gid, tier, mid }) {
  const store = useOncall();
  const g = store.groups.find((x) => x.id === gid);
  const [w, setW] = useMOclWhen();
  if (!g) return null;
  const c = mOclCounts(store, g, tier);
  const bad = mOclAtBad(w);
  const at = mOclAt(w);
  const left = w.mode === "now" ? c.now : c.by(at);
  const blocked = ocRequired(g, tier) && left < 1;
  const nm = ocMember(mid).name;
  const go = () => {
    if (at) store.plan({ gid: g.id, tier: tier, mid: mid, op: "remove", at: at });
    else store.removeMember(g.id, tier, mid);
    mCloseSheet();
    mToast(at ? nm + " leaves " + njOcFmtAt(at) : nm + " removed from " + g.name, at ? "calendar-clock" : "check");
  };
  return (
    <MOclSheetShell title={"Remove " + nm} sub={g.name + " · " + ocTierLabel(tier)}
      foot={<div className="m-actions">
        <button className="m-btn m-btn-secondary" onClick={mCloseSheet}>Cancel</button>
        <button className="m-btn m-btn-danger" disabled={bad || blocked} onClick={go}><MIcon name={at ? "calendar-clock" : "x"} size={18} /> {at ? "Plan" : "Remove"}</button>
      </div>}>
      <MOclWhen w={w} setW={setW} />
      {blocked && <div className="moc-lockmsg"><MIcon name="lock" size={14} /> {ocTierLabel(tier)} is required. {w.mode === "now" ? "Add the replacement first." : "Plan the replacement to start by then."}</div>}
    </MOclSheetShell>
  );
}

// cancelling a planned add that a planned removal leans on: say so, and cancel both
function mOclCancel(id) {
  const s = oncallStore;
  const c = s.pending.find((x) => x.id === id); if (!c) return;
  const deps = s.dependents(id);
  if (!deps.length) { s.cancelPlan(id); mToast("Planned change cancelled", "undo-2"); return; }
  const g = s.groups.find((x) => x.id === c.gid) || {};
  mConfirm({
    title: "Cancel planned change", danger: true, confirmLabel: "Cancel both",
    body: deps.map((d) => "The removal of " + ocMember(d.mid).name + " from " + njOcFmtAt(d.at)).join("; ") + " depends on adding " + ocMember(c.mid).name + ". " + (g.name || "The group") + " · " + ocTierLabel(c.tier) + " is required and would be empty. Both are cancelled together.",
    onConfirm: () => { deps.forEach((d) => s.cancelPlan(d.id)); s.cancelPlan(id); mToast("Cancelled " + (deps.length + 1) + " planned changes", "undo-2"); },
  });
}

function MOclPlannedSheet() {
  const store = useOncall();
  const list = store.pending.slice().sort((a, b) => a.at - b.at);
  const gname = (id) => (store.groups.find((g) => g.id === id) || {}).name || "Deleted group";
  return (
    <MOclSheetShell title="Planned changes" sub={list.length ? list.length + " waiting, soonest first" : null}
      foot={<div className="m-actions"><button className="m-btn m-btn-secondary" onClick={mCloseSheet}>Close</button></div>}>
      {list.length > 0 && <div className="m-list">
        {list.map((c) => (
          <div className="m-lrow" key={c.id}>
            <span className="m-lrow-ic"><MIcon name={c.op === "add" ? "user-plus" : "user-minus"} size={18} /></span>
            <div className="m-lrow-main">
              <div className="m-lrow-t">{c.op === "add" ? "Add" : "Remove"} {ocMember(c.mid).name}</div>
              <div className="m-lrow-s"><span className="data">{njOcFmtAt(c.at)}</span> · {gname(c.gid)} · {ocTierLabel(c.tier)}</div>
            </div>
            {ocCanEdit(c.tier)
              ? <button className="m-icbtn" aria-label="Cancel planned change" onClick={() => mOclCancel(c.id)}><MIcon name="x" size={18} /></button>
              : <span className="moc-lock" title="Only a Supervisor can change Priority 3"><MIcon name="lock" size={16} /></span>}
          </div>
        ))}
      </div>}
      {!list.length && <div className="m-inline-msg">Nothing planned.</div>}
    </MOclSheetShell>
  );
}

function MOcLogSheet() {
  const log = useOcLog();
  const rows = log.list.slice(0, 60);
  const fmt = (ts) => { const d = new Date(ts); return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short" }) + ", " + String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0"); };
  return (
    <MOclSheetShell title="On-call change log" sub="Who changed what, and when"
      foot={<div className="m-actions"><button className="m-btn m-btn-secondary" onClick={mCloseSheet}>Close</button></div>}>
      {rows.length > 0 && <div className="m-list">
        {rows.map((e, i) => (
          <div className="m-lrow" key={e.ts + "-" + i} style={{ alignItems: "flex-start" }}>
            <div className="m-lrow-main">
              <div className="m-lrow-t" style={{ fontWeight: 500 }}>{e.what}</div>
              {e.detail && <div className="m-lrow-s">{e.detail}</div>}
              <div className="m-lrow-s">{e.who} · <span className="data">{fmt(e.ts)}</span></div>
            </div>
          </div>
        ))}
      </div>}
      {!rows.length && <div className="m-inline-msg">No changes recorded yet.</div>}
    </MOclSheetShell>
  );
}

// ── one level of one group in the duty list ──
function MOclLevel({ g, tier }) {
  const store = oncallStore;
  const c = mOclCounts(store, g, tier);
  const editable = ocCanEdit(tier);
  const req = ocRequired(g, tier);
  const lock = !editable ? "Only a Supervisor can change Priority 3"
    : req && c.ids.length - c.outs.length + c.adds.length <= 1 ? "Required. Add the replacement first, then remove this name" : null;
  const empty = !c.ids.length && !c.adds.length;
  return (
    <div className={"moc-lvl" + (req && !c.ids.length ? " req-empty" : "")}>
      <div className="moc-lvl-h">
        <span className="moc-lvl-t">{ocTierLabel(tier)}{!editable && <MIcon name="lock" size={12} />}</span>
        {req && <span className="moc-req">Required</span>}
        {editable && <button className="moc-add" onClick={() => mSheet(<MOclAddSheet gid={g.id} tier={tier} />)}><MIcon name="plus" size={16} /> Add</button>}
      </div>
      {c.ids.map((id) => {
        const out = c.outs.find((x) => x.mid === id);
        return (
          <div key={id} className={"moc-name" + (out ? " out" : "")}>
            <div className="m-lrow-main">
              <div className="m-lrow-t">{ocMember(id).name}</div>
              {out && <div className="moc-when-tag">until {njOcFmtAt(out.at)}</div>}
            </div>
            {out ? (editable ? <button className="m-icbtn" aria-label="Cancel planned removal" onClick={() => mOclCancel(out.id)}><MIcon name="undo-2" size={18} /></button> : <span className="moc-lock"><MIcon name="lock" size={16} /></span>)
              : lock ? <span className="moc-lock" title={lock} aria-label={lock}><MIcon name="lock" size={16} /></span>
              : <button className="m-icbtn" aria-label={"Remove " + ocMember(id).name + ", now or later"} onClick={() => mSheet(<MOclRemoveSheet gid={g.id} tier={tier} mid={id} />)}><MIcon name="x" size={18} /></button>}
          </div>
        );
      })}
      {c.adds.map((x) => (
        <div key={x.id} className="moc-name in">
          <div className="m-lrow-main">
            <div className="m-lrow-t">{ocMember(x.mid).name}</div>
            <div className="moc-when-tag">from {njOcFmtAt(x.at)}</div>
          </div>
          {editable ? <button className="m-icbtn" aria-label="Cancel planned change" onClick={() => mOclCancel(x.id)}><MIcon name="x" size={18} /></button> : <span className="moc-lock"><MIcon name="lock" size={16} /></span>}
        </div>
      ))}
      {empty && <div className="moc-none">{req ? "Empty. An alarm here reaches nobody at this level." : "No one"}</div>}
    </div>
  );
}

function MOcCallRow({ id, tier, reach, noChan }) {
  const m = ocMember(id);
  const phone = mOcPhone(id);
  const body = (
    <React.Fragment>
      <span className="m-lrow-ic moc-tier">{mOcTierShort(tier)}</span>
      <div className="m-lrow-main">
        <div className="m-lrow-t">{m.name}</div>
        {noChan ? <div className="moc-also"><MIcon name="triangle-alert" size={12} /> No channel reaches them</div>
          : <div className="m-lrow-s">{reach ? (m.kind === "phone" ? "Duty phone" : (m.role || "")) : "Off shift now"}</div>}
      </div>
      {phone && <span className="data mocall-num">{phone}</span>}
      {phone && mOcCallable(phone) && <MIcon name="phone" size={18} />}
    </React.Fragment>
  );
  return phone && mOcCallable(phone)
    ? <a className={"m-lrow" + (reach ? "" : " moc-dim")} href={"tel:" + mOcDigits(phone)} style={{ textDecoration: "none" }}>{body}</a>
    : <div className={"m-lrow" + (reach ? "" : " moc-dim")}>{body}</div>;
}

// Taking a shift from the floor. Only exists when personal shifts are on. Writes today only.
function MShiftSheet({ id }) {
  const m = ocMember(id);
  const cur = shiftStore.shiftOf(id);
  const pick = (sid) => {
    shiftStore.assign(id, sid, shToday());
    mCloseSheet();
    mToast(m.name + (sid ? " on " + (shiftStore.shifts.find((s) => s.id === sid) || {}).name : " off duty") + " today", "check");
  };
  return (
    <MOclSheetShell title={m.name} sub="Applies to today only. The usual week is unchanged."
      foot={<div className="m-actions"><button className="m-btn m-btn-secondary" onClick={mCloseSheet}>Cancel</button></div>}>
      <div className="m-list">
        {shiftStore.shifts.map((s) => (
          <button key={s.id} className="m-lrow" onClick={() => pick(s.id)}>
            <span className="m-lrow-ic"><MIcon name={cur && cur.id === s.id ? "check" : "calendar-clock"} size={18} /></span>
            <div className="m-lrow-main"><div className="m-lrow-t">{s.name}</div><div className="m-lrow-s">{shSummary(s)}</div></div>
          </button>
        ))}
        <button className="m-lrow" onClick={() => pick(null)}>
          <span className="m-lrow-ic"><MIcon name={cur ? "user-x" : "check"} size={18} /></span>
          <div className="m-lrow-main"><div className="m-lrow-t">Off duty</div><div className="m-lrow-s">Paged by nothing today</div></div>
        </button>
      </div>
    </MOclSheetShell>
  );
}

function MOnCallScreen() {
  const store = useOncall();
  useShifts();
  if (window.usePerms) window.usePerms();
  useOcLog();
  const shiftsOn = njOcShiftsOn();
  const [seg0, setSeg] = React.useState("now");
  const seg = seg0 === "shifts" && !shiftsOn ? "now" : seg0;
  const [, tick] = React.useReducer((x) => x + 1, 0);
  React.useEffect(() => { const t = setInterval(tick, 30000); return () => clearInterval(t); }, []);
  const groups = store.groups;
  const enabled = groups.filter((g) => g.enabled);
  const cov = shCoverage();
  const aa = njAllAlarmsCover();
  const aaOk = aa.groups.length && !aa.gaps.length;
  const nPend = store.pending.length;
  const active = enabled.filter(mOcActiveNow);
  const idle = enabled.filter((g) => !mOcActiveNow(g));
  const b247 = enabled.filter((g) => ((g.tiers && g.tiers.b247) || []).length && !mOcActiveNow(g));
  const noChan = new Set(); cov.unreachable.forEach((x) => x.ids.forEach((id) => noChan.add(x.g.id + ":" + id)));
  const onDuty = shiftStore.shifts.map((s) => ({ s: s, ids: shiftStore.members(s.id) })).filter((x) => x.ids.length);
  const off = ocRoster().filter((m) => !shiftStore.shiftOf(m.id) || shiftStore.shiftOf(m.id).id === "sh_follow");
  return (
    <React.Fragment>
      <MHeader back title="On call" sub={enabled.length ? enabled.length + " of " + groups.length + " groups enabled · " + active.length + " paging now" : "All groups paused"}
        right={<div className="moc-head-r">
          <button className="m-icbtn moc-pend-btn" aria-label={"Planned changes, " + nPend} onClick={() => mSheet(<MOclPlannedSheet />)}>
            <MIcon name="calendar-clock" size={20} />{nPend > 0 && <span className="moc-pend-n data">{nPend}</span>}
          </button>
          <button className="m-icbtn" aria-label="On-call change log" onClick={() => mSheet(<MOcLogSheet />)}><MIcon name="history" size={20} /></button>
        </div>} />
      <div style={{ padding: "0 16px 10px" }}><div className="m-seg">
        <button className={seg === "now" ? "on" : ""} onClick={() => setSeg("now")}>Now</button>
        <button className={seg === "list" ? "on" : ""} onClick={() => setSeg("list")}>Duty list</button>
        {shiftsOn && <button className={seg === "shifts" ? "on" : ""} onClick={() => setSeg("shifts")}>Shifts</button>}
      </div></div>
      <PullScroll><div className="m-pad">
        {groups.length > 0 && enabled.length === 0 ? (
          <div className="moc-warn"><b>All on-call groups are paused.</b><span>No alarm leaves the facility, on any channel.</span></div>
        ) : aaOk ? (
          <div className="moc-ok"><MIcon name="shield-check" size={18} /><span>All alarms covered around the clock</span></div>
        ) : (
          <div className="moc-warn">
            <b>{!aa.groups.length ? "No group carries all alarms." : "All alarms uncovered"}</b>
            {aa.groups.length > 0 && <span className="data">{njOcGapText(aa.gaps)}</span>}
          </div>
        )}
        {enabled.length > 0 && (cov.noFirst.length + cov.reqEmpty.length) > 0 && (
          <div className="moc-warn">
            <b>Levels that reach nobody</b>
            <span>{cov.noFirst.map((g) => g.name + " · Priority 1").concat(cov.reqEmpty.map((x) => x.g.name + " · " + ocTierLabel(x.tier) + " (required)")).join(" · ")}</span>
          </div>
        )}
        {enabled.length > 0 && cov.unreachable.length > 0 && (
          <div className="moc-caution">
            <MIcon name="triangle-alert" size={16} />
            <span>{cov.unreachable.map((x) => x.ids.map((id) => ocMember(id).name).join(", ") + " · " + x.g.name + " · Priority 1 has no channel that reaches them").join(". ")}</span>
          </div>
        )}

        {seg === "now" && (
          <React.Fragment>
            {active.map((g) => (
              <React.Fragment key={g.id}>
                <div className="m-eyebrow">{g.name}</div>
                <div className="moc-sub">{ocPrio(g.minPriority).covers} · {ocAreaSummary(g)}</div>
                <div className="m-list">
                  {M_OCL_TIERS.map((t) => ((g.tiers && g.tiers[t]) || []).map((id) => <MOcCallRow key={t + id} id={id} tier={t} reach={mOcReachNow(id)} noChan={t === "p1" && noChan.has(g.id + ":" + id)} />))}
                  {!M_OCL_TIERS.some((t) => ((g.tiers && g.tiers[t]) || []).length) && <div className="m-lrow"><div className="m-lrow-main"><div className="m-lrow-s">No recipients. An alarm in this group reaches nobody.</div></div></div>}
                </div>
              </React.Fragment>
            ))}
            {!active.length && enabled.length > 0 && <MEmpty reason="empty" size="card" title="No paging window is open now" body="Only the 24/7 names below are reached right now." />}
            {b247.length > 0 && (
              <React.Fragment>
                <div className="m-eyebrow">24/7</div>
                <div className="moc-sub">Reached at every hour, outside the paging window too</div>
                <div className="m-list">
                  {b247.map((g) => g.tiers.b247.map((id) => <MOcCallRow key={g.id + id} id={id} tier="b247" reach />))}
                </div>
              </React.Fragment>
            )}
            {idle.length > 0 && <div className="m-de-help" style={{ margin: "12px 2px 0" }}>Outside their paging window now: {idle.map((g) => g.name + " (" + ocSchedLines(g)[0] + ")").join(", ")}.</div>}
          </React.Fragment>
        )}

        {seg === "list" && (
          <React.Fragment>
            {groups.map((g) => (
              <React.Fragment key={g.id}>
                <div className="m-eyebrow">{g.name} {!g.enabled && <span className="mbadge" style={{ background: "var(--slate-100)", color: "var(--slate-500)" }}>Paused</span>}</div>
                <div className="moc-sub">{ocSchedLines(g).join(" · ")} · {ocPrio(g.minPriority).covers}</div>
                <div className={"m-list moc-card" + (g.enabled ? "" : " off")}>
                  {M_OCL_TIERS.map((t) => <MOclLevel key={t} g={g} tier={t} />)}
                </div>
              </React.Fragment>
            ))}
            {!groups.length && <MEmpty reason="empty" size="card" title="No on-call groups" body="Groups are created in the control room, under Settings · On-call." />}
            {!ocCanEdit("p3") && <div className="m-de-help" style={{ margin: "12px 2px 0" }}><MIcon name="lock" size={12} /> Priority 3 is changed by a Supervisor.</div>}
          </React.Fragment>
        )}

        {seg === "shifts" && (
          <React.Fragment>
            {onDuty.map((x) => (
              <React.Fragment key={x.s.id}>
                <div className="m-eyebrow">{x.s.name}</div>
                <div className="moc-sub">{shSummary(x.s)}</div>
                <div className="m-list">
                  {x.ids.map((id) => (
                    <button key={id} className="m-lrow" onClick={() => mSheet(<MShiftSheet id={id} />)}>
                      <span className="m-lrow-ic" style={{ background: "var(--success-bg)", color: "var(--success-text)" }}><MIcon name={ocMember(id).kind === "phone" ? "smartphone" : "user-check"} size={18} /></span>
                      <div className="m-lrow-main"><div className="m-lrow-t">{ocMember(id).name}</div></div>
                      <MIcon name="chevron-right" size={18} />
                    </button>
                  ))}
                </div>
              </React.Fragment>
            ))}
            <div className="m-eyebrow">Off duty <span className="data" style={{ opacity: .7 }}>{off.length}</span></div>
            <div className="m-list">
              {off.map((m) => (
                <button key={m.id} className="m-lrow" onClick={() => mSheet(<MShiftSheet id={m.id} />)}>
                  <span className="m-lrow-ic"><MIcon name={m.kind === "phone" ? "smartphone" : "user"} size={18} /></span>
                  <div className="m-lrow-main"><div className="m-lrow-t">{m.name}</div><div className="m-lrow-s">Paged by nothing</div></div>
                  <MIcon name="chevron-right" size={18} />
                </button>
              ))}
              {!off.length && <div className="m-lrow"><div className="m-lrow-main"><div className="m-lrow-s">Everyone is on a shift.</div></div></div>}
            </div>
          </React.Fragment>
        )}
        <div className="m-de-help" style={{ margin: "12px 2px" }}>Groups, paging windows, channels, required levels and pausing are set in the control room.</div>
      </div></PullScroll>
    </React.Fragment>
  );
}

// kept for other callers (equipment Admin tab etc.)
function MOcPerson({ id }) {
  return <MOcCallRow id={id} tier="p1" reach={mOcReachNow(id)} />;
}

Object.assign(window, { MOnCallScreen, MShiftSheet, MOcPerson });
