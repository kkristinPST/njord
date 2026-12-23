// feeding.jsx — Fish Feeding redesign (tank feeder cards).
// Editable fields open the param popup (njEditParam); the feed curve opens the
// distribution editor; a Feeder button opens the feeder-detail popup. Feed type +
// calibration are surfaced on the card (per spec: essential, never hidden).
// Store + dialogs live in screens/feeding-dialogs.jsx (loaded before this file).

function Sparkline({ vals, custom }) {
  const n = vals.length;
  const sum = vals.reduce((a, b) => a + b, 0) || 1;
  const W = 240, H = 52, pad = 2;
  // drawn against at least twice the average hour, so an Even plan sits at half height and reads as
  // a level line (scaled to its own max it filled the box and looked empty); peaks keep their shape
  const max = Math.max(Math.max(...vals), (2 * sum) / n) || 1;
  // no side padding: on the card the curve runs edge to edge (only the stroke needs room top/bottom)
  const xs = (i) => (i / (n - 1)) * W;
  const ys = (v) => H - pad - (v / max) * (H - pad * 2);
  const line = vals.map((v, i) => `${i === 0 ? "M" : "L"}${xs(i).toFixed(1)},${ys(v).toFixed(1)}`).join(" ");
  const area = line + ` L${xs(n - 1).toFixed(1)},${H} L${xs(0).toFixed(1)},${H} Z`;
  const col = custom ? "var(--primary)" : "var(--slate-400)";
  const gid = "fg" + (custom ? 1 : 0) + n;
  return (
    <svg className="spark" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none">
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={custom ? "rgba(0,174,238,0.20)" : "rgba(148,163,184,0.18)"} />
          <stop offset="100%" stopColor="rgba(0,0,0,0)" />
        </linearGradient>
      </defs>
      {custom && <path d={area} fill={`url(#${gid})`} />}
      <path d={line} fill="none" stroke={col} strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

function EditField({ n, field, label, value, unit, min, max, step, dec }) {
  const EditBox = window.EditBox;
  return (
    <div className="ff-field">
      <span className="ff-field-l">{label}</span>
      <EditBox tank={n} field={field} label={label} value={value} unit={unit} min={min} max={max} step={step} dec={dec} />
    </div>
  );
}

// customizable field catalog — legacy's "Customize view" checklist, adapted to our card
// language (checkboxes with click-anywhere labels, persisted across the facility view).
const FF_FIELDS = [
  { key: "ff", label: "Feed factor", kind: "edit", unit: "", min: 0, max: 2, step: 0.01, dec: 2, def: true },
  { key: "af", label: "Activity factor", kind: "edit", unit: "%", min: 0, max: 100, step: 1, dec: 0, def: true },
  { key: "bf", label: "Base feed", kind: "edit", unit: "kg", min: 0, max: 200, step: 0.1, dec: 1, def: true },
  { key: "aw", label: "Avg. weight", kind: "edit", unit: "g", min: 0, max: 8000, step: 0.1, dec: 1, def: true },
  { key: "pop", grp: "fish", label: "Population", kind: "ro", def: true, get: (t) => t.pop.toLocaleString("nb-NO") },
  { key: "bio", grp: "fish", label: "Biomass", kind: "ro", unit: "kg", def: true, get: (t) => t.bio.toLocaleString("nb-NO") },
  { key: "recalc", grp: "calc", label: "Recalculation time", kind: "ro", def: false, get: () => "00:00" },
  { key: "temp", grp: "calc", label: "Temperature", kind: "ro", unit: "°C", def: false, get: (t) => t.temp.toFixed(1) },
  { key: "tsgr", grp: "calc", label: "Table SGR", kind: "ro", unit: "%", def: false, get: (t) => t.tsgr.toFixed(2) },
  { key: "csgr", grp: "calc", label: "Calculated SGR", kind: "ro", unit: "%", def: false, get: (t) => t.csgr.toFixed(2) },
  { key: "feedpct", grp: "calc", label: "Feed percentage", kind: "ro", unit: "%", def: false, get: (t) => (t.target > 0 ? (t.target / t.bio * 100) : 0).toFixed(2) },
  { key: "feedcycle", grp: "today", label: "Feed current cycle", kind: "ro", unit: "kg", def: false, get: (t) => (t.target * 0.33).toFixed(1) },
  { key: "handfeedcycle", grp: "today", label: "Hand feed current cycle", kind: "ro", unit: "kg", def: false, get: (t) => (t.target * 0.02 + window.ffHand(t.n)).toFixed(1) },
  { key: "feedday", grp: "today", label: "Feed current day", kind: "ro", unit: "kg", def: false, get: (t) => window.ffAutoFed(t).toFixed(1) },
  { key: "handfeedday", grp: "today", label: "Hand feed current day", kind: "ro", unit: "kg", def: false, get: (t) => window.ffHand(t.n).toFixed(1) },
  { key: "feedyest", grp: "yest", label: "Feed yesterday", kind: "ro", unit: "kg", def: false, get: (t) => (t.target * 0.89).toFixed(1) },
  { key: "handfeedyest", grp: "yest", label: "Hand feed yesterday", kind: "ro", unit: "kg", def: false, get: () => "0.0" },
  { key: "handfeed", grp: "today", label: "Hand feed", kind: "action", def: false, actionLabel: "Register" },
  { key: "boost", grp: "today", label: "Boost feed", kind: "action", def: false, actionLabel: "Start" },
  { key: "dailyinc", grp: "calc", label: "Daily feed increase", kind: "ro", unit: "%", def: false, get: (t) => t.dailyInc.toFixed(1) },
  { key: "estgrowth", grp: "fish", label: "Estimated growth", kind: "ro", unit: "kg", def: false, get: (t) => (t.bio * (1 + t.csgr / 100)).toFixed(1) },
];
// Read-only rows are shown in these groups, in this order (not in the catalog's order), so a card
// with every value switched on reads as four short blocks instead of one 17-line list.
const FF_GROUPS = [
  { id: "fish", label: "Fish" },
  { id: "calc", label: "Feed calculation" },
  { id: "today", label: "Feed today" },
  { id: "yest", label: "Yesterday" },
];
const FF_VIEW_LS = "nj_ff_view_v1";
function useFfView() {
  const [vis, setVis] = React.useState(() => {
    try { const s = JSON.parse(localStorage.getItem(FF_VIEW_LS)); if (Array.isArray(s)) return new Set(s); } catch (e) {}
    return new Set(FF_FIELDS.filter((f) => f.def).map((f) => f.key));
  });
  React.useEffect(() => { try { localStorage.setItem(FF_VIEW_LS, JSON.stringify([...vis])); } catch (e) {} }, [vis]);
  const toggle = (k) => setVis((s) => { const n = new Set(s); n.has(k) ? n.delete(k) : n.add(k); return n; });
  // explicit on/off for drag-to-toggle: every row a stroke passes gets the SAME state
  const setOne = (k, on) => setVis((s) => { if (s.has(k) === on) return s; const n = new Set(s); on ? n.add(k) : n.delete(k); return n; });
  return { vis, toggle, setOne };
}

function FfCustomizeView({ vis, toggle, setOne }) {
  const [open, setOpen] = React.useState(false);
  // press a row and drag over others to switch them all the same way (see useDragToggle)
  const paint = useDragToggle((k) => vis.has(k), setOne);
  const ref = React.useRef(null);
  React.useEffect(() => {
    if (!open) return;
    const away = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === "Escape") { e.preventDefault(); setOpen(false); } };
    document.addEventListener("mousedown", away); document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", away); document.removeEventListener("keydown", esc); };
  }, [open]);
  return (
    <div style={{ position: "relative" }} ref={ref}>
      <button className="btn btn-secondary" onClick={() => setOpen((o) => !o)} aria-haspopup="true" aria-expanded={open}><Icon name="columns-3" size={16} /> Customize view</button>
      {open && (
        <div className="ff-cv-pop" role="group" aria-label="Visible values">
          <div className="ff-cv-h"><span>Value</span><span>Display / hide</span></div>
          <div className="ff-cv-list">
            {FF_FIELDS.map((f) => {
              const on = vis.has(f.key);
              return (
                <label key={f.key} className="ff-cv-row" {...njCheckable(() => toggle(f.key), { on, label: f.label })} {...paint(f.key)}>
                  <span className="ff-cv-lbl">{f.label}</span>
                  <span className="ff-cv-box" data-dt-handle=""><Check on={on} /></span>
                </label>
              );
            })}
          </div>
          <div className="ff-cv-hint">Drag over the boxes to set several at once.</div>
        </div>
      )}
    </div>
  );
}

// ── feedscrew strip ─────────────────────────────────────────────────────────────
// A tank may drive 1..n feedscrews. Tank-level values (feed factor, biomass, curve, daily
// target) are SHARED; progress, feed type and calibration are per screw — they are separate
// machines with their own hopper batch and their own calibration. Screw 1 keeps the
// unsuffixed store keys (see ffKey), so single-screw tanks are unchanged.
function FfScrews({ t, n, screws, target, fed, hand, planPct, hyflow }) {
  const [open, setOpen] = React.useState(false);
  const stopped = screws.filter((s, i) => !window.ffRunning(t, i + 1)).length;
  const manual = window.ffManCount(t);
  return (
    <div className={"ff-screws" + (open ? " open" : "")}>
      <button className="ff-screws-h" aria-expanded={open} onClick={() => setOpen((o) => !o)}
        title={open ? "Hide the individual feedscrews" : "Show each feedscrew's feed type, calibration and progress"}>
        <Icon name={open ? "chevron-down" : "chevron-right"} size={14} />
        <span>{screws.length} feedscrews</span>
        {stopped > 0 && <span className="ff-screws-run">{stopped} stopped</span>}
        {manual > 0 && <span className="ff-screws-run" title="Not following the feed calculation">{manual} manual</span>}
        <span className="ff-split">{screws.map((s) => s.share).join(" / ")} % of the daily dose</span>
      </button>
      {open && (
        <React.Fragment>
          {screws.map((s, i) => (
            <FfScrewStrip key={i} t={t} n={n} s={i + 1} screw={s} share={s.share} target={target} planPct={planPct} hyflow={hyflow} />
          ))}
          <div className="ff-screw-sum"><span>Total fed today{hand > 0 ? " · incl. " + hand.toFixed(1) + " kg hand feed" : ""}</span><span className="data">{fed.toFixed(1)} <span className="u">/ {target.toFixed(1)} kg</span></span></div>
        </React.Fragment>
      )}
    </div>
  );
}

function FfScrewStrip({ t, n, s, screw, share, target, planPct = 0, hyflow }) {
  const g = window.feedGet, K = window.ffKey;
  const feedType = g(n, K("feedType", s), screw.feedType);
  const calib = g(n, K("calib", s), screw.calib);
  const st = target * share / 100, sf = window.ffScrewFed(t, s);
  const sPlan = st * planPct / 100, sDiff = sf - sPlan;
  const sTip = "FDR" + s + " · planned by now " + sPlan.toFixed(1) + " kg · " + (Math.abs(sDiff) < 0.05 ? "on plan" : Math.abs(sDiff).toFixed(1) + " kg " + (sDiff < 0 ? "behind" : "ahead"));
  const pct = st > 0 ? Math.min(100, Math.round((sf / st) * 100)) : 0;
  const stopped = !window.ffRunning(t, s);
  const man = window.ffMode(n, s);
  const manChip = man && <span className="ff-screws-run ff-man" title={"Manual · " + man.reason + " · returns to Auto at " + window.ffClock(man.until)}>Manual</span>;
  // Single-screw tank: one summary line, same height as the collapsed multi-screw header, so
  // tank-level values line up across the card grid.
  if (share >= 100) return (
    <button className="ff-feedstrip ff-screw ff-screw-solo" onClick={() => window.openFeederDialog(n, s, hyflow)} title="Open feeder settings">
      <span className="ff-screw-id">
        <Dot level={stopped ? "diagnostic" : "ok"} size={8} />
        <span className="ff-screw-tag">FDR{s}</span>
        {manChip}
      </span>
      <span className="ff-solo-sum">
        <span className="ff-solo-type">{feedType}</span>
        <span className="ff-solo-sep">·</span>
        <span className="ff-solo-cal data">{calib.toFixed(1)} <span className="u">g/rot</span></span>
      </span>
      <Icon name="settings" size={14} color="var(--slate-400)" />
    </button>
  );
  return (
    <button className="ff-feedstrip ff-screw" onClick={() => window.openFeederDialog(n, s, hyflow)} title={"Open feeder " + s + " settings"}>
      <span className="ff-screw-id">
        <Dot level={stopped ? "diagnostic" : "ok"} size={8} />
        <span className="ff-screw-tag">FDR{s}</span>
        {share < 100 && <span className="ff-screw-split">{share} %</span>}
        {manChip}
      </span>
      <span className="ff-screw-prog" hidden={share >= 100}>
        <span className="ff-bar-wrap" title={sTip}>
          <span className="ff-screw-bar"><span className="ff-screw-fill" style={{ width: pct + "%" }} /></span>
          {st > 0 && <span className="ff-plan-tick" style={{ left: planPct + "%" }} />}
        </span>
        <span className="ff-screw-fed data">{sf.toFixed(1)} <span className="u">/ {st.toFixed(1)} kg</span></span>
      </span>
      <span className="ff-fs-cell ff-sc-type">
        <span className="ff-fs-l">Feed type</span>
        <span className="ff-fs-v">{feedType}</span>
      </span>
      <span className="ff-fs-cell ff-sc-cal">
        <span className="ff-fs-l">Calibration</span>
        <span className="ff-fs-v data">{calib.toFixed(1)} <span className="u">g/rot</span></span>
      </span>
      <Icon name="settings" size={14} color="var(--slate-400)" />
    </button>
  );
}
// Share of today's target the feed curve should have delivered by now (demo clock).
function ffPlanPct(dist) {
  const d = new Date(typeof njNow === "function" ? njNow() : Date.now());
  const h = d.getHours(), frac = (d.getMinutes() + d.getSeconds() / 60) / 60;
  const tot = dist.reduce((a, b) => a + b, 0);
  if (!tot) return 0;
  let done = 0;
  for (let i = 0; i < h; i++) done += dist[i];
  done += dist[h] * frac;
  return Math.min(100, (done / tot) * 100);
}
function ffScrews(t) {
  return t.screws && t.screws.length ? t.screws : [{ feedType: t.feedType, calib: t.calib, share: 100 }];
}

// Shared feeding block: the whole tank-level feeding record. Used by the Feeding card AND by
// the HyFlow screen (showScrews={false} there — HyFlow renders its own richer screw rows).
function FfFeedBlock({ t, vis, hyflow, showScrews = true }) {
  const { n } = t;
  const g = window.feedGet;
  const paused = g(n, "paused", t.paused);
  const ff = g(n, "ff", t.ff);
  const af = g(n, "af", t.af);
  const aw = g(n, "aw", t.aw);
  const bf = g(n, "bf", t.bf);
  const dist = window.feedDist(n);
  const custom = window.feedCustom(n);
  const screws = ffScrews(t);
  const target = t.target;
  const hand = window.ffHand(n);
  const fed = window.ffAutoFed(t) + hand;
  const pct = target > 0 ? Math.min(100, Math.round((fed / target) * 100)) : 0;
  const planPct = ffPlanPct(dist);
  const planKg = target * planPct / 100;
  const diff = fed - planKg;
  const planTip = "Planned by now " + planKg.toFixed(1) + " kg · " + (Math.abs(diff) < 0.05 ? "on plan" : (diff < 0 ? Math.abs(diff).toFixed(1) + " kg behind" : diff.toFixed(1) + " kg ahead"));
  return (
    <React.Fragment>
      <div className="ff-progress">
        <div className="ff-bar-wrap" title={planTip}>
          <div className="ff-bar"><div className="ff-fill" style={{ width: pct + "%" }} /></div>
          {target > 0 && <span className="ff-plan-tick" style={{ left: planPct + "%" }} role="img" aria-label={planTip} />}
        </div>
        <div className="ff-progress-lbl">
          <span className="data ff-fed">{fed.toFixed(1)} <span className="u">kg fed</span></span>
          <span className="data ff-target">today {target.toFixed(1)} <span className="u">kg/d</span></span>
        </div>
      </div>

      {showScrews && (
        screws.length === 1
          ? <FfScrewStrip t={t} n={n} s={1} screw={screws[0]} share={100} target={target} planPct={planPct} hyflow={hyflow} />
          : <FfScrews t={t} n={n} screws={screws} target={target} fed={fed} hand={hand} planPct={planPct} hyflow={hyflow} />
      )}

      <div className="ff-grid">
        {FF_FIELDS.filter((f) => f.kind === "edit" && vis.has(f.key)).map((f) => (
          <EditField key={f.key} n={n} field={f.key} label={f.label} value={{ ff, af, aw, bf }[f.key]} unit={f.unit} min={f.min} max={f.max} step={f.step} dec={f.dec} />
        ))}
      </div>

      {/* Label | value | unit columns: the numbers share one right edge whatever their unit, and the
          groups only get a heading when more than one is on (the default card shows Fish only). */}
      {(() => {
        const groups = FF_GROUPS.map((gr) => ({ gr, fields: FF_FIELDS.filter((f) => f.grp === gr.id && vis.has(f.key)) })).filter((x) => x.fields.length);
        if (!groups.length) return null;
        const heads = groups.length > 1;
        return (
          <div className="ff-rows">
            {groups.map(({ gr, fields }) => (
              <div className="ff-rgroup" key={gr.id} role="group" aria-label={gr.label}>
                {heads && <div className="ff-rgroup-h">{gr.label}</div>}
                {fields.map((f) => <FfRow key={f.key} f={f} t={t} n={n} />)}
              </div>
            ))}
          </div>
        );
      })()}

      <button className="ff-curve" onClick={() => window.openFeedDistribution(n, target)} title="Edit feed distribution">
        <span className="ff-curve-head">
          <span className="eyebrow">Feed curve · 24 h</span>
          <span className={"ff-curve-tag" + (custom ? " on" : "")}>{custom ? "Custom" : "Even"}</span>
        </span>
        <Sparkline vals={dist} custom={custom} />
        {!custom && <span className="ff-curve-cap">Same amount every hour</span>}
        <span className="ff-curve-edit"><Icon name="pencil" size={12} /> Edit distribution</span>
      </button>
    </React.Fragment>
  );
}

// one read-only value (or one action) in the card's grouped list
function FfRow({ f, t, n }) {
  if (f.key === "handfeed") return (
    <div className="ff-row ff-row-act"><span className="ff-row-l">Hand feed</span><button className="btn btn-secondary btn-sm" onClick={() => window.ffRegisterHand(n)}>Register</button></div>
  );
  if (f.key === "boost") return (
    <div className="ff-row ff-row-act"><span className="ff-row-l">Boost feed</span><button className="btn btn-secondary btn-sm" onClick={() => njGate("Fish Feeding", "Adjust Feed Rate", "boost feed") && openDialog(<ConfirmDialog title={"Start a feed boost on Tank " + n + "?"} icon="utensils"
      message="The feed screw runs one extra minute of feed now, on top of the plan." detail="Logged to Maneuver history." confirmLabel="Start boost"
      onConfirm={() => njToast("Feed boost started · Tank " + n + " · 1 min", "Maneuver history", () => window.__njNavigate && window.__njNavigate("maneuver"))} />)} {...njGateAttrs("Fish Feeding", "Adjust Feed Rate", "boost feed")}>Start</button></div>
  );
  return (
    <div className="ff-row"><span className="ff-row-l">{f.label}</span><span className="data ff-row-v">{f.get(t)}</span><span className="ff-row-u">{f.unit || ""}</span></div>
  );
}

function TankCard({ t, alarmLevel, alarmText, vis }) {
  const { n } = t;
  const paused = window.feedGet(n, "paused", t.paused);
  const screws = ffScrews(t);

  return (
    <div className={"card ff-card" + (alarmLevel ? " ff-card-alarm" : "")}>
      <div className="ff-head">
        <div>
          <div className="ff-title">Tank {n}</div>
          <div className="ff-feeder">{screws.length === 1 ? "Feeder 1" : screws.length + " feedscrews"}</div>
        </div>
        {alarmText
          ? <span className="evt ff-alm" title={alarmText}><Dot level={alarmLevel} size={8} /> {alarmText}</span>
          : t.active === false
            ? <span className="ff-state-chip paused"><span className="st-mark" aria-hidden="true" /> Deactivated</span>
            : <span className={"ff-state-chip " + (paused ? "paused" : "run")}>
              <span className={"st-mark" + (paused ? "" : " on")} aria-hidden="true" /> {paused ? "Paused" : "In operation"}
            </span>}
      </div>
      <FfFeedBlock t={t} vis={vis} />
    </div>
  );
}

// `yest` = feed delivered yesterday, `cycle` = feed delivered this production cycle. Both are
// per-tank facts with no derivation available, so they live in the register; the dialog had
// them as one literal reported identically on all eight tanks.
const TANKS = [
  { n: 1, fed: 4.5, target: 8.8, ff: 0.90, af: 65, aw: 2.1, bf: 13.6, pop: 149041, bio: 308, feedType: "Aller Infinity", calib: 148.0, paused: false, temp: 13.1, tsgr: 4.7, csgr: 3.9, dailyInc: 2.4, yest: 8.6, cycle: 392 },
  { n: 2, fed: 10.3, target: 20.4, ff: 0.90, af: 70, aw: 3.6, bf: 29.1, pop: 206271, bio: 734, feedType: "Aller Infinity", calib: 152.0, paused: false, temp: 13.4, tsgr: 4.93, csgr: 4.19, dailyInc: 2.7, yest: 19.8, cycle: 906,
    screws: [{ feedType: "Aller Infinity", calib: 152.0, share: 60 }, { feedType: "Aller Infinity", calib: 149.5, share: 40 }] },
  { n: 3, fed: 9.8, target: 19.4, ff: 0.90, af: 75, aw: 3.6, bf: 25.8, pop: 180429, bio: 653, feedType: "Aller Thalassa", calib: 148.0, paused: false, temp: 13.2, tsgr: 4.6, csgr: 3.8, dailyInc: 2.3, yest: 18.6, cycle: 841,
    screws: [{ feedType: "Aller Thalassa", calib: 148.0, share: 50 }, { feedType: "Aller Futura", calib: 146.0, share: 50, running: false }] },
  // Tank 4 is deactivated (out of operation, empty): not "Paused", which means feeding is held on a
  // tank that is in operation. Fish tank reads the same record (TANK_PANELS in tank.jsx).
  { n: 4, active: false, fed: 0, target: 0, ff: 0.90, af: 0, aw: 0, bf: 0, pop: 0, bio: 0, feedType: "Aller Infinity", calib: 145.5, paused: true, temp: 12.9, tsgr: 0, csgr: 0, dailyInc: 0, yest: 0, cycle: 318 },
  { n: 5, fed: 7.1, target: 15.2, ff: 0.90, af: 68, aw: 2.9, bf: 21.0, pop: 171204, bio: 497, feedType: "Nutra Supreme", calib: 150.0, paused: false, temp: 13.4, tsgr: 4.5, csgr: 3.6, dailyInc: 2.1, yest: 14.8, cycle: 668,
    screws: [{ feedType: "Nutra Supreme", calib: 150.0, share: 40 }, { feedType: "Nutra Supreme", calib: 151.5, share: 30 }, { feedType: "Aller Infinity", calib: 147.0, share: 30 }] },
  { n: 6, fed: 8.4, target: 17.6, ff: 0.90, af: 72, aw: 3.2, bf: 23.4, pop: 168930, bio: 541, feedType: "Aller Infinity", calib: 148.0, paused: false, temp: 13.3, tsgr: 4.6, csgr: 3.9, dailyInc: 2.5, yest: 17.1, cycle: 762 },
  { n: 7, fed: 5.9, target: 12.1, ff: 0.90, af: 66, aw: 2.4, bf: 17.8, pop: 159870, bio: 384, feedType: "Aller Futura", calib: 149.5, paused: false, temp: 13.0, tsgr: 4.4, csgr: 3.7, dailyInc: 2.0, yest: 11.7, cycle: 524 },
  { n: 8, fed: 11.2, target: 22.0, ff: 0.90, af: 74, aw: 3.8, bf: 31.2, pop: 198640, bio: 755, feedType: "Aller Infinity", calib: 151.0, paused: false, temp: 13.5, tsgr: 4.9, csgr: 4.2, dailyInc: 2.8, yest: 21.4, cycle: 978,
    screws: [{ feedType: "Aller Infinity", calib: 151.0, share: 55 }, { feedType: "Biomar Orbit", calib: 153.5, share: 45 }] },
];

// Feed tables (FeedTablesView) live in screens/feed-tables.jsx.

function FeedingScreen() {
  if (njNoSite()) return <NjNoSitePage active="feeding" title="Fish feeding" icon="utensils" what="No feeding lines" body="Feeders and feeding tanks appear here once a department with a feeding line is commissioned." />;
  const [view, setView] = React.useState("tanks");
  const ffView = useFfView();
  useAlarmHub();
  window.useFeed();
  if (window.useMimicAlarms) useMimicAlarms();
  const { building, dept } = useCtx();
  // Guard the reverse order of the njPickContext fallback: the operator may already be scoped
  // to a department with no feeding line (Building 3 · Common) and then pick Fish Feeding in
  // the sidebar. Same fallback, so the screen can never claim a feeding line that isn't there.
  const hasFeed = njDeptHasSystem(dept, /feeding/i);
  React.useEffect(() => { if (!hasFeed) njDeptSystemFallback(dept, "feeding line"); }, [hasFeed, dept.id]);
  const feedLabel = (dept.systems.find((s) => /Feeding/.test(s.label)) || {}).label || "Feeding";
  const status = njSystemStatus(building.id, dept.id, feedLabel);
  const active = TANKS.filter((t) => t.active !== false && !window.feedGet(t.n, "paused", t.paused));
  const totalFed = TANKS.reduce((s, t) => s + window.ffFedTotal(t), 0);
  const totalTarget = TANKS.reduce((s, t) => s + t.target, 0);
  if (!hasFeed) return (
    <AppShell active="feeding" title="Fish feeding" statusLevel="ok">
      <div className="pagehead"><div className="pagehead-row"><div><p className="pagehead-sub">{dept.name} has no feeding line · opening {(dept.systems[0] || {}).label}</p></div></div></div>
    </AppShell>
  );
  if (view === "feedtables") return (
    <AppShell active="feeding" title="Fish feeding" crumbs={["Feed tables"]} statusLevel={njSev(status)}>
      <div className="pagehead">
        <div className="pagehead-row">
          <div>
            <p className="pagehead-sub">Feed tables · {feedLabel}</p>
          </div>
          <div className="pagehead-right"><DeptTabs active={feedLabel} /></div>
        </div>
      </div>
      <FeedTablesView onBack={() => setView("tanks")} />
    </AppShell>
  );
  return (
    <AppShell active="feeding" title="Fish feeding" statusLevel={njSev(status)}>
      <div className="pagehead">
        <div className="pagehead-row">
          <div>
            <p className="pagehead-sub">{active.length}/{TANKS.length} tanks feeding · {totalFed.toFixed(1)} / {totalTarget.toFixed(1)} kg today · {feedLabel}</p>
          </div>
          <div className="pagehead-right"><DeptTabs active={feedLabel} /></div>
        </div>
      </div>
      <div className="tank-toolbar">
        <button className="btn btn-secondary" onClick={() => setView("feedtables")}><Icon name="table-2" size={16} /> Feed tables</button>
        <FfCustomizeView vis={ffView.vis} toggle={ffView.toggle} setOne={ffView.setOne} />
      </div>

      <div className="ff-cards">
        {TANKS.map((t) => { const al = dept.id === "b1-d1" && window.njTankEqAlarms ? njTankEqAlarms({ tag: "DPT1-FTA" + t.n })[0] : null; return <TankCard key={t.n} t={t} vis={ffView.vis} alarmLevel={al ? al.level : null} alarmText={al ? al.alarm : null} />; })}
      </div>
    </AppShell>
  );
}

window.FeedingScreen = FeedingScreen;
Object.assign(window, { FF_TANKS: TANKS, FfFeedBlock, FfScrewStrip, FfScrews, useFfView, FF_FIELDS, FF_GROUPS, ffScrews });
