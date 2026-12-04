"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Employee, HcmData, LeaveType, Role, Screen } from "../lib/types";
import {
  ANNUAL_ALLOWANCE,
  CARE_HANDOVER_URL,
  DEPARTMENTS,
  LEAVE_TYPES,
  PAYROLL_URL,
  ROLES,
} from "../lib/types";
import {
  ROLE_CAPS,
  absentToday,
  attendanceExceptions,
  balanceFor,
  canApprove,
  canEdit,
  canManage,
  daysBetween,
  expiringDocs,
  leaveDays,
  loadData,
  logAudit,
  missingDocsList,
  payrollPrep,
  pushNotification,
  remindersFor,
  resetData,
  runAutomation,
  saveData,
  weekSummaryFor,
  type Reminder,
} from "../lib/store";
import { answerAssistant, ASSISTANT_CHIPS, type AssistantAction } from "../lib/assistant";
import { iso, todayIso } from "../lib/seed";
import { leaveRange, prettyDate } from "../lib/format";

const NAV_ORDER: Screen[] = [
  "overview",
  "employees",
  "leave",
  "time",
  "tasks",
  "documents",
  "reports",
  "assistant",
  "settings",
];

const NAV_LABELS: Record<Screen, string> = {
  overview: "Overview",
  employees: "Employees",
  leave: "Leave",
  time: "Time",
  tasks: "Tasks",
  documents: "Documents",
  reports: "Reports",
  assistant: "Assistant",
  settings: "Settings",
};

const STEPS = [
  { n: 1, title: "Add employee", sub: "Profile, role & onboarding", img: "/steps/step1.jpg", screen: "overview" as Screen },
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

function roleLabel(role: Role): string {
  return ROLES.find((r) => r.id === role)?.label ?? "Owner";
}

/* ---------------- Add employee form (Step 1) ---------------- */

function AddEmployeeForm({
  onAdd,
}: {
  onAdd: (emp: Omit<Employee, "id" | "documents" | "credentials" | "timeline">) => void;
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
    setMsg(`Added ${name.trim()} — onboarding checklist created with due dates.`);
    setName("");
    setRole("");
    setEmail("");
    setPhone("");
  }

  return (
    <form data-testid="add-employee-form" onSubmit={submit} className="card p-3 mb-3">
      <h5 className="mb-1">Add employee</h5>
      <p className="text-muted small mb-3">A new profile with an onboarding checklist — due dates and owners assigned automatically.</p>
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

/* ---------------- Edit employee form (profile) ---------------- */

function EditEmployeeForm({
  emp,
  onSave,
  onCancel,
}: {
  emp: Employee;
  onSave: (patch: { name: string; role: string; department: string; email: string; phone: string; manager: string }) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState(emp.name);
  const [role, setRole] = useState(emp.role);
  const [dept, setDept] = useState(emp.department);
  const [email, setEmail] = useState(emp.email);
  const [phone, setPhone] = useState(emp.phone);
  const [manager, setManager] = useState(emp.manager);
  const [msg, setMsg] = useState("");

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || !role.trim()) {
      setMsg("Name and role are required.");
      return;
    }
    onSave({ name: name.trim(), role: role.trim(), department: dept, email: email.trim(), phone: phone.trim(), manager: manager.trim() || "—" });
  }

  return (
    <form data-testid="edit-employee-form" onSubmit={submit} className="card p-3 mb-3">
      <h5 className="mb-3">Edit {emp.name}</h5>
      <div className="mb-2">
        <label className="form-label small mb-1" htmlFor="edit-name">Full name</label>
        <input id="edit-name" data-testid="edit-name" className="form-control" value={name} onChange={(e) => setName(e.target.value)} />
      </div>
      <div className="mb-2">
        <label className="form-label small mb-1" htmlFor="edit-role">Role</label>
        <input id="edit-role" data-testid="edit-role" className="form-control" value={role} onChange={(e) => setRole(e.target.value)} />
      </div>
      <div className="row">
        <div className="col-6 mb-2">
          <label className="form-label small mb-1" htmlFor="edit-dept">Department</label>
          <select id="edit-dept" data-testid="edit-dept" className="form-select" value={dept} onChange={(e) => setDept(e.target.value)}>
            {DEPARTMENTS.map((d) => (
              <option key={d} value={d}>{d}</option>
            ))}
          </select>
        </div>
        <div className="col-6 mb-2">
          <label className="form-label small mb-1" htmlFor="edit-manager">Manager</label>
          <input id="edit-manager" data-testid="edit-manager" className="form-control" value={manager} onChange={(e) => setManager(e.target.value)} />
        </div>
      </div>
      <div className="mb-2">
        <label className="form-label small mb-1" htmlFor="edit-email">Email</label>
        <input id="edit-email" data-testid="edit-email" type="email" className="form-control" value={email} onChange={(e) => setEmail(e.target.value)} />
      </div>
      <div className="mb-3">
        <label className="form-label small mb-1" htmlFor="edit-phone">Phone</label>
        <input id="edit-phone" data-testid="edit-phone" className="form-control" value={phone} onChange={(e) => setPhone(e.target.value)} />
      </div>
      <div className="d-flex gap-2">
        <button type="submit" data-testid="edit-save" className="btn btn-primary flex-fill">Save changes</button>
        <button type="button" data-testid="edit-cancel" className="btn btn-outline-secondary" onClick={onCancel}>Cancel</button>
      </div>
      {msg && (
        <div data-testid="edit-error" className="alert alert-danger mt-3 mb-0 py-2" role="alert">{msg}</div>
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
  // Single template string: JSX collapses whitespace around expressions,
  // which is how "1working day· balance left:15days" happened before.
  const preview = `${days} working day${days === 1 ? "" : "s"} · balance left: ${balance} days`;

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
      <p className="small text-muted mb-2" data-testid="leave-days-preview">{preview}</p>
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

/* ---------------- Add company document form ---------------- */

function AddDocForm({ onAdd }: { onAdd: (doc: { name: string; category: string; owner: string; expires: string | null }) => void }) {
  const [name, setName] = useState("");
  const [category, setCategory] = useState("Compliance");
  const [owner, setOwner] = useState("Owner");
  const [expires, setExpires] = useState("");
  const [msg, setMsg] = useState("");

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      setMsg("A document name is required.");
      return;
    }
    onAdd({ name: name.trim(), category, owner, expires: expires || null });
    setMsg(`Added ${name.trim()}.`);
    setName("");
    setExpires("");
  }

  return (
    <form data-testid="doc-add-form" onSubmit={submit} className="card p-3 mb-3">
      <h5 className="mb-1">Add a document</h5>
      <p className="text-muted small mb-3">Company documents with expiry dates get reminders automatically.</p>
      <div className="mb-2">
        <label className="form-label small mb-1" htmlFor="doc-name">Document name</label>
        <input id="doc-name" data-testid="doc-name" className="form-control" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. WSIB certificate" />
      </div>
      <div className="row">
        <div className="col-6 mb-2">
          <label className="form-label small mb-1" htmlFor="doc-category">Category</label>
          <select id="doc-category" data-testid="doc-category" className="form-select" value={category} onChange={(e) => setCategory(e.target.value)}>
            {["Compliance", "Insurance", "Policy", "Safety", "Other"].map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>
        <div className="col-6 mb-2">
          <label className="form-label small mb-1" htmlFor="doc-owner">Owner</label>
          <input id="doc-owner" data-testid="doc-owner" className="form-control" value={owner} onChange={(e) => setOwner(e.target.value)} />
        </div>
      </div>
      <div className="mb-3">
        <label className="form-label small mb-1" htmlFor="doc-expires">Expires (leave blank for no expiry)</label>
        <input id="doc-expires" data-testid="doc-expires" type="date" className="form-control" value={expires} onChange={(e) => setExpires(e.target.value)} />
      </div>
      <button type="submit" data-testid="doc-add" className="btn btn-primary w-100">Add document</button>
      {msg && (
        <div data-testid="doc-added" className="alert alert-success mt-3 mb-0 py-2" role="status">{msg}</div>
      )}
    </form>
  );
}

/* ---------------- Main app ---------------- */

interface AssistantMsg {
  role: "user" | "assistant";
  text: string;
  actions: AssistantAction[];
}

export default function HcmApp() {
  const [data, setData] = useState<HcmData | null>(null);
  const [screen, setScreen] = useState<Screen>("overview");
  const [openStep, setOpenStep] = useState<number | null>(1);
  const [selectedEmp, setSelectedEmp] = useState<string | null>(null);
  const [editingEmp, setEditingEmp] = useState<string | null>(null);
  const [deptFilter, setDeptFilter] = useState("All");
  const [search, setSearch] = useState("");
  const [calMonth, setCalMonth] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const [resetArmed, setResetArmed] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [toast, setToast] = useState("");
  const [assistantQ, setAssistantQ] = useState("");
  const [assistantMsgs, setAssistantMsgs] = useState<AssistantMsg[]>([]);
  // Swipe tracking (unified Pointer Events — same pattern as the CRM fix):
  const swipe = useRef<{ x: number; y: number; id: number; moved: boolean } | null>(null);
  const pdPoint = useRef<{ x: number; y: number; time: number }>({ x: 0, y: 0, time: 0 });

  useEffect(() => {
    const d = loadData();
    const before = d.notifications.map((n) => n.id).join(",");
    runAutomation(d);
    if (d.notifications.map((n) => n.id).join(",") !== before) saveData(d);
    setData(d);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 5000);
    return () => clearTimeout(t);
  }, [toast]);

  const role: Role = data?.settings.role ?? "owner";
  const actor = roleLabel(role);

  const update = useCallback(
    (fn: (d: HcmData) => HcmData, audit?: { action: string; detail: string }) => {
      setData((prev) => {
        if (!prev) return prev;
        const next = fn(structuredClone(prev));
        if (audit) logAudit(next, roleLabel(next.settings.role), audit.action, audit.detail);
        saveData(next);
        return next;
      });
    },
    [],
  );

  const goScreen = useCallback((s: Screen) => {
    setScreen(s);
    setSelectedEmp(null);
    setEditingEmp(null);
    setMoreOpen(false);
    setNotifOpen(false);
    window.scrollTo({ top: 0 });
  }, []);

  // Swipe across all nine screens (unified Pointer Events).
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
      document.body.style.userSelect = "none";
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
    const idx = NAV_ORDER.indexOf(screen);
    if (dx < 0 && idx < NAV_ORDER.length - 1) goScreen(NAV_ORDER[idx + 1]);
    if (dx > 0 && idx > 0) goScreen(NAV_ORDER[idx - 1]);
  }
  function onPointerUp(e: React.PointerEvent) {
    endSwipe(e, false);
  }
  function onPointerCancel(e: React.PointerEvent) {
    endSwipe(e, true);
  }
  // Drag-end click filter (positional, not time-based): a drag ends with a
  // click at the release point; ignore it. A real tap's click lands at
  // (nearly) the pointerdown point, so it always passes.
  function onClickCapture(e: React.MouseEvent) {
    if (e.clientX === 0 && e.clientY === 0) return;
    const pd = pdPoint.current;
    if (Date.now() - pd.time < 1000 && Math.hypot(e.clientX - pd.x, e.clientY - pd.y) > 30) {
      e.preventDefault();
      e.stopPropagation();
    }
  }

  /* ----- Mutations (all log to audit where they change state) ----- */

  function addEmployee(emp: Omit<Employee, "id" | "documents" | "credentials" | "timeline">) {
    update(
      (d) => {
        const id = `emp-${Date.now()}`;
        const start = new Date(emp.startDate + "T00:00:00");
        d.employees.push({
          ...emp,
          id,
          documents: [
            { id: "offer", label: "Offer letter signed", done: false, dueDate: iso(start), owner: "HR" },
            { id: "id-docs", label: "ID & work documents", done: false, dueDate: iso(new Date(start.getTime() + 3 * 86400000)), owner: "HR" },
            { id: "payroll", label: "Payroll & bank details", done: false, dueDate: iso(new Date(start.getTime() + 5 * 86400000)), owner: "Finance" },
            { id: "laptop", label: "Laptop & accounts set up", done: false, dueDate: iso(new Date(start.getTime() + 7 * 86400000)), owner: "IT" },
            { id: "training", label: "Welcome training", done: false, dueDate: iso(new Date(start.getTime() + 14 * 86400000)), owner: "Manager" },
            { id: "buddy", label: "Buddy intro", done: false, dueDate: iso(new Date(start.getTime() + 21 * 86400000)), owner: "Buddy" },
          ],
          credentials: [],
          timeline: [{ date: todayIso(), text: `Joined ${d.settings.companyName} as ${emp.role}` }],
        });
        pushNotification(
          d,
          `Onboarding started for ${emp.name} — 6 items assigned with due dates. HR has been asked for the documents.`,
          "action",
          { screen: "tasks", employeeId: id },
        );
        return d;
      },
      { action: "Employee added", detail: `${emp.name} — ${emp.role}, ${emp.department}` },
    );
  }

  function saveEmployeeEdit(
    empId: string,
    patch: { name: string; role: string; department: string; email: string; phone: string; manager: string },
  ) {
    update(
      (d) => {
        const emp = d.employees.find((e) => e.id === empId);
        if (!emp) return d;
        const before = `${emp.name} — ${emp.role}`;
        Object.assign(emp, patch);
        emp.timeline.push({ date: todayIso(), text: `Profile updated (${before} → ${patch.name} — ${patch.role})` });
        return d;
      },
      { action: "Profile updated", detail: `${patch.name} — ${patch.role}` },
    );
    setEditingEmp(null);
    setToast("Profile saved.");
  }

  function submitLeave(req: { employeeId: string; type: LeaveType; start: string; end: string; reason: string }): string | null {
    if (!data) return "Loading…";
    const days = leaveDays(req.start, req.end);
    const left = balanceFor(data, req.employeeId, req.type);
    if (days > left) {
      return `Not enough balance: ${days} working days requested, ${left} ${req.type} days left.`;
    }
    const empName = data.employees.find((e) => e.id === req.employeeId)?.name ?? "Unknown";
    update(
      (d) => {
        d.leaves.push({ id: `leave-${Date.now()}`, ...req, status: "pending", createdAt: todayIso() });
        return d;
      },
      { action: "Leave requested", detail: `${empName} — ${req.type}, ${leaveRange(req.start, req.end)}` },
    );
    return null;
  }

  function decideLeave(id: string, status: "approved" | "declined") {
    if (!data) return;
    const req = data.leaves.find((l) => l.id === id);
    const emp = req ? data.employees.find((e) => e.id === req.employeeId) : undefined;
    update(
      (d) => {
        const r = d.leaves.find((l) => l.id === id);
        if (!r) return d;
        r.status = status;
        const e = d.employees.find((x) => x.id === r.employeeId);
        if (e) {
          e.timeline.push({ date: todayIso(), text: `Leave ${status}: ${r.type}, ${leaveRange(r.start, r.end)}` });
        }
        pushNotification(
          d,
          `Leave ${status}: ${e ? e.name : "Unknown"} — ${r.type}, ${leaveRange(r.start, r.end)}.`,
          "info",
          { screen: "leave", employeeId: r.employeeId, leaveId: r.id },
        );
        return d;
      },
      { action: `Leave ${status}`, detail: `${emp ? emp.name : "Unknown"} — ${req ? req.type : ""}, ${req ? leaveRange(req.start, req.end) : ""}` },
    );
  }

  function logTime(entry: { employeeId: string; date: string; hours: number; note: string }) {
    update((d) => {
      d.time.push({ id: `time-${Date.now()}`, ...entry });
      return d;
    });
  }

  function toggleDoc(empId: string, docId: string) {
    if (!data) return;
    const emp = data.employees.find((e) => e.id === empId);
    const doc = emp?.documents.find((x) => x.id === docId);
    update(
      (d) => {
        const e = d.employees.find((x) => x.id === empId);
        if (!e) return d;
        const docx = e.documents.find((x) => x.id === docId);
        if (docx) docx.done = !docx.done;
        return d;
      },
      { action: "Onboarding item updated", detail: `${emp ? emp.name : "?"} — "${doc ? doc.label : docId}" ${doc && !doc.done ? "completed" : "reopened"}` },
    );
  }

  /** Send document reminders to everyone missing onboarding items. */
  function sendDocReminders() {
    if (!data) return 0;
    const missing = missingDocsList(data);
    if (missing.length === 0) {
      setToast("Nobody is missing documents.");
      return 0;
    }
    update(
      (d) => {
        for (const m of missing) {
          const emp = d.employees.find((e) => e.id === m.employeeId);
          if (!emp) continue;
          emp.lastReminderSent = todayIso();
          pushNotification(
            d,
            `Reminder sent to ${m.name}: ${m.missing.length} onboarding item${m.missing.length === 1 ? "" : "s"} still missing (${m.missing.join(", ")}).`,
            "action",
            { screen: "tasks", employeeId: m.employeeId },
          );
        }
        return d;
      },
      { action: "Document reminders sent", detail: `${missing.length} ${missing.length === 1 ? "person" : "people"}: ${missing.map((m) => m.name).join(", ")}` },
    );
    setToast(`Reminders sent to ${missing.length} ${missing.length === 1 ? "person" : "people"}.`);
    return missing.length;
  }

  function dismissReminder(id: string) {
    update(
      (d) => {
        if (!d.dismissedReminders.includes(id)) d.dismissedReminders.push(id);
        return d;
      },
      { action: "Reminder dismissed", detail: id },
    );
  }

  function markAllRead() {
    update((d) => {
      for (const n of d.notifications) n.read = true;
      return d;
    });
  }

  function addCompanyDoc(doc: { name: string; category: string; owner: string; expires: string | null }) {
    update(
      (d) => {
        d.docs.push({ id: `doc-${Date.now()}`, ...doc });
        return d;
      },
      { action: "Document added", detail: `${doc.name} (${doc.category})` },
    );
  }

  function clockIn(empId: string) {
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, "0");
    const mm = String(now.getMinutes()).padStart(2, "0");
    const name = data?.employees.find((e) => e.id === empId)?.name ?? "?";
    update(
      (d) => {
        d.clockIns.push({ id: `clock-${Date.now()}`, employeeId: empId, date: todayIso(), inTime: `${hh}:${mm}`, outTime: null });
        return d;
      },
      { action: "Clocked in", detail: `${name} at ${hh}:${mm}` },
    );
    setToast(`${name} clocked in at ${hh}:${mm}.`);
  }

  function clockOut(clockId: string) {
    if (!data) return;
    const rec = data.clockIns.find((c) => c.id === clockId);
    if (!rec) return;
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, "0");
    const mm = String(now.getMinutes()).padStart(2, "0");
    const [inH, inM] = rec.inTime.split(":").map(Number);
    const minutes = Math.max(0, now.getHours() * 60 + now.getMinutes() - (inH * 60 + inM));
    const hours = Math.max(0.5, Math.round(minutes / 30) / 2);
    const name = data.employees.find((e) => e.id === rec.employeeId)?.name ?? "?";
    update(
      (d) => {
        const r = d.clockIns.find((c) => c.id === clockId);
        if (!r) return d;
        r.outTime = `${hh}:${mm}`;
        d.time.push({ id: `time-${Date.now()}`, employeeId: r.employeeId, date: r.date, hours, note: `Clocked ${r.inTime}–${hh}:${mm}` });
        return d;
      },
      { action: "Clocked out", detail: `${name} at ${hh}:${mm} — ${hours}h logged` },
    );
    setToast(`${name} clocked out — ${hours}h logged.`);
  }

  function setRole(next: Role) {
    update((d) => {
      d.settings.role = next;
      return d;
    });
    setToast(`Viewing as ${roleLabel(next)}.`);
  }

  function setIndustryMode(mode: "general" | "care-home") {
    update(
      (d) => {
        d.settings.industryMode = mode;
        return d;
      },
      { action: "Industry mode changed", detail: mode === "care-home" ? "Care homes" : "General" },
    );
    setToast(mode === "care-home" ? "Care-home mode on — credentials and shift coverage are now tracked." : "General mode on.");
  }

  function setCompanyName(name: string) {
    update(
      (d) => {
        d.settings.companyName = name;
        return d;
      },
      { action: "Company name changed", detail: name },
    );
  }

  function markCoverArranged(leaveId: string) {
    if (!data) return;
    const req = data.leaves.find((l) => l.id === leaveId);
    const emp = req ? data.employees.find((e) => e.id === req.employeeId) : undefined;
    update(
      (d) => {
        pushNotification(d, `Cover arranged for ${emp ? emp.name : "Unknown"}'s leave (${req ? leaveRange(req.start, req.end) : ""}).`, "info", { screen: "leave" });
        return d;
      },
      { action: "Cover arranged", detail: `${emp ? emp.name : "?"} — ${req ? leaveRange(req.start, req.end) : ""}` },
    );
    setToast("Cover marked as arranged.");
  }

  function doReset() {
    if (!resetArmed) {
      setResetArmed(true);
      return;
    }
    setData(resetData());
    setResetArmed(false);
    setSelectedEmp(null);
    setEditingEmp(null);
    setScreen("overview");
    setToast("Demo reset to the seed.");
  }

  function downloadCsv() {
    if (!data) return;
    const prep = payrollPrep(data);
    const blob = new Blob([prep.csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `hcm-payroll-prep-${todayIso()}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  /* ----- HR Assistant ----- */

  function askAssistant(question: string) {
    if (!data || !question.trim()) return;
    const answer = answerAssistant(data, question.trim());
    setAssistantMsgs((prev) => [...prev, { role: "user", text: question.trim(), actions: [] }, { role: "assistant", text: answer.text, actions: answer.actions }]);
    setAssistantQ("");
  }

  function runAssistantAction(action: AssistantAction) {
    if (action.id === "send-reminders") {
      const n = sendDocReminders();
      setAssistantMsgs((prev) => [
        ...prev,
        {
          role: "assistant",
          text: n > 0 ? `Done — reminders sent to ${n} ${n === 1 ? "person" : "people"}. Each one is logged in the audit trail.` : "Nobody is missing documents right now.",
          actions: [],
        },
      ]);
      return;
    }
    const target: Record<string, Screen> = {
      "go-overview": "overview",
      "go-employees": "employees",
      "go-leave": "leave",
      "go-time": "time",
      "go-tasks": "tasks",
      "go-reports": "reports",
    };
    const s = target[action.id];
    if (s) goScreen(s);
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
  const editing = editingEmp ? data.employees.find((e) => e.id === editingEmp) : null;
  const unreadCount = data.notifications.filter((n) => !n.read).length;
  const absent = absentToday(data);
  const exceptions = attendanceExceptions(data);
  const expiring = expiringDocs(data);
  const missingDocs = missingDocsList(data);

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

  const careHome = data.settings.industryMode === "care-home";

  function openReminder(r: Reminder) {
    if (r.employeeId && (r.targetScreen === "employees" || r.targetScreen === "tasks")) {
      setSelectedEmp(r.employeeId);
    }
    goScreen(r.targetScreen);
  }

  return (
    <main
      className="app-shell"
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

      <header className="d-flex justify-content-between align-items-start gap-2 mb-2">
        <div>
          <h1 className="h4 mb-0">HCM</h1>
          <p className="text-muted small mb-0">{data.settings.companyName} — People Operations Assistant.</p>
        </div>
        <div className="d-flex align-items-center gap-2">
          <div className="position-relative">
            <button
              type="button"
              data-testid="notifications-bell"
              className="btn btn-sm btn-outline-secondary position-relative"
              aria-label="Notifications"
              onClick={() => setNotifOpen(!notifOpen)}
            >
              🔔
              {unreadCount > 0 && (
                <span data-testid="notifications-count" className="position-absolute top-0 start-100 translate-middle badge rounded-pill bg-danger">
                  {unreadCount}
                </span>
              )}
            </button>
            {notifOpen && (
              <div data-testid="notifications-panel" className="notif-panel card p-2">
                <div className="d-flex justify-content-between align-items-center mb-1">
                  <b className="small">Notifications</b>
                  <button type="button" data-testid="notifications-read-all" className="btn btn-link btn-sm p-0" onClick={markAllRead}>
                    Mark all read
                  </button>
                </div>
                {data.notifications.length === 0 ? (
                  <p className="small text-muted mb-0">No notifications.</p>
                ) : (
                  data.notifications.slice(0, 10).map((n) => (
                    <button
                      key={n.id}
                      type="button"
                      data-testid={`notification-item-${n.id}`}
                      className={`notif-item text-start small ${n.read ? "text-muted" : ""}`}
                      onClick={() => {
                        if (n.targetScreen) {
                          if (n.targetEmployeeId) setSelectedEmp(n.targetEmployeeId);
                          goScreen(n.targetScreen);
                        }
                        setNotifOpen(false);
                      }}
                    >
                      {n.text}
                    </button>
                  ))
                )}
              </div>
            )}
          </div>
          <select
            data-testid="role-select"
            className="form-select form-select-sm"
            style={{ width: 128 }}
            value={role}
            aria-label="Viewing as role"
            onChange={(e) => setRole(e.target.value as Role)}
          >
            {ROLES.map((r) => (
              <option key={r.id} value={r.id}>{r.label}</option>
            ))}
          </select>
          {canManage(role) && (
            <button
              type="button"
              data-testid="reset-demo"
              className="btn btn-sm btn-outline-secondary"
              onClick={doReset}
            >
              {resetArmed ? "Tap again to confirm reset" : "Reset demo"}
            </button>
          )}
        </div>
      </header>

      {/* Desktop top nav (all nine sections) */}
      <nav data-testid="top-nav" className="top-nav d-none d-md-flex gap-1 mb-3" aria-label="Sections">
        {NAV_ORDER.map((s) => (
          <button
            key={s}
            type="button"
            data-testid={`topnav-${s}`}
            className={`btn btn-sm ${screen === s ? "btn-primary" : "btn-outline-secondary"}`}
            onClick={() => goScreen(s)}
          >
            {NAV_LABELS[s]}
          </button>
        ))}
      </nav>

      {/* Stepper (3-step flow) */}
      <div data-testid="stepper" className="d-flex gap-2 mb-3" aria-label="Steps">
        {STEPS.map((s) => (
          <button
            key={s.n}
            type="button"
            data-testid={`stepper-${s.n}`}
            className={`btn btn-sm flex-fill ${openStep === s.n ? "btn-primary" : "btn-outline-primary"}`}
            onClick={() => {
              setOpenStep(s.n);
              setScreen("overview");
            }}
          >
            {s.n}. {s.title}
          </button>
        ))}
      </div>

      {toast && (
        <div data-testid="status-toast" className="alert alert-success py-2 small" role="status">{toast}</div>
      )}

      {screen === "overview" && (
        <div className="step-enter">
          {/* Actionable Overview — the five questions, each with actions */}
          <div className="ov-grid mb-3">
            <div className="card p-3" data-testid="ov-active">
              <h6 className="mb-1">Active employees</h6>
              <p className="h4 mb-1">{data.employees.length} active</p>
              <p className="small text-muted mb-2">of {data.employees.length} people on file at {data.settings.companyName}.</p>
              <button type="button" data-testid="ov-active-link" className="btn btn-sm btn-outline-primary" onClick={() => goScreen("employees")}>
                Open directory →
              </button>
            </div>
            <div className="card p-3" data-testid="ov-absent">
              <h6 className="mb-1">Absent / on leave today</h6>
              {absent.length === 0 ? (
                <p className="mb-2">Nobody off today — the team is all in.</p>
              ) : (
                <ul className="mb-2 ps-3">
                  {absent.map((a) => (
                    <li key={a.employeeId} className="small">{a.name} — {a.type}</li>
                  ))}
                </ul>
              )}
              {careHome && absent.length > 0 && (
                <p className="small text-warning mb-2" data-testid="ov-coverage">
                  Care-home mode: cover is needed for {absent.length} {absent.length === 1 ? "person" : "people"} off today.
                </p>
              )}
              <button type="button" className="btn btn-sm btn-outline-primary" onClick={() => goScreen("leave")}>
                Open leave →
              </button>
            </div>
            <div className="card p-3" data-testid="ov-approvals">
              <h6 className="mb-1">Approvals waiting</h6>
              {pendingLeaves.length === 0 ? (
                <p className="mb-2">Nothing waiting for approval.</p>
              ) : (
                pendingLeaves.map((l) => {
                  const emp = data.employees.find((e) => e.id === l.employeeId);
                  return (
                    <div key={l.id} className="border rounded p-2 mb-2" data-testid={`ov-pending-${l.id}`}>
                      <div className="small">{`${emp ? emp.name : "Unknown"} — ${l.type}, ${leaveRange(l.start, l.end)}`}</div>
                      {canApprove(role) ? (
                        <div className="d-flex gap-2 mt-2">
                          <button type="button" data-testid={`ov-approve-${l.id}`} className="btn btn-sm btn-success" onClick={() => decideLeave(l.id, "approved")}>
                            Approve
                          </button>
                          <button type="button" data-testid={`ov-decline-${l.id}`} className="btn btn-sm btn-outline-danger" onClick={() => decideLeave(l.id, "declined")}>
                            Decline
                          </button>
                        </div>
                      ) : (
                        <p className="small text-muted mb-0 mt-1">Switch to Manager or Owner to approve.</p>
                      )}
                    </div>
                  );
                })
              )}
            </div>
            <div className="card p-3" data-testid="ov-docs">
              <h6 className="mb-1">Documents missing or expiring</h6>
              <p className="mb-1">
                <b>{missingDocs.length}</b> {missingDocs.length === 1 ? "person" : "people"} missing onboarding documents ·{" "}
                <b>{expiring.length}</b> company {expiring.length === 1 ? "document" : "documents"} expiring or expired.
              </p>
              {missingDocs.slice(0, 3).map((m) => (
                <p key={m.employeeId} className="small text-muted mb-0">{m.name} — {m.missing.length} missing</p>
              ))}
              <div className="d-flex gap-2 mt-2">
                <button type="button" data-testid="ov-send-reminders" className="btn btn-sm btn-primary" onClick={sendDocReminders} disabled={missingDocs.length === 0}>
                  Send reminders
                </button>
                <button type="button" className="btn btn-sm btn-outline-primary" onClick={() => goScreen("documents")}>
                  Documents →
                </button>
              </div>
            </div>
            <div className="card p-3" data-testid="ov-attention">
              <h6 className="mb-1">Needs attention today</h6>
              {reminders.length === 0 ? (
                <p className="mb-0">Nothing needs attention.</p>
              ) : (
                <ul className="mb-0 ps-3">
                  {reminders.slice(0, 6).map((r) => (
                    <li key={r.id} className="small mb-1">
                      <button type="button" className="btn btn-link btn-sm p-0 text-start" onClick={() => openReminder(r)}>
                        {r.text}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {exceptions.length > 0 && (
                <p className="small text-warning mt-2 mb-0" data-testid="ov-exceptions">
                  {exceptions.length} attendance exception{exceptions.length === 1 ? "" : "s"} — see Time.
                </p>
              )}
            </div>
          </div>

          {/* Step cards */}
          <div className="steps-grid mb-3">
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

          {/* Static demo strip — no scrolling, nothing clipped */}
          <div className="mb-3">
            <p className="small text-muted mb-1">How it works</p>
            <div data-testid="demo-strip" className="demo-strip-grid" aria-label="Demo preview">
              {stripCards.map((c, i) => (
                <div key={i} className="demo-strip-card">
                  <b>{c.t}</b>
                  <div>{c.b}</div>
                </div>
              ))}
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

          {/* Reminders — tappable rows with due date + dismiss */}
          <div className="card p-3 mb-3" data-testid="reminders">
            <h5 className="mb-2">Reminders</h5>
            {reminders.length === 0 ? (
              <p className="text-muted small mb-0">Nothing needs attention.</p>
            ) : (
              <div className="d-grid gap-2">
                {reminders.map((r) => (
                  <div key={r.id} className="d-flex align-items-start gap-2 border rounded p-2">
                    <button
                      type="button"
                      data-testid={`reminder-row-${r.id}`}
                      className="btn btn-link btn-sm p-0 text-start flex-fill"
                      onClick={() => openReminder(r)}
                    >
                      <span className="text-dark">{r.text}</span>
                      {r.dueDate && <span className="d-block small text-muted">Due {prettyDate(r.dueDate)}</span>}
                    </button>
                    <button
                      type="button"
                      data-testid={`reminder-dismiss-${r.id}`}
                      className="btn btn-sm btn-outline-secondary"
                      aria-label="Dismiss reminder"
                      onClick={() => dismissReminder(r.id)}
                    >
                      Dismiss
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Payroll summary — links out, never rebuilt here */}
          <div className="card p-3 mb-3" data-testid="payroll-card">
            <h5 className="mb-1">Payroll</h5>
            <p className="small text-muted mb-2">
              Payroll lives in Accounting &amp; Payroll — HCM only links there, it never runs pay. This week: {week.totalHours}h approved, {payrollPrep(data).overtimeHours}h overtime, {payrollPrep(data).approvedLeaveDays} leave days.
            </p>
            <div className="d-flex gap-2">
              <a
                data-testid="payroll-link"
                className="btn btn-outline-primary btn-sm"
                href={PAYROLL_URL}
                target="_blank"
                rel="noreferrer"
              >
                Open Accounting &amp; Payroll →
              </a>
              <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => goScreen("reports")}>
                Payroll prep →
              </button>
            </div>
          </div>

          <p className="swipe-hint d-md-none">Swipe left or right to move between sections.</p>
        </div>
      )}

      {screen === "employees" && !selected && (
        <div className="step-enter">
          <h2 className="h5">Employee directory</h2>
          <p className="small text-muted">{filteredEmployees.length} of {data.employees.length} employees shown.</p>
          <input
            data-testid="employees-search"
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
          <div className="dir-grid" data-testid="employee-list">
            {filteredEmployees.map((e) => {
              const done = e.documents.filter((x) => x.done).length;
              return (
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
                  <span className="small text-muted mt-1">Started {prettyDate(e.startDate)} · Onboarding {done} of {e.documents.length}</span>
                </button>
              );
            })}
            {filteredEmployees.length === 0 && (
              <p className="text-muted">No employees match.</p>
            )}
          </div>
          <button type="button" data-testid="nav-next-employees" className="btn btn-outline-primary w-100 mt-3" onClick={() => goScreen("leave")}>
            Next: Manage leave →
          </button>
        </div>
      )}

      {screen === "employees" && selected && (
        <div className="step-enter" data-testid="employee-profile">
          <button type="button" data-testid="profile-back" className="btn btn-sm btn-outline-secondary mb-2" onClick={() => setSelectedEmp(null)}>
            ← Back to directory
          </button>
          {editing ? (
            <EditEmployeeForm
              emp={editing}
              onSave={(patch) => saveEmployeeEdit(editing.id, patch)}
              onCancel={() => setEditingEmp(null)}
            />
          ) : (
            <>
              <div className="card p-3 mb-3">
                <div className="d-flex align-items-center gap-2 mb-2">
                  <span
                    className="rounded-circle text-white d-inline-flex align-items-center justify-content-center"
                    style={{ width: 48, height: 48, background: "#4f46e5", fontWeight: 700 }}
                    aria-hidden="true"
                  >
                    {initials(selected.name)}
                  </span>
                  <span className="flex-fill">
                    <h2 className="h5 mb-0">{selected.name}</h2>
                    <span className="small text-muted">{selected.role} · {selected.department}</span>
                  </span>
                  {canEdit(role) && (
                    <button type="button" data-testid="profile-edit" className="btn btn-sm btn-outline-primary" onClick={() => setEditingEmp(selected.id)}>
                      Edit
                    </button>
                  )}
                </div>
                <p className="small mb-1">Email: {selected.email}</p>
                <p className="small mb-1">Phone: {selected.phone}</p>
                <p className="small mb-1">Started: {prettyDate(selected.startDate)}</p>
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
                {selected.documents.length > 0 && selected.documents.every((d) => !d.done) && (
                  <p className="small alert alert-warning py-2" data-testid="onboard-start-here">
                    Start here: tick “Offer letter signed” first, or send the checklist to {selected.name.split(" ")[0]}.
                  </p>
                )}
                {selected.documents.map((doc) => {
                  const overdue = !doc.done && doc.dueDate < todayIso();
                  return (
                    <div key={doc.id} className="form-check onboard-check-row">
                      <input
                        className="form-check-input onboard-check"
                        type="checkbox"
                        id={`doc-${selected.id}-${doc.id}`}
                        data-testid={`onboard-item-${selected.id}-${doc.id}`}
                        checked={doc.done}
                        onChange={() => toggleDoc(selected.id, doc.id)}
                      />
                      <label className="form-check-label" htmlFor={`doc-${selected.id}-${doc.id}`}>
                        {doc.label}
                        <span className={`d-block small ${overdue ? "text-danger" : "text-muted"}`}>
                          {`Due ${prettyDate(doc.dueDate)} · ${doc.owner}${overdue ? " · overdue" : ""}`}
                        </span>
                      </label>
                    </div>
                  );
                })}
              </div>

              {careHome && (
                <div className="card p-3 mb-3" data-testid="care-credentials">
                  <h5 className="mb-2">Credentials</h5>
                  {selected.credentials.length === 0 ? (
                    <p className="small text-muted mb-0">No credentials on file.</p>
                  ) : (
                    selected.credentials.map((c) => {
                      const left = daysBetween(new Date(), new Date(c.expires + "T00:00:00"));
                      const status = left < 0 ? "Expired" : left <= 30 ? "Expiring soon" : "Valid";
                      return (
                        <div key={c.id} className="d-flex justify-content-between small border-bottom py-1">
                          <span>{c.label}</span>
                          <span>
                            {`Expires ${prettyDate(c.expires)} · `}
                            <b className={left < 0 ? "text-danger" : left <= 30 ? "text-warning" : "text-success"}>{status}</b>
                          </span>
                        </div>
                      );
                    })
                  )}
                </div>
              )}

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
                        {prettyDate(ev.date)} — {ev.text}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </>
          )}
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
                const summary = `${emp ? emp.name : "Unknown"} — ${l.type}, ${leaveRange(l.start, l.end)}`;
                return (
                  <div key={l.id} data-testid={`leave-pending-${l.id}`} className="border rounded p-2 mb-2">
                    <div className="small">
                      <b>{summary}</b>
                      <br />
                      <span className="text-muted">{`${l.reason} · ${leaveDays(l.start, l.end)} working day${leaveDays(l.start, l.end) === 1 ? "" : "s"}`}</span>
                    </div>
                    {canApprove(role) ? (
                      <div className="d-flex gap-2 mt-2">
                        <button type="button" data-testid={`leave-approve-${l.id}`} className="btn btn-sm btn-success" onClick={() => decideLeave(l.id, "approved")}>
                          Approve
                        </button>
                        <button type="button" data-testid={`leave-decline-${l.id}`} className="btn btn-sm btn-outline-danger" onClick={() => decideLeave(l.id, "declined")}>
                          Decline
                        </button>
                      </div>
                    ) : (
                      <p className="small text-muted mb-0 mt-1">Switch to Manager or Owner to approve.</p>
                    )}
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
              const monthStart = iso(new Date(y, m, 1));
              const monthEnd = iso(new Date(y, m, daysInMonth));
              const legendPeople = data.employees.filter((e) =>
                approved.some((l) => l.employeeId === e.id && l.end >= monthStart && l.start <= monthEnd),
              );
              return (
                <div data-testid="team-calendar">
                  <div className="d-grid" style={{ gridTemplateColumns: "repeat(7, 1fr)", gap: 2 }}>
                    {["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"].map((dow) => (
                      <div key={dow} className="text-center small text-muted fw-bold">{dow}</div>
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
                  <p className="small text-muted mt-2 mb-1">Shaded days: someone approved off.</p>
                  {legendPeople.length > 0 && (
                    <p className="small mb-0" data-testid="cal-legend">
                      {`Legend: ${legendPeople.map((e) => `${initials(e.name)} = ${e.name}`).join(" · ")}`}
                    </p>
                  )}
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
                  {`Vac ${balanceFor(data, e.id, "vacation")} · Sick ${balanceFor(data, e.id, "sick")} · Pers ${balanceFor(data, e.id, "personal")}`}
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
          <h2 className="h5">Attendance &amp; timesheets</h2>
          <TimeForm data={data} onSubmit={logTime} />

          {/* Clock in / out */}
          <div className="card p-3 mb-3" data-testid="clock-card">
            <h5 className="mb-2">Clock in / out</h5>
            {(() => {
              const open = data.clockIns.find((c) => c.outTime === null);
              const openEmp = open ? data.employees.find((e) => e.id === open.employeeId) : null;
              return (
                <>
                  {open && openEmp ? (
                    <p className="small mb-2" data-testid="clock-status">
                      {`${openEmp.name} clocked in ${open.date} at ${open.inTime} — still out.`}
                    </p>
                  ) : (
                    <p className="small text-muted mb-2" data-testid="clock-status">Nobody is clocked in right now.</p>
                  )}
                  <div className="d-flex gap-2">
                    <select
                      data-testid="clock-employee"
                      className="form-select"
                      defaultValue={data.employees[0]?.id ?? ""}
                      aria-label="Employee to clock in"
                      id="clock-employee-select"
                    >
                      {data.employees.map((e) => (
                        <option key={e.id} value={e.id}>{e.name}</option>
                      ))}
                    </select>
                    <button
                      type="button"
                      data-testid="clock-in"
                      className="btn btn-primary"
                      onClick={() => {
                        const sel = document.getElementById("clock-employee-select") as HTMLSelectElement | null;
                        if (sel) clockIn(sel.value);
                      }}
                    >
                      Clock in
                    </button>
                    {open && (
                      <button type="button" data-testid="clock-out" className="btn btn-success" onClick={() => clockOut(open.id)}>
                        Clock out
                      </button>
                    )}
                  </div>
                </>
              );
            })()}
          </div>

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

          {exceptions.length > 0 && (
            <div className="card p-3 mb-3" data-testid="exceptions-list">
              <h5 className="mb-2">Attendance exceptions</h5>
              {exceptions.map((ex, i) => (
                <p key={i} className="small mb-1" data-testid={`exception-${ex.kind}-${ex.employeeId}-${ex.date}`}>
                  {ex.text}
                </p>
              ))}
            </div>
          )}

          <div className="card p-3 mb-3" data-testid="recent-entries">
            <h5 className="mb-2">Recent entries</h5>
            <p className="small text-muted" data-testid="recent-entries-count">
              {`Showing all ${week.entries.length} entries for this week — they add up to ${week.totalHours} hours.`}
            </p>
            {week.entries.map((t) => {
              const emp = data.employees.find((e) => e.id === t.employeeId);
              return (
                <div key={t.id} className="d-flex justify-content-between small border-bottom py-1">
                  <span>
                    {emp ? emp.name : "?"} · {prettyDate(t.date)} · {t.note}
                  </span>
                  <b>{t.hours}h</b>
                </div>
              );
            })}
            {week.entries.length === 0 && <p className="text-muted small mb-0">No entries this week yet.</p>}
          </div>
        </div>
      )}

      {screen === "tasks" && (
        <div className="step-enter">
          <h2 className="h5">Tasks &amp; onboarding</h2>
          <p className="small text-muted">
            {(() => {
              const total = data.employees.reduce((s, e) => s + e.documents.length, 0);
              const done = data.employees.reduce((s, e) => s + e.documents.filter((d) => d.done).length, 0);
              return `${done} of ${total} onboarding items done across the team.`;
            })()}
          </p>
          <div className="d-flex gap-2 mb-3">
            <button type="button" data-testid="tasks-send-reminders" className="btn btn-primary btn-sm" onClick={sendDocReminders} disabled={missingDocs.length === 0}>
              Send onboarding reminders
            </button>
            <button type="button" className="btn btn-outline-primary btn-sm" onClick={() => goScreen("employees")}>
              Add employee →
            </button>
          </div>
          <div className="d-grid gap-3" data-testid="tasks-list">
            {data.employees.map((e) => {
              const done = e.documents.filter((d) => d.done).length;
              const missing = e.documents.filter((d) => !d.done);
              if (missing.length === 0) return null;
              return (
                <div key={e.id} className="card p-3" data-testid={`tasks-emp-${e.id}`}>
                  <div className="d-flex justify-content-between align-items-center mb-2">
                    <b>{e.name}</b>
                    <span className="small text-muted">{done} of {e.documents.length} done</span>
                  </div>
                  {missing.map((doc) => {
                    const overdue = doc.dueDate < todayIso();
                    return (
                      <div key={doc.id} className="form-check onboard-check-row">
                        <input
                          className="form-check-input onboard-check"
                          type="checkbox"
                          id={`task-${e.id}-${doc.id}`}
                          data-testid={`task-item-${e.id}-${doc.id}`}
                          checked={doc.done}
                          onChange={() => toggleDoc(e.id, doc.id)}
                        />
                        <label className="form-check-label" htmlFor={`task-${e.id}-${doc.id}`}>
                          {doc.label}
                          <span className={`d-block small ${overdue ? "text-danger" : "text-muted"}`}>
                            {`Due ${prettyDate(doc.dueDate)} · ${doc.owner}${overdue ? " · overdue" : ""}`}
                          </span>
                        </label>
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
          <p className="small text-muted mt-3">Everyone complete? Then this list is empty — that is the goal.</p>
        </div>
      )}

      {screen === "documents" && (
        <div className="step-enter">
          <h2 className="h5">Documents</h2>
          <p className="small text-muted">Company documents with expiry dates — HCM reminds you before they lapse.</p>
          <AddDocForm onAdd={addCompanyDoc} />
          <div className="card p-3 mb-3" data-testid="docs-list">
            <h5 className="mb-2">Company documents</h5>
            {data.docs.map((doc) => {
              const left = doc.expires === null ? null : daysBetween(new Date(), new Date(doc.expires + "T00:00:00"));
              const status = left === null ? "No expiry" : left < 0 ? "Expired" : left <= 30 ? "Expiring soon" : "Valid";
              return (
                <div key={doc.id} className="d-flex justify-content-between small border-bottom py-2" data-testid={`doc-row-${doc.id}`}>
                  <span>
                    <b>{doc.name}</b>
                    <span className="d-block text-muted">{doc.category} · Owner: {doc.owner}</span>
                  </span>
                  <span className="text-end">
                    {doc.expires ? prettyDate(doc.expires) : "—"}
                    <span className={`d-block fw-bold ${left !== null && left < 0 ? "text-danger" : left !== null && left <= 30 ? "text-warning" : "text-success"}`}>
                      {status}
                    </span>
                  </span>
                </div>
              );
            })}
          </div>
          <div className="card p-3 mb-3" data-testid="docs-employee-summary">
            <h5 className="mb-2">Employee documents</h5>
            {missingDocs.length === 0 ? (
              <p className="small text-muted mb-0">Everyone has all onboarding documents.</p>
            ) : (
              missingDocs.map((m) => (
                <p key={m.employeeId} className="small mb-1">
                  {`${m.name} — ${m.missing.length} missing: ${m.missing.join(", ")}`}
                </p>
              ))
            )}
            <button type="button" data-testid="docs-send-reminders" className="btn btn-sm btn-primary mt-2" onClick={sendDocReminders} disabled={missingDocs.length === 0}>
              Send reminders
            </button>
          </div>
          {careHome && (
            <div className="card p-3 mb-3" data-testid="docs-credentials-summary">
              <h5 className="mb-2">Care-home credentials</h5>
              {(() => {
                const rows = data.employees.flatMap((e) =>
                  e.credentials.map((c) => ({ emp: e.name, label: c.label, left: daysBetween(new Date(), new Date(c.expires + "T00:00:00")) })),
                );
                const atRisk = rows.filter((r) => r.left <= 30);
                return atRisk.length === 0 ? (
                  <p className="small text-muted mb-0">All credentials are valid for more than 30 days.</p>
                ) : (
                  atRisk.map((r, i) => (
                    <p key={i} className="small mb-1">
                      {`${r.emp} — ${r.label}: ${r.left < 0 ? `expired ${-r.left} days ago` : `expires in ${r.left} days`}`}
                    </p>
                  ))
                );
              })()}
            </div>
          )}
        </div>
      )}

      {screen === "reports" && (
        <div className="step-enter">
          <h2 className="h5">Reports</h2>
          {(() => {
            const prep = payrollPrep(data);
            return (
              <>
                <div data-testid="reports-week-summary" className="card p-3 mb-3">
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
                <div className="card p-3 mb-3" data-testid="payroll-prep">
                  <h5 className="mb-1">Payroll preparation</h5>
                  <p className="small text-muted mb-2">
                    {`Approved hours ${prep.totalHours} · Overtime ${prep.overtimeHours}h · Approved leave days ${prep.approvedLeaveDays} in the week ${prep.weekLabel}. HCM prepares the numbers — pay runs in Accounting & Payroll.`}
                  </p>
                  {prep.rows.map((r) => (
                    <div key={r.employeeId} className="d-flex justify-content-between small border-bottom py-1">
                      <span>{r.name}</span>
                      <span>{`${r.hours}h · ${r.overtime}h overtime · ${r.leaveDays} leave days`}</span>
                    </div>
                  ))}
                  <button type="button" data-testid="payroll-csv" className="btn btn-primary btn-sm mt-3" onClick={downloadCsv}>
                    Download payroll CSV
                  </button>
                </div>
              </>
            );
          })()}
          <div className="card p-3 mb-3" data-testid="reports-balances">
            <h5 className="mb-2">Leave balances</h5>
            {data.employees.map((e) => (
              <div key={e.id} className="d-flex justify-content-between small border-bottom py-1">
                <span>{e.name}</span>
                <span>{`Vac ${balanceFor(data, e.id, "vacation")} · Sick ${balanceFor(data, e.id, "sick")} · Pers ${balanceFor(data, e.id, "personal")}`}</span>
              </div>
            ))}
          </div>
          <div className="card p-3 mb-3" data-testid="reports-exceptions">
            <h5 className="mb-2">Attendance exceptions</h5>
            {exceptions.length === 0 ? (
              <p className="small text-muted mb-0">No exceptions — nobody over 8 hours in a day, no missing clock-outs.</p>
            ) : (
              exceptions.map((ex, i) => (
                <p key={i} className="small mb-1">{ex.text}</p>
              ))
            )}
          </div>
        </div>
      )}

      {screen === "assistant" && (
        <div className="step-enter">
          <h2 className="h5">HR Assistant</h2>
          <p className="small text-muted">
            Rule-based — every answer is computed from your company data, never guessed. It can also act: send reminders, open the right screen, and log what it did.
          </p>
          <div className="d-flex flex-wrap gap-1 mb-3">
            {ASSISTANT_CHIPS.map((chip) => (
              <button key={chip} type="button" data-testid={`assistant-chip-${chip}`} className="btn btn-sm btn-outline-primary" onClick={() => askAssistant(chip)}>
                {chip}
              </button>
            ))}
          </div>
          <div className="d-grid gap-2 mb-3" data-testid="assistant-thread">
            {assistantMsgs.length === 0 && (
              <p className="text-muted small">Ask something, or tap a suggestion above. Try “Who is missing documents?”</p>
            )}
            {assistantMsgs.map((m, i) => (
              <div key={i} className={`card p-2 ${m.role === "user" ? "bg-light" : ""}`} data-testid={`assistant-msg-${i}`}>
                <p className="small mb-1" style={{ whiteSpace: "pre-line" }}>{m.text}</p>
                {m.actions.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    data-testid={`assistant-action-${a.id}`}
                    className="btn btn-sm btn-primary mt-1 me-1"
                    onClick={() => runAssistantAction(a)}
                  >
                    {a.label}
                  </button>
                ))}
              </div>
            ))}
          </div>
          <div className="d-flex gap-2">
            <input
              data-testid="assistant-input"
              className="form-control"
              placeholder="Ask about leave, documents, the week…"
              value={assistantQ}
              onChange={(e) => setAssistantQ(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") askAssistant(assistantQ);
              }}
            />
            <button type="button" data-testid="assistant-send" className="btn btn-primary" onClick={() => askAssistant(assistantQ)}>
              Ask
            </button>
          </div>
        </div>
      )}

      {screen === "settings" && (
        <div className="step-enter">
          <h2 className="h5">Company settings</h2>
          <div className="card p-3 mb-3">
            <h5 className="mb-2">Company</h5>
            <label className="form-label small mb-1" htmlFor="company-name">Company name</label>
            <div className="d-flex gap-2">
              <input
                id="company-name"
                data-testid="company-name"
                className="form-control"
                defaultValue={data.settings.companyName}
              />
              <button
                type="button"
                data-testid="company-save"
                className="btn btn-primary"
                onClick={() => {
                  const el = document.getElementById("company-name") as HTMLInputElement | null;
                  if (el && el.value.trim()) {
                    setCompanyName(el.value.trim());
                    setToast("Company name saved.");
                  }
                }}
              >
                Save
              </button>
            </div>
          </div>
          <div className="card p-3 mb-3">
            <h5 className="mb-2">Industry mode</h5>
            <p className="small text-muted mb-2">Care-home mode adds credentials, training expiry and shift coverage to the product.</p>
            <div className="d-flex gap-2">
              <button
                type="button"
                data-testid="industry-general"
                className={`btn btn-sm ${!careHome ? "btn-primary" : "btn-outline-secondary"}`}
                onClick={() => setIndustryMode("general")}
              >
                General
              </button>
              <button
                type="button"
                data-testid="industry-care-home"
                className={`btn btn-sm ${careHome ? "btn-primary" : "btn-outline-secondary"}`}
                onClick={() => setIndustryMode("care-home")}
              >
                Care homes
              </button>
            </div>
            {careHome && (
              <p className="small mt-2 mb-0">
                Care-home mode is on. For shift handovers, see{" "}
                <a href={CARE_HANDOVER_URL} target="_blank" rel="noreferrer">Care Handover</a>.
              </p>
            )}
          </div>
          <div className="card p-3 mb-3">
            <h5 className="mb-2">Viewing as</h5>
            <div className="d-flex gap-2">
              {ROLES.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  data-testid={`role-${r.id}`}
                  className={`btn btn-sm ${role === r.id ? "btn-primary" : "btn-outline-secondary"}`}
                  onClick={() => setRole(r.id)}
                >
                  {r.label}
                </button>
              ))}
            </div>
            <p className="small text-muted mt-2 mb-0">A demo view switch — no real sign-in. Employees cannot approve leave or edit profiles.</p>
          </div>
          <div className="card p-3 mb-3" data-testid="permissions-matrix">
            <h5 className="mb-2">Permissions</h5>
            <table className="table table-sm mb-0">
              <thead>
                <tr><th>What</th><th>Owner</th><th>Manager</th><th>Employee</th></tr>
              </thead>
              <tbody>
                {ROLE_CAPS.map((c) => (
                  <tr key={c.action}>
                    <td className="small">{c.action}</td>
                    <td>{c.owner ? "✓" : "—"}</td>
                    <td>{c.manager ? "✓" : "—"}</td>
                    <td>{c.employee ? "✓" : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="card p-3 mb-3" data-testid="audit-log">
            <h5 className="mb-2">Audit history</h5>
            {data.audit.length === 0 ? (
              <p className="small text-muted mb-0">No events yet — approvals, edits and reminders are logged here.</p>
            ) : (
              data.audit.slice(0, 20).map((ev) => (
                <p key={ev.id} className="small mb-1" data-testid={`audit-event-${ev.id}`}>
                  {`${prettyDate(ev.date)} — ${ev.actor}: ${ev.action} — ${ev.detail}`}
                </p>
              ))
            )}
          </div>
        </div>
      )}

      {/* More sheet (mobile) */}
      {moreOpen && (
        <div data-testid="more-sheet" className="more-sheet card p-3">
          <div className="d-flex justify-content-between align-items-center mb-2">
            <b>More</b>
            <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => setMoreOpen(false)}>Close</button>
          </div>
          <div className="d-grid gap-2">
            {(["tasks", "documents", "reports", "assistant", "settings"] as Screen[]).map((s) => (
              <button key={s} type="button" data-testid={`more-${s}`} className="btn btn-outline-primary text-start" onClick={() => goScreen(s)}>
                {NAV_LABELS[s]}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Bottom nav — mobile only; desktop uses the top nav */}
      <nav className="bottom-nav d-md-none" aria-label="Main">
        {(
          [
            ["overview", "Overview"],
            ["employees", "Employees"],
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
        <button
          type="button"
          data-testid="nav-more"
          className={moreOpen ? "active" : ""}
          aria-current={moreOpen ? "page" : undefined}
          onClick={() => setMoreOpen(!moreOpen)}
        >
          More
        </button>
      </nav>
    </main>
  );
}
