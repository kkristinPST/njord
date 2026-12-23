// chrome.jsx — NJORD shared primitives + app shell

// Severity scale (ISA-18.2 / EEMUA 191). Salience descends with priority so the most
// important alarm reads first: CRITICAL red (loudest, solid badge) > HIGH amber > MEDIUM
// blue (informational, its own hue — NOT the brand cyan) > LOW / DIAGNOSTIC neutral grays.
// Color is always paired with a text label or glyph elsewhere, never color-only (ISA-101).
const SEV = {
  critical: { dot: "var(--sev-crit)", bg: "var(--critical-bg)", text: "var(--critical-text)", label: "CRITICAL" },
  high:     { dot: "var(--sev-high)", bg: "var(--warning-bg)",  text: "var(--warning-text)",  label: "HIGH" },
  medium:   { dot: "var(--sev-med)",  bg: "var(--sev-med-bg)",  text: "var(--sev-med-text)",  label: "MEDIUM" },
  low:      { dot: "var(--sev-low)",  bg: "var(--info-bg)",     text: "var(--info-text)",     label: "LOW" },
  diagnostic:{ dot: "var(--sev-diag)", bg: "var(--slate-100)",  text: "var(--slate-600)",     label: "DIAGNOSTIC" },
  ok:       { dot: "var(--sev-ok)",   bg: "var(--success-bg)",  text: "var(--success-text)",  label: "OK" },
};

// The alarm-priority mark, the SAME shapes the process screens draw on equipment (AbnormalRing in
// lib/mimic-alarms.jsx): TRIANGLE = critical, CIRCLE = high, DIAMOND = medium / low, each with "!".
// One vocabulary everywhere, so an operator never has to learn two. inverse = drawn on a solid red pill.
function NjPrioMark({ level, size = 14, on = true, inverse }) {
  const crit = level === "critical", lo = level === "medium" || level === "low";
  // Medium is the medium blue the alarm lists use (it was the Low yellow); Low keeps the yellow diamond
  const med = level === "medium";
  const fill = !on ? "var(--slate-400)" : inverse ? "#fff" : crit ? "var(--sc-abnormal)" : med ? "var(--sev-med)" : lo ? "var(--sc-alarm-lo)" : "var(--warning)";
  const ink = !on ? "#fff" : inverse ? "var(--critical-solid)" : crit ? "#fff" : med ? "var(--sev-med-ink)" : "var(--sev-high-ink)";
  return (
    <svg className="nj-prio" width={size} height={size} viewBox="-10 -10 20 20" aria-hidden="true">
      {crit ? <path d="M0 -8.8 L9.2 7.2 L-9.2 7.2 Z" fill={fill} strokeLinejoin="round" stroke={fill} strokeWidth="1.2" />
        : lo ? <path d="M0 -9.4 L9.4 0 L0 9.4 L-9.4 0 Z" fill={fill} />
        : <circle r="9.2" fill={fill} />}
      <text y={crit ? 5.4 : 4} textAnchor="middle" fontSize="11.5" fontWeight="800" fill={ink} fontFamily="var(--font-sans)">!</text>
    </svg>
  );
}

// label: the state in words for screen readers (a coloured dot alone is colour-only, WCAG 1.4.1)
function Dot({ level, size = 9, label }) {
  const c = (SEV[level] || SEV.low).dot;
  return <span className="statusdot" style={{ background: c, width: size, height: size }} {...(label ? { role: "img", "aria-label": label, title: label } : {})} />;
}

// The most important priority gets the loudest, highest-contrast treatment: CRITICAL is a
// solid deep-red fill with white text (AA), so it stands out above softly-tinted lower tiers.
function Badge({ level, children, soft = true }) {
  const s = SEV[level] || SEV.low;
  if (level === "critical") {
    return <span className="badge badge-solid" style={{ background: "var(--critical-solid)", color: "#fff" }}>{children || s.label}</span>;
  }
  return <span className="badge" style={{ background: s.bg, color: s.text }}>{children || s.label}</span>;
}

// A checkbox and its label are ONE control: spread this on the wrapper that holds a
// presentational <Check /> plus its text, so clicking/tapping either toggles (and Space/Enter
// works). The <Check /> inside must NOT get its own onClick — it stops propagation.
function njCheckable(onToggle, opts) {
  const o = opts || {};
  const fire = (e) => { e.preventDefault(); onToggle(e); };
  return {
    role: "checkbox", "aria-checked": o.indeterminate ? "mixed" : !!o.on, "aria-label": o.label,
    tabIndex: 0, onClick: fire,
    onKeyDown: (e) => { if (e.key === "Enter" || e.key === " " || e.key === "Spacebar") fire(e); },
  };
}

// ── drag-to-toggle ("paint") for a list of checkbox rows ──
// Press a row and drag across others: every row passed takes the state the FIRST row switched
// to (spreadsheet / Gmail / Figma style), so turning eight values on is one stroke, not eight
// clicks. A plain click still toggles one row, and the keyboard path (njCheckable) is untouched.
//   const paint = useDragToggle((k) => vis.has(k), (k, on) => setOne(k, on));
//   <label {...njCheckable(...)} {...paint(key)}> … <span data-dt-handle><Check on={on} /></span></label>
// Rows are one list per parent element; put data-dt-list on an ancestor to make rows in several
// groups (with headings between them) one list, painted in document order.
// Mouse: the stroke may start anywhere on the row. Touch / pen: only from the [data-dt-handle]
// box (give it touch-action:none) — a press on the label is left to the browser, so the list
// still scrolls with a finger and a tap still toggles. Rows are found under the pointer with
// elementFromPoint, and rows skipped by a fast stroke are filled in, by list order.
// While a stroke is held, touch-action:none on the handle means the browser does not scroll
// for us, so the stroke scrolls its own list at the edges (see edge()).
function useDragToggle(isOn, setOn) {
  const fns = React.useRef(null); fns.current = { isOn, setOn };
  const swallowClick = React.useRef(false);
  const onPointerDown = (key) => (e) => {
    swallowClick.current = false;
    if (e.button !== 0) return;
    const touch = e.pointerType !== "mouse";
    if (touch && !e.target.closest("[data-dt-handle], .cbx")) return; // a plain tap: its click toggles
    // the list is the nearest [data-dt-list] ancestor when there is one (rows split over several
    // groups, e.g. the welfare indicators, are still one stroke), else the row's own parent
    const row = e.currentTarget, list = row.closest("[data-dt-list]") || row.parentElement;
    const grouped = list.hasAttribute("data-dt-list");
    const inList = (r) => (grouped ? r.closest("[data-dt-list]") === list : r.parentElement === list);
    if (!touch) e.preventDefault(); // no text selection / focus ring from a mouse stroke
    const to = !fns.current.isOn(key);
    fns.current.setOn(key, to);
    // the press already toggled, so the click that follows must not undo it. (A stroke that ends
    // on another row clicks the common parent instead; the flag is then reset by the next press.)
    swallowClick.current = true;
    const rows = () => Array.prototype.slice.call(list.querySelectorAll(grouped ? "[data-dt-key]" : ":scope > [data-dt-key]")).filter(inList);
    let last = rows().indexOf(row);
    document.body.classList.add("nj-dt-drag");
    // the list usually scrolls inside a popover: holding the pointer near its top or bottom edge
    // scrolls it, so one stroke can reach rows that were out of view
    let scroller = list;
    while (scroller && scroller !== document.body && !(scroller.scrollHeight > scroller.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(scroller).overflowY))) scroller = scroller.parentElement;
    if (scroller === document.body) scroller = null;
    let px = e.clientX, py = e.clientY, raf = 0;
    const paintAt = () => {
      let y = py;
      if (scroller) { const b = scroller.getBoundingClientRect(); y = Math.max(b.top + 2, Math.min(b.bottom - 2, y)); }
      const hit = document.elementFromPoint(px, y);
      const r = hit && hit.closest("[data-dt-key]");
      if (!r || !inList(r)) return;
      const all = rows(), i = all.indexOf(r);
      if (i < 0 || i === last) return;
      const step = i > last ? 1 : -1;
      for (let j = last + step; j !== i + step; j += step) fns.current.setOn(all[j].getAttribute("data-dt-key"), to);
      last = i;
    };
    const edge = () => {
      raf = 0;
      if (!scroller) return;
      const b = scroller.getBoundingClientRect(), zone = 28;
      const v = py < b.top + zone ? -Math.ceil((b.top + zone - py) / 3) : py > b.bottom - zone ? Math.ceil((py - b.bottom + zone) / 3) : 0;
      if (!v) return;
      const before = scroller.scrollTop;
      scroller.scrollTop += Math.max(-16, Math.min(16, v));
      if (scroller.scrollTop !== before) { paintAt(); raf = requestAnimationFrame(edge); }
    };
    const move = (ev) => {
      if (ev.pointerId !== e.pointerId) return;
      px = ev.clientX; py = ev.clientY;
      paintAt();
      if (!raf) raf = requestAnimationFrame(edge);
    };
    const end = (ev) => {
      if (ev.pointerId !== e.pointerId) return;
      document.removeEventListener("pointermove", move); document.removeEventListener("pointerup", end); document.removeEventListener("pointercancel", end);
      if (raf) cancelAnimationFrame(raf);
      document.body.classList.remove("nj-dt-drag");
    };
    document.addEventListener("pointermove", move); document.addEventListener("pointerup", end); document.addEventListener("pointercancel", end);
  };
  return (key) => ({
    "data-dt-key": key,
    onPointerDown: onPointerDown(key),
    // keyboard-made clicks (detail 0) are never swallowed; Space/Enter go through onKeyDown anyway
    onClickCapture: (e) => { if (swallowClick.current && e.detail !== 0) { e.preventDefault(); e.stopPropagation(); swallowClick.current = false; } },
  });
}

// Space / Enter toggle it like a native checkbox, and `label` names it ("Select alarm X"):
// row and header selection used to be mouse-only and announced as an unnamed "checkbox".
function Check({ on, onClick, indeterminate, label }) {
  return (
    <span className={"cbx" + (on ? " on" : "") + (indeterminate ? " ind" : "") + (onClick ? " cbx-btn" : "")}
      onClick={onClick ? (e) => { e.stopPropagation(); onClick(e); } : undefined}
      onKeyDown={onClick ? (e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); e.stopPropagation(); onClick(e); } } : undefined}
      aria-label={onClick ? label || "Select" : undefined} title={onClick && label ? label : undefined}
      role={onClick ? "checkbox" : undefined} aria-checked={indeterminate ? "mixed" : !!on} tabIndex={onClick ? 0 : undefined}>
      {indeterminate ? <Icon name="minus" size={12} strokeWidth={3} /> : (on && <Icon name="check" size={12} strokeWidth={3} />)}
    </span>
  );
}

// ── Tabs: ONE component for switching between pages or sections ──
// Tabs swap what the area SHOWS (Alarms › Active / Historical, the equipment popup's sections).
// A segmented control picks a VALUE for the same view (period, unit, layout) and stays .segmented.
// items: strings or { id, label, icon, count, title }. variant "page" puts the strip on its own
// full-width row under the page head; fill spreads the tabs over the width (popups).
// Value tiles fill their box: 4 tiles are 2 x 2, 5 are 3 + 2 (the last row stretches), never an
// empty grey cell. Used with the .nj-fillgrid class and the --cols custom property.
function njFillCols(n) { return n <= 3 ? Math.max(1, n) : n === 4 ? 2 : 3; }

// Tabs that never overflow: whatever does not fit the width moves into a "More" menu at the
// end (the selected tab always stays visible). Measured from a hidden copy of the strip.
// panelId: the id of the ONE panel the tabs control. Each live tab then gets an id and the selected
// one aria-controls the panel; give the panel njTabPanelProps(panelId, items, value) so it is a
// role="tabpanel" named by its tab.
function njTabId(panelId, items, id) {
  const i = items.findIndex((t) => (typeof t === "string" ? t : t.id) === id);
  return i < 0 ? undefined : panelId + "-tab-" + i;
}
function njTabPanelProps(panelId, items, value) {
  return { role: "tabpanel", id: panelId, "aria-labelledby": njTabId(panelId, items, value) };
}
function NjTabs({ items, value, onChange, label, variant, fill, className, after, panelId }) {
  const list = items.map((it) => (typeof it === "string" ? { id: it, label: it } : it));
  const ref = React.useRef(null), meas = React.useRef(null), moreRef = React.useRef(null);
  const [fit, setFit] = React.useState(list.length);          // how many tabs fit
  const [menu, setMenu] = React.useState(false);
  const sig = list.map((t) => t.id + ":" + t.label + ":" + (t.count == null ? "" : t.count)).join("|");
  const measure = React.useCallback(() => {
    const box = ref.current, m = meas.current; if (!box || !m) return;
    const avail = box.clientWidth - (box.querySelector(".nj-tabs-after") ? box.querySelector(".nj-tabs-after").offsetWidth + 8 : 0);
    const lst = box.querySelector(".nj-tabs-list");
    const gap = lst ? (parseFloat(getComputedStyle(lst).columnGap) || 0) : 2;   // fill strips have no gap
    const ws = [...m.querySelectorAll(".nj-tab")].map((x) => x.offsetWidth + gap);
    const moreW = m.querySelector(".nj-tab-more") ? m.querySelector(".nj-tab-more").offsetWidth + gap : 90;
    const total = ws.slice(0, list.length).reduce((x, y) => x + y, 0);
    if (total <= avail + 1) { setFit(list.length); return; }
    let used = moreW, n = 0;
    while (n < list.length && used + ws[n] <= avail) { used += ws[n]; n++; }
    setFit(Math.max(1, n));
  }, [sig]);
  React.useLayoutEffect(() => { measure(); }, [measure]);
  React.useEffect(() => {
    if (!window.ResizeObserver || !ref.current) return;
    const ro = new ResizeObserver(() => measure()); ro.observe(ref.current);
    return () => ro.disconnect();
  }, [measure]);
  React.useEffect(() => {
    if (!menu) return;
    const away = (e) => { if (moreRef.current && !moreRef.current.contains(e.target)) setMenu(false); };
    const esc = (e) => { if (e.key === "Escape") { e.stopPropagation(); setMenu(false); const b = moreRef.current && moreRef.current.querySelector(".nj-tab-more"); b && b.focus(); } };
    document.addEventListener("mousedown", away); document.addEventListener("keydown", esc, true);
    return () => { document.removeEventListener("mousedown", away); document.removeEventListener("keydown", esc, true); };
  }, [menu]);
  // visible = the first `fit` tabs; the selected one replaces the last of them if it would be hidden
  let shown = list;
  if (fit < list.length) {
    shown = list.slice(0, fit);
    const ai = list.findIndex((t) => t.id === value);
    if (ai >= fit) shown = list.slice(0, fit - 1).concat(list[ai]);
  }
  const hidden = list.filter((t) => !shown.includes(t));
  const pick = (id) => {
    onChange(id);
    // Some pages remount with their tabs when the tab changes, so the ref can be stale: look the
    // new tab up in the live document by its tablist label, and fall back to the ref.
    setTimeout(() => {
      const find = (root) => root && [...root.querySelectorAll("[role=tab]")].find((x) => x.dataset.id === String(id));
      let b = ref.current && ref.current.isConnected ? find(ref.current) : null;
      if (!b && label) b = [...document.querySelectorAll("[role=tablist]")].filter((l) => l.getAttribute("aria-label") === label).map(find).find(Boolean);
      b && b.focus();
    }, 0);
  };
  const key = (e, id) => {
    // a disabled tab (t.disabled) is skipped by the arrow keys, Home and End
    const live = list.filter((t) => !t.disabled);
    const i = live.findIndex((t) => t.id === id);
    let j = null;
    if (e.key === "ArrowRight") j = (i + 1) % live.length;
    else if (e.key === "ArrowLeft") j = (i - 1 + live.length) % live.length;
    else if (e.key === "Home") j = 0;
    else if (e.key === "End") j = live.length - 1;
    if (j == null || !live[j]) return;
    e.preventDefault(); pick(live[j].id);
  };
  const tabBtn = (t, live) => {
    const on = t.id === value;
    return (
      <button key={t.id} type="button" role={live ? "tab" : undefined} className={"nj-tab" + (t.cls ? " " + t.cls : "")} aria-selected={live ? on : undefined} data-on={on ? "1" : undefined}
        id={live && panelId ? njTabId(panelId, list, t.id) : undefined} aria-controls={live && panelId && on ? panelId : undefined}
        data-id={t.id} tabIndex={live ? (on ? 0 : -1) : -1} title={t.title} disabled={live && t.disabled ? true : undefined}
        onClick={live ? () => onChange(t.id) : undefined} onKeyDown={live ? (e) => key(e, t.id) : undefined}>
        {t.icon && <Icon name={t.icon} size={16} />}<span className="nj-tab-l" data-label={t.label}><span className="nj-tab-t">{t.label}</span></span>
        {t.count != null && <span className="nj-tab-n">{t.count}</span>}
      </button>
    );
  };
  const hiddenCount = hidden.reduce((n, t) => n + (t.count || 0), 0);
  return (
    <div ref={ref} className={"nj-tabs" + (variant === "page" ? " nj-tabs-page" : "") + (fill ? " nj-tabs-fill" : "") + (className ? " " + className : "")}>
      <div className="nj-tabs-list" role="tablist" aria-label={label}>
        {shown.map((t) => tabBtn(t, true))}
      </div>
      {hidden.length > 0 && (
        <div className="nj-tab-more-wrap" ref={moreRef}>
          <button type="button" className="nj-tab nj-tab-more" aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu((m) => !m)}
            title={hidden.map((t) => t.label).join(", ")}>
            {hidden.length} more{hiddenCount > 0 && <span className="nj-tab-n">{hiddenCount}</span>} <Icon name="chevron-down" size={14} />
          </button>
          {menu && (
            <div className="nj-tab-menu" role="menu" aria-label={"More " + (label || "tabs").toLowerCase()}>
              {hidden.map((t) => (
                <button key={t.id} type="button" role="menuitem" className="nj-tab-menu-item" onClick={() => { setMenu(false); pick(t.id); }}>
                  {t.icon && <Icon name={t.icon} size={16} />}<span className="nj-tab-menu-l">{t.label}</span>{t.count != null && <span className="nj-tab-n">{t.count}</span>}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
      {after && <div className="nj-tabs-after">{after}</div>}
      <div className="nj-tabs-meas" ref={meas} aria-hidden="true">
        {list.map((t) => tabBtn(t, false))}
        <span className="nj-tab nj-tab-more">00 more <Icon name="chevron-down" size={14} /></span>
      </div>
    </div>
  );
}

function KpiCard({ label, value, unit, delta, deltaDir, icon, onClick, accent }) {
  // Colour only for an abnormal situation (ISA-101): deltaDir "alarm" = red, "warn" = amber, anything
  // else neutral. Up/down used to paint every trend red or green (red at 0 alarms, green for mortality);
  // the text already carries the direction (▲ ▼ + −). 12px text: the AA-safe -text ramp.
  const dc = deltaDir === "alarm" ? "var(--critical-text)" : deltaDir === "warn" ? "var(--warning-text)" : "var(--fg-muted)";
  return (
    <div className={"kpi" + (onClick ? " kpi-link" : "")} onClick={onClick} role={onClick ? "button" : undefined} {...(onClick ? njActivate(onClick) : null)}>
      <div className="kpi-top">
        <span className="eyebrow">{label}</span>
        <Icon name={onClick ? "chevron-right" : icon} size={16} color="var(--slate-400)" />
      </div>
      <div className="kpi-val">
        <span className="metric" style={accent ? { color: accent } : null}>{value}</span>
        {unit && <span className="kpi-unit">{unit}</span>}
      </div>
      {delta && <div className="kpi-delta" style={{ color: dc }}>{delta}</div>}
    </div>
  );
}

function Card({ title, icon, action, children, style, bodyStyle, headRight }) {
  return (
    <div className="card" style={style}>
      {(title || headRight) && (
        <div className="card-head">
          <div className="card-head-l">
            {icon && <Icon name={icon} size={16} color="var(--slate-600)" />}
            {title && <span className="card-title">{title}</span>}
          </div>
          {headRight || (action && <button className="linkbtn">{action} <Icon name="chevron-right" size={14} /></button>)}
        </div>
      )}
      <div className="card-body" style={bodyStyle}>{children}</div>
    </div>
  );
}

// ---- Sidebar ----
// Facility model (FACILITY, FACILITY_OTHER, FACILITY_BATCHES, tank register) lives in
// lib/facility.jsx so the desktop app and mobile can share ONE source of truth.

// tiny external store so TopBar + Sidebar share the selected context without prop threading
const ctxStore = {
  state: { b: "b1", d: "b1-d1" },
  subs: new Set(),
  set(p) { ctxStore.state = { ...ctxStore.state, ...p }; ctxStore.subs.forEach((f) => f()); },
  subscribe(f) { ctxStore.subs.add(f); return () => ctxStore.subs.delete(f); },
  snapshot() { return ctxStore.state; },
};
const NJ_NO_DEPT = { id: "", name: "No departments", sub: "", systems: [], none: true };
const NJ_NO_BUILDING = { id: "", name: "No buildings", depts: [], none: true };
function useCtx() {
  const s = React.useSyncExternalStore(ctxStore.subscribe, ctxStore.snapshot);
  // NJ_NO_BUILDING / NJ_NO_DEPT: a site with no buildings yet (empty-site demo, fresh install)
  const building = FACILITY.find((b) => b.id === s.b) || FACILITY[0] || NJ_NO_BUILDING;
  const dept = building.depts.find((d) => d.id === s.d) || building.depts[0] || NJ_NO_DEPT;
  return { building, dept };
}
function setCtx(b, d) { ctxStore.set({ b, d }); }
// A department may not offer the system the operator is looking at. Both entry paths need the
// same behaviour — re-scoping while on the screen (njPickContext) and opening the screen while
// already scoped elsewhere (the screen's own guard) — so the fallback lives here.
function njDeptSystemFallback(dept, missing) {
  const first = (dept.systems[0] || {}).label;
  if (!first) return null;
  window.__njNavSub = first;
  if (window.__njDeptTab) window.__njDeptTab(first);
  if (window.__njNavigate) window.__njNavigate("navigation");
  if (window.njToast) window.njToast(dept.name + " has no " + missing + " · showing " + first);
  return first;
}
function njDeptHasSystem(dept, re) { return dept.systems.some((s) => re.test(s.label)); }
// Switch building/department context. The newly-picked department may not offer the system
// the operator is currently looking at — Navigation sub-routes fall back to its first system,
// and the top-level Fish Feeding route falls back to Navigation (Building 3 · Common, for
// instance, has no feeding line at all, so staying on Feeding would show a lie).
function njPickContext(b, d) {
  setCtx(b, d);
  const bld = FACILITY.find((x) => x.id === b);
  const dpt = bld && bld.depts.find((x) => x.id === d);
  if (!dpt) return;
  const labels = dpt.systems.map((s) => s.label);
  if (window.__njRoute === "feeding" && !njDeptHasSystem(dpt, /feeding/i)) { njDeptSystemFallback(dpt, "feeding line"); return; }
  if (window.__njDeptTab && window.__njNavSub != null) {
    if (!labels.includes(window.__njNavSub)) {
      const first = labels.find((l) => !/feeding/i.test(l)) || labels[0];
      window.__njNavSub = first;
      window.__njDeptTab(first);
    }
  }
}

// ---- Theme store (Light / Dark / Legacy) — persisted, applied to <html data-theme> ----
const THEME_KEY = "nj_theme_v1";
const themeStore = {
  v: (() => { try { return localStorage.getItem(THEME_KEY) || "light"; } catch (e) { return "light"; } })(),
  subs: new Set(),
  set(t) {
    themeStore.v = t;
    try { localStorage.setItem(THEME_KEY, t); } catch (e) {}
    document.documentElement.setAttribute("data-theme", t);
    themeStore.subs.forEach((f) => f());
  },
  subscribe(f) { themeStore.subs.add(f); return () => themeStore.subs.delete(f); },
  snapshot() { return themeStore.v; },
};
// apply current theme immediately (covers re-render / first paint)
document.documentElement.setAttribute("data-theme", themeStore.v);
// the phone app (or a second desk tab) changing the SAME preference on this device
window.addEventListener("storage", (e) => {
  if (e.key !== THEME_KEY || !e.newValue || e.newValue === themeStore.v) return;
  themeStore.v = e.newValue;
  document.documentElement.setAttribute("data-theme", themeStore.v);
  themeStore.subs.forEach((f) => f());
});
function useTheme() { return React.useSyncExternalStore(themeStore.subscribe, themeStore.snapshot); }
function njSetTheme(t) { themeStore.set(t); }

// ---- app-wide accessibility sync ----
// Two patterns are used in dozens of places and were each missing one attribute:
//  · segmented controls mark the chosen option with the `active` class only, so a screen reader
//    could not tell which one is selected: aria-pressed follows the class here;
//  · icon-only buttons had either a name (aria-label) or a tooltip (title), rarely both: the one
//    present is copied to the other.
// A component that sets its own role or aria-pressed keeps it (only a missing value is filled in).
(function njA11ySync() {
  if (typeof MutationObserver === "undefined" || typeof document === "undefined") return;
  let queued = false;
  const run = () => {
    queued = false;
    document.querySelectorAll(".segmented > button.seg").forEach((b) => {
      if (b.hasAttribute("role")) return;
      const v = b.classList.contains("active") ? "true" : "false";
      if (b.getAttribute("aria-pressed") !== v) b.setAttribute("aria-pressed", v);
    });
    document.querySelectorAll("button").forEach((b) => {
      if (b.textContent.trim()) return;
      const al = b.getAttribute("aria-label"), t = b.getAttribute("title");
      if (al && !t) b.setAttribute("title", al);
      else if (t && !al) b.setAttribute("aria-label", t);
    });
  };
  const mo = new MutationObserver(() => { if (!queued) { queued = true; requestAnimationFrame(run); } });
  const start = () => mo.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["class", "title", "aria-label"] });
  if (document.body) start(); else document.addEventListener("DOMContentLoaded", start);
})();

// ---- Sidebar collapse store — persisted; shared across every AppShell instance ----
const COLLAPSE_KEY = "nj_sidebar_collapsed_v1";
// Wide viewports: tri-state persisted preference — "auto" (expanded), or an explicit user choice.
// Narrow viewports (≤1080px: small desktop window, tablet, phone): the sidebar NEVER takes layout
// width beyond the 72px rail. Expanding it opens a temporary OVERLAY drawer on top of the page
// (scrim behind, Esc / scrim / navigating closes it); this is not persisted, so the desktop
// preference survives a trip through a narrow window. On phones (≤640px) even the rail is hidden
// and the drawer opens from the menu button in the top bar.
const NARROW_MQ = typeof matchMedia === "function" ? matchMedia("(max-width: 1080px)") : null;
const MOBILE_MQ = typeof matchMedia === "function" ? matchMedia("(max-width: 640px)") : null;
const collapseStore = {
  // "1" = always rail, "e" = always expanded, anything else (incl. the legacy "0") = auto
  pref: (() => { try { const s = localStorage.getItem(COLLAPSE_KEY); return s === "1" ? true : s === "e" ? false : "auto"; } catch (e) { return "auto"; } })(),
  narrow: !!(NARROW_MQ && NARROW_MQ.matches),
  mobile: !!(MOBILE_MQ && MOBILE_MQ.matches),
  overlay: false, // narrow only: drawer open over the page
  get v() { return collapseStore.narrow ? !collapseStore.overlay : (collapseStore.pref === "auto" ? false : collapseStore.pref); },
  subs: new Set(),
  emit() { collapseStore.subs.forEach((f) => f()); },
  set(c) {
    if (collapseStore.narrow) { collapseStore.overlay = !c; collapseStore.emit(); return; }
    collapseStore.pref = !!c;
    try { localStorage.setItem(COLLAPSE_KEY, c ? "1" : "e"); } catch (e) {}
    collapseStore.emit();
  },
  toggle() { collapseStore.set(!collapseStore.v); },
  open() { collapseStore.set(false); },
  close() { if (collapseStore.narrow && collapseStore.overlay) { collapseStore.overlay = false; collapseStore.emit(); } },
  subscribe(f) { collapseStore.subs.add(f); return () => collapseStore.subs.delete(f); },
  snapshot() { return collapseStore.v; },
  narrowSnap() { return collapseStore.narrow; },
  mobileSnap() { return collapseStore.mobile; },
};
if (NARROW_MQ) {
  const onNarrow = (e) => { collapseStore.narrow = e.matches; collapseStore.overlay = false; collapseStore.emit(); };
  if (NARROW_MQ.addEventListener) NARROW_MQ.addEventListener("change", onNarrow);
  else NARROW_MQ.addListener(onNarrow);
}
if (MOBILE_MQ) {
  const onMobile = (e) => { collapseStore.mobile = e.matches; collapseStore.emit(); };
  if (MOBILE_MQ.addEventListener) MOBILE_MQ.addEventListener("change", onMobile);
  else MOBILE_MQ.addListener(onMobile);
}
function useCollapsed() { return React.useSyncExternalStore(collapseStore.subscribe, collapseStore.snapshot); }
function useNarrow() { return React.useSyncExternalStore(collapseStore.subscribe, collapseStore.narrowSnap); }
function useMobile() { return React.useSyncExternalStore(collapseStore.subscribe, collapseStore.mobileSnap); }

// ---- Table density (comfortable / compact) — persisted, applied as a body class ----
const DENSITY_KEY = "nj_density_compact_v1";
const densityStore = {
  v: (() => { try { return localStorage.getItem(DENSITY_KEY) === "1"; } catch (e) { return false; } })(),
  subs: new Set(),
  apply() { try { document.body.classList.toggle("nj-compact", densityStore.v); } catch (e) {} },
  set(c) { densityStore.v = !!c; try { localStorage.setItem(DENSITY_KEY, c ? "1" : "0"); } catch (e) {} densityStore.apply(); densityStore.subs.forEach((f) => f()); },
  toggle() { densityStore.set(!densityStore.v); },
  subscribe(f) { densityStore.subs.add(f); return () => densityStore.subs.delete(f); },
  snapshot() { return densityStore.v; },
};
densityStore.apply();
function useDensity() { return React.useSyncExternalStore(densityStore.subscribe, densityStore.snapshot); }

// ---- Text size (normal / large / extra large) — persisted, applied as a body class ----
// Implemented as a scale on the working area (content, dialogs, drawers) rather than as a
// per-selector font-size sweep: the layout reflows at the new size, so nothing can overlap.
const TEXTSIZE_KEY = "nj_textsize_v1";
const TEXT_SIZES = ["normal", "large", "xlarge"];
const textSizeStore = {
  v: (() => { try { const v = localStorage.getItem(TEXTSIZE_KEY); return TEXT_SIZES.indexOf(v) >= 0 ? v : "normal"; } catch (e) { return "normal"; } })(),
  subs: new Set(),
  apply() { try { const b = document.body; b.classList.toggle("nj-text-lg", textSizeStore.v === "large"); b.classList.toggle("nj-text-xl", textSizeStore.v === "xlarge"); } catch (e) {} },
  set(v) {
    textSizeStore.v = TEXT_SIZES.indexOf(v) >= 0 ? v : "normal";
    try { localStorage.setItem(TEXTSIZE_KEY, textSizeStore.v); } catch (e) {}
    textSizeStore.apply(); textSizeStore.subs.forEach((f) => f());
  },
  subscribe(f) { textSizeStore.subs.add(f); return () => textSizeStore.subs.delete(f); },
  snapshot() { return textSizeStore.v; },
};
textSizeStore.apply();
function useTextSize() { return React.useSyncExternalStore(textSizeStore.subscribe, textSizeStore.snapshot); }
// ONE on/off control for a setting that takes effect at once (designer decision 14): a switch.
// Checkboxes are for picking items in a list or yes/no fields in a form; Allow / Deny only in Roles.
// The visible label is a <label> around the button, so clicking the words flips it too.
function NjSwitch({ on, onChange, label, disabled, title, className }) {
  return (
    <label className={"nj-switch" + (disabled ? " dis" : "") + (className ? " " + className : "")} title={title}>
      <button type="button" className={"oc-switch" + (on ? " on" : "")} role="switch" aria-checked={!!on} disabled={disabled}
        onClick={() => onChange && onChange(!on)}><span className="oc-switch-knob" /></button>
      {label && <span className="nj-switch-l">{label}</span>}
    </label>
  );
}
Object.assign(window, { NjSwitch, NjPrioMark, njResolveAlarm, njFillCols, textSizeStore, useTextSize, TEXT_SIZES });
// ---- Process screen pipes: one dark colour (default, rules §8) or coloured by fluid ----
// The rules draw every pipe in one dark solid colour, as the current Njord screens do. Fluid
// colours stay available as a personal preference; the body class switches the --fl-* tokens.
const PIPES_KEY = "nj_pipes_v1";
const pipeColorStore = {
  v: (() => { try { return localStorage.getItem(PIPES_KEY) === "color"; } catch (e) { return false; } })(),
  subs: new Set(),
  apply() { try { document.body.classList.toggle("nj-pipes-color", pipeColorStore.v); } catch (e) {} },
  set(on) {
    pipeColorStore.v = !!on;
    try { localStorage.setItem(PIPES_KEY, on ? "color" : "mono"); } catch (e) {}
    pipeColorStore.apply(); pipeColorStore.subs.forEach((f) => f());
  },
  subscribe(f) { pipeColorStore.subs.add(f); return () => pipeColorStore.subs.delete(f); },
  snapshot() { return pipeColorStore.v; },
};
pipeColorStore.apply();
function usePipeColor() { return React.useSyncExternalStore(pipeColorStore.subscribe, pipeColorStore.snapshot); }
Object.assign(window, { pipeColorStore, usePipeColor });


// ---- Alarm "area" → process screen resolver ----
// Maps a free-text area ("DPT2 Drum filter", "Building 2 Dead Fish") to a building + department
// + system, so clicking it shows MORE ABOUT THE SAME THING: the same equipment, in the
// department that owns it. Two rules, in this order:
//
//   1. Scope comes from the area text, never from the equipment. "DPT2 Drum filter" is DPT2's
//      drum filter, so it resolves inside DPT2 — it must not land on some other department that
//      happens to own the nicest filter mimic.
//   2. System comes from the equipment, resolved against what that department ACTUALLY HAS in
//      FACILITY. Each keyword carries an ordered preference list and the first label the
//      department really offers wins. That is why one rule covers the whole loop: Building 1's
//      departments carry "RAS" and Building 2's carry "MBBR", and both labels render the same
//      dept-aware loop mimic — which draws the drum filters, bioreactor, CO₂ stripper, lye
//      pumps and pump sump, so all of those legitimately resolve to it.
//
// Validating against FACILITY is what makes this safe: the resolver can no longer name a
// department/system pair that does not exist (it used to send turbidity to "Water Treatment"
// under a department that has only Fish Tank / RAS / Feeding, so the tab strip never matched).
// Equipment a department does not own — UV skids, dead-fish handling — falls back to another
// department in the SAME building, which is where the facility model keeps shared systems.
//
// Returns { b, d, sub }, or null when nothing in that building models the area (control rooms /
// "Tavlerom", fish transport, system-level tags) — callers render those as plain, unlinked text.

// DPT1/DPT2 are Building 1's production departments and DPT3/DPT4 Building 2's. Building 3 also
// labels its departments DPT1/DPT2 (Hatchery / Start-Feeding), but those are addressed by name
// ("Building 3 Hatchery"), never by a bare DPTn, so the short form is unambiguous in practice.
const NJ_AREA_DEPT = { 1: ["b1", "b1-d1"], 2: ["b1", "b1-d2"], 3: ["b2", "b2-d3"], 4: ["b2", "b2-d4"] };

// keyword → ordered preference list of system labels that show that equipment
const NJ_AREA_SYSTEM = [
  [/fish\s*tank|oxygen|\bdox\b/, ["Fish Tank"]],
  [/feed(ing|\s*screw|\s*count)|hyflow/, ["Feeding", "HyFlow Feeding"]],
  [/pump\s*sump|returnvann/, ["Pump Sump", "RAS", "MBBR"]],
  [/biofilter|mbbr|\btan\b/, ["MBBR", "RAS"]],
  [/drum\s*filter|turbidity|backwash|co₂|co2|stripper|degasser|lye/, ["RAS", "MBBR", "Lye Dosing"]],
  [/\buv\b|water\s*treatment/, ["Water Treatment"]],
  [/energy\s*plant/, ["Energy Plant"]],
  [/sludge/, ["Sludge Treatment"]],
  [/sorting/, ["Sorting", "Hatchery"]],
  [/hatchery|incubation|\begg\b/, ["Hatchery"]],
  [/dead\s*fish|grinder/, ["Dead Fish"]],
  [/fish\s*barrier/, ["Fish Barrier"]],
  [/seawater/, ["Seawater Exchange"]],
  [/technical|tavlerom/, ["Technical"]],
  [/overview/, ["Overview"]],
];

// first preferred label that the given department actually offers
function njDeptOffers(deptId, prefs) {
  for (const b of FACILITY) {
    const d = b.depts.find((x) => x.id === deptId);
    if (!d) continue;
    const labels = d.systems.map((s) => s.label);
    return prefs.find((p) => labels.includes(p)) || null;
  }
  return null;
}

function njResolveArea(area) {
  if (!area) return null;
  const a = area.toLowerCase();
  const rule = NJ_AREA_SYSTEM.find(([re]) => re.test(a));
  if (!rule) return null;
  const prefs = rule[1];

  // 1. the department named in the text, if it offers the equipment
  const dptNo = /\bdpt\s*([1-4])\b/.exec(a);
  const home = dptNo && NJ_AREA_DEPT[dptNo[1]];
  if (home) {
    const own = njDeptOffers(home[1], prefs);
    if (own) return { b: home[0], d: home[1], sub: own };
  }
  // 2. otherwise the first department of the relevant building that does offer it — this is how
  //    shared support systems (Water Treatment, Dead Fish, Lye Dosing) get picked up
  const bldNo = /\bbuilding\s*([1-3])\b/.exec(a);
  const scope = home ? [home[0]] : bldNo ? ["b" + bldNo[1]] : FACILITY.map((b) => b.id);
  for (const bId of scope) {
    const b = FACILITY.find((x) => x.id === bId);
    if (!b) continue;
    for (const d of b.depts) {
      const hit = njDeptOffers(d.id, prefs);
      if (hit) return { b: bId, d: d.id, sub: hit };
    }
  }
  return null;
}
// Navigate to an explicit building + department + system.
//
// The __njNavSub assignment below is what makes this work from anywhere. __njDeptTab is only
// registered while NavigationView is mounted, so from the Dashboard it is always null; the
// fallback to __njNavigate("navigation") then lands on whatever sub-tab was last open, NOT the
// one the caller asked for. Setting __njNavSub first fixes that, because NavigationView seeds
// its state from __njNavSub on mount. Always route through here (or njGoArea / njDeptNav /
// __njGoPlan, which all delegate to the same pattern) rather than calling __njNavigate
// ("navigation") directly.
function njGoSystem(b, d, sub) {
  setCtx(b, d);
  if (/^(feeding|fish feeding)$/i.test(sub)) { if (window.__njNavigate) window.__njNavigate("feeding"); return true; }
  window.__njNavSub = sub;
  if (window.__njDeptTab) window.__njDeptTab(sub);
  else if (window.__njNavigate) window.__njNavigate("navigation");
  return true;
}
// An ALARM's screen. The tag is the truth and the area is prose: "DPT2 Oxygen to Fish Tank 8"
// names the destination tank, but DPT2-DOX2-PT1 is drawn on DPT2 RAS. The site plan and the
// mimics attribute alarms with njAreaDept + njPlaceSystem (lib/mimic-alarms.jsx); the list's link
// must land on the SAME screen, or the operator arrives where nothing is marked. Prose only as
// a fallback (maneuver-log entries and alarms the tag cannot place).
function njResolveAlarm(area, tag) {
  if (window.njAreaDept && window.njPlaceSystem && area) {
    const d = njAreaDept(area, tag);
    const b = d && FACILITY.find((x) => x.depts.some((y) => y.id === d));
    const dept = b && b.depts.find((y) => y.id === d);
    const sub = dept && njPlaceSystem(area.replace(/^\S+\s*/, ""), new Set(dept.systems.map((s) => s.label)), tag);
    if (sub) return { b: b.id, d, sub };
  }
  return njResolveArea(area);
}
// navigate to an area's process screen; returns false if unresolvable
function njGoArea(area, tag) {
  const r = tag !== undefined ? njResolveAlarm(area, tag) : njResolveArea(area);
  if (!r) return false;
  return njGoSystem(r.b, r.d, r.sub);
}
// inline area cell: a link when a related process screen exists, plain text otherwise.
// Pass the alarm's tag so the link goes where the alarm is drawn.
function AreaLink({ area, tag, strong }) {
  const r = tag !== undefined ? njResolveAlarm(area, tag) : njResolveArea(area);
  if (!r) return <span className={strong ? "td-strong" : undefined} title="No process screen shows this area">{area}</span>;
  return (
    <button className="area-link" title={"Open process screen · " + area}
      onClick={(e) => { e.stopPropagation(); njGoArea(area, tag); }}>
      <span className="area-link-txt">{area}</span>
      <Icon name="chevron-right" size={14} />
    </button>
  );
}

// ---- system state: the single source is the FACILITY model (drives the site plan). Screens
// read the SAME status so the two representations always correspond. ----
// normalize FACILITY status (ok / warning / critical) to the SEV scale (ok / high / critical)
function njSev(status) { return status === "critical" ? "critical" : status === "warning" ? "high" : "ok"; }
// look up a system's status by building id + dept id + system label
function njSystemStatus(buildingId, deptId, label) {
  const b = FACILITY.find((x) => x.id === buildingId); if (!b) return "ok";
  const d = b.depts.find((x) => x.id === deptId); if (!d) return "ok";
  const s = d.systems.find((x) => x.label === label); return s ? (s.status || "ok") : "ok";
}
// NOTE: the per-system alarm banner (SystemStatusBar + njSystemAlarms/njSystemAlarmsByRoute) was
// REMOVED — the platform can't summarize which alarms are active per equipment/system without an
// expensive startup aggregation that would slow the screens down. Do not reintroduce it.

// Interactive breadcrumb scope: the Building and Department crumbs are dropdowns, so the
// operator can re-scope to any building/department right from the top bar of any scoped screen.
function BreadcrumbScope() {
  const { building, dept } = useCtx();
  const [open, setOpen] = React.useState(null); // "b" | "d" | null
  const ref = React.useRef(null);
  React.useEffect(() => {
    if (!open) return;
    const f = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(null); };
    // Esc closes the list and puts focus back on the crumb it came from
    const k = (e) => { if (e.key === "Escape") { e.preventDefault(); const w = open; setOpen(null); const b = ref.current && ref.current.querySelectorAll(".crumb-pick")[w === "b" ? 0 : 1]; b && b.focus(); } };
    document.addEventListener("pointerdown", f, true); document.addEventListener("keydown", k, true);
    return () => { document.removeEventListener("pointerdown", f, true); document.removeEventListener("keydown", k, true); };
  }, [open]);
  // the list takes focus on open (the current choice, else the first), arrows move through it
  // and Tab closes it; Esc (above) returns to the crumb
  React.useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => { const m = ref.current && ref.current.querySelector(".crumb-menu"); const o = m && (m.querySelector("[aria-selected=true]") || m.querySelector("[role=option]")); o && o.focus(); }, 0);
    return () => clearTimeout(t);
  }, [open]);
  const listKey = (e) => {
    const opts = [...e.currentTarget.querySelectorAll("[role=option]")], i = opts.indexOf(document.activeElement);
    let j = null;
    if (e.key === "ArrowDown") j = Math.min(opts.length - 1, i + 1);
    else if (e.key === "ArrowUp") j = Math.max(0, i - 1);
    else if (e.key === "Home") j = 0;
    else if (e.key === "End") j = opts.length - 1;
    else if (e.key === "Tab") { setOpen(null); return; }
    if (j == null) return;
    e.preventDefault(); opts[j] && opts[j].focus();
  };
  const pick = (b, d) => { njPickContext(b, d); setOpen(null); };
  const caret = <Icon name="chevron-down" size={14} color="var(--slate-400)" />;
  return (
    <span className="tb-scope" ref={ref}>
      <span className="crumb-pick-wrap">
        <button className={"crumb-pick" + (open === "b" ? " on" : "")} onClick={() => setOpen((o) => (o === "b" ? null : "b"))} title={building.name + " · switch building"} aria-haspopup="listbox" aria-expanded={open === "b"} aria-label={"Building: " + building.name + ". Switch building"}>
          <span className="crumb-pick-lbl">{building.name}</span> {caret}
        </button>
        {open === "b" && (
          <div className="ctx-menu crumb-menu" role="listbox" aria-label="Building" onKeyDown={listKey} onPointerDown={(e) => e.stopPropagation()}>
            {FACILITY.map((b) => (
              <button key={b.id} role="option" aria-selected={b.id === building.id} className={"ctx-dept" + (b.id === building.id ? " active" : "")} onClick={() => pick(b.id, b.depts[0].id)}>
                <span>{b.name}</span>
                {/* picking a building opens its first department: say so before the click */}
                <span className="meta">{b.depts.length} departments · opens {b.depts[0].name}</span>
              </button>
            ))}
          </div>
        )}
      </span>
      <span className="tb-sep"><Icon name="chevron-right" size={16} color="var(--slate-300)" /></span>
      <span className="crumb-pick-wrap">
        <button className={"crumb-pick" + (open === "d" ? " on" : "")} onClick={() => setOpen((o) => (o === "d" ? null : "d"))} title={dept.name + " · switch department"} aria-haspopup="listbox" aria-expanded={open === "d"} aria-label={"Department: " + dept.name + ". Switch department"}>
          <span className="crumb-pick-lbl">{dept.name}</span> {caret}
        </button>
        {open === "d" && (
          <div className="ctx-menu crumb-menu" role="listbox" aria-label="Department" onKeyDown={listKey} onPointerDown={(e) => e.stopPropagation()}>
            <div className="ctx-bld" role="presentation">{building.name}</div>
            {building.depts.map((d) => (
              <button key={d.id} role="option" aria-selected={d.id === dept.id} className={"ctx-dept" + (d.id === dept.id ? " active" : "")} onClick={() => pick(building.id, d.id)}>
                <span>{d.name}</span>
                <span className="meta">{d.sub} · {d.systems.length} systems</span>
              </button>
            ))}
          </div>
        )}
      </span>
    </span>
  );
}

const NAV = [
  { id: "start",      label: "Dashboard",        icon: "home" },
  { id: "navigation", label: "Site plan",        icon: "map" },
  { id: "alarms",     label: "Alarms",           icon: "bell-ring" },
  { id: "maneuver",   label: "Maneuver history", icon: "history" },
  { id: "reports",    label: "Reports",          icon: "file-text" },
  { id: "feeding",    label: "Fish feeding",     icon: "utensils" },
  { id: "biology",    label: "Fish biology",     icon: "fish" },
  { id: "analytics",  label: "Analytics",         icon: "line-chart" },
  { id: "settings",   label: "Settings",         icon: "settings" },
];

// The signed-in session's role in words: the highest of the account's roles (Settings · Users),
// or "Acting as X" while the demo "Use for my session" switch puts the session on another role.
function njSessionRoleLabel() {
  try {
    if (typeof njPerms !== "undefined" && njPerms.session) return "Acting as " + njPerms.session;
    const roles = window.njSessionRoles ? njSessionRoles() : [];
    return roles.includes("Supervisor") ? "Supervisor" : roles[0] || "Operator";
  } catch (e) { return "Operator"; }
}
function Sidebar({ active }) {
  // No scope label here: the rail holds only facility-wide routes, and the removed context
  // picker is what it used to belong to. Scope lives in the top bar, on scoped screens only.
  const collapsed = useCollapsed();
  // larger text can run a label out of the fixed-width rail; it ellipsises, so name it in a tooltip
  const bigText = useTextSize() !== "normal";
  const narrow = useNarrow();
  const mobile = useMobile();
  const overlay = narrow && !collapsed;
  const sbRef = React.useRef(null);
  // overlay drawer: Esc closes it; focus moves into it on open and back to the opener on close
  React.useEffect(() => {
    if (!overlay) return;
    const opener = document.activeElement;
    const first = sbRef.current && sbRef.current.querySelector(".sb-collapse");
    if (first) first.focus();
    const onKey = (e) => { if (e.key === "Escape") collapseStore.close(); };
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("keydown", onKey); if (opener && opener.focus && document.contains(opener)) opener.focus(); };
  }, [overlay]);
  useAlarmHub();
  const ac = alarmCounts();
  const [uMenu, setUMenu] = React.useState(false);
  const uRef = React.useRef(null), uTrig = React.useRef(null), uList = React.useRef(null);
  // the role line follows the session: the account's own roles, or "Acting as X" when the demo
  // "Use for my session" switch (Settings · Roles) is on; re-render when either changes
  const [, uForce] = React.useReducer((x) => x + 1, 0);
  React.useEffect(() => (typeof njPerms !== "undefined" && njPerms.sub ? njPerms.sub(uForce) : undefined), []);
  const roleLine = njSessionRoleLabel();
  // account menu = a real menu from the keyboard: focus moves to the first item on open, arrows /
  // Home / End move, Tab closes, Esc closes and puts focus back on the account button
  const umItems = () => (uList.current ? [...uList.current.querySelectorAll("[role=menuitem]")] : []);
  React.useEffect(() => {
    if (!uMenu) return;
    const t = setTimeout(() => { const f = umItems()[0]; f && f.focus(); }, 0);
    const onDoc = (e) => { if (uRef.current && !uRef.current.contains(e.target)) setUMenu(false); };
    const onKey = (e) => { if (e.key === "Escape") { e.preventDefault(); setUMenu(false); uTrig.current && uTrig.current.focus(); } };
    document.addEventListener("mousedown", onDoc); document.addEventListener("keydown", onKey);
    return () => { clearTimeout(t); document.removeEventListener("mousedown", onDoc); document.removeEventListener("keydown", onKey); };
  }, [uMenu]);
  const umKey = (e) => {
    const list = umItems(), i = list.indexOf(document.activeElement);
    let j = null;
    if (e.key === "ArrowDown") j = (i + 1) % list.length;
    else if (e.key === "ArrowUp") j = (i - 1 + list.length) % list.length;
    else if (e.key === "Home") j = 0;
    else if (e.key === "End") j = list.length - 1;
    else if (e.key === "Tab") { setUMenu(false); return; }
    if (j == null) return;
    e.preventDefault(); list[j] && list[j].focus();
  };
  // an item closes the menu and hands focus back to the account button first, so the dialog it
  // opens returns focus there when it closes
  const umDo = (fn) => () => { setUMenu(false); uTrig.current && uTrig.current.focus(); collapseStore.close(); fn(); };
  const signOut = () => openDialog(<ConfirmDialog title="Sign out?" message="Sign out of NJORD?" detail="Unsaved changes in open dialogs are lost. NJORD stays open for viewing and active alarms keep annunciating." confirmLabel="Sign out" onConfirm={() => njSignOut()} />);
  return (
    <aside ref={sbRef} id="nj-sidebar" className={"sidebar" + (collapsed ? " collapsed" : "") + (overlay ? " overlay" : "")}
      {...(overlay ? { role: "dialog", "aria-modal": "true", "aria-label": "Main menu" } : {})}>
      <div className="sb-logo">
        {/* Full width: the wordmark goes home (operators expect it). Collapsed: the mark expands the rail, unchanged. */}
        {!collapsed && (
          <button className="sb-home" onClick={() => { collapseStore.close(); window.__njNavigate && window.__njNavigate("start"); }} aria-label="NJORD, go to Dashboard">
            <img className="sb-wordmark" src={(window.__resources && window.__resources.njWordmark) || "assets/njord-wordmark.png"} alt="" />
          </button>
        )}
        {!collapsed && (
          <button className="sb-collapse" onClick={() => collapseStore.toggle()} title={overlay ? "Close menu" : "Collapse sidebar"} aria-label={overlay ? "Close menu" : "Collapse sidebar"}>
            <Icon name={mobile ? "x" : "chevrons-left"} size={20} color="var(--slate-400)" />
          </button>
        )}
        {collapsed && (
          <button className="sb-logo-mark" onClick={() => collapseStore.toggle()} title="Expand sidebar" aria-label="Expand sidebar">
            <img className="sb-mark" src={(window.__resources && window.__resources.njMark) || "assets/njord-mark.svg"} alt="NJORD" />
          </button>
        )}
      </div>
      <nav className="sb-nav">
        {NAV.filter((n) => !window.njCanSee || njCanSee(n.id)).map((n) => {
          const isActive = active === n.id;
          const badge = n.id === "alarms" ? (ac.unack || null) : n.badge;
          return (
            <button key={n.id} className={"sb-item" + (isActive ? " active" : "")} title={collapsed || bigText ? n.label : undefined}
              aria-current={isActive ? "page" : undefined}
              onClick={() => { collapseStore.close(); if (n.id === "navigation" && window.__njGoPlan) { window.__njGoPlan(); } else if (n.id === window.__njRoute && window.__njResetRoute) { window.__njResetRoute(); } else if (window.__njNavigate) { window.__njNavigate(n.id); } }}>
              <span className="sb-item-l">
                <Icon name={n.icon} size={20} />
                {!collapsed && <span className="sb-label">{n.label}</span>}
              </span>
              {!collapsed && (
                <span className="sb-item-r">
                  {badge && <span className={"sb-badge" + (n.id === "alarms" && ac.unackWorst ? " w-" + ac.unackWorst : "")} title={n.id === "alarms" ? badge + " alarms await acknowledgement" : undefined}>{badge}</span>}
                  {n.caret && <Icon name="chevron-right" size={14} color="var(--slate-400)" />}
                </span>
              )}
              {collapsed && badge && <span className={"sb-badge-mini" + (n.id === "alarms" && ac.unackWorst ? " w-" + ac.unackWorst : "")} />}
            </button>
          );
        })}
      </nav>
      <div className="sb-user-wrap" ref={uRef}>
        {window.njViewing && njViewing() ? (
          <button className="sb-user sb-signin" onClick={() => { collapseStore.close(); window.njOpenSignIn && njOpenSignIn(); }} title="Viewing only · sign in to make changes">
            <span className="sb-avatar sb-avatar-view"><Icon name="eye" size={16} /></span>
            {!collapsed && (
              <div className="sb-user-id">
                <div className="sb-user-name">Sign in</div>
                <div className="sb-user-role">Viewing only</div>
              </div>
            )}
            {!collapsed && <Icon name="log-in" size={16} color="var(--slate-400)" className="sb-user-caret" />}
          </button>
        ) : <button ref={uTrig} className={"sb-user" + (uMenu ? " open" : "")} onClick={() => setUMenu((v) => !v)} title={njSessionUser() + " · account"} aria-haspopup="menu" aria-expanded={uMenu}
          onKeyDown={(e) => { if ((e.key === "ArrowUp" || e.key === "ArrowDown") && !uMenu) { e.preventDefault(); setUMenu(true); } }}>
          <span className="sb-avatar" aria-hidden="true">{njSessionUser().split(/[\s.]+/).filter(Boolean).map((w) => w[0]).join("").slice(0, 2).toUpperCase()}</span>
          {!collapsed && (
            <div className="sb-user-id">
              <div className="sb-user-name">{njSessionUser()}</div>
              <div className="sb-user-role">{roleLine}</div>
            </div>
          )}
          {!collapsed && <Icon name="chevron-up" size={16} color="var(--slate-400)" className="sb-user-caret" />}
        </button>}
        {uMenu && (
          <div className="sb-user-menu" role="menu" aria-label="Account" ref={uList} onKeyDown={umKey}>
            <div className="sb-um-head"><span className="sb-avatar sb-avatar-sm" aria-hidden="true">{njSessionUser().split(/[\s.]+/).filter(Boolean).map((w) => w[0]).join("").slice(0, 2).toUpperCase()}</span><div><div className="sb-user-name">{njSessionUser()}</div><div className="sb-user-role">{roleLine}</div></div></div>
            <button className="sb-um-item" role="menuitem" tabIndex={-1} onClick={umDo(() => window.openProfile && window.openProfile())}><Icon name="user" size={16} /> Profile & account</button>
            <button className="sb-um-item" role="menuitem" tabIndex={-1} onClick={umDo(() => window.openPreferences && window.openPreferences())}><Icon name="sliders-horizontal" size={16} /> Preferences</button>
            <button className="sb-um-item" role="menuitem" tabIndex={-1} onClick={umDo(() => window.openHelp && window.openHelp())}><Icon name="help-circle" size={16} /> Help & manuals</button>
            <button className="sb-um-item sb-um-narrow" role="menuitem" tabIndex={-1} onClick={umDo(() => window.openNotes && window.openNotes())}><Icon name="notebook-pen" size={16} /> Notes</button>
            <div className="sb-um-div" role="separator" />
            <button className="sb-um-item sb-um-danger" role="menuitem" tabIndex={-1} onClick={umDo(signOut)}><Icon name="log-out" size={16} /> Sign out</button>
          </div>
        )}
      </div>
    </aside>
  );
}

// ---- TopBar ----
// Deep-link into the Alarms screen at a given tab + optional priority filter.
// Works whether or not AlarmsView is already mounted (uses a pending hand-off read on mount).
window.__njGoAlarms = function (tab, filter) {
  window.__njAlarmPending = { tab: tab || "All alarms", filter: filter || null };
  if (window.__njAlarmTab) window.__njAlarmTab(tab || "All alarms", filter || null);
  if (window.__njNavigate) window.__njNavigate("alarms");
};

function TopBar({ title, crumbs = [], statusLevel = "ok", scope = "dept" }) {
  useAlarmHub();
  const ac = alarmCounts();
  const sep = <span className="tb-sep"><Icon name="chevron-right" size={16} color="var(--slate-300)" /></span>;
  return (
    <header className="topbar">
      <div className={"topbar-l" + (scope !== "facility" ? " has-scope" : "")}>
        {/* phones only (CSS): the rail is hidden there, so this opens the overlay menu */}
        <button className="tb-menu" onClick={() => collapseStore.open()} aria-label="Open menu" aria-controls="nj-sidebar" title="Menu">
          <Icon name="menu" size={20} />
          {ac.unack > 0 && <span className={"tb-menu-dot w-" + ac.unackWorst} />}
        </button>
        {scope !== "facility" && (
          <React.Fragment>
            <BreadcrumbScope />
            {sep}
          </React.Fragment>
        )}
        {/* the top bar carries the page title: it is the ONLY page title in the app
            (screens no longer render an in-page h1), so it is the document heading. */}
        <h1 className="tb-title" title={typeof title === "string" ? title : undefined}>{title}</h1>
        {crumbs.length > 0 && sep}
        {crumbs.map((c, i) => (
          <React.Fragment key={i}>
            <span className={"tb-crumb" + (i === crumbs.length - 1 ? " cur" : "")} title={typeof c === "string" ? c : undefined}>{c}</span>
            {i < crumbs.length - 1 && sep}
          </React.Fragment>
        ))}
      </div>
      <div className="topbar-r">
        <NjClock />
        <button className="tb-search" title="Search (⌘K)" onClick={() => window.__njOpenCommandPalette && window.__njOpenCommandPalette()}>
          <Icon name="search" size={16} color="var(--slate-500)" />
          <span className="tb-search-lbl">Search</span>
          <span className="tb-search-kbd">⌘K</span>
        </button>
        <span className="tb-div" />
        {/* ONE meaning per number. These two chips count ACTIVE alarms by priority; UNACKNOWLEDGED
            is owned by the annunciator ribbon and the sidebar badge, so the bell carries a dot,
            never a second count. No visible label: with the bell badge gone there is nothing left
            for the pair to be confused with, colour carries the priority, and each tooltip names
            the set in the same word as the tab it opens. */}
        <span className="tb-annun">
          <button className="tb-pill" title={`${ac.critical} active critical alarms · opens the Active list filtered to Critical`} aria-label={`${ac.critical} active critical alarms`} onClick={() => window.__njGoAlarms("Active", "critical")} style={ac.critical ? { background: "var(--critical-solid)", color: "#fff" } : { background: "var(--slate-100)", color: "var(--slate-500)" }}>
            <NjPrioMark level="critical" on={ac.critical > 0} inverse /> {ac.critical}
          </button>
          <button className={"tb-pill" + (ac.high ? " tb-pill-high" : "")} title={`${ac.high} active high alarms · opens the Active list filtered to High`} aria-label={`${ac.high} active high alarms`} onClick={() => window.__njGoAlarms("Active", "high")} style={ac.high ? { background: "var(--warning-bg)", color: "var(--warning-text)" } : { background: "var(--slate-100)", color: "var(--slate-500)" }}>
            <NjPrioMark level="high" on={ac.high > 0} /> {ac.high}
          </button>
        </span>
        <button className="tb-bell" title={ac.unack > 0 ? `${ac.unack} alarms await acknowledgement · opens the full register` : "Opens the full alarm register"} aria-label={ac.unack > 0 ? `Alarm register · ${ac.unack} unacknowledged` : "Alarm register"} onClick={() => window.__njGoAlarms("All alarms")}>
          <Icon name="bell" size={20} />
          {ac.unack > 0 && <span className={"tb-bell-dot w-" + ac.unackWorst} />}
        </button>
        <span className="tb-div" />
        {/* viewing: the account menu (and its Help entry) is replaced by Sign in, so Help sits here */}
        {window.njViewing && njViewing() && <button className="tb-icnbtn" title="Help & manuals" aria-label="Help & manuals" onClick={() => window.openHelp && window.openHelp()}><Icon name="help-circle" size={20} /></button>}
        <button className="tb-icnbtn" title="Notes" aria-label="Notes" onClick={() => window.openNotes && window.openNotes()}><Icon name="notebook-pen" size={20} /></button>
      </div>
    </header>
  );
}

// ---- reversible experiment flags ----
// Every flag here is a TRIAL of a change to a version that already tested well with users, so
// each one must be revertible without a rebuild. Two ways back:
//   1. per-browser, no code change:  localStorage.setItem("nj_flag_annun_v2", "0"); location.reload()
//   2. for everyone: flip the default to false below. The pre-flag code path is kept intact
//      behind each flag — do not delete it until a flag is settled.
const NJ_FLAG_DEFAULTS = { annun_v2: true, trend_custom_range: true, oc_plan: false, notes_new_button: true, reports_picker: true };
function njFlag(k) {
  try { const v = localStorage.getItem("nj_flag_" + k); return v === null ? !!NJ_FLAG_DEFAULTS[k] : v === "1"; }
  catch (e) { return !!NJ_FLAG_DEFAULTS[k]; }
}

// ---- Persistent alarm annunciator ribbon (ISA-18.2) ----
// Always present beneath the top bar on every screen. Surfaces the single highest-priority
// UNACKNOWLEDGED active alarm with inline Acknowledge + go-to, and a count of the rest.
// Collapses to a calm hairline when nothing is unacknowledged.
// annun_v2 adds two things, both reversible (see njFlag):
//   · the loud CARD treatment is reserved for Critical; High and below get a one-line strip,
//     so the permanent cost on a plant that always has something standing is ~48px, not ~90
//   · an alarm that arrived in the last 2 minutes is marked NEW and pulses three times — today a
//     3-minute-old alarm and a brand-new one look identical, which is what habituation feeds on
// A consequence / response-time line was tried here and REMOVED: the product has no approved
// wording for it, and the ribbon is not the place to invent process explanations. Don't re-add
// it without real text from the alarm philosophy.
// Floating windows (Trends, Report viewer, Paging groups) keep their top edge below the alarm
// banner, so a window never hides the top alarm and its Acknowledge button. Viewport px.
function njFloatTop() {
  const a = document.querySelector(".annun");
  if (!a) return 8;
  return Math.max(8, Math.round(a.getBoundingClientRect().bottom) + 8);
}
window.njFloatTop = njFloatTop;
const ANN_SEV_ORDER = { critical: 0, high: 1, medium: 2, low: 3, diagnostic: 4 };
function annAge(h) { if (h == null) return "—"; if (h < 1) return Math.max(1, Math.round(h * 60)) + " min"; return Math.round(h) + " h"; }
const ANN_NEW_H = 2 / 60; // "new" window: 2 minutes
function AlarmAnnunciator() {
  const hub = useAlarmHub();
  const v2 = njFlag("annun_v2");
  const unacked = hub.rows
    .filter((a) => a.supp === "none" && a.state === "unack")
    .sort((x, y) => (ANN_SEV_ORDER[x.level] - ANN_SEV_ORDER[y.level]) || ((x.since || 0) - (y.since || 0)));
  if (unacked.length === 0) {
    return (
      <div className="annun annun-clear" role="status" aria-live="polite">
        <Icon name="check-circle-2" size={16} color="var(--success)" />
        <span className="annun-clear-t">{hub.rows.some((a) => a.supp === "none" && a.state === "ack") ? "All active alarms acknowledged" : "No active alarms"}</span>
      </div>
    );
  }
  const top = unacked[0];
  const rest = unacked.length - 1;
  const sev = SEV[top.level] || SEV.ok;
  const isNew = v2 && top.since != null && top.since <= ANN_NEW_H;
  const compact = v2 && top.level !== "critical";
  const goTo = () => { if (window.njGoAlarm) window.njGoAlarm(top); else window.__njGoAlarms && window.__njGoAlarms("Active", null); };
  return (
    <div className={"annun annun-" + top.level + (compact ? " annun-compact" : "") + (isNew ? " annun-new" : "")} data-lvl={top.level}>
      {/* Screen readers: only Critical interrupts (assertive); other priorities wait (polite). The
          announced text has no age, so it speaks when the top alarm changes, not every minute. */}
      <span className="sr-only" role="alert" aria-live="assertive">{top.level === "critical" ? "Critical alarm: " + top.alarm + ", " + top.tag : ""}</span>
      <span className="sr-only" role="status" aria-live="polite">{top.level !== "critical" ? sev.label + " alarm: " + top.alarm + ", " + top.tag : ""}</span>
      <span className="annun-sev" style={top.level === "critical" ? { background: "var(--critical-solid)", color: "#fff" } : { background: sev.bg, color: sev.text }}>{(SEV[top.level] || {}).label || top.level}</span>
      <button className="annun-main" onClick={goTo} title="Open this alarm in the list">
        <span className="annun-txt">{top.alarm}</span>
        <span className="annun-meta">
          {isNew && <span className="annun-newchip">New</span>}
          <span className="tag">{top.tag}</span>
          {top.area && <span className="annun-area">{top.area}</span>}
          <span className="annun-age data">{annAge(top.since)}{isStale(top) ? " · stale" : ""}</span>
        </span>
      </button>
      <div className="annun-actions">
        <button className="annun-ack" title="Acknowledge this alarm" {...njGateProps("NJORD", "Acknowledge Alarms", "acknowledge alarms", (e) => { e.stopPropagation(); ackAlarms(top.id); })}><Icon name="check" size={16} /> Acknowledge</button>
        <button className="annun-more" onClick={() => window.__njGoAlarms && window.__njGoAlarms("Active", null)} title="View all active alarms">
          {rest > 0 ? "+" + rest + " more unacknowledged" : "View active"} <Icon name="chevron-right" size={14} />
        </button>
      </div>
    </div>
  );
}

// ---- live facility clock (ticks forward from the seeded NJ_NOW reference) ----
function njFmtTs(ts) {
  const d = new Date(ts); const p = (n) => String(n).padStart(2, "0");
  const mon = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"][d.getMonth()];
  return p(d.getDate()) + " " + mon + " " + d.getFullYear() + " · " + p(d.getHours()) + ":" + p(d.getMinutes());
}
const NJ_CLOCK_T0 = Date.now();
function njClockNow() { return (window.NJ_NOW || NJ_CLOCK_T0) + (Date.now() - NJ_CLOCK_T0); }
function NjClock() {
  const [, force] = React.useReducer((x) => x + 1, 0);
  React.useEffect(() => { const id = setInterval(force, 15000); return () => clearInterval(id); }, []);
  return <span className="tb-clock data" title="Facility time">{njFmtTs(njClockNow())}</span>;
}

// ---- App shell wrapper ----
// When `systemLabel` is given, the top-bar status dot is derived from the current facility
// context's FACILITY status — so a screen always corresponds to the site plan.
function AppShell({ active, title, crumbs, statusLevel, children, collapsed, scope, systemLabel }) {
  const { building, dept } = useCtx();
  let sev = statusLevel;
  if (systemLabel && building && dept) sev = njSev(njSystemStatus(building.id, dept.id, systemLabel));
  const isCollapsed = useCollapsed();
  const narrow = useNarrow();
  const overlay = narrow && !isCollapsed;
  return (
    <div className={"app" + (overlay ? " sb-open" : "")}>
      <a className="nj-skip" href="#nj-main" onClick={(e) => { e.preventDefault(); const m = document.getElementById("nj-main"); m && m.focus(); }}>Skip to content</a>
      <Sidebar active={active} collapsed={collapsed} />
      {overlay && <button className="sb-scrim" aria-label="Close menu" tabIndex={-1} onClick={() => collapseStore.close()} />}
      <div className="main">
        <TopBar title={title} crumbs={crumbs} statusLevel={sev} scope={scope} />
        <AlarmAnnunciator />
        <main className="content" id="nj-main" tabIndex={-1}>
          {children}
        </main>
      </div>
    </div>
  );
}

/* ---- shared table pagination (one implementation for every long list) ----
   usePaged(rows) owns page + rows-per-page and clamps the page when the
   filtered set shrinks. <NjPager> renders the control; <RowsSelect> the
   rows-per-page picker; <PageFoot> the honest "Showing x–y of n" count. */
// opt.key persists the choice; per may be "fit" (rows that fit the screen, opt.fit from useFitRows)
function usePaged(rows, initialPer, opt) {
  const o = opt || {};
  const [per, setPerRaw] = React.useState(() => {
    if (o.key) { try { const v = localStorage.getItem(o.key); if (v === "fit") return "fit"; const n = parseInt(v, 10); if (n > 0) return n; } catch (e) {} }
    return initialPer || 25;
  });
  const setPer = (v) => { setPerRaw(v); if (o.key) { try { localStorage.setItem(o.key, String(v)); } catch (e) {} } };
  const eff = per === "fit" ? Math.max(1, o.fit || 15) : per;
  return usePagedEff(rows, eff, per, setPer);
}
function usePagedEff(rows, eff, perSel, setPer) {
  const per = eff;
  const [page, setPage] = React.useState(1);
  const total = rows.length;
  const totalPages = Math.max(1, Math.ceil(total / per));
  React.useEffect(() => { if (page > totalPages) setPage(1); }, [totalPages, page]);
  const p = Math.min(page, totalPages);
  const from = total === 0 ? 0 : (p - 1) * per + 1;
  const to = Math.min(total, p * per);
  return { rows: rows.slice((p - 1) * per, p * per), page: p, setPage, per, perSel, setPer, total, totalPages, from, to };
}

/* Fit to screen: how many rows fit between the table's top and the bottom of the window, with
   the header and the pager foot on screen. The table then needs no vertical scroll, so its
   header and its horizontal scrollbar are always visible together while scanning a row. */
// the element the PAGE scrolls in (.content in the app shell, below the top bar and the alarm
// banner). Overflow alone decides it, not current scrollHeight, so a short page still finds it.
function njScrollParent(el) {
  for (let p = el && el.parentElement; p && p !== document.body; p = p.parentElement) { const oy = getComputedStyle(p).overflowY; if (oy === "auto" || oy === "scroll") return p; }
  return null;
}
// visible band of the page scroller in window coordinates: [top, height]
function njViewBand(sp) {
  if (sp) { const r = sp.getBoundingClientRect(); return { top: r.top, h: sp.clientHeight }; }
  return { top: 0, h: window.innerHeight };
}
function useFitRows(ref, enabled, deps) {
  const [n, setN] = React.useState(15);
  React.useLayoutEffect(() => {
    const FOOT = 64, GAP = 16;
    const calc = () => {
      const el = ref.current; if (!el || !el.offsetParent) return;
      const sp = njScrollParent(el), band = njViewBand(sp);
      // scrolled 20/50/100 pages: the box + its pager must fit inside the page scroller, or its
      // sticky header leaves the scroller's top edge (under the banner) once the page scrolls
      el.style.setProperty("--nj-fit-h", Math.max(240, band.h - FOOT - GAP) + "px");
      if (!el.__njWheel) {
        // scrolling the rows while the box's top is above the scroller's top: bring it into view first
        el.__njWheel = (e) => {
          if (Math.abs(e.deltaY) < Math.abs(e.deltaX) || el.scrollHeight <= el.clientHeight) return;
          const s2 = njScrollParent(el), b2 = njViewBand(s2), top = el.getBoundingClientRect().top;
          if (top >= b2.top - 1) return;
          if (s2) s2.scrollTop += top - b2.top - 8; else window.scrollBy(0, top - 8);
        };
        el.addEventListener("wheel", el.__njWheel, { passive: true });
      }
      if (!enabled) return;
      const t = el.querySelector("table"); if (!t) return;
      const th = t.tHead ? t.tHead.offsetHeight : 40;
      const body = t.tBodies[0];
      const rh = body && body.rows.length ? Math.max(28, Math.round(body.offsetHeight / body.rows.length)) : 44;
      // the table's top measured inside the scroller's content, as if scrolled to the top
      const topIn = el.getBoundingClientRect().top - band.top + (sp ? sp.scrollTop : window.scrollY);
      const SB = el.scrollWidth > el.clientWidth ? 16 : 0;
      const k = Math.max(5, Math.floor((band.h - topIn - th - SB - FOOT) / rh));
      setN((prev) => (prev === k ? prev : k));
    };
    calc();
    const t1 = setTimeout(calc, 120);
    window.addEventListener("resize", calc);
    return () => { clearTimeout(t1); window.removeEventListener("resize", calc); };
  }, [enabled].concat(deps || []));
  return n;
}

function NjPager({ page, totalPages, onGo }) {
  if (totalPages <= 1) return null;
  const win = [];
  let a = Math.max(1, page - 2), b = Math.min(totalPages, a + 4);
  a = Math.max(1, b - 4);
  for (let n = a; n <= b; n++) win.push(n);
  return (
    <div className="pager">
      <button className="pg link" disabled={page === 1} onClick={() => onGo(1)}>First</button>
      <button className="pg" disabled={page === 1} onClick={() => onGo(page - 1)} aria-label="Previous page"><Icon name="chevron-left" size={14} /></button>
      {a > 1 && <span className="pg pg-ell">…</span>}
      {win.map((n) => <button key={n} className={"pg" + (n === page ? " active" : "")} onClick={() => onGo(n)} aria-current={n === page ? "page" : undefined}>{n}</button>)}
      {b < totalPages && <span className="pg pg-ell">…</span>}
      <button className="pg" disabled={page === totalPages} onClick={() => onGo(page + 1)} aria-label="Next page"><Icon name="chevron-right" size={14} /></button>
      <button className="pg link" disabled={page === totalPages} onClick={() => onGo(totalPages)}>Last</button>
    </div>
  );
}

const NJ_FIT_ROWS = ["fit", 20, 50, 100];
function RowsSelect({ per, onPick, options }) {
  const opts = options || [25, 50, 100, 200];
  return (
    <span className="rows-select">Show
      <select className="nj-select rows-select-input" value={per} onChange={(e) => onPick(e.target.value === "fit" ? "fit" : Number(e.target.value))} aria-label="Rows per page">
        {opts.map((n) => <option key={n} value={n}>{n === "fit" ? "Fit to screen" : n + " rows"}</option>)}
      </select>
    </span>
  );
}

function PageFoot({ pg, noun, extra, options }) {
  return (
    <div className="tbl-foot">
      <RowsSelect per={pg.perSel != null ? pg.perSel : pg.per} options={options} onPick={(n) => { pg.setPer(n); pg.setPage(1); }} />
      <span className="small">
        {pg.total === 0 ? "No " + noun : "Showing " + pg.from + "–" + pg.to + " of " + pg.total.toLocaleString("nb-NO") + " " + noun}
        {extra ? " · " + extra : ""}
      </span>
      <NjPager page={pg.page} totalPages={pg.totalPages} onGo={pg.setPage} />
    </div>
  );
}

// Keyboard activation for non-<button> elements that carry role="button" (SVG mimic
// groups, clickable cards/rows). Spreading this gives them tabIndex + Enter/Space, so a
// role="button" is never a mouse-only control (WCAG 2.1.1).
function njActivate(fn) {
  return {
    tabIndex: 0,
    onKeyDown: (e) => {
      if (e.key === "Enter" || e.key === " " || e.key === "Spacebar") { e.preventDefault(); e.stopPropagation(); fn(e); }
    },
  };
}

// A short explanation that used to be a visible caption: an info icon with the text as its
// tooltip and accessible name. Focusable, so keyboard users reach the tooltip too.
function NjInfoTip({ text, size = 14, className }) {
  return <span className={"nj-infotip" + (className ? " " + className : "")} tabIndex={0} role="img" aria-label={text} title={text}><Icon name="info" size={size} /></span>;
}

Object.assign(window, { NjInfoTip, useDragToggle, NjTabs, njTabId, njTabPanelProps, njFlag, NJ_FLAG_DEFAULTS, njActivate, njCheckable, SEV, Dot, Badge, Check, KpiCard, Card, Sidebar, TopBar, AppShell, AlarmAnnunciator, NjClock, njFmtTs, njClockNow, NAV, FACILITY, FACILITY_OTHER, useCtx, setCtx, ctxStore, njPickContext, njDeptSystemFallback, njDeptHasSystem, njResolveArea, njDeptOffers, njGoArea, njGoSystem, AreaLink, njSev, njSystemStatus, themeStore, useTheme, njSetTheme, densityStore, useDensity, collapseStore, useCollapsed, useNarrow, useMobile, usePaged, useFitRows, NJ_FIT_ROWS, NjPager, RowsSelect, PageFoot });
