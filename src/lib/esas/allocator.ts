import type { Arrangement, Exam, Hall, SeatAssignment, Student } from "./types";

export function seatLabel(hallNumber: string | undefined, row: number, col: number, formatStr: string = "H{hall}-S{seat}", cols: number = 10): string {
  const rowLetter = String.fromCharCode(65 + row);
  const seatNumber = (row * cols) + col + 1;
  const colPadded = String(col + 1).padStart(2, '0');
  const seatPadded = String(seatNumber).padStart(2, '0');

  return formatStr
    .replace(/{hall}/g, hallNumber || '')
    .replace(/{row_letter}/g, rowLetter)
    .replace(/{row}/g, String(row + 1))
    .replace(/{col}/g, String(col + 1))
    .replace(/{col_padded}/g, colPadded)
    .replace(/{seat}/g, String(seatNumber))
    .replace(/{seat_padded}/g, seatPadded);
}

export function isSeatInHall(hall: Hall, r: number, c: number): boolean {
  if (r < 0 || c < 0 || r >= hall.rows || c >= hall.cols) return false;
  if (!hall.blocks || hall.blocks.length === 0) return true;
  let colOffset = 0;
  for (const block of hall.blocks) {
    if (c >= colOffset && c < colOffset + block.cols) {
      return r < block.rows;
    }
    colOffset += block.cols;
  }
  return false;
}

export function isPriorityClass(priorityClass: string | undefined, cls: string): boolean {
  if (!priorityClass) return false;
  return priorityClass.split(",").map(c => c.trim().toLowerCase()).includes(cls.toLowerCase());
}

export function getBenchColumns(hall: Hall | undefined, c: number): number[] {
  if (!hall) return [c - 1, c, c + 1].filter(x => x >= 0);
  if (hall.blocks && hall.blocks.length > 0) {
    let colOffset = 0;
    for (const block of hall.blocks) {
      if (c >= colOffset && c < colOffset + block.cols) {
        const cols: number[] = [];
        for (let i = 0; i < block.cols; i++) cols.push(colOffset + i);
        return cols;
      }
      colOffset += block.cols;
    }
  }
  // Single grid without blocks: if cols <= 3, the entire row is a bench
  if (hall.cols <= 3) {
    return Array.from({ length: hall.cols }, (_, i) => i);
  }
  // Chunks of 2 or 3 columns (e.g. 2-seater or 3-seater bench)
  const benchSize = hall.cols % 3 === 0 ? 3 : 2;
  const start = Math.floor(c / benchSize) * benchSize;
  const end = Math.min(hall.cols, start + benchSize);
  const cols: number[] = [];
  for (let i = start; i < end; i++) cols.push(i);
  return cols;
}

// Generate seat traversal order for a hall based on direction rule
function seatOrder(hall: Hall, direction: string): Array<{ row: number; col: number }> {
  const rawSeats: Array<{ row: number; col: number }> = [];
  if (direction === "back-front") {
    for (let r = hall.rows - 1; r >= 0; r--) for (let c = 0; c < hall.cols; c++) rawSeats.push({ row: r, col: c });
  } else if (direction === "snake") {
    for (let r = 0; r < hall.rows; r++) {
      if (r % 2 === 0) for (let c = 0; c < hall.cols; c++) rawSeats.push({ row: r, col: c });
      else for (let c = hall.cols - 1; c >= 0; c--) rawSeats.push({ row: r, col: c });
    }
  } else if (direction === "random") {
    for (let r = 0; r < hall.rows; r++) for (let c = 0; c < hall.cols; c++) rawSeats.push({ row: r, col: c });
    for (let i = rawSeats.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [rawSeats[i], rawSeats[j]] = [rawSeats[j], rawSeats[i]];
    }
  } else {
    for (let r = 0; r < hall.rows; r++) for (let c = 0; c < hall.cols; c++) rawSeats.push({ row: r, col: c });
  }
  return rawSeats.filter((s) => isSeatInHall(hall, s.row, s.col));
}

interface CellState {
  studentId: string | null;
  reserved: boolean;
  empty: boolean; // intentionally left blank
}

function neighborsOk(
  grid: CellState[][],
  r: number,
  c: number,
  student: Student,
  studentsById: Map<string, Student>,
  sameClass: string,
  gender: string,
  hall?: Hall,
): boolean {
  const H = grid.length;
  const W = grid[0].length;
  const adj: Array<[number, number]> = [
    [r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1],
  ];
  for (const [nr, nc] of adj) {
    if (nr < 0 || nc < 0 || nr >= H || nc >= W) continue;
    const cell = grid[nr][nc];
    if (!cell.studentId) continue;
    const other = studentsById.get(cell.studentId);
    if (!other) continue;
    if (sameClass === "never" && other.classNumber === student.classNumber) return false;
    if (gender === "alternate" && other.gender === student.gender) return false;
  }

  // When "never": SAME CLASS STUDENTS SHOULD NOT BE IN THE SAME BENCH
  // (bench is considered as the row parts or block)
  if (sameClass === "never" && hall) {
    const benchCols = getBenchColumns(hall, c);
    for (const bc of benchCols) {
      if (bc === c) continue;
      if (bc < 0 || bc >= W) continue;
      const cell = grid[r][bc];
      if (cell && cell.studentId) {
        const other = studentsById.get(cell.studentId);
        if (other && other.classNumber === student.classNumber) return false;
      }
    }
  }

  // one-seat-gap: check 1 and 2 away horizontally
  if (sameClass === "gap") {
    const gaps: Array<[number, number]> = [[r, c - 1], [r, c + 1], [r, c - 2], [r, c + 2]];
    for (const [nr, nc] of gaps) {
      if (nr < 0 || nc < 0 || nr >= H || nc >= W) continue;
      const cell = grid[nr][nc];
      if (cell.studentId) {
        const other = studentsById.get(cell.studentId);
        if (other?.classNumber === student.classNumber) return false;
      }
    }
  }
  return true;
}

export function generateArrangement(
  exam: Exam,
  allStudents: Student[],
  allHalls: Hall[],
  formatStr: string = "H{hall}-S{seat}",
  previousAssignments?: SeatAssignment[]
): Arrangement {
  const students = allStudents.filter((s) => s.active !== false && exam.classNumbers.includes(s.classNumber));
  const candidateHalls = exam.hallIds && exam.hallIds.length > 0
    ? allHalls.filter((h) => exam.hallIds.includes(h.id))
    : allHalls;
  const halls = candidateHalls.length > 0 ? candidateHalls : allHalls;
  const studentsById = new Map(students.map((s) => [s.id, s]));
  const rules = exam.rules;

  // Build previous seat locations map for each student to prevent repeat seat assignment on regenerate
  const prevStudentSeats = new Map<string, Set<string>>();
  if (previousAssignments && previousAssignments.length > 0) {
    for (const pa of previousAssignments) {
      if (pa.studentId) {
        if (!prevStudentSeats.has(pa.studentId)) prevStudentSeats.set(pa.studentId, new Set());
        prevStudentSeats.get(pa.studentId)!.add(`${String(pa.hallId)}:${pa.seatLabel}`);
      }
    }
  }

  const isPriorityClass = (hallPriority: string | undefined, cls: string) => {
    if (!hallPriority) return false;
    const priors = hallPriority.split(',').map(s => s.trim()).filter(Boolean);
    return priors.includes(cls);
  };

  // ── FIX SEAT FOR A CLASS RULE ────────────────────────────────────────────
  // When fixClassSeats is true:
  // 1. Initial generation: assigns a fixed class to each seat in every hall
  //    matching actual class sizes, with maximum possible 2D gap spacing between same classes.
  // 2. Regeneration: preserves the fixed class on every seat and only shuffles/rotates
  //    students of that same class into those exact class seats (another student in that class replaces them).
  if (rules.fixClassSeats) {
    const unallocated: string[] = [];
    const allStudentsById = new Map(allStudents.map(s => [s.id, s]));
    const hallsSorted = [...halls].sort((a, b) => a.id.localeCompare(b.id));

    // Check if we have valid previous seat assignments to preserve exact class positions
    const previousClassBySeat = new Map<string, string>(); // "hallId:seatLabel" -> classNumber
    if (previousAssignments && previousAssignments.length > 0) {
      for (const pa of previousAssignments) {
        if (pa.studentId) {
          const prevSt = allStudentsById.get(pa.studentId) || studentsById.get(pa.studentId);
          if (prevSt?.classNumber && exam.classNumbers.includes(prevSt.classNumber)) {
            previousClassBySeat.set(`${String(pa.hallId)}:${pa.seatLabel}`, prevSt.classNumber);
          }
        }
      }
    }

    const uniqueExamClasses = Array.from(new Set(students.map(s => s.classNumber)))
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

    const classSizes = new Map<string, number>();
    for (const s of students) {
      classSizes.set(s.classNumber, (classSizes.get(s.classNumber) || 0) + 1);
    }

    // Helper to calculate actual usable (non-reserved, non-empty) seats in a hall
    const getUsableSeats = (hall: Hall): number => {
      let count = 0;
      for (let r = 0; r < hall.rows; r++) {
        for (let c = 0; c < hall.cols; c++) {
          if (!isSeatInHall(hall, r, c)) continue;
          const rowLetter = String.fromCharCode(65 + r);
          const labelNew = `${rowLetter}${c + 1}`;
          const labelOld = `R${r + 1}C${c + 1}`;
          const sLabel = seatLabel(hall.hallNumber, r, c, formatStr, hall.cols);
          const isReserved = (hall.reserved || []).includes(labelNew) || (hall.reserved || []).includes(labelOld) || (hall.reserved || []).includes(sLabel);
          const isEmptyPattern = !!rules.leaveAlternate && (r + c) % 2 === 1;
          if (!isReserved && !isEmptyPattern) count++;
        }
      }
      return count;
    };

    // Calculate quota for each class in each hall based on capacity and fillStrategy
    const hallCapacity = new Map<string, number>();
    halls.forEach(h => hallCapacity.set(h.id, getUsableSeats(h)));

    const totalUsableCap = halls.reduce((sum, h) => sum + (hallCapacity.get(h.id) || 0), 0);
    const totalStudentsToPlace = Math.min(students.length, totalUsableCap);

    const hallTargetCap = new Map<string, number>();
    if (rules.fillStrategy === "balance") {
      let assignedCount = 0;
      hallsSorted.forEach(h => {
        const cap = hallCapacity.get(h.id) || 0;
        const proportion = totalUsableCap > 0 ? cap / totalUsableCap : 1 / hallsSorted.length;
        const q = Math.min(cap, Math.floor(proportion * totalStudentsToPlace));
        hallTargetCap.set(h.id, q);
        assignedCount += q;
      });
      let leftover = totalStudentsToPlace - assignedCount;
      for (const h of hallsSorted) {
        if (leftover <= 0) break;
        const cap = hallCapacity.get(h.id) || 0;
        const cur = hallTargetCap.get(h.id) || 0;
        if (cur < cap) {
          hallTargetCap.set(h.id, cur + 1);
          leftover--;
        }
      }
    } else {
      let remainingToFill = totalStudentsToPlace;
      for (const h of hallsSorted) {
        const cap = hallCapacity.get(h.id) || 0;
        const take = Math.min(cap, remainingToFill);
        hallTargetCap.set(h.id, take);
        remainingToFill -= take;
      }
    }

    const hallAvailSlots = new Map<string, number>();
    halls.forEach(h => hallAvailSlots.set(h.id, hallTargetCap.get(h.id) || 0));

    const classHallQuotas = new Map<string, Map<string, number>>();
    for (const [cls] of classSizes) {
      const qMap = new Map<string, number>();
      halls.forEach(h => qMap.set(h.id, 0));
      classHallQuotas.set(cls, qMap);
    }

    const sortedClassEntries = Array.from(classSizes.entries()).sort(([a], [b]) =>
      a.localeCompare(b, undefined, { numeric: true })
    );

    const isClassPriority = rules.priority === "class" || !!rules.enableClassPriority;
    if (isClassPriority) {
      for (const [cls, size] of sortedClassEntries) {
        const priHalls = hallsSorted.filter(h => isPriorityClass(h.priorityClass, cls));
        if (priHalls.length === 0) continue;

        let unassignedInPri = size;
        const priTotalSlots = priHalls.reduce((sum, h) => sum + (hallAvailSlots.get(h.id) || 0), 0);

        if (priTotalSlots > 0) {
          priHalls.forEach((h, i) => {
            const slots = hallAvailSlots.get(h.id) || 0;
            let q: number;
            if (i === priHalls.length - 1) {
              q = Math.min(slots, unassignedInPri);
            } else {
              const prop = slots / priTotalSlots;
              q = Math.min(slots, Math.round(prop * size));
              q = Math.max(0, Math.min(q, unassignedInPri));
            }
            classHallQuotas.get(cls)!.set(h.id, q);
            unassignedInPri -= q;
            hallAvailSlots.set(h.id, slots - q);
          });
        }
      }
    }

    const isBalanceEqually = rules.balanceClassesEqually !== false;

    if (isBalanceEqually) {
      // Distribute remaining students proportionally across active halls so every student gets a seat
      for (const [cls, size] of sortedClassEntries) {
        const currentAssigned = halls.reduce((sum, h) => sum + (classHallQuotas.get(cls)!.get(h.id) || 0), 0);
        let remainingToAssign = size - currentAssigned;
        if (remainingToAssign <= 0) continue;

        const eligibleHalls = hallsSorted.filter(h => (hallAvailSlots.get(h.id) || 0) > 0);
        if (eligibleHalls.length === 0) continue;

        const totalAvailSlots = eligibleHalls.reduce((sum, h) => sum + (hallAvailSlots.get(h.id) || 0), 0);
        const hallsBySlots = [...eligibleHalls].sort((a, b) => {
          const sa = hallAvailSlots.get(a.id) || 0;
          const sb = hallAvailSlots.get(b.id) || 0;
          if (sb !== sa) return sb - sa;
          return a.id.localeCompare(b.id);
        });

        let assignedInThisPass = 0;
        const passAllocations = new Map<string, number>();

        hallsBySlots.forEach(h => {
          const slots = hallAvailSlots.get(h.id) || 0;
          const proportion = totalAvailSlots > 0 ? slots / totalAvailSlots : 1 / hallsBySlots.length;
          let q = Math.floor(proportion * remainingToAssign);
          q = Math.min(slots, q);
          passAllocations.set(h.id, q);
          assignedInThisPass += q;
        });

        let leftover = remainingToAssign - assignedInThisPass;
        for (const h of hallsBySlots) {
          if (leftover <= 0) break;
          const slots = hallAvailSlots.get(h.id) || 0;
          const currentQ = passAllocations.get(h.id) || 0;
          if (currentQ < slots) {
            passAllocations.set(h.id, currentQ + 1);
            leftover--;
          }
        }

        passAllocations.forEach((q, hallId) => {
          const prev = classHallQuotas.get(cls)!.get(hallId) || 0;
          classHallQuotas.get(cls)!.set(hallId, prev + q);
          hallAvailSlots.set(hallId, (hallAvailSlots.get(hallId) || 0) - q);
        });
      }
    } else {
      // Fill halls sequentially by class
      for (const [cls, size] of sortedClassEntries) {
        const currentAssigned = halls.reduce((sum, h) => sum + (classHallQuotas.get(cls)!.get(h.id) || 0), 0);
        let remainingToAssign = size - currentAssigned;
        if (remainingToAssign <= 0) continue;

        for (const h of hallsSorted) {
          if (remainingToAssign <= 0) break;
          const slots = hallAvailSlots.get(h.id) || 0;
          if (slots <= 0) continue;
          const take = Math.min(slots, remainingToAssign);
          const prev = classHallQuotas.get(cls)!.get(h.id) || 0;
          classHallQuotas.get(cls)!.set(h.id, prev + take);
          hallAvailSlots.set(h.id, slots - take);
          remainingToAssign -= take;
        }
      }
    }

    // Build student pool per hall
    const studentsByHall = new Map<string, Map<string, Student[]>>();
    halls.forEach(h => {
      const m = new Map<string, Student[]>();
      uniqueExamClasses.forEach(c => m.set(c, []));
      studentsByHall.set(h.id, m);
    });

    const studentsByClass = new Map<string, Student[]>();
    uniqueExamClasses.forEach(c => studentsByClass.set(c, []));
    for (const s of students) {
      studentsByClass.get(s.classNumber)!.push(s);
    }
    // Shuffle students within their class
    for (const arr of studentsByClass.values()) {
      arr.sort(() => Math.random() - 0.5);
    }

    // Partition students to halls by quota
    for (const [cls, list] of studentsByClass) {
      let offset = 0;
      for (const h of hallsSorted) {
        const q = classHallQuotas.get(cls)?.get(h.id) || 0;
        const batch = list.slice(offset, offset + q);
        offset += q;
        studentsByHall.get(h.id)!.get(cls)!.push(...batch);
      }
      for (let i = offset; i < list.length; i++) {
        unallocated.push(list[i].id);
      }
    }

    const seats: SeatAssignment[] = [];

    // For each hall, assign seats with MAX GAP
    for (const hall of halls) {
      const reservedList = hall.reserved || [];
      const hallStudentsMap = studentsByHall.get(hall.id)!;
      
      // Grid state for this hall
      const grid: (string | null)[][] = Array.from({ length: hall.rows }, () =>
        Array.from({ length: hall.cols }, () => null)
      );

      // Collect all usable seats in hall
      const usableSeats: Array<{ row: number; col: number; sLabel: string; seatKey: string; isReserved: boolean }> = [];
      for (let r = 0; r < hall.rows; r++) {
        for (let c = 0; c < hall.cols; c++) {
          if (!isSeatInHall(hall, r, c)) continue;
          const rowLetter = String.fromCharCode(65 + r);
          const labelNew = `${rowLetter}${c + 1}`;
          const labelOld = `R${r + 1}C${c + 1}`;
          const sLabel = seatLabel(hall.hallNumber, r, c, formatStr, hall.cols);
          const isReserved = reservedList.includes(labelNew) || reservedList.includes(labelOld) || reservedList.includes(sLabel);
          const isEmptyAlternate = !!rules.leaveAlternate && (r + c) % 2 === 1;

          if (isEmptyAlternate) continue;
          usableSeats.push({ row: r, col: c, sLabel, seatKey: `${String(hall.id)}:${sLabel}`, isReserved });
        }
      }

      // Check if we already have a previous class map for this hall
      const hasPrevClass = usableSeats.some(s => previousClassBySeat.has(s.seatKey));

      if (hasPrevClass) {
        // Regeneration mode: Preserve exact previous class on each seat
        for (const s of usableSeats) {
          if (s.isReserved) {
            seats.push({ hallId: hall.id, seatLabel: s.sLabel, row: s.row, col: s.col, studentId: null, reserved: true });
            continue;
          }

          const targetClass = previousClassBySeat.get(s.seatKey);
          let assignedStudent: Student | undefined;

          if (targetClass && hallStudentsMap.get(targetClass) && hallStudentsMap.get(targetClass)!.length > 0) {
            const list = hallStudentsMap.get(targetClass)!;
            // Pick student who was not in this seat previously
            let candIdx = list.findIndex(st => !prevStudentSeats.get(st.id)?.has(s.seatKey));
            if (candIdx === -1) candIdx = 0;
            [assignedStudent] = list.splice(candIdx, 1);
          } else if (targetClass && studentsByClass.get(targetClass) && studentsByClass.get(targetClass)!.length > 0) {
            // Fallback from overall class pool
            const list = studentsByClass.get(targetClass)!;
            let candIdx = list.findIndex(st => !prevStudentSeats.get(st.id)?.has(s.seatKey));
            if (candIdx === -1) candIdx = 0;
            [assignedStudent] = list.splice(candIdx, 1);
          }

          seats.push({
            hallId: hall.id,
            seatLabel: s.sLabel,
            row: s.row,
            col: s.col,
            studentId: assignedStudent?.id || null,
            reserved: false,
          });
        }
      } else {
        // Initial generation mode: Distribute hall's classes across usable seats with MAX GAP
        // Bench size: typically 2, 3, or 4 seats per bench across a row (e.g. in 8 cols: 2 benches of 4)
        const benchSize = hall.cols >= 8 ? 4 : (hall.cols >= 6 ? 3 : 2);

        const unreservedSeats = usableSeats.filter(s => !s.isReserved);
        const classPool: string[] = [];
        for (const [cls, list] of hallStudentsMap) {
          for (let i = 0; i < list.length; i++) classPool.push(cls);
        }

        // Calculate distance & conflict penalty between two seats (r1, c1) and (r2, c2)
        const calcPenalty = (r1: number, c1: number, r2: number, c2: number): number => {
          const dr = Math.abs(r1 - r2);
          const dc = Math.abs(c1 - c2);
          const distSq = dr * dr + dc * dc;

          // Direct neighbor (horizontal or vertical: like S1 vs S2 or S1 vs S9)
          if (distSq <= 1) return 100000;
          // Diagonal neighbor
          if (dr === 1 && dc === 1) return 20000;
          // Same bench on same row
          if (dr === 0 && Math.floor(c1 / benchSize) === Math.floor(c2 / benchSize)) return 50000;
          // 2 seats away vertically or horizontally
          if ((dr === 0 && dc <= 2) || (dc === 0 && dr <= 2)) return 5000;

          // General Euclidean distance inverse score
          return 1000 / distSq;
        };

        const classCounts = new Map<string, number>();
        for (const c of classPool) classCounts.set(c, (classCounts.get(c) || 0) + 1);

        const assignment = new Array<string | null>(unreservedSeats.length).fill(null);

        if (rules.fixClassSeatsMaxGap === false && rules.sameClass !== "never") {
          // Standard interleaved slot assignment (without max gap dispersion)
          const remainingByCls = new Map<string, number>();
          for (const c of classPool) remainingByCls.set(c, (remainingByCls.get(c) || 0) + 1);
          const clsKeys = Array.from(remainingByCls.keys()).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
          let ptr = 0;
          for (let i = 0; i < unreservedSeats.length; i++) {
            let placedCls: string | null = null;
            for (let attempt = 0; attempt < clsKeys.length; attempt++) {
              const k = clsKeys[(ptr + attempt) % clsKeys.length];
              if ((remainingByCls.get(k) || 0) > 0) {
                placedCls = k;
                remainingByCls.set(k, remainingByCls.get(k)! - 1);
                ptr = (ptr + attempt + 1) % clsKeys.length;
                break;
              }
            }
            assignment[i] = placedCls;
          }
        } else {
          const sortedClasses = Array.from(classCounts.entries()).sort((a, b) => b[1] - a[1]);
          const freeSeatIndices = new Set<number>();
          for (let i = 0; i < unreservedSeats.length; i++) freeSeatIndices.add(i);

          // Initial dispersion placement: place largest classes first at maximum mutual distance
          for (const [cls, count] of sortedClasses) {
            const placedThisClass: number[] = [];
            for (let k = 0; k < count; k++) {
              if (freeSeatIndices.size === 0) break;

              let bestSeatIdx = -1;
              let minPen = Infinity;

              for (const idx of freeSeatIndices) {
                const seat = unreservedSeats[idx];
                let pen = 0;
                for (const pIdx of placedThisClass) {
                  const pSeat = unreservedSeats[pIdx];
                  pen += calcPenalty(seat.row, seat.col, pSeat.row, pSeat.col);
                }
                if (pen < minPen) {
                  minPen = pen;
                  bestSeatIdx = idx;
                }
              }

              if (bestSeatIdx !== -1) {
                assignment[bestSeatIdx] = cls;
                placedThisClass.push(bestSeatIdx);
                freeSeatIndices.delete(bestSeatIdx);
              }
            }
          }

          // Global swap optimization pass to eliminate any neighbor/bench conflicts
          const totalScore = (): number => {
            let score = 0;
            for (let i = 0; i < unreservedSeats.length; i++) {
              const clsI = assignment[i];
              if (!clsI) continue;
              const sI = unreservedSeats[i];
              for (let j = i + 1; j < unreservedSeats.length; j++) {
                if (assignment[j] === clsI) {
                  const sJ = unreservedSeats[j];
                  score += calcPenalty(sI.row, sI.col, sJ.row, sJ.col);
                }
              }
            }
            return score;
          };

          let currentScore = totalScore();
          const maxIterations = 300;

          for (let iter = 0; iter < maxIterations; iter++) {
            if (currentScore === 0) break;
            let improved = false;

            for (let i = 0; i < unreservedSeats.length; i++) {
              const clsI = assignment[i];
              if (!clsI) continue;
              const sI = unreservedSeats[i];

              let hasConflict = false;
              for (let j = 0; j < unreservedSeats.length; j++) {
                if (i !== j && assignment[j] === clsI) {
                  const sJ = unreservedSeats[j];
                  if (calcPenalty(sI.row, sI.col, sJ.row, sJ.col) >= 1000) {
                    hasConflict = true;
                    break;
                  }
                }
              }

              if (!hasConflict && rules.sameClass !== "never") continue;

              for (let j = 0; j < unreservedSeats.length; j++) {
                if (i === j || assignment[i] === assignment[j]) continue;

                const temp = assignment[i];
                assignment[i] = assignment[j];
                assignment[j] = temp;

                const newScore = totalScore();
                if (newScore < currentScore) {
                  currentScore = newScore;
                  improved = true;
                  break;
                } else {
                  assignment[j] = assignment[i];
                  assignment[i] = temp;
                }
              }
            }

            if (!improved) break;
          }
        }

        const optimalClassMap = new Map<string, string>();
        for (let i = 0; i < unreservedSeats.length; i++) {
          if (assignment[i]) {
            optimalClassMap.set(unreservedSeats[i].seatKey, assignment[i]!);
          }
        }

        for (const s of usableSeats) {
          if (s.isReserved) {
            seats.push({ hallId: hall.id, seatLabel: s.sLabel, row: s.row, col: s.col, studentId: null, reserved: true });
            continue;
          }

          const chosenClass = optimalClassMap.get(s.seatKey);
          let assignedStudent: Student | undefined;

          if (chosenClass) {
            const stList = hallStudentsMap.get(chosenClass) || [];
            if (stList.length > 0) {
              assignedStudent = stList.shift();
            }
          }

          seats.push({
            hallId: hall.id,
            seatLabel: s.sLabel,
            row: s.row,
            col: s.col,
            studentId: assignedStudent?.id || null,
            reserved: false,
          });
        }
      }
    }

    return { seats, generatedAt: Date.now(), unallocated };
  }

  // Student queue order (deterministic by ID unless random is explicitly selected)
  let queue = [...students].sort((a, b) => a.id.localeCompare(b.id));
  if (rules.priority === "girls") {
    queue.sort((a, b) => (a.gender === b.gender ? a.id.localeCompare(b.id) : a.gender === "F" ? -1 : 1));
  } else if (rules.priority === "boys") {
    queue.sort((a, b) => (a.gender === b.gender ? a.id.localeCompare(b.id) : a.gender === "M" ? -1 : 1));
  } else if (rules.priority === "random") {
    queue.sort(() => Math.random() - 0.5);
  }

  const classSizes = new Map<string, number>();
  for (const s of queue) {
    classSizes.set(s.classNumber, (classSizes.get(s.classNumber) || 0) + 1);
  }

  const isClassPriority = rules.priority === "class" || !!rules.enableClassPriority;
  const isBalanceEqually = rules.balanceClassesEqually !== false;
  const hallsSorted = [...halls].sort((a, b) => a.id.localeCompare(b.id));

  // Helper to calculate actual usable (non-reserved, non-empty) seats in a hall
  const getUsableSeats = (hall: Hall): number => {
    let count = 0;
    for (let r = 0; r < hall.rows; r++) {
      for (let c = 0; c < hall.cols; c++) {
        if (!isSeatInHall(hall, r, c)) continue;
        const rowLetter = String.fromCharCode(65 + r);
        const labelNew = `${rowLetter}${c + 1}`;
        const labelOld = `R${r + 1}C${c + 1}`;
        const isReserved = (hall.reserved || []).includes(labelNew) || (hall.reserved || []).includes(labelOld);
        const isEmptyPattern = !!rules.leaveAlternate && (r + c) % 2 === 1;
        if (!isReserved && !isEmptyPattern) count++;
      }
    }
    return count;
  };

  // Track remaining usable capacity per hall
  const hallCapacity = new Map<string, number>();
  halls.forEach(h => hallCapacity.set(h.id, getUsableSeats(h)));

  const totalUsableCap = halls.reduce((sum, h) => sum + (hallCapacity.get(h.id) || 0), 0);
  const totalStudentsToPlace = Math.min(queue.length, totalUsableCap);

  // Compute Target Capacity T(h) for each hall:
  // "fill": Fill first hall completely (100%), then second hall completely, with remaining empty seats in last hall!
  // "balance": Distribute students proportionally across all halls so all halls are balanced.
  const hallTargetCap = new Map<string, number>();
  if (rules.fillStrategy === "balance") {
    let assignedCount = 0;
    hallsSorted.forEach(h => {
      const cap = hallCapacity.get(h.id) || 0;
      const proportion = totalUsableCap > 0 ? cap / totalUsableCap : 1 / hallsSorted.length;
      const q = Math.min(cap, Math.floor(proportion * totalStudentsToPlace));
      hallTargetCap.set(h.id, q);
      assignedCount += q;
    });
    let leftover = totalStudentsToPlace - assignedCount;
    for (const h of hallsSorted) {
      if (leftover <= 0) break;
      const cap = hallCapacity.get(h.id) || 0;
      const cur = hallTargetCap.get(h.id) || 0;
      if (cur < cap) {
        hallTargetCap.set(h.id, cur + 1);
        leftover--;
      }
    }
  } else {
    // "fill" (Fill hall completely: first halls fill completely, remaining empty seats in last halls)
    let remainingToFill = totalStudentsToPlace;
    for (const h of hallsSorted) {
      const cap = hallCapacity.get(h.id) || 0;
      const take = Math.min(cap, remainingToFill);
      hallTargetCap.set(h.id, take);
      remainingToFill -= take;
    }
  }

  // Pre-compute exact per-hall quotas: classHallQuotas[cls][hallId]
  const classHallQuotas = new Map<string, Map<string, number>>();
  for (const [cls] of classSizes) {
    const qMap = new Map<string, number>();
    halls.forEach(h => qMap.set(h.id, 0));
    classHallQuotas.set(cls, qMap);
  }

  // Available slots in each hall according to target capacity
  const hallAvailSlots = new Map<string, number>();
  halls.forEach(h => hallAvailSlots.set(h.id, hallTargetCap.get(h.id) || 0));

  const sortedClassEntries = Array.from(classSizes.entries()).sort(([a], [b]) =>
    a.localeCompare(b, undefined, { numeric: true })
  );

  // Step 1: Assign priority classes into priority halls up to available target capacity
  if (isClassPriority) {
    for (const [cls, size] of sortedClassEntries) {
      const priHalls = hallsSorted.filter(h => isPriorityClass(h.priorityClass, cls));
      if (priHalls.length === 0) continue;

      let unassignedInPri = size;
      const priTotalSlots = priHalls.reduce((sum, h) => sum + (hallAvailSlots.get(h.id) || 0), 0);

      if (priTotalSlots > 0) {
        priHalls.forEach((h, i) => {
          const slots = hallAvailSlots.get(h.id) || 0;
          let q: number;
          if (i === priHalls.length - 1) {
            q = Math.min(slots, unassignedInPri);
          } else {
            const prop = slots / priTotalSlots;
            q = Math.min(slots, Math.round(prop * size));
            q = Math.max(0, Math.min(q, unassignedInPri));
          }
          classHallQuotas.get(cls)!.set(h.id, q);
          unassignedInPri -= q;
          hallAvailSlots.set(h.id, slots - q);
        });
      }
    }
  }

  // Step 2: Distribute remaining students across halls
  if (isBalanceEqually) {
    // Balance classes equally across halls with remaining slots
    for (const [cls, size] of sortedClassEntries) {
      const currentAssigned = halls.reduce((sum, h) => sum + (classHallQuotas.get(cls)!.get(h.id) || 0), 0);
      let remainingToAssign = size - currentAssigned;
      if (remainingToAssign <= 0) continue;

      const eligibleHalls = hallsSorted.filter(h => (hallAvailSlots.get(h.id) || 0) > 0);
      if (eligibleHalls.length === 0) continue;

      const totalAvailSlots = eligibleHalls.reduce((sum, h) => sum + (hallAvailSlots.get(h.id) || 0), 0);
      const hallsBySlots = [...eligibleHalls].sort((a, b) => {
        const sa = hallAvailSlots.get(a.id) || 0;
        const sb = hallAvailSlots.get(b.id) || 0;
        if (sb !== sa) return sb - sa;
        return a.id.localeCompare(b.id);
      });

      let assignedInThisPass = 0;
      const passAllocations = new Map<string, number>();

      hallsBySlots.forEach(h => {
        const slots = hallAvailSlots.get(h.id) || 0;
        const proportion = totalAvailSlots > 0 ? slots / totalAvailSlots : 1 / hallsBySlots.length;
        let q = Math.floor(proportion * remainingToAssign);
        q = Math.min(slots, q);
        passAllocations.set(h.id, q);
        assignedInThisPass += q;
      });

      let leftover = remainingToAssign - assignedInThisPass;
      for (const h of hallsBySlots) {
        if (leftover <= 0) break;
        const slots = hallAvailSlots.get(h.id) || 0;
        const currentQ = passAllocations.get(h.id) || 0;
        if (currentQ < slots) {
          passAllocations.set(h.id, currentQ + 1);
          leftover--;
        }
      }

      passAllocations.forEach((q, hallId) => {
        const prev = classHallQuotas.get(cls)!.get(hallId) || 0;
        classHallQuotas.get(cls)!.set(hallId, prev + q);
        hallAvailSlots.set(hallId, (hallAvailSlots.get(hallId) || 0) - q);
      });
    }
  } else {
    // Fill halls sequentially by class
    for (const [cls, size] of sortedClassEntries) {
      const currentAssigned = halls.reduce((sum, h) => sum + (classHallQuotas.get(cls)!.get(h.id) || 0), 0);
      let remainingToAssign = size - currentAssigned;
      if (remainingToAssign <= 0) continue;

      for (const h of hallsSorted) {
        if (remainingToAssign <= 0) break;
        const slots = hallAvailSlots.get(h.id) || 0;
        if (slots <= 0) continue;
        const take = Math.min(slots, remainingToAssign);
        const prev = classHallQuotas.get(cls)!.get(h.id) || 0;
        classHallQuotas.get(cls)!.set(h.id, prev + take);
        hallAvailSlots.set(h.id, slots - take);
        remainingToAssign -= take;
      }
    }
  }

  // Interleave by class so consecutive picks are different classes (helps sameClass rules)
  const interleave = (studentsList: Student[]) => {
    const byClass = new Map<string, Student[]>();
    for (const s of studentsList) {
      if (!byClass.has(s.classNumber)) byClass.set(s.classNumber, []);
      byClass.get(s.classNumber)!.push(s);
    }
    const classKeys = Array.from(byClass.keys()).sort(() => Math.random() - 0.5);
    const interleaved: Student[] = [];
    while (byClass.size > 0) {
      for (const k of classKeys) {
        const arr = byClass.get(k);
        if (arr && arr.length > 0) {
          interleaved.push(arr.shift()!);
          if (arr.length === 0) byClass.delete(k);
        }
      }
    }
    return interleaved;
  };

  if (isClassPriority) {
    const pQueue = queue.filter(s => halls.some(h => isPriorityClass(h.priorityClass, s.classNumber)));
    const nQueue = queue.filter(s => !halls.some(h => isPriorityClass(h.priorityClass, s.classNumber)));
    queue = [...interleave(pQueue), ...interleave(nQueue)];
  } else {
    queue = interleave(queue);
  }

  // Init grids per hall
  const grids = new Map<string, CellState[][]>();
  const orders = new Map<string, Array<{ row: number; col: number }>>();
  for (const hall of halls) {
    const g: CellState[][] = Array.from({ length: hall.rows }, () =>
      Array.from({ length: hall.cols }, () => ({ studentId: null, reserved: false, empty: false })),
    );
    for (let r = 0; r < hall.rows; r++) {
      for (let c = 0; c < hall.cols; c++) {
        if (!isSeatInHall(hall, r, c)) {
          g[r][c].reserved = true;
        }
      }
    }
    for (const label of hall.reserved || []) {
      let r = -1, c = -1;
      const mOld = /R(\d+)C(\d+)/i.exec(label);
      if (mOld) {
        r = +mOld[1] - 1;
        c = +mOld[2] - 1;
      } else {
        const mNew = /([A-Za-z]+)(\d+)$/i.exec(label);
        if (mNew) {
          const letters = mNew[1].toUpperCase();
          r = letters.charCodeAt(letters.length - 1) - 65;
          c = +mNew[2] - 1;
        }
      }
      if (r >= 0 && c >= 0 && g[r]?.[c]) {
        g[r][c].reserved = true;
      } else {
        for (let row = 0; row < hall.rows; row++) {
          for (let col = 0; col < hall.cols; col++) {
            const rowL = String.fromCharCode(65 + row);
            if (label.includes(`${rowL}${col + 1}`) || label.includes(`R${row + 1}C${col + 1}`)) {
              g[row][col].reserved = true;
            }
          }
        }
      }
    }
    if (rules.leaveAlternate) {
      for (let r = 0; r < hall.rows; r++) {
        for (let c = 0; c < hall.cols; c++) {
          if ((r + c) % 2 === 1) g[r][c].empty = true;
        }
      }
    }
    grids.set(hall.id, g);
    orders.set(hall.id, seatOrder(hall, rules.direction));
  }

  const unallocated: string[] = [];

  // Build hallAssignments: hallId → students to seat there
  const hallAssignments = new Map<string, Student[]>();
  halls.forEach(h => hallAssignments.set(h.id, []));

  const byClass = new Map<string, Student[]>();
  for (const s of queue) {
    if (!byClass.has(s.classNumber)) byClass.set(s.classNumber, []);
    byClass.get(s.classNumber)!.push(s);
  }

  for (const [cls, studentsList] of byClass) {
    const sorted = [...studentsList].sort(() => Math.random() - 0.5);
    const quotaMap = classHallQuotas.get(cls);
    let offset = 0;
    for (const h of hallsSorted) {
      const quota = quotaMap?.get(h.id) ?? 0;
      const batch = sorted.slice(offset, offset + quota);
      offset += quota;
      hallAssignments.get(h.id)!.push(...batch);
    }
    for (let i = offset; i < sorted.length; i++) {
      unallocated.push(sorted[i].id);
    }
  }

  // Place each hall's assigned students with sameClass & bench constraint support
  hallsSorted.forEach((h, hallIdx) => {
    const grid = grids.get(h.id)!;
    const order = orders.get(h.id)!;
    const freeSeats = order.filter(({ row, col }) =>
      !grid[row][col].reserved && !grid[row][col].empty
    );

    const hallStudents = hallAssignments.get(h.id)!;
    let toPlace: Student[];

    if (rules.sameClass === "never" || rules.sameClass === "gap") {
      const clsMap = new Map<string, Student[]>();
      for (const s of hallStudents) {
        if (!clsMap.has(s.classNumber)) clsMap.set(s.classNumber, []);
        clsMap.get(s.classNumber)!.push(s);
      }
      for (const arr of clsMap.values()) arr.sort(() => Math.random() - 0.5);

      const baseClassKeys = Array.from(clsMap.keys()).sort((a, b) =>
        a.localeCompare(b, undefined, { numeric: true })
      );
      const shift = hallIdx % (baseClassKeys.length || 1);
      const classKeys = [...baseClassKeys.slice(shift), ...baseClassKeys.slice(0, shift)];

      if (rules.priority === "random") {
        for (let i = classKeys.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [classKeys[i], classKeys[j]] = [classKeys[j], classKeys[i]];
        }
      }

      const interleaved: Student[] = [];
      while (clsMap.size > 0) {
        for (const k of classKeys) {
          const arr = clsMap.get(k);
          if (arr && arr.length > 0) {
            interleaved.push(arr.shift()!);
            if (arr.length === 0) clsMap.delete(k);
          }
        }
      }
      toPlace = interleaved;
    } else {
      toPlace = [...hallStudents].sort(() => Math.random() - 0.5);
    }

    // Seat-by-seat placement checking neighborsOk strictly (never adjacent same class on same bench)
    for (let i = 0; i < freeSeats.length; i++) {
      if (toPlace.length === 0) break;
      const { row, col } = freeSeats[i];
      const sLabel = seatLabel(h.hallNumber, row, col, formatStr, h.cols);
      const currentSeatKey = `${String(h.id)}:${sLabel}`;

      // 1st Priority: candidate satisfying neighborsOk AND NOT placed in exact previous seat
      let candidateIdx = toPlace.findIndex((st) =>
        neighborsOk(grid, row, col, st, studentsById, rules.sameClass, rules.gender, h) &&
        !prevStudentSeats.get(st.id)?.has(currentSeatKey)
      );

      if (rules.sameClass === "never") {
        let bestDistance = -1;
        for (let candidate = 0; candidate < toPlace.length; candidate++) {
          const st = toPlace[candidate];
          if (!neighborsOk(grid, row, col, st, studentsById, rules.sameClass, rules.gender, h)) continue;
          let nearest = Infinity;
          for (let r = 0; r < grid.length; r++) for (let c = 0; c < grid[r].length; c++) {
            const otherId = grid[r][c].studentId;
            if (otherId && studentsById.get(otherId)?.classNumber === st.classNumber) nearest = Math.min(nearest, (r - row) ** 2 + (c - col) ** 2);
          }
          if (nearest > bestDistance) { bestDistance = nearest; candidateIdx = candidate; }
        }
      }

      // 2nd Priority (fallback): candidate satisfying neighborsOk
      if (candidateIdx === -1) {
        candidateIdx = toPlace.findIndex((st) =>
          neighborsOk(grid, row, col, st, studentsById, rules.sameClass, rules.gender, h)
        );
      }

      if (candidateIdx !== -1) {
        const [chosen] = toPlace.splice(candidateIdx, 1);
        grid[row][col].studentId = chosen.id;
      } else if (rules.sameClass === "never" || rules.sameClass === "gap") {
        // Swap Backtracking: try to swap with an already placed seat in this hall
        let swapped = false;
        for (let prevIdx = 0; prevIdx < i; prevIdx++) {
          const prevSeat = freeSeats[prevIdx];
          const prevStudentId = grid[prevSeat.row][prevSeat.col].studentId;
          if (!prevStudentId) continue;
          const prevStudent = studentsById.get(prevStudentId)!;

          if (!neighborsOk(grid, row, col, prevStudent, studentsById, rules.sameClass, rules.gender, h)) {
            continue;
          }

          // Temporarily unplace prevStudent
          grid[prevSeat.row][prevSeat.col].studentId = null;

          const newPrevIdx = toPlace.findIndex((st) =>
            neighborsOk(grid, prevSeat.row, prevSeat.col, st, studentsById, rules.sameClass, rules.gender, h)
          );

          if (newPrevIdx !== -1) {
            const [newPrevStudent] = toPlace.splice(newPrevIdx, 1);
            grid[prevSeat.row][prevSeat.col].studentId = newPrevStudent.id;
            grid[row][col].studentId = prevStudent.id;
            swapped = true;
            break;
          } else {
            grid[prevSeat.row][prevSeat.col].studentId = prevStudent.id;
          }
        }

        // Do not force-seat when sameClass is never or gap; leave seat empty to avoid adjacent violations
      } else {
        // No sameClass constraint: place candidate
        const [chosen] = toPlace.splice(0, 1);
        grid[row][col].studentId = chosen.id;
      }
    }

    for (const st of toPlace) {
      unallocated.push(st.id);
    }
  });

  // Fill any leftover seats with unallocated students
  if (unallocated.length > 0) {
    const leftoverStudents = unallocated
      .map(id => studentsById.get(id)!)
      .filter(Boolean)
      .sort((a, b) => a.id.localeCompare(b.id));
    unallocated.length = 0;

    const allFreeSeats: { hall: Hall; row: number; col: number }[] = [];
    for (const h of hallsSorted) {
      const grid = grids.get(h.id)!;
      for (let r = 0; r < h.rows; r++) {
        for (let c = 0; c < h.cols; c++) {
          if (!grid[r][c].reserved && !grid[r][c].empty && !grid[r][c].studentId) {
            allFreeSeats.push({ hall: h, row: r, col: c });
          }
        }
      }
    }

    for (let i = 0; i < allFreeSeats.length; i++) {
      if (leftoverStudents.length === 0) break;
      const { hall, row, col } = allFreeSeats[i];
      const grid = grids.get(hall.id)!;

      let candIdx = -1;
      for (let j = 0; j < leftoverStudents.length; j++) {
        if (neighborsOk(grid, row, col, leftoverStudents[j], studentsById, rules.sameClass, rules.gender, hall)) {
          candIdx = j;
          break;
        }
      }
      if (candIdx !== -1) {
        const [st] = leftoverStudents.splice(candIdx, 1);
        grid[row][col].studentId = st.id;
      } else if (rules.sameClass !== "never" && rules.sameClass !== "gap") {
        const [st] = leftoverStudents.splice(0, 1);
        grid[row][col].studentId = st.id;
      }
    }
    for (const st of leftoverStudents) {
      unallocated.push(st.id);
    }
  }

  const seats: SeatAssignment[] = [];
  for (const hall of halls) {
    const grid = grids.get(hall.id)!;
    for (let r = 0; r < hall.rows; r++) {
      for (let c = 0; c < hall.cols; c++) {
        if (!isSeatInHall(hall, r, c)) continue;
        const cell = grid[r][c];
        if (cell.empty && !cell.studentId && !cell.reserved) continue;
        seats.push({
          hallId: hall.id,
          seatLabel: seatLabel(hall.hallNumber, r, c, formatStr, hall.cols),
          row: r,
          col: c,
          studentId: cell.studentId,
          reserved: cell.reserved,
        });
      }
    }
  }

  return { seats, generatedAt: Date.now(), unallocated };
}
