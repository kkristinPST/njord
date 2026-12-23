// trends.jsx — Trends/Analytics: parameter catalog, pen store, send-to-trend wiring,
// and the multi-series trend chart. Loaded after dialogs.jsx (uses window.genTrend).
//
// A "pen" is one plotted parameter: { id, name, tag, unit, base, amp, color, group, hidden }.
// njSendToTrend(idOrTag, meta?) adds a pen + navigates to Analytics. Any element carrying
// data-trend (+ optional data-trend-name/unit/val/group) becomes a clickable send-to-trends hit
// via a single delegated listener — see below.

// curated categorical pen palette (reads as data series, not status)
const TREND_PALETTE = [1, 2, 3, 4, 5, 6, 7, 8].map((i) => "var(--chart-" + i + ")"); // tokens.css, per theme
// pens saved before the palette became tokens keep their slot: old hex -> the token at the same index
const TREND_OLD_HEX = ["#00AEEE", "#7C5CFC", "#00C483", "#E0529C", "#0E7490", "#F2A900", "#EF6C4D", "#5C646F"];
// colours picked in the old pen-details picker (hex, some of them status hues) → nearest chart token
const TREND_PICK_HEX = { "#1E3A8A": "var(--chart-7)", "#FBA100": "var(--chart-5)", "#F53E39": "var(--chart-3)", "#8B5CF6": "var(--chart-2)" };
function njPenColor(c) { const u = String(c || "").toUpperCase(); const i = TREND_OLD_HEX.indexOf(u); return i >= 0 ? TREND_PALETTE[i] : TREND_PICK_HEX[u] || c; }

// owner of the seeded Trend Groups. Ownership of anything created is the SESSION user
// (tgMe), so a viewer ("Viewer") owns nothing and the next person to sign in owns their own.
const NJ_CURRENT_USER = "E. Sørensen";
function tgMe() { return window.njSessionUser ? njSessionUser() : NJ_CURRENT_USER; }

// well-known parameters across the facility — tag is the canonical id
const TREND_CATALOG = [
  // Fish Tank
  { tag: "DPT1-FT0-OT1",  name: "O₂ saturation",      unit: "%",    base: 93.1,  amp: 2.6,  group: "Fish Tank" },
  { tag: "DPT1-FT0-LT1",  name: "Water level",        unit: "cm",   base: 176,   amp: 6,    group: "Fish Tank" },
  { tag: "DPT1-FT0-TT1",  name: "Temperature",        unit: "°C",   base: 12.5,  amp: 0.5,  group: "Fish Tank" },
  // Pump Sump
  { tag: "DPT1-SMP0-QT3", name: "pH 1",               unit: "pH",   base: 6.9,   amp: 0.18, group: "Pump Sump" },
  { tag: "DPT1-SMP0-QT4", name: "pH 2",               unit: "pH",   base: 6.7,   amp: 0.18, group: "Pump Sump" },
  { tag: "DPT1-SMP0-QT1", name: "CO₂ in sump",        unit: "mg/L", base: 6.8,   amp: 1.1,  group: "Pump Sump" },
  { tag: "DPT1-SMP0-QT2", name: "O₂ saturation",      unit: "%",    base: 95.2,  amp: 2.2,  group: "Pump Sump" },
  { tag: "DPT1-SMP0-LT1", name: "Sump level",         unit: "cm",   base: 191,   amp: 7,    group: "Pump Sump" },
  { tag: "DPT1-SMP0-PT1", name: "Total pressure",     unit: "bar",  base: 2.0,   amp: 0.12, group: "Pump Sump" },
  // RAS / biofilter / drum filter
  { tag: "DPT1-AEB0-BL1", name: "Biofilter blower",   unit: "Hz",   base: 42,    amp: 4,    group: "RAS" },
  { tag: "DPT1-FIL0-DP1", name: "Drum filter ΔP",     unit: "bar",  base: 0.03,  amp: 0.012,group: "RAS" },
  { tag: "DPT1-FIL0-LT1", name: "Level before filter",unit: "cm",   base: 59,    amp: 4,    group: "RAS" },
  // CO₂ stripper / oxygenation
  { tag: "DPT1-STR0-FAN", name: "CO₂ fan activity",   unit: "Hz",   base: 49,    amp: 5,    group: "CO₂ Stripper" },
  { tag: "DPT1-STR1-PT1", name: "Stripping vacuum",   unit: "mbar", base: -44.4, amp: 4,    group: "CO₂ Stripper" },
  { tag: "DPT1-DOX0-OT1", name: "Cone O₂ saturation", unit: "%",    base: 87.9,  amp: 3,    group: "Oxygenation" },
  { tag: "DPT1-DOX1-PT1", name: "Cone pressure",      unit: "bar",  base: 2.0,   amp: 0.1,  group: "Oxygenation" },
  // Water treatment
  { tag: "WT0-FT1",       name: "Intake flow",        unit: "L/s",  base: 91.6,  amp: 6,    group: "Water Treatment" },
  { tag: "WT0-TT1",       name: "Intake water temp",  unit: "°C",   base: 6.2,   amp: 0.4,  group: "Water Treatment" },
  { tag: "WT0-FT2",       name: "Make-up flow",       unit: "L/s",  base: 4.0,   amp: 0.6,  group: "Water Treatment" },
  // Energy + feeding
  { tag: "DPT1-EP0-PWR",  name: "Power · DPT1",       unit: "kW",   base: 53.9,  amp: 8,    group: "Energy" },
  { tag: "DPT1-FEED-RATE",name: "Feed rate",          unit: "kg/h", base: 40.9,  amp: 5,    group: "Feeding" },
];
njBlank(TREND_CATALOG); // empty-site demo (lib/empty-site.js)
const TREND_BY_TAG = {};
TREND_CATALOG.forEach((c) => { TREND_BY_TAG[c.tag] = c; });

// deterministic hash → seed
function trendSeed(s) {
  let h = 0;
  for (let i = 0; i < (s || "").length; i++) h = (h * 31 + s.charCodeAt(i)) % 9973;
  return (h % 100) / 13;
}
// points-per-range
const TREND_RANGES = { "1h": 60, "6h": 72, "24h": 96, "7d": 84 };
const RANGE_HOURS = { "1h": 1, "6h": 6, "24h": 24, "7d": 168 };
// sampling intervals for the explicit date-range picker
// "auto" = fit the window (the old fixed per-range point counts). Any other choice is a real
// RESOLUTION: how often a datapoint is generated inside the window, so 24 h at a 1 h interval
// draws 24 buckets per pen — and it now applies to the quick presets too, not only a custom range.
const INTERVALS = [
  { k: "auto", label: "Auto (fit window)", ms: null },
  { k: "1m", label: "1 minute", ms: 60000 },
  { k: "5m", label: "5 minutes", ms: 5 * 60000 },
  { k: "15m", label: "15 minutes", ms: 15 * 60000 },
  { k: "1h", label: "1 hour", ms: 3600000 },
  { k: "6h", label: "6 hours", ms: 6 * 3600000 },
  { k: "12h", label: "12 hours", ms: 12 * 3600000 },
  { k: "1d", label: "1 day", ms: 24 * 3600000 },
  { k: "1w", label: "1 week", ms: 7 * 24 * 3600000 },
  { k: "1mo", label: "1 month", ms: 30 * 24 * 3600000 },
];
const INTERVAL_MS = INTERVALS.reduce((o, i) => { if (i.ms) o[i.k] = i.ms; return o; }, {});
// points across a window at the chosen interval. Capped: past ~2 000 samples the SVG path is
// denser than the screen and nothing is gained. `ivMs` null (auto) falls back to `fit`.
function trendPointCount(spanMs, interval, fit) {
  const ivMs = INTERVAL_MS[interval];
  if (!ivMs) return fit;
  // 24 h at a 1 h interval is 24 points, not 25 — an interval names the buckets in the window.
  // Clamping for very long ranges is the backend's job; the cap here only protects the SVG.
  return Math.max(2, Math.min(2000, Math.round(spanMs / ivMs)));
}
// GUI-only flags the backend acts on. Accumulate flow integrates a rate into a volume; the unit
// picked here is the unit of the SOURCE rate, and the plotted series becomes m³.
const TREND_ACCUM = [
  { k: "", label: "Off" }, { k: "m3h", label: "m³/h" }, { k: "m3min", label: "m³/min" },
  { k: "lh", label: "l/h" }, { k: "lmin", label: "l/min" },
];
const TREND_AGG = [
  { k: "last", label: "Last value" }, { k: "avg", label: "Average" },
  { k: "min", label: "Minimum" }, { k: "max", label: "Maximum" },
];
// the pen colour picker offers the chart palette only (tokens, so pens follow the theme)
const TREND_COLORS = [
  { k: "var(--chart-1)", label: "Blue" }, { k: "var(--chart-2)", label: "Violet" }, { k: "var(--chart-3)", label: "Magenta" },
  { k: "var(--chart-4)", label: "Teal" }, { k: "var(--chart-5)", label: "Brown" }, { k: "var(--chart-6)", label: "Grey" },
  { k: "var(--chart-7)", label: "Indigo" }, { k: "var(--chart-8)", label: "Purple" },
];
// focus-window presets (minutes each side of the alarm timestamp)
const FOCUS_WINDOWS = [15, 30, 60, 180];
function fmtClock(ts) { const d = new Date(ts); const p = (n) => String(n).padStart(2, "0"); return p(d.getHours()) + ":" + p(d.getMinutes()); }
function fmtDayClock(ts) { return njFmtDayTime(ts); }
function fmtFullTs(ts) { return njFmtDateTime(ts, true); }
function njNow() { return window.NJ_NOW || Date.now(); }
// absolute timestamp axis label, granularity chosen from the visible span
function fmtAxis(ts, span) {
  const d = new Date(ts); const p = (n) => String(n).padStart(2, "0");
  if (span <= 26 * 3600000) return p(d.getHours()) + ":" + p(d.getMinutes());
  if (span <= 8 * 24 * 3600000) return njFmtDayTime(ts);
  return p(d.getDate()) + "." + p(d.getMonth() + 1) + "." + String(d.getFullYear()).slice(2);
}
function njDownloadFile(name, mime, content) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 3000);
}

// ---- real export files ----
// CSV, and a genuine Excel .xlsx: an Office Open XML workbook packed in an uncompressed ("stored")
// zip, written here so no library is needed. Numbers stay numbers; text is an inline string.
// table = { cols: [header...], rows: [[cell...]...] }
const NJ_CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function njCrc32(bytes) { let c = 0xFFFFFFFF; for (let i = 0; i < bytes.length; i++) c = NJ_CRC[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
function njZipStore(files) {                         // files: [{ name, data: Uint8Array }]
  const enc = new TextEncoder(), parts = [], central = []; let off = 0;
  const u16 = (v) => [v & 0xFF, (v >>> 8) & 0xFF], u32 = (v) => [v & 0xFF, (v >>> 8) & 0xFF, (v >>> 16) & 0xFF, (v >>> 24) & 0xFF];
  files.forEach((f) => {
    const name = enc.encode(f.name), crc = njCrc32(f.data), sz = f.data.length;
    const head = [].concat(u32(0x04034b50), u16(20), u16(0x0800), u16(0), u16(0), u16(0x21), u32(crc), u32(sz), u32(sz), u16(name.length), u16(0));
    parts.push(new Uint8Array(head), name, f.data);
    central.push([].concat(u32(0x02014b50), u16(20), u16(20), u16(0x0800), u16(0), u16(0), u16(0x21), u32(crc), u32(sz), u32(sz), u16(name.length), u16(0), u16(0), u16(0), u16(0), u32(0), u32(off)), name);
    off += head.length + name.length + sz;
  });
  let cdSize = 0; const cd = [];
  for (let i = 0; i < central.length; i += 2) { const a = new Uint8Array(central[i]); cd.push(a, central[i + 1]); cdSize += a.length + central[i + 1].length; }
  const end = new Uint8Array([].concat(u32(0x06054b50), u16(0), u16(0), u16(files.length), u16(files.length), u32(cdSize), u32(off), u16(0)));
  return new Blob(parts.concat(cd, [end]), { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
}
function njXmlEsc(s) { return String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, ""); }
function njXlsxBlob(table, sheetName) {
  const colName = (i) => { let s = ""; i++; while (i) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };
  const cell = (v, r, c, bold) => {
    const ref = colName(c) + (r + 1);
    if (typeof v === "number" && isFinite(v)) return '<c r="' + ref + '"><v>' + v + "</v></c>";
    if (v == null || v === "") return "";
    return '<c r="' + ref + '" t="inlineStr"' + (bold ? ' s="1"' : "") + "><is><t xml:space=\"preserve\">" + njXmlEsc(v) + "</t></is></c>";
  };
  const all = [table.cols].concat(table.rows);
  const sheet = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>' +
    all.map((row, r) => '<row r="' + (r + 1) + '">' + row.map((v, c) => cell(v, r, c, r === 0)).join("") + "</row>").join("") + "</sheetData></worksheet>";
  const nm = njXmlEsc((sheetName || "NJORD").replace(/[\\\/?*\[\]:]/g, " ").slice(0, 31) || "NJORD");
  const enc = new TextEncoder(), f = (name, s) => ({ name, data: enc.encode(s) });
  return njZipStore([
    f("[Content_Types].xml", '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>'),
    f("_rels/.rels", '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'),
    f("xl/workbook.xml", '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="' + nm + '" sheetId="1" r:id="rId1"/></sheets></workbook>'),
    f("xl/_rels/workbook.xml.rels", '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>'),
    f("xl/styles.xml", '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="1"><fill><patternFill patternType="none"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="2"><xf fontId="0"/><xf fontId="1" applyFont="1"/></cellXfs></styleSheet>'),
    f("xl/worksheets/sheet1.xml", sheet),
  ]);
}
function njCsv(table) {
  const esc = (v) => { const s = v == null ? "" : String(v); return /[",\n;]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  return "﻿" + [table.cols].concat(table.rows).map((r) => r.map(esc).join(",")).join("\r\n") + "\r\n";
}
// a number in a cell stays a number in Excel: "12.5 %" -> 12.5 is left as text on purpose (units),
// but a plain "12.5" or "1 234" becomes a number
function njCellVal(s) { const t = String(s == null ? "" : s).trim(); const n = t.replace(/\s/g, "").replace(",", "."); return /^-?\d+(\.\d+)?$/.test(n) ? Number(n) : t; }
// read an on-screen <table> (thead + tbody) into { cols, rows }
function njTableFromDom(tbl) {
  if (!tbl) return null;
  const txt = (el) => (el.innerText || "").replace(/\s+/g, " ").trim();
  const head = tbl.tHead && tbl.tHead.rows.length ? [...tbl.tHead.rows[tbl.tHead.rows.length - 1].cells] : [];
  const keep = head.map((c) => !!txt(c) || !c.querySelector(".cbx"));
  const cols = head.map(txt).filter((_, i) => keep[i] && txt(head[i]));
  const idx = head.map((c, i) => (txt(c) ? i : -1)).filter((i) => i >= 0);
  const rows = [...(tbl.tBodies[0] ? tbl.tBodies[0].rows : [])].filter((r) => r.cells.length > 1 && !r.querySelector(".nj-empty"))
    .map((r) => idx.map((i) => (r.cells[i] ? njCellVal(txt(r.cells[i])) : "")));
  return cols.length ? { cols, rows } : null;
}
function njExportTable(table, base, fmt) {
  const day = (window.njFmtTs ? new Date(window.njClockNow ? njClockNow() : Date.now()) : new Date());
  const stamp = day.getFullYear() + "-" + String(day.getMonth() + 1).padStart(2, "0") + "-" + String(day.getDate()).padStart(2, "0");
  const name = (base || "njord-export").replace(/[^\w\- .·]+/g, "").replace(/\s+/g, "-").replace(/·/g, "").replace(/-+/g, "-").toLowerCase() + "-" + stamp;
  if (fmt === "csv") njDownloadFile(name + ".csv", "text/csv;charset=utf-8", njCsv(table));
  else {
    const url = URL.createObjectURL(njXlsxBlob(table, base)); const a = document.createElement("a");
    a.href = url; a.download = name + ".xlsx"; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 3000);
  }
  return name + (fmt === "csv" ? ".csv" : ".xlsx");
}

// ── a shape per pen, so lines are told apart without colour (colour-blind safe) ──
// Dotted already means manual readings and dashed means estimate / limit, so pens differ by a
// marker shape instead: drawn a few times along the line, at its end, and in the pen list.
const NJ_PEN_SHAPES = ["circle", "square", "triangle", "diamond", "tri-down", "plus"];
function njPenShape(pen) {
  const list = (window.trendStore && trendStore.pens) || [];
  let i = list.findIndex((p) => p.id === pen.id);
  if (i < 0) { i = 0; for (const ch of String(pen.id || pen.tag || "")) i = (i * 31 + ch.charCodeAt(0)) >>> 0; }
  return NJ_PEN_SHAPES[i % NJ_PEN_SHAPES.length];
}
function NjPenMark({ shape, cx, cy, r = 3.6, color, fill }) {
  const f = fill || color, k = r * 1.1;
  if (shape === "square") return <rect x={cx - k} y={cy - k} width={k * 2} height={k * 2} fill={f} stroke={color} strokeWidth="1.2" />;
  if (shape === "triangle") return <path d={`M${cx},${cy - k * 1.2} L${cx + k * 1.15},${cy + k * 0.9} L${cx - k * 1.15},${cy + k * 0.9} Z`} fill={f} stroke={color} strokeWidth="1.2" strokeLinejoin="round" />;
  if (shape === "tri-down") return <path d={`M${cx},${cy + k * 1.2} L${cx + k * 1.15},${cy - k * 0.9} L${cx - k * 1.15},${cy - k * 0.9} Z`} fill={f} stroke={color} strokeWidth="1.2" strokeLinejoin="round" />;
  if (shape === "diamond") return <path d={`M${cx},${cy - k * 1.3} L${cx + k * 1.3},${cy} L${cx},${cy + k * 1.3} L${cx - k * 1.3},${cy} Z`} fill={f} stroke={color} strokeWidth="1.2" />;
  if (shape === "plus") return <path d={`M${cx - k * 1.2},${cy} H${cx + k * 1.2} M${cx},${cy - k * 1.2} V${cy + k * 1.2}`} stroke={color} strokeWidth="2.2" strokeLinecap="round" />;
  return <circle cx={cx} cy={cy} r={r} fill={f} stroke={color} strokeWidth="1.2" />;
}
// the pen's swatch in lists and legends: its colour AND its shape
function NjPenSwatch({ pen, color, size = 12 }) {
  const c = color || pen.color;
  return <svg className="nj-pen-sw" width={size} height={size} viewBox="0 0 12 12" aria-hidden="true"><NjPenMark shape={njPenShape(pen)} cx={6} cy={6} r={3.4} color={c} /></svg>;
}

function trendXLabels(range) {
  return ({
    "1h": ["−60 min", "−40 min", "−20 min", "now"],
    "6h": ["−6 h", "−4 h", "−2 h", "now"],
    "24h": ["−24 h", "−16 h", "−8 h", "now"],
    "7d": ["−7 d", "−5 d", "−3 d", "now"],
  })[range] || ["", "", "", "now"];
}
// build a deterministic series for a pen at a given range
function trendSeries(pen, range) {
  const n = TREND_RANGES[range] || 72;
  const gen = window.genTrend || ((seed, base, amp, m) => { const o = []; for (let i = 0; i < m; i++) o.push(base + Math.sin(i / m * 6.28 + seed) * amp * 0.5); return o; });
  return gen(trendSeed(pen.tag + range), pen.base, pen.amp, n);
}

// ── time-based sampling (so alarm markers align to the wall clock) ──
// deterministic wandering value of a pen at an absolute time
function penNoise(pen, tMs) {
  const k = tMs / 60000; const s = trendSeed(pen.tag || pen.name || "");
  return pen.amp * (0.42 * Math.sin(k * 0.021 + s) + 0.26 * Math.sin(k * 0.053 + s * 1.7)
    + 0.16 * Math.sin(k * 0.17 + s * 2.3) + 0.10 * Math.sin(k * 0.61 + s * 3.1));
}
function penValueAt(pen, tMs) { return pen.base + penNoise(pen, tMs); }
// value when this pen is the trigger of a focused alarm: drifts from the safe side
// and crosses the threshold exactly at the alarm timestamp (logistic ramp).
function eventValueAt(pen, tMs, ev) {
  const safe = pen.base, thr = ev.thr;
  const scale = Math.max(ev.windowMs / 5, 30000);
  const s = 1 / (1 + Math.exp(-(tMs - ev.centerTs) / scale)); // 0 before → 0.5 at center → 1 after
  const end = 2 * thr - safe; // symmetric so the line is exactly at thr at the center
  return safe + (end - safe) * s + penNoise(pen, tMs) * 0.45;
}
// build a { xMin, xMax, n, mode, ... } view from the store state.
// A drag-zoom narrows the BASE view (range / custom / focus) to an absolute sub-window and
// re-samples it at full density: zooming asks the historian for finer data, it does not just
// magnify the coarse line. `base` carries the outer window for the overview strip.
function viewFromStore(store) {
  const base = viewBaseFromStore(store);
  const z = store.zoom;
  if (!z) return base;
  const xMin = Math.max(base.xMin, z.xMin), xMax = Math.min(base.xMax, z.xMax);
  if (xMax - xMin < 60000) return base;
  const n = Math.max(base.n, trendPointCount(xMax - xMin, store.interval, 120));
  return { ...base, xMin, xMax, n, zoomed: true, base: { xMin: base.xMin, xMax: base.xMax, n: base.n }, baseSpan: base.xMax - base.xMin };
}
function viewBaseFromStore(store) {
  if (store.centerTs) {
    const w = (store.windowMin || 30) * 60000;
    // never sample the future: an alarm from the last few minutes would otherwise draw a
    // made-up line past NOW. The window slides back to end at now; the event stays marked.
    const xMax = Math.min(store.centerTs + w, njNow());
    return { mode: "focus", xMin: xMax - 2 * w, xMax, n: 121,
      centerTs: store.centerTs, windowMin: store.windowMin || 30, focusEvent: store.focusEvent };
  }
  const h = RANGE_HOURS[store.range] || 6;
  // explicit date range (Start / End / Interval) takes precedence over the quick preset
  if (store.customRange && store.startTs != null && store.endTs != null) {
    let xMin = store.startTs, xMx = store.endTs;
    if (xMx <= xMin) xMx = xMin + 3600000;
    if (store.dynamic) { const span = xMx - xMin; xMx = njNow(); xMin = xMx - span; }
    const n = trendPointCount(xMx - xMin, store.interval, 96);
    return { mode: "range", xMin, xMax: xMx, n, range: store.range, custom: true, interval: store.interval };
  }
  const off = store.rangeOffset || 0;
  const xMax = njNow() - off;
  const xMin = xMax - h * 3600000;
  return { mode: "range", xMin, xMax, n: trendPointCount(xMax - xMin, store.interval, TREND_RANGES[store.range] || 72),
    range: store.range, offset: off, interval: store.interval };
}
// Alarm limits per signal, from RAS_LIMITS — the per-signal limit registry with correct units and
// both bounds. NOT from the alarm register: that keys on the QT measurement scheme, which is not
// the id the trend pens carry, so every join missed and every line fell off-scale.
// The pens now carry the QT scheme too, so the tag keys RAS_LIMITS directly — no alias.
let TREND_LIMITS = null;
function njTagLimits(tag) {
  const reg = window.RAS_LIMITS;
  if (!reg) return [];                                   // ras-dock.jsx not loaded yet — don't cache
  if (!TREND_LIMITS) {
    TREND_LIMITS = {};
    Object.keys(reg).forEach((grp) => {
      (reg[grp].blocks || []).forEach((b) => {
        if (!b.tag) return;
        const out = [];
        ["hihi", "hi", "lo", "lolo"].forEach((k) => { if (b[k] != null) out.push({ value: b[k], kind: k, unit: b.u }); });
        if (out.length) TREND_LIMITS[b.tag] = out;
      });
    });
  }
  // The limit registry covers only part of the plant; the alarm register knows every analog
  // alarm's threshold. Merge both so a trended value shows its limits wherever an alarm exists.
  // The register wins on conflict (it is what actually fired), and a registry level that
  // contradicts it (H above HH, L below LL) is dropped rather than drawn upside down.
  const out = (TREND_LIMITS[tag] || []).slice();
  const rows = (window.alarmHub && window.alarmHub.rows) || [];
  rows.forEach((a) => {
    if (!a.meas || a.meas.tag !== tag || !a.meas.thr || a.meas.thr.value == null) return;
    const k = a.meas.thr.kind, v = a.meas.thr.value;
    const i = out.findIndex((l) => l.kind === k);
    if (i >= 0) out[i] = { ...out[i], value: v }; else out.push({ value: v, kind: k, unit: a.meas.unit });
  });
  const val = (k) => (out.find((l) => l.kind === k) || {}).value;
  return out.filter((l) => {
    if (l.kind === "hi" && val("hihi") != null && l.value >= val("hihi")) return false;
    if (l.kind === "lo" && val("lolo") != null && l.value <= val("lolo")) return false;
    return true;
  });
}
// sample one pen across a view → [{ t, v }]
// Accumulate flow: the pen's source is a RATE, so the plotted series is its running integral in
// m³ — the backend owns the real integration; this is the same shape so the chart reads true.
const TREND_ACCUM_FACTOR = { m3h: 1 / 3600000, m3min: 1 / 60000, lh: 1 / 3600000000, lmin: 1 / 60000000 };
function trendAccumulate(pts, unitKey) {
  const f = TREND_ACCUM_FACTOR[unitKey];
  if (!f || pts.length < 2) return pts;
  let acc = 0;
  return pts.map((p, i) => {
    if (i > 0) acc += Math.max(0, p.v) * (p.t - pts[i - 1].t) * f;
    return { t: p.t, v: acc };
  });
}
// least-squares fit over the window, drawn dashed — the legacy estimation line. Backend math in
// production; the GUI's job is the per-pen on/off and drawing it.
function trendFit(pts) {
  if (pts.length < 3) return null;
  const n = pts.length, t0 = pts[0].t;
  let sx = 0, sy = 0, sxx = 0, sxy = 0;
  pts.forEach((p) => { const x = (p.t - t0) / 60000; sx += x; sy += p.v; sxx += x * x; sxy += x * p.v; });
  const d = n * sxx - sx * sx;
  if (Math.abs(d) < 1e-9) return null;
  const m = (n * sxy - sx * sy) / d, b = (sy - m * sx) / n;
  return { at: (t) => b + m * ((t - t0) / 60000) };
}
// ── manual data-entry pens: real readings, never a synthesised curve ──
// A manual tag has one reading a day at best. Drawing it as a continuous signal invents data,
// and a window with no reading in it is a normal state, not an error: return [] and let the
// chart and pen row say so. Data-entry timestamps are "dd.mm.yyyy, hh:mm".
function njManualTag(pen) {
  const st = window.deStore; if (!st || !pen) return null;
  if (!pen.manual && pen.group !== "Manual") return null;
  st.load && st.load();
  const tags = st.tags || [];
  return tags.find((t) => t.id === pen.manual) || (!pen.manual ? tags.find((t) => t.name === pen.name) : null) || null;
}
function njManualTs(s) {
  const m = /^(\d{2})\.(\d{2})\.(\d{4}),?\s*(\d{2}):(\d{2})/.exec(s || ""); if (!m) return null;
  return new Date(+m[3], +m[2] - 1, +m[1], +m[4], +m[5]).getTime();
}
function njManualReadings(pen) {
  const t = njManualTag(pen); if (!t) return null;
  return (t.history || []).map((h) => ({ t: njManualTs(h.ts), v: parseFloat(h.value) }))
    .filter((p) => p.t != null && isFinite(p.v) && p.t <= njNow()).sort((a, b) => a.t - b.t);
}
// the latest value a pen row should show: last sample in view, else (manual) the last reading
// ever taken, else null — never a fabricated 0.
function njPenCurrent(pen, pts) {
  if (pts && pts.length) return pts[pts.length - 1].v;
  const r = njManualReadings(pen);
  return r && r.length ? r[r.length - 1].v : null;
}
function njPenLastReadingTs(pen) {
  const r = njManualReadings(pen);
  return r && r.length ? r[r.length - 1].t : null;
}
// ── data gaps: periods the historian holds NO samples for (comms loss, sensor off-line) ──
// Demo fixture, minutes relative to the demo clock. A gap is drawn as a gap — the line breaks,
// the focused pen's gap is shaded and labelled, the crosshair says "no data" — and is never
// bridged by interpolation. Joining across a hole is what makes a trend "lie" (Kim: interpolation
// is sometimes wrong). In production the backend reports the gaps; the GUI only draws them.
const TREND_GAP_DEFS = {
  "DPT1-SMP0-QT3": [[-160, 35]],
  "DPT1-SMP0-QT4": [[-1260, 95], [-112, 14]],
  "DPT1-FT0-OT1": [[-600, 50]],
};
let TREND_GAP_ANCHOR = null;
function njPenGaps(pen) {
  const defs = TREND_GAP_DEFS[pen && (pen.tag || pen.id)]; if (!defs) return [];
  if (TREND_GAP_ANCHOR == null) TREND_GAP_ANCHOR = njNow();
  return defs.map(([off, dur]) => [TREND_GAP_ANCHOR + off * 60000, TREND_GAP_ANCHOR + (off + dur) * 60000]);
}
function njInGap(gaps, t) { return !!(gaps && gaps.some((g) => t > g[0] && t < g[1])); }
// true when a gap sits between two consecutive samples → the path must break there
function njGapBetween(gaps, a, b) { return !!(gaps && gaps.some((g) => g[0] < b && g[1] > a)); }
function seriesForView(pen, view) {
  const man = njManualReadings(pen);
  if (man) return man.filter((p) => p.t >= view.xMin && p.t <= view.xMax);
  const n = view.n, span = view.xMax - view.xMin;
  const ev = (view.focusEvent && view.focusEvent.penId === pen.id)
    ? { centerTs: view.focusEvent.centerTs, thr: view.focusEvent.thr, windowMs: (view.baseSpan || span) / 2 } : null;
  const gaps = njPenGaps(pen).filter((g) => g[1] > view.xMin && g[0] < view.xMax)
    .map((g) => [Math.max(g[0], view.xMin), Math.min(g[1], view.xMax)]);
  let pts = [];
  for (let i = 0; i < n; i++) {
    const t = view.xMin + (i / (n - 1)) * span;
    if (njInGap(gaps, t)) continue;
    pts.push({ t, v: ev ? eventValueAt(pen, t, ev) : penValueAt(pen, t) });
  }
  // the line ends AT the gap edges, not at the nearest coarse sample — at 24 h one sample is
  // 15 min, so a 14-min gap would otherwise fall between samples and never show
  gaps.forEach((g) => [g[0], g[1]].forEach((t) => {
    if (t > view.xMin && t < view.xMax) pts.push({ t, v: ev ? eventValueAt(pen, t, ev) : penValueAt(pen, t) });
  }));
  pts.sort((a, b) => a.t - b.t);
  if (pen.accum) pts = trendAccumulate(pts, pen.accum);
  pts.gaps = gaps;
  return pts;
}
// alarm markers visible on the plotted pens within a view.
// Strict 1:1 — an analog alarm marks ONLY the pen whose tag is its measured value.
// Discrete alarms (no measured value) surface as context markers on same-equipment pens.
function markersForView(pens, view) {
  const rows = (window.alarmHub && window.alarmHub.rows) || [];
  const vis = pens.filter((p) => !p.hidden);
  const out = [];
  const seen = new Set();
  rows.forEach((a) => {
    const ts = window.alarmTs(a);
    if (ts == null || ts < view.xMin || ts > view.xMax) return;
    const mtag = window.alarmMeasTag(a);
    let host = null, discrete = false;
    if (mtag) host = vis.find((p) => p.tag === mtag);
    if (!host && !mtag) { const eq = window.alarmEquip(a.tag); host = eq && vis.find((p) => window.alarmEquip(p.tag) === eq); discrete = true; }
    if (!host || seen.has(a.id)) return;
    seen.add(a.id);
    out.push({ id: a.id, ts, level: a.level, penId: host.id, penColor: host.color, discrete, alarm: a });
  });
  return out.sort((x, y) => x.ts - y.ts);
}

// ── pen store (persisted) ──
const TREND_LS = "nj_trend_pens_v1";
function loadPens() {
  try { const r = JSON.parse(localStorage.getItem(TREND_LS)); if (Array.isArray(r) && r.length) return r.map((p) => ({ ...p, color: njPenColor(p.color) })); } catch (e) {}
  // sensible defaults so the workspace isn't empty on first visit
  return ["DPT1-FT0-OT1", "DPT1-SMP0-QT3"].filter((t) => TREND_BY_TAG[t]).map((t, i) => makePen(TREND_BY_TAG[t], i));
}
function makePen(cat, colorIdx) {
  return { id: cat.tag, tag: cat.tag, name: cat.name, unit: cat.unit, base: cat.base, amp: cat.amp,
           group: cat.group, color: TREND_PALETTE[colorIdx % TREND_PALETTE.length], hidden: false };
}
const trendStore = {
  pens: loadPens(),
  range: "6h",
  rangeOffset: 0,      // ms back from now for the quick-range window (prev/next paging)
  interval: "auto",
  dynamic: true,
  customRange: false,
  startTs: null,
  endTs: null,
  focus: null,
  centerTs: null,       // when set → chart is in focus mode, centered on this timestamp
  windowMin: 30,        // ± minutes around centerTs
  showMarkers: true,    // render alarm markers on the timeline
  axisMode: (function () { try { return localStorage.getItem("nj_trend_axis_v1") === "separate" ? "separate" : "focus"; } catch (e) { return "focus"; } })(),
  focusEvent: null,     // { alarmId, penId, centerTs, thr, kind, level } — chart overlay for the investigated alarm
  focusAlarm: null,     // the full alarm object being investigated (may be a lite/historical row)
  eventTimeline: null,  // alarm object when investigating a DISCRETE alarm (no analog value)
  zoom: null,           // { xMin, xMax } absolute sub-window of the base view (drag-to-zoom)
  zoomStack: [],        // previous zoom levels — double-click / Back steps out one level
  zoomTo(a, b) {
    let lo = Math.min(a, b), hi = Math.max(a, b);
    if (hi - lo < 120000) { const c = (lo + hi) / 2; lo = c - 60000; hi = c + 60000; }   // 2 min floor
    this.zoomStack = this.zoomStack.concat([this.zoom]).slice(-12);
    this.zoom = { xMin: lo, xMax: hi }; this.emit();
  },
  zoomOut() { if (!this.zoom) return; this.zoom = this.zoomStack.length ? this.zoomStack[this.zoomStack.length - 1] : null; this.zoomStack = this.zoomStack.slice(0, -1); this.emit(); },
  zoomReset() { if (!this.zoom) return; this.zoom = null; this.zoomStack = []; this.emit(); },
  // drag the band in the overview strip — a pan, not a new zoom level
  zoomPan(xMin, xMax) { this.zoom = { xMin, xMax }; this.emit(); },
  // Wheel and keyboard zoom. Continuous, so it reshapes the CURRENT zoom level instead of
  // stacking one per wheel notch (twelve notches would otherwise take twelve Backs to undo).
  // Kept inside the base window, never under the 2 min floor; widening to the whole base
  // window simply drops the zoom.
  zoomView(lo, hi) {
    const b = viewBaseFromStore(this), bs = b.xMax - b.xMin;
    let span = hi - lo;
    if (span >= bs * 0.98) { this.zoomReset(); return; }
    span = Math.max(120000, span);
    lo = Math.max(b.xMin, Math.min(lo, b.xMax - span));
    if (!this.zoom) this.zoomStack = [];
    this.zoom = { xMin: lo, xMax: lo + span }; this.emit();
  },
  // shift the zoomed span by a fraction of itself (arrow keys, sideways wheel); no-op at full range
  zoomShift(frac) {
    if (!this.zoom) return;
    const b = viewBaseFromStore(this), span = this.zoom.xMax - this.zoom.xMin;
    const lo = Math.max(b.xMin, Math.min(this.zoom.xMin + span * frac, b.xMax - span));
    this.zoomPan(lo, lo + span);
  },
  dropZoom() { this.zoom = null; this.zoomStack = []; },
  subs: new Set(),
  sub(fn) { this.subs.add(fn); return () => this.subs.delete(fn); },
  emit() { this.persist(); this.subs.forEach((f) => f()); },
  persist() { try { localStorage.setItem(TREND_LS, JSON.stringify(this.pens)); } catch (e) {} },
  nextColor() {
    const used = new Set(this.pens.map((p) => p.color));
    return TREND_PALETTE.find((c) => !used.has(c)) || TREND_PALETTE[this.pens.length % TREND_PALETTE.length];
  },
  // ── undo stack for signal-set changes (session-only, 12 steps)
  hist: [],
  snap(label) {
    this.hist = this.hist.slice(-11).concat({ label, pens: this.pens.map((p) => ({ ...p })), focus: this.focus, axisSel: (this.axisSel || []).slice() });
  },
  undo() {
    const s = this.hist.pop(); if (!s) return null;
    this.pens = s.pens; this.focus = s.focus; this.axisSel = s.axisSel;
    try { localStorage.setItem("nj_trend_axissel_v1", JSON.stringify(this.axisSel)); } catch (e) {}
    this.emit();
    return s.label;
  },
  // An explicit axis selection only ever means "these, out of what is plotted". It persists
  // across sessions, so a pick for a pen that is NOT currently plotted lies dormant (picked
  // resolves empty → automatic, every pen gets an axis) and then detonates the moment that
  // pen is plotted again: it becomes the sole explicit pick and every other axis disappears.
  // Prune to the plotted set on every mutation, and carry a newly added pen INTO an existing
  // selection — adding a signal is a request to see it, never a request to hide the rest.
  syncAxisSel(addId) {
    const live = new Set(this.pens.map((p) => p.id));
    const before = (this.axisSel || []);
    let next = before.filter((id) => live.has(id));
    // Pruning ALONE reproduces the bug: a 7-id selection with one plotted pen prunes to a
    // 1-id selection, which is a perfectly valid explicit pick and hides the other four
    // axes. A selection whose other members are gone is not a selection — fall back to
    // automatic whenever anything had to be dropped.
    if (next.length !== before.length) next = [];
    if (addId && next.length && !next.includes(addId)) next = next.concat(addId);
    if (next.length === this.pens.length) next = [];   // "all of them" IS automatic
    this.axisSel = next;
    try { localStorage.setItem("nj_trend_axissel_v1", JSON.stringify(next)); } catch (e) {}
  },
  add(pen) {
    if (this.pens.some((p) => p.id === pen.id)) { this.focus = pen.id; this.emit(); return; }
    this.snap("add " + (pen.name || pen.tag));
    this.pens = [...this.pens, { ...pen, color: pen.color || this.nextColor() }];
    this.focus = pen.id;
    this.syncAxisSel(pen.id);
    this.emit();
  },
  remove(id) { this.snap("remove signal"); this.pens = this.pens.filter((p) => p.id !== id); if (this.focus === id) this.focus = null; this.syncAxisSel(); this.emit(); },
  // replace the entire working pen set (used when a saved Trend Group is loaded).
  // Colors are reassigned deterministically from the palette so the set reads cleanly.
  setPens(pens) {
    this.snap("load signal set");
    this.loadedGroup = null;
    const seen = new Set();
    this.pens = (pens || [])
      .filter((p) => { if (seen.has(p.id)) return false; seen.add(p.id); return true; })
      .map((p, i) => ({ ...p, color: TREND_PALETTE[i % TREND_PALETTE.length], hidden: !!p.hidden }));
    this.focus = null;
    this.syncAxisSel();
    this.clearFocus(); // emits
  },
  toggle(id) { this.snap("show/hide signal"); this.pens = this.pens.map((p) => p.id === id ? { ...p, hidden: !p.hidden } : p); this.emit(); },
  // show ONE pen and hide the rest (reversible via the undo stack) — the "clean view" an
  // operator wants when a trend was opened from an alarm into an already-busy pen set.
  solo(id) { this.snap("show only one signal"); this.pens = this.pens.map((p) => ({ ...p, hidden: p.id !== id })); this.emit(); },
  // Open on ONE object's signals (a fish tank): add the ones missing, hide the rest of the working
  // set (kept, one Undo away) and give each unit its own axis, so % and cm never share a scale.
  showSet(pens, label) {
    if (!pens || !pens.length) return;
    this.snap(label || "show signal set");
    const ids = pens.map((p) => p.id);
    let next = this.pens.map((p) => ({ ...p, hidden: !ids.includes(p.id) }));
    pens.forEach((p) => {
      if (next.some((x) => x.id === p.id)) return;
      const used = new Set(next.map((x) => x.color));
      next = next.concat({ ...p, hidden: false, color: TREND_PALETTE.find((c) => !used.has(c)) || TREND_PALETTE[next.length % TREND_PALETTE.length] });
    });
    this.pens = next;
    this.focus = ids[0];
    this.axisSel = [];
    try { localStorage.setItem("nj_trend_axissel_v1", "[]"); } catch (e) {}
    if (new Set(pens.map((p) => p.unit || "")).size > 1) this.setAxisMode("separate");
    this.clearFocus(); // emits
  },
  // ── per-pen vertical scale (legacy pen table: Range Min / Range Max / Dyn. Scale) ──
  // Turning Dynamic off without a range yet seeds it from the pen's own operating band, so the
  // operator never lands on an empty plot.
  setPenDyn(id, dyn) {
    this.snap("scale mode");
    this.pens = this.pens.map((p) => {
      if (p.id !== id) return p;
      if (dyn) return { ...p, dyn: true };
      const rMin = p.rMin != null ? p.rMin : Math.round((p.base - p.amp) * 10) / 10;
      const rMax = p.rMax != null ? p.rMax : Math.round((p.base + p.amp) * 10) / 10;
      return { ...p, dyn: false, rMin, rMax };
    });
    this.emit();
  },
  setPenRange(id, rMin, rMax) {
    this.pens = this.pens.map((p) => p.id === id ? { ...p, rMin, rMax, dyn: false } : p);
    this.emit();
  },
  setFocus(id) { this.focus = this.focus === id ? null : id; this.emit(); },
  // explicit per-signal axis picks (separate-axis mode). Empty = automatic (focused pen first).
  axisSel: (() => { try { return JSON.parse(localStorage.getItem("nj_trend_axissel_v1")) || []; } catch (e) { return []; } })(),
  // `on` + `shownIds` come from what the picker RENDERED, so the first click always
  // acts on the visible state (axisSel may still be empty = automatic selection).
  toggleAxisPen(id, max, on, shownIds) {
    this.snap("axis change");
    const base = (shownIds && shownIds.length ? shownIds : this.axisSel).slice();
    let next = on ? base.filter((x) => x !== id) : (base.includes(id) ? base : base.concat(id));
    if (max && next.length > max) next = next.slice(next.length - max);
    this.axisSel = next;
    try { localStorage.setItem("nj_trend_axissel_v1", JSON.stringify(next)); } catch (e) {}
    this.emit();
  },
  setRange(r) { this.dropZoom(); this.range = r; this.rangeOffset = 0; this.customRange = false; this.centerTs = null; this.focusEvent = null; this.eventTimeline = null; this.emit(); },
  prevWindow() { this.dropZoom(); const h = RANGE_HOURS[this.range] || 6; this.rangeOffset = (this.rangeOffset || 0) + h * 3600000; this.emit(); },
  nextWindow() { this.dropZoom(); const h = RANGE_HOURS[this.range] || 6; this.rangeOffset = Math.max(0, (this.rangeOffset || 0) - h * 3600000); this.emit(); },
  setInterval(iv) { this.interval = iv; this.emit(); },
  setDynamic(b) { this.dynamic = b; this.emit(); },
  setCustomRange(startTs, endTs, interval, dynamic) {
    this.dropZoom();
    this.startTs = startTs; this.endTs = endTs;
    if (interval) this.interval = interval;
    if (dynamic != null) this.dynamic = dynamic;
    this.customRange = true; this.centerTs = null; this.focusEvent = null; this.eventTimeline = null; this.emit();
  },
  // one write for every pen field the details dialog owns (name, colour, decimals, aggregate,
  // accumulate-flow unit, estimation line). Range/dyn keep their own setters.
  setPen(id, patch) {
    this.pens = this.pens.map((p) => (p.id === id ? { ...p, ...patch } : p));
    this.emit();
  },
  toggleMarkers() { this.showMarkers = !this.showMarkers; this.emit(); },
  setAxisMode(m) { this.axisMode = m; try { localStorage.setItem("nj_trend_axis_v1", m); } catch (e) {} this.emit(); },
  setWindowMin(m) { this.dropZoom(); this.windowMin = m; this.emit(); },
  // center the timeline on an alarm event (analog: also carries the crossed threshold)
  centerOn(alarm) {
    const ts = window.alarmTs(alarm); if (ts == null) return;
    this.dropZoom();
    this.centerTs = ts;
    this.focusAlarm = alarm;
    if (window.alarmIsAnalog(alarm)) {
      this.focus = alarm.meas.tag;
      // ensure the alarm's measured pen is visible (un-hide if the operator toggled it off)
      this.pens = this.pens.map((p) => p.id === alarm.meas.tag ? { ...p, hidden: false } : p);
      this.focusEvent = { alarmId: alarm.id, penId: alarm.meas.tag, centerTs: ts,
        thr: alarm.meas.thr.value, kind: alarm.meas.thr.kind, level: alarm.level };
      this.eventTimeline = null;
    } else {
      this.focusEvent = null;
      this.eventTimeline = alarm;
    }
    this.showMarkers = true;
    this.emit();
  },
  clearFocus() { this.dropZoom(); this.centerTs = null; this.focusEvent = null; this.eventTimeline = null; this.focusAlarm = null; this.emit(); },
  clear() { this.snap("clear signals"); this.pens = []; this.focus = null; this.loadedGroup = null; this.clearFocus(); },
  // the Trend Group last loaded — { id, name, ids[] }. Shown as a quiet label beside the chart
  // title; reads "modified" once the plotted set no longer matches it. Not persisted.
  loadedGroup: null,
};
function useTrends() {
  const [, force] = React.useReducer((x) => x + 1, 0);
  React.useEffect(() => trendStore.sub(force), []);
  return trendStore;
}

// resolve an id/tag/meta to a pen object
function resolveTrendPen(idOrTag, meta) {
  const cat = TREND_BY_TAG[idOrTag];
  if (cat) return makePen(cat, trendStore.pens.length);
  // ad-hoc: build from supplied meta (data-trend-* attrs or {name,unit,value,group})
  meta = meta || {};
  const val = parseFloat(meta.value);
  const base = isFinite(val) ? val : 50;
  const amp = Math.max(Math.abs(base) * 0.06, 0.4);
  const name = meta.name || idOrTag;
  return { id: idOrTag, tag: meta.tag || idOrTag, name, unit: meta.unit || "", base, amp, manual: meta.manual || undefined,
           group: meta.group || "Ad-hoc", color: trendStore.nextColor(), hidden: false };
}
// public: add a parameter to the trend register and surface a subtle, dismissible
// toast. It does NOT open the Trends window — operators send as many parameters as
// they like (one toast each), then open the floating Trends window explicitly from
// the top-bar "Trends" button (or the toast's "Trends" link).
function njSendToTrend(idOrTag, meta) {
  const pen = resolveTrendPen(idOrTag, meta);
  const fresh = !trendStore.pens.some((p) => p.id === pen.id);
  trendStore.add(pen);
  njTrendToast(trendStore.pens.find((p) => p.id === pen.id) || pen, fresh, meta && meta.onOpen);
}

// build a pen from an alarm's measured-value linkage
function alarmMeasPen(alarm) {
  const m = alarm.meas;
  return { id: m.tag, tag: m.tag, name: m.name, unit: m.unit, base: m.base, amp: m.amp,
    group: m.group || "Alarm", color: trendStore.nextColor(), hidden: false };
}
// resolve any alarm-like row to its analog meas — falling back to the register when a
// lite row (e.g. a Historical event) carries only a tag.
function resolveAlarmMeas(alarm) {
  if (window.alarmIsAnalog(alarm)) return alarm;
  const rows = (window.alarmHub && window.alarmHub.rows) || [];
  const match = rows.find((r) => r.tag && r.tag === alarm.tag && window.alarmIsAnalog(r));
  if (match) return Object.assign({}, alarm, { meas: match.meas });
  return alarm; // discrete
}

// ── FROM AN ALARM → the trend, centered on the event (the core investigation entry) ──
// Same contract as every other Send to Trends: the pen is ADDED to the working set (never
// clears), the page does not change, and the standard trend toast offers Open Trends.
// When a trend surface is already on screen (floating window open, or on Analytics) no toast.
function njInvestigateAlarm(alarm) {
  const a = resolveAlarmMeas(alarm);
  let pen = null, fresh = true;
  if (window.alarmIsAnalog(a)) {
    fresh = !trendStore.pens.some((p) => p.id === a.meas.tag);
    if (fresh) trendStore.add(alarmMeasPen(a));
    pen = trendStore.pens.find((p) => p.id === a.meas.tag);
  }
  trendStore.centerOn(a);
  // From an alarm the operator wants the trend now, not a "sent to Trends" toast: open the window.
  if (window.__njRoute === "analytics") return;
  if (window.trendWin) { window.trendWin.show(); return; }
  njTrendToast(pen || { name: a.alarm || a.tag || "Alarm", color: "var(--slate-400)" }, fresh);
}

// ── FROM A TREND MARKER (or a status banner) → the alarm's row in the list (highlighted) ──
// Holds an array of ids so a single alarm or a whole group can be highlighted at once.
const alarmHighlight = { ids: [], subs: new Set(),
  sub(fn) { this.subs.add(fn); return () => this.subs.delete(fn); },
  setMany(ids) { this.ids = ids || []; this.subs.forEach((f) => f()); this._t && clearTimeout(this._t); this._t = setTimeout(() => { this.ids = []; this.subs.forEach((f) => f()); }, 6000); if (this.ids.length) this.reveal(); },
  // the highlighted row may be far down the list: once it renders, scroll it to the middle of
  // the view (only if it is not fully visible already)
  reveal() {
    let n = 0; this._r && clearInterval(this._r);
    this._r = setInterval(() => {
      const r = document.querySelector("tr.row-hl, .row-hl");
      if (r || ++n > 25) {
        clearInterval(this._r);
        if (!r) return;
        const b = r.getBoundingClientRect(), vh = window.innerHeight || 800;
        if (b.top < 120 || b.bottom > vh - 20) r.scrollIntoView({ block: "center", behavior: "smooth" });
      }
    }, 80);
  },
  set(id) { this.setMany(id ? [id] : []); } };
function useAlarmHighlight() {
  const [, force] = React.useReducer((x) => x + 1, 0);
  React.useEffect(() => alarmHighlight.sub(force), []);
  return alarmHighlight.ids;
}
function njGoAlarm(alarm) {
  const active = window.isActiveAlarm && window.isActiveAlarm(alarm);
  const tab = active ? "Active" : (alarm.supp === "blocked" || alarm.supp === "oos") ? "Deactivated" : "All alarms";
  alarmHighlight.setMany([alarm.id]);
  if (window.__njGoAlarms) window.__njGoAlarms(tab, null);
}
// highlight several alarm rows at once (used by the system status banner's "View in alarms").
function njGoAlarmRows(alarms) {
  const list = (alarms || []).filter(Boolean);
  if (!list.length) { if (window.__njGoAlarms) window.__njGoAlarms("Active", null); return; }
  const anyActive = list.some((a) => window.isActiveAlarm && window.isActiveAlarm(a));
  const anyDeact = list.some((a) => a.supp === "blocked" || a.supp === "oos");
  const tab = anyActive ? "Active" : anyDeact ? "Deactivated" : "All alarms";
  alarmHighlight.setMany(list.map((a) => a.id));
  if (window.__njGoAlarms) window.__njGoAlarms(tab, null);
}

// ── generic feedback toast (for stub actions: export, report, save…) ──
function njToast(message, linkLabel, onLink) {
  let host = document.getElementById("nj-toast-host");
  if (!host) {
    host = document.createElement("div"); host.id = "nj-toast-host"; host.className = "nj-toast-host";
    // permanently-mounted polite live region, so a screen reader announces the toast that is
    // inserted into it. A region created at the same moment as its content is not announced.
    host.setAttribute("role", "status"); host.setAttribute("aria-live", "polite");
    document.body.appendChild(host);
  }
  const el = document.createElement("div"); el.className = "nj-toast";
  const txt = document.createElement("div"); txt.className = "nj-toast-txt"; txt.textContent = message;
  el.appendChild(txt);
  // a link with nothing behind it is a lie: require BOTH the label and a handler
  if (linkLabel && onLink) {
    const link = document.createElement("button"); link.className = "nj-toast-link"; link.type = "button"; link.textContent = linkLabel;
    txt.appendChild(document.createTextNode(" ")); txt.appendChild(link);
    link.addEventListener("click", () => { close(); if (onLink) onLink(); });
  }
  const x = document.createElement("button"); x.className = "nj-toast-x"; x.type = "button"; x.setAttribute("aria-label", "Dismiss");
  x.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M5 5l14 14M19 5L5 19"/></svg>';
  el.appendChild(x); host.appendChild(el);
  // an actionable toast holds longer — Undo has to survive the moment of "wait, no" (mobile uses 6s)
  let t = setTimeout(close, linkLabel ? 6000 : 4200);
  function close() { clearTimeout(t); el.classList.add("out"); setTimeout(() => el.remove(), 260); }
  x.addEventListener("click", close);
  el.addEventListener("mouseenter", () => clearTimeout(t));
  el.addEventListener("mouseleave", () => { t = setTimeout(close, 1800); });
}

// ── reusable Export button with a CSV / Excel format picker ──
const EXP_FORMATS = [
  { k: "csv", label: "CSV (.csv)", sub: "Comma-separated values", icon: "file-text" },
  { k: "xlsx", label: "Excel (.xlsx)", sub: "Microsoft Excel workbook", icon: "sheet" },
];
// A real download. `data` returns { cols, rows }; without it the menu exports the table shown in
// its own card (what you see is what you get). `name` is the file name base. It used to only
// toast "Download started" and produce nothing.
function ExportMenu({ label = "Download", icon = "download", primary, disabled, btnClass, align = "right", data, name }) {
  const wrapRef = React.useRef(null);
  const [open, setOpen] = React.useState(false);
  const cls = btnClass || ("btn " + (primary ? "btn-primary" : "btn-secondary"));
  React.useEffect(() => {
    if (!open) return;
    const wrap = wrapRef.current;
    const first = wrap && wrap.querySelector(".exp-item");
    if (first) first.focus();
    const onKey = (e) => {
      if (e.key !== "Escape") return;
      e.stopPropagation(); setOpen(false);
      const b = wrap && wrap.querySelector("button"); if (b) b.focus();
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [open]);
  const pick = (fmt) => {
    setOpen(false);
    let table = data ? data() : null;
    if (!table) {
      // the nearest table: walk up from the button until an ancestor holds one
      let el = wrapRef.current, t = null;
      while (el && !t) { t = el.querySelector("table"); el = el.parentElement; }
      table = njTableFromDom(t);
    }
    if (!table || !table.rows.length) { njToast("Nothing to download · the table is empty"); return; }
    const file = njExportTable(table, name || "njord-export", fmt);
    njToast("Downloaded " + table.rows.length.toLocaleString("nb-NO") + " row" + (table.rows.length === 1 ? "" : "s") + " · " + file);
  };
  return (
    <div className="exp-menu" ref={wrapRef}>
      <button className={cls} disabled={disabled} onClick={() => (open || !window.njGate || njGate("Analytics", "Export Trend Data", "download data")) && setOpen((o) => !o)} aria-haspopup="true" aria-expanded={open}
        {...(window.njGateProps && !open ? njGateProps("Analytics", "Export Trend Data", "download data", () => (!window.njGate || njGate("Analytics", "Export Trend Data", "download data")) && setOpen(true), disabled) : {})}>
        <Icon name={icon} size={btnClass ? 14 : 16} /> {label} <Icon name="chevron-down" size={14} />
      </button>
      {open && (
        <React.Fragment>
          <div className="exp-scrim" onClick={() => setOpen(false)} />
          <div className={"exp-pop" + (align === "left" ? " exp-left" : "")} role="group" aria-label="Download as">
            <div className="exp-pop-h">Download as</div>
            {EXP_FORMATS.map((f) => (
              <button key={f.k} className="exp-item" onClick={() => pick(f.k)}>
                <Icon name={f.icon} size={16} color="var(--slate-500)" />
                <span className="exp-item-t">{f.label}<span className="exp-item-s">{f.sub}</span></span>
              </button>
            ))}
          </div>
        </React.Fragment>
      )}
    </div>
  );
}
Object.assign(window, { ExportMenu, njExportTable, njTableFromDom, njXlsxBlob, njCsv });

// ── subtle "sent to Trends" toast (vanilla DOM, auto-dismiss, opens the Trends window, close button) ──
// ── subtle "sent to Trends" toast — coalesces when several signals are sent in quick
// succession (shows a running count) instead of stacking a wall of toasts ──
let _njTrendToast = null;
// onOpen (optional): what "Open Trends" does instead of opening the working set as it is
function njTrendToast(pen, fresh, onOpen) {
  let host = document.getElementById("nj-toast-host");
  // same host as njToast, with the same polite live region (a trend toast first must not silence later toasts)
  if (!host) { host = document.createElement("div"); host.id = "nj-toast-host"; host.className = "nj-toast-host"; host.setAttribute("role", "status"); host.setAttribute("aria-live", "polite"); document.body.appendChild(host); }

  // coalesce into the live trend toast if one is still on screen
  if (_njTrendToast && _njTrendToast.el.isConnected && !_njTrendToast.el.classList.contains("out")) {
    const s = _njTrendToast;
    s.count += 1;
    s.dot.style.background = pen.color;
    s.strong.textContent = pen.name;
    s.onOpen = onOpen || null;
    s.tail.textContent = ` + ${s.count - 1} more sent to Trends `;
    s.arm();
    return;
  }

  const el = document.createElement("div");
  el.className = "nj-toast";
  const dot = document.createElement("span"); dot.className = "nj-toast-dot"; dot.style.background = pen.color;
  const txt = document.createElement("div"); txt.className = "nj-toast-txt";
  const strong = document.createElement("b"); strong.textContent = pen.name;
  const tail = document.createTextNode(fresh === false ? " already in Trends " : " sent to Trends ");
  const link = document.createElement("button"); link.className = "nj-toast-link"; link.type = "button"; link.textContent = "Open Trends";
  txt.appendChild(strong); txt.appendChild(tail); txt.appendChild(link);
  const x = document.createElement("button"); x.className = "nj-toast-x"; x.type = "button"; x.setAttribute("aria-label", "Dismiss");
  x.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M5 5l14 14M19 5L5 19"/></svg>';
  el.appendChild(dot); el.appendChild(txt); el.appendChild(x);
  host.appendChild(el);

  const state = { el, dot, strong, tail: null, count: 1, timer: null, onOpen: onOpen || null };
  // tail here is a text node; expose a settable wrapper for coalescing
  state.tail = { set textContent(v) { tail.textContent = v; } };
  function close() { clearTimeout(state.timer); el.classList.add("out"); setTimeout(() => el.remove(), 260); if (_njTrendToast === state) _njTrendToast = null; }
  state.arm = () => { clearTimeout(state.timer); state.timer = setTimeout(close, 4200); };
  state.arm();
  x.addEventListener("click", close);
  link.addEventListener("click", () => { close(); if (state.onOpen) state.onOpen(); else if (window.openTrendWindow) window.openTrendWindow(); else if (window.__njNavigate) window.__njNavigate("analytics"); });
  el.addEventListener("mouseenter", () => clearTimeout(state.timer));
  el.addEventListener("mouseleave", () => { state.timer = setTimeout(close, 1800); });
  _njTrendToast = state;
}

// ── explicit "send to trends" affordance — a small icon button placed next to a readout ──
// It reflects register state: once the parameter is in Trends the button reads "on" and a
// second click takes it back out again (so repeat clicks can never stack duplicates).
function TrendBtn({ id, name, unit, value, group, tag, title, className, manual, onOpen }) {
  useTrends();
  const penId = (TREND_BY_TAG[id] && TREND_BY_TAG[id].tag) || id;
  const on = trendStore.pens.some((p) => p.id === penId);
  return (
    <button type="button" className={"trend-btn" + (on ? " on" : "") + (className ? " " + className : "")}
      aria-pressed={on}
      title={on ? (name || "Value") + " is in Trends · click to remove" : (title || ("Send " + (name || "value") + " to Trends"))}
      onClick={(e) => { e.stopPropagation(); e.preventDefault();
        if (on) { trendStore.remove(penId); njToast((name || "Parameter") + " removed from Trends"); }
        else njSendToTrend(id, { name, unit, value, group, tag, manual, onOpen }); }}>
      <Icon name="line-chart" size={14} />
    </button>
  );
}

// Width of a piece of SVG text, in the chart's own user units, as the stylesheet draws it.
// The hover readout used to cut signal names at a fixed character count, which says nothing
// about how wide they are: a name of wide letters still ran into its value ("Backwash pump
// filter 1…0.16 Hz"). A hidden SVG text with the same class is measured instead, so theme
// fonts and text size are honoured. Cached, because the readout re-renders on every mouse move.
const _njTW = { el: null, cache: new Map() };
function njSvgTextW(str, cls) {
  if (!str) return 0;
  if (!_njTW.el || !document.body.contains(_njTW.el)) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("aria-hidden", "true");
    svg.style.cssText = "position:absolute;left:-9999px;top:0;width:10px;height:10px;visibility:hidden;pointer-events:none";
    const t = document.createElementNS("http://www.w3.org/2000/svg", "text");
    svg.appendChild(t); document.body.appendChild(svg); _njTW.el = svg;
  }
  const root = document.documentElement;
  const key = (root.getAttribute("data-theme") || "") + "|" + root.style.cssText + "|" + root.className + "|" + cls + "|" + str;
  let w = _njTW.cache.get(key);
  if (w == null) {
    const t = _njTW.el.firstChild;
    t.setAttribute("class", cls); t.textContent = str;
    w = t.getComputedTextLength();
    if (_njTW.cache.size > 600) _njTW.cache.clear();
    _njTW.cache.set(key, w);
  }
  return w;
}
// the longest start of `str` (plus an ellipsis) that fits `maxW`
function njSvgFit(str, cls, maxW) {
  str = String(str || "");
  if (njSvgTextW(str, cls) <= maxW) return str;
  let lo = 0, hi = str.length;
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (njSvgTextW(str.slice(0, mid).trimEnd() + "…", cls) <= maxW) lo = mid; else hi = mid - 1; }
  return lo ? str.slice(0, lo).trimEnd() + "…" : "…";
}

// interpolate a sampled series [{t,v}] at time t
function valAt(pts, t) {
  if (!pts.length) return 0;
  if (t <= pts[0].t) return pts[0].v;
  if (t >= pts[pts.length - 1].t) return pts[pts.length - 1].v;
  for (let i = 1; i < pts.length; i++) {
    if (t <= pts[i].t) { const a = pts[i - 1], b = pts[i]; const f = (t - a.t) / (b.t - a.t || 1); return a.v + (b.v - a.v) * f; }
  }
  return pts[pts.length - 1].v;
}

// The axis cap is viewport-dependent (see MultiTrendChart) and must be read, never re-typed:
// the pen-details dialog and the in-chart picker have to agree on the same number.
function njAxisMax(w) { const x = w || (typeof window !== "undefined" ? window.innerWidth : 1600); return x >= 1500 ? 10 : x >= 1180 ? 7 : 5; }
// ── zoom bar: shown only while zoomed. Names the zoomed span, steps back, and draws the whole
// base window as an overview with the zoomed span marked — drag the band to pan, click
// outside it to move it there. At full range only a one-line hint stays: the wheel and the
// + / − keys are invisible otherwise, and operators asked for them because they did not know.
function TrendZoomBar({ series, view, focus }) {
  const store = useTrends();
  const ref = React.useRef(null);
  const drag = React.useRef(null);
  // step zoom around the middle of what is in view (the chart's own keys zoom around the cursor)
  const stepZoom = (k) => { const c = (view.xMin + view.xMax) / 2, ns = (view.xMax - view.xMin) * k; store.zoomView(c - ns / 2, c + ns / 2); };
  const keys = <span className="tzb-keys" aria-hidden="true"><kbd>+</kbd><kbd>{"−"}</kbd></span>;
  const zoomBtns = (
    <span className="tzb-zoom">
      <button className="btn btn-secondary btn-sm btn-icon" disabled={!view.zoomed} onClick={() => stepZoom(1 / 0.6)} title={"Zoom out (−, or scroll down over the chart)"} aria-label="Zoom out"><Icon name="minus" size={14} /></button>
      <button className="btn btn-secondary btn-sm btn-icon" onClick={() => stepZoom(0.6)} title="Zoom in (+, or scroll up over the chart)" aria-label="Zoom in"><Icon name="plus" size={14} /></button>
    </span>
  );
  if (!view.zoomed || !view.base) return (
    <div className="tzb-hint">
      <span className="tzb-keyhint"><Icon name="zoom-in" size={14} /> Scroll over the chart or press {keys} to zoom · drag across it to zoom to a span</span>
      {zoomBtns}
    </div>
  );
  const b = view.base, bs = b.xMax - b.xMin || 1;
  const vis = (series || []).filter((s) => !s.pen.hidden);
  const fp = vis.find((s) => s.pen.id === focus) || vis[0];
  const bview = { ...view, xMin: b.xMin, xMax: b.xMax, n: 160, zoomed: false };
  const pts = fp ? seriesForView(fp.pen, bview) : [];
  const W = 1000, H = 34;
  let path = "";
  if (pts.length > 1) {
    let mn = Infinity, mx = -Infinity; pts.forEach((p) => { if (p.v < mn) mn = p.v; if (p.v > mx) mx = p.v; });
    if (mn === mx) { mn -= 1; mx += 1; }
    path = pts.map((p, i) => (i === 0 || njGapBetween(pts.gaps, pts[i - 1].t, p.t) ? "M" : "L") + ((p.t - b.xMin) / bs * W).toFixed(1) + "," + (4 + (1 - (p.v - mn) / (mx - mn)) * (H - 8)).toFixed(1)).join(" ");
  }
  const zx = (view.xMin - b.xMin) / bs * W, zw = Math.max(4, (view.xMax - view.xMin) / bs * W);
  const zspan = view.xMax - view.xMin;
  const tAt = (clientX) => { const r = ref.current.getBoundingClientRect(); return b.xMin + Math.min(1, Math.max(0, (clientX - r.left) / r.width)) * bs; };
  const place = (c) => { let lo = c - zspan / 2; lo = Math.max(b.xMin, Math.min(lo, b.xMax - zspan)); store.zoomPan(lo, lo + zspan); };
  const down = (e) => {
    const t = tAt(e.clientX);
    if (t < view.xMin || t > view.xMax) { place(t); }
    drag.current = { t0: t, lo: t < view.xMin || t > view.xMax ? Math.max(b.xMin, Math.min(t - zspan / 2, b.xMax - zspan)) : view.xMin };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const move = (e) => { if (!drag.current) return; let lo = drag.current.lo + (tAt(e.clientX) - drag.current.t0); lo = Math.max(b.xMin, Math.min(lo, b.xMax - zspan)); store.zoomPan(lo, lo + zspan); };
  const up = () => { drag.current = null; };
  const lbl = (zspan > 26 * 3600000 ? fmtDayClock : fmtClock);
  const durM = Math.round(zspan / 60000);
  return (
    <div className="tzb">
      <div className="tzb-head">
        <Icon name="zoom-in" size={14} />
        <span className="tzb-span data">{lbl(view.xMin)} – {lbl(view.xMax)}</span>
        <span className="tzb-dur">{durM < 120 ? durM + " min" : durM < 2880 ? (durM / 60).toFixed(durM < 600 ? 1 : 0) + " h" : Math.round(durM / 1440) + " d"}</span>
        <span className="tzb-sp"></span>
        <span className="tzb-keyhint">Scroll or {keys} to zoom · <span className="tzb-keys"><kbd>{"←"}</kbd><kbd>{"→"}</kbd></span> to pan</span>
        {zoomBtns}
        <button className="btn btn-secondary btn-sm" onClick={() => store.zoomOut()} title="One zoom level back (or double-click the chart)"><Icon name="zoom-out" size={14} /> Back</button>
        <button className="btn btn-secondary btn-sm" onClick={() => store.zoomReset()} title="Show the whole range again"><Icon name="maximize" size={14} /> Full range</button>
      </div>
      <div className="tzb-ov" ref={ref} onPointerDown={down} onPointerMove={move} onPointerUp={up} title="Drag the marked span to pan · click to move it">
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" width="100%" height={H}>
          {(pts.gaps || []).map((g, i) => <rect key={i} x={(g[0] - b.xMin) / bs * W} y="0" width={Math.max(2, (g[1] - g[0]) / bs * W)} height={H} className="mt-gap" />)}
          {path && <path d={path} fill="none" stroke={fp.pen.color} strokeWidth="1.4" vectorEffect="non-scaling-stroke" opacity=".8" />}
          <rect x="0" y="0" width={Math.max(0, zx)} height={H} className="tzb-dim" />
          <rect x={zx + zw} y="0" width={Math.max(0, W - zx - zw)} height={H} className="tzb-dim" />
          <rect x={zx} y="0.5" width={zw} height={H - 1} className="tzb-band" vectorEffect="non-scaling-stroke" />
        </svg>
        <span className="tzb-ov-l data">{fmtAxis(b.xMin, bs)}</span>
        <span className="tzb-ov-r data">{fmtAxis(b.xMax, bs)}</span>
      </div>
    </div>
  );
}

// ── time-based multi-series trend chart with alarm markers, threshold + center overlays.
// series = [{ pen, pts:[{t,v}] }]; view = viewFromStore(...); markers = markersForView(...)
function MultiTrendChart({ series, view, focus, markers = [], showMarkers = true, axisMode = "focus", height = 360, width, onOpenAlarm, onCenterAlarm, onClearFocus, onZoom, onZoomOut }) {
  // Marker popup with actions: { id, flag: DOMRect of the marker's top flag, kbd }. Only a click,
  // tap or Enter opens it. Hovering (or keyboard-focusing) a marker shows the same readout as
  // hovering anywhere else on the plot, with the marker's details on top: a card with buttons
  // that springs open under a passing pointer read as noise, and covered the trace being read.
  const [pop, setPop] = React.useState(null);
  const [hovMk, setHovMk] = React.useState(null);   // id of the marker under the pointer / keyboard focus
  const selId = pop ? pop.id : null;
  const [brush, setBrush] = React.useState(null);   // { a, b } data-time while drag-zooming
  // the chart is one fixed viewBox scaled to its container, so axis count has to answer to the
  // real window width — nothing inside the SVG can know how small it has been drawn
  const [vw, setVw] = React.useState(() => (typeof window !== "undefined" ? window.innerWidth : 1600));
  React.useEffect(() => {
    let raf = 0;
    const on = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => setVw(window.innerWidth)); };
    window.addEventListener("resize", on);
    return () => { window.removeEventListener("resize", on); cancelAnimationFrame(raf); };
  }, []);
  const [hoverT, setHoverT] = React.useState(null);
  const [moreAx, setMoreAx] = React.useState(false);
  const svgRef = React.useRef(null);
  React.useEffect(() => {
    if (!moreAx) return;
    const onKey = (e) => { if (e.key === "Escape") setMoreAx(false); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [moreAx]);
  const SEVm = window.SEV || {};
  const vis = series.filter((s) => !s.pen.hidden && s.pts.length);
  const sepAxes = axisMode === "separate" && vis.length > 1;
  // Ten separate axes, not five: sites asked for it and say they run up to ten pens at once.
  // The gutter width has to come DOWN as the count goes up, or ten × 54px would eat 422 of the
  // 980 viewBox and leave the plot narrower than its own axis furniture. The SVG scales as one
  // unit, so on a narrow screen every gutter shrinks with it — hence the viewport cap: ten axes
  // are legible on a control-room monitor and are not in a half-width window.
  const AXMAX = njAxisMax(vw);
  // `width` (optional) = the container's real px width, so a floating window draws at k=1
  // instead of scaling a 980 viewBox down until the axis labels are unreadable.
  const W = width ? Math.max(420, Math.round(width)) : 980, H = height, padR = 18, padB = 30;
  const span = view.xMax - view.xMin || 1;
  const x = (t) => padL + ((t - view.xMin) / span) * (W - padL - padR);
  // Dynamic scale (default) fits the data in view. A pen with dyn === false plots against the
  // operator's OWN fixed Range min/max — so a boolean pen can be pinned to 0..2 and stop
  // reading as noise, exactly like the legacy pen table's Range Min / Range Max columns.
  // When alarm limits are shown, the FOCUSED pen's scale also opens up far enough to contain its
  // limits — otherwise a healthy signal (the normal case) scales to its own noise and every limit
  // line falls outside the band and never draws. Legacy trends behave the same way.
  const focusId = (vis.find((s) => s.pen.id === focus) || vis[0] || { pen: {} }).pen.id || null;
  const limitsFor = (pen) => (showMarkers && pen && pen.id === focusId && !pen.accum ? njTagLimits(pen.id) : []);
  const norm = (pts, pen) => {
    if (pen && pen.dyn === false && pen.rMin != null && pen.rMax != null && pen.rMax > pen.rMin) return { mn: pen.rMin, mx: pen.rMax };
    let mn = Math.min(...pts.map((p) => p.v)), mx = Math.max(...pts.map((p) => p.v)); if (mn === mx) { mn -= 1; mx += 1; }
    const pad = (mx - mn) * 0.16; mn -= pad; mx += pad;
    limitsFor(pen).forEach((l) => { if (l.value < mn) mn = l.value - (mx - l.value) * 0.06; if (l.value > mx) mx = l.value + (l.value - mn) * 0.06; });
    return { mn, mx }; };
  const yOf = (v, mn, mx) => padT + (1 - (v - mn) / (mx - mn)) * (H - padT - padB);
  const fpen = vis.find((s) => s.pen.id === focus) || vis[0];
  // Gutters are capped — beyond AXMAX the plot area would be eaten by axis furniture.
  // The focused pen always keeps its axis; the rest still plot on their own normalised scale.
  let axisPens = [];
  if (sepAxes) {
    const picked = (trendStore.axisSel || []).filter((id) => vis.some((s) => s.pen.id === id));
    if (picked.length) axisPens = vis.filter((s) => picked.includes(s.pen.id)).slice(0, AXMAX);
    else {
      axisPens = vis.slice(0, AXMAX);
      if (fpen && !axisPens.includes(fpen)) axisPens = [fpen].concat(vis.filter((s) => s !== fpen).slice(0, AXMAX - 1));
    }
  }
  const axisHidden = sepAxes ? vis.length - axisPens.length : 0;
  const nAx = axisPens.length;
  const AXW = nAx <= 5 ? 54 : nAx <= 7 ? 46 : 40;
  const axNarrow = AXW < 50;
  const padT = sepAxes ? 42 : 30;
  const padL = nAx ? 22 + nAx * AXW : 56;
  const fr = fpen ? norm(fpen.pts, fpen.pen) : { mn: 0, mx: 1 };
  // Decimals from the SPAN, not the maximum, once gutters are narrow: a pH axis maxes at ~7 but
  // covers 0.3 of range, and rounding it to whole numbers printed "7 7 7 7 7" — five identical
  // ticks, which is an axis that says nothing. Measured, nothing needed dropping: the widest
  // tight label is 16u in a 40u gutter.
  const decOf = (r) => { const m = Math.abs(r.mx), s = r.mx - r.mn; return axNarrow ? (s < 2 ? 2 : s < 20 ? 1 : 0) : (m < 5 ? 2 : m < 50 ? 1 : 0); };
  const TICKF = [0, 0.25, 0.5, 0.75, 1];
  const rngOf = {}; vis.forEach((s) => { rngOf[s.pen.id] = norm(s.pts, s.pen); });
  const yticks = fpen ? TICKF.map((f) => fr.mn + f * (fr.mx - fr.mn)) : [];
  const dec = fpen ? decOf(fr) : 0;
  const ev = view.focusEvent;
  const now = njNow();
  // the NOW pill sits beside the event flag, not on it: an alarm from the last minutes is
  // already pinned to the right edge (the focus window never runs past now)
  const showNow = now >= view.xMin && now <= view.xMax + 1000 && Math.abs(now - (view.centerTs || -1)) > span * 0.08;

  // x ticks
  let ticks;
  if (view.mode === "focus") ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => ({ x: padL + f * (W - padL - padR), label: fmtClock(view.xMin + f * span) }));
  else { const N = 5; ticks = Array.from({ length: N }, (_, i) => { const f = i / (N - 1); return { x: padL + f * (W - padL - padR), label: fmtAxis(view.xMin + f * span, span) }; }); }

  const sel = markers.find((m) => m.id === selId);
  const thrY = ev && fpen && fpen.pen.id === ev.penId ? yOf(ev.thr, fr.mn, fr.mx) : null;
  // threshold tag goes to the left edge when the event itself sits at the right edge
  const thrX = ev && x(ev.centerTs) > W - padR - 100 ? padL + 4 : W - padR - 66;

  // crosshair readout — value of every visible pen at the hovered instant
  const ptFromEvent = (e) => {
    const svg = e.currentTarget.ownerSVGElement || e.currentTarget;
    const m = svg.getScreenCTM(); if (!m) return null;
    const p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY;
    return p.matrixTransform(m.inverse());
  };
  const tOfEvent = (e) => { const p = ptFromEvent(e); if (!p) return null; const f = (p.x - padL) / (W - padL - padR); return view.xMin + Math.min(1, Math.max(0, f)) * span; };
  const onMove = (e) => {
    const t = tOfEvent(e); if (t == null) return;
    if (brush) { setBrush({ a: brush.a, b: t }); return; }
    setHoverT(t);
  };
  // drag across the plot = zoom to that span; double-click = one level back out
  const onDown = (e) => {
    if (!onZoom || e.button !== 0) return;
    const t = tOfEvent(e); if (t == null) return;
    e.currentTarget.setPointerCapture && e.currentTarget.setPointerCapture(e.pointerId);
    setBrush({ a: t, b: t }); setHoverT(null);
  };
  const onUp = () => {
    if (!brush) return;
    const wpx = Math.abs(x(brush.b) - x(brush.a));
    setBrush(null);
    if (wpx > 8) onZoom(Math.min(brush.a, brush.b), Math.max(brush.a, brush.b));
  };
  // a hovered marker snaps the readout to its own instant and heads it with what it marks
  const hovM = hovMk && !sel && !brush ? markers.find((m) => m.id === hovMk) : null;
  const hT = hovM ? hovM.ts : hoverT;
  let cross = null;
  if (hT != null && !sel && !brush && (vis.length || hovM)) {
    // Two lines per signal: name, then its tag in mono. Operators asked to see the tag wherever a
    // value is trended, and squeezing it beside the name truncated both. Rows are capped to what
    // fits the plot height; the focused pen always makes the cut.
    const RH = 31;
    // with a marker head the box must still fit a short chart (floating window): rows give way first
    const maxRows = hovM ? Math.max(0, Math.floor((H - 12 - 82 - 41) / RH)) : Math.max(3, Math.floor((H - padT - padB - 44) / RH));
    let shown = vis.slice(0, maxRows);
    // a hovered marker's own signal leads (it is the value the alarm is about), else the focused pen
    const lead = (hovM && vis.find((s) => s.pen.id === hovM.penId)) || fpen;
    if (maxRows > 0 && lead && !shown.includes(lead)) shown = [lead].concat(vis.filter((s) => s !== lead).slice(0, maxRows - 1));
    const more = vis.length - shown.length;
    const rows = shown.map((s) => {
      const r = rngOf[s.pen.id], gap = njInGap(s.pts.gaps, hT), v = gap ? null : valAt(s.pts, hT);
      const vs = v == null ? "no data" : v.toFixed(decOf(r)).replace(/^-(0(?:\.0+)?)$/, "$1");
      return { pen: s.pen, v, vs, y: gap ? null : yOf(v, r.mn, r.mx) };
    });
    // marker head: priority badge + time, the alarm text, its tag; then the values as usual
    const head = hovM ? 82 : 32;
    // Name left, value right, measured, never overlapping. The box grows to fit the longest row
    // up to a cap, so short names keep the familiar 268 and only a long one widens it; past the
    // cap the NAME gives way (ellipsis), the value never does. A long unit is cut before it can
    // squeeze the name out (it keeps at most about half the row).
    const PADL = 28, PADR = 14, GAP = 14;
    const bwMax = Math.max(268, Math.min(360, W - padL - padR - 8));
    // the unit is drawn after a no-break space (a plain leading space would collapse)
    const NBSP = String.fromCharCode(160);
    const numCls = (r) => "mt-cross-val" + (r.v == null ? " nodata" : "");
    const valW = (r) => njSvgTextW(r.vs, numCls(r)) + (r.v != null && r.pen.unit ? njSvgTextW(NBSP + r.pen.unit, "mt-cross-val mt-cross-unit") : 0);
    let need = 268;
    rows.forEach((r) => { need = Math.max(need, PADL + PADR + njSvgTextW(r.pen.name, "mt-cross-nm") + GAP + valW(r), PADL + PADR + njSvgTextW(r.pen.tag || "", "mt-cross-tag")); });
    if (hovM) { const a = hovM.alarm || {}; need = Math.max(need, 28 + njSvgTextW(a.alarm || "", "mt-cross-alm")); }
    const bw = Math.ceil(Math.min(bwMax, need));
    const inner = bw - PADL - PADR;
    rows.forEach((r) => {
      const numW = njSvgTextW(r.vs, numCls(r));
      r.unit = r.v != null && r.pen.unit ? NBSP + njSvgFit(r.pen.unit, "mt-cross-val mt-cross-unit", Math.max(24, inner * 0.5 - numW)) : "";
      const avW = numW + (r.unit ? njSvgTextW(r.unit, "mt-cross-val mt-cross-unit") : 0);
      r.nm = njSvgFit(r.pen.name, "mt-cross-nm", inner - GAP - avW);
      r.tag = r.pen.tag ? njSvgFit(r.pen.tag, "mt-cross-tag", inner) : "";
    });
    const bh = head + rows.length * RH + (more > 0 ? 21 : 0) + (hovM ? 20 : 2);
    const cx = x(hT);
    const right = cx < (padL + W - padR) / 2;
    const bx = right ? Math.min(cx + 16, W - padR - bw) : Math.max(padL + 4, cx - 16 - bw);
    cross = { rows, more, RH, head, dots: vis.filter((s) => !njInGap(s.pts.gaps, hT)).map((s) => { const r = rngOf[s.pen.id]; return { id: s.pen.id, color: s.pen.color, y: yOf(valAt(s.pts, hT), r.mn, r.mx) }; }), bw, bh, cx, bx, by: Math.max(6, Math.min(padT + 6, H - padB - bh)) };
  }

  // ── markers: hover / focus = readout, click / tap / Enter = popup with actions ──
  const flagRect = (el) => { const f = el && el.querySelector(".mt-flag"); return (f || el).getBoundingClientRect(); };
  // the marker the chart is centred on (Investigating): pressing it again ends the investigation,
  // the same toggle as pressing its row in "Alarms on these signals" again
  const isCentered = (m) => !!(view.centerTs && Math.abs(view.centerTs - m.ts) < 1000 && (!view.focusEvent || view.focusEvent.alarmId === m.id || !markers.some((o) => o.id === view.focusEvent.alarmId)));
  const mkPress = (m, e, kbd) => {
    e.stopPropagation(); setHovMk(null);
    if (onClearFocus && isCentered(m)) { setPop(null); onClearFocus(); return; }
    const r = flagRect(e.currentTarget), box = svgRef.current.getBoundingClientRect();
    setPop((p) => (p && p.id === m.id ? null : { id: m.id, flag: r, box, kbd: !!kbd, from: e.currentTarget }));
  };
  // the markers can move under a pinned popup (live data, zoom): drop it once its marker is gone
  React.useEffect(() => { if (pop && !markers.some((m) => m.id === pop.id)) setPop(null); });

  // ── wheel + keyboard zoom. Same zoom as drag-to-zoom and the zoom bar (trendStore.zoom). ──
  // The wheel only zooms while the pointer is over the PLOT itself: over the axes, the legend or
  // the rest of the page it scrolls as it always did, so a page never gets stuck on a chart.
  const live = React.useRef({});
  live.current = { view, span, padL, padT, padB, W, H, padR, hoverT, zoomable: !!onZoom };
  React.useEffect(() => {
    const svg = svgRef.current; if (!svg) return;
    const onWheel = (e) => {
      const c = live.current; if (!c.zoomable) return;
      const m = svg.getScreenCTM(); if (!m) return;
      const pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY;
      const p = pt.matrixTransform(m.inverse());
      if (p.x < c.padL || p.x > c.W - c.padR || p.y < c.padT - 20 || p.y > c.H - c.padB) return;
      // at full range there is nothing to zoom out of: let a downward scroll move the page on
      if (!c.view.zoomed && e.deltaY > 0 && Math.abs(e.deltaY) >= Math.abs(e.deltaX) && !e.ctrlKey) return;
      e.preventDefault();
      // sideways scroll (trackpad) pans a zoomed chart; vertical zooms around the cursor's time
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) { trendStore.zoomShift(e.deltaX / 800); return; }
      const dy = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY;
      const k = Math.min(2, Math.max(0.5, Math.exp(dy * 0.0016)));
      const f = (p.x - c.padL) / (c.W - c.padL - c.padR), t = c.view.xMin + f * c.span, ns = c.span * k;
      trendStore.zoomView(t - f * ns, t - f * ns + ns);
    };
    svg.addEventListener("wheel", onWheel, { passive: false });
    return () => svg.removeEventListener("wheel", onWheel);
  }, []);
  // + / = zoom in, - zoom out, 0 full range, arrows pan. Around the hovered time when there is
  // one, else the middle. Only while the chart has keyboard focus (click it, or Tab to it).
  const onKey = (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === "Escape" && pop) { setPop(null); return; }
    if (!onZoom || e.target !== e.currentTarget) return;
    const c = view, t = hoverT != null ? hoverT : (c.xMin + c.xMax) / 2, f = (t - c.xMin) / span;
    const zoomBy = (k) => { const ns = span * k; trendStore.zoomView(t - f * ns, t - f * ns + ns); };
    if (e.key === "+" || e.key === "=" || e.key === "Add") zoomBy(0.6);
    else if (e.key === "-" || e.key === "_" || e.key === "Subtract") zoomBy(1 / 0.6);
    else if (e.key === "0") trendStore.zoomReset();
    else if (e.key === "ArrowLeft") trendStore.zoomShift(-0.25);
    else if (e.key === "ArrowRight") trendStore.zoomShift(0.25);
    else return;
    e.preventDefault();
  };
  const zoomHint = "Scroll or press + / − to zoom, drag across a span to zoom to it" + (view.zoomed ? ", ← → to pan, double-click or 0 to zoom out" : "");

  return (
    <React.Fragment>
    {sepAxes && vis.length > 1 && moreAx && <MtAxisPop anchor={svgRef} vis={vis} axisPens={axisPens} max={AXMAX} onClose={() => setMoreAx(false)} />}
    <svg ref={svgRef} className="mtrend" viewBox={`0 0 ${W} ${H}`} role={onZoom ? "application" : "img"} aria-roledescription="trend chart"
      aria-label={"Trend chart" + (onZoom ? ". " + zoomHint : "")} tabIndex={onZoom ? 0 : undefined} onKeyDown={onKey}
      preserveAspectRatio="xMidYMid meet" onClick={() => setPop(null)}>
      {/* horizontal gridlines — 5 evenly spaced, shared by every pen's own scale */}
      {yticks.map((t, i) => (
        <line key={"y" + i} x1={padL} y1={yOf(t, fr.mn, fr.mx)} x2={W - padR} y2={yOf(t, fr.mn, fr.mx)} stroke="var(--slate-100)" strokeWidth="1" />
      ))}

      {/* Y scales — one gutter per pen in separate-axis mode, else the focused pen only */}
      {axisPens.length ? axisPens.map((s, i) => {
        const r = rngOf[s.pen.id], d = decOf(r), gr = 22 + (i + 1) * AXW;
        const dim = fpen && s.pen.id !== fpen.pen.id;
        return (
          <g key={"ax" + s.pen.id} opacity={dim ? 0.85 : 1}>
            <title>{s.pen.name + (s.pen.tag ? " · " + s.pen.tag : "") + " · " + s.pen.unit}</title>
            <line x1={gr - 4} y1={padT} x2={gr - 4} y2={H - padB} stroke={s.pen.color} strokeWidth={dim ? 1.5 : 2.5} />
            <rect x={gr - 9} y={padT - 13} width="11" height={dim ? 2.5 : 3.5} rx="1.5" fill={s.pen.color} />
            {TICKF.map((f, k) => (
              <text key={k} className={"mt-ylbl mt-ylbl-sep" + (axNarrow ? " mt-ylbl-tight" : "")} x={gr - 12} y={yOf(r.mn + f * (r.mx - r.mn), r.mn, r.mx) + 3} textAnchor="end">{(r.mn + f * (r.mx - r.mn)).toFixed(d)}</text>
            ))}
            <text className="mt-yaxname" x={gr - 12} y={padT - 21} textAnchor="end">{s.pen.unit}</text>
          </g>
        );
      }) : (
        <g>
          {yticks.map((t, i) => (
            <text key={"yl" + i} className="mt-ylbl" x={padL - 9} y={yOf(t, fr.mn, fr.mx) + 3} textAnchor="end" fill={fpen ? fpen.pen.color : "var(--slate-400)"}>{t.toFixed(dec)}</text>
          ))}
          {fpen && <text className="mt-yunit" x={padL - 9} y={padT - 6} textAnchor="end" fill={fpen.pen.color}>{fpen.pen.unit}</text>}
        </g>
      )}

      {sepAxes && vis.length > 1 && (
        <g onClick={(e) => { e.stopPropagation(); setMoreAx(!moreAx); }} role="button" aria-expanded={moreAx}
          aria-label={"axes " + axisPens.length + "/" + vis.length + ": choose which signals get their own axis"} {...njActivate(() => setMoreAx(!moreAx))}>
          <rect x={4} y={H - padB + 2} width={padL - 10} height="16" rx="4" fill="transparent" style={{ cursor: "pointer" }} />
          <text className={"mt-yaxmore" + (moreAx ? " on" : "")} x={padL - 12} y={H - padB + 14} textAnchor="end">axes {axisPens.length}/{vis.length}</text>
        </g>
      )}

      {/* vertical time gridlines */}
      {ticks.map((t, i) => (
        <line key={"vx" + i} x1={t.x} y1={padT} x2={t.x} y2={H - padB} stroke="var(--slate-100)" strokeWidth="1" strokeDasharray={i === 0 || i === ticks.length - 1 ? "0" : "2 5"} />
      ))}

      {/* threshold line (focused analog event) */}
      {thrY != null && (
        <g>
          <line x1={padL} y1={thrY} x2={W - padR} y2={thrY} stroke="var(--critical)" strokeWidth="1.4" strokeDasharray="5 4" opacity="0.85" />
          <rect x={thrX} y={thrY - 17} width="66" height="15" rx="3" fill="var(--critical)" />
          <text x={thrX + 33} y={thrY - 6} textAnchor="middle" className="mt-thr">{(window.THR_LABEL[ev.kind] || "LIM") + " " + ev.thr}</text>
        </g>
      )}

      {/* now line + label */}
      {showNow && (() => {
        const nx = Math.min(W - padR - 20, Math.max(padL + 20, x(now)));
        // an alarm from the last minutes puts its flag right where the pill sits, and the two
        // covered each other; the pill then drops to the foot of the line instead
        const crowd = showMarkers && markers.some((m) => Math.abs(x(m.ts) - nx) < 36);
        const py = crowd ? H - padB - 19 : padT - 15;
        return (
          <g pointerEvents="none">
            <line x1={x(now)} y1={padT - 4} x2={x(now)} y2={H - padB} stroke="var(--primary)" strokeWidth="1.25" strokeDasharray="3 3" opacity="0.75" />
            <rect x={nx - 20} y={py} width="40" height="15" rx="7.5" fill="var(--primary)" />
            <text x={nx} y={py + 11} textAnchor="middle" className="mt-nowpill">NOW</text>
          </g>
        );
      })()}

      {/* center line (the alarm moment) */}
      {view.centerTs && view.centerTs > view.xMin && view.centerTs < view.xMax && (
        <g>
          <line x1={x(view.centerTs)} y1={padT - 4} x2={x(view.centerTs)} y2={H - padB} stroke="var(--critical)" strokeWidth="1.4" opacity="0.55" />
        </g>
      )}

      {/* data gaps — EVERY visible pen's. A break in a thin, dimmed line is easy to miss, so each gap
          is shaded (in the pen's colour along the top); the focused pen's is stronger. */}
      {vis.map((s) => (s.pts.gaps || []).map((g, i) => {
        const isF = fpen && s.pen.id === fpen.pen.id;
        const gx = x(g[0]), gw = Math.max(2, x(g[1]) - gx);
        return (
          <g key={"gap" + s.pen.id + i} pointerEvents="none">
            <rect x={gx} y={padT} width={gw} height={H - padT - padB} className={"mt-gap" + (isF ? " focus" : "")} />
            <rect x={gx} y={padT} width={gw} height="3" fill={s.pen.color} opacity={isF ? 0.9 : 0.6} />
          </g>
        );
      }))}
      {/* Their labels, one per cluster. A label per gap, staggered by pen, still printed "NO DATA
          NO DATA" on top of each other when gaps sat close in time (two gaps of one pen, or several
          pens dropping out together). Gaps whose labels would touch share one label that names the
          signal and gap count, or the signals; each label is fitted to a width no wider than the
          spacing between clusters, so neighbouring labels can never overlap. */}
      {(() => {
        const LW = 116;
        const items = [];
        vis.forEach((s) => (s.pts.gaps || []).forEach((g) => { const gx = x(g[0]), gw = Math.max(2, x(g[1]) - gx); items.push({ s, lx: gx + gw / 2, mins: (g[1] - g[0]) / 60000 }); }));
        items.sort((a, b) => a.lx - b.lx);
        const clusters = [];
        items.forEach((it) => { const c = clusters[clusters.length - 1]; if (c && it.lx - c[c.length - 1].lx < LW + 4) c.push(it); else clusters.push([it]); });
        const dur = (m) => (m < 90 ? Math.round(m) + " min" : (m / 60).toFixed(1) + " h");
        // label centres: at the middle of their cluster, then nudged apart and inside the plot
        // (clamping to the edges could otherwise stack two clusters near the same edge). The right
        // bound keeps clear of the limit labels ("HH 7.4") printed at the plot's right edge.
        const pos = clusters.map((c) => (c[0].lx + c[c.length - 1].lx) / 2);
        for (let i = 0; i < pos.length; i++) pos[i] = Math.max(pos[i], padL + LW / 2, i ? pos[i - 1] + LW + 4 : -Infinity);
        for (let i = pos.length - 1; i >= 0; i--) pos[i] = Math.min(pos[i], W - padR - LW / 2 - 46, i < pos.length - 1 ? pos[i + 1] - LW - 4 : Infinity);
        return clusters.map((c, ci) => {
          if (ci && pos[ci] < pos[ci - 1] + LW) return null;   // no room left at all: the shading still shows the gap
          const pens = [...new Set(c.map((it) => it.s))];
          let sub;
          // the count / duration leads, so it survives when a long signal name is cut
          if (pens.length > 1) sub = pens.length + " signals · " + pens.map((p) => p.pen.name).join(", ");
          else sub = (c.length > 1 ? c.length + " gaps" : dur(c[0].mins)) + (vis.length > 1 ? " · " + pens[0].pen.name : "");
          const lx = pos[ci];
          const ly = padT + 30;
          return (
            <g key={"gapl" + ci} pointerEvents="none">
              <text x={lx} y={ly} textAnchor="middle" className="mt-gaplbl">No data</text>
              <text x={lx} y={ly + 12} textAnchor="middle" className="mt-gapsub">{njSvgFit(sub, "mt-gapsub", LW)}</text>
            </g>
          );
        });
      })()}

      {/* pens */}
      {vis.map((s) => {
        const { mn, mx } = norm(s.pts, s.pen);
        const isFocus = fpen && s.pen.id === fpen.pen.id;
        const d = s.pts.map((p, i) => `${i === 0 || njGapBetween(s.pts.gaps, s.pts[i - 1].t, p.t) ? "M" : "L"}${x(p.t).toFixed(1)},${yOf(p.v, mn, mx).toFixed(1)}`).join(" ");
        const man = !!njManualTag(s.pen);
        const last = s.pts[s.pts.length - 1];
        // estimation line: the fit extended dashed to the right edge of the window
        const fit = s.pen.estimate ? trendFit(s.pts) : null;
        return (
          <g key={s.pen.id} opacity={fpen && !isFocus ? 0.66 : 1}>
            {/* manual readings: a dot per reading, joined by a thin dotted line — nothing was measured in between */}
            <path d={d} fill="none" stroke={s.pen.color} strokeWidth={man ? 1.4 : isFocus ? 2.6 : 1.7} strokeDasharray={man ? "2 4" : undefined} strokeLinejoin="round" strokeLinecap="round" />
            {man && s.pts.map((p, i) => <circle key={i} cx={x(p.t)} cy={yOf(p.v, mn, mx)} r="3.6" fill="var(--surface)" stroke={s.pen.color} strokeWidth="2"><title>{s.pen.name + (s.pen.tag ? " (" + s.pen.tag + ")" : "") + " · " + p.v + " " + (s.pen.unit || "") + " · " + fmtDayClock(p.t)}</title></circle>)}
            {fit && (
              <path d={`M${x(view.xMin).toFixed(1)},${yOf(fit.at(view.xMin), mn, mx).toFixed(1)}L${x(view.xMax).toFixed(1)},${yOf(fit.at(view.xMax), mn, mx).toFixed(1)}`}
                fill="none" stroke={s.pen.color} strokeWidth="1.4" strokeDasharray="6 5" opacity=".75" />
            )}
            {!man && (() => { const step = Math.max(1, Math.ceil(s.pts.length / 6)), sh = njPenShape(s.pen);
              return s.pts.filter((_, i) => i > 0 && i % step === 0 && i < s.pts.length - 1).map((p, i) => <NjPenMark key={"m" + i} shape={sh} cx={x(p.t)} cy={yOf(p.v, mn, mx)} r={2.8} color={s.pen.color} fill="var(--surface)" />); })()}
            <NjPenMark shape={njPenShape(s.pen)} cx={x(last.t)} cy={yOf(last.v, mn, mx)} r={3.6} color={s.pen.color} />
          </g>
        );
      })}

      {/* every visible pen is empty in this window (manual tags between readings) — say so, don't error */}
      {!vis.length && series.some((s) => !s.pen.hidden) && (
        <text x={(padL + W - padR) / 2} y={(padT + H - padB) / 2} textAnchor="middle" className="mt-nodata">No readings in this time range. Widen the range to see the last one.</text>
      )}

      {/* Static alarm-limit lines for the FOCUSED pen only — every limit the register holds for
          its tag, not just the ones that fired in view. With several pens on their own normalised
          scales a limit line has no honest position, so it follows the focus. */}
      {showMarkers && fpen && !fpen.pen.accum && (() => {
        const { mn, mx } = norm(fpen.pts, fpen.pen);
        return njTagLimits(fpen.pen.id).filter((l) => !(thrY != null && l.kind === ev.kind && l.value === ev.thr)).map((l) => {
          const inside = l.value >= mn && l.value <= mx;
          const ly = inside ? yOf(l.value, mn, mx) : (l.value > mx ? padT + 7 : H - padB - 7);
          const lab = (window.THR_LABEL[l.kind] || "LIM") + " " + l.value + (inside ? "" : l.value > mx ? " \u2191" : " \u2193");
          return (
            <g key={"lim" + l.kind + l.value}>
              {inside && <line x1={padL} x2={W - padR} y1={ly} y2={ly} stroke="var(--critical)" strokeWidth="1.2" strokeDasharray="7 4" opacity=".75" />}
              <text x={W - padR - 4} y={inside ? ly - 5 : ly} textAnchor="end" className={"mt-limlbl" + (inside ? "" : " off")}>{lab}</text>
            </g>
          );
        });
      })()}

      {/* hover capture → crosshair readout (below the markers so their hit areas still win) */}
      <rect x={padL} y={padT} width={W - padL - padR} height={H - padT - padB} fill="transparent"
        onMouseMove={onMove} onMouseLeave={() => setHoverT(null)} onPointerDown={onDown} onPointerMove={brush ? onMove : undefined} onPointerUp={onUp}
        onDoubleClick={(e) => { e.stopPropagation(); onZoomOut && onZoomOut(); }}
        style={{ cursor: onZoom ? "crosshair" : "crosshair" }}>
        {onZoom && <title>{zoomHint}</title>}
      </rect>
      {brush && (() => { const bx0 = Math.min(x(brush.a), x(brush.b)), bw0 = Math.abs(x(brush.b) - x(brush.a)); return (
        <g pointerEvents="none">
          <rect x={bx0} y={padT} width={bw0} height={H - padT - padB} className="mt-brush" />
          {bw0 > 70 && <text x={bx0 + bw0 / 2} y={H - padB - 8} textAnchor="middle" className="mt-brushlbl">{fmtClock(Math.min(brush.a, brush.b)) + " – " + fmtClock(Math.max(brush.a, brush.b))}</text>}
        </g>
      ); })()}

      {/* alarm markers. Each is one focusable target: hover or focus shows the readout, a click,
          tap or Enter opens the popup with actions (or, on the centred marker, ends the focus).
          The flag is drawn on the surface colour so it reads in every theme. */}
      {showMarkers && markers.map((m) => {
        const mx = x(m.ts);
        const sev = SEVm[m.level] || { dot: "#5C646F" };
        const sEntry = vis.find((s) => s.pen.id === m.penId);
        const active = m.id === selId || m.id === (hovM && hovM.id);
        const dotY = !m.discrete && sEntry ? yOf(valAt(sEntry.pts, m.ts), norm(sEntry.pts, sEntry.pen).mn, norm(sEntry.pts, sEntry.pen).mx) : null;
        const label = (m.discrete ? "Event: " : (sev.label || m.level) + " alarm: ") + m.alarm.alarm + ", " + fmtDayClock(m.ts);
        return (
          <g key={m.id} className={"mt-marker" + (active ? " on" : "")} style={{ cursor: "pointer" }}
            role="button" tabIndex={0} aria-label={label + (onClearFocus && isCentered(m) ? ". Centred; press to clear focus" : "")} aria-haspopup="dialog" aria-expanded={m.id === selId}
            onMouseEnter={() => { setHoverT(null); setHovMk(m.id); }} onMouseLeave={() => setHovMk((h) => (h === m.id ? null : h))}
            onFocus={() => setHovMk(m.id)} onBlur={() => setHovMk((h) => (h === m.id ? null : h))}
            onClick={(e) => mkPress(m, e)} onPointerDown={(e) => e.stopPropagation()}
            onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.stopPropagation(); mkPress(m, e, true); } else if (e.key === "Escape") { e.stopPropagation(); setPop(null); setHovMk(null); } }}>
            <line x1={mx} y1={padT} x2={mx} y2={H - padB} stroke={m.discrete ? "var(--slate-400)" : sev.dot} strokeWidth={active ? 1.6 : 1} strokeDasharray={m.discrete ? "2 3" : "4 4"} opacity={active ? 0.9 : 0.5} />
            {/* top flag */}
            <g className="mt-flag" transform={`translate(${mx},${padT - 4})`}>
              <rect x="-13" y="-16" width="27" height="26" fill="transparent" />
              {m.discrete ? (
                <g>
                  <path d="M0 -14 L11 -3 L0 8 L-11 -3 Z" fill="var(--surface)" stroke="var(--slate-500)" strokeWidth={active ? 1.8 : 1.3} />
                  <path d="M1.5 -8 L-3 -1 L0 -1 L-1.5 5 L3.5 -2 L0.5 -2 Z" fill="var(--slate-500)" />
                </g>
              ) : (
                <path d="M0 -15 L12 -6 L12 6 L0 -1 Z M0 -15 L0 10" fill={sev.dot} stroke="var(--surface)" strokeWidth="1" strokeLinejoin="round" transform="translate(0.5,0)" />
              )}
            </g>
            {dotY != null && <circle cx={mx} cy={dotY} r={active ? 5 : 4} fill={sev.dot} stroke="var(--surface)" strokeWidth="1.6" />}
            <rect x={mx - 9} y={padT} width="18" height={H - padT - padB} fill="transparent" />
          </g>
        );
      })}

      {/* X labels */}
      {ticks.map((t, i) => (
        <text key={"x" + i} className="mt-xlbl" x={t.x} y={H - 9} textAnchor={i === 0 ? "start" : i === ticks.length - 1 ? "end" : "middle"}>{t.label}</text>
      ))}

      {/* crosshair — every pen's value at the hovered instant */}
      {cross && (
        <g className="mt-cross" pointerEvents="none">
          <line x1={cross.cx} y1={padT} x2={cross.cx} y2={H - padB} stroke="var(--slate-500)" strokeWidth="1" strokeDasharray="3 3" opacity="0.7" />
          {cross.dots.map((r) => <circle key={r.id} cx={cross.cx} cy={r.y} r="3.4" fill={r.color} stroke="var(--surface, #fff)" strokeWidth="1.5" />)}
          <rect x={cross.bx} y={cross.by} width={cross.bw} height={cross.bh} rx="9" fill="var(--surface, #fff)" stroke="var(--slate-300)" strokeWidth="1" />
          {hovM ? <MtMarkerHead m={hovM} x0={cross.bx} y0={cross.by} w={cross.bw} />
            : <text x={cross.bx + 14} y={cross.by + 21} className="mt-cross-ts">{fmtDayClock(hT)}</text>}
          {cross.rows.map((r, i) => {
            const ry = cross.by + cross.head + i * cross.RH + 10;
            // name, tag and unit were fitted to the box when it was sized (see cross above)
            return (
              <g key={r.pen.id}>
                <circle cx={cross.bx + 18} cy={ry - 4} r="3.6" fill={r.pen.color} />
                <text x={cross.bx + 28} y={ry} className="mt-cross-nm">{r.nm}</text>
                {r.tag && <text x={cross.bx + 28} y={ry + 13} className="mt-cross-tag">{r.tag}</text>}
                <text x={cross.bx + cross.bw - 14} y={ry} textAnchor="end" className={"mt-cross-val" + (r.v == null ? " nodata" : "")}>{r.vs}{r.unit && <tspan className="mt-cross-unit">{r.unit}</tspan>}</text>
              </g>
            );
          })}
          {cross.more > 0 && <text x={cross.bx + 28} y={cross.by + cross.head + cross.rows.length * cross.RH + 17} className="mt-cross-more">+{cross.more} more signals</text>}
          {hovM && (window.matchMedia && !window.matchMedia("(hover: none)").matches) && <text x={cross.bx + 14} y={cross.by + cross.bh - 9} className="mt-cross-more">{onClearFocus && isCentered(hovM) ? "Click to clear the focus" : "Click for actions"}</text>}
        </g>
      )}

    </svg>
    {sel && <MtMarkerPop m={sel} pop={pop} series={vis} centered={isCentered(sel)}
      onClose={() => { const from = pop.from; setPop(null); if (pop.kbd && from && from.focus) from.focus(); }}
      onOpenAlarm={onOpenAlarm} onCenterAlarm={onCenterAlarm} />}
    </React.Fragment>
  );
}

// Head of the hover readout when the pointer (or keyboard focus) is on a marker: drawn in the
// crosshair box's own type, so a marker reads like any other point of the trend: priority and
// time, what happened, the tag. No buttons; those are on the popup a click opens.
function MtMarkerHead({ m, x0, y0, w }) {
  const a = m.alarm || {};
  const sev = (window.SEV || {})[m.level] || { bg: "var(--slate-100)", text: "var(--slate-600)", label: m.level };
  const badge = m.discrete ? "EVENT" : String(sev.label || m.level || "").toUpperCase();
  const bw = Math.round(njSvgTextW(badge, "mt-cross-badge") + 14);
  // fitted to the box by measure, like the value rows below: a long alarm text or area name
  // ("DPT2 Oxygen to Fish Tank 8") must end in an ellipsis, not run out past the box edge
  const title = a.alarm || "";
  const nm = njSvgFit(title, "mt-cross-alm", w - 28);
  const tag0 = a.tag && a.tag !== "—" ? a.tag : (a.meas && a.meas.tag) || "";
  const tag = tag0 ? njSvgFit(tag0 + (a.area ? " · " + a.area : ""), "mt-cross-tag", w - 28) : "";
  return (
    <g>
      <rect x={x0 + 14} y={y0 + 10} width={bw} height="16" rx="3" fill={m.discrete ? "var(--slate-100)" : sev.bg} />
      <text x={x0 + 14 + bw / 2} y={y0 + 22} textAnchor="middle" className="mt-cross-badge" fill={m.discrete ? "var(--slate-600)" : sev.text}>{badge}</text>
      <text x={x0 + w - 14} y={y0 + 22} textAnchor="end" className="mt-cross-ts">{fmtDayClock(m.ts)}</text>
      <text x={x0 + 14} y={y0 + 45} className="mt-cross-alm">{nm}{nm !== title && <title>{title}</title>}</text>
      {tag && <text x={x0 + 14} y={y0 + 62} className="mt-cross-tag">{tag}</text>}
      <line x1={x0 + 1} x2={x0 + w - 1} y1={y0 + 74} y2={y0 + 74} stroke="var(--slate-200)" strokeWidth="1" />
    </g>
  );
}

// Detail popup for one alarm / event marker. HTML in <body>, not SVG text inside the chart:
// it can wrap, use the app's tag and badge styles at real size, and escape the floating
// window's clipping. It shows what the operator needs to judge the event without leaving the
// trend: what happened, the tag, priority and state, when, the value then and the limit, and
// who acted on it when the register knows.
function MtMarkerPop({ m, pop, series, centered, onClose, onOpenAlarm, onCenterAlarm }) {
  const ref = React.useRef(null);
  const [style, setStyle] = React.useState({ position: "fixed", visibility: "hidden" });
  const a = m.alarm || {};
  React.useLayoutEffect(() => {
    const el = ref.current; if (!el) return;
    const f = pop.flag, w = el.offsetWidth, h = el.offsetHeight, vw = window.innerWidth, vh = window.innerHeight;
    // beside the marker line, just BELOW the row of flags (never over a neighbouring flag, which
    // would then be unreachable), on the side facing the middle of the chart so it covers the
    // plot rather than the panels around it
    const cx = f.left + f.width / 2, box = pop.box || { left: 0, right: vw };
    let left = cx > (box.left + box.right) / 2 ? cx - 12 - w : cx + 12;
    if (left + w > vw - 8) left = cx - 12 - w;
    left = Math.max(8, Math.min(left, vw - w - 8));
    const top = Math.max(8, Math.min(f.bottom + 6, vh - h - 8));
    setStyle({ position: "fixed", left, top, visibility: "visible" });
  }, [m.id, pop.flag]);
  React.useEffect(() => {
    // next frame: on the first commit the popup is still visibility:hidden (being measured),
    // and a hidden button cannot take focus
    if (!pop.kbd) return;
    const raf = requestAnimationFrame(() => { const el = ref.current; const b = el && (el.querySelector(".mt-mkpop-acts button") || el.querySelector("button")); b && b.focus(); });
    return () => cancelAnimationFrame(raf);
  }, [pop.kbd, m.id]);
  // closes on a press anywhere else, or Escape
  React.useEffect(() => {
    const down = (e) => { if (ref.current && !ref.current.contains(e.target) && !(e.target.closest && e.target.closest(".mt-marker"))) onClose(); };
    const key = (e) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("pointerdown", down, true); document.addEventListener("keydown", key);
    return () => { document.removeEventListener("pointerdown", down, true); document.removeEventListener("keydown", key); };
  }, [m.id]);

  const sev = (window.SEV || {})[m.level] || { dot: "var(--slate-400)", bg: "var(--slate-100)", text: "var(--slate-600)", label: m.level };
  const host = series.find((s) => s.pen.id === m.penId);
  const analog = !m.discrete && a.meas && a.meas.thr;
  const unit = analog ? (a.meas.unit || (host && host.pen.unit) || "") : "";
  // The value the plotted line shows at the alarm moment. Only shown when it sits on the alarm
  // side of the limit: the demo historian draws its own line and only agrees with the register
  // when the trend is centred on the alarm; a "value then" that contradicts the alarm would
  // mislead more than it helps. A real historian always agrees.
  let val = null;
  if (analog && host && host.pts.length && !njInGap(host.pts.gaps, m.ts)) {
    const v = valAt(host.pts, m.ts), t = a.meas.thr, d = Math.abs(t.value) < 5 ? 2 : Math.abs(t.value) < 50 ? 1 : 0;
    const over = t.kind === "hi" || t.kind === "hihi" ? v >= t.value - 1e-9 : v <= t.value + 1e-9;
    if (over) val = v.toFixed(d);
  }
  const STATE = { unack: "Unacknowledged", ack: "Acknowledged", returned: "Returned to normal", normal: "Normal" };
  const supp = a.supp === "blocked" ? "Blocked" : a.supp === "oos" ? "Out of service" : null;
  // who: only what the register actually records (blocking / out-of-service / an operator on a
  // logged change). Nothing is invented for an alarm that carries no name.
  const who = a.supp === "blocked" && a.blockedBy ? ["Blocked by", a.blockedBy + (a.blockReason ? " · " + a.blockReason : "")]
    : a.supp === "oos" && a.oosBy ? ["Out of service by", a.oosBy + (a.oosReason ? " · " + a.oosReason : "")]
    : a.ackBy ? ["Acknowledged by", a.ackBy] : a.op ? ["By", a.op] : null;
  const rows = [];
  if (analog) {
    if (val != null) rows.push(["Value then", <span className="data">{val} <span className="mt-mkpop-u">{unit}</span></span>]);
    rows.push(["Limit", <span className="data">{(window.THR_LABEL[a.meas.thr.kind] || "LIM") + " " + a.meas.thr.value} <span className="mt-mkpop-u">{unit}</span></span>]);
  } else if (a.from != null || a.to != null) {
    rows.push(["Changed", <span className="data">{a.from == null ? "—" : a.from} {"→"} {a.to == null ? "—" : a.to}</span>]);
  }
  if (who) rows.push(who);
  if (m.discrete && host) rows.push(["Marked on", host.pen.name]);
  const tag = a.tag && a.tag !== "—" ? a.tag : (a.meas && a.meas.tag) || "";
  const state = [STATE[a.state] || null, supp, m.discrete ? "no process value" : null].filter(Boolean).join(" · ");
  return ReactDOM.createPortal(
    <div ref={ref} className="mt-mkpop pinned" role="dialog" aria-label={a.alarm}
      style={style} onClick={(e) => e.stopPropagation()}>
      <span className="mt-mkpop-rail" style={{ background: m.discrete ? "var(--slate-400)" : sev.dot }}></span>
      <div className="mt-mkpop-head">
        {m.discrete
          ? <span className="mt-mkpop-badge ev"><Icon name="zap" size={12} /> EVENT</span>
          : <span className="mt-mkpop-badge" style={{ background: sev.bg, color: sev.text }}>{(sev.label || m.level).toUpperCase()}</span>}
        {m.discrete && <span className="mt-mkpop-prio">{(sev.label || m.level || "").toLowerCase()} priority</span>}
        <span className="mt-mkpop-time data">{fmtDayClock(m.ts)}</span>
        <button className="mt-mkpop-x" aria-label="Close" title="Close" onClick={onClose}><Icon name="x" size={14} /></button>
      </div>
      <div className="mt-mkpop-title">{a.alarm}</div>
      <div className="mt-mkpop-sub">{tag && <span className="tag">{tag}</span>}{a.area ? <span className="mt-mkpop-area">{a.area}</span> : null}</div>
      {state && <div className="mt-mkpop-state">{state}</div>}
      {rows.length > 0 && (
        <dl className="mt-mkpop-rows">
          {rows.map((r, i) => <React.Fragment key={i}><dt>{r[0]}</dt><dd>{r[1]}</dd></React.Fragment>)}
        </dl>
      )}
      <div className="mt-mkpop-acts">
        {onOpenAlarm && <button className="btn btn-primary btn-sm" onClick={() => { onClose(); onOpenAlarm(a); }}>Open alarm <Icon name="arrow-right" size={14} /></button>}
        {!centered && onCenterAlarm && <button className="btn btn-secondary btn-sm" onClick={() => { onClose(); onCenterAlarm(a); }}><Icon name="crosshair" size={14} /> Center here</button>}
      </div>
    </div>, document.body);
}

// Axis picker. It used to be drawn inside the chart SVG, so with many signals it ran past the
// chart's bottom edge and was cut off by the card. Now it is an HTML popover in <body>: fixed to
// the chart's lower-left corner, opening up (or down when there is more room), scrolling inside.
function MtAxisPop({ anchor, vis, axisPens, max, onClose }) {
  const [style, setStyle] = React.useState({ position: "fixed", visibility: "hidden" });
  React.useLayoutEffect(() => {
    const place = () => {
      const el = anchor.current; if (!el) return;
      const r = el.getBoundingClientRect();
      const vw = window.innerWidth, vh = window.innerHeight, w = 280;
      const left = Math.max(8, Math.min(r.left + 8, vw - w - 8));
      const above = r.bottom - 28 - 8, below = vh - r.bottom - 8;
      const up = above >= 320 || above >= below;
      const next = { position: "fixed", left, width: w, maxHeight: Math.max(160, up ? above : below), visibility: "visible" };
      if (up) next.bottom = vh - r.bottom + 28; else next.top = r.bottom + 4;
      setStyle(next);
    };
    place();
    window.addEventListener("resize", place); window.addEventListener("scroll", place, true);
    return () => { window.removeEventListener("resize", place); window.removeEventListener("scroll", place, true); };
  }, []);
  const full = axisPens.length >= max;
  const shownIds = axisPens.map((s) => s.pen.id);
  return ReactDOM.createPortal(
    <div onClick={(e) => e.stopPropagation()} onMouseDown={(e) => e.stopPropagation()}>
      <div className="mt-axpop-scrim" onClick={onClose}></div>
      <div className="mt-axpop2" role="group" aria-label="Signals with their own axis" style={style}>
        <div className="mt-axpop2-head"><span>Signals with their own axis</span>
          <button className="mt-axpop2-x" aria-label="Close axis picker" title="Close" onClick={onClose}><Icon name="x" size={16} /></button></div>
        <div className="mt-axpop2-body">
          {vis.map((s) => {
            const on = axisPens.includes(s);
            return (
              <button key={s.pen.id} className={"mt-axpop2-row" + (on ? " on" : "")} aria-pressed={on}
                title={(on ? "Remove axis for " : "Give an axis to ") + s.pen.name}
                onClick={() => trendStore.toggleAxisPen(s.pen.id, max, on, shownIds)}>
                <span className="mt-axpop2-sw" style={{ background: s.pen.color, opacity: on ? 1 : 0.45 }}></span>
                <span className="mt-axpop2-name">{s.pen.name}{s.pen.tag && <span className="tag mt-axpop2-tag">{s.pen.tag}</span>}</span>
                <span className="mt-axpop2-unit">{s.pen.unit}</span>
                <span className="mt-axpop2-mark">{on ? <Icon name="check" size={16} /> : <span className="mt-axpop2-dot"></span>}</span>
              </button>
            );
          })}
        </div>
        <div className="mt-axpop2-note">{full ? "Max " + max + " axes · a new pick replaces the oldest" : "Signals without an axis still plot, on a fitted scale"}</div>
      </div>
    </div>, document.body);
}

// ═══════════════════════════════════════════════════════════════════════════
// TREND GROUPS — saved collections of parameters analysed together.
// Persisted to localStorage. Each group: { id, name, visibility, owner, pens[], updated }.
// visibility ∈ "private" (creator only) | "shared" (whole facility). pens are minimal
// defs { tag, name, unit, base, amp, group } so catalog params re-resolve to fresh data
// on load. Designed to grow (default range / display settings / multi-window) later.
// ═══════════════════════════════════════════════════════════════════════════
const TREND_GROUPS_LS = "nj_trend_groups_v1";
function penDef(p) { return { tag: p.tag, name: p.name, unit: p.unit, base: p.base, amp: p.amp, group: p.group }; }
function tgStamp() {
  const d = new Date(njNow());
  const mo = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][d.getMonth()];
  return String(d.getDate()).padStart(2, "0") + " " + mo + " " + d.getFullYear();
}
function tgSeedPens(tags) { return tags.map((t) => (TREND_BY_TAG[t] ? penDef(TREND_BY_TAG[t]) : null)).filter(Boolean); }
function seedTrendGroups() {
  return [
    { id: "tg-seed-1", name: "Pump Sump, O₂ · pH · CO₂", visibility: "shared", owner: NJ_CURRENT_USER,
      pens: tgSeedPens(["DPT1-SMP0-QT2", "DPT1-SMP0-QT3", "DPT1-SMP0-QT4", "DPT1-SMP0-QT1"]), updated: "26 Feb 2026" },
    { id: "tg-seed-2", name: "Fish Tank health", visibility: "shared", owner: "M. Haugen",
      pens: tgSeedPens(["DPT1-FT0-OT1", "DPT1-FT0-LT1", "DPT1-FT0-TT1"]), updated: "01 Mar 2026" },
    { id: "tg-seed-3", name: "CO₂ stripping & oxygenation", visibility: "shared", owner: "A. Lind",
      pens: tgSeedPens(["DPT1-STR0-FAN", "DPT1-STR1-PT1", "DPT1-DOX0-OT1", "DPT1-DOX1-PT1"]), updated: "28 Feb 2026" },
    { id: "tg-seed-4", name: "My morning check", visibility: "private", owner: NJ_CURRENT_USER,
      pens: tgSeedPens(["DPT1-FT0-OT1", "DPT1-SMP0-QT3", "DPT1-EP0-PWR"]), updated: "03 Mar 2026" },
    TG_DEMO_GAPS,
  ];
}
// Demo fixture: the three signals that carry TREND_GAP_DEFS, opened on 24 h so every gap is in
// view. `range` on a group is optional — only this one sets it. Injected into stored group lists
// that predate it, so it shows up without wiping anyone's saved groups.
const TG_DEMO_GAPS = { id: "tg-demo-gaps", name: "Demo · data gaps", visibility: "shared", owner: "System", range: "24h",
  pens: tgSeedPens(["DPT1-SMP0-QT3", "DPT1-SMP0-QT4", "DPT1-FT0-OT1"]), updated: "04 Mar 2026" };
function loadTrendGroups() {
  if (window.NJ_EMPTY_SITE) { try { const r = JSON.parse(localStorage.getItem(TREND_GROUPS_LS)); if (Array.isArray(r)) return r; } catch (e) {} return []; }
  try {
    const r = JSON.parse(localStorage.getItem(TREND_GROUPS_LS));
    const fix = (g) => ({ ...g, pens: (g.pens || []).map((p) => (p && p.color ? { ...p, color: njPenColor(p.color) } : p)) });
    if (Array.isArray(r)) return (r.some((g) => g.id === TG_DEMO_GAPS.id) ? r : r.concat(TG_DEMO_GAPS)).map(fix);
  } catch (e) {}
  return seedTrendGroups();
}
const trendGroupStore = {
  groups: loadTrendGroups(),
  subs: new Set(),
  sub(fn) { this.subs.add(fn); return () => this.subs.delete(fn); },
  emit() { try { localStorage.setItem(TREND_GROUPS_LS, JSON.stringify(this.groups)); } catch (e) {} this.subs.forEach((f) => f()); },
  create({ name, visibility, pens }) {
    const grp = { id: "tg-" + Date.now(), name: (name || "Untitled group").trim(), visibility: visibility || "private",
      owner: tgMe(), pens: (pens || []).map(penDef), updated: tgStamp() };
    this.groups = [grp, ...this.groups]; this.emit(); return grp;
  },
  update(id, patch) {
    this.groups = this.groups.map((g) => g.id === id
      ? { ...g, name: patch.name != null ? patch.name.trim() : g.name, visibility: patch.visibility || g.visibility,
          pens: patch.pens ? patch.pens.map(penDef) : g.pens, updated: tgStamp() }
      : g);
    this.emit();
  },
  remove(id) { this.groups = this.groups.filter((g) => g.id !== id); this.emit(); },
  duplicate(id) {
    const s = this.groups.find((g) => g.id === id); if (!s) return null;
    const grp = { id: "tg-" + Date.now(), name: s.name + " (copy)", visibility: "private", owner: tgMe(),
      pens: s.pens.map(penDef), updated: tgStamp() };
    this.groups = [grp, ...this.groups]; this.emit(); return grp;
  },
};
function useTrendGroups() {
  const [, force] = React.useReducer((x) => x + 1, 0);
  React.useEffect(() => trendGroupStore.sub(force), []);
  return trendGroupStore;
}
function trendGroupIsOwner(g) { return !!g && g.owner === tgMe(); }
// resolve a group's stored defs → live pens (catalog params get fresh catalog data)
function groupToPens(group) {
  return (group.pens || []).map((p) => {
    const cat = TREND_BY_TAG[p.tag];
    const d = cat || p;
    return { id: d.tag, tag: d.tag, name: d.name, unit: d.unit, base: d.base, amp: d.amp, group: d.group || "Ad-hoc", hidden: false };
  });
}
// load a group into the working trend view (replaces the current pens) and navigate to Trends
function njLoadTrendGroup(group) {
  if (!group) return;
  trendStore.setPens(groupToPens(group));
  trendStore.loadedGroup = { id: group.id, name: group.name, ids: trendStore.pens.map((p) => p.id) };
  if (group.range && RANGE_HOURS[group.range]) trendStore.setRange(group.range);
  // the floating window, when open, is the trend surface — load into it instead of swapping the page
  if (window.trendWin && window.trendWin.open) window.trendWin.show();
  else if (window.__njNavigate) window.__njNavigate("analytics");
  const n = (group.pens || []).length;
  njToast(`Loaded “${group.name}” · ${n} parameter${n !== 1 ? "s" : ""} on the chart`);
}

// label for the loaded Trend Group, or null. "modified" = signals added/removed since loading.
function njLoadedGroupLabel(store) {
  const g = store.loadedGroup; if (!g) return null;
  const live = store.pens.map((p) => p.id);
  const same = live.length === g.ids.length && g.ids.every((id) => live.includes(id));
  return { name: g.name, modified: !same };
}
function TrendGroupLabel() {
  const store = useTrends();
  const l = njLoadedGroupLabel(store); if (!l) return null;
  return (
    <span className="tg-label" title={l.name + (l.modified ? " · signals changed since loading" : "")}>
      <Icon name="folder" size={12} /><span className="tg-label-name">{l.name}</span>{l.modified && <span className="tg-label-mod">modified</span>}
    </span>
  );
}

// ── custom date + time picker (replaces the native datetime-local; NJORD-styled) ──
const NJDT_MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
function NjDateTime({ value, onChange, disabled }) {
  const [open, setOpen] = React.useState(false);
  const d = new Date(value);
  const [ym, setYm] = React.useState({ y: d.getFullYear(), m: d.getMonth() });
  const ref = React.useRef(null);
  React.useEffect(() => {
    if (!open) return;
    const onDoc = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    const onKey = (e) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", onDoc); document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDoc); document.removeEventListener("keydown", onKey); };
  }, [open]);
  React.useEffect(() => { if (open) { const nd = new Date(value); setYm({ y: nd.getFullYear(), m: nd.getMonth() }); } }, [open]);
  const p = (n) => String(n).padStart(2, "0");
  const label = njFmtDateTime(d);
  const commit = (patch) => {
    const nd = new Date(value);
    if (patch.date != null) nd.setFullYear(patch.y, patch.m, patch.date);
    if (patch.h != null) nd.setHours(patch.h);
    if (patch.min != null) nd.setMinutes(patch.min);
    nd.setSeconds(0, 0);
    onChange(nd.getTime());
  };
  const first = new Date(ym.y, ym.m, 1);
  const startDow = first.getDay();
  const dim = new Date(ym.y, ym.m + 1, 0).getDate();
  const cells = Array.from({ length: 42 }, (_, i) => { const n = i - startDow + 1; const cd = new Date(ym.y, ym.m, n); return { cd, inMonth: n >= 1 && n <= dim }; });
  const today = new Date(njNow());
  const same = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  const bump = (dm) => { let m = ym.m + dm, y = ym.y; if (m < 0) { m = 11; y--; } if (m > 11) { m = 0; y++; } setYm({ y, m }); };
  const hh = d.getHours(), mm = d.getMinutes();
  return (
    <div className="njdt" ref={ref}>
      <button type="button" className="njdt-field" disabled={disabled} onClick={() => setOpen((o) => !o)} aria-haspopup="dialog" aria-expanded={open} aria-label={"Date and time: " + label + ". Change"}>
        <span className="njdt-val data">{label}</span>
        <Icon name="calendar" size={16} color="var(--slate-400)" />
      </button>
      {open && (
        <div className="njdt-pop">
          <div className="njdt-nav">
            <button type="button" className="njdt-navbtn" onClick={() => bump(-1)}><Icon name="chevron-left" size={16} /></button>
            <span className="njdt-title">{NJDT_MONTHS[ym.m]} {ym.y}</span>
            <button type="button" className="njdt-navbtn" onClick={() => bump(1)}><Icon name="chevron-right" size={16} /></button>
          </div>
          <div className="njdt-dow">{["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map((x) => <span key={x}>{x}</span>)}</div>
          <div className="njdt-grid">
            {cells.map((c, i) => (
              <button key={i} type="button"
                className={"njdt-day" + (c.inMonth ? "" : " out") + (same(c.cd, d) ? " sel" : "") + (same(c.cd, today) ? " today" : "")}
                onClick={() => { setYm({ y: c.cd.getFullYear(), m: c.cd.getMonth() }); commit({ y: c.cd.getFullYear(), m: c.cd.getMonth(), date: c.cd.getDate() }); }}>
                {c.cd.getDate()}
              </button>
            ))}
          </div>
          <div className="njdt-time">
            <span className="njdt-time-l"><Icon name="clock" size={14} color="var(--slate-400)" /> Time</span>
            <div className="njdt-clock">
              <div className="njdt-spin">
                <button type="button" onClick={() => commit({ h: (hh + 1) % 24 })}><Icon name="chevron-up" size={14} /></button>
                <span className="data njdt-num">{p(hh)}</span>
                <button type="button" onClick={() => commit({ h: (hh + 23) % 24 })}><Icon name="chevron-down" size={14} /></button>
              </div>
              <span className="njdt-colon">:</span>
              <div className="njdt-spin">
                <button type="button" onClick={() => commit({ min: (mm + 1) % 60 })}><Icon name="chevron-up" size={14} /></button>
                <span className="data njdt-num">{p(mm)}</span>
                <button type="button" onClick={() => commit({ min: (mm + 59) % 60 })}><Icon name="chevron-down" size={14} /></button>
              </div>
            </div>
          </div>
          <div className="njdt-foot">
            <button type="button" className="njdt-link" onClick={() => { const t = new Date(njNow()); setYm({ y: t.getFullYear(), m: t.getMonth() }); commit({ y: t.getFullYear(), m: t.getMonth(), date: t.getDate(), h: t.getHours(), min: t.getMinutes() }); }}>Now</button>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => setOpen(false)}>Done</button>
          </div>
        </div>
      )}
    </div>
  );
}

// ── standalone trend-data export (pens + date range + interval → CSV / Excel), no chart needed ──
function TrendExportDialog() {
  const cur = trendStore.pens;
  const allPens = React.useMemo(() => {
    const seen = {}; const out = [];
    cur.forEach((p) => { seen[p.tag] = 1; out.push({ tag: p.tag, name: p.name, unit: p.unit, base: p.base, amp: p.amp, group: p.group }); });
    TREND_CATALOG.forEach((c) => { if (!seen[c.tag]) { seen[c.tag] = 1; out.push(c); } });
    return out;
  }, []);
  const toInput = (ts) => { const d = new Date(ts); const p = (n) => String(n).padStart(2, "0"); return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()) + "T" + p(d.getHours()) + ":" + p(d.getMinutes()); };
  const now = njNow();
  const [sel, setSel] = React.useState(() => new Set(cur.length ? cur.map((p) => p.tag) : []));
  const [start, setStart] = React.useState(toInput(now - 7 * 24 * 3600000));
  const [end, setEnd] = React.useState(toInput(now));
  const [iv, setIv] = React.useState("1h");
  const [fmt, setFmt] = React.useState("xls");
  const [q, setQ] = React.useState("");
  const ql = q.trim().toLowerCase();
  const shown = allPens.filter((p) => !ql || (p.name + " " + p.tag + " " + (p.group || "")).toLowerCase().includes(ql));
  const toggle = (tag) => setSel((s) => { const n = new Set(s); n.has(tag) ? n.delete(tag) : n.add(tag); return n; });
  const sMs = new Date(start).getTime(), eMs = new Date(end).getTime();
  const span = eMs - sMs;
  const ivMs = INTERVAL_MS[iv] || 3600000;
  const rowCount = span > 0 ? Math.floor(span / ivMs) + 1 : 0;
  const CAP = 200000;
  const cells = rowCount * sel.size;
  const tooMany = cells > CAP;
  const canExport = sel.size > 0 && span > 0 && !tooMany;
  const selPens = allPens.filter((p) => sel.has(p.tag));

  // a year of 1-min values is real work; the export runs in frame-sized chunks so the dialog
  // stays responsive, the percentage is the true ratio of rows written, and Cancel really stops it
  const [job, setJob] = React.useState(null);
  const jobRef = React.useRef(null);
  React.useEffect(() => () => { if (jobRef.current) jobRef.current.cancel(); }, []);
  const PRESETS = [{ k: "24 h", d: 1 }, { k: "7 d", d: 7 }, { k: "30 d", d: 30 }, { k: "90 d", d: 90 }, { k: "1 year", d: 365 }];
  const setPreset = (d) => { setStart(toInput(now - d * 24 * 3600000)); setEnd(toInput(now)); };
  const activePreset = PRESETS.find((p) => Math.abs(span - p.d * 24 * 3600000) < 3600000);

  const doExport = () => {
    if (!canExport || job) return;
    const ts = []; for (let t = sMs; t <= eMs; t += ivMs) ts.push(t);
    const csv = fmt === "csv";
    const esc = (s) => /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    const cols = selPens.map((p) => p.name + (p.unit ? " (" + p.unit + ")" : ""));
    const rows = new Array(ts.length);
    const step = (i) => {
      const t = ts[i];
      const vals = selPens.map((p) => penValueAt(p, t).toFixed(2));
      rows[i] = csv ? fmtFullTs(t) + "," + vals.join(",") : [fmtFullTs(t)].concat(vals.map(Number));
    };
    const chunk = Math.max(24, Math.round(600 / Math.max(1, selPens.length)));
    const run = njChunkRun({ total: ts.length, chunk, step, onProgress: (done) => setJob((j) => (j ? { ...j, done } : j)) });
    jobRef.current = run;
    setJob({ done: 0, total: ts.length });
    run.promise.then(() => {
      let content, mime, ext;
      if (csv) {
        content = ["Timestamp," + cols.map(esc).join(",")].concat(rows).join("\n");
        mime = "text/csv;charset=utf-8"; ext = "csv";
      }
      if (!csv) {
        const file = njExportTable({ cols: ["Timestamp"].concat(cols), rows }, "njord-trends " + start.slice(0, 10) + " " + end.slice(0, 10), "xlsx");
        jobRef.current = null; setJob(null); closeDialog();
        njToast("Exported " + ts.length.toLocaleString("nb-NO") + " rows × " + selPens.length + " signal" + (selPens.length !== 1 ? "s" : "") + " · " + file);
        return;
      }
      njDownloadFile("njord-trends-" + start.slice(0, 10) + "_" + end.slice(0, 10) + "." + ext, mime, content);
      jobRef.current = null; setJob(null);
      closeDialog();
      njToast("Exported " + ts.length.toLocaleString("nb-NO") + " rows × " + selPens.length + " signal" + (selPens.length !== 1 ? "s" : "") + " · " + (csv ? "CSV" : "Excel"));
    }).catch(() => {
      jobRef.current = null; setJob(null);
      njToast("Export cancelled · no file written");
    });
  };

  return (
    <Dialog width={620}>
      <DlgHeader icon="download" name="Export trend data" onClose={closeDialog} />
      <div className="dlg-body tex-body">
        <p className="tex-intro">Raw sampled values for any parameters and date range, without plotting them first. Up to a year; raise the interval to keep the file small.</p>

        <div className="tex-quick">
          <span className="an-rb-l">Quick range</span>
          <div className="segmented">
            {PRESETS.map((p) => <button key={p.k} className={"seg" + (activePreset === p ? " active" : "")} onClick={() => setPreset(p.d)}>{p.k}</button>)}
          </div>
        </div>

        <div className="tex-grid">
          <div className="an-rb-field"><span className="an-rb-l">Start date</span>
            <NjDateTime value={new Date(start).getTime()} onChange={(ms) => setStart(toInput(ms))} /></div>
          <div className="an-rb-field"><span className="an-rb-l">End date</span>
            <NjDateTime value={new Date(end).getTime()} onChange={(ms) => setEnd(toInput(ms))} /></div>
          <div className="an-rb-field"><span className="an-rb-l">Interval</span>
            <select className="nj-select" value={iv} onChange={(e) => setIv(e.target.value)}>
              {INTERVALS.map((o) => <option key={o.k} value={o.k}>{o.label}</option>)}
            </select></div>
          <div className="an-rb-field"><span className="an-rb-l">Format</span>
            <div className="segmented tex-fmt">
              <button className={"seg" + (fmt === "xls" ? " active" : "")} onClick={() => setFmt("xls")}>Excel</button>
              <button className={"seg" + (fmt === "csv" ? " active" : "")} onClick={() => setFmt("csv")}>CSV</button>
            </div></div>
        </div>

        <div className="tex-penhead">
          <span className="an-rb-l">Parameters <span className="tex-count">{sel.size} selected</span></span>
          <div className="tex-penhead-r">
            <button className="linkbtn" onClick={() => setSel(new Set(allPens.map((p) => p.tag)))}>Select all</button>
            <button className="linkbtn" onClick={() => setSel(new Set())}>Clear</button>
          </div>
        </div>
        <div className="tex-search">
          <Icon name="search" size={14} color="var(--slate-400)" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search parameters…" />
        </div>
        <div className="tex-penlist">
          {shown.map((p) => (
            <button key={p.tag} className={"tex-pen" + (sel.has(p.tag) ? " on" : "")} onClick={() => toggle(p.tag)}>
              <Check on={sel.has(p.tag)} />
              <span className="tex-pen-name">{p.name}</span>
              <span className="tag">{p.tag}</span>
              <span className="tex-pen-grp">{p.group}</span>
            </button>
          ))}
          {!shown.length && <NjEmpty size="compact" reason="search" title={"No parameters match “" + q + "”"}
            body="Check the spelling, or clear the search to see the whole catalogue."
            action={<button className="btn btn-secondary btn-sm" onClick={() => setQ("")}>Clear search</button>} />}
        </div>
      </div>
      <div className="dlg-foot dlg-foot-split">
        {job ? (
          <NjProgress value={job.done} total={job.total} label="Sampling trend data"
            sub={job.done.toLocaleString("nb-NO") + " of " + job.total.toLocaleString("nb-NO") + " rows × " + selPens.length + " signal" + (selPens.length !== 1 ? "s" : "")}
            onCancel={() => jobRef.current && jobRef.current.cancel()} />
        ) : (
          <React.Fragment>
            <span className={"tex-meta" + (tooMany ? " warn" : "")}>
              {sel.size === 0 ? "Select at least one parameter"
                : span <= 0 ? "End date must be after start date"
                : tooMany ? "≈ " + cells.toLocaleString("nb-NO") + " cells: raise the interval to export"
                : "≈ " + rowCount.toLocaleString("nb-NO") + " rows × " + sel.size + " signal" + (sel.size !== 1 ? "s" : "")}
            </span>
            <div style={{ display: "flex", gap: 10 }}>
              <button className="btn btn-secondary" onClick={closeDialog}>Cancel</button>
              <button className="btn btn-primary" disabled={!canExport} onClick={doExport}><Icon name="download" size={16} /> Download</button>
            </div>
          </React.Fragment>
        )}
      </div>
    </Dialog>
  );
}
function openTrendExport() { if (window.njGate && !njGate("Analytics", "Export Trend Data", "download trend data")) return; openDialog(<TrendExportDialog />); }

// ── signal tree (system → equipment → parameter) — shared by the desktop Browse-signals dialog
// and the mobile Browse-signals screen, so both surfaces read ONE derivation of the catalog.
function trendEquip(tag) {
  if (window.alarmEquip) { const e = window.alarmEquip(tag); if (e) return e; }
  const parts = String(tag || "").split("-");
  return parts.length > 2 ? parts.slice(0, 2).join("-") : tag;
}
function trendTree() {
  const groups = new Map();
  TREND_CATALOG.forEach((c) => {
    if (!groups.has(c.group)) groups.set(c.group, new Map());
    const eq = trendEquip(c.tag);
    const byEq = groups.get(c.group);
    if (!byEq.has(eq)) byEq.set(eq, []);
    byEq.get(eq).push(c);
  });
  return [...groups.entries()].map(([group, byEq]) => ({
    group, equips: [...byEq.entries()].map(([eq, items]) => ({ eq, items })),
  }));
}

// Reconcile the PERSISTED axis selection against the pens actually restored from storage.
// syncAxisSel only ran on mutation, so opening the page with a stale selection rendered
// "axes 1/5" with no user action at all — the bug survived its own fix.
trendStore.syncAxisSel();

Object.assign(window, { NJ_PEN_SHAPES, njPenShape, NjPenMark, NjPenSwatch,
  trendEquip, trendTree,
  TREND_CATALOG, TREND_BY_TAG, TREND_PALETTE, TREND_RANGES, RANGE_HOURS, FOCUS_WINDOWS, INTERVALS, INTERVAL_MS, trendPointCount,
  TREND_ACCUM, TREND_AGG, TREND_COLORS, njTagLimits,
  trendStore, useTrends, trendSeries, njSendToTrend, njTrendToast, njToast, resolveTrendPen, MultiTrendChart, TrendBtn, njAxisMax,
  seriesForView, viewFromStore, markersForView, penValueAt, fmtClock, fmtDayClock, fmtFullTs, fmtAxis, njDownloadFile,
  TrendExportDialog, openTrendExport, NjDateTime,
  njManualTag, njManualReadings, njPenCurrent, njPenLastReadingTs, njPenGaps, njInGap, TrendZoomBar, TrendGroupLabel, njLoadedGroupLabel,
  alarmMeasPen, resolveAlarmMeas, njInvestigateAlarm, njGoAlarm, njGoAlarmRows, useAlarmHighlight, alarmHighlight,
  NJ_CURRENT_USER, trendGroupStore, useTrendGroups, groupToPens, njLoadTrendGroup, penDef, trendGroupIsOwner,
});

// ── chart hover readout, shared by every small chart (equipment popup, sensor, docks, reports) ──
// Same content as the Trends crosshair: the time (or category) on top, then one row per series with
// its colour, name and value + unit. Wraps the chart's SVG; the chart keeps its own drawing.
// vbW / padL / padR: the SVG's viewBox width and plot gutters, so the pointer maps to a point.
// n: number of points (line) or categories (bars: each owns an equal slot, centred).
// at(i) → { t, rows: [{ name, color, v, u }] }. Keyboard: the chart is focusable; ←/→ step,
// Home/End jump, and the readout text is announced.
// xs (optional): each point's own x in viewBox units, for points that are not evenly spaced.
function NjChartHover({ vbW, padL = 0, padR = 0, n, bars, xs, at, label, children, className, style }) {
  const [i, setI] = React.useState(null);
  const [kbd, setKbd] = React.useState(false);
  const ref = React.useRef(null);
  const plotW = vbW - padL - padR;
  const clamp = (k) => Math.max(0, Math.min(n - 1, k));
  const idx = (clientX) => {
    const r = ref.current.getBoundingClientRect();
    const vx = ((clientX - r.left) / r.width) * vbW, f = (vx - padL) / plotW;
    if (xs) { let b = 0; xs.forEach((x, k) => { if (Math.abs(x - vx) < Math.abs(xs[b] - vx)) b = k; }); return b; }
    return clamp(bars ? Math.floor(f * n) : Math.round(f * (n - 1)));
  };
  const xPct = (k) => ((xs ? xs[k] : bars ? padL + ((k + 0.5) / n) * plotW : padL + (n > 1 ? k / (n - 1) : 0.5) * plotW) / vbW) * 100;
  const d = i != null && n > 0 ? at(i) : null;
  const text = d ? d.t + ": " + d.rows.map((r) => r.name + " " + r.v + (r.u ? " " + r.u : "")).join(", ") : "";
  const onKey = (e) => {
    const k = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (k) { e.preventDefault(); setKbd(true); setI((p) => clamp((p == null ? n - 1 : p) + k)); }
    else if (e.key === "Home" || e.key === "End") { e.preventDefault(); setKbd(true); setI(e.key === "Home" ? 0 : n - 1); }
    else if (e.key === "Escape") setI(null);
  };
  const left = i != null ? xPct(i) : 0;
  return (
    <div ref={ref} className={"nj-ch" + (className ? " " + className : "")} style={style} tabIndex={0} role="group"
      aria-label={(label || "Chart") + ". Arrow keys read the values."}
      onMouseMove={(e) => { setKbd(false); setI(idx(e.clientX)); }} onMouseLeave={() => { if (!kbd) setI(null); }}
      onFocus={(e) => { if (e.target === e.currentTarget && i == null) { setKbd(true); setI(n - 1); } }}
      onBlur={() => { setKbd(false); setI(null); }} onKeyDown={onKey}>
      {children}
      {d && (
        <React.Fragment>
          <span className="nj-ch-x" style={{ left: left + "%" }} aria-hidden="true" />
          <div className={"nj-ch-ro" + (left > 55 ? " l" : "")} style={left > 55 ? { right: (100 - left) + "%" } : { left: left + "%" }} aria-hidden="true">
            <div className="nj-ch-t data">{d.t}</div>
            {d.rows.map((r, k) => (
              <div key={k} className="nj-ch-r">
                {r.color ? <span className="nj-ch-sw" style={{ background: r.color }} /> : null}
                <span className="nj-ch-nm">{r.name}</span>
                <span className="nj-ch-v data">{r.v}{r.u ? <span className="u"> {r.u}</span> : null}</span>
              </div>
            ))}
          </div>
        </React.Fragment>
      )}
      <span className="sr-only" aria-live="polite">{kbd ? text : ""}</span>
    </div>
  );
}
// relative time label for point k of n spread over `hours` ending now ("−3 h 20 min", "now")
function njAgoLabel(k, n, hours) {
  const min = Math.round(((n - 1 - k) / Math.max(1, n - 1)) * hours * 60);
  if (!min) return "now";
  const h = Math.floor(min / 60), m = min % 60;
  return "−" + (h ? h + " h" + (m ? " " : "") : "") + (m ? m + " min" : "");
}
Object.assign(window, { NjChartHover, njAgoLabel });
