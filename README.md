# HCM — People, leave & time for small teams (Demo)

Human capital management for small businesses: employee directory,
onboarding, leave and time tracking.

**$0 build — no paid services, no API keys, no card.** The stack:

- **Hosting:** Vercel Hobby (free)
- **Backend + database:** client-side data layer in `localStorage`
  (Next.js 16 + React 19 + TypeScript + Bootstrap 5.3.8)
- **Auth:** none — demo, no sign-in

## Synthetic data only

Northview Studio demo: 12 synthetic employees with clearly fake
names and example emails. A banner on every screen says demo data
only. Nothing in the app invites entering real employee data.

## The 3 steps

1. **Add employee** — profile (role, department, contact, start
   date) with a 6-item onboarding checklist and a per-employee
   timeline.
2. **Manage leave** — request leave (vacation / sick / personal),
   approve or decline, balances computed from approved working days,
   team calendar showing who is off.
3. **Track time** — daily hours log, weekly summary (total hours,
   days logged, per-employee hours).

Plus: reminders (probation endings, pending approvals, missing
documents), directory search + department filter, swipe navigation,
and a payroll summary card that links to Accounting & Payroll —
payroll is never rebuilt here.

## Excluded (by design — not built)

Payroll runs (lives in Accounting & Payroll), benefits
administration, performance reviews, recruiting/ATS, multi-company
support, real authentication / access control.

## Run locally

```sh
npm install
npm run build
npm start
```

## Verify

```sh
npm run regression        # build + Playwright suite + live smoke check
node tests/hcm-verify.js  # Playwright suite only
```
