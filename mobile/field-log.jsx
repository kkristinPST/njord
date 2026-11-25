// field-log.jsx — two field surfaces the phone was missing:
//   • MDataEntryScreen  — Manual Data Entry: record a reading where it is taken. Reads and writes
//     the DESKTOP store (deStore / nj_manual_tags_v1), so a value entered at the tank is the value
//     the control room sees. Never fork a mobile copy of the tag list.
//   • MAlarmLogScreen   — the alarm & event log (lib/alarm-log.jsx HIST), grouped by day, so
//     "what happened overnight" can be answered on shift.

/* ─────────────── Manual Data Entry ─────────────── */
function mDeTags() { return deStore.tagsSnap(); }
function useMDeTags() { return React.useSyncExternalStore(deStore.subscribe, deStore.tagsSnap); }
// The desktop groups by PATH ("Manual Measurements / DPT 1 / Tank 1"). The path IS the identity —
// showing only the leaf made "Tank 1" a top-level sibling of "DPT 1", and two tanks named Tank 1
// in different departments would render two identical headers. So: leaf emphasised, parent above it.
function mDePathParts(p) { const parts = (p || "").split(" / "); return { leaf: parts.pop() || "—", parent: parts.join(" / ") }; }
function useMDeFolders() { return React.useSyncExternalStore(deStore.subscribe, deStore.foldersSnap); }

function MDeRecordSheet({ tag }) {
  const [v, setV] = React.useState("");
  const [note, setNote] = React.useState("");
  const numeric = deIsNumeric(tag);
  const num = parseFloat(v);
  const valid = v.trim().length > 0 && (!numeric || !isNaN(num));
  const out = valid && numeric && ((tag.min != null && num < tag.min) || (tag.max != null && num > tag.max));
  const save = () => {
    if (!valid) return;
    deStore.record(tag.id, v.trim(), note.trim());
    mCloseSheet();
    mToast(tag.name + " recorded · " + v.trim() + (tag.unit ? " " + tag.unit : ""), "check");
  };
  return (
    <div className="m-sheet-scrim" onClick={mCloseSheet}>
      <div className="m-sheet" onClick={(e) => e.stopPropagation()} style={{ padding: 16, maxHeight: "92%", overflowY: "auto" }}>
        <div className="m-sheet-grip" />
        <div className="m-confirm-t" style={{ marginBottom: 4 }}>{tag.name}</div>
        <div className="m-lrow-s" style={{ marginBottom: 12 }}>{tag.path}{tag.unit ? " · " + tag.unit : ""}</div>
        <div className="m-note-field-l">Reading{tag.unit ? " (" + tag.unit + ")" : ""}</div>
        <input className="m-input" inputMode={numeric ? "decimal" : "text"} value={v}
          onChange={(e) => setV(e.target.value)} placeholder={numeric ? "Value" : "Observation"} />
        {numeric && (tag.min != null || tag.max != null) && (
          <div className={"mde-range" + (out ? " out" : "")}>
            <MIcon name={out ? "triangle-alert" : "target"} size={13} />
            {out ? "Outside the expected range " + deFmtRange(tag) : "Expected " + deFmtRange(tag)}
          </div>
        )}
        <div className="m-note-field-l" style={{ marginTop: 14 }}>Comment <span style={{ fontWeight: 400, color: "var(--slate-400)" }}>optional</span></div>
        <textarea className="m-input" rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Morning round" />
        {(tag.history || []).length > 0 && (
          <React.Fragment>
            <div className="m-note-field-l" style={{ marginTop: 14 }}>Last readings</div>
            <div className="m-list">
              {(tag.history || []).slice(0, 4).map((h, i) => (
                <div key={i} className="m-lrow" style={{ cursor: "default" }}>
                  <div className="m-lrow-main">
                    <div className="m-lrow-t data" style={{ fontSize: 14 }}>{h.value}{tag.unit ? " " + tag.unit : ""}</div>
                    <div className="m-lrow-s">{h.ts}{h.comment ? " · " + h.comment : ""}</div>
                  </div>
                </div>
              ))}
            </div>
          </React.Fragment>
        )}
        <div className="m-actions" style={{ marginTop: 14 }}>
          <button className="m-btn m-btn-secondary" onClick={mCloseSheet}>Cancel</button>
          <button className="m-btn m-btn-primary" disabled={!valid} onClick={save}><MIcon name="check" size={16} /> Record</button>
        </div>
        <div className="mde-rowacts">
          <button onClick={() => { mCloseSheet(); setTimeout(() => mSheet(<MDeTagSheet tag={tag} />), 0); }}><MIcon name="pencil" size={14} /> Edit measurement</button>
          <button className="danger" onClick={() => { mCloseSheet(); setTimeout(() => mConfirm({
            title: "Delete " + tag.name + "?", danger: true, confirmLabel: "Delete",
            body: "Removes the measurement point and its " + (tag.history || []).length + " recorded value(s).",
            onConfirm: () => { deStore.remove(tag.id); mToast(tag.name + " deleted", "trash-2"); },
          }), 0); }}><MIcon name="trash-2" size={14} /> Delete</button>
        </div>
      </div>
    </div>
  );
}

function MDataEntryScreen() {
  useNav();
  const tags = useMDeTags();
  const folders = useMDeFolders();
  const [q, setQ] = React.useState("");
  const [open, setOpen] = React.useState(() => new Set());
  const term = q.trim().toLowerCase();
  const hit = (t) => !term || t.name.toLowerCase().includes(term) || (t.path || "").toLowerCase().includes(term) || (t.unit || "").toLowerCase().includes(term);
  // folders come from the store, not from the tags, so an empty location still shows (it is where
  // the next reading goes) — sorted, which also puts a child straight under its parent
  const paths = [...new Set([...folders, ...tags.map((t) => t.path)])].sort();
  const groups = paths.map((p) => ({ path: p, items: tags.filter((t) => t.path === p && hit(t)) }))
    .filter((g) => g.items.length || !term);
  const nMatch = groups.reduce((a, g) => a + g.items.length, 0);
  const isOpen = (p) => (term ? true : !open.has(p));
  const toggle = (p) => setOpen((s) => { const n = new Set(s); if (n.has(p)) n.delete(p); else n.add(p); return n; });
  const outCount = tags.filter(deOutOfRange).length;
  return (
    <React.Fragment>
      <MHeader back title="Manual data entry" sub={tags.length + " measurement points" + (outCount ? " · " + outCount + " out of range" : "")}
        right={<button className="m-icbtn" aria-label="Add a measurement or location" onClick={() => mSheet(<MDeAddSheet />)}><MIcon name="plus" size={20} /></button>} />
      <PullScroll><div className="m-pad">
        <div className="m-searchbar" style={{ marginBottom: 10 }}>
          <MIcon name="search" size={20} color="var(--slate-400)" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search measurement or location…" aria-label="Search measurements" />
          {q && <button className="m-icbtn" aria-label="Clear search" onClick={() => setQ("")}><MIcon name="x" size={16} /></button>}
        </div>
        <div className="m-eyebrow">{term ? nMatch + " of " + tags.length + " match" : "Locations"}</div>
        {!groups.length && <MEmpty size="card" icon="search-x" title="No measurement matches" body="Search covers the measurement name, its unit and its location." />}
        {groups.map((g) => (
          <div key={g.path} className="mde-grp" style={{ marginBottom: 8 }}>
            <button className="mrp-cat mde-cat" onClick={() => toggle(g.path)} aria-expanded={isOpen(g.path)}>
              <MIcon name={isOpen(g.path) ? "folder-open" : "folder"} size={18} color="var(--slate-500)" />
              <span className="mde-cat-txt">
                {mDePathParts(g.path).parent && <span className="mde-cat-parent">{mDePathParts(g.path).parent} /</span>}
                <span className="mrp-cat-lbl">{mDePathParts(g.path).leaf}</span>
              </span>
              <span className="mrp-cat-n data">{g.items.length}</span>
              <MIcon name={isOpen(g.path) ? "chevron-up" : "chevron-down"} size={18} color="var(--slate-400)" />
            </button>
            <button className="mde-cat-more" aria-label={"Actions for " + g.path} onClick={() => mSheet(<MDeFolderActions path={g.path} />)}><MIcon name="ellipsis-vertical" size={18} /></button>
            {isOpen(g.path) && !g.items.length && <div className="m-de-help" style={{ margin: "0 0 6px 28px" }}>No measurement points here yet.</div>}
            {isOpen(g.path) && !!g.items.length && (
              <div className="m-list">
                {g.items.map((t) => {
                  const bad = deOutOfRange(t);
                  const last = (t.history || [])[0];
                  return (
                    <button key={t.id} className="m-lrow" onClick={() => mSheet(<MDeRecordSheet tag={t} />)}>
                      <span className="m-lrow-ic" style={bad ? { background: "var(--warning-bg)", color: "var(--warning-text)" } : {}}>
                        <MIcon name={bad ? "triangle-alert" : "clipboard-list"} size={18} />
                      </span>
                      <div className="m-lrow-main">
                        <div className="m-lrow-t">{t.name}</div>
                        <div className="m-lrow-s">{last ? "Last " + last.ts : "Never recorded"}</div>
                      </div>
                      <span className="m-lrow-r">
                        <span className="mde-val data" data-out={bad ? "1" : null}>{t.value}{t.unit ? <span className="u"> {t.unit}</span> : null}</span>
                        <MIcon name="plus" size={16} color="var(--slate-400)" />
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        ))}
        <div className="m-de-help" style={{ marginTop: 12 }}>Readings go straight into the same register the control room reads. Tap a measurement to record one.</div>
      </div></PullScroll>
    </React.Fragment>
  );
}


/* ── create / edit: mobile must be able to ADD, not just record. Same deStore, same fields as the
   desktop TagDialog / FolderDialog (screens/data-entry.jsx) — never a second tag model. ── */
function mDeTs() {
  const n = new Date();
  const p = (x) => String(x).padStart(2, "0");
  return p(n.getDate()) + "." + p(n.getMonth() + 1) + "." + n.getFullYear() + ", " + p(n.getHours()) + ":" + p(n.getMinutes());
}
const M_DE_NEW = "__new__";
function MDeTagSheet({ tag, seedPath }) {
  const folders = deStore.foldersSnap();
  const editing = !!tag;
  const [f, setF] = React.useState(() => tag
    ? { path: tag.path, name: tag.name, value: tag.value, unit: tag.unit || "", decimals: tag.decimals == null ? "" : String(tag.decimals), min: tag.min == null ? "" : String(tag.min), max: tag.max == null ? "" : String(tag.max), building: tag.building || "", department: tag.department || "", comment: "" }
    : { path: seedPath || folders[0] || "", name: "", value: "", unit: "", decimals: "", min: "", max: "", building: "", department: "", comment: "" });
  const [newPath, setNewPath] = React.useState("");
  const [ctx, setCtx] = React.useState(false);
  const set = (k, v) => setF((s) => ({ ...s, [k]: v }));
  const path = f.path === M_DE_NEW ? newPath.trim() : f.path;
  const valid = path && f.name.trim() && f.value.trim();
  const parseN = (v) => (v.trim() === "" ? null : (isNaN(parseFloat(v)) ? null : parseFloat(v)));
  const save = () => {
    if (!valid) return;
    const base = { path, name: f.name.trim(), value: f.value.trim(), unit: f.unit.trim(),
      decimals: f.decimals.trim() === "" ? null : parseInt(f.decimals, 10), min: parseN(f.min), max: parseN(f.max),
      building: f.building.trim(), department: f.department.trim() };
    if (editing) { deStore.update(tag.id, base); mToast(base.name + " updated", "check"); }
    else { deStore.add({ id: "mt" + Date.now(), ...base, history: [{ value: base.value, comment: f.comment.trim(), ts: mDeTs() }] }); mToast(base.name + " created in " + path, "check"); }
    mCloseSheet();
  };
  return (
    <div className="m-sheet-scrim" onClick={mCloseSheet}>
      <div className="m-sheet" onClick={(e) => e.stopPropagation()} style={{ padding: 16, maxHeight: "92%", overflowY: "auto" }}>
        <div className="m-sheet-grip" />
        <div className="m-confirm-t" style={{ marginBottom: 12 }}>{editing ? "Edit measurement" : "New measurement"}</div>
        <div className="m-note-field-l">Location</div>
        <select className="m-note-select" value={f.path} onChange={(e) => set("path", e.target.value)} aria-label="Location">
          {folders.map((p) => <option key={p} value={p}>{p}</option>)}
          <option value={M_DE_NEW}>New location…</option>
        </select>
        {f.path === M_DE_NEW && <input className="m-input" style={{ marginTop: 8 }} value={newPath} onChange={(e) => setNewPath(e.target.value)} placeholder="Manual Readings / DPT 3" aria-label="New location path" />}
        <div className="m-note-field-l" style={{ marginTop: 14 }}>Name</div>
        <input className="m-input" value={f.name} onChange={(e) => set("name", e.target.value)} placeholder="Water temperature" />
        <div className="mde-2col">
          <div><div className="m-note-field-l">{editing ? "Current value" : "First reading"}</div>
            <input className="m-input" value={f.value} onChange={(e) => set("value", e.target.value)} placeholder="Value" /></div>
          <div><div className="m-note-field-l">Unit</div>
            <input className="m-input" value={f.unit} onChange={(e) => set("unit", e.target.value)} placeholder="°C" /></div>
        </div>
        <div className="mde-2col">
          <div><div className="m-note-field-l">Min</div>
            <input className="m-input" inputMode="decimal" value={f.min} onChange={(e) => set("min", e.target.value)} placeholder="—" /></div>
          <div><div className="m-note-field-l">Max</div>
            <input className="m-input" inputMode="decimal" value={f.max} onChange={(e) => set("max", e.target.value)} placeholder="—" /></div>
        </div>
        {!editing && (
          <React.Fragment>
            <div className="m-note-field-l" style={{ marginTop: 14 }}>Comment <span style={{ fontWeight: 400, color: "var(--slate-400)" }}>optional</span></div>
            <textarea className="m-input" rows={2} value={f.comment} onChange={(e) => set("comment", e.target.value)} placeholder="Morning round" />
          </React.Fragment>
        )}
        <button className="mde-ctx" onClick={() => setCtx((s) => !s)}><MIcon name={ctx ? "minus" : "plus"} size={14} /> {ctx ? "Hide" : "Show"} optional context</button>
        {ctx && (
          <React.Fragment>
            <div className="mde-2col">
              <div><div className="m-note-field-l">Decimals</div>
                <input className="m-input" inputMode="numeric" value={f.decimals} onChange={(e) => set("decimals", e.target.value)} placeholder="1" /></div>
              <div><div className="m-note-field-l">Building</div>
                <select className="m-note-select" value={f.building} onChange={(e) => set("building", e.target.value)} aria-label="Building"><option value="">—</option>{DE_BUILDINGS.map((b) => <option key={b} value={b}>{b}</option>)}</select></div>
            </div>
            <div className="m-note-field-l" style={{ marginTop: 14 }}>Department</div>
            <select className="m-note-select" value={f.department} onChange={(e) => set("department", e.target.value)} aria-label="Department"><option value="">—</option>{DE_DEPTS.map((d) => <option key={d} value={d}>{d}</option>)}</select>
          </React.Fragment>
        )}
        <div className="m-actions" style={{ marginTop: 14 }}>
          <button className="m-btn m-btn-secondary" onClick={mCloseSheet}>Cancel</button>
          <button className="m-btn m-btn-primary" disabled={!valid} onClick={save}><MIcon name="check" size={16} /> {editing ? "Save" : "Create"}</button>
        </div>
      </div>
    </div>
  );
}

function MDeFolderSheet({ folder, seedParent }) {
  const folders = deStore.foldersSnap();
  const renaming = !!folder;
  const [parent, setParent] = React.useState(renaming ? "" : (seedParent || ""));
  const [name, setName] = React.useState(renaming ? (folder.split(" / ").pop() || "") : "");
  const path = renaming
    ? [...folder.split(" / ").slice(0, -1), name.trim()].filter(Boolean).join(" / ")
    : [parent, name.trim()].filter(Boolean).join(" / ");
  // an empty name collapses `path` to the parent, which by definition exists — the clash test
  // must not fire before anything is typed
  const clash = !!name.trim() && path !== folder && folders.includes(path);
  const valid = !!name.trim() && !clash;
  const save = () => {
    if (!valid) return;
    if (renaming) { deStore.renameFolder(folder, path); mToast("Location renamed to " + path, "check"); }
    else { deStore.addFolder(path); mToast(path + " created", "check"); }
    mCloseSheet();
  };
  return (
    <div className="m-sheet-scrim" onClick={mCloseSheet}>
      <div className="m-sheet" onClick={(e) => e.stopPropagation()} style={{ padding: 16, maxHeight: "88%", overflowY: "auto" }}>
        <div className="m-sheet-grip" />
        <div className="m-confirm-t" style={{ marginBottom: 12 }}>{renaming ? "Rename location" : "New location"}</div>
        {!renaming && (
          <React.Fragment>
            <div className="m-note-field-l">Inside</div>
            <select className="m-note-select" value={parent} onChange={(e) => setParent(e.target.value)} aria-label="Parent location">
              <option value="">Top level</option>
              {folders.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </React.Fragment>
        )}
        <div className="m-note-field-l" style={{ marginTop: 14 }}>Name</div>
        <input className="m-input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Tank 5" />
        <div className={"mde-range" + (clash ? " out" : "")}>
          <MIcon name={clash ? "triangle-alert" : "folder"} size={13} />
          {clash ? "That location already exists" : (name.trim() ? path : "Pick a name")}
        </div>
        <div className="m-actions" style={{ marginTop: 14 }}>
          <button className="m-btn m-btn-secondary" onClick={mCloseSheet}>Cancel</button>
          <button className="m-btn m-btn-primary" disabled={!valid} onClick={save}><MIcon name="check" size={16} /> {renaming ? "Rename" : "Create"}</button>
        </div>
      </div>
    </div>
  );
}

// header + : one chooser rather than two competing buttons
function MDeAddSheet() {
  const go = (node) => { mCloseSheet(); setTimeout(() => mSheet(node), 0); };
  return (
    <div className="m-sheet-scrim" onClick={mCloseSheet}>
      <div className="m-sheet" onClick={(e) => e.stopPropagation()} style={{ padding: 16 }}>
        <div className="m-sheet-grip" />
        <div className="m-confirm-t" style={{ marginBottom: 10 }}>Add</div>
        <div className="m-list">
          <button className="m-lrow" onClick={() => go(<MDeTagSheet />)}>
            <span className="m-lrow-ic"><MIcon name="clipboard-list" size={18} /></span>
            <div className="m-lrow-main"><div className="m-lrow-t">New measurement</div><div className="m-lrow-s">A point you record readings against</div></div>
            <MIcon name="chevron-right" size={18} color="var(--slate-400)" />
          </button>
          <button className="m-lrow" onClick={() => go(<MDeFolderSheet />)}>
            <span className="m-lrow-ic"><MIcon name="folder-plus" size={18} /></span>
            <div className="m-lrow-main"><div className="m-lrow-t">New location</div><div className="m-lrow-s">A folder to group measurements</div></div>
            <MIcon name="chevron-right" size={18} color="var(--slate-400)" />
          </button>
        </div>
      </div>
    </div>
  );
}

function MDeFolderActions({ path }) {
  const go = (node) => { mCloseSheet(); setTimeout(() => mSheet(node), 0); };
  const tags = deStore.tagsSnap().filter((t) => t.path === path || t.path.startsWith(path + " / "));
  return (
    <div className="m-sheet-scrim" onClick={mCloseSheet}>
      <div className="m-sheet" onClick={(e) => e.stopPropagation()} style={{ padding: 16 }}>
        <div className="m-sheet-grip" />
        <div className="m-confirm-t" style={{ marginBottom: 2 }}>{path}</div>
        <div className="m-lrow-s" style={{ marginBottom: 10 }}>{tags.length} measurement{tags.length === 1 ? "" : "s"} inside</div>
        <div className="m-list">
          <button className="m-lrow" onClick={() => go(<MDeTagSheet seedPath={path} />)}>
            <span className="m-lrow-ic"><MIcon name="plus" size={18} /></span>
            <div className="m-lrow-main"><div className="m-lrow-t">New measurement here</div></div>
          </button>
          <button className="m-lrow" onClick={() => go(<MDeFolderSheet seedParent={path} />)}>
            <span className="m-lrow-ic"><MIcon name="folder-plus" size={18} /></span>
            <div className="m-lrow-main"><div className="m-lrow-t">New sublocation</div></div>
          </button>
          <button className="m-lrow" onClick={() => go(<MDeFolderSheet folder={path} />)}>
            <span className="m-lrow-ic"><MIcon name="pencil" size={18} /></span>
            <div className="m-lrow-main"><div className="m-lrow-t">Rename</div></div>
          </button>
          <button className="m-lrow" onClick={() => { mCloseSheet(); setTimeout(() => mConfirm({
            title: "Delete " + path + "?", danger: true, confirmLabel: "Delete location",
            body: tags.length ? "This deletes the location and the " + tags.length + " measurement(s) inside it, with their history." : "The location is empty.",
            onConfirm: () => { deStore.removeFolderDeep(path); mToast(path + " deleted", "trash-2"); },
          }), 0); }}>
            <span className="m-lrow-ic" style={{ background: "var(--critical-bg)", color: "var(--critical-text)" }}><MIcon name="trash-2" size={18} /></span>
            <div className="m-lrow-main"><div className="m-lrow-t" style={{ color: "var(--critical-text)" }}>Delete location</div></div>
          </button>
        </div>
      </div>
    </div>
  );
}

/* ─────────────── Alarm & event log ─────────────── */
const M_LOG_EVENTS = ["All", "Activated", "Returned", "Acknowledged"]; // every one of these exists in HIST
function MAlarmLogScreen() {
  useNav();
  const [q, setQ] = React.useState("");
  const [ev, setEv] = React.useState("All");
  const [day, setDay] = React.useState("All");
  const days = njLogDays();
  const rows = HIST.filter((r) => (ev === "All" || r.event === ev) && (day === "All" || njLogDay(r) === day) && alarmMatch(r, q));
  const byDay = [...new Set(rows.map(njLogDay))].map((d) => ({ d, items: rows.filter((r) => njLogDay(r) === d) }));
  return (
    <React.Fragment>
      <MHeader back title="Alarm log" sub={rows.length + " of " + HIST.length + " events" + (day === "All" ? "" : " · " + day)} />
      <div style={{ padding: "0 16px 8px" }}>
        <div className="m-searchbar" style={{ marginBottom: 8 }}>
          <MIcon name="search" size={20} color="var(--slate-400)" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search tag, area or alarm text…" aria-label="Search the alarm log" />
          {q && <button className="m-icbtn" aria-label="Clear search" onClick={() => setQ("")}><MIcon name="x" size={16} /></button>}
        </div>
        <div className="m-seg" style={{ marginBottom: 8 }}>
          {M_LOG_EVENTS.map((e) => <button key={e} className={ev === e ? "on" : ""} onClick={() => setEv(e)}>{e}</button>)}
        </div>
        <div className="m-chips">
          <button className={"m-chip" + (day === "All" ? " on" : "")} onClick={() => setDay("All")}>All days</button>
          {days.map((d) => <button key={d} className={"m-chip" + (day === d ? " on" : "")} onClick={() => setDay(d)}>{d.slice(0, 5)}</button>)}
        </div>
      </div>
      <PullScroll><div className="m-pad">
        {!rows.length && <MEmpty size="card" icon="search-x" title="No events match" body="Clear the event or day filter, or search a different tag." />}
        {byDay.map((g) => (
          <React.Fragment key={g.d}>
            <div className="m-eyebrow">{g.d} <span style={{ fontWeight: 400, color: "var(--slate-400)" }}>{g.items.length}</span></div>
            <div className="m-list" style={{ marginBottom: 10 }}>
              {g.items.map((r, i) => {
                const lvl = mFacSev(r.level);
                return (
                  <div key={i} className="m-lrow mlog-row" style={{ cursor: "default" }}>
                    <span className="mlog-rail" style={{ background: MSEV[lvl].dot }} />
                    <div className="m-lrow-main">
                      <div className="m-lrow-t" style={{ fontSize: 14 }}>{r.alarm}</div>
                      <div className="m-lrow-s">{r.area} · <span className="data">{r.tag}</span></div>
                    </div>
                    <span className="mlog-meta">
                      <span className={"mlog-ev ev-" + r.event.toLowerCase()}>{r.event}</span>
                      <span className="data mlog-time">{r.t.slice(11, 19)}</span>
                      {r.user && r.user !== "\u2014" && <span className="mlog-user">{r.user}</span>}
                    </span>
                  </div>
                );
              })}
            </div>
          </React.Fragment>
        ))}
      </div></PullScroll>
    </React.Fragment>
  );
}
Object.assign(window, { MDataEntryScreen, MAlarmLogScreen, MDeRecordSheet, MDeTagSheet, MDeFolderSheet, MDeAddSheet, MDeFolderActions });
