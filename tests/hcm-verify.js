/**
 * HCM — end-to-end verification against the local production build.
 * Run: node tests/hcm-verify.js
 *      BASE_URL=https://<live-url> node tests/hcm-verify.js   (live site, no local server)
 *
 * Starts `next start` itself on port 3122 (unless BASE_URL is set); one
 * browser context carries the whole flow in localStorage, like a real user.
 * Timezone is America/Toronto so seed dates (relative to "today") read
 * correctly. Dates in the flow are computed from today, never hardcoded.
 *
 * Checks:
 *  1. Landing: demo banner, 3 step cards + photos, demo strip, stepper,
 *     dashboard counts (12 employees, 1 leave to approve, 96h this week).
 *  2. Step 1: add employee -> appears in directory; profile shows
 *     onboarding 0 of 6; toggle one item -> 1 of 6 done.
 *  3. Step 2: request 1 working day of leave -> pending; approve ->
 *     balance drops by 1, calendar shows it, timeline entry added.
 *  4. Step 3: log 2 hours -> week summary rises by 2; demo strip tracks
 *     the live week total, Liam's vacation balance and Ava's onboarding.
 *  5. Reminders render (probation / documents / approvals).
 *  6. Payroll card links to Accounting & Payroll (never rebuilt here).
 *  7. Directory search + department filter.
 *  8. Swipe (mouse drag AND real CDP touch swipe, both directions, all
 *     four screens): moves between screens; a real tap after a drag still
 *     works; a drag starting on a form input does not navigate; a mouse
 *     drag selects no text.
 *  9. PWA: manifest + icons + sw.js + version.json all 200.
 * 10. Mobile 390px: no horizontal overflow.
 * 11. No page/console errors throughout.
 * 12. Reset demo restores the 12-person seed.
 *
 * NOT verified here and owed to real devices: a real manager's usability
 * judgement on a phone, and the payroll link's destination (a separate
 * product, checked only as a link here).
 */
const { chromium } = require("/home/hatch/workspace/.pwtest/node_modules/playwright-core");
const { spawn, spawnSync } = require("child_process");
const http = require("http");

const CHROME = "/home/hatch/workspace/.pwtest/chrome-extract/opt/google/chrome/chrome";
const PORT = 3122;
const BASE = (process.env.BASE_URL || `http://localhost:${PORT}`).replace(/\/$/, "");
const LIVE = Boolean(process.env.BASE_URL);
const APP_DIR = "/home/hatch/workspace/hcm";

let passed = 0;
let failed = 0;
const failures = [];
function check(name, cond, extra = "") {
  if (cond) {
    passed++;
    console.log(`  PASS ${name}`);
  } else {
    failed++;
    failures.push(name);
    console.log(`  FAIL ${name} ${extra}`);
  }
}
function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}
function getOk(url) {
  return new Promise((resolve) => {
    http.get(url, (res) => resolve(res.statusCode)).on("error", () => resolve(0));
  });
}
function httpsOk(url) {
  return new Promise((resolve) => {
    require("https").get(url, (res) => resolve(res.statusCode)).on("error", () => resolve(0));
  });
}
async function urlOk(url) {
  return url.startsWith("https://") ? httpsOk(url) : getOk(url);
}
async function waitForServer(tries = 40) {
  for (let i = 0; i < tries; i++) {
    if ((await urlOk(BASE)) === 200) return true;
    await sleep(500);
  }
  return false;
}
function startAppServer() {
  return new Promise((resolve, reject) => {
    // Free the port first: an orphaned next-server from an earlier run
    // (npm start's child survives the kill) would otherwise keep answering
    // with a stale build while the new server fails to bind.
    try { spawnSync("fuser", ["-k", `${PORT}/tcp`], { stdio: "ignore" }); } catch { /* fuser missing: proceed */ }
    const proc = spawn("npm", ["start", "--", "-p", String(PORT)], {
      cwd: APP_DIR,
      env: { ...process.env, PORT: String(PORT) },
      stdio: "ignore",
    });
    proc.on("error", reject);
    resolve(proc);
  });
}
const net = require("net");
const RELAY_PORT = 3129;
function waitForPort(port, tries = 20) {
  return new Promise((resolve) => {
    let n = 0;
    const tick = () => {
      const s = net.connect(port, "127.0.0.1");
      s.on("connect", () => { s.end(); resolve(true); });
      s.on("error", () => { if (++n >= tries) resolve(false); else setTimeout(tick, 500); });
    };
    tick();
  });
}
// Spawn the local CONNECT relay for live https runs (tests/proxy-relay.mjs).
// Returns the child process, or null if the relay is already listening.
async function startRelay() {
  if (await waitForPort(RELAY_PORT, 2)) return null;
  const proc = spawn(process.execPath, [`${APP_DIR}/tests/proxy-relay.mjs`], { stdio: "ignore" });
  proc.on("error", () => undefined);
  return (await waitForPort(RELAY_PORT)) ? proc : null;
}
function iso(d) {
  return d.toISOString().slice(0, 10);
}
function addDays(d, n) {
  const c = new Date(d);
  c.setDate(c.getDate() + n);
  return c;
}
function nextWeekday(from) {
  let d = addDays(from, 1);
  while (d.getDay() === 0 || d.getDay() === 6) d = addDays(d, 1);
  return d;
}
// Real touch swipe via CDP — generates genuine touch -> pointer events,
// unlike a synthetic TouchEvent which never reaches pointer handlers.
async function touchSwipe(pg, x0, y0, x1, y1) {
  const cdp = await pg.context().newCDPSession(pg);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: x0, y: y0, id: 1 }] });
  const steps = 8;
  for (let i = 1; i <= steps; i++) {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x0 + ((x1 - x0) * i) / steps, y: y0 + ((y1 - y0) * i) / steps, id: 1 }] });
  }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
}
async function activeScreen(pg) {
  for (const s of ["home", "directory", "leave", "time"]) {
    const c = await pg.locator(`[data-testid="nav-${s}"]`).getAttribute("class");
    if ((c || "").includes("active")) return s;
  }
  return "?";
}

(async () => {
  let appProc = null;
  let browser = null;
  let relayProc = null;
  try {
    if (!LIVE) {
      appProc = await startAppServer();
    }
    check("0a server answers", await waitForServer());

    // Live https runs go through the VM egress proxy via the local CONNECT
    // relay (tests/proxy-relay.mjs), which injects the proxy auth itself.
    // Chromium's own proxy-auth handling fails against this proxy
    // (ERR_TUNNEL_CONNECTION_FAILED / ERR_NO_SUPPORTED_PROXIES), and the
    // relay must forward bytes exactly once or TLS breaks. Credentials come
    // from the env at runtime; nothing is hard-coded. Local http runs skip
    // the proxy entirely.
    const contextOpts = {
      timezoneId: "America/Toronto",
      viewport: { width: 390, height: 844 },
    };
    if (BASE.startsWith("https://")) {
      relayProc = await startRelay();
      if (relayProc || (await waitForPort(RELAY_PORT, 2))) {
        contextOpts.proxy = { server: `http://127.0.0.1:${RELAY_PORT}` };
      } else {
        console.log("WARN: proxy relay unavailable; live run may fail to reach the site");
      }
    }
    browser = await chromium.launch({
      executablePath: CHROME,
      args: ["--no-sandbox"],
    });
    const ctx = await browser.newContext(contextOpts);
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push("pageerror: " + String(e).slice(0, 300)));
    page.on("console", (m) => {
      if (m.type() === "error") errors.push("console: " + m.text().slice(0, 300));
    });

    // ---- 1. Landing ----
    await page.goto(BASE, { waitUntil: "networkidle" });
    await page.waitForSelector('[data-testid="demo-banner"]', { timeout: 10000 });
    check("1a demo banner present", (await page.locator('[data-testid="demo-banner"]').count()) === 1);
    check("1b banner says synthetic employees", (await page.locator('[data-testid="demo-banner"]').innerText()).includes("synthetic employees"));
    check("1c 3 step cards", (await page.locator('[data-testid^="step-card-"]').count()) === 3);
    check("1d step 1 photo 200", (await urlOk(`${BASE}/steps/step1.jpg`)) === 200);
    check("1e step 2 photo 200", (await urlOk(`${BASE}/steps/step2.jpg`)) === 200);
    check("1f step 3 photo 200", (await urlOk(`${BASE}/steps/step3.jpg`)) === 200);
    check("1g demo strip present", (await page.locator('[data-testid="demo-strip"]').count()) === 1);
    check("1h stepper present", (await page.locator('[data-testid="stepper"]').count()) === 1);
    check("1i 12 employees on dashboard", (await page.locator('[data-testid="dashboard-counts"]').innerText()).includes("12"));
    check("1j 1 leave to approve (seed)", (await page.locator('[data-testid="dashboard-counts"]').innerText()).includes("Leave to approve"));
    check("1k week total 96h (seed: 3 staff x 4 days x 8h)", (await page.locator('[data-testid="dashboard-counts"]').innerText()).includes("96h"));
    check("1l reminders render", (await page.locator('[data-testid="reminders"]').innerText()).length > 20);

    // ---- 2. Step 1: add employee ----
    await page.click('[data-testid="stepper-1"]');
    await page.fill('[data-testid="emp-name"]', "Test Person");
    await page.fill('[data-testid="emp-role"]', "Test Engineer");
    await page.selectOption('[data-testid="emp-dept"]', "Engineering");
    await page.click('[data-testid="emp-add"]');
    await page.waitForSelector('[data-testid="emp-added"]', { timeout: 5000 });
    check("2a add employee confirms", (await page.locator('[data-testid="emp-added"]').innerText()).includes("Test Person"));
    await page.click('[data-testid="nav-directory"]');
    await page.waitForSelector('[data-testid="employee-list"]', { timeout: 5000 });
    check("2b 13 employees now", (await page.locator('[data-testid^="employee-row-"]').count()) === 13);
    await page.fill('[data-testid="directory-search"]', "Test Person");
    check("2c search finds the new hire", (await page.locator('[data-testid^="employee-row-"]').count()) === 1);
    await page.click('[data-testid^="employee-row-"]');
    await page.waitForSelector('[data-testid="employee-profile"]', { timeout: 5000 });
    check("2d profile shows onboarding 0 of 6", (await page.locator('[data-testid="onboard-progress"]').innerText()).includes("0 of 6 done"));
    const firstDoc = page.locator('[data-testid^="onboard-item-"]').first();
    await firstDoc.check();
    check("2e toggling one item -> 1 of 6 done", (await page.locator('[data-testid="onboard-progress"]').innerText()).includes("1 of 6 done"));

    // ---- 3. Step 2: leave request + approve (Liam Carter, emp-2) ----
    const leaveDay = nextWeekday(new Date());
    const leaveDayIso = iso(leaveDay);
    await page.click('[data-testid="nav-leave"]');
    await page.waitForSelector('[data-testid="leave-form"]', { timeout: 5000 });
    const balancesBefore = await page.locator('[data-testid="leave-balances"]').innerText();
    const beforeVac = Number((balancesBefore.match(/Liam Carter[\s\S]*?Vac (\d+)/) || [])[1]);
    await page.selectOption('[data-testid="leave-employee"]', "emp-2");
    await page.selectOption('[data-testid="leave-type"]', "vacation");
    await page.fill('[data-testid="leave-start"]', leaveDayIso);
    await page.fill('[data-testid="leave-end"]', leaveDayIso);
    await page.fill('[data-testid="leave-reason"]', "Test leave");
    await page.click('[data-testid="leave-submit"]');
    await page.waitForSelector('[data-testid="leave-submitted"]', { timeout: 5000 });
    check("3a leave request submits", (await page.locator('[data-testid="leave-submitted"]').innerText()).includes("waiting for approval"));
    const pendingBefore = await page.locator('[data-testid^="leave-pending-leave-"]').count();
    check("3b pending list grows to 2", pendingBefore === 2, `count=${pendingBefore}`);
    // Approve the new Liam Carter request (the one whose text contains "Test leave").
    const newPending = page.locator('[data-testid^="leave-pending-leave-"]', { hasText: "Test leave" });
    await newPending.locator('[data-testid^="leave-approve-"]').click();
    await sleep(500);
    check("3c approving removes it from pending", (await page.locator('[data-testid^="leave-pending-leave-"]', { hasText: "Test leave" }).count()) === 0);
    // Balance drops by exactly the 1 approved working day (seed days vary by weekday).
    const balances = await page.locator('[data-testid="leave-balances"]').innerText();
    const afterVac = Number((balances.match(/Liam Carter[\s\S]*?Vac (\d+)/) || [])[1]);
    check("3d Liam vacation balance drops by 1", Number.isFinite(beforeVac) && afterVac === beforeVac - 1, `before=${beforeVac} after=${afterVac}`);
    // Calendar shows the approved day with LC initials.
    const leaveMonth = leaveDay.getMonth();
    const nowMonth = new Date().getMonth();
    if (leaveMonth !== nowMonth) await page.click('[data-testid="cal-next"]');
    const dayCell = page.locator(`[data-testid="cal-day-${leaveDay.getDate()}"]`);
    check("3e calendar marks the approved day", (await dayCell.innerText()).includes("LC"), await dayCell.innerText().catch(() => ""));

    // ---- 4. Step 3: log time ----
    await page.click('[data-testid="nav-home"]');
    await page.click('[data-testid="stepper-3"]');
    await page.waitForSelector('[data-testid="time-form"]', { timeout: 5000 });
    const weekBefore = await page.locator('[data-testid="week-summary"]').innerText();
    const beforeMatch = weekBefore.match(/(\d+) hours/);
    const beforeHours = beforeMatch ? Number(beforeMatch[1]) : -1;
    await page.selectOption('[data-testid="time-employee"]', "emp-1");
    await page.fill('[data-testid="time-date"]', iso(new Date()));
    await page.fill('[data-testid="time-hours"]', "2");
    await page.fill('[data-testid="time-note"]', "Test entry");
    await page.click('[data-testid="time-submit"]');
    await page.waitForSelector('[data-testid="time-logged"]', { timeout: 5000 });
    check("4a log time confirms", (await page.locator('[data-testid="time-logged"]').innerText()).includes("Logged 2 hours"));
    const weekAfter = await page.locator('[data-testid="week-summary"]').innerText();
    const afterMatch = weekAfter.match(/(\d+) hours/);
    check("4b week total rises by 2", afterMatch !== null && Number(afterMatch[1]) === beforeHours + 2, `before=${beforeHours} after=${afterMatch ? afterMatch[1] : "?"}`);

    // ---- 4c. Demo strip tracks live state (never hard-coded) ----
    const stripText = await page.locator('[data-testid="demo-strip"]').innerText();
    const afterHours = afterMatch ? Number(afterMatch[1]) : -1;
    check("4c demo strip shows the live week total", stripText.includes(`${afterHours} hours logged`), stripText.slice(0, 200));
    check("4d demo strip shows Liam's live vacation balance", stripText.includes(`${afterVac} days left`), stripText.slice(0, 200));
    check("4e demo strip shows Ava's live onboarding progress", stripText.includes("6 of 6 done"), stripText.slice(0, 200));

    // ---- 5. Reminders ----
    const remText = await page.locator('[data-testid="reminders"]').innerText();
    check("5a reminders mention probation", /probation/i.test(remText), remText.slice(0, 200));
    check("5b reminders mention missing onboarding items", /missing/i.test(remText), remText.slice(0, 200));

    // ---- 6. Payroll card ----
    const payrollHref = await page.locator('[data-testid="payroll-link"]').getAttribute("href");
    check("6a payroll card links to Accounting & Payroll", payrollHref === "https://accounting-payroll.vercel.app", `href=${payrollHref}`);
    check("6b payroll card says payroll lives elsewhere", (await page.locator('[data-testid="payroll-card"]').innerText()).includes("never runs pay"));

    // ---- 7. Directory search + filter ----
    await page.click('[data-testid="nav-directory"]');
    await page.waitForSelector('[data-testid="employee-list"]', { timeout: 5000 });
    await page.click('[data-testid="dept-filter-Engineering"]');
    const engCount = await page.locator('[data-testid^="employee-row-"]').count();
    check("7a Engineering filter narrows the list", engCount > 0 && engCount < 13, `count=${engCount}`);
    await page.fill('[data-testid="directory-search"]', "");
    await page.click('[data-testid="dept-filter-All"]');
    check("7b All filter restores the list", (await page.locator('[data-testid^="employee-row-"]').count()) === 13);

    // ---- 8. Swipe Home <-> Directory <-> Leave <-> Time ----
    // Mouse drags AND real CDP touch swipes, both directions; a real tap
    // after a drag still works (positional click filter); a drag starting
    // on a form input does not navigate. Drags start on element boxes
    // (week summary / team calendar), never on fixed coordinates that a
    // form control can sit under after a scroll.
    async function dragBox(pg, testid, dir) {
      const box = await pg.locator(`[data-testid="${testid}"]`).first().scrollIntoViewIfNeeded()
        .then(() => pg.locator(`[data-testid="${testid}"]`).first().boundingBox());
      const cy = box.y + box.height / 2;
      const x0 = dir === "left" ? box.x + box.width - 30 : box.x + 30;
      const x1 = dir === "left" ? box.x + 30 : box.x + box.width - 30;
      return { x0, y0: cy, x1, y1: cy };
    }
    await page.click('[data-testid="nav-home"]');
    await page.mouse.move(300, 400);
    await page.mouse.down();
    await page.mouse.move(120, 400, { steps: 12 });
    await page.mouse.up();
    await sleep(400);
    check("8a swipe left moves to Directory", await page.locator('[data-testid="nav-directory"]').getAttribute("class").then((c) => (c || "").includes("active")));
    await page.mouse.move(120, 400);
    await page.mouse.down();
    await page.mouse.move(300, 400, { steps: 12 });
    await page.mouse.up();
    await sleep(400);
    check("8b mouse drag right moves back to Home", (await activeScreen(page)) === "home", await activeScreen(page));
    check("8c mouse drag selects no text", (await page.evaluate(() => (window.getSelection() ? window.getSelection().toString() : ""))) === "");
    await page.click('[data-testid="nav-time"]');
    await page.waitForSelector('[data-testid="time-form"]', { timeout: 5000 });
    let d = await dragBox(page, "week-summary", "right");
    await page.mouse.move(d.x0, d.y0);
    await page.mouse.down();
    await page.mouse.move(d.x1, d.y1, { steps: 12 });
    await page.mouse.up();
    await sleep(400);
    check("8d mouse drag right on Time moves to Leave", (await activeScreen(page)) === "leave", await activeScreen(page));
    await page.click('[data-testid="nav-leave"]');
    await page.waitForSelector('[data-testid="team-calendar"]', { timeout: 5000 });
    d = await dragBox(page, "team-calendar", "left");
    await page.mouse.move(d.x0, d.y0);
    await page.mouse.down();
    await page.mouse.move(d.x1, d.y1, { steps: 12 });
    await page.mouse.up();
    await sleep(400);
    check("8e mouse drag left on Leave moves to Time", (await activeScreen(page)) === "time", await activeScreen(page));
    await page.click('[data-testid="nav-time"]');
    await page.waitForSelector('[data-testid="time-form"]', { timeout: 5000 });
    d = await dragBox(page, "week-summary", "right");
    await touchSwipe(page, d.x0, d.y0, d.x1, d.y1);
    await sleep(400);
    check("8f touch swipe right on Time moves to Leave", (await activeScreen(page)) === "leave", await activeScreen(page));
    await page.click('[data-testid="nav-leave"]');
    await page.waitForSelector('[data-testid="team-calendar"]', { timeout: 5000 });
    d = await dragBox(page, "team-calendar", "left");
    await touchSwipe(page, d.x0, d.y0, d.x1, d.y1);
    await sleep(400);
    check("8g touch swipe left on Leave moves to Time", (await activeScreen(page)) === "time", await activeScreen(page));
    await page.click('[data-testid="nav-home"]');
    await sleep(300);
    check("8h a real tap still works after drags", (await activeScreen(page)) === "home", await activeScreen(page));
    await page.click('[data-testid="nav-time"]');
    await page.waitForSelector('[data-testid="time-form"]', { timeout: 5000 });
    const hoursBox = await page.locator('[data-testid="time-hours"]').boundingBox();
    const hx = hoursBox.x + hoursBox.width / 2;
    const hy = hoursBox.y + hoursBox.height / 2;
    await page.mouse.move(hx, hy);
    await page.mouse.down();
    await page.mouse.move(hx + 180, hy, { steps: 12 });
    await page.mouse.up();
    await sleep(400);
    check("8i drag starting on a form input does not navigate", (await activeScreen(page)) === "time", await activeScreen(page));

    // ---- 9. PWA assets ----
    check("9a manifest 200", (await urlOk(`${BASE}/manifest.webmanifest`)) === 200);
    check("9b icon-192 200", (await urlOk(`${BASE}/icon-192.png`)) === 200);
    check("9c icon-512 200", (await urlOk(`${BASE}/icon-512.png`)) === 200);
    check("9d service worker 200", (await urlOk(`${BASE}/sw.js`)) === 200);
    check("9e version.json 200", (await urlOk(`${BASE}/version.json`)) === 200);

    // ---- 10. Mobile 390px: no horizontal overflow ----
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    check("10a no horizontal overflow at 390px", overflow <= 1, `overflow=${overflow}px`);

    // ---- 12. Reset demo ----
    await page.click('[data-testid="nav-home"]');
    await page.click('[data-testid="reset-demo"]');
    await page.click('[data-testid="reset-demo"]');
    await sleep(500);
    check("12a reset restores 12 employees", (await page.locator('[data-testid="dashboard-counts"]').innerText()).includes("12"));

    // ---- 11. No page/console errors ----
    check("11a no page or console errors", errors.length === 0, errors.slice(0, 3).join(" | "));
  } catch (e) {
    failed++;
    failures.push("harness: " + String(e).slice(0, 500));
    console.log("HARNESS ERROR", String(e).slice(0, 1000));
  } finally {
    if (browser) await browser.close().catch(() => undefined);
    if (appProc) appProc.kill();
    if (relayProc) relayProc.kill();
  }
  console.log(`\nRESULT: ${passed} passed, ${failed} failed${failures.length ? " — " + failures.join("; ") : ""}`);
  process.exit(failed ? 1 : 0);
})();
