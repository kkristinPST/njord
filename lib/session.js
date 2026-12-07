/* session.js — the signed-in user and per-user storage keys, shared by the desktop and the phone.
   No real auth in the prototype, but signing out and in is real: Sign out ends the session and
   shows the sign-in screen; signing in as a name makes that operator the session user, so the
   per-user preferences (dashboard layout, starred reports, "new since last login") switch with it.
   Personal preferences are stored under njUserKey(base), so two operators on the same
   control-room PC each get their own. Plain script, loaded before the app on both pages. */
(function () {
  var USER_KEY = "nj_session_user_v1", OUT_KEY = "nj_signed_out_v1", DEFAULT_USER = "E. Sørensen";
  function read(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function write(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} }
  function njSessionUser() { return window.NJ_SESSION_USER || read(USER_KEY) || DEFAULT_USER; }
  function njUserKey(base) { return base + "::" + njSessionUser(); }
  function njSignOut() { write(OUT_KEY, "1"); location.reload(); }
  function njSignIn(name) {
    write(USER_KEY, String(name).trim() || DEFAULT_USER); write(OUT_KEY, null);
    location.reload();
  }
  window.njSessionUser = njSessionUser;
  window.njUserKey = njUserKey;
  window.njSignOut = njSignOut;
  window.njSignIn = njSignIn;

  // Signed out: a sign-in screen covers the page until someone signs in
  if (read(OUT_KEY) !== "1") return;
  function show() {
    var last = read(USER_KEY) || DEFAULT_USER;
    var wrap = document.createElement("div");
    wrap.id = "nj-signin";
    wrap.setAttribute("role", "dialog"); wrap.setAttribute("aria-modal", "true"); wrap.setAttribute("aria-labelledby", "nj-signin-h");
    wrap.style.cssText = "position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;padding:20px;" +
      "background:var(--bg,#f4f6f8);font-family:var(--font-sans,system-ui,sans-serif);color:var(--fg,#0f172a)";
    wrap.innerHTML =
      '<form style="width:100%;max-width:360px;background:var(--surface,#fff);border:1px solid var(--border,#e2e8f0);border-radius:16px;padding:28px;box-shadow:0 10px 30px rgba(15,23,42,.08)">' +
      '<h1 id="nj-signin-h" style="margin:0 0 4px;font-size:22px">Sign in to NJORD</h1>' +
      '<p style="margin:0 0 20px;font-size:14px;color:var(--slate-500,#64748b)">You are signed out. Alarms keep annunciating in the control room.</p>' +
      '<label style="display:block;font-size:13px;font-weight:600;margin-bottom:6px" for="nj-signin-u">Operator</label>' +
      '<input id="nj-signin-u" autocomplete="username" style="box-sizing:border-box;width:100%;height:44px;padding:0 12px;font:inherit;font-size:16px;border:1px solid var(--border-strong,#cbd5e1);border-radius:10px;background:var(--surface,#fff);color:inherit">' +
      '<button type="submit" style="margin-top:18px;width:100%;height:44px;border:0;border-radius:10px;background:var(--primary,#2563eb);color:#fff;font:inherit;font-size:15px;font-weight:600;cursor:pointer">Sign in</button>' +
      '<p style="margin:14px 0 0;font-size:12px;color:var(--slate-500,#64748b)">Prototype: no password. Your name selects your own dashboard and preferences.</p>' +
      "</form>";
    document.body.appendChild(wrap);
    var input = wrap.querySelector("input");
    input.value = last; input.focus(); input.select();
    wrap.querySelector("form").addEventListener("submit", function (e) { e.preventDefault(); if (input.value.trim()) njSignIn(input.value); });
  }
  if (document.body) show(); else document.addEventListener("DOMContentLoaded", show);
})();
