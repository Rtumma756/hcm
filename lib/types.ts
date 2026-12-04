export type LeaveType = "vacation" | "sick" | "personal";
export type LeaveStatus = "pending" | "approved" | "declined";
export type Role = "owner" | "manager" | "employee";
export type IndustryMode = "general" | "care-home";
export type Screen =
  | "overview"
  | "employees"
  | "leave"
  | "time"
  | "tasks"
  | "documents"
  | "reports"
  | "assistant"
  | "settings";

export interface EmployeeDoc {
  id: string;
  label: string;
  done: boolean;
  /** ISO date the item is due (computed from the start date). */
  dueDate: string;
  /** Who owns the item: "HR" | "Finance" | "IT" | "Manager" | "Buddy". */
  owner: string;
}

export interface Credential {
  id: string;
  label: string;
  /** ISO expiry date. */
  expires: string;
}

export interface TimelineEvent {
  date: string; // ISO yyyy-mm-dd
  text: string;
}

export interface Employee {
  id: string;
  name: string;
  role: string;
  department: string;
  email: string;
  phone: string;
  startDate: string; // ISO yyyy-mm-dd
  manager: string;
  probationMonths: number;
  documents: EmployeeDoc[];
  /** Care-home credentials (shown only in care-home mode). */
  credentials: Credential[];
  /** ISO date a document reminder was last sent, if ever. */
  lastReminderSent?: string;
  timeline: TimelineEvent[];
}

export interface LeaveRequest {
  id: string;
  employeeId: string;
  type: LeaveType;
  start: string; // ISO yyyy-mm-dd
  end: string; // ISO yyyy-mm-dd
  reason: string;
  status: LeaveStatus;
  createdAt: string;
}

export interface TimeEntry {
  id: string;
  employeeId: string;
  date: string; // ISO yyyy-mm-dd
  hours: number;
  note: string;
}

/** A clock-in record: outTime null means the person never clocked out. */
export interface ClockIn {
  id: string;
  employeeId: string;
  date: string; // ISO yyyy-mm-dd
  inTime: string; // "HH:MM"
  outTime: string | null; // "HH:MM" or null
}

export interface AuditEvent {
  id: string;
  date: string; // ISO yyyy-mm-dd
  actor: string;
  action: string;
  detail: string;
}

export interface AppNotification {
  id: string;
  date: string; // ISO yyyy-mm-dd
  text: string;
  kind: "info" | "warning" | "action";
  read: boolean;
  targetScreen?: Screen;
  targetEmployeeId?: string;
  targetLeaveId?: string;
}

export interface CompanyDoc {
  id: string;
  name: string;
  category: string;
  owner: string;
  /** ISO expiry date, or null for no expiry. */
  expires: string | null;
}

export interface Settings {
  role: Role;
  industryMode: IndustryMode;
  companyName: string;
}

export interface HcmData {
  employees: Employee[];
  leaves: LeaveRequest[];
  time: TimeEntry[];
  clockIns: ClockIn[];
  audit: AuditEvent[];
  notifications: AppNotification[];
  docs: CompanyDoc[];
  dismissedReminders: string[];
  settings: Settings;
}

export const LEAVE_TYPES: { id: LeaveType; label: string }[] = [
  { id: "vacation", label: "Vacation" },
  { id: "sick", label: "Sick" },
  { id: "personal", label: "Personal" },
];

export const ANNUAL_ALLOWANCE: Record<LeaveType, number> = {
  vacation: 15,
  sick: 10,
  personal: 3,
};

/** Onboarding items with due-day offsets from the start date + owner. */
export const ONBOARDING_ITEMS: { id: string; label: string; dueDays: number; owner: string }[] = [
  { id: "offer", label: "Offer letter signed", dueDays: 0, owner: "HR" },
  { id: "id-docs", label: "ID & work documents", dueDays: 3, owner: "HR" },
  { id: "payroll", label: "Payroll & bank details", dueDays: 5, owner: "Finance" },
  { id: "laptop", label: "Laptop & accounts set up", dueDays: 7, owner: "IT" },
  { id: "training", label: "Welcome training", dueDays: 14, owner: "Manager" },
  { id: "buddy", label: "Buddy intro", dueDays: 21, owner: "Buddy" },
];

export const DEPARTMENTS = ["Design", "Engineering", "Sales", "People", "Finance"];

export const ROLES: { id: Role; label: string }[] = [
  { id: "owner", label: "Owner" },
  { id: "manager", label: "Manager" },
  { id: "employee", label: "Employee" },
];

export const PAYROLL_URL = "https://accounting-payroll.vercel.app";
export const CARE_HANDOVER_URL = "https://care-handover-ltc.vercel.app";
