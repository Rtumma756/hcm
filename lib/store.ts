import type {
  AppNotification,
  AuditEvent,
  CompanyDoc,
  HcmData,
  LeaveType,
  Role,
} from "./types";
import { ANNUAL_ALLOWANCE, ONBOARDING_ITEMS } from "./types";
import { addDays, iso, mondayOfWeek, seedData, todayIso } from "./seed";

export const STORAGE_KEY = "hcm-demo-v1";

function migrate(raw: Partial<HcmData>): HcmData {
  const seed = seedData();
  const data = { ...seed, ...raw } as HcmData;
  // v1 stores had no new collections — fill them from the seed.
  if (!Array.isArray(data.clockIns)) data.clockIns = seed.clockIns;
  if (!Array.isArray(data.audit)) data.audit = seed.audit;
  if (!Array.isArray(data.notifications)) data.notifications = seed.notifications;
  if (!Array.isArray(data.docs)) data.docs = seed.docs;
  if (!Array.isArray(data.dismissedReminders)) data.dismissedReminders = [];
  if (!data.settings) data.settings = seed.settings;
  // v1 onboarding docs had no due date / owner — backfill from start date.
  for (const emp of data.employees) {
    if (!Array.isArray(emp.credentials)) emp.credentials = seed.employees.find((s) => s.id === emp.id)?.credentials ?? [];
    const start = new Date(emp.startDate + "T00:00:00");
    for (const doc of emp.documents) {
      const item = ONBOARDING_ITEMS.find((x) => x.id === doc.id);
      if (item) {
        if (!doc.dueDate) doc.dueDate = iso(addDays(start, item.dueDays));
        if (!doc.owner) doc.owner = item.owner;
      }
    }
  }
  return data;
}

export function loadData(): HcmData {
  if (typeof window === "undefined") return seedData();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const seed = seedData();
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
      return seed;
    }
    const parsed = JSON.parse(raw) as Partial<HcmData>;
    if (!parsed.employees || !parsed.leaves || !parsed.time) throw new Error("bad shape");
    const data = migrate(parsed);
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    return data;
  } catch {
    const seed = seedData();
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
    } catch {
      // storage unavailable — run on seed in memory
    }
    return seed;
  }
}

export function saveData(data: HcmData): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // ignore — demo runs in memory
  }
}

export function resetData(): HcmData {
  const seed = seedData();
  saveData(seed);
  return seed;
}

/** Working days (Mon–Fri) between two ISO dates, inclusive. */
export function leaveDays(startIso: string, endIso: string): number {
  const start = new Date(startIso + "T00:00:00");
  const end = new Date(endIso + "T00:00:00");
  if (end < start) return 0;
  let days = 0;
  for (let d = new Date(start); d <= end; d = addDays(d, 1)) {
    const dow = d.getDay();
    if (dow !== 0 && dow !== 6) days += 1;
  }
  return days;
}

export function usedDays(data: HcmData, employeeId: string, type: LeaveType, year: number): number {
  return data.leaves
    .filter(
      (l) =>
        l.employeeId === employeeId &&
        l.type === type &&
        l.status === "approved" &&
        new Date(l.start + "T00:00:00").getFullYear() === year,
    )
    .reduce((sum, l) => sum + leaveDays(l.start, l.end), 0);
}

export function balanceFor(data: HcmData, employeeId: string, type: LeaveType): number {
  const year = new Date().getFullYear();
  return ANNUAL_ALLOWANCE[type] - usedDays(data, employeeId, type, year);
}

/**
 * Calendar-day difference between two dates, ignoring time of day.
 * This is the fix for the "29 days" bug: Dec 4 → Jan 3 is 30 days, and a
 * raw millisecond diff (which includes the current time of day) rounded
 * it down to 29. Every day count in the app goes through here.
 */
export function daysBetween(a: Date, b: Date): number {
  const da = new Date(a.getFullYear(), a.getMonth(), a.getDate());
  const db = new Date(b.getFullYear(), b.getMonth(), b.getDate());
  return Math.round((db.getTime() - da.getTime()) / 86400000);
}

export function logAudit(data: HcmData, actor: string, action: string, detail: string): void {
  const ev: AuditEvent = {
    id: `audit-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    date: todayIso(),
    actor,
    action,
    detail,
  };
  data.audit.unshift(ev);
}

export function pushNotification(
  data: HcmData,
  text: string,
  kind: AppNotification["kind"],
  target?: { screen?: AppNotification["targetScreen"]; employeeId?: string; leaveId?: string },
): void {
  const n: AppNotification = {
    id: `notif-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    date: todayIso(),
    text,
    kind,
    read: false,
    targetScreen: target?.screen,
    targetEmployeeId: target?.employeeId,
    targetLeaveId: target?.leaveId,
  };
  data.notifications.unshift(n);
}

export interface Reminder {
  id: string;
  kind: "probation" | "approval" | "documents" | "expiry" | "clockout" | "overdue";
  text: string;
  /** ISO due date for the reminder, when it has one. */
  dueDate?: string;
  employeeId?: string;
  leaveId?: string;
  targetScreen: "employees" | "leave" | "time" | "tasks" | "documents";
}

export function remindersFor(data: HcmData): Reminder[] {
  const out: Reminder[] = [];
  const now = new Date();
  const today = todayIso();
  for (const emp of data.employees) {
    const start = new Date(emp.startDate + "T00:00:00");
    const probationEnd = addDays(start, emp.probationMonths * 30);
    const daysLeft = daysBetween(now, probationEnd);
    if (daysLeft >= 0 && daysLeft <= 45) {
      out.push({
        id: `prob-${emp.id}`,
        kind: "probation",
        text: `${emp.name}'s probation ends in ${daysLeft} day${daysLeft === 1 ? "" : "s"} (${iso(probationEnd)}).`,
        dueDate: iso(probationEnd),
        employeeId: emp.id,
        targetScreen: "employees",
      });
    }
    const missing = emp.documents.filter((d) => !d.done);
    if (missing.length > 0) {
      out.push({
        id: `docs-${emp.id}`,
        kind: "documents",
        text: `${emp.name} is missing ${missing.length} onboarding item${missing.length === 1 ? "" : "s"}: ${missing.map((m) => m.label).join(", ")}.`,
        employeeId: emp.id,
        targetScreen: "tasks",
      });
    }
    // Overdue onboarding items (due date passed, still undone).
    const overdue = emp.documents.filter((d) => !d.done && d.dueDate < today);
    for (const doc of overdue) {
      out.push({
        id: `overdue-${emp.id}-${doc.id}`,
        kind: "overdue",
        text: `Overdue: ${emp.name} — "${doc.label}" was due ${doc.dueDate} (${doc.owner}).`,
        dueDate: doc.dueDate,
        employeeId: emp.id,
        targetScreen: "tasks",
      });
    }
  }
  const pending = data.leaves.filter((l) => l.status === "pending");
  for (const p of pending) {
    const emp = data.employees.find((e) => e.id === p.employeeId);
    out.push({
      id: `appr-${p.id}`,
      kind: "approval",
      text: `Leave request waiting: ${emp ? emp.name : "Unknown"} — ${p.type}, ${p.start} to ${p.end}.`,
      employeeId: p.employeeId,
      leaveId: p.id,
      targetScreen: "leave",
    });
  }
  // Expiring company documents (within 30 days) and expired ones.
  for (const doc of data.docs) {
    if (!doc.expires) continue;
    const left = daysBetween(now, new Date(doc.expires + "T00:00:00"));
    if (left < 0) {
      out.push({
        id: `exp-${doc.id}`,
        kind: "expiry",
        text: `Expired: ${doc.name} expired ${-left} day${left === -1 ? "" : "s"} ago (${doc.expires}).`,
        dueDate: doc.expires,
        targetScreen: "documents",
      });
    } else if (left <= 30) {
      out.push({
        id: `exp-${doc.id}`,
        kind: "expiry",
        text: `${doc.name} expires in ${left} day${left === 1 ? "" : "s"} (${doc.expires}).`,
        dueDate: doc.expires,
        targetScreen: "documents",
      });
    }
  }
  // Missing clock-outs (open clock-in from a past day).
  for (const c of data.clockIns) {
    if (c.outTime === null && c.date < today) {
      const emp = data.employees.find((e) => e.id === c.employeeId);
      out.push({
        id: `clock-${c.id}`,
        kind: "clockout",
        text: `${emp ? emp.name : "Someone"} clocked in ${c.date} at ${c.inTime} and never clocked out.`,
        dueDate: c.date,
        employeeId: c.employeeId,
        targetScreen: "time",
      });
    }
  }
  return out.filter((r) => !data.dismissedReminders.includes(r.id));
}

export interface WeekSummary {
  weekLabel: string;
  totalHours: number;
  daysLogged: number;
  byEmployee: { employeeId: string; name: string; hours: number }[];
  /** Every entry in the current week, newest first (the total must be verifiable). */
  entries: HcmData["time"];
}

export function weekSummaryFor(data: HcmData, refDate = new Date()): WeekSummary {
  const monday = mondayOfWeek(refDate);
  const sunday = addDays(monday, 6);
  const entries = data.time
    .filter((t) => t.date >= iso(monday) && t.date <= iso(sunday))
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  const totalHours = entries.reduce((s, t) => s + t.hours, 0);
  const daysLogged = new Set(entries.map((t) => t.date)).size;
  const byEmployee = data.employees
    .map((e) => ({
      employeeId: e.id,
      name: e.name,
      hours: entries.filter((t) => t.employeeId === e.id).reduce((s, t) => s + t.hours, 0),
    }))
    .filter((r) => r.hours > 0)
    .sort((a, b) => b.hours - a.hours);
  return {
    weekLabel: `${iso(monday)} – ${iso(sunday)}`,
    totalHours,
    daysLogged,
    byEmployee,
    entries,
  };
}

/** Employees with approved leave covering today. */
export function absentToday(data: HcmData, refDate = new Date()): { employeeId: string; name: string; type: string }[] {
  const today = iso(refDate);
  return data.leaves
    .filter((l) => l.status === "approved" && l.start <= today && today <= l.end)
    .map((l) => {
      const emp = data.employees.find((e) => e.id === l.employeeId);
      return { employeeId: l.employeeId, name: emp ? emp.name : "Unknown", type: l.type };
    });
}

export interface AttendanceException {
  kind: "overtime" | "missing-clockout";
  employeeId: string;
  name: string;
  date: string;
  text: string;
}

export function attendanceExceptions(data: HcmData): AttendanceException[] {
  const out: AttendanceException[] = [];
  const today = todayIso();
  // Overtime: any employee-day totalling more than 8 hours.
  const byDay = new Map<string, number>();
  const byDayName = new Map<string, string>();
  for (const t of data.time) {
    const key = `${t.employeeId}|${t.date}`;
    byDay.set(key, (byDay.get(key) ?? 0) + t.hours);
    byDayName.set(key, data.employees.find((e) => e.id === t.employeeId)?.name ?? "?");
  }
  for (const [key, hours] of byDay) {
    if (hours > 8) {
      const [employeeId, date] = key.split("|");
      out.push({
        kind: "overtime",
        employeeId,
        name: byDayName.get(key) ?? "?",
        date,
        text: `${byDayName.get(key) ?? "?"} logged ${hours}h on ${date} — ${hours - 8}h overtime.`,
      });
    }
  }
  // Missing clock-out: open clock-in from a past day.
  for (const c of data.clockIns) {
    if (c.outTime === null && c.date < today) {
      const emp = data.employees.find((e) => e.id === c.employeeId);
      out.push({
        kind: "missing-clockout",
        employeeId: c.employeeId,
        name: emp ? emp.name : "?",
        date: c.date,
        text: `${emp ? emp.name : "?"} clocked in ${c.date} at ${c.inTime} and never clocked out.`,
      });
    }
  }
  return out.sort((a, b) => (a.date < b.date ? 1 : -1));
}

export interface PayrollRow {
  employeeId: string;
  name: string;
  hours: number;
  overtime: number;
  leaveDays: number;
}

export interface PayrollPrep {
  weekLabel: string;
  totalHours: number;
  overtimeHours: number;
  approvedLeaveDays: number;
  rows: PayrollRow[];
  csv: string;
}

export function payrollPrep(data: HcmData, refDate = new Date()): PayrollPrep {
  const monday = mondayOfWeek(refDate);
  const sunday = addDays(monday, 6);
  const week = weekSummaryFor(data, refDate);
  const byDay = new Map<string, number>();
  for (const t of week.entries) {
    const key = `${t.employeeId}|${t.date}`;
    byDay.set(key, (byDay.get(key) ?? 0) + t.hours);
  }
  let overtimeHours = 0;
  for (const hours of byDay.values()) if (hours > 8) overtimeHours += hours - 8;
  const approvedLeaveDays = data.leaves
    .filter((l) => l.status === "approved" && l.end >= iso(monday) && l.start <= iso(sunday))
    .reduce((s, l) => {
      const lo = l.start < iso(monday) ? iso(monday) : l.start;
      const hi = l.end > iso(sunday) ? iso(sunday) : l.end;
      return s + leaveDays(lo, hi);
    }, 0);
  const rows: PayrollRow[] = data.employees
    .map((e) => {
      const hours = week.entries.filter((t) => t.employeeId === e.id).reduce((s, t) => s + t.hours, 0);
      let overtime = 0;
      for (const [key, h] of byDay) {
        if (key.startsWith(`${e.id}|`) && h > 8) overtime += h - 8;
      }
      const leaveDaysThisWeek = data.leaves
        .filter((l) => l.employeeId === e.id && l.status === "approved" && l.end >= iso(monday) && l.start <= iso(sunday))
        .reduce((s, l) => {
          const lo = l.start < iso(monday) ? iso(monday) : l.start;
          const hi = l.end > iso(sunday) ? iso(sunday) : l.end;
          return s + leaveDays(lo, hi);
        }, 0);
      return { employeeId: e.id, name: e.name, hours, overtime, leaveDays: leaveDaysThisWeek };
    })
    .filter((r) => r.hours > 0 || r.leaveDays > 0)
    .sort((a, b) => b.hours - a.hours);
  const csvLines = [
    "Employee,Hours,Overtime hours,Approved leave days",
    ...rows.map((r) => `"${r.name}",${r.hours},${r.overtime},${r.leaveDays}`),
    `TOTAL,${week.totalHours},${overtimeHours},${approvedLeaveDays}`,
  ];
  return {
    weekLabel: week.weekLabel,
    totalHours: week.totalHours,
    overtimeHours,
    approvedLeaveDays,
    rows,
    csv: csvLines.join("\n"),
  };
}

/** Employees still missing onboarding items, with what is missing. */
export function missingDocsList(data: HcmData): { employeeId: string; name: string; missing: string[] }[] {
  return data.employees
    .map((e) => ({
      employeeId: e.id,
      name: e.name,
      missing: e.documents.filter((d) => !d.done).map((d) => d.label),
    }))
    .filter((r) => r.missing.length > 0);
}

/** Company documents expiring within 30 days or already expired. */
export function expiringDocs(data: HcmData): { doc: CompanyDoc; daysLeft: number }[] {
  const now = new Date();
  return data.docs
    .filter((d) => d.expires !== null)
    .map((doc) => ({ doc, daysLeft: daysBetween(now, new Date(doc.expires + "T00:00:00")) }))
    .filter((r) => r.daysLeft <= 30)
    .sort((a, b) => a.daysLeft - b.daysLeft);
}

/**
 * Automation that runs on load: turns overdue onboarding, expiring
 * documents and missing clock-outs into in-app notifications — once each
 * (deterministic ids, so a reload never spams duplicates).
 */
export function runAutomation(data: HcmData): void {
  const today = todayIso();
  const now = new Date();
  const have = new Set(data.notifications.map((n) => n.id));
  for (const emp of data.employees) {
    for (const doc of emp.documents) {
      if (!doc.done && doc.dueDate < today) {
        const id = `auto-overdue-${emp.id}-${doc.id}`;
        if (!have.has(id)) {
          data.notifications.unshift({
            id,
            date: today,
            text: `Overdue: ${emp.name} still hasn't finished "${doc.label}" (due ${doc.dueDate}, ${doc.owner}).`,
            kind: "warning",
            read: false,
            targetScreen: "tasks",
            targetEmployeeId: emp.id,
          });
          have.add(id);
        }
      }
    }
  }
  for (const { doc, daysLeft } of expiringDocs(data)) {
    const id = `auto-docexp-${doc.id}`;
    if (!have.has(id)) {
      data.notifications.unshift({
        id,
        date: today,
        text:
          daysLeft < 0
            ? `${doc.name} expired ${-daysLeft} day${daysLeft === -1 ? "" : "s"} ago — renew it.`
            : `${doc.name} expires in ${daysLeft} day${daysLeft === 1 ? "" : "s"} (${doc.expires}).`,
        kind: "warning",
        read: false,
        targetScreen: "documents",
      });
      have.add(id);
    }
  }
  for (const c of data.clockIns) {
    if (c.outTime === null && c.date < today) {
      const id = `auto-clockout-${c.id}`;
      if (!have.has(id)) {
        const emp = data.employees.find((e) => e.id === c.employeeId);
        data.notifications.unshift({
          id,
          date: today,
          text: `${emp ? emp.name : "Someone"} clocked in ${c.date} at ${c.inTime} and never clocked out.`,
          kind: "warning",
          read: false,
          targetScreen: "time",
          targetEmployeeId: c.employeeId,
        });
        have.add(id);
      }
    }
  }
}

/** Role capabilities shown in Permissions & Audit. */
export const ROLE_CAPS: { action: string; owner: boolean; manager: boolean; employee: boolean }[] = [
  { action: "View the directory, leave and time", owner: true, manager: true, employee: true },
  { action: "Request leave and log time", owner: true, manager: true, employee: true },
  { action: "Approve or decline leave", owner: true, manager: true, employee: false },
  { action: "Edit employee profiles", owner: true, manager: true, employee: false },
  { action: "Add employees", owner: true, manager: true, employee: false },
  { action: "Send document reminders", owner: true, manager: true, employee: false },
  { action: "Change company settings", owner: true, manager: false, employee: false },
  { action: "Reset the demo", owner: true, manager: false, employee: false },
];

export function canApprove(role: Role): boolean {
  return role === "owner" || role === "manager";
}
export function canEdit(role: Role): boolean {
  return role === "owner" || role === "manager";
}
export function canManage(role: Role): boolean {
  return role === "owner";
}
