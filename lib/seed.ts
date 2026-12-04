import type {
  AppNotification,
  AuditEvent,
  ClockIn,
  CompanyDoc,
  Credential,
  Employee,
  HcmData,
  LeaveRequest,
  TimeEntry,
} from "./types";
import { ONBOARDING_ITEMS } from "./types";

export function iso(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function addDays(d: Date, n: number): Date {
  const c = new Date(d);
  c.setDate(c.getDate() + n);
  return c;
}

export function todayIso(): string {
  return iso(new Date());
}

export function mondayOfWeek(d: Date): Date {
  const c = new Date(d);
  const day = c.getDay(); // 0 Sun .. 6 Sat
  const diff = day === 0 ? -6 : 1 - day;
  c.setDate(c.getDate() + diff);
  c.setHours(0, 0, 0, 0);
  return c;
}

const FIRST_NAMES = [
  "Ava", "Liam", "Maya", "Noah", "Zoe", "Ethan", "Ruby", "Owen", "Ivy", "Lucas", "Nina", "Felix",
];
const LAST_NAMES = [
  "Bennett", "Carter", "Doshi", "Ellis", "Fraser", "Gupta", "Hayes", "Iversen", "Jain", "Kaur", "Lopez", "Mehta",
];
const ROLES: Record<string, string[]> = {
  Design: ["Product Designer", "Brand Designer", "UX Researcher"],
  Engineering: ["Frontend Engineer", "Backend Engineer", "QA Engineer"],
  Sales: ["Account Executive", "Sales Lead", "Customer Success"],
  People: ["People Lead", "Recruiter", "Office Manager"],
  Finance: ["Bookkeeper", "Finance Analyst"],
};
const DEPARTMENTS = ["Design", "Engineering", "Sales", "People", "Finance"];

// Start dates are relative to "today" so probation and calendar
// reminders always read correctly whenever the demo is reset.
const START_OFFSET_DAYS = [-540, -400, -300, -210, -150, -120, -90, -60, -35, -20, -10, -3];

function docsFor(index: number, startOffset: number, start: Date): Employee["documents"] {
  // Recent hires still have a few documents to finish; everyone else is done.
  const pending = startOffset >= -35 ? 2 : startOffset >= -90 ? 1 : 0;
  return ONBOARDING_ITEMS.map((item, i) => ({
    id: item.id,
    label: item.label,
    done: i < ONBOARDING_ITEMS.length - pending,
    dueDate: iso(addDays(start, item.dueDays)),
    owner: item.owner,
  }));
}

/** Care-home credentials: deterministic per employee, some expiring soon. */
function credentialsFor(index: number, now: Date): Credential[] {
  const sets: { label: string; offset: number }[][] = [
    [{ label: "First Aid / CPR", offset: 20 }, { label: "PSW certificate", offset: 200 }],
    [{ label: "First Aid / CPR", offset: 90 }, { label: "Vulnerable sector check", offset: 300 }],
    [{ label: "First Aid / CPR", offset: -2 }, { label: "PSW certificate", offset: 45 }],
    [{ label: "Food handler certificate", offset: 60 }, { label: "First Aid / CPR", offset: 120 }],
    [{ label: "PSW certificate", offset: 15 }, { label: "Vulnerable sector check", offset: 240 }],
    [{ label: "First Aid / CPR", offset: 180 }, { label: "WHMIS training", offset: 30 }],
    [{ label: "PSW certificate", offset: 75 }, { label: "First Aid / CPR", offset: 10 }],
    [{ label: "Vulnerable sector check", offset: 150 }, { label: "PSW certificate", offset: 260 }],
    [{ label: "First Aid / CPR", offset: 5 }, { label: "Food handler certificate", offset: 95 }],
    [{ label: "WHMIS training", offset: 40 }, { label: "First Aid / CPR", offset: 210 }],
    [{ label: "PSW certificate", offset: -6 }, { label: "Vulnerable sector check", offset: 80 }],
    [{ label: "First Aid / CPR", offset: 130 }, { label: "PSW certificate", offset: 170 }],
  ];
  return sets[index % sets.length].map((c, i) => ({
    id: `cred-${index + 1}-${i + 1}`,
    label: c.label,
    expires: iso(addDays(now, c.offset)),
  }));
}

export function seedData(): HcmData {
  const now = new Date();
  const employees: Employee[] = FIRST_NAMES.map((first, i) => {
    const last = LAST_NAMES[i];
    const dept = DEPARTMENTS[i % DEPARTMENTS.length];
    const roles = ROLES[dept];
    const role = roles[i % roles.length];
    const start = addDays(now, START_OFFSET_DAYS[i]);
    return {
      id: `emp-${i + 1}`,
      name: `${first} ${last}`,
      role,
      department: dept,
      email: `${first.toLowerCase()}.${last.toLowerCase()}@northview.example`,
      phone: `416-555-01${String(10 + i)}`,
      startDate: iso(start),
      manager: i === 3 ? "—" : "Maya Chen",
      probationMonths: 6,
      documents: docsFor(i, START_OFFSET_DAYS[i], start),
      credentials: credentialsFor(i, now),
      timeline: [
        { date: iso(start), text: `Joined Northview Studio as ${role}` },
        ...(START_OFFSET_DAYS[i] <= -90
          ? [{ date: iso(addDays(now, -30)), text: "Completed quarterly review" }]
          : []),
      ],
    };
  });

  const leaves: LeaveRequest[] = [
    {
      id: "leave-1",
      employeeId: "emp-2",
      type: "vacation",
      start: iso(addDays(now, -12)),
      end: iso(addDays(now, -10)),
      reason: "Family trip",
      status: "approved",
      createdAt: iso(addDays(now, -20)),
    },
    {
      id: "leave-2",
      employeeId: "emp-5",
      type: "sick",
      start: iso(addDays(now, -6)),
      end: iso(addDays(now, -6)),
      reason: "Flu",
      status: "approved",
      createdAt: iso(addDays(now, -7)),
    },
    {
      id: "leave-3",
      employeeId: "emp-1",
      type: "vacation",
      start: iso(addDays(now, 10)),
      end: iso(addDays(now, 12)),
      reason: "Holiday",
      status: "pending",
      createdAt: iso(addDays(now, -1)),
    },
    {
      id: "leave-4",
      employeeId: "emp-7",
      type: "vacation",
      start: iso(addDays(now, 17)),
      end: iso(addDays(now, 21)),
      reason: "Wedding",
      status: "approved",
      createdAt: iso(addDays(now, -4)),
    },
  ];

  // This week's timesheet entries (Mon–Thu) for three employees.
  const monday = mondayOfWeek(now);
  const time: TimeEntry[] = [];
  let n = 1;
  for (const empId of ["emp-1", "emp-2", "emp-3"]) {
    for (let d = 0; d < 4; d++) {
      time.push({
        id: `time-${n++}`,
        employeeId: empId,
        date: iso(addDays(monday, d)),
        hours: 8,
        note: d === 0 ? "Sprint planning" : d === 1 ? "Project work" : "Project work",
      });
    }
  }

  // One open clock-in from yesterday — the missing-clock-out exception.
  const clockIns: ClockIn[] = [
    {
      id: "clock-1",
      employeeId: "emp-4",
      date: iso(addDays(now, -1)),
      inTime: "09:05",
      outTime: null,
    },
  ];

  const docs: CompanyDoc[] = [
    { id: "doc-1", name: "Business liability insurance", category: "Insurance", owner: "Owner", expires: iso(addDays(now, 45)) },
    { id: "doc-2", name: "WSIB certificate", category: "Compliance", owner: "Owner", expires: iso(addDays(now, 12)) },
    { id: "doc-3", name: "Health & safety policy", category: "Policy", owner: "HR", expires: null },
    { id: "doc-4", name: "Employment standards poster", category: "Compliance", owner: "HR", expires: iso(addDays(now, -5)) },
    { id: "doc-5", name: "First aid kit inspection", category: "Safety", owner: "Office Manager", expires: iso(addDays(now, 20)) },
  ];

  const audit: AuditEvent[] = [
    { id: "audit-1", date: iso(addDays(now, -2)), actor: "Maya Chen", action: "Leave approved", detail: "Liam Carter — vacation, 3 working days" },
    { id: "audit-2", date: iso(addDays(now, -1)), actor: "System", action: "Demo seeded", detail: "12 employees, 4 leave requests, 96h this week" },
  ];

  const notifications: AppNotification[] = [
    { id: "notif-1", date: todayIso(), text: "WSIB certificate expires in 12 days — renew it before it lapses.", kind: "warning", read: false, targetScreen: "documents" },
    { id: "notif-2", date: todayIso(), text: "Ava Bennett's vacation request is waiting for approval.", kind: "action", read: false, targetScreen: "leave", targetEmployeeId: "emp-1" },
  ];

  return {
    employees,
    leaves,
    time,
    clockIns,
    audit,
    notifications,
    docs,
    dismissedReminders: [],
    settings: { role: "owner", industryMode: "general", companyName: "Northview Studio" },
  };
}
