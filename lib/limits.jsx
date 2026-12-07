// limits.jsx: loaded first on both the desktop and the phone page (the phone loads some desktop
// screens on their own, so the table must not live in chrome.jsx).

// Length limits for free text, one table for the whole app. Long names broke layouts (a report
// name of 1 000 characters filled the tab strip and the page head). Names are short labels;
// descriptions one line; reasons and notes are prose. Displays also clamp, for data saved before.
const NJ_MAX = { name: 60, person: 40, user: 32, noteTitle: 80, title: 120, alarmText: 150, desc: 160, unit: 12, value: 40,
  code: 20, phone: 32, email: 254, pass: 128, expr: 200, reason: 500, note: 1000, text: 2000, long: 4000 };
// "57 / 60" under a field once it is 80 % full, so a stopped keyboard is not a mystery
function NjCount({ value, max }) {
  const n = (value || "").length;
  if (n < max * 0.8) return null;
  return <span className={"nj-count" + (n >= max ? " full" : "")} aria-live="polite">{n} / {max}</span>;
}

Object.assign(window, { NJ_MAX, NjCount });
