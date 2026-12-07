// analytics-extra.jsx — three desktop capabilities the phone was missing, all reading the
// DESKTOP models (never a mobile copy):
//   • MMaturationScreen   — Biofilter Maturation: log a round (measured species + what was dosed)
//     against mbStore + the shared stoichiometric mbEstimate.
//   • MWelfareReportScreen— the welfare report's By-category / By-location views over wfAggregate.
//   • MTrendExportSheet   — raw trend export over the shared TREND_CATALOG.

/* ───────────── Biofilter maturation ───────────── */
function MMbRoundSheet({ deptId, deptLabel, entry, strat }) {
  const editing = !!entry;
  const [date, setDate] = React.useState(entry ? entry.date : (window.MB_LAST_KEY || MB_TODAY_KEY));
  const [time, setTime] = React.useState(entry && entry.time !== "—" ? entry.time : "08:00");
  const [meas, setMeas] = React.useState(() => ({ ...(entry ? entry.meas : {}) }));
  const [dosed, setDosed] = React.useState(() => ({ ...(entry ? entry.dosed : {}) }));
  const [note, setNote] = React.useState(entry ? entry.note || "" : "");
  const [showWq, setShowWq] = React.useState(false);
  const num = (o) => { const out = {}; Object.keys(o).forEach((k) => { const n = parseFloat(o[k]); if (!isNaN(n)) out[k] = n; }); return out; };
  const day = mbDayOf(date);
  const est = mbEstimate(num(meas), strat, day);
  const chems = mbChems(strat);
  const anything = Object.keys(num(meas)).length || Object.keys(num(dosed)).length;
  const save = () => {
    if (!anything) return;
    mbStore.save(deptId, { date, day, week: mbWeek(day), time, by: "You", note: note.trim(), meas: num(meas), dosed: num(dosed) });
    mCloseSheet();
    mToast((editing ? "Round updated" : "Round logged") + " · day " + day + " · " + deptLabel, "clipboard-check");
  };
  const field = (c, group, setGroup, src) => (
    <div key={c.id} className="mmb-f">
      <span className="mmb-f-l">{c.label}{c.unit ? <span className="mmb-f-u"> {c.unit}</span> : null}</span>
      <input className="m-input mmb-f-i" inputMode="decimal" value={src[c.id] == null ? "" : src[c.id]}
        onChange={(e) => setGroup((s) => ({ ...s, [c.id]: e.target.value }))} placeholder="—" aria-label={c.label} />
    </div>
  );
  return (
    <div className="m-sheet-scrim" onClick={mCloseSheet}>
      <div className="m-sheet" onClick={(e) => e.stopPropagation()} style={{ padding: 16, maxHeight: "92%", overflowY: "auto" }}>
        <div className="m-sheet-grip" />
        <div className="m-confirm-t" style={{ marginBottom: 2 }}>{editing ? "Edit round" : "Log round"}</div>
        <div className="m-lrow-s" style={{ marginBottom: 12 }}>{deptLabel} · {day > 0 ? "day " + day + " · week " + mbWeek(day) : "before startup"}</div>
        <div className="mde-2col" style={{ marginTop: 0 }}>
          <div><div className="m-note-field-l">Date</div>
            <input className="m-input" type="date" value={date} onChange={(e) => setDate(e.target.value)} disabled={editing} aria-label="Date" /></div>
          <div><div className="m-note-field-l">Sampled</div>
            <input className="m-input" type="time" value={time} onChange={(e) => setTime(e.target.value)} aria-label="Time of sampling" /></div>
        </div>
        <div className="m-eyebrow" style={{ marginTop: 14 }}>Measured · nitrogen</div>
        <div className="mmb-grid">{MB_N.map((c) => field(c, meas, setMeas, meas))}</div>
        <button className="mde-ctx" onClick={() => setShowWq((s) => !s)}>
          <MIcon name={showWq ? "minus" : "plus"} size={14} /> {showWq ? "Hide" : "Show"} volume, alkalinity, pH & temperature
        </button>
        {showWq && <div className="mmb-grid">{MB_WQ.map((c) => field(c, meas, setMeas, meas))}</div>}
        <div className="m-eyebrow" style={{ marginTop: 14 }}>Dosed</div>
        <div className="mmb-doses">
          {chems.map((c) => (
            <div key={c.id} className="mmb-dose">
              <span className="mmb-f-l">{c.label}{c.unit ? <span className="mmb-f-u"> {c.unit}</span> : null}</span>
              <input className="m-input mmb-f-i" inputMode="decimal" value={dosed[c.id] == null ? "" : dosed[c.id]}
                onChange={(e) => setDosed((s) => ({ ...s, [c.id]: e.target.value }))} placeholder="0.00" aria-label={c.label + " dosed"} />
              <button className="mmb-est" onClick={() => setDosed((s) => ({ ...s, [c.id]: String(est[c.id]) }))}
                aria-label={"Use the estimated " + c.label + " dose, " + est[c.id].toFixed(2)}>
                est <span className="data">{est[c.id].toFixed(2)}</span> · use
              </button>
            </div>
          ))}
        </div>
        <div className="m-note-field-l" style={{ marginTop: 14 }}>Note <span style={{ fontWeight: 400, color: "var(--slate-400)" }}>optional</span></div>
        <textarea className="m-input" rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="CU 7.4 · FAU 5 · Salinity 14.6 ppt" />
        <div className="m-actions" style={{ marginTop: 14 }}>
          <button className="m-btn m-btn-secondary" onClick={mCloseSheet}>Cancel</button>
          <button className="m-btn m-btn-primary" disabled={!anything} onClick={save}><MIcon name="check" size={16} /> {editing ? "Save" : "Log round"}</button>
        </div>
      </div>
    </div>
  );
}

function MMaturationScreen() {
  useNav(); useMbbr();
  const opts = mbDepts();
  const [deptId, setDeptId] = React.useState(() => (opts[0] ? opts[0].d.id : ""));
  // bicarbonate for this project — pH correction is per-department site configuration, not an
  // operator control. Matches the desktop screen; don't reintroduce a picker on one surface only.
  const strat = "nahco3";
  const hit = opts.find((o) => o.d.id === deptId) || opts[0];
  const deptLabel = hit ? hit.b.name + " · " + hit.d.name : "";
  const rows = mbStore.rows(deptId).filter((r) => Object.keys(r.meas || {}).length || Object.keys(r.dosed || {}).length);
  const latest = rows[0];
  const chems = mbChems(strat);
  return (
    <React.Fragment>
      <MHeader back title="Biofilter maturation" sub={deptLabel + (latest ? " · day " + latest.day : "")}
        right={<button className="m-icbtn" aria-label="Log a round" onClick={() => mSheet(<MMbRoundSheet deptId={deptId} deptLabel={deptLabel} strat={strat} />)}><MIcon name="plus" size={20} /></button>} />
      <PullScroll><div className="m-pad">
        <button className="m-btn m-btn-primary mbio-new" onClick={() => mSheet(<MMbRoundSheet deptId={deptId} deptLabel={deptLabel} strat={strat} />)}>
          <MIcon name="plus" size={16} /> Log round
        </button>
        <div className="m-eyebrow">Department</div>
        <select className="m-note-select" value={deptId} onChange={(e) => setDeptId(e.target.value)} aria-label="Department">
          {opts.map((o) => <option key={o.d.id} value={o.d.id}>{o.b.name} · {o.d.name} · {o.d.sub}</option>)}
        </select>
        {latest && (
          <React.Fragment>
            <div className="m-eyebrow" style={{ marginTop: 14 }}>Latest round · {latest.date} {latest.time}</div>
            <div className="m-vitals">
              {MB_N.map((c) => {
                const v = latest.meas[c.id];
                const bad = mbOut(c, v);
                return (
                  <div key={c.id} className="m-vital">
                    <div className="m-vital-lbl">{c.label}</div>
                    <div className="m-vital-val" data-st={bad ? "high" : null}>{v == null ? "—" : v.toFixed(c.dec)}</div>
                    <div className="m-vital-sub">{c.unit}{c.band && c.band.max != null ? " · max " + c.band.max : ""}</div>
                  </div>
                );
              })}
            </div>
          </React.Fragment>
        )}
        <div className="m-eyebrow" style={{ marginTop: 14 }}>Rounds</div>
        {!rows.length && <MEmpty size="card" icon="flask-conical" title="No rounds logged" body="Log the first round for this department to start the maturation record." />}
        <div className="m-list">
          {rows.slice(0, 20).map((r) => {
            const est = mbEstimate(r.meas, strat, r.day);
            const missed = chems.filter((c) => est[c.id] > 0 && !(r.dosed[c.id] > 0)).length;
            return (
              <button key={r.date} className="m-lrow" onClick={() => mSheet(<MMbRoundSheet deptId={deptId} deptLabel={deptLabel} strat={strat} entry={mbStore.row(deptId, r.date) || mbStore.blank(r.date)} />)}>
                <span className="m-lrow-ic"><MIcon name="flask-conical" size={18} /></span>
                <div className="m-lrow-main">
                  <div className="m-lrow-t">Day {r.day} <span style={{ fontWeight: 500, color: "var(--slate-400)" }}>· {r.date}</span></div>
                  <div className="m-lrow-s">
                    NH₄-N {r.meas.nh4 == null ? "—" : r.meas.nh4.toFixed(2)} · NO₂-N {r.meas.no2 == null ? "—" : r.meas.no2.toFixed(2)}
                    {missed ? " · " + missed + " dose not recorded" : ""}
                  </div>
                </div>
                {missed ? <span className="mmb-missed">{missed}</span> : <MIcon name="chevron-right" size={18} color="var(--slate-400)" />}
              </button>
            );
          })}
        </div>
        <div className="m-de-help" style={{ marginTop: 12 }}>Estimates are stoichiometric (Δ mg/L × m³ × g/g ÷ purity), the same model the control room shows. Tap <b>est · use</b> to accept one.</div>
      </div></PullScroll>
    </React.Fragment>
  );
}

/* ───────────── Welfare report ───────────── */
const M_WFR_VIEWS = ["By category", "By location"];
function MWelfareReportScreen() {
  useNav();
  const [view, setView] = React.useState("By category");
  const [scope, setScope] = React.useState(() => new Set(WF_DEPTS));
  const [indicator, setIndicator] = React.useState(WF_INDICATORS[0]);
  const regs = WF_REGS.filter((r) => scope.has(r.deptId));
  const fish = regs.reduce((s, r) => s + (r.state === "ongoing" ? r.done : r.fish), 0);
  const agg = wfAggregate(regs);
  const toggle = (v) => setScope((s) => { const n = new Set(s); n.has(v) ? n.delete(v) : n.add(v); return n; });
  const bar = (counts) => {
    const tot = counts.reduce((a, b) => a + b, 0) || 1;
    return (
      <div className="mwfr-bar">
        {counts.map((n, i) => n > 0 ? <span key={i} style={{ width: (n / tot * 100) + "%", background: WF_CAT[i].color }} /> : null)}
      </div>
    );
  };
  return (
    <React.Fragment>
      <MHeader back title="Welfare report" sub={regs.length + " registrations · " + fish.toLocaleString("nb-NO") + " fish scored"}
        right={<button className="m-icbtn" aria-label="Download the welfare report" onClick={() => { const f = njExportTable({ cols: ["ID", "Batch", "Location", "Period", "Created", "Modified", "User", "Fish scored", "Fish planned", "State"],
          rows: regs.map((r) => [r.id, r.batch, r.loc, r.period, r.created, r.modified, r.user, r.done, r.fish, r.state]) }, "welfare report", "csv");
          mToast("Downloaded " + regs.length + " registrations · " + f, "download"); }}><MIcon name="download" size={20} /></button>} />
      <div style={{ padding: "0 16px 8px" }}>
        <div className="m-seg" style={{ marginBottom: 8 }}>{M_WFR_VIEWS.map((v) => <button key={v} className={view === v ? "on" : ""} onClick={() => setView(v)}>{v}</button>)}</div>
        <div className="m-chips">
          {WF_DEPTS.map((d) => <button key={d} className={"m-chip" + (scope.has(d) ? " on" : "")} onClick={() => toggle(d)}>{wfDeptLabel(d)}</button>)}
        </div>
      </div>
      <PullScroll><div className="m-pad">
        {!regs.length && <MEmpty size="card" icon="filter-x" title="No registrations in scope" body="Switch a department back on to see its scores." />}
        {!!regs.length && (
          <div className="mwfr-legend">
            {WF_CAT.map((c) => <span key={c.k} className="mwfr-lg"><span className="mwfr-dot" style={{ background: c.color }} />{c.label}</span>)}
          </div>
        )}
        {!!regs.length && view === "By category" && (
          <React.Fragment>
            <div className="m-eyebrow">Score distribution per indicator</div>
            <div className="mc mc-pad">
              {WF_INDICATORS.map((ind) => {
                const c = agg[ind] || [0, 0, 0, 0];
                const tot = c.reduce((a, b) => a + b, 0);
                if (!tot) return null;
                const affected = Math.round((c[1] + c[2] + c[3]) / tot * 100);
                return (
                  <div key={ind} className="mwfr-row">
                    <div className="mwfr-row-h">
                      <span className="mwfr-ind">{ind}</span>
                      <span className="data mwfr-pct" data-hi={affected >= 25 ? "1" : null}>{affected} %</span>
                    </div>
                    {bar(c)}
                    <div className="mwfr-counts data">{c.map((n, i) => i + ":" + n).join("  ")}</div>
                  </div>
                );
              })}
            </div>
            <div className="m-de-help" style={{ marginTop: 10 }}>Percentage is the share of scored fish with any finding (score 1–3). No overall grade is derived.</div>
          </React.Fragment>
        )}
        {!!regs.length && view === "By location" && (
          <React.Fragment>
            <div className="m-eyebrow">Indicator</div>
            <select className="m-note-select" value={indicator} onChange={(e) => setIndicator(e.target.value)} aria-label="Indicator">
              {WF_INDICATORS.map((i) => <option key={i}>{i}</option>)}
            </select>
            <div className="m-eyebrow" style={{ marginTop: 14 }}>{indicator} · per registration</div>
            <div className="mc mc-pad">
              {regs.map((r) => {
                const c = wfCounts(r, indicator);
                const tot = c.reduce((a, b) => a + b, 0);
                const affected = tot ? Math.round((c[1] + c[2] + c[3]) / tot * 100) : 0;
                return (
                  <div key={r.id} className="mwfr-row">
                    <div className="mwfr-row-h">
                      <span className="mwfr-ind">{r.loc}</span>
                      <span className="data mwfr-pct" data-hi={affected >= 25 ? "1" : null}>{affected} %</span>
                    </div>
                    {bar(c)}
                    <div className="mwfr-counts">{r.batch} · {r.period} · {r.user}</div>
                  </div>
                );
              })}
            </div>
          </React.Fragment>
        )}
      </div></PullScroll>
    </React.Fragment>
  );
}

/* ───────────── Trend data export ───────────── */
const M_TEX_RANGES = [["24 h", 24], ["7 d", 168], ["30 d", 720]];
const M_TEX_INTERVALS = ["1 min", "5 min", "1 h", "1 d"];
function MTrendExportSheet({ seed }) {
  const plotted = (trendStore.pens || []).map((p) => p.id);
  const [sel, setSel] = React.useState(() => new Set(seed || plotted));
  const [range, setRange] = React.useState("7 d");
  const [interval, setInterval] = React.useState("5 min");
  const [fmt, setFmt] = React.useState("CSV");
  const [q, setQ] = React.useState("");
  const term = q.trim().toLowerCase();
  const cat = TREND_CATALOG.filter((c) => !term || c.name.toLowerCase().includes(term) || c.tag.toLowerCase().includes(term));
  const toggle = (t) => setSel((s) => { const n = new Set(s); n.has(t) ? n.delete(t) : n.add(t); return n; });
  const go = () => {
    if (!sel.size) return;
    // the same values the charts draw, sampled at the chosen interval over the chosen range
    const pens = [...sel].map((id) => (trendStore.pens || []).find((p) => p.id === id || p.tag === id) || TREND_CATALOG.find((c) => c.tag === id)).filter(Boolean);
    const hrs = (M_TEX_RANGES.find((r) => r[0] === range) || M_TEX_RANGES[1])[1];
    const iv = ({ "1 min": 1, "5 min": 5, "1 h": 60, "1 d": 1440 })[interval] * 60000;
    const end = window.njClockNow ? njClockNow() : Date.now(), start = end - hrs * 3600000;
    const rows = []; for (let t = start; t <= end; t += iv) rows.push([fmtFullTs(t)].concat(pens.map((p) => Math.round(penValueAt(p, t) * 100) / 100)));
    const f = njExportTable({ cols: ["Timestamp"].concat(pens.map((p) => p.name + (p.unit ? " (" + p.unit + ")" : ""))), rows }, "njord-trends " + range, fmt === "CSV" ? "csv" : "xlsx");
    mCloseSheet();
    mToast("Downloaded " + rows.length.toLocaleString("nb-NO") + " rows × " + pens.length + " · " + f, "download");
  };
  return (
    <div className="m-sheet-scrim" onClick={mCloseSheet}>
      <div className="m-sheet" onClick={(e) => e.stopPropagation()} style={{ padding: 16, maxHeight: "92%", display: "flex", flexDirection: "column" }}>
        <div className="m-sheet-grip" />
        <div className="m-confirm-t" style={{ marginBottom: 2 }}>Export trend data</div>
        <div className="m-lrow-s" style={{ marginBottom: 12 }}>Raw sampled values. No need to plot them first.</div>
        <div className="mde-2col" style={{ marginTop: 0 }}>
          <div><div className="m-note-field-l">Range</div>
            <div className="m-seg">{M_TEX_RANGES.map(([k]) => <button key={k} className={range === k ? "on" : ""} onClick={() => setRange(k)}>{k}</button>)}</div></div>
          <div><div className="m-note-field-l">Format</div>
            <div className="m-seg">{["CSV", "XLSX"].map((f) => <button key={f} className={fmt === f ? "on" : ""} onClick={() => setFmt(f)}>{f}</button>)}</div></div>
        </div>
        <div className="m-note-field-l" style={{ marginTop: 14 }}>Interval</div>
        <div className="m-seg">{M_TEX_INTERVALS.map((i) => <button key={i} className={interval === i ? "on" : ""} onClick={() => setInterval(i)}>{i}</button>)}</div>
        <div className="m-note-field-l" style={{ marginTop: 14 }}>Parameters <span style={{ fontWeight: 400, color: "var(--slate-400)" }}>{sel.size} selected</span></div>
        <div className="m-searchbar"><MIcon name="search" size={20} color="var(--slate-400)" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name or tag…" aria-label="Search parameters" /></div>
        <div className="mtex-list">
          {cat.map((c) => (
            <label key={c.tag} className="mtex-row">
              <input type="checkbox" checked={sel.has(c.tag)} onChange={() => toggle(c.tag)} />
              <span className="mtex-name">{c.name}</span>
              <span className="mtex-tag data">{c.tag}</span>
            </label>
          ))}
        </div>
        <div className="m-actions" style={{ marginTop: 12 }}>
          <button className="m-btn m-btn-secondary" onClick={mCloseSheet}>Cancel</button>
          <button className="m-btn m-btn-primary" disabled={!sel.size} onClick={go}><MIcon name="download" size={16} /> Download</button>
        </div>
      </div>
    </div>
  );
}
Object.assign(window, { MMaturationScreen, MMbRoundSheet, MWelfareReportScreen, MTrendExportSheet });
