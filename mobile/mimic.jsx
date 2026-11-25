// mimic.jsx — mobile Process view. The wall diagram itself stays desktop-built: this screen
// hosts "Process View.html" in an iframe (pinch/pan) rather than re-drawing the mimic for the
// phone, so the diagram is authored ONCE and the operator sees what the control room sees.
// (The iframe is a code boundary, not a performance one — that page loads the desktop stack.)
// ONE tool: drag pans, a tap picks the nearest machine. The frame diverts that tap here and we
// open the phone's own equipment or tank screen. It never runs the desktop equipment dialog —
// operating live equipment stays a control-room action, and every control the diagram carries
// is already on the mobile system screen.
function MProcessScreen({ label, path }) {
  useNav();
  const [ready, setReady] = React.useState(false);
  const src = "Process View.html?m=" + encodeURIComponent(label || "RAS");
  React.useEffect(() => {
    const onMsg = (e) => {
      const d = e.data;
      if (!d || d.njProcessView !== "openEquipment") return;
      const tag = d.tag || "";
      if (tag && (window.M_EQUIP || []).some((x) => x.tag === tag)) { mPush("equipment", { tag: tag }); return; }
      const t = (window.M_TANKS || []).find((x) => tag && tag.indexOf(x.tag) === 0);
      if (t) { mPush("tank", { n: t.n }); return; }
      mToast((d.name || tag || "That machine") + " has no screen on mobile yet", "info");
    };
    window.addEventListener("message", onMsg);
    return () => window.removeEventListener("message", onMsg);
  }, []);
  return (
    <React.Fragment>
      <MHeader back title={label + " · diagram"} sub={path}
        right={<button className="m-icbtn" aria-label="Reload diagram" onClick={() => { setReady(false); const f = document.getElementById("mpv-frame"); if (f) f.src = f.src; }}><MIcon name="rotate-cw" size={20} /></button>} />
      <div className="mpv-wrap">
        {!ready && <div className="mpv-load"><MIcon name="loader" size={22} color="var(--slate-400)" /><span>Loading the process diagram…</span></div>}
        <iframe id="mpv-frame" className="mpv-frame" title={label + " process diagram"} src={src} onLoad={() => setReady(true)} />
      </div>
    </React.Fragment>
  );
}
Object.assign(window, { MProcessScreen });
