/* session.js — the signed-in user, per-user storage keys, and the sign-in MODEL, shared by the
   desktop and the phone. Plain script, loaded before the app on both pages.
   No real auth in the prototype, but signing out and in is real: Sign out ends the session and
   shows the sign-in screen; signing in as a name makes that operator the session user, so the
   per-user preferences (dashboard layout, starred reports, "new since last login") switch with it.
   Personal preferences are stored under njUserKey(base), so two operators on the same
   control-room PC each get their own.

   The sign-in SCREENS are React (lib/signin.jsx on the desktop, mobile/login.jsx on the phone):
   they use the app's icons and username lookup, which only exist once the app loads, and the
   phone's screen has to sit inside the React-drawn device frame. This file keeps everything both
   screens share and that must survive a reload: why the last session ended, failed attempts,
   the simulated server, and the inactivity timer. NJORD stores nothing about the station. */
(function () {
  var USER_KEY = "nj_session_user_v1", OUT_KEY = "nj_signed_out_v1", DEFAULT_USER = "E. Sørensen";
  var NOTICE_KEY = "nj_signout_notice_v1", BIO_KEY = "nj_bio_user_v1";
  var IDLE_KEY = "nj_idle_logout_min", FAIL_KEY = "nj_login_fails_v1", MAX_FAILS = 5;
  function read(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function write(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} }
  function readJSON(k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } }

  // REVIEW STATES. ?login=<state> opens the sign-in screen in that state without signing anyone
  // out, so the designer can look at every state directly. Signing in drops the parameter again.
  //   ?login=1 | error | locked | offline | caps | idle | signedout | faceid
  var params; try { params = new URLSearchParams(location.search); } catch (e) { params = { get: function () { return null; } }; }
  var REVIEW = params.get("login");
  // reload without ?login=, so signing in (or out) from a review state lands in the real app
  function reloadClean() {
    var u = location.href;
    try { var x = new URL(u); x.searchParams.delete("login"); u = x.toString(); } catch (e) {}
    if (u === location.href) location.reload(); else location.replace(u);
  }

  // VIEWING (desktop only, window.NJ_DESKTOP set by Redesign.html before this file): nobody is
  // signed in, so the session user is the neutral "Viewer". Per-user keys (dashboard layout,
  // report stars, "new since last login") then never touch the last signed-in person's.
  // The phone never sets NJ_DESKTOP and keeps answering the stored user, as before.
  var VIEWER_USER = "Viewer";
  var userOverride = null;
  function njSessionUser() {
    if (window.NJ_DESKTOP && njViewOnly()) return VIEWER_USER;
    return userOverride || read(USER_KEY) || DEFAULT_USER;
  }
  // window.NJ_SESSION_USER is what older code reads for "who did this" (on-call saves, roster
  // log). It answers the signed-in session user; it used to be unset, so those fell back to the
  // first account on the roster. Assigning it still overrides the session user, as before.
  try {
    Object.defineProperty(window, "NJ_SESSION_USER", { configurable: true,
      get: function () { return njSessionUser(); },
      set: function (v) { userOverride = v || null; } });
  } catch (e) {}
  function njUserKey(base) { return base + "::" + njSessionUser(); }
  function njSessionSignedOut() { return read(OUT_KEY) === "1" || !!REVIEW; }
  // VIEW ONLY (desktop): signed out no longer means "locked out". The control-room app stays open
  // for anyone to look at, as the old system does; every change asks for a sign-in. The phone
  // keeps its sign-in screen (it uses njSessionSignedOut).
  function njViewOnly() { return read(OUT_KEY) === "1"; }
  // keep the operator on the screen they were on across the sign-in / sign-out reload
  function keepRoute() { try { if (window.__njRoute) sessionStorage.setItem("nj_restart_route", window.__njRoute); } catch (e) {} }

  // reason: "idle" (the inactivity timer) or anything else = the operator signed out themselves.
  // The notice survives the reload, so the sign-in screen can say what happened.
  function njSignOut(reason) {
    var idle = reason === "idle";
    write(NOTICE_KEY, JSON.stringify({ kind: idle ? "idle" : "manual", after: idle ? idleLabel() : null, at: Date.now() }));
    write(OUT_KEY, "1");
    keepRoute();
    reloadClean();
  }
  // opts (optional): { bio } — the phone remembers who to sign in with Face ID next time.
  function njSignIn(name, opts) {
    var n = String(name == null ? "" : name).trim() || DEFAULT_USER;
    write(USER_KEY, n); write(OUT_KEY, null); write(NOTICE_KEY, null);
    if (opts && opts.bio) write(BIO_KEY, n);
    keepRoute();
    reloadClean();
  }

  // The notice is read ONCE per page load and cleared, so a later reload shows a plain sign-in.
  var notice = readJSON(NOTICE_KEY, null);
  if (notice) write(NOTICE_KEY, null);
  if (REVIEW === "idle") notice = { kind: "idle", after: idleLabel() };
  if (REVIEW === "signedout") notice = { kind: "manual" };

  // ---- simulated NJORD server ----
  // Prototype rule: ANY non-empty password signs in, except three that demonstrate the errors:
  //   wrong   → incorrect username or password (5 in a row for one username locks it)
  //   locked  → the account is locked
  //   offline → the NJORD server cannot be reached
  // Failed attempts count per typed username in sessionStorage, so closing the tab unlocks.
  function fails() { try { return JSON.parse(sessionStorage.getItem(FAIL_KEY)) || {}; } catch (e) { return {}; } }
  function setFails(f) { try { sessionStorage.setItem(FAIL_KEY, JSON.stringify(f)); } catch (e) {} }
  var njAuth = {
    MAX_FAILS: MAX_FAILS,
    // resolves { ok: true } or { error: "invalid" | "locked" | "offline", left }
    attempt: function (user, pass) {
      var key = String(user || "").trim().toLowerCase(), p = String(pass || "");
      return new Promise(function (res) {
        setTimeout(function () {
          if (p === "offline") return res({ error: "offline" });
          var f = fails();
          if (p === "locked" || (f[key] || 0) >= MAX_FAILS) return res({ error: "locked" });
          if (p === "wrong") {
            f[key] = (f[key] || 0) + 1; setFails(f);
            return res(f[key] >= MAX_FAILS ? { error: "locked" } : { error: "invalid", left: MAX_FAILS - f[key] });
          }
          delete f[key]; setFails(f);
          res({ ok: true });
        }, 700);
      });
    },
  };

  // What a result means to the operator; the desktop and the phone show the same words. Wrong
  // username and wrong password read the same on purpose: saying which one was wrong tells a
  // guesser which accounts exist. The attempts-left hint counts per typed name, so it leaks nothing.
  njAuth.message = function (m) {
    if (!m || !m.error) return null;
    if (m.error === "invalid") return { title: "Incorrect username or password.", text: m.left != null && m.left <= 3 ? m.left + (m.left === 1 ? " attempt" : " attempts") + " left before the account is locked." : "Check both and try again." };
    if (m.error === "locked") return { title: "This account is locked.", text: "Too many failed attempts. Ask a NJORD administrator to unlock it." };
    if (m.error === "offline") return { title: "Can't reach the NJORD server.", text: "Check the network connection, then try again." };
    if (m.error === "nouser") return { title: "Enter your username." };
    if (m.error === "nopass") return { title: "Enter your password." };
    return null;
  };
  // ?login=<state>: the message a review state opens with
  njAuth.reviewMessage = function () {
    return REVIEW === "error" ? { error: "invalid", left: null } : REVIEW === "locked" ? { error: "locked" } : REVIEW === "offline" ? { error: "offline" } : null;
  };

  // ---- inactivity sign-out (Settings · General · Inactivity logout, nj_idle_logout_min) ----
  // ?idle=75s (or ?idle=2 for minutes) overrides the setting for review, so the warning can be
  // seen without waiting 20 minutes. The warning shows for the last 60 s (or less for a very short test
  // timeout). While it shows, only Stay signed in counts: a stray mouse nudge must not silently
  // keep an unattended station signed in.
  function idleSeconds() {
    var q = params.get("idle");
    if (q) { var m = /^(\d+)(s?)$/.exec(q); if (m) return Math.max(10, +m[1] * (m[2] ? 1 : 60)); }
    var v = parseInt(read(IDLE_KEY), 10);
    return (v >= 1 && v <= 120 ? v : 20) * 60;
  }
  function idleLabel() { var s = idleSeconds(); return s % 60 ? s + " s" : (s / 60) + " min"; }
  var njIdle = {
    left: null, subs: [], _last: 0, _t: null,
    sub: function (f) { var s = njIdle.subs; s.push(f); return function () { var i = s.indexOf(f); if (i >= 0) s.splice(i, 1); }; },
    snap: function () { return njIdle.left; },
    _emit: function () { this.subs.slice().forEach(function (f) { f(); }); },
    total: idleSeconds, label: idleLabel,
    // warn for the last 60 s, but always leave ~15 s of quiet first so a short review timer (?idle=75s) shows the full minute
    warnSeconds: function () { var t = idleSeconds(); return Math.min(60, Math.max(5, t - 15)); },
    start: function () {
      if (this._t) return;
      var self = this; self._last = Date.now();
      var bump = function () { if (self.left == null) self._last = Date.now(); };
      ["pointerdown", "keydown", "wheel", "touchstart", "pointermove"].forEach(function (ev) { document.addEventListener(ev, bump, { capture: true, passive: true }); });
      self._t = setInterval(function () {
        var total = idleSeconds(), gone = (Date.now() - self._last) / 1000;
        if (gone >= total) { clearInterval(self._t); njSignOut("idle"); return; }
        var left = gone >= total - self.warnSeconds() ? Math.ceil(total - gone) : null;
        if (left !== self.left) { self.left = left; self._emit(); }
      }, 250);
    },
    stay: function () { this._last = Date.now(); if (this.left != null) { this.left = null; this._emit(); } },
  };

  window.njSessionUser = njSessionUser;
  window.njUserKey = njUserKey;
  window.njSignOut = njSignOut;
  window.njSignIn = njSignIn;
  window.njSessionSignedOut = njSessionSignedOut;
  window.njViewOnly = njViewOnly;
  window.njSession = {
    DEFAULT_USER: DEFAULT_USER, VIEWER_USER: VIEWER_USER, review: REVIEW, notice: notice,
    bioUser: function () { return REVIEW === "faceid" ? (read(USER_KEY) || DEFAULT_USER) : read(BIO_KEY); },
  };
  window.njAuth = njAuth;
  window.njIdle = njIdle;
})();
