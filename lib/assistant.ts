/**
 * HCM 2.0 — HR Assistant, rule-based only. No API keys, no model calls:
 * every answer is computed from the seeded company policies and the live
 * demo data. The assistant can also TAKE ACTION through controlled
 * workflows — the UI maps action ids to real handlers that log to audit.
 */
import type { HcmData } from "./types";
import { LEAVE_TYPES } from "./types";
import {
  absentToday,
  attendanceExceptions,
  balanceFor,
  expiringDocs,
  leaveDays,
  missingDocsList,
  payrollPrep,
  remindersFor,
  weekSummaryFor,
} from "./store";
import { prettyDate } from "./format";

export interface AssistantAction {
  id: string;
  label: string;
}

export interface AssistantAnswer {
  text: string;
  actions: AssistantAction[];
}

function firstName(full: string): string {
  return full.split(" ")[0];
}

function findEmployee(data: HcmData, q: string): { id: string; name: string } | null {
  const needle = q.toLowerCase();
  const hit = data.employees.find(
    (e) => needle.includes(e.name.toLowerCase()) || needle.includes(firstName(e.name).toLowerCase()),
  );
  return hit ? { id: hit.id, name: hit.name } : null;
}

export const ASSISTANT_CHIPS: string[] = [
  "Who is off today?",
  "Who is missing documents?",
  "What needs attention?",
  "Weekly summary",
  "Payroll prep",
  "Leave balances",
];

export function answerAssistant(data: HcmData, question: string): AssistantAnswer {
  const q = question.trim().toLowerCase();
  const today = new Date();

  // Who is off / absent today
  if (/(off today|absent|who is off|on leave today)/.test(q)) {
    const absent = absentToday(data, today);
    if (absent.length === 0) {
      return { text: "Nobody is on approved leave today. The team is all in.", actions: [{ id: "go-leave", label: "Open Leave" }] };
    }
    const lines = absent.map((a) => `• ${a.name} — ${a.type}`);
    const cover =
      data.settings.industryMode === "care-home"
        ? "\n\nCare-home mode: each person off today needs cover arranged — check the Overview attention list."
        : "";
    return {
      text: `On approved leave today:\n${lines.join("\n")}${cover}`,
      actions: [{ id: "go-leave", label: "Open Leave" }],
    };
  }

  // Missing documents (+ send reminders action)
  if (/(missing document|missing doc|documents missing|outstanding document|who.*missing)/.test(q)) {
    const missing = missingDocsList(data);
    if (missing.length === 0) {
      return { text: "Nobody is missing onboarding documents. Everyone is complete.", actions: [{ id: "go-tasks", label: "Open Tasks" }] };
    }
    const lines = missing.map((m) => `• ${m.name} — ${m.missing.length} missing: ${m.missing.join(", ")}`);
    return {
      text: `${missing.length} ${missing.length === 1 ? "person is" : "people are"} missing documents:\n${lines.join("\n")}\n\nI can send each of them a reminder — it shows up as an in-app notification and is logged in the audit trail.`,
      actions: [
        { id: "send-reminders", label: "Send reminders for missing documents" },
        { id: "go-tasks", label: "Open Tasks" },
      ],
    };
  }

  // Leave balances (optionally for one person)
  if (/(balance|leave balance|how much leave|days left)/.test(q)) {
    const emp = findEmployee(data, q);
    if (emp) {
      const parts = LEAVE_TYPES.map((t) => `${t.label}: ${balanceFor(data, emp.id, t.id)} days left`).join(", ");
      return { text: `${emp.name} — ${parts}.`, actions: [{ id: "go-leave", label: "Open Leave" }] };
    }
    const lines = data.employees.map((e) => {
      const vac = balanceFor(data, e.id, "vacation");
      const sick = balanceFor(data, e.id, "sick");
      const pers = balanceFor(data, e.id, "personal");
      return `• ${e.name} — Vac ${vac}, Sick ${sick}, Personal ${pers}`;
    });
    return { text: `Leave balances (days left):\n${lines.join("\n")}`, actions: [{ id: "go-leave", label: "Open Leave" }] };
  }

  // Payroll preparation
  if (/(payroll|pay run|hours to pay)/.test(q)) {
    const prep = payrollPrep(data, today);
    return {
      text: `Payroll prep for ${prep.weekLabel}:\n• ${prep.totalHours} approved hours\n• ${prep.overtimeHours} overtime hours\n• ${prep.approvedLeaveDays} approved leave days in the week\n\nThe full per-person breakdown and a CSV export are on Reports. Payroll itself still runs in Accounting & Payroll — HCM only prepares the numbers.`,
      actions: [{ id: "go-reports", label: "Open Reports" }],
    };
  }

  // Weekly summary
  if (/(weekly summary|summary|this week|how did the week)/.test(q)) {
    const week = weekSummaryFor(data, today);
    const pending = data.leaves.filter((l) => l.status === "pending").length;
    const exceptions = attendanceExceptions(data);
    const missing = missingDocsList(data);
    return {
      text:
        `This week (${week.weekLabel}):\n` +
        `• ${week.totalHours} hours logged over ${week.daysLogged} day${week.daysLogged === 1 ? "" : "s"}\n` +
        `• ${week.byEmployee.map((r) => `${r.name} ${r.hours}h`).join(", ")}\n` +
        `• ${pending} leave request${pending === 1 ? "" : "s"} waiting for approval\n` +
        `• ${exceptions.length} attendance exception${exceptions.length === 1 ? "" : "s"}\n` +
        `• ${missing.length} ${missing.length === 1 ? "person" : "people"} missing onboarding documents`,
      actions: [{ id: "go-reports", label: "Open Reports" }],
    };
  }

  // Attendance exceptions / overtime
  if (/(overtime|exception|clock|attendance)/.test(q)) {
    const exceptions = attendanceExceptions(data);
    if (exceptions.length === 0) {
      return { text: "No attendance exceptions right now — nobody over 8 hours in a day, and no missing clock-outs.", actions: [{ id: "go-time", label: "Open Time" }] };
    }
    return {
      text: `Attendance exceptions:\n${exceptions.map((e) => `• ${e.text}`).join("\n")}`,
      actions: [{ id: "go-time", label: "Open Time" }],
    };
  }

  // Onboarding status
  if (/(onboard|new hire|new employee)/.test(q)) {
    const incomplete = data.employees.filter((e) => e.documents.some((d) => !d.done));
    const total = data.employees.reduce((s, e) => s + e.documents.filter((d) => d.done).length, 0);
    const all = data.employees.reduce((s, e) => s + e.documents.length, 0);
    const lines = incomplete.map((e) => {
      const done = e.documents.filter((d) => d.done).length;
      return `• ${e.name} — ${done} of ${e.documents.length} done`;
    });
    return {
      text: `Onboarding overall: ${total} of ${all} items done.\n${lines.length ? lines.join("\n") : "Everyone is fully onboarded."}`,
      actions: [
        { id: "send-reminders", label: "Send reminders for missing documents" },
        { id: "go-tasks", label: "Open Tasks" },
      ],
    };
  }

  // What needs attention / outstanding
  if (/(attention|outstanding|waiting|what.*(need|todo|to do)|remind)/.test(q)) {
    const reminders = remindersFor(data);
    const pending = data.leaves.filter((l) => l.status === "pending");
    const expiring = expiringDocs(data);
    const parts: string[] = [];
    if (pending.length) parts.push(`• ${pending.length} leave request${pending.length === 1 ? "" : "s"} waiting for approval`);
    if (expiring.length) parts.push(`• ${expiring.length} company document${expiring.length === 1 ? "" : "s"} expiring or expired`);
    if (reminders.length) parts.push(`• ${reminders.length} reminder${reminders.length === 1 ? "" : "s"} open in total`);
    return {
      text: parts.length ? `What needs attention right now:\n${parts.join("\n")}` : "Nothing needs attention right now.",
      actions: [
        { id: "go-overview", label: "Open Overview" },
        { id: "send-reminders", label: "Send reminders for missing documents" },
      ],
    };
  }

  // Probation
  if (/probation/.test(q)) {
    const now = new Date();
    const lines = data.employees
      .map((e) => {
        const end = new Date(new Date(e.startDate + "T00:00:00").getTime() + e.probationMonths * 30 * 86400000);
        const left = Math.round((new Date(end.getFullYear(), end.getMonth(), end.getDate()).getTime() - new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) / 86400000);
        return { e, left };
      })
      .filter((r) => r.left >= 0 && r.left <= 45)
      .map((r) => `• ${r.e.name} — probation ends ${prettyDate(new Date(new Date(r.e.startDate + "T00:00:00").getTime() + r.e.probationMonths * 30 * 86400000))} (in ${r.left} days)`);
    return {
      text: lines.length ? `Probation ending soon:\n${lines.join("\n")}` : "No probation periods end in the next 45 days.",
      actions: [{ id: "go-employees", label: "Open Employees" }],
    };
  }

  return {
    text:
      "I work from your company data — no guessing. I can tell you:\n" +
      "• Who is off today, and who is missing documents\n" +
      "• Leave balances (for everyone, or name a person)\n" +
      "• What needs attention, and the weekly summary\n" +
      "• Payroll prep numbers and attendance exceptions\n\n" +
      "Try one of the suggestions below, or ask in your own words.",
    actions: [{ id: "go-overview", label: "Open Overview" }],
  };
}
