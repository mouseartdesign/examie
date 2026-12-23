import type { Invigilator, Exam, Hall } from "./types";

export interface InvigilatorDutyConfig {
  avoidConsecutiveDuties: boolean; // Avoid assigning to both Morning and Afternoon on the same day
  maxDutiesPerDay: number; // Maximum duties per teacher per day (usually 1 or 2)
  teachersPerHall: number; // Number of invigilators per hall (default: 1)
  balanceDuties: boolean; // Distribute duties fairly so all teachers have similar counts
}

export interface InvigilatorConflict {
  type: "same_session" | "consecutive_session" | "daily_limit_exceeded";
  invigilatorId: string;
  invigilatorName: string;
  date: string;
  session: string;
  description: string;
}

export interface AutoAssignInvigilatorOutput {
  updatedExams: Exam[];
  totalAssignments: number;
  conflicts: InvigilatorConflict[];
  unassignedHalls: Array<{
    examId: string;
    examName: string;
    date: string;
    session: string;
    hallId: string;
    hallName: string;
  }>;
  dutyDistribution: Record<string, number>; // invigilatorId -> count
}

/**
 * Automatically assigns active invigilators across all provided exams
 */
export function autoAssignPeriodInvigilators(
  exams: Exam[],
  invigilators: Invigilator[],
  halls: Hall[],
  config: Partial<InvigilatorDutyConfig> = {}
): AutoAssignInvigilatorOutput {
  const {
    avoidConsecutiveDuties = true,
    maxDutiesPerDay = 1,
    teachersPerHall = 1,
    balanceDuties = true,
  } = config;

  const activeTeachers = invigilators.filter((t) => t.active !== false);
  const hallMap = new Map(halls.map((h) => [h.id, h]));

  if (activeTeachers.length === 0) {
    return {
      updatedExams: exams,
      totalAssignments: 0,
      conflicts: [],
      unassignedHalls: [],
      dutyDistribution: {},
    };
  }

  // Track duty count per teacher
  const dutyCounts: Record<string, number> = {};
  for (const t of activeTeachers) {
    dutyCounts[t.id] = 0;
  }

  // Track daily assignments: date -> invigilatorId -> session[]
  const dailyAssignments: Record<string, Record<string, string[]>> = {};

  const unassignedHalls: AutoAssignInvigilatorOutput["unassignedHalls"] = [];
  const conflicts: InvigilatorConflict[] = [];

  // Sort exams chronologically
  const sortedExams = [...exams].sort((a, b) => {
    const dComp = (a.date || "").localeCompare(b.date || "");
    if (dComp !== 0) return dComp;
    const sessOrder: Record<string, number> = { Morning: 1, Afternoon: 2, Evening: 3 };
    return (sessOrder[a.session || "Morning"] || 1) - (sessOrder[b.session || "Morning"] || 1);
  });

  const updatedExams: Exam[] = [];

  for (const exam of sortedExams) {
    const date = exam.date;
    const session = exam.session || "Morning";

    if (!dailyAssignments[date]) {
      dailyAssignments[date] = {};
    }

    const currentAssignments: Record<string, string[]> = { ...(exam.invigilatorAssignments || {}) };

    for (const hallId of exam.hallIds) {
      const hall = hallMap.get(hallId);
      const hallName = hall?.name || hall?.hallNumber || hallId;

      // Existing assignment for this hall if already manually set
      const existing = currentAssignments[hallId] || [];
      if (existing.length >= teachersPerHall) {
        // Already filled, just register counts
        for (const tid of existing) {
          if (dutyCounts[tid] !== undefined) dutyCounts[tid]++;
          if (!dailyAssignments[date][tid]) dailyAssignments[date][tid] = [];
          dailyAssignments[date][tid].push(session);
        }
        continue;
      }

      // Find candidates for this hall
      const needed = teachersPerHall - existing.length;
      const newlyAssigned: string[] = [];

      for (let slot = 0; slot < needed; slot++) {
        // Filter eligible teachers
        const candidates = activeTeachers.filter((t) => {
          // Already assigned in this hall
          if (existing.includes(t.id) || newlyAssigned.includes(t.id)) return false;

          const teacherDayDuties = dailyAssignments[date][t.id] || [];

          // Conflict 1: Already assigned to another hall in the exact same session!
          if (teacherDayDuties.includes(session)) return false;

          // Conflict 2: Exceeds max duties per day
          if (teacherDayDuties.length >= maxDutiesPerDay) return false;

          // Conflict 3: Consecutive duties (if avoidConsecutiveDuties is on and has morning/afternoon)
          if (avoidConsecutiveDuties && teacherDayDuties.length > 0) {
            return false;
          }

          return true;
        });

        if (candidates.length === 0) {
          // Fallback: relax consecutive duty rule if needed
          const fallbackCandidates = activeTeachers.filter((t) => {
            if (existing.includes(t.id) || newlyAssigned.includes(t.id)) return false;
            const teacherDayDuties = dailyAssignments[date][t.id] || [];
            if (teacherDayDuties.includes(session)) return false;
            return teacherDayDuties.length < maxDutiesPerDay + 1;
          });

          if (fallbackCandidates.length > 0) {
            // Sort by lowest total duty count to keep it balanced
            fallbackCandidates.sort((a, b) => (dutyCounts[a.id] || 0) - (dutyCounts[b.id] || 0));
            const chosen = fallbackCandidates[0];
            newlyAssigned.push(chosen.id);
            dutyCounts[chosen.id] = (dutyCounts[chosen.id] || 0) + 1;
            if (!dailyAssignments[date][chosen.id]) dailyAssignments[date][chosen.id] = [];
            dailyAssignments[date][chosen.id].push(session);
          } else {
            unassignedHalls.push({
              examId: exam.id,
              examName: exam.name,
              date,
              session,
              hallId,
              hallName,
            });
          }
        } else {
          // Sort candidates by lowest duty count for fairness
          if (balanceDuties) {
            candidates.sort((a, b) => (dutyCounts[a.id] || 0) - (dutyCounts[b.id] || 0));
          }
          const chosen = candidates[0];
          newlyAssigned.push(chosen.id);
          dutyCounts[chosen.id] = (dutyCounts[chosen.id] || 0) + 1;
          if (!dailyAssignments[date][chosen.id]) dailyAssignments[date][chosen.id] = [];
          dailyAssignments[date][chosen.id].push(session);
        }
      }

      currentAssignments[hallId] = [...existing, ...newlyAssigned];
    }

    updatedExams.push({
      ...exam,
      invigilatorAssignments: currentAssignments,
    });
  }

  // Calculate total assignments made
  let totalAssignments = 0;
  for (const ex of updatedExams) {
    if (ex.invigilatorAssignments) {
      for (const tIds of Object.values(ex.invigilatorAssignments)) {
        totalAssignments += tIds.length;
      }
    }
  }

  return {
    updatedExams,
    totalAssignments,
    conflicts,
    unassignedHalls,
    dutyDistribution: dutyCounts,
  };
}

/**
 * Detects any scheduling conflicts in invigilator assignments across a set of exams
 */
export function detectInvigilatorConflicts(
  exams: Exam[],
  invigilators: Invigilator[]
): InvigilatorConflict[] {
  const teacherMap = new Map(invigilators.map((i) => [i.id, i.name]));
  const conflicts: InvigilatorConflict[] = [];

  // Key: date_session_invigilatorId -> list of { examName, hallId }
  const slotMap: Record<string, Array<{ examName: string; hallId: string }>> = {};

  for (const exam of exams) {
    const date = exam.date;
    const session = exam.session || "Morning";

    if (!exam.invigilatorAssignments) continue;

    for (const [hallId, tIds] of Object.entries(exam.invigilatorAssignments)) {
      for (const tid of tIds) {
        const key = `${date}_${session}_${tid}`;
        if (!slotMap[key]) slotMap[key] = [];
        slotMap[key].push({ examName: exam.name, hallId });

        if (slotMap[key].length === 2) {
          conflicts.push({
            type: "same_session",
            invigilatorId: tid,
            invigilatorName: teacherMap.get(tid) || tid,
            date,
            session,
            description: `Assigned to multiple halls on ${date} (${session})`,
          });
        }
      }
    }
  }

  return conflicts;
}
