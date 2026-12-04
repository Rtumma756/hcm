# HCM quality bar — the good aspects, kept

This file is the permanent record of what is good about HCM and must
never be lost to a new fix. Every item is covered by the regression
suite (`tests/hcm-verify.js`, checklist in
`tests/REGRESSION-CHECKLIST.md`), and no fix or update ships unless
the suite is green.
Last updated: Dec 4, 2026.

## Standing rules (never drop)

1. **Synthetic demo data only.** Northview Studio demo: 12 synthetic
   employees with clearly fake names and example emails. A banner on
   every screen says demo data only — no real employee information
   belongs in this demo. Nothing in the app invites entering real
   employee data.
2. **Free stack, $0.** Vercel Hobby hosting, browser storage
   (localStorage), no paid services, no API keys, no card, no billing.
3. **3-step flow, always.** Add employee → Manage leave → Track time,
   each step with its own photo, a looping demo strip on the landing
   page, and an in-app stepper. (User, Dec 1: this 3-step pattern is
   now the standing rule for ALL future builds.)
4. **Payroll is NOT rebuilt here.** Payroll lives in Accounting &
   Payroll. HCM shows a payroll summary card that links out to it and
   never runs pay. (User direction, Dec 4.)
5. **Mobile fits.** No horizontal overflow at 390px on any screen
   (suite check 10a).
6. **No page or console errors** through the whole flow (suite
   check 11a).

## The 3-step flow (never drop)

1. **Add employee works end to end.** The form creates a profile with
   an onboarding checklist (6 items, 0 of 6 done); the new hire
   appears in the directory and is findable by search (suite 2a–2e).
2. **Onboarding checklist tracks progress.** Ticking an item updates
   the count and the progress bar at once (suite 2e). Missing items
   surface in Reminders.
3. **Leave requests flow pending → approved/declined.** Submitting
   creates a pending request; approving removes it from pending,
   decrements the balance by exactly the working days taken, marks
   the day on the team calendar, and adds a timeline entry
   (suite 3a–3e).
4. **Balances are computed, never typed.** Vacation 15 / sick 10 /
   personal 3 days per year, minus approved working days (Mon–Fri)
   in the current year. A request over the balance is refused with a
   plain message (suite 3d; balance guard in `LeaveForm`).
5. **Team calendar shows who is off.** Approved leave days are
   shaded with the employee's initials (suite 3e).
6. **Time logging updates the week at once.** Logging hours raises
   the weekly total and the per-employee hours immediately
   (suite 4a–4b).
7. **Reminders catch what needs attention.** Probation endings (45
   days out), pending leave approvals, and missing onboarding
   documents (suite 5a–5b).
8. **Directory search + department filter work.** Search matches
   name or role; filters narrow the list and All restores it
   (suite 7a–7b).
9. **Swipe moves between screens — mouse and touch, both ways.**
   Unified Pointer Events on all four screens (Home ↔ Directory ↔
   Leave ↔ Time): mouse drags and real touch swipes both navigate;
   a drag starting on a form input does not; a drag selects no text;
   a real tap after a drag still works (positional click filter, not
   a time window) (suite 8a–8i). `touch-action: pan-y` on the page
   so touch drags reach the handler instead of being taken over for
   scrolling.
10. **Reset demo restores the seed.** Two-tap confirm (no native
    dialog), back to 12 employees (suite 12a).

## Demo data (never regress)

- 12 employees across Design, Engineering, Sales, People, Finance,
  with start dates relative to "today" so probation and calendar
  reminders always read correctly after a reset.
- Seed: 1 pending leave, 2 approved leaves, 96 hours logged this
  week (3 staff × 4 days × 8h).
- The demo strip on the landing page loops the three sample flows and
  is computed from live state on every render (week total, Liam
  Carter's vacation balance, Ava Bennett's onboarding progress) —
  never hard-coded, so it can never disagree with the live totals
  (suite 4c–4e).

## Process rule (user, Dec 3 — applies to ALL products)

New fixes must never compromise the basics. Regression test cases run
after EACH fix or any update to hold the good aspects above. The suite
is the gate: no ship without green.

## What is NOT proven — do not claim it

- **A real manager's usability judgement** on a phone — his step.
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

### Gate state, Dec 4 (swipe + demo-strip fix round, ~2:20 p.m.)

| Suite | Result |
|---|---|
| `tests/hcm-verify.js` (local) | **51/51** |
| `tests/smoke-live.mjs` (live) | **9/9** — https://hcm-rtumma756.vercel.app, deployment dpl_ANkDA6NAj6nsVufv3yESBFNLskSN |

|  (live, headless Chromium 390px via proxy relay) | **51/51** — full flow on the production site, incl. mouse + touch swipes both ways and the live demo strip |

Fix round (commit 276149e, deployment dpl_ANkDA6NAj6nsVufv3yESBFNLskSN): unified Pointer Events swipe (`touch-action: pan-y`, pointercancel handling, positional drag-end click filter, form-control exclusion) and a demo strip computed from live state. Suite grew 40 → 51 checks. Live re-check by the parent agent + the user's phone test still owed.
