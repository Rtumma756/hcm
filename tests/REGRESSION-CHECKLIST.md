# HCM regression checklist — item-by-item map

Suite: `tests/hcm-verify.js` (51 checks, Playwright, self-boots
`next start` on port 3122; `BASE_URL=...` runs it against a live site).
Live runs go through the local CONNECT relay (`tests/proxy-relay.mjs`,
spawned by the suite on port 3129): Chromium cannot authenticate to the
VM egress proxy directly, and the relay must forward bytes exactly once
or TLS breaks. Credentials come from the env at runtime, never stored.
Each check maps to a QUALITY-BAR.md item. The gate is green only when
every check passes.

| Check | What it proves | Quality-bar item |
|---|---|---|
| 0a | Server answers | — (harness) |
| 1a–1b | Demo banner present, says synthetic employees | Standing rule 1 |
| 1c–1f | 3 step cards + all 3 photos serve 200 | Standing rule 3 |
| 1g | Looping demo strip present | Standing rule 3 |
| 1h | Stepper present | Standing rule 3 |
| 1i–1k | Dashboard counts: 12 employees, 1 leave to approve, 96h week | Demo data |
| 1l | Reminders render | Flow 7 |
| 2a–2e | Add employee → directory → profile → onboarding 0→1 of 6 | Flow 1, 2 |
| 3a–3e | Leave request → pending → approve → balance −1, calendar marked | Flow 3, 4, 5 |
| 4a–4b | Log 2 hours → week total rises by 2 | Flow 6 |
| 4c–4e | Demo strip tracks live state: week total, Liam's vacation balance, Ava's onboarding (never hard-coded) | Flow 6, 3 |
| 5a–5b | Reminders mention probation + missing documents | Flow 7 |
| 6a–6b | Payroll card links to Accounting & Payroll, says it never runs pay | Standing rule 4 |
| 7a–7b | Department filter narrows, All restores | Flow 8 |
| 8a–8b | Mouse drag left Home → Directory, right back to Home | Flow 9 |
| 8c | Mouse drag selects no text | Flow 9 |
| 8d–8e | Mouse drag right Time → Leave, left Leave → Time | Flow 9 |
| 8f–8g | Real touch swipe (CDP) right Time → Leave, left Leave → Time | Flow 9 |
| 8h | A real tap still works after drags (positional click filter) | Flow 9 |
| 8i | A drag starting on a form input does not navigate | Flow 9 |
| 9a–9e | PWA assets 200 (manifest, icons, sw.js, version.json) | Standing rule 5/6 |
| 10a | No horizontal overflow at 390px | Standing rule 5 |
| 11a | No page or console errors | Standing rule 6 |
| 12a | Reset demo restores the 12-person seed | Flow 10 |

## Known suite notes

- Dates are computed from "today" (next weekday for the leave test),
  never hardcoded, so the suite reads correctly any day it runs.
- The leave-balance check reads the balance before and after approval
  instead of assuming the seed's working-day count (it varies by
  weekday).
