/* session.js — the signed-in user and per-user storage keys, shared by the desktop and the phone.
   No auth yet: NJ_SESSION_USER is set by whatever signs the operator in; until then the shift
   supervisor shown in the sidebar user block. Personal preferences (dashboard layout, starred
   reports, "new since last login") are stored under njUserKey(base), so two operators on the
   same control-room PC each get their own. Plain script, loaded before the app on both pages. */
(function () {
  function njSessionUser() { return window.NJ_SESSION_USER || "E. Sørensen"; }
  function njUserKey(base) { return base + "::" + njSessionUser(); }
  window.njSessionUser = njSessionUser;
  window.njUserKey = njUserKey;
})();
