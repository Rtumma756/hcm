# HCM quality bar — the good aspects, kept

This file is the permanent record of what is good about HCM and must
never be lost to a new fix. Every item is covered by the regression
suite (`tests/hcm-verify.js`, checklist in
`tests/REGRESSION-CHECKLIST.md`), and no fix or update ships unless
the suite is green.
Last updated: Dec 4, 2026 — HCM 2.0 rebuild.

## Standing rules (never drop)

1. **Synthetic demo data only.** Northview Studio demo: 12 synthetic
   employees with clearly fake names and example emails. A banner on
   every screen says demo data only — no real employee information
   belongs in this demo. Nothing in the app invites entering real
   employee data.
2. **Free stack, $0.** Vercel Hobby hosting, browser storage
   (localStorage), no paid services, no API keys, no card, no billing.
   The HR Assistant is rule-based — it computes answers from company
   data, it never calls a model.
3. **3-step flow, always.** Add employee → Manage leave → Track time,
   each step with its own photo, a static demo strip on the landing
   page, and an in-app stepper. (User, Dec 1: this 3-step pattern is
   now the standing rule for ALL future builds.)
4. **Payroll is NOT rebuilt here.** Payroll lives in Accounting &
   Payroll. HCM shows a payroll summary card that links out to it and
   never runs pay; HCM only *prepares* payroll (approved hours +
   overtime + leave summary, exportable CSV). (User direction, Dec 4.)
5. **Mobile fits.** No horizontal overflow at 390px on any screen
   (suite check 10a).
6. **No page or console errors** through the whole flow (suite
   check 11a).

## The 3-step flow (never drop)

1. **Add employee works end to end.** The form creates a profile with
   an onboarding checklist (6 items, 0 of 6 done, each with a due date
   and an owner); the new hire appears in the directory and is
   findable by search (suite 2a–2h). Adding an employee also creates
   the checklist, notifies the manager, and logs it (suite 22a–22b).
2. **Onboarding checklist tracks progress.** Ticking an item updates
   the count and the progress bar at once (suite 2h). Checklist
   controls are at least 24px (suite 13i). A 0/6 profile shows a
   clear "start here" next action (suite 2f). Missing items surface
   in Reminders and in Tasks.
3. **Leave requests flow pending → approved/declined.** Submitting
   creates a pending request; approving removes it from pending,
   decrements the balance by exactly the working days taken, marks
   the day on the team calendar, adds a timeline entry, and notifies
   the employee (suite 3a–3e, 14a–14c).
4. **Balances are computed, never typed.** Vacation 15 / sick 10 /
   personal 3 days per year, minus approved working days (Mon–Fri)
   in the current year. A request over the balance is refused with a
   plain message (suite 3d; balance guard in `LeaveForm`).
5. **Team calendar shows who is off.** Approved leave days are
   shaded with the employee's initials, with a legend mapping
   initials to full names and weekday headers Mo Tu We Th Fr Sa Su
   (suite 3e, 13g).
6. **Time logging updates the week at once.** Logging hours raises
   the weekly total and the per-employee hours immediately
   (suite 4a–4b). The recent-entries list shows ALL entries for the
   week and they add up to the displayed total (suite 13h).
7. **Reminders catch what needs attention — and are actionable.**
   Probation endings, pending leave approvals, missing onboarding
   documents, expiring company documents, missing clock-outs
   (suite 5a–5b). Every reminder is a tappable row linking to its
   employee or leave request, shows a due date, and can be dismissed
   (suite 13j). Day counts are computed from real calendar dates —
   Dec 4 → Jan 3 is 30 days, not 29 (suite 13k).
8. **Directory search + department filter work.** Search matches
   name or role; filters narrow the list and All restores it
   (suite 7a–7b). The directory is a multi-column grid on desktop
   (suite 24g).
9. **Swipe moves between screens — mouse and touch, both ways.**
   Unified Pointer Events on all nine screens (Overview ↔ Employees
   ↔ Leave ↔ Time ↔ Tasks ↔ Documents ↔ Reports ↔ Assistant ↔
   Settings): mouse drags and real touch swipes both navigate; a
   drag starting on a form input does not; a drag selects no text;
   a real tap after a drag still works (positional click filter, not
   a time window) (suite 8a–8k). `touch-action: pan-y` on the page
   so touch drags reach the handler instead of being taken over for
   scrolling. The More sheet opens the five screens behind it
   (suite 8l).
10. **Reset demo restores the seed.** Two-tap confirm (no native
    dialog), back to 12 employees and 1 pending leave (suite 12a–12b).
    Reset is owner-only.

## HCM 2.0 — the assistant does the follow-up (never drop)

11. **Overview answers five questions with inline actions.** How many
    employees are active, who is absent or on leave today, which
    approvals are waiting (approve/decline inline), which documents
    are missing or expiring (send reminders inline), what requires
    attention today (suite 1m, 14a–14c).
12. **Role views.** Owner / Manager / Employee switch in the demo, no
    real auth. Employees cannot approve leave or edit profiles; the
    UI says so instead of failing silently (suite 15a–15d).
13. **Audit history.** Approvals, edits, status changes, reminders
    sent, role and industry switches are all logged with actor and
    date, visible in Company Settings (suite 16a–16c).
14. **Documents with expiry.** Company documents carry category,
    owner and expiry; statuses are OK / Expiring soon / Expired
    (suite 17a–17c). Expiring documents raise notifications and
    reminders automatically.
15. **In-app notifications.** A bell with an unread count; the panel
    lists every notification and links to its screen; mark-all-read
    clears the badge (suite 18a–18c). No real email or SMS.
16. **Automated onboarding.** Adding an employee creates the record,
    assigns the 6-item checklist with due dates and owners, and
    notifies the manager (suite 22a–22b). Overdue items, expiring
    documents and missing clock-outs raise notifications on load,
    deduplicated by id.
17. **Missing-document reminders fire automatically** and carry a
    send-reminders action that notifies each affected employee and
    logs it (suite 21a–21b, 16c).
18. **Attendance exceptions are detected.** A day over 8 hours flags
    overtime; an open clock-in from a past day flags a missing
    clock-out (suite 19a–19b). Clock in/out creates a real time
    entry (suite 19c–19f).
19. **Payroll preparation.** Approved hours + overtime + leave days
    for the week, per employee, with a CSV export whose totals match
    the numbers on screen (suite 20a–20c). Pay itself still runs in
    Accounting & Payroll.
20. **HR Assistant is rule-based and takes action.** It answers from
    live company data — leave balances, missing documents, weekly
    summaries, overtime, onboarding, probation — and its answers
    carry action buttons (send reminders, open the right screen)
    that do real work and log it (suite 21a–21b).
21. **Care-home mode (Stage 3).** Switchable in Company Settings:
    credentials with expiry on every profile, an expiring-credential
    flag, a credentials summary on Documents, and a coverage note on
    Overview when someone is off. Links out to Care Handover for
    shift handovers (suite 23a–23c).

## UI fixes folded in from the Dec 4 live review (never regress)

- **Desktop uses the width.** The shell is 1120px at ≥992px; step
  cards and the directory are multi-column grids (suite 24a–24b,
  24g). No more ~620px column wasting two-thirds of a desktop.
- **Bottom padding above the fixed nav on every screen** — the last
  card is never hidden behind it (suite 13m; body padding 110px on
  mobile).
- **Static demo strip.** No auto-scrolling marquee, no text clipped
  mid-word at the edges; three cards computed from live state
  (suite 4c–4e, 24c).
- **Leave text has proper spaces everywhere** — the preview is built
  from one template string so "1 working day · balance left: 13
  days" can never render as "1working day· balance left:15days"
  (suite 13f).
- **Employee detail has an Edit action** — name, role, department,
  email, phone, manager; saving logs an audit entry and a timeline
  entry (suite 13l, 16b).
- **The "Swipe left or right…" hint is mobile-only** — hidden at
  desktop widths (suite 24d). Desktop gets a top nav instead of the
  bottom nav (suite 24e).

## Demo data (never regress)

- 12 employees across Design, Engineering, Sales, People, Finance,
  with start dates relative to "today" so probation and calendar
  reminders always read correctly after a reset.
- Seed: 1 pending leave (Ava Bennett, vacation), 2 approved leaves,
  96 hours logged this week (3 staff × 4 days × 8h), one open
  clock-in from yesterday (missing clock-out exception), 5 company
  documents (1 expired, 2 expiring soon), 2 seed notifications.
- The demo strip on the landing page is computed from live state on
  every render (week total, Liam Carter's vacation balance, Ava
  Bennett's onboarding progress) — never hard-coded, so it can never
  disagree with the live totals (suite 4c–4e).

## Process rule (user, Dec 3 — applies to ALL products)

New fixes must never compromise the basics. Regression test cases run
after EACH fix or any update to hold the good aspects above. The suite
is the gate: no ship without green.

## What is NOT proven — do not claim it

- **A real manager's usability judgement** on a phone — his step.
- **A real finger swipe** — the suite proves mouse drags and real
  CDP touch swipes; a human finger on a phone is still his test.
- **The payroll link's destination** (Accounting & Payroll) is a
  separate product; the suite checks only that the link points there.
- **Real employee data handling** — this is a demo with synthetic
  data; real use needs a privacy review, access control, and proper
  storage before any real employee information is entered.

## Regression suite

Run after every fix or update, before any deploy:

```sh
npm run regression        # local build + Playwright suite + live smoke check
node tests/hcm-verify.js  # Playwright suite only (local build on port 3122)
BASE_URL=https://hcm-xxx.vercel.app node tests/hcm-verify.js  # live site
npm run smoke:live        # live site only: homepage 200, PWA assets 200
```

### Gate state, Dec 4 (HCM 2.0 rebuild, ~4:30 p.m.)

| Suite | Result |
|---|---|
| `tests/hcm-verify.js` (local) | **109/109** |
| `tests/hcm-verify.js` (live, headless Chromium 390px + 1280px via proxy relay) | **109/109** — full flow on the production site, incl. mouse + touch swipes, CSV download, care-home mode, desktop-width checks |
| `tests/smoke-live.mjs` (live) | **9/9** — https://hcm-rtumma756.vercel.app, deployment dpl_B7So3wuuuJsPB6M2Rq7djZqHyRHT |

2.0 rebuild (commit 8838a6f, deployment dpl_B7So3wuuuJsPB6M2Rq7djZqHyRHT): Overview five-question dashboard, 9 screens, role views, audit log, documents + expiry, notifications, automated onboarding, attendance exceptions, payroll-prep CSV, rule-based HR Assistant with actions, care-home mode, and all 10 Dec 4 UI fixes. Suite grew 51 → 109 checks. Two harness bugs found and fixed during the run (both in the test/deploy tooling, not the app): the deploy script hit Linux's 128KB single-argument limit once page.tsx passed ~92KB — files over 32KB now upload by sha (commit 28451c9); the live suite's desktop context was created without the proxy and its goto failed (same commit). The live site was left in the reset clean-seed state by the suite. The user's phone test is still owed.
