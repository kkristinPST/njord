// trends-mobile.jsx — mobile Analytics rebuilt on the DESKTOP trend engine (lib/trends.jsx):
// the same pen catalog, the same persisted working set (`nj_trend_pens_v1`) and the same
// Trend Groups store (`nj_trend_groups_v1`), so a group saved in the control room opens on a
// phone and vice versa. Adds the two things mobile was missing: multi-pen compare and the
// discrete-alarm Event Timeline.

const MT_RANGES = ["1h", "6h", "24h", "7d"];

function useMTrends() {
  const [, force] = React.useReducer((x) => x + 1, 0);
  React.useEffect(() => trendStore.sub(force), []);
  return trendStore;
}
function useMTrendGroups() {
  const [, force] = React.useReducer((x) => x + 1, 0);
  React.useEffect(() => trendGroupStore.sub(force), []);
  return trendGroupStore;
}

// ---------- ONE send-to-trends contract (desktop `njSendToTrend` + `njTrendToast`) ----------
// ADD to the plotted set (never replace it), stay on the screen, and confirm with a toast that
// names what was sent and offers Open Trends. Used from screens OUTSIDE Analytics.
function mOpenTrends() { if (navStore.tab !== "more") mTab("more"); navStore.reset(); mPush("analytics", {}); }
function mSendToTrends(tags, label) {
  const list = (tags || []).filter(Boolean);
  if (!list.length) return;
  const had = new Set(trendStore.pens.map((p) => p.id));
  const pens = list.map((t) => resolveTrendPen(t));
  pens.forEach((p) => trendStore.add(p));
  const fresh = pens.filter((p) => !had.has(p.id)).length;
  const what = label || (pens.length === 1 ? pens[0].name : pens.length + " signals");
  mToast(fresh ? what + " sent to Trends" : what + (pens.length === 1 ? " is" : " are") + " already in Trends", "line-chart", { label: "Open Trends", fn: mOpenTrends });
}

// ---------- multi-pen compare chart ----------
// Pens carry different units (%, pH, mbar), so each series is normalised to its own min/max
// over the window and the legend carries the real values. Same decision as the desktop chart's
// per-pen axis, adapted to a 360px-wide screen.
// mobile uses its own deterministic generator (`mSeries`) so the curves read like process
// data — the desktop engine's `trendSeries` falls back to a plain sine without lib/dialogs.
const MT_POINTS = { "1h": 40, "6h": 60, "24h": 72, "7d": 84 };
function mPenSeries(pen, range) { return mSeries(pen.tag + range, MT_POINTS[range] || 60, pen.base, pen.amp, null); }

// ---------- what the chart may honestly draw for one pen ----------
// Desktop rules (lib/trends.jsx), applied to the phone's chart:
//  · a DATA GAP (`njPenGaps`, historian holds no samples) is drawn as a gap — the line breaks
//    and the hole is shaded — never bridged by interpolation;
//  · a MANUAL data-entry pen plots its REAL readings (`njManualReadings`) as dots on a dotted
//    connector — never a synthesised curve. No reading in the window is a stated state.
// x is 0…1 across the window (−range … now). Returns { pts:[{x,v}], gaps:[[x0,x1]], manual }.
const MT_SPAN_MS = { "1h": 3600e3, "6h": 6 * 3600e3, "24h": 24 * 3600e3, "7d": 7 * 24 * 3600e3 };
function mPenView(pen, range) {
  const span = MT_SPAN_MS[range] || MT_SPAN_MS["6h"];
  const now = window.njNow ? njNow() : Date.now(), t0 = now - span;
  const toX = (t) => (t - t0) / span;
  const man = window.njManualReadings ? njManualReadings(pen) : null;
  if (man) return { manual: true, gaps: [], pts: man.filter((p) => p.t >= t0 && p.t <= now).map((p) => ({ x: toX(p.t), v: p.v })) };
  const d = mPenSeries(pen, range);
  const gaps = (window.njPenGaps ? njPenGaps(pen) : []).filter((g) => g[1] > t0 && g[0] < now)
    .map((g) => [Math.max(0, toX(g[0])), Math.min(1, toX(g[1]))]);
  const inGap = (x) => gaps.some((g) => x > g[0] && x < g[1]);
  const pts = [];
  d.forEach((v, i) => { const x = i / (d.length - 1); if (!inGap(x)) pts.push({ x, v }); });
  return { manual: false, gaps, pts };
}

function MCompareChart({ pens, range, h = 156 }) {
  const W = 320;
  const series = pens.map((p) => ({ pen: p, view: mPenView(p, range) }));
  // a pen with Dynamic scale off is drawn against ITS OWN fixed range, so a boolean-ish signal
  // pinned to 0–2 stops reading as noise — same rule as the desktop chart's norm(pts, pen)
  const scaler = (pts, pen) => {
    const vals = pts.map((p) => p.v);
    const fixed = pen.dyn === false && pen.rMin != null && pen.rMax != null && pen.rMax !== pen.rMin;
    const min = fixed ? Math.min(pen.rMin, pen.rMax) : Math.min.apply(null, vals);
    const max = fixed ? Math.max(pen.rMin, pen.rMax) : Math.max.apply(null, vals);
    const rng = (max - min) || 1;
    const clamp = (f) => Math.max(0, Math.min(1, f));
    return (v) => h - clamp((v - min) / rng) * (h - 14) - 7;
  };
  // the path BREAKS wherever a gap sits between two consecutive samples
  const path = ({ pts, gaps }, y) => pts.map((p, i) => {
    const brk = i === 0 || gaps.some((g) => g[0] < p.x && g[1] > pts[i - 1].x);
    return (brk ? "M" : "L") + (p.x * W).toFixed(1) + "," + y(p.v).toFixed(1);
  }).join(" ");
  const shownGaps = series.filter((s) => !s.pen.hidden).flatMap((s) => s.view.gaps);
  const anyManual = series.some((s) => s.view.manual && !s.pen.hidden);
  const emptyManual = series.filter((s) => s.view.manual && !s.pen.hidden && !s.view.pts.length);
  return (
    <div className="mt-chart">
      <svg viewBox={"0 0 " + W + " " + h} preserveAspectRatio="none" style={{ width: "100%", height: h }}>
        {[0.25, 0.5, 0.75].map((f) => <line key={f} x1="0" y1={h * f} x2={W} y2={h * f} stroke="var(--slate-100)" strokeWidth="1" vectorEffect="non-scaling-stroke" />)}
        {shownGaps.map((g, i) => <rect key={"g" + i} className="mt-gap" x={g[0] * W} y="0" width={Math.max(1, (g[1] - g[0]) * W)} height={h} />)}
        {series.map(({ pen, view }) => {
          if (!view.pts.length) return null;
          const y = scaler(view.pts, pen);
          return (
            <g key={pen.id} opacity={pen.hidden ? 0 : 1}>
              <path d={path(view, y)} fill="none" stroke={pen.color} strokeWidth={view.manual ? 1.4 : 2} strokeDasharray={view.manual ? "2 4" : undefined}
                strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
              {view.manual && view.pts.map((p, i) => <ellipse key={i} cx={p.x * W} cy={y(p.v)} rx="3.2" ry={3.2 * (h / 156)} fill={pen.color} />)}
            </g>
          );
        })}
      </svg>
      <div className="mt-chart-x"><span>−{range}</span><span>{pens.some((p) => p.dyn === false) ? "mixed · fixed + auto scale" : "normalised per pen"}</span><span>now</span></div>
      {(shownGaps.length > 0 || anyManual) && (
        <div className="mt-chart-key">
          {shownGaps.length > 0 && <span><i className="mt-key-gap" /> No data</span>}
          {anyManual && <span><i className="mt-key-man" /> Manual reading</span>}
        </div>
      )}
      {emptyManual.map((s) => <div key={s.pen.id} className="mt-chart-note">{s.pen.name}: no readings in this time range</div>)}
    </div>
  );
}

// min / max / avg over the window in view — one pass over the SAME samples the chart draws
function mPenStats(d) {
  if (!d || !d.length) return null;
  let mn = Infinity, mx = -Infinity, sum = 0;
  d.forEach((v) => { if (v < mn) mn = v; if (v > mx) mx = v; sum += v; });
  return { min: mn, max: mx, avg: sum / d.length };
}

// ---------- per-pen vertical scale (desktop's .an-pen-scale, as a sheet) ----------
function MPenScaleSheet({ pen }) {
  const dyn = pen.dyn !== false;
  const [mn, setMn] = React.useState(pen.rMin != null ? String(pen.rMin) : "");
  const [mx, setMx] = React.useState(pen.rMax != null ? String(pen.rMax) : "");
  const apply = () => {
    const a = parseFloat(mn), b = parseFloat(mx);
    if (isNaN(a) || isNaN(b) || a === b) { mToast("Enter a range min and max", "alert-triangle"); return; }
    trendStore.setPenRange(pen.id, a, b);
    mCloseSheet(); mToast(pen.name + " fixed to " + a + "\u2013" + b + " " + pen.unit, "ruler");
  };
  return (
    <div className="m-sheet-scrim" onClick={mCloseSheet}>
      <div className="m-sheet" onClick={(e) => e.stopPropagation()} style={{ padding: 16 }}>
        <div className="m-sheet-grip" />
        <div className="m-confirm-t">Vertical scale</div>
        <div className="m-lrow-s" style={{ whiteSpace: "normal", marginBottom: 12 }}>{pen.name} · <span className="tag">{pen.tag}</span></div>
        <div className="m-seg">
          <button className={dyn ? "on" : ""} onClick={() => { trendStore.setPenDyn(pen.id, true); mCloseSheet(); mToast(pen.name + " · dynamic scale", "ruler"); }}>Dynamic</button>
          <button className={!dyn ? "on" : ""} onClick={() => trendStore.setPenDyn(pen.id, false)}>Fixed range</button>
        </div>
        <div className="m-de-help" style={{ marginTop: 6 }}>{dyn ? "The line fills the plot, fitted to the data in view." : "The line is drawn against the range below, whatever the data does."}</div>
        {!dyn && (
          <React.Fragment>
            <div className="mt-scale-rng">
              <label><span className="m-note-field-l">Range min</span>
                <input className="m-input" type="number" inputMode="decimal" value={mn} onChange={(e) => setMn(e.target.value)} /></label>
              <label><span className="m-note-field-l">Range max</span>
                <input className="m-input" type="number" inputMode="decimal" value={mx} onChange={(e) => setMx(e.target.value)} /></label>
            </div>
            <div className="m-actions"><button className="m-btn m-btn-secondary" onClick={mCloseSheet}>Cancel</button>
              <button className="m-btn m-btn-primary" onClick={apply}><MIcon name="check" size={16} /> Apply</button></div>
          </React.Fragment>
        )}
        {dyn && <div className="m-actions"><button className="m-btn m-btn-secondary" onClick={mCloseSheet}>Done</button></div>}
      </div>
    </div>
  );
}

// ---------- Browse signals (system → equipment → parameter tree) ----------
// Same tree as the control room (`trendTree` in lib/trends.jsx). A filter auto-expands every
// node — nobody opens ten folders on a phone to find a hit.
function MSignalTreeScreen() {
  useNav(); const store = useMTrends();
  const [q, setQ] = React.useState("");
  const [open, setOpen] = React.useState(() => new Set());
  const [sel, setSel] = React.useState(() => new Set());
  const plotted = new Set(store.pens.map((p) => p.id));
  const term = q.trim().toLowerCase();
  const hit = (c) => !term || c.name.toLowerCase().includes(term) || c.tag.toLowerCase().includes(term) || c.group.toLowerCase().includes(term);
  const tree = React.useMemo(trendTree, []);
  const shown = tree.map((g) => ({
    group: g.group,
    equips: g.equips.map((e) => ({ eq: e.eq, items: e.items.filter(hit) })).filter((e) => e.items.length),
  })).filter((g) => g.equips.length);
  const nMatch = shown.reduce((a, g) => a + g.equips.reduce((b, e) => b + e.items.length, 0), 0);
  const isOpen = (k) => (term ? true : open.has(k));
  const toggleOpen = (k) => setOpen((s) => { const n = new Set(s); n.has(k) ? n.delete(k) : n.add(k); return n; });
  const toggleSel = (t) => setSel((s) => { const n = new Set(s); n.has(t) ? n.delete(t) : n.add(t); return n; });
  const selectEquip = (items) => {
    const free = items.filter((c) => !plotted.has(c.tag)).map((c) => c.tag);
    const allOn = free.length && free.every((t) => sel.has(t));
    setSel((s) => { const n = new Set(s); free.forEach((t) => { allOn ? n.delete(t) : n.add(t); }); return n; });
  };
  const apply = () => {
    const tags = [...sel];
    tags.forEach((t) => trendStore.add(resolveTrendPen(t)));
    mBack();
    mToast(tags.length === 1 ? "1 signal sent to Trends" : tags.length + " signals sent to Trends", "line-chart");
  };
  return (
    <React.Fragment>
      <MHeader back title="Browse signals" sub={TREND_CATALOG.length + " catalogued · " + plotted.size + " plotted"} />
      <PullScroll><div className="m-pad">
        <div className="m-searchbar" style={{ marginBottom: 8 }}><MIcon name="search" size={20} color="var(--slate-400)" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter signal name or tag…" aria-label="Filter signals" /></div>
        <div className="m-de-help" style={{ marginBottom: 10 }}>{term ? nMatch + " of " + TREND_CATALOG.length + " match" : "System → equipment → parameter"}</div>
        {!shown.length && <MEmpty size="card" icon="search-x" title="No signal matches" body="Try the equipment tag, or part of the parameter name." />}
        <div className="mtree">
          {shown.map((g) => (
            <div className="mtree-group" key={g.group}>
              <button className="mtree-node mtree-l1" onClick={() => toggleOpen(g.group)} aria-expanded={isOpen(g.group)}>
                <MIcon name={isOpen(g.group) ? "chevron-down" : "chevron-right"} size={16} />
                <MIcon name={isOpen(g.group) ? "folder-open" : "folder"} size={16} color="var(--slate-500)" />
                <span className="mtree-lbl">{g.group}</span>
                <span className="mtree-n data">{g.equips.reduce((a, e) => a + e.items.length, 0)}</span>
              </button>
              {isOpen(g.group) && g.equips.map((e) => {
                const k = g.group + "/" + e.eq;
                const allPlotted = e.items.every((c) => plotted.has(c.tag));
                return (
                  <div key={k}>
                    <div className="mtree-node mtree-l2">
                      <button className="mtree-node-btn" onClick={() => toggleOpen(k)} aria-expanded={isOpen(k)}>
                        <MIcon name={isOpen(k) ? "chevron-down" : "chevron-right"} size={16} />
                        <MIcon name="box" size={16} color="var(--slate-500)" />
                        <span className="mtree-lbl data">{e.eq}</span>
                        <span className="mtree-n data">{e.items.length}</span>
                      </button>
                      <button className="mtree-all" disabled={allPlotted} onClick={() => selectEquip(e.items)}>All</button>
                    </div>
                    {isOpen(k) && e.items.map((c) => {
                      const on = plotted.has(c.tag);
                      return (
                        <button key={c.tag} className={"mtree-leaf" + (on ? " plotted" : "")} disabled={on} onClick={() => toggleSel(c.tag)}
                          aria-label={c.name + " " + c.tag + (on ? " (already plotted)" : "")}>
                          <span className={"mratn-check" + (on || sel.has(c.tag) ? " on" : "")}>{(on || sel.has(c.tag)) && <MIcon name="check" size={14} color="#fff" />}</span>
                          <span className="mtree-leaf-main">
                            <span className="mtree-leaf-t">{c.name}</span>
                            <span className="mtree-leaf-s"><span className="tag">{c.tag}</span> · {c.unit}</span>
                          </span>
                          {on && <span className="mtree-leaf-on">plotted</span>}
                        </button>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div></PullScroll>
      <div className="mtree-bar">
        <span className="mtree-bar-n">{sel.size ? sel.size + (sel.size === 1 ? " signal selected" : " signals selected") : "Select the signals to plot"}</span>
        <button className="m-btn m-btn-primary" disabled={!sel.size} onClick={apply}><MIcon name="plus" size={16} /> Add{sel.size ? " " + sel.size : ""}</button>
      </div>
    </React.Fragment>
  );
}

// ---------- catalog picker ----------
function MPenPickerSheet() {
  const [q, setQ] = React.useState("");
  const active = new Set(trendStore.pens.map((p) => p.tag));
  const ql = q.trim().toLowerCase();
  const rows = TREND_CATALOG.filter((c) => !active.has(c.tag) && (!ql || (c.name + " " + c.tag + " " + c.group).toLowerCase().includes(ql)));
  const groups = [...new Set(rows.map((r) => r.group))];
  return (
    <div className="m-sheet-scrim" onClick={mCloseSheet}>
      <div className="m-sheet" onClick={(e) => e.stopPropagation()} style={{ padding: 16 }}>
        <div className="m-sheet-grip" />
        <div className="m-confirm-t">Add parameter</div>
        <div className="m-searchbar"><MIcon name="search" size={20} color="var(--slate-400)" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search the catalog…" aria-label="Search parameters" /></div>
        <div style={{ overflowY: "auto", flex: 1, minHeight: 0 }}>
          {groups.map((g) => (
            <React.Fragment key={g}>
              <div className="m-eyebrow" style={{ margin: "12px 2px 6px" }}>{g}</div>
              <div className="m-list">
                {rows.filter((r) => r.group === g).map((c) => (
                  <button key={c.tag} className="m-lrow" onClick={() => { trendStore.add(resolveTrendPen(c.tag)); mCloseSheet(); mToast(c.name + " sent to Trends", "line-chart"); }}>
                    <span className="m-lrow-ic"><MIcon name="plus" size={16} /></span>
                    <div className="m-lrow-main"><div className="m-lrow-t" style={{ fontSize: 14 }}>{c.name}</div><div className="m-lrow-s"><span className="tag">{c.tag}</span> · {c.unit}</div></div>
                  </button>
                ))}
              </div>
            </React.Fragment>
          ))}
          {!rows.length && <MInline>Every matching parameter is already a pen.</MInline>}
        </div>
        <div className="m-actions"><button className="m-btn m-btn-secondary" onClick={mCloseSheet}>Done</button>
          <button className="m-btn m-btn-primary" onClick={() => { mCloseSheet(); mPush("signalTree", {}); }}><MIcon name="folder-tree" size={16} /> Browse tree</button></div>
      </div>
    </div>
  );
}

// ---------- Trend Groups ----------
function MTgEditorSheet({ group, seedPens }) {
  const [name, setName] = React.useState(group ? group.name : "");
  const [vis, setVis] = React.useState(group ? group.visibility : "private");
  const [q, setQ] = React.useState("");
  const [tags, setTags] = React.useState(() => new Set(((group ? group.pens : seedPens) || []).map((p) => p.tag)));
  const ql = q.trim().toLowerCase();
  const rows = TREND_CATALOG.filter((c) => !ql || (c.name + " " + c.tag + " " + c.group).toLowerCase().includes(ql));
  const groups = [...new Set(rows.map((r) => r.group))];
  const valid = name.trim() && tags.size > 0;
  const save = () => {
    const pens = TREND_CATALOG.filter((c) => tags.has(c.tag)).map(penDef);
    if (group) { trendGroupStore.update(group.id, { name, visibility: vis, pens }); mToast("Group updated · " + name.trim(), "check"); }
    else { trendGroupStore.create({ name, visibility: vis, pens }); mToast("Group saved · " + name.trim(), "check"); }
    mCloseSheet();
  };
  return (
    <div className="m-sheet-scrim" onClick={mCloseSheet}>
      <div className="m-sheet" onClick={(e) => e.stopPropagation()} style={{ padding: 16 }}>
        <div className="m-sheet-grip" />
        <div className="m-confirm-t">{group ? "Edit trend group" : "New trend group"}</div>
        <div className="m-note-field-l">Name</div>
        <input className="m-input" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Morning check · DPT1" autoFocus />
        <div className="m-note-field-l" style={{ marginTop: 14 }}>Visibility</div>
        <div className="m-seg">
          <button className={vis === "private" ? "on" : ""} onClick={() => setVis("private")}>Private</button>
          <button className={vis === "shared" ? "on" : ""} onClick={() => setVis("shared")}>Shared</button>
        </div>
        <div className="m-de-help" style={{ marginTop: 6 }}>{vis === "private" ? "Only you see this group." : "Everyone on the site can load it."}</div>
        <div className="m-note-field-l" style={{ marginTop: 14 }}>Parameters <span className="data" style={{ color: "var(--slate-500)" }}>{tags.size}</span></div>
        <div className="m-searchbar"><MIcon name="search" size={20} color="var(--slate-400)" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search the catalog…" aria-label="Search parameters" /></div>
        <div style={{ overflowY: "auto", flex: 1, minHeight: 120 }}>
          {groups.map((g) => (
            <React.Fragment key={g}>
              <div className="m-eyebrow" style={{ margin: "10px 2px 6px" }}>{g}</div>
              <div className="m-list">
                {rows.filter((r) => r.group === g).map((c) => {
                  const on = tags.has(c.tag);
                  return (
                    <button key={c.tag} className="m-lrow" onClick={() => setTags((p) => { const n = new Set(p); n.has(c.tag) ? n.delete(c.tag) : n.add(c.tag); return n; })}>
                      <span className={"mratn-check" + (on ? " on" : "")}>{on && <MIcon name="check" size={14} color="#fff" />}</span>
                      <div className="m-lrow-main"><div className="m-lrow-t" style={{ fontSize: 14 }}>{c.name}</div><div className="m-lrow-s"><span className="tag">{c.tag}</span> · {c.unit}</div></div>
                    </button>
                  );
                })}
              </div>
            </React.Fragment>
          ))}
        </div>
        <div className="m-actions">
          <button className="m-btn m-btn-secondary" onClick={mCloseSheet}>Cancel</button>
          <button className="m-btn m-btn-primary" disabled={!valid} onClick={save}><MIcon name="check" size={16} /> Save</button>
        </div>
      </div>
    </div>
  );
}

const MTG_SCOPES = ["All", "Mine", "Shared"];
function TrendGroupsScreen() {
  useNav(); const store = useMTrendGroups();
  const [scope, setScope] = React.useState("All");
  const [q, setQ] = React.useState("");
  const ql = q.trim().toLowerCase();
  const rows = store.groups.filter((g) => (scope === "All" || (scope === "Mine" ? trendGroupIsOwner(g) : g.visibility === "shared"))
    && (!ql || g.name.toLowerCase().includes(ql)));
  const load = (g) => { trendStore.setPens(groupToPens(g)); mBack(); mToast(g.name + " loaded · " + (g.pens || []).length + " signals", "line-chart"); };
  const actions = (g) => mSheet(
    <div className="m-sheet-scrim" onClick={mCloseSheet}>
      <div className="m-sheet" onClick={(e) => e.stopPropagation()} style={{ padding: 16 }}>
        <div className="m-sheet-grip" />
        <div className="m-confirm-t">{g.name}</div>
        <div className="tag" style={{ fontSize: 12, marginBottom: 10 }}>{(g.pens || []).length} signals · {g.visibility} · {g.owner}</div>
        <div className="m-list">
          <button className="m-lrow" onClick={() => { mCloseSheet(); load(g); }}><span className="m-lrow-ic"><MIcon name="line-chart" size={20} /></span><div className="m-lrow-main"><div className="m-lrow-t">Load into trends</div><div className="m-lrow-s">Replaces the current pens</div></div></button>
          {trendGroupIsOwner(g) && <button className="m-lrow" onClick={() => mSheet(<MTgEditorSheet group={g} />)}><span className="m-lrow-ic"><MIcon name="pencil" size={20} /></span><div className="m-lrow-main"><div className="m-lrow-t">Edit</div><div className="m-lrow-s">Name, visibility, parameters</div></div></button>}
          <button className="m-lrow" onClick={() => { trendGroupStore.duplicate(g.id); mCloseSheet(); mToast("Duplicated · private copy created", "copy"); }}><span className="m-lrow-ic"><MIcon name="copy" size={20} /></span><div className="m-lrow-main"><div className="m-lrow-t">Duplicate</div><div className="m-lrow-s">Creates a private copy you own</div></div></button>
          {trendGroupIsOwner(g) && <button className="m-lrow" onClick={() => { mCloseSheet(); mConfirm({ title: "Delete " + g.name + "?", body: "The group is removed for everyone it is shared with.", danger: true, confirmLabel: "Delete group", onConfirm: () => { trendGroupStore.remove(g.id); mToast("Group deleted", "trash-2"); } }); }}><span className="m-lrow-ic" style={{ color: "var(--critical-text)" }}><MIcon name="trash-2" size={20} /></span><div className="m-lrow-main"><div className="m-lrow-t">Delete</div><div className="m-lrow-s">Cannot be undone</div></div></button>}
        </div>
        <div className="m-actions"><button className="m-btn m-btn-secondary" onClick={mCloseSheet}>Cancel</button></div>
      </div>
    </div>
  );
  return (
    <React.Fragment>
      <MHeader back title="Trend Groups" sub={store.groups.length + " saved parameter sets"}
        right={<button className="m-icbtn" aria-label="New Trend Group" onClick={() => mSheet(<MTgEditorSheet />)}><MIcon name="plus" size={20} /></button>} />
      <PullScroll><div className="m-pad">
        <div className="m-searchbar" style={{ marginBottom: 8 }}><MIcon name="search" size={20} color="var(--slate-400)" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search groups…" aria-label="Search Trend Groups" /></div>
        <div className="m-seg" style={{ marginBottom: 12 }}>{MTG_SCOPES.map((s) => <button key={s} className={scope === s ? "on" : ""} onClick={() => setScope(s)}>{s}</button>)}</div>
        <div className="m-list">
          {rows.map((g) => (
            <button key={g.id} className="m-lrow" onClick={() => load(g)}>
              <span className="m-lrow-ic"><MIcon name={g.visibility === "shared" ? "users" : "lock"} size={16} /></span>
              <div className="m-lrow-main">
                <div className="m-lrow-t" style={{ fontSize: 14 }}>{g.name}</div>
                <div className="m-lrow-s"><span className="data">{(g.pens || []).length}</span> signals · {trendGroupIsOwner(g) ? "You" : g.owner} · {g.updated}</div>
                <div className="mt-pendots">{(g.pens || []).slice(0, 6).map((p, i) => <span key={i} style={{ background: TREND_PALETTE[i % TREND_PALETTE.length] }} />)}</div>
              </div>
              <span className="m-lrow-r"><span className="m-icbtn" role="button" tabIndex={0} aria-label={"Actions for " + g.name}
                onClick={(e) => { e.stopPropagation(); actions(g); }} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.stopPropagation(); actions(g); } }}>
                <MIcon name="more-vertical" size={20} /></span></span>
            </button>
          ))}
          {!rows.length && <MInline icon="filter-x">No groups in this filter.</MInline>}
        </div>
      </div></PullScroll>
    </React.Fragment>
  );
}

// ---------- Event timeline (discrete alarms — mirrors desktop genEventSeq) ----------
function mEventSeq(a) {
  const seedStr = a.id || a.tag || "x";
  let h = 0; for (let i = 0; i < seedStr.length; i++) h = (h * 31 + seedStr.charCodeAt(i)) % 997;
  const rows = [
    { d: -14, s: "Signal quality degraded", k: "info" },
    { d: -6 - (h % 4), s: "Watchdog threshold approached", k: "info" },
    { d: 0, s: a.alarm, k: "focal" },
    { d: 2 + (h % 3), s: "Fault latched, output inhibited", k: "warn" },
    { d: 9 + (h % 6), s: a.state === "ack" ? "Acknowledged · E. Sørensen" : "Auto-diagnostic logged", k: "info" },
  ];
  return rows.sort((x, y) => y.d - x.d);
}
function MEventTimeline({ a }) {
  const rows = mEventSeq(a);
  return (
    <div className="mc mc-pad" style={{ marginTop: 12 }}>
      <div className="m-inline" style={{ gap: 10, marginBottom: 4 }}>
        <span className="m-lrow-ic" style={{ width: 32, height: 32 }}><MIcon name="zap" size={16} /></span>
        <div><div style={{ fontSize: 14, fontWeight: 700 }}>Event timeline</div>
          <div className="m-lrow-s" style={{ whiteSpace: "normal" }}>{a.tag} · discrete signal, no process value to plot</div></div>
      </div>
      <div className="mt-evt-list">
        {rows.map((r, i) => (
          <div key={i} className={"mt-evt" + (r.k === "focal" ? " focal" : "")}>
            <span className="mt-evt-t data">{r.d === 0 ? "0 min" : (r.d > 0 ? "+" : "−") + Math.abs(r.d) + " min"}</span>
            <span className="mt-evt-dot" style={{ background: r.k === "focal" ? MSEV[a.level].dot : r.k === "warn" ? "var(--warning)" : "var(--slate-300)" }} />
            <span className="mt-evt-s">{r.s}</span>
            {r.k === "focal" && <span className="mt-evt-tag">alarm</span>}
          </div>
        ))}
      </div>
      <div className="m-de-help" style={{ marginTop: 10 }}>Offsets are relative to the alarm, which activated {mAgo(a.min)} ago.</div>
    </div>
  );
}

// ---------- Analytics (rebuilt on the shared pen store) ----------
function AnalyticsScreen() {
  useNav(); const store = useMTrends();
  const [range, setRange] = React.useState("6h");
  const loadingRange = useMLoading(["range:" + range]);
  const pens = store.pens;
  const visible = pens.filter((p) => !p.hidden);
  return (
    <React.Fragment>
      <MHeader back title="Analytics" sub={pens.length + " signals · " + range}
        right={<React.Fragment>
          <button className="m-icbtn" aria-label="Download trend data" onClick={() => mSheet(<MTrendExportSheet />)}><MIcon name="download" size={20} /></button>
          <button className="m-icbtn" aria-label="Browse signals" onClick={() => mPush("signalTree", {})}><MIcon name="folder-tree" size={20} /></button>
          <button className="m-icbtn" aria-label="Trend Groups" onClick={() => mPush("trendGroups", {})}><MIcon name="folder-open" size={20} /></button>
        </React.Fragment>} />
      <PullScroll><div className="m-pad">
        <div className="m-seg" style={{ marginBottom: 12 }}>{MT_RANGES.map((r) => <button key={r} className={range === r ? "on" : ""} onClick={() => setRange(r)}>{r}</button>)}</div>
        {visible.length > 0 ? (
          <div className="mc mc-pad">
            <div className="m-inline" style={{ justifyContent: "space-between", marginBottom: 8 }}>
              <span className="m-eyebrow" style={{ margin: 0 }}>Compare · {visible.length} signals</span>
              <span className="tag" style={{ fontSize: 10 }}>{range}</span>
            </div>
            {loadingRange
              ? <MSkeleton variant="chart" height={150} note={"Sampling " + visible.length + (visible.length === 1 ? " signal \u00b7 " : " signals \u00b7 ") + range + "\u2026"} />
              : <MCompareChart pens={visible} range={range} />}
          </div>
        ) : <MEmpty size="card" icon="line-chart" title="No visible signals" body="Add a parameter, or load a saved trend group."
              action={<button className="m-btn m-btn-primary" onClick={() => mPush("signalTree", {})}><MIcon name="folder-tree" size={16} /> Browse signals</button>} />}

        <div className="m-eyebrow">Signals <button type="button" className="lnk" onClick={() => mSheet(<MTgEditorSheet seedPens={pens} />)}>Save as group <MIcon name="bookmark" size={14} /></button></div>
        <div className="m-list">
          {pens.map((p) => {
            // stats + current value from the SAME samples the chart draws (gaps excluded); a manual
            // pen with no reading in range shows its last reading ever, else "—", never a made-up 0
            const pv = mPenView(p, range); const vals = pv.pts.map((x) => x.v);
            const cur = window.njPenCurrent ? njPenCurrent(p, pv.pts) : (vals.length ? vals[vals.length - 1] : null);
            const st = mPenStats(vals);
            const dec = Math.abs(p.base || (cur || 0)) < 5 ? 2 : Math.abs(p.base || (cur || 0)) < 50 ? 1 : 0;
            const fmt = (v) => (v == null || isNaN(v) ? "—" : v.toFixed(dec));
            const fixed = p.dyn === false && p.rMin != null && p.rMax != null;
            return (
              <div key={p.id} className="mt-pen">
              <div className="m-lrow" style={{ cursor: "default", borderBottom: 0 }}>
                <span className="mt-swatch" style={{ background: p.color, opacity: p.hidden ? .3 : 1 }} />
                <div className="m-lrow-main" {...mActivate(() => mPush("chart", { tag: p.tag, title: p.name }), "Open trend for " + p.name)} style={{ cursor: "pointer" }}>
                  <div className="m-lrow-t" style={{ fontSize: 14 }}>{p.name}</div>
                  <div className="m-lrow-s"><span className="tag">{p.tag}</span> · {p.group}</div>
                </div>
                <span className="data" style={{ fontSize: 12, fontWeight: 700, minWidth: 54, textAlign: "right" }}>{fmt(cur)} <span style={{ color: "var(--slate-400)", fontSize: 10 }}>{p.unit}</span></span>
                <button className="m-icbtn" aria-label={(p.hidden ? "Show " : "Hide ") + p.name} onClick={() => trendStore.toggle(p.id)}><MIcon name={p.hidden ? "eye-off" : "eye"} size={16} /></button>
                <button className="m-icbtn" aria-label={"Remove " + p.name} onClick={() => { trendStore.remove(p.id); mToast(p.name + " removed", "x"); }}><MIcon name="minus-circle" size={16} /></button>
              </div>
              {/* min / max / avg over the window in view + the per-signal vertical scale */}
              <div className="mt-stats">
                <span className="mt-stat"><i>Min</i><b className="data">{fmt(st && st.min)}</b></span>
                <span className="mt-stat"><i>Max</i><b className="data">{fmt(st && st.max)}</b></span>
                <span className="mt-stat"><i>Avg</i><b className="data">{fmt(st && st.avg)}</b></span>
                <button className={"mt-scalebtn" + (fixed ? " on" : "")} onClick={() => mSheet(<MPenScaleSheet pen={p} />)}
                  aria-label={"Vertical scale for " + p.name + " · " + (fixed ? p.rMin + " to " + p.rMax : "auto")}>
                  <MIcon name="ruler" size={14} /> {fixed ? fmt(p.rMin) + "–" + fmt(p.rMax) : "Auto"}
                </button>
              </div>
              </div>
            );
          })}
          {!pens.length && <MInline>No signals yet. Browse the catalog or load a trend group.</MInline>}
        </div>
        <div className="m-actions">
          <button className="m-btn m-btn-secondary" onClick={() => mSheet(<MPenPickerSheet />)}><MIcon name="plus" size={16} /> Add one</button>
          <button className="m-btn m-btn-primary" onClick={() => mPush("signalTree", {})}><MIcon name="folder-tree" size={16} /> Browse signals</button>
        </div>
      </div></PullScroll>
    </React.Fragment>
  );
}

Object.assign(window, { mSendToTrends, mOpenTrends, AnalyticsScreen, TrendGroupsScreen, MSignalTreeScreen, MCompareChart, MPenPickerSheet, MPenScaleSheet, mPenStats, MTgEditorSheet, MEventTimeline, mEventSeq, useMTrends, useMTrendGroups });
