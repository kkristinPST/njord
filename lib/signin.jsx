// signin.jsx — the desktop sign-in screen and the inactivity sign-out guard.
// VIEW ONLY: signed out, the desktop app stays open for viewing (lib/main.jsx); this screen is
// opened on purpose — the Sign in button, or a change attempted while viewing — and onCancel
// ("Continue without signing in") returns to the screen you were on.
//
// The model (sign-out notice, the simulated server, the idle timer) lives in lib/session.js, a
// plain script shared with the phone; this file is only the views. main.jsx renders SignInScreen
// INSTEAD of the app while signed out: nothing of the previous session sits behind it, and no app
// shortcut (Ctrl+K, Esc) can reach past it.
// Deliberately plain: NJORD stores nothing about a station, and before sign-in there is no
// session to fetch plant data, people or alarms with. Wordmark, clock, server status, one card.

function SignInClock() {
  const [, force] = React.useReducer((x) => x + 1, 0);
  React.useEffect(() => { const id = setInterval(force, 15000); return () => clearInterval(id); }, []);
  return <span className="si-clock data">{njFmtTs(njClockNow())}</span>;
}

// Forgot password: an OT system has no e-mail reset, and the screen knows no people to list.
function SignInForgot({ onBack }) {
  const h = React.useRef(null);
  React.useEffect(() => { h.current && h.current.focus(); }, []);
  return (
    <div className="si-forgot">
      <h1 className="si-h1" tabIndex={-1} ref={h}>Forgot your password?</h1>
      <p className="si-lead">Passwords are reset by your NJORD administrator. Contact them to reset your password or unlock your account.</p>
      <button type="button" className="btn btn-secondary si-submit" onClick={onBack}><Icon name="chevron-left" size={16} /> Back to sign in</button>
    </div>
  );
}

function SignInScreen({ onCancel }) {
  const S = window.njSession || {};
  const review = S.review;
  // opened from the app while viewing, the app has already said why you were signed out (a toast);
  // the notice here is for the review states only
  const notice = review ? S.notice : null;
  const [user, setUser] = React.useState(review === "error" || review === "locked" ? "lum" : "");
  const [pass, setPass] = React.useState("");
  const [show, setShow] = React.useState(false);
  const [caps, setCaps] = React.useState(review === "caps");
  const [busy, setBusy] = React.useState(false);
  const [msg, setMsg] = React.useState(njAuth.reviewMessage);
  const [forgot, setForgot] = React.useState(false);
  const [offline, setOffline] = React.useState(review === "offline");
  const userRef = React.useRef(null), passRef = React.useRef(null);

  React.useEffect(() => {
    if (forgot) return;
    const el = user && msg ? passRef.current : userRef.current;
    if (el) el.focus();
  }, [forgot]);

  const onKeys = (e) => { if (e.getModifierState) setCaps(e.getModifierState("CapsLock")); };
  const submit = (e) => {
    e.preventDefault();
    if (busy) return;
    const who = user.trim();
    if (!who) { setMsg({ error: "nouser" }); userRef.current && userRef.current.focus(); return; }
    if (!pass) { setMsg({ error: "nopass" }); passRef.current && passRef.current.focus(); return; }
    setBusy(true); setMsg(null);
    njAuth.attempt(who, pass).then((r) => {
      // success reloads the page into the app; stay busy until it does
      if (r.ok) { const ent = njLoginFind(who); njSignIn(ent ? ent.name : who); return; }
      setBusy(false); setMsg(r); setOffline(r.error === "offline");
      if (r.error === "invalid") setPass("");
      setTimeout(() => passRef.current && passRef.current.focus(), 0);
    });
  };

  const m = njAuth.message(msg);
  const invalid = msg && (msg.error === "invalid" || msg.error === "locked");
  return (
    <div className="si">
      <header className="si-top">
        <img className="si-wordmark" src={(window.__resources && window.__resources.njWordmark) || "assets/njord-wordmark.png"} alt="NJORD" />
        <SignInClock />
      </header>

      <main className="si-main">
        <div className="si-card">
          {forgot ? <SignInForgot onBack={() => setForgot(false)} /> : (
            <form className="si-form" onSubmit={submit} onKeyDown={onKeys} onKeyUp={onKeys} noValidate aria-busy={busy} aria-labelledby="si-h">
              <h1 id="si-h" className="si-h1 si-h1-form">Sign in to NJORD</h1>

              {notice && (
                <div className={"si-notice" + (notice.kind === "idle" ? " idle" : "")} role="status">
                  <Icon name={notice.kind === "idle" ? "timer" : "log-out"} size={16} />
                  <span>{notice.kind === "idle" ? "You were signed out after " + (notice.after || "20 min") + " of inactivity." : "You signed out."}</span>
                </div>
              )}

              <div className="si-field">
                <label className="si-label" htmlFor="si-user">Username</label>
                <div className={"si-input" + (invalid ? " bad" : "")}>
                  <Icon name="user-round" size={16} className="si-input-ic" />
                  <input id="si-user" ref={userRef} name="username" autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false}
                    value={user} onChange={(e) => { setUser(e.target.value); if (msg && msg.error === "nouser") setMsg(null); }} readOnly={busy}
                    aria-invalid={invalid || (msg && msg.error === "nouser") ? "true" : undefined} aria-describedby="si-msg" />
                </div>
              </div>

              <div className="si-field">
                <label className="si-label" htmlFor="si-pass">Password</label>
                <div className={"si-input" + (invalid ? " bad" : "")}>
                  <Icon name="lock" size={16} className="si-input-ic" />
                  <input id="si-pass" ref={passRef} name="password" type={show ? "text" : "password"} autoComplete="current-password" autoCapitalize="none" autoCorrect="off" spellCheck={false}
                    value={pass} onChange={(e) => { setPass(e.target.value); if (msg && msg.error === "nopass") setMsg(null); }} readOnly={busy}
                    aria-invalid={invalid || (msg && msg.error === "nopass") ? "true" : undefined} aria-describedby={"si-msg" + (caps ? " si-caps" : "")} />
                  {caps && <span className="si-caps" id="si-caps"><Icon name="arrow-big-up-dash" size={14} /> Caps Lock is on</span>}
                  <button type="button" className="si-eye" onClick={() => setShow((v) => !v)} aria-pressed={show} aria-controls="si-pass"
                    aria-label={show ? "Hide password" : "Show password"} title={show ? "Hide password" : "Show password"}>
                    <Icon name={show ? "eye-off" : "eye"} size={16} />
                  </button>
                </div>
              </div>

              {/* Fixed-height slot: an error never pushes the button down. Assertive, so a screen
                  reader hears a failed sign-in at once. */}
              <div className="si-msg" id="si-msg" aria-live="assertive" aria-atomic="true">
                {m && <div className="si-msg-in"><Icon name={msg.error === "offline" ? "server-off" : msg.error === "locked" ? "lock" : "alert-circle"} size={16} /><span><b>{m.title}</b>{m.text ? " " + m.text : ""}</span></div>}
              </div>

              <button type="submit" className={"btn btn-primary si-submit" + (busy ? " busy" : "")} disabled={busy}>
                {busy ? <React.Fragment><NjSpinner size={16} /> Signing in…</React.Fragment> : <React.Fragment><Icon name="log-in" size={16} /> Sign in</React.Fragment>}
              </button>
              <button type="button" className="linkbtn si-forgot-link" onClick={() => setForgot(true)}>Forgot password?</button>
              {onCancel && <button type="button" className="btn btn-ghost si-submit si-view" onClick={onCancel}><Icon name="eye" size={16} /> Continue without signing in</button>}
            </form>
          )}
          {/* below the card, outside its box: the card itself stays centred in the viewport */}
          <p className="si-foot">
            <b>Prototype.</b> Any password signs in. The password <code>wrong</code>, <code>locked</code> or <code>offline</code> shows that error (5 × <code>wrong</code> locks the username). Review a state with <code>?login=error</code>, <code>locked</code>, <code>offline</code>, <code>caps</code>, <code>idle</code> or <code>signedout</code>; <code>?idle=75s</code> shortens the inactivity sign-out.
          </p>
        </div>
      </main>

      <footer className={"si-conn" + (offline ? " off" : "")} role="status">
        <span className="si-conn-dot" aria-hidden="true" />
        {offline ? "NJORD server unreachable" : "Connected to NJORD server"}
      </footer>
    </div>
  );
}

// ---- inactivity sign-out (Settings · General · Inactivity logout) ----
// Mounted inside the signed-in app. The timer itself is njIdle (lib/session.js); this shows the
// warning for its last minute through the normal dialog host, on top of whatever is open.
function IdleWarnDialog() {
  const left = React.useSyncExternalStore(njIdle.sub, njIdle.snap);
  // closing by Esc or the scrim counts as "stay": the operator is evidently there
  React.useEffect(() => () => njIdle.stay(), []);
  const s = left == null ? 0 : left;
  const clock = Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
  // speak at the start and at 30 / 10 s, not every second
  // the dialog host focuses the first button; the safe default here is Stay signed in
  const stayRef = React.useRef(null);
  React.useEffect(() => { const id = setTimeout(() => stayRef.current && stayRef.current.focus(), 60); return () => clearTimeout(id); }, []);
  const say = s === 30 || s === 10 ? "Signing out in " + s + " seconds" : "";
  return (
    <Dialog width={420}>
      <div className="dlg-confirm">
        <span className="dlg-confirm-icn"><Icon name="timer" size={24} /></span>
        <div className="dlg-confirm-title">You'll be signed out in <span className="data si-idle-clock">{clock}</span></div>
        <p className="dlg-confirm-msg">There has been no activity for a while. After {njIdle.label()} without activity you're signed out, so nobody can act under your name. NJORD stays open for viewing.</p>
        <span className="sr-only" aria-live="assertive">{say}</span>
      </div>
      <div className="dlg-foot">
        <button className="btn btn-secondary" onClick={() => njSignOut("manual")}><Icon name="log-out" size={16} /> Sign out</button>
        <button className="btn btn-primary" ref={stayRef} onClick={() => { njIdle.stay(); closeDialog(); }}>Stay signed in</button>
      </div>
    </Dialog>
  );
}
function IdleGuard() {
  const left = React.useSyncExternalStore(njIdle.sub, njIdle.snap);
  const open = React.useRef(false);
  React.useEffect(() => { njIdle.start(); }, []);
  React.useEffect(() => {
    if (left != null && !open.current) { open.current = true; openDialog(<IdleWarnDialog />); }
    if (left == null) open.current = false;
  }, [left]);
  return null;
}

Object.assign(window, { SignInScreen, IdleGuard });
