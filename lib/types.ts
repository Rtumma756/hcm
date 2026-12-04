export type LeaveType = "vacation" | "sick" | "personal";
export type LeaveStatus = "pending" | "approved" | "declined";

export interface EmployeeDoc {
  id: string;
  label: string;
  done: boolean;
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

export interface HcmData {
  employees: Employee[];
  leaves: LeaveRequest[];
  time: TimeEntry[];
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

export const ONBOARDING_ITEMS: { id: string; label: string }[] = [
  { id: "offer", label: "Offer letter signed" },
  { id: "id-docs", label: "ID & work documents" },
  { id: "payroll", label: "Payroll & bank details" },
  { id: "laptop", label: "Laptop & accounts set up" },
  { id: "training", label: "Welcome training" },
  { id: "buddy", label: "Buddy intro" },
];

export const DEPARTMENTS = ["Design", "Engineering", "Sales", "People", "Finance"];

export const PAYROLL_URL = "https://accounting-payroll.vercel.app";
