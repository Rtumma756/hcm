/**
 * HCM — live smoke check (no Playwright, no build needed).
 *
 * Run:  node tests/smoke-live.mjs
 *       BASE_URL=https://hcm-xxx.vercel.app node tests/smoke-live.mjs
 *
 * Checks the deployed site answers and serves its PWA assets. This is a
 * smoke check only: it proves the site is up, not that the flows work.
 * The flows are covered by the Playwright suite in tests/run-regression.sh
 * (run after every fix, before any deploy).
 *
 * Exit code 0 = all checks pass, 1 = any failure.
 */
const BASE = (process.env.BASE_URL || "https://hcm-rtumma756.vercel.app").replace(/\/$/, "");

const checks = [
  { name: "homepage 200", path: "/", want: 200, contains: "HCM" },
  { name: "manifest 200", path: "/manifest.webmanifest", want: 200 },
  { name: "icon-192 200", path: "/icon-192.png", want: 200 },
  { name: "icon-512 200", path: "/icon-512.png", want: 200 },
  { name: "service worker 200", path: "/sw.js", want: 200 },
  { name: "version.json 200", path: "/version.json", want: 200 },
  { name: "step 1 photo 200", path: "/steps/step1.jpg", want: 200 },
  { name: "step 2 photo 200", path: "/steps/step2.jpg", want: 200 },
  { name: "step 3 photo 200", path: "/steps/step3.jpg", want: 200 },
];

let passed = 0;
let failed = 0;

for (const c of checks) {
  const url = BASE + c.path;
  try {
    const res = await fetch(url, { redirect: "follow" });
    const body = c.contains ? await res.text() : "";
    const ok = res.status === c.want && (!c.contains || body.includes(c.contains));
    if (ok) {
      passed++;
      console.log(`  PASS ${c.name} (${res.status})`);
    } else {
      failed++;
      console.log(`  FAIL ${c.name} (got ${res.status}, want ${c.want})`);
    }
  } catch (err) {
    failed++;
    console.log(`  FAIL ${c.name} (fetch error: ${err.message})`);
  }
}

console.log(`\nsmoke-live: ${passed} passed, ${failed} failed (${BASE})`);
process.exit(failed ? 1 : 0);
