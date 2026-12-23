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
          <Icon name={item.icon} size={28} />
        </span>
        <div className="body-strong">{item.label} is queued for redesign</div>
        <p className="body" style={{ maxWidth: 360, margin: 0 }}>Pick this page from the sidebar list to design it next.</p>
      </div>
    </AppShell>
  );
}

function App() {
  // role permissions changed (Settings · Roles, session role): gated buttons on the page re-render
  if (window.usePerms) usePerms();
  // after a restart (njRestart) come back to the screen it was started from, not the Dashboard
  const [active, setActive] = React.useState(() => { try { const r = sessionStorage.getItem("nj_restart_route"); sessionStorage.removeItem("nj_restart_route"); return r && SCREENS[r] ? r : "start"; } catch (e) { return "start"; } });
  // __njRoute mirrors the live route so shared code (njPickContext) can tell which top-level
  // screen is showing without prop threading.
  // Clicking the ACTIVE sidebar item returns that section to its first tab (same as Site Plan,
  // which already went back to the overview): remount the screen so its tab state resets.
  // Sidebar only; programmatic __njNavigate to the current route never resets.
  const [nonce, setNonce] = React.useState(0);
  React.useEffect(() => { window.__njNavigate = (id) => { if (id !== window.__njRoute && window.njLeavePage && njLeavePage(() => window.__njNavigate(id))) return; if (window.njCanSee && !njCanSee(id)) { const n = NAV.find((x) => x.id === id); if (window.njAskSignIn) njAskSignIn("open " + (n ? n.label : "this page")); return; } if (window.closeAllDialogs) window.closeAllDialogs(); if (typeof alarmDrawerStore !== "undefined") alarmDrawerStore.close(); if (typeof ocGDrawer !== "undefined") { ocGDrawer.close(); ocDDrawer.close(); } window.__njRoute = id; setActive(id); };  /* going to another page closes popups (e.g. a toast link to Maneuver History) */ window.__njResetRoute = () => { if (window.njLeavePage && njLeavePage(() => window.__njResetRoute())) return; setNonce((n) => n + 1); }; window.__njRoute = active; }, []);
  React.useEffect(() => { window.__njRoute = active; }, [active]);
  React.useEffect(() => { const id = setTimeout(() => window.njRestartDone && window.njRestartDone(), 250); return () => clearTimeout(id); }, []);
  // a page the Viewer role may not see (e.g. a restored route) falls back to the Dashboard
  const Screen = window.njCanSee && !njCanSee(active) ? SCREENS.start : SCREENS[active];
  // signed out: say so once, on the screen they were on
  React.useEffect(() => {
    const n = NJ_VIEW_ONLY && window.njSession && njSession.notice;
    if (!n) return;
    const id = setTimeout(() => njToast((n.kind === "idle" ? "Signed out after " + (n.after || "20 min") + " of inactivity" : "Signed out") + " · sign in to make changes"), 400);
    return () => clearTimeout(id);
  }, []);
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
      {IdleGuardC && !NJ_VIEW_ONLY && <IdleGuardC />}
    </React.Fragment>
  );
}

// Signed out (lib/session.js): the sign-in screen replaces the app, it does not cover it, so
// nothing of the previous operator's session is mounted behind it. Read through window: a
// `--watch` build started before lib/signin.jsx joined the manifest leaves it out, and that must
// cost the sign-in screen, not the whole app.
// VIEW ONLY: signed out, the app itself opens for viewing with the Viewer role (Settings · Roles):
// no write permission at all, and only the pages that role is allowed to see. The sign-in screen
// is something you open (Sign in, or any change you try), and "Continue without signing in" closes it.
// ?login=<state> still opens it directly, for review.
const SignInC = window.SignInScreen, IdleGuardC = window.IdleGuard;
const NJ_VIEW_ONLY = !!(window.njViewOnly && njViewOnly());
if (NJ_VIEW_ONLY) window.NJ_SESSION_ROLES = ["Viewer"];
// Signed in: the session has the roles of the account that signed in (Settings · Users), so
// signing in as an Operator-only user gives Operator rights. Read live, so a role edit applies at
// once. undefined falls through njSessionRoles (screens/settings.jsx) to its old rules: the demo
// "Use for my session" role when one is set, and the first account for a name not on the roster
// (the built-in E. Sørensen account).
else {
  try {
    Object.defineProperty(window, "NJ_SESSION_ROLES", { configurable: true, get() {
      if (typeof njPerms !== "undefined" && njPerms.session) return undefined;
      if (typeof USERS === "undefined") return undefined;
      const me = njSessionUser(), u = USERS.find((x) => x.first + " " + x.last === me);
      return u && u.roles && u.roles.length ? u.roles.slice() : undefined;
    } });
  } catch (e) {}
}
function Root() {
  const [signin, setSignin] = React.useState(() => !!(window.njSession && njSession.review));
  React.useEffect(() => {
    window.njOpenSignIn = () => {
      try { if (window.__njRoute) sessionStorage.setItem("nj_restart_route", window.__njRoute); } catch (e) {}
      if (window.closeAllDialogs) closeAllDialogs();
      const th = document.getElementById("nj-toast-host"); if (th) th.innerHTML = "";
      setSignin(true);
    };
  }, []);
  if (signin && SignInC) return <SignInC onCancel={NJ_VIEW_ONLY ? () => setSignin(false) : null} />;
  return <App />;
}
ReactDOM.createRoot(document.getElementById("root")).render(<Root />);
