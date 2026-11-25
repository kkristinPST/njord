// report-builder.jsx — customer-built reports (Reports · New report).
// A custom report is the same shape as a catalog report: NAME + LEVEL + COLUMNS, so it lands in
// the same catalog, tabs, viewer and export. Columns come from four sources:
//   fig    — a report figure (the shared COL list every built-in report is made of)
//   tag    — any trend tag, aggregated per day (avg / min / max / sum / last of the hourly samples)
//   manual — a manual data-entry reading, aggregated per day; a day without a reading is "—"
//   calc   — an expression over the columns above it, by letter (B / A * 100)
// Visibility: Private (owner only) or Shared (everyone). Creating and editing needs the
// Reports · Create & Edit Custom Reports permission (Supervisor by default). Only the owner
// edits or deletes; anyone with the permission can duplicate a shared report.
// Every save writes a change-history entry (who, when, what changed).
const RBD_LS = "nj_rep_custom_v1";
const RBD_CAT = "Custom reports";
const RBD_AGGS = [{ k: "avg", l: "Average" }, { k: "min", l: "Minimum" }, { k: "max", l: "Maximum" }, { k: "sum", l: "Sum" }, { k: "last", l: "Last" }];
const RBD_SUMS = ["Sum", "Average", "Minimum", "Maximum"];
const RBD_LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

// the signed-in operator, as the sidebar user block shows it (no session model yet)
const RBD_ME = "E. Sørensen";
function rbdMe() { return window.NJ_SESSION_USER || RBD_ME; }
function rbdCanCreate() { return window.njCan ? window.njCan("Reports", "Create & Edit Custom Reports") : true; }
function rbdNowLabel() { const d = new Date(window.njNow ? njNow() : Date.now()); const p = (n) => String(n).padStart(2, "0"); return p(d.getDate()) + "/" + p(d.getMonth() + 1) + "/" + d.getFullYear() + " " + p(d.getHours()) + ":" + p(d.getMinutes()); }
function rbdHash(s) { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 100003; return h; }
const rbdCol = (k) => (window.REP_COL || {})[k];
const rbdTag = (t) => (window.TREND_BY_TAG || {})[t];
function rbdManual(id) { const st = window.deStore; if (!st) return null; st.load && st.load(); return (st.tags || []).find((t) => t.id === id) || null; }
function rbdManualAll() { const st = window.deStore; if (!st) return []; st.load && st.load(); return (st.tags || []).filter((t) => window.deIsNumeric ? deIsNumeric(t) : true); }

// ---- seeds: one of mine (private), one shared by a colleague ----
const RBD_SEED = [
  { id: "cr1", name: "Oxygen & Feed Daily", sub: "Tank O₂ and feed with feed per tonne biomass", level: "tank", shared: false, owner: null,
    summary: ["Average", "Minimum", "Maximum"],
    cols: [{ id: "a", src: "tag", key: "DPT1-FT0-OT1", agg: "min" }, { id: "b", src: "fig", key: "feeding" }, { id: "c", src: "fig", key: "biomass" }, { id: "d", src: "calc", label: "Feed per tonne (kg/t)", expr: "B / C * 1000" }],
    history: [{ at: "02/03/2026 09:14", by: null, what: "Created" }] },
  { id: "cr2", name: "Biofilter Weekly Check", sub: "Nitrogen, temperature and blower load", level: "dept", shared: true, owner: "M. Ødegård",
    summary: ["Average", "Maximum"],
    cols: [{ id: "a", src: "fig", key: "nh4" }, { id: "b", src: "fig", key: "no2" }, { id: "c", src: "tag", key: "DPT1-FT0-TT1", agg: "avg" }, { id: "d", src: "tag", key: "DPT1-AEB0-BL1", agg: "max" }],
    history: [{ at: "18/02/2026 13:40", by: "M. Ødegård", what: "Created" }, { at: "24/02/2026 08:02", by: "M. Ødegård", what: "Shared with everyone" }] },
];

const repCustom = {
  list: null, subs: new Set(),
  load() {
    if (this.list) return;
    let v = null; try { v = JSON.parse(localStorage.getItem(RBD_LS)); } catch (e) {}
    this.list = Array.isArray(v) ? v : (window.NJ_EMPTY_SITE ? [] : RBD_SEED.map((r) => ({ ...r, owner: r.owner || rbdMe(), history: r.history.map((h) => ({ ...h, by: h.by || rbdMe() })) })));
    // an earlier build stamped seed cr1 with USERS[0]; it belongs to the session user
    this.list = this.list.map((r) => (r.id === "cr1" && r.owner === "L. Martin" ? { ...r, owner: rbdMe(), history: (r.history || []).map((h) => (h.by === "L. Martin" ? { ...h, by: rbdMe() } : h)) } : r));
  },
  sub(f) { this.subs.add(f); return () => this.subs.delete(f); },
  persist() { try { localStorage.setItem(RBD_LS, JSON.stringify(this.list)); } catch (e) {} this.register(); this.subs.forEach((f) => f()); },
  visible() { this.load(); const me = rbdMe(); return this.list.filter((r) => r.owner === me || r.shared); },
  mine(r) { return r && r.owner === rbdMe(); },
  byName(n) { this.load(); return this.list.find((r) => r.name === n) || null; },
  nameTaken(name, id) { const n = name.trim().toLowerCase(); return (window.REP_CATALOG || []).some((r) => !r.custom && r.name.toLowerCase() === n) || (this.load(), this.list.some((r) => r.id !== id && r.name.toLowerCase() === n)); },
  save(def) {
    this.load();
    const old = this.list.find((r) => r.id === def.id);
    const what = rbdDiff(old, def);
    const entry = { at: rbdNowLabel(), by: rbdMe(), what };
    const next = { ...def, owner: old ? old.owner : rbdMe(), history: [...((old && old.history) || def.history || []), entry] };
    this.list = old ? this.list.map((r) => (r.id === def.id ? next : r)) : [...this.list, next];
    if (old && old.name !== next.name && window.repPins) {
      const rp = window.repPins; rp.pins = rp.pins.map((n) => (n === old.name ? next.name : n)); rp.recent = rp.recent.map((n) => (n === old.name ? next.name : n)); rp.save();
    }
    this.persist(); return next;
  },
  remove(id) {
    this.load(); const at = this.list.findIndex((x) => x.id === id); const r = this.list[at]; this.list = this.list.filter((x) => x.id !== id);
    let pinned = false, recentAt = -1;
    if (r && window.repPins) { const rp = window.repPins; pinned = rp.pins.includes(r.name); recentAt = rp.recent.indexOf(r.name); rp.pins = rp.pins.filter((n) => n !== r.name); rp.recent = rp.recent.filter((n) => n !== r.name); rp.save(); }
    this.persist();
    return r ? { r, at, pinned, recentAt } : null;
  },
  // undo of remove: back in the same place, pins and recents as they were
  restore(snap) {
    if (!snap) return; this.load(); if (this.list.some((x) => x.id === snap.r.id)) return;
    this.list.splice(Math.min(snap.at, this.list.length), 0, snap.r);
    const rp = window.repPins;
    if (rp) { if (snap.pinned && !rp.pins.includes(snap.r.name)) rp.pins.push(snap.r.name); if (snap.recentAt >= 0) rp.recent.splice(snap.recentAt, 0, snap.r.name); rp.save(); }
    this.persist();
  },
  // keep the shared catalog in step: custom entries replace themselves in REP_CATALOG / REPORTS
  register() {
    const cat = window.REP_CATALOG, reps = window.REPORTS, cats = window.REP_CATS; if (!cat) return;
    for (let i = cat.length - 1; i >= 0; i--) if (cat[i].custom) { delete reps[cat[i].name]; cat.splice(i, 1); }
    const vis = this.visible();
    vis.forEach((r) => { const c = rbdCompile(r); cat.push(c); reps[c.name] = c; });
    const at = cats.indexOf(RBD_CAT);
    if (vis.length && at < 0) cats.push(RBD_CAT); else if (!vis.length && at >= 0) cats.splice(at, 1);
  },
};
function useRepCustom() { const [, f] = React.useReducer((x) => x + 1, 0); React.useEffect(() => repCustom.sub(f), []); return repCustom; }

function rbdDiff(old, d) {
  if (!old) return d.from ? "Created from " + d.from : "Created";
  const out = [];
  if (old.name !== d.name) out.push("Renamed from " + old.name);
  if ((old.sub || "") !== (d.sub || "")) out.push("Description changed");
  if (old.level !== d.level) out.push("Level " + REP_LEVELS[old.level].lbl + " → " + REP_LEVELS[d.level].lbl);
  if (!!old.shared !== !!d.shared) out.push(d.shared ? "Shared with everyone" : "Made private");
  const lbl = (c, all) => rbdColLabel(c, all);
  const oIds = old.cols.map((c) => c.id), nIds = d.cols.map((c) => c.id);
  const add = d.cols.filter((c) => !oIds.includes(c.id)), del = old.cols.filter((c) => !nIds.includes(c.id));
  if (add.length) out.push("Added " + add.map((c) => lbl(c, d.cols)).join(", "));
  if (del.length) out.push("Removed " + del.map((c) => lbl(c, old.cols)).join(", "));
  const chg = d.cols.filter((c) => { const o = old.cols.find((x) => x.id === c.id); return o && (o.agg !== c.agg || o.expr !== c.expr || o.label !== c.label); });
  if (chg.length) out.push("Changed " + chg.map((c) => lbl(c, d.cols)).join(", "));
  if ((old.summary || []).join() !== (d.summary || []).join()) out.push("Summary rows: " + ((d.summary || []).join(", ") || "none"));
  return out.join(" · ") || "Saved, no changes";
}

// ---- column meta ----
function rbdAggL(k) { const a = RBD_AGGS.find((x) => x.k === k); return a ? a.l.toLowerCase() : "average"; }
function rbdColMeta(c) {
  if (c.src === "fig") { const f = rbdCol(c.key); return { name: f ? f.h : c.key, srcL: "Report figure", dec: null }; }
  if (c.src === "tag") { const t = rbdTag(c.key); return { name: t ? t.name : c.key, unit: t ? t.unit : "", srcL: "Trend tag · " + c.key, dec: t && t.amp < 1 ? 2 : 1 }; }
  if (c.src === "manual") { const t = rbdManual(c.key); return { name: t ? t.name : "Manual reading", unit: t ? t.unit : "", srcL: "Manual reading" + (t && t.path ? " · " + t.path.split(" / ").pop() : ""), dec: t && t.decimals != null ? t.decimals : 1 }; }
  return { name: c.label || "Calculated", srcL: "Calculated" + (c.expr ? " · " + c.expr : ""), dec: 2 };
}
function rbdColLabel(c) {
  const m = rbdColMeta(c);
  if (c.src === "tag" || c.src === "manual") return m.name + " · " + rbdAggL(c.agg) + (m.unit ? " (" + m.unit + ")" : "");
  return m.name;
}

// ---- calculated columns: + − × ÷ and brackets over the letters of earlier columns ----
function rbdCompile1(src, allowed) {
  const s = String(src || ""); let i = 0; let refs = 0;
  const ws = () => { while (i < s.length && /\s/.test(s[i])) i++; };
  const err = (m) => { throw new Error(m); };
  const bin = (a, b, op) => (r) => { const x = a(r), y = b(r); if (x == null || y == null) return null; return op === "+" ? x + y : op === "-" ? x - y : op === "*" ? x * y : (y === 0 ? null : x / y); };
  function expr() { let v = term(); for (;;) { ws(); const c = s[i]; if (c === "+" || c === "-") { i++; v = bin(v, term(), c); } else return v; } }
  function term() { let v = unary(); for (;;) { ws(); const c = s[i]; if (c === "*" || c === "/") { i++; v = bin(v, unary(), c); } else return v; } }
  function unary() { ws(); if (s[i] === "-") { i++; const r = unary(); return (x) => { const v = r(x); return v == null ? null : -v; }; } return atom(); }
  function atom() {
    ws(); if (i >= s.length) err("The expression is incomplete.");
    if (s[i] === "(") { i++; const v = expr(); ws(); if (s[i] !== ")") err("Missing a closing bracket."); i++; return v; }
    let m = /^\d+(\.\d+)?/.exec(s.slice(i)); if (m) { i += m[0].length; const n = parseFloat(m[0]); return () => n; }
    m = /^[A-Za-z]\b/.exec(s.slice(i));
    if (!m) err("“" + s[i] + "” can't be used here. Use column letters, numbers and + − * / ( ).");
    const L = m[0].toUpperCase(); i += 1;
    const col = allowed[L]; if (!col) err("Column " + L + " isn't above this one.");
    refs++; return (r) => { const v = r[col]; return v == null || !isFinite(v) ? null : v; };
  }
  const fn = expr(); ws(); if (i < s.length) err("Unexpected “" + s.slice(i, i + 8) + "”.");
  if (!refs) err("Reference at least one column by its letter.");
  return fn;
}
function rbdCalcErr(cols, idx) {
  const allowed = {}; cols.slice(0, idx).forEach((c, j) => { allowed[RBD_LETTERS[j]] = "c_" + c.id; });
  try { rbdCompile1(cols[idx].expr, allowed); return null; } catch (e) { return e.message; }
}

// ---- data: the same scoped daily series, extended with this report's own columns ----
function rbdRowsFor(def, b, d, tank) {
  const base = window.repSeriesFor(b, d, tank);
  const scopeKey = b + "|" + d + "|" + tank;
  const allowed = {}; const fns = {};
  def.cols.forEach((c, j) => {
    if (c.src === "calc") { try { fns[c.id] = rbdCompile1(c.expr, { ...allowed }); } catch (e) { fns[c.id] = null; } }
    allowed[RBD_LETTERS[j]] = "c_" + c.id;
  });
  const aggOf = (vals, agg) => {
    if (!vals.length) return null;
    if (agg === "min") return Math.min(...vals); if (agg === "max") return Math.max(...vals);
    if (agg === "sum") return vals.reduce((a, v) => a + v, 0); if (agg === "last") return vals[vals.length - 1];
    return vals.reduce((a, v) => a + v, 0) / vals.length;
  };
  return base.map((row, i) => {
    const out = { ...row };
    def.cols.forEach((c) => {
      let v = null;
      if (c.src === "fig") v = row[c.key];
      else if (c.src === "tag") {
        const t = rbdTag(c.key);
        if (t) { const s = rbdHash(c.key + scopeKey) / 997; const hrs = [];
          for (let h = 0; h < 24; h++) { const x = i * 24 + h; hrs.push(t.base + t.amp * (0.6 * Math.sin(x / 9 + s) + 0.3 * Math.sin(x / 2.3 + s * 2))); }
          v = aggOf(hrs, c.agg); }
      } else if (c.src === "manual") {
        const t = rbdManual(c.key); const day = row.t.replace(/\//g, ".");
        if (t) v = aggOf((t.history || []).filter((h) => String(h.ts).slice(0, 10) === day).map((h) => parseFloat(h.value)).filter((n) => isFinite(n)), c.agg);
      } else if (fns[c.id]) v = fns[c.id](out);
      out["c_" + c.id] = v == null || !isFinite(v) ? null : v;
    });
    return out;
  });
}
function rbdCompile(r) {
  return {
    custom: true, id: r.id, cat: RBD_CAT, name: r.name, level: r.level, sub: r.sub || "", owner: r.owner, shared: !!r.shared,
    summary: r.summary || RBD_SUMS, tags: "custom " + (r.owner || "").toLowerCase(),
    cols: r.cols.map((c, j) => {
      const m = rbdColMeta(c), fig = c.src === "fig" ? rbdCol(c.key) : null;
      return { h: rbdColLabel(c), k: "c_" + c.id, letter: RBD_LETTERS[j], f: (v) => (v == null || !isFinite(v) ? "—" : fig ? fig.f(v) : v.toFixed(m.dec)) };
    }),
    rowsFor: (b, d, tank) => rbdRowsFor(r, b, d, tank),
  };
}

// re-read pins now that custom names exist (reports.jsx filtered them against the built-ins only)
repCustom.load(); repCustom.register();
(function () { const rp = window.repPins; if (!rp) return; const rd = (k) => { try { const v = JSON.parse(localStorage.getItem(k)); return Array.isArray(v) ? v : null; } catch (e) { return null; } };
  const p = rd("nj_rep_pins_v1"), rc = rd("nj_rep_recent_v1"); if (p) rp.pins = p.filter((n) => REPORTS[n]); if (rc) rp.recent = rc.filter((n) => REPORTS[n]); })();

// ---- New report dialog: name + where to start (blank, or any report you can see) ----
function RbdNewDialog({ current, onStart }) {
  const [name, setName] = React.useState("");
  const [from, setFrom] = React.useState("");               // "" = blank report
  const [level, setLevel] = React.useState("tank");
  const me = rbdMe();
  const visible = (r) => { if (!r.custom) return true; const c = repCustom.byName(r.name); return !c || c.shared || c.owner === me; };
  const cats = [];
  REP_CATALOG.filter(visible).forEach((r) => { let g = cats.find((x) => x.cat === r.cat); if (!g) cats.push(g = { cat: r.cat, list: [] }); g.list.push(r); });
  const src = from ? REPORTS[from] : null;
  const taken = name.trim() && repCustom.nameTaken(name, null);
  const ok = name.trim() && !taken;
  const go = () => {
    if (!ok) return;
    const draft = src ? rbdDraftFrom(src, name.trim()) : { id: "cr" + Date.now(), name: name.trim(), sub: "", level, shared: false, summary: RBD_SUMS.slice(), cols: [] };
    closeDialog(); onStart(draft);
  };
  return (
    <Dialog width={480}>
      <DlgHeader icon="file-plus" name="New report" onClose={closeDialog} />
      <div className="dlg-body rbd-new">
        <label className="de-field"><span className="de-field-l">Name</span>
          <input className="de-input" autoFocus value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") go(); }} placeholder="e.g. Oxygen & Feed Daily" />
          {taken && <span className="rbd-err"><Icon name="alert-triangle" size={14} /> A report with this name already exists.</span>}</label>
        <label className="de-field"><span className="de-field-l">Start from</span>
          <select className="nj-select" value={from} onChange={(e) => setFrom(e.target.value)}>
            <option value="">Blank report</option>
            {cats.map((g) => <optgroup key={g.cat} label={g.cat}>{g.list.map((r) => <option key={r.name} value={r.name}>{r.name}</option>)}</optgroup>)}
          </select>
          {src && <span className="rbd-hint">Copies its {src.cols ? src.cols.length + " columns" : "columns"} and level ({REP_LEVELS[src.level].lbl.toLowerCase()}). The original is not changed.</span>}</label>
        {!src && <div className="de-field"><span className="de-field-l">Level</span>
          <div className="segmented rbd-seg">{["tank", "dept", "facility"].map((k) => <button key={k} className={"seg" + (level === k ? " active" : "")} onClick={() => setLevel(k)}>{REP_LEVELS[k].lbl}</button>)}</div>
          <span className="rbd-hint">A tank report is read for one tank, a department report combines its tanks, a facility report is not scoped.</span></div>}
      </div>
      <div className="dlg-foot">
        <button className="btn btn-secondary" onClick={closeDialog}>Cancel</button>
        <button className="btn btn-primary" disabled={!ok} onClick={go}>Continue</button>
      </div>
    </Dialog>
  );
}
// a built-in report's columns become figure columns; a custom one is copied as it is
function rbdDraftFrom(def, name) {
  const id = "cr" + Date.now();
  if (def.custom) { const src = repCustom.byName(def.name); return { ...src, id, name, shared: false, from: def.name, history: [] }; }
  const keys = Object.keys(window.REP_COL || {});
  return { id, name, sub: def.sub, level: def.level, shared: false, summary: RBD_SUMS.slice(), from: def.name,
    cols: def.cols.map((c, j) => ({ id: "k" + j, src: "fig", key: keys.find((k) => REP_COL[k] === c) || c.k })) };
}

// ---- Add column dialog: click a row to add it, click an "In report" row to take it out ----
function RbdAddDialog({ getCols, onAdd, onRemove }) {
  const [tab, setTab] = React.useState("fig");
  const [q, setQ] = React.useState("");
  const [cols, setCols] = React.useState(() => getCols());   // local mirror; the dialog is rendered once
  const [net, setNet] = React.useState(0);
  const [cl, setCl] = React.useState({ label: "", expr: "" });
  const [cErr, setCErr] = React.useState(null);
  const term = q.trim().toLowerCase();
  const items = tab === "fig" ? Object.keys(window.REP_COL || {}).map((k) => ({ key: k, name: REP_COL[k].h, sub: "Daily figure" }))
    : tab === "tag" ? (window.TREND_CATALOG || []).map((t) => ({ key: t.tag, name: t.name, sub: t.tag + " · " + t.group, unit: t.unit }))
    : tab === "manual" ? rbdManualAll().map((t) => ({ key: t.id, name: t.name, sub: (t.path || "").split(" / ").pop() + (t.history && t.history[0] ? " · last reading " + String(t.history[0].ts).slice(0, 10) : " · no readings yet"), unit: t.unit }))
    : [];
  const shown = items.filter((x) => !term || (x.name + " " + x.sub).toLowerCase().includes(term));
  const isIn = (k) => cols.some((c) => c.src === tab && c.key === k);
  const toggle = (x) => {
    if (isIn(x.key)) { onRemove(tab, x.key); setCols((cs) => cs.filter((c) => !(c.src === tab && c.key === x.key))); setNet((n) => n - 1); }
    else { const c = { id: "c" + Date.now().toString(36) + Math.floor(Math.random() * 1e4), src: tab, key: x.key, agg: "avg" }; onAdd(c); setCols((cs) => [...cs, c]); setNet((n) => n + 1); }
  };
  const calcCheck = (v) => {
    if (!v.expr.trim()) return "Write a formula";
    const next = [...cols, { id: "new", src: "calc", label: v.label, expr: v.expr }];
    return rbdCalcErr(next, cols.length);
  };
  const addCalc = () => {
    const err = calcCheck(cl) || (!cl.label.trim() ? "Give the column a name" : null);
    setCErr(err); if (err) return;
    const c = { id: "c" + Date.now().toString(36), src: "calc", label: cl.label.trim(), expr: cl.expr.trim() };
    onAdd(c); setCols((cs) => [...cs, c]); setNet((n) => n + 1); setCl({ label: "", expr: "" }); setCErr(null);
  };
  const ins = (L) => setCl((v) => ({ ...v, expr: (v.expr && !/[\s(+\-*/]$/.test(v.expr) ? v.expr + " " : v.expr) + L }));
  const TABS = [["fig", "Report figures"], ["tag", "Trend tags"], ["manual", "Manual readings"], ["calc", "Calculated"]];
  return (
    <Dialog width={620}>
      <DlgHeader icon="columns-3" name="Add columns" onClose={closeDialog} />
      <div className="tsp-bar">
        <div className="segmented">{TABS.map(([k, l]) => <button key={k} className={"seg" + (tab === k ? " active" : "")} onClick={() => setTab(k)}>{l}</button>)}</div>
      </div>
      {tab === "calc" ? (
        <div className="dlg-body rbd-calc">
          <label className="de-field"><span className="de-field-l">Column name</span>
            <input className="de-input" autoFocus value={cl.label} onChange={(e) => setCl({ ...cl, label: e.target.value })} placeholder="e.g. Feed per tonne (kg/t)" /></label>
          <label className="de-field"><span className="de-field-l">Formula</span>
            <input className={"de-input data" + (cErr && cl.expr ? " rbd-bad" : "")} value={cl.expr} onChange={(e) => { setCl({ ...cl, expr: e.target.value }); if (cErr) setCErr(null); }}
              onBlur={() => { if (cl.expr.trim()) setCErr(calcCheck(cl)); }} onKeyDown={(e) => { if (e.key === "Enter") addCalc(); }} placeholder="e.g. B / C * 1000" />
            {cErr && <span className="rbd-err"><Icon name="alert-triangle" size={14} /> {cErr}</span>}</label>
          {cols.length > 0 ? (
            <div className="de-field"><span className="de-field-l">Columns you can use</span>
              <div className="rbd-refs">{cols.map((c, i) => <button key={c.id} type="button" className="rbd-ref" onClick={() => ins(RBD_LETTERS[i])} title={"Insert " + RBD_LETTERS[i]}><span className="rbd-letter data">{RBD_LETTERS[i]}</span>{rbdColMeta(c).name}</button>)}</div></div>
          ) : <p className="rbd-hint">Add report figures, trend tags or manual readings first: a formula works from the columns above it.</p>}
          <p className="rbd-hint">Use column letters, numbers, + − * / and brackets. A day where an input has no value shows —.</p>
          <button className="btn btn-secondary rbd-calc-add" disabled={!cl.label.trim() || !cl.expr.trim()} onClick={addCalc}><Icon name="plus" size={16} /> Add calculated column</button>
        </div>
      ) : (
        <React.Fragment>
          <div className="rbd-addsearch"><div className="field"><Icon name="search" size={16} color="var(--slate-400)" /><input autoFocus placeholder={tab === "tag" ? "Search tag or name…" : "Search…"} value={q} onChange={(e) => setQ(e.target.value)} /></div></div>
          <div className="rbd-addlist">
            {tab === "manual" && <p className="rbd-hint rbd-addnote">Manual readings are taken by hand. A day without a reading shows —, never an estimate.</p>}
            {shown.length === 0 && <NjEmpty size="compact" icon="search-x" title="Nothing matches this search" body="Try another name or tag." />}
            {shown.map((x) => (
              <button key={x.key} className={"rbd-additem" + (isIn(x.key) ? " in" : "")} onClick={() => toggle(x)} title={isIn(x.key) ? "Remove from report" : "Add to report"}>
                <span className="rbd-additem-t"><span className="rbd-additem-n">{x.name}{x.unit ? <span className="u"> {x.unit}</span> : null}</span><span className="rbd-additem-s">{x.sub}</span></span>
                {isIn(x.key) ? <span className="rbd-rm"><span className="rbd-rm-l">Remove</span><Icon name="x" size={16} /></span> : <Icon name="plus" size={16} color="var(--slate-400)" />}
              </button>
            ))}
          </div>
        </React.Fragment>
      )}
      <div className="dlg-foot dlg-foot-split">
        <span className="dlg-foot-meta">{cols.length + " column" + (cols.length === 1 ? "" : "s") + " in report" + (net > 0 ? " · " + net + " added" : net < 0 ? " · " + -net + " removed" : "")}</span>
        <div className="dlg-foot-btns"><button className="btn btn-secondary" onClick={closeDialog}>Close</button></div>
      </div>
    </Dialog>
  );
}

// ---- change history ----
function RbdHistoryDialog({ name }) {
  const r = repCustom.byName(name);
  const h = r ? [...(r.history || [])].reverse() : [];
  return (
    <Dialog width={560}>
      <DlgHeader icon="history" name={"Change history · " + name} onClose={closeDialog} />
      <div className="dlg-body rbd-hist">
        <p className="rbd-hint">Owner {r ? r.owner : "—"} · {r && r.shared ? "Shared with everyone" : "Private"}</p>
        {h.length === 0 ? <NjEmpty size="compact" icon="history" title="No changes recorded" /> : (
          <ol className="rbd-hist-list">{h.map((e, i) => (
            <li key={i}><span className="rbd-hist-at data">{e.at}</span><span className="rbd-hist-what">{e.what}</span><span className="rbd-hist-by">{e.by}</span></li>
          ))}</ol>
        )}
      </div>
      <div className="dlg-foot"><button className="btn btn-secondary" onClick={closeDialog}>Close</button></div>
    </Dialog>
  );
}
function openRbdHistory(name) { openDialog(<RbdHistoryDialog name={name} />); }
function rbdConfirmDelete(name, after, onUndo) {
  const r = repCustom.byName(name); if (!r) return;
  openDialog(<ConfirmDialog tone="danger" title={"Delete " + name + "?"} message={r.shared ? "It is shared: it disappears from everyone's catalog and tabs." : "It disappears from your catalog and tabs."} confirmLabel="Delete report"
    onConfirm={() => { const snap = repCustom.remove(r.id); njToast("Report deleted · " + name, "Undo", () => { repCustom.restore(snap); njToast("Report restored · " + name); onUndo && onUndo(name); }); after && after(); }} />);
}

// ---- the full-page editor: settings + columns on the left, live preview on the right ----
// a blank draft: New report opens the editor directly (no in-between dialog); Start from lives in it
function rbdBlank() { return { id: "cr" + Date.now(), name: "", sub: "", level: "tank", shared: false, summary: RBD_SUMS.slice(), cols: [] }; }
function ReportBuilderPage({ initial, onCancel, onSaved }) {
  const [d, setD] = React.useState(() => JSON.parse(JSON.stringify(initial)));
  const [from, setFrom] = React.useState(initial.from || "");
  const me = rbdMe();
  const visible = (r) => { if (!r.custom) return true; const c = repCustom.byName(r.name); return !c || c.shared || c.owner === me; };
  const cats = [];
  (window.REP_CATALOG || []).filter(visible).forEach((r) => { let g = cats.find((x) => x.cat === r.cat); if (!g) cats.push(g = { cat: r.cat, list: [] }); g.list.push(r); });
  // picking a source replaces columns, level, description and summary rows (the name you typed
  // stays); Undo in the toast puts the previous draft back
  const pickFrom = (v) => {
    const prev = d, prevFrom = from;
    const src = v ? REPORTS[v] : null;
    const next = src ? { ...rbdDraftFrom(src, d.name), id: d.id, shared: d.shared } : { ...d, cols: [], from: undefined, summary: RBD_SUMS.slice() };
    setFrom(v); setD(next);
    if (prev.cols.length) njToast(src ? "Columns replaced from " + v : "Columns cleared", "Undo", () => { setD(prev); setFrom(prevFrom); });
  };
  const [errs, setErrs] = React.useState({});            // calc errors, shown after blur
  const editing = !!repCustom.list.find((r) => r.id === initial.id);
  const set = (patch) => setD((x) => ({ ...x, ...patch }));
  const setCol = (id, patch) => setD((x) => ({ ...x, cols: x.cols.map((c) => (c.id === id ? { ...c, ...patch } : c)) }));
  const delCol = (id) => setD((x) => ({ ...x, cols: x.cols.filter((c) => c.id !== id) }));
  const addCol = (c) => setD((x) => ({ ...x, cols: [...x.cols, { id: "c" + Date.now().toString(36) + Math.floor(Math.random() * 1e4), ...c }] }));
  const colsRef = React.useRef(d.cols); colsRef.current = d.cols;
  const openAdd = () => openDialog(<RbdAddDialog getCols={() => colsRef.current} onAdd={(c) => setD((x) => ({ ...x, cols: [...x.cols, c] }))}
    onRemove={(src, key) => setD((x) => ({ ...x, cols: x.cols.filter((c) => !(c.src === src && c.key === key)) }))} />);
  const has = (src, key) => d.cols.some((c) => c.src === src && c.key === key);
  const toggleSum = (s) => set({ summary: d.summary.includes(s) ? d.summary.filter((x) => x !== s) : RBD_SUMS.filter((x) => x === s || d.summary.includes(x)) });
  const checkCalc = (idx) => { const c = d.cols[idx]; setErrs((e) => ({ ...e, [c.id]: rbdCalcErr(d.cols, idx) })); };
  React.useEffect(() => { setErrs((e) => { const n = {}; d.cols.forEach((c, i) => { if (c.src === "calc" && e[c.id] !== undefined) n[c.id] = rbdCalcErr(d.cols, i); }); return n; }); }, [d.cols.map((c) => c.id).join()]);

  const nameTaken = d.name.trim() && repCustom.nameTaken(d.name, d.id);
  const calcBad = d.cols.some((c, i) => c.src === "calc" && (!c.label.trim() || rbdCalcErr(d.cols, i)));
  const why = !d.name.trim() ? "Give the report a name" : nameTaken ? "A report with this name already exists" : !d.cols.length ? "Add at least one column" : calcBad ? "Finish the calculated columns (name and a valid expression)" : null;
  const save = () => {
    if (why) { d.cols.forEach((c, i) => { if (c.src === "calc") checkCalc(i); }); return; }
    const saved = repCustom.save({ ...d, name: d.name.trim(), sub: d.sub.trim() });
    njToast((editing ? "Report saved · " : "Report created · ") + saved.name);
    onSaved(saved.name, saved.level);
  };

  // preview scope: the first department with tanks, its first tank
  const opt = (window.repDepts ? repDepts() : [])[0];
  const pv = !opt || d.level === "facility" ? { b: "ALL", d: "ALL", tank: 0, lvl: d.level } : { b: opt.b.id, d: opt.d.id, tank: d.level === "tank" ? ((njDeptTanks(opt.d.id)[0] || { n: 0 }).n) : 0, lvl: d.level };
  const compiled = rbdCompile(d);
  const rows = rbdRowsFor(d, pv.b, pv.d, pv.tank);
  // both columns end at the window bottom: the table and the side panel scroll, the page never does
  const sideRef = React.useRef(null), pvRef = React.useRef(null);
  const [fit, setFit] = React.useState({ side: null, pv: null });
  React.useLayoutEffect(() => {
    const calc = () => {
      const sc = sideRef.current && sideRef.current.closest(".content");
      const GAP = (sc ? parseFloat(getComputedStyle(sc).paddingBottom) || 24 : 24) + 2;
      const h = (el, chrome) => el ? Math.max(320, Math.floor(window.innerHeight - el.getBoundingClientRect().top - GAP - chrome)) : null;
      const pvEl = pvRef.current, card = pvEl && pvEl.closest(".card");
      const chrome = card ? card.getBoundingClientRect().bottom - pvEl.getBoundingClientRect().bottom : 0;
      const next = { side: h(sideRef.current, 0), pv: h(pvEl, Math.max(0, chrome)) };
      setFit((f) => (f.side === next.side && f.pv === next.pv ? f : next));
    };
    calc();
    window.addEventListener("resize", calc);
    const ro = window.ResizeObserver ? new ResizeObserver(calc) : null;
    ro && ro.observe(document.body);
    return () => { window.removeEventListener("resize", calc); ro && ro.disconnect(); };
  }, [d.cols.length === 0]);

  return (
    <AppShell active="reports" title="Reports" crumbs={[editing ? "Edit report" : "New report"]} statusLevel="ok" scope="facility">
      <div className="pagehead">
        <div className="pagehead-row">
          <div><p className="pagehead-sub">Build a report from report figures, trend tags, manual readings and calculated columns. The preview updates as you edit.</p></div>
          <div className="pagehead-right rbd-actions">
            {why && <span className="rbd-why">{why}</span>}
            <button className="btn btn-secondary" onClick={onCancel}>Cancel</button>
            <button className="btn btn-primary" disabled={!!why} onClick={save} title={why || undefined}><Icon name="check" size={16} /> {editing ? "Save report" : "Create report"}</button>
          </div>
        </div>
      </div>
      <div className="rbd-grid">
        <div className="rbd-side" ref={sideRef} style={fit.side ? { maxHeight: fit.side } : undefined}>
          <div className="card rbd-card">
            <div className="card-head"><span className="card-title">Report</span></div>
            <div className="rbd-form">
              {!editing && <label className="de-field"><span className="de-field-l">Start from</span>
                <select className="nj-select" value={from} onChange={(e) => pickFrom(e.target.value)}>
                  <option value="">Blank report</option>
                  {cats.map((g) => <optgroup key={g.cat} label={g.cat}>{g.list.map((r) => <option key={r.name} value={r.name}>{r.name}</option>)}</optgroup>)}
                </select>
                {from && REPORTS[from] && <span className="rbd-hint">Copies its columns and level. The original is not changed.</span>}</label>}
              <label className="de-field"><span className="de-field-l">Name</span>
                <input className="de-input" autoFocus={!editing && !initial.name} value={d.name} onChange={(e) => set({ name: e.target.value })} placeholder="e.g. Oxygen & Feed Daily" />
                {nameTaken && <span className="rbd-err"><Icon name="alert-triangle" size={14} /> A report with this name already exists.</span>}</label>
              <label className="de-field"><span className="de-field-l">Description <span className="note-opt">(optional)</span></span>
                <input className="de-input" value={d.sub} onChange={(e) => set({ sub: e.target.value })} placeholder="What this report is for" /></label>
              <div className="de-field"><span className="de-field-l">Level</span>
                <div className="segmented rbd-seg">{["tank", "dept", "facility"].map((k) => <button key={k} className={"seg" + (d.level === k ? " active" : "")} onClick={() => set({ level: k })}>{REP_LEVELS[k].lbl}</button>)}</div></div>
              <div className="de-field"><span className="de-field-l">Who sees it</span>
                <div className="segmented rbd-seg">
                  <button className={"seg" + (!d.shared ? " active" : "")} onClick={() => set({ shared: false })}><Icon name="lock" size={14} /> Private</button>
                  <button className={"seg" + (d.shared ? " active" : "")} onClick={() => set({ shared: true })}><Icon name="users" size={14} /> Shared</button>
                </div>
                <span className="rbd-hint">{d.shared ? "Everyone sees it in the catalog. Only you can edit or delete it; others can duplicate it." : "Only you see it in the catalog."}</span></div>
              <div className="de-field"><span className="de-field-l">Summary rows</span>
                <div className="rbd-chips">{RBD_SUMS.map((s) => <button key={s} type="button" className={"oc-area" + (d.summary.includes(s) ? " sel" : "")} aria-pressed={d.summary.includes(s)} onClick={() => toggleSum(s)}>{s}</button>)}</div></div>
            </div>
          </div>
          <div className="card rbd-card">
            <div className="card-head"><span className="card-title">Columns</span><span className="rbd-count data">{d.cols.length}</span></div>
            {d.cols.length === 0 && <p className="rbd-hint rbd-pad">No columns yet. A report needs at least one.</p>}
            <ol className="rbd-cols">
              {d.cols.map((c, i) => {
                const m = rbdColMeta(c);
                return (
                  <li key={c.id} className="rbd-col">
                    <span className="rbd-letter data">{RBD_LETTERS[i]}</span>
                    <div className="rbd-col-main">
                      {c.src === "calc" ? (
                        <React.Fragment>
                          <input className="de-input rbd-in-sm" value={c.label} onChange={(e) => setCol(c.id, { label: e.target.value })} placeholder="Column name, e.g. Feed per tonne (kg/t)" aria-label="Calculated column name" />
                          <input className={"de-input rbd-in-sm data" + (errs[c.id] ? " rbd-bad" : "")} value={c.expr} onChange={(e) => setCol(c.id, { expr: e.target.value })} onBlur={() => checkCalc(i)} placeholder={i >= 2 ? "e.g. A / B * 100" : i === 1 ? "e.g. A * 1.5" : "Add columns above first"} aria-label="Expression" />
                          {errs[c.id] && <span className="rbd-err"><Icon name="alert-triangle" size={14} /> {errs[c.id]}</span>}
                        </React.Fragment>
                      ) : (
                        <React.Fragment>
                          <span className="rbd-col-n">{m.name}{m.unit ? <span className="u"> {m.unit}</span> : null}</span>
                          <span className="rbd-col-s">{m.srcL}</span>
                        </React.Fragment>
                      )}
                    </div>
                    {(c.src === "tag" || c.src === "manual") && (
                      <select className="nj-select rbd-agg" value={c.agg} onChange={(e) => setCol(c.id, { agg: e.target.value })} aria-label="Daily value">
                        {RBD_AGGS.map((a) => <option key={a.k} value={a.k}>{a.l}</option>)}
                      </select>
                    )}
                    <button className="icon-btn" title="Remove column" aria-label={"Remove " + m.name} onClick={() => delCol(c.id)}><Icon name="x" size={16} /></button>
                  </li>
                );
              })}
            </ol>
            <div className="rbd-addrow"><button className="btn btn-secondary btn-sm" onClick={() => openAdd()}><Icon name="plus" size={14} /> Add column</button>
              <span className="rbd-hint">Trend tags and manual readings give one value per day: pick average, minimum, maximum, sum or last.</span></div>
          </div>
        </div>
        <div className="card rbd-preview">
          <div className="card-head"><span className="card-title">Preview</span><span className="rbd-hint">{repScopeLabelExt(pv)} · 06 Feb – 25 Feb 2026</span></div>
          {d.cols.length === 0
            ? <NjEmpty size="card" icon="columns-3" title="Add a column to see the report" body="Report figures, trend tags, manual readings and calculated columns can be combined." action={<button className="btn btn-secondary" onClick={() => openAdd()}><Icon name="plus" size={16} /> Add column</button>} />
            : <div className="rbd-pv-scroll" ref={pvRef} style={fit.pv ? { maxHeight: fit.pv } : undefined}><window.ReportTable def={compiled} showCalc={d.summary.length > 0} rows={rows} /></div>}
        </div>
      </div>
    </AppShell>
  );
}
function repScopeLabelExt(sc) { return window.repScopeLabel ? repScopeLabel(sc) : ""; }

Object.assign(window, { rbdBlank, repCustom, useRepCustom, ReportBuilderPage, RbdNewDialog, rbdDraftFrom, openRbdHistory, rbdConfirmDelete, rbdCanCreate, rbdMe });
