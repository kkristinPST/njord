# Desktop ↔ mobile parity map — 2026-08-28

Swept both apps live: desktop `NAV` (9 routes) + 13 system screens + 4 Analytics tabs + 4 Settings
tabs + 5 alarm tabs; mobile 5 tabs + 23 pushed routes + 18 system definitions + 15 mimics.
No console errors on either surface. Everything below is a REAL difference, classified.

## Deliberate — should stay

| Difference | Why it stays |
|---|---|
| SCADA mimics **operate** equipment on desktop; on mobile the diagram has two tools — **Pan** (default) and **Inspect**, which navigates to the phone's own equipment/tank screen | One gesture cannot both move a 1456px P&ID and pick off it, so the tool is explicit and Pan wins ties. Inspect never opens the desktop equipment dialog (which carries live controls): the tap is posted to the mobile shell, so a mis-tap costs a screen push, not a maneuver. Readouts and trend pills stay inert — a desktop dialog does not fit 393px. *(2026-09-17: was fully read-only.)* |
| Site plan folds long departments on desktop; mobile lists systems and scrolls | Vertical scroll IS the phone idiom. A Show-more control on a list you already flick through is friction. |
| Table density preference (desktop only) | Mobile has no tables to compress. Text size is the mobile equivalent and is shared. |
| Trends date + time-of-day range picker (desktop only) | Precision windowing is a control-room task; mobile has presets (7/14/30 d) over the same store. |
| Settings · Users / Roles / On-call editing / Alarm performance targets | Settings is the FACILITY's record — one shared truth, changed in the control room. Mobile Settings is per-device preference only. Viewing the on-call roster is already on mobile (Help → On-call). |
| Rationalization change history is **read-only** on mobile (no Revert) | Reverting a master-record field is a control-room action; the phone can still edit fields with a justification. |
| Draggable report viewer + trend windows | A desktop windowing idiom; mobile pushes a screen. |
| 20 × 7 report tables and the calculation row | Mobile re-lays the same definitions out as per-day cards with the same Sum/Avg/Min/Max. |
| Print / Save-as-PDF | Desktop. |
| Bulk operations across the full 2 600-row register | Mobile has select-mode for the operations that matter in the field; column-wide bulk editing stays on a big screen. |

## Mobile-only additions (not gaps — the phone does things the desk cannot)

QR scan to open equipment by tag · swipe-to-acknowledge · outdoor (high-contrast) mode ·
offline mode with a queued-action count · pull-to-refresh · pinch/pan process diagram.

## Closeable — ranked by field value

1. ~~**Manual Data Entry**~~ — **DONE** (2026-08-28): `MDataEntryScreen`, route `dataEntry`, writes
   the desktop `deStore` / `nj_manual_tags_v1`. Reached from More → Modules. Full CRUD, matching the
   desktop dialogs: header **+** → New measurement / New location (`MDeAddSheet`); `MDeTagSheet`
   creates and edits a point (location picker with "New location…", name, value, unit, min/max, and
   decimals / building / department behind "Show optional context"); `MDeFolderSheet` creates and
   renames a location with a live path preview and a duplicate check; the per-location ⋮
   (`MDeFolderActions`) offers New measurement here / New sublocation / Rename / Delete (deep delete
   states how many measurements go with it); the record sheet carries Edit and Delete.
   Still desktop-only here, deliberately: duplicate tag, duplicate folder, drag-move between
   folders, and the full value-history dialog (the phone shows the last four readings).
2. ~~**Alarm history**~~ — **DONE** (2026-08-28): `MAlarmLogScreen`, route `alarmLog`, over the
   shared `HIST` in lib/alarm-log.jsx. Reached from the Alarms header and More.
3. **Commissioning round logging** — the 44-column sheet should stay desktop, but *logging today's
   water-quality round* belongs on a phone. Shares `cmStore`.
4. ~~**Biofilter maturation dosing**~~ — **DONE** (2026-08-28): `MMaturationScreen`, route
   `maturation`, over the shared `mbStore` + `mbEstimate`. Department picker, pH strategy, latest
   round's nitrogen vitals, round list flagging doses the estimate expected but nobody recorded,
   and `MMbRoundSheet` (measured species, optional volume/alkalinity/pH/temperature, one **est · use**
   button per chemical). More → Modules.
5. ~~**Welfare report views**~~ — **DONE** (2026-08-28): `MWelfareReportScreen`, route
   `welfareReport`, over the shared `WF_REGS` / `wfAggregate` / `WF_CAT`. By category and By
   location, department scope chips labelled with the building, category legend, export.
   Bubble chart + Timeline stay desktop — a concentric-circle matrix does not survive 393px.
6. **Consumption Overview** — mobile has Energy Consumption and Heat Pumps but not the feed / O₂ /
   chemical consumption overview.
7. **Theme (light / dark)** — mobile has outdoor mode and text size but no theme switch, even though
   it already shares `nj_textsize_v1` with desktop. `nj_theme_v1` could be shared the same way.
8. ~~**Trend data export**~~ — **DONE** (2026-08-28): `MTrendExportSheet` from the Analytics header —
   range / interval / format, searchable parameter list over the shared `TREND_CATALOG`, seeded with
   whatever is plotted.

Left, both deliberately deferred by the customer for now: **Consumption Overview** (6) and
**light/dark theme** (7). Commissioning round logging (3) is the only field action still open.

# NJORD Mobile — Parity, Usability & Accessibility Audit

Companion to `USABILITY_AUDIT.md` (desktop). Method: enumerated every mobile screen/tab and
sheet, compared feature coverage against the desktop app (per `CLAUDE.md`), probed the DOM for
a11y facts (roles, labels, tap targets, focus, motion), and reviewed the CSS. Same convention:
do the first ☐ batch, flip to ✅, append to the status log.

**Strengths (leave alone):** shared alarm store drives every count/badge; toasts confirm stub
actions; swipe-ack + long-press quick actions + pull-to-refresh; persistent ISA-18.2 ribbon;
outdoor high-contrast mode; offline queueing; Notes now a real persisted store with Active/
Archived; rationalization reachable from 4 places.

---

## A. Feature parity vs desktop

| Desktop capability | Mobile status |
|---|---|
| Dashboard / KPIs / alarm feed | ✅ (3 concepts) |
| Active alarm list + ack | ✅ swipe + bulk ack-all |
| Block / Out-of-service (deactivate) w/ reason | ✅ real sheet (mode · reason · auto-reactivate timer) |
| Deactivated list (blocked / OOS) + restore | ✅ segment on the Alarms tab |
| Alarm Statistics | ✅ 7/28-day presets, donut, per-day bars, locations / top-10 / register |
| Rationalization register | ✅ **editable** — same master record + same override store as desktop |
| Alarm → trend investigation | ✅ chart + banner; discrete alarms get the Event Timeline |
| Navigation → system | ◑ drill list (no SCADA mimic — acceptable on mobile) |
| Equipment: Overview / Trend | ✅ live values + tap-to-trend |
| Equipment: Notes / Log / Admin per unit | ✅ all three tabs |
| Equipment: start/stop/mode confirm | ✅ (ConfirmSheet) |
| Feeding | ✅ toggles now live |
| Fish Biology (Overview/Mortality/Welfare) | ✅ rebuilt on registrations + 0–3 distribution |
| Analytics / Trends + send-to-trends | ✅ shared pen store + multi-pen compare |
| Trend Groups (saved pen sets) | ✅ shared `nj_trend_groups_v1` store; load/edit/duplicate/delete |
| Reports (viewer + export) | ✅ list → viewer (summary + daily figures) + export |
| Maneuver history | ✅ shared `MVR_LOG` + search + source filter (no date range — desk task) |
| Settings | ◑ present; toggles not persisted |
| Notes register (Active/Archived) | ✅ |
| Command palette | ✅ = Search sheet |
| Help / manuals | ✅ real manual content + support ticket + on-call |
| Param editor (edit setpoints/limits) | ✅ `ParamEditSheet` (parity with `njEditParam`) |

Other toast-only stubs: work-order form, equipment documentation PDF, on-call schedule.

---

## B. Accessibility

- **B1. No `prefers-reduced-motion`.** Sheet slide, spinner, pop, ribbon animate with no
  reduced-motion escape (desktop has one). ☐
- **B2. No `:focus-visible` styling.** ✅ already in `mobile.css`.
- **B3. Icon-only buttons lack `aria-label`.** ✅ **done 2026-07-31 (batch 2).** `.m-icbtn` was covered
  in batch A, but **`.m-back` never was** — it appeared unnamed on 9 pushed screens ("button", no
  name). Now `aria-label="Back"` at the one `MHeader` definition. Also named: the Reports per-row
  export button and the search-sheet close button.
- **B3b. Toast was silent to assistive tech.** ✅ `MToast` now always renders a
  `role="status" aria-live="polite"` wrapper (`.m-toast-live{display:contents}` so layout is
  unchanged) — previously the whole element mounted/unmounted, which never announces.
- **B4. Toggle switches not accessible.** ✅ already fixed — `MSwitch` is a real `<button>` with
  `role="switch"` + `aria-checked` + `aria-label`.
- **B5. Interactive `<div onClick>` rows.** ✅ **done 2026-07-31.** Shared **`mActivate(fn, label)`**
  in `shell.jsx` (mirror of desktop `njActivate`) returns `{role:"button", tabIndex:0, aria-label,
  onKeyDown}`. Applied to `.m-arow`, `.m-vital`, `.m-health-cell` ×4, `.m-tank` (dashboard + the
  deactivated variant), `.m-read` and `.m-fact`. The three `.lnk` section links became real
  `<button>`s (CSS reset in `.m-eyebrow .lnk`). Swept all 5 tabs + 14 pushed screens: zero
  clickable elements left without a role or tab stop.
- **B6. Sheets: no dialog semantics or focus management.** ✅ **done 2026-07-31 (batch 2).** Escape
  already closed them (App-level handler), but a sheet was a plain `<div>`: no `role="dialog"`, no
  `aria-modal`, no name, focus stayed on `<body>`, Tab walked the page behind, and focus was never
  returned. Fixed **once** in `MSheetHost` (shell.jsx) — it wraps the sheet in a `display:contents`
  host, sets `role`/`aria-modal`/`aria-label` (from `.m-confirm-t`/`.m-sheet-title`) on the
  `.m-sheet`, focuses the first control, and restores focus to the opener on close. New shared
  **`mTrapTab`** keeps Tab inside. So every sheet routed through `sheetStore` (confirm, param edit,
  work order, note composer, block/OOS, mortality, welfare…) is covered with no per-sheet change;
  `QuickActionsSheet` and `SearchSheet` don't use the host and carry the same attributes inline.
- **B7. Small tap targets.** ✅ **done 2026-07-31.** B7 had only ever been *partly* done — `.m-icbtn`
  was 44px but `.m-chip` was capped at 38px, `.m-note-arch` at 32px, `.m-back` had no min size
  (30×30), `.m-seg button` was 32px and `.m-switch` 46×28. Rather than inflate controls whose
  compact look is deliberate, each now carries a **44×44 invisible hit area** via an absolutely
  positioned `::before` (WCAG 2.5.5 is about the target, not the ink), so nothing moved on screen.
  `.m-chips` gained 2px of vertical padding so the taller hit area can't trigger a scrollbar in the
  horizontally scrolling chip strip. Measured across all 5 tabs + the tank screen: zero controls
  under 44×44.

- **B8. Contrast failures on status surfaces.** ✅ **done 2026-07-31 (batch 2).** A cross-tab sweep
  (effective background, AA by size+weight) found six, all from an *indicator* hue being used as a
  **text background**: the ribbon severity badge (white on `--critical` #F53E39 = **3.73:1**), the
  swipe-to-ack "Acknowledge" layer (white on `--success` = **2.28:1**), the tab-bar unack badge
  (3.73:1), the ribbon meta/tag line (`--slate-500` on the critical tint = 4.12:1, and `.tag`'s
  `.82em` shrank it to **8.6px**), `.m-seg` inactive labels and `.mstate-muted` (4.24:1 on
  `--slate-100`). Fixes: **`MSEV[].chip` / `.chipInk`** — a per-level solid fill + ink pair tuned
  for text (mirrors desktop `--sev-*-ink`), used by the ribbon badge; new **`--success-solid`**
  token (all three themes) for the ack layer; `--critical-solid` for the tab badge; the muted
  labels moved `--slate-500` → `--slate-600`; ribbon meta pinned to 11px.
  **Rule: `dot`/`--critical`/`--success` are marks, never a fill under text.** Re-measured: zero
  failures on all five tabs.

## C. Usability / states

- **C1. Alarm Block/OOS dead-ends.** Quick-action and detail "Block" are toasts — the most
  important missing workflow. Needs a real block sheet (reason + timer) + Deactivated segment +
  restore. ☐ (ties to A)
- **C2. Search "Recent" is static.** ✅ **done 2026-08-03.** `mRecentStore` (`nj_mobile_recent_v1`)
  records every result an operator opens and drives the zero-query state; Clear resets it.
- **C3. No undo after ack.** ✅ **done 2026-07-31 (batch 2).** Worse than logged: the header
  **"Acknowledge all"** silenced all 11 unacked alarms on a single tap, with no confirm and no way
  back. It now opens a `ConfirmSheet` naming the count ("Acknowledge all 11 alarms?" / primary
  "Acknowledge 11") and both bulk and single ack fire a toast carrying **Undo** (toasts gained an
  optional `{label, fn}` action and hold 6s when they have one). Related: `mConfirm` accepted a
  `confirmLabel` that `ConfirmSheet` **ignored** — every confirm button read "Confirm"; now honoured.
- **C4. Settings don't persist.** ✅ **done 2026-07-31 (batch 2).** Temp unit + the four push
  toggles persist to `nj_mobile_settings_v1`; **outdoor mode** persists to `nj_mobile_hc` and is
  re-applied to `<body data-hc>` at load (an operator sets it once, for a shift).
- **C5. Equipment has no per-unit Notes/Log** ✅ done earlier (Notes + Log), and the **Admin** tab
  landed 2026-08-03 (`MEqAdmin`: tagpath / address / error code / device type + reset runtime).

---

## Proposed batches
- **Batch A — Accessibility foundations (low-risk):** B1–B4, B6, B7. → doing now.
- **Batch B — Alarm deactivation workflow:** real Block/OOS sheet, Deactivated segment, restore
  (A + C1 + C3).
- **Batch C — Equipment depth:** per-unit Notes + Log tabs (C5), reuse the notes store.
- **Batch D — Settings persistence + Recent search history (C2 + C4).**
- **Batch E — Parity extras:** Alarm Statistics, Trend Groups, Reports viewer, Help/manuals.

## Status log
- 2026-11-20 — **Catch-up with three months of desktop work.** Swept all 5 tabs + 19 routes live.
  - **Load error fixed (was breaking the facility model).** Since the Empty-site switch, every shared
    fixture calls `njBlank()` (lib/empty-site.js), but `NJORD Mobile.html` never loaded that file:
    `lib/facility.jsx` threw `njBlank is not defined` on load, so `FACILITY` / `njAllTanks` were missing
    on the phone. The page now loads `lib/empty-site.js` first, like Redesign.html; zero console errors.
  - **Active list order = desktop `almDefaultCmp`**: state group (Unacknowledged → Acknowledged →
    Returned) → priority → newest, with quiet group headers when more than one group is on screen.
    Dashboard feed uses the same order.
  - **Ribbon clear state** matches desktop: "No active alarms" when nothing stands, "All active alarms
    acknowledged" only when acknowledged ones exist.
  - **Dashboard Tanks = tanks in operation from the register** (`njAllTanks` minus deactivated), was the
    DPT1 instrumented fixture's active count (3 for a 26-tank site). Same fix the desktop got.
  - **Custom reports readable on the phone**: loads `screens/report-builder.jsx`, so the control room's
    custom reports appear in the catalog (owner · Shared/Private) and open in the viewer with their own
    columns and chosen summary rows; empty days are skipped, never counted as 0. Building/editing stays
    desktop.
  - **Send-to-Trends contract**: one `mSendToTrends` — adds to the plotted set, toast "… sent to
    Trends" + **Open Trends**. The system screen's trend button was a stub that toasted and added
    nothing; it now sends that system's catalogued signals (hidden when there are none). Also fixed:
    the Add-parameter sheet passed a bare tag string to `trendStore.add`.
  - **Trend chart honesty rules**: data gaps (`njPenGaps`) break the line and are shaded with a "No
    data" key; manual data-entry pens plot their real readings as dots on a dotted connector, with
    "no readings in this time range" when there are none. Pen-row current/min/max/avg come from the
    same samples.
  - Left as decided on desktop: on-call (parked), Alarm Statistics priority/area/group filters, the
    Department Overview drawer, custom-report building, Trial Period logging (deferred), sensor
    dialog/Admin, trend zoom. Not regenerated: `NJORD Mobile (standalone).html` and the
    `design_handoff_njord/` copy.
- 2026-08-03 — **Parity closed: process systems on mobile.** `mobile/systems.jsx` adds the `system`
  route so every non-tank system in the facility tree opens on a phone (status hero, process values
  in the mimic's flow order, scoped active alarms, equipment in the loop, maneuvers) instead of
  toasting "desktop SCADA". Remaining desktop-only items are deliberate and structural, not gaps:
  the wall-sized SCADA mimics themselves, floating trend/report windows, column choosers, the
  CSV/Excel export dialog (mobile exports in one tap) and Settings → Roles & permissions.
  **Mobile is now at functional parity with desktop.**
- 2026-08-03 — **Last gaps closed: Energy Consumption, Heat Pumps, fish-movement register,
  maneuver filters.** `mobile/utilities.jsx` adds the two facility-utility screens (routes `energy`
  / `heatpumps`, reached from the Site Plan "Other" group and More), the tank fish register
  (dead / extracted / added, persisted, with Undo + Reset tank) and Activity → Maneuvers now runs
  on the shared desktop `MVR_LOG` with search + All/Operators/System filters. Desktop-only by
  choice remains: the 34 SCADA mimics, floating trend/report windows, column choosers, the
  CSV/Excel export dialog, Settings → Roles & permissions, and maneuver date-range picking.
- 2026-08-03 — **Value-edit sheet restyled + parity re-test.** `.m-input` and the whole `.m-pe-*`
  stepper block had **no CSS at all** — every numeric sheet in the app (param edit, alarm limits,
  rationalization setpoints/delays) rendered a raw browser input between two default buttons.
  Added the block to mobile.css: 58px stepper with divided −/+ keys, centred 22px mono value, unit
  suffix inside the field, current-value strip, change/limit meta chips and a real
  **`.m-btn:disabled`** state (the sheets were faking it with inline `opacity:.5`, which just
  bleached the primary button — all six inline fades removed).
  Dead code deleted now that later files own those screens: the old list-only `ReportsScreen`,
  the `M_PENS` `AnalyticsScreen` and `HelpSheet` in screens-detail.jsx.
  **Re-test of desktop↔mobile coverage:** the parity table above is clean; what remains is
  deliberate or small and logged as open work:
  - *Deliberately desktop-only:* the 34 SCADA process mimics (mobile drills to systems and
    equipment instead), the floating trend/report windows, column choosers, the CSV/Excel export
    dialog (mobile exports with one tap), and Settings → Roles & permissions (an admin desk task).
  - *Open gaps (small):* fish-movement registration exists in the desktop tank dock but not on
    mobile; maneuver history has no filters. (Energy Consumption and Heat Pumps DO have mobile
    views — reached from Navigation → Other · facility utilities.) ☐
- 2026-08-03 — **Batch E parity: everything the mobile app was still missing.** Alarm Statistics,
  Trend Groups, multi-pen compare, Reports viewer, Help content, equipment Admin tab, real Recent
  search history and the discrete-alarm Event Timeline are all built — see the CLAUDE.md entry for
  file-by-file detail. The rule throughout: mobile loads the DESKTOP data module
  (`screens/alarm-stats.jsx`, `screens/reports.jsx`, `lib/trends.jsx`) rather than copying its
  content, so the two surfaces cannot drift. Parity table above is now clean.
- 2026-08-03 — **Rationalization is now a real editing surface (was display-only).** Mobile had its
  own 12-row read-only accordion built off `M_ALARMS`; desktop edits 11 fields per row across a
  2600-row master record. Mobile now loads the SAME `screens/alarm-rationalization-data.jsx` and
  writes the SAME override map (`nj_ratn_overrides_v1`), so a field edit lands in the control room
  and vice versa. New `mobile/rationalization.jsx`: register list (status KPI filters, search,
  priority chips, 25-at-a-time paging over 2600 rows) → **per-alarm record screen** where Priority,
  Alarm group, Status, Setpoint, Deadband, On/Off-delay, Reset-ack, Allow-shelving, Justification
  and Comment are each editable through a sheet; plus **select mode → bulk edit** mirroring the
  desktop bulk dialog (switch on only the fields to write, justification required). Desktop
  semantics copied exactly: touching a not-configured alarm auto-moves it to Re-evaluate and stamps
  the modifier; every edit toast carries **Undo**. "Mark rationalized" is gated on a justification.
  The desktop 11-column grid is deliberately not recreated. Remaining parity gaps unchanged:
  Alarm Statistics, Trend Groups, Reports viewer, Help/manual content, equipment Admin tab,
  search Recent history, discrete Event Timeline, multi-pen compare.
- 2026-07-31 — **QA + usability re-test (batch 2).** Swept all 5 tabs and all 13 pushed routes plus
  an unknown-route case: zero console errors, no horizontal overflow (the `.m-chip` strip
  "overflow" is the intended horizontal scroller), no clickable element without a role or tab stop,
  no sub-44px target, unknown routes still fall back cleanly. Six defects found and fixed —
  **B3** (`.m-back` unnamed on 9 screens), **B3b** (toast not announced), **B6** (sheets had no
  dialog semantics or focus management), **B8** (six AA contrast failures, all indicator-hue-as-
  text-background), **C3** (ack-all: no confirm, no undo; `confirmLabel` ignored) and **C4**
  (settings + outdoor mode not persisted). Verified after: contrast sweep clean on all five tabs,
  swipe-ack layer 5.9:1, confirm sheet announces as a named dialog and takes focus, Escape closes
  it and returns focus to the ack-all button, Undo restores all 11 alarms to unacknowledged.
  Still open (unchanged): **C2** search Recent is static, **C5** equipment per-unit notes/log, and
  the batch E parity extras (Alarm Statistics, Trend Groups, Reports viewer, Help).
- 2026-07-31 — **Batch 1 of the mobile update: screen-reader & keyboard semantics (B5).** Mirror of
  the desktop `njActivate` pass. Re-probed the earlier Batch A items first — `MSwitch` (B4),
  `prefers-reduced-motion` (B1), `:focus-visible` (B2), `aria-label` on `.m-icbtn` (B3) and 44px
  tap targets (B7) are all already clean, so only B5 was outstanding: 27 clickable `<div>`s across
  the app announced as plain text and unreachable by keyboard or switch access. Fixed with the new
  shared `mActivate(fn, label)` — see B5. Each call passes a spoken label, so a screen reader now
  reads e.g. "critical alarm, DPT1 Pump Sump, pH 2 in pump sump High-high, button" instead of a
  run of loose numbers. **Correction to the first pass of this entry:** it claimed B7 (44px tap
  targets) was "re-probed and already clean". That was wrong — the probe only ran on the Dashboard,
  which shows no chips, back button, switches or segmented tabs. B7 was in fact partial: 12
  sub-44px controls across the app, plus two more this pass introduced when the `.lnk` links became
  real 22px-tall buttons. Now genuinely fixed — see B7. Also hardened `App`: `STACK[top.screen]`
  was called unguarded, so any unknown route crashed the whole app to a white screen — it now falls
  back to the tab root and pops the bad frame. Verified: all 5 tabs + 14 pushed screens, zero
  role-less clickables, zero sub-44px targets, no console errors.
- 2026-07-16 — Audit written; Batch A executed.
- 2026-07-29 — **Desktop-parity sweep.** Mobile had drifted behind three decisions the desktop
  made deliberately, each of which had already been removed there for being data the plant does
  not hold. Fixed:
  - **Composite welfare score removed.** Biology carried a “Welfare score 0.34 (0 = healthy)”
    vital tile, a “Latest assessment” list of *averaged* per-indicator decimals colour-banded
    ok/high/critical, and a `WelfareSheet` that averaged the ordinal scores and toasted
    “saved · score 0.42”. Averaging ordinal FISHWELL indicators is improper and buries the one
    bad finding. Rebuilt to match desktop `fish-welfare.jsx`: `M_WF_REGS` registrations
    (batch · dept · tank · period · author · done/of · ongoing|complete), the desktop six-group
    indicator set (`M_WF_IND`), a per-indicator **0–3 score distribution** (`mWfCounts`), and a
    per-fish scoring sheet with n/N “Next fish” → “Finish registration”. The KPI tile is now
    **Open registrations**. No grade is derived anywhere.
  - **Maneuver `type` removed.** `M_MANEUVERS` rows carried `type: setpoint|mode|state|override`
    and the Activity list picked its row icon from it. The platform cannot classify a maneuver,
    so desktop dropped the concept. Mobile now derives only **source** (`op === "System"` →
    cpu icon + “System”, otherwise the operator) and shows the operator's **comment** in italics
    when present, matching the desktop Comment column.
  - **Invented bands re-labelled.** Dashboard read “Tank 2 · band 85–105%” (a welfare band that
    doesn't exist) → “setpoint 90 % · emergency 82 %”, the configured limits. “none dosing
    backup” (backup-O₂ tracking the plant doesn't do) → “all valves closed”. Tank detail
    “Target 12.0–13.0 °C” and “Band 6.7–7.6” → “Alarm limit …”, per the desktop copy rule that
    a number from the alarm register is called an alarm limit.
  - **Naming parity.** Tab 3 renamed **Navigation → Site Plan** with icon `git-merge` → `map`,
    and the screen's root title “Facility” → “Site Plan”, so the facility navigator has one name
    and one icon across both surfaces. The mobile tab IA is otherwise still its own, by design.
  Parity table above refreshed — several rows were stale (Block/OOS, Deactivated list, param
  editing and per-unit Notes/Log are all built). Verified: no console errors, all three flows
  render correctly.


## 2026-08-03 — re-test alongside the desktop sweep ✅
All 5 tabs + 21 pushed routes (`mPush`) swept: zero console errors, zero horizontal scroll, zero
unnamed controls, and every target ≥44px except two defects, both fixed:
- `.m-lrow-main[role="button"]` (Analytics pen rows) was 34px → `min-height:44px`, text centred.
- `SystemScreen` showed a blank header title when `system` was pushed with no `label` → falls back
  to "System" (the `!def` empty-state branch then reads correctly).

## 2026-08-26 — Empty & loading states unified with desktop ✅
The phone had **no loading states at all** and three different empty shapes. Both closed.
- **`mobile/states-mobile.jsx`** (loaded after shell.jsx, before screens-core.jsx) now owns
  `MEmpty` / `MInline` / `MSkeleton` / `MSpinner` / `MProgress` / `useMLoading`. Same contract as
  desktop `lib/states.jsx`: the same six reasons (empty · filtered · search · resolved · blocked ·
  error), the same tier rules, the same copy rules — at phone scale on mobile type roles.
  **Don't add a mobile-only empty or loading shape; extend this file.**
- `MEmpty` was a 2-prop helper in screens-core.jsx (`{label, ok}`). It moved here and gained
  reason/tone/body/action/size, **keeping the old signature working** so the 7 existing call sites
  did not break. Definition + export removed from screens-core.jsx.
- **Real bug fixed:** `.m-empty-ic` was hard-coded to `--success-bg`/`--success-text`, so
  "No matches", "No mobile view for X yet" and "No notes for this unit" all rendered in the same
  green as "No deactivated alarms". Tone is now derived from the reason and **only `resolved`
  is green** — the desktop rule, which exists precisely so an empty list can't lie about being
  good news.
- **Six** hand-rolled copies of `padding:28px 16px; text-align:center; color:slate-500; fontSize:14`
  (screens-detail maneuvers, trends-mobile signals + catalog picker + trend-group list,
  rationalization list, stats register) plus `.mratn-hist-empty` collapsed into `MInline`.
  The two in the trends catalog picker and trend-group list were missed on the first pass and
  caught in verification — **grep the literal idiom, don't work from a list**.
- Copy upgraded where a reason implies an action: alarm filter → filtered, global search → echoes
  the query, deactivated list → resolved, "no mobile view" → `smartphone` icon + where to go.
- **Loading:** period change on Alarm Statistics swaps the vitals + chart for skeletons
  ("Querying the alarm historian · 28 days…"); range change on Analytics swaps the compare chart
  for a chart skeleton. Both via `useMLoading`, one latency constant (`M_FAKE_LATENCY = 700`).
- CSS: the `.m-empty*` block in mobile.css replaced with size/tone variants + `.m-inline`,
  `.m-spin`, `.m-sk*`, `.m-prog*`.

Still open on mobile: no progress-bar surface yet (the phone has no long-running job — the trend
export is desktop-only), and `PullScroll`'s refresh spinner predates `MSpinner` (it uses a rotating
`refresh-cw` icon, which is fine but is a second spinner idiom).

## 2026-08-28 · parity re-check after the icon / copy / confirm sweep

Checked the whole surface again after the desktop conventions landed. Aligned:
- **Destructive confirms**: desktop `ConfirmDialog` now shows `trash-2` (delete/remove) or
  `alert-triangle` (stop / block / reset) on a red circle with a red primary. Mobile's
  `ConfirmSheet` already took `danger` and renders `m-btn-danger`.
- **Bare-verb primaries** (`Save`, `Create`, `Add`, `Apply`, `Download`) — mobile swept with the
  desktop: "Save note / Save round / Save group / Apply range / Create order / Export" are gone.
- **One word for producing a file**: `Download` + the `download` icon on both surfaces.
- **User manual** (lib/manuals.jsx, rev 2.1) — new sections for Preferences, Manual data entry,
  Commissioning & biofilter maturation; Reports rewritten for the pinned-tabs + Browse catalog;
  Trends gained pen statistics / per-pen scale / signal tree; Alarms gained the governance layer
  (shelving refusal, change history, annual review, two independent NS 9416 paths); Site Plan
  gained the fold; **Mobile view rewritten** to say what the phone actually does.
- **Mobile help** (`M_HELP`) — new **Field registration** section (data entry, mortality, welfare,
  maturation) and a Process-diagram entry. It stays a condensed field reference, not the manual.

Deliberate differences (leave them):
- `ConfirmSheet` carries no icon — a phone sheet is title + body + a red button; the icon is a
  desktop affordance. Don't add a 48px icon circle to a bottom sheet.
- The manual itself is desktop-only; the phone gets `M_HELP`, written for someone standing at a
  tank. Two audiences, two documents, same rules.

- **Theme is shared, not forked** (2026-08-28): the phone reads and writes `nj_theme_v1` exactly
  as the control room does, with the same head bootstrap and the same Light / Dark / Legacy values.
  Outdoor mode (`hcStore`) is a separate, mobile-only high-contrast layer for sunlight — it is not
  a theme and must not be conflated with one.

## 2026-12-15 · Parked — mobile is out of scope for now
Mobile is only kept roughly in step with desktop so it isn't left far behind; it isn't being
designed further at the moment. These open questions are parked until mobile is picked up again:
- **Mortality sheet:** Department and Tank start preselected; should they start empty like Batch?
- **Mortality list:** registrations made on the phone are not saved anywhere they can be looked up
  later (only the receipt and a toast). Edit/delete of registrations exists on desktop only.
- **Welfare sheet:** "Start scoring" stays disabled until every field is filled. Should it follow the
  mortality rule (always pressable, marks what is missing after the press)?
- **Face ID login:** should "Use Face ID" still show while the phone is offline (today it shows,
  then fails with the server message)? Should there be a way to switch Face ID off?
- **Top bar at 390 px:** the building and department pickers shrink to "B… › D…".
- **Loading:** the phone page still loads React from unpkg, so it can fail on a slow connection.
- **View without signing in (desktop, 2026-12-18):** signed out, the desktop opens read-only with the
  built-in Viewer role. The phone still shows its sign-in screen. Should the phone get the same view-only
  mode, or is a personal device always signed in?
- **Acknowledge all wording (2026-12-23):** mobile/screens-core.jsx still says "This accepts every standing
  unacknowledged alarm at once." The desktop copy was made direct in the text audit; bring the phone in
  line when mobile is picked up again.
