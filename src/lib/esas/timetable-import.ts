import Papa from "papaparse";
import type { SessionSlot, TimetableEntry } from "./types";

/**
 * Normalizes date string to YYYY-MM-DD format
 * Supports YYYY-MM-DD, DD/MM/YYYY, DD-MM-YYYY
 */
export function normalizeDate(raw: string): string {
  if (!raw) return "";
  const trimmed = raw.trim();

  // Already YYYY-MM-DD
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return trimmed;
  }

  // DD/MM/YYYY or DD-MM-YYYY
  const dmyMatch = trimmed.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (dmyMatch) {
    const day = dmyMatch[1].padStart(2, "0");
    const month = dmyMatch[2].padStart(2, "0");
    const year = dmyMatch[3];
    return `${year}-${month}-${day}`;
  }

  // Fallback date parsing
  const d = new Date(trimmed);
  if (!isNaN(d.getTime())) {
    return d.toISOString().slice(0, 10);
  }

  return trimmed;
}

/**
 * Normalizes session name to "Morning" | "Afternoon" | "Evening"
 */
export function normalizeSession(raw: string): SessionSlot {
  if (!raw) return "Morning";
  const lower = raw.trim().toLowerCase();
  if (lower.startsWith("aft") || lower === "an" || lower === "pm") return "Afternoon";
  if (lower.startsWith("eve") || lower === "night") return "Evening";
  return "Morning";
}

/**
 * Expands class representations like "1-5" or "1, 2, 3, 4" or "Class 1, Class 2" into an array of class numbers
 */
export function parseClassesString(raw: string): string[] {
  if (!raw) return [];
  const parts = raw.split(/[,;\/]+/).map((s) => s.trim()).filter(Boolean);
  const result: string[] = [];

  for (const part of parts) {
    // Check for range like "1-5" or "1 - 5" or "Class 1 - Class 5"
    const rangeMatch = part.match(/(?:class\s*)?(\d+)\s*[-–—]\s*(?:class\s*)?(\d+)/i);
    if (rangeMatch) {
      const start = parseInt(rangeMatch[1], 10);
      const end = parseInt(rangeMatch[2], 10);
      if (!isNaN(start) && !isNaN(end) && start <= end && end - start <= 30) {
        for (let i = start; i <= end; i++) {
          result.push(String(i));
        }
        continue;
      }
    }

    // Clean "Class 10" -> "10" if mostly numeric, or preserve
    const cleaned = part.replace(/^class\s+/i, "").trim();
    if (cleaned) {
      result.push(cleaned);
    }
  }

  return Array.from(new Set(result));
}

export interface ParseTimetableResult {
  entries: TimetableEntry[];
  errors: string[];
}

/**
 * Parse CSV text into TimetableEntry array with support for per-class subjects
 */
export function parseTimetableCSV(csvContent: string, allowedClasses?: string[]): ParseTimetableResult {
  const errors: string[] = [];

  const parsed = Papa.parse<Record<string, string>>(csvContent, {
    header: true,
    skipEmptyLines: "greedy",
    transformHeader: (header) => header.trim().toLowerCase(),
  });

  if (parsed.errors && parsed.errors.length > 0) {
    for (const err of parsed.errors) {
      errors.push(`Row ${err.row ?? "?"}: ${err.message}`);
    }
  }

  const allowedSet = allowedClasses && allowedClasses.length > 0 ? new Set(allowedClasses) : null;

  // Group rows by date + session
  const sessionGroupMap = new Map<
    string,
    {
      date: string;
      session: SessionSlot;
      classes: string[];
      classSubjects: Record<string, string>;
      subjectsList: string[];
    }
  >();

  const rows = parsed.data;
  rows.forEach((row, idx) => {
    const dateRaw = row["date"] || row["exam date"] || row["day"] || "";
    const sessionRaw = row["session"] || row["slot"] || row["time"] || "";
    const subjectRaw = row["subject"] || row["paper"] || row["exam"] || row["name"] || "";
    const classesRaw = row["classes"] || row["class"] || row["grades"] || row["class numbers"] || "";

    const date = normalizeDate(dateRaw);
    if (!date) {
      errors.push(`Row ${idx + 2}: Missing or invalid Date`);
      return;
    }

    const session = normalizeSession(sessionRaw);
    const subject = subjectRaw.trim() || "Exam";
    let classNumbers = parseClassesString(classesRaw);

    // If allowedClasses is specified, filter out any unselected classes
    if (allowedSet) {
      classNumbers = classNumbers.filter((c) => allowedSet.has(c));
    }

    // Skip row if no participating classes remain
    if (classNumbers.length === 0) {
      return;
    }

    const groupKey = `${date}__${session}`;
    if (!sessionGroupMap.has(groupKey)) {
      sessionGroupMap.set(groupKey, {
        date,
        session,
        classes: [],
        classSubjects: {},
        subjectsList: [],
      });
    }

    const group = sessionGroupMap.get(groupKey)!;
    for (const cls of classNumbers) {
      if (!group.classes.includes(cls)) {
        group.classes.push(cls);
      }
      group.classSubjects[cls] = subject;
    }
    if (!group.subjectsList.includes(subject)) {
      group.subjectsList.push(subject);
    }
  });

  const entries: TimetableEntry[] = [];
  let index = 0;
  for (const group of sessionGroupMap.values()) {
    if (group.classes.length === 0) continue;

    // Sort classes numerically
    group.classes.sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" }));

    // Subject display: use Date + Session as the overall exam name/subject
    const subjectTitle = `${group.date} ${group.session}`;

    entries.push({
      id: `tt_${Date.now()}_${index++}_${Math.random().toString(36).slice(2, 6)}`,
      date: group.date,
      session: group.session,
      subject: subjectTitle || "Exam",
      classNumbers: group.classes,
      classSubjects: group.classSubjects,
      hallMode: "auto",
      status: "pending",
    });
  }

  return { entries, errors };
}

/**
 * Generate a downloadable CSV template with helpful examples
 */
export function generateTimetableTemplateCSV(availableClasses: string[] = []): string {
  const rows = [
    {
      Date: "2026-03-01",
      Session: "Morning",
      Subject: "Fiqh",
      Classes: "1",
    },
    {
      Date: "2026-03-01",
      Session: "Morning",
      Subject: "Hadith",
      Classes: "2",
    },
    {
      Date: "2026-03-01",
      Session: "Morning",
      Subject: "Thafseer",
      Classes: "3",
    }
  ];

  return Papa.unparse(rows);
}

/**
 * Export a timetable's entries to CSV format
 */
export function exportTimetableToCSV(entries: TimetableEntry[]): string {
  const rows: Array<Record<string, string>> = [];

  for (const e of entries) {
    if (e.classSubjects && Object.keys(e.classSubjects).length > 0) {
      for (const [cls, sub] of Object.entries(e.classSubjects)) {
        rows.push({
          Date: e.date,
          Session: e.session,
          Subject: sub,
          Classes: cls,
          Status: e.status || "pending",
        });
      }
    } else {
      rows.push({
        Date: e.date,
        Session: e.session,
        Subject: e.subject,
        Classes: e.classNumbers.join(", "),
        Status: e.status || "pending",
      });
    }
  }

  return Papa.unparse(rows);
}
