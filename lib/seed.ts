import type { Employee, HcmData, LeaveRequest, TimeEntry } from "./types";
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

function docsFor(index: number, startOffset: number): Employee["documents"] {
  // Recent hires still have a few documents to finish; everyone else is done.
  const pending = startOffset >= -35 ? 2 : startOffset >= -90 ? 1 : 0;
  return ONBOARDING_ITEMS.map((item, i) => ({
    id: item.id,
    label: item.label,
    done: i < ONBOARDING_ITEMS.length - pending,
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
      documents: docsFor(i, START_OFFSET_DAYS[i]),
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

  return { employees, leaves, time };
}
