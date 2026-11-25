// states-mobile.jsx — the phone's empty, loading and progress states.
// Same contract as desktop lib/states.jsx (same six reasons, same tiers, same copy rules), at
// phone scale and on mobile type roles. Loaded BEFORE screens-core.jsx, which used to own a
// 2-prop MEmpty; this replaces it and keeps the old {label, ok} call signature working.
//
// Fixed here at the same time: .m-empty-ic was hard-coded to the success green, so "No matches"
// and "No mobile view yet" rendered in the same green as "No deactivated alarms". Tone now comes
// from the reason, and only `resolved` is green.

const M_EMPTY_PRESET = {
  empty:    { icon: "inbox",          tone: "info" },
  filtered: { icon: "filter-x",       tone: "neutral" },
  search:   { icon: "search-x",       tone: "neutral" },
  resolved: { icon: "check-circle-2", tone: "good" },
  blocked:  { icon: "lock",           tone: "warn" },
  error:    { icon: "alert-triangle", tone: "warn" },
};

function MEmpty({ label, ok, reason, icon, tone, title, body, action, size = "screen" }) {
  // legacy signature: <MEmpty label="…" ok />
  const rs = reason || (ok ? "resolved" : "empty");
  const p = M_EMPTY_PRESET[rs] || M_EMPTY_PRESET.empty;
  const tn = tone || p.tone;
  return (
    <div className={"m-empty size-" + size + " tone-" + tn} role="status">
      <div className="m-empty-ic"><MIcon name={icon || p.icon} size={size === "screen" ? 28 : 24} /></div>
      <div className="m-empty-t">{title || label}</div>
      {body ? <div className="m-empty-s">{body}</div> : null}
      {action ? <div className="m-empty-a">{action}</div> : null}
    </div>
  );
}

// one muted line inside a list or sub-panel — replaces four hand-rolled copies of
// `padding: 28px 16px; text-align: center; color: slate-500; font-size: 14`
function MInline({ icon, children }) {
  return <div className="m-inline-msg" role="status">{icon ? <MIcon name={icon} size={14} /> : null}<span>{children}</span></div>;
}

function MSpinner({ size = 16 }) { return <span className="m-spin" style={{ width: size, height: size }} aria-hidden="true" />; }

function MSkeleton({ variant = "text", lines = 3, rows = 4, height = 160, note }) {
  const widths = ["90%", "72%", "84%", "60%"];
  let body;
  if (variant === "chart") {
    const bars = [52, 74, 58, 86, 64, 78, 92, 60];
    body = <div className="m-sk-chart" style={{ height }}>{bars.map((h, i) => <span key={i} className="m-sk" style={{ height: h + "%" }} />)}</div>;
  } else if (variant === "rows") {
    body = <div className="m-sk-rows">{Array.from({ length: rows }).map((_, r) => (
      <div className="m-sk-row" key={r}><span className="m-sk m-sk-dot" /><div className="m-sk-lines" style={{ flex: 1 }}>
        <span className="m-sk" style={{ height: 12, width: "70%" }} /><span className="m-sk" style={{ height: 10, width: "45%" }} /></div></div>))}</div>;
  } else if (variant === "block") {
    body = <span className="m-sk" style={{ display: "block", height, borderRadius: 14 }} />;
  } else {
    body = <div className="m-sk-lines">{Array.from({ length: lines }).map((_, i) => (
      <span key={i} className="m-sk" style={{ height: 12, width: widths[i % widths.length] }} />))}</div>;
  }
  return <div className="m-sk-wrap" role="status" aria-busy="true" aria-label={note || "Loading"}>{body}
    {note ? <span className="m-sk-note"><MSpinner size={12} /> {note}</span> : null}</div>;
}

function MProgress({ value = 0, total = 0, label, sub, onCancel }) {
  const pct = total > 0 ? Math.min(100, Math.round((value / total) * 100)) : 0;
  return (
    <div className="m-prog" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label={label}>
      <div className="m-prog-head"><span className="m-prog-l">{label}</span><span className="m-prog-pct">{pct} %</span></div>
      <div className="m-prog-track"><span className="m-prog-fill" style={{ width: pct + "%" }} /></div>
      {(sub || onCancel) ? <div className="m-prog-sub">{sub}{onCancel ? <button className="m-prog-cancel" onClick={onCancel}>Cancel</button> : null}</div> : null}
    </div>
  );
}

// same simulated-latency hook as desktop, one constant for the whole phone build
const M_FAKE_LATENCY = 700;
function useMLoading(deps, ms = M_FAKE_LATENCY) {
  const [loading, setLoading] = React.useState(false);
  const first = React.useRef(true);
  React.useEffect(() => {
    if (first.current) { first.current = false; return; }
    setLoading(true);
    const t = setTimeout(() => setLoading(false), ms);
    return () => clearTimeout(t);
  }, deps);
  return loading;
}

Object.assign(window, { MEmpty, MInline, MSpinner, MSkeleton, MProgress, useMLoading, M_EMPTY_PRESET });
