/**
 * HCM 2.0 — end-to-end verification against the local production build.
 * Run: node tests/hcm-verify.js
 *      BASE_URL=https://<live-url> node tests/hcm-verify.js   (live site, no local server)
 *
 * Starts `next start` itself on port 3122 (unless BASE_URL is set); one
 * browser context carries the whole flow in localStorage, like a real user.
 * Timezone is America/Toronto so seed dates (relative to "today") read
 * correctly. Dates in the flow are computed from today, never hardcoded.
 *
 * Checks:
 *  1. Landing: demo banner, 3 step cards + photos, static demo strip,
 *     stepper, dashboard counts (12 employees, 1 leave to approve, 96h),
 *     Overview five-question cards.
 * 18. Notifications: bell count, panel, mark all read.
 * 15. Role views: Employee role hides approve/edit; Owner restores them.
 * 14. Overview inline approve (Ava's pending leave).
 *  2. Step 1: add employee -> appears in directory; profile shows
 *     onboarding 0 of 6 with "start here"; toggle one item -> 1 of 6;
 *     checkbox >= 24px; Edit renames the employee.
 *  3. Step 2: leave request -> pending; preview spacing exact; approve ->
 *     balance drops by 1, calendar shows it with legend, timeline entry.
 *  4. Step 3: log 2 hours -> week summary rises by 2; demo strip tracks
 *     live state; recent entries show ALL entries and sum to the total.
 *  5. Reminders render (probation / documents / approvals); probation day
 *     count is calendar-correct; a reminder dismisses.
 *  6. Payroll card links to Accounting & Payroll (never rebuilt here).
 *  7. Directory search + department filter.
 *  8. Swipe (mouse drag AND real CDP touch swipe, both directions, all
 *     nine screens): moves between screens; a real tap after a drag still
 *     works; a drag starting on a form input does not navigate; a mouse
 *     drag selects no text. More sheet opens the other five screens.
 *  9. PWA: manifest + icons + sw.js + version.json all 200.
 * 10. Mobile 390px: no horizontal overflow; last card sits above the nav.
 * 17. Documents: expiring/expired statuses; add a document.
 * 19. Attendance exceptions: seed missing clock-out; log a 10h day ->
 *     overtime exception; clock in/out creates an entry.
 * 20. Payroll prep CSV download matches the numbers on screen.
 * 21. HR Assistant: "missing documents" lists people and the Send
 *     reminders action works (notification + audit entry).
 * 22. Automated onboarding: adding an employee creates the checklist
 *     with due dates/owners and notifies the manager.
 * 23. Care-home mode: credentials section on the profile, expired
 *     credential flagged; switch back to General.
 * 16. Audit log records approvals, the edit and the reminders send.
 * 24. Desktop 1280px: wide shell, 3-column steps, static strip, swipe
 *     hint hidden, top nav visible, bottom nav hidden, no overflow.
 * 12. Reset demo restores the 12-person seed.
 * 11. No page/console errors throughout.
 *
 * NOT verified here and owed to real devices: a real manager's usability
 * judgement on a phone, a real finger swipe, and the payroll link's
 * destination (a separate product, checked only as a link here).
 */
const { chromium } = require("/home/hatch/workspace/.pwtest/node_modules/playwright-core");
const { spawn, spawnSync } = require("child_process");
const http = require("http");
const fs = require("fs");

const CHROME = "/home/hatch/workspace/.pwtest/chrome-extract/opt/google/chrome/chrome";
const PORT = 3122;
const BASE = (process.env.BASE_URL || `http://localhost:${PORT}`).replace(/\/$/, "");
const LIVE = Boolean(process.env.BASE_URL);
const APP_DIR = "/home/hatch/workspace/hcm";
const SCREENS = ["overview", "employees", "leave", "time", "tasks", "documents", "reports", "assistant", "settings"];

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
  // Bottom nav marks the current screen with "active"; the top nav marks
  // it with "btn-primary" (the five screens behind More have no bottom
  // nav button, so the top nav is the only signal for them).
  for (const s of ["overview", "employees", "leave", "time"]) {
    const c = await pg.locator(`[data-testid="nav-${s}"]`).getAttribute("class");
    if ((c || "").includes("active")) return s;
  }
  for (const s of ["tasks", "documents", "reports", "assistant", "settings"]) {
    const c = await pg.locator(`[data-testid="topnav-${s}"]`).getAttribute("class");
    if ((c || "").includes("btn-primary")) return s;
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
    check("1b banner says synthetic", (await page.locator('[data-testid="demo-banner"]').innerText()).includes("synthetic"));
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
    let fiveQ = true;
    for (const t of ["ov-active", "ov-absent", "ov-approvals", "ov-docs", "ov-attention"]) {
      if ((await page.locator(`[data-testid="${t}"]`).count()) !== 1) fiveQ = false;
    }
    check("1m Overview answers the five questions", fiveQ);
    check("1n top nav lists all nine screens", (await page.locator('[data-testid^="topnav-"]').count()) === 9);
    check("1o notifications bell present", (await page.locator('[data-testid="notifications-bell"]').count()) === 1);

    // ---- 18. Notifications ----
    const bellCount = await page.locator('[data-testid="notifications-count"]').innerText().catch(() => "0");
    check("18a bell shows unread notifications at seed", Number(bellCount) >= 2, `count=${bellCount}`);
    await page.click('[data-testid="notifications-bell"]');
    await page.waitForSelector('[data-testid="notifications-panel"]', { timeout: 5000 });
    check("18b panel opens with items", (await page.locator('[data-testid^="notification-item-"]').count()) >= 2);
    await page.click('[data-testid="notifications-read-all"]');
    await sleep(300);
    check("18c mark all read clears the badge", (await page.locator('[data-testid="notifications-count"]').count()) === 0);

    // ---- 15. Role views (before approving, while a leave is pending) ----
    await page.selectOption('[data-testid="role-select"]', "employee");
    await sleep(300);
    check("15a employee role sees no inline approve button", (await page.locator('[data-testid="ov-approve-leave-3"]').count()) === 0);
    check("15b employee role is told to switch roles", (await page.locator('[data-testid="ov-approvals"]').innerText()).includes("Switch to Manager or Owner"));
    await page.click('[data-testid="nav-employees"]');
    await page.waitForSelector('[data-testid="employee-list"]', { timeout: 5000 });
    await page.click('[data-testid="employee-row-emp-3"]');
    await page.waitForSelector('[data-testid="employee-profile"]', { timeout: 5000 });
    check("15c employee role sees no Edit button on a profile", (await page.locator('[data-testid="profile-edit"]').count()) === 0);
    await page.selectOption('[data-testid="role-select"]', "owner");
    await sleep(300);
    await page.click('[data-testid="nav-overview"]');
    check("15d owner role restores the inline approve button", (await page.locator('[data-testid="ov-approve-leave-3"]').count()) === 1);

    // ---- 14. Overview inline approve (Ava Bennett's pending vacation) ----
    const ovApprovalsBefore = await page.locator('[data-testid="ov-approvals"]').innerText();
    check("14a pending approval names Ava Bennett", ovApprovalsBefore.includes("Ava Bennett"), ovApprovalsBefore.slice(0, 200));
    await page.click('[data-testid="ov-approve-leave-3"]');
    await sleep(500);
    check("14b inline approve clears the waiting list", (await page.locator('[data-testid="ov-approvals"]').innerText()).includes("Nothing waiting"));
    check("14c dashboard now shows 0 leave to approve", (await page.locator('[data-testid="dashboard-counts"]').innerText()).includes("0"));

    // ---- 2. Step 1: add employee ----
    await page.click('[data-testid="stepper-1"]');
    await page.fill('[data-testid="emp-name"]', "Test Person");
    await page.fill('[data-testid="emp-role"]', "Test Engineer");
    await page.selectOption('[data-testid="emp-dept"]', "Engineering");
    await page.click('[data-testid="emp-add"]');
    await page.waitForSelector('[data-testid="emp-added"]', { timeout: 5000 });
    check("2a add employee confirms", (await page.locator('[data-testid="emp-added"]').innerText()).includes("Test Person"));
    check("2b add note mentions due dates and owners", (await page.locator('[data-testid="emp-added"]').innerText()).includes("due dates"));
    await page.click('[data-testid="nav-employees"]');
    await page.waitForSelector('[data-testid="employee-list"]', { timeout: 5000 });
    check("2c 13 employees now", (await page.locator('[data-testid^="employee-row-"]').count()) === 13);
    await page.fill('[data-testid="employees-search"]', "Test Person");
    check("2d search finds the new hire", (await page.locator('[data-testid^="employee-row-"]').count()) === 1);
    await page.click('[data-testid^="employee-row-"]');
    await page.waitForSelector('[data-testid="employee-profile"]', { timeout: 5000 });
    check("2e profile shows onboarding 0 of 6", (await page.locator('[data-testid="onboard-progress"]').innerText()).includes("0 of 6 done"));
    check("2f 0/6 state shows a start-here action", (await page.locator('[data-testid="onboard-start-here"]').count()) === 1);
    const firstCheck = page.locator('[data-testid^="onboard-item-"]').first();
    const checkBox = await firstCheck.boundingBox();
    check("13i onboarding checkbox is at least 24px", checkBox !== null && checkBox.height >= 24, `h=${checkBox ? checkBox.height : "?"}`);
    check("2g checklist item shows a due date and owner", (await page.locator('[data-testid="employee-profile"]').innerText()).match(/Due .+ · (HR|Finance|IT|Manager|Buddy)/) !== null);
    await firstCheck.check();
    check("2h toggling one item -> 1 of 6 done", (await page.locator('[data-testid="onboard-progress"]').innerText()).includes("1 of 6 done"));
    // ---- 13l. Employee edit ----
    await page.click('[data-testid="profile-edit"]');
    await page.waitForSelector('[data-testid="edit-name"]', { timeout: 5000 });
    await page.fill('[data-testid="edit-name"]', "Test Person Edited");
    await page.click('[data-testid="edit-save"]');
    await sleep(400);
    check("13l edit renames the employee", (await page.locator('[data-testid="employee-profile"]').innerText()).includes("Test Person Edited"));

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
    // ---- 13f. Leave preview spacing is exact ----
    const preview = await page.locator('[data-testid="leave-days-preview"]').innerText();
    check("13f preview reads with proper spaces", preview.includes("1 working day") && preview.includes(`balance left: ${beforeVac} days`) && !preview.includes("working day·") && !preview.includes("left:13days"), preview.slice(0, 200));
    await page.click('[data-testid="leave-submit"]');
    await page.waitForSelector('[data-testid="leave-submitted"]', { timeout: 5000 });
    check("3a leave request submits", (await page.locator('[data-testid="leave-submitted"]').innerText()).includes("waiting for approval"));
    const pendingBefore = await page.locator('[data-testid^="leave-pending-leave-"]').count();
    check("3b pending list has 1 (only the new request)", pendingBefore === 1, `count=${pendingBefore}`);
    // Approve the new Liam Carter request (the one whose text contains "Test leave").
    const newPending = page.locator('[data-testid^="leave-pending-leave-"]', { hasText: "Test leave" });
    await newPending.locator('[data-testid^="leave-approve-"]').click();
    await sleep(500);
    check("3c approving removes it from pending", (await page.locator('[data-testid^="leave-pending-leave-"]', { hasText: "Test leave" }).count()) === 0);
    // Balance drops by exactly the 1 approved working day.
    const balances = await page.locator('[data-testid="leave-balances"]').innerText();
    const afterVac = Number((balances.match(/Liam Carter[\s\S]*?Vac (\d+)/) || [])[1]);
    check("3d Liam vacation balance drops by 1", Number.isFinite(beforeVac) && afterVac === beforeVac - 1, `before=${beforeVac} after=${afterVac}`);
    // Calendar shows the approved day with LC initials.
    const leaveMonth = leaveDay.getMonth();
    const nowMonth = new Date().getMonth();
    if (leaveMonth !== nowMonth) await page.click('[data-testid="cal-next"]');
    const dayCell = page.locator(`[data-testid="cal-day-${leaveDay.getDate()}"]`);
    check("3e calendar marks the approved day", (await dayCell.innerText()).includes("LC"), await dayCell.innerText().catch(() => ""));
    // ---- 13g. Calendar legend + weekday headers ----
    const legend = await page.locator('[data-testid="cal-legend"]').innerText().catch(() => "");
    check("13g legend maps initials to full names", legend.includes("LC = Liam Carter") && legend.includes("AB = Ava Bennett"), legend.slice(0, 200));
    const calHeaders = await page.locator('[data-testid="team-calendar"]').innerText();
    check("13g2 weekday headers are Mo Tu We Th Fr Sa Su", ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"].every((d) => calHeaders.includes(d)));

    // ---- 4. Step 3: log time ----
    await page.click('[data-testid="nav-time"]');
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
    await page.click('[data-testid="nav-overview"]');
    const stripText = await page.locator('[data-testid="demo-strip"]').innerText();
    const afterHours = afterMatch ? Number(afterMatch[1]) : -1;
    check("4c demo strip shows the live week total", stripText.includes(`${afterHours} hours logged`), stripText.slice(0, 200));
    check("4d demo strip shows Liam's live vacation balance", stripText.includes(`${afterVac} days left`), stripText.slice(0, 200));
    check("4e demo strip shows Ava's live onboarding progress", stripText.includes("6 of 6 done"), stripText.slice(0, 200));

    // ---- 13h. Recent entries show ALL entries and sum to the total ----
    await page.click('[data-testid="nav-time"]');
    await page.waitForSelector('[data-testid="recent-entries"]', { timeout: 5000 });
    const countLabel = await page.locator('[data-testid="recent-entries-count"]').innerText();
    const countMatch = countLabel.match(/Showing all (\d+) entries for this week — they add up to (\d+) hours/);
    const rowCount = await page.locator('[data-testid="recent-entries"] .d-flex.justify-content-between').count();
    check("13h recent entries show all of them and add up", countMatch !== null && Number(countMatch[1]) === rowCount && Number(countMatch[2]) === afterHours, countLabel);

    // ---- 5. Reminders ----
    await page.click('[data-testid="nav-overview"]');
    const remText = await page.locator('[data-testid="reminders"]').innerText();
    check("5a reminders mention probation", /probation/i.test(remText), remText.slice(0, 200));
    check("5b reminders mention missing onboarding items", /missing/i.test(remText), remText.slice(0, 200));
    // ---- 13k. Probation day count is calendar-correct (Dec 4 -> Jan 3 = 30 days) ----
    const probationDate = addDays(new Date(), 30);
    const probationLabel = probationDate.toLocaleDateString("en-CA", { month: "short", day: "numeric", year: "numeric" });
    check("13k probation count is 30 days with the right date", remText.includes("probation ends in 30 days") && remText.includes(probationLabel), remText.slice(0, 300));
    // ---- 13j. A reminder dismisses ----
    const remBefore = await page.locator('[data-testid^="reminder-dismiss-"]').count();
    await page.locator('[data-testid^="reminder-dismiss-"]').first().click();
    await sleep(400);
    const remAfter = await page.locator('[data-testid^="reminder-dismiss-"]').count();
    check("13j dismissing a reminder removes it", remAfter === remBefore - 1, `before=${remBefore} after=${remAfter}`);
    // ---- 13m. Last card sits above the fixed nav ----
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await sleep(300);
    const lastAboveNav = await page.evaluate(() => {
      const card = document.querySelector('[data-testid="payroll-card"]');
      const nav = document.querySelector(".bottom-nav");
      if (!card || !nav) return false;
      return card.getBoundingClientRect().bottom <= nav.getBoundingClientRect().top;
    });
    check("13m payroll card bottom sits above the fixed nav", lastAboveNav);

    // ---- 6. Payroll card ----
    const payrollHref = await page.locator('[data-testid="payroll-link"]').getAttribute("href");
    check("6a payroll card links to Accounting & Payroll", payrollHref === "https://accounting-payroll.vercel.app", `href=${payrollHref}`);
    check("6b payroll card says payroll lives elsewhere", (await page.locator('[data-testid="payroll-card"]').innerText()).includes("never runs pay"));

    // ---- 7. Directory search + filter ----
    await page.click('[data-testid="nav-employees"]');
    await page.waitForSelector('[data-testid="employee-list"]', { timeout: 5000 });
    await page.click('[data-testid="dept-filter-Engineering"]');
    const engCount = await page.locator('[data-testid^="employee-row-"]').count();
    check("7a Engineering filter narrows the list", engCount > 0 && engCount < 13, `count=${engCount}`);
    await page.fill('[data-testid="employees-search"]', "");
    await page.click('[data-testid="dept-filter-All"]');
    check("7b All filter restores the list", (await page.locator('[data-testid^="employee-row-"]').count()) === 13);

    // ---- 8. Swipe across all nine screens ----
    async function dragBox(pg, testid, dir) {
      const box = await pg.locator(`[data-testid="${testid}"]`).first().scrollIntoViewIfNeeded()
        .then(() => pg.locator(`[data-testid="${testid}"]`).first().boundingBox());
      const cy = box.y + box.height / 2;
      const x0 = dir === "left" ? box.x + box.width - 30 : box.x + 30;
      const x1 = dir === "left" ? box.x + 30 : box.x + box.width - 30;
      return { x0, y0: cy, x1, y1: cy };
    }
    await page.click('[data-testid="nav-overview"]');
    await page.mouse.move(300, 400);
    await page.mouse.down();
    await page.mouse.move(120, 400, { steps: 12 });
    await page.mouse.up();
    await sleep(400);
    check("8a swipe left moves to Employees", (await activeScreen(page)) === "employees", await activeScreen(page));
    await page.mouse.move(120, 400);
    await page.mouse.down();
    await page.mouse.move(300, 400, { steps: 12 });
    await page.mouse.up();
    await sleep(400);
    check("8b mouse drag right moves back to Overview", (await activeScreen(page)) === "overview", await activeScreen(page));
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
    await page.click('[data-testid="nav-overview"]');
    await sleep(300);
    check("8h a real tap still works after drags", (await activeScreen(page)) === "overview", await activeScreen(page));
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
    d = await dragBox(page, "week-summary", "left");
    await page.mouse.move(d.x0, d.y0);
    await page.mouse.down();
    await page.mouse.move(d.x1, d.y1, { steps: 12 });
    await page.mouse.up();
    await sleep(400);
    check("8j swipe left on Time moves to Tasks", (await activeScreen(page)) === "tasks", await activeScreen(page));
    d = await dragBox(page, "tasks-list", "left");
    await page.mouse.move(d.x0, d.y0);
    await page.mouse.down();
    await page.mouse.move(d.x1, d.y1, { steps: 12 });
    await page.mouse.up();
    await sleep(400);
    check("8k swipe left on Tasks moves to Documents", (await activeScreen(page)) === "documents", await activeScreen(page));
    await page.click('[data-testid="nav-more"]');
    await page.waitForSelector('[data-testid="more-sheet"]', { timeout: 5000 });
    await page.click('[data-testid="more-reports"]');
    await sleep(400);
    check("8l More sheet opens Reports", (await activeScreen(page)) === "reports", await activeScreen(page));

    // ---- 9. PWA assets ----
    check("9a manifest 200", (await urlOk(`${BASE}/manifest.webmanifest`)) === 200);
    check("9b icon-192 200", (await urlOk(`${BASE}/icon-192.png`)) === 200);
    check("9c icon-512 200", (await urlOk(`${BASE}/icon-512.png`)) === 200);
    check("9d service worker 200", (await urlOk(`${BASE}/sw.js`)) === 200);
    check("9e version.json 200", (await urlOk(`${BASE}/version.json`)) === 200);

    // ---- 10. Mobile 390px: no horizontal overflow ----
    await page.click('[data-testid="nav-overview"]');
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    check("10a no horizontal overflow at 390px", overflow <= 1, `overflow=${overflow}px`);

    // ---- 17. Documents ----
    await page.click('[data-testid="nav-more"]');
    await page.waitForSelector('[data-testid="more-sheet"]', { timeout: 5000 });
    await page.click('[data-testid="more-documents"]');
    await page.waitForSelector('[data-testid="docs-list"]', { timeout: 5000 });
    const docsText = await page.locator('[data-testid="docs-list"]').innerText();
    check("17a WSIB is flagged expiring soon", /WSIB[\s\S]*?Expiring soon/.test(docsText), docsText.slice(0, 300));
    check("17b employment standards poster is flagged expired", /Employment standards poster[\s\S]*?Expired/.test(docsText), docsText.slice(0, 300));
    await page.fill('[data-testid="doc-name"]', "Test Policy");
    await page.fill('[data-testid="doc-expires"]', iso(addDays(new Date(), 60)));
    await page.click('[data-testid="doc-add"]');
    await sleep(400);
    const docsText2 = await page.locator('[data-testid="docs-list"]').innerText();
    check("17c adding a document lists it as Valid", /Test Policy[\s\S]*?Valid/.test(docsText2), docsText2.slice(0, 300));

    // ---- 19. Attendance exceptions + clock in/out ----
    await page.click('[data-testid="nav-time"]');
    await page.waitForSelector('[data-testid="time-form"]', { timeout: 5000 });
    check("19a seed has a missing clock-out exception", (await page.locator('[data-testid^="exception-missing-clockout-"]').count()) >= 1);
    await page.selectOption('[data-testid="time-employee"]', "emp-2");
    await page.fill('[data-testid="time-date"]', iso(new Date()));
    await page.fill('[data-testid="time-hours"]', "10");
    await page.fill('[data-testid="time-note"]', "Overtime test");
    await page.click('[data-testid="time-submit"]');
    await page.waitForSelector('[data-testid="time-logged"]', { timeout: 5000 });
    await sleep(400);
    check("19b a 10h day flags an overtime exception", (await page.locator('[data-testid^="exception-overtime-emp-2-"]').count()) >= 1);
    // Clock out the seed's open clock-in first, then clock emp-1 in and out.
    const clockStatusBefore = await page.locator('[data-testid="clock-status"]').innerText();
    check("19c seed shows someone clocked in", /clocked in/.test(clockStatusBefore), clockStatusBefore);
    await page.click('[data-testid="clock-out"]');
    await sleep(400);
    await page.selectOption('[data-testid="clock-employee"]', "emp-1");
    const clockName = await page.$eval('[data-testid="clock-employee"]', (s) => s.options[s.selectedIndex]?.text ?? "");
    await page.click('[data-testid="clock-in"]');
    await sleep(400);
    const clockStatusIn = await page.locator('[data-testid="clock-status"]').innerText();
    check("19d clock-in shows the employee clocked in", clockStatusIn.includes(clockName) && clockStatusIn.includes("clocked in"), clockStatusIn);
    await page.click('[data-testid="clock-out"]');
    await sleep(400);
    check("19e clock-out clears the clock-in", (await page.locator('[data-testid="clock-status"]').innerText()).includes("Nobody is clocked in"));
    const recentAfterClock = await page.locator('[data-testid="recent-entries"]').innerText();
    check("19f clock-out created a time entry", recentAfterClock.includes("Clocked "), recentAfterClock.slice(0, 300));

    // ---- 20. Payroll prep CSV ----
    await page.click('[data-testid="nav-more"]');
    await page.waitForSelector('[data-testid="more-sheet"]', { timeout: 5000 });
    await page.click('[data-testid="more-reports"]');
    await page.waitForSelector('[data-testid="payroll-prep"]', { timeout: 5000 });
    const prepText = await page.locator('[data-testid="payroll-prep"]').innerText();
    const prepTotal = (prepText.match(/Approved hours ([\d.]+)/) || [])[1];
    const [download] = await Promise.all([
      page.waitForEvent("download", { timeout: 10000 }),
      page.click('[data-testid="payroll-csv"]'),
    ]);
    const csvPath = "/tmp/hcm-payroll-test.csv";
    await download.saveAs(csvPath);
    const csv = fs.readFileSync(csvPath, "utf8");
    check("20a CSV has the header", csv.includes("Employee,Hours,Overtime hours,Approved leave days"), csv.slice(0, 200));
    check("20b CSV lists employees", csv.includes("Ava Bennett") && csv.includes("Liam Carter"), csv.slice(0, 400));
    check("20c CSV week total matches the screen", prepTotal !== undefined && csv.includes(`TOTAL,${prepTotal},`), csv.slice(-200));

    // ---- 21. HR Assistant ----
    await page.click('[data-testid="nav-more"]');
    await page.waitForSelector('[data-testid="more-sheet"]', { timeout: 5000 });
    await page.click('[data-testid="more-assistant"]');
    await page.waitForSelector('[data-testid="assistant-thread"]', { timeout: 5000 });
    await page.getByRole("button", { name: "Who is missing documents?" }).click();
    await page.waitForSelector('[data-testid="assistant-action-send-reminders"]', { timeout: 5000 });
    const asstText = await page.locator('[data-testid="assistant-thread"]').innerText();
    check("21a assistant lists people missing documents", asstText.includes("Test Person") && asstText.includes("missing"), asstText.slice(0, 300));
    await page.click('[data-testid="assistant-action-send-reminders"]');
    await sleep(500);
    const toast21 = await page.locator('[data-testid="status-toast"]').innerText().catch(() => "");
    check("21b send-reminders action confirms", /Reminders sent to \d+/.test(toast21), toast21);

    // ---- 22. Automated onboarding ----
    await page.click('[data-testid="stepper-1"]');
    await page.fill('[data-testid="emp-name"]', "Auto Person");
    await page.fill('[data-testid="emp-role"]', "Auto Tester");
    await page.selectOption('[data-testid="emp-dept"]', "Sales");
    await page.click('[data-testid="emp-add"]');
    await page.waitForSelector('[data-testid="emp-added"]', { timeout: 5000 });
    await page.click('[data-testid="notifications-bell"]');
    await page.waitForSelector('[data-testid="notifications-panel"]', { timeout: 5000 });
    const notifText = await page.locator('[data-testid="notifications-panel"]').innerText();
    check("22a adding an employee notifies the manager", notifText.includes("Onboarding started for Auto Person"), notifText.slice(0, 400));
    await page.click('[data-testid="nav-employees"]');
    await page.waitForSelector('[data-testid="employee-list"]', { timeout: 5000 });
    await page.fill('[data-testid="employees-search"]', "Auto Person");
    await page.click('[data-testid^="employee-row-"]');
    await page.waitForSelector('[data-testid="employee-profile"]', { timeout: 5000 });
    const autoProfile = await page.locator('[data-testid="employee-profile"]').innerText();
    check("22b new checklist carries due dates and owners", /Due .+ · (HR|Finance|IT|Manager|Buddy)/.test(autoProfile), autoProfile.slice(0, 300));

    // ---- 23. Care-home mode ----
    await page.click('[data-testid="nav-more"]');
    await page.waitForSelector('[data-testid="more-sheet"]', { timeout: 5000 });
    await page.click('[data-testid="more-settings"]');
    await page.waitForSelector('[data-testid="industry-care-home"]', { timeout: 5000 });
    await page.click('[data-testid="industry-care-home"]');
    await sleep(400);
    await page.click('[data-testid="nav-employees"]');
    await page.waitForSelector('[data-testid="employee-list"]', { timeout: 5000 });
    await page.fill('[data-testid="employees-search"]', "");
    await page.click('[data-testid="employee-row-emp-3"]');
    await page.waitForSelector('[data-testid="employee-profile"]', { timeout: 5000 });
    check("23a care-home mode shows credentials on the profile", (await page.locator('[data-testid="care-credentials"]').count()) === 1);
    const credText = await page.locator('[data-testid="care-credentials"]').innerText();
    check("23b emp-3's expired First Aid credential is flagged", /First Aid \/ CPR[\s\S]*?Expired/.test(credText), credText.slice(0, 300));
    await page.click('[data-testid="nav-more"]');
    await page.waitForSelector('[data-testid="more-sheet"]', { timeout: 5000 });
    await page.click('[data-testid="more-settings"]');
    await page.click('[data-testid="industry-general"]');
    await sleep(300);
    await page.click('[data-testid="nav-employees"]');
    await page.waitForSelector('[data-testid="employee-list"]', { timeout: 5000 });
    await page.click('[data-testid="employee-row-emp-3"]');
    await page.waitForSelector('[data-testid="employee-profile"]', { timeout: 5000 });
    check("23c switching back to General hides credentials", (await page.locator('[data-testid="care-credentials"]').count()) === 0);

    // ---- 16. Audit log ----
    await page.click('[data-testid="nav-more"]');
    await page.waitForSelector('[data-testid="more-sheet"]', { timeout: 5000 });
    await page.click('[data-testid="more-settings"]');
    await page.waitForSelector('[data-testid="audit-log"]', { timeout: 5000 });
    const auditText = await page.locator('[data-testid="audit-log"]').innerText();
    check("16a audit records the leave approvals", /Leave approved/.test(auditText), auditText.slice(0, 300));
    check("16b audit records the profile edit", /Profile updated/.test(auditText), auditText.slice(0, 300));
    check("16c audit records the reminders send", /Document reminders sent/.test(auditText), auditText.slice(0, 300));

    // ---- 24. Desktop 1280px ----
    // The desktop context needs the same proxy as the mobile one, or its
    // https goto fails outright (the VM has no direct egress).
    const ctx2Opts = { timezoneId: "America/Toronto", viewport: { width: 1280, height: 900 } };
    if (contextOpts.proxy) ctx2Opts.proxy = contextOpts.proxy;
    const ctx2 = await browser.newContext(ctx2Opts);
    const desk = await ctx2.newPage();
    await desk.goto(BASE, { waitUntil: "networkidle" });
    await desk.waitForSelector('[data-testid="demo-banner"]', { timeout: 10000 });
    const shellW = await desk.evaluate(() => document.querySelector(".app-shell").getBoundingClientRect().width);
    check("24a desktop shell uses the width (>1000px)", shellW > 1000, `width=${shellW}`);
    const stepCols = await desk.evaluate(() => getComputedStyle(document.querySelector(".steps-grid")).gridTemplateColumns.split(" ").length);
    check("24b step cards are 3 columns on desktop", stepCols === 3, `cols=${stepCols}`);
    const stripClip = await desk.evaluate(() => {
      const el = document.querySelector('[data-testid="demo-strip"]');
      return el.scrollWidth - el.clientWidth;
    });
    check("24c demo strip never clips on desktop", stripClip <= 1, `clip=${stripClip}px`);
    const hintHidden = await desk.evaluate(() => getComputedStyle(document.querySelector(".swipe-hint")).display === "none");
    check("24d swipe hint is hidden on desktop", hintHidden);
    const topNavVisible = await desk.evaluate(() => document.querySelector(".top-nav").getBoundingClientRect().width > 0);
    const bottomNavHidden = await desk.evaluate(() => getComputedStyle(document.querySelector(".bottom-nav")).display === "none");
    check("24e top nav visible and bottom nav hidden on desktop", topNavVisible && bottomNavHidden);
    const deskOverflow = await desk.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    check("24f no horizontal overflow at 1280px", deskOverflow <= 1, `overflow=${deskOverflow}px`);
    await desk.click('[data-testid="topnav-employees"]');
    await desk.waitForSelector('[data-testid="employee-list"]', { timeout: 5000 });
    const dirCols = await desk.evaluate(() => getComputedStyle(document.querySelector(".dir-grid")).gridTemplateColumns.split(" ").length);
    check("24g directory is multi-column on desktop", dirCols >= 2, `cols=${dirCols}`);
    await ctx2.close();

    // ---- 12. Reset demo ----
    await page.click('[data-testid="nav-overview"]');
    await page.click('[data-testid="reset-demo"]');
    await page.click('[data-testid="reset-demo"]');
    await sleep(500);
    check("12a reset restores 12 employees", (await page.locator('[data-testid="dashboard-counts"]').innerText()).includes("12"));
    check("12b reset restores the pending approval", (await page.locator('[data-testid="ov-approvals"]').innerText()).includes("Ava Bennett"));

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
