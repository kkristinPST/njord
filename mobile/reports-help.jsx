// reports-help.jsx — mobile Reports viewer, Help & manuals, and the equipment Admin tab.
// Report content comes from the desktop definitions (`REPORTS` / `REP_SERIES` in
// screens/reports.jsx) so the same key figures are read on both surfaces; only the layout is
// mobile (a per-day card list instead of a 20×7 table, with the same Sum/Avg/Min/Max footer).

const MRP_ICON = { "Fish Calculation": "calculator", "Feed Report": "utensils", "Fish Summary": "fish", "Key Numbers": "hash" };
const MRP_CAT_ICON = { Production: "fish", Feed: "utensils", "Water quality": "droplet", "Utilities & energy": "zap", Equipment: "settings", Regulatory: "shield", "Custom reports": "file-pen-line" };
const MRP_PERIODS = [["7d", 7], ["14d", 14], ["20d", 20]];
// Pinned set + catalog come from the DESKTOP store (repPins / REP_CATALOG) — one catalog and one
// pin list for both surfaces; never a mobile-only copy.
function useMRepPins() { const [, f] = React.useReducer((x) => x + 1, 0); React.useEffect(() => repPins.sub(f), []); return repPins; }
function mRepLevel(r) { return (REP_LEVELS[r.level] || {}).lbl || ""; }

function MRepRow({ r, period, pins }) {
  return (
    <div className="m-lrow mrp-row">
      <button className="mrp-row-main" onClick={() => mPush("report", { report: r.name, period })}>
        <span className="m-lrow-ic"><MIcon name={MRP_ICON[r.name] || MRP_CAT_ICON[r.cat] || "file-text"} size={20} /></span>
        <div className="m-lrow-main">
          <div className="m-lrow-t">{r.name}</div>
          <div className="m-lrow-s" style={{ whiteSpace: "normal" }}>{r.sub}</div>
          <div className={"mrp-lvl lvl-" + r.level}>{mRepLevel(r)}{r.custom ? " · by " + (r.owner || "") : ""}</div>
        </div>
        <MIcon name="chevron-right" size={20} color="var(--slate-400)" />
      </button>
      <button className={"mrp-pin" + (pins.has(r.name) ? " on" : "")} aria-pressed={pins.has(r.name)}
        aria-label={(pins.has(r.name) ? "Unpin " : "Pin ") + r.name} onClick={() => pins.toggle(r.name)}>
        <MIcon name="star" size={18} />
      </button>
    </div>
  );
}

function ReportsScreen() {
  useNav();
  const pins = useMRepPins();
  const [period, setPeriod] = React.useState("7d");
  const [q, setQ] = React.useState("");
  const [lvl, setLvl] = React.useState("All");
  const [open, setOpen] = React.useState(() => new Set());
  const term = q.trim().toLowerCase();
  const LV = { All: null, Facility: "facility", Dept: "dept", Tank: "tank" };
  const hit = (r) => (!LV[lvl] || r.level === LV[lvl]) &&
    (!term || r.name.toLowerCase().includes(term) || r.cat.toLowerCase().includes(term) || r.sub.toLowerCase().includes(term) || r.tags.includes(term));
  const groups = REP_CATS.map((c) => ({ cat: c, items: REP_CATALOG.filter((r) => r.cat === c && hit(r)) })).filter((g) => g.items.length);
  const nMatch = groups.reduce((a, g) => a + g.items.length, 0);
  const filtering = !!term || lvl !== "All";
  const isOpen = (c) => (filtering ? true : open.has(c));
  const toggleOpen = (c) => setOpen((s) => { const n = new Set(s); if (n.has(c)) n.delete(c); else n.add(c); return n; });
  const pinned = pins.pins.map((n) => REPORTS[n]).filter(Boolean);
  return (
    <React.Fragment>
      <MHeader back title="Reports" sub={REP_CATALOG.length + " reports · " + pinned.length + " pinned"} />
      <PullScroll><div className="m-pad">
        <div className="m-searchbar" style={{ marginBottom: 8 }}>
          <MIcon name="search" size={20} color="var(--slate-400)" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search report, category or subject…" aria-label="Search reports" />
          {q && <button className="m-icbtn" aria-label="Clear search" onClick={() => setQ("")}><MIcon name="x" size={16} /></button>}
        </div>
        <div className="m-seg" style={{ marginBottom: 10 }}>
          {["All", "Facility", "Dept", "Tank"].map((s) => <button key={s} className={lvl === s ? "on" : ""} onClick={() => setLvl(s)}>{s}</button>)}
        </div>
        <div className="m-eyebrow">Period</div>
        <div className="m-seg" style={{ marginBottom: 12 }}>
          {MRP_PERIODS.map(([k]) => <button key={k} className={period === k ? "on" : ""} onClick={() => setPeriod(k)}>Last {k}</button>)}
        </div>
        {!filtering && pinned.length > 0 && (
          <React.Fragment>
            <div className="m-eyebrow">Pinned</div>
            <div className="m-list" style={{ marginBottom: 12 }}>{pinned.map((r) => <MRepRow key={"p-" + r.name} r={r} period={period} pins={pins} />)}</div>
          </React.Fragment>
        )}
        <div className="m-eyebrow">{filtering ? nMatch + " of " + REP_CATALOG.length + " reports" : "All reports"}</div>
        {!groups.length && <MEmpty size="card" icon="search-x" title="No report matches" body="Try the subject (oxygen, feed, mortality) or clear the scope filter." />}
        {groups.map((g) => (
          <div key={g.cat} style={{ marginBottom: 8 }}>
            <button className="mrp-cat" onClick={() => toggleOpen(g.cat)} aria-expanded={isOpen(g.cat)}>
              <MIcon name={MRP_CAT_ICON[g.cat] || "folder"} size={18} color="var(--slate-500)" />
              <span className="mrp-cat-lbl">{g.cat}</span>
              <span className="mrp-cat-n data">{g.items.length}</span>
              <MIcon name={isOpen(g.cat) ? "chevron-up" : "chevron-down"} size={18} color="var(--slate-400)" />
            </button>
            {isOpen(g.cat) && <div className="m-list">{g.items.map((r) => <MRepRow key={r.name} r={r} period={period} pins={pins} />)}</div>}
          </div>
        ))}
        <div className="m-de-help" style={{ marginTop: 12 }}>Reports read the same register as the control room. Star one to keep it pinned on both surfaces. Custom reports are built and edited on the control-room screen.</div>
      </div></PullScroll>
    </React.Fragment>
  );
}

function ReportViewerScreen({ report, period }) {
  useNav();
  const def = REPORTS[report]; if (!def) return null;
  const n = (MRP_PERIODS.find((p) => p[0] === period) || MRP_PERIODS[0])[1];
  // custom reports (screens/report-builder.jsx) carry their own rows — trend tags, manual readings
  // and calculated columns — on the same day axis; built-ins read the shared key-figure series
  const all = def.rowsFor ? def.rowsFor(null) : REP_SERIES;
  const rows = all.slice(-n).slice().reverse();
  const sumKinds = def.custom && def.summary ? ["Average", "Minimum", "Maximum", "Sum"].filter((s) => def.summary.includes(s)) : ["Average", "Minimum", "Maximum", "Sum"];
  const stats = React.useMemo(() => {
    const out = {};
    def.cols.forEach((c) => {
      // a day with no value (manual reading not taken) is skipped, never counted as 0
      const vals = rows.map((r) => r[c.k]).filter((v) => v != null && isFinite(v));
      const sum = vals.reduce((s, v) => s + v, 0);
      out[c.k] = vals.length
        ? { Sum: c.f(sum), Average: c.f(sum / vals.length), Minimum: c.f(Math.min.apply(null, vals)), Maximum: c.f(Math.max.apply(null, vals)) }
        : { Sum: "—", Average: "—", Minimum: "—", Maximum: "—" };
    });
    return out;
  }, [report, n]);
  const [expanded, setExpanded] = React.useState(rows[0] ? rows[0].t : null);
  // a real file, oldest day first, raw numbers (not the formatted strings)
  const table = () => ({ cols: ["Date"].concat(def.cols.map((c) => c.h)), rows: rows.slice().reverse().map((r) => [r.t].concat(def.cols.map((c) => (r[c.k] == null ? "" : r[c.k])))) });
  const download = () => { const f = njExportTable(table(), report + " " + n + " days", "csv"); mToast("Downloaded " + n + " days · " + f, "download"); };
  // the phone's own share sheet (with the CSV attached where the OS allows), else copy a summary
  const share = async () => {
    const t = table(), text = report + " · " + rows[rows.length - 1].t + " → " + rows[0].t + " (" + n + " days)\n" +
      def.cols.map((c) => c.h + ": avg " + stats[c.k].Average).join("\n");
    try {
      if (navigator.share) {
        const file = typeof File !== "undefined" ? new File([njCsv(t)], report.replace(/\W+/g, "-").toLowerCase() + ".csv", { type: "text/csv" }) : null;
        if (file && navigator.canShare && navigator.canShare({ files: [file] })) await navigator.share({ title: report, text, files: [file] });
        else await navigator.share({ title: report, text });
        return;
      }
      await navigator.clipboard.writeText(text);
      mToast("Summary copied · paste it into a message", "copy");
    } catch (err) {
      if (err && err.name === "AbortError") return;   // the user closed the share sheet
      mToast("Sharing is not available here · use Download", "info");
    }
  };
  return (
    <React.Fragment>
      <MHeader back title={report} sub={def.sub}
        right={<button className="m-icbtn" aria-label={"Download " + report + " as CSV"} onClick={download}><MIcon name="download" size={20} /></button>} />
      <PullScroll><div className="m-pad">
        <div className="mrp-sheet">
          <div className="mrp-eyebrow">KEY-FIGURES REPORT</div>
          <div className="mrp-title">{report}</div>
          <div className="mrp-meta"><span>{rows[rows.length - 1].t} → {rows[0].t}</span><span className="data">{n} days</span></div>
        </div>

        <div className="m-eyebrow">Summary</div>
        <div className="mrp-stats">
          {def.cols.map((c) => (
            <div key={c.k} className="mrp-stat">
              <div className="mrp-stat-h">{c.h}</div>
              <div className="mrp-stat-g">
                {sumKinds.map((s) => (
                  <div key={s} className="mrp-stat-c"><span className="mrp-stat-l">{s}</span><span className="data mrp-stat-v">{stats[c.k][s]}</span></div>
                ))}
              </div>
            </div>
          ))}
        </div>

        <div className="m-eyebrow">Daily figures</div>
        <div className="m-list">
          {rows.map((r) => {
            const on = expanded === r.t;
            return (
              <React.Fragment key={r.t}>
                <button className="m-lrow" onClick={() => setExpanded(on ? null : r.t)}>
                  <div className="m-lrow-main">
                    <div className="m-lrow-t data" style={{ fontSize: 14 }}>{r.t}</div>
                    <div className="m-lrow-s">{def.cols[0].h.replace(/\s*\(.*\)/, "")} <b className="data">{def.cols[0].f(r[def.cols[0].k])}</b></div>
                  </div>
                  <MIcon name={on ? "chevron-up" : "chevron-down"} size={16} color="var(--slate-400)" />
                </button>
                {on && <div className="mrp-day">
                  {def.cols.map((c) => <div key={c.k} className="mrp-day-r"><span className="mrp-day-l">{c.h}</span><span className="data mrp-day-v">{c.f(r[c.k])}</span></div>)}
                </div>}
              </React.Fragment>
            );
          })}
        </div>
      </div></PullScroll>
      <div className="m-footbar"><div className="m-actions" style={{ marginTop: 0 }}>
        <button className="m-btn m-btn-secondary" onClick={share}><MIcon name="share-2" size={16} /> Share</button>
        <button className="m-btn m-btn-primary" onClick={download}><MIcon name="download" size={16} /> Download CSV</button>
      </div></div>
    </React.Fragment>
  );
}

// ---------- Help & manuals ----------
// Real, readable content: the field answers an operator needs without a desk. Sections mirror
// the desktop help menu (SCADA manual · Feeding manual · alarm handling · support).
const M_HELP = [
  { id: "alarms", title: "Alarm handling", icon: "bell", sub: "ISA-18.2 lifecycle on mobile", body: [
    ["Acknowledge", "Swipe an alarm row right, or open it and use Acknowledge. Acknowledging records that you have seen the alarm; it does not clear the condition."],
    ["Block vs Out of service", "Block stops an alarm annunciating and can auto-reactivate after a set time. Out of service is for equipment under maintenance and has no timeout; restore it manually."],
    ["Response times", "Every alarm carries a required response time from the rationalization record: Immediate, < 5 min, < 30 min or < 4 hours."],
    ["Stale alarms", "An alarm standing longer than 24 hours is marked stale. Escalate it rather than acknowledging it again."],
  ]},
  { id: "oncall", title: "On call", icon: "phone", sub: "Who is paged now, and the duty list", body: [
    ["Around the clock check", "The top of the screen says whether all alarms are held by someone on Priority 1 at every hour of the week. When not, it lists the uncovered hours."],
    ["Now", "Groups whose paging window is open right now, with every recipient by level, plus the 24/7 names. Tap a name to call, where the account carries a number."],
    ["Duty list", "Every group with Priority 1, 2, 3 and 24/7. Add or remove a name, now or from a date and time. Planned changes show as from or until and apply on their own."],
    ["Required levels", "A required level cannot be emptied. The last name carries a lock: add the replacement first, then remove the old name."],
    ["Priority 3", "Only a Supervisor can change Priority 3, including cancelling a planned change on it."],
    ["Planned and change log", "The calendar icon lists planned changes and cancels them. The history icon shows who changed what, and when."],
    ["Shifts", "Only when personal duty shifts are turned on in the control room. Tap a name to change who is reachable today."],
    ["Set at the desk", "Groups, paging windows, channels, required levels and pausing are configured in the control room, not on the phone."],
  ]},
  { id: "field", title: "Field registration", icon: "clipboard-list", sub: "What to log where", body: [
    ["Manual data entry", "Record a reading where you take it. It writes to the same measurement list as the control room, and the expected range plus the last readings are shown while you type. You can also create a measurement or a location from the + in the header."],
    ["Mortality", "Register per tank, per cause, several lines in one registration. The cause list is the control room's full list, including destruction / culling; pick the real cause rather than the closest chip."],
    ["Welfare scoring", "Set up the registration first (batch, location, how many fish, which indicators), then score fish one at a time. Each indicator carries a scoring guide with the protocol's own wording and reference photos."],
    ["Biofilter maturation", "Log the measured nitrogen values and what was actually dosed. Tap est · use to accept the calculated dose."],
  ]},
  { id: "scada", title: "SCADA manual", icon: "book-open", sub: "Operating the control screens", body: [
    ["Control modes", "Equipment runs in Auto (following the control logic) or Manual (operator-set). Switching to Manual is logged to maneuver history."],
    ["Setpoints", "Tap a setpoint to change it. Every change asks for confirmation, records the previous value and appears in maneuver history."],
    ["Process diagram", "A system's Process diagram card opens the control room's own mimic; pinch to zoom. It is read-only here; every control it shows is on the system screen above it."],
    ["Reading the diagram", "An exclamation marker on a symbol is an active alarm: red triangle for Critical, amber circle otherwise, faded once acknowledged. An outlined M means the equipment is in Manual."],
    ["Offline", "With no signal the app shows the last synced values and queues your actions. Queued actions are sent automatically when the connection returns."],
  ]},
  { id: "feeding", title: "Feeding manual", icon: "utensils", sub: "Feed control & schedules", body: [
    ["Starting a meal", "Feeding follows the tank's activity factor and target. Pause a tank before working on it; the feed screw stops and the schedule resumes on release."],
    ["Manual flush", "Flush the feed line after a blockage or a feed-type change. Confirm the maneuver; it is logged like any other."],
    ["Calibration", "A feed screw without calibration data cannot dose automatically. Run the calibration routine from the tank's feeding card."],
  ]},
  { id: "welfare", title: "Fish welfare registration", icon: "fish", sub: "FISHWELL indicators", body: [
    ["Scoring", "Indicators are scored per fish from 0 (none) to 3 (severe). Scores are reported as a distribution; no overall grade is calculated."],
    ["Sample size", "A registration covers as many fish as its setup specifies: the field sheet starts at 20, a full register is commonly 150–200. Partially completed registrations stay open until finished."],
  ]},
];
function HelpScreen() {
  useNav();
  const [open, setOpen] = React.useState("alarms");
  return (
    <React.Fragment>
      <MHeader back title="Help &amp; manuals" sub="Cached for offline use" />
      <PullScroll><div className="m-pad">
        {M_HELP.map((s) => {
          const on = open === s.id;
          return (
            <div key={s.id} className="mc" style={{ marginBottom: 10, overflow: "hidden" }}>
              <button className="m-lrow" style={{ borderBottom: on ? "1px solid var(--slate-100)" : "none" }} onClick={() => setOpen(on ? null : s.id)}>
                <span className="m-lrow-ic"><MIcon name={s.icon} size={20} /></span>
                <div className="m-lrow-main"><div className="m-lrow-t">{s.title}</div><div className="m-lrow-s">{s.sub}</div></div>
                <MIcon name={on ? "chevron-up" : "chevron-down"} size={16} color="var(--slate-400)" />
              </button>
              {on && <div className="mhelp-body">
                {s.body.map(([h, p]) => <div key={h} className="mhelp-art"><div className="mhelp-h">{h}</div><p className="mhelp-p">{p}</p></div>)}
              </div>}
            </div>
          );
        })}
        <div className="m-eyebrow">Support</div>
        <div className="m-list">
          <button className="m-lrow" onClick={() => mSheet(<MSupportSheet />)}><span className="m-lrow-ic"><MIcon name="life-buoy" size={20} /></span><div className="m-lrow-main"><div className="m-lrow-t">Create support ticket</div><div className="m-lrow-s">Report an issue to controls / IT</div></div><MIcon name="chevron-right" size={16} color="var(--slate-400)" /></button>
          <button className="m-lrow" onClick={() => mPush("oncall", {})}><span className="m-lrow-ic"><MIcon name="phone" size={20} /></span><div className="m-lrow-main"><div className="m-lrow-t">On call now</div><div className="m-lrow-s">Who is on duty, and what pages them</div></div><MIcon name="chevron-right" size={16} color="var(--slate-400)" /></button>
        </div>
        <div className="m-help-foot">Powered by Ignition · NJORD v2.0</div>
      </div></PullScroll>
    </React.Fragment>
  );
}

function MSupportSheet() {
  const [area, setArea] = React.useState("Control system");
  const [txt, setTxt] = React.useState("");
  return (
    <div className="m-sheet-scrim" onClick={mCloseSheet}>
      <div className="m-sheet" onClick={(e) => e.stopPropagation()} style={{ padding: 16 }}>
        <div className="m-sheet-grip" />
        <div className="m-confirm-t">Create support ticket</div>
        <div className="m-note-field-l">Area</div>
        <div className="m-chips" style={{ flexWrap: "wrap" }}>{["Control system", "Instrument", "Network", "Mobile app"].map((a) => <button key={a} className={"m-chip" + (area === a ? " on" : "")} onClick={() => setArea(a)}>{a}</button>)}</div>
        <textarea className="m-note-ta" rows={4} style={{ marginTop: 12 }} value={txt} onChange={(e) => setTxt(e.target.value)} placeholder="What is wrong, and what were you doing?" autoFocus />
        <div className="m-actions">
          <button className="m-btn m-btn-secondary" onClick={mCloseSheet}>Cancel</button>
          <button className="m-btn m-btn-primary" disabled={!txt.trim()}
            onClick={() => { mCloseSheet(); mToast("Ticket raised · " + area, "life-buoy"); }}><MIcon name="check" size={16} /> Send</button>
        </div>
      </div>
    </div>
  );
}

// ---------- equipment Admin tab (parity with desktop EqAdminTab) ----------
// The hand-typed M_ONCALL contact list lived here and is GONE: mobile/oncall-mobile.jsx reads
// the real oncallStore + shiftStore, so the phone can no longer contradict the control room.
function MEqAdmin({ e }) {
  const reset = () => mConfirm({
    title: "Reset total runtime?", body: "This clears the accumulated runtime counter for " + e.name + ". The action is logged to maneuver history.",
    danger: true, confirmLabel: "Reset runtime", onConfirm: () => {
      const v = (e.vals || []).find((x) => x[0] === "Runtime"), was = v ? v[1] : null;
      if (v) v[1] = "0";
      navStore._bump();
      mToast("Total runtime reset" + (was ? " · was " + was + " h" : "") + " · " + e.tag, "rotate-ccw", v ? { label: "Undo", fn: () => { v[1] = was; navStore._bump(); mToast("Runtime restored · " + was + " h", "undo-2"); } } : undefined);
    },
  });
  return (
    <React.Fragment>
      <div className="m-eyebrow">General settings</div>
      <div className="mratn-fields">
        <div className="mratn-frow ro"><span className="mratn-fl">Tagpath</span><span className="mratn-fv" style={{ fontSize: 12 }}>[User]User/{e.tag}</span></div>
        <div className="mratn-frow ro"><span className="mratn-fl">Address</span><span className="mratn-fv muted">—</span></div>
        <div className="mratn-frow ro"><span className="mratn-fl">Error code</span><span className="mratn-fv muted">Not supported</span></div>
        <div className="mratn-frow ro"><span className="mratn-fl">Device type</span><span className="mratn-fv">{e.kind}</span></div>
      </div>
      <div className="m-eyebrow">Other functions</div>
      <button className="m-btn m-btn-secondary" onClick={reset}><MIcon name="rotate-ccw" size={16} /> Reset total runtime</button>
      <div className="m-de-help" style={{ marginTop: 10 }}>Admin values are read from the controller. Changing them is a desk task in the control room.</div>
    </React.Fragment>
  );
}

Object.assign(window, { ReportsScreen, ReportViewerScreen, HelpScreen, MSupportSheet, MEqAdmin, M_HELP });
