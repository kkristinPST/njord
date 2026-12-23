// feeding-dialogs.jsx — feeding store + Feeder detail dialog + Feed distribution editor.
// Loaded BEFORE feeding.jsx; everything is exposed on window and referenced as window.* there.

/* ── feeding store: per-tank param overrides + per-tank distribution profile ── */
const feedStore = {
  state: { ov: {}, dist: {}, custom: {} }, // ov["3.ff"]=x ; dist[3]=[24 vals] ; custom[3]=bool
  subs: new Set(),
  set(next) { feedStore.state = next; feedStore.subs.forEach((f) => f()); },
  subscribe(f) { feedStore.subs.add(f); return () => feedStore.subs.delete(f); },
  snapshot() { return feedStore.state; },
};
function useFeed() { return React.useSyncExternalStore(feedStore.subscribe, feedStore.snapshot); }
function feedGet(n, field, base) { const v = feedStore.state.ov[n + "." + field]; return v == null ? base : v; }
function feedSet(n, field, val) {
  feedStore.set(Object.assign({}, feedStore.state, { ov: Object.assign({}, feedStore.state.ov, { [n + "." + field]: val }) }));
}
const EVEN24 = () => Array(24).fill(50);
function feedDist(n) { return feedStore.state.dist[n] || EVEN24(); }
function feedCustom(n) { return !!feedStore.state.custom[n]; }
function feedSetDist(n, vals, custom) {
  feedStore.set(Object.assign({}, feedStore.state, {
    dist: Object.assign({}, feedStore.state.dist, { [n]: vals.slice() }),
    custom: custom == null ? feedStore.state.custom : Object.assign({}, feedStore.state.custom, { [n]: custom }),
  }));
}

const FEED_TYPES = ["Aller Infinity", "Aller Thalassa", "Aller Futura", "Nutra Supreme", "Biomar Orbit"];

/* small editable value box (matches scada ParamRow editable field) */
function EditBox({ tank, field, label, value, unit, min, max, step, options, group, dec = 2, wide, fdr = 1 }) {
  const num = typeof value === "number";
  const disp = options ? value : (num ? value.toFixed(dec) : value);
  return (
    <button className={"pv box pv-edit" + (wide ? " pv-wide" : "")} title="Edit value" aria-label={"Edit Tank " + tank + " " + label + ", currently " + disp + (unit && !options ? " " + unit : "")}
      onClick={() => njEditParam({
        tag: "DPT1-FTA" + tank + "-FDR" + fdr, label: "Tank " + tank + " · " + label, value, unit,
        min, max, step, options, group: group || ("Feeder " + fdr),
        onApply: (nv) => feedSet(tank, field, nv),
      })} {...njParamGateAttrs(group || ("Feeder " + fdr), "Tank " + tank + " " + label)}>
      <span className="pv-box-v">{disp}{unit && !options ? <span className="ffu"> {unit}</span> : null}</span>
      <Icon name="pencil" size={12} />
    </button>
  );
}

/* ─────────────────────────  FEEDER DETAIL DIALOG  ───────────────────────── */
// s = feedscrew index (1-based). Screw 1 keeps the unsuffixed store keys; screw 2+ suffix with #n,
// so a tank's screws hold their OWN feed type, calibration and timing (they are separate machines).
function ffKey(field, s) { return s > 1 ? field + "#" + s : field; }
// Delivered today. Each screw doses its share of the tank's curve; a stopped screw stops
// delivering while the others carry on, so it falls behind on its own (demo: stopped at 55 %
// of its share). Tank automatic feed = sum of the screws. Hand feed is tank-level, kept apart.
const FF_STOP_FRAC = 0.55;
function ffScrewList(t) { return t.screws && t.screws.length ? t.screws : [{ share: 100, running: t.running }]; }
function ffScrewFed(t, s) {
  if (feedGet(t.n, "paused", t.paused)) return 0;
  const sc = ffScrewList(t)[s - 1] || { share: 100 };
  return (t.fed || 0) * (sc.share != null ? sc.share : 100) / 100 * (ffRunning(t, s) ? 1 : FF_STOP_FRAC);
}
// Manual feeder control. Supervisor only by default (customers left screws in Manual and reported
// feeding as broken, so operators do not get it) — sites that want more grant
// "Fish Feeding · Manual Feeder Control". Manual ALWAYS carries a reason and a return-to-Auto
// time; there is no open-ended Manual. Without the permission the dialog only shows state.
const FF_MAN_REASONS = ["Empty feed silo", "Refill feeder", "Calibration", "Other"];
const FF_MAN_FOR = [{ id: "1", l: "1 hour", h: 1 }, { id: "4", l: "4 hours", h: 4 }, { id: "8", l: "8 hours", h: 8 }, { id: "eod", l: "End of day", h: null }];
function ffNowMs() { return window.njNow ? njNow() : Date.now(); }
function ffMode(n, s) { const m = feedGet(n, ffKey("mode", s), null); return m && m.until > ffNowMs() ? m : null; }
function ffRunning(t, s) { const m = ffMode(t.n, s); if (m) return m.run; const sc = ffScrewList(t)[s - 1]; return !(sc && sc.running === false); }
function ffCanManual() { return window.njCan ? njCan("Fish Feeding", "Manual Feeder Control") : false; }
function ffClock(ms) { const d = new Date(ms); return String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0"); }
function ffManCount(t) { return ffScrewList(t).filter((_, i) => ffMode(t.n, i + 1)).length; }
const ffLog = (msg) => njToast(msg, "Maneuver history", () => window.__njNavigate && window.__njNavigate("maneuver"));

function FfManualDialog({ n, s, running }) {
  const [reason, setReason] = React.useState(FF_MAN_REASONS[0]);
  const [other, setOther] = React.useState("");
  const [dur, setDur] = React.useState("4");
  const now = ffNowMs();
  const d = FF_MAN_FOR.find((x) => x.id === dur);
  const eod = new Date(now); eod.setHours(23, 59, 0, 0);
  const until = d.h ? now + d.h * 3600000 : eod.getTime();
  const why = reason === "Other" ? other.trim() : reason;
  const go = () => {
    if (!why) return;
    feedSet(n, ffKey("mode", s), { run: running, reason: why, until, at: now });
    closeDialog();
    ffLog("Tank " + n + " FDR" + s + " set to Manual · " + why + " · back to Auto at " + ffClock(until));
  };
  return (
    <Dialog width={440}>
      <DlgHeader icon="hand" name={"Switch FDR" + s + " to Manual?"} tag={"Tank " + n} onClose={closeDialog} />
      <div className="dlg-body ffm-body">
        <p className="ffm-lead">The feed calculation stops controlling this screw until you switch it back. Feed it delivers is not planned for.</p>
        <label className="ffm-field"><span className="ffm-l">Reason</span>
          <select className="nj-select" value={reason} onChange={(e) => setReason(e.target.value)}>{FF_MAN_REASONS.map((r) => <option key={r}>{r}</option>)}</select></label>
        {reason === "Other" && <label className="ffm-field"><span className="ffm-l">Describe</span>
          <input maxLength={NJ_MAX.reason} className="de-input" value={other} onChange={(e) => setOther(e.target.value)} autoFocus placeholder="Why this screw needs manual control" /></label>}
        <label className="ffm-field"><span className="ffm-l">Return to Auto after</span>
          <select className="nj-select" value={dur} onChange={(e) => setDur(e.target.value)}>{FF_MAN_FOR.map((x) => <option key={x.id} value={x.id}>{x.l}</option>)}</select></label>
        <p className="caption">Returns to Auto at <span className="data">{ffClock(until)}</span> even if nobody switches it back.</p>
      </div>
      <div className="dlg-foot">
        <button className="btn btn-secondary" onClick={closeDialog}>Cancel</button>
        <button className="btn btn-danger" disabled={!why} title={!why ? "Describe the reason" : undefined} onClick={go}>Switch to Manual</button>
      </div>
    </Dialog>
  );
}

function FfControl({ n, s, ft }) {
  // every session sees the Auto / Manual control: a viewer's click asks to sign in, a role
  // without Manual Feeder Control sees the buttons disabled with the reason (it used to be hidden,
  // so the control could not be found at all; by default only Supervisor has the permission)
  const manGate = () => njGate("Fish Feeding", "Manual Feeder Control", "control the feeder by hand");
  const manAttrs = () => njGateAttrs("Fish Feeding", "Manual Feeder Control", "control the feeder by hand");
  const m = ffMode(n, s);
  const running = ffRunning(ft, s);
  const toggleRun = () => manGate() && openDialog(<ConfirmDialog
    title={(m.run ? "Stop" : "Start") + " FDR" + s + "?"}
    message={m.run ? "The screw stops until you start it or it returns to Auto." : "The screw runs continuously until you stop it or it returns to Auto. Feed delivered is not planned for."}
    detail={"Tank " + n + " · Manual · " + m.reason} confirmLabel={m.run ? "Stop" : "Start"}
    onConfirm={() => { feedSet(n, ffKey("mode", s), Object.assign({}, m, { run: !m.run })); ffLog("Tank " + n + " FDR" + s + (m.run ? " stopped" : " started") + " manually"); }} />);
  const toAuto = () => manGate() && openDialog(<ConfirmDialog
    title={"Return FDR" + s + " to Auto?"} message="The feed calculation takes over again and catches up on today's plan."
    detail={"Tank " + n} confirmLabel="Return to Auto"
    onConfirm={() => { feedSet(n, ffKey("mode", s), null); ffLog("Tank " + n + " FDR" + s + " returned to Auto"); }} />);
  if (!m) return (
    <div className="ffc ffc-auto">
      <div className="ffc-txt"><span className="ffc-mode">Auto <NjInfoTip text="The feed calculation starts and stops this screw." /></span></div>
      <button className="btn btn-secondary btn-sm" onClick={() => manGate() && openDialog(<FfManualDialog n={n} s={s} running={running} />)} {...manAttrs()}>Switch to Manual</button>
    </div>
  );
  return (
    <div className="ffc ffc-man">
      <div className="ffc-txt">
        <span className="ffc-mode"><Icon name="hand" size={14} /> Manual · {m.run ? "running" : "stopped"}</span>
        <span className="caption">{m.reason} · returns to Auto at <span className="data">{ffClock(m.until)}</span>. Not following the feed calculation.</span>
      </div>
      <div className="ffc-acts">
        <button className="btn btn-secondary btn-sm" onClick={toggleRun} {...manAttrs()}><Icon name={m.run ? "square" : "play"} size={14} /> {m.run ? "Stop" : "Start"}</button>
        <button className="btn btn-secondary btn-sm" onClick={toAuto} {...manAttrs()}>Return to Auto</button>
      </div>
    </div>
  );
}
function ffAutoFed(t) { return ffScrewList(t).reduce((a, _, i) => a + ffScrewFed(t, i + 1), 0); }
function ffHand(n) { return feedGet(n, "hand", 0); }
function ffHandAdd(n, kg) { feedSet(n, "hand", Math.max(0, Math.round((ffHand(n) + kg) * 10) / 10)); }
function ffFedTotal(t) { return ffAutoFed(t) + ffHand(t.n); }
function ffRegisterHand(n, tag) {
  njEditParam({ tag: tag || ("DPT1-FTA" + n), label: "Hand feed · Tank " + n, value: 0, unit: "kg", min: 0, max: 50, step: 0.1, group: "Feeding",
    onApply: (v) => { const kg = Number(v) || 0; if (kg <= 0) return; ffHandAdd(n, kg);
      njToast("Hand feed registered · Tank " + n + " · " + kg.toFixed(1) + " kg", "Undo", () => ffHandAdd(n, -kg)); } });
}
function FeederDialog({ n, s = 1, hyflow }) {
  useFeed();
  // THE REGISTER FIRST. Every value below falls back to this machine's own fixture row, never
  // to a global literal: the dialog showed Aller Infinity / 148.0 g/rot for a screw the card
  // beside it showed as Aller Futura / 146.0, and reported one tank's temperature, SGR and
  // daily feed on every tank. Same defect as the run-state one — a child's state must be READ
  // from the register the card reads, never assumed from a constant or from its parent.
  const fdTank = (window.FF_TANKS || []).find((t) => t.n === n);
  const fdScrew = fdTank && window.ffScrews ? window.ffScrews(fdTank)[s - 1] : null;
  const feedType = feedGet(n, ffKey("feedType", s), (fdScrew && fdScrew.feedType) || "Aller Infinity");
  const calib = feedGet(n, ffKey("calib", s), (fdScrew && fdScrew.calib) || 148.0);
  const minOp = feedGet(n, ffKey("minOp", s), 1);
  const interval = feedGet(n, ffKey("interval", s), 180);
  // the literal `false` was the same defect one line later than the ones already fixed: the
  // store is empty, so the fixture's `paused: true` was never seen and Tank 4's dialog read
  // "In operation" beside its own card reading "Paused"
  const paused = feedGet(n, "paused", !!(fdTank && fdTank.paused));
  const fdMan = ffMode(n, s);
  const fdState = paused ? "paused" : !ffRunning(fdTank || { n }, s) ? "stopped" : "run";
  const fdShare = fdScrew && fdScrew.share != null ? fdScrew.share : 100;
  const ft = fdTank || {};
  // a machine this dialog labels Stopped cannot also be running at 1.3 % of its hourly target
  const fdRunning = fdState === "run";
  const curTarget = fdRunning ? feedGet(n, ffKey("curTarget", s), ft.target ? +(ft.target * fdShare / 100 / 24).toFixed(2) : 0.19) : 0;
  const pct = fdRunning ? feedGet(n, ffKey("curPct", s), 1.3) : 0;
  const [more, setMore] = React.useState(false);
  // edited IN this dialog (no param popup over it); Save in the footer writes all of them
  const FD_F = { feedType: { l: "Feed type" }, calib: { l: "Feeder calibration", u: "g/rot", min: 50, max: 400 }, minOp: { l: "Minimum operation time", u: "s", min: 0, max: 60 }, interval: { l: "Feeder interval", u: "s", min: 10, max: 600 } };
  const saved = { feedType, calib, minOp, interval };
  const [dr, setDr] = React.useState(saved);
  const chg = Object.keys(saved).filter((k) => dr[k] !== saved[k]);
  const fdErr = Object.keys(FD_F).filter((k) => FD_F[k].min != null && (dr[k] == null || dr[k] < FD_F[k].min || dr[k] > FD_F[k].max)).map((k) => FD_F[k].l + ": allowed " + FD_F[k].min + "–" + FD_F[k].max + " " + FD_F[k].u + ".")[0] || null;
  const fdBad = (k) => FD_F[k].min != null && (dr[k] == null || dr[k] < FD_F[k].min || dr[k] > FD_F[k].max);
  const fdSave = () => { if (fdErr) return; if (!njGate("Fish Feeding", "Edit Feed Settings", "change feeder settings")) return; // the shared write confirmation (old -> new, range, comment), as every other plant write
    const rows = chg.map((k) => ({ label: FD_F[k].l, from: saved[k], to: dr[k], unit: FD_F[k].u, min: FD_F[k].min, max: FD_F[k].max }));
    openDialog(<WriteConfirmDialog title={"Apply changes to Tank " + n + " feeder " + s + "?"} tag={"Tank " + n + " · Feeder " + s} rows={rows}
      onConfirm={(cm) => { chg.forEach((k) => feedSet(n, ffKey(k, s), dr[k])); njToast(chg.length + (chg.length === 1 ? " change" : " changes") + " applied · Tank " + n + " feeder " + s + (cm ? " · comment saved" : "")); }} />); };
  const fdNumF = (k) => <NjNumIn value={dr[k]} unit={FD_F[k].u} bad={fdBad(k)} label={FD_F[k].l} disabled={njViewing()} viewAsk="change feeder settings" onChange={(v) => setDr((p) => ({ ...p, [k]: v }))} />;

  const fdNum = (v, u, d = 1) => (v == null ? "—" : v.toFixed(d) + " " + u);
  const extra = [
    ["Recalculation time", "13:00"], ["Temperature", fdNum(ft.temp, "°C")], ["Table SGR", fdNum(ft.tsgr, "%/d", 2)],
    ["Calculated SGR", fdNum(ft.csgr, "%/d", 2)], ["Feed percentage", fdNum(ft.bio ? (ft.target / ft.bio) * 100 : null, "%")],
    ["Feed current day", fdNum(ft.fed != null ? ffScrewFed(ft, s) : null, "kg")],
    ["Feed yesterday", fdNum(ft.yest != null ? ft.yest * fdShare / 100 : null, "kg")],
    ["Feed current cycle", fdNum(ft.cycle != null ? ft.cycle * fdShare / 100 : null, "kg", 0)],
    ["Hand feed today · tank", fdNum(ft.n != null ? ffHand(ft.n) : 0, "kg")],
    // biomass × calculated SGR. The literal it replaces said +0.4 kg/d on a paused tank whose
    // own SGR row read 0.00 %/d, in the same list — and was ~30× low on every other tank.
    ["Boost feed", "0.0 kg"], ["Daily feed increase", fdNum(ft.dailyInc, "%")],
    ["Estimated growth", ft.bio != null && ft.csgr != null ? "+" + fdNum(ft.bio * ft.csgr / 100, "kg/d") : "—"],
  ];

  return (
    <Dialog width={520}>
      <DlgHeader icon="utensils" name={"Tank " + n} tag={(hyflow ? "HyFlow · " : "") + "Feeder " + s} onClose={closeDialog} />
      <div className="dlg-body fd-body">
        {/* status + current target hero */}
        <div className="fd-hero">
          <span className={"fd-state " + (fdState === "run" ? "run" : "paused")}>
            <Dot level={fdState === "run" ? "ok" : "diagnostic"} size={9} /> {fdState === "paused" ? (fdTank && fdTank.active === false ? "Deactivated" : "Tank paused") : (fdMan ? "Manual · " : "") + (fdState === "stopped" ? "Stopped" : "In operation")}
          </span>
          <div className="fd-hero-target">
            <span className="fd-hero-l">Current target</span>
            <span className="data fd-hero-v">{curTarget.toFixed(2)} <span className="u">kg/h</span></span>
          </div>
        </div>
        {/* The card's screw bar is TODAY'S DOSE delivered; this one is the instantaneous rate
            against the current hourly target. Two different quantities, so the label says which
            — unlabelled, a 1.3 % here beside a 51 % on the card reads as a contradiction. */}
        <div className="fd-progress">
          <span className="fd-progress-l">Rate now</span>
          <div className="fd-progress-bar"><div className="fd-progress-fill" style={{ width: Math.min(100, pct) + "%" }} /></div>
          <span className="data fd-progress-pct">{pct.toFixed(1)} %</span>
        </div>
        {/* the mode switch writes at once; everything below it waits for Apply. Kept as its own
            labelled block so Cancel is not read as undoing a switch to Manual. */}
        {!paused && fdTank && (
          <section className="fd-now" aria-labelledby={"fd-now-h-" + n + "-" + s}>
            <div className="fd-sec-eyebrow" id={"fd-now-h-" + n + "-" + s}>Takes effect now</div>
            <FfControl n={n} s={s} ft={fdTank} />
          </section>
        )}
        <div className="fd-sec-eyebrow fd-save-h">Settings · take effect on Apply</div>

        {/* ESSENTIAL: feed type + calibration surfaced (never hidden) */}
        <div className="fd-essential">
          <div className="fd-ess-cell">
            <span className="fd-ess-l">Feed type</span>
            <select className="nj-select fd-sel" value={dr.feedType} onChange={(e) => setDr((p) => ({ ...p, feedType: e.target.value }))} aria-label="Feed type">{FEED_TYPES.map((t) => <option key={t}>{t}</option>)}</select>
          </div>
          <div className="fd-ess-cell">
            <span className="fd-ess-l">Feeder calibration</span>
            {fdNumF("calib")}
          </div>
        </div>

        {/* timing */}
        <div className="fd-section">
          <div className="fd-sec-eyebrow">Timing</div>
          <div className="fd-rows">
            <div className="fd-row"><span className="fd-row-l">Minimum operation time</span>
              {fdNumF("minOp")}</div>
            <div className="fd-row"><span className="fd-row-l">Feeder interval</span>
              {fdNumF("interval")}</div>
            <div className="fd-row"><span className="fd-row-l">Current feeder interval</span>
              <span className="data fd-ro">{interval} <span className="u">s</span></span></div>
          </div>
        </div>

        {/* more readings (previously behind the customize-view toggle) */}
        <button className="fd-more" onClick={() => setMore((m) => !m)}>
          <Icon name={more ? "chevron-down" : "chevron-right"} size={16} /> More readings
          <span className="fd-more-count">{extra.length}</span>
        </button>
        {/* leaving for Feed distribution must not silently drop this dialog's unsaved changes */}
        <button className="btn btn-ghost btn-sm fd-dist-link" onClick={() => {
          const go = () => { closeDialog(); openFeedDistribution(n); };
          if (!chg.length) return go();
          openDialog(<ConfirmDialog title="Discard unsaved changes?" message={chg.length + " unsaved " + (chg.length === 1 ? "change" : "changes") + " to Tank " + n + "'s feeder will be lost if you open Feed distribution now."}
            confirmLabel="Discard and open" tone="danger" onConfirm={() => { closeDialog(); setTimeout(() => openFeedDistribution(n), 0); }} />);
        }}>
          <Icon name="bar-chart-2" size={14} /> Feed distribution
        </button>
        {more && (
          <div className="fd-extra">
            {extra.map(([l, v]) => (
              <div className="fd-extra-row" key={l}><span>{l}</span><span className="data">{v}</span></div>
            ))}
          </div>
        )}
      </div>
      <div className="dlg-foot dlg-foot-split">
        <span className={"dlg-foot-meta" + (fdErr ? " sn-err" : "")}>{chg.length > 0 && <React.Fragment><Icon name={fdErr ? "alert-triangle" : "pencil"} size={14} /> {fdErr || chg.length + " unsaved " + (chg.length === 1 ? "change" : "changes")}</React.Fragment>}</span>
        <div className="sn-foot-r">
          <button className="btn btn-secondary" onClick={closeDialog}>Cancel</button>
          <button className="btn btn-primary" disabled={!chg.length || !!fdErr} title={!chg.length ? "No changes to apply" : undefined} onClick={fdSave} {...njGateAttrs("Fish Feeding", "Edit Feed Settings", "change feeder settings", !chg.length || !!fdErr)}>Apply</button>
        </div>
      </div>
    </Dialog>
  );
}
function openFeederDialog(n, s = 1, hyflow) { openDialog(<FeederDialog n={n} s={s} hyflow={hyflow} />); }

/* ─────────────────────  FEED DISTRIBUTION EDITOR DIALOG  ───────────────────── */
const CURVE_SEEDS = [
  { id: "even", name: "Even 24 h", vals: EVEN24() },
  { id: "ramp", name: "Daytime ramp", vals: Array.from({ length: 24 }, (_, h) => 12 + Math.round(75 * Math.max(0, Math.sin(((h - 5) / 14) * Math.PI)))) },
  { id: "night", name: "Night reduced", vals: Array.from({ length: 24 }, (_, h) => (h >= 7 && h <= 20 ? 70 : 18)) },
  { id: "twin", name: "Twin peak", vals: Array.from({ length: 24 }, (_, h) => 20 + Math.round(70 * (Math.exp(-((h - 9) ** 2) / 8) + Math.exp(-((h - 17) ** 2) / 8)))) },
];
const CURVE_KEY = "nj_feed_curves_v1";
function loadCurves() {
  try { const raw = localStorage.getItem(CURVE_KEY); if (raw) return JSON.parse(raw); } catch (e) {}
  return CURVE_SEEDS.map((c) => ({ id: c.id, name: c.name, vals: c.vals.slice() }));
}
const feedCurveStore = {
  state: { curves: loadCurves() },
  subs: new Set(),
  set(next) {
    feedCurveStore.state = next;
    try { localStorage.setItem(CURVE_KEY, JSON.stringify(next.curves)); } catch (e) {}
    feedCurveStore.subs.forEach((f) => f());
  },
  subscribe(f) { feedCurveStore.subs.add(f); return () => feedCurveStore.subs.delete(f); },
  snapshot() { return feedCurveStore.state; },
};
function useFeedCurves() { return React.useSyncExternalStore(feedCurveStore.subscribe, feedCurveStore.snapshot).curves; }
function feedCurveAdd(name, vals) {
  const id = "c" + Date.now().toString(36) + Math.floor(Math.random() * 1e3).toString(36);
  feedCurveStore.set({ curves: [...feedCurveStore.state.curves, { id, name, vals: vals.slice() }] });
  return id;
}
function feedCurveUpdate(id, patch) {
  feedCurveStore.set({ curves: feedCurveStore.state.curves.map((c) => (c.id === id ? Object.assign({}, c, patch, patch.vals ? { vals: patch.vals.slice() } : {}) : c)) });
}
function feedCurveRemove(id) {
  feedCurveStore.set({ curves: feedCurveStore.state.curves.filter((c) => c.id !== id) });
}

/* Save-as naming dialog (stacked on the distribution editor) */
function CurveSaveAsDialog({ initial = "", onSave }) {
  const [name, setName] = React.useState(initial);
  const curves = feedCurveStore.state.curves;
  const trimmed = name.trim();
  const dup = curves.some((c) => c.name.toLowerCase() === trimmed.toLowerCase());
  const inputRef = React.useRef(null);
  React.useEffect(() => { if (inputRef.current) inputRef.current.focus(); }, []);
  const save = () => { if (!trimmed || dup) return; onSave(trimmed); closeDialog(); };
  return (
    <Dialog width={400}>
      <DlgHeader icon="save" name="Save curve as" onClose={closeDialog} />
      <div className="dlg-body pe-body">
        <div className="pe-comment">
          <label className="pe-comment-lbl">Curve name</label>
          <input maxLength={NJ_MAX.name} ref={inputRef} className="oos-input" value={name} placeholder="e.g. Post-smolt AM ramp"
            onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") save(); }} />
          {dup && <div className="tkt-err" style={{ marginTop: 6 }}>A curve with this name already exists.</div>}
        </div>
      </div>
      <div className="dlg-foot">
        <button className="btn btn-secondary" onClick={closeDialog}>Cancel</button>
        <button className="btn btn-primary" disabled={!trimmed || dup} onClick={save}><Icon name="check" size={16} /> Save</button>
      </div>
    </Dialog>
  );
}

/* Curve picker (opened from the "more" chip when there are many stored curves) */
function CurvePickerDialog({ selId, onPick }) {
  const curves = useFeedCurves();
  const [q, setQ] = React.useState("");
  const ref = React.useRef(null);
  React.useEffect(() => { if (ref.current) ref.current.focus(); }, []);
  const list = curves.filter((c) => c.name.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <Dialog width={420}>
      <DlgHeader icon="activity" name="Stored curves" onClose={closeDialog} />
      <div className="dlg-body">
        <div className="fdist-picker-search">
          <Icon name="search" size={16} color="var(--slate-400)" />
          <input ref={ref} className="fdist-picker-input" placeholder="Search curves…" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <div className="fdist-picker-list">
          {list.length ? list.map((c) => (
            <button key={c.id} className={"fdist-curve-row" + (selId === c.id ? " sel" : "")} onClick={() => onPick(c)}>
              <Icon name="activity" size={14} />
              <span className="fdist-curve-name">{c.name}</span>
              {selId === c.id && <Icon name="check" size={14} />}
            </button>
          )) : <NjInline icon="search-x">No matching curves</NjInline>}
        </div>
      </div>
      <div className="dlg-foot dlg-foot-split">
        <span className="dlg-foot-meta">{curves.length} stored</span>
        <button className="btn btn-secondary" onClick={closeDialog}>Close</button>
      </div>
    </Dialog>
  );
}

function FeedDistributionDialog({ n, todayTarget }) {
  useFeed();
  const curves = useFeedCurves();
  const [custom, setCustom] = React.useState(feedCustom(n));
  const [vals, setVals] = React.useState(() => feedDist(n).slice());
  const [hist, setHist] = React.useState([]);        // undo stack
  const [selId, setSelId] = React.useState(null);
  const svgRef = React.useRef(null);
  const dragging = React.useRef(false);
  // unsaved-work guard: compare with what the tank runs now (Close / Esc / × ask before discarding)
  const init = React.useRef({ custom: feedCustom(n), vals: feedDist(n).slice() });
  const dirty = custom !== init.current.custom || vals.some((v, i) => v !== init.current.vals[i]);
  React.useEffect(() => { if (window.njDialogDirty) njDialogDirty(dirty); }, [dirty]);
  // typed entry in the Value row: the keyboard/precise alternative to dragging the bars
  const setAt = (i, raw) => {
    const v = Math.max(0, Math.min(100, Math.round(Number(raw))));
    if (isNaN(v)) return;
    pushHist(); setCustom(true); setVals((prev) => { const nx = prev.slice(); nx[i] = v; return nx; });
  };

  const sum = vals.reduce((a, b) => a + b, 0) || 1;
  const W = 560, H = 220, padL = 6, padR = 6, padT = 8, padB = 4;
  const bw = (W - padL - padR) / 24;

  const pushHist = () => setHist((h) => [...h.slice(-19), vals.slice()]);
  const applyAt = (clientX, clientY) => {
    const el = svgRef.current; if (!el) return;
    const r = el.getBoundingClientRect();
    const x = (clientX - r.left) / r.width * W;
    const y = (clientY - r.top) / r.height * H;
    let idx = Math.floor((x - padL) / bw);
    idx = Math.max(0, Math.min(23, idx));
    let v = Math.round((1 - (y - padT) / (H - padT - padB)) * 100);
    v = Math.max(0, Math.min(100, v));
    setVals((prev) => { const nx = prev.slice(); nx[idx] = v; return nx; });
  };

  const onDown = (e) => { if (!custom) return; pushHist(); dragging.current = true; applyAt(e.clientX, e.clientY); };
  const onMove = (e) => { if (dragging.current) applyAt(e.clientX, e.clientY); };
  const onUp = () => { dragging.current = false; };

  const loadCurve = (c) => { pushHist(); setVals(c.vals.slice()); setSelId(c.id); setCustom(true); };
  const undo = () => setHist((h) => { if (!h.length) return h; setVals(h[h.length - 1]); return h.slice(0, -1); });
  const reset = () => { pushHist(); setVals(EVEN24()); setSelId(null); };

  const sel = curves.find((c) => c.id === selId) || null;
  const curveGate = (what) => njGate("Fish Feeding", "Edit Feed Curves", what);
  const newCurve = () => curveGate("save a feed curve") && openDialog(<CurveSaveAsDialog onSave={(name) => { const id = feedCurveAdd(name, vals); setSelId(id); if (window.njToast) window.njToast("Curve \u201c" + name + "\u201d saved"); }} />);
  const overwrite = () => {
    if (!sel || !curveGate("overwrite a feed curve")) return;
    openDialog(<ConfirmDialog danger title="Overwrite curve?" message={"Replace \u201c" + sel.name + "\u201d with the current distribution?"} confirmLabel="Overwrite"
      onConfirm={() => { feedCurveUpdate(sel.id, { vals }); if (window.njToast) window.njToast("Curve \u201c" + sel.name + "\u201d updated"); }} />);
  };
  const del = () => {
    if (!sel || !curveGate("delete a feed curve")) return;
    openDialog(<ConfirmDialog title="Delete curve?" tone="danger" message={"Delete \u201c" + sel.name + "\u201d? This cannot be undone."} confirmLabel="Delete"
      onConfirm={() => { feedCurveRemove(sel.id); setSelId(null); if (window.njToast) window.njToast("Curve \u201c" + sel.name + "\u201d deleted"); }} />);
  };
  const openPicker = () => openDialog(<CurvePickerDialog selId={selId} onPick={(c) => { loadCurve(c); closeDialog(); }} />);
  const SHOW_CURVES = 3;
  let shown = curves.slice(0, SHOW_CURVES);
  if (sel && !shown.some((c) => c.id === sel.id)) shown = [sel].concat(curves.slice(0, SHOW_CURVES - 1));
  const extra = curves.length - shown.length;

  // ONE commit: the Enabled / Disabled switch above already decides whether the custom curve is
  // active. "Commit" and "Commit & activate" used to run the same code.
  const commit = () => {
    if (!curveGate("apply the feed distribution")) return;
    feedSetDist(n, vals, custom);
    closeDialog();
    if (window.njToast) window.njToast(
      "Feed distribution applied · Tank " + n + (custom ? " · custom curve active" : " · even 24 h"),
      "Maneuver history", () => window.__njNavigate && window.__njNavigate("maneuver"));
  };

  const hours = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, "0") + ":00");
  const dailyTarget = todayTarget || 0;

  return (
    <Dialog width={900}>
      <DlgHeader icon="bar-chart-2" name={"Tank " + n + " · Feed distribution"} tag="Feeder 1" onClose={closeDialog} />
      <div className="dlg-body fdist-body">
        {/* top: toggle + targets + stored curves */}
        <div className="fdist-top">
          <div className="fdist-toggle-wrap">
            <NjSwitch className="fdist-sw" on={custom} onChange={setCustom} label="Custom feed distribution" />
            <div className="fdist-targets">
              <div className="fdist-tgt"><span>Today's target</span><span className="data">{dailyTarget.toFixed(1)} <span className="u">kg/d</span></span></div>
              <div className="fdist-tgt"><span>Current target</span><span className="data">{(dailyTarget / 24).toFixed(2)} <span className="u">kg/h</span></span></div>
            </div>
          </div>
          <div className="fdist-stored">
            <span className="fdist-lbl">Stored curves</span>
            <div className="fdist-chip-row">
              {shown.length ? shown.map((c) => (
                <button key={c.id} className={"fdist-chip" + (selId === c.id ? " sel" : "")} onClick={() => loadCurve(c)} title={c.name}>
                  <Icon name="activity" size={12} />
                  <span className="fdist-chip-name">{c.name}</span>
                </button>
              )) : <span className="fdist-curve-empty">No stored curves</span>}
              {(extra > 0 || (sel && !shown.some((c) => c.id === sel.id))) && (
                <button className="fdist-chip more" onClick={openPicker} title="Browse all stored curves">
                  <Icon name="list" size={14} /> {extra > 0 ? "+" + extra + " more" : "Browse"}
                </button>
              )}
            </div>
            <div className="fdist-curve-actions">
              <button className="btn btn-secondary btn-sm" onClick={newCurve} {...njGateAttrs("Fish Feeding", "Edit Feed Curves", "save a feed curve")}><Icon name="plus" size={14} /> New</button>
              <button className="btn btn-secondary btn-sm" disabled={!sel} onClick={overwrite} {...njGateAttrs("Fish Feeding", "Edit Feed Curves", "overwrite a feed curve", !sel)}>Overwrite</button>
              <button className="btn btn-secondary btn-sm" disabled={!sel} onClick={del} {...njGateAttrs("Fish Feeding", "Edit Feed Curves", "delete a feed curve", !sel)}><Icon name="trash-2" size={14} /> Delete</button>
            </div>
          </div>
        </div>

        {/* bar editor */}
        <div className={"fdist-chart-wrap" + (custom ? "" : " off")}>
          <svg ref={svgRef} className="fdist-chart" viewBox={`0 0 ${W} ${H + 22}`} preserveAspectRatio="none"
            onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerLeave={onUp}
            style={{ cursor: custom ? "crosshair" : "default", touchAction: "none" }}>
            {[0, 25, 50, 75, 100].map((g) => {
              const y = padT + (1 - g / 100) * (H - padT - padB);
              return <g key={g}><line x1={padL} y1={y} x2={W - padR} y2={y} stroke="var(--slate-100)" strokeWidth="1" />
                <text className="fdist-ytick" x={padL} y={y - 3}>{g}</text></g>;
            })}
            {vals.map((v, i) => {
              const x = padL + i * bw;
              const bh = (v / 100) * (H - padT - padB);
              const y = padT + (H - padT - padB) - bh;
              return <rect key={i} x={x + 1} y={y} width={bw - 2} height={bh} rx="1.5"
                fill={custom ? "var(--primary)" : "var(--slate-300)"} opacity={custom ? 0.9 : 1} />;
            })}
            {hours.map((h, i) => (i % 2 === 0 ? <text key={i} className="fdist-xtick" x={padL + i * bw + bw / 2} y={H + 15} textAnchor="middle">{String(i).padStart(2, "0")}</text> : null))}
          </svg>
          {!custom && <div className="fdist-off-note"><Icon name="lock" size={14} /> Enable custom distribution to shape the curve. Even 24 h is applied.</div>}
        </div>

        {/* action bar */}
        <div className="fdist-actions">
          <div className="fdist-actions-l">
            <button className="btn btn-secondary btn-sm" onClick={undo} disabled={!hist.length}><Icon name="undo-2" size={14} /> Undo</button>
            <button className="btn btn-secondary btn-sm" onClick={reset}><Icon name="rotate-ccw" size={14} /> Reset (even)</button>
          </div>
        </div>

        {/* hour table */}
        <div className="fdist-tbl-scroll">
          <table className="fdist-tbl">
            <tbody>
              <tr><th>Hour</th>{hours.map((h, i) => <td key={i}>{String(i).padStart(2, "0")}</td>)}</tr>
              <tr><th>Value</th>{vals.map((v, i) => <td key={i} className="data"><input className="fdist-vin data" type="number" min="0" max="100" step="1" value={v}
                aria-label={"Value for " + String(i).padStart(2, "0") + ":00, 0 to 100"} onChange={(e) => setAt(i, e.target.value)} /></td>)}</tr>
              <tr><th>%</th>{vals.map((v, i) => <td key={i} className="data">{(v / sum * 100).toFixed(1)}</td>)}</tr>
              <tr><th>kg</th>{vals.map((v, i) => <td key={i} className="data td-strong">{(v / sum * dailyTarget).toFixed(2)}</td>)}</tr>
            </tbody>
          </table>
        </div>
      </div>
      <div className="dlg-foot dlg-foot-split">
        <span className="dlg-foot-meta"><Icon name="info" size={14} /> {custom ? "Custom curve: normalised to 100 % across 24 h" : "Even distribution, 4.17 % per hour"}</span>
        <div className="sn-foot-r">
          <button className="btn btn-secondary" onClick={requestCloseDialog}>{dirty ? "Cancel" : "Close"}</button>
          <button className="btn btn-primary" onClick={commit} disabled={!dirty} title={dirty ? undefined : "Nothing changed yet"} {...njGateAttrs("Fish Feeding", "Edit Feed Curves", "apply the feed distribution", !dirty)}><Icon name="check" size={16} /> Apply</button>
        </div>
      </div>
    </Dialog>
  );
}
function openFeedDistribution(n, todayTarget) { openDialog(<FeedDistributionDialog n={n} todayTarget={todayTarget} />); }

Object.assign(window, {
  feedStore, useFeed, feedGet, feedSet, feedDist, feedCustom, feedSetDist, ffKey,
  ffScrewFed, ffAutoFed, ffHand, ffHandAdd, ffFedTotal, ffRegisterHand, ffMode, ffRunning, ffManCount, ffClock,
  feedCurveStore, useFeedCurves, feedCurveAdd, feedCurveUpdate, feedCurveRemove, CurveSaveAsDialog, CurvePickerDialog,
  FEED_TYPES, EditBox, FeederDialog, openFeederDialog, FeedDistributionDialog, openFeedDistribution,
});
