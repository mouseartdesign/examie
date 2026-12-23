import type { ExaminationPeriod, TimetableEntry, Exam, Student, Hall, SeatingRules } from "./types";
import { generateArrangement } from "./allocator";

export interface SessionResult {
  entryId: string;
  date: string;
  session: string;
  subject: string;
  status: "success" | "warning" | "error";
  message?: string;
  exam?: Exam;
  studentCount: number;
  hallCount: number;
  seatedCount: number;
  unallocatedCount: number;
  hallNames: string[];
}

export interface BulkGenerationSummary {
  total: number;
  success: number;
  warnings: number;
  errors: number;
  seatedCount: number;
  unallocatedCount: number;
}

export interface BulkGenerationOutput {
  summary: BulkGenerationSummary;
  results: SessionResult[];
  createdOrUpdatedExams: Exam[];
  updatedPeriod: ExaminationPeriod;
}

/**
 * Calculates net available seats for a hall (grid capacity minus reserved seats)
 */
export function getHallAvailableCapacity(hall: Hall): number {
  const total = hall.rows * hall.cols;
  const reserved = (hall.reserved || []).length;
  return Math.max(0, total - reserved);
}

/**
 * Selects halls for a session based on student count and hallMode
 */
export function selectHallsForSession(
  mode: "auto" | "all" | "custom" = "auto",
  studentCount: number,
  hallPool: Hall[],
  customHallIds?: string[]
): Hall[] {
  if (hallPool.length === 0) return [];

  // Custom mode: strictly use customHallIds if valid
  if (mode === "custom" && customHallIds && customHallIds.length > 0) {
    const customSet = new Set(customHallIds);
    const selected = hallPool.filter((h) => customSet.has(h.id));
    if (selected.length > 0) return selected;
  }

  // All mode: use every hall in the pool
  if (mode === "all") {
    return [...hallPool];
  }

  // Auto mode: intelligently select the minimum number of halls needed
  // Sort halls by capacity descending to minimize room count
  const sortedHalls = [...hallPool].sort((a, b) => {
    const capA = getHallAvailableCapacity(a);
    const capB = getHallAvailableCapacity(b);
    return capB - capA;
  });

  const selected: Hall[] = [];
  let accumulatedSeats = 0;

  for (const hall of sortedHalls) {
    selected.push(hall);
    accumulatedSeats += getHallAvailableCapacity(hall);
    if (accumulatedSeats >= studentCount) {
      break;
    }
  }

  return selected.length > 0 ? selected : hallPool;
}

/**
 * Generates seating for a single TimetableEntry
 */
export function generateSingleSession(
  entry: TimetableEntry,
  period: ExaminationPeriod,
  allStudents: Student[],
  allHalls: Hall[],
  existingExam?: Exam,
  formatStr?: string
): SessionResult {
  // 1. Filter active students for this session's classes
  const participatingStudents = allStudents.filter(
    (s) => s.active !== false && entry.classNumbers.includes(s.classNumber)
  );
  const studentCount = participatingStudents.length;

  if (studentCount === 0) {
    return {
      entryId: entry.id,
      date: entry.date,
      session: entry.session,
      subject: entry.subject,
      status: "error",
      message: `No active students found in classes: ${entry.classNumbers.join(", ")}`,
      studentCount: 0,
      hallCount: 0,
      seatedCount: 0,
      unallocatedCount: 0,
      hallNames: [],
    };
  }

  // 2. Identify hall pool for this period
  const poolHalls = allHalls.filter((h) => period.hallPool.includes(h.id));
  const candidateHalls = poolHalls.length > 0 ? poolHalls : allHalls;

  if (candidateHalls.length === 0) {
    return {
      entryId: entry.id,
      date: entry.date,
      session: entry.session,
      subject: entry.subject,
      status: "error",
      message: "No exam halls available in the pool",
      studentCount,
      hallCount: 0,
      seatedCount: 0,
      unallocatedCount: studentCount,
      hallNames: [],
    };
  }

  // 3. Select halls based on hallMode
  const selectedHalls = selectHallsForSession(
    entry.hallMode || "auto",
    studentCount,
    candidateHalls,
    entry.hallIds
  );

  const totalSeats = selectedHalls.reduce((acc, h) => acc + getHallAvailableCapacity(h), 0);

  // 4. Merge default rules with per-session override
  const rules: SeatingRules = {
    ...period.defaultRules,
    ...(entry.rulesOverride || {}),
  };

  // 5. Construct Exam object
  const examId = entry.examId || existingExam?.id || `exm_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const examName = `${entry.subject} (${entry.session})`;

  const exam: Exam = {
    id: examId,
    name: examName,
    date: entry.date,
    session: entry.session,
    classNumbers: entry.classNumbers,
    hallIds: selectedHalls.map((h) => h.id),
    rules,
    createdAt: existingExam?.createdAt || Date.now(),
    periodId: period.id,
    timetableEntryId: entry.id,
    invigilatorAssignments: existingExam?.invigilatorAssignments || {},
    classSubjects: entry.classSubjects || existingExam?.classSubjects || {},
  };

  // 6. Run core allocator
  try {
    const arrangement = generateArrangement(exam, allStudents, allHalls, formatStr);
    exam.arrangement = arrangement;

    const seatedCount = arrangement.seats.filter((s) => s.studentId).length;
    const unallocatedCount = arrangement.unallocated.length;

    let status: "success" | "warning" = "success";
    let message = `Successfully seated ${seatedCount} students in ${selectedHalls.length} halls.`;

    if (unallocatedCount > 0) {
      status = "warning";
      message = `${unallocatedCount} students could not be seated due to capacity (Available seats: ${totalSeats}, Students: ${studentCount}).`;
    }

    return {
      entryId: entry.id,
      date: entry.date,
      session: entry.session,
      subject: entry.subject,
      status,
      message,
      exam,
      studentCount,
      hallCount: selectedHalls.length,
      seatedCount,
      unallocatedCount,
      hallNames: selectedHalls.map((h) => h.name || h.hallNumber || h.id),
    };
  } catch (err: any) {
    return {
      entryId: entry.id,
      date: entry.date,
      session: entry.session,
      subject: entry.subject,
      status: "error",
      message: `Allocation error: ${err?.message || "Unknown error"}`,
      studentCount,
      hallCount: selectedHalls.length,
      seatedCount: 0,
      unallocatedCount: studentCount,
      hallNames: selectedHalls.map((h) => h.name || h.hallNumber || h.id),
    };
  }
}

/**
 * Bulk generates all or pending sessions for an ExaminationPeriod
 */
export function generateAllPeriodSessions(
  period: ExaminationPeriod,
  allStudents: Student[],
  allHalls: Hall[],
  existingExams: Exam[],
  options?: { forceRegenerateAll?: boolean; formatStr?: string }
): BulkGenerationOutput {
  const force = !!options?.forceRegenerateAll;
  const existingExamMap = new Map<string, Exam>();
  for (const ex of existingExams) {
    if (ex.id) existingExamMap.set(ex.id, ex);
    if (ex.timetableEntryId) existingExamMap.set(ex.timetableEntryId, ex);
  }

  const results: SessionResult[] = [];
  const createdOrUpdatedExams: Exam[] = [];
  const updatedTimetable: TimetableEntry[] = [];

  let successCount = 0;
  let warningCount = 0;
  let errorCount = 0;
  let totalSeated = 0;
  let totalUnallocated = 0;

  for (const entry of period.timetable) {
    // If not forcing, skip already generated entries that have a valid exam with seated students
    if (!force && entry.status === "generated" && entry.examId && existingExamMap.has(entry.examId)) {
      const existing = existingExamMap.get(entry.examId)!;
      const seated = existing.arrangement?.seats.filter((s) => s.studentId).length || 0;
      const unallocated = existing.arrangement?.unallocated.length || 0;

      if (seated > 0) {
        results.push({
          entryId: entry.id,
          date: entry.date,
          session: entry.session,
          subject: entry.subject,
          status: unallocated > 0 ? "warning" : "success",
          message: "Previously generated",
          exam: existing,
          studentCount: seated + unallocated,
          hallCount: existing.hallIds.length,
          seatedCount: seated,
          unallocatedCount: unallocated,
          hallNames: existing.hallIds.map((hId) => allHalls.find((h) => h.id === hId)?.name || hId),
        });

        if (unallocated > 0) warningCount++;
        else successCount++;
        totalSeated += seated;
        totalUnallocated += unallocated;

        updatedTimetable.push(entry);
        continue;
      }
    }

    // Generate session
    const existing = entry.examId ? existingExamMap.get(entry.examId) : undefined;
    const sessionRes = generateSingleSession(entry, period, allStudents, allHalls, existing, options?.formatStr);

    results.push(sessionRes);

    if (sessionRes.status === "success") {
      successCount++;
    } else if (sessionRes.status === "warning") {
      warningCount++;
    } else {
      errorCount++;
    }

    totalSeated += sessionRes.seatedCount;
    totalUnallocated += sessionRes.unallocatedCount;

    if (sessionRes.exam) {
      createdOrUpdatedExams.push(sessionRes.exam);
      updatedTimetable.push({
        ...entry,
        status: sessionRes.status === "error" ? "error" : "generated",
        examId: sessionRes.exam.id,
        hallIds: sessionRes.exam.hallIds,
        error: sessionRes.status === "error" ? sessionRes.message : undefined,
      });
    } else {
      updatedTimetable.push({
        ...entry,
        status: "error",
        error: sessionRes.message,
      });
    }
  }

  const updatedPeriod: ExaminationPeriod = {
    ...period,
    timetable: updatedTimetable,
    updatedAt: Date.now(),
  };

  return {
    summary: {
      total: period.timetable.length,
      success: successCount,
      warnings: warningCount,
      errors: errorCount,
      seatedCount: totalSeated,
      unallocatedCount: totalUnallocated,
    },
    results,
    createdOrUpdatedExams,
    updatedPeriod,
  };
}
