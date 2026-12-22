// dash-layout.jsx — the customisable Dashboard: a widget registry, a per-USER layout (order,
// which widgets show, width), an edit mode with drag-and-drop plus keyboard/touch move buttons,
// and the widgets that exist only on the dashboard: Recently deactivated and On-call.
//
// Start of shift (operator feedback, Nov 2026): operators look for alarms that are NEW and for
// alarms that were RECENTLY turned off. "New" follows the Notes rule: since your last login.
//
// start.jsx builds each widget's content and hands it to <DashGrid>; this file owns layout.

// Registry. Array order = the default order. Every block is a third, half, two thirds or full width
// of a 6-column grid (2 / 3 / 4 / 6 columns): three thirds, two halves, or a third + two thirds fill a row. Below
// 1500px a third is shown as a half (too narrow to read), below 1180px everything is full. Default rows:
// alarms | facility, deactivated | on-call, then notes and the full-width blocks.
// `locked`: may be moved and resized but not hidden. Both halves of the start-of-shift check are
// locked: a layout without them would read as "nothing new, nothing turned off" to the next
// operator, which is exactly the wrong conclusion to hand over.
// `cards`: a block whose content is a row of separate cards (KPI tiles) lists them here, in their
// default order. The operator can reorder them inside the block in edit mode (operator feedback,
// Dec 2026: "I want Deactivated on the left in Operations"); start.jsx supplies each card by id.
const DASH_WIDGETS = [
  { id: "vitals-kpi", name: "Water chemistry",      icon: "droplet",     size: "full",
    cards: [{ id: "o2", name: "Min O₂ Sat" }, { id: "tanks", name: "Tanks in Operation" }, { id: "tan", name: "Max TAN" }, { id: "turb", name: "Max Turbidity" }] },
  { id: "ops-kpi",    name: "Operations",           icon: "gauge",       size: "full",
    cards: [{ id: "alarms", name: "Active alarms" }, { id: "overcap", name: "Over capacity" }, { id: "mortality", name: "Mortality · 7 d" }, { id: "deact", name: "Deactivated" }] },
  { id: "alarms",     name: "Active alarms",        icon: "bell-ring",   size: "half", locked: true },
  { id: "facility",   name: "Facility status",      icon: "map",         size: "half" },
  { id: "deact",      name: "Recently deactivated", icon: "bell-off",    size: "half", locked: true },
  { id: "oncall",     name: "On-call",              icon: "phone-call",  size: "half" },
  { id: "notes",      name: "Notes",                icon: "sticky-note", size: "full" },
  { id: "tank-vitals",name: "Tank vitals",          icon: "waves",       size: "full" },
  { id: "consumption",name: "Consumption",          icon: "zap",         size: "full" },
  { id: "maneuver",   name: "Recent maneuvers",     icon: "history",     size: "full" },
];
const DASH_SIZES = ["third", "half", "twothirds", "full"];
const DASH_BY_ID = Object.fromEntries(DASH_WIDGETS.map((w) => [w.id, w]));
const DASH_SIZE_LBL = { third: "One third", half: "Half", twothirds: "Two thirds", full: "Full width" };
const DASH_LOCK_WHY = "Always shown: part of the start-of-shift check";

// ---- layout store, per user (njUserKey) ----
const DASH_LS = "nj_dash_layout_v1";
function dashDefault() { return { order: DASH_WIDGETS.map((w) => w.id), hidden: [], size: {}, cards: {} }; }
const dashCardIds = (id) => (DASH_BY_ID[id].cards || []).map((c) => c.id);
// Drop unknown ids, keep the user's order, and slot widgets added in a later release in at
// their default position (visible), so a new widget is never silently missing.
function dashNormalize(l) {
  const d = dashDefault();
  if (!l || !Array.isArray(l.order)) return d;
  const order = l.order.filter((id) => DASH_BY_ID[id]);
  d.order.forEach((id, i) => { if (!order.includes(id)) order.splice(Math.min(i, order.length), 0, id); });
  const hidden = (l.hidden || []).filter((id) => DASH_BY_ID[id] && !DASH_BY_ID[id].locked);
  const size = {};
  // older layouts stored 1 / 2 / 3 thirds
  Object.keys(l.size || {}).forEach((id) => {
    let v = l.size[id]; if (typeof v === "number") v = v >= 3 ? "full" : v === 2 ? "half" : "third";
    if (DASH_BY_ID[id] && DASH_SIZES.includes(v)) size[id] = v;
  });
  // card order per block, same rules as the block order (unknown cards dropped, new ones slotted
  // in at their default place). Only an order that differs from the default is stored, so a
  // layout moved back by hand still counts as the default (Reset to default greys out).
  const cards = {};
  Object.keys(l.cards || {}).forEach((id) => {
    if (!DASH_BY_ID[id] || !Array.isArray(l.cards[id])) return;
    const def = dashCardIds(id), o = l.cards[id].filter((c, i, a) => def.includes(c) && a.indexOf(c) === i);
    def.forEach((c, i) => { if (!o.includes(c)) o.splice(Math.min(i, o.length), 0, c); });
    if (o.join() !== def.join()) cards[id] = o;
  });
  return { order, hidden, size, cards };
}
function dashLoad() {
  try {
    const own = localStorage.getItem(njUserKey(DASH_LS));
    // first load for this user: adopt a layout saved before layouts were per user
    return dashNormalize(JSON.parse(own != null ? own : localStorage.getItem(DASH_LS)));
  } catch (e) { return dashDefault(); }
}
const dashStore = {
  v: dashLoad(),
  subs: new Set(),
  set(next) { this.v = dashNormalize(next); try { localStorage.setItem(njUserKey(DASH_LS), JSON.stringify(this.v)); } catch (e) {} this.subs.forEach((f) => f()); },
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
  // cards inside one block: the same place / step moves, on that block's card order
  cardOrder(id) { return (this.v.cards && this.v.cards[id]) || dashCardIds(id); },
  placeCard(id, card, target, after) {
    if (card === target) return;
    const o = this.cardOrder(id).filter((x) => x !== card);
    o.splice(o.indexOf(target) + (after ? 1 : 0), 0, card);
    this.set({ ...this.v, cards: { ...this.v.cards, [id]: o } });
  },
  stepCard(id, card, dir) {
    const o = this.cardOrder(id), j = o.indexOf(card) + dir;
    if (j < 0 || j >= o.length) return;
    this.placeCard(id, card, o[j], dir > 0);
  },
  sub(f) { this.subs.add(f); return () => this.subs.delete(f); },
};
function useDashLayout() { const [, f] = React.useReducer((x) => x + 1, 0); React.useEffect(() => dashStore.sub(f), []); return dashStore; }

// ---- "new since last login" (the Notes rule) ----
// At load this session's login time is stored per user, and the PREVIOUS one is kept as the
// cut-off for "new". The prototype's facility clock restarts at 04 Mar 13:02 on every load, so a
// stored login can sit at or after "now"; then the seeded previous login stands in (the start of
// the day shift), the same way Notes surfaces its two newest on a first run.
const DASH_LOGIN_LS = "nj_last_login_v1";
const DASH_LOGIN_SEED = new Date(2026, 2, 4, 6, 45).getTime();
const dashLogin = (() => {
  const now = window.njClockNow ? njClockNow() : Date.now();
  let prev = null;
  try { prev = Number(localStorage.getItem(njUserKey(DASH_LOGIN_LS))) || null; } catch (e) {}
  if (!prev || prev >= now) prev = Math.min(DASH_LOGIN_SEED, now - 3600e3);
  try { localStorage.setItem(njUserKey(DASH_LOGIN_LS), String(now)); } catch (e) {}
  return { prev };
})();

// Recently deactivated's own window: since last login (default), or 12 / 24 h. It controls that
// block only; the dashboard tiles always count "new" since your last login.
const DASH_SINCE_LS = "nj_dash_since_v1";
const DASH_SINCE = ["login", 12, 24];
const dashSince = {
  v: (() => { try { const s = localStorage.getItem(njUserKey(DASH_SINCE_LS)); const v = s === "login" ? s : Number(s); return DASH_SINCE.includes(v) ? v : "login"; } catch (e) { return "login"; } })(),
  subs: new Set(),
  set(v) { this.v = v; try { localStorage.setItem(njUserKey(DASH_SINCE_LS), String(v)); } catch (e) {} this.subs.forEach((f) => f()); },
  sub(f) { this.subs.add(f); return () => this.subs.delete(f); },
};
function dashHHMM(ms) { const d = new Date(ms); return String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0"); }
// { cut: ms, chip: "since 06:45" | "12 h", text: "since your last login (06:45)" | "in the last 12 h" }
function dashCutoff(v) {
  const now = window.njClockNow ? njClockNow() : Date.now();
  if (v === "login") {
    const same = new Date(dashLogin.prev).toDateString() === new Date(now).toDateString();
    const at = same ? dashHHMM(dashLogin.prev) : (window.njFmtTs ? njFmtTs(dashLogin.prev) : dashHHMM(dashLogin.prev));
    return { cut: dashLogin.prev, chip: "since " + at, text: "since your last login (" + at + ")" };
  }
  return { cut: now - v * 3600e3, chip: v + " h", text: "in the last " + v + " h" };
}
function useDashSince() { const [, f] = React.useReducer((x) => x + 1, 0); React.useEffect(() => dashSince.sub(f), []); return dashCutoff(dashSince.v); }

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
function njRecentDeactivations(rows, cut) {
  const now = window.njClockNow ? njClockNow() : Date.now();
  return rows.filter(isDeactivated)
    .map((a) => ({ a, at: njDeactivatedAt(a) }))
    .filter((x) => x.at != null && x.at >= cut && x.at <= now)
    .sort((x, y) => y.at - x.at)
    .map((x) => ({ ...x, ago: (now - x.at) / 3600e3 }));
}
// active alarms raised after the cut-off (`since` is hours standing)
function njNewActive(rows, cut) {
  const now = window.njClockNow ? njClockNow() : Date.now();
  return rows.filter((a) => isActiveAlarm(a) && a.since != null && now - a.since * 3600e3 >= cut);
}

function DashSinceSeg() {
  const s = useDashSince();
  const lbl = { login: "Since login", 12: "12 h", 24: "24 h" };
  return (
    <div className="segmented dash-win" role="group" aria-label="What counts as new">
      {DASH_SINCE.map((v) => <button key={v} className={"seg" + (v === dashSince.v ? " active" : "")} aria-pressed={v === dashSince.v}
        title={v === "login" ? "Since your last login · " + dashCutoff("login").chip.replace("since ", "") : "In the last " + v + " hours"} onClick={() => dashSince.set(v)}>{lbl[v]}</button>)}
    </div>
  );
}

// ---- Recently deactivated widget ----
function DashRecentDeact() {
  const hub = useAlarmHub();
  const s = useDashSince();
  const ac = alarmCounts();
  const [, tick] = React.useReducer((x) => x + 1, 0);
  React.useEffect(() => { const id = setInterval(tick, 30000); return () => clearInterval(id); }, []);
  const recent = njRecentDeactivations(hub.rows, s.cut);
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
        <DashSinceSeg />
      </div>
      <div className="dash-al-list">
        {recent.length ? recent.map(({ a, ago }) => (
          <div key={a.id} className="dash-al" title="Open this alarm in the Deactivated list" onClick={() => njGoAlarm(a)}>
            <span className="dash-al-rail" style={{ background: (SEV[a.level] || SEV.ok).dot }} />
            <div className="dash-al-main">
              <div className="dash-al-top">
                <SuppTag supp={a.supp} />
                <AreaLink area={a.area} tag={a.tag} strong />
                <span className="dash-al-time data" title={"Deactivated " + (a.supp === "oos" ? a.oosAt : a.blockedAt)}>{dashAgo(ago)} ago</span>
              </div>
              <button type="button" className="dash-al-txt dash-al-open" onClick={(e) => { e.stopPropagation(); njGoAlarm(a); }}>{a.alarm} <span className="tag">· {a.tag}</span></button>
              <div className="dash-dd-meta">{[who(a), why(a), until(a)].filter(Boolean).join(" · ")}</div>
            </div>
            <Badge level={a.level} />
          </div>
        )) : <NjEmpty size="row" reason="resolved" tone="neutral" icon="bell" title={"No alarms deactivated " + s.text + "."} />}
      </div>
      <div className="tbl-foot" style={{ justifyContent: "space-between" }}>
        <span className="caption">{ac.deactivated} deactivated in total · {ac.blocked} blocked · {ac.oos} out of service</span>
        <button className="linkbtn" onClick={goDeact}>View all deactivated <Icon name="chevron-right" size={14} /></button>
      </div>
    </div>
  );
}

// ---- On-call widget: who an alarm reaches right now ----
// Reads the same groups, paging windows and level-1 recipients as Settings · On-call. A group
// that is paging now is listed first; outside its window it says when it starts. Read-only:
// editing stays in the duty list.
function DashOnCall() {
  if (window.useOncall) window.useOncall();
  const [, tick] = React.useReducer((x) => x + 1, 0);
  React.useEffect(() => { const id = setInterval(tick, 30000); return () => clearInterval(id); }, []);
  const store = window.oncallStore;
  const now = window.oclDutyNow ? oclDutyNow() : Date.now();
  const groups = (store ? store.groups : []).map((g) => ({ g, st: window.ocWinState ? ocWinState(g, now) : { kind: g.enabled ? "live" : "off" } }));
  const rank = { live: 0, idle: 1, none: 2, off: 3 };
  groups.sort((x, y) => rank[x.st.kind] - rank[y.st.kind]);
  const live = groups.filter((x) => x.st.kind === "live").length;
  const names = (g) => ((g.tiers && g.tiers.p1) || []).map((id) => (window.ocMember ? ocMember(id).name : id));
  const openSettings = () => window.njOpenSettings && njOpenSettings("On-call");
  return (
    <div className="card dash-oncall">
      <div className="card-head">
        <div className="card-head-l"><Icon name="phone-call" size={16} color="var(--slate-600)" /><span className="card-title">On-call</span>
          <span className="dash-al-count" title="Groups paging now">{live} paging</span></div>
        <button className="linkbtn" onClick={openSettings} title="On-call settings">Settings <Icon name="chevron-right" size={14} /></button>
      </div>
      <div className="doc-list">
        {groups.length ? groups.map(({ g, st }) => {
          const who = names(g);
          return (
            <div key={g.id} className={"doc-row" + (st.kind === "live" ? " live" : "")}>
              <div className="doc-top">
                <span className="doc-name">{g.name}</span>
                {window.OcWinBadge ? <OcWinBadge st={st} /> : null}
              </div>
              <div className="doc-who">
                <Icon name="user" size={12} color="var(--slate-400)" />
                {who.length ? who.join(", ") : <span className="doc-none">No first-level recipient</span>}
              </div>
              <div className="doc-meta">{window.ocPrio ? ocPrio(g.minPriority).covers : ""}</div>
            </div>
          );
        }) : <NjEmpty size="row" reason="empty" tone="neutral" icon="phone-off" title="No paging groups set up." />}
      </div>
      <div className="tbl-foot" style={{ justifyContent: "space-between" }}>
        <span className="caption">First-level recipients · alarms escalate as set in On-call</span>
        {window.openDutyList && <button className="linkbtn" onClick={() => openDutyList()}>Duty list <Icon name="chevron-right" size={14} /></button>}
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
          <span className="caption">Drag a block by its bar to reorder it, or use the arrows. Cards inside a block move the same way, by their own grip or arrows. Pick the blocks you want below. Saved for {njSessionUser()}.</span>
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
            <button key={w.id} type="button" className={"oc-area" + (on ? " sel" : "") + (w.locked ? " dash-chip-locked" : "")} aria-pressed={on}
              aria-disabled={w.locked || undefined} aria-describedby={w.locked ? "dash-lock-note" : undefined}
              title={w.locked ? w.name + " · " + DASH_LOCK_WHY : (on ? "Hide " : "Show ") + w.name}
              onClick={() => { if (!w.locked) L.toggle(w.id); }}>
              <Icon name={on ? "check" : w.icon} size={14} /> {w.name}{w.locked && <Icon name="lock" size={12} />}
            </button>
          );
        })}
      </div>
      {/* the reason is visible text, not only a tooltip on a control that cannot be focused */}
      <p className="dash-lock-note caption" id="dash-lock-note"><Icon name="lock" size={12} /> Active alarms and Recently deactivated are always shown: together they are the start-of-shift check. You can still move and resize them.</p>
    </div>
  );
}

// ---- width: three small squares, each a picture of the share of the row it takes ----
function DashSizePick({ value, onChange, name }) {
  const keys = (e) => {
    const i = DASH_SIZES.indexOf(value), d = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    if (!d) return; e.preventDefault(); e.stopPropagation();
    onChange(DASH_SIZES[(i + d + DASH_SIZES.length) % DASH_SIZES.length]);
    const g = e.currentTarget.parentNode; setTimeout(() => { const b = g.querySelector('[aria-checked="true"]'); b && b.focus(); }, 0);
  };
  return (
    <span className="dw-sizes" role="radiogroup" aria-label={name + " width"} draggable={false} onDragStart={(e) => e.preventDefault()}>
      {DASH_SIZES.map((s) => (
        <button key={s} type="button" role="radio" aria-checked={value === s} tabIndex={value === s ? 0 : -1}
          className={"dw-sz dw-sz-" + s + (value === s ? " on" : "")} title={DASH_SIZE_LBL[s]} aria-label={DASH_SIZE_LBL[s]}
          onClick={() => onChange(s)} onKeyDown={keys}><i /></button>
      ))}
    </span>
  );
}

// ---- cards inside a block ----
// A block registered with `cards` gets `{ cards: { cardId: element }, wrap: (elements) => element }`
// from start.jsx: the cards by id, and the block's frame that lays them out. Outside edit mode the
// cards simply render in the saved order. In edit mode each card gets the same controls as a block,
// one size smaller: a grip (drag, or focus + arrow keys) and earlier / later arrows for touch.
// Only the card's content is inert, so its controls stay reachable.
function DashCards({ block, spec, edit }) {
  const L = useDashLayout();
  const [drag, setDrag] = React.useState(null);           // card id being dragged
  const [over, setOver] = React.useState(null);           // { c, after, horiz }
  const ids = L.cardOrder(block).filter((c) => spec.cards[c]);
  if (!edit) return spec.wrap(ids.map((c) => <React.Fragment key={c}>{spec.cards[c]}</React.Fragment>));
  const w = DASH_BY_ID[block];
  const name = (c) => (w.cards.find((x) => x.id === c) || { name: c }).name;
  const focusGrip = (c) => setTimeout(() => { const g = document.querySelector('.dw-cgrip[data-grip="' + block + ":" + c + '"]'); g && g.focus(); }, 0);
  const move = (c, d) => { L.stepCard(block, c, d); focusGrip(c); };
  const end = () => { setDrag(null); setOver(null); };
  // the card drag stops at the block: it must never start, or land as, a block move
  const onOver = (e, c) => {
    if (!drag) return;                                     // a block is being dragged: let it through
    e.preventDefault(); e.stopPropagation(); e.dataTransfer.dropEffect = "move";
    if (drag === c) { if (over) setOver(null); return; }
    const r = e.currentTarget.getBoundingClientRect();
    // cards sit side by side unless the row has collapsed to one column
    const horiz = getComputedStyle(e.currentTarget.parentNode).gridTemplateColumns.split(" ").length > 1;
    const after = horiz ? e.clientX > r.left + r.width / 2 : e.clientY > r.top + r.height / 2;
    if (!over || over.c !== c || over.after !== after || over.horiz !== horiz) setOver({ c, after, horiz });
  };
  return spec.wrap(ids.map((c, i) => (
    <div key={c} className={"dw-card" + (drag === c ? " dw-dragging" : "") + (over && over.c === c ? " dw-cdrop-" + (over.horiz ? "h" : "v") + (over.after ? "-a" : "-b") : "")}
      draggable
      onDragStart={(e) => { e.stopPropagation(); setDrag(c); e.dataTransfer.effectAllowed = "move"; try { e.dataTransfer.setData("text/plain", block + ":" + c); } catch (err) {} }}
      onDragOver={(e) => onOver(e, c)}
      onDrop={(e) => { if (!drag) return; e.preventDefault(); e.stopPropagation(); if (over) L.placeCard(block, drag, over.c, over.after); end(); }}
      onDragEnd={(e) => { e.stopPropagation(); end(); }}>
      <div className="dw-cbar">
        <button type="button" className="dw-ic dw-grip dw-cgrip" data-grip={block + ":" + c} title="Drag to move this card, or focus and use the arrow keys"
          aria-label={"Move card " + name(c) + ", position " + (i + 1) + " of " + ids.length + " in " + w.name + ". Arrow keys move it earlier or later"}
          onKeyDown={(e) => {
            const d = e.key === "ArrowUp" || e.key === "ArrowLeft" ? -1 : e.key === "ArrowDown" || e.key === "ArrowRight" ? 1 : 0;
            if (!d) return; e.preventDefault(); e.stopPropagation(); move(c, d);
          }}><Icon name="grip-vertical" size={14} /></button>
        <span className="dw-cname">{name(c)}</span>
        <button type="button" className="dw-ic" disabled={i === 0} onClick={() => move(c, -1)} title="Move card earlier" aria-label={"Move card " + name(c) + " earlier"}><Icon name="arrow-left" size={14} /></button>
        <button type="button" className="dw-ic" disabled={i === ids.length - 1} onClick={() => move(c, 1)} title="Move card later" aria-label={"Move card " + name(c) + " later"}><Icon name="arrow-right" size={14} /></button>
      </div>
      <div className="dw-cbody" inert="">{spec.cards[c]}</div>
    </div>
  )));
}

// ---- the grid ----
// `content` maps widget id → element (or null when its screen module is absent), or for a block
// registered with `cards`, a { cards, wrap } spec (see DashCards).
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
    const horiz = L.sizeOf(id) !== "full" && !single();
    const after = horiz ? e.clientX > r.left + r.width / 2 : e.clientY > r.top + r.height / 2;
    if (!over || over.id !== id || over.after !== after) setOver({ id, after, horiz });
  };
  const end = () => { setDrag(null); setOver(null); };
  return (
    <div className={"dash-grid" + (edit ? " editing" : "")}>
      {ids.map((id, i) => {
        const w = DASH_BY_ID[id], size = L.sizeOf(id);
        const spec = content[id], cards = !!(w.cards && spec && spec.cards && spec.wrap);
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
                {/* the grip is also the keyboard handle: arrow keys move the block earlier / later */}
                <button type="button" className="dw-ic dw-grip" data-grip={id} title="Drag to move, or focus and use the arrow keys"
                  aria-label={"Move " + w.name + ", position " + (i + 1) + " of " + ids.length + ". Arrow keys move it earlier or later"}
                  onKeyDown={(e) => {
                    const d = e.key === "ArrowUp" || e.key === "ArrowLeft" ? -1 : e.key === "ArrowDown" || e.key === "ArrowRight" ? 1 : 0;
                    if (!d) return; e.preventDefault();
                    if ((d < 0 && i === 0) || (d > 0 && i === ids.length - 1)) return;
                    L.step(id, d);
                    setTimeout(() => { const g = document.querySelector('.dw-grip[data-grip="' + id + '"]'); g && g.focus(); }, 0);
                  }}><Icon name="grip-vertical" size={16} /></button>
                <Icon name={w.icon} size={14} color="var(--slate-500)" />
                <span className="dw-name">{w.name}</span>
                <DashSizePick value={size} onChange={(v) => L.resize(id, v)} name={w.name} />
                {/* blocks flow left to right, then down: a block narrower than the row moves sideways first, so
                    its arrows point left / right; a full-width block moves up / down */}
                <button className="dw-ic" disabled={i === 0} onClick={() => L.step(id, -1)} title="Move earlier" aria-label={"Move " + w.name + " earlier"}><Icon name={size === "full" ? "arrow-up" : "arrow-left"} size={15} /></button>
                <button className="dw-ic" disabled={i === ids.length - 1} onClick={() => L.step(id, 1)} title="Move later" aria-label={"Move " + w.name + " later"}><Icon name={size === "full" ? "arrow-down" : "arrow-right"} size={15} /></button>
                {w.locked
                  ? <span className="dw-ic dw-lock" title={DASH_LOCK_WHY} role="img" aria-label={DASH_LOCK_WHY}><Icon name="lock" size={14} /></span>
                  : <button className="dw-ic" onClick={() => L.toggle(id)} title={"Hide " + w.name} aria-label={"Hide " + w.name}><Icon name="eye-off" size={15} /></button>}
              </div>
            )}
            {cards
              ? <div className="dw-body dw-body-cards"><DashCards block={id} spec={spec} edit={edit} /></div>
              : <div className="dw-body" {...(edit ? { inert: "" } : {})}>{spec}</div>}
          </section>
        );
      })}
    </div>
  );
}

Object.assign(window, { DASH_WIDGETS, dashStore, useDashLayout, dashSince, useDashSince, dashCutoff, dashLogin, njParseDmy, njDeactivatedAt, njRecentDeactivations, njNewActive, DashRecentDeact, DashOnCall, DashEditBar, DashGrid, DashSinceSeg });
