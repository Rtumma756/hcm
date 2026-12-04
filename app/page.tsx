"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Employee, HcmData, LeaveType } from "../lib/types";
import { ANNUAL_ALLOWANCE, DEPARTMENTS, LEAVE_TYPES, PAYROLL_URL } from "../lib/types";
import { balanceFor, leaveDays, loadData, remindersFor, resetData, saveData, weekSummaryFor } from "../lib/store";
import { iso, todayIso } from "../lib/seed";

type Screen = "home" | "directory" | "leave" | "time";

const STEPS = [
  { n: 1, title: "Add employee", sub: "Profile, role & onboarding", img: "/steps/step1.jpg", screen: "home" as Screen },
  { n: 2, title: "Manage leave", sub: "Request, approve & balances", img: "/steps/step2.jpg", screen: "leave" as Screen },
  { n: 3, title: "Track time", sub: "Log hours, see the week", img: "/steps/step3.jpg", screen: "time" as Screen },
];

function initials(name: string): string {
  return name
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

function pretty(isoDate: string): string {
  const d = new Date(isoDate + "T00:00:00");
  return d.toLocaleDateString("en-CA", { month: "short", day: "numeric", year: "numeric" });
}

/* ---------------- Add employee form (Step 1) ---------------- */

function AddEmployeeForm({
  onAdd,
}: {
  onAdd: (emp: Omit<Employee, "id" | "documents" | "timeline">) => void;
}) {
  const [name, setName] = useState("");
  const [role, setRole] = useState("");
  const [dept, setDept] = useState(DEPARTMENTS[0]);
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [startDate, setStartDate] = useState(todayIso());
  const [msg, setMsg] = useState("");

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || !role.trim()) {
      setMsg("Name and role are required.");
      return;
    }
    onAdd({
      name: name.trim(),
      role: role.trim(),
      department: dept,
      email: email.trim() || `${name.trim().toLowerCase().replace(/\s+/g, ".")}@northview.example`,
      phone: phone.trim() || "416-555-0100",
      startDate,
      manager: "Maya Chen",
      probationMonths: 6,
    });
    setMsg(`Added ${name.trim()} — onboarding checklist created.`);
    setName("");
    setRole("");
    setEmail("");
    setPhone("");
  }

  return (
    <form data-testid="add-employee-form" onSubmit={submit} className="card p-3 mb-3">
      <h5 className="mb-1">Add employee</h5>
      <p className="text-muted small mb-3">A new profile with an onboarding checklist.</p>
      <div className="mb-2">
        <label className="form-label small mb-1" htmlFor="emp-name">Full name</label>
        <input id="emp-name" data-testid="emp-name" className="form-control" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Sam Rivera" />
      </div>
      <div className="mb-2">
        <label className="form-label small mb-1" htmlFor="emp-role">Role</label>
        <input id="emp-role" data-testid="emp-role" className="form-control" value={role} onChange={(e) => setRole(e.target.value)} placeholder="e.g. Product Designer" />
      </div>
      <div className="row">
        <div className="col-6 mb-2">
          <label className="form-label small mb-1" htmlFor="emp-dept">Department</label>
          <select id="emp-dept" data-testid="emp-dept" className="form-select" value={dept} onChange={(e) => setDept(e.target.value)}>
            {DEPARTMENTS.map((d) => (
              <option key={d} value={d}>{d}</option>
            ))}
          </select>
        </div>
        <div className="col-6 mb-2">
          <label className="form-label small mb-1" htmlFor="emp-start">Start date</label>
          <input id="emp-start" data-testid="emp-start" type="date" className="form-control" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
        </div>
      </div>
      <div className="mb-2">
        <label className="form-label small mb-1" htmlFor="emp-email">Email</label>
        <input id="emp-email" data-testid="emp-email" type="email" className="form-control" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@northview.example" />
      </div>
      <div className="mb-3">
        <label className="form-label small mb-1" htmlFor="emp-phone">Phone</label>
        <input id="emp-phone" data-testid="emp-phone" className="form-control" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="416-555-0100" />
      </div>
      <button type="submit" data-testid="emp-add" className="btn btn-primary w-100">Add employee</button>
      {msg && (
        <div data-testid="emp-added" className="alert alert-success mt-3 mb-0 py-2" role="status">{msg}</div>
      )}
    </form>
  );
}

/* ---------------- Leave request form (Step 2) ---------------- */

function LeaveForm({
  data,
  onSubmit,
}: {
  data: HcmData;
  onSubmit: (req: { employeeId: string; type: LeaveType; start: string; end: string; reason: string }) => string | null;
}) {
  const [employeeId, setEmployeeId] = useState(data.employees[0]?.id ?? "");
  const [type, setType] = useState<LeaveType>("vacation");
  const [start, setStart] = useState(todayIso());
  const [end, setEnd] = useState(todayIso());
  const [reason, setReason] = useState("");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  const balance = employeeId ? balanceFor(data, employeeId, type) : 0;
  const days = leaveDays(start, end);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    setMsg("");
    if (end < start) {
      setErr("End date is before the start date.");
      return;
    }
    const problem = onSubmit({ employeeId, type, start, end, reason: reason.trim() || "—" });
    if (problem) {
      setErr(problem);
      return;
    }
    setMsg(`Leave requested: ${days} working day${days === 1 ? "" : "s"} — waiting for approval.`);
    setReason("");
  }

  return (
    <form data-testid="leave-form" onSubmit={submit} className="card p-3 mb-3">
      <h5 className="mb-1">Request leave</h5>
      <p className="text-muted small mb-3">Vacation, sick or personal — approval updates balances at once.</p>
      <div className="mb-2">
        <label className="form-label small mb-1" htmlFor="leave-employee">Employee</label>
        <select id="leave-employee" data-testid="leave-employee" className="form-select" value={employeeId} onChange={(e) => setEmployeeId(e.target.value)}>
          {data.employees.map((e) => (
            <option key={e.id} value={e.id}>{e.name} — {e.role}</option>
          ))}
        </select>
      </div>
      <div className="mb-2">
        <label className="form-label small mb-1" htmlFor="leave-type">Type</label>
        <select id="leave-type" data-testid="leave-type" className="form-select" value={type} onChange={(e) => setType(e.target.value as LeaveType)}>
          {LEAVE_TYPES.map((t) => (
            <option key={t.id} value={t.id}>{t.label} ({ANNUAL_ALLOWANCE[t.id]} days / year)</option>
          ))}
        </select>
      </div>
      <div className="row">
        <div className="col-6 mb-2">
          <label className="form-label small mb-1" htmlFor="leave-start">From</label>
          <input id="leave-start" data-testid="leave-start" type="date" className="form-control" value={start} onChange={(e) => setStart(e.target.value)} />
        </div>
        <div className="col-6 mb-2">
          <label className="form-label small mb-1" htmlFor="leave-end">To</label>
          <input id="leave-end" data-testid="leave-end" type="date" className="form-control" value={end} onChange={(e) => setEnd(e.target.value)} />
        </div>
      </div>
      <p className="small text-muted mb-2" data-testid="leave-days-preview">
        {days} working day{days === 1 ? "" : "s"} · balance left: {balance} days
      </p>
      <div className="mb-3">
        <label className="form-label small mb-1" htmlFor="leave-reason">Reason</label>
        <input id="leave-reason" data-testid="leave-reason" className="form-control" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Family trip" />
      </div>
      <button type="submit" data-testid="leave-submit" className="btn btn-primary w-100">Submit request</button>
      {err && (
        <div data-testid="leave-error" className="alert alert-danger mt-3 mb-0 py-2" role="alert">{err}</div>
      )}
      {msg && (
        <div data-testid="leave-submitted" className="alert alert-success mt-3 mb-0 py-2" role="status">{msg}</div>
      )}
    </form>
  );
}

/* ---------------- Log time form (Step 3) ---------------- */

function TimeForm({
  data,
  onSubmit,
}: {
  data: HcmData;
  onSubmit: (entry: { employeeId: string; date: string; hours: number; note: string }) => void;
}) {
  const [employeeId, setEmployeeId] = useState(data.employees[0]?.id ?? "");
  const [date, setDate] = useState(todayIso());
  const [hours, setHours] = useState("8");
  const [note, setNote] = useState("");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    setMsg("");
    const h = Number(hours);
    if (!Number.isFinite(h) || h < 0.5 || h > 24) {
      setErr("Hours must be between 0.5 and 24.");
      return;
    }
    onSubmit({ employeeId, date, hours: h, note: note.trim() || "Work" });
    setMsg(`Logged ${h} hour${h === 1 ? "" : "s"} for ${date}.`);
    setNote("");
  }

  return (
    <form data-testid="time-form" onSubmit={submit} className="card p-3 mb-3">
      <h5 className="mb-1">Log time</h5>
      <p className="text-muted small mb-3">Daily hours — the weekly summary updates at once.</p>
      <div className="mb-2">
        <label className="form-label small mb-1" htmlFor="time-employee">Employee</label>
        <select id="time-employee" data-testid="time-employee" className="form-select" value={employeeId} onChange={(e) => setEmployeeId(e.target.value)}>
          {data.employees.map((e) => (
            <option key={e.id} value={e.id}>{e.name} — {e.role}</option>
          ))}
        </select>
      </div>
      <div className="row">
        <div className="col-6 mb-2">
          <label className="form-label small mb-1" htmlFor="time-date">Date</label>
          <input id="time-date" data-testid="time-date" type="date" className="form-control" value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
        <div className="col-6 mb-2">
          <label className="form-label small mb-1" htmlFor="time-hours">Hours</label>
          <input id="time-hours" data-testid="time-hours" type="number" step="0.5" min="0.5" max="24" className="form-control" value={hours} onChange={(e) => setHours(e.target.value)} />
        </div>
      </div>
      <div className="mb-3">
        <label className="form-label small mb-1" htmlFor="time-note">Note</label>
        <input id="time-note" data-testid="time-note" className="form-control" value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Sprint planning" />
      </div>
      <button type="submit" data-testid="time-submit" className="btn btn-primary w-100">Log hours</button>
      {err && (
        <div data-testid="time-error" className="alert alert-danger mt-3 mb-0 py-2" role="alert">{err}</div>
      )}
      {msg && (
        <div data-testid="time-logged" className="alert alert-success mt-3 mb-0 py-2" role="status">{msg}</div>
      )}
    </form>
  );
}

/* ---------------- Main app ---------------- */

export default function HcmApp() {
  const [data, setData] = useState<HcmData | null>(null);
  const [screen, setScreen] = useState<Screen>("home");
  const [openStep, setOpenStep] = useState<number | null>(1);
  const [selectedEmp, setSelectedEmp] = useState<string | null>(null);
  const [deptFilter, setDeptFilter] = useState("All");
  const [search, setSearch] = useState("");
  const [calMonth, setCalMonth] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const [resetArmed, setResetArmed] = useState(false);
  // Swipe tracking (unified Pointer Events — same pattern as the CRM fix):
  // touch, pen and mouse share one path. A horizontal drag sets userSelect
  // none so a mouse drag does not select text; pointercancel ends the swipe
  // without navigating (touch drags the browser takes over for scrolling
  // end this way — without a cancel handler the swipe was silently lost).
  const swipe = useRef<{ x: number; y: number; id: number; moved: boolean } | null>(null);
  // Last pointerdown point — the drag-end click filter below.
  const pdPoint = useRef<{ x: number; y: number; time: number }>({ x: 0, y: 0, time: 0 });

  useEffect(() => {
    setData(loadData());
  }, []);

  const update = useCallback((fn: (d: HcmData) => HcmData) => {
    setData((prev) => {
      if (!prev) return prev;
      const next = fn(structuredClone(prev));
      saveData(next);
      return next;
    });
  }, []);

  const goScreen = useCallback((s: Screen) => {
    setScreen(s);
    setSelectedEmp(null);
    window.scrollTo({ top: 0 });
  }, []);

  // Swipe between Home → Directory → Leave → Time (unified Pointer Events).
  // A drag that starts on a form control is not a swipe — the control owns it.
  const screens: Screen[] = ["home", "directory", "leave", "time"];
  function swipeExcluded(target: EventTarget | null): boolean {
    const el = target as HTMLElement | null;
    return !!(el && el.closest && el.closest("input, textarea, select"));
  }
  function onPointerDown(e: React.PointerEvent) {
    pdPoint.current = { x: e.clientX, y: e.clientY, time: Date.now() };
    if (swipe.current || swipeExcluded(e.target)) return;
    swipe.current = { x: e.clientX, y: e.clientY, id: e.pointerId, moved: false };
  }
  function onPointerMove(e: React.PointerEvent) {
    const s = swipe.current;
    if (!s || e.pointerId !== s.id) return;
    if (Math.abs(e.clientX - s.x) > 12) {
      s.moved = true;
      document.body.style.userSelect = "none"; // stop a mouse drag selecting text
    }
  }
  function endSwipe(e: React.PointerEvent, cancelled: boolean) {
    const s = swipe.current;
    if (!s || (e.pointerId !== undefined && e.pointerId !== s.id)) return;
    const dx = e.clientX - s.x;
    const dy = e.clientY - s.y;
    const moved = s.moved;
    swipe.current = null;
    document.body.style.userSelect = "";
    if (cancelled || !moved) return;
    if (Math.abs(dx) < Math.abs(dy) * 1.5) return;
    if (Math.abs(dx) < 60) return;
    const idx = screens.indexOf(screen);
    if (dx < 0 && idx < screens.length - 1) goScreen(screens[idx + 1]);
    if (dx > 0 && idx > 0) goScreen(screens[idx - 1]);
  }
  function onPointerUp(e: React.PointerEvent) {
    endSwipe(e, false);
  }
  function onPointerCancel(e: React.PointerEvent) {
    endSwipe(e, true);
  }
  // Drag-end click filter (positional, not time-based — the CRM lesson):
  // a drag ends with a click at the release point; ignore it. A real tap's
  // click lands at (nearly) the pointerdown point, so it always passes.
  // Keyboard clicks carry no coordinates (0,0) and always pass too.
  function onClickCapture(e: React.MouseEvent) {
    if (e.clientX === 0 && e.clientY === 0) return;
    const pd = pdPoint.current;
    if (Date.now() - pd.time < 1000 && Math.hypot(e.clientX - pd.x, e.clientY - pd.y) > 30) {
      e.preventDefault();
      e.stopPropagation();
    }
  }

  function addEmployee(emp: Omit<Employee, "id" | "documents" | "timeline">) {
    update((d) => {
      const id = `emp-${Date.now()}`;
      d.employees.push({
        ...emp,
        id,
        documents: [
          { id: "offer", label: "Offer letter signed", done: false },
          { id: "id-docs", label: "ID & work documents", done: false },
          { id: "payroll", label: "Payroll & bank details", done: false },
          { id: "laptop", label: "Laptop & accounts set up", done: false },
          { id: "training", label: "Welcome training", done: false },
          { id: "buddy", label: "Buddy intro", done: false },
        ],
        timeline: [{ date: todayIso(), text: `Joined Northview Studio as ${emp.role}` }],
      });
      return d;
    });
  }

  function submitLeave(req: { employeeId: string; type: LeaveType; start: string; end: string; reason: string }): string | null {
    if (!data) return "Loading…";
    const days = leaveDays(req.start, req.end);
    const left = balanceFor(data, req.employeeId, req.type);
    if (days > left) {
      return `Not enough balance: ${days} working days requested, ${left} ${req.type} days left.`;
    }
    update((d) => {
      d.leaves.push({
        id: `leave-${Date.now()}`,
        ...req,
        status: "pending",
        createdAt: todayIso(),
      });
      return d;
    });
    return null;
  }

  function decideLeave(id: string, status: "approved" | "declined") {
    update((d) => {
      const req = d.leaves.find((l) => l.id === id);
      if (!req) return d;
      req.status = status;
      const emp = d.employees.find((e) => e.id === req.employeeId);
      if (emp) {
        emp.timeline.push({
          date: todayIso(),
          text: `Leave ${status}: ${req.type}, ${req.start} to ${req.end}`,
        });
      }
      return d;
    });
  }

  function logTime(entry: { employeeId: string; date: string; hours: number; note: string }) {
    update((d) => {
      d.time.push({ id: `time-${Date.now()}`, ...entry });
      return d;
    });
  }

  function toggleDoc(empId: string, docId: string) {
    update((d) => {
      const emp = d.employees.find((e) => e.id === empId);
      if (!emp) return d;
      const doc = emp.documents.find((x) => x.id === docId);
      if (doc) doc.done = !doc.done;
      return d;
    });
  }

  function doReset() {
    if (!resetArmed) {
      setResetArmed(true);
      return;
    }
    setData(resetData());
    setResetArmed(false);
    setSelectedEmp(null);
    setScreen("home");
  }

  if (!data) {
    return (
      <main className="container py-5 text-center">
        <div className="spinner-border text-primary" role="status" aria-label="Loading" />
        <p className="mt-3 text-muted">Loading HCM…</p>
      </main>
    );
  }

  const pendingLeaves = data.leaves.filter((l) => l.status === "pending");
  const week = weekSummaryFor(data);
  const reminders = remindersFor(data);
  const selected = selectedEmp ? data.employees.find((e) => e.id === selectedEmp) : null;

  // Demo strip cards are computed from live state on every render, never
  // hard-coded — the strip can never disagree with the live totals.
  const stripCards = (() => {
    const first = data.employees[0];
    const liam = data.employees.find((e) => e.id === "emp-2") ?? first;
    const firstName = (n?: string) => (n ? n.split(" ")[0] : "New hire");
    const done = first ? first.documents.filter((d) => d.done).length : 0;
    const total = first ? first.documents.length : 0;
    const vacLeft = liam ? balanceFor(data, liam.id, "vacation") : 0;
    return [
      { t: `${firstName(first?.name)} joins`, b: `Onboarding: ${done} of ${total} done` },
      { t: `${firstName(liam?.name)}'s vacation`, b: `Approved — ${vacLeft} days left` },
      { t: "This week", b: `${week.totalHours} hours logged` },
    ];
  })();

  const filteredEmployees = data.employees.filter((e) => {
    const q = search.trim().toLowerCase();
    const matchQ = !q || e.name.toLowerCase().includes(q) || e.role.toLowerCase().includes(q);
    const matchD = deptFilter === "All" || e.department === deptFilter;
    return matchQ && matchD;
  });

  return (
    <main
      className="container py-3"
      style={{ maxWidth: 640, touchAction: "pan-y" }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
      onClickCapture={onClickCapture}
    >
      <div data-testid="demo-banner" className="alert alert-info py-2 small mb-3" role="note">
        Demo data — synthetic employees only. No real employee information.
        Payroll lives in Accounting &amp; Payroll, not here.
      </div>

      <header className="d-flex justify-content-between align-items-start mb-2">
        <div>
          <h1 className="h4 mb-0">HCM</h1>
          <p className="text-muted small mb-0">People, leave &amp; time — in 3 steps.</p>
        </div>
        <button
          type="button"
          data-testid="reset-demo"
          className="btn btn-sm btn-outline-secondary"
          onClick={doReset}
        >
          {resetArmed ? "Tap again to confirm reset" : "Reset demo"}
        </button>
      </header>

      {/* Stepper */}
      <div data-testid="stepper" className="d-flex gap-2 mb-3" aria-label="Steps">
        {STEPS.map((s) => (
          <button
            key={s.n}
            type="button"
            data-testid={`stepper-${s.n}`}
            className={`btn btn-sm flex-fill ${openStep === s.n ? "btn-primary" : "btn-outline-primary"}`}
            onClick={() => {
              setOpenStep(s.n);
              setScreen("home");
            }}
          >
            {s.n}. {s.title}
          </button>
        ))}
      </div>

      {screen === "home" && (
        <div className="step-enter">
          {/* Step cards */}
          <div className="d-grid gap-3 mb-3">
            {STEPS.map((s) => (
              <div
                key={s.n}
                data-testid={`step-card-${s.n}`}
                className={`step-card ${openStep === s.n ? "open" : ""}`}
                role="button"
                tabIndex={0}
                onClick={() => setOpenStep(openStep === s.n ? null : s.n)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") setOpenStep(openStep === s.n ? null : s.n);
                }}
                style={{ minHeight: 132 }}
              >
                <div className="step-photo" style={{ backgroundImage: `url(${s.img})` }} />
                <div className="step-scrim" />
                <div className="step-body p-3">
                  <span className="step-num">{s.n}</span>
                  <h2 className="h5 mt-2 mb-0">{s.title}</h2>
                  <p className="step-sub small mb-0">{s.sub}</p>
                </div>
              </div>
            ))}
          </div>

          {/* Step panels */}
          {openStep === 1 && (
            <div className="step-enter">
              <AddEmployeeForm onAdd={addEmployee} />
              <button type="button" data-testid="step-next-1" className="btn btn-outline-primary w-100 mb-3" onClick={() => setOpenStep(2)}>
                Next: Manage leave →
              </button>
            </div>
          )}
          {openStep === 2 && (
            <div className="step-enter">
              <LeaveForm data={data} onSubmit={submitLeave} />
              <button type="button" data-testid="step-next-2" className="btn btn-outline-primary w-100 mb-3" onClick={() => setOpenStep(3)}>
                Next: Track time →
              </button>
            </div>
          )}
          {openStep === 3 && (
            <div className="step-enter">
              <TimeForm data={data} onSubmit={logTime} />
              <div data-testid="week-summary" className="card p-3 mb-3">
                <h5 className="mb-1">This week</h5>
                <p className="mb-1 small text-muted">{week.weekLabel}</p>
                <p className="mb-0">
                  <b>{week.totalHours} hours</b> logged over {week.daysLogged} day{week.daysLogged === 1 ? "" : "s"}.
                </p>
                {week.byEmployee.map((r) => (
                  <div key={r.employeeId} className="d-flex justify-content-between small">
                    <span>{r.name}</span>
                    <b>{r.hours}h</b>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Looping demo strip — how it works */}
          <div className="mb-3">
            <p className="small text-muted mb-1">How it works</p>
            <div data-testid="demo-strip" className="demo-strip" aria-label="Demo preview">
              <div className="demo-strip-track">
                {[...stripCards, ...stripCards].map((c, i) => (
                  <div key={i} className="demo-strip-card">
                    <b>{c.t}</b>
                    <div>{c.b}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Dashboard counts */}
          <div className="row g-2 mb-3" data-testid="dashboard-counts">
            <div className="col-4">
              <div className="card p-2 text-center">
                <div className="h5 mb-0">{data.employees.length}</div>
                <div className="small text-muted">Employees</div>
              </div>
            </div>
            <div className="col-4">
              <div className="card p-2 text-center">
                <div className="h5 mb-0">{pendingLeaves.length}</div>
                <div className="small text-muted">Leave to approve</div>
              </div>
            </div>
            <div className="col-4">
              <div className="card p-2 text-center">
                <div className="h5 mb-0">{week.totalHours}h</div>
                <div className="small text-muted">Hours this week</div>
              </div>
            </div>
          </div>

          {/* Reminders */}
          <div className="card p-3 mb-3" data-testid="reminders">
            <h5 className="mb-2">Reminders</h5>
            {reminders.length === 0 ? (
              <p className="text-muted small mb-0">Nothing needs attention.</p>
            ) : (
              <ul className="mb-0 ps-3">
                {reminders.map((r) => (
                  <li key={r.id} className="small mb-1">{r.text}</li>
                ))}
              </ul>
            )}
          </div>

          {/* Payroll summary — links out, never rebuilt here */}
          <div className="card p-3 mb-3" data-testid="payroll-card">
            <h5 className="mb-1">Payroll</h5>
            <p className="small text-muted mb-2">
              Payroll lives in Accounting &amp; Payroll — HCM only links there, it never runs pay.
            </p>
            <a
              data-testid="payroll-link"
              className="btn btn-outline-primary btn-sm"
              href={PAYROLL_URL}
              target="_blank"
              rel="noreferrer"
            >
              Open Accounting &amp; Payroll →
            </a>
          </div>

          <p className="swipe-hint">Swipe left or right to move between Home, Directory, Leave and Time.</p>
        </div>
      )}

      {screen === "directory" && !selected && (
        <div className="step-enter">
          <h2 className="h5">Employee directory</h2>
          <input
            data-testid="directory-search"
            className="form-control mb-2"
            placeholder="Search name or role…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <div className="d-flex flex-wrap gap-1 mb-3">
            {["All", ...DEPARTMENTS].map((d) => (
              <button
                key={d}
                type="button"
                data-testid={`dept-filter-${d}`}
                className={`btn btn-sm ${deptFilter === d ? "btn-primary" : "btn-outline-secondary"}`}
                onClick={() => setDeptFilter(d)}
              >
                {d}
              </button>
            ))}
          </div>
          <div className="d-grid gap-2" data-testid="employee-list">
            {filteredEmployees.map((e) => (
              <button
                key={e.id}
                type="button"
                data-testid={`employee-row-${e.id}`}
                className="card p-3 text-start"
                onClick={() => setSelectedEmp(e.id)}
              >
                <div className="d-flex align-items-center gap-2">
                  <span
                    className="rounded-circle text-white d-inline-flex align-items-center justify-content-center"
                    style={{ width: 40, height: 40, background: "#4f46e5", fontWeight: 700 }}
                    aria-hidden="true"
                  >
                    {initials(e.name)}
                  </span>
                  <span>
                    <b>{e.name}</b>
                    <br />
                    <span className="small text-muted">{e.role} · {e.department}</span>
                  </span>
                </div>
                <span className="small text-muted mt-1">Started {pretty(e.startDate)}</span>
              </button>
            ))}
            {filteredEmployees.length === 0 && (
              <p className="text-muted">No employees match.</p>
            )}
          </div>
          <button type="button" data-testid="nav-next-directory" className="btn btn-outline-primary w-100 mt-3" onClick={() => goScreen("leave")}>
            Next: Manage leave →
          </button>
        </div>
      )}

      {screen === "directory" && selected && (
        <div className="step-enter" data-testid="employee-profile">
          <button type="button" data-testid="profile-back" className="btn btn-sm btn-outline-secondary mb-2" onClick={() => setSelectedEmp(null)}>
            ← Back to directory
          </button>
          <div className="card p-3 mb-3">
            <div className="d-flex align-items-center gap-2 mb-2">
              <span
                className="rounded-circle text-white d-inline-flex align-items-center justify-content-center"
                style={{ width: 48, height: 48, background: "#4f46e5", fontWeight: 700 }}
                aria-hidden="true"
              >
                {initials(selected.name)}
              </span>
              <span>
                <h2 className="h5 mb-0">{selected.name}</h2>
                <span className="small text-muted">{selected.role} · {selected.department}</span>
              </span>
            </div>
            <p className="small mb-1">Email: {selected.email}</p>
            <p className="small mb-1">Phone: {selected.phone}</p>
            <p className="small mb-1">Started: {pretty(selected.startDate)}</p>
            <p className="small mb-0">Manager: {selected.manager}</p>
          </div>

          <div className="card p-3 mb-3">
            <h5 className="mb-1">Onboarding checklist</h5>
            {(() => {
              const done = selected.documents.filter((d) => d.done).length;
              const pct = Math.round((done / selected.documents.length) * 100);
              return (
                <>
                  <p className="small text-muted mb-2" data-testid="onboard-progress">
                    {done} of {selected.documents.length} done — {pct}%
                  </p>
                  <div className="progress mb-3" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
                    <div className="progress-bar" style={{ width: `${pct}%` }} />
                  </div>
                </>
              );
            })()}
            {selected.documents.map((doc) => (
              <div key={doc.id} className="form-check">
                <input
                  className="form-check-input"
                  type="checkbox"
                  id={`doc-${selected.id}-${doc.id}`}
                  data-testid={`onboard-item-${selected.id}-${doc.id}`}
                  checked={doc.done}
                  onChange={() => toggleDoc(selected.id, doc.id)}
                />
                <label className="form-check-label" htmlFor={`doc-${selected.id}-${doc.id}`}>{doc.label}</label>
              </div>
            ))}
          </div>

          <div className="card p-3 mb-3">
            <h5 className="mb-2">Leave balances</h5>
            {LEAVE_TYPES.map((t) => (
              <div key={t.id} className="d-flex justify-content-between small">
                <span>{t.label}</span>
                <b data-testid={`balance-${selected.id}-${t.id}`}>
                  {balanceFor(data, selected.id, t.id)} of {ANNUAL_ALLOWANCE[t.id]} days left
                </b>
              </div>
            ))}
          </div>

          <div className="card p-3 mb-3">
            <h5 className="mb-2">Timeline</h5>
            {selected.timeline.length === 0 ? (
              <p className="small text-muted mb-0">Nothing yet.</p>
            ) : (
              <ul className="mb-0 ps-3">
                {selected.timeline.map((ev, i) => (
                  <li key={i} className="small mb-1">
                    {pretty(ev.date)} — {ev.text}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      {screen === "leave" && (
        <div className="step-enter">
          <h2 className="h5">Manage leave</h2>
          <LeaveForm data={data} onSubmit={submitLeave} />

          <div className="card p-3 mb-3" data-testid="leave-pending-list">
            <h5 className="mb-2">Waiting for approval</h5>
            {pendingLeaves.length === 0 ? (
              <p className="text-muted small mb-0">Nothing waiting.</p>
            ) : (
              pendingLeaves.map((l) => {
                const emp = data.employees.find((e) => e.id === l.employeeId);
                return (
                  <div key={l.id} data-testid={`leave-pending-${l.id}`} className="border rounded p-2 mb-2">
                    <div className="small">
                      <b>{emp ? emp.name : "Unknown"}</b> — {l.type}, {pretty(l.start)} to {pretty(l.end)}
                      <br />
                      <span className="text-muted">{l.reason} · {leaveDays(l.start, l.end)} working days</span>
                    </div>
                    <div className="d-flex gap-2 mt-2">
                      <button type="button" data-testid={`leave-approve-${l.id}`} className="btn btn-sm btn-success" onClick={() => decideLeave(l.id, "approved")}>
                        Approve
                      </button>
                      <button type="button" data-testid={`leave-decline-${l.id}`} className="btn btn-sm btn-outline-danger" onClick={() => decideLeave(l.id, "declined")}>
                        Decline
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <div className="card p-3 mb-3">
            <div className="d-flex justify-content-between align-items-center mb-2">
              <h5 className="mb-0">Team calendar</h5>
              <div className="d-flex gap-1">
                <button
                  type="button"
                  data-testid="cal-prev"
                  className="btn btn-sm btn-outline-secondary"
                  aria-label="Previous month"
                  onClick={() => setCalMonth(new Date(calMonth.getFullYear(), calMonth.getMonth() - 1, 1))}
                >
                  ←
                </button>
                <button
                  type="button"
                  data-testid="cal-next"
                  className="btn btn-sm btn-outline-secondary"
                  aria-label="Next month"
                  onClick={() => setCalMonth(new Date(calMonth.getFullYear(), calMonth.getMonth() + 1, 1))}
                >
                  →
                </button>
              </div>
            </div>
            <p className="small text-muted mb-2" data-testid="cal-month-label">
              {calMonth.toLocaleDateString("en-CA", { month: "long", year: "numeric" })}
            </p>
            {(() => {
              const y = calMonth.getFullYear();
              const m = calMonth.getMonth();
              const first = new Date(y, m, 1);
              const daysInMonth = new Date(y, m + 1, 0).getDate();
              const lead = (first.getDay() + 6) % 7; // Monday-first
              const cells: (number | null)[] = [...Array<null>(lead).fill(null)];
              for (let d = 1; d <= daysInMonth; d++) cells.push(d);
              const approved = data.leaves.filter((l) => l.status === "approved");
              const offOn = (day: number) => {
                const dstr = iso(new Date(y, m, day));
                return approved.filter((l) => l.start <= dstr && dstr <= l.end);
              };
              return (
                <div data-testid="team-calendar">
                  <div className="d-grid" style={{ gridTemplateColumns: "repeat(7, 1fr)", gap: 2 }}>
                    {["M", "T", "W", "T", "F", "S", "S"].map((dow, i) => (
                      <div key={i} className="text-center small text-muted fw-bold">{dow}</div>
                    ))}
                    {cells.map((day, i) =>
                      day === null ? (
                        <div key={i} />
                      ) : (
                        <div
                          key={i}
                          data-testid={`cal-day-${day}`}
                          className="border rounded text-center small py-1"
                          style={{ minHeight: 34, background: offOn(day).length > 0 ? "#e0e7ff" : "#fff" }}
                          title={offOn(day)
                            .map((l) => {
                              const emp = data.employees.find((e) => e.id === l.employeeId);
                              return `${emp ? emp.name : "?"} (${l.type})`;
                            })
                            .join(", ")}
                        >
                          {day}
                          {offOn(day).length > 0 && (
                            <div className="fw-bold" style={{ fontSize: "0.65rem", color: "#4f46e5" }}>
                              {offOn(day)
                                .map((l) => {
                                  const emp = data.employees.find((e) => e.id === l.employeeId);
                                  return emp ? initials(emp.name) : "?";
                                })
                                .join(" ")}
                            </div>
                          )}
                        </div>
                      ),
                    )}
                  </div>
                  <p className="small text-muted mt-2 mb-0">Shaded days: someone approved off.</p>
                </div>
              );
            })()}
          </div>

          <div className="card p-3 mb-3" data-testid="leave-balances">
            <h5 className="mb-2">Leave balances</h5>
            {data.employees.map((e) => (
              <div key={e.id} className="d-flex justify-content-between small border-bottom py-1">
                <span>{e.name}</span>
                <span>
                  Vac {balanceFor(data, e.id, "vacation")} · Sick {balanceFor(data, e.id, "sick")} · Pers{" "}
                  {balanceFor(data, e.id, "personal")}
                </span>
              </div>
            ))}
          </div>
          <button type="button" data-testid="nav-next-leave" className="btn btn-outline-primary w-100" onClick={() => goScreen("time")}>
            Next: Track time →
          </button>
        </div>
      )}

      {screen === "time" && (
        <div className="step-enter">
          <h2 className="h5">Track time</h2>
          <TimeForm data={data} onSubmit={logTime} />
          <div data-testid="week-summary" className="card p-3 mb-3">
            <h5 className="mb-1">This week</h5>
            <p className="mb-1 small text-muted">{week.weekLabel}</p>
            <p className="mb-0">
              <b>{week.totalHours} hours</b> logged over {week.daysLogged} day{week.daysLogged === 1 ? "" : "s"}.
            </p>
            {week.byEmployee.map((r) => (
              <div key={r.employeeId} className="d-flex justify-content-between small">
                <span>{r.name}</span>
                <b>{r.hours}h</b>
              </div>
            ))}
          </div>
          <div className="card p-3 mb-3" data-testid="recent-entries">
            <h5 className="mb-2">Recent entries</h5>
            {[...data.time]
              .sort((a, b) => (a.date < b.date ? 1 : -1))
              .slice(0, 8)
              .map((t) => {
                const emp = data.employees.find((e) => e.id === t.employeeId);
                return (
                  <div key={t.id} className="d-flex justify-content-between small border-bottom py-1">
                    <span>
                      {emp ? emp.name : "?"} · {pretty(t.date)} · {t.note}
                    </span>
                    <b>{t.hours}h</b>
                  </div>
                );
              })}
          </div>
        </div>
      )}

      {/* Bottom nav */}
      <nav className="bottom-nav" aria-label="Main">
        {(
          [
            ["home", "Home"],
            ["directory", "Directory"],
            ["leave", "Leave"],
            ["time", "Time"],
          ] as [Screen, string][]
        ).map(([s, label]) => (
          <button
            key={s}
            type="button"
            data-testid={`nav-${s}`}
            className={screen === s ? "active" : ""}
            aria-current={screen === s ? "page" : undefined}
            onClick={() => goScreen(s)}
          >
            {label}
          </button>
        ))}
      </nav>
    </main>
  );
}
