export type Gender = "M" | "F";

export interface Student {
  id: string;
  admissionNo: string;
  registerNo?: string;
  name: string;
  gender: Gender;
  classNumber: string;
  division?: string;
  active: boolean;
}

export interface Settings {
  seatCodeFormat: string;
  classColors?: Record<string, string>; // classNumber -> hex color
}

export interface HallBlock {
  id: string;
  name: string; // e.g. "Left", "Center", "Right"
  rows: number;
  cols: number;
}

export interface Hall {
  id: string;
  name: string;
  hallNumber?: string;
  rows: number;
  cols: number;
  building?: string;
  floor?: string;
  reserved: string[]; // seat labels e.g. "A1"
  priorityClass?: string; // class to prioritize for this hall
  blocks?: HallBlock[];
}


export interface Invigilator {
  id: string;
  name: string;
  email?: string;
  designation?: string;
  active: boolean;
}

export type SessionSlot = "Morning" | "Afternoon" | "Evening";

export interface Exam {
  id: string;
  name: string;
  semester?: string;
  date: string;
  session?: SessionSlot;
  classNumbers: string[];
  hallIds: string[];
  rules: SeatingRules;
  createdAt: number;
  arrangement?: Arrangement;
  invigilatorAssignments?: Record<string, string[]>; // hallId -> invigilatorIds[]
  periodId?: string; // Link to ExaminationPeriod if created via timetable
  timetableEntryId?: string; // Link to TimetableEntry
  classSubjects?: Record<string, string>; // classNumber -> subject name
}

export interface TimetableEntry {
  id: string;
  date: string; // ISO date "2026-03-01"
  session: SessionSlot; // "Morning" | "Afternoon" | "Evening"
  subject: string; // general title or summary
  classSubjects?: Record<string, string>; // classNumber -> subject name for this session
  classNumbers: string[]; // classes writing this exam
  hallIds?: string[]; // Optional manual hall override
  hallMode?: "auto" | "all" | "custom"; // How halls are chosen
  rulesOverride?: Partial<SeatingRules>;
  status?: "pending" | "generated" | "error";
  examId?: string; // ID of generated Exam
  error?: string;
}

export interface ExaminationPeriod {
  id: string;
  name: string; // "2026 Annual Examination"
  startDate: string; // "2026-03-01"
  endDate: string; // "2026-03-20"
  classNumbers: string[]; // All classes participating in this period
  hallPool: string[]; // Hall IDs available for this period
  defaultRules: SeatingRules; // Default seating rules
  timetable: TimetableEntry[]; // The exam schedule
  createdAt: number;
  updatedAt: number;
}

export interface SeatingRules {
  sameClass: "never" | "gap" | "sameRow" | "any";
  gender: "mixed" | "separate" | "alternate" | "any";
  fillStrategy: "fill" | "balance" | "balance-class";
  balanceClassesEqually?: boolean;
  direction: "front-back" | "back-front" | "snake" | "random";
  leaveAlternate: boolean;
  priority: "girls" | "boys" | "class" | "random";
  enableClassPriority?: boolean;
  fixClassSeats?: boolean;
  fixClassSeatsMaxGap?: boolean;
}

export interface SeatAssignment {
  hallId: string;
  seatLabel: string; // e.g. R1C2
  row: number;
  col: number;
  studentId: string | null; // null = reserved/empty
  reserved?: boolean;
}

export interface Arrangement {
  seats: SeatAssignment[];
  generatedAt: number;
  unallocated: string[]; // studentIds not seated
}
