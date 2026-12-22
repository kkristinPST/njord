// feed-tables.jsx — Fish Feeding · Feed Table Management.
//
// A feed table holds the SGR (specific growth rate, % body weight per day) for each average-weight
// class and water temperature. The live system's "Check calculation" returns "SGR from table", so
// the values are SGR, not a feed rate. Feeding uses the table to set each tank's base feed.
//
// Decisions (Nov 2026, replacing the per-cell min/max pop-up):
//  · The grid IS the editor: every cell is an input. Nothing is written until Save, and Save asks
//    for confirmation with the number of changed cells. There is no min/max (tables carry none).
//  · Save as new table / Duplicate are first-class buttons. The live system hid "Save as" inside the
//    Update confirmation, so most operators never knew it existed.
//  · Paste a block straight from Excel into any cell; Enter moves down, Esc restores the saved value.
//  · Import takes the SAME CSV the template and Export produce. Download template gives an empty
//    table in that format, so a table built by hand in Excel imports without surprises.
//  · Check calculation pre-fills from a tank, shows how the value is derived (the four cells
//    around the point, highlighted in the grid), and compares: saved vs your unsaved edits, and
//    this table vs another one. The live version took two typed numbers and returned one figure.

// ---- seed: "Laks ferskvann 0-300g" as it is in the live system ----
const FT_TEMPS_0_20 = Array.from({ length: 21 }, (_, i) => i);
const FT_SEED_LAKS = {
  id: "ft-laks-fv", name: "Laks ferskvann 0-300g", temps: FT_TEMPS_0_20,
  weights: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 110, 120, 130, 140, 150, 200, 250, 300],
  sgr: [
    [0, 0, 1.16, 1.5, 1.85, 2.2, 2.55, 2.89, 3.24, 3.59, 3.94, 4.28, 4.63, 4.98, 5.33, 5.67, 5.27, 4.88, 4.48, 4.08, 3.68],
    [0, 0, 0.95, 1.24, 1.54, 1.83, 2.13, 2.42, 2.72, 3.01, 3.31, 3.6, 3.9, 4.19, 4.49, 4.78, 4.43, 4.07, 3.71, 3.35, 2.99],
    [0, 0, 0.85, 1.11, 1.38, 1.65, 1.92, 2.19, 2.45, 2.72, 2.99, 3.26, 3.53, 3.79, 4.06, 4.33, 3.99, 3.66, 3.32, 2.99, 2.65],
    [0, 0, 0.78, 1.03, 1.28, 1.53, 1.78, 2.03, 2.28, 2.53, 2.78, 3.03, 3.28, 3.53, 3.78, 4.03, 3.72, 3.4, 3.08, 2.76, 2.44],
    [0, 0, 0.73, 0.97, 1.21, 1.44, 1.68, 1.92, 2.16, 2.39, 2.63, 2.87, 3.11, 3.35, 3.58, 3.82, 3.51, 3.2, 2.9, 2.59, 2.28],
    [0, 0, 0.7, 0.92, 1.15, 1.38, 1.61, 1.83, 2.06, 2.29, 2.52, 2.74, 2.97, 3.2, 3.43, 3.65, 3.36, 3.06, 2.76, 2.46, 2.16],
    [0, 0, 0.67, 0.89, 1.1, 1.32, 1.54, 1.76, 1.98, 2.2, 2.42, 2.64, 2.86, 3.08, 3.3, 3.52, 3.23, 2.94, 2.65, 2.35, 2.06],
    [0, 0, 0.64, 0.85, 1.07, 1.28, 1.49, 1.71, 1.92, 2.13, 2.34, 2.56, 2.77, 2.98, 3.19, 3.41, 3.12, 2.84, 2.55, 2.27, 1.98],
    [0, 0, 0.62, 0.83, 1.03, 1.24, 1.45, 1.66, 1.86, 2.07, 2.28, 2.48, 2.69, 2.9, 3.1, 3.31, 3.03, 2.75, 2.47, 2.19, 1.92],
    [0, 0, 0.6, 0.8, 1.01, 1.21, 1.41, 1.61, 1.81, 2.02, 2.22, 2.42, 2.62, 2.82, 3.03, 3.23, 2.95, 2.68, 2.41, 2.13, 1.86],
    [0, 0, 0.5, 0.67, 0.84, 1.01, 1.19, 1.36, 1.53, 1.7, 1.87, 2.05, 2.22, 2.39, 2.56, 2.74, 2.49, 2.25, 2, 1.76, 1.51],
    [0, 0, 0.45, 0.6, 0.76, 0.92, 1.07, 1.23, 1.39, 1.55, 1.7, 1.86, 2.02, 2.17, 2.33, 2.49, 2.26, 2.03, 1.8, 1.58, 1.35],
    [0, 0, 0.41, 0.56, 0.71, 0.86, 1, 1.15, 1.3, 1.45, 1.59, 1.74, 1.89, 2.04, 2.18, 2.33, 2.11, 1.9, 1.68, 1.46, 1.24],
    [0, 0, 0.39, 0.53, 0.67, 0.81, 0.95, 1.09, 1.23, 1.37, 1.52, 1.66, 1.8, 1.94, 2.08, 2.22, 2.01, 1.8, 1.59, 1.38, 1.17],
    [0, 0, 0.37, 0.51, 0.64, 0.78, 0.91, 1.05, 1.18, 1.32, 1.46, 1.59, 1.73, 1.86, 2, 2.13, 1.93, 1.72, 1.52, 1.31, 1.11],
    [0, 0, 0.36, 0.49, 0.62, 0.75, 0.88, 1.01, 1.15, 1.28, 1.41, 1.54, 1.67, 1.8, 1.93, 2.06, 1.86, 1.66, 1.46, 1.26, 1.06],
    [0, 0, 0.35, 0.48, 0.6, 0.73, 0.86, 0.99, 1.11, 1.24, 1.37, 1.5, 1.62, 1.75, 1.88, 2.01, 1.81, 1.62, 1.42, 1.22, 1.03],
    [0, 0, 0.34, 0.46, 0.59, 0.71, 0.84, 0.96, 1.09, 1.21, 1.34, 1.46, 1.59, 1.71, 1.84, 1.96, 1.77, 1.57, 1.38, 1.19, 1],
    [0, 0, 0.33, 0.45, 0.57, 0.7, 0.82, 0.94, 1.06, 1.19, 1.31, 1.43, 1.55, 1.68, 1.8, 1.92, 1.73, 1.54, 1.35, 1.16, 0.97],
    [0, 0, 0.32, 0.44, 0.56, 0.68, 0.8, 0.92, 1.04, 1.16, 1.28, 1.4, 1.52, 1.64, 1.77, 1.89, 1.7, 1.51, 1.32, 1.14, 0.95],
    [0, 0, 0.32, 0.43, 0.55, 0.67, 0.79, 0.91, 1.03, 1.15, 1.26, 1.38, 1.5, 1.62, 1.74, 1.86, 1.67, 1.48, 1.3, 1.11, 0.93],
    [0, 0, 0.31, 0.43, 0.54, 0.66, 0.78, 0.89, 1.01, 1.13, 1.24, 1.36, 1.48, 1.59, 1.71, 1.83, 1.64, 1.46, 1.28, 1.09, 0.91],
    [0, 0, 0.31, 0.42, 0.54, 0.65, 0.77, 0.88, 1, 1.11, 1.23, 1.34, 1.46, 1.57, 1.69, 1.8, 1.62, 1.44, 1.26, 1.08, 0.89],
    [0, 0, 0.3, 0.42, 0.53, 0.64, 0.76, 0.87, 0.99, 1.1, 1.21, 1.33, 1.44, 1.56, 1.67, 1.78, 1.6, 1.42, 1.24, 1.06, 0.88],
    [0, 0, 0.29, 0.39, 0.5, 0.61, 0.72, 0.83, 0.94, 1.05, 1.16, 1.27, 1.38, 1.49, 1.6, 1.7, 1.53, 1.35, 1.18, 1, 0.83],
    [0, 0, 0.28, 0.38, 0.49, 0.59, 0.7, 0.81, 0.91, 1.02, 1.12, 1.23, 1.34, 1.44, 1.55, 1.65, 1.48, 1.31, 1.14, 0.96, 0.79],
    [0, 0, 0.27, 0.37, 0.48, 0.58, 0.68, 0.79, 0.89, 1, 1.1, 1.2, 1.31, 1.41, 1.52, 1.62, 1.45, 1.28, 1.11, 0.94, 0.77],
  ],
};
// a second table so Compare has something to compare against (on-growing, 300–1500 g)
const FT_SEED_SJO = (() => {
  const weights = [300, 400, 500, 600, 700, 800, 900, 1000, 1200, 1500];
  const base = FT_SEED_LAKS.sgr[FT_SEED_LAKS.sgr.length - 1];
  return { id: "ft-laks-sj", name: "Laks sjøvann 300-1500g", temps: FT_TEMPS_0_20, weights,
    sgr: weights.map((w) => base.map((v) => Math.round(v * Math.pow(300 / w, 0.35) * 100) / 100)) };
})();
const FT_SEED = [FT_SEED_LAKS, FT_SEED_SJO];
njBlank(FT_SEED); // empty-site demo (lib/empty-site.js)

// ---- store (persisted: a saved table survives navigation and reload) ----
const FT_LS = "nj_feed_tables_v1";
const ftClone = (t) => ({ ...t, temps: t.temps.slice(), weights: t.weights.slice(), sgr: t.sgr.map((r) => r.slice()) });
const ftStore = {
  tables: (() => { try { const v = JSON.parse(localStorage.getItem(FT_LS)); if (Array.isArray(v) && v.length) return v; } catch (e) {} return FT_SEED.map(ftClone); })(),
  subs: new Set(),
  save() { try { localStorage.setItem(FT_LS, JSON.stringify(this.tables)); } catch (e) {} this.subs.forEach((f) => f()); },
  byId(id) { return this.tables.find((t) => t.id === id) || null; },
  nameTaken(n, id) { const k = n.trim().toLowerCase(); return this.tables.some((t) => t.id !== id && t.name.trim().toLowerCase() === k); },
  put(t) { const i = this.tables.findIndex((x) => x.id === t.id); if (i >= 0) this.tables[i] = t; else this.tables.push(t); this.save(); },
  remove(id) { this.tables = this.tables.filter((t) => t.id !== id); this.save(); },
  sub(f) { this.subs.add(f); return () => this.subs.delete(f); },
};
function useFtStore() { const [, f] = React.useReducer((x) => x + 1, 0); React.useEffect(() => ftStore.sub(f), []); return ftStore; }

// ---- number parsing (accepts "1,5" as well as "1.5": Norwegian Excel writes decimal commas) ----
function ftNum(s) {
  if (typeof s === "number") return isFinite(s) ? s : NaN;
  const t = String(s == null ? "" : s).trim().replace(/\s/g, "").replace(",", ".");
  return t === "" || !/^-?\d*\.?\d+$/.test(t) ? NaN : Number(t);
}
const ftFmt = (v) => (v == null || isNaN(v) ? "—" : (Math.round(v * 100) / 100).toFixed(2));
const ftCellOk = (s) => { const v = ftNum(s); return !isNaN(v) && v >= 0; };

// ---- lookup: linear interpolation between neighbouring weights and temperatures ----
// Outside the table the edge row/column is used and the result says so.
function ftBracket(axis, x) {
  if (x <= axis[0]) return { i0: 0, i1: 0, f: 0, clamp: x < axis[0] ? "below" : null };
  const n = axis.length - 1;
  if (x >= axis[n]) return { i0: n, i1: n, f: 0, clamp: x > axis[n] ? "above" : null };
  let i = 0; while (axis[i + 1] < x) i++;
  const span = axis[i + 1] - axis[i];
  return { i0: i, i1: i + 1, f: span ? (x - axis[i]) / span : 0, clamp: null };
}
function ftLookup(table, grid, temp, weight) {
  if (!table || isNaN(temp) || isNaN(weight)) return null;
  const w = ftBracket(table.weights, weight), t = ftBracket(table.temps, temp);
  const v = (r, c) => ftNum(grid[r][c]);
  const a = v(w.i0, t.i0), b = v(w.i0, t.i1), c = v(w.i1, t.i0), d = v(w.i1, t.i1);
  if ([a, b, c, d].some(isNaN)) return { bad: true, w, t };
  const top = a + (b - a) * t.f, bot = c + (d - c) * t.f;
  return { sgr: top + (bot - top) * w.f, w, t, cells: [[w.i0, t.i0], [w.i0, t.i1], [w.i1, t.i0], [w.i1, t.i1]] };
}

// ---- CSV: one format for template, export and import ----
// sep=;  (so Excel opens it in columns whatever the PC's list separator)
// Weight (g);0 °C;1 °C;…;20 °C
// 1;0;0;1.16;…
const FT_TEMPLATE_WEIGHTS = FT_SEED_LAKS.weights;
function ftCsv(weights, temps, grid) {
  const lines = ["sep=;", ["Weight (g)"].concat(temps.map((t) => t + " °C")).join(";")];
  weights.forEach((w, r) => lines.push([w].concat(temps.map((_, c) => (grid ? String(grid[r][c]) : ""))).join(";")));
  return "﻿" + lines.join("\r\n") + "\r\n";
}
function ftDownload(name, text) {
  try {
    const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a"); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch (e) {}
}
const ftFileName = (s) => s.replace(/[\\/:*?"<>|]+/g, "-").trim() || "feed-table";
// parse → { table } or { errors: [..] }
function ftParseCsv(text) {
  const errors = [];
  let lines = String(text).replace(/^﻿/, "").split(/\r\n|\n|\r/).filter((l) => l.trim() !== "");
  if (lines.length && /^sep=/i.test(lines[0])) lines = lines.slice(1);
  if (lines.length < 3) return { errors: ["The file needs a header row and at least two weight rows."] };
  const delim = [";", "\t", ","].map((d) => [d, lines[0].split(d).length]).sort((a, b) => b[1] - a[1])[0][0];
  const split = (l) => l.split(delim).map((x) => x.trim().replace(/^"(.*)"$/, "$1"));
  const head = split(lines[0]);
  if (!/weight/i.test(head[0])) errors.push("The first header cell must be “Weight (g)”. Start from the template.");
  const temps = head.slice(1).map((h) => ftNum((/-?\d+(?:[.,]\d+)?/.exec(h) || [""])[0]));
  if (temps.length < 2 || temps.some(isNaN)) errors.push("Every column after Weight must be a temperature, like “12 °C”.");
  if (temps.some((t, i) => i && t <= temps[i - 1])) errors.push("Temperatures must increase from left to right.");
  const weights = [], sgr = [];
  lines.slice(1).forEach((l, i) => {
    const cells = split(l), row = i + 2;
    const w = ftNum(cells[0]);
    if (isNaN(w) || w <= 0) { errors.push("Row " + row + ": weight “" + (cells[0] || "") + "” is not a positive number."); return; }
    if (weights.length && w <= weights[weights.length - 1]) errors.push("Row " + row + ": weights must increase (" + w + " g after " + weights[weights.length - 1] + " g).");
    const vals = temps.map((t, c) => {
      const v = ftNum(cells[c + 1]);
      if (isNaN(v) || v < 0) errors.push("Row " + row + " (" + w + " g), " + t + " °C: " + (cells[c + 1] ? "“" + cells[c + 1] + "” is not a number" : "empty") + ".");
      return v;
    });
    weights.push(w); sgr.push(vals);
  });
  return errors.length ? { errors } : { table: { temps, weights, sgr } };
}

// ---- dialogs ----
function FtNameDialog({ title, icon, initial, lead, confirmLabel, onConfirm, excludeId }) {
  const [name, setName] = React.useState(initial || "");
  const taken = name.trim() && ftStore.nameTaken(name, excludeId);
  const ok = name.trim() && !taken;
  return (
    <Dialog width={520}>
      <DlgHeader icon={icon || "table-2"} name={title} onClose={closeDialog} />
      <div className="dlg-body">
        {lead && <p className="ft-dlg-lead">{lead}</p>}
        <label className="de-field"><span className="de-field-l">Table name</span>
          <input maxLength={NJ_MAX.name} className="de-input" autoFocus value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && ok) { closeDialog(); onConfirm(name.trim()); } }} placeholder="e.g. Laks ferskvann 0-300g" />
          {taken && <span className="rbd-err"><Icon name="alert-triangle" size={14} /> A table with this name already exists.</span>}</label>
      </div>
      <div className="dlg-foot">
        <button className="btn btn-secondary" onClick={closeDialog}>Cancel</button>
        <button className="btn btn-primary" disabled={!ok} onClick={() => { closeDialog(); onConfirm(name.trim()); }}>{confirmLabel}</button>
      </div>
    </Dialog>
  );
}
function FtImportErrors({ file, errors }) {
  return (
    <Dialog width={560}>
      <DlgHeader icon="file-warning" name={"Cannot import " + file} onClose={closeDialog} />
      <div className="dlg-body">
        <p className="ft-dlg-lead">Nothing was imported. Fix these in the file and import it again. The template shows the expected layout.</p>
        <ul className="ft-errlist">{errors.slice(0, 8).map((e, i) => <li key={i}>{e}</li>)}</ul>
        {errors.length > 8 && <p className="caption">…and {errors.length - 8} more.</p>}
      </div>
      <div className="dlg-foot">
        <button className="btn btn-secondary" onClick={() => ftDownload("feed-table-template.csv", ftCsv(FT_TEMPLATE_WEIGHTS, FT_TEMPS_0_20, null))}><Icon name="download" size={16} /> Download template</button>
        <button className="btn btn-primary" onClick={closeDialog}>Close</button>
      </div>
    </Dialog>
  );
}

// ---- the screen ----
function FeedTablesView({ onBack }) {
  const store = useFtStore();
  const [sel, setSel] = React.useState(() => (store.tables[0] || {}).id || "");
  const table = store.byId(sel) || store.tables[0] || null;
  // draft = the grid as strings; it IS the editor. Compared cell by cell with the saved table.
  // The draft carries the id of the table it belongs to: when the selection changes (pick, import,
  // save as new) a draft of another table is never laid over this one, even for a single render.
  const mkDraft = (t) => (t ? t.sgr.map((r) => r.map((v) => String(v))) : []);
  const [draftSt, setDraftSt] = React.useState(() => ({ id: table && table.id, grid: mkDraft(table) }));
  const draft = table && draftSt.id === table.id ? draftSt.grid : mkDraft(table);
  const setDraft = (fn) => setDraftSt((st) => {
    const base = table && st.id === table.id ? st.grid : mkDraft(table);
    return { id: table && table.id, grid: typeof fn === "function" ? fn(base) : fn };
  });
  const changed = [], invalid = [];
  if (table) draft.forEach((row, r) => row.forEach((s, c) => {
    if (!ftCellOk(s)) invalid.push([r, c]);
    else if (ftNum(s) !== table.sgr[r][c]) changed.push([r, c]);
  }));
  const dirty = changed.length + invalid.length > 0;
  const isChanged = (r, c) => table && ftCellOk(draft[r][c]) && ftNum(draft[r][c]) !== table.sgr[r][c];
  const setCell = (r, c, v) => setDraft((d) => d.map((row, i) => (i !== r ? row : row.map((x, j) => (j === c ? v : x)))));
  const draftNumbers = () => draft.map((row) => row.map(ftNum));
  const fileRef = React.useRef(null);
  const gridRef = React.useRef(null);

  // switching away from unsaved edits asks first
  const guard = (go) => {
    if (!dirty) return go();
    openDialog(<ConfirmDialog title="Discard unsaved changes?" message={changed.length + invalid.length + " cell" + (changed.length + invalid.length === 1 ? "" : "s") + " in " + table.name + " are not saved."}
      confirmLabel="Discard changes" tone="danger" onConfirm={go} />);
  };
  const pick = (id) => guard(() => setSel(id));
  // every change to a feed table needs Edit Feed Settings; a viewer reads the grid only
  const ftGate = (what) => njGate("Fish Feeding", "Edit Feed Settings", what);
  const ftView = njViewing();
  const ftDenied = njDenied("Fish Feeding", "Edit Feed Settings");   // signed in without it: the grid is read-only
  const ftAttrs = (what, own) => njGateAttrs("Fish Feeding", "Edit Feed Settings", what, own);
  const discard = () => setDraft(mkDraft(table));

  const save = () => ftGate("save the feed table") && openDialog(<ConfirmDialog title={"Save changes to " + table.name + "?"}
    message={changed.length + " cell" + (changed.length === 1 ? "" : "s") + " change. Tanks fed from this table use the new values from their next feed calculation."}
    detail="To keep the current table as it is, use Save as new table instead." confirmLabel="Save changes"
    onConfirm={() => { const prev = ftClone(table); store.put({ ...ftClone(table), sgr: draftNumbers() }); njToast("Feed table saved · " + table.name, "Undo", () => { store.put(prev); setDraft(mkDraft(prev)); }); }} />);
  const saveAsNew = (fromDraft) => ftGate(fromDraft ? "save a new feed table" : "duplicate the feed table") && openDialog(<FtNameDialog title={fromDraft ? "Save as new table" : "Duplicate table"} icon="copy" initial={table.name + " (copy)"} confirmLabel={fromDraft ? "Save as new table" : "Duplicate"}
    lead={fromDraft ? "Your edits go into a new table. " + table.name + " stays as it is." : "A copy of " + table.name + " that you can edit without touching the original."}
    onConfirm={(name) => {
      const t = { ...ftClone(table), id: "ft" + Date.now(), name, sgr: fromDraft ? draftNumbers() : ftClone(table).sgr };
      store.put(t); if (fromDraft) setDraft(mkDraft(table)); setSel(t.id); njToast((fromDraft ? "Saved as new table · " : "Table duplicated · ") + name);
    }} />);
  // one protection, not two: Undo restores the table exactly, so no confirmation in front of it
  const del = () => { if (!ftGate("delete the feed table")) return; const gone = ftClone(table); store.remove(gone.id); setSel((store.tables[0] || {}).id || ""); njToast("Feed table deleted · " + gone.name + " · tanks fed from it need another table before their next feed calculation", "Undo", () => { store.put(gone); setSel(gone.id); }); };

  const onImportFile = (e) => {
    const f = e.target.files && e.target.files[0]; e.target.value = "";
    if (!f) return;
    if (/\.xlsx?$/i.test(f.name)) { openDialog(<FtImportErrors file={f.name} errors={["Excel files cannot be read directly. In Excel use File › Save as › CSV, or start from the template (a CSV that Excel opens and saves as-is)."]} />); return; }
    const rd = new FileReader();
    rd.onload = () => {
      const res = ftParseCsv(rd.result);
      if (res.errors) { openDialog(<FtImportErrors file={f.name} errors={res.errors} />); return; }
      const t = res.table;
      openDialog(<FtNameDialog title="Import feed table" icon="upload" initial={f.name.replace(/\.(csv|txt)$/i, "")} confirmLabel="Import table"
        lead={t.weights.length + " weights (" + t.weights[0] + "–" + t.weights[t.weights.length - 1] + " g) × " + t.temps.length + " temperatures (" + t.temps[0] + "–" + t.temps[t.temps.length - 1] + " °C), all values read."}
        onConfirm={(name) => guard(() => { const nt = { id: "ft" + Date.now(), name, ...t }; store.put(nt); setSel(nt.id); njToast("Feed table imported · " + name); })} />);
    };
    rd.readAsText(f);
  };

  // grid keyboard + paste
  const focusCell = (r, c) => { const el = gridRef.current && gridRef.current.querySelector('input[data-r="' + r + '"][data-c="' + c + '"]'); if (el) { el.focus(); el.select(); } };
  const onKey = (e, r, c) => {
    if (ftView && (e.key.length === 1 || e.key === "Backspace" || e.key === "Delete")) { e.preventDefault(); njAskSignIn("edit feed tables"); return; }
    if (e.key === "Enter") { e.preventDefault(); focusCell(r + (e.shiftKey ? -1 : 1), c); }
    else if (e.key === "Escape") { if (!ftDenied) setCell(r, c, String(table.sgr[r][c])); }
    else if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); focusCell(r + (e.key === "ArrowDown" ? 1 : -1), c); }
  };
  const onPaste = (e, r, c) => {
    if (ftView) { e.preventDefault(); njAskSignIn("edit feed tables"); return; }
    if (ftDenied) { e.preventDefault(); return; }
    const txt = e.clipboardData && e.clipboardData.getData("text");
    if (!txt || !/[\t\n]/.test(txt.trim())) return;   // a single value pastes normally
    e.preventDefault();
    const rows = txt.replace(/\r/g, "").replace(/\n$/, "").split("\n").map((l) => l.split("\t"));
    setDraft((d) => d.map((row, i) => (i < r || i >= r + rows.length ? row : row.map((x, j) => (j < c || j >= c + rows[i - r].length ? x : rows[i - r][j - c].trim())))));
    njToast("Pasted " + rows.length + " × " + rows[0].length + " cells · not saved yet");
  };

  // check calculation
  const tanks = typeof TANKS !== "undefined" ? TANKS : [];   // feeding.jsx tank register
  const [calc, setCalc] = React.useState({ tank: "", temp: "12", weight: "50", other: "" });
  const [hl, setHl] = React.useState(true);
  const temp = ftNum(calc.temp), weight = ftNum(calc.weight);
  const saved = table ? ftLookup(table, table.sgr, temp, weight) : null;
  const edited = table && dirty ? ftLookup(table, draft, temp, weight) : null;
  const otherT = calc.other ? store.byId(calc.other) : null;
  const other = otherT ? ftLookup(otherT, otherT.sgr, temp, weight) : null;
  const hlSet = new Set(hl && saved && saved.cells ? saved.cells.map(([r, c]) => r + ":" + c) : []);
  const pickTank = (n) => { const t = tanks.find((x) => String(x.n) === n); setCalc((s) => ({ ...s, tank: n, ...(t ? { temp: String(t.temp), weight: String(t.aw) } : {}) })); };
  const how = (L, T) => {
    if (!L || L.bad) return null;
    const wTxt = L.w.i0 === L.w.i1 ? T.weights[L.w.i0] + " g" + (L.w.clamp ? " (edge of table)" : "") : "between " + T.weights[L.w.i0] + " and " + T.weights[L.w.i1] + " g";
    const tTxt = L.t.i0 === L.t.i1 ? T.temps[L.t.i0] + " °C" + (L.t.clamp ? " (edge of table)" : "") : "between " + T.temps[L.t.i0] + " and " + T.temps[L.t.i1] + " °C";
    return wTxt + " · " + tTxt;
  };
  const gain = saved && !saved.bad && !isNaN(weight) ? weight * (Math.exp(saved.sgr / 100) - 1) : null;

  if (!table) return (
    <React.Fragment>
      <button className="bio-back" onClick={onBack}><Icon name="arrow-left" size={16} /> Back to Feeding</button>
      <NjEmpty size="region" icon="table-2" title="No feed tables" body="Import a table, or download the template and fill it in Excel first."
        action={<button className="btn btn-primary" onClick={() => ftGate("import a feed table") && fileRef.current && fileRef.current.click()} {...ftAttrs("import a feed table")}><Icon name="upload" size={16} /> Import table</button>} />
      <input ref={fileRef} type="file" accept=".csv,.txt,text/csv" hidden onChange={onImportFile} />
    </React.Fragment>
  );

  return (
    <React.Fragment>
      <button className="bio-back" onClick={() => guard(onBack)}><Icon name="arrow-left" size={16} /> Back to Feeding</button>
      <div className="bio-actionbar">
        <div className="bio-actionbar-l">
          <span className="ttl">Feed table management</span>
          <span className="sub">SGR (% body weight per day) per average weight and water temperature. Edit the cells directly; nothing is saved until you press Save.</span>
        </div>
        <div className="bio-actions">
          <button className="btn btn-secondary" onClick={() => ftDownload("feed-table-template.csv", ftCsv(FT_TEMPLATE_WEIGHTS, FT_TEMPS_0_20, null))} title="An empty table in the import format: fill it in Excel, then import it">
            <Icon name="file-down" size={16} /> Download template</button>
          <button className="btn btn-secondary" onClick={() => ftGate("import a feed table") && fileRef.current && fileRef.current.click()} {...ftAttrs("import a feed table")}><Icon name="upload" size={16} /> Import table</button>
          <input ref={fileRef} type="file" accept=".csv,.txt,text/csv,.xlsx,.xls" hidden onChange={onImportFile} />
        </div>
      </div>

      <div className="card ftbl-card">
        <div className="ftbl-head">
          <label className="ftbl-sel">
            <span className="eyebrow">Feed table</span>
            <select value={table.id} onChange={(e) => pick(e.target.value)}>
              {store.tables.map((t) => <option key={t.id} value={t.id}>{njClip(t.name)}</option>)}
            </select>
          </label>
          <span className="ftbl-dim caption">{table.weights.length} weights · {table.weights[0]}–{table.weights[table.weights.length - 1]} g · {table.temps[0]}–{table.temps[table.temps.length - 1]} °C</span>
          <div className="ftbl-head-r">
            <button className="btn btn-secondary btn-sm" onClick={() => ftDownload(ftFileName(table.name) + ".csv", ftCsv(table.weights, table.temps, table.sgr))} title="This table as CSV, in the import format"><Icon name="download" size={14} /> Export</button>
            <button className="btn btn-secondary btn-sm" onClick={() => saveAsNew(false)} disabled={dirty} title={dirty ? "Save or discard your changes first, or use Save as new table" : "Copy this table to edit it separately"} {...ftAttrs("duplicate the feed table", dirty)}><Icon name="copy" size={14} /> Duplicate</button>
            <button className="btn btn-secondary btn-sm ftbl-del" onClick={del} disabled={dirty} title={dirty ? "Save or discard your changes first" : "Delete this table (Undo is offered)"} {...ftAttrs("delete the feed table", dirty)}><Icon name="trash-2" size={14} /> Delete</button>
          </div>
        </div>

        {dirty && (
          <div className="ftbl-savebar" role="status">
            <Icon name="pencil" size={16} />
            <span className="ftbl-savebar-t"><strong>{changed.length}</strong> changed cell{changed.length === 1 ? "" : "s"}{invalid.length ? <span className="ftbl-bad-n"> · {invalid.length} not a number</span> : null} · not saved</span>
            <button className="btn btn-ghost btn-sm" onClick={discard}>Discard</button>
            <button className="btn btn-secondary btn-sm" disabled={invalid.length > 0 || !changed.length} onClick={() => saveAsNew(true)} {...ftAttrs("save a new feed table", invalid.length > 0 || !changed.length)}><Icon name="copy" size={14} /> Save as new table</button>
            <button className="btn btn-primary btn-sm" disabled={invalid.length > 0 || !changed.length} title={invalid.length ? "Fix the cells marked red first" : undefined} onClick={save} {...ftAttrs("save the feed table", invalid.length > 0 || !changed.length)}><Icon name="check" size={14} /> Save</button>
          </div>
        )}

        <div className="ftbl-scroll" ref={gridRef}>
          <table className="tbl tbl-striped ftbl ftbl-edit">
            <thead>
              <tr>
                <th scope="col" className="ftbl-wcol">Weight (g)</th>
                {table.temps.map((t) => <th scope="col" key={t} className="ftbl-tcol">{t} °C</th>)}
              </tr>
            </thead>
            <tbody>
              {table.weights.map((w, r) => (
                <tr key={w}>
                  <th scope="row" className="ftbl-wcell">{w}</th>
                  {table.temps.map((t, c) => {
                    const s = draft[r] ? draft[r][c] : "";
                    const bad = !ftCellOk(s), ch = !bad && isChanged(r, c);
                    return (
                      <td key={t} className={"ftbl-cell" + (ftNum(s) === 0 ? " zero" : "") + (ch ? " changed" : "") + (bad ? " bad" : "") + (hlSet.has(r + ":" + c) ? " hl" : "")}>
                        <input className="ftbl-in data" data-r={r} data-c={c} inputMode="decimal" value={s} readOnly={ftView || ftDenied} aria-label={"SGR at " + w + " g, " + t + " °C"}
                          title={ftDenied ? njDeniedTitle("Edit Feed Settings") : ch ? "Saved value " + table.sgr[r][c] + " · Esc restores it" : undefined}
                          onChange={(e) => setCell(r, c, e.target.value)} onKeyDown={(e) => onKey(e, r, c)} onPaste={(e) => onPaste(e, r, c)} onFocus={(e) => e.target.select()} />
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="ftbl-hint caption"><Icon name="info" size={13} /> Enter moves down · Esc restores a cell · paste a block copied from Excel into any cell</div>
      </div>

      <div className="card ftc-card">
        <div className="card-head">
          <div className="card-head-l"><Icon name="calculator" size={16} color="var(--slate-600)" /><span className="card-title">Check calculation</span></div>
          <label className="ftc-hl"><input type="checkbox" checked={hl} onChange={(e) => setHl(e.target.checked)} /> Highlight cells used</label>
        </div>
        <div className="ftc-body">
          <div className="ftc-in">
            <label className="de-field"><span className="de-field-l">Fill from tank <span className="note-opt">(optional)</span></span>
              <select className="de-input" value={calc.tank} onChange={(e) => pickTank(e.target.value)}>
                <option value="">Enter values below</option>
                {tanks.map((t) => <option key={t.n} value={String(t.n)}>Tank {t.n} · {t.temp} °C · {t.aw} g</option>)}
              </select></label>
            <label className="de-field"><span className="de-field-l">Water temperature</span>
              <span className="ftc-unit"><input className="de-input" inputMode="decimal" value={calc.temp} onChange={(e) => setCalc((s) => ({ ...s, temp: e.target.value, tank: "" }))} /><span>°C</span></span></label>
            <label className="de-field"><span className="de-field-l">Average weight</span>
              <span className="ftc-unit"><input className="de-input" inputMode="decimal" value={calc.weight} onChange={(e) => setCalc((s) => ({ ...s, weight: e.target.value, tank: "" }))} /><span>g</span></span></label>
          </div>
          <div className="ftc-out">
            {isNaN(temp) || isNaN(weight) ? <NjEmpty size="row" tone="neutral" icon="calculator" title="Enter a temperature and an average weight." /> : (
              <React.Fragment>
                <div className="ftc-res">
                  <span className="ftc-lbl">SGR from {table.name}</span>
                  <span className="ftc-val data">{saved && !saved.bad ? ftFmt(saved.sgr) : "—"} <small>% / day</small></span>
                  <span className="ftc-how">{how(saved, table)}{gain != null ? " · ≈ +" + gain.toFixed(gain < 1 ? 3 : 2) + " g per fish per day" : ""}</span>
                </div>
                {edited && (
                  <div className="ftc-cmp">
                    <span className="ftc-lbl">With your unsaved edits</span>
                    <span className="data">{edited.bad ? "—" : ftFmt(edited.sgr)} % / day</span>
                    {!edited.bad && saved && !saved.bad && <span className={"ftc-delta" + (edited.sgr - saved.sgr ? "" : " zero")}>{edited.sgr - saved.sgr >= 0 ? "+" : ""}{ftFmt(edited.sgr - saved.sgr)}</span>}
                  </div>
                )}
                <div className="ftc-cmp">
                  <span className="ftc-lbl">Compare with</span>
                  <select className="de-input ftc-other" value={calc.other} onChange={(e) => setCalc((s) => ({ ...s, other: e.target.value }))}>
                    <option value="">Another table…</option>
                    {store.tables.filter((t) => t.id !== table.id).map((t) => <option key={t.id} value={t.id}>{njClip(t.name)}</option>)}
                  </select>
                  {other && <span className="data">{other.bad ? "—" : ftFmt(other.sgr)} % / day</span>}
                  {other && !other.bad && saved && !saved.bad && <span className="ftc-delta">{other.sgr - saved.sgr >= 0 ? "+" : ""}{ftFmt(other.sgr - saved.sgr)}</span>}
                  {other && <span className="ftc-how">{how(other, otherT)}</span>}
                </div>
                <p className="ftc-note caption">Values between table points are interpolated linearly in weight and temperature. Outside the table the nearest edge is used.</p>
              </React.Fragment>
            )}
          </div>
        </div>
      </div>
    </React.Fragment>
  );
}

Object.assign(window, { FeedTablesView, ftStore, ftParseCsv, ftCsv, ftLookup });
