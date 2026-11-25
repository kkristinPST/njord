// dash-layout.jsx — LOCAL WORK (not in Claude Design; see the commit that added it).
// The customisable Dashboard: a widget registry, a persisted per-browser layout (order, which
// widgets show, width), an edit mode with drag-and-drop plus keyboard/touch move buttons, and the
// "Recently deactivated" widget that the start-of-shift check needs (Nov 2026 operator feedback:
// at handover operators look for NEW active alarms and for alarms RECENTLY turned off).
//
// start.jsx builds each widget's content and hands it to <DashGrid>; this file owns layout only.

// Registry. Array order = the default order. `sizes` are the widths a widget may take on the
// 3-column grid (1 = narrow, 2 = wide, 3 = full); KPI strips and tables stay wide enough to read.
// `locked`: may be moved and resized but not hidden. Active alarms is locked on purpose: the
// start-of-shift check is the dashboard's first job, and a layout that hides it would read as
// "no alarms" to the next operator at that console.
const DASH_WIDGETS = [
  { id: "vitals-kpi", name: "Water chemistry",      icon: "droplet",     sizes: [3],       size: 3 },
  { id: "ops-kpi",    name: "Operations",           icon: "gauge",       sizes: [3],       size: 3 },
  { id: "alarms",     name: "Active alarms",        icon: "bell-ring",   sizes: [1, 2, 3], size: 2, locked: true },
  { id: "facility",   name: "Facility status",      icon: "map",         sizes: [1, 2, 3], size: 1 },
  { id: "deact",      name: "Recently deactivated", icon: "bell-off",    sizes: [1, 2, 3], size: 2 },
  { id: "notes",      name: "Notes",                icon: "sticky-note", sizes: [1, 2, 3], size: 1 },
  { id: "tank-vitals",name: "Tank vitals",          icon: "waves",       sizes: [2, 3],    size: 3 },
  { id: "consumption",name: "Consumption",          icon: "zap",         sizes: [2, 3],    size: 3 },
  { id: "maneuver",   name: "Recent maneuvers",     icon: "history",     sizes: [2, 3],    size: 3 },
];
const DASH_BY_ID = Object.fromEntries(DASH_WIDGETS.map((w) => [w.id, w]));
const DASH_SIZE_LBL = { 1: "Narrow", 2: "Wide", 3: "Full" };

// ---- layout store (per browser; there is no per-user server profile yet) ----
const DASH_LS = "nj_dash_layout_v1";
function dashDefault() { return { order: DASH_WIDGETS.map((w) => w.id), hidden: [], size: {} }; }
// Drop unknown ids, keep the user's order, and slot widgets added in a later release in at
// their default position (visible), so a new widget is never silently missing.
function dashNormalize(l) {
  const d = dashDefault();
  if (!l || !Array.isArray(l.order)) return d;
  const order = l.order.filter((id) => DASH_BY_ID[id]);
  d.order.forEach((id, i) => { if (!order.includes(id)) order.splice(Math.min(i, order.length), 0, id); });
  const hidden = (l.hidden || []).filter((id) => DASH_BY_ID[id] && !DASH_BY_ID[id].locked);
  const size = {};
  Object.keys(l.size || {}).forEach((id) => { const w = DASH_BY_ID[id]; if (w && w.sizes.includes(l.size[id])) size[id] = l.size[id]; });
  return { order, hidden, size };
}
const dashStore = {
  v: (() => { try { return dashNormalize(JSON.parse(localStorage.getItem(DASH_LS))); } catch (e) { return dashDefault(); } })(),
  subs: new Set(),
  set(next) { this.v = dashNormalize(next); try { localStorage.setItem(DASH_LS, JSON.stringify(this.v)); } catch (e) {} this.subs.forEach((f) => f()); },
  reset() { this.set(dashDefault()); },
  isDefault() { return JSON.stringify(this.v) === JSON.stringify(dashDefault()); },
  sizeOf(id) { return this.v.size[id] || DASH_BY_ID[id].size; },
  shown(id) { return !this.v.hidden.includes(id); },
  toggle(id) { if (DASH_BY_ID[id].locked) return; const h = this.v.hidden; this.set({ ...this.v, hidden: h.includes(id) ? h.filter((x) => x !== id) : [...h, id] }); },
  resize(id, n) { this.set({ ...this.v, size: { ...this.v.size, [id]: n } }); },
  // move `id` to sit before/after `target` (drag-and-drop), or by ±1 among VISIBLE widgets
  place(id, target, after) {
    if (id === target) return;
    const o = this.v.order.filter((x) => x !== id);
    const at = o.indexOf(target) + (after ? 1 : 0);
    o.splice(at, 0, id); this.set({ ...this.v, order: o });
  },
  step(id, dir) {
    const vis = this.v.order.filter((x) => this.shown(x));
    const i = vis.indexOf(id), j = i + dir;
    if (i < 0 || j < 0 || j >= vis.length) return;
    this.place(id, vis[j], dir > 0);
  },
  sub(f) { this.subs.add(f); return () => this.subs.delete(f); },
};
function useDashLayout() { const [, f] = React.useReducer((x) => x + 1, 0); React.useEffect(() => dashStore.sub(f), []); return dashStore; }

// ---- the "recent" window shared by Active alarms (new) and Recently deactivated ----
// A shift is 8 or 12 hours on most sites; 24 h covers a day off. Persisted per browser.
const DASH_WIN_LS = "nj_dash_window_v1";
const DASH_WINDOWS = [8, 12, 24];
const dashWin = {
  h: (() => { try { const v = Number(localStorage.getItem(DASH_WIN_LS)); return DASH_WINDOWS.includes(v) ? v : 12; } catch (e) { return 12; } })(),
  subs: new Set(),
  set(h) { this.h = h; try { localStorage.setItem(DASH_WIN_LS, String(h)); } catch (e) {} this.subs.forEach((f) => f()); },
  sub(f) { this.subs.add(f); return () => this.subs.delete(f); },
};
function useDashWindow() { const [, f] = React.useReducer((x) => x + 1, 0); React.useEffect(() => dashWin.sub(f), []); return dashWin.h; }

// "04/03/2026 12:48" (register format) → ms, or null for "—" / missing
function njParseDmy(s) {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})\s+(\d{2}):(\d{2})(?::(\d{2}))?/.exec(s || "");
  return m ? new Date(+m[3], +m[2] - 1, +m[1], +m[4], +m[5], +(m[6] || 0)).getTime() : null;
}
// When an alarm was deactivated. Logic-controlled blocks carry no time: they follow process
// state (e.g. drum filter in BACKWASH), not an operator decision, so they are never "recent".
function njDeactivatedAt(a) {
  if (a.supp === "oos") return njParseDmy(a.oosAt);
  if (a.supp === "blocked" && !a.auto) return njParseDmy(a.blockedAt);
  return null;
}
function njRecentDeactivations(rows, hours) {
  const now = window.njClockNow ? njClockNow() : Date.now();
  return rows.filter(isDeactivated)
    .map((a) => ({ a, at: njDeactivatedAt(a) }))
    .filter((x) => x.at != null && now - x.at >= 0 && now - x.at <= hours * 3600e3)
    .sort((x, y) => y.at - x.at)
    .map((x) => ({ ...x, ago: (now - x.at) / 3600e3 }));
}

function DashWindowSeg() {
  const h = useDashWindow();
  return (
    <div className="segmented dash-win" role="group" aria-label="Recent window">
      {DASH_WINDOWS.map((n) => <button key={n} className={"seg" + (n === h ? " active" : "")} aria-pressed={n === h} onClick={() => dashWin.set(n)}>{n} h</button>)}
    </div>
  );
}

// ---- Recently deactivated widget ----
function DashRecentDeact() {
  const hub = useAlarmHub();
  const h = useDashWindow();
  const ac = alarmCounts();
  const [, tick] = React.useReducer((x) => x + 1, 0);
  React.useEffect(() => { const id = setInterval(tick, 30000); return () => clearInterval(id); }, []);
  const recent = njRecentDeactivations(hub.rows, h);
  const goDeact = () => window.__njGoAlarms && window.__njGoAlarms("Deactivated", null);
  const who = (a) => (a.supp === "oos" ? a.oosBy : a.blockedBy);
  const why = (a) => (a.supp === "oos" ? a.oosReason : a.blockReason);
  const until = (a) => {
    if (a.supp !== "blocked") return "until returned to service";
    if (!a.blockExp) return "until reactivated";
    const left = blockRemaining(a);
    return left > 0 ? "reactivates in " + fmtRemaining(left) : "reactivating…";
  };
  return (
    <div className="card dash-alarms dash-deact">
      <div className="card-head">
        <div className="card-head-l">
          <Icon name="bell-off" size={16} color="var(--slate-600)" />
          <span className="card-title">Recently deactivated</span>
          <span className="dash-al-count">{recent.length}</span>
        </div>
        <DashWindowSeg />
      </div>
      <div className="dash-al-list">
        {recent.length ? recent.map(({ a, ago }) => (
          <div key={a.id} className="dash-al" role="button" title="Open in the Deactivated tab" onClick={goDeact} {...njActivate(goDeact)}>
            <span className="dash-al-rail" style={{ background: (SEV[a.level] || SEV.ok).dot }} />
            <div className="dash-al-main">
              <div className="dash-al-top">
                <SuppTag supp={a.supp} />
                <AreaLink area={a.area} strong />
                <span className="dash-al-time data" title={"Deactivated " + (a.supp === "oos" ? a.oosAt : a.blockedAt)}>{dashAgo(ago)} ago</span>
              </div>
              <div className="dash-al-txt">{a.alarm} <span className="tag">· {a.tag}</span></div>
              <div className="dash-dd-meta">{[who(a), why(a), until(a)].filter(Boolean).join(" · ")}</div>
            </div>
            <Badge level={a.level} />
          </div>
        )) : <NjEmpty size="row" reason="resolved" tone="neutral" icon="bell" title={"No alarms deactivated in the last " + h + " h."} />}
      </div>
      <div className="tbl-foot" style={{ justifyContent: "space-between" }}>
        <span className="caption">{ac.deactivated} deactivated in total · {ac.blocked} blocked · {ac.oos} out of service</span>
        <button className="linkbtn" onClick={goDeact}>View all deactivated <Icon name="arrow-up-right" size={14} /></button>
      </div>
    </div>
  );
}

// ---- edit toolbar: which widgets show, reset, done ----
function DashEditBar({ onDone }) {
  const L = useDashLayout();
  return (
    <div className="card dash-edit" role="region" aria-label="Customize dashboard">
      <div className="dash-edit-h">
        <Icon name="layout-dashboard" size={18} color="var(--primary)" />
        <div className="dash-edit-t">
          <span className="card-title">Customize dashboard</span>
          <span className="caption">Drag a block by its bar to reorder it, or use the arrows. Pick the blocks you want below. Saved in this browser.</span>
        </div>
        <div className="dash-edit-r">
          <button className="btn btn-secondary" disabled={L.isDefault()} onClick={() => { const prev = JSON.parse(JSON.stringify(L.v)); L.reset(); njToast("Dashboard reset to default", "Undo", () => L.set(prev)); }}><Icon name="rotate-ccw" size={16} /> Reset to default</button>
          <button className="btn btn-primary" onClick={onDone}><Icon name="check" size={16} /> Done</button>
        </div>
      </div>
      <div className="dash-edit-chips">
        {DASH_WIDGETS.map((w) => {
          const on = L.shown(w.id);
          return (
            <button key={w.id} type="button" className={"oc-area" + (on ? " sel" : "")} aria-pressed={on} disabled={w.locked}
              title={w.locked ? w.name + " is always shown: it is the start-of-shift alarm check" : (on ? "Hide " : "Show ") + w.name}
              onClick={() => L.toggle(w.id)}>
              <Icon name={on ? "check" : w.icon} size={14} /> {w.name}{w.locked && <Icon name="lock" size={12} />}
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ---- the grid ----
// `content` maps widget id → element (or null when its screen module is absent).
function DashGrid({ edit, content }) {
  const L = useDashLayout();
  const [drag, setDrag] = React.useState(null);           // id being dragged
  const [over, setOver] = React.useState(null);           // { id, after, horiz }
  const ids = L.v.order.filter((id) => L.shown(id) && content[id]);
  const single = () => window.matchMedia && matchMedia("(max-width: 1180px)").matches;
  const onOver = (e, id) => {
    if (!drag || drag === id) return;
    e.preventDefault(); e.dataTransfer.dropEffect = "move";
    const r = e.currentTarget.getBoundingClientRect();
    const horiz = L.sizeOf(id) < 3 && !single();
    const after = horiz ? e.clientX > r.left + r.width / 2 : e.clientY > r.top + r.height / 2;
    if (!over || over.id !== id || over.after !== after) setOver({ id, after, horiz });
  };
  const end = () => { setDrag(null); setOver(null); };
  return (
    <div className={"dash-grid" + (edit ? " editing" : "")}>
      {ids.map((id, i) => {
        const w = DASH_BY_ID[id], size = L.sizeOf(id);
        const ov = over && over.id === id ? " dw-drop" + (over.horiz ? "-h" : "-v") + (over.after ? "-a" : "-b") : "";
        return (
          <section key={id} className={"dw dw-s" + size + (edit ? " dw-edit" : "") + (drag === id ? " dw-dragging" : "") + ov}
            aria-label={w.name} draggable={edit}
            onDragStart={edit ? (e) => { setDrag(id); e.dataTransfer.effectAllowed = "move"; try { e.dataTransfer.setData("text/plain", id); } catch (err) {} } : undefined}
            onDragOver={edit ? (e) => onOver(e, id) : undefined}
            onDrop={edit ? (e) => { e.preventDefault(); if (drag && over) L.place(drag, over.id, over.after); end(); } : undefined}
            onDragEnd={edit ? end : undefined}>
            {edit && (
              <div className="dw-bar">
                <Icon name="grip-vertical" size={16} color="var(--slate-400)" />
                <Icon name={w.icon} size={14} color="var(--slate-500)" />
                <span className="dw-name">{w.name}</span>
                {/* one button that cycles the allowed widths: a three-way segmented control did
                    not fit a Narrow block's bar and pushed the arrows onto a second line */}
                {w.sizes.length > 1 && (
                  <button className="dw-ic dw-size" title="Change width" aria-label={w.name + " width: " + DASH_SIZE_LBL[size] + ". Change width"}
                    onClick={() => L.resize(id, w.sizes[(w.sizes.indexOf(size) + 1) % w.sizes.length])}>
                    <Icon name="move-horizontal" size={14} /> {DASH_SIZE_LBL[size]}
                  </button>
                )}
                <button className="dw-ic" disabled={i === 0} onClick={() => L.step(id, -1)} title="Move earlier" aria-label={"Move " + w.name + " earlier"}><Icon name="arrow-up" size={15} /></button>
                <button className="dw-ic" disabled={i === ids.length - 1} onClick={() => L.step(id, 1)} title="Move later" aria-label={"Move " + w.name + " later"}><Icon name="arrow-down" size={15} /></button>
                {w.locked
                  ? <span className="dw-ic dw-lock" title="Always shown: the start-of-shift alarm check"><Icon name="lock" size={14} /></span>
                  : <button className="dw-ic" onClick={() => L.toggle(id)} title={"Hide " + w.name} aria-label={"Hide " + w.name}><Icon name="eye-off" size={15} /></button>}
              </div>
            )}
            <div className="dw-body" {...(edit ? { inert: "" } : {})}>{content[id]}</div>
          </section>
        );
      })}
    </div>
  );
}

Object.assign(window, { DASH_WIDGETS, dashStore, useDashLayout, dashWin, useDashWindow, njParseDmy, njDeactivatedAt, njRecentDeactivations, DashRecentDeact, DashEditBar, DashGrid, DashWindowSeg });
