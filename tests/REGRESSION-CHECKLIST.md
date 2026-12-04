# HCM 2.0 regression checklist — item-by-item map

Suite: `tests/hcm-verify.js` (Playwright, self-boots `next start` on
port 3122; `BASE_URL=...` runs it against a live site). Live runs go
through the local CONNECT relay (`tests/proxy-relay.mjs`, spawned by
the suite on port 3129): Chromium cannot authenticate to the VM egress
proxy directly, and the relay must forward bytes exactly once or TLS
breaks. Credentials come from the env at runtime, never stored. Each
check maps to a QUALITY-BAR.md item. The gate is green only when every
check passes.

| Check | What it proves | Quality-bar item |
|---|---|---|
| 0a | Server answers | — (harness) |
| 1a–1b | Demo banner present, says synthetic | Standing rule 1 |
| 1c–1f | 3 step cards + all 3 photos serve 200 | Standing rule 3 |
| 1g | Static demo strip present | Standing rule 3, UI fix 3 |
| 1h | Stepper present | Standing rule 3 |
| 1i–1k | Dashboard counts: 12 employees, 1 leave to approve, 96h week | Demo data |
| 1l | Reminders render | Flow 7 |
| 1m | Overview answers the five questions | 2.0 item 11 |
| 1n | Top nav lists all nine screens | 2.0 nav |
| 1o | Notifications bell present | 2.0 item 15 |
| 18a–18c | Bell count ≥2, panel opens, mark all read clears badge | 2.0 item 15 |
| 15a–15b | Employee role sees no inline approve, is told to switch | 2.0 item 12 |
| 15c | Employee role sees no Edit button on a profile | 2.0 item 12 |
| 15d | Owner role restores the inline approve button | 2.0 item 12 |
| 14a–14c | Overview inline approve clears Ava's pending leave, dashboard 0 | 2.0 item 11, Flow 3 |
| 2a–2b | Add employee confirms, note mentions due dates and owners | Flow 1, 2.0 item 16 |
| 2c–2d | 13 employees now, search finds the new hire | Flow 1 |
| 2e–2f | Profile shows onboarding 0 of 6 + start-here action | Flow 2, UI fix 6 |
| 13i | Onboarding checkbox ≥24px | UI fix 6 |
| 2g | Checklist item shows a due date and owner | UI fix 6 |
| 2h | Toggling one item -> 1 of 6 done | Flow 2 |
| 13l | Edit renames the employee | UI fix 9 |
| 3a–3b | Leave request submits, pending list has 1 | Flow 3 |
| 13f | Leave preview reads with proper spaces | UI fix 4 |
| 3c–3d | Approving removes it from pending, balance −1 | Flow 3, 4 |
| 3e | Calendar marks the approved day (LC) | Flow 5 |
| 13g | Calendar legend maps initials to full names; Mo–Su headers | UI fix 4 |
| 4a–4b | Log 2 hours → week total rises by 2 | Flow 6 |
| 4c–4e | Demo strip tracks live state: week total, Liam's balance, Ava's onboarding (never hard-coded) | Flow 6, 3 |
| 13h | Recent entries show ALL entries and add up to the total | UI fix 5 |
| 5a–5b | Reminders mention probation + missing documents | Flow 7 |
| 13k | Probation count is calendar-correct (30 days, right date) | UI fix 8 |
| 13j | Dismissing a reminder removes it | UI fix 7 |
| 13m | Payroll card bottom sits above the fixed nav | UI fix 2 |
| 6a–6b | Payroll card links to Accounting & Payroll, says it never runs pay | Standing rule 4 |
| 7a–7b | Department filter narrows, All restores | Flow 8 |
| 8a–8b | Mouse drag left Overview → Employees, right back | Flow 9 |
| 8c | Mouse drag selects no text | Flow 9 |
| 8d–8e | Mouse drag right Time → Leave, left Leave → Time | Flow 9 |
| 8f–8g | Real touch swipe (CDP) right Time → Leave, left Leave → Time | Flow 9 |
| 8h | A real tap still works after drags (positional click filter) | Flow 9 |
| 8i | A drag starting on a form input does not navigate | Flow 9 |
| 8j–8k | Swipe left Time → Tasks → Documents (all nine screens) | Flow 9 |
| 8l | More sheet opens Reports | 2.0 nav |
| 9a–9e | PWA assets 200 (manifest, icons, sw.js, version.json) | Standing rule 5/6 |
| 10a | No horizontal overflow at 390px | Standing rule 5 |
| 17a–17b | WSIB expiring soon, standards poster expired | 2.0 item 14 |
| 17c | Adding a document lists it as Valid | 2.0 item 14 |
| 19a | Seed has a missing clock-out exception | 2.0 item 18 |
| 19b | A 10h day flags an overtime exception | 2.0 item 18 |
| 19c–19f | Clock in/out flow creates a real time entry | 2.0 item 18 |
| 20a–20c | Payroll CSV header, employees, week total matches screen | 2.0 item 19 |
| 21a–21b | Assistant lists missing-doc people; Send reminders confirms | 2.0 item 20 |
| 22a–22b | Adding an employee notifies the manager; checklist has due dates/owners | 2.0 item 16 |
| 23a–23b | Care-home mode shows credentials; Ava's expired First Aid flagged | 2.0 item 21 |
| 23c | Switching back to General hides credentials | 2.0 item 21 |
| 16a–16c | Audit records approvals, the profile edit, the reminders send | 2.0 item 13 |
| 24a–24b | Desktop shell >1000px, step cards 3 columns | UI fix 1 |
| 24c | Demo strip never clips on desktop | UI fix 3 |
| 24d | Swipe hint hidden on desktop | UI fix 10 |
| 24e | Top nav visible, bottom nav hidden on desktop | UI fix 1 |
| 24f | No horizontal overflow at 1280px | UI fix 1 |
| 24g | Directory multi-column on desktop | UI fix 1 |
| 12a–12b | Reset demo restores 12 employees + the pending approval | Flow 10 |
| 11a | No page or console errors | Standing rule 6 |

## Known suite notes

- Dates are computed from "today" (next weekday for the leave test),
  never hardcoded, so the suite reads correctly any day it runs.
- The leave-balance check reads the balance before and after approval
  instead of assuming the seed's working-day count (it varies by
  weekday).
- The probation check computes today + 30 days at run time; the seed
  puts Zoe Fraser's probation end exactly 30 days out.
- The CSV check reads the week total off the Reports screen and
  compares it to the downloaded file, never a hardcoded number.
- Section order matters: the role check (15) runs before the inline
  approve (14) while a leave is still pending; the reset (12) runs
  last so every mutation is verified against the restored seed.
