#!/usr/bin/env bash
# HCM — regression gate.
#
# Run after EVERY fix or update, before any deploy:
#   npm run regression
#   (or: bash tests/run-regression.sh)
#
# 1. Builds the production bundle (the suite runs against `next start`).
# 2. Runs the Playwright suite tests/hcm-verify.js (boots its own
#    `next start` on port 3122).
# 3. Runs the live smoke check against the deployed site.
#
# Exit code 0 = gate green (ship). Anything else = STOP, fix, re-run.
set -u
cd "$(dirname "$0")/.." || exit 1

overall=0

echo "== regression gate: build =="
npm run build || { echo "GATE RED: build failed"; exit 1; }

echo ""
echo "== regression gate: tests/hcm-verify.js =="
node tests/hcm-verify.js || overall=1

echo ""
echo "== regression gate: live smoke check =="
node tests/smoke-live.mjs || overall=1

echo ""
if [ "$overall" -eq 0 ]; then
  echo "GATE GREEN: regression suite passed — safe to ship."
else
  echo "GATE RED: one or more suites failed — do not ship. Fix and re-run."
fi
exit "$overall"
