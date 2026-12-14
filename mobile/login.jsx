// login.jsx — the phone's sign-in screen and its inactivity warning.
//
// Same model as the control room (lib/session.js: njAuth, njSignIn, the sign-out notice, the
// idle timer) and the same messages, in the phone's own idiom: one column, 52px controls,
// bottom sheets instead of dialogs. Like the desktop it is deliberately plain: no site, no
// people, no plant data before sign-in.
// Face ID: once someone has signed in with a password on this phone, a plain "Use Face ID"
// button signs that person in again. The screen never shows who that is — a lost phone should
// not tell its finder whose it is. (njSession.bioUser is the one thing kept, and only for this.)
// App (NJORD Mobile.html) renders MLoginScreen in place of the whole app while signed out.

// Face ID is simulated: a short scan, then a tick. A real build calls the platform API.
function MFaceIdHud({ phase }) {
  return (
    <div className="m-faceid" role="status" aria-live="polite">
      <div className={"m-faceid-box" + (phase === "ok" ? " ok" : "")}>
        <MIcon name={phase === "ok" ? "check" : "scan-face"} size={56} strokeWidth={1.5} />
        <span>{phase === "ok" ? "Recognised" : "Face ID"}</span>
      </div>
    </div>
  );
}

// no people to list before sign-in: just who to ask
function MForgotSheet() {
  return (
    <div className="m-sheet-scrim" onClick={mCloseSheet}>
      <div className="m-sheet" onClick={(e) => e.stopPropagation()} aria-label="Forgot your password?">
        <div className="m-sheet-grip" />
        <div className="m-confirm-t">Forgot your password?</div>
        <div className="m-confirm-b">Passwords are reset by your NJORD administrator. Contact them to reset your password or unlock your account.</div>
        <div className="m-actions"><button className="m-btn m-btn-secondary" onClick={mCloseSheet}>Back to sign in</button></div>
      </div>
    </div>
  );
}

function MLoginScreen() {
  const S = njSession;
  const review = S.review;
  const notice = S.notice;
  const bioName = S.bioUser();
  const off0 = useOffline();
  const [user, setUser] = React.useState(review === "error" || review === "locked" ? "lum" : "");
  const [pass, setPass] = React.useState("");
  const [show, setShow] = React.useState(false);
  const [caps, setCaps] = React.useState(review === "caps");
  const [busy, setBusy] = React.useState(null); // null | "pw" | "face"
  const [scan, setScan] = React.useState(null); // null | "scan" | "ok"
  const [msg, setMsg] = React.useState(njAuth.reviewMessage);
  const [offline, setOffline] = React.useState(review === "offline" || off0.on);
  const userRef = React.useRef(null), passRef = React.useRef(null);

  const onKeys = (e) => { if (e.getModifierState) setCaps(e.getModifierState("CapsLock")); };
  const fail = (r) => { setBusy(null); setScan(null); setMsg(r); setOffline(r.error === "offline"); if (r.error === "invalid") setPass(""); };

  const face = () => {
    if (busy) return;
    setMsg(null); setBusy("face"); setScan("scan");
    setTimeout(() => {
      if (offline) { fail({ error: "offline" }); return; }
      setScan("ok");
      setTimeout(() => njSignIn(bioName, { bio: true }), 450);
    }, 1100);
  };
  const submit = (e) => {
    e.preventDefault();
    if (busy) return;
    const who = user.trim();
    if (!who) { setMsg({ error: "nouser" }); userRef.current && userRef.current.focus(); return; }
    if (!pass) { setMsg({ error: "nopass" }); passRef.current && passRef.current.focus(); return; }
    setBusy("pw"); setMsg(null);
    // offline is a state of the phone, not of the password: every attempt fails until it clears
    njAuth.attempt(who, offline ? "offline" : pass).then((r) => {
      if (!r.ok) { fail(r); return; }
      const ent = njLoginFind(who);
      // a password sign-in on this phone enrols Face ID for next time (simulated)
      njSignIn(ent ? ent.name : who, { bio: true });
    });
  };

  const m = njAuth.message(msg);
  const invalid = msg && (msg.error === "invalid" || msg.error === "locked");
  return (
    <div className="m-login">
      {offline && (
        <div className="m-offbar m-login-off" role="status">
          <MIcon name="wifi-off" size={16} /> No connection
          <button type="button" className="m-login-retry" onClick={() => { setOffline(false); setMsg(null); if (offlineStore.on) offlineStore.toggle(); }}>Try again</button>
        </div>
      )}
      <div className="m-login-scroll">
        <div className="m-login-brand">
          <span className="m-login-mark"><img src="assets/njord-mark.svg" alt="" /></span>
          <h1 className="m-login-h">Sign in to NJORD</h1>
        </div>

        {notice && (
          <div className={"m-login-notice" + (notice.kind === "idle" ? " idle" : "")} role="status">
            <MIcon name={notice.kind === "idle" ? "timer" : "log-out"} size={16} />
            <span>{notice.kind === "idle" ? "You were signed out after " + (notice.after || "20 min") + " of inactivity." : "You signed out."}</span>
          </div>
        )}

        <form className="m-login-form" onSubmit={submit} onKeyDown={onKeys} onKeyUp={onKeys} noValidate aria-busy={!!busy} aria-label="Sign in">
          <label className="m-login-lbl" htmlFor="m-login-user">Username</label>
          <input id="m-login-user" ref={userRef} className={"m-input m-login-in" + (invalid ? " bad" : "")} name="username" autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false}
            value={user} onChange={(e) => { setUser(e.target.value); if (msg && msg.error === "nouser") setMsg(null); }} readOnly={!!busy}
            aria-invalid={invalid || (msg && msg.error === "nouser") ? "true" : undefined} aria-describedby="m-login-msg" />
          <label className="m-login-lbl" htmlFor="m-login-pass">Password</label>
          <div className={"m-login-pw" + (invalid ? " bad" : "")}>
            <input id="m-login-pass" ref={passRef} name="password" type={show ? "text" : "password"} autoComplete="current-password" autoCapitalize="none" autoCorrect="off" spellCheck={false}
              value={pass} onChange={(e) => { setPass(e.target.value); if (msg && msg.error === "nopass") setMsg(null); }} readOnly={!!busy}
              aria-invalid={invalid || (msg && msg.error === "nopass") ? "true" : undefined} aria-describedby={"m-login-msg" + (caps ? " m-login-caps" : "")} />
            {caps && <span className="m-login-caps" id="m-login-caps"><MIcon name="arrow-big-up-dash" size={14} /> Caps Lock</span>}
            <button type="button" className="m-login-eye" onClick={() => setShow((v) => !v)} aria-pressed={show} aria-controls="m-login-pass" aria-label={show ? "Hide password" : "Show password"}>
              <MIcon name={show ? "eye-off" : "eye"} size={20} />
            </button>
          </div>
          <div className="m-login-slot" id="m-login-msg" aria-live="assertive" aria-atomic="true">
            {m && <div className="m-login-err"><MIcon name={msg.error === "offline" ? "wifi-off" : msg.error === "locked" ? "lock" : "alert-circle"} size={16} /><span><b>{m.title}</b>{m.text ? " " + m.text : ""}</span></div>}
          </div>
          <button type="submit" className="m-btn m-btn-primary m-login-btn" disabled={!!busy}>
            {busy === "pw" ? <React.Fragment><MIcon name="loader-circle" size={20} className="spin" /> Signing in…</React.Fragment> : "Sign in"}
          </button>
          {bioName && (
            <button type="button" className="m-btn m-btn-secondary m-login-btn" onClick={face} disabled={!!busy}><MIcon name="scan-face" size={20} /> Use Face ID</button>
          )}
          <button type="button" className="m-login-link" onClick={() => mSheet(<MForgotSheet />)}>Forgot password?</button>
        </form>
        <p className="m-login-foot">Prototype: any password works; <code>wrong</code>, <code>locked</code>, <code>offline</code> show the errors. Use Face ID appears after one password sign-in here (or <code>?login=faceid</code>).</p>
      </div>
      {scan && <MFaceIdHud phase={scan} />}
    </div>
  );
}

// ---- inactivity warning (same timer and setting as the control room) ----
function MIdleSheet() {
  const left = React.useSyncExternalStore(njIdle.sub, njIdle.snap);
  React.useEffect(() => () => njIdle.stay(), []);
  const s = left == null ? 0 : left;
  const clock = Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
  return (
    <div className="m-sheet-scrim">
      <div className="m-sheet center m-idle" role="alertdialog" aria-label="Inactivity sign-out">
        <span className="m-idle-ic"><MIcon name="timer" size={28} /></span>
        <div className="m-confirm-t">You'll be signed out in <span className="data">{clock}</span></div>
        <div className="m-confirm-b">No activity for a while. {njIdle.label()} without activity signs you out.</div>
        <div className="m-actions">
          <button className="m-btn m-btn-secondary" onClick={() => njSignOut("manual")}>Sign out</button>
          <button className="m-btn m-btn-primary" onClick={() => { njIdle.stay(); mCloseSheet(); }}>Stay signed in</button>
        </div>
      </div>
    </div>
  );
}
function MIdleGuard() {
  const left = React.useSyncExternalStore(njIdle.sub, njIdle.snap);
  const open = React.useRef(false);
  React.useEffect(() => { njIdle.start(); }, []);
  React.useEffect(() => {
    if (left != null && !open.current) { open.current = true; mSheet(<MIdleSheet />); }
    if (left == null) open.current = false;
  }, [left]);
  return null;
}

Object.assign(window, { MLoginScreen, MIdleGuard });
