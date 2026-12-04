import type { HcmData, LeaveType } from "./types";
import { ANNUAL_ALLOWANCE } from "./types";
import { addDays, iso, mondayOfWeek, seedData } from "./seed";

export const STORAGE_KEY = "hcm-demo-v1";

export function loadData(): HcmData {
  if (typeof window === "undefined") return seedData();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const seed = seedData();
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
      return seed;
    }
    const parsed = JSON.parse(raw) as HcmData;
    if (!parsed.employees || !parsed.leaves || !parsed.time) throw new Error("bad shape");
    return parsed;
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

export interface Reminder {
  id: string;
  kind: "probation" | "approval" | "documents";
  text: string;
  employeeId?: string;
}

export function remindersFor(data: HcmData): Reminder[] {
  const out: Reminder[] = [];
  const now = new Date();
  for (const emp of data.employees) {
    const start = new Date(emp.startDate + "T00:00:00");
    const probationEnd = addDays(start, emp.probationMonths * 30);
    const daysLeft = Math.round((probationEnd.getTime() - now.getTime()) / 86400000);
    if (daysLeft >= 0 && daysLeft <= 45) {
      out.push({
        id: `prob-${emp.id}`,
        kind: "probation",
        text: `${emp.name}'s probation ends in ${daysLeft} day${daysLeft === 1 ? "" : "s"} (${iso(probationEnd)}).`,
        employeeId: emp.id,
      });
    }
    const missing = emp.documents.filter((d) => !d.done);
    if (missing.length > 0) {
      out.push({
        id: `docs-${emp.id}`,
        kind: "documents",
        text: `${emp.name} is missing ${missing.length} onboarding item${missing.length === 1 ? "" : "s"}: ${missing.map((m) => m.label).join(", ")}.`,
        employeeId: emp.id,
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
    });
  }
  return out;
}

export interface WeekSummary {
  weekLabel: string;
  totalHours: number;
  daysLogged: number;
  byEmployee: { employeeId: string; name: string; hours: number }[];
}

export function weekSummaryFor(data: HcmData, refDate = new Date()): WeekSummary {
  const monday = mondayOfWeek(refDate);
  const sunday = addDays(monday, 6);
  const entries = data.time.filter((t) => t.date >= iso(monday) && t.date <= iso(sunday));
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
  };
}
