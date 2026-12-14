// main.jsx — app entry. Must be the LAST entry in the build manifest: it references
// the screen components that the earlier files define as globals.
document.body.classList.add("standalone");
window.__njNavSub = "plan";

// nav id -> screen component (built screens). Navigation is a sub-router across
// the active department's systems (Fish Tank / RAS / Fish Summary).
const SCREENS = {
  start:      StartScreen,
  navigation: NavigationView,
  alarms:     AlarmsView,
  maneuver:   ManeuverHistoryScreen,
  reports:    ReportsScreen,
  settings:   SettingsScreen,
  feeding:    FeedingScreen,
  biology:    FishBiologyScreen,
  energy:      EnergyConsumptionScreen,
  consumption: ConsumptionScreen,
  heatpumps:  HeatPumpsScreen,
  analytics:  AnalyticsScreen,
};

function ComingSoon({ id }) {
  const item = NAV.find((n) => n.id === id) || { label: id, icon: "square" };
  return (
    <AppShell active={id} title={item.label} statusLevel="ok">
      <div className="pagehead">
        <p className="pagehead-sub pagehead-note">This screen has not been redesigned yet.</p>
      </div>
      <div className="card" style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 14, padding: "72px 24px", textAlign: "center" }}>
        <span style={{ width: 56, height: 56, borderRadius: "var(--r-lg)", background: "var(--slate-100)", color: "var(--slate-400)", display: "inline-flex", alignItems: "center", justifyContent: "center" }}>
          <Icon name={item.icon} size={26} />
        </span>
        <div className="body-strong">{item.label} is queued for redesign</div>
        <p className="body" style={{ maxWidth: 360, margin: 0 }}>Pick this page from the sidebar list to design it next.</p>
      </div>
    </AppShell>
  );
}

function App() {
  // after a restart (njRestart) come back to the screen it was started from, not the Dashboard
  const [active, setActive] = React.useState(() => { try { const r = sessionStorage.getItem("nj_restart_route"); sessionStorage.removeItem("nj_restart_route"); return r && SCREENS[r] ? r : "start"; } catch (e) { return "start"; } });
  // __njRoute mirrors the live route so shared code (njPickContext) can tell which top-level
  // screen is showing without prop threading.
  // Clicking the ACTIVE sidebar item returns that section to its first tab (same as Site Plan,
  // which already went back to the overview): remount the screen so its tab state resets.
  // Sidebar only; programmatic __njNavigate to the current route never resets.
  const [nonce, setNonce] = React.useState(0);
  React.useEffect(() => { window.__njNavigate = (id) => { if (window.closeAllDialogs) window.closeAllDialogs(); window.__njRoute = id; setActive(id); };  /* going to another page closes popups (e.g. a toast link to Maneuver History) */ window.__njResetRoute = () => setNonce((n) => n + 1); window.__njRoute = active; }, []);
  React.useEffect(() => { window.__njRoute = active; }, [active]);
  React.useEffect(() => { const id = setTimeout(() => window.njRestartDone && window.njRestartDone(), 250); return () => clearTimeout(id); }, []);
  const Screen = SCREENS[active];
  return (
    <React.Fragment>
      {Screen ? <Screen key={active + ":" + nonce} /> : <ComingSoon id={active} />}
      <DialogHost />
      <TrendWindow />
      <ReportWindow />
      <OcDutyListWindow />
      <OcGroupDrawer />
      <OcDispatchDrawer />
      <CommandPalette />
      <AlarmDrawer />
      {IdleGuardC && <IdleGuardC />}
    </React.Fragment>
  );
}

// Signed out (lib/session.js): the sign-in screen replaces the app, it does not cover it, so
// nothing of the previous operator's session is mounted behind it. Read through window: a
// `--watch` build started before lib/signin.jsx joined the manifest leaves it out, and that must
// cost the sign-in screen, not the whole app.
const SignInC = window.SignInScreen, IdleGuardC = window.IdleGuard;
ReactDOM.createRoot(document.getElementById("root")).render(SignInC && window.njSessionSignedOut && njSessionSignedOut() ? <SignInC /> : <App />);
