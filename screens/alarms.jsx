// alarms.jsx — Alarm List: Historical + All Alarms

// Row fill coding follows the legacy Alarm Status Table: hue = state, lightness = priority.
// Rows carry it as data so the matrix stays in CSS (only the legacy skin paints rows; the modern
// and dark skins keep their faint row-crit / row-warn tint). Normal / shelved / out-of-service and
// every diagnostic row are unfilled, exactly as the spec has them.
const NJ_ALM_STATE = { Activated: "unack", Acknowledged: "ack", Returned: "rtn", unack: "unack", ack: "ack", returned: "rtn" };
function njAlmRow(stateOrEvent, level) {
  const s = NJ_ALM_STATE[stateOrEvent];
  if (!s || level === "diagnostic") return null;
  return { "data-almstate": s, "data-almlvl": level };
}

// ---- alarm detail drawer (row → right-side panel) ----
const alarmDrawerStore = {
  id: null, subs: new Set(),
  sub(f) { this.subs.add(f); return () => this.subs.delete(f); },
  snapshot() { return this.id; },
  open(id) { this.id = id; this.subs.forEach((f) => f()); },
  close() { this.id = null; this.subs.forEach((f) => f()); },
};
function useAlarmDrawer() { return React.useSyncExternalStore(alarmDrawerStore.sub.bind(alarmDrawerStore), alarmDrawerStore.snapshot.bind(alarmDrawerStore)); }
function openAlarmDrawer(id) { alarmDrawerStore.open(id); }

// deterministic recent-event trail for an alarm (display only)
function alarmDrawerEvents(row) {
  const seq = [];
  const analog = window.alarmIsAnalog && window.alarmIsAnalog(row);
  seq.push({ t: row.t !== "—" ? row.t : "recent", s: analog ? (row.alarm + ": threshold crossed") : (row.alarm + ": activated"), k: "act" });
  if (row.state === "ack") seq.push({ t: "+2 min", s: "Acknowledged · E. Sørensen", k: "info" });
  if (row.supp === "blocked") seq.push({ t: row.blockedAt || "+5 min", s: (row.auto ? "Blocked by logic" : "Blocked · " + (row.blockedBy || "operator")) + (row.blockReason ? " (" + row.blockReason + ")" : ""), k: "warn" });
  if (row.supp === "oos") seq.push({ t: row.oosAt || "+5 min", s: "Out of service · " + (row.oosBy || "operator") + (row.oosReason ? " (" + row.oosReason + ")" : ""), k: "warn" });
  seq.push({ t: "now", s: row.state === "returned" ? "Returned to normal" : "Standing " + (row.since ? njFmtAge(row.since) : "—"), k: "info" });
  return seq;
}

function AlarmDrawer() {
  const id = useAlarmDrawer();
  const hub = useAlarmHub();
  // focus moves into the drawer when it opens and back to what opened it when it closes
  const asideRef = React.useRef(null);
  React.useEffect(() => {
    if (!id) return;
    const opener = document.activeElement;
    const t = setTimeout(() => { const x = asideRef.current && asideRef.current.querySelector(".ad-x"); x && x.focus(); }, 30);
    const onKey = (e) => { if (e.key === "Escape" && !document.querySelector(".modal-scrim")) alarmDrawerStore.close(); };
    document.addEventListener("keydown", onKey);
    return () => { clearTimeout(t); document.removeEventListener("keydown", onKey); if (opener && opener.focus && document.contains(opener)) opener.focus(); };
  }, [id]);
  const row = id ? hub.rows.find((r) => r.id === id) : null;
  const open = !!row;
  const analog = row && window.alarmIsAnalog && window.alarmIsAnalog(row);
  return (
    <React.Fragment>
      {open && <div className="ad-scrim" onClick={() => alarmDrawerStore.close()} />}
      <aside ref={asideRef} className={"ad-drawer" + (open ? " open" : "")} aria-hidden={!open} {...(open ? {} : { inert: "" })} role="dialog" aria-label="Alarm detail">
        {row && (
          <React.Fragment>
            <div className="ad-head">
              <div className="ad-head-l">
                <div className="ad-badges"><Badge level={row.level} /><StateTag state={row.state} />{row.supp !== "none" && <SuppTag supp={row.supp} />}</div>
                <div className="ad-alarm">{row.alarm}</div>
                <div className="ad-sub"><span className="tag">{row.tag}</span> · <AreaLink area={row.area} tag={row.tag} /></div>
              </div>
              <button className="ad-x" title="Close (Esc)" aria-label="Close alarm detail" onClick={() => alarmDrawerStore.close()}><Icon name="x" size={20} /></button>
            </div>

            <div className="ad-body">
              <div className="ad-facts">
                <div className="ad-fact"><span className="ad-fact-l">First seen</span><span className="ad-fact-v data">{row.t}</span></div>
                <div className="ad-fact"><span className="ad-fact-l">Standing</span><span className="ad-fact-v data">{row.since ? njFmtAge(row.since) : "—"}{isStale(row) ? " · stale" : ""}</span></div>
                <div className="ad-fact"><span className="ad-fact-l">Priority</span><span className="ad-fact-v">{(SEV[row.level] || {}).label || row.level}</span></div>
                <div className="ad-fact"><span className="ad-fact-l">State</span><span className="ad-fact-v">{row.state}</span></div>
                {analog && row.meas && <div className="ad-fact"><span className="ad-fact-l">Measured</span><span className="ad-fact-v data">{row.meas.base} {row.meas.unit} <span className="tag">{row.meas.name} · {row.meas.tag}</span></span></div>}
                {row.supp === "blocked" && <div className="ad-fact"><span className="ad-fact-l">Blocked</span><span className="ad-fact-v">{row.auto ? "by logic" : (row.blockedBy || "operator")}{row.blockReason ? " (" + row.blockReason + ")" : ""}</span></div>}
                {row.supp === "oos" && <div className="ad-fact"><span className="ad-fact-l">Out of service</span><span className="ad-fact-v">{(row.oosBy || "operator")}{row.oosReason ? " (" + row.oosReason + ")" : ""}</span></div>}
              </div>

              {(() => { const rat = alarmRationale(row); if (!rat) return null; return (
                <React.Fragment>
                  <div className="ad-section-h ad-section-h-rat"><Icon name="clipboard-list" size={14} color="var(--slate-500)" /> Rationalized response
                    <span className="ad-rat-rt" title="Required operator response time (ISA-18.2)">{rat.responseTime}</span></div>
                  <div className="ad-rationale">
                    <div className="ad-rat-block"><span className="ad-rat-l">Consequence</span><p>{rat.consequence}</p></div>
                    <div className="ad-rat-block"><span className="ad-rat-l">Corrective action</span><p>{rat.action}</p></div>
                  </div>
                </React.Fragment>
              ); })()}

              <div className="ad-section-h">Event trail</div>
              <ol className="ad-timeline">
                {alarmDrawerEvents(row).map((e, i) => (
                  <li key={i} className={"ad-tl-item ad-tl-" + e.k}>
                    <span className="ad-tl-dot" /><span className="ad-tl-t data">{e.t}</span><span className="ad-tl-s">{e.s}</span>
                  </li>
                ))}
              </ol>
            </div>

            <div className="ad-foot">
              <button className="btn btn-secondary" onClick={() => njInvestigateAlarm(row)}><Icon name="line-chart" size={16} /> Investigate</button>
              {row.supp === "none" && row.state === "unack" && <button className="btn btn-primary" {...njGateProps("NJORD", "Acknowledge Alarms", "acknowledge alarms", () => njAckUndo(row.id))}><Icon name="check" size={16} /> Acknowledge</button>}
              {row.supp === "none" && row.state !== "unack" && (() => { const sh = njShelveRule(row); return (
                <button className="btn btn-secondary" title={sh.ok ? "Block this alarm so it stops annunciating" : sh.why} {...njGateProps("NJORD", "Block Alarms", "block alarms", () => openBlockDialog(row), !sh.ok)}><Icon name={sh.ok ? "ban" : "lock"} size={16} /> Block</button>
              ); })()}
              {row.supp === "blocked" && !row.auto && <button className="btn btn-primary" {...njGateProps("NJORD", "Block Alarms", "reactivate alarms", () => reactivateAlarms(row.id))}><Icon name="bell" size={16} /> Reactivate</button>}
              {row.supp === "oos" && <button className="btn btn-primary" {...njGateProps("NJORD", "Deactivate Alarms", "return alarms to service", () => restoreAlarms(row.id))}><Icon name="bell" size={16} /> Return to service</button>}
            </div>
          </React.Fragment>
        )}
      </aside>
    </React.Fragment>
  );
}

function AlarmTabs({ active }) {
  // Deactivated sits second: the start-of-shift check is "what is new, and what was recently
  // turned off" (operator feedback, Nov 2026), so it moved up from fifth.
  const tabs = ["Active", "Deactivated", "All alarms", "Historical", "Statistics"].concat(window.njViewing && njViewing() ? [] : ["Rationalization"]);
  return <NjTabs variant="page" label="Alarm pages" items={tabs} value={active === "Rationalization" && tabs.indexOf(active) < 0 ? "Active" : active} onChange={(t) => window.__njAlarmTab && window.__njAlarmTab(t)} />;
}

// Renders the event it is GIVEN — the old two-way branch printed "Returned" for anything that
// was not "Activated", which silently mislabelled acknowledgements.
const NJ_EVT_DOT = { Activated: null, Acknowledged: "var(--slate-400)", Returned: "var(--slate-400)" };
function EventPill({ event, level }) {
  if (event === "Activated") {
    const s = SEV[level] || SEV.high;
    return <span className="evt"><span className="statusdot" style={{ background: s.dot }} /> Activated</span>;
  }
  return <span className={"evt " + (event === "Acknowledged" ? "acked" : "returned")}>
    <span className="statusdot" style={{ background: NJ_EVT_DOT[event] || "var(--slate-400)" }} /> {event}
  </span>;
}

// HIST now lives in lib/alarm-log.jsx (shared with the mobile alarm log).

// alarmMatch now lives in lib/alarm-log.jsx (shared with the mobile alarm log).

function AlarmHistoricalScreen() {
  const [q, setQ] = React.useState("");
  const hl = useAlarmHighlight();
  const [range, setRange] = React.useState(() => [new Date(2026, 2, 3).getTime(), new Date(2026, 2, 5).getTime()]);
  const inRange = (r) => { const t = njDmyToMs(r.t); return !isNaN(t) && t >= range[0] && t <= range[1]; };
  const rows = HIST.filter((r) => alarmMatch(r, q) && inRange(r));
  const pg = window.usePaged(rows, 25);
  return (
    <AppShell active="alarms" title="Alarms" crumbs={["Historical"]} statusLevel="critical" scope="facility">
      <div className="pagehead">
        <div className="pagehead-row">
          <div className="pagehead-right"><AlarmTabs active="Historical" /></div>
        </div>
      </div>

      <div className="card">
        <div className="filterbar">
          <div className="field">
            <Icon name="search" size={16} color="var(--slate-400)" />
            <input placeholder="Filter alarms…" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <span className="fbar-div" />
          <span className="fbar-group">
            <span className="lbl"><Icon name="calendar" size={16} color="var(--slate-500)" /> Time period</span>
            <NjRange from={range[0]} to={range[1]} onChange={(a, b) => setRange([a, b])} />
          </span>
          <div style={{ marginLeft: "auto", display: "flex", gap: 10 }}>
            <ExportMenu name="alarm history" data={() => ({ cols: ["Date / time", "Area", "Tag", "Alarm", "Event", "Priority", "User"], rows: rows.map((r) => [r.t, r.area, r.tag, r.alarm, r.event, (SEV[r.level] || {}).label || r.level, r.user]) })} />
          </div>
        </div>
        <div className="tbl-scroll">
        <table className="tbl tbl-striped tbl-compact">
          <thead>
            <tr>
              <Th>Date / time</Th><Th>Area</Th><Th>Tag</Th><Th>Alarm</Th>
              <Th>Event</Th><Th>Priority</Th><Th>Comment</Th><Th>User</Th>
              <th style={{ textAlign: "right" }}>Trend</th>
            </tr>
          </thead>
          <tbody>
            {pg.rows.map((r, i) => (
              <tr key={i} {...njAlmRow(r.event, r.level)} className={r.event === "Activated" ? (r.level === "critical" ? "row-crit" : "row-warn") : r.event === "Acknowledged" ? "row-ack" : "row-rtn"}>
                <td><span className="data td-strong">{r.t}</span></td>
                <td><AreaLink area={r.area} tag={r.tag} /></td>
                <td><span className="tag">{r.tag}</span></td>
                <td className="td-strong">{r.alarm}</td>
                <td><EventPill event={r.event} level={r.level} /></td>
                <td><Badge level={r.level} /></td>
                <td><span className="caption">—</span></td>
                <td><span className="small">{r.user}</span></td>
                <td style={{ textAlign: "right" }}><InvBtn row={Object.assign({}, r, { id: "H" + i, supp: "none", state: "returned" })} /></td>
              </tr>
            ))}
            {rows.length === 0 && (
              <NjEmptyRow colSpan={9} reason={q.trim() ? "search" : "filtered"}
                title={q.trim() ? "No events match “" + q.trim() + "”" : "No events in " + njRangeLabel(range[0], range[1], true)}
                action={q.trim() ? <button className="btn btn-secondary btn-sm" onClick={() => setQ("")}>Clear search</button> : null} />
            )}
          </tbody>
        </table>
        </div>
        <window.PageFoot pg={pg} noun="events" extra={njRangeLabel(range[0], range[1], true)} />
      </div>
    </AppShell>
  );
}

// Severity filter order — highest priority first (Critical → Diagnostic), consistent with
// RATN_PRIOS / STAT_LEGEND / the SEV scale, so the most important alarm reads first (left→right).
const PRIO_FILTERS = [
  { label: "Critical", level: "critical" },
  { label: "High", level: "high" },
  { label: "Medium", level: "medium" },
  { label: "Low", level: "low" },
  { label: "Diagnostic", level: "diagnostic" },
];

// THE priority filter (Active, All Alarms, Statistics, Rationalization). Multi-select: pick one or
// more priorities; none picked = all. value is an array of levels. levels/labels can be overridden.
function njPrioList(v) { return v == null ? [] : [].concat(v); }
function PriorityChips({ value, onChange, counts, levels }) {
  const list = njPrioList(value);
  const opts = levels || PRIO_FILTERS;
  const toggle = (l) => onChange(list.includes(l) ? list.filter((x) => x !== l) : opts.map((o) => o.level).filter((x) => x === l || list.includes(x)));
  return (
    <span className="chips" role="group" aria-label="Priority">
      {opts.map((p) => {
        const on = list.includes(p.level);
        return (
          <button key={p.level} className={"chip chip-btn" + (on ? " chip-on" : "")} aria-pressed={on}
            onClick={() => toggle(p.level)} title={on ? "Remove " + p.label + " from the filter" : "Include " + p.label}>
            <span className="cdot" style={{ background: (SEV[p.level] || SEV.low).dot }} /> {p.label}
            {counts && <span className="chip-n data">{(counts[p.level] || 0).toLocaleString("nb-NO")}</span>}
          </button>
        );
      })}
      {list.length > 0 && <button className="linkbtn" style={{ marginLeft: 2 }} onClick={() => onChange([])}>Clear</button>}
    </span>
  );
}
function njPrioLabel(v) { return njPrioList(v).map((l) => (PRIO_FILTERS.find((p) => p.level === l) || { label: l }).label).join(" + "); }

// row-selection model shared by the interactive alarm tables
function useRowSelection() {
  const [sel, setSel] = React.useState(() => new Set());
  return {
    sel,
    has: (id) => sel.has(id),
    toggle: (id) => setSel((p) => { const n = new Set(p); n.has(id) ? n.delete(id) : n.add(id); return n; }),
    setAll: (ids, on) => setSel(() => (on ? new Set(ids) : new Set())),
    clear: () => setSel(new Set()),
    size: sel.size,
  };
}

// dark bulk-action bar that appears when ≥1 row is selected
function BulkBar({ count, onClear, children }) {
  if (!count) return null;
  return (
    <div className="bulkbar">
      <Icon name="check-square" size={16} color="#fff" />
      <span className="bb-count">{count} selected</span>
      <span className="bb-spacer" />
      {children}
      <button className="bb-btn ghost" onClick={onClear}>Clear</button>
    </div>
  );
}

// alarm text + operator comment (rationalization note) shown when the alarm is active
function AlarmCell({ row }) {
  return (
    <div className="al-cell">
      <button className="al-cell-txt al-cell-btn" title="View alarm detail" onClick={(e) => { e.stopPropagation(); openAlarmDrawer(row.id); }}>{row.alarm}</button>
      {row.comment ? (
        <span className="al-note" title={row.comment}>
          {/* one line: the full guidance is in the tooltip and the alarm drawer */}
          <Icon name="message-square-text" size={12} /> <span className="al-note-t">{row.comment}</span>
        </span>
      ) : null}
    </div>
  );
}

// per-row "investigate" button → opens the trend centered on the alarm event
function InvBtn({ row }) {
  return (
    <button className="icnact act-inv icnact-icon" aria-label={"Trend " + row.tag} title="Open the trend at the moment this alarm went off"
      onClick={(e) => { e.stopPropagation(); njInvestigateAlarm(row); }}><Icon name="line-chart" size={14} /></button>
  );
}

// per-row action buttons. variant: "active" (Ack/Block/OOS) | "blocked" | "oos"
function RowActions({ row }) {
  const supp = row.supp;
  const details = <button className="icnact act-details" title="Alarm details" aria-label={"Alarm details " + row.tag} onClick={(e) => { e.stopPropagation(); openAlarmDrawer(row.id); }}><Icon name="panel-right-open" size={14} /></button>;
  if (supp === "blocked") {
    if (row.auto) return <span className="row-actions">{details}<InvBtn row={row} /><span className="caption">Logic-controlled</span></span>;
    return (
      <span className="row-actions">
        {details}
        <InvBtn row={row} />
        <button className="icnact act-ack" title="Unblock this alarm and return it to the active list" aria-label={"Reactivate " + row.tag} {...njGateProps("NJORD", "Block Alarms", "reactivate alarms", () => reactivateAlarms(row.id))}><Icon name="bell" size={14} /> Reactivate</button>
      </span>
    );
  }
  if (supp === "oos") {
    return (
      <span className="row-actions">
        {details}
        <InvBtn row={row} />
        <button className="icnact act-ack" title="Return alarm to service" aria-label={"Return to service " + row.tag} {...njGateProps("NJORD", "Deactivate Alarms", "return alarms to service", () => restoreAlarms(row.id))}><Icon name="bell" size={14} /> Return to service</button>
      </span>
    );
  }
  return (
    <span className="row-actions">
      {details}
      <InvBtn row={row} />
      <button className="icnact act-ack" title={row.state === "unack" ? "Acknowledge" : "Already acknowledged"} aria-label={"Ack " + row.tag}
        {...njGateProps("NJORD", "Acknowledge Alarms", "acknowledge alarms", () => njAckUndo(row.id), row.state !== "unack")}><Icon name="check" size={14} /> Ack</button>
      {(() => { const sh = njShelveRule(row); return (
        <button className="icnact" title={sh.ok ? "Block this alarm so it stops annunciating" : sh.why} aria-label={"Block " + row.tag}
          {...njGateProps("NJORD", "Block Alarms", "block alarms", () => openBlockDialog(row), !sh.ok)}><Icon name={sh.ok ? "ban" : "lock"} size={14} /> Block</button>
      ); })()}
      <button className="icnact act-disable" aria-label={"OOS " + row.tag + ", out of service"} title="Take out of service during maintenance" {...njGateProps("NJORD", "Deactivate Alarms", "take alarms out of service", () => openOosDialog(row))}><Icon name="wrench" size={14} /> OOS</button>
    </span>
  );
}

// ---- Block dialog: turn an alarm off so it stops annunciating, with optional auto-reactivate ----
// Gated by njShelveRule (Alarm Philosophy ch. 5): critical alarms can never be blocked, and an
// alarm the master record marks Allow shelving = No cannot be blocked either. When nothing in the
// selection may be blocked the dialog refuses and offers the sanctioned alternative instead —
// out of service, which is administrative, attributed and has no timer.
function BlockRefusal({ rows, onDone }) {
  const crit = rows.filter((r) => r.level === "critical");
  const rec = rows.filter((r) => r.level !== "critical");
  return (
    <Dialog width={480}>
      <DlgHeader icon="lock" name={rows.length > 1 ? "These alarms cannot be blocked" : "This alarm cannot be blocked"} onClose={closeDialog} />
      <div className="shelve-body">
        <div className="shelve-deny">
          <Icon name="shield" size={16} color="var(--critical-text)" />
          <div>
            {crit.length > 0 && <p><b>{crit.length === 1 ? "Critical priority." : crit.length + " critical alarms."}</b> Blocking a critical alarm is not permitted per Alarm Philosophy ch. 5, ISA-18.2 §11.</p>}
            {rec.length > 0 && <p><b>{rec.length === 1 ? "Not permitted by the master record." : rec.length + " alarms are not permitted by the master record."}</b> Allow blocking is set to No during rationalization. Change it there, with a reason, before blocking here.</p>}
          </div>
        </div>
        <ul className="shelve-denylist">
          {rows.slice(0, 6).map((r) => (
            <li key={r.id}><Badge level={r.level} /> <span className="alarm-txt">{r.alarm}</span> <span className="tag">{r.tag}</span></li>
          ))}
          {rows.length > 6 && <li className="caption">+ {rows.length - 6} more</li>}
        </ul>
        <div className="shelve-note"><Icon name="info" size={14} color="var(--slate-400)" /> <span>If the instrument is faulty or under maintenance, take the alarm <b>out of service</b> instead: it stays deactivated under administrative control, with a work order and an owner, until it is manually returned.</span></div>
      </div>
      <div className="dlg-foot">
        <button className="btn btn-secondary" onClick={closeDialog}>Cancel</button>
        <button className="btn btn-primary" {...njGateProps("NJORD", "Deactivate Alarms", "take alarms out of service", () => { closeDialog(); setTimeout(() => openOosDialog(rows, onDone), 0); })}><Icon name="wrench" size={16} /> Take out of service</button>
      </div>
    </Dialog>
  );
}

function BlockDialog({ rows, ids, label, onDone, denied }) {
  const [mins, setMins] = React.useState(0);
  const [reason, setReason] = React.useState(BLOCK_REASONS[0]);
  return (
    <Dialog width={480}>
      <DlgHeader icon="ban" name={ids.length > 1 ? "Block alarms" : "Block alarm"} onClose={closeDialog} />
      <div className="shelve-body">
        <div className="shelve-target"><Icon name="ban" size={16} color="var(--slate-500)" /> <span className="alarm-txt">{label}</span></div>
        {denied > 0 && (
          <div className="shelve-partial">
            <Icon name="shield" size={14} color="var(--warning-text)" />
            <span><b>{denied} of {denied + ids.length}</b> cannot be blocked (critical priority, or Allow blocking = No on the master record) and will stay active.
              <button className="linkbtn" {...njGateProps("NJORD", "Deactivate Alarms", "take alarms out of service", () => { closeDialog(); setTimeout(() => openOosDialog(rows.filter((r) => !njShelveRule(r).ok), onDone), 0); })}>Take those out of service</button></span>
          </div>
        )}
        <div>
          <span className="shelve-field-lbl" id="blk-dur-l">Reactivate</span>
          <div className="shelve-durations" role="radiogroup" aria-labelledby="blk-dur-l">
            {BLOCK_DURATIONS.map((d) => (
              <button key={d.mins} role="radio" aria-checked={mins === d.mins} className={"shelve-dur" + (mins === d.mins ? " on" : "")} onClick={() => setMins(d.mins)}>{d.label}</button>
            ))}
          </div>
        </div>
        <div>
          <span className="shelve-field-lbl" id="blk-rsn-l">Reason <span className="req">required</span></span>
          <div className="shelve-reasons" role="radiogroup" aria-labelledby="blk-rsn-l" aria-required="true">
            {BLOCK_REASONS.map((r) => (
              <button key={r} role="radio" aria-checked={reason === r} className={"shelve-reason" + (reason === r ? " on" : "")} onClick={() => setReason(r)}><span className="rdot" /> {r}</button>
            ))}
          </div>
        </div>
        <div className="shelve-note"><Icon name="info" size={14} color="var(--slate-400)" /> <span>Blocked alarms are turned off and removed from the active list until reactivated. Set an auto-reactivate time above so a block is not forgotten.</span></div>
      </div>
      <div className="dlg-foot">
        <button className="btn btn-secondary" onClick={closeDialog}>Cancel</button>
        <button className="btn btn-primary" onClick={() => { blockAlarms(ids, reason, mins); onDone && onDone(); closeDialog(); }}>Block{ids.length > 1 ? ` (${ids.length})` : ""}</button>
      </div>
    </Dialog>
  );
}
function openBlockDialog(target, onDone) {
  if (!njGate("NJORD", "Block Alarms", "block alarms")) return;
  const rows = (Array.isArray(target) ? target : [target]).filter(Boolean);
  if (!rows.length) return;
  const split = njShelveSplit(rows);
  if (!split.ok.length) { openDialog(<BlockRefusal rows={split.no} onDone={onDone} />); return; }
  const ids = split.ok.map((r) => r.id);
  const label = rows.length > 1 ? `${ids.length} alarm${ids.length > 1 ? "s" : ""}` : `${rows[0].alarm} · ${rows[0].tag}`;
  openDialog(<BlockDialog rows={rows} ids={ids} label={label} denied={split.no.length} onDone={onDone} />);
}

// ---- Out-of-service dialog (ISA-18.2 §11.8): administrative suppression for maintenance ----
function OosDialog({ ids, label, onDone }) {
  const [reason, setReason] = React.useState("");
  return (
    <Dialog width={460}>
      <DlgHeader icon="wrench" name="Take out of service" onClose={closeDialog} />
      <div className="shelve-body">
        <div className="shelve-target"><Icon name="wrench" size={16} color="var(--slate-500)" /> <span className="alarm-txt">{label}</span></div>
        <div>
          <label className="shelve-field-lbl" htmlFor="oos-rsn">Reason / work order <span className="req">required</span></label>
          <input id="oos-rsn" aria-required="true" maxLength={NJ_MAX.reason} className="oos-input" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Sensor swap: work order WO-4471" autoFocus />
        </div>
        <div className="shelve-note"><Icon name="alert-triangle" size={14} color="var(--warning)" /> <span>Stays deactivated until manually returned: there is no automatic timeout. Manage via management of change.</span></div>
      </div>
      <div className="dlg-foot">
        <button className="btn btn-secondary" onClick={closeDialog}>Cancel</button>
        <button className="btn btn-danger" disabled={!reason.trim()} title={reason.trim() ? undefined : "Enter a reason or work order"}
          onClick={() => { njOosUndo(ids, reason.trim()); onDone && onDone(); closeDialog(); }}>Take out of service</button>
      </div>
    </Dialog>
  );
}
function openOosDialog(target, onDone) {
  if (!njGate("NJORD", "Deactivate Alarms", "take alarms out of service")) return;
  const arr = Array.isArray(target) ? target : [target];
  const ids = arr.map((r) => (typeof r === "string" ? r : r.id));
  const label = arr.length > 1 ? `${ids.length} selected alarm${ids.length > 1 ? "s" : ""}` : `${arr[0].alarm} · ${arr[0].tag}`;
  openDialog(<OosDialog ids={ids} label={label} onDone={onDone} />);
}

// shared bulk actions for the Active / All Alarms tables
// Every acknowledge in the app goes through njAckUndo: it reports what it actually silenced and
// offers Undo. An acknowledge is a silence, and the only action here that must be reversible.
// Mirrors the mobile surface exactly (MOBILE_AUDIT C3) — don't ack via ackAlarms() directly.
function njAckUndo(ids) {
  const done = ackAlarms(ids);
  if (!done.length) return;
  njToast(done.length === 1 ? "1 alarm acknowledged" : done.length + " alarms acknowledged",
    "Undo", () => unackAlarms(done));
}

// Out of service reports what it did and offers Undo, like acknowledge (the row leaves the list).
function njOosUndo(ids, reason) {
  const list = [].concat(ids).filter((id) => { const r = alarmHub.rows.find((x) => x.id === id); return r && r.supp === "none"; });
  outOfServiceAlarms(list, reason);
  const done = list.filter((id) => { const r = alarmHub.rows.find((x) => x.id === id); return r && r.supp === "oos"; });
  if (!done.length) return;
  njToast((done.length === 1 ? "1 alarm" : done.length + " alarms") + " taken out of service · listed under Deactivated", "Undo", () => restoreAlarms(done));
}

function AlarmBulkActions({ rows, sel, selVisible }) {
  const selUnack = rows.filter((r) => sel.has(r.id) && r.state === "unack").map((r) => r.id);
  const selRows = rows.filter((r) => sel.has(r.id));
  const blockable = selRows.filter((r) => njShelveRule(r).ok).length;
  const doBulk = (fn, ids) => { fn(ids); sel.clear(); };
  return (
    <BulkBar count={selVisible.length} onClear={sel.clear}>
      <button className="bb-btn" {...njGateProps("NJORD", "Acknowledge Alarms", "acknowledge alarms", () => doBulk(njAckUndo, selUnack), !selUnack.length)}><Icon name="check" size={14} /> Acknowledge{selUnack.length ? ` (${selUnack.length})` : ""}</button>
      <button className="bb-btn" title={blockable === selRows.length ? "Block the selected alarms" : `${selRows.length - blockable} of ${selRows.length} may not be blocked`}
        {...njGateProps("NJORD", "Block Alarms", "block alarms", () => openBlockDialog(selRows, sel.clear), !blockable)}><Icon name="ban" size={14} /> Block{blockable !== selRows.length ? ` (${blockable})` : ""}</button>
      <button className="bb-btn" {...njGateProps("NJORD", "Deactivate Alarms", "take alarms out of service", () => openOosDialog(selRows, sel.clear))}><Icon name="wrench" size={14} /> Out of service</button>
    </BulkBar>
  );
}

// Default order of the Active list: STATE GROUP first, then priority, then newest. Priority-first
// was rejected on the scaling case: with many acknowledged Criticals standing, a fresh
// unacknowledged High fell below all of them — out of view, though it is the one row nobody
// has answered yet. An acknowledged alarm has an owner; a returned-unacknowledged one is
// housekeeping (the condition cleared). Within each group priority still rules. Matches the
// annunciator ribbon, which is the unacknowledged group alone in the same order.
const ALM_GRP = [
  { id: "unack", label: "Unacknowledged", hint: "Active, not yet responded to" },
  { id: "ack", label: "Acknowledged", hint: "Active, being handled" },
  { id: "returned", label: "Returned to normal", hint: "Condition cleared, waiting for acknowledgement" },
];
const ALM_GRP_RANK = { unack: 0, ack: 1, returned: 2 };
const ALM_PRIO_RANK = { critical: 0, high: 1, medium: 2, low: 3, diagnostic: 4 };
// time from the displayed timestamp (dd/mm/yyyy hh:mm:ss) so the order never contradicts the
// Date / time column; `since` is only a fallback (the fixture's `since` values drift from `t`)
function almTs(r) {
  const m = /^(\d{2})[./](\d{2})[./](\d{4}) (\d{2}):(\d{2}):(\d{2})/.exec(r.t || "");
  if (m) return Date.UTC(+m[3], +m[2] - 1, +m[1], +m[4], +m[5], +m[6]);
  return r.since == null ? -Infinity : -r.since * 3600e3;
}
const almSince = (r) => -almTs(r);
function almDefaultCmp(a, b) {
  return ((ALM_GRP_RANK[a.state] ?? 9) - (ALM_GRP_RANK[b.state] ?? 9))
    || ((ALM_PRIO_RANK[a.level] ?? 9) - (ALM_PRIO_RANK[b.level] ?? 9))
    || (almSince(a) - almSince(b));
}
// column sorts; ties fall back to the default order so equal keys never shuffle
const ALM_COL_CMP = {
  t: (a, b) => almSince(b) - almSince(a),
  area: (a, b) => String(a.area).localeCompare(String(b.area)),
  tag: (a, b) => String(a.tag).localeCompare(String(b.tag)),
  alarm: (a, b) => String(a.alarm).localeCompare(String(b.alarm)),
  level: (a, b) => (ALM_PRIO_RANK[a.level] ?? 9) - (ALM_PRIO_RANK[b.level] ?? 9),
  state: (a, b) => (ALM_GRP_RANK[a.state] ?? 9) - (ALM_GRP_RANK[b.state] ?? 9),
};
// toolbar Sort picker: presets over the same `sort` state the column headers drive
const ALM_SORT_OPTS = [
  { id: "default", label: "Default order", s: null },
  { id: "t-desc", label: "Time · newest first", s: { k: "t", dir: -1 } },
  { id: "t-asc", label: "Time · oldest first", s: { k: "t", dir: 1 } },
  { id: "state", label: "State", s: { k: "state", dir: 1 } },
  { id: "level", label: "Priority", s: { k: "level", dir: 1 } },
];
const almSortId = (s) => !s ? "default" : s.k === "t" ? (s.dir === -1 ? "t-desc" : "t-asc") : (s.k === "state" || s.k === "level") && s.dir === 1 ? s.k : "custom";
const ALM_COL_LBL = { t: "Date / time", area: "Area", tag: "Tag", alarm: "Alarm", level: "Priority", state: "State" };
function SortTh({ k, sort, onSort, children }) {
  const on = sort && sort.k === k;
  return (
    <th className="sortable" onClick={() => onSort(k)} tabIndex={0}
      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onSort(k); } }} aria-sort={on ? (sort.dir === 1 ? "ascending" : "descending") : "none"}
      title={on ? (sort.dir === 1 ? "Sorted ascending · click for descending" : "Sorted descending · click for default order") : "Sort by " + ALM_COL_LBL[k]}>
      <span className="th-in">{children} <Icon name={on ? (sort.dir === 1 ? "chevron-up" : "chevron-down") : "chevrons-up-down"} size={12} color={on ? "var(--primary)" : "var(--slate-400)"} /></span>
    </th>
  );
}

function ActiveAlarmsScreen({ filter = null }) {
  const hub = useAlarmHub();
  const [sort, setSort] = React.useState(null);
  // asc → desc → default order
  const onSort = (k) => setSort((s) => (!s || s.k !== k ? { k, dir: 1 } : s.dir === 1 ? { k, dir: -1 } : null));
  const sel = useRowSelection();
  const hl = useAlarmHighlight();
  const [q, setQ] = React.useState("");
  const prios = njPrioList(filter);
  const setFilter = (lv) => window.__njAlarmTab && window.__njAlarmTab("Active", lv && lv.length ? lv : null);
  const [st, setSt] = React.useState(null);
  const counts = alarmCounts();
  const active = hub.rows.filter(isActiveAlarm);
  const fLabel = prios.length ? njPrioLabel(prios) : null;
  // STATE filter. A returned-to-normal alarm was already in this table (isActiveAlarm keeps
  // anything not "normal"), but the only way to find one was to read the STATE column row by
  // row — so the philosophy's "returned but unacknowledged" had no door. Counts are read from
  // the set the OTHER filters allow, so a count can never contradict the click.
  const base = (prios.length ? active.filter((r) => prios.includes(r.level)) : active).filter((r) => alarmMatch(r, q));
  const stCounts = { unack: 0, returned: 0, ack: 0 };
  base.forEach((r) => { if (stCounts[r.state] != null) stCounts[r.state]++; });
  const rows = (st ? base.filter((r) => r.state === st) : base).slice()
    .sort(sort ? (a, b) => (ALM_COL_CMP[sort.k](a, b) * sort.dir) || almDefaultCmp(a, b) : almDefaultCmp);
  const pgA = window.usePaged(rows, 100, { key: "nj_alm_active_rows_v1" });   // "Show 100 rows" was a dead span
  // group headers only in the default order and only when more than one group is on screen
  const grouped = !sort && !st;
  const grpN = {}; rows.forEach((r) => { grpN[r.state] = (grpN[r.state] || 0) + 1; });
  const stWord = { unack: "are unacknowledged", returned: "have returned to normal", ack: "are acknowledged" }[st];
  const visibleIds = rows.map((r) => r.id);
  const selVisible = visibleIds.filter((id) => sel.has(id));
  const allOn = visibleIds.length > 0 && selVisible.length === visibleIds.length;

  return (
    <AppShell active="alarms" title="Alarms" crumbs={prios.length ? ["Active", fLabel] : ["Active"]} statusLevel={counts.critical ? "critical" : counts.high ? "high" : "ok"} scope="facility">
      <div className="pagehead">
        <div className="pagehead-row">
          <div>
            <p className="pagehead-sub">{counts.total} standing · {counts.critical} critical · {counts.high} high · {counts.unack} unacknowledged{counts.stale ? ` · ${counts.stale} stale` : ""}</p>
          </div>
          <div className="pagehead-right"><AlarmTabs active="Active" /></div>
        </div>
      </div>

      <div className="card">
        <div className="filterbar">
          <div className="field" style={{ minWidth: 200, maxWidth: 240 }}>
            <Icon name="search" size={16} color="var(--slate-400)" />
            <input placeholder="Filter alarms…" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <span className="fbar-div" />
          <span className="fbar-group">
            <span className="lbl"><Icon name="sliders-horizontal" size={16} color="var(--slate-500)" /> Priority</span>
            <PriorityChips value={filter} onChange={setFilter} counts={counts} />
          </span>
          <span className="fbar-div" />
          <span className="fbar-group">
            <span className="lbl"><Icon name="activity" size={16} color="var(--slate-500)" /> State</span>
            <span className="chips">
              {[{ id: "unack", label: "Unacknowledged" }, { id: "returned", label: "Returned to normal" }, { id: "ack", label: "Acknowledged" }].map((s) => (
                <button key={s.id} className={"chip chip-btn" + (st === s.id ? " chip-on" : "")}
                  onClick={() => setSt(st === s.id ? null : s.id)}
                  title={st === s.id ? "Clear filter" : s.id === "returned" ? "The condition cleared itself. The alarm stays listed until someone acknowledges it" : "Show only " + s.label.toLowerCase()}>
                  {s.label}<span className="chip-n data">{stCounts[s.id]}</span>
                </button>
              ))}
            </span>
          </span>
          <span className="fbar-div" />
          <span className="fbar-group">
            <span className="lbl"><Icon name="arrow-up-down" size={16} color="var(--slate-500)" /> Sort</span>
            <select className="nj-select" aria-label="Sort alarms" value={almSortId(sort)}
              onChange={(e) => { const o = ALM_SORT_OPTS.find((x) => x.id === e.target.value); if (o) setSort(o.s); }}>
              {ALM_SORT_OPTS.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
              {almSortId(sort) === "custom" && <option value="custom">{ALM_COL_LBL[sort.k]} · {sort.dir === 1 ? "ascending" : "descending"}</option>}
            </select>
          </span>
          {/* live operator load (ch. 11): the count that says whether this is a busy shift or a
              flood. The threshold is the one number the alarm philosophy states. */}
          {(() => {
            const thr = (njAlarmTargets.data.flood10 || 10);
            const in10 = active.filter((r) => r.since != null && r.since <= 1 / 6).length;
            const inHr = active.filter((r) => r.since != null && r.since <= 1).length;
            const flood = in10 > thr;
            return (
              <React.Fragment>
                <span className="fbar-div" />
                <button className={"al-rate" + (flood ? " flood" : "")} onClick={() => window.__njAlarmTab && window.__njAlarmTab("Statistics")}
                  title={in10 + " alarms in the last 10 min, " + inHr + " in the last hour. Flood above " + thr + " / 10 min. Opens Statistics."}>
                  <Icon name="activity" size={14} />
                  <span className="al-rate-lbl">Alarm rate</span>
                  <span className="al-rate-v data">{in10}</span><span className="al-rate-u">/ 10 min</span>
                  <span className="al-rate-sep" />
                  <span className="al-rate-v data">{inHr}</span><span className="al-rate-u">/ 1 h</span>
                  {flood && <span className="al-rate-flood">FLOOD</span>}
                  <Icon name="chevron-right" size={14} />
                </button>
              </React.Fragment>
            );
          })()}
          <div style={{ marginLeft: "auto" }}>
            <button className="btn btn-secondary"
              {...njGateProps("NJORD", "Acknowledge Alarms", "acknowledge alarms", () => {
                if (!njGate("NJORD", "Acknowledge Alarms", "acknowledge alarms")) return;
                const ids = rows.filter((r) => r.state === "unack").map((r) => r.id);
                openDialog(<ConfirmDialog title={"Acknowledge all " + ids.length + " alarms?"}
                  danger
                  message="Alarms still in alarm condition stay in the active list. Undo is offered for a few seconds afterwards."
                  confirmLabel={"Acknowledge " + ids.length} onConfirm={() => njAckUndo(ids)} />);
              }, !rows.some((r) => r.state === "unack"))}>
              <Icon name="check-check" size={16} /> Acknowledge all
            </button>
          </div>
        </div>

        <AlarmBulkActions rows={rows} sel={sel} selVisible={selVisible} />

        <div className="tbl-scroll">
        <table className="tbl tbl-striped tbl-compact">
          <thead>
            <tr>
              <th style={{ width: 40 }}><Check label="Select all shown" on={allOn} indeterminate={selVisible.length > 0 && !allOn} onClick={() => sel.setAll(visibleIds, !allOn)} /></th>
              <SortTh k="t" sort={sort} onSort={onSort}>Date / time</SortTh><SortTh k="area" sort={sort} onSort={onSort}>Area</SortTh>
              <SortTh k="tag" sort={sort} onSort={onSort}>Tag</SortTh><SortTh k="alarm" sort={sort} onSort={onSort}>Alarm</SortTh>
              <SortTh k="level" sort={sort} onSort={onSort}>Priority</SortTh><SortTh k="state" sort={sort} onSort={onSort}>State</SortTh>
              <th style={{ textAlign: "right" }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {pgA.rows.map((r, i) => (
              <React.Fragment key={r.id}>
              {grouped && (i === 0 || pgA.rows[i - 1].state !== r.state) && (() => { const g = ALM_GRP.find((x) => x.id === r.state); return g ? (
                <tr className="al-grp"><td colSpan={8}><span className="al-grp-in"><span className="al-grp-l">{g.label}</span><span className="al-grp-n data">{grpN[r.state]}</span><span className="al-grp-h">{g.hint}</span></span></td></tr>
              ) : null; })()}
              <tr {...njAlmRow(r.state, r.level)} className={(sel.has(r.id) ? "row-sel " : "") + (hl.includes(r.id) ? "row-hl " : "") + (r.state === "unack" && r.level === "critical" ? "row-crit" : r.state === "unack" && r.level === "high" ? "row-warn" : "")}>
                <td><Check on={sel.has(r.id)} onClick={() => sel.toggle(r.id)} label={"Select alarm " + r.tag} /></td>
                <td><span className="data td-strong">{r.t}</span>{isStale(r) && <span className="stale-pill" title={`Standing ${njFmtAge(r.since)}: exceeds 24 h`}><Icon name="clock" size={12} /> STALE</span>}</td>
                <td><AreaLink area={r.area} tag={r.tag} strong /></td>
                <td><span className="tag">{r.tag}</span></td>
                <td><AlarmCell row={r} /></td>
                <td><Badge level={r.level} /></td>
                <td><StateTag state={r.state} /></td>
                <td><RowActions row={r} /></td>
              </tr>
              </React.Fragment>
            ))}
            {rows.length === 0 && (
              /* `resolved` may ONLY be used when nothing is narrowing the list. With a query, a
                 state chip or a
                 priority filter active, an empty table means "hidden", not "healthy" — claiming
                 the plant has no standing alarms while 18 are filtered out is the single most
                 dangerous thing this component could say. */
              <NjEmptyRow colSpan={8}
                reason={q.trim() ? "search" : (prios.length || st) ? "filtered" : "resolved"}
                title={(st && base.length > 0) ? "No " + (fLabel ? fLabel + " alarms " : "standing alarms ") + stWord + ". " + base.length + " standing on other states"
                  : q.trim() ? "No standing alarms match \u201c" + q.trim() + "\u201d"
                  : prios.length ? "No standing " + fLabel + " alarms. " + counts.total + " standing on other priorities"
                  : "No standing alarms."}
                action={(q.trim() || prios.length || st) ? <button className="btn btn-secondary btn-sm" onClick={() => { setQ(""); setSt(null); setFilter([]); }}>Clear filters</button> : null} />
            )}
          </tbody>
        </table>
        </div>
        <div className="tbl-foot">
          <RowsSelect per={pgA.perSel != null ? pgA.perSel : pgA.per} onPick={(n) => { pgA.setPer(n); pgA.setPage(1); }} />
          <span className="al-sortnote small">
            {sort
              ? <React.Fragment>Sorted by {ALM_COL_LBL[sort.k]} <button className="linkbtn" onClick={() => setSort(null)}>Default order</button></React.Fragment>
              : "Unacknowledged first, then priority, newest first"}
          </span>
          <span className="small">{rows.length > pgA.rows.length ? pgA.from + "–" + pgA.to + " of " : ""}{rows.length} of {counts.total} active{fLabel ? " · " + fLabel.toLowerCase() : ""}</span>
          <NjPager page={pgA.page} totalPages={pgA.totalPages} onGo={pgA.setPage} />
        </div>
      </div>
    </AppShell>
  );
}

function AllAlarmsScreen() {
  const hub = useAlarmHub();
  const sel = useRowSelection();
  const hl = useAlarmHighlight();
  const [prio, setPrio] = React.useState([]);
  const [q, setQ] = React.useState("");
  const counts = alarmCounts();
  // configured register = every annunciated alarm (active + normal); deactivated alarms live on their own tab
  const register = hub.rows.filter((a) => a.supp === "none");
  const regCounts = register.reduce((m, a) => { m[a.level] = (m[a.level] || 0) + 1; return m; }, {});
  const rows = (prio.length ? register.filter((r) => prio.includes(r.level)) : register).filter((r) => alarmMatch(r, q));
  const pgAll = window.usePaged(rows, 100, { key: "nj_alm_all_rows_v1" });
  const visibleIds = rows.map((r) => r.id);
  const selVisible = visibleIds.filter((id) => sel.has(id));
  const allOn = visibleIds.length > 0 && selVisible.length === visibleIds.length;

  return (
    <AppShell active="alarms" title="Alarms" crumbs={["All alarms"]} statusLevel="critical" scope="facility">
      <div className="pagehead">
        <div className="pagehead-row">
          <div>
            <p className="pagehead-sub">Every configured alarm · {register.length} alarms · {counts.deactivated} deactivated</p>
          </div>
          <div className="pagehead-right"><AlarmTabs active="All alarms" /></div>
        </div>
      </div>

      <div className="card">
        <div className="filterbar">
          <div className="field" style={{ minWidth: 200, maxWidth: 240 }}>
            <Icon name="search" size={16} color="var(--slate-400)" />
            <input placeholder="Filter alarms…" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <span className="fbar-div" />
          <span className="fbar-group">
            <span className="lbl"><Icon name="sliders-horizontal" size={16} color="var(--slate-500)" /> Priority</span>
            <PriorityChips value={prio} onChange={setPrio} counts={regCounts} />
          </span>
        </div>

        <AlarmBulkActions rows={rows} sel={sel} selVisible={selVisible} />

        <div className="tbl-scroll">
        <table className="tbl tbl-striped tbl-compact">
          <thead>
            <tr>
              <th style={{ width: 40 }}><Check label="Select all shown" on={allOn} indeterminate={selVisible.length > 0 && !allOn} onClick={() => sel.setAll(visibleIds, !allOn)} /></th>
              <Th>Area</Th><Th>Tag</Th><Th>Alarm</Th><Th>Priority</Th><Th>State</Th>
              <th style={{ textAlign: "right" }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {pgAll.rows.map((r) => (
              <tr key={r.id} {...njAlmRow(r.state, r.level)} className={(sel.has(r.id) ? "row-sel " : "") + (hl.includes(r.id) ? "row-hl" : "")}>
                <td><Check on={sel.has(r.id)} onClick={() => sel.toggle(r.id)} label={"Select alarm " + r.tag} /></td>
                <td><AreaLink area={r.area} tag={r.tag} strong /></td>
                <td><span className="tag">{r.tag}</span></td>
                <td><AlarmCell row={r} /></td>
                <td><Badge level={r.level} /></td>
                <td><StateTag state={r.state} /></td>
                <td><RowActions row={r} /></td>
              </tr>
            ))}
            {rows.length === 0 && (
              <NjEmptyRow colSpan={7} reason={q.trim() ? "search" : "filtered"}
                title={q.trim() ? "No alarms match “" + q.trim() + "”" : "No alarms match this filter"}
                action={<button className="btn btn-secondary btn-sm" onClick={() => { setQ(""); setPrio([]); }}>{q.trim() && prio.length ? "Clear filters" : q.trim() ? "Clear search" : "Clear filters"}</button>} />
            )}
          </tbody>
        </table>
        </div>
        <div className="tbl-foot">
          <RowsSelect per={pgAll.perSel != null ? pgAll.perSel : pgAll.per} onPick={(n) => { pgAll.setPer(n); pgAll.setPage(1); }} />
          <span className="small">{rows.length > pgAll.rows.length ? pgAll.from + "–" + pgAll.to + " of " : ""}{rows.length} of {register.length} configured</span>
          <NjPager page={pgAll.page} totalPages={pgAll.totalPages} onGo={pgAll.setPage} />
        </div>
      </div>
    </AppShell>
  );
}

// ---- Deactivated: Blocked (operator/logic) + Out of service (maintenance) ----
function DeactivatedAlarmsScreen() {
  const hub = useAlarmHub();
  const sel = useRowSelection();
  const hl = useAlarmHighlight();
  const [, tick] = React.useReducer((x) => x + 1, 0);
  React.useEffect(() => { const id = setInterval(tick, 1000); return () => clearInterval(id); }, []);
  const counts = alarmCounts();
  const [q, setQ] = React.useState("");
  const [state, setState] = React.useState("All");
  const all = hub.rows.filter(isDeactivated);
  const rows = all.filter((r) => (state === "Blocked" ? r.supp === "blocked" : state === "Out of service" ? r.supp === "oos" : true)).filter((r) => alarmMatch(r, q));
  // operator-blocked + oos are restorable; logic-controlled blocks are read-only
  const restorable = rows.filter((r) => (r.supp === "blocked" && !r.auto) || r.supp === "oos").map((r) => r.id);
  const visibleIds = restorable;
  const selVisible = visibleIds.filter((id) => sel.has(id));
  const allOn = visibleIds.length > 0 && selVisible.length === visibleIds.length;
  const doBulk = (fn, ids) => { fn(ids); sel.clear(); };

  const detailFor = (r) => {
    if (r.supp === "blocked") {
      if (r.auto) return <span className="supp-detail"><span className="caption">Logic-controlled · {r.blockReason}</span></span>;
      const left = blockRemaining(r);
      return (
        <span className="supp-detail">
          <span className="dur-mono">{r.blockExp ? (left > 0 ? `reactivates in ${fmtRemaining(left)}` : "reactivating…") : "Until reactivated"}</span>
          <span className="caption">{r.blockReason} · {r.blockedBy}</span>
        </span>
      );
    }
    if (r.supp === "oos") return <span className="supp-detail"><span className="caption">{r.oosReason} · {r.oosBy} · {r.oosAt}</span></span>;
    return null;
  };

  return (
    <AppShell active="alarms" title="Alarms" crumbs={["Deactivated"]} statusLevel={all.length ? "medium" : "ok"} scope="facility">
      <div className="pagehead">
        <div className="pagehead-row">
          <div>
            <p className="pagehead-sub">Alarms turned off, not annunciating · {counts.blocked} blocked · {counts.oos} out of service</p>
          </div>
          <div className="pagehead-right"><AlarmTabs active="Deactivated" /></div>
        </div>
      </div>

      <div className="card">
        <div className="filterbar">
          <div className="field" style={{ minWidth: 200, maxWidth: 240 }}>
            <Icon name="search" size={16} color="var(--slate-400)" />
            <input placeholder="Filter alarms…" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <span className="fbar-div" />
          <span className="fbar-group">
            <span className="lbl"><Icon name="sliders-horizontal" size={16} color="var(--slate-500)" /> Deactivation</span>
            <div className="segmented">
              {[["All", all.length], ["Blocked", counts.blocked], ["Out of service", counts.oos]].map(([s, c]) => (
                <button key={s} className={"seg" + (s === state ? " active" : "")} onClick={() => { setState(s); sel.clear(); }}>{s} <span className="seg-n">{c}</span></button>
              ))}
            </div>
          </span>
          {restorable.length > 0 && (
            <button className="linkbtn" style={{ marginLeft: "auto" }} onClick={() => sel.setAll(restorable, !allOn)}>
              {allOn ? "Clear selection" : "Select all " + restorable.length + (state === "Blocked" ? " blocked" : state === "Out of service" ? " out of service" : " restorable")}
            </button>
          )}
        </div>
        <BulkBar count={selVisible.length} onClear={sel.clear}>
          <button className="bb-btn" {...njGateProps("NJORD", "Deactivate Alarms", "return alarms to service", () => doBulk(restoreAlarms, selVisible))}><Icon name="bell" size={14} /> Return to active</button>
        </BulkBar>
        <div className="tbl-scroll">
        <table className="tbl tbl-striped tbl-compact">
          <thead>
            <tr>
              <th style={{ width: 40 }}><Check label="Select all shown" on={allOn} indeterminate={selVisible.length > 0 && !allOn} onClick={() => sel.setAll(visibleIds, !allOn)} /></th>
              <Th>Deactivation</Th><Th>Area</Th><Th>Tag</Th><Th>Alarm</Th><Th>Priority</Th><Th>Detail</Th>
              <th style={{ textAlign: "right" }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const selectable = (r.supp === "blocked" && !r.auto) || r.supp === "oos";
              return (
                <tr key={r.id} className={(sel.has(r.id) ? "row-sel " : "") + (hl.includes(r.id) ? "row-hl" : "")}>
                  <td>{selectable ? <Check on={sel.has(r.id)} onClick={() => sel.toggle(r.id)} label={"Select alarm " + r.tag} /> : <span className="cbx" style={{ opacity: .3 }} />}</td>
                  <td><SuppTag supp={r.supp} /></td>
                  <td><AreaLink area={r.area} tag={r.tag} strong /></td>
                  <td><span className="tag">{r.tag}</span></td>
                  <td><AlarmCell row={r} /></td>
                  <td><Badge level={r.level} /></td>
                  <td>{detailFor(r)}</td>
                  <td><RowActions row={r} /></td>
                </tr>
              );
            })}
            {rows.length === 0 && (
              <NjEmptyRow colSpan={8} reason={all.length ? "filtered" : "resolved"}
                title={all.length ? "No deactivated alarms match this filter." : "No deactivated alarms. Every alarm is annunciating normally."} />
            )}
          </tbody>
        </table>
        </div>
        <div className="tbl-foot">
          <span className="small">{rows.length === all.length ? rows.length + " deactivated" : rows.length + " of " + all.length + " deactivated"} · {counts.blocked} blocked · {counts.oos} out of service</span>
        </div>
      </div>
    </AppShell>
  );
}
// legacy alias
const SuppressedAlarmsScreen = DeactivatedAlarmsScreen;

// plain header: these columns do not sort, so they carry no sort icon
function Th({ children }) {
  return <th>{children}</th>;
}

Object.assign(window, { PriorityChips, njPrioList, njPrioLabel, AlarmHistoricalScreen, AllAlarmsScreen, ActiveAlarmsScreen, DeactivatedAlarmsScreen, SuppressedAlarmsScreen,
  AlarmTabs, useRowSelection, BulkBar, Th, AlarmDrawer, openAlarmDrawer });
